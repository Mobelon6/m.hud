'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const vm = require('node:vm');
const fs = require('node:fs');
const { loadRuntimeSource } = require('./load-runtime-source.cjs');
const source = loadRuntimeSource(path.resolve(__dirname, '..'));
const calls = [];
const context = vm.createContext({
  console, structuredClone,
  CONFIG: { DND5E: { activityTypes: {} } },
  Hooks: { once() {}, on() {} }, window: { addEventListener() {} },
  ui: { notifications: { warn() {} } },
  game: { actors: new Map(), i18n: { lang: 'en', localize: key => key }, settings: { get: () => ({ enabled: true }) }, user: { id: 'player', isGM: false } }
});
vm.runInContext(`${source}
  actorLayout = actor => actor.layout;
  runHudUse = async (_kind, callback, options) => {
    uiState.pendingHandUse = null; // replacing a previous use must not discard this hand's context
    uiState.hudUseSession = { id: 'test', callbackSettled: false };
    return callback();
  };
  timedCastDuration = () => null;
  globalThis.api = { useHandSlot, prepareHudActivityUse, prepareHudAttackKind, applyAmbidextrousOffhandDamage, installDioActivityTargetBridge, uiState };
`, context);
const api = context.api;
class Activity {
  async use(usage = {}, dialog = {}) {
    calls.push({ activity: this.id, usage, dialog });
    if (this.type === 'attack') {
      const config = { subject: this, attackMode: this.initialAttackMode, rolls: [{ options: {} }] };
      const attackDialog = { options: {} };
      api.prepareHudAttackKind(config, attackDialog);
      calls.at(-1).attack = config;
      calls.at(-1).attackDialog = attackDialog;
    }
    return { used: this.id };
  }
}
context.CONFIG.DND5E.activityTypes = { attack: { documentClass: Activity }, utility: { documentClass: Activity } };
api.installDioActivityTargetBridge();
api.installDioActivityTargetBridge();
const actor = { id: 'actor', isOwner: true, layout: { hands: { main: 'weapon', off: 'weapon' } }, getFlag: () => false };
let chosen, cancelled = false;
const weapon = {
  id: 'weapon', type: 'weapon', actor, isOwner: true, isEmbedded: true,
  system: { equipped: true, attackModes: [{ value: 'oneHanded' }, { value: 'offhand' }] },
  async use(config, dialog) {
    calls.push({ choice: true, config });
    if (cancelled) return undefined;
    return chosen.use(config, dialog);
  }
};
const make = (id, type, target = { affects: { type: 'self' }, template: {} }) => Object.assign(new Activity(), {
  id, type, target, item: weapon, actor, canUse: true
});
const attack = make('attack', 'attack', { affects: { type: 'creature' }, template: {} });
const fly = make('fly', 'utility');
const slow = make('slow', 'save', { affects: { type: 'creature', choice: true }, template: { type: 'cube' } });
weapon.system.activities = new Map([attack, fly, slow].map(a => [a.id, a]));
actor.items = new Map([[weapon.id, weapon]]);
context.game.actors.set(actor.id, actor);
(async () => {
  chosen = fly;
  await api.useHandSlot(actor, 'off');
  assert.equal(calls.at(-2).choice, true, 'hand click delegates to native item activity selection');
  assert.equal(calls.at(-1).activity, 'fly', 'spell/utility is reachable from either hand');
  assert.equal(calls.at(-1).usage.attackMode, undefined, 'offhand mode never leaks into a weapon spell');
  assert.equal(api.uiState.pendingHandUse, null);
  chosen = attack;
  await api.useHandSlot(actor, 'off');
  assert.equal(calls.at(-1).usage.attackMode, undefined, 'second slot does not force offhand into Activity.use');
  assert.equal(calls.at(-1).usage.midiOptions?.workflowOptions?.attackMode, undefined, 'second slot does not force Midi workflow mode');
  assert.equal(calls.at(-1).attack.rolls[0].options.attackMode, 'offhand', 'second slot initially selects Bonus without locking the form');
  assert.equal(calls.at(-1).attackDialog.options.attackModeOptions.length, 2, 'both choices are available without locking the native form');
  assert.equal(api.uiState.pendingHandUse, null, 'matching attack consumes hand context');
  await api.useHandSlot(actor, 'main');
  assert.equal(calls.at(-1).usage.attackMode, undefined);
  assert.equal(calls.at(-1).attack.rolls[0].options.attackMode, 'oneHanded', 'main slot initially selects Action');

  // Natural NPC attacks offer both choices without Light. The shortcut slot
  // sets the initial value but must not constrain the native option list.
  const clawWeapon = { ...weapon, id: 'claws', system: { equipped: true, type: { value: 'natural' }, attackModes: [{ value: 'oneHanded' }] } };
  const claws = Object.assign(new Activity(), { id: 'claws-attack', type: 'attack', attack: { type: { classification: 'weapon' } }, target: attack.target, item: clawWeapon, actor, canUse: true });
  claws.initialAttackMode = 'offhand';
  clawWeapon.system.activities = new Map([[claws.id, claws]]);
  actor.items.set(clawWeapon.id, clawWeapon); actor.layout.hands.off = clawWeapon.id;
  context.game.user.isGM = true;
  chosen = claws;
  const beforeClaws = calls.length;
  await api.useHandSlot(actor, 'off');
  assert.equal(calls.length, beforeClaws + 2, 'natural attack must actually reach the native picker and Activity');
  assert.equal(calls.at(-1).activity, 'claws-attack');
  assert.equal(calls.at(-1).usage.attackMode, undefined);
  assert.equal(calls.at(-1).attack.attackMode, 'offhand', 'natural NPC attack in second slot initially selects Bonus');
  assert.equal(calls.at(-1).attackDialog.options.attackModeOptions.some(o => o.value === 'offhand'), true, 'Bonus is an explicit optional choice for natural attacks');
  actor.layout.hands.main = clawWeapon.id;
  await api.useHandSlot(actor, 'main');
  assert.equal(calls.at(-1).attack.attackMode, 'oneHanded', 'main slot initially selects Action despite a stale offhand mode');
  actor.layout.hands.main = weapon.id;
  context.game.user.isGM = false;
  actor.layout.hands.off = weapon.id; chosen = attack;
  cancelled = true;
  await api.useHandSlot(actor, 'off');
  assert.equal(api.uiState.pendingHandUse, null, 'cancelled native picker cannot affect later attacks');
  cancelled = false;
  const beforeUnequip = calls.length;
  weapon.system.equipped = false;
  await api.useHandSlot(actor, 'off');
  assert.equal(calls.length, beforeUnequip, 'a stale HUD entry cannot launch unequipped weapon use');
  weapon.system.equipped = true;

  for (const isGM of [false, true]) {
    context.game.user.isGM = isGM;
    for (const enabled of [false, true]) {
      context.game.settings.get = () => ({ enabled });
      const original = { midiOptions: { workflowOptions: { targetConfirmation: 'never', autoRollDamage: false } } };
      const [prepared] = api.prepareHudActivityUse(slow, [original]);
      assert.equal(prepared.midiOptions.workflowOptions.targetConfirmation, 'always', 'Choose Targets overrides client suppression');
      assert.equal(prepared.midiOptions.workflowOptions.autoRollDamage, false);
      assert.equal(original.midiOptions.workflowOptions.targetConfirmation, 'never', 'caller options are not mutated');
      await slow.use(prepared);
      assert.equal(calls.at(-1).usage.midiOptions.workflowOptions.targetConfirmation, 'always');
    }
  }
  const normal = { target: { affects: { type: 'creature' }, template: { type: 'cube' } } };
  const unchanged = { midiOptions: { workflowOptions: { targetConfirmation: 'never' } } };
  assert.equal(api.prepareHudActivityUse(normal, [unchanged])[0], unchanged, 'ordinary AoE policy stays native');
  normal.target.affects.choice = true; normal.target.affects.type = 'self';
  assert.equal(api.prepareHudActivityUse(normal, [unchanged])[0], unchanged, 'self targeting needs no selection');
  normal.target.affects.type = 'creature'; normal.type = 'summon';
  assert.equal(api.prepareHudActivityUse(normal, [unchanged])[0], unchanged, 'summons keep their own placement policy');

  const damage = { subject: attack, attackMode: 'offhand', rolls: [{ base: true, parts: ['1d8'], data: { mod: 5 } }] };
  api.applyAmbidextrousOffhandDamage(damage);
  assert.deepEqual(damage.rolls[0].parts, ['1d8'], 'normal offhand damage remains native');
  actor.getFlag = () => true;
  api.applyAmbidextrousOffhandDamage(damage);
  api.applyAmbidextrousOffhandDamage(damage);
  assert.deepEqual(damage.rolls[0].parts, ['1d8', '@mod'], 'custom ambidextrous exception is preserved once');
  actor.layout.hands.off = 'other-weapon';
  damage.rolls[0].parts = ['1d8'];
  api.applyAmbidextrousOffhandDamage(damage);
  assert.deepEqual(damage.rolls[0].parts, ['1d8', '@mod'], 'chosen offhand attack honors the feature independently of its HUD slot');
  damage.attackMode = 'oneHanded'; damage.rolls[0].parts = ['1d8'];
  api.applyAmbidextrousOffhandDamage(damage);
  assert.deepEqual(damage.rolls[0].parts, ['1d8'], 'normal action does not receive offhand-only damage adjustments');

  const css = fs.readFileSync(path.join(__dirname, '../styles/hud.css'), 'utf8');
  assert.match(css, /\.dio-hud-portrait-panel:has\(\.dio-hud-status-menu\)\s*\{\s*z-index: 100060/);
  assert.match(css, /\.dio-hud-popover\.dio-hud-status-menu\s*\{[^}]*z-index: 100060/);
  assert.match(css, /\.dio-hud-radial button b\s*\{[^}]*color: #ee9b3a/);
  assert.match(css, /button\[data-roll-panel="skills"\]\s*\{\s*color: #392919/);
  console.log('PASS: native activity choice, editable main/off slot defaults, NPC natural attacks, GM/player area options and HUD style invariants');
})().catch(error => { console.error(error); process.exitCode = 1; });
