'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const read = file => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
const baseline = read('docs/audit/SETTINGS-0.2.519.json');
const current = JSON.parse(execFileSync(process.execPath, [path.join(root, 'tools/settings-inventory.cjs')], { cwd: root, encoding: 'utf8' }));
const index = rows => {
  const result = new Map();
  for (const [moduleId,key,spec] of rows) {
    assert.equal(moduleId, 'dio-combat-hud');
    assert.ok(!result.has(key), 'duplicate registration: '+key);
    result.set(key,spec);
  }
  return result;
};
const before = index(baseline.registrations), after = index(current.registrations);
const beforeMenus = index(baseline.menus), afterMenus = index(current.menus);
// The historical snapshot is immutable. New settings are additive; legacy
// fields used for migration remain registered even when hidden from the UI.
for (const [key,spec] of before) {
  assert.ok(after.has(key), 'removed baseline setting: '+key);
  for (const field of ['scope','type','default']) {
    assert.deepEqual(after.get(key)[field], spec[field], key+' changed '+field);
  }
}
for (const [key,spec] of beforeMenus) {
  assert.ok(afterMenus.has(key), 'removed baseline menu: '+key);
  assert.equal(afterMenus.get(key).restricted,spec.restricted,key+' changed access');
}
const auto = ['autoPlayerCombat','autoGMScene','autoGMCombat'];
const permissions = ['HpResourceEdit','SpResourceEdit','InspirationEdit','ChargeEdit','ExhaustionEdit',
  'EffectApply','EffectRemove','EffectDuration'].map(s=>'allowPlayer'+s);
const fields = ['Name','HealthBar','HealthValues','Resources','Identity','AC','Movement','Stealth','Perception','LegendaryActions','LegendaryResistances','Group'];
const cards = fields.map(s=>'infoCardPermission'+s);
const actions={rollRevisionEnabled:true,rollConfirmation:"automatic",rollAfterConfirmation:"authorGM",activityRequestsEnabled:true,activityRequestFormat:"window",
  activityPolicyCharges:"gm",activityPolicyMaterials:"gm",activityPolicySpellSlots:"gm",
  activityPolicyActionEconomy:"none",activityPolicyPreparation:"warn"};
for(const [key,value] of Object.entries(actions)){
  assert.equal(after.get(key).scope,"world");
  assert.equal(after.get(key).default,value);
}
assert.equal(afterMenus.get("actionSettingsMenu").restricted,true);
const added = [...Object.keys(actions),...auto,...permissions,...cards,'diagnosticsExtended','diagnosticsDirectory'];
assert.deepEqual([...after.keys()].filter(k=>!before.has(k)).sort(),added.sort());
assert.deepEqual([...afterMenus.keys()].filter(k=>!beforeMenus.has(k)),['diagnosticsLocalMenu','actionSettingsMenu']);
for (const key of auto) {
  assert.equal(after.get(key).scope,'client'); assert.equal(after.get(key).default,false);
}
for (const key of permissions) {
  assert.equal(after.get(key).scope,'world'); assert.equal(after.get(key).type,'Boolean');
  assert.equal(after.get(key).default,key!=='allowPlayerChargeEdit');
}
for (const key of cards) {
  assert.equal(after.get(key).scope,'world');assert.equal(after.get(key).default,'native');
  assert.deepEqual(Object.keys(after.get(key).choices).sort(),['native','visible','limited','observer','owner','gm','none'].sort());
}
assert.deepEqual(after.get('diagnosticsExtended').default,{mode:'off',userIds:[]});
assert.equal(after.get('diagnosticsDirectory').default,'');
assert.equal(afterMenus.get('diagnosticsLocalMenu').restricted,true);
const flatten = (obj,prefix='',out=new Map()) => {
  for (const [key,value] of Object.entries(obj)) {
    const name=prefix?prefix+'.'+key:key;
    if (value && typeof value==='object') flatten(value,name,out);
    else out.set(name,value);
  }
  return out;
};
const en=flatten(read('lang/en.json')),ru=flatten(read('lang/ru.json'));
assert.deepEqual([...en.keys()].sort(),[...ru.keys()].sort(),'locale key parity');
for(const [key,value] of en) for (const locale of [value,ru.get(key)]) assert.ok(typeof locale==='string'&&locale.trim(),key+' empty translation');
for (const [key,spec] of [...after,...afterMenus]) {
  const refs=[spec.name,spec.hint,spec.label,...Object.values(spec.choices??{})];
  for (const ref of refs) if(typeof ref==='string'&&ref.startsWith('DIOHUD.')) {
    assert.ok(en.has(ref)&&ru.has(ref),key+' unresolved localization '+ref);
  }
}
for(const [key,spec] of after) assert.equal(spec.config,false,key+' unexpectedly shown in flat settings');
console.log('PASS: settings contracts: '+after.size+' registrations, '+afterMenus.size+' menus, '+en.size+' locale keys; baseline scope/type/default and menu access preserved.');
