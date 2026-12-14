'use strict';

// Consolidated regression suite: token-hud-regression.cjs
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { loadRuntimeSource } = require('./load-runtime-source.cjs');

// ---- token-hud-core-slot-order-regression.cjs ----
{

const js = loadRuntimeSource(path.join(__dirname, ".."));

assert.match(js, /if \(action === "sort"\) return "sort";/);
assert.match(js, /if \(action === "level"\) return "level";/);
assert.match(js, /if \(action === "locked" \|\| action === "lock"\) return "locked";/);
assert.match(js, /if \(action === "visibility"\) return "visibility";/);
assert.match(js, /const reservedKinds = new Set\(\["elevation", "visibility", "movement", "target", "combat", "config", "revert", "locked", "sort", "level"\]\)/);
assert.match(js, /const ordered = \[[\s\S]*canonical\.get\("elevation"\),\s*canonical\.get\("visibility"\),\s*canonical\.get\("movement"\),[\s\S]*canonical\.get\("locked"\),\s*canonical\.get\("sort"\),\s*canonical\.get\("level"\)[\s\S]*\]\.filter\(Boolean\)/);
}

// Execute the actual semantic ordering with late/reordered revert controls.
{
  const source = fs.readFileSync(path.join(__dirname, '../scripts/token-hud/index.js'), 'utf8');
  const start = source.indexOf('  function coreTokenHudCanonicalControlKind(');
  const end = source.indexOf('  function collectCoreTokenHudRingItems(', start);
  class Control {
    constructor(kind) {
      this.kind = kind;
      this.dataset = { action: kind === 'revert' ? '' : kind };
      this.classList = { contains: name => kind === 'revert' && name === 'dio-token-hud-revert' };
    }
    matches(selector) { return selector === '.attribute.elevation' && this.kind === 'elevation'; }
  }
  const context = vm.createContext({ HTMLElement: Control, tokenHudPaletteForControl: () => null });
  vm.runInContext(source.slice(start, end), context);
  const kinds = ['elevation', 'visibility', 'movementAction', 'target', 'combat', 'config', 'locked', 'sort', 'level'];
  const native = kinds.map(kind => new Control(kind));
  const revert = new Control('revert');
  const config = native.find(item => item.kind === 'config');
  for (const extras of [[], [new Control('external-a'), new Control('external-b')]]) {
    for (const items of [[...native, ...extras, revert], [revert, ...extras, ...native.slice().reverse()]]) {
      const ordered = context.orderCoreTokenHudRingItems({}, items, native[0]);
      assert.equal(ordered[ordered.indexOf(config) + 1], revert, 'revert stays beside config on the left arc');
      assert.equal(revert.dataset.dioTokenHudFixedSlot, 'revert');
      assert.equal(new Set(ordered).size, items.length, 'all controls remain exactly once');
    }
    const ordinary = context.orderCoreTokenHudRingItems({}, [...native, ...extras], native[0]);
    assert.equal(ordinary[ordinary.indexOf(config) + 1].kind, 'locked', 'ordinary token order remains unchanged');
  }
}

// ---- token-hud-elevation-pending-guard-regression.cjs ----
{

const root = path.resolve(__dirname, "..");
const main = loadRuntimeSource(root);
const manifest = JSON.parse(fs.readFileSync(path.join(root, "module.json"), "utf8"));


// Late third-party controls may be hidden until radial placement, but Dio's
// composite elevation control and every child inserted into it must be exempt.
assert.match(main, /function markCoreTokenHudAddedControlsPending\(state, records = \[\]\) \{[\s\S]*?const elevation = root\.querySelector\("\.col\.left > \.attribute\.elevation, \.attribute\.elevation"\)/);
assert.match(main, /if \(elevation instanceof HTMLElement && \(node === elevation \|\| elevation\.contains\(node\)\)\) continue;/);
assert.match(main, /tokenHudControlIsExcluded\(root, node, elevation\)/);

// A stale pending marker is also cleared defensively on both the wrapper and
// the generated indicator/popover when a rerender reuses the elevation item.
assert.match(main, /item\.classList\.remove\("dio-token-hud-awaiting-ring-layout"\);[\s\S]*?data\.indicator\?\.classList\?\.remove\("dio-token-hud-awaiting-ring-layout"\)/);
assert.match(main, /indicator\.classList\.remove\("dio-token-hud-awaiting-ring-layout"\);[\s\S]*?popover\.classList\.remove\("dio-token-hud-awaiting-ring-layout"\)/);
}

// ---- token-hud-late-control-entry-regression.cjs ----
{

const root = path.resolve(__dirname, "..");
const main = loadRuntimeSource(root);
const css = fs.readFileSync(path.join(root, "styles", "hud.css"), "utf8");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "module.json"), "utf8"));


