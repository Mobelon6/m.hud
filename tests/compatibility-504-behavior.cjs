'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..');
const load = file => import(pathToFileURL(path.join(root, 'scripts', file)));
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const moduleId = 'dio-combat-hud';
let tests = 0;
const eq = (actual, expected, message) => { assert.deepEqual(actual, expected, message); tests++; };
const docs = new Map();
let sequence = 0;
let creations = 0;
let refreshes = 0;
let scans = 0;
let lifecycle;
const gm = { id: 'gm', isGM: true, active: true };
global.game = { user: gm, users: Object.assign(new Map([['gm', gm]]), { activeGM: gm }),
  settings: { get: () => false }, scenes: [], time: { worldTime: 100 } };
global.CONFIG = { time: { roundTime: 6 } };
global.foundry = { utils: { randomID: () => `run-${++sequence}` } };
global.fromUuidSync = uuid => docs.get(uuid);
global.fromUuid = async uuid => docs.get(uuid);
function effect(actor, { concentration = false, origin = 'Actor.A.Item.I', duration = { value: 1, units: 'minutes', remaining: 1 }, maintenance = null } = {}) {
  const id = `e${++sequence}`;
  const e = { id, uuid: `${actor.uuid}.ActiveEffect.${id}`, parent: actor, origin, disabled: false,
    duration: { ...duration }, _source: { duration: { ...duration } },
    statuses: new Set(concentration ? ['concentrating'] : []),
    flags: maintenance ? { [moduleId]: { regionMaintenance: maintenance } } : {},
    updateDuration() { refreshes++; return this.duration; },
    isExpiryEvent(event) { return event === this.duration.expiry; },
    async delete() { docs.delete(this.uuid); actor.effects.delete(this.id); lifecycle?.onEffect(this); this.deleted = true; }
  };
  actor.effects.set(id, e); docs.set(e.uuid, e); return e;
}
function region() {
  const id = `r${++sequence}`;
  const d = { id, uuid: `Scene.S.Region.${id}`, documentName: 'Region', flags: {},
    async update(update) {
      for (const [key, value] of Object.entries(update)) {
        const parts = key.split('.'); let target = this;
        for (const part of parts.slice(0, -1)) target = target[part] ??= {};
        target[parts.at(-1)] = value;
      }
      lifecycle?.register(this); return this;
    },
    async delete() { this.deleted = true; docs.delete(this.uuid); lifecycle?.forget(this); },
    canUserModify: () => true
  };
  docs.set(d.uuid, d); return d;
}
const actor = { uuid: 'Actor.A', documentName: 'Actor', isOwner: true, effects: new Map(), testUserPermission: () => true };
docs.set(actor.uuid, actor);
const activity = { uuid: 'Actor.A.Item.I.Activity.X', actor, item: { uuid: 'Actor.A.Item.I', actor },
  target: { template: { type: 'sphere' } }, duration: { value: 1, units: 'minute', concentration: true } };
