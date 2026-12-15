'use strict';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const root = path.resolve(__dirname, '..');
const read = (...parts) => fs.readFileSync(path.join(root, ...parts), 'utf8');
const main = read('scripts', 'main.js');
const ruler = read('scripts', 'movement-ruler', 'index.js');
const tokenHud = read('scripts', 'token-hud', 'index.js');
const range = read('scripts', 'movement-range', 'index.js');
const turns = read('scripts', 'scene-overlay', 'turn-indicators.js');
const mainHud = read('scripts', 'main-hud', 'index.js');
const dock = read('scripts', 'main-hud', 'native-interface-dock.js');
const highlighting = read('scripts', 'token-highlighting', 'index.js');
const distance = read('scripts', 'token-distance', 'index.js');
const infoCards = read('scripts', 'info-cards', 'index.js');
const css = read('styles', 'hud.css');

// Ruler geometry remains scene-scaled, but presentation is projected into the
// public OverlayCanvasGroup so Foundry's token reverse-mask cannot occlude it.
assert.doesNotMatch(ruler, /canvasZoomScale\(\)|rendererClientScale\(\)|inverseZoom/);
assert.doesNotMatch(ruler, /labelGroup\.scale\?\.set\?/);
assert.match(ruler, /function rulerRenderParent\(\)[\s\S]*?canvas\?\.overlay\?\.addChild/);
assert.match(ruler, /function sceneProjection\(parent\)[\s\S]*?stage\.toGlobal[\s\S]*?parent\.toLocal/);
assert.match(ruler, /const fontSize = nodeSize\(\) \* sceneScale/);
assert.match(main, /Hooks\.on\("canvasPan", \(\) => \{[\s\S]*?movementRulerSubsystem\.refresh\(\)/);

// Core TokenRuler remains the planner, but Dio captures its public rulerData
// and renders an independent live path while the Token is dragged.
assert.match(ruler, /class DioHiddenTokenRuler extends BaseRuler[\s\S]*?refresh\(rulerData\)[\s\S]*?captureCoreRulerData\(this\.token, rulerData\)[\s\S]*?super\.refresh\(rulerData\)/);
assert.match(ruler, /plannedMovementForCurrentUser/);
assert.match(ruler, /plan\?\.foundPath/);
assert.match(ruler, /function renderLiveDragRoute\(/);
assert.match(ruler, /configurePassiveRulerContainer\(new Container\(\), "dio-live-drag-ruler"\)/);
assert.match(ruler, /movement\.showRuler = false/);
const subclass = ruler.match(/class DioHiddenTokenRuler extends BaseRuler \{[\s\S]*?\n    \}/)?.[0] ?? '';
assert.doesNotMatch(subclass, /\n\s*clear\(\)/, 'Core refresh must not clear Dio live ruler through a subclass clear override');

// Token footprint/size must not influence radial HUD button size or spacing.
const baseSizeFn = tokenHud.match(/function coreTokenHudBaseItemSize\([^)]*\) \{[\s\S]*?\n  \}/)?.[0] ?? '';
const ringFn = tokenHud.match(/function coreTokenHudRingGeometry\([^)]*\) \{[\s\S]*?\n  \}/)?.[0] ?? '';
assert.doesNotMatch(baseSizeFn, /coreTokenHudDisplayedTokenSize\(|const tokenSize\s*=|const footprint\s*=/);
assert.doesNotMatch(ringFn, /tokenHalfSpan|tokenRadius|tokenClearance/);
assert.match(ringFn, /const radius = Math\.max\(minimumRadius, crowdRadius\)/);

// Visibility-sensitive overlays must use Foundry's semantic Token#isVisible,
// never PIXI.visible, or Invisible/unseen tokens can leak through UI geometry.
const blockerFn = range.match(/function movementRangeBlockingOffsets\(token\) \{[\s\S]*?\n  \}/)?.[0] ?? '';
assert.match(blockerFn, /!movementRangeVisibleToken\(other\)/);
const visibleFn = range.match(/function movementRangeVisibleToken\(token\) \{[\s\S]*?\n  \}/)?.[0] ?? '';
assert.match(visibleFn, /!token\.document\.hidden && token\.isVisible === true/);
assert.doesNotMatch(blockerFn, /other\.visible === false/);
assert.match(turns, /token\.isVisible\s*(?:===|!==)\s*false/);
assert.doesNotMatch(turns, /token\.visible === false/);
assert.match(turns, /Visibility can change while an async texture is loading/);
assert.match(turns, /rawCurrentToken[\s\S]*?!combatantVisible\(pair\.current, rawCurrentToken\)[\s\S]*?hideNativeCurrentMarker\(rawCurrentToken\)/, 'native current marker must also stay hidden for unseen current combatants');
const visibilityHooks = main.match(/for \(const hookName of \["sightRefresh", "visibilityRefresh"\]\) \{[\s\S]*?\n\}/)?.[0] ?? '';
assert.match(visibilityHooks, /movementRangeSubsystem\.onVisibilityRefresh\(\)/);
assert.match(visibilityHooks, /tokenDistanceSubsystem\.onMeasurementChanged\(\)/);
assert.match(highlighting, /token\.isVisible\s*(?:===|!==)\s*false/);
assert.match(infoCards, /token\.isVisible === true/);
assert.match(distance, /return token\.isVisible === true/);
assert.match(distance, /catch \(_error\) \{ return false; \}/);

// Native roots/buttons retain their DOM ancestry; layout reserves a real
// Hotbar width between HUD and Players and shares the HUD bottom baseline.
assert.match(mainHud, /nativeInterfaceDock\.update\(root, hudRects\)/);
assert.match(dock, /function positionAt\(/);
assert.match(dock, /probe\.left - base\.left/);
assert.match(dock, /base\.bottom - probe\.bottom/);
assert.match(dock, /nextLeft = hotbarRect\.right \+ controlsGap/);
assert.match(dock, /Math\.max\(\.\.\.rects\.map\(rect => rect\.bottom\)\)/);
assert.doesNotMatch(dock, /\.style\.(?:transform|translate|transition|overflow)\s*=/);
assert.doesNotMatch(dock, /createElement\(|append\(|insertBefore\(|cloneNode\(/);
assert.doesNotMatch(dock, /nativeHotbarActionHandler|snapshotNativeHotbarControlStyle/);
assert.match(mainHud, /if \(hotbarRect\?\.width && hotbarRect\?\.height\) collisionRects\.push\(hotbarRect\)/);
assert.match(mainHud, /collisionRects\.push\(playersRect\)/);

// Dio no longer creates per-user d20 controls. Left-clicking a native user row
// opens the existing actor picker directly, while the Players DOM/animation stays Core-owned.
assert.doesNotMatch(main, /dio-hud-player-actor-button|dio-hud-players-controls-layer/);
assert.doesNotMatch(css, /dio-hud-player-actor-button|dio-hud-players-controls-layer/);
assert.match(main, /const marker = target\.closest\?\.\("\[data-user-id\], \[data-user\]"\)/);
assert.match(main, /openPlayerActorPicker\(row, userId\)/);
assert.match(main, /playerActorPickerState\.anchor = anchor/);
assert.match(main, /followPlayersActorButtonsDuringNativeTransition\(\)/);
assert.match(main, /new ResizeObserver\(\(\) => queuePlayersActorButtonsGeometry\(\)\)/);

// Macro branches alone are hidden, Core controls and their ancestors remain.
assert.match(dock, /\["mute", "menu"\]/);
assert.match(dock, /controls\.includes\(child\)\) continue/);
assert.match(dock, /set\(child, "display", "none"\)/);
assert.doesNotMatch(css, /dio-hud-native-hotbar-dock/);

console.log('PASS: spatial-ui-regression.cjs');
