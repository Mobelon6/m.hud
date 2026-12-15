'use strict';

// Consolidated regression suite: group-multitoken-regression.cjs
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { loadRuntimeSource } = require('./load-runtime-source.cjs');

// ---- group-token-mode-regression.cjs ----
{
const root = path.resolve(__dirname, '..');
const js = loadRuntimeSource(root ?? process.cwd());
const css = fs.readFileSync(path.join(root, 'styles/hud.css'), 'utf8');

assert.match(js, /function isDnd5eGroupActor\(actor\)[\s\S]*actor\.type === "group"[\s\S]*actor\.system\?\.isGroup === true/);

// Group composition is Actor-backed. The scene Token is optional context only.
assert.match(js, /function groupActorSourceEntry\(groupActor, token = null\)[\s\S]*id: `group-source:\$\{String\(groupActor\.id\)\}`[\s\S]*_dioGroupSourceToken: token \?\? null/);
assert.match(js, /function groupActorMemberEntries\(groupActor, sourceToken = null\)[\s\S]*id: `group-member:\$\{String\(groupActor\.id\)\}:\$\{actor\.id\}`/);
assert.match(js, /function groupActorModeEntries\(groupActor, sourceToken = null\)[\s\S]*groupActorSourceEntry\(groupActor, sourceToken\)[\s\S]*groupActorMemberEntries\(groupActor, sourceToken\)/);
assert.match(js, /function groupTokenModeEntries\(token\)[\s\S]*groupActorModeEntries\(token\?\.actor, token \?\? null\)/);

// A selected Group Token still enters the dedicated group HUD.
assert.match(js, /function activeHudGroupEntries\(\)[\s\S]*controlled\.length === 1 && isDnd5eGroupActor\(controlled\[0\]\.actor\)[\s\S]*groupTokenModeEntries\(controlled\[0\]\)/);
// A manually opened Group Actor also uses the same composition.
assert.match(js, /if \(uiState\.manualActorId\)[\s\S]*isDnd5eGroupActor\(manualActor\)[\s\S]*groupActorModeEntries\(manualActor, actorSceneToken\(manualActor\)\)/);
// After scene change, stale Token ids may disappear; Group Actor state must not degrade to solo HUD.
assert.match(js, /Scene changes invalidate scene-local Token ids[\s\S]*isDnd5eGroupActor\(uiState\.actor\)[\s\S]*groupActorModeEntries\(actor, actorSceneToken\(actor\)\)/);
assert.match(js, /const multiTokens = activeHudGroupEntries\(\);[\s\S]*const groupTokenMode = Boolean\(groupTokenModeSource\(multiTokens\)\)/);

// Member targeting remains member-only in group mode, including Actor-only group context.
assert.match(js, /function selectedTokenTargets\(fallbackActor = uiState\.actor\)[\s\S]*groupTokenModeSource\(groupEntries\)[\s\S]*filter\(entry => entry\?\._dioGroupMember && entry\.actor\)/);
assert.match(js, /function focusedStatusTarget\(actor = uiState\.actor\)[\s\S]*!isDnd5eGroupActor\(manualActor\)/);
assert.match(js, /function groupTokenModeActive\(\)[\s\S]*groupTokenModeSource\(activeHudGroupEntries\(\)\)/);

assert.match(js, /GROUP_TOKEN_DIAGONAL_START = Object\.freeze\(\{ x: 386, y: 115 \}\)/);
assert.match(js, /GROUP_TOKEN_DIAGONAL_END = Object\.freeze\(\{ x: 54, y: 325 \}\)/);
assert.match(js, /function groupTokenSourcePolygon\(\)[\s\S]*x: 54, y: 325[\s\S]*x: 54, y: 115[\s\S]*x: 220, y: 18[\s\S]*x: 386, y: 115/);
assert.match(js, /function groupTokenMemberSectorAngles\(index, memberCount\)[\s\S]*const sweep = Math\.PI \/ count/);
assert.match(js, /function renderGroupTokenPortraitSurface\(entries = \[\], options = \{\}\)/);
assert.match(js, /dio-hud-group-token-source-hit[\s\S]*data-group-source="true"/);
assert.match(js, /const sourceViewport = multiPortraitImageViewport\(sourcePoints\);/);
assert.match(js, /dio-hud-group-token-source-image[\s\S]*preserveAspectRatio="xMidYMid slice"[\s\S]*clip-path="url\(#\$\{sourceClipId\}\)"/);
assert.doesNotMatch(js, /dio-hud-group-token-source-image[\s\S]{0,500}preserveAspectRatio="xMidYMid meet"/);
assert.match(js, /members\.map\(\(entry, index\)[\s\S]*data-multi-token-index="\$\{index\}"/);
assert.match(js, /function renderMultiCommandGroup\(tokens = \[\], settings = WORLD_LAYOUT_DEFAULTS, options = \{\}\)[\s\S]*groupTokenMode[\s\S]*members = groupTokenMode \? entries\.filter\(entry => entry\?\._dioGroupMember/);
assert.match(js, /const center = groupTokenMode \? \{ x: 220, y: 220 \} : multiCommandCenter\(total\)/);
assert.match(js, /geometry: groupTokenMode[\s\S]*groupTokenMemberResourceGeometry\(index, members\.length, sharedBadgeSize\)/);
assert.match(js, /function selectMultiPortraitToken\(tokenId\)[\s\S]*target\._dioGroupSource\) return false/);
assert.match(js, /target\._dioGroupMember \? \(target\._dioGroupSourceToken \?\? hudGroupEntryToken\(target\)\)/);
assert.match(js, /groupSourceSegment = event\.target\.closest\?\.\("\.dio-hud-group-token-source-hit\[data-multi-token-id\]"\)[\s\S]*openActorSheet\(target\.actor\)/);
assert.match(js, /if \(multiPortraitSegment\.dataset\.groupSource === "true"\) return/);
assert.match(js, /manualActorGroupActive\(\) \|\| groupTokenModeActive\(\)/);
assert.match(css, /\.dio-hud-group-token-source-hit\s*\{[\s\S]*cursor:\s*default/);
assert.match(css, /\.dio-hud-group-token-source-hit:hover[\s\S]*filter:\s*none/);
assert.match(js, /<div class="dio-hud-resource-bars">/);
assert.doesNotMatch(js, /is-group-token-source-hidden/);
assert.doesNotMatch(css, /dio-hud-resource-bars\.is-group-token-source-hidden/);
assert.match(js, /fullMultiMode[\s\S]*renderSymmetricCornerConeFronts\(null, null, false, settings, \[2, 3, 4\], "dio-hud-multi-lower-cones"\)/);

// Full Group Actor roll menus must present creature data from the same member
// targets that receive the resulting multi-token roll commands.
assert.match(js, /function rollPanelPresentationActor\(actor = uiState\.actor\)[\s\S]*selectedUniqueActors\(actor\)[\s\S]*!isDnd5eGroupActor\(candidate\)[\s\S]*return selected\[0\]/);
assert.match(js, /function renderRollPanel\(actor\)[\s\S]*const presentationActor = rollPanelPresentationActor\(actor\)[\s\S]*abilityRows\(presentationActor\)[\s\S]*skillRows\(presentationActor\)[\s\S]*toolRows\(presentationActor\)/);
assert.match(js, /async function rollSelectedAbility\(actor[\s\S]*runSelectedTokenAction/);
assert.match(js, /async function rollSelectedSkill\(actor[\s\S]*runSelectedTokenAction/);
assert.match(js, /async function rollSelectedTool\(actor[\s\S]*runSelectedTokenAction/);
assert.match(js, /async function rollInitiative\(actor, token, _event = null, captured = null\)[\s\S]*D20Roll\.build\([\s\S]*window: \{ subtitle:[\s\S]*combat\.rollInitiative\(\[combatant\.id\]/);
assert.match(js, /function ensureInitiativeCombatantContext\(target\)[\s\S]*createEmbeddedDocuments\("Combatant"[\s\S]*actorId: actor\.id[\s\S]*name: String\(actor\.name/);
}

// ---- multi-focus-regression.cjs ----
{
const root = path.resolve(__dirname, '..');
const source = loadRuntimeSource(root);
const css = fs.readFileSync(path.join(root, 'styles/hud.css'), 'utf8');

assert.match(source, /multiFocusTokenId: null/);
assert.match(source, /function activeMultiFocusToken\(/);
assert.match(source, /function selectMultiPortraitToken[\s\S]*uiState\.multiFocusTokenId = target\.id/);
const selectBlock = source.slice(source.indexOf('function selectMultiPortraitToken'), source.indexOf('function clearPortraitSceneSelectionContext'));
assert.doesNotMatch(selectBlock, /releaseOthers|releaseAll|\.control\(/, 'portrait focus must not change Foundry token selection');
assert.match(source, /const hasMultiContext = groupTokenMode \|\| multiTokens\.length > 1/);
assert.match(source, /const groupSoloMode = hasMultiContext && Boolean\(activeFocusedToken\?\.actor\)/);
assert.match(source, /const fullMultiMode = hasMultiContext && !groupSoloMode/);
assert.match(source, /dio-hud-portrait-panel\$\{fullMultiMode \? " is-multi" : ""\}\$\{groupSoloMode \? " is-group-solo" : ""\}/);
assert.match(source, /renderMultiPortraitSurface\(multiTokens, \{ selectedTokenId: uiState\.multiFocusTokenId, groupTokenMode \}\)/);
assert.match(source, /fullMultiMode \? "" : renderActions/);
assert.match(source, /fullMultiMode \? "" : renderSpells/);
assert.match(source, /fullMultiMode \? "" : renderItems/);
assert.match(source, /data-command="exit-multi-focus"/);
assert.match(source, /dio-hud-multi-return-arrow/);
assert.match(source, /fa-users/);
assert.match(source, /activeHudGroupEntries\(\)\.length > 1 && !uiState\.multiFocusTokenId/);
assert.match(source, /const hpTempBadgeDiameter = hpTempVisualWidth \* 0\.9/);
assert.match(css, /\.dio-hud-resource-value-temp-hp::before \{[\s\S]*background: #556DA5;/);
assert.match(source, /const currentResourceDistance = Math\.max\(0, Number\(bottomBacking\.outerRadius\) \|\| 0\) \* 0\.60/);
assert.match(source, /const hpValueColor = "#FFFFFF"/);
assert.match(source, /const spValueColor = "#FFFFFF"/);
assert.match(css, /\.dio-hud-resource-value-temp-hp \{[\s\S]*color: #FFFFFF;/);
assert.match(css, /\.dio-hud-multi-portrait-hit\.is-selected/);

// Focused status operations must bypass both native multi-selection TokenHUD action
// and Custom D&D's create/delete ActiveEffect propagation hook.
assert.match(source, /function focusedStatusTarget\(actor = uiState\.actor\)[\s\S]*activeHudGroupEntries\(\)[\s\S]*activeMultiFocusToken\(entries\)/);
assert.match(source, /CUSTOM_DND5E_SELECTED_STATUS_SETTING = "toggle-status-effect-on-selected-tokens"/);
assert.match(source, /function customDnd5eSelectedStatusPropagationEnabled\(\)/);
assert.match(source, /function createFocusedConfiguredStatus\(actor, statusId, target = \{ actor \}\)[\s\S]*flags\.\$\{CUSTOM_DND5E_ID\}\.ignore[\s\S]*ActiveEffect\.create/);
assert.match(source, /function deleteFocusedConfiguredStatus\(actor, statusId, target = \{ actor \}\)[\s\S]*setFlag\(CUSTOM_DND5E_ID, "ignore", true\)[\s\S]*deleteEmbeddedDocuments\("ActiveEffect"/);
const focusedActionBlock = source.slice(source.indexOf('async function runManualActorGroupStatusAction'), source.indexOf('async function runConfiguredStatusAction'));
assert.doesNotMatch(focusedActionBlock, /toggleStatusEffect\(/, 'focused status branch must not trigger Custom D&D propagation through Actor.toggleStatusEffect');
assert.match(source, /function runConfiguredStatusAction\(actor, statusId, active, targets = uniqueStatusTargets\(actor\)\)[\s\S]*if \(focusedStatusTarget\(actor\)\) return runFocusedActorStatusAction[\s\S]*manualActorGroupActive\(\) \|\| groupTokenModeActive\(\)[\s\S]*runManualActorGroupStatusAction[\s\S]*nativeStatusSelectionMatches\(targets\)[\s\S]*return runStandardTokenHudStatusAction/);
assert.match(source, /setSelectedStatus\(actor, statusId, active\)[\s\S]*runConfiguredStatusAction\(actor, String\(statusId\), Boolean\(active\)\)/);
assert.match(source, /setSelectedStatusWithDuration\(actor, statusId, value, unit\)[\s\S]*runConfiguredStatusAction\(actor, String\(statusId\), true, targets\)/);


// Picker-created multi groups must work without controlling or requiring Tokens
// on the current Canvas. Actor participants may opportunistically carry a live
// current-Scene Token, but the group itself is Actor-backed.
assert.match(source, /manualGroupActorIds: \[\]/);
assert.match(source, /function manualActorGroupEntries\(\)[\s\S]*_dioManualGroup: true[\s\S]*_dioToken: token \?\? null/);
assert.match(source, /function activeHudGroupEntries\(\)[\s\S]*if \(uiState\.manualGroupActorIds\?\.length\) return manualActorGroupEntries\(\)[\s\S]*controlledActorTokens\(\)/);
assert.match(source, /async function activateActorPickerGroup\(actorIds\)[\s\S]*uiState\.manualGroupActorIds = actors\.map\(actor => String\(actor\.id\)\)/);
const pickerGroupBlock = source.slice(source.indexOf('async function activateActorPickerGroup'), source.indexOf('async function commitPlayerActorPickerShiftSelection'));
assert.doesNotMatch(pickerGroupBlock, /releaseAll|\.control\(|GroupRequiresTokens|unavailable/, 'picker-created Actor groups must not require or alter current Canvas token selection');
// Target routing is covered by the real click/selection behavior suite.
assert.match(source, /function selectedTokenTargets[\s\S]*activeHudGroupEntries\(\)[\s\S]*hudGroupEntryToken\(focused\)/);
assert.match(source, /function selectMultiPortraitToken[\s\S]*hudGroupEntryById\(tokenId\)[\s\S]*hudGroupEntryToken\(target\)/);
assert.match(source, /function resolveCurrentActor\(\)[\s\S]*manualActorGroupEntries\(\)[\s\S]*hudGroupEntryToken\(entry\)/);
assert.match(source, /async function runManualActorGroupStatusAction[\s\S]*createFocusedConfiguredStatus[\s\S]*deleteFocusedConfiguredStatus/);
}

// ---- multi-portrait-focus-regression.cjs ----
{

const css = fs.readFileSync("styles/hud.css", "utf8");
const js = loadRuntimeSource(process.cwd());

assert.match(js, /dio-hud-multi-portrait-hit[\s\S]*?tabindex="0"/);
assert.match(css, /\.dio-hud-multi-portrait-hit \{[\s\S]*?outline: none !important;[\s\S]*?box-shadow: none !important;/);
assert.match(css, /\.dio-hud-multi-portrait-hit:focus,[\s\S]*?\.dio-hud-multi-portrait-hit:active \{[\s\S]*?outline: none !important;/);
assert.match(css, /\.dio-hud-multi-portrait-hit:hover,[\s\S]*?\.dio-hud-multi-portrait-hit:focus-visible \{/);
}

// ---- multi-portrait-name-tooltip-regression.cjs ----
{

const js = loadRuntimeSource(process.cwd());

assert.match(js, /function multiPortraitEntryName\(entry\)/);
assert.match(js, /token\?\.document\?\.name \?\? token\?\.name/);
assert.match(js, /data-hover-label="\$\{escapeHTML\(sourceName\)\}" data-tooltip-placement="above"/);
assert.match(js, /data-hover-label="\$\{escapeHTML\(entryName\)\}" data-tooltip-placement="above"/);
assert.match(js, /data-hover-label="\$\{escapeHTML\(tokenName\)\}" data-tooltip-placement="above"/);
assert.match(js, /const placement = String\(anchor\.dataset\?\.tooltipPlacement \?\? ""\);/);
assert.match(js, /if \(placement === "above"\)/);
assert.doesNotMatch(js, /button\.dio-hud-control-tooltip\[data-hover-label\]/);
assert.match(js, /event\.target\.closest\?\.\("\.dio-hud-control-tooltip\[data-hover-label\]"\)/);
}

// ---- multi-sector-layout-regression.cjs ----
{
const root = path.resolve(__dirname, '..');
const js = loadRuntimeSource(root ?? process.cwd());
const css = fs.readFileSync(path.join(root, 'styles/hud.css'), 'utf8');

assert.match(js, /function multiCommandSectorValuePath\(geometry, axisDistance = 0\)/);
assert.match(js, /function multiCommandSectorColor\(pctRatio\)[\s\S]*?#F41A1A/);
assert.match(js, /if \(ratio >= 1\) return "rgba\(244, 26, 26, 0\)"/);
assert.match(js, /const clampedRatio = Math\.max\(0\.25, ratio\)/);
assert.match(js, /const alpha = 0\.30 \+ \(0\.50 \* progress\)/);
assert.match(js, /const rawFillDistance = geometry\.edgeDistance \* pctRatio/);
assert.match(js, /const labelDistance = Math\.min\(geometry\.edgeDistance, Math\.max\(labelDistanceFloor, rawFillDistance\)\)/);
assert.match(js, /const fillPath = multiCommandSectorValuePath\(geometry, labelDistance\)/);
assert.match(js, /const projection = \(ray\.x \* geometry\.direction\.x\) \+ \(ray\.y \* geometry\.direction\.y\)/);
assert.match(js, /multiHexClipId[\s\S]*?<clipPath id="\$\{multiHexClipId\}"><polygon points="\$\{multiPortraitPolygonPoints\(MULTI_PORTRAIT_HEX\)\}"/);
assert.match(js, /function multiCommandResourceUnitMarkup\(data, geometry, index, total, settings, defs, multiHexClipId\)/);
assert.match(js, /<g clip-path="url\(#\$\{multiHexClipId\}\)">[\s\S]*?<g clip-path="url\(#\$\{sectorClipId\}\)">[\s\S]*?dio-hud-multi-resource-fill[\s\S]*?\$\{axisMarkup\}[\s\S]*?<\/g>[\s\S]*?<\/g>[\s\S]*?\$\{hpRingMarkup\}/);
assert.doesNotMatch(js, /<svg class="dio-hud-multi-command-segments"[^>]*>[\s\S]*?<g clip-path="url\(#\$\{multiHexClipId\}\)">\$\{resourceMarkup\}<\/g><\/svg>/);
assert.match(js, /hpScaleMaskId = `dio-hud-multi-resource-hp-cutout-/);
assert.match(js, /<circle cx="\$\{formatSvgNumber\(hpPoint\.x\)\}" cy="\$\{formatSvgNumber\(hpPoint\.y\)\}" r="\$\{formatSvgNumber\(hpScaleCutoutRadius\)\}" fill="black"><\/circle>/);
assert.match(js, /class="dio-hud-multi-resource-fill" d="\$\{fillPath\}" mask="url\(#\$\{hpScaleMaskId\}\)"/);
assert.match(js, /multiCommandShieldTooltipMarkup\(data, geometry, settings, hpPoint, index\)/);
assert.match(js, /hpRingMidRadius = \(hpOuterRadius \+ hpInnerRadius\) \/ 2/);
assert.match(js, /tempPoint = \{[\s\S]*?hpPoint\.x \+ \(geometry\.direction\.x \* hpRingMidRadius\)/);
assert.match(css, /\.dio-hud-multi-resource-temp-backdrop \{[\s\S]*?fill: #556DA5;[\s\S]*?fill-opacity: 1;/);
assert.match(css, /\.dio-hud-multi-resource-temp-value \{[\s\S]*?fill: #FFFFFF;/);
assert.match(css, /\.dio-hud-multi-resource-hp-ring-outer \{[\s\S]*?stroke-width: \.9px;/);
assert.match(css, /\.dio-hud-multi-resource-hp-ring-inner \{[\s\S]*?stroke-width: 1\.8px;/);

assert.match(js, /hpOuterRadius = \(Math\.max\(hpFontSize \* 0\.72, \(hpTextWidth \* 0\.34\)\) \+ 1\.5\) \* 1\.5/);
assert.match(js, /data-multi-token-index="\$\{index\}"/);
assert.ok(js.includes('multiPortraitHit = event.target.closest?.(".dio-hud-multi-portrait-hit[data-multi-token-index]")'));
assert.match(css, /\.dio-hud-multi-resource-unit\s*\{[\s\S]*?pointer-events:\s*none/);
assert.match(css, /\.dio-hud-multi-resource-hit\s*\{[\s\S]*?pointer-events:\s*none/);
assert.match(css, /\.dio-hud-multi-resource-ac-tooltip\.is-visible\s*\{[\s\S]*?opacity:\s*1/);

assert.match(css, /\.dio-hud-resource-fill-multi-hp \{ fill: #b53a2f; \}/);
assert.match(css, /\.dio-hud-resource-fill-multi-sp \{ fill: #397bc1; \}/);

assert.match(js, /renderSymmetricCornerConeFronts\(null, null, false, settings, \[2, 3, 4\], "dio-hud-multi-lower-cones"\)/);
assert.match(css, /\.dio-hud-multi-lower-cones \.dio-hud-bottom-cone-fill/);
}

console.log('PASS: group-multitoken-regression.cjs');
