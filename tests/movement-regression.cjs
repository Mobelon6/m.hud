'use strict';

// Consolidated regression suite: movement-regression.cjs
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { loadRuntimeSource } = require('./load-runtime-source.cjs');

// ---- movement-range-overlay-regression.cjs ----
{

const root = path.resolve(__dirname, "..");
const main = loadRuntimeSource(root);
const manifest = JSON.parse(fs.readFileSync(path.join(root, "module.json"), "utf8"));
const ru = JSON.parse(fs.readFileSync(path.join(root, "lang", "ru.json"), "utf8"));

assert.match(main, /game\.settings\.register\(MODULE_ID, "movementRangeOverlay"/);
assert.match(main, /function movementRangeReachableCells\(/);
assert.match(main, /grid\.getAdjacentOffsets\(current\.offset\)/);
assert.match(main, /getOccupiedGridSpaceOffsets/);
assert.match(main, /token\?\.checkCollision\?\./);
assert.doesNotMatch(main, /function movementRangePathCost\(/);
assert.doesNotMatch(main, /createTerrainMovementPath/);
assert.doesNotMatch(main, /measureMovementPath/);
assert.match(main, /const stepCost = Math\.max\(0\.01, Number\(grid\.distance/);
assert.match(main, /const maxSteps = Math\.max\(0, Math\.floor/);
assert.match(main, /const visited = new Set\(\[startKey\]\)/);
assert.match(main, /const queue = \[\{ offset: startOffset, position: startPosition, steps: 0, cost: 0 \}\]/);
assert.match(main, /cost: steps \* stepCost/);
assert.match(main, /canvas\?\.interface\?\.grid/);
assert.match(main, /addHighlightLayer\?\.\(MOVEMENT_RANGE_HIGHLIGHT_ID\)/);
assert.match(main, /MOVEMENT_RANGE_DEFAULT_FILL_COLOR = "#D8D8D8"/);
assert.match(main, /MOVEMENT_RANGE_DEFAULT_FILL_OPACITY = 50/);
assert.match(main, /MOVEMENT_RANGE_DEFAULT_BORDER_COLOR = "#FFFFFF"/);
assert.match(main, /MOVEMENT_RANGE_DEFAULT_BORDER_OPACITY = 30/);
assert.match(main, /function movementRangeCellCurrentlyVisible\(/);
assert.match(main, /visibility\.testVisibility\(point, \{ tolerance: 0, object: null \}\)/);
assert.match(main, /function movementRangeBoundaryEdges\(/);
assert.match(main, /PIXI\.LINE_JOIN\.ROUND/);
assert.doesNotMatch(main, /highlightPosition\(MOVEMENT_RANGE_HIGHLIGHT_ID/);
assert.match(main, /scheduleMovementRangeOverlayRefresh/);
assert.match(main, /scheduleMovementRangeOverlayRedraw/);
assert.match(main, /"createWall", "updateWall", "deleteWall"/);
assert.match(main, /movementRangeInvalidate\(\{ clearCache: true, clearLayer: true \}\)/);
assert.match(main, /"sightRefresh", "visibilityRefresh"/);
assert.strictEqual(ru.DIOHUD.Settings.MovementRangeOverlay.Name, "Подсветка доступной дистанции движения");
}

// ---- movement-range-rest-recalculation-regression.cjs ----
{

const root = path.resolve(__dirname, "..");
const main = loadRuntimeSource(root);
const manifest = JSON.parse(fs.readFileSync(path.join(root, "module.json"), "utf8"));

assert.match(main, /function movementRangeQueueAfterMovement\(/);
assert.match(main, /movementAnimationPromise/);
assert.match(main, /await animation/);
assert.match(main, /Hooks\.on\("moveToken", onTokenMoved\)/);
assert.match(main, /function onTokenMoved[\s\S]*?movementRangeQueueAfterMovement\(tokenDocument\)/);
assert.match(main, /function onHudTokenControl\([\s\S]*?scheduleMovementRangeOverlayRefresh\(\)/);
assert.match(main, /Hooks\.on\("controlToken", onHudTokenControl\)/);
assert.match(main, /token\.control\?\.\(\{ releaseOthers: false, pan: false, renderSidebar: true \}\)/, "carousel/manual selection should continue to use Foundry Token.control()");
assert.match(main, /for \(const hookName of \["sightRefresh", "visibilityRefresh"\]\) \{\s*Hooks\.on\(hookName, \(\) => \{\s*movementRangeSubsystem\.onVisibilityRefresh\(\)/);
assert.match(main, /for \(const hookName of \["createWall", "updateWall", "deleteWall"[\s\S]*?movementRangeInvalidate/);

const updateTokenBlock = main.match(/Hooks\.on\("updateToken", \(token, changes, operation = \{\}, userId\) => \{[\s\S]*?\n\}\);/);
assert.ok(updateTokenBlock, "updateToken hook should be present");
assert.match(updateTokenBlock[0], /positionChanged/);
assert.match(updateTokenBlock[0], /movementActionChanged/);
assert.match(updateTokenBlock[0], /if \(movementActionChanged\)[\s\S]*?scheduleMovementRangeOverlayRefresh\(\)/);
assert.match(updateTokenBlock[0], /movementRangeQueueAfterMovement\(token\)/);

const updateCombatBlock = main.match(/Hooks\.on\("updateCombat", \(combat, changes = \{\}\) => \{[\s\S]*?\n\}\);/);
assert.ok(updateCombatBlock, "updateCombat hook should be present");
assert.match(updateCombatBlock[0], /const movementTurnChanged = \["round", "turn", "active", "scene"\]/);
assert.match(updateCombatBlock[0], /if \(movementTurnChanged\) \{[\s\S]*?movementRangeInvalidate\(\{ clearCache: true, clearLayer: true \}\)[\s\S]*?scheduleMovementRangeOverlayRefresh\(\)/);
assert.doesNotMatch(updateCombatBlock[0], /if \(!movementTurnChanged\)[\s\S]*?movementRangeInvalidate/, "non-turn Combat flag updates must not erase the movement field");
}

// ---- movement-range-style-settings-regression.cjs ----
{

const root = path.resolve(__dirname, "..");
const main = loadRuntimeSource(root);
const css = fs.readFileSync(path.join(root, "styles", "hud.css"), "utf8");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "module.json"), "utf8"));
const ru = JSON.parse(fs.readFileSync(path.join(root, "lang", "ru.json"), "utf8"));

for (const key of [
  "movementRangeBorderColor",
  "movementRangeFillColor",
  "movementRangeBorderOpacity",
  "movementRangeFillOpacity",
  "movementRangeCornerSmoothing"
]) {
  assert.match(main, new RegExp(`${key}:`));
  assert.ok(main.includes(`"${key}"`), `${key} should be part of visual preset data`);
}
assert.match(main, /function movementRangeStyleSettings\(/);
assert.match(main, /function movementRangeSquareBoundaryLoops\(/);
assert.match(main, /function movementRangeDrawRoundedLoop\(/);
assert.match(main, /quadraticCurveTo/);
assert.match(main, /movementRangeDrawRoundedSquareField/);
assert.match(main, /cornerSmoothing \/ 100/);
assert.match(css, /#dio-hud-presets-config \.dio-preset-group/);
assert.strictEqual(ru.DIOHUD.Settings.MovementRangeOverlay.BorderColor, "Цвет контура области перемещения");
assert.strictEqual(ru.DIOHUD.Settings.MovementRangeOverlay.FillColor, "Цвет заливки области перемещения");
assert.strictEqual(ru.DIOHUD.Settings.MovementRangeOverlay.BorderOpacity, "Прозрачность контура области перемещения");
assert.strictEqual(ru.DIOHUD.Settings.MovementRangeOverlay.FillOpacity, "Прозрачность заливки области перемещения");
}

// ---- movement-sync-regression.cjs ----
{

const js = loadRuntimeSource(process.cwd());

assert.match(js, /const MOVEMENT_TURN_STATE_FLAG = "movementTurnState";/);
assert.match(js, /function movementTurnFlagState\(tokenDocument, turnKey = ""\)/);
assert.match(js, /tokenDocument\?\.getFlag\?\.\(MODULE_ID, MOVEMENT_TURN_STATE_FLAG\)/);
assert.match(js, /function queueMovementTurnStateWrite\(tokenDocument, state\)/);
assert.match(js, /tokenDocument\.setFlag\(MODULE_ID, MOVEMENT_TURN_STATE_FLAG, payload\)/);
assert.match(js, /function onTokenMoved\(tokenDocument, movement, operation, user\)/);
assert.match(js, /if \(operation\?\.dioCombatHudUndo\)/);
assert.match(js, /if \(user\?\.isSelf \|\| String\(user\?\.id/);
assert.match(js, /await queueMovementTurnStateWrite\(tokenDocument, current\)/);
assert.match(js, /Hooks\.on\("updateToken", \(token, changes, operation = \{\}, userId\) =>/);
assert.match(js, /refreshMovementTurnStateFromFlag\(token, userId\)/);
}

// ---- movement-widget-readout-regression.cjs ----
{

const root = path.resolve(__dirname, "..");
const main = loadRuntimeSource(root);
const css = fs.readFileSync(path.join(root, "styles", "hud.css"), "utf8");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "module.json"), "utf8"));

assert.match(main, /function movementLevelFloorElevation\(tokenDocument\)/);
assert.match(main, /canvas\?\.level/);
assert.match(main, /level\?\.elevation\?\.base/);
assert.match(main, /level\?\.elevation\?\.bottom/);
assert.match(main, /function movementRelativeElevation\(tokenDocument\)/);
assert.match(main, /const display = `\$\{formatMovementNumber\(values\.selectedRemaining\)\} \/ \$\{formatMovementNumber\(selectedTotal\)\} \$\{values\.selected\.unit\}`/);
assert.match(main, /const showElevation = roundedRelativeElevation !== 0/);
assert.match(main, /elevationDisplay: showElevation \? `\(\$\{formatMovementElevationNumber\(roundedRelativeElevation\)\}\)` : ""/);
assert.match(main, /movement\.showElevation \? `<span class="dio-hud-movement-elevation"/);
assert.match(main, /movement\.showElevation \? "has-elevation" : ""/);
assert.match(main, /class="dio-hud-movement-primary"/);
assert.match(css, /\.dio-hud-movement-elevation/);
assert.match(css, /\.dio-hud-movement-primary/);
assert.match(css, /\.dio-hud-movement-trigger\.has-elevation/);
assert.match(css, /\.dio-hud-movement-elevation[\s\S]*font-size:\s*11px/);

const updateTokenBlock = main.match(/Hooks\.on\("updateToken", \(token, changes, operation = \{\}, userId\) => \{[\s\S]*?\n\}\);/);
assert.ok(updateTokenBlock, "updateToken hook should be present");
assert.match(updateTokenBlock[0], /movementActionChanged/);
assert.match(updateTokenBlock[0], /scheduleMovementRangeOverlayRefresh\(\)/);

const updateActorBlock = main.match(/Hooks\.on\("updateActor", \(actor, changes\) => \{[\s\S]*?\n\}\);/);
assert.ok(updateActorBlock, "updateActor hook should be present");
assert.match(updateActorBlock[0], /system\.attributes\.movement/);
assert.match(updateActorBlock[0], /scheduleMovementRangeOverlayRefresh\(\)/);
}

// ---- traveled-path-current-turn-regression.cjs ----
{
const root = path.resolve(__dirname, "..");
const main = loadRuntimeSource(root);
const traveled = fs.readFileSync(path.join(root, "scripts", "movement-ruler", "index.js"), "utf8");

assert.match(main, /Hooks\.on\("preMoveToken"/);
assert.match(traveled, /movement\.showRuler = false/);
assert.match(traveled, /get isVisible\(\) \{ return false; \}/, 'live TokenRuler must remain visually suppressed during token drag');
assert.match(main, /Hooks\.on\("canvasConfig"[\s\S]*?movementRulerSubsystem\.installCoreRulerSuppression\(\)/);
assert.match(traveled, /state\.activeTurn\?\.tokenId === id[\s\S]*?cloneRoute\(state\.activeTurn\)/);
assert.match(traveled, /formatSignedDistance[\s\S]*?value < 0 \? "-" : "\+"/);
assert.match(traveled, /createMovementIcon\(entry\.action, fontSize\)/);
assert.match(traveled, /const outline = Math\.max\(0\.01, fontSize \* 0\.10\)/, "route readout outline should scale uniformly with the glyph size");
assert.match(traveled, /stroke: \{ color: 0x000000, width: outlineWidth \* 2, join: "round" \}/, "text and Font Awesome movement icons should use a true round PIXI v8 stroke");
assert.match(traveled, /const samples = 20;/, "image movement icons should use an even circular alpha-dilation ring");
assert.match(traveled, /silhouette\.tint = 0x000000/, "image-based movement icons should get a black silhouette outline");
assert.match(traveled, /CONFIG\?\.Token\?\.movement\?\.actions\?\.\[id\]/);
assert.match(traveled, /routeColorForToken\(id\)/);
assert.match(traveled, /owner\?\.color/);
assert.match(traveled, /for \(const entry of entries\)/, "multiple movement actions at one stop should render vertically");
assert.match(traveled, /collinearOverlap/);
assert.match(traveled, /segmentIntersection/);
assert.match(traveled, /crossingGap/);
assert.match(traveled, /lane \* laneSpacing/);
assert.match(main, /movementRulerSubsystem\.beginMovementUndo\(tokenDocument, entry\)/, "HUD movement Undo should open a traveled-path rollback transaction");
assert.match(main, /movementRulerSubsystem\.endMovementUndo\(tokenDocument, restored\)/, "HUD movement Undo should close the traveled-path rollback transaction with the revert result");
assert.match(traveled, /function rollbackLastRouteOperation\(active, tokenDocument, movement, operation = \{\}\)/, "route tracker should rollback the last recorded movement instead of appending the reverse move");
assert.match(traveled, /function restoreRouteCheckpoint\(active, last\)/, "route rollback should restore a stored pre-move checkpoint");
assert.match(traveled, /if \(restored && pending && state\.activeTurn === pending\.route\)/, "successful Undo should directly restore the checkpoint if moveToken did not consume it");
assert.match(traveled, /movementUsesAction\(movement, "displace"\)/, "remote Foundry revertRecordedMovement displace events should be recognized");
assert.match(traveled, /active\.points = \[\.\.\.prefixPoints, \.\.\.active\.points\.slice/);
assert.match(traveled, /active\.stops = \[\.\.\.prefixStops\.map\(cloneStop\), \.\.\.active\.stops\.slice/);
}

// ---- elevation-distance-regression.cjs ----
{
const root = path.resolve(__dirname, "..");
const main = loadRuntimeSource(root);
const manifest = JSON.parse(fs.readFileSync(path.join(root, "module.json"), "utf8"));

assert.match(main, /function hudTargetTokenElevation\(token\)/);
assert.match(main, /token\?\.document\?\.elevation/);
assert.match(main, /function hudTargetElevationDelta\(sourceToken, targetToken, sourceCenter = null\)/);
assert.match(main, /const elevation = typeof sourceCenter\?\.elevation === "number" && Number\.isFinite\(sourceCenter\.elevation\)\s*\? sourceCenter\.elevation : hudTargetTokenElevation\(sourceToken\)/);
assert.match(main, /Math\.abs\(hudTargetTokenElevation\(targetToken\) - elevation\)/);
assert.match(main, /function hudTargetTokenHorizontalDistance\(sourceToken, targetToken/);
assert.match(main, /function hudMidiDistanceIncludesHeight\(\)/);
assert.match(main, /optionalRules\?\.distanceIncludesHeight === true/);
assert.match(main, /const horizontal = hudTargetTokenHorizontalDistance/);
assert.match(main, /midiTokenDistance\(sourceToken, targetToken, \{\}, sourceCenter\)/);
assert.match(main, /Math\.hypot\(horizontal, hudTargetElevationDelta/);

// Requested reference case: 20 ft planar + 30 ft elevation = ~36.06 ft.
assert.ok(Math.abs(Math.hypot(20, 30) - 36.05551275463989) < 1e-9);
assert.strictEqual(Math.round(Math.hypot(20, 30)), 36);
}

console.log('PASS: movement-regression.cjs');
