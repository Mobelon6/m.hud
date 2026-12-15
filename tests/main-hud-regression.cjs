'use strict';

// Consolidated regression suite: main-hud-regression.cjs
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { loadRuntimeSource } = require('./load-runtime-source.cjs');

// ---- regression.cjs ----
{

const root = path.resolve(__dirname, '..');
const source = loadRuntimeSource(root);
const css = fs.readFileSync(path.join(root, 'styles/hud.css'), 'utf8');
const dictionaries = ['ru', 'en'].map(lang => JSON.parse(fs.readFileSync(path.join(root, 'lang', `${lang}.json`))));
const lookup = (data, key) => key.split('.').reduce((value, part) => value?.[part], data);

// Every statically referenced localization key must exist in both dictionaries.
for (const match of source.matchAll(/(?:localize|format)\("(DIOHUD\.[^"]+)"/g)) {
  for (const dictionary of dictionaries) assert.equal(typeof lookup(dictionary, match[1]), 'string', match[1]);
}

// Smoke-load runtime code and expose a few pure helpers used by the current HUD.
const context = {
  console,
  structuredClone,
  Hooks: { once() {}, on() {} },
  window: { addEventListener() {} },
  game: {
    i18n: { lang: 'en', localize: key => lookup(dictionaries[1], key) || key },
    settings: { get() { return undefined; } }
  }
};
vm.createContext(context);
vm.runInContext(`${source}\nglobalThis.test={estimateHudNumberWidth,normalizeLayoutSettings,migrateLegacyLayoutToPreset,multiCommandSectorColor,spellLevelColumns};`, context);
assert.ok(context.test.estimateHudNumberWidth('100', 20) > context.test.estimateHudNumberWidth('1', 20));
assert.deepEqual(JSON.parse(JSON.stringify(context.test.spellLevelColumns([0,1,2,3,4,5,6,7,8,9]))), [[0,1,2,3],[4,5,6],[7,8],[9]]);
assert.equal(context.test.multiCommandSectorColor(1), 'rgba(244, 26, 26, 0)');
assert.equal(context.test.multiCommandSectorColor(0.25), 'rgba(244, 26, 26, 0.800)');

// Current preset migration remains intentionally supported and is not dead legacy.
assert.match(source, /const LEGACY_LAYOUT_DEFAULTS = Object\.freeze\(/);
assert.match(source, /function migrateLegacyLayoutToPreset\(/);
assert.match(source, /game\.settings\.registerMenu\(MODULE_ID, "presets"/);

// Current solo control geometry.
assert.match(css, /\.dio-hud-state-button \{ left: 73px; top: 125\.5px;/);
assert.match(css, /\.dio-hud-roll-launcher \{ left: 367px; top: 125\.5px;/);
assert.match(css, /\.dio-hud-main-hand \{ left: 72px; top: 315px;/);
assert.match(css, /\.dio-hud-off-hand \{ left: 368px; top: 315px;/);

// Current multi-token HP architecture.
assert.match(source, /function multiCommandSectorValuePath\(/);
assert.match(source, /function multiCommandResourceUnitMarkup\(/);
assert.match(source, /dio-hud-multi-resource-hp-rings/);
assert.match(source, /const hpTempBadgeDiameter = hpTempVisualWidth \* 0\.9/);
assert.match(css, /\.dio-hud-resource-value-temp-hp::before \{[\s\S]*background: #556DA5;/);

// Current group-token architecture.
assert.match(source, /function groupTokenModeEntries\(/);
assert.match(source, /function renderGroupTokenPortraitSurface\(/);
assert.match(source, /data-group-source="true"/);

// Current control backplates / status outline.
assert.match(source, /function controlD20BackdropMarkup\(/);
assert.match(css, /\.dio-hud-status-trigger i \{[\s\S]*text-shadow:[\s\S]*#1F1F1F/);
assert.match(css, /\.dio-hud-radial-button-backdrop-hex \{[\s\S]*fill: #1F1F1F/);


// Direct solo HP/SP editing and player permission setting.
assert.match(source, /function canEditHudResourceValues\(actor, kind = "hp"\)/);
assert.match(source, /canEditHudResourceValues\(actor, "sp"\)/);
assert.match(source, /canEditHudResourceValues\(actor, kind\)/);
assert.match(source, /allowPlayerHpSpEdit/);
assert.match(source, /data-resource-value-edit="hp"/);
assert.match(source, /data-resource-value-edit="sp"/);
assert.match(source, /async function setHudResourceValue\(actor, kind, rawValue, target = null\)/);
assert.match(css, /\.dio-hud-resource-value-input \{/);
assert.match(css, /pointer-events: auto;/);


assert.match(source, /effectBackplateColor: "#6D4B27"/);
assert.match(source, /const EDGE_SEGMENT_OUTER_DEPTH = 0/);
assert.match(source, /halfLength: edgeLength \/ 2/);
assert.match(source, /const outerA = \{ \.\.\.basis\.edgeStart \}/);
assert.match(source, /const outerB = \{ \.\.\.basis\.edgeEnd \}/);
assert.match(source, /firstRowCapacity: 5/);
assert.match(source, /function effectPyramidRows\(total, firstRowCapacity = 5\)/);
assert.match(css, /rgba\(109, 75, 39, \.306\)/);

// Status backplates must remain fixed brown across themes, while status icon interiors are transparent.
assert.match(source, /setProperty\("--dio-effect-segment-fill", colorWithOpacity\("#6D4B27", settings\.effectBackplateOpacity, "#6D4B27"\)\)/);
assert.match(css, /#dio-combat-hud-root \.dio-hud-effect-icon \{[\s\S]*?background: transparent !important;[\s\S]*?background-color: transparent !important;[\s\S]*?background-image: none !important;/);
assert.match(css, /#dio-combat-hud-root \.dio-hud-effect-icon \.dio-hud-dnd5e-status-icon \{[\s\S]*?background: transparent !important;/);
}

// ---- layout-anchor-regression.cjs ----
{
const js = loadRuntimeSource(process.cwd());
const css = fs.readFileSync('styles/hud.css', 'utf8');

assert.match(js, /const actionAnchorWidth = \(2 \* cell\) \+ 7 \+ 20;/, 'Actions dependent controls must use the two-column stable reference width');
assert.match(js, /"--dio-action-anchor-x": `\$\{actionAnchorWidth \/ 2\}px`/, 'Actions must publish a stable lower-left X reference');
assert.match(css, /\.dio-hud-relative-control \{[\s\S]*left: 0;[\s\S]*bottom: 0;/, 'Dependent panel controls must be lower-left anchored');
assert.match(css, /\.dio-hud-action-pages \{[\s\S]*--dio-action-anchor-x[\s\S]*--dio-action-anchor-y/, 'Action buttons must use stable action anchor variables');
assert.match(css, /\.dio-hud-spell-pages \{[\s\S]*--dio-spell-anchor-x[\s\S]*--dio-spell-anchor-y/, 'Spell level buttons must use stable spell anchor variables');
assert.match(js, /const currentResourceDistance = Math\.max\(0, Number\(bottomBacking\.outerRadius\) \|\| 0\) \* 0\.60;/, 'Current HP/SP positions must be at backing midpoint + 10%');
assert.match(js, /const hpMaxPoint = \{ x: hpCurrentPoint\.x, y: hpCurrentPoint\.y \+ resourceMaxVerticalGap \};/, 'HP maximum must share the current HP vertical axis');
assert.match(js, /const spMaxPoint = \{ x: spCurrentPoint\.x, y: spCurrentPoint\.y \+ resourceMaxVerticalGap \};/, 'SP maximum must share the current SP vertical axis');
assert.match(css, /\.dio-hud-stat-adjuster \{[\s\S]*column-gap: 0;[\s\S]*row-gap: 2px;/, 'Stat adjuster must use compact horizontal spacing');
assert.match(css, /\.dio-hud-multi-return-arrow::before \{[\s\S]*width: 7px;[\s\S]*height: 3px;/, 'Return arrow must use the shortened thick shaft');
}

// ---- identity-summary-tooltip-regression.cjs ----
{

const js = loadRuntimeSource(process.cwd());
const css = fs.readFileSync("styles/hud.css", "utf8");
const ru = JSON.parse(fs.readFileSync("lang/ru.json", "utf8"));

assert.match(js, /function characterIdentityTooltipData\(actor\)/);
assert.match(js, /attributes\.encumbrance\?\.max/);
assert.match(js, /formatHudWeight\(carrying \* 2, actor\)/);
assert.match(js, /const runningLong = Math\.max\(0, strength\)/);
assert.match(js, /const standingLong = runningLong \/ 2/);
assert.match(js, /const runningHigh = Math\.max\(0, 3 \+ strengthMod\)/);
assert.match(js, /const standingHigh = runningHigh \/ 2/);
assert.match(js, /data-character-summary-trigger/);
assert.match(js, /renderCharacterIdentityTooltip\(actor\)/);
assert.match(js, /setCharacterIdentityTooltipVisible\(root, true\)/);
assert.match(css, /\.dio-hud-identity-tooltip \{[\s\S]*?left: 220px;[\s\S]*?top: 8px;/);
assert.match(css, /\.dio-hud-identity-name \{[\s\S]*?pointer-events: auto;/);
assert.equal(ru.DIOHUD.IdentityTooltip.Alignment, "Мировоззрение");
assert.equal(ru.DIOHUD.IdentityTooltip.Carrying, "Грузоподъемность");
assert.equal(ru.DIOHUD.IdentityTooltip.Running, "с разбега");
}

// ---- initiative-status-position-regression.cjs ----
{

const source = loadRuntimeSource(process.cwd());

// HUD initiative dialogs must always receive a concrete subtitle rather than
// allowing wrappers to leak an actual undefined value into DnD5e's window frame.
assert.match(source, /window: \{ subtitle: String\(actor\.name \?\? token\?\.name \?\? ""\) \}/);
assert.match(source, /async function rollInitiative\(actor, token, _event = null, captured = null\)[\s\S]*D20Roll\.build\([\s\S]*window: \{ subtitle:[\s\S]*combat\.rollInitiative\(\[combatant\.id\]/);

// Side status icons move visually by one full radius after the second upward nudge.
// The backplates still use the unmodified pyramid geometry in effectBackplateSpec.
assert.match(source, /const sideIconYOffset = \["temporary", "item"\]\.includes\(String\(group\)\) \? -\(pyramid\.iconSize \/ 2\) : 0;/);
assert.match(source, /const renderedY = position\.y \+ sideIconYOffset;/);
assert.match(source, /function effectBackplateSpec\([\s\S]*const pyramid = effectPyramidOptions\(settings, group\);/);
assert.doesNotMatch(source, /function effectPyramidOptions[\s\S]{0,700}sideIconYOffset/);
}

// ---- outside-click-dismissal-regression.cjs ----
{

const js = loadRuntimeSource(process.cwd());

assert.match(js, /function closePinnedPreviewOnOutsideClick\(event\)/);
assert.match(js, /target\.closest\(`#\$\{TOOLTIP_LAYER_ID\} \.dio-hud-card-preview`\)/);
assert.match(js, /document\.addEventListener\("click", closePinnedPreviewOnOutsideClick\)/);
assert.match(js, /function closeSelectionMenusOnOutsideClick\(event\)/);
assert.match(js, /uiState\.chooser = null;/);
assert.match(js, /uiState\.rollPanel = null;/);
assert.match(js, /uiState\.movementMenu = false;/);
assert.match(js, /uiState\.statusMenu = false;/);
assert.match(js, /data-command="choose-actions"/);
assert.match(js, /data-command="open-rolls"/);
assert.match(js, /document\.addEventListener\("click", closeSelectionMenusOnOutsideClick\)/);
assert.doesNotMatch(js, /document\.addEventListener\("click", closeMovementMenuOnOutsideClick\)/);
assert.doesNotMatch(js, /document\.addEventListener\("click", closeStatusMenuOnOutsideClick\)/);
}

// ---- status-backplate-feather-regression.cjs ----
{

const css = fs.readFileSync("styles/hud.css", "utf8");
const js = loadRuntimeSource(process.cwd());

assert.match(js, /dio-hud-edge-segment-soft-filter/);
assert.match(js, /feGaussianBlur stdDeviation="8\.5"/);
assert.match(css, /\.dio-hud-edge-segment \{[\s\S]*?filter: blur\(1\.6px\);[\s\S]*?\}/);
assert.match(js, /effectBackplateColor: "#6D4B27"/);
assert.match(js, /const innerEndDepth = innerFadeStartDepth \+ Math\.max\(EDGE_SEGMENT_INNER_FADE_TAIL, pyramid\.iconSize\);/);
}

// ---- exhaustion-arc-regression.cjs ----
{

const js = loadRuntimeSource(process.cwd());
const css = fs.readFileSync("styles/hud.css", "utf8");

assert.match(js, /const EXHAUSTION_ARC_LEVELS = Object\.freeze\(\[1, 2, 3, 4, 5, 6\]\)/);
assert.match(js, /const radius = 60;/);
assert.match(js, /const centerY = 418;/);
assert.match(js, /const angles = Object\.freeze\(\{ 1: 222, 2: 240, 3: 258, 4: 282, 5: 300, 6: 318 \}\)/);
assert.match(js, /fa-solid fa-skull/);
assert.match(js, /await setActorExhaustionLevel\(actor, exhaustionStep\.dataset\.exhaustionLevel\)/);
assert.match(js, /await setActorExhaustionLevel\(uiState\.actor, Math\.max\(0, clickedLevel - 1\)\)/);
assert.match(css, /font-size: 14px;/);
}

console.log('PASS: main-hud-regression.cjs');
