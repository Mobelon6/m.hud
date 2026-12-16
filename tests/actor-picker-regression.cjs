'use strict';

// Consolidated regression suite: actor-picker-regression.cjs
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { loadRuntimeSource } = require('./load-runtime-source.cjs');

// ---- actor-picker-blacklist-regression.cjs ----
{
const root = path.resolve(__dirname, '..');
const js = loadRuntimeSource(root ?? process.cwd());
const ru = JSON.parse(fs.readFileSync(path.join(root, 'lang/ru.json'), 'utf8'));
const en = JSON.parse(fs.readFileSync(path.join(root, 'lang/en.json'), 'utf8'));
const css = fs.readFileSync(path.join(root, 'styles/hud.css'), 'utf8');

assert.match(js, /function actorPickerBlacklistNames\(\)[\s\S]*?\["Group Map"\]/);
assert.match(js, /const actorName = String\(actor\.name \?\? ""\)\.trim\(\);[\s\S]*?actorPickerBlacklistNames\(\)\.includes\(actorName\)/);
assert.match(js, /game\.settings\.register\(MODULE_ID, "actorPickerBlacklist"[\s\S]*?default: \["Group Map"\]/);
assert.match(js, /game\.settings\.registerMenu\(MODULE_ID, "mainHudMenu"[\s\S]*?getMainHudSettingsConfigClass\(\)/);
assert.match(js, /raw\.split\(\/\\r\?\\n\/\)[\s\S]*?game\.settings\.set\(MODULE_ID, "actorPickerBlacklist", names\)/);
assert.match(js, /function togglePlayerActorPickerSelection\(tile, actorId\)[\s\S]*?selectedActorIds\.has\(id\)[\s\S]*?selectedActorIds\.add\(id\)[\s\S]*?selectedActorIds\.delete\(id\)/);
assert.match(js, /overlay\.classList\.add\("is-shift-selecting"\)/);
assert.match(js, /if \(event\.shiftKey \|\| playerActorPickerState\.shiftSelecting\) \{[\s\S]*?overlay\.classList\.add\("is-shift-selecting"\)[\s\S]*?togglePlayerActorPickerSelection\(tile, actor\.id\);[\s\S]*?return;/);
assert.match(css, /#dio-hud-player-actor-picker:not\(\.is-shift-selecting\) \.dio-hud-player-actor-tile:hover/);
assert.match(css, /#dio-hud-player-actor-picker \.dio-hud-player-actor-tile\.is-selected/);
assert.equal(ru.DIOHUD.Settings.ActorPickerBlacklist.Label, 'Blacklist');
assert.equal(en.DIOHUD.Settings.ActorPickerBlacklist.Label, 'Blacklist');
}

// ---- picker-geometry-regression.cjs ----
{
const root = path.resolve(__dirname, '..');
const js = loadRuntimeSource(root ?? process.cwd());
const css = fs.readFileSync(path.join(root, 'styles/hud.css'), 'utf8');

assert.match(js, /actor\.system\?\.isGroup === true/);
assert.match(js, /type === "group" \|\| type === "encounter"/);
assert.match(js, /playerActorPickerCandidates[\s\S]*?\.filter\(actorPickerEligible\)/);
assert.match(js, /activateActorPickerGroup[\s\S]*?\.filter\(actor => actorPickerEligible\(actor\) && \(game\.user\?\.isGM \|\| actor\.isOwner\)\)/);
assert.match(js, /const tileSize = 48;/);
assert.match(js, /const visualHexWidth = tileSize \* \(Math\.sqrt\(3\) \/ 2\);/);
assert.match(js, /const rowStep = \(tileSize \* 0\.75\) \+ gap;/);
assert.match(css, /\.dio-hud-player-actor-tile-wrap \{[^}]*width: 48px;[^}]*height: 48px;[^}]*pointer-events: none;/);
assert.match(css, /\.dio-hud-player-actor-tile \{[^}]*pointer-events: auto;/);
assert.match(css, /\.dio-hud-player-actor-tile \{[\s\S]*?width: 48px;[\s\S]*?height: 48px;/);
assert.match(css, /background: #6D4B27 !important;/);
assert.match(css, /inset: 3px;[\s\S]*?background: #B8B8B7;/);
assert.match(css, /\.dio-hud-close-button \{[\s\S]*?left: 22px;[\s\S]*?top: 90px;/);
assert.match(css, /\.dio-hud-player-actor-tile-wrap:hover,[\s\S]*?z-index: 1000;/);
}

// ---- portrait-scene-selection-regression.cjs ----
{

const js = loadRuntimeSource(process.cwd());
const css = fs.readFileSync("styles/hud.css", "utf8");

assert.match(js, /portraitSceneSelectionContext: null/);
assert.match(js, /portraitShiftSelecting: false/);
assert.match(js, /function togglePortraitSceneTokenSelection\(entryId = null, actor = uiState\.actor\)/);
assert.match(js, /token\.control\?\.\(\{ releaseOthers: false, pan: false, renderSidebar: true \}\)/);
assert.match(js, /token\.release\?\.\(\{ renderSidebar: true \}\)/);
assert.match(js, /await canvas\.animatePan\(\{ x: center\.x, y: center\.y, duration: 180 \}\)/);
assert.match(js, /function fitPortraitSelectedSceneTokens\(\)/);
assert.match(js, /const x = centers\.reduce/);
assert.match(js, /const scale = Math\.max\(0\.15, Math\.min\(2,/);
assert.match(js, /document\.addEventListener\("keyup", onPortraitSceneSelectionKeyUp, true\)/);
assert.match(js, /if \(event\.shiftKey\) \{[\s\S]{0,180}togglePortraitSceneTokenSelection\(tokenId\)/);
assert.match(js, /soloPortrait && event\.shiftKey/);
assert.match(js, /sourceSceneSelected = Boolean\(hudGroupEntryToken\(source\)\?\.controlled\)/);
assert.match(js, /sceneSelected = Boolean\(hudGroupEntryToken\(entry\)\?\.controlled\)/);
assert.match(js, /sceneSelected = Boolean\(token\.controlled\)/);
assert.match(css, /\.dio-hud-multi-portrait-hit\.is-scene-selected/);
}

console.log('PASS: actor-picker-regression.cjs');