(async () => {
  const { createAreaLifecycle } = await load('time/area-lifecycle.js');
  lifecycle = createAreaLifecycle({ moduleId, enabled: () => true,
    durationFor: a => ({ value: a.duration.value, units: 'minutes' }),
    requiresConcentration: a => a.duration.concentration,
    isConcentration: e => e.statuses.has('concentrating'),
    createMaintenance: async (a, areas, runId) => { creations++; return effect(a.actor, { maintenance: { maintenance: true, runId } }); }
  });
  const old = effect(actor, { concentration: true });
  const w1 = { activity, actor, templateUuids: [] };
  const c1 = { workflow: w1 };
  lifecycle.begin(activity, c1);
  const r1 = region();
  lifecycle.postUse(activity, c1, { effects: [], templates: [r1] });
  await sleep(10);
  eq(creations, 0, 'postUse must not manufacture a timer before Midi concentration');
  eq(r1.flags[moduleId], undefined, 'old concentration must not own the new area');
  const fresh = effect(actor, { concentration: true });
  await r1.update({ 'flags.dnd5e.dependentOn': fresh.uuid });
  w1.chatCard = { system: { concentration: fresh.id } };
  await old.delete();
  lifecycle.settled(w1, { preamble: true });
  await sleep(10);
  eq(r1.flags[moduleId].areaLifecycle.effectUuid, fresh.uuid, 'actual native dependency controls this use');
  eq(Boolean(r1.deleted), false, 'replacing same-Item concentration preserves the new area');
  eq(creations, 0, 'native controller does not get a duplicate maintenance effect');

  const w2 = { activity, actor }, c2 = { workflow: w2 };
  lifecycle.begin(activity, c2);
  const r2 = region();
  lifecycle.postUse(activity, c2, { effects: [], templates: [r2] });
  const newer = effect(actor, { concentration: true });
  await r2.update({ 'flags.dnd5e.dependentOn': newer.uuid });
  w2.chatCard = { system: { concentration: newer.id } };
  lifecycle.settled(w2, { preamble: true });
  await sleep(10);
  await fresh.delete();
  await sleep(65);
  eq(Boolean(r1.deleted), true, 'backstop cleans a residual area of the ended use');
  eq(Boolean(r2.deleted), false, 'late end of earlier use cannot remove next use');
  eq(r1.flags[moduleId].areaLifecycle.runId === r2.flags[moduleId].areaLifecycle.runId, false, 'same Activity gets distinct use identities');

  const noCon = { ...activity, duration: { value: 1, units: 'minute', concentration: false } };
  const w3 = {}, c3 = { workflow: w3 };
  lifecycle.begin(noCon, c3);
  const r3 = region();
  lifecycle.postUse(noCon, c3, { effects: [], templates: [r3] });
  const real = effect(actor);
  lifecycle.settled(w3);
  await sleep(10);
  eq(r3.flags[moduleId].areaLifecycle.effectUuid, real.uuid, 'new caster effect with matching duration/source replaces fallback');
  eq(creations, 0, 'non-concentration use with a real controller is not duplicated');

  const w4 = {}, c4 = { workflow: w4 };
  lifecycle.begin(noCon, c4);
  const r4 = region();
  lifecycle.postUse(noCon, c4, { effects: [], templates: [r4] });
  const target = { ...actor, uuid: 'Actor.Target', effects: new Map() };
  effect(target);
  lifecycle.settled(w4);
  await sleep(10);
  eq(creations, 1, 'target-local effect cannot control the whole area; fallback is allowed');
  const fallback = fromUuidSync(r4.flags[moduleId].areaLifecycle.effectUuid);
  fallback.duration.remaining = 0;
  lifecycle.onTime('updateWorldTime');
  await sleep(65);
  eq(Boolean(r4.deleted), true, 'duration-only fallback expires with game time');
  eq(Boolean(fallback.deleted), true, 'own controller is removed even with global suppress policy');

  const w5 = {}, c5 = { workflow: w5 };
  lifecycle.begin(noCon, c5);
  const r5 = region(); lifecycle.postUse(noCon, c5, { effects: [], templates: [r5] });
  const edge = effect(actor, { duration: { value: 1, units: 'minutes', remaining: 1, expiry: 'turnStart' } });
  lifecycle.settled(w5); await sleep(10);
  edge.duration.remaining = 0;
  lifecycle.onTime('updateWorldTime'); await sleep(65);
  eq(Boolean(r5.deleted), false, 'zero duration alone is not a turn-start expiry');
  lifecycle.onTime('turnStart', { combat: {} }); await sleep(65);
  eq(Boolean(r5.deleted), true, 'matching turn edge completes the expiry');

  const cancelled = {}, cc = { workflow: cancelled };
  lifecycle.begin(activity, cc);
  const cancelledArea = region(); lifecycle.postUse(activity, cc, { effects: [], templates: [cancelledArea] });
  lifecycle.abort(cancelled); lifecycle.settled(cancelled); await sleep(10);
  eq(creations, 1, 'cancelled use does not create a fallback or bind old concentration');
  const nothing = {}, cn = { workflow: nothing };
  lifecycle.begin(noCon, cn); lifecycle.postUse(noCon, cn, { effects: [], templates: [] }); lifecycle.settled(nothing);
  await sleep(10); eq(creations, 1, 'no placed area needs no maintenance effect');

  const r6 = region();
  await r6.update({ 'flags.dnd5e.dependentOn': newer.uuid,
    [`flags.${moduleId}.areaLifecycle`]: { runId: 'owned', effectUuid: newer.uuid, actorUuid: actor.uuid } });
  game.user = { id: 'player', isGM: false };
  newer.disabled = true; lifecycle.onEffect(newer); await sleep(65);
  eq(Boolean(r6.deleted), false, 'only the elected client performs document cleanup');
  game.user = gm;
  // A document re-bound elsewhere is protected even if an old record remains.
  r6.flags.dnd5e.dependentOn = 'Actor.Other.ActiveEffect.E';
  lifecycle.onEffect(newer); await sleep(65);
  eq(Boolean(r6.deleted), false, 'current dependency is rechecked before deletion');
  lifecycle.forget(r6);
  Object.defineProperty(game, 'actors', { get() { scans++; throw new Error('World Actor scan on time event'); } });
  for (let i = 0; i < 100; i++) lifecycle.onTime('updateWorldTime');
  await sleep(65);
  eq(scans, 0, 'time checks never traverse all actors/items');
  eq(creations, 1, 'checks do not create new effects');

  // Cancellation while a database operation is in flight must compensate
  // only the resources/documents created for that exact use.
  let wake, pendingEffect;
  lifecycle = createAreaLifecycle({ moduleId, enabled: () => true,
    durationFor: () => ({ value: 1, units: 'minutes' }), requiresConcentration: () => false,
    isConcentration: e => e.statuses.has('concentrating'),
    createMaintenance: async (a, areas, runId) => {
      pendingEffect = effect(a.actor, { maintenance: { maintenance: true, runId } });
      await new Promise(resolve => { wake = resolve; }); return pendingEffect;
    }
  });
  const pendingWorkflow = {}, pendingConfig = { workflow: pendingWorkflow };
  lifecycle.begin(noCon,pendingConfig);
  const pendingArea = region(); lifecycle.postUse(noCon,pendingConfig,{ effects: [], templates: [pendingArea] });
  lifecycle.settled(pendingWorkflow); await sleep(1);
  lifecycle.abort(pendingWorkflow); wake(); await sleep(10);
  eq(Boolean(pendingEffect.deleted),true,'cancelled asynchronous fallback creation is rolled back');
  eq(pendingArea.flags[moduleId],undefined,'cancelled start cannot publish a lifecycle link');

  lifecycle = createAreaLifecycle({ moduleId, enabled: () => true,
    durationFor: () => ({ value: 1, units: 'minutes' }), requiresConcentration: () => false,
    isConcentration: e => e.statuses.has('concentrating'),
    createMaintenance: async (a, areas, runId) => effect(a.actor,{ maintenance: { maintenance: true, runId } })
  });
  const bindWorkflow = {}, bindConfig = { workflow: bindWorkflow };
  lifecycle.begin(noCon,bindConfig);
  const bindArea = region(); const normalUpdate = bindArea.update;
  bindArea.update = async data => { await new Promise(resolve => { wake = resolve; }); return normalUpdate.call(bindArea,data); };
  lifecycle.postUse(noCon,bindConfig,{ effects: [], templates: [bindArea] });
  lifecycle.settled(bindWorkflow); await sleep(1);
  lifecycle.abort(bindWorkflow); wake(); await sleep(10);
  eq(Boolean(bindArea.deleted),true,'cancelled remote area binding is compensated after its acknowledgement');

  const { createTokenDistanceSubsystem } = await load('token-distance/index.js');
  global.canvas = { dimensions: { size: 100 }, grid: { isSquare: true, distance: 5,
    measurePath: ([a,b]) => ({ distance: Math.hypot(b.x-a.x,b.y-a.y)/20 }) }, scene: { grid: { distance: 5 } } };
  const distance = createTokenDistanceSubsystem({}).targetTokenDistance;
  const a = { document: { x: 0, y: 0, elevation: 0, width: 2, height: 2,
    _source: { x: 400, y: 0, width: 2, height: 2, elevation: 0 } }, center: { x: 100, y: 100 }, w: 200, h: 200 };
  const b = { document: { x: 0, y: 0, width: 2, height: 2, elevation: 0 }, w: 200, h: 200 };
  const seen = [];
  global.MidiQOL = { getDistance(source, target, options) { seen.push(options); return 20; } };
  eq(distance(a,b), 20, 'HUD accepts configured Midi measurement, not primitive closest-cell distance');
  eq(seen[0].includeElevation, undefined, 'Midi height configuration remains authoritative');
  MidiQOL.getDistance = () => 25;
  a.document._source.elevation = 30;
  eq(distance(a,b), 25, 'height is not added twice');
  MidiQOL.getDistance = (source, _target, options) => { eq(source.document._source.x, 600, 'transient center changes only calculation origin'); return 30; };
  eq(distance(a,b,{ sourceCenter: { x: 700, y: 100 } }), 30, 'preview origin uses same Midi measurement');
  eq(a.document._source.x, 400, 'transient preview leaves committed document untouched');
  MidiQOL.getDistance = () => -1;
  eq(distance(a,b), Infinity, 'invalid Midi distance is not treated as zero');
  delete global.MidiQOL;
  a.document._source.elevation = 0;
  eq(distance(a,b), 15, 'native fallback reads committed position during animation');

  const { createAreaVolumeGeometry } = await load('targeting/area-volume.js');
  const geo = createAreaVolumeGeometry();
  global.MidiQOL = { configSettings: () => ({ optionalRules: { templateOriginHeight: 'top', visionTestHeight: 'top' } }) };
  const caster = { document: { elevation: 0, depth: 2, _source: { elevation: 10, depth: 2 }, flags: {} } };
  const sphereActivity = { target: { template: { type: 'sphere', size: 10 } }, getUsageToken: () => caster };
  const sphereDoc = { documentName: 'Region', shapes: [{ type: 'circle', x: 0, y: 0, radius: 200 }],
    polygonTree: { testPoint: () => true }, elevation: { bottom: null, top: null },
    updateSource(data) { Object.assign(this, data); } };
  const sphere = geo.prepare(sphereDoc, sphereActivity);
  eq([sphere.bottom, sphere.top], [10,30], 'sphere is centred on committed token top');
  sphereActivity.regionBehavior = { templateOrigin: 'eye' };
  caster.document.flags['midi-qol'] = { visionSourceHeight: 25 };
  const eye = geo.prepare(sphereDoc, sphereActivity);
  eq([eye.bottom,eye.top], [2.5,22.5], 'per-activity eye origin respects per-token eye-height override');
  geo.initializeElevation(sphereDoc,sphereActivity);
  eq([sphereDoc.elevation.bottom,sphereDoc.elevation.top],[2.5,22.5], 'preview has a finite initial native band');
  sphereDoc.elevation = { bottom: 7.5, top: 27.5 };
  geo.initializeElevation(sphereDoc,sphereActivity);
  eq([sphereDoc.elevation.bottom,sphereDoc.elevation.top],[7.5,27.5], 'manual elevation is not reset on subsequent pointer updates');
  sphereDoc.shapes[0].radius = 400;
  geo.initializeElevation(sphereDoc,sphereActivity);
  eq([sphereDoc.elevation.bottom,sphereDoc.elevation.top],[-2.5,37.5], 'automatic height follows changing radius and retains manual origin');
  delete global.MidiQOL;

  const { createTimedCastCompatibility } = await load('compat/timed-cast.js');
  let nativeUses = 0, midiUses = 0;
  const hooks = new Map();
  global.Hooks = { on(name,callback) { hooks.set(name,callback); return name; }, off(name) { hooks.delete(name); } };
  class Native { async use(usage) {
    nativeUses++; eq(usage.workflow, undefined, 'start cannot retain an old Midi workflow');
    hooks.get('dnd5e.preActivityConsumption')(this, usage);
    const message = await this._createUsageMessage({ data: { system: { deltas: { consumed: 1 } } } });
    eq(message.system.deltas.consumed,1,'native consumption deltas remain available');
    return { updates: {}, effects: [] };
  } }
  class Midi extends Native {
    async use() { midiUses++; throw new Error('Full Midi workflow started too early'); }
    async _createUsageMessage() { throw new Error('Midi emanation preparation started during countdown'); }
  }
  global.dnd5e = { documents: { activity: { UtilityActivity: Native } } };
  const timed = createTimedCastCompatibility(); timed.install();
  const timedActivity = new Midi();
  await timed.start(timedActivity, { workflow: {}, midiOptions: {}, dioTimedCastStage: { phase: 'start', key: 'test' } }, {}, {});
  eq(Object.hasOwn(timedActivity,'_createUsageMessage'),false,'temporary adapter method restored');
  eq(hooks.size,0,'scoped consumption hook removed');
  eq([nativeUses,midiUses],[1,0], 'long-cast start uses public native consumption and never starts Midi rolls');
  console.log(`PASS: ${tests} compatibility scenarios: use identities, concentration timing, native/fallback controllers, expiry events, authority, bounded checks, committed distances, origin height and timed-cast stages.`);
})().catch(error => { console.error(error); process.exitCode = 1; });
