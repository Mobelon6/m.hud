'use strict';

// Consolidated regression suite: effects-regression.cjs
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { loadRuntimeSource } = require('./load-runtime-source.cjs');

// DnD5e 6 native concealment is distinct from suppression: the effect remains
// applied, but the player's HUD must not reveal an unidentified magic Item.
{
  const js = loadRuntimeSource();
  const method = js.match(/function activeActorEffects\(actor\) \{[\s\S]*?\n\}/)[0];
  const context = vm.createContext({
    actorHudDisabledItemEffects: actor => actor.hudDisabled ?? [],
    collectionContents: value => Array.from(value ?? [])
  });
  vm.runInContext(method, context);
  let gm = false;
  const concealed = { uuid: 'Item.I.ActiveEffect.H', get isConcealed() { return !gm; } };
  const visible = { uuid: 'Actor.A.ActiveEffect.V' };
  const legacy = { uuid: 'Actor.A.ActiveEffect.L' }; // No isConcealed on older systems.
  const disabled = { uuid: 'Item.I.ActiveEffect.D', disabled: true };
  const suppressed = { uuid: 'Actor.A.ActiveEffect.S', isSuppressed: true };
  const actor = { effects: [visible, concealed, legacy, suppressed],
    appliedEffects: [visible, concealed], hudDisabled: [disabled] };
  assert.deepEqual(Array.from(context.activeActorEffects(actor), e => e.uuid), [visible.uuid, legacy.uuid, disabled.uuid]);
  gm = true;
  assert.deepEqual(Array.from(context.activeActorEffects(actor), e => e.uuid), [visible.uuid, concealed.uuid, legacy.uuid, disabled.uuid]);
}

// ---- passive-effect-rmb-regression.cjs ----
{
const root = path.resolve(__dirname, '..');
const js = loadRuntimeSource(root ?? process.cwd());
const css = fs.readFileSync(path.join(root, 'styles/hud.css'), 'utf8');

assert.match(js, /const PASSIVE_HUD_DISABLED_FLAG = "passiveHudDisabled"/);
assert.match(js, /function actorHudDisabledItemEffects\(actor\)[\s\S]*?item\.transferredEffects[\s\S]*?effect\.disabled[\s\S]*?PASSIVE_HUD_DISABLED_FLAG/);
assert.doesNotMatch(js, /function activeActorEffects\(actor\)[\s\S]*?\.\.\.actorTransferredItemEffects\(actor\)/);
assert.match(js, /function activeActorEffects\(actor\)[\s\S]*?actorHudDisabledItemEffects\(actor\)[\s\S]*?actor\?\.appliedEffects[\s\S]*?actor\?\.effects/);
assert.match(js, /function togglePassiveEffectFromHud\(effect\)[\s\S]*?effect\.parent\?\.documentName === "Item"[\s\S]*?PASSIVE_HUD_DISABLED_FLAG[\s\S]*?await effect\.delete\(\)/);
assert.match(js, /data-effect-uuid=/);
assert.match(js, /effectButton\.dataset\.effectUuid/);
assert.match(js, /togglePassiveEffectFromHud\(effect\)/);
assert.match(css, /\.dio-hud-effect-icon\.is-disabled[\s\S]*?opacity: \.5;[\s\S]*?filter: grayscale\(1\);/);
}

