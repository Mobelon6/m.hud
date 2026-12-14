'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { sanitizeModuleSource } = require('./load-runtime-source.cjs');
const context = vm.createContext({ console, game: { system: { applications: { dice: {} } } } });
vm.runInContext(sanitizeModuleSource(fs.readFileSync(path.join(__dirname, '../scripts/attack-kind/index.js'), 'utf8')), context);
const api = vm.runInContext('createAttackKindSelector({localize: key => key})', context);
const kindName = 'dioCombatHudAttackKind';
const modes = [{ value: 'oneHanded' }, { value: 'twoHanded' }, { value: 'offhand' }, { rule: true }, { value: 'thrown' }, { value: 'thrown-offhand' }];
const subject = { type: 'attack', attack: { type: { classification: 'weapon' } }, item: { type: 'weapon', system: { type: { value: 'simpleM' }, attackModes: modes } } };

// Minimal native-form model. It exercises real selector handlers and the
// DnD5e 5.3.3 public contract: build hook BEFORE native options.buildConfig;
// delegated change AFTER capture; configure returns roll.options to Midi.
class Select {
  constructor(name, options = []) { this.name = name; this.options = options; this.value = options[0]?.value ?? ''; }
  replaceChildren(...options) { this.options = options; this.value = options[0]?.value ?? ''; }
  closest() { return this.group; }
}
class Group {
  constructor(name, options) { this.dataset = {}; this.select = new Select(name, options); this.select.group = this; this.label = { textContent: name, htmlFor: name }; }
  querySelector(selector) { return selector === 'label' ? this.label : selector.includes(`name="${this.select.name}"`) ? this.select : null; }
  cloneNode() { const clone = new Group(this.select.name, this.select.options.map(o => ({ ...o }))); clone.select.value = this.select.value; return clone; }
  after(group) { const root = this.parentElement; const i = root.groups.indexOf(this); root.groups.splice(i + 1, 0, group); group.parentElement = root; }
  remove() { const root = this.parentElement; if (root) { root.groups = root.groups.filter(g => g !== this); this.parentElement = null; } }
}
class Root {
  constructor(groups) { this.groups = groups; groups.forEach(g => g.parentElement = this); this.listeners = new Set(); this.ownerDocument = { createElement: () => ({}) }; }
  querySelector(selector) { for (const g of this.groups) { const result = g.querySelector(selector); if (result) return result; } return null; }
  contains(group) { return this.groups.includes(group); }
  addEventListener(_name, listener, capture) { assert.equal(capture, true); this.listeners.add(listener); }
  removeEventListener(_name, listener, capture) { assert.equal(capture, true); this.listeners.delete(listener); }
}
function process(mode = 'oneHanded', workflow = { attackMode: 'unchanged-until-confirm' }) {
  return { subject, attackMode: mode, workflow, rolls: [{ options: { advantageMode: 1 } }], ammunition: 'arrows', mastery: 'slow' };
}
let id = 0;
class NativeDialog {
  constructor(config, dialog = { options: { attackModeOptions: modes } }) {
    this.id = `attack-${++id}`; this.config = config; this.options = dialog.options;
    this.rollMode = new Group('rollMode', [{ value: 'publicroll' }, { value: 'gmroll' }]);
    this.attackMode = new Group('attackMode', this.options.attackModeOptions.filter(o => o.value));
    this.attackMode.select.value = config.attackMode;
    this.element = new Root([this.attackMode, this.rollMode]);
    this.positions = []; this.formulas = [];
    this.build(null); // Native constructor builds before the first render.
  }
  setPosition(options) { this.positions.push(options); }
  build(formData) {
    const roll = { parts: [], options: { ...this.config.rolls[0].options } };
    api.onBuild(this, roll, formData);
    // Native AttackActivity._buildAttackConfig contract: its final mode comes
    // from FormData, and other fields stay independent of handedness.
    roll.options.attackMode = formData?.get('attackMode') ?? this.config.attackMode;
    roll.options.ammunition = formData?.get('ammunition') ?? this.config.ammunition;
    roll.options.mastery = formData?.get('mastery') ?? this.config.mastery;
    roll.parts = ['1d20', '@mod', '@prof'];
    const situational = formData?.get('roll.0.situational'); if (situational) roll.parts.push(situational);
    this.roll = roll; this.formulas.push(roll);
  }
  change(name, value) {
    const target = this.element.querySelector(`select[name="${name}"]`); target.value = value;
    for (const listener of this.element.listeners) listener({ target });
    const formData = new Map(this.element.groups.map(g => [g.select.name, g.select.value]));
    formData.set('ammunition', 'silver-arrows'); formData.set('mastery', 'vex'); formData.set('roll.0.situational', '2');
    this.build(formData); // Core receives the same change after capture.
    api.onRender(this); // Native partial formulas render also emits render hook.
  }
  confirm() {
    // Midi-QOL v14.0.13 takes the final native roll.options.attackMode.
    this.config.workflow.attackMode = this.roll.options.attackMode;
    api.onClose(this);
    return this.roll;
  }
  cancel() { api.onClose(this); this.roll = null; }
}
context.game.system.applications.dice.AttackRollConfigurationDialog = NativeDialog;

