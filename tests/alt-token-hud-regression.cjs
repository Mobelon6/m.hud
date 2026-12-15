'use strict';

// Consolidated regression suite: alt-token-hud-regression.cjs
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { loadRuntimeSource } = require('./load-runtime-source.cjs');

// ---- custom-alt-token-hud-hover-infocard-regression.cjs ----
{
const root = path.resolve(__dirname, "..");
const main = fs.readFileSync(path.join(root, "scripts", "main.js"), "utf8");
const cards = fs.readFileSync(path.join(root, "scripts", "info-cards", "index.js"), "utf8");
const highlighting = fs.readFileSync(path.join(root, "scripts", "token-highlighting", "index.js"), "utf8");

// Hover and Alt share one infocard presentation layer instead of maintaining
// two independent card HUD implementations.
assert.match(cards, /hoveredTokenIds:\s*new Map\(\)/);
assert.match(cards, /function customAltTokenHudPresentationWanted\(\)/);
assert.match(cards, /customAltTokenHudState\.active \|\| customAltTokenHudState\.hoveredTokenIds\.size/);
assert.match(cards, /function customAltTokenHudDesiredTokens\(\)/);
assert.match(cards, /customAltTokenHudState\.hoveredTokenIds\.set\(id, placeable\)/);
assert.match(cards, /customAltTokenHudState\.hoveredTokenIds\.delete\(id\)/);
assert.match(cards, /customAltTokenHudStartPresentation\(\{ refreshContent: true \}\)/);
assert.match(cards, /function endCustomAltTokenHud\(\)[\s\S]*?customAltTokenHudPresentationWanted\(\)[\s\S]*?customAltTokenHudStartPresentation/);

// Silhouette/native-decoration behavior is independently owned by highlighting.
assert.match(highlighting, /nativeDecorations:\s*new Map\(\)/);
assert.match(highlighting, /function suppressNativeDecorations\(/);
assert.match(highlighting, /nameplate\.renderable = false/);
assert.match(highlighting, /bars\.renderable = false/);
assert.match(highlighting, /function onHover\(token, hovered\)[\s\S]*?suppressNativeDecorations\(placeable\)[\s\S]*?ensureOutline\(placeable, "hover"\)/);
assert.match(highlighting, /releaseOutline\(placeable, "hover"\)/);

// main preserves the old synchronous ordering: highlight suppression first,
// then card presentation in the same Foundry hover hook turn.
assert.match(main, /function onCustomAltTokenHudHover\(token, hovered\) \{[\s\S]*?tokenHighlightingSubsystem\.onHover\(token, hovered\);[\s\S]*?infoCardsSubsystem\.onHover\(token, hovered\);/);
}

// ---- custom-alt-token-hud-native-border-replacement-regression.cjs ----
{
const root = path.resolve(__dirname, "..");
const main = fs.readFileSync(path.join(root, "scripts", "main.js"), "utf8");
const cards = fs.readFileSync(path.join(root, "scripts", "info-cards", "index.js"), "utf8");
const highlighting = fs.readFileSync(path.join(root, "scripts", "token-highlighting", "index.js"), "utf8");

assert.match(highlighting, /nativeBorders:\s*new Map\(\)/);
assert.match(highlighting, /border\.renderable = false/);
assert.match(highlighting, /function hideAllNativeBorders\(/);
assert.match(highlighting, /function restoreAllNativeBorders\(/);
assert.match(highlighting, /function onControl\(/);
assert.match(highlighting, /ensureOutline\(placeable, "control"\)/);
assert.match(highlighting, /function onRenderHud\(/);
assert.match(highlighting, /ensureOutline\(token, "hud"\)/);
assert.match(main, /Hooks\.on\("controlToken", onCustomAltTokenHudControl\)/);
assert.match(main, /Hooks\.on\("renderTokenHUD", onCustomAltTokenHudRenderHud\)/);

// Display permissions stay with card content; render suppression stays with
// highlighting. Alt routing invokes highlighting before card work.
assert.match(cards, /function customAltTokenHudVisibilitySnapshot\([\s\S]*?customAltTokenHudDisplayModeAllows/);
assert.match(main, /function onCustomAltTokenHudHighlight\(active\) \{[\s\S]*?tokenHighlightingSubsystem\.onHighlight\(active\);[\s\S]*?infoCardsSubsystem\.onHighlight\(active\);/);
const highlightHandler = highlighting.slice(highlighting.indexOf("function onHighlight"), highlighting.indexOf("function onHover"));
assert.doesNotMatch(highlightHandler, /requestAnimationFrame/);
}

// ---- custom-alt-token-hud-orbit-hover-regression.cjs ----
{
const root = path.resolve(__dirname, "..");
const cards = fs.readFileSync(path.join(root, "scripts", "info-cards", "index.js"), "utf8");
const highlighting = fs.readFileSync(path.join(root, "scripts", "token-highlighting", "index.js"), "utf8");
const css = fs.readFileSync(path.join(root, "styles", "hud.css"), "utf8");
const ru = JSON.parse(fs.readFileSync(path.join(root, "lang", "ru.json"), "utf8"));

// Hover, control, HUD and Alt share a reason-tracked outline so one state does
// not prematurely remove another.
assert.match(highlighting, /reasons: new Set\(\)/);
assert.match(highlighting, /ensureOutline\(placeable, "hover"\)/);
assert.match(highlighting, /releaseOutline\(placeable, "hover"\)/);
assert.match(highlighting, /if \(state\.altActive && tokenVisible\(token\)\) wanted\.add\("alt"\)/);
assert.match(highlighting, /for \(const reason of \["hover", "control", "hud", "alt"\]\)/);
assert.match(highlighting, /CONST\.TOKEN_DISPOSITIONS\?\.NEUTRAL/);
assert.match(highlighting, /return 0xFFFFFF/);

// Callout content remains card-owned; placement delegates to the pure solver.
assert.match(cards, /entry\.line\.setAttribute\("d", `M \$\{item\.center\.x/);
assert.doesNotMatch(cards, /lineShoulder/);
assert.doesNotMatch(cards, /shoulderX/);
assert.doesNotMatch(cards, /const groups = \{ left: \[\], right: \[\] \}/);
assert.match(cards, /slot: tokenResourceSlotFromAttribute\(attribute\)/);
assert.match(cards, /customAltTokenHudConfiguredBars\(token\)\.find\(entry => entry\.slot === slot\)/);
assert.match(cards, /altTokenHudTertiaryResourceName/);
assert.strictEqual(ru.DIOHUD.Settings.AltTokenHud.TertiaryName, "Название третичного ресурса");
assert.match(cards, /key: "legact"/);
assert.match(cards, /key: "legres"/);
assert.match(cards, /dio-alt-token-legendary/);
assert.match(css, /\.dio-alt-token-legendary/);
assert.match(css, /\.dio-alt-token-card\[data-anchor-side="left"\]/);
}

// ---- custom-alt-token-hud-placement-field-regression.cjs ----
{

const root = path.resolve(__dirname, "..");
const main = loadRuntimeSource(root);
const css = fs.readFileSync(path.join(root, "styles", "hud.css"), "utf8");

// Placement remains card-owned, with separate hover/Alt policies. Geometry and
// privacy are exercised through the complete subsystem in info-card-layout-behavior.
assert.match(main, /layoutInfoCards\(entries, \{ viewport, multiple, obstacles, routes \}\)/);
assert.match(main, /const multiple = customAltTokenHudState\.active/);
assert.match(main, /classList\.toggle\("is-offscreen", offscreen\)/);

// Legendary Actions and Legendary Resistances now sit above the card on
// opposite sides as external compact badge groups.
assert.match(css, /\.dio-alt-token-legendary-outer \{/);
assert.match(css, /\.dio-alt-token-legendary-anchor\.is-right/);
assert.match(css, /\.dio-alt-token-legendary-group \{[\s\S]*?border-radius: 999px;/);
}

// ---- custom-alt-token-hud-regression.cjs ----
{

const root = path.resolve(__dirname, "..");
const main = loadRuntimeSource(root);
const css = fs.readFileSync(path.join(root, "styles", "hud.css"), "utf8");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "module.json"), "utf8"));
const ru = JSON.parse(fs.readFileSync(path.join(root, "lang", "ru.json"), "utf8"));

assert.match(main, /game\.settings\.register\(MODULE_ID, "customAltTokenHud"/);
assert.match(main, /Hooks\.on\("highlightObjects", onCustomAltTokenHudHighlight\)/);
assert.match(main, /canvas\?\.tokens\?\.highlightObjects/);
assert.match(main, /token\.mesh/);
assert.match(main, /outlineSize/);
assert.match(main, /outlineColor/);
assert.match(main, /getDispositionColor/);
assert.match(main, /onCustomAltTokenHudHover/);
assert.match(main, /texture2D\(uSampler/);
assert.match(main, /token\?\.document\?\.displayName/);
assert.match(main, /token\?\.document\?\.displayBars/);
assert.match(main, /TOKEN_RESOURCE_SLOT_ORDER\.map/);
assert.match(main, /customAltTokenHudConfiguredBars/);
assert.match(main, /altTokenHudPrimaryResourceName/);
assert.match(main, /altTokenHudSecondaryResourceName/);
assert.match(main, /altTokenHudTertiaryResourceName/);
assert.match(main, /customAltTokenHudStealthyData/);
assert.match(main, /tokenHudStealthyValueMasked/);
assert.match(main, /movementEntries\(actor\)/);
assert.match(main, /customAltTokenHudLegendaryData/);
assert.match(main, /resources\?\.\[spec\.key\]/);
assert.match(css, /\.dio-alt-token-hud-layer/);
assert.match(css, /\.dio-alt-token-leader/);
assert.strictEqual(ru.DIOHUD.Settings.AltTokenHud.Name, "Включить свой Alt Token HUD");
}

// ---- custom-alt-token-hud-resource-visuals-regression.cjs ----
{

const root = path.resolve(__dirname, "..");
const main = loadRuntimeSource(root);
const css = fs.readFileSync(path.join(root, "styles", "hud.css"), "utf8");
const ru = JSON.parse(fs.readFileSync(path.join(root, "lang", "ru.json"), "utf8"));

// The three semantic resource slots each keep their own icon/name/colour settings.
assert.match(main, /ALT_TOKEN_HUD_RESOURCE_ICON_CHOICES/);
assert.match(main, /altTokenHudPrimaryResourceIcon/);
assert.match(main, /altTokenHudSecondaryResourceIcon/);
assert.match(main, /altTokenHudTertiaryResourceIcon/);
assert.match(main, /altTokenHudPrimaryResourceColor/);
assert.match(main, /altTokenHudSecondaryResourceColor/);
assert.match(main, /altTokenHudTertiaryResourceColor/);
assert.match(main, /function resourceVisualsMarkup\(/);
assert.match(main, /altTokenHudPrimaryResourceColor/);
assert.match(css, /\.dio-preset-alt-resource-visuals/);
assert.match(css, /\.dio-preset-icon-choices/);

// Empty text is deliberately empty rather than an automatic system/token label.
assert.match(main, /An empty configured name intentionally means/);
assert.match(main, /return customAltTokenHudResourceLabelSetting\(slot\);/);
assert.strictEqual(ru.DIOHUD.Settings.AltTokenHud.NoName, "Без названия");
assert.match(ru.DIOHUD.Settings.AltTokenHud.ResourceNamesHint, /Пустое поле не показывает/);

// Runtime resource markup carries icon and colour and the fill fades upward while
// retaining a thin white current-value edge.
assert.match(main, /icon: customAltTokenHudResourceIconSetting\(slot\)/);
assert.match(main, /color: customAltTokenHudResourceColorSetting\(slot\)/);
assert.match(main, /--dio-alt-resource-color:/);
assert.match(css, /linear-gradient\(to top,/);
assert.match(css, /border-bottom: 1px solid rgba\(255,255,255,\.88\)/);
assert.match(css, /var\(--dio-alt-resource-color/);
assert.match(css, /\.dio-alt-token-resource \{[\s\S]*?position: relative;[\s\S]*?min-height: 18px;/);
assert.match(css, /\.dio-alt-token-resource-track \{[\s\S]*?position: absolute;[\s\S]*?inset: 0;/);
assert.match(css, /color-mix\(in srgb, var\(--dio-alt-resource-color, #fff\) 10%, transparent\) 88%/);
}

// ---- custom-alt-token-hud-health-estimate-regression.cjs ----
{
const root = path.resolve(__dirname, "..");
const main = loadRuntimeSource(root);
const css = fs.readFileSync(path.join(root, "styles", "hud.css"), "utf8");
const ru = JSON.parse(fs.readFileSync(path.join(root, "lang", "ru.json"), "utf8"));

// HP is recognized by its normalized DnD5e Token bar attribute rather than by
// assuming every semantic primary resource is health.
assert.match(main, /attribute === "attributes\.hp"/);
assert.match(main, /isHealth: attribute === "attributes\.hp"/);

// Native policy gates the bar; only Actor Owner or GM grants numeric HP.
assert.match(main, /customAltTokenHudHasOwnerAccess/);
assert.match(main, /testUserPermission\?\.\(game\.user, "OWNER"\)/);
assert.match(main, /HealthValues: bars && customAltTokenHudHasOwnerAccess\(token\)/);
assert.match(main, /showValue: !resource\.isHealth \|\| visibility\.HealthValues/);
assert.match(main, /showBar: !resource\.isHealth \|\| visibility\.HealthBar/);
assert.match(main, /visibility\.Resources/);
assert.match(main, /const value = resource\.showValue \?/);
assert.doesNotMatch(main, /HEALTH_ESTIMATES?_SETTING|[Hh]ealthEstimate|health-estimate/);
assert.doesNotMatch(css, /health-estimate/);
assert.equal(ru.DIOHUD.Settings.InfoCards.HealthEstimate, undefined);

// Token policy and Actor Observer access replace all duplicate publication gates.
assert.match(main, /testUserPermission\?\.\(game\.user, "OBSERVER"\)/);
assert.doesNotMatch(main, /altTokenHudNonOwnerShow|NON_OWNER_VISIBILITY_SETTINGS/);
assert.doesNotMatch(css, /dio-info-card-non-owner-visibility-grid/);
assert.equal(ru.DIOHUD.Settings.InfoCards.NonOwnerVisibility, undefined);

// All callout-card configuration is surfaced from one dedicated menu; Scene
// Overlay no longer duplicates the card settings fieldset.
assert.match(main, /game\.settings\.registerMenu\(MODULE_ID, "infoCardsMenu"/);
assert.match(main, /function getSettingsConfigClass\(/);
const sceneMenuStart = main.indexOf("function getSceneOverlaySettingsConfigClass");
const carouselMenuStart = main.indexOf("function getCombatCarouselSettingsConfigClass");
const sceneMenuSource = main.slice(sceneMenuStart, carouselMenuStart);
assert.doesNotMatch(sceneMenuSource, /altTokenHudPrimaryResourceName/);
assert.doesNotMatch(sceneMenuSource, /customAltTokenHud/);
}

console.log('PASS: alt-token-hud-regression.cjs');