// The first render stays fully hidden while renderTokenHUD hooks / microtasks
// finish injecting third-party controls, then one final topology is revealed.
assert.match(main, /TOKEN_HUD_RADIAL_INITIAL_SETTLE_MS/);
assert.match(main, /TOKEN_HUD_RADIAL_INITIAL_MAX_WAIT_MS/);
assert.match(main, /function scheduleCoreTokenHudInitialLayout\(/);
assert.match(main, /function finalizeCoreTokenHudInitialLayout\(/);
assert.match(main, /root\.classList\.add\("dio-token-hud-radial", "dio-token-hud-layout-pending"\)/);
assert.match(main, /scheduleCoreTokenHudInitialLayout\(state, \{ resetQuiet: true \}\)/);

// Late module controls are hidden in the MutationObserver callback before paint
// and only exposed once their radial geometry has been assigned.
assert.match(main, /function markCoreTokenHudAddedControlsPending\(/);
assert.match(main, /new MutationObserver\(records => \{/);
assert.match(main, /node\.classList\.add\("dio-token-hud-awaiting-ring-layout"\)/);
assert.match(main, /item\.classList\.remove\("dio-token-hud-awaiting-ring-layout"\)/);
assert.match(css, /\.dio-token-hud-awaiting-ring-layout[\s\S]*?visibility: hidden !important;/);
}

// ---- token-hud-performance-regression.cjs ----
{

const js = loadRuntimeSource();

// TokenHUD topology changes are coalesced and the observer ignores unrelated
// text churn. Per-control ResizeObserver feedback remains removed.
assert.match(js, /function coreTokenHudMutationAffectsLayout\(/);
assert.match(js, /if \(!coreTokenHudMutationAffectsLayout\(records\)\) return;/);
assert.match(js, /new ResizeObserver\(\(\) => scheduleCoreTokenHudLayout\(state\)\)/);
assert.doesNotMatch(js, /state\.resizeObserver\.observe\(item\)/);
assert.match(js, /if \(state\.frame\) return;[\s\S]*?requestAnimationFrame/);

// The radial presentation itself is intentionally transition-free again.
assert.doesNotMatch(js, /function animateCoreTokenHudGeometry\(/);
assert.doesNotMatch(js, /geometrySnapshot/);

// Alt/hover infocards remain event-driven. The full collision solver must not
// run from PIXI's ticker every frame.
assert.doesNotMatch(js, /function customAltTokenHudTicker\(/);
assert.doesNotMatch(js, /canvas\?\.app\?\.ticker\?\.add/);
assert.match(js, /function scheduleCustomAltTokenHudPosition\(/);
assert.match(js, /pendingRefreshContent/);
assert.match(js, /if \(customAltTokenHudState\.refreshFrame\) return;/);

// Card dimensions are invalidated on content changes and otherwise reused.
assert.match(js, /entry\.cardSize = null;/);
assert.match(js, /if \(entry\.cardSize\) return entry\.cardSize;/);
}

// ---- token-hud-radial-animation-regression.cjs ----
{
const js = loadRuntimeSource();
const css = fs.readFileSync("styles/hud.css", "utf8");

// Initial and live topology changes retain a short quiet-window so transient
// Stealthy/third-party DOM states never become a visible malformed circle.
assert.match(js, /TOKEN_HUD_RADIAL_SETTLE_MS = 48/);
assert.match(js, /TOKEN_HUD_RADIAL_INITIAL_SETTLE_MS = 42/);
assert.match(js, /TOKEN_HUD_RADIAL_INITIAL_MAX_WAIT_MS = 180/);
assert.match(js, /scheduleCoreTokenHudLayout\(state, \{ settle: true \}\)/);
assert.match(js, /new MutationObserver\(records => \{/);
assert.match(js, /markCoreTokenHudAddedControlsPending\(state, records\)/);
assert.match(js, /scheduleCoreTokenHudInitialLayout\(state, \{ resetQuiet: true \}\)/);

// The visible radial menu has returned to the pre-animation model: every item
// is revealed only at its final angle/radius and has no zoom or movement tween.
assert.doesNotMatch(js, /TOKEN_HUD_RADIAL_ANIMATION_MS/);
assert.doesNotMatch(js, /TOKEN_HUD_RADIAL_ENTRY_ZOOM/);
assert.doesNotMatch(js, /function animateCoreTokenHudGeometry\(/);
assert.doesNotMatch(js, /dio-token-hud-ring-entering/);
assert.doesNotMatch(js, /dio-token-hud-ring-preparing/);
assert.match(css, /rotate\(var\(--dio-token-hud-angle\)\)[\s\S]*?translateY\(calc\(-1 \* var\(--dio-token-hud-ring-radius\)\)\)[\s\S]*?rotate\(var\(--dio-token-hud-counter-angle\)\)/);
assert.match(css, /data-dio-token-hud-ring-item="true"[\s\S]*?transition: none !important;[\s\S]*?animation: none !important;/);
assert.doesNotMatch(css, /dio-token-hud-ring-zoom/);
assert.doesNotMatch(css, /transform 205ms cubic-bezier/);

const resetSection = js.slice(js.indexOf("async function resetTokenHudStealthyToPassive"), js.indexOf("function createTokenHudStealthyRollButton"));
assert.match(resetSection, /syncRenderedCoreTokenHudStealthyState\(\)/);
assert.doesNotMatch(resetSection, /rerenderCoreTokenHud\(\)/);
assert.match(js, /root\.classList\.remove\("dio-token-hud-layout-pending"\)/);
}

// ---- token-hud-replacement-regression.cjs ----
{
const js = loadRuntimeSource();
const tokenHud = fs.readFileSync(path.join(process.cwd(), "scripts", "token-hud", "index.js"), "utf8");
const css = fs.readFileSync("styles/hud.css", "utf8");
const ru = fs.readFileSync("lang/ru.json", "utf8");

assert.match(tokenHud, /\["replaceTokenHud", "DIOHUD\.Settings\.ReplaceTokenHud\.Name"/);
assert.match(tokenHud, /\["hideStandardTokenHudStatus", "DIOHUD\.Settings\.HideStandardTokenHudStatus\.Name"/);
assert.match(tokenHud, /game\.settings\.register\(MODULE_ID, key, \{[\s\S]*?scope: "world"[\s\S]*?config: false/);
assert.match(tokenHud, /game\.settings\.registerMenu\(MODULE_ID, "tokenHudMenu"/);
assert.match(js, /Hooks\.on\("renderTokenHUD", decorateCoreTokenHud\)/);
assert.match(js, /new MutationObserver\(records => \{/);
assert.match(js, /markCoreTokenHudAddedControlsPending\(state, records\)/);
assert.match(js, /new ResizeObserver\(\(\) => scheduleCoreTokenHudLayout\(state\)\)/);
assert.match(js, /Hooks\.on\("canvasPan", \(\) => relayoutRenderedCoreTokenHud\(\)\)/);
assert.match(js, /TOKEN_HUD_COMPAT_CONTROL_SELECTOR = "\[data-dio-token-hud-compat-control\]"/);
assert.match(js, /TOKEN_HUD_CONTROL_SELECTOR = `\.control-icon, button, \[role='button'\], \[data-action\], \${TOKEN_HUD_COMPAT_CONTROL_SELECTOR}`/);
assert.match(js, /moduleId: "token-hud-wildcard"/);
assert.match(js, /controlSelector: '\[data-action="thwildcard-selector"\]'/);
assert.match(js, /panelSelector: "\.thwildcard-selector-wrap"/);
assert.match(js, /for \(const adapter of TOKEN_HUD_PANEL_COMPATIBILITY\)/);
assert.match(js, /root\.querySelector\(adapter\.panelSelector\)/);
assert.match(js, /coreTokenHudDisplayedTokenSize/);
const displayedTokenSizeFn = js.match(/function coreTokenHudDisplayedTokenSize\(app, root\) \{[\s\S]*?\n\}/)?.[0] ?? "";
assert.doesNotMatch(displayedTokenSizeFn, /token\?\.(?:document\?\.)?texture/);
assert.match(js, /coreTokenHudBaseItemSize/);
assert.match(js, /coreTokenHudRingGeometry/);
assert.match(js, /requiredCircumference/);
assert.match(js, /const radialPill = isStealthyField \|\| isMovementSpeedControl/);
assert.match(js, /const packingSpan = radialPill \? height : Math\.max\(width, height\)/);
assert.match(js, /baseSize \* 0\.12, 3, 6, 4/);
const baseSizeFn = js.match(/function coreTokenHudBaseItemSize\([^)]*\) \{[\s\S]*?\n  \}/)?.[0] ?? "";
const ringGeometryFn = js.match(/function coreTokenHudRingGeometry\([^)]*\) \{[\s\S]*?\n  \}/)?.[0] ?? "";
assert.doesNotMatch(baseSizeFn, /coreTokenHudDisplayedTokenSize\(|const tokenSize\s*=|const footprint\s*=/, "Token footprint must not resize radial HUD controls");
assert.doesNotMatch(ringGeometryFn, /tokenHalfSpan|tokenRadius|tokenClearance/, "Token footprint must not expand radial HUD spacing");
assert.match(ringGeometryFn, /const minimumRadius = Math\.max\(36, baseSize \* 1\.05\)/);
assert.doesNotMatch(js, /const tokenBoundaryRadius = Math\.hypot\(tokenSize\.width \/ 2, tokenSize\.height \/ 2\)/);
assert.match(js, /root\.classList\.add\("dio-token-hud-radial", "dio-token-hud-layout-pending"\);[\s\S]*scheduleCoreTokenHudInitialLayout\(state, \{ resetQuiet: true \}\)/);
assert.match(css, /dio-token-hud-layout-pending[\s\S]*visibility: hidden !important/);
assert.match(css, /data-dio-token-hud-ring-item="true"[\s\S]*transition: none !important[\s\S]*animation: none !important/);
assert.match(js, /metric\.packingSpan/);
assert.doesNotMatch(js, /requiredCircumference = metrics\.reduce\(\(sum, metric\) => sum \+ metric\.diameter/);
assert.match(js, /item\.dataset\.dioTokenHudRingItem = "true"/);
assert.match(js, /function coreTokenHudCanonicalControlKind\(root, control\)/);
assert.match(js, /action === "sort"/);
assert.match(js, /action === "level"/);
assert.match(js, /action === "config"/);
assert.match(js, /action === "locked"/);
assert.match(js, /action === "visibility"/);
assert.match(js, /action === "target"/);
assert.match(js, /action === "combat"/);
assert.match(js, /movementaction/);
assert.match(js, /function orderCoreTokenHudRingItems\(root, items, elevation\)/);
assert.match(js, /canonical\.get\("elevation"\),[\s\S]*canonical\.get\("visibility"\),[\s\S]*canonical\.get\("movement"\),[\s\S]*canonical\.get\("target"\),[\s\S]*canonical\.get\("combat"\),[\s\S]*\.\.\.extras,[\s\S]*canonical\.get\("config"\),[\s\S]*canonical\.get\("locked"\),[\s\S]*canonical\.get\("sort"\),[\s\S]*canonical\.get\("level"\)/);
assert.match(js, /palette\?\.querySelector\?\.\('\[data-action="level"\]'\)/);
assert.match(js, /dataset\.dioTokenHudFixedSlot = kind/);
assert.match(js, /function coreTokenHudPanelCornerAnchor\(metric, radius, nested = false\)/);
assert.match(js, /anchorX = centerX \+ \(xDirection \* metric\.width \/ 2\)/);
assert.match(js, /anchorY = centerY \+ \(yDirection \* metric\.height \/ 2\)/);
assert.match(js, /if \(metric\.item\.matches\?\.\("\.attribute\.elevation"\)\) continue/);
assert.match(js, /--dio-token-hud-palette-anchor-x/);
assert.match(js, /--dio-token-hud-palette-shift-x/);
assert.match(js, /coreTokenHudPanelCornerAnchor\(metric, radius, nested = false\)/);
assert.match(js, /const nested = metric\.item\.contains\(panel\)/);
assert.match(js, /const centerX = nested \? 0 : radialX \* radius/);
assert.match(js, /dio-token-hud-radial-palette-nested/);
assert.match(css, /dio-token-hud-radial-palette-nested/);
assert.match(css, /translate\(var\(--dio-token-hud-palette-anchor-x\), var\(--dio-token-hud-palette-anchor-y\)\)/);
assert.match(css, /transform-origin: var\(--dio-token-hud-palette-origin-x\) var\(--dio-token-hud-palette-origin-y\)/);
assert.match(js, /ensureCoreTokenHudElevationControl/);
assert.match(js, /setCoreTokenHudElevationOpen/);
assert.match(js, /dispatchCoreTokenHudElevationInput/);
assert.match(js, /TOKEN_HUD_ELEVATION_STEP = 1/);
assert.match(js, /tokenHudElevationUiStates = new WeakMap/);
assert.match(js, /coreTokenHudElevationUiState/);
assert.match(js, /ui\.open = true;[\s\S]*dispatchCoreTokenHudElevationInput/);
assert.match(js, /applyCoreTokenHudElevationOpenState\(state, item\)/);
assert.match(js, /enteredAmount = Math\.abs\(Number\(data\.amountInput\.value\)\)/);
assert.match(js, /next = current \+ \(Math\.sign\(Number\(direction\)\) \* amount\)/);
assert.match(js, /popover\.append\(decrease, amountInput, increase\)/);
assert.match(css, /\.dio-token-hud-elevation-indicator/);
assert.match(css, /\.dio-token-hud-elevation-popover/);
assert.match(css, /\.dio-token-hud-elevation-step/);
assert.match(css, /\.dio-token-hud-elevation-indicator[\s\S]*pointer-events: auto !important/);
assert.match(css, /attribute\.elevation\[data-dio-token-hud-ring-item="true"\][\s\S]*pointer-events: auto !important/);
assert.match(js, /indicatorPointerdown:[\s\S]*event\.stopPropagation\(\)/);
assert.match(js, /indicator\.addEventListener\("pointerdown", handlers\.indicatorPointerdown\)/);
assert.match(ru, /"Label": "Высота"/);
assert.match(ru, /Увеличить высоту/);
assert.match(ru, /Уменьшить высоту/);
assert.match(js, /\.palette/);
assert.match(js, /dio-token-hud-standard-status-hidden/);
assert.match(js, /\.col\.middle, \.attribute\.bar1, \.attribute\.bar2, \.attribute\.bar3/);
assert.match(css, /\.dio-token-hud-radial/);
assert.match(css, /--dio-token-hud-item-width/);
assert.match(css, /--dio-token-hud-item-height/);
assert.match(css, /\.dio-token-hud-resource-fields-hidden/);
assert.match(css, /\.dio-token-hud-standard-status-hidden/);
assert.match(ru, /Настройки меню токена/);
assert.match(ru, /Заменить стандартное меню HUD токена/);
assert.match(ru, /Скрыть стандартную кнопку статуса из HUD/);

assert.match(js, /TOKEN_HUD_STEALTHY_FIELDS/);
assert.match(js, /#ste_prc_inp_box/);
assert.match(js, /#ste_ste_inp_box/);
assert.match(js, /ensureTokenHudStealthyCompatibility/);
assert.match(css, /dio-token-hud-stealthy-field/);

assert.match(js, /input\[name="prc_inp_box"\]/);
assert.match(js, /input\[name="ste_inp_box"\]/);
assert.match(js, /root\.appendChild\(wrapper\)/);
assert.match(css, /grid-template-columns: 18px minmax\(24px, 1fr\)/);
assert.match(css, /dio-token-hud-ring-sized\.dio-token-hud-stealthy-field/);

assert.match(js, /createTokenHudStealthyFallback/);
assert.match(js, /globalThis\.stealthy/);
assert.match(js, /flagMethod: "getPerceptionFlag"/);
assert.match(js, /valueMethod: "getPerceptionValue"/);
assert.match(js, /flagMethod: "getStealthFlag"/);
assert.match(js, /valueMethod: "getStealthValue"/);
assert.match(js, /dioTokenHudStealthySynthetic = "true"/);
assert.match(js, /tokenHudPassiveSkillValue/);
assert.match(js, /actor\?\.system\?\.skills\?\.\[skill\]\?\.passive/);
assert.match(js, /createTokenHudStealthyRollButton/);
assert.match(js, /await rollSkill\(actor, spec\.skill, event\)/);
assert.match(css, /dio-token-hud-stealthy-field\.is-passive[\s\S]*#8a8a8a/);
assert.match(css, /dio-token-hud-stealthy-roll-button/);

assert.match(js, /item\.style\.setProperty\("--dio-token-hud-stealthy-pill-rotation", `\$\{pillRotation\.toFixed\(3\)\}deg`\);/);
assert.match(css, /--dio-token-hud-stealthy-pill-rotation/);
assert.match(css, /::before/);

assert.match(js, /--dio-token-hud-stealthy-content-rotation/);
assert.match(css, /rotate\(var\(--dio-token-hud-stealthy-pill-rotation/);
assert.match(css, /rotate\(var\(--dio-token-hud-stealthy-content-rotation/);

assert.match(js, /function coreTokenHudMovementSpeedModel\(app\)/);
assert.match(js, /ensureCoreTokenHudMovementSpeedIndicator/);
assert.match(js, /dio-token-hud-movement-speed-control/);
assert.match(js, /function coreTokenHudMovementActionSpeed\(actor, type\)/);
assert.match(js, /movementType\?\.walkFallback \|\| type === "crawl"/);
assert.match(js, /return walk \/ 2/);
assert.match(js, /tokenDocument\?\.movementAction/);
assert.doesNotMatch(js, /if \(!selected \|\| !Number\.isFinite\(value\) \|\| value <= 0\) return null/);
assert.match(js, /item\.style\.setProperty\("--dio-token-hud-movement-pill-rotation"/);
assert.match(js, /if \(metric\.radialPill && !nested\)/);
assert.match(css, /dio-token-hud-movement-speed-control/);
assert.match(css, /dio-token-hud-movement-speed-value/);
assert.match(css, /--dio-token-hud-movement-pill-rotation/);
assert.match(css, /--dio-token-hud-movement-content-rotation/);

assert.match(js, /--dio-token-hud-stealthy-anchor-shift/);
assert.match(js, /--dio-token-hud-movement-anchor-shift/);
assert.match(css, /translateX\(var\(--dio-token-hud-stealthy-anchor-shift, 0px\)\)/);
assert.match(css, /translateX\(var\(--dio-token-hud-movement-anchor-shift, 0px\)\)/);

assert.match(js, /sidePanelsVisible: true/);
assert.match(js, /function renderRightPanelsToggle\(/);
assert.match(js, /data-command="toggle-side-panels"/);
assert.match(js, /is-side-panels-hidden/);
assert.match(css, /dio-hud-right-panels-toggle/);
assert.match(css, /is-side-panels-hidden \.dio-hud-actions-position/);

assert.match(css, /width: 17\.5px/);
assert.match(css, /left: 394px/);
assert.match(css, /top: 330px/);
assert.match(css, /transform: none/);

assert.match(css, /dio-token-hud-elevation-step[\s\S]*min-width: 32px !important[\s\S]*max-width: 32px !important[\s\S]*border-radius: 50% !important/);

assert.match(css, /:has\(\.attribute\.elevation\.dio-token-hud-elevation-open\).*dio-token-hud-movement-speed-control::before/);
assert.match(css, /dio-token-hud-movement-speed-value[\s\S]*opacity: \.5/);
assert.match(css, /dio-token-hud-elevation-open[^}]*z-index: 40 !important/);
assert.match(css, /dio-token-hud-elevation-popover[\s\S]*z-index: 50 !important/);

assert.match(js, /function remoteRollModuleSocketEnabled\(\)/);
assert.match(js, /status: "reload-required"/);
assert.match(js, /tokenId: tokenDocument\.id/);
assert.match(js, /const targetSceneId = tokenDocument\?\.parent\?\.id \?\? tokenDocument\?\.scene\?\.id/);
assert.match(js, /tokenId: tokenDocument\.id, sceneId: targetSceneId/);
assert.match(js, /async function rollInitiative\(actor, token, _event = null, captured = null\)[\s\S]*D20Roll\.build\([\s\S]*window: \{ subtitle:[\s\S]*combat\.rollInitiative\(\[combatant\.id\]/);

assert.match(js, /sideIconYOffset = \["temporary", "item"\]\.includes\(String\(group\)\) \? -\(pyramid\.iconSize \/ 2\) : 0/);
assert.match(js, /sideIconYOffset = \["temporary", "item"\]\.includes\(String\(track\.dataset\.effectGroup \|\| ""\)\) \? -\(pyramid\.iconSize \/ 2\) : 0/);

assert.match(js, /dio-hud-edge-segment-soft-filter/);
assert.match(js, /feGaussianBlur stdDeviation="8\.5"/);
assert.match(css, /filter: blur\(1\.6px\)/);
}

// ---- token-hud-settings-scroll-regression.cjs ----
{

const root = path.resolve(__dirname, "..");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "module.json"), "utf8"));
const css = fs.readFileSync(path.join(root, "styles", "hud.css"), "utf8");

assert.match(css, /\.dio-hud-token-hud-settings-config \{[\s\S]*?max-height: calc\(100dvh - 32px\)/);
assert.match(css, /\.dio-hud-token-hud-settings-config \.window-content \{[\s\S]*?overflow-y: auto !important;/);
assert.match(css, /\.dio-hud-token-hud-settings-config \.window-content \{[\s\S]*?scrollbar-gutter: stable;/);
assert.match(css, /\.dio-hud-token-hud-settings-config \.window-content \{[\s\S]*?overscroll-behavior: contain;/);
}

// ---- token-hud-world-settings-regression.cjs ----
{
const root = path.resolve(__dirname, "..");
const tokenHud = fs.readFileSync(path.join(root, "scripts", "token-hud", "index.js"), "utf8");
const main = fs.readFileSync(path.join(root, "scripts", "main.js"), "utf8");

for (const key of ["replaceTokenHud", "hideStandardTokenHudStatus", "allowPlayerStealthPerceptionEdit"]) {
  assert.ok(tokenHud.includes(`"${key}"`), `${key} must remain declared by token-hud`);
}
const registration = tokenHud.match(/function registerSettings\(\) \{[\s\S]*?\n  \}/)?.[0] ?? "";
assert.match(registration, /game\.settings\.register\(MODULE_ID, key/);
assert.match(registration, /scope: "world"/);
assert.doesNotMatch(registration, /scope: "client"/);
assert.match(registration, /config: false/);
assert.match(registration, /onChange: rerenderCoreTokenHud/);
const menuBlock = tokenHud.match(/game\.settings\.registerMenu\(MODULE_ID, "tokenHudMenu", \{[\s\S]*?\n    \}\);/)?.[0] ?? "";
assert.match(menuBlock, /restricted: true/);
assert.match(main, /tokenHudSubsystem\.registerSettings\(\)/);
assert.match(main, /tokenHudSubsystem\.registerMenu\(\)/);
}

// ---- token-resource-stack-regression.cjs ----
{

const js = loadRuntimeSource();

assert.match(js, /function layoutTrackedTokenResourceBars\(token\)/);
assert.match(js, /const orderedNative = nativeEntries\.sort\(\(a, b\) => a\.index - b\.index\)/);
assert.match(js, /const anchorY = Math\.min\(\.\.\.orderedNative\.map/);
assert.match(js, /kind: entry\.index === 0 \? "primary" : "secondary"/);
assert.match(js, /drawCustomTokenResourceBar\(token, "tertiary", 1\)/);
assert.match(js, /row\.bar\.position\?\.set\?\.\(anchorX, anchorY \+ \(index \* \(rowHeight \+ gap\)\)\)/);
assert.match(js, /function scheduleTokenResourceBarLayout\(token\)/);
assert.match(js, /Hooks\.on\("drawToken", token => scheduleTokenResourceBarLayout\(token\)\)/);
assert.match(js, /Hooks\.on\("refreshToken", token => scheduleTokenResourceBarLayout\(token\)\)/);
assert.match(js, /Hooks\.on\("hoverToken", \(token, hovered\) => \{ if \(hovered\) scheduleTokenResourceBarLayout\(token\); \}\)/);
assert.doesNotMatch(js, /registerTokenResourceBarWrappers\(/);
assert.doesNotMatch(js, /CONFIG\.Token\.objectClass\.prototype\.drawBars/);
}


// Player privacy masking must keep the same radial pill geometry.
{
const root = path.resolve(__dirname, '..');
const tokenHud = fs.readFileSync(path.join(root, 'scripts', 'token-hud', 'index.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'styles', 'hud.css'), 'utf8');
assert.match(tokenHud, /if \(masked\) input\.value = "\?"/);
assert.match(tokenHud, /if \(mask instanceof HTMLElement\) mask\.hidden = true/);
assert.match(css, /is-masked \.dio-token-hud-stealthy-value-mask[\s\S]*?display: none !important/);
}

console.log('PASS: token-hud-regression.cjs');