const initial = process('offhand'); const options = { options: { attackModeOptions: modes } };
assert.equal(api.prepare(initial, options, { defaultKind: 'bonus' }), true);
assert.deepEqual(JSON.parse(JSON.stringify(options.options.attackModeOptions)), modes, 'complete native option list including separators is preserved');
assert.notEqual(options.options.attackModeOptions, modes, 'dialog options are copied without modifying the Item array');
const first = new NativeDialog(initial, options); assert.equal(api.onRender(first), true);
assert.deepEqual(first.element.groups.map(g => g.select.name), ['attackMode', 'rollMode', kindName], 'new row follows native roll mode');
assert.equal(first.element.querySelector(`select[name="${kindName}"]`).value, 'bonus');
assert.equal(first.element.listeners.size, 1);
api.onRender(first); assert.equal(first.element.groups.length, 3); assert.equal(first.element.listeners.size, 1, 'rerenders do not duplicate controls');
first.change('rollMode', 'gmroll');
first.change(kindName, 'action');
assert.equal(first.roll.options.attackMode, 'oneHanded', 'offhand slot can be used as a normal action');
assert.equal(first.roll.options.advantageMode, 1); assert.equal(first.roll.options.ammunition, 'silver-arrows');
assert.equal(first.roll.options.mastery, 'vex'); assert.deepEqual(first.roll.parts, ['1d20', '@mod', '@prof', '2']);
assert.equal(first.element.querySelector('select[name="rollMode"]').value, 'gmroll', 'roll visibility remains selected');
assert.equal(initial.workflow.attackMode, 'unchanged-until-confirm', 'changing a form never commits Midi workflow state');
first.change('attackMode', 'twoHanded'); assert.equal(first.roll.options.attackMode, 'twoHanded');
assert.equal(first.element.querySelector(`select[name="${kindName}"]`).value, 'action');
first.change(kindName, 'bonus'); assert.equal(first.roll.options.attackMode, 'offhand', 'bonus selects the native one-hand mode instead of retaining two-handed damage');
first.change('attackMode', 'thrown'); assert.equal(first.element.querySelector(`select[name="${kindName}"]`).value, 'action');
first.change(kindName, 'bonus'); assert.equal(first.roll.options.attackMode, 'thrown-offhand', 'thrown classification survives');
first.change(kindName, 'action'); assert.equal(first.roll.options.attackMode, 'thrown');
first.change(kindName, 'bonus'); const confirmed = first.confirm(); assert.equal(initial.workflow.attackMode, 'thrown-offhand');
assert.equal(confirmed.options.attackMode, 'thrown-offhand', 'native chat/damage metadata receives final choice');
assert.equal(first.element.listeners.size, 0); assert.equal(first.element.groups.length, 2, 'close removes only owned controls');

