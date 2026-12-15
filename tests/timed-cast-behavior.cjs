'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'scripts/main.js'), 'utf8');
function block(start, end) {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from);
  assert.ok(from >= 0 && to > from, `${start} must be present`);
  return source.slice(from, to);
}

const calls = [];
const hooks = new Map();
const game = {
  time: { worldTime: 1000 }, combat: null, user: { id: 'owner' },
  i18n: { localize: key => key === 'DIOHUD.Cast.Prefix' ? 'Каст' : key },
  settings: { get: () => ({ enabled: false }) }
};
const context = vm.createContext({
  prepareHudActivityUse: (_activity, args) => args,
  timedCastCompatibility: { start: (activity, ...args) => Activity.prototype.nativeUse.apply(activity, args) },
  areaLifecycle: { begin() {} },
  game, console, MODULE_ID: 'dio-combat-hud', TIMED_CAST_FLAG: 'timedCast',
  TIMED_CAST_STAGE: 'dioTimedCastStage', Hooks: { on: (name, callback) => hooks.set(name, callback) },
  CONFIG: { DND5E: { activityTypes: {} } },
  ui: { notifications: { warn: key => calls.push(['warn', key]), error: key => calls.push(['error', key]) } },
  uiState: { hudUseSession: null },
  localize: key => game.i18n.localize(key),
  nativeEffectStart: () => ({ time: game.time.worldTime }),
  collectionContents: c => [...(c?.values?.() ?? c ?? [])],
  effectIsCurrentDocument: e => Boolean(e && e.parent?.effects?.get(e.id) === e),
  effectIsConcentrationLifecycle: e => Boolean(e?.statuses?.has('concentrating')),
  syncEffectTimerRegistryMembership: () => {},
  hudActivityNeedsTargetPreflight: () => false,
  hudMidiTargetConfirmationEnabled: () => false,
  hudActivityWorkflowIdentityMatches: () => false,
  beginHudUseSession: () => ({ targetPromptSeen: false }),
  clearHudSpellPlacementRange: () => {},
  scheduleHudUseTargetCleanup: () => {},
  isHudUseSessionActive: () => false,
  refreshNativeEffectDuration: effect => effect.duration,
  effectDurationExpired: effect => effect.duration.remaining <= 0,
  effectDurationSourceConfig: effect => ({ value: effect.duration.value, unit: effect.duration.units }),
  effectActor: effect => effect.parent,
  actorItemById: (actor, id) => actor?.items.get(id),
  getActivity: (item, id) => item?.system.activities.get(id),
  releasingTimedCastActivities: new Set(),
  completingTimedCastEffects: new Set(),
  startingTimedCasts: new Map(),
  timedCastStartChoices: new Map(),
  beginHudSpellPlacementRange: () => {},
  dioWrappedActivityClasses: new WeakSet()
});

vm.runInContext([
  block('function timedCastDuration(activity)', 'function kindFromActivation('),
  block('async function beginTimedCast(activity, useArgs = [])', '// DnD5e\'s preUseActivity hook'),
  block('function timedCastEffectFinished(effect)', 'function effectDurationSourceConfig('),
  block('function installDioActivityTargetBridge()', 'function onHudUseEscape('),
  block('Hooks.on("dnd5e.preUseActivity"', 'Hooks.on("dnd5e.preRollAttack"'),
  'globalThis.cast = { timedCastDuration, beginTimedCast, completeTimedCastEffect, installDioActivityTargetBridge, runHudUse };'
].join('\n'), context);

class Activity {
  async use(usage = {}, dialog = {}) {
    const stage = usage.dioTimedCastStage?.phase;
    if (!stage) { calls.push(['use', this.id]); return 'used'; }
    const config = { ...usage, spell: { slot: usage.spell?.slot ?? 'spell4' }, scaling: false };
    hooks.get('dnd5e.preUseActivity')(this, config);
    calls.push(['dialog', this.id, stage, dialog.options?.classes, config.scaling]);
    if (this.cancelNext) { this.cancelNext = false; return undefined; }
    // A spell-point extension may alter the checkboxes when the dialog closes.
    config.consume = { spellSlot: true, spellPoints: true };
    hooks.get('dnd5e.preActivityConsumption')(this, config);
    calls.push(['consumption', this.id, stage, config.consume]);
    if (config.consume !== false) this.actor.spellPoints -= 6;
    if (stage === 'start') {
      const deltas = { actor: [{ keyPath: 'spellPoints', delta: -6 }] };
      hooks.get('dnd5e.postActivityConsumption')(this, config, { data: { system: { deltas } } });
      if (this.noEffect) return { updates: {}, effects: [] };
      const effect = await this.actor.beginConcentrating(this);
      return { updates: {}, effects: [...(this.otherEffects ?? []), effect],
        message: { system: { concentration: this.wrongId ? 'not-created' : effect.id } } };
    }
    return { updates: {}, effects: [] };
  }
}
Activity.prototype.nativeUse = Activity.prototype.use;
context.CONFIG.DND5E.activityTypes = { utility: { documentClass: Activity } };
context.cast.installDioActivityTargetBridge();

