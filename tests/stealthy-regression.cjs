'use strict';

// Consolidated regression suite: stealthy-regression.cjs
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { loadRuntimeSource } = require('./load-runtime-source.cjs');

// ---- stealthy-final-roll-bank-regression.cjs ----
{

const js = loadRuntimeSource();

assert.match(js, /const rolls = await rollSkill\(actor, spec\.skill, event\);\s*await syncTokenHudStealthyAfterSkillRoll\(app, spec, rolls\);/);
assert.match(js, /function tokenHudStealthyExpectedRollValue\(actor, spec, roll\)/);
assert.match(js, /ignorePassiveFloor/);
assert.match(js, /async function tokenHudStealthyPerceptionBankValue\(actor, spec, roll\)/);
assert.match(js, /perceptionDisadvantage/);
assert.match(js, /actor\?\.flags\?\.\["midi-qol"\]\?\.disadvantage\?\.skill/);
assert.match(js, /if \(!tokenHudStealthyBankingEnabled\(runtime, spec\)\)/);
assert.match(js, /message\?\.system\?\.skill/);
assert.match(js, /source\?\.system\?\.skill/);
assert.match(js, /Failed to recover Stealthy .* bank from skill ChatMessage/);
assert.match(js, /if \(!result\.banked\) \{\s*try \{ await clearTokenHudStealthyRollPrivacy/);
assert.match(js, /const liveToken = tokenHudCanonicalToken\(token\)/);
assert.match(js, /const existing = tokenHudStealthyActiveBankState\(runtime, liveToken, spec\);\s*if \(existing && Number\(existing\.value\) === expected\)/);
assert.match(js, /const verifiedToken = tokenHudCanonicalToken\(liveToken\)/);
assert.doesNotMatch(js, /active-but-masked state/);
}

// ---- stealthy-open-hud-sync-regression.cjs ----
{

const js = loadRuntimeSource();

assert.match(js, /function syncRenderedCoreTokenHudStealthyState\(\)/);
assert.match(js, /ensureTokenHudStealthyCompatibility\(root, hud\)/);
assert.match(js, /syncRenderedCoreTokenHudStealthyState\(\);\s*return Boolean\(result\.banked\)/);
assert.match(js, /Hooks\.on\("updateToken"[\s\S]*?hudTokenId[\s\S]*?syncRenderedCoreTokenHudStealthyState\(\)/);
assert.match(js, /Hooks\.on\("updateActor"[\s\S]*?hudActorId[\s\S]*?syncRenderedCoreTokenHudStealthyState\(\)/);
assert.match(js, /Hooks\.on\("createActiveEffect"[\s\S]*?syncRenderedCoreTokenHudStealthyState\(\)/);
assert.match(js, /Hooks\.on\("updateActiveEffect"[\s\S]*?syncRenderedCoreTokenHudStealthyState\(\)/);
assert.match(js, /Hooks\.on\("deleteActiveEffect"[\s\S]*?syncRenderedCoreTokenHudStealthyState\(\)/);
assert.match(js, /function tokenHudCanonicalToken\(token\)/);
assert.match(js, /function tokenHudStealthyFieldState\(app, spec\) \{[\s\S]*?const token = tokenHudCanonicalToken\(app\?\.object\)/);
assert.match(js, /async function syncTokenHudStealthyAfterSkillRoll\(app, spec, rolls\) \{[\s\S]*?const token = tokenHudCanonicalToken\(app\?\.object\)/);
assert.match(js, /canvas\?\.tokens\?\.get\?\.\(id\) \?\? canvas\?\.scene\?\.tokens\?\.get\?\.\(id\)/);
}

// ---- stealthy-privacy-permissions-regression.cjs ----
{

const js = loadRuntimeSource();
const css = fs.readFileSync("styles/hud.css", "utf8");
const ru = JSON.parse(fs.readFileSync("lang/ru.json", "utf8"));

assert.match(js, /TOKEN_HUD_STEALTHY_PRIVACY_FLAG = "stealthyRollPrivacy"/);
assert.match(js, /function midiQolForcesBlindSkill\(skill\)/);
assert.match(js, /settings\.rollSkillsBlind/);
assert.match(js, /message\.messageMode, source\?\.messageMode/);
assert.match(js, /Hooks\.on\("createChatMessage", message =>/);
assert.match(js, /captureTokenHudStealthyPrivacyFromMessage\(message\)/);
assert.match(js, /midiQolForcesBlindSkill\(skill\)[\s\S]*?tokenHudGmVisibilityMetadata/);
assert.match(js, /function canResetTokenHudStealthy\(app\)/);
assert.match(js, /!runtime \|\| !token \|\| !actor \|\| !canResetTokenHudStealthy\(app\)/);
assert.match(js, /moduleSetting\("allowPlayerStealthPerceptionEdit", false\)/);
assert.match(js, /scope: "world",[\s\S]*?allowPlayerStealthPerceptionEdit/);
assert.match(js, /input\.disabled = false;/);
assert.match(js, /message\?\.system\?\.skill/);
assert.match(js, /bankMethod: "bankPerception"/);
assert.match(js, /bankMethod: "bankStealth"/);
assert.match(js, /async function bankTokenHudStealthyRoll\(/);
assert.match(js, /await bank\.call\(runtime\.api, liveToken, bankValue\)/);
assert.match(js, /Privacy metadata never creates an active value by itself/);
assert.doesNotMatch(js, /rollOnly: true/);
assert.match(css, /\.dio-token-hud-stealthy-field\.is-masked[\s\S]*?color: transparent/);
assert.match(css, /\.dio-token-hud-stealthy-value-mask[\s\S]*?width: 100% !important;[\s\S]*?overflow: hidden !important;/);
assert.equal(ru.DIOHUD.Settings.AllowPlayerStealthPerceptionEdit.Name, "Разрешить игрокам редактировать скрытность и восприятие");
assert.doesNotMatch(ru.DIOHUD.Settings.AllowPlayerStealthPerceptionEdit.Hint, /включая сброс значения ПКМ/);
assert.match(ru.DIOHUD.Settings.AllowPlayerStealthPerceptionEdit.Hint, /ПКМ-сброс.*независимо/);
}

// ---- stealthy-rmb-reset-regression.cjs ----
{
const js = loadRuntimeSource();
assert.match(js, /async function clearTokenHudStealthyBank\(runtime, token, actor, spec\)/);
assert.match(js, /flag\?\.effect/);
assert.match(js, /deleteEmbeddedDocuments\("ActiveEffect", \[effectId\]\)/);
assert.match(js, /update\[`flags\.stealthy\.-=\$\{key\}`\] = null/);
assert.match(js, /updateEmbeddedDocuments\("Token", \[update\]\)/);
assert.match(js, /async function resetTokenHudStealthyToPassive\(app, spec\)/);
assert.match(js, /await clearTokenHudStealthyBank\(runtime, token, actor, spec\)/);
assert.doesNotMatch(js, /await clear\.call\(runtime\.engine, token\)/);
assert.match(js, /button\.addEventListener\("contextmenu", onContextMenu\)/);
assert.match(js, /resetTokenHudStealthyToPassive\(app, spec\)/);
assert.match(js, /syncRenderedCoreTokenHudStealthyState\(\)/);
const resetSection = js.slice(js.indexOf("async function resetTokenHudStealthyToPassive"), js.indexOf("function createTokenHudStealthyRollButton"));
assert.doesNotMatch(resetSection, /rerenderCoreTokenHud\(\)/);
assert.match(js, /removeEventListener\("contextmenu", rollContextMenu\)/);
}

// ---- stealthy-stable-ring-order-regression.cjs ----
{

const js = loadRuntimeSource();

assert.match(js, /function stabilizeCoreTokenHudStealthyOrder\(items\)/);
assert.match(js, /const semanticOrder = new Map\(\[\["perception", 0\], \["stealth", 1\]\]\)/);
assert.match(js, /dioTokenHudStealthyKind/);
assert.match(js, /controls\.sort\(\(a, b\) =>/);
assert.match(js, /slots\.forEach\(\(slot, index\) => \{ ordered\[slot\] = controls\[index\]; \}\)/);
assert.match(js, /const extras = stabilizeCoreTokenHudStealthyOrder\(items\.filter\(item => !reservedItems\.has\(item\)\)\)/);

// The wrapper creators must continue to stamp semantic identity on both native
// and fallback controls so replacements can inherit the same radial slot order.
const kindAssignments = js.match(/wrapper\.dataset\.dioTokenHudStealthyKind = spec\.kind;/g) ?? [];
assert.ok(kindAssignments.length >= 2, "both native and fallback Stealthy wrappers need semantic kind markers");
}

console.log('PASS: stealthy-regression.cjs');
