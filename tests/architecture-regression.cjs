'use strict';

// Consolidated regression suite: architecture-regression.cjs
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { loadRuntimeSource } = require('./load-runtime-source.cjs');

// ---- main-hud-subsystem-regression.cjs ----
{

const root = path.resolve(__dirname, '..');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'module.json'), 'utf8'));
const main = fs.readFileSync(path.join(root, 'scripts', 'main.js'), 'utf8');
const hud = fs.readFileSync(path.join(root, 'scripts', 'main-hud', 'index.js'), 'utf8');
const state = fs.readFileSync(path.join(root, 'scripts', 'main-hud', 'state.js'), 'utf8');

assert.match(main, /import \{ createMainHudSubsystem \} from "\.\/main-hud\/index\.js";/);
assert.match(main, /import \{ createMainHudState \} from "\.\/main-hud\/state\.js";/);
assert.match(main, /const uiState = createMainHudState\(\);/);
assert.match(main, /const mainHudSubsystem = createMainHudSubsystem\(\{/);
assert.match(main, /function scheduleRender\(\) \{ return mainHudSubsystem\.scheduleRender\(\); \}/);
assert.match(main, /function removeHUD\(\) \{ return mainHudSubsystem\.removeHUD\(\); \}/);
assert.match(hud, /function renderHUD\(\)/);
assert.match(hud, /function renderPortrait\(/);
assert.match(hud, /function renderActions\(/);
assert.match(hud, /function renderSpells\(/);
assert.match(hud, /function renderItems\(/);
assert.match(hud, /function activateRootListeners\(/);
assert.match(hud, /function showEntryPreview\(/);
assert.match(state, /moneyModifiers:/);
assert.match(state, /statusDurationEditor:/);
assert.doesNotMatch(hud, /Hooks\.(?:on|once)\(/, 'main-hud must not own Foundry hook routing');
assert.doesNotMatch(state, /Hooks\.(?:on|once)\(/, 'main-hud state must not own Foundry hook routing');
assert.doesNotMatch(hud, /createSceneOverlaySubsystem|createTokenHudSubsystem/, 'main-hud must not instantiate sibling subsystems');
}

// ---- independent-canvas-subsystems-regression.cjs ----
{
const root = path.resolve(__dirname, "..");
const main = fs.readFileSync(path.join(root, "scripts", "main.js"), "utf8");
const legacyIndex = fs.readFileSync(path.join(root, "scripts", "scene-overlay", "index.js"), "utf8");
const tokenBridge = fs.readFileSync(path.join(root, "scripts", "scene-overlay", "token-overlay.js"), "utf8");
const distanceBridge = fs.readFileSync(path.join(root, "scripts", "scene-overlay", "distance-overlay.js"), "utf8");
const movementBridge = fs.readFileSync(path.join(root, "scripts", "scene-overlay", "movement-range.js"), "utf8");
const rulerBridge = fs.readFileSync(path.join(root, "scripts", "scene-overlay", "traveled-path.js"), "utf8");
const infoCards = fs.readFileSync(path.join(root, "scripts", "info-cards", "index.js"), "utf8");
const highlighting = fs.readFileSync(path.join(root, "scripts", "token-highlighting", "index.js"), "utf8");
const distance = fs.readFileSync(path.join(root, "scripts", "token-distance", "index.js"), "utf8");
const movement = fs.readFileSync(path.join(root, "scripts", "movement-range", "index.js"), "utf8");
const ruler = fs.readFileSync(path.join(root, "scripts", "movement-ruler", "index.js"), "utf8");
const turn = fs.readFileSync(path.join(root, "scripts", "scene-overlay", "turn-indicators.js"), "utf8");
const ownedSubsystems = `${infoCards}\n${highlighting}\n${distance}\n${movement}\n${ruler}\n${turn}`;

// main.js creates the independent domains directly. The old scene-overlay
// composer is compatibility-only and must not regain runtime ownership.
assert.match(main, /import \{ createInfoCardsSubsystem/);
assert.match(main, /import \{ createTokenDistanceSubsystem \} from "\.\/token-distance\/index\.js"/);
assert.match(main, /import \{ createMovementRangeSubsystem \} from "\.\/movement-range\/index\.js"/);
assert.match(main, /import \{ MOVEMENT_RULER_DEFAULTS, MOVEMENT_RULER_SETTINGS, createMovementRulerSubsystem \} from "\.\/movement-ruler\/index\.js"/);
assert.match(main, /import \{ createTokenHighlightingSubsystem \} from "\.\/token-highlighting\/index\.js"/);
assert.doesNotMatch(main, /import \{ createSceneOverlaySubsystem \}/);
assert.match(main, /const movementRulerSubsystem = createMovementRulerSubsystem\(/);
assert.match(main, /const tokenHighlightingSubsystem = createTokenHighlightingSubsystem\(/);
assert.match(main, /const infoCardsSubsystem = createInfoCardsSubsystem\(/);
assert.match(main, /const tokenDistanceSubsystem = createTokenDistanceSubsystem\(/);
assert.match(main, /const movementRangeSubsystem = createMovementRangeSubsystem\(/);

// Compatibility paths remain thin re-exports/composition only.
assert.match(tokenBridge, /createInfoCardsSubsystem as createTokenOverlay/);
assert.match(distanceBridge, /createTokenDistanceSubsystem as createDistanceOverlay/);
assert.match(movementBridge, /createMovementRangeSubsystem as createMovementRangeOverlay/);
assert.match(rulerBridge, /createMovementRulerSubsystem as createTraveledPathOverlay/);
assert.match(legacyIndex, /Legacy composition bridge/);
assert.doesNotMatch(tokenBridge + distanceBridge + movementBridge + rulerBridge, /const .*State|game\.settings\.register|Hooks\.(?:on|once)\(/);

// Info cards now own only callout-card data, privacy, settings and placement.
assert.match(infoCards, /function getSettingsConfigClass\(/);
assert.match(infoCards, /function registerSettings\(/);
assert.match(infoCards, /function customAltTokenHudCardData\(/);
assert.match(infoCards, /import \{ layoutInfoCards, snapshotInfoCardLayout, reuseInfoCardLayout \} from "\.\/layout\.js"/);
assert.doesNotMatch(infoCards, /nativeBorders:\s*new Map|nativeDecorations:\s*new Map|outlines:\s*new Map|function createOutlineFilter\(/);
assert.doesNotMatch(main, /function customAltTokenHudCardData\(|function getInfoCardSettingsConfigClass\(|function normalizeAltTokenHudHealthEstimates\(/);

// Token highlighting is the sole owner of alpha outlines and suppression of
// Foundry's rectangular border/nameplate/resource decorations.
assert.match(highlighting, /outlines: new Map\(\)/);
assert.match(highlighting, /nativeBorders: new Map\(\)/);
assert.match(highlighting, /nativeDecorations: new Map\(\)/);
assert.match(highlighting, /function createOutlineFilter\(/);
assert.match(highlighting, /function ensureOutline\(/);
assert.match(highlighting, /function suppressNativeDecorations\(/);
assert.match(highlighting, /function onControl\(/);
assert.match(highlighting, /function onRenderHud\(/);
assert.match(highlighting, /function onHighlight\(/);
assert.match(main, /Hooks\.on\("highlightObjects", onCustomAltTokenHudHighlight\)/);
assert.match(main, /Hooks\.on\("controlToken", onCustomAltTokenHudControl\)/);
assert.match(main, /Hooks\.on\("renderTokenHUD", onCustomAltTokenHudRenderHud\)/);

// Distance owns target/placement range state plus target/ruler/drag/hover labels.
assert.match(distance, /const hudSpellPlacementRangeState = \{/);
assert.match(distance, /const hudTargetDistanceIndicatorState = \{/);
assert.match(distance, /function hudStandardRulerDistanceContext\(/);
assert.match(distance, /const rangeHighlights = new Map\(\)/);
assert.match(distance, /function registerSettings\(/);
assert.doesNotMatch(distance, /createInfoCardsSubsystem|routeAvoidanceZones/);

// Reachable movement area is independent from path/ruler rendering.
assert.match(movement, /const movementRangeOverlayState = \{/);
assert.match(movement, /function movementRangeReachableCells\(/);
assert.match(movement, /function registerSettings\(/);
assert.doesNotMatch(movement, /routes: new Map|TokenRuler|screenAvoidanceZones/);

// Movement ruler owns the traveled path, Undo checkpoints, route labels and
// suppression of Core TokenRuler presentation through public APIs.
assert.match(ruler, /movement\?\.passed\?\.waypoints/);
assert.match(ruler, /routes: new Map\(\)/);
assert.match(ruler, /participantRoutes: new Map\(\)/);
assert.match(ruler, /function finalizeActiveTurn\(/);
assert.match(ruler, /pendingUndo: new Map\(\)/);
assert.match(ruler, /operations: \[\]/);
assert.match(ruler, /function onHoverToken\(token, hovered\)/);
assert.match(ruler, /stops: \[\]/);
assert.match(ruler, /canvas\?\.grid\?\.measurePath\?\.\(points\)/);
assert.match(ruler, /function outlinedText\(label, baseStyle, outlineWidth\)/);
assert.match(ruler, /function routeDisplaySegments\(points\)/);
assert.match(ruler, /function segmentIntersection\(a, b\)/);
assert.match(ruler, /laneSpacing/);
assert.match(ruler, /movement\.showRuler = false/);
assert.match(ruler, /class DioHiddenTokenRuler extends BaseRuler[\s\S]*?get isVisible\(\) \{ return false; \}/);
assert.match(ruler, /function screenAvoidanceZones\(\)/);
assert.match(main, /Hooks\.on\("canvasConfig"[\s\S]*?movementRulerSubsystem\.installCoreRulerSuppression\(\)/);
assert.match(main, /Hooks\.on\("preMoveToken"[\s\S]*?movementRulerSubsystem\.onPreMoveToken/);

// Cards consume only the ruler's read-only screen avoidance geometry; distance
// consumes only the highlighting filter factory. No reverse ownership exists.
assert.match(main, /routeAvoidanceZones: \(\) => movementRulerSubsystem\.screenAvoidanceZones\(\)/);
assert.match(main, /createOutlineFilter: color => tokenHighlightingSubsystem\.createOutlineFilter\(color\)/);
assert.match(infoCards, /routeAvoidanceZones = \(\) => \(\{ segments: \[\], rects: \[\] \}\)/);
assert.match(infoCards, /const routes = multiple \? routeAvoidanceZones/);

// Foundry hook routing remains centralized in main.js.
assert.match(main, /Hooks\.on\("hoverToken", onHudDistanceIndicatorHoverToken\)/);
assert.match(main, /Hooks\.on\("hoverToken", \(token, hovered\) => movementRulerSubsystem\.onHoverToken/);
assert.match(main, /Hooks\.on\("hoverToken", onCustomAltTokenHudHover\)/);
assert.match(main, /Hooks\.on\("moveToken", onTokenMoved\)/);
assert.match(main, /for \(const hookName of \["createWall", "updateWall", "deleteWall", "createRegion", "updateRegion", "deleteRegion"\]\)/);
assert.match(main, /for \(const hookName of \["sightRefresh", "visibilityRefresh"\]\)/);
assert.doesNotMatch(ownedSubsystems, /Hooks\.(?:on|once)\(/, "independent subsystems must not silently own Foundry hook routing");
assert.doesNotMatch(ownedSubsystems, /\bscheduleRender\s*\(/);
assert.doesNotMatch(ownedSubsystems, /\brenderHUD\s*\(/);
assert.doesNotMatch(ownedSubsystems, /from ["']\.\.\/main\.js["']/);

// Turn indicators remain their own pre-existing scene subsystem.
assert.match(turn, /TURN_INDICATOR_DEFAULTS/);
assert.match(turn, /modules\/dio-combat-hud\/assets\/turn\/current\.svg/);
assert.match(turn, /modules\/dio-combat-hud\/assets\/turn\/next\.svg/);
assert.match(turn, /CONFIG\?\.Combat\?\.settings\?\.skipDefeated/);
assert.match(turn, /token\?\.turnMarker/);
assert.match(turn, /function ensureAnimationTicker\(\)/);
assert.match(turn, /prefers-reduced-motion: reduce/);
assert.match(turn, /PrimaryCanvasObjectMixin/);
assert.match(turn, /canvas\.primary\.addChild\(sprite\)/);
assert.doesNotMatch(turn, /Hooks\.(?:on|once)\(/);
assert.match(main, /turnIndicatorSubsystem\.onCanvasReady\(\)/);
assert.match(main, /turnIndicatorSubsystem\.onTokenDrawOrRefresh\(token\)/);
assert.match(main, /turnIndicatorSubsystem\.refresh\(\)/);
}

// ---- token-hud-subsystem-regression.cjs ----
{

const root = path.resolve(__dirname, "..");
const main = fs.readFileSync(path.join(root, "scripts", "main.js"), "utf8");
const tokenHud = fs.readFileSync(path.join(root, "scripts", "token-hud", "index.js"), "utf8");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "module.json"), "utf8"));

assert.match(main, /import \{ createTokenHudSubsystem \} from "\.\/token-hud\/index\.js";/);
assert.match(main, /const tokenHudSubsystem = createTokenHudSubsystem\(\{/);

// Hook routing remains in main.js and the subsystem does not register its own
// lifecycle hooks or gain authority to rebuild the combat HUD.
assert.doesNotMatch(tokenHud, /Hooks\.(?:on|once)\(/);
assert.doesNotMatch(tokenHud, /\bscheduleRender\s*\(/);
assert.doesNotMatch(tokenHud, /\brenderHUD\s*\(/);
assert.match(main, /Hooks\.on\("renderTokenHUD", decorateCoreTokenHud\)/);
assert.match(main, /Hooks\.on\("canvasPan", \(\) => relayoutRenderedCoreTokenHud\(\)\)/);
assert.match(main, /Hooks\.on\("drawToken", token => scheduleTokenResourceBarLayout\(token\)\)/);

// All TokenHUD runtime surfaces are owned behind the subsystem boundary.
assert.match(tokenHud, /function layoutCoreTokenHud\(/);
assert.match(tokenHud, /function ensureCoreTokenHudRadialState\(/);
assert.match(tokenHud, /function ensureTokenHudStealthyCompatibility\(/);
assert.match(tokenHud, /function ensureCoreTokenHudElevationControl\(/);
assert.match(tokenHud, /function layoutTrackedTokenResourceBars\(/);
assert.match(tokenHud, /moduleId: "token-hud-wildcard"/);
assert.match(tokenHud, /new MutationObserver\(records => \{/);
assert.match(tokenHud, /new ResizeObserver\(\(\) => scheduleCoreTokenHudLayout\(state\)\)/);
assert.match(tokenHud, /function getTokenHudSettingsConfigClass\(/);
assert.match(tokenHud, /function registerSettings\(/);
assert.match(tokenHud, /function registerMenu\(/);
assert.match(main, /tokenHudSubsystem\.registerSettings\(\)/);
assert.match(main, /tokenHudSubsystem\.registerMenu\(\)/);
assert.doesNotMatch(main, /function getTokenHudSettingsConfigClass\(/);

// Third-party controls remain their original DOM nodes. The radial runtime must
// never clone/replace foreign controls just to position them.
assert.doesNotMatch(tokenHud, /\.cloneNode\s*\(/);
assert.match(tokenHud, /item\.dataset\.dioTokenHudRingItem = "true"/);

// Stable compatibility facade keeps the rest of the existing module unaware
// of the extraction.
for (const name of [
  "tokenHudRootElement", "tokenConfiguredBarData", "tokenResourceBarData",
  "clampTokenHudNumber", "tokenHudStealthyFieldState",
  "captureTokenHudStealthyRollPrivacy", "scheduleTokenResourceBarLayout",
  "decorateCoreTokenHud", "syncRenderedCoreTokenHudStealthyState",
  "relayoutRenderedCoreTokenHud", "rerenderCoreTokenHud",
  "teardownCoreTokenHudRadial"
]) {
  assert.match(main, new RegExp(`function ${name}\\(`), `${name} facade must remain in main.js`);
}
}

// ---- combat-carousel-subsystem-regression.cjs ----
{
const root = path.resolve(__dirname, '..');
const main = fs.readFileSync(path.join(root, 'scripts', 'main.js'), 'utf8');
const carousel = fs.readFileSync(path.join(root, 'scripts', 'combat-carousel', 'index.js'), 'utf8');

assert.match(main, /import \{ createCombatCarouselSubsystem \} from "\.\/combat-carousel\/index\.js";/);
assert.match(main, /combatCarousel = createCombatCarouselSubsystem\(\{/);
assert.doesNotMatch(carousel, /Hooks\.(?:on|once)\(/, 'combat-carousel must not own Foundry hook routing');
assert.match(main, /Hooks\.on\("createCombatant"[\s\S]*?combatCarousel\.render\(\)/);
assert.match(main, /Hooks\.on\("updateCombatant"[\s\S]*?combatCarousel\.render\(\)/);
assert.match(main, /Hooks\.on\("deleteCombatant"[\s\S]*?combatCarousel\.render\(\)/);
assert.match(carousel, /function roundCombatEntries\(/);
assert.match(carousel, /function scrollOnePortrait\(/);
assert.match(carousel, /combat\.nextTurn\(\)/);
assert.match(carousel, /combat\.previousTurn\(\)/);
assert.match(carousel, /combat\.nextRound\(\)/);
assert.match(carousel, /combat\.previousRound\(\)/);
assert.match(carousel, /combat\.startCombat\(\)/);
assert.match(carousel, /await combat\.delete\(\)/);
}


// ---- targeting-subsystem-regression.cjs ----
{
const root = path.resolve(__dirname, '..');
const main = fs.readFileSync(path.join(root, 'scripts', 'main.js'), 'utf8');
const targeting = fs.readFileSync(path.join(root, 'scripts', 'targeting', 'index.js'), 'utf8');

assert.match(main, /import \{ createTargetingSubsystem, TARGETING_DEFAULTS, TARGETING_SETTINGS \} from "\.\/targeting\/index\.js";/);
assert.match(main, /const targetingSubsystem = createTargetingSubsystem\(\{/);
assert.doesNotMatch(targeting, /Hooks\.(?:on|once)\(/, 'targeting subsystem must not own Foundry hook routing');
assert.match(main, /Hooks\.on\("targetToken", \(user, token, targeted\) => targetingSubsystem\.onTargetToken/);
assert.match(main, /Hooks\.on\("createRegion"/);
assert.match(main, /Hooks\.on\("deleteRegion"/);
assert.match(main, /targetingSubsystem\.onUpdateToken\(token, changes, operation\)/);
assert.match(main, /document\.addEventListener\("pointerdown", event => \{[\s\S]*?mainHudSubsystem\.onStartupPointerDown\(event, [^\n]+\);[\s\S]*?targetingSubsystem\.onPointerDown\(event\);[\s\S]*?\}, true\)/);
assert.match(targeting, /canvas\.tokens\.activate\(\{ tool \}\)/);
assert.match(targeting, /layer\.setTargets\(wanted, \{ mode: "replace" \}\)/);
assert.match(targeting, /token\.document\.testInsideRegion\?\.\(region\)/);
assert.match(targeting, /token\.document\.getContainmentTestPoints\?\.\(\)/);
}

// ---- calendar-sync-subsystem-regression.cjs ----
{
const root = path.resolve(__dirname, '..');
const main = fs.readFileSync(path.join(root, 'scripts/main.js'), 'utf8');
const clock = fs.readFileSync(path.join(root, 'scripts/time/calendar-sync.js'), 'utf8');

assert.match(main, /import \{ createCalendarSync \} from "\.\/time\/calendar-sync\.js";/);
assert.match(main, /const calendarSync = createCalendarSync\(\{/);
assert.doesNotMatch(main, /let calendarRealTimeSync(?:Timer|LastMs|Remainder|Busy)/);
assert.doesNotMatch(clock, /Hooks\.(?:on|once)\(/, 'calendar clock must not register Foundry hooks');
assert.match(main, /Hooks\.on\("updateWorldTime"[\s\S]*?calendarSync\.resetAnchor\(\)/);
}

console.log('PASS: architecture-regression.cjs');
