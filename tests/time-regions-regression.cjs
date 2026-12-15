'use strict';

// Consolidated regression suite: time-regions-regression.cjs
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { loadRuntimeSource } = require('./load-runtime-source.cjs');

// ---- effect-timer-boundary-regression.cjs ----
{
const root = path.resolve(__dirname, '..');
const js = loadRuntimeSource(root);
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'module.json'), 'utf8'));
const ru = JSON.parse(fs.readFileSync(path.join(root, 'lang', 'ru.json'), 'utf8'));

assert.match(js, /const EFFECT_TIMER_MAX_UNIT_SETTING = "effectTimerMaxUnit"/);
assert.match(js, /const EFFECT_TIMER_MAX_UNIT_CHOICES = Object\.freeze\(\["seconds", "rounds", "minutes", "hours", "days", "months", "years"\]\)/);
assert.match(js, /rounds: Object\.freeze\(\{ seconds: 6, label: "DIOHUD\.Status\.Duration\.Rounds", rank: 1, selectable: false \}\)/);
assert.match(js, /turns: Object\.freeze\(\{ seconds: 6, label: "DIOHUD\.Status\.Duration\.Turns", rank: 1 \}\)/);
assert.match(js, /function effectTimerUnitWithinBoundary\(unit, maximum = normalizedEffectTimerMaxUnit\(\)\)[\s\S]*?rank <= maxRank/);
assert.match(js, /function syncEffectTimerRegistryMembership\(effect\)[\s\S]*?registry\.add\(effect\)[\s\S]*?registry\.delete\(effect\)/);
assert.match(js, /function reconcileEffectTimerRegistry\(\)[\s\S]*?loadedActiveEffectsForTimerRegistry\(\)[\s\S]*?syncEffectTimerRegistryMembership\(effect\)/);
assert.match(js, /game\.settings\.register\(MODULE_ID, EFFECT_TIMER_MAX_UNIT_SETTING,[\s\S]*?default: "years"[\s\S]*?reconcileEffectTimerRegistry\(\)/);
assert.match(js, /getLifecycleSettingsConfigClass[\s\S]*?subsystemSettingsSelectMarkup\(EFFECT_TIMER_MAX_UNIT_SETTING/);
assert.match(js, /Object\.entries\(EFFECT_TIMER_UNITS\)\.filter\(\(\[, data\]\) => data\.selectable !== false\)/);
assert.match(js, /Hooks\.once\("ready", async \(\) => \{[\s\S]*?reconcileEffectTimerRegistry\(\)/);
assert.match(js, /Hooks\.on\("createActiveEffect", effect => \{\s*syncEffectTimerRegistryMembership\(effect\)/);
assert.match(js, /Hooks\.on\("updateActiveEffect", \(effect, changes = \{\}, operation = \{\}, userId\) => \{\s*syncEffectTimerRegistryMembership\(effect\)/);
assert.equal(ru.DIOHUD.Status.Duration.Rounds, 'раунд');
assert.match(ru.DIOHUD.Settings.EffectTimerMaxUnit.Hint, /все меньшие/);
}

// ---- region-lifecycle-regression.cjs ----
{

const root = path.resolve(__dirname, '..');
const main = loadRuntimeSource(root);
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'module.json'), 'utf8'));
const ru = JSON.parse(fs.readFileSync(path.join(root, 'lang', 'ru.json'), 'utf8'));


// Target portraits are session-stable and no longer alternate actor/token images when targeting changes.
assert.match(main, /cachedTargetPresentation: new Map\(\)/);
assert.match(main, /function hudTargetContextPresentation\(token\)/);
assert.match(main, /hudTargetConfirmationState\.cachedTargetPresentation\.get\(id\)/);
assert.match(main, /hudTargetConfirmationState\.cachedTargetPresentation\.set\(id, presentation\)/);
assert.match(main, /const selected = hudTargetSelectedTokens\(\)\.filter\(token => hudTargetTokenById\(hudTargetTokenId\(token\)\) === token\);[\s\S]*?cacheHudTargetConfirmationPresentations\(selected\)/);

// Both world settings are hidden from the flat list and exposed through the lifecycle submenu.
assert.match(main, /const INSTANT_REGION_CLEANUP_SETTING = "deleteInstantRegionsAfterDamage"/);
assert.match(main, /const TIMED_REGION_CLEANUP_SETTING = "deleteRegionsOnSpellExpiry"/);
assert.match(main, /game\.settings\.register\(MODULE_ID, INSTANT_REGION_CLEANUP_SETTING,[\s\S]*?config: false/);
assert.match(main, /game\.settings\.register\(MODULE_ID, TIMED_REGION_CLEANUP_SETTING,[\s\S]*?config: false/);
assert.match(main, /game\.settings\.registerMenu\(MODULE_ID, "lifecycleMenu"/);
assert.strictEqual(ru.DIOHUD.Settings.DeleteInstantRegionsAfterDamage.Name, 'Удалять регионы с мгновенным действием после броска урона');
assert.strictEqual(ru.DIOHUD.Settings.DeleteRegionsOnSpellExpiry.Name, 'Удалять регионы по истечению действия заклинания');

// Instant areas are queued from postUseActivity and deleted by the post-damage hook for the same activity.
assert.match(main, /function handleActivityAreaLifecycle\(activity, usageConfig, results\)/);
assert.match(main, /activityHasInstantDuration\(activity\)/);
assert.match(main, /queueInstantAreaDocuments\(activity, usageConfig, results, documents\)/);
assert.match(main, /Hooks\.on\("dnd5e\.postUseActivity", \(activity, usageConfig, results\) => \{[\s\S]*?handleActivityAreaLifecycle\(activity, usageConfig, results\)/);
assert.match(main, /Hooks\.on\("dnd5e\.rollDamage", \(rolls, data = \{\}\) =>/);
assert.match(main, /cleanupInstantDamageRolls\(rolls, data\.subject\)/);
assert.match(main, /Hooks\.on\("dnd5e\.postDamageRollConfiguration"/);
assert.match(main, /cleanupInstantWorkflow\(workflow\)/);

// A fallback is explicit and local; the independent lifecycle suite verifies
// that existing native controllers and deferred concentration are preferred.
assert.match(main, /async function createActivityMaintenanceEffect\(activity, documents = \[\], runId = ""\)/);
assert.match(main, /showIcon: 1/);
assert.match(main, /duration: \{ \.\.\.duration, expired: false, expiry: null \}/);
assert.match(main, /areaLifecycle\.postUse\(activity, usageConfig, results\)/);
assert.match(main, /Hooks\.on\("dnd5e\.endConcentration"/);

}

// ---- calendar-realtime-sync-regression.cjs ----
{
const root = path.resolve(__dirname, '..');
const js = loadRuntimeSource(root ?? process.cwd());
const clock = fs.readFileSync(path.join(root, 'scripts/time/calendar-sync.js'), 'utf8');
const ru = JSON.parse(fs.readFileSync(path.join(root, 'lang/ru.json'), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'module.json'), 'utf8'));

assert.match(js, /const CALENDAR_REALTIME_SYNC_SETTING = "syncCalendarWithRealTime"/);
assert.match(js, /game\.settings\.registerMenu\(MODULE_ID, "lifecycleMenu"/);
assert.match(js, /game\.settings\.register\(MODULE_ID, CALENDAR_REALTIME_SYNC_SETTING,[\s\S]*?scope: "world"[\s\S]*?config: false[\s\S]*?type: Boolean[\s\S]*?default: false/);
assert.equal(ru.DIOHUD.Settings.CalendarRealTimeSync.Name, 'Синхронизировать часы календаря с реальным временем');
assert.match(ru.DIOHUD.Settings.CalendarRealTimeSync.Hint, /Если выключено/);
assert.match(ru.DIOHUD.Settings.CalendarRealTimeSync.Hint, /1 раунд = 6 секунд/);

assert.match(fs.readFileSync(path.join(root, 'scripts/main.js'), 'utf8'),
  /import \{ createCalendarSync \} from "\.\/time\/calendar-sync\.js";/);
assert.match(js, /const calendarSync = createCalendarSync\(\{/);
assert.match(clock, /function nowMs\(\)[\s\S]*?game\?\.time\?\.serverTime[\s\S]*?Date\.now\(\)/,
  'Use Foundry synchronized server time, with Date.now only as a fallback.');
assert.match(clock, /function canRun\(\)[\s\S]*?game\?\.paused[\s\S]*?game\?\.combats[\s\S]*?combat\.started/);
assert.match(clock, /game\.users\?\.activeGM\?\.id === current\.id/);
assert.match(clock, /Math\.floor\(remainder\)/);
assert.match(clock, /game\.time\.advance\(wholeSeconds, \{ \[option\]: true \}\)/,
  'Only the calendar synchronizer should advance world time from elapsed real seconds.');
assert.match(js, /Hooks\.on\("pauseGame", paused => \{[\s\S]*?calendarSync\.resetAnchor\(\)[\s\S]*?combatCarousel\?\.syncPause\?\.\(Boolean\(paused\)\)/);
assert.match(js, /Hooks\.on\("updateCombat", \(combat, changes = \{\}\) => \{[\s\S]*?calendarSync\.resetAnchor\(\)/);
assert.match(js, /Hooks\.on\("updateWorldTime", \(_worldTime, _delta, options = \{\}\) => \{[\s\S]*?!options\?\.\[CALENDAR_REALTIME_SYNC_OPTION\][\s\S]*?calendarSync\.resetAnchor\(\)/);
assert.doesNotMatch(js, /Hooks\.on\("updateCombat"[\s\S]{0,500}game\.time\.advance/,
  'Combat time must remain owned by Foundry/D&D5e rather than being advanced again by this module.');
assert.match(js, /calendarSync\.start\(\)/);
assert.match(js, /onChange: calendarSync\.onSettingChanged/);
}

// ---- world-time-no-full-hud-rerender-regression.cjs ----
{
const root = path.resolve(__dirname, '..');
const js = loadRuntimeSource(root ?? process.cwd());
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'module.json'), 'utf8'));


const hookStart = js.indexOf('Hooks.on("updateWorldTime"');
const hookEnd = js.indexOf('Hooks.on("pauseGame"', hookStart);
assert.ok(hookStart >= 0 && hookEnd > hookStart, 'updateWorldTime hook must exist');
const hook = js.slice(hookStart, hookEnd);

assert.doesNotMatch(hook, /scheduleRender\s*\(/,
  'A calendar tick must not trigger a full combat-HUD render.');
assert.match(hook, /refreshVisibleEffectDurationTooltip\s*\(\)/,
  'Visible effect countdown text should still update in place.');
assert.match(js, /Hooks\.on\("createActiveEffect"[\s\S]*?scheduleRender\s*\(/,
  'Structural effect creation must still render the HUD.');
assert.match(js, /Hooks\.on\("deleteActiveEffect"[\s\S]*?scheduleRender\s*\(/,
  'Structural effect deletion must still render the HUD.');
}

console.log('PASS: time-regions-regression.cjs');