function buildActivity(id, ownActivation, itemActivation) {
  const actor = { uuid: `Actor.${id}`, id, isOwner: true, items: new Map(), effects: new Map(), spellPoints: 20 };
  const effect = {
    id: `effect-${id}`, uuid: `${actor.uuid}.ActiveEffect.effect-${id}`,
    parent: actor, flags: {}, statuses: new Set(['concentrating']), duration: { value: 0, remaining: 0 },
    async update(data) {
      this.name = data.name;
      this.duration = { value: data['duration.value'], units: data['duration.units'], remaining: data['duration.value'], expiry: data['duration.expiry'], expired: false };
      this.flags['dio-combat-hud'] = { timedCast: data['flags.dio-combat-hud.timedCast'] };
      this.start = data.start;
      calls.push(['updated', this.name]);
    }
  };
  actor.beginConcentrating = async selected => {
    calls.push(['concentration', selected.id]);
    actor.effects.set(effect.id,effect);
    return effect;
  };
  actor.endConcentration = async e => { calls.push(['end', id]); actor.effects.delete(e.id); return [e]; };
  const item = { id: `item-${id}`, name: `Spell ${id}`, type: 'spell', actor,
    isOwner: true, isEmbedded: true, system: { activation: itemActivation, activities: new Map() } };
  actor.items.set(item.id, item);
  const activity = Object.assign(new Activity(), { id, item, actor, activation: ownActivation, canUse: true, type: 'utility' });
  activity.refund = async deltas => { actor.spellPoints -= deltas.actor[0].delta; calls.push(['refund',id]); };
  item.system.activities.set(id, activity);
  return { actor, activity, effect };
}