// Cancellation and parallel rolls of the same weapon do not share a selection.
const a = process(), b = process(); api.prepare(a, options); api.prepare(b, options);
const appA = new NativeDialog(a), appB = new NativeDialog(b); api.onRender(appA); api.onRender(appB);
appA.change(kindName, 'bonus'); assert.equal(appB.roll.options.attackMode, 'oneHanded');
appA.cancel(); assert.equal(a.workflow.attackMode, 'unchanged-until-confirm');
assert.equal(appB.element.listeners.size, 1); appB.change(kindName, 'action'); appB.confirm();
const next = process(); api.prepare(next, options); assert.equal(next.attackMode, 'oneHanded', 'cancelled selection cannot affect a later attack');

// Explicit Bonus is available even without Light/native offhand options.
const heavyModes = [{ value: 'twoHanded' }]; const heavyOptions = { options: { attackModeOptions: heavyModes } };
const heavy = process('twoHanded'); api.prepare(heavy, heavyOptions, { defaultKind: 'bonus' });
const heavyApp = new NativeDialog(heavy, heavyOptions); api.onRender(heavyApp);
const heavyChoice = heavyApp.element.querySelector(`select[name="${kindName}"]`);
assert.equal(heavyChoice.value, 'bonus'); assert.notEqual(heavyChoice.options.find(o => o.value === 'bonus').disabled, true);
assert.equal(heavy.attackMode, 'offhand');
heavyApp.change(kindName, 'action'); assert.equal(heavyApp.roll.options.attackMode, 'twoHanded', 'ordinary action restores the available normal mode');
assert.deepEqual(heavyModes, [{ value: 'twoHanded' }], 'the original Item/native options are never mutated'); heavyApp.cancel();

// Even a legacy offhand-only configuration permits a normal action.
const onlyBonus = process('offhand'), onlyOptions = { options: { attackModeOptions: [{ value: 'offhand' }] } };
api.prepare(onlyBonus, onlyOptions); const onlyApp = new NativeDialog(onlyBonus, onlyOptions); api.onRender(onlyApp);
assert.notEqual(onlyApp.element.querySelector(`select[name="${kindName}"]`).options[0].disabled, true);
onlyApp.change(kindName, 'action'); assert.equal(onlyApp.roll.options.attackMode, 'oneHanded'); onlyApp.cancel();

// NPC claws/bite can start as Action or Bonus, then freely switch either way;
// the final choice, not the initial shortcut default, controls native @mod.
for (const mod of [5, -2]) {
 for (const defaultKind of ['action', 'bonus']) {
  const naturalModes = [{ value: 'oneHanded' }];
  const npc = process('offhand'); npc.subject = { ...subject, item: { type: 'weapon', system: { type: { value: 'natural' }, attackModes: naturalModes } } };
  const npcOptions = { options: { attackModeOptions: naturalModes } };
  assert.equal(api.prepare(npc, npcOptions, { defaultKind }), true);
  const npcApp = new NativeDialog(npc, npcOptions); api.onRender(npcApp);
  assert.equal(npcApp.element.querySelector(`select[name="${kindName}"]`).value, defaultKind, 'dialog reflects the shortcut default');
  // DnD5e 5.3.3's includeMod condition for nondeterministic base weapon damage.
  const damage = () => 8 + (!npcApp.roll.options.attackMode.endsWith('offhand') || mod < 0 ? mod : 0);
  assert.equal(damage(), 8 + (defaultKind === 'bonus' ? Math.min(mod, 0) : mod), 'initial choice controls native modifier');
  npcApp.change(kindName, 'action'); assert.equal(damage(), 8 + mod, 'second-slot Bonus can become Action with full modifier');
  npcApp.change(kindName, 'bonus'); assert.equal(damage(), 8 + Math.min(mod, 0));
  npcApp.change(kindName, 'action'); assert.equal(damage(), 8 + mod);
  assert.deepEqual(naturalModes, [{ value: 'oneHanded' }]); npcApp.confirm();
  assert.equal(npc.workflow.attackMode, 'oneHanded', 'the chosen Action reaches Midi rather than the original slot default');
 }
}