// Timer source/copy and actual expiry behavior are exercised in
// effect-source-lifecycle.cjs. Retain the interface integration checks here.
{
const js = loadRuntimeSource();
assert.doesNotMatch(js, /CONFIG\.ActiveEffect\.expiryAction\s*=/);
assert.match(js, /Hooks\.on\("preDeleteActiveEffect"/);
assert.match(js, /temporaryItemEffect\(effect, amount, normalizedUnit, \{ expiry, validate \}\)/);
assert.match(js, /function nativeEffectDurationInfo\(effect\)[\s\S]*?duration\.remaining/);
}

// ---- timed-effect-shift-rmb-regression.cjs ----
{
const root = path.resolve(__dirname, '..');
const main = loadRuntimeSource(root);
const hud = fs.readFileSync(path.join(root, 'scripts', 'main-hud', 'index.js'), 'utf8');
const ru = JSON.parse(fs.readFileSync(path.join(root, 'lang', 'ru.json'), 'utf8'));
const en = JSON.parse(fs.readFileSync(path.join(root, 'lang', 'en.json'), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'module.json'), 'utf8'));

assert.match(main, /const TIMED_EFFECT_SHIFT_RMB_SETTING = "timedEffectShiftRightClick"/);
assert.match(main, /const TIMED_EFFECT_SHIFT_RMB_CHOICES = Object\.freeze\(\["none", "decrease", "delete"\]\)/);
assert.match(main, /function normalizedTimedEffectShiftRightClickMode\([\s\S]*?"decrease"/);
assert.match(main, /game\.settings\.register\(MODULE_ID, TIMED_EFFECT_SHIFT_RMB_SETTING,[\s\S]*?scope: "world"[\s\S]*?default: "decrease"/);
assert.match(main, /subsystemSettingsSelectMarkup\(TIMED_EFFECT_SHIFT_RMB_SETTING,[\s\S]*?TIMED_EFFECT_SHIFT_RMB_CHOICES/);
assert.match(main, /saveWorldSettingField\(form, TIMED_EFFECT_SHIFT_RMB_SETTING,\s*input => TIMED_EFFECT_SHIFT_RMB_CHOICES\.includes\(input\.value\)/);
assert.match(main, /async function expireEffectFromHud\(effect\)[\s\S]*?effectIsConcentrationLifecycle\(effect\)[\s\S]*?endConcentrationFromHud\(effect\.parent, effect\)/);

// Timed effect behavior matrix:
// none     -> Shift RMB no-op, plain RMB remove/end
// decrease -> Shift RMB -1, plain RMB remove/end
// delete   -> Shift RMB remove/end, plain RMB -1
assert.match(hud, /const shiftMode = normalizedTimedEffectShiftRightClickMode\(\)/);
assert.match(hud, /const shifted = Boolean\(event\.shiftKey\)/);
assert.match(hud, /if \(shifted && shiftMode === "none"\) return/);
assert.match(hud, /const removeEffect = shiftMode === "delete" \? shifted : !shifted/);
assert.match(hud, /if \(removeEffect\)[\s\S]*?effectIsConcentrationLifecycle\(effect\)[\s\S]*?endConcentrationFromHud\(uiState\.actor, effect\)[\s\S]*?expireEffectFromHud\(effect\)[\s\S]*?adjustEffectDuration\(effect, -1\)/);

// Non-timed effects keep the existing passive behavior; concentration removal
// continues to use the native DnD5e concentration lifecycle.
assert.match(hud, /else if \(effectIsConcentrationLifecycle\(effect\)\)[\s\S]*?endConcentrationFromHud\(uiState\.actor, effect\)[\s\S]*?togglePassiveEffectFromHud\(effect\)/);

assert.strictEqual(ru.DIOHUD.Settings.TimedEffectShiftRightClick.Name, 'Shift+ПКМ по эффекту с длительностью');
assert.deepStrictEqual(ru.DIOHUD.Settings.TimedEffectShiftRightClick.Choices, {
  None: 'Ничего', Decrease: 'Уменьшает длительность', Delete: 'Удаляет эффект'
});
assert.strictEqual(en.DIOHUD.Settings.TimedEffectShiftRightClick.Choices.Decrease, 'Decrease duration');
}

// Current-use concentration, cancellation, dependency guards and fallback
// behavior are exercised by area-lifecycle-behavior.cjs.
{
const main = loadRuntimeSource();
const hud = fs.readFileSync(path.join(__dirname, '..', 'scripts/main-hud/index.js'), 'utf8');
assert.match(main, /createAreaLifecycle\(/);
assert.match(main, /midi-qol\.postPreambleComplete/);
assert.match(main, /async function endConcentrationFromHud\(actor, effect\)[\s\S]*?actor\.endConcentration\(effect\)/);
assert.match(hud, /endConcentrationFromHud\(uiState\.actor, effect\)/);
}

// ---- lifecycle-effect-delete-regression.cjs ----
{
const root = path.resolve(__dirname, '..');
const main = loadRuntimeSource(root);
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'module.json'), 'utf8'));
assert.match(main, /function effectIsConcentrationLifecycle\(effect\)[\s\S]*?CONCENTRATING/);
assert.match(main, /function effectIsMaintenanceLifecycle\(effect\)[\s\S]*?REGION_MAINTENANCE_FLAG/);
assert.match(main, /function effectMustBeDeletedWhenEnded\(effect\)[\s\S]*?effectIsMaintenanceLifecycle[\s\S]*?effectIsConcentrationLifecycle/);
assert.match(main, /function protectExpiredItemEffectFromDeletion[\s\S]*?isPersistentItemEffect\(effect\)/);
assert.match(main, /async function expireEffectFromHud[\s\S]*?effectMustBeDeletedWhenEnded\(effect\)[\s\S]*?effect\.delete/);
assert.match(main, /Hooks\.on\("updateActiveEffect"[\s\S]*?changes\?\.disabled === true[\s\S]*?queueDeleteEndedLifecycleEffect/);
assert.match(main, /Hooks\.on\("deleteActiveEffect"[\s\S]*?cleanupAreaDocumentsForDeletedEffect\(effect\)/);
assert.doesNotMatch(main, /CONFIG\.ActiveEffect\.expiryAction\s*=/);
}

console.log('PASS: effects-regression.cjs');
