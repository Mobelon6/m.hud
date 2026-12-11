'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const main = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'main.js'), 'utf8');
const between = (start, end) => main.slice(main.indexOf(start), main.indexOf(end));
let midiSetting = { enabled: false };
let prompts = 0;
let managedUses = 0;
const activity = (type, affectsType, templateType = '') => ({
  type, target: { affects: { type: affectsType }, template: { type: templateType } },
  item: { isOwner: true, isEmbedded: true }, canUse: true
});
const context = vm.createContext({
  game: { settings: { get: () => midiSetting } },
  CONFIG: { DND5E: { activityTypes: {} } },
  uiState: { hudUseSession: null },
  MODULE_ID: 'dio-combat-hud',
  console,
  runHudUse: async (_kind, callback, options) => {
    managedUses++;
    if (!options.activity?.target?.template?.type) prompts++;
    assert.ok(options.activity);
    return callback();
  },
  timedCastDuration: () => null,
  hudActivityWorkflowIdentityMatches: () => false
});
vm.runInContext(between('function hudActivityTargetsSelf(activity)', 'function hudActivityWorkflowIdentityMatches('), context);
const needs = input => vm.runInContext('hudActivityNeedsTargetPreflight(activity)', vm.createContext({
  activity: input,
  hudActivityNeedsTargetPreflight: vm.runInContext('hudActivityNeedsTargetPreflight', context)
}));
assert.equal(needs(activity('attack', 'creature')), true);
assert.equal(needs(activity('heal', 'creature')), true);
assert.equal(needs(activity('teleport', 'creature')), true);
assert.equal(needs(activity('attack', 'object')), true);
assert.equal(needs({ ...activity('save', 'creature'), range: { units: 'self' } }), true);
assert.equal(needs(activity('save', 'creature', 'sphere')), false, 'place the area before considering its targets');
assert.equal(needs(activity('save', 'creature', 'emanation')), false);
assert.equal(needs(activity('summon', 'creature')), false);
assert.equal(needs(activity('enchant', 'object')), false);
assert.equal(needs(activity('forward', 'creature')), false);
assert.equal(needs(activity('utility', 'self')), false);
assert.equal(needs(activity('utility', 'special')), false);
assert.equal(needs(activity('utility', '')), false);
const importedAttack = {
  ...activity('attack', ''),
  item: { ...activity('attack', '').item, system: { range: { value: 120, units: 'ft' } } }
};
assert.equal(needs(importedAttack), true, 'an imported ranged attack with no target type still needs a target');
assert.equal(needs({ ...importedAttack, target: { affects: { type: 'none' }, template: {} } }), false);
assert.equal(needs({ ...importedAttack, target: { affects: { type: '' }, template: { type: 'sphere' } } }), false);
assert.equal(needs({ ...importedAttack, type: 'utility' }), false);
assert.equal(vm.runInContext('hudActivityTargetMaximum(activity)', vm.createContext({
  activity: { ...activity('save', 'creature', 'sphere'), target: { template: { type: 'sphere' }, affects: { type: 'creature', count: 1 } } },
  hudActivityTargetMaximum: vm.runInContext('hudActivityTargetMaximum', context)
})), null, 'area creature count is not a limit on pre-placement token selection');

context.targetingSubsystem = { active: () => true, snapshotTargetIds: () => new Set() };
context.hudTargetSelectedTokens = () => [];
context.ui = { notifications: { warn: () => {} } };
context.localize = () => '';
vm.runInContext(between('function hudTargetPreflightRequiresSelection(', 'function createHudTargetPreflightController('), context);
const empty = input => vm.runInContext('warnHudTargetPreflightEmpty(app)', vm.createContext({
  app: { __dioTargetPreflight: true, data: { activity: input } },
  warnHudTargetPreflightEmpty: vm.runInContext('warnHudTargetPreflightEmpty', context)
}));
assert.equal(empty(activity('attack', 'creature')), true);
assert.equal(empty(importedAttack), true);
assert.equal(empty(activity('save', 'creature', 'sphere')), false);

vm.runInContext(between('function prepareHudActivityUse(', 'function pendingHandAttack('), context);
vm.runInContext(between('const dioWrappedActivityClasses =', 'function onHudUseEscape('), context);
const install = vm.runInContext('installDioActivityTargetBridge', context);
class Attack {
  async use(...args) { return args[0]?.marker ?? 'native'; }
}
context.CONFIG.DND5E.activityTypes = { attack: { documentClass: Attack } };
install();
install(); // repeated ready/extension must not stack wrappers
const attack = Object.assign(new Attack(), activity('attack', 'creature'));
(async () => {
  assert.equal(await attack.use({ marker: 'sheet' }), 'sheet');
  assert.equal(prompts, 1, 'sheet activity uses the custom phase when Midi is disabled');
  midiSetting = { enabled: true, always: true };
  assert.equal(await attack.use({ marker: 'enabled' }), 'enabled');
  assert.equal(prompts, 1, 'enabled Midi stays authoritative');
  midiSetting = false;
  const area = Object.assign(new Attack(), activity('save', 'creature', 'sphere'));
  assert.equal(await area.use({ marker: 'template' }), 'template');
  assert.equal(prompts, 1, 'area placement must not open the pre-use target picker');
  assert.equal(managedUses, 2, 'native activity from a sheet still receives a managed placement session');
  assert.equal(await Object.assign(new Attack(), importedAttack).use({ marker: 'unconfigured' }), 'unconfigured');
  assert.equal(prompts, 2, 'missing target metadata is handled by Dio when Midi is disabled');
  midiSetting = { enabled: true };
  assert.equal(await Object.assign(new Attack(), importedAttack).use({ marker: 'midi-enabled' }), 'midi-enabled');
  assert.equal(prompts, 3, 'missing target metadata must be handled even when Midi confirmation is enabled');
  console.log('target preflight behavior passed');
})().catch(error => { console.error(error); process.exitCode = 1; });