(async () => {
  const first = buildActivity('minute', { type: 'minute', value: 1 }, { type: 'action', value: 1 });
  const inherited = buildActivity('inherited', { type: '' }, { type: 'hour', value: 2 });
  assert.deepEqual(JSON.parse(JSON.stringify(context.cast.timedCastDuration(inherited.activity))), { value: 2, units: 'hours' });
  assert.equal(context.cast.timedCastDuration(buildActivity('quick', { type: 'action' }, {}).activity), null);
  assert.equal(context.cast.timedCastDuration(buildActivity('invalid', { type: 'day', value: 0 }, {}).activity), null);
  const quick = buildActivity('immediate', { type: 'action' }, {});
  assert.equal(await quick.activity.use(), 'used', 'ordinary actions keep their native use path');
  assert.equal(calls.filter(call => call[0] === 'concentration').length, 0);

  const started = await context.cast.runHudUse('spell', () => first.activity.use(), { activity: first.activity });
  assert.equal(started, first.effect);
  assert.equal(first.effect.name, 'Каст: Spell minute');
  assert.equal(first.effect.duration.units, 'minutes');
  assert.equal(first.effect.start.time, 1000);
  assert.equal(first.effect.flags['dio-combat-hud'].timedCast.activityId, 'minute');
  assert.equal(first.effect.flags['dio-combat-hud'].timedCast.userId, 'owner');
  assert.equal(first.actor.spellPoints, 14, 'resource is spent when the cast begins');
  assert.equal(first.effect.flags['dio-combat-hud'].timedCast.spellSlot, 'spell4');
  assert.ok(calls.some(call => call[0] === 'dialog' && call[1] === 'minute' && call[2] === 'start'));

  assert.equal(await context.cast.completeTimedCastEffect(first.effect, 'owner'), false, 'early deletion cancels');
  assert.equal(calls.filter(call => call[0] === 'use' && call[1] === 'minute').length, 0);
  first.effect.duration.remaining = 0;
  assert.equal(await context.cast.completeTimedCastEffect(first.effect, 'other'), false, 'other clients cannot duplicate completion');
  assert.equal(await context.cast.completeTimedCastEffect(first.effect, 'owner'), true, 'expired concentration invokes original Activity');
  assert.equal(first.actor.spellPoints, 14, 'resource cannot be spent again on release');
  assert.deepEqual(calls.filter(call => call[0] === 'consumption' && call[1] === 'minute' && call[2] === 'release').map(call => call[3]), [false]);
  assert.ok(calls.some(call => call[0] === 'dialog' && call[2] === 'release'
    && call[3].includes('dio-timed-cast-release') && call[4] === 0));
  const spellPointCheckbox = { type: 'checkbox', checked: true, disabled: false };
  const slotCheckbox = { type: 'checkbox', checked: true, disabled: false };
  const consumption = {
    querySelector: () => ({ textContent: 'DND5E.USAGE.SECTION.Consumption' }),
    querySelectorAll: () => [spellPointCheckbox, slotCheckbox]
  };
  hooks.get('renderApplicationV2')({
    options: { classes: ['dio-timed-cast-release'] },
    element: { querySelectorAll: selector => selector === 'fieldset' ? [consumption] : [slotCheckbox] },
    addEventListener: () => {}
  });
  assert.equal(spellPointCheckbox.checked, false, 'extension checkbox is visibly cleared');
  assert.equal(spellPointCheckbox.disabled, true, 'extension checkbox cannot be checked on release');
  assert.equal(slotCheckbox.disabled, true);
  assert.equal(calls.filter(call => call[0] === 'concentration').length, 1, 'completion does not begin casting again');
  assert.equal(await context.cast.completeTimedCastEffect(first.effect, 'owner'), false, 'repeat hook cannot cast twice');

  const canceled = buildActivity('canceled', { type: 'minute', value: 1 }, {});
  canceled.activity.cancelNext = true;
  assert.equal(await canceled.activity.use(), null);
  assert.equal(canceled.actor.spellPoints, 20, 'canceling the initial dialog spends nothing');

  const direct = await inherited.activity.use();
  assert.equal(direct, inherited.effect, 'native sheet use also starts the cast');
  assert.equal(inherited.effect.duration.value, 2);
  assert.equal(inherited.actor.spellPoints, 14);
  inherited.effect.disabled = true;
  inherited.effect.duration.remaining = 0;
  assert.equal(await context.cast.completeTimedCastEffect(inherited.effect, 'owner'), false, 'disabled concentration cancels');

  const withoutDerivedDuration = buildActivity('fallback', { type: 'day', value: 1 }, {});
  await withoutDerivedDuration.activity.use();
  withoutDerivedDuration.effect.duration.remaining = Number.NaN;
  game.time.worldTime += 86400;
  assert.equal(await context.cast.completeTimedCastEffect(withoutDerivedDuration.effect, 'owner'), true,
    'stored native timer completes even when a deleted document has no derived remaining value');
  assert.equal(withoutDerivedDuration.actor.spellPoints, 14);

  const delegated = buildActivity('delegated', { type: 'minute', value: 1 }, {});
  delegated.actor.testUserPermission = user => user.id === 'owner';
  game.users = new Map([['owner', { id: 'owner', active: true }], ['gm', { id: 'gm', active: true, isGM: true }]]);
  await delegated.activity.use();
  delegated.effect.duration.remaining = 0;
  game.user.id = 'gm';
  assert.equal(await context.cast.completeTimedCastEffect(delegated.effect, 'gm'), false,
    'the expiring GM does not open another player’s completion dialog');
  game.user.id = 'owner';
  assert.equal(await context.cast.completeTimedCastEffect(delegated.effect, 'gm'), true,
    'the online owner completes the cast even when the GM expired its effect');
  assert.equal(delegated.actor.spellPoints, 14);

  const mixed = buildActivity('mixed-results', { type: 'minute', value: 1 }, {});
  const old = { id:'old',uuid:'Actor.mixed-results.ActiveEffect.old',parent:mixed.actor,statuses:new Set(['concentrating']),async update(){throw Error('wrong effect');} };
  mixed.actor.effects.set(old.id,old);
  mixed.activity.otherEffects=[old, {id:'foreign',uuid:'Actor.foreign.ActiveEffect.f',parent:{},statuses:new Set(['concentrating']),async update(){throw Error('foreign effect');}}];
  assert.equal(await mixed.activity.use(),mixed.effect);
  assert.equal(old.flags,undefined);
  assert.equal(mixed.actor.spellPoints,14);
  const none=buildActivity('no-effect',{type:'minute',value:1},{});
  none.activity.noEffect=true;
  assert.equal(await none.activity.use(),null);
  assert.equal(none.actor.spellPoints,20,'post-consumption deltas refund without a message');
  const veto=buildActivity('veto-timer',{type:'minute',value:1},{});
  veto.effect.update=async()=>{};
  await assert.rejects(()=>veto.activity.use(),/timer was not committed/);
  assert.equal(veto.actor.effects.size,0);
  assert.equal(veto.actor.spellPoints,20);
  const survived=buildActivity('survived',{type:'minute',value:1},{});
  const update=survived.effect.update;
  survived.effect.update=async function(data){await update.call(this,data);throw Error('ambiguous timer write');};
  survived.actor.endConcentration=async()=>{throw Error('cleanup veto');};
  await assert.rejects(()=>survived.activity.use(),/ambiguous timer write/);
  assert.equal(survived.actor.effects.size,1);
  assert.equal(survived.actor.spellPoints,14,'surviving marked cast must remain paid');
  console.log('PASS: timed-cast-behavior.cjs');
})().catch(error => { console.error(error); process.exitCode = 1; });
