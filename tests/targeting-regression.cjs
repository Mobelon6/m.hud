'use strict';

// Consolidated regression suite: targeting-regression.cjs
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { loadRuntimeSource, loadTargetingSource } = require('./load-runtime-source.cjs');

// ---- ambient-distance-modes-regression.cjs ----
{
const root = path.resolve(__dirname, "..");
const main = loadRuntimeSource(root);
const css = fs.readFileSync(path.join(root, "styles", "hud.css"), "utf8");
const ru = JSON.parse(fs.readFileSync(path.join(root, "lang", "ru.json"), "utf8"));
const manifest = JSON.parse(fs.readFileSync(path.join(root, "module.json"), "utf8"));

for (const key of ["rulerDragDistanceIndicatorEnabled", "tokenDragDistanceIndicatorEnabled", "tokenHoverDistanceIndicatorEnabled"]) {
  assert.match(main, new RegExp(`game\\.settings\\.register\\(MODULE_ID, key,`));
  assert.ok(main.includes(`"${key}"`), `${key} should be registered as a Scene Overlay functional setting`);
  assert.ok(ru.DIOHUD.Settings.Layout[key]?.Name, `${key} should have a Russian name`);
  assert.ok(ru.DIOHUD.Settings.Layout[key]?.Hint, `${key} should have a Russian hint`);
}

assert.strictEqual(ru.DIOHUD.Settings.Layout.rulerDragDistanceIndicatorEnabled.Name, "Перетаскивание линейки");
assert.strictEqual(ru.DIOHUD.Settings.Layout.tokenDragDistanceIndicatorEnabled.Name, "Перетаскивание токена");
assert.strictEqual(ru.DIOHUD.Settings.Layout.tokenHoverDistanceIndicatorEnabled.Name, "Наведение на токен");
assert.match(ru.DIOHUD.Settings.Layout.tokenHoverDistanceIndicatorEnabled.Hint, /выбранного токена/);
assert.match(ru.DIOHUD.Settings.Layout.tokenHoverDistanceIndicatorEnabled.Hint, /Alt/);
assert.match(ru.DIOHUD.Settings.Layout.tokenHoverDistanceIndicatorEnabled.Hint, /Если токен не выбран/);

assert.match(main, /function hudStandardRulerDistanceContext\(settings\)/);
assert.match(main, /canvas\?\.controls\?\.ruler/);
assert.match(main, /ruler\?\.destination/);
assert.match(main, /function hudTokenDragDistanceContext\(settings\)/);
assert.match(main, /token\?\.isDragged === true/);
assert.match(main, /function hudDraggedDistancePreviewToken\(sourceToken\)/);
assert.match(main, /canvas\?\.tokens\?\.preview\?\.children/);
assert.match(main, /token\?\.previewType === "dragging"/);
assert.match(main, /if \(!sourceId\) return null/);
assert.match(main, /String\(token\.sourceId \?\? ""\) === sourceId/);
assert.match(main, /return previews\.length === 1 \? previews\[0\] : null/);
assert.match(main, /const center = previewToken\?\.center;/);
assert.match(main, /if \(!center \|\| !Number\.isFinite\(Number\(center\.x\)\) \|\| !Number\.isFinite\(Number\(center\.y\)\)\) return \{ mode: "suppressed", tokens: \[\] \}/);
assert.match(main, /sourceCenter: \{ x: Number\(center\.x\), y: Number\(center\.y\),\s*elevation:/);
assert.doesNotMatch(main, /canvas\?\.tokens\?\._draggedToken/, "token drag indicator should not depend on TokenLayer private _draggedToken");
assert.match(main, /function hudTokenHoverDistanceContext\(settings\)/);
assert.match(main, /const sourceToken = hudControlledDistanceSourceToken\(\)/);
assert.match(main, /if \(!sourceToken\) return null/);
assert.match(main, /hudTargetDistanceIndicatorState\.altActive/);
assert.match(main, /mode: "token-hover-all"/);
assert.match(main, /mode: "token-hover"/);
assert.match(main, /isHudDistanceVisibleToken\(token, sourceToken\)/);
assert.match(main, /Hooks\.on\("hoverToken", onHudDistanceIndicatorHoverToken\)/);
assert.match(main, /document\.addEventListener\("keydown", onHudDistanceIndicatorAltKey, true\)/);
assert.match(main, /document\.addEventListener\("keyup", onHudDistanceIndicatorAltKey, true\)/);
assert.match(main, /window\.addEventListener\("pointermove", onHudDistanceIndicatorPointerActivity/);
assert.match(main, /label\.dataset\.distanceMode = context\.mode/);
assert.match(main, /game\.settings\.registerMenu\(MODULE_ID, "sceneOverlayMenu"/);
assert.doesNotMatch(main, /canvas\.interface\.addChild\(/, "ambient distance modes must not add arbitrary PIXI containers to canvas.interface");
}

// ---- remote-owner-roll-regression.cjs ----
{
const root = path.resolve(__dirname, '..');
const js = loadRuntimeSource(root ?? process.cwd());
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'module.json'), 'utf8'));

assert.equal(manifest.socket, true);
assert.match(js, /Hooks\.once\("socketlib\.ready"[\s\S]*remoteRollSocketlibReady = true[\s\S]*registerRemoteRollSocketlib\(\)/);
assert.match(js, /function registerRemoteRollSocketlib\(\)[\s\S]*socketlib[\s\S]*registerModule\(MODULE_ID\)[\s\S]*register\("remoteOwnerRoll", handleSocketlibRemoteOwnerRoll\)/);
assert.match(js, /async function requestRemoteOwnerRoll\(owner, target, roll\)[\s\S]*executeAsUser\("remoteOwnerRoll", owner\.id, payload\)[\s\S]*requestRemoteOwnerRollNative/);
assert.match(js, /function remoteRollDelegationRequested\(event = null\)[\s\S]*event\?\.shiftKey[\s\S]*isModifierActive/);
assert.match(js, /actorId: actor\?\.id[\s\S]*sceneId:[\s\S]*tokenId:/);
assert.match(js, /async function resolveRemoteRollTarget\(data = \{\}\)[\s\S]*game\.actors\?\.get\?\.\(data\.actorId\)/);
assert.match(js, /async function ensureInitiativeCombatantContext\(target\)[\s\S]*initiativeCombatantCandidates\(combat, target\)[\s\S]*createEmbeddedDocuments\("Combatant"/);

// Delegated group prompts must all start before any one player finishes.
assert.match(js, /async function runSelectedTokenAction\(actor, callback, \{ concurrent=false \}=\{\}\)[\s\S]*snapshot\.map\(originalTarget =>[\s\S]*Promise\.allSettled\(tasks\)/);
assert.match(js, /rollSelectedAbility[\s\S]*concurrent: remoteRollDelegationRequested\(event\)/);
assert.match(js, /rollSelectedSkill[\s\S]*concurrent: remoteRollDelegationRequested\(event\)/);
assert.match(js, /rollSelectedTool[\s\S]*concurrent: remoteRollDelegationRequested\(event\)/);
assert.match(js, /rollSelectedDeathSave[\s\S]*concurrent: remoteRollDelegationRequested\(event\)/);

// Main-HUD initiative stays local, while the shared remote transport exposes an initiative descriptor for Combat Carousel only.
assert.match(js, /async function rollSelectedInitiative\(actor, _event = null\)[\s\S]*ensureInitiativeCombatantContext\(target\)[\s\S]*rollInitiative\(target\.actor, target\.token, null, \{ target, combat: launchCombat, combatant \}\)/);
assert.match(js, /case "initiative":[\s\S]*?rollInitiative\(actor, token, null, \{ target: \{ actor, token, tokenDocument \} \}\)/);
assert.doesNotMatch(js, /\{ kind: "initiative" \}/);
assert.match(js, /async function rollInitiative\(actor, token, _event = null, captured = null\)[\s\S]*D20Roll\.build\([\s\S]*window: \{ subtitle:[\s\S]*combat\.rollInitiative\(\[combatant\.id\]/);
assert.match(js, /hudInitiativeAddressValid\(combat, target, combatant\)/);
assert.doesNotMatch(js, /_cachedInitiativeRoll/);

assert.match(js, /Hooks\.once\("ready"[\s\S]*registerRemoteRollNativeSocket\(\)/);
assert.doesNotMatch(js, /Hooks\.once\("init"[\s\S]{0,300}registerRemoteRollSocketlib\(\)/);
}

// ---- spell-placement-range-overlay-regression.cjs ----
{

const root = path.resolve(__dirname, "..");
const main = loadRuntimeSource(root);
const manifest = JSON.parse(fs.readFileSync(path.join(root, "module.json"), "utf8"));

assert.match(main, /SPELL_PLACEMENT_RANGE_HIGHLIGHT_ID = `\$\{MODULE_ID\}\.spell-placement-range`/);
assert.match(main, /Hooks\.on\("dnd5e\.preActivityConsumption"/);
assert.match(main, /usageConfig\?\.create\?\.measuredTemplate === true/);
assert.match(main, /gridLayer\.addHighlightLayer\?\.\(SPELL_PLACEMENT_RANGE_HIGHLIGHT_ID\)/);
assert.match(main, /layer\.drawCircle\?\.\(/);
assert.match(main, /settings\.reachabilityAreaColor/);
assert.match(main, /normalizeHexColor\(settings\.reachabilityAreaColor, SPELL_PLACEMENT_RANGE_DEFAULT_COLOR\)/);
assert.doesNotMatch(main, /canvas\.interface\.addChild\(/, "spell placement guide must not attach arbitrary display objects to canvas.interface");

const drawn = { clear: 0, circle: null };
const layer = {
  clear() { drawn.clear++; },
  beginFill() {},
  lineStyle() {},
  drawCircle(x, y, r) { drawn.circle = { x, y, r }; },
  endFill() {}
};
const context = {
  console,
  structuredClone,
  MODULE_ID: "dio-combat-hud",
  CONFIG: { DND5E: { movementUnits: { ft: { conversion: 1 }, m: { conversion: 10 / 3 } } } },
  canvas: {
    ready: true,
    scene: { grid: { units: "ft", distance: 5 } },
    dimensions: { size: 100, distance: 5, uiScale: 1 },
    grid: { size: 100 },
    interface: { grid: {
      getHighlightLayer() { return layer; },
      addHighlightLayer() { return layer; },
      clearHighlightLayer() { drawn.clear++; }
    } },
    tokens: { placeables: [] }
  },
  uiState: { hudUseSession: { id: "session-1", tokenIds: ["source"] }, token: null, actor: null },
  hudSpellPlacementRangeState: { sessionId: null, activity: null, tokenId: null }
};
vm.createContext(context);
const distanceSource = fs.readFileSync(path.join(root, "scripts", "token-distance", "index.js"), "utf8");
const start = distanceSource.indexOf("function hudTargetRangeSceneUnits(");
const end = distanceSource.indexOf("function clearHudSpellPlacementRange(", start);
assert.ok(start >= 0 && end > start);
let source = distanceSource.slice(start, end);
vm.runInContext(`${source}\nglobalThis.__spellRange={hudActivityCreatesAreaPlacement,hudSpellPlacementRangeRadiusPixels};`, context);
const api = context.__spellRange;
assert.strictEqual(api.hudActivityCreatesAreaPlacement({ target: { template: { type: "circle" } } }, { create: { measuredTemplate: true } }), true);
assert.strictEqual(api.hudActivityCreatesAreaPlacement({ target: { template: { type: "circle" } } }, { create: { measuredTemplate: false } }), false);
assert.strictEqual(api.hudActivityCreatesAreaPlacement({ target: { template: { type: "" } } }, { create: { measuredTemplate: true } }), false);
assert.strictEqual(api.hudSpellPlacementRangeRadiusPixels({ range: { units: "ft", value: 60 } }), 1200);
assert.strictEqual(api.hudSpellPlacementRangeRadiusPixels({ range: { units: "any" } }), null);
assert.strictEqual(api.hudSpellPlacementRangeRadiusPixels({ range: { units: "self" } }), null);
}

// ---- target-confirmation-cache-regression.cjs ----
{

const root = path.resolve(__dirname, '..');
const main = loadRuntimeSource(root);
const css = fs.readFileSync(path.join(root, 'styles', 'hud.css'), 'utf8');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'module.json'), 'utf8'));
const ru = JSON.parse(fs.readFileSync(path.join(root, 'lang', 'ru.json'), 'utf8'));


// A session-local target pool survives filtering and drives portrait rendering.
assert.match(main, /cachedTargetIds: new Set\(\)/);
assert.match(main, /function hudTargetCachedTokens\(\)/);
assert.match(main, /return hudTargetCachedTokens\(\)\.map\(token =>/);
assert.match(main, /function syncHudTargetSelectionFromCache\(\{ resumeNative = true \} = \{\}\)/);
assert.match(main, /const shouldTarget = !hudTargetConfirmationState\.manuallyDisabledTargetIds\.has\(id\)/);
assert.match(main, /&& hudTargetPassesUiFilters\(token, sourceToken\)/);
assert.match(main, /setHudTargetState\(token, shouldTarget, \{ suppressCache: true \}\)/);

// Portrait enable/disable and filter/option changes are undoable snapshots rather than destructive clears.
assert.match(main, /manuallyDisabledTargetIds: new Set\(\)/);
assert.match(main, /manuallyDisabledTargetIds: Array\.from\(hudTargetConfirmationState\.manuallyDisabledTargetIds\)/);
assert.match(main, /function toggleHudTargetConfirmationCachedTarget\(id\)/);
assert.match(main, /toggleHudTargetConfirmationCachedTarget\(portraitTarget\.dataset\.targetTokenId\)/);
assert.doesNotMatch(main, /function removeHudTargetConfirmationCachedTarget\(id\)/);

// Filter/option changes are undoable snapshots rather than destructive clears.
assert.match(main, /function hudTargetConfirmationSnapshot\(\)/);
assert.match(main, /cachedTargetIds: Array\.from\(hudTargetConfirmationState\.cachedTargetIds\)/);
assert.match(main, /pushHudTargetConfirmationHistory\(\)/);
assert.match(main, /restoreHudTargetConfirmationSnapshot\(snapshot\)/);
assert.match(main, /hudTargetConfirmationState\.history\.pop\(\)/);
assert.match(main, /data-target-filter="all"/);
assert.match(main, /data-target-filter="allies"/);
assert.match(main, /data-target-filter="enemies"/);
assert.match(main, /data-target-option="includeUnconscious"/);
assert.match(main, /data-target-option="wrapsCorners"/);

// Excluded cached targets stay visible but visually extinguished.
assert.match(main, /is-filtered-out/);
assert.match(css, /\.dio-hud-target-confirmation-target\.is-filtered-out[\s\S]*?opacity: \.28;[\s\S]*?grayscale/);

// The two left-side groups are compact independently.
assert.match(css, /\.dio-hud-target-confirmation-filter-group,[\s\S]*?\.dio-hud-target-confirmation-toggle-group[\s\S]*?gap: 1px;/);
assert.strictEqual(ru.DIOHUD.TargetConfirmation.FilterAll, 'Все цели');
assert.strictEqual(ru.DIOHUD.TargetConfirmation.FilterAllies, 'Только союзники');
assert.strictEqual(ru.DIOHUD.TargetConfirmation.FilterEnemies, 'Только враги');
assert.strictEqual(ru.DIOHUD.TargetConfirmation.IncludeUnconscious, 'Цели без сознания');
assert.strictEqual(ru.DIOHUD.TargetConfirmation.WrapsCorners, 'Огибает углы');
}

// ---- target-confirmation-overlay-regression.cjs ----
{

const root = path.resolve(__dirname, "..");
const main = loadRuntimeSource(root);
const css = fs.readFileSync(path.join(root, "styles", "hud.css"), "utf8");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "module.json"), "utf8"));
const ru = JSON.parse(fs.readFileSync(path.join(root, "lang", "ru.json"), "utf8"));


// The replacement is scoped to target confirmation applications opened while
// a Dio item/activity use session is active; unrelated Midi-QOL uses remain native.
assert.match(main, /function isMidiTargetConfirmationApplication\(/);
assert.match(main, /application\?\.constructor\?\.name === "TargetConfirmationDialog"/);
assert.match(main, /includes\("targetconfirmation"\)/);
assert.match(main, /hudTargetApplicationResolution = new WeakMap\(\)/);
assert.match(main, /hudTargetApplicationResolution\.set\(app, Boolean\(value\)\)/);
assert.match(main, /if \(resolution === true\) \{[\s\S]*?scheduleHudUseTargetCleanup\(session, \{ delay: 700 \}\)/);
assert.match(main, /hudTargetConfirmationState\.app \|\| targetingSubsystem\.active\(\)[\s\S]*?setTimeout\(cleanup, 250\)/);
assert.match(main, /if \(!uiState\.hudUseSession \|\| !isMidiTargetConfirmationApplication\(application\)\) return;/);
assert.match(main, /Hooks\.on\("renderApplicationV2", onHudTargetConfirmationApplicationRendered\)/);
assert.match(main, /async function executeEntry[\s\S]*?if \(activityId\) return runActivity\(getActivity\(item, activityId\)\);[\s\S]*?typeof item\.use === "function"/);
assert.match(main, /async function useHandSlot[\s\S]*?item\.use\(config, \{ event \}\)/);
assert.match(main, /element\.inert = true/);
assert.match(main, /element\.style\.display = "none"/);

// Midi remains authoritative: the custom HUD resolves the existing dialog's
// callback instead of starting a parallel item/workflow execution.
assert.match(main, /app\.doCallback\?\.\(Boolean\(value\)\)/);
assert.match(main, /await app\.close\?\.\(\)/);
assert.match(main, /app\?\.data\?\.maxTargets/);

// Target controls include confirm, cancel, clear-all and state undo.
assert.match(main, /data-target-confirmation-action="confirm"/);
assert.match(main, /data-target-confirmation-action="cancel"/);
assert.match(main, /data-target-confirmation-action="clear"/);
assert.match(main, /data-target-confirmation-action="undo"/);
assert.match(main, /hudTargetConfirmationState\.history\.pop\(\)/);
assert.match(main, /token\.setTarget\(value,/);
assert.match(main, /Hooks\.on\("targetToken"/);
assert.match(main, /function hudTargetRangeLimit\(/);
assert.match(main, /midi\.getDistance\(/);
assert.match(main, /canvas\?\.grid\?\.measurePath\?\.\(points\)/);
assert.match(main, /function addHudTargetRangeHighlight\(token\)/);
assert.match(main, /customAltTokenHudCreateOutlineFilter\(TARGET_RANGE_HIGHLIGHT_COLOR\)/);
assert.doesNotMatch(main, /canvas\.interface\.addChild\(/);
assert.match(main, /scheduleHudTargetRangeHighlightRefresh\(\)/);
assert.match(main, /Hooks\.on\("updateToken"/);
assert.match(main, /removeHudTargetRangeHighlights\(\)/);

// Control order is Confirm → Undo → Clear → Cancel.
const confirmIndex = main.indexOf('data-target-confirmation-action="confirm"');
const cancelIndex = main.indexOf('data-target-confirmation-action="cancel"');
const undoIndex = main.indexOf('data-target-confirmation-action="undo"');
const clearIndex = main.indexOf('data-target-confirmation-action="clear"');
assert.ok(confirmIndex < undoIndex && undoIndex < clearIndex && clearIndex < cancelIndex);

// Target HUD vertical position is a visual preset value.
assert.match(main, /game\.settings\.register\(MODULE_ID, "targetConfirmationVerticalPosition"/);
assert.match(main, /targetConfirmationVerticalPosition: 76/);
assert.match(main, /targetConfirmationVerticalPosition: \{ min: 15, max: 85, step: 1 \}/);
assert.match(css, /top: var\(--dio-target-confirmation-top, 76%\)/);
assert.doesNotMatch(main, /game\.settings\.register\(MODULE_ID, "targetConfirmationHeight"/);
assert.strictEqual(ru.DIOHUD.Settings.TargetConfirmationHeight.Name, "Высота окна выбора цели");

// Presentation is an independent adaptive faded overlay with true circular portraits.
assert.match(css, /\.dio-hud-target-confirmation-panel::before/);
assert.match(css, /filter: blur\(13px\)/);
assert.match(css, /--dio-target-panel-width/);
assert.match(css, /grid-template-columns: repeat\(var\(--dio-target-columns, 1\), 74px\)/);
assert.match(css, /\.dio-hud-target-confirmation-portrait[\s\S]*?width: 62px;[\s\S]*?height: 62px;[\s\S]*?aspect-ratio: 1 \/ 1;/);
assert.match(css, /border-radius: 50%/);
assert.strictEqual(ru.DIOHUD.TargetConfirmation.Roll, "Бросок");
assert.strictEqual(ru.DIOHUD.TargetConfirmation.Undo, "Отменить последнее изменение целей или фильтров");

// Portrait clicks are non-destructive cache toggles. Manual off/on state is
// separate from filter eligibility and participates in the same undo snapshots.
assert.match(main, /manuallyDisabledTargetIds: new Set\(\)/);
assert.match(main, /manuallyDisabledTargetIds: Array\.from\(hudTargetConfirmationState\.manuallyDisabledTargetIds\)/);
assert.match(main, /const shouldTarget = !hudTargetConfirmationState\.manuallyDisabledTargetIds\.has\(id\)/);
assert.match(main, /function toggleHudTargetConfirmationCachedTarget\(id\)/);
assert.match(main, /toggleHudTargetConfirmationCachedTarget\(portraitTarget\.dataset\.targetTokenId\)/);
assert.doesNotMatch(main, /function removeHudTargetConfirmationCachedTarget\(id\)/);
}

// ---- target-distance-indicator-regression.cjs ----
{
const root = path.resolve(__dirname, "..");
const main = loadRuntimeSource(root);
const css = fs.readFileSync(path.join(root, "styles", "hud.css"), "utf8");
const ru = JSON.parse(fs.readFileSync(path.join(root, "lang", "ru.json"), "utf8"));
const manifest = JSON.parse(fs.readFileSync(path.join(root, "module.json"), "utf8"));
assert.match(main, /reachabilityAreaColor: SPELL_PLACEMENT_RANGE_DEFAULT_COLOR/);
assert.match(main, /moduleSetting\("targetDistanceIndicatorEnabled", true\)/);
assert.match(main, /targetDistanceIndicatorColor: TARGET_DISTANCE_INDICATOR_DEFAULT_COLOR/);
assert.match(main, /targetDistanceIndicatorSize: 100/);
assert.match(main, /const BOOLEAN_LAYOUT_KEYS = new Set\(\)/);
assert.match(main, /game\.settings\.registerMenu\(MODULE_ID, "sceneOverlayMenu"/);
assert.match(main, /function hudTargetDistanceFeet\(sceneDistance\)/);
assert.match(main, /return `\$\{number\} ft`/);
assert.match(main, /function refreshHudTargetDistanceIndicators\(\)/);
assert.match(main, /isHudTargetRangeCandidate\(token, sourceToken\)/);
assert.match(main, /hudDistanceForIndicatorContext\(context, token\)/);
assert.match(main, /distance > \(context\.range \+ 1e-6\)/);
assert.match(main, /customAltTokenHudCanvasClientPoint\(\{ x, y \}\)/);
assert.match(main, /scheduleHudTargetDistanceIndicatorRefresh\(\)/);
assert.match(css, /\.dio-hud-target-distance-layer \{/);
assert.match(css, /pointer-events: none/);
assert.match(css, /font-size: calc\(14px \* var\(--dio-target-distance-scale\)\)/);
assert.match(css, /transform: translate\(-50%, -50%\)/);
assert.match(css, /-webkit-text-stroke: 1px rgba\(12, 12, 12, \.96\)/);
assert.match(css, /paint-order: stroke fill/);
assert.match(css, /text-shadow: none/);
assert.match(css, /opacity: 1/);
assert.doesNotMatch(css, /\.dio-hud-target-distance-indicator::before/);
assert.doesNotMatch(css, /--dio-target-distance-backdrop-diameter/);
assert.doesNotMatch(css, /radial-gradient\(circle at center,[\s\S]*rgba\(31, 31, 31/);
assert.doesNotMatch(main, /const distanceLabels = \[\]/);
assert.doesNotMatch(main, /--dio-target-distance-backdrop-diameter/);
assert.doesNotMatch(main, /label\.getBoundingClientRect\(\)/);
assert.doesNotMatch(main, /globalThis\.getComputedStyle\?\.\(label\)/);
assert.match(main, /const y = Number\(center\.y\);/);
assert.strictEqual(ru.DIOHUD.Settings.Layout.reachabilityAreaColor.Name, "Цвет области досягаемости");
assert.strictEqual(ru.DIOHUD.Settings.Layout.targetDistanceIndicatorEnabled.Name, "Включить индикатор расстояния до цели");
assert.strictEqual(ru.DIOHUD.Settings.Layout.targetDistanceIndicatorColor.Name, "Цвет индикатора расстояния до цели");
assert.strictEqual(ru.DIOHUD.Settings.Layout.targetDistanceIndicatorSize.Name, "Размер индикатора расстояния до цели");
assert.doesNotMatch(main, /canvas\.interface\.addChild\(/, "distance indicators must not add arbitrary PIXI containers to canvas.interface");
}

// ---- target-range-highlight-regression.cjs ----
{

const root = path.resolve(__dirname, "..");
const main = loadRuntimeSource(root);
const manifest = JSON.parse(fs.readFileSync(path.join(root, "module.json"), "utf8"));

const context = {
  console,
  structuredClone,
  CONFIG: { DND5E: { movementUnits: { ft: { conversion: 1 }, m: { conversion: 10 / 3 } } } },
  canvas: {
    ready: true,
    scene: { grid: { units: "ft" } },
    dimensions: { size: 100 },
    grid: {
      isSquare: true,
      measurePath(points) {
        const dx = points[1].x - points[0].x;
        const dy = points[1].y - points[0].y;
        return { distance: Math.hypot(dx, dy) / 20 };
      }
    },
    tokens: { placeables: [] }
  },
  game: { user: { isGM: false, targets: new Set() }, i18n: { localize: k => k } },
  uiState: { token: null, actor: null, hudUseSession: null },
  Hooks: { on() { return 1; }, off() {} },
  document: { getElementById() { return null; } },
  requestAnimationFrame() { return 1; },
  cancelAnimationFrame() {},
  queueMicrotask,
  setTimeout,
  clearTimeout
};
vm.createContext(context);
const distanceSource = fs.readFileSync(path.join(root, "scripts", "token-distance", "index.js"), "utf8");
const start = distanceSource.indexOf("function hudTargetRangeSceneUnits(");
const end = distanceSource.indexOf("function ensureHudTargetDistanceIndicatorRoot(", start);
assert.ok(start >= 0 && end > start);
const helperSource = distanceSource.slice(start, end);
vm.runInContext(`${helperSource}\nglobalThis.__range={hudTargetRangeSceneUnits,hudTargetRangeLimit,hudTargetTokenCenterRect,closestHudTargetRangePoints,hudTargetTokenDistance,hudTargetDistanceFeet,hudTargetDistanceText};`, context);

const api = context.__range;
assert.strictEqual(api.hudTargetRangeSceneUnits(30, "ft"), 30);
assert.strictEqual(Math.round(api.hudTargetRangeSceneUnits(9, "m")), 30);
assert.strictEqual(api.hudTargetRangeLimit({ range: { units: "ft", value: 30, long: 120, reach: 5 } }), 120);
assert.strictEqual(api.hudTargetRangeLimit({ range: { units: "touch" } }), 5);
assert.strictEqual(api.hudTargetRangeLimit({ range: { units: "any" } }), Infinity);
assert.strictEqual(api.hudTargetRangeLimit({ range: { units: "self" } }), null);
assert.strictEqual(api.hudTargetDistanceFeet(30), 30);
assert.strictEqual(api.hudTargetDistanceText(30), "30 ft");
context.canvas.scene.grid.units = "m";
assert.strictEqual(Math.round(api.hudTargetDistanceFeet(9)), 30);
assert.strictEqual(api.hudTargetDistanceText(1.5), "5 ft");
context.canvas.scene.grid.units = "ft";

const source = { document: { x: 0, y: 0 }, center: { x: 100, y: 100 }, w: 200, h: 200 };
const target = { document: { x: 200, y: 50 }, center: { x: 250, y: 100 }, w: 100, h: 100 };
const points = api.closestHudTargetRangePoints(source, target);
assert.deepStrictEqual(JSON.parse(JSON.stringify(points)), [{ x: 150, y: 100 }, { x: 250, y: 100 }], "large tokens should measure between nearest occupied grid-square centers");

context.MidiQOL = { getDistance() { return 17; } };
assert.strictEqual(api.hudTargetTokenDistance(source, target), 17, "Midi-QOL distance measurement should be preferred when available");
delete context.MidiQOL;
assert.strictEqual(api.hudTargetTokenDistance(source, target), 5, "Foundry grid measurement should be the fallback");


assert.doesNotMatch(main, /canvas\.interface\.addChild\(/, "target range highlights must never add arbitrary containers to canvas.interface");
assert.doesNotMatch(main, /rangeContainer/, "legacy canvas range container must be removed");
assert.match(main, /const rangeHighlights = new Map\(\)/);
assert.match(main, /function addHudTargetRangeHighlight\(token\)/);
assert.match(main, /mesh\.filters = \[\.\.\.current, filter\]/);
assert.match(main, /const TARGET_RANGE_HIGHLIGHT_COLOR = 0x8FD8FF/);
assert.match(main, /customAltTokenHudCreateOutlineFilter\(TARGET_RANGE_HIGHLIGHT_COLOR\)/);
assert.match(main, /_dioCombatHudTargetRange = true/);
}

// ---- workflow-target-cleanup-regression.cjs ----
{

const root = path.resolve(__dirname, '..');
const main = loadRuntimeSource(root);
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'module.json'), 'utf8'));


// Confirmed HUD targets are captured before the target dialog closes, then
// cleared only when Midi-QOL announces that the matching workflow is complete.
assert.match(main, /const pendingHudWorkflowTargetCleanups = \[\]/);
assert.match(main, /function queueHudWorkflowTargetCleanup\(\)/);
assert.match(main, /targetIds: Array\.from\(new Set\(targetIds\)\)/);
assert.match(main, /if \(value && !app\.__dioTargetPreflight\) \{[\s\S]*?targetingSubsystem\.markRollStarted\(\);[\s\S]*?queueHudWorkflowTargetCleanup\(\);[\s\S]*?\}/);
assert.match(main, /function hudWorkflowTargetCleanupMatches\(record, workflow\)/);
assert.match(main, /function clearHudWorkflowTargets\(workflow\)/);
assert.match(main, /Hooks\.on\("midi-qol\.RollComplete", workflow => \{/);
assert.match(main, /clearHudWorkflowTargets\(workflow\)/);

// Cleanup touches only the targets captured for this workflow, not unrelated
// targets selected afterwards.
assert.match(main, /const wanted = new Set\(\(record\?\.targetIds \?\? \[\]\)\.map\(String\)\)/);
assert.match(main, /if \(!wanted\.has\(hudTargetTokenId\(token\)\)\) continue;/);
assert.match(main, /setHudTargetState\(token, false\)/);
}


// ---- targeting-input-subsystem-regression.cjs ----
{
const root = path.resolve(__dirname, '..');
const main = fs.readFileSync(path.join(root, 'scripts', 'main.js'), 'utf8');
const targeting = fs.readFileSync(path.join(root, 'scripts', 'targeting', 'index.js'), 'utf8');

// The new subsystem owns targeting phase/input semantics while main.js remains
// the routing layer for Foundry hooks and browser input listeners.
assert.match(main, /const targetingSubsystem = createTargetingSubsystem\(\{/);
assert.match(main, /targetingSubsystem\.begin\(\{[\s\S]*source: "hud-target-confirmation"/);
assert.match(main, /if \(targetingSubsystem\.handleKeyDown\(event\)\) return;/);
assert.match(targeting, /activityTargetDescription\(activity, maxTargets/);
assert.match(targeting, /mode: affectsType === "self" \? "self" : templateType \? "area" : \(count === 1 \? "single" : "multiple"\)/);
assert.match(targeting, /rangeSelf: rangeUnits === "self"/);
assert.match(targeting, /if \(targetType\.mode === "self"\) return phaseInfo\(\)/);
assert.match(main, /function hudActivityTargetsSelf\(activity\)/);
assert.match(main, /function hudActivityRangeIsSelf\(activity\)/);
assert.match(main, /if \(hudActivityTargetsSelf\(activity\)\) \{[\s\S]*?autoResolveSelfTargetConfirmation/);
assert.match(main, /function autoResolveSelfTargetConfirmation[\s\S]*?hudTargetApplicationResolution\.set\(application, true\)[\s\S]*?doCallback\?\.\(true\)/);
assert.match(main, /if \(hudActivityRangeIsSelf\(activity\)\) \{[\s\S]*?beginHudTargetConfirmation\(application, context\)/);
assert.match(targeting, /selectionMethods = \["token", "rectangle", "template", "region"\]/);

// Direct token targeting works without Midi's per-client confirmation. Native
// Activity.use (including sheet use) enters the same preflight; placement and
// non-token effects remain owned by DnD5e.
assert.match(main, /function hudActivityNeedsTargetPreflight\(activity\)/);
assert.match(main, /if \(String\(activity\?\.target\?\.template\?\.type/);
assert.match(main, /\["summon", "enchant", "forward", "cast"\]/);
assert.match(main, /async function runHudTargetPreflight\(activity, session\)/);
assert.match(main, /__dioTargetPreflight: true/);
assert.match(main, /function hudMidiTargetConfirmationEnabled\(\)[\s\S]*?setting\.enabled === true/);
assert.match(main, /if \(hudActivityNeedsTargetPreflight\(activity\)[\s\S]*?!hudMidiTargetConfirmationEnabled\(\) \|\| hudActivityNeedsTargetFallback\(activity\)[\s\S]*?await runHudTargetPreflight\(activity, session\)[\s\S]*?const result = await callback\(\)/);
assert.match(main, /function installDioActivityTargetBridge\(\)[\s\S]*?cls\.prototype\.use = async function dioActivityTargetBridge/);
assert.match(main, /Hooks\.once\("ready", async \(\) => \{[\s\S]*?installDioActivityTargetBridge\(\)/);
assert.match(main, /session\.targetPreflight = \{[\s\S]*?confirmed: true,[\s\S]*?hudActivityWorkflowIdentity\(activity\)/);
assert.match(main, /queueHudWorkflowTargetCleanupForActivity\(activity\)/);
assert.match(main, /function autoResolveHudPreflightMidiTargetConfirmation\(application, element\)/);
assert.match(main, /hudActivityWorkflowIdentityMatches\(session\.targetPreflight, activity\)/);
assert.match(main, /if \(autoResolveHudPreflightMidiTargetConfirmation\(application, element\)\) return;/);
assert.match(main, /function warnHudTargetPreflightEmpty\(application\)/);
assert.match(main, /localize\("DIOHUD\.TargetConfirmation\.SelectTargets"\)/);
assert.match(main, /runHudUse\(`hand:\$\{hand\}`,[\s\S]*?\{ activity, validate \}\)/);
assert.match(main, /async function executeEntry[\s\S]*?const validate = \(\) => valid\(\) && getActivity\(item, id\) === activity;[\s\S]*?if \(!validate\(\)\) return unavailable\(\);[\s\S]*?\{ activity, validate \}\)/);
const preUseHook = main.slice(main.indexOf('Hooks.on("dnd5e.preUseActivity"'), main.indexOf('Hooks.on("renderApplicationV2"'));
assert.doesNotMatch(preUseHook, /await |runHudTargetPreflight/, 'the synchronous preUseActivity hook cannot await target selection');

// TokenLayer public target APIs remain authoritative. Token clicks toggle,
// empty LMB does not clear, and rectangle selection preserves prior targets.
assert.match(targeting, /layer\.setTargets\(wanted, \{ mode: "replace" \}\)/);
assert.match(targeting, /if \(desired\.has\(id\)\) desired\.delete\(id\)/);
assert.match(targeting, /const customRectangle = !selectGesture && !token && state\.phase\?\.selectionMethods\.has\("rectangle"\)/);
assert.match(targeting, /const customTokenClick = !selectGesture && Boolean\(token\) && state\.phase\?\.selectionMethods\.has\("token"\)/);
assert.match(targeting, /if \(customRectangle \|\| customTokenClick\) \{[\s\S]*?event\.stopImmediatePropagation\?\.\(\)/, 'normal targeting LMB must be fully owned before Core can replace the target pool');
assert.match(targeting, /const ownsGesture = Boolean\(gesture\.customRectangle \|\| gesture\.customTokenClick\)/);
assert.match(targeting, /Core's native Target gestures use replace semantics unless Shift is/);
assert.match(targeting, /event\.stopImmediatePropagation\?\.\(\)/);
assert.match(targeting, /function rectangleTargetIds\(startClient, endClient\)/);
assert.match(targeting, /const merged = new Set\(\[\.\.\.startTargets, \.\.\.inside\]\)/);
assert.match(targeting, /function onPointerMove\(event\)[\s\S]*?updateMarquee/);
assert.match(main, /document\.addEventListener\("pointermove", event => \{\s*onHudSpellPlacementPointerMove\(event\);\s*targetingSubsystem\.onPointerMove\(event\);\s*\}, true\)/);
assert.match(targeting, /else \{[\s\S]*?rememberTargets\(gesture\.startTargets\);[\s\S]*?replaceTargets\(gesture\.startTargets\); \/\/ Empty LMB does not clear targets\./);

// Normal LMB remains targeting-only. Native Select/movement is available only
// while Shift is held, and releasing Shift restores the Target tool.
assert.doesNotMatch(targeting, /tokenCanBeMovedByUser/);
assert.doesNotMatch(targeting, /switchedToSelect/);
assert.match(targeting, /if \(event\?\.key === "Shift"\) \{[\s\S]*?state\.shiftSelect = true;[\s\S]*?activateTokenTool\("select"\)/);
assert.match(targeting, /function handleKeyUp\(event\)[\s\S]*?event\?\.key !== "Shift"[\s\S]*?state\.shiftSelect = false[\s\S]*?activateTargetTool\(\)/);
assert.match(targeting, /const selectGesture = Boolean\(event\.shiftKey \|\| state\.shiftSelect\)/);
assert.match(targeting, /if \(gesture\.selectGesture\) \{[\s\S]*?Do not rewrite target state or controlled-token state/);
assert.match(main, /document\.addEventListener\("keyup", event => targetingSubsystem\.handleKeyUp\(event\), true\)/);

// Target presentation replaces only the current User's Core target arrows with
// a configurable image/tint while preserving other users' target pips.
assert.match(targeting, /TARGETING_SETTINGS = Object\.freeze\(\{[\s\S]*?indicatorImage: "targetIndicatorImage"[\s\S]*?indicatorColor: "targetIndicatorColor"/);
assert.match(targeting, /indicatorImage: "modules\/dio-combat-hud\/assets\/target\/target\.svg"/);
assert.match(targeting, /function hideNativeTargetArrows\(token\)[\s\S]*?arrows\.renderable = false/);
assert.match(targeting, /new globalThis\.PIXI\.Sprite\(texture\)/);
assert.match(targeting, /record\.sprite\.tint = indicatorTint\(settings\.color\)/);
assert.match(main, /getTargetingSettingsConfigClass/);
assert.match(main, /<file-picker name="\$\{escapeHTML\(key\)\}" type="\$\{escapeHTML\(type\)\}" value="\$\{escapeHTML\(value\)\}"><\/file-picker>/);
assert.match(main, /Hooks\.on\("drawToken", token => targetingSubsystem\.onTokenDrawOrRefresh\(token\)\)/);
assert.match(main, /targetingSubsystem\.onCanvasReady\(\)/);

// Within targeting, Escape and double-RMB clear targets first and cancel the
// empty phase on a second gesture. Outside targeting, double-RMB clears the
// native user targets without creating a phase. Single RMB stays native.
assert.match(targeting, /function clearOrCancel\(reason = "cancel"\)[\s\S]*if \(clearTargets\(\)\) return true;[\s\S]*cancelPhase\(reason\)/);
assert.match(targeting, /DEFAULT_DOUBLE_RIGHT_MS = 350/);
assert.match(targeting, /clearOrCancel\("double-right-click"\)/);
assert.match(targeting, /else clearTargetsOutsidePhase\(\)/);
assert.match(targeting, /if \(tokenAtPoint\(point\)\) \{[\s\S]*?return false;/, 'RMB on Tokens must remain native even during targeting');
assert.match(targeting, /function selectTokenFromRightClick\(event\)[\s\S]*?token\.control\?\.\(\{ releaseOthers: true, pan: false, renderSidebar: true \}\)/, 'single RMB should preserve native TokenHUD while selecting an available Token through public Token.control');
assert.match(targeting, /if \(!isDouble\) return false;/, 'single blank-scene RMB must remain native');
assert.match(targeting, /if \(phase\?\.targetType\?\.mode === "area"\) return new Set\(values\)/, 'AoE target sets must not be truncated by a direct-target maximum');

// A phase started during combat survives the current turn and the whole next
// creature turn. At the first transition its logical target snapshot detaches
// from Foundry's single User target pool so unrelated start-of-turn/self-target
// workflows can use that pool without rewriting the older pending workflow.
assert.match(targeting, /combatExpiry: combatExpiryWindow\(\)/);
assert.match(targeting, /progress: \{[\s\S]*?rollStarted: false/);
assert.doesNotMatch(targeting, /targetChosen/);
assert.match(targeting, /nativeAttached: true/);
assert.match(targeting, /retainedTargetIds: selectedTargetIds\(\)/);
assert.match(targeting, /function snapshotTargetIds\(\)/);
assert.match(targeting, /function attachSnapshotToNativeTargets\(method = "resume"\)/);
assert.match(targeting, /function detachSnapshotFromNativeTargets\(\)/);
assert.match(targeting, /if \(!expiry\.nextTurnKey\) \{[\s\S]*?expiry\.nextTurnKey = turnKey;[\s\S]*?detachSnapshotFromNativeTargets\(\);[\s\S]*?return false;/);
assert.match(targeting, /cancelPhase\("next-combatant-turn-ended-without-roll"\)/);
assert.match(targeting, /function onTargetToken\(user, token, _targeted\)[\s\S]*?External\/self-target flows/);
assert.match(targeting, /function markRollStarted\(\)[\s\S]*?attachSnapshotToNativeTargets\("roll-resume"\)[\s\S]*?rollStarted = true/);
assert.match(main, /!targetingSubsystem\.nativeTargetsAttached\(\)[\s\S]*?return;/);
assert.match(main, /syncHudTargetSelectionFromCache\(\{ resumeNative: false \}\)/);
assert.match(main, /targetingSubsystem\?\.noteExplicitTargetState\?\.\(token, value\)/);
assert.match(main, /if \(value && !app\.__dioTargetPreflight\) \{[\s\S]*?targetingSubsystem\.markRollStarted\(\)/);
assert.match(main, /Hooks\.on\("dnd5e\.preRollAttack"[\s\S]*?targetingSubsystem\.markRollStarted\(\)/);
assert.match(main, /Hooks\.on\("dnd5e\.preRollDamage"[\s\S]*?targetingSubsystem\.markRollStarted\(\)/);
assert.match(main, /targetingSubsystem\.onUpdateCombat\(combat, changes\)/);
assert.match(main, /Hooks\.on\("deleteCombat", combat => \{[\s\S]*?targetingSubsystem\.onDeleteCombat\(combat\)/);

// Foundry V14 models area templates as RegionDocuments. Associate DnD5e 6
// activity/item flags and the legacy 5.3.3 origin through one shared helper.
// Generic Regions still use the Core containment API.
assert.match(targeting, /token\.document\.testInsideRegion\?\.\(region\)/);
assert.match(targeting, /token\.document\.getContainmentTestPoints\?\.\(\)/); // shim fallback only
assert.match(targeting, /areaActivityMatches\(document, phase\)/);
assert.match(targeting, /requestAnimationFrame\(\(\) => \{ if \(state\.phase === phase\) scanExistingAreaDocuments\(\);/);
assert.match(targeting, /state\.areaTargetIds\.set\(key, matching\)/);
assert.doesNotMatch(main, /Hooks\.on\("createMeasuredTemplate"/, 'Foundry V14 removed MeasuredTemplate documents; target activity template Regions instead');
assert.match(targeting, /function areaMethodForRegion\(region\)/);
assert.match(targeting, /originMatches/);
assert.match(targeting, /function onDeleteRegion\(region\)/);
assert.match(targeting, /function onUpdateToken\(document, changes = \{\}\)/);
assert.match(targeting, /function onDeleteToken\(document\)/);
assert.match(main, /targetingSubsystem\.onDeleteToken\(token\)/);
assert.match(main, /Hooks\.on\("createRegion"/);
assert.match(main, /Hooks\.on\("updateRegion"/);
assert.match(main, /Hooks\.on\("deleteRegion"/);
assert.match(main, /targetingSubsystem\.onUpdateToken\(token, changes, operation\)/);

// Smoke-test target-type metadata and public target replacement through the
// actual subsystem factory without requiring a Foundry runtime.
const tokenA = { id: 'a', document: { id: 'a', hidden: false, testInsideRegion: () => true } };
const tokenB = { id: 'b', document: { id: 'b', hidden: false, testInsideRegion: () => true } };
const targetSet = new Set();
const context = {
  console,
  performance: { now: () => 1 },
  requestAnimationFrame: fn => { fn(); return 1; },
  queueMicrotask,
  setTimeout,
  game: { user: { id: 'u1', isGM: false, targets: targetSet } },
  ui: { controls: { control: { name: 'tokens', activeTool: 'select' }, tool: { name: 'select' } } },
  canvas: {
    scene: { id: 's1', templates: [], regions: [] },
    canvasCoordinatesFromClient: p => p,
    tokens: {
      controlled: [], placeables: [tokenA, tokenB],
      activate() {},
      get: id => id === 'a' ? tokenA : id === 'b' ? tokenB : null,
      setTargets(ids) {
        targetSet.clear();
        for (const id of ids) targetSet.add(id === 'a' ? tokenA : tokenB);
      }
    },
    templates: { placeables: [], get() { return null; } }
  }
};
vm.createContext(context);
const targetingSource = loadTargetingSource(root);
context.canvas.scene.tokens = new Map();
for (const token of [tokenA, tokenB]) {
  token.isVisible = true;
  Object.assign(token.document, {parent:context.canvas.scene, object:token});
  context.canvas.scene.tokens.set(token.id, token.document);
}
vm.runInContext(`${targetingSource}\nglobalThis.__targetingFactory=createTargetingSubsystem;`, context);
const subsystem = context.__targetingFactory();
subsystem.begin({ id: 'one', activity: { target: { affects: { count: 1 } } }, maxTargets: 1 });
assert.strictEqual(subsystem.phaseInfo().targetType.mode, 'single');
subsystem.end({ restoreTool: false });

// Outside combat and without a Dio targeting phase, the same blank-scene
// gesture clears native targets. Token RMB and a single RMB stay untouched.
targetSet.clear();
context.canvas.tokens.setTargets(new Set(['a', 'b']));
let prevented = 0;
const right = (timeStamp, x = 400, y = 400) => ({
  target: { id: 'board' }, button: 2, clientX: x, clientY: y, timeStamp,
  preventDefault() { prevented++; }, stopPropagation() {}, stopImmediatePropagation() {}
});
assert.strictEqual(subsystem.active(), false);
assert.strictEqual(subsystem.onPointerDown(right(100)), false);
assert.strictEqual(targetSet.size, 2);
assert.strictEqual(prevented, 0);
assert.strictEqual(subsystem.onPointerDown(right(200)), true);
assert.strictEqual(targetSet.size, 0);
assert.strictEqual(prevented, 1);
assert.strictEqual(subsystem.active(), false);
assert.strictEqual(subsystem.onPointerDown(right(600)), false);
assert.strictEqual(subsystem.onPointerDown(right(700)), false, 'empty scene with no targets keeps native RMB');

context.canvas.tokens.setTargets(new Set(['a']));
tokenA.bounds = { contains: (x, y) => x === 40 && y === 40 };
assert.strictEqual(subsystem.onPointerDown(right(900, 40, 40)), false);
assert.strictEqual(subsystem.onPointerDown(right(950, 40, 40)), false);
assert.strictEqual(targetSet.size, 1, 'double RMB on a token must not clear targets');
delete tokenA.bounds;
context.canvas.tokens.setTargets(new Set());
subsystem.begin({ id: 'area', activity: { uuid: 'Activity.x', target: { affects: { count: 1 }, template: { type: 'circle' } } }, maxTargets: 1 });
assert.strictEqual(subsystem.phaseInfo().targetType.mode, 'area');
const areaRegion = { id: 'region-a', documentName: 'Region', parent: context.canvas.scene, flags: { dnd5e: { origin: 'Activity.x' } } };
context.canvas.scene.regions = [areaRegion];
assert.strictEqual(subsystem.targetRegion(areaRegion), true);
assert.deepStrictEqual(Array.from(targetSet).map(t => t.id).sort(), ['a', 'b'], 'AoE selection must include every Token geometrically inside even when maxTargets=1');
subsystem.end({ restoreTool: false });

// Combat grace: after the first turn transition the session snapshot must
// survive independently while another workflow takes over game.user.targets.
targetSet.clear();
context.game.combat = { id: 'combat-1', started: true, round: 1, turn: 0, combatant: { id: 'c-a' } };
subsystem.begin({ id: 'grace-no-roll', activity: { target: { affects: { count: 2 } } }, maxTargets: 2 });
context.canvas.tokens.setTargets(new Set(['a']));
subsystem.noteExplicitTargetState(tokenA, true);
context.game.combat.turn = 1;
context.game.combat.combatant = { id: 'c-b' };
subsystem.onUpdateCombat(context.game.combat);
assert.strictEqual(subsystem.nativeTargetsAttached(), false, 'grace targeting must release ownership of the native User target pool on the next turn');
context.canvas.tokens.setTargets(new Set(['b'])); // start-of-turn/self-target workflow takes the native pool
subsystem.onTargetToken(context.game.user, tokenB, true);
assert.deepStrictEqual(Array.from(subsystem.snapshotTargetIds()), ['a'], 'external target changes must not rewrite the retained workflow snapshot');
assert.deepStrictEqual(Array.from(targetSet).map(t => t.id), ['b'], 'external workflow must retain the native target pool while old targeting is detached');
context.game.combat.turn = 2;
context.game.combat.combatant = { id: 'c-c' };
subsystem.onUpdateCombat(context.game.combat);
assert.strictEqual(subsystem.active(), false, 'stale targeting must expire at the end of the grace turn when no roll started');
assert.deepStrictEqual(Array.from(targetSet).map(t => t.id), ['b'], 'expiry of a detached snapshot must not clear another workflow targets');

// Explicitly resuming/rolling the old workflow reattaches its snapshot before
// the system consumes game.user.targets, then retires the grace deadline.
context.game.combat.turn = 3;
context.game.combat.combatant = { id: 'c-d' };
subsystem.begin({ id: 'grace-roll', activity: { target: { affects: { count: 2 } } }, maxTargets: 2 });
context.canvas.tokens.setTargets(new Set(['b']));
subsystem.noteExplicitTargetState(tokenB, true);
context.game.combat.turn = 4;
context.game.combat.combatant = { id: 'c-e' };
subsystem.onUpdateCombat(context.game.combat);
context.canvas.tokens.setTargets(new Set(['a']));
subsystem.markRollStarted();
assert.deepStrictEqual(Array.from(targetSet).map(t => t.id), ['b'], 'roll start must restore the pending workflow snapshot into the native target pool');
context.game.combat.turn = 5;
context.game.combat.combatant = { id: 'c-f' };
subsystem.onUpdateCombat(context.game.combat);
assert.strictEqual(subsystem.active(), true, 'roll-started targeting must not be auto-cancelled at the grace boundary');
subsystem.end({ restoreTool: false });

// target=self never opens a new targeting phase; range=self does not imply
// target=self and keeps ordinary creature targeting semantics.
context.game.combat = null;
const selfResult = subsystem.begin({ id: 'self', activity: { range: { units: 'ft' }, target: { affects: { type: 'self' } } } });
assert.strictEqual(selfResult, null);
assert.strictEqual(subsystem.active(), false);
subsystem.begin({ id: 'range-self', activity: { range: { units: 'self' }, target: { affects: { type: 'creature', count: 1 } } }, maxTargets: 1 });
assert.strictEqual(subsystem.phaseInfo().targetType.mode, 'single');
assert.strictEqual(subsystem.phaseInfo().targetType.rangeSelf, true);
subsystem.end({ restoreTool: false });
}

console.log('PASS: targeting-regression.cjs');
