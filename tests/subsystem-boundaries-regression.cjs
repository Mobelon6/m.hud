'use strict';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const root = path.resolve(__dirname, '..');
const read = (...parts) => fs.readFileSync(path.join(root, ...parts), 'utf8');
const main = read('scripts', 'main.js');
const tokenHud = read('scripts', 'token-hud', 'index.js');
const cards = read('scripts', 'info-cards', 'index.js');
const highlighting = read('scripts', 'token-highlighting', 'index.js');
const distance = read('scripts', 'token-distance', 'index.js');
const range = read('scripts', 'movement-range', 'index.js');
const ruler = read('scripts', 'movement-ruler', 'index.js');

// Five user-requested domains must have their own concrete subsystem owner.
for (const [name, source, factory] of [
  ['token-hud', tokenHud, 'createTokenHudSubsystem'],
  ['token-distance', distance, 'createTokenDistanceSubsystem'],
  ['movement-range', range, 'createMovementRangeSubsystem'],
  ['movement-ruler', ruler, 'createMovementRulerSubsystem'],
  ['token-highlighting', highlighting, 'createTokenHighlightingSubsystem']
]) {
  assert.match(source, new RegExp(`export function ${factory}\\(`), `${name} factory must exist`);
  assert.doesNotMatch(source, /Hooks\.(?:on|once)\(/, `${name} must not own Foundry hook routing`);
  assert.doesNotMatch(source, /from ["']\.\.\/main\.js["']/, `${name} must not import the monolith`);
}

// Token HUD owns both runtime and its settings/menu.
assert.match(tokenHud, /function layoutCoreTokenHud\(/);
assert.match(tokenHud, /function getTokenHudSettingsConfigClass\(/);
assert.match(tokenHud, /function registerSettings\(/);
assert.match(tokenHud, /function registerMenu\(/);
assert.doesNotMatch(main, /function getTokenHudSettingsConfigClass\(/);

// Callout cards and highlighting are cleanly separated.
assert.match(cards, /function customAltTokenHudCardData\(/);
assert.match(cards, /import \{ layoutInfoCards, snapshotInfoCardLayout, reuseInfoCardLayout \} from "\.\/layout\.js"/);
assert.doesNotMatch(cards, /nativeBorders:\s*new Map|nativeDecorations:\s*new Map|outlines:\s*new Map|function createOutlineFilter\(/);
assert.doesNotMatch(cards, /customAltTokenHudHideNative\(|customAltTokenHudSyncAllOutlineReasons\(/,
  'info-cards must not retain dangling calls into extracted highlighting implementation');
assert.match(highlighting, /outlines: new Map\(\)/);
assert.match(highlighting, /nativeBorders: new Map\(\)/);
assert.match(highlighting, /nativeDecorations: new Map\(\)/);
assert.match(highlighting, /function createOutlineFilter\(/);
assert.match(highlighting, /function onHover\(/);
assert.match(highlighting, /function onControl\(/);
assert.match(highlighting, /function onRenderHud\(/);

// Token-distance owns every distance presentation mode and no card placement state.
for (const symbol of [
  'hudSpellPlacementRangeState', 'hudTargetDistanceIndicatorState',
  'hudStandardRulerDistanceContext', 'hudTokenDragDistanceContext',
  'hudTokenHoverDistanceContext', 'rangeHighlights'
]) assert.ok(distance.includes(symbol), `${symbol} must remain in token-distance`);
assert.doesNotMatch(distance, /customAltTokenHudBuildPlacementClusters|hoveredTokenIds/);

// Reachability and traveled-path/ruler mechanics are separate domains.
assert.match(range, /const movementRangeOverlayState = \{/);
assert.match(range, /function movementRangeReachableCells\(/);
assert.doesNotMatch(range, /routes: new Map|DioHiddenTokenRuler|screenAvoidanceZones/);
assert.match(ruler, /routes: new Map\(\)/);
assert.match(ruler, /pendingUndo: new Map\(\)/);
assert.match(ruler, /class DioHiddenTokenRuler extends BaseRuler/);
assert.match(ruler, /function screenAvoidanceZones\(/);
assert.doesNotMatch(ruler, /movementRangeReachableCells|movementRangeOverlayState/);

// Cross-domain dependencies remain narrow and explicit in the composition root.
assert.match(main, /routeAvoidanceZones: \(\) => movementRulerSubsystem\.screenAvoidanceZones\(\)/);
assert.match(main, /createOutlineFilter: color => tokenHighlightingSubsystem\.createOutlineFilter\(color\)/);
assert.match(main, /function onCustomAltTokenHudHighlight\(active\) \{[\s\S]*?tokenHighlightingSubsystem\.onHighlight\(active\);[\s\S]*?infoCardsSubsystem\.onHighlight\(active\);/);
assert.match(main, /function onCustomAltTokenHudHover\(token, hovered\) \{[\s\S]*?tokenHighlightingSubsystem\.onHover\(token, hovered\);[\s\S]*?infoCardsSubsystem\.onHover\(token, hovered\);/);

// Old scene-overlay import locations are compatibility bridges only.
assert.match(read('scripts', 'scene-overlay', 'distance-overlay.js'), /createTokenDistanceSubsystem as createDistanceOverlay/);
assert.match(read('scripts', 'scene-overlay', 'movement-range.js'), /createMovementRangeSubsystem as createMovementRangeOverlay/);
assert.match(read('scripts', 'scene-overlay', 'traveled-path.js'), /createMovementRulerSubsystem as createTraveledPathOverlay/);
assert.match(read('scripts', 'scene-overlay', 'token-overlay.js'), /createInfoCardsSubsystem as createTokenOverlay/);

console.log('PASS: subsystem-boundaries-regression.cjs');
