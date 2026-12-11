'use strict';

// Consolidated regression suite: settings-regression.cjs
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { loadRuntimeSource } = require('./load-runtime-source.cjs');

// ---- gm-auto-show-removed-regression.cjs ----
{
const js = loadRuntimeSource();

assert.doesNotMatch(js, /game\.settings\.register\(MODULE_ID, "autoGM"/);
assert.doesNotMatch(js, /moduleSetting\("autoGM"/);
assert.doesNotMatch(js, /game\.settings\.get\(MODULE_ID, "autoGM"/);
assert.doesNotMatch(js, /DIOHUD\.Settings\.AutoGM/);
assert.doesNotMatch(js, /return game\.settings\.get\(MODULE_ID, "autoPlayer"\) \? game\.user\.character/);
assert.match(js, /function initializeAutoPlayerOnReady\(\)/);
}

// ---- startup-closed-regression.cjs ----
{

const source = loadRuntimeSource(process.cwd());
const autoPlayerBlock = source.match(/game\.settings\.register\(MODULE_ID, "autoPlayer", \{[\s\S]*?\n  \}\);/);
assert.ok(autoPlayerBlock, "autoPlayer setting must remain registered");
assert.match(autoPlayerBlock[0], /default: false/);
assert.doesNotMatch(source, /return game\.settings\.get\(MODULE_ID, "autoPlayer"\) \? game\.user\.character/);
assert.match(source, /function initializeAutoPlayerOnReady\(\)[\s\S]*?const enabled = Boolean\(game\.settings\.get\(MODULE_ID, "autoPlayer"\)\);[\s\S]*?uiState\.startupIgnoreControlledTokens = !enabled;[\s\S]*?if \(!enabled\) \{[\s\S]*?captureStartupControlledTokens\(\);[\s\S]*?uiState\.actor = null;[\s\S]*?return null;[\s\S]*?const actor = game\.user\?\.character \?\? null;[\s\S]*?uiState\.actor = actor;/);
assert.match(source, /function startupControlledTokenSuppressed\(token\)/);
assert.match(source, /const controlled = \(canvas\?\.tokens\?\.controlled \?\? \[\]\)\.filter\(token => !startupControlledTokenSuppressed\(token\)\)/);
assert.match(source, /const stickyEntries = stickyCanvasGroupEntries\(\)\.filter\(token => !startupControlledTokenSuppressed\(token\)\)/);
assert.match(source, /function onStartupPointerDown\(event\)[\s\S]*?Number\(event\?\.button \?\? 0\) !== 0[\s\S]*?const isCanvasTarget =[\s\S]*?startupIgnoreControlledTokens = false/);
assert.match(source, /mainHudSubsystem\.onStartupTokenControl\(token, controlledState\)/);
assert.match(source, /mainHudSubsystem\.captureStartupControlledTokens\(\);\s*scheduleRender\(\);/);
assert.match(source, /mainHudSubsystem\.initializeAutoPlayerOnReady\(\);\s*scheduleRender\(\);/);
}

// ---- subsystem-settings-menus-regression.cjs ----
{
const root = path.resolve(__dirname, '..');
const main = loadRuntimeSource(root);
const mainOnly = fs.readFileSync(path.join(root, 'scripts', 'main.js'), 'utf8');
const tokenHud = fs.readFileSync(path.join(root, 'scripts', 'token-hud', 'index.js'), 'utf8');
const infoCards = fs.readFileSync(path.join(root, 'scripts', 'info-cards', 'index.js'), 'utf8');
const tokenDistance = fs.readFileSync(path.join(root, 'scripts', 'token-distance', 'index.js'), 'utf8');
const movementRange = fs.readFileSync(path.join(root, 'scripts', 'movement-range', 'index.js'), 'utf8');
const movementRuler = fs.readFileSync(path.join(root, 'scripts', 'movement-ruler', 'index.js'), 'utf8');
const ru = JSON.parse(fs.readFileSync(path.join(root, 'lang', 'ru.json'), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'module.json'), 'utf8'));

for (const [id, factory] of [
  ['mainHudMenu', 'getMainHudSettingsConfigClass'],
  ['sceneOverlayMenu', 'getSceneOverlaySettingsConfigClass'],
  ['combatCarouselMenu', 'getCombatCarouselSettingsConfigClass'],
  ['targetingMenu', 'getTargetingSettingsConfigClass'],
  ['lifecycleMenu', 'getLifecycleSettingsConfigClass'],
  ['presets', 'getLayoutPresetsConfigClass']
]) {
  assert.match(mainOnly, new RegExp(String.raw`game\.settings\.registerMenu\(MODULE_ID, "${id}"[\s\S]*?${factory}\(\)`));
}
assert.match(tokenHud, /game\.settings\.registerMenu\(MODULE_ID, "tokenHudMenu"[\s\S]*?getTokenHudSettingsConfigClass\(\)/);
assert.match(infoCards, /game\.settings\.registerMenu\(MODULE_ID, "infoCardsMenu"[\s\S]*?getSettingsConfigClass\(\)/);
assert.doesNotMatch(main, /config: true/, 'flat Foundry settings list should not duplicate subsystem settings');
for (const key of ["replaceTokenHud", "hideStandardTokenHudStatus", "allowPlayerStealthPerceptionEdit"]) {
  assert.ok(tokenHud.includes(`["${key}"`) || tokenHud.includes(`"${key}"`), `${key} must be declared by token-hud`);
}
assert.match(tokenHud, /game\.settings\.register\(MODULE_ID, key,/);
assert.doesNotMatch(mainOnly, /game\.settings\.register\(MODULE_ID, "replaceTokenHud"/);
assert.match(tokenDistance, /for \(const key of \["targetDistanceIndicatorEnabled", "rulerDragDistanceIndicatorEnabled", "tokenDragDistanceIndicatorEnabled", "tokenHoverDistanceIndicatorEnabled"\]\)/);
assert.match(tokenDistance, /game\.settings\.register\(MODULE_ID, key,/);
assert.match(movementRange, /game\.settings\.register\(MODULE_ID, "movementRangeOverlay"/);
assert.match(main, /game\.settings\.registerMenu\(MODULE_ID, "mainHudMenu"[\s\S]*?restricted: false/);
assert.match(tokenHud, /game\.settings\.registerMenu\(MODULE_ID, "tokenHudMenu"[\s\S]*?restricted: true/);
assert.match(infoCards, /game\.settings\.registerMenu\(MODULE_ID, "infoCardsMenu"[\s\S]*?restricted: true/);
assert.match(main, /game\.settings\.registerMenu\(MODULE_ID, "sceneOverlayMenu"[\s\S]*?restricted: true/);
assert.match(main, /game\.settings\.registerMenu\(MODULE_ID, "combatCarouselMenu"[\s\S]*?restricted: true/);
assert.match(main, /game\.settings\.registerMenu\(MODULE_ID, "targetingMenu"[\s\S]*?restricted: true/);
assert.match(main, /game\.settings\.registerMenu\(MODULE_ID, "lifecycleMenu"[\s\S]*?restricted: true/);

// Functional Scene Overlay switches remain global settings owned by token-distance, not visual preset fields.
for (const key of ['targetDistanceIndicatorEnabled', 'rulerDragDistanceIndicatorEnabled', 'tokenDragDistanceIndicatorEnabled', 'tokenHoverDistanceIndicatorEnabled']) {
  assert.ok(tokenDistance.includes(`"${key}"`), `${key} must remain token-distance-owned`);
  assert.ok(tokenDistance.includes(`settings.${key}`) || key === 'targetDistanceIndicatorEnabled', `${key} must remain part of distance runtime behavior`);
}
assert.match(main, /const BOOLEAN_LAYOUT_KEYS = new Set\(\)/);

// Visual overlay values live in WORLD_LAYOUT_DEFAULTS / PRESET_GROUPS.
for (const key of [
  'movementRangeBorderColor', 'movementRangeFillColor', 'movementRangeBorderOpacity', 'movementRangeFillOpacity',
  'movementRangeCornerSmoothing', 'targetConfirmationVerticalPosition', 'altTokenHudPrimaryResourceColor',
  'altTokenHudSecondaryResourceColor', 'altTokenHudTertiaryResourceColor'
]) assert.ok(main.includes(`${key}:`), `${key} should be preset-owned visual data`);
assert.match(main, /\{ key: "sceneOverlay", fields:/);
assert.match(main, /function resourceVisualsMarkup\(/);
assert.doesNotMatch(main, /PRESET_GROUPS[\s\S]*?\{ key: "altTokenHudVisuals", custom: "altTokenHudVisuals"/);
assert.match(main, /function getSettingsConfigClass\([\s\S]*?resourceVisualsMarkup\(values\)/);
assert.doesNotMatch(main, /HEALTH_ESTIMATE|collectHealthEstimateRows/);
assert.match(main, /createInfoCardsSubsystem[\s\S]*?layoutSettings/);
assert.match(mainOnly, /createMovementRangeSubsystem[\s\S]*?layoutSettings/);

// Existing worlds are migrated once rather than silently losing settings.
assert.match(main, /const SUBSYSTEM_SETTINGS_MIGRATION_SETTING = "subsystemSettingsV398Migrated"/);
assert.match(main, /async function migrateSubsystemSettingsV398\(\)/);
assert.match(main, /presets\[presetId\] = \{ \.\.\.\(presets\[presetId\] \?\? \{\}\), \.\.\.legacyVisuals \}/);
assert.match(main, /await migrateSubsystemSettingsV398\(\)/);

assert.strictEqual(ru.DIOHUD.Settings.MainHudMenu.Name, 'Основной HUD');
assert.strictEqual(ru.DIOHUD.Settings.SceneOverlayMenu.Name, 'Оверлей сцены');
assert.strictEqual(ru.DIOHUD.Settings.InfoCards.Menu.Name, 'Карточки-сноски токенов');
assert.equal(ru.DIOHUD.Settings.InfoCards.HealthEstimate, undefined);
assert.match(ru.DIOHUD.Settings.InfoCards.Menu.Hint, /текущие и максимальные HP видят только ГМ и владельцы актёра/);
assert.strictEqual(ru.DIOHUD.Settings.LifecycleMenu.Name, 'Время, эффекты и регионы');
assert.strictEqual(ru.DIOHUD.Settings.CombatCarouselMenu.Name, 'Меню карусели');
assert.strictEqual(ru.DIOHUD.Settings.TargetingMenu.Name, 'Targeting');
assert.strictEqual(ru.DIOHUD.Settings.TargetIndicatorImage.Name, 'Изображение индикатора цели');
assert.strictEqual(ru.DIOHUD.Settings.TargetIndicatorColor.Name, 'Цвет индикатора цели');
assert.strictEqual(ru.DIOHUD.Settings.SceneOverlayMenu.TurnIndicators, 'Индикаторы хода');
assert.strictEqual(ru.DIOHUD.Settings.CurrentTurnIndicatorImage.Name, 'Индикатор текущего хода');
assert.strictEqual(ru.DIOHUD.Settings.CurrentTurnIndicatorColor.Name, 'Цвет индикатора текущего хода');
assert.strictEqual(ru.DIOHUD.Settings.NextTurnIndicatorImage.Name, 'Индикатор следующего хода');
assert.strictEqual(ru.DIOHUD.Settings.NextTurnIndicatorColor.Name, 'Цвет индикатора следующего хода');
assert.strictEqual(ru.DIOHUD.Settings.TraveledPathNodeSize.Name, 'Размер узлов маршрута');
assert.match(main, /TURN_INDICATOR_SETTINGS\.currentImage/);
assert.match(main, /TURN_INDICATOR_SETTINGS\.currentColor/);
assert.match(main, /TURN_INDICATOR_SETTINGS\.nextImage/);
assert.match(main, /TURN_INDICATOR_SETTINGS\.nextColor/);
assert.match(main, /subsystemSettingsFilePickerMarkup\(TURN_INDICATOR_SETTINGS\.currentImage/);
assert.match(main, /subsystemSettingsColorMarkup\(TURN_INDICATOR_SETTINGS\.currentColor/);
assert.match(main, /subsystemSettingsFilePickerMarkup\(TURN_INDICATOR_SETTINGS\.nextImage/);
assert.match(main, /subsystemSettingsColorMarkup\(TURN_INDICATOR_SETTINGS\.nextColor/);
assert.match(mainOnly, /subsystemSettingsNumberMarkup\(MOVEMENT_RULER_SETTINGS\.nodeSize/);
assert.match(movementRuler, /game\.settings\.register\(MODULE_ID, MOVEMENT_RULER_SETTINGS\.nodeSize/);
assert.ok(fs.existsSync(path.join(root, 'assets', 'turn', 'current.svg')), 'default current-turn indicator asset must exist');
assert.ok(fs.existsSync(path.join(root, 'assets', 'turn', 'next.svg')), 'default next-turn indicator asset must exist');
assert.match(ru.DIOHUD.Settings.Presets.Hint, /визуальных параметров/);
}

console.log('PASS: settings-regression.cjs');