const thrownOnly = process('thrown');
const thrownOptions = { options: { attackModeOptions: [{ value: 'thrown' }] } };
api.prepare(thrownOnly, thrownOptions); const thrownApp = new NativeDialog(thrownOnly, thrownOptions); api.onRender(thrownApp);
thrownApp.change(kindName, 'bonus'); assert.equal(thrownApp.roll.options.attackMode, 'thrown-offhand');
thrownApp.change(kindName, 'action'); assert.equal(thrownApp.roll.options.attackMode, 'thrown'); thrownApp.cancel();

// Versatile grip: native twoHanded is available when the other hand is free;
// the captured rule survives a native dialog close until the final configuration hook.
let free = false;
const restricted = process('twoHanded'), restrictedOptions = { options: { attackModeOptions: modes } };
api.prepare(restricted, restrictedOptions, { defaultKind: 'action', canUseTwoHanded: () => free });
assert.equal(restricted.attackMode,'oneHanded');
assert.equal(restrictedOptions.options.attackModeOptions.some(o=>o.value==='twoHanded'),false);
assert.equal(api.validate([{options:{attackMode:'oneHanded'}}],restricted),true);
assert.equal(api.validate([{options:{attackMode:'twoHanded'}}],restricted),false);
assert.equal(modes.some(o=>o.value==='twoHanded'),true);
free=true;
const versatile=process(), versatileOptions={options:{attackModeOptions:modes}};
api.prepare(versatile,versatileOptions,{defaultKind:'action',canUseTwoHanded:()=>free});
const versatileApp=new NativeDialog(versatile,versatileOptions);api.onRender(versatileApp);
versatileApp.change('attackMode','twoHanded');
const result=versatileApp.confirm();
assert.equal(result.options.attackMode,'twoHanded');
assert.equal(api.validate([result],versatile),true);
free=false;
assert.equal(api.validate([result],versatile),false,'late hand conflict cancels the confirmed roll before evaluation');
assert.equal(api.validate([{options:{attackMode:'oneHanded'}}],versatile),true);

// Fast-forward has no dialog/build hook and must retain the same initial mode.
const fast = process('oneHanded'); api.prepare(fast, options, { defaultKind: 'bonus' });
assert.equal(fast.attackMode, 'offhand'); assert.equal(fast.rolls[0].options.attackMode, 'offhand');
const fastMain = process('offhand'); api.prepare(fastMain, options, { defaultKind: 'action' });
assert.equal(fastMain.rolls[0].options.attackMode, 'oneHanded', 'main hand overrides a stale native last-offhand choice');

for (const other of [
  { ...subject, type: 'utility' }, { ...subject, item: { type: 'spell' } },
  { ...subject, attack: { type: { classification: 'spell' } } },
  { ...subject, attack: { type: { classification: 'unarmed' } } }
]) assert.equal(api.prepare({ subject: other, rolls: [] }, options), false, 'spells, unarmed and non-attacks remain native');
assert.equal(api.onRender({ config: fast, element: heavyApp.element }), false, 'unrelated windows are not modified');

// Replacing the native form root cleans its old listener and reinserts once.
const replaced = process(); api.prepare(replaced, options); const app = new NativeDialog(replaced); api.onRender(app);
const oldRoot = app.element; app.element = new Root([new Group('attackMode', modes.filter(o => o.value)), new Group('rollMode', [{ value: 'publicroll' }])]);
api.onRender(app); assert.equal(oldRoot.listeners.size, 0); assert.equal(app.element.listeners.size, 1); app.cancel();
console.log('PASS: native attack-kind row, form order, interactive/fast-forward mode mapping, Midi result metadata, cancellation, parallel dialogs, constraints and field preservation');
