'use strict';
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { loadAreaCompatibilitySource } = require('./load-runtime-source.cjs');

// Models public placement boundaries, not Foundry rendering or a running Midi
// workflow. The upstream-source reproduction is maintained outside the module.
const plain = value => JSON.parse(JSON.stringify(value));
const activity = { uuid: 'Actor.A.Item.I.Activity.S', item: { uuid: 'Actor.A.Item.I' },
  target: { template: { type: 'sphere', size: 10, units: 'ft', count: 2 } } };
const circle = x => ({ type: 'circle', x, y: 0, radius: 200 });
let adapter, input, midi = false, begins = 0;
class Native {
  static async fromActivity(subject, options) {
    assert.equal(adapter.getContext().activity, subject);
    if (options?.fail) throw new Error('placement cancelled by error');
    if (options?.cancel) return null;
    if (options?.attached) {
      const shape = { type: 'emanation', radius: 100, base: { type: 'token', x: 0, y: 0, width: 1, height: 1, shape: 0 } };
      const source = { shapes: [shape], attachment: { token: 'C' }, elevation: { bottom: 50, top: 60 } };
      adapter.capture({ document: { ...source, toObject: () => source } });
      const committed = structuredClone(shape);
      Object.assign(committed.base, context.canvas.scene.tokens.get('C'));
      const data = [{ shapes: [committed], attachment: { token: 'C' } }];
      adapter.createRegions(subject, data);
      return data;
    }
    for (const { shape, bottom, top } of input) {
      const source = { shapes: [shape], elevation: { bottom, top, topInclusive: true } };
      adapter.capture({ document: { ...source, toObject: () => source } });
    }
    // DnD5e 6 drops preview elevation and combines unattached shapes here.
    const data = [{ shapes: input.map(p => ({ ...p.shape, token: undefined })),
      flags: { dnd5e: { activity: subject.uuid, item: subject.item.uuid, origin: 'Scene.S.Token.C' },
        foreign: { preserve: 42 } }, restriction: { movement: true } }];
    adapter.createRegions(subject, data);
    return data;
  }
}
const context = vm.createContext({ foundry: { utils: { deepClone: structuredClone } },
  canvas: { scene: { tokens: new Map([['C', { x: 300, y: 400, width: 2, height: 2, shape: 1 }]]) } },
  game: { system: { canvas: { TemplatePlacement: Native } }, modules: { get: () => ({ active: midi }) } },
  fromUuidSync: uuid => uuid === activity.uuid ? activity : null });
vm.runInContext(loadAreaCompatibilitySource(), context);
context.geometry = { prepare: document => document.elevation };
context.onBegin = () => begins++;
adapter = vm.runInContext('createDnd5eAreaCompatibility({geometry, onBegin})', context);
assert.equal(adapter.install(), true);
const installed = Native.fromActivity;
assert.equal(adapter.install(), true);
assert.equal(Native.fromActivity, installed, 'ready/repeated installation does not add wrappers');

(async () => {
  input = [{ shape: circle(0), bottom: 20, top: 40 }, { shape: circle(500), bottom: 20, top: 40 }];
  let result = await Native.fromActivity(activity);
  assert.equal(result.length, 1, 'native mode can combine equal bands');
  assert.equal(result[0].shapes.length, 2);
  assert.deepEqual(plain(result[0].elevation), { bottom: 20, top: 40, topInclusive: true });
  assert.deepEqual(plain(result[0].flags['dio-combat-hud'].areaVolume), { type: 'sphere', size: 10, units: 'ft' });
  assert.equal(result[0].flags.foreign.preserve, 42);
  assert.equal(result[0].restriction.movement, true);
  assert.equal(adapter.getContext(), null, 'the native placement context ends after completion');

  input[1].bottom = -10; input[1].top = 10;
  result = await Native.fromActivity(activity);
  assert.equal(result.length, 2, 'a single Region cannot represent different height bands');
  assert.deepEqual(result.map(r => plain(r.elevation)), [
    { bottom: 20, top: 40, topInclusive: true }, { bottom: -10, top: 10, topInclusive: true }]);
  midi = true; input[1].bottom = 20; input[1].top = 40;
  result = await Native.fromActivity(activity);
  assert.equal(result.length, activity.target.template.count, 'Midi counts separate placed Region documents');
  assert.equal(result.every(r => r.shapes.length === 1), true);
  midi = false;
  assert.equal(await Native.fromActivity(activity, { cancel: true }), null);
  assert.equal(adapter.getContext(), null);
  await assert.rejects(Native.fromActivity(activity, { fail: true }), /placement cancelled/);
  assert.equal(adapter.getContext(), null, 'exceptions do not leak context into the next cast');
  result = await Native.fromActivity(activity, { attached: true });
  assert.deepEqual(plain(result[0].elevation), { bottom: 50, top: 60, topInclusive: true },
    'native emanation base expansion from the attached Token preserves the captured height');
  assert.equal(result[0].attachment.token, 'C');

  // No captured placement: foreign/programmatic data keeps its own band.
  const foreign = [{ shapes: [circle(99)], elevation: { bottom: 7, top: 12 }, flags: { foreign: true } }];
  adapter.createRegions(activity, foreign);
  assert.deepEqual(plain(foreign[0].elevation), { bottom: 7, top: 12 });
  assert.equal(foreign[0].flags.foreign, true);
  assert.equal(foreign[0].flags['dio-combat-hud'].areaVolume.type, 'sphere');
  const matches = (document, subject = activity) => context.areaActivityMatches(document, subject);
  assert.equal(matches({ flags: { dnd5e: { activity: activity.uuid, item: activity.item.uuid, origin: 'Scene.S.Token.C' } } }), true,
    'new activity/item flags associate the area despite token origin');
  assert.equal(matches({ flags: { dnd5e: { origin: activity.uuid } } }), true, 'legacy activity origin remains supported');
  assert.equal(matches({ flags: { dnd5e: { origin: activity.item.uuid } } }), true);
  assert.equal(matches({ flags: { dnd5e: { origin: 'Scene.S.Token.C' } } }), false, 'caster origin alone does not associate unrelated areas');
  assert.equal(matches(result[0], { uuid: 'Actor.B.Item.J.Activity.T', item: { uuid: 'Actor.B.Item.J' } }), false);
  assert.equal(context.areaTemplateMetadata(result[0]).type, 'sphere');
  assert.equal(context.areaTemplateMetadata({ flags: { dnd5e: { activity: activity.uuid } } }).type, 'sphere',
    'existing DnD5e 6 Regions resolve semantic geometry through the public activity UUID');
  assert.equal(context.areaTemplateMetadata({ flags: { dnd5e: { activity: 'missing' } } }), null);
  assert.equal(begins, 6);

  // Prefer libWrapper when its public DnD5e namespace is available.
  let registration;
  context.game.dnd5e = context.game.system;
  context.libWrapper = { register: (...args) => { registration = args; } };
  const second = vm.runInContext('createDnd5eAreaCompatibility({geometry})', context);
  assert.equal(second.install(), true);
  assert.equal(registration[1], 'game.dnd5e.canvas.TemplatePlacement.fromActivity');
  assert.equal(registration[3], 'WRAPPER');
  console.log('PASS: DnD5e 6 public placement context, height persistence, semantic metadata, multi-area Midi document counts, legacy identity and cancellation');
})().catch(error => { console.error(error); process.exitCode = 1; });
