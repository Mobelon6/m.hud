'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'scripts/time/calendar-sync.js'), 'utf8')
  .replace(/^export /m, '');
const main = fs.readFileSync(path.join(__dirname, '..', 'scripts/main.js'), 'utf8');
const advances = [];
let settingEnabled = false;
let interval = null;
const game = {
  user: { id: 'gm-a', active: true, isGM: true },
  users: [{ id: 'gm-a', active: true, isGM: true }],
  paused: false,
  combat: null,
  time: {
    serverTime: 100000,
    async advance(seconds, options) { advances.push({ seconds, options }); }
  }
};
Object.defineProperty(game.users, 'activeGM', { get() { return this[0]; } });
const context = vm.createContext({
  game, console,
  setInterval(callback, delay) {
    assert.equal(delay, 1000);
    interval = callback;
    return 1;
  },
  clearInterval() { interval = null; }
});
vm.runInContext(`${source}\nglobalThis.createClock = createCalendarSync;`, context);
const clock = context.createClock({
  moduleId: 'dio-combat-hud',
  setting: 'syncCalendarWithRealTime',
  option: 'dioCombatHudCalendarRealTimeSync',
  moduleSetting: () => settingEnabled,
  collectionContents: collection => collection ?? []
});
const step = async time => {
  game.time.serverTime = time;
  assert.equal(typeof interval, 'function');
  interval();
  await new Promise(resolve => setImmediate(resolve));
};

(async () => {
  clock.start();
  assert.equal(interval, null, 'disabled setting must not run a clock');
  settingEnabled = true;
  clock.onSettingChanged(true);
  await step(100400);
  assert.equal(advances.length, 0, 'fractional seconds must be accumulated');
  await step(101200);
  assert.equal(advances.length, 1);
  assert.equal(advances[0].seconds, 1);
  assert.equal(advances[0].options.dioCombatHudCalendarRealTimeSync, true);

  game.paused = true;
  await step(110000);
  game.paused = false;
  clock.resetAnchor();
  await step(110900);
  assert.equal(advances.length, 1, 'time spent paused must not be added afterward');
  await step(111100);
  assert.equal(advances.length, 2);

  game.combat = { started: true };
  await step(120000);
  game.combat = null;
  clock.resetAnchor();
  await step(120500);
  assert.equal(advances.length, 2, 'combat time must remain with Foundry');

  game.users.unshift({ id: 'gm-0', active: true, isGM: true });
  await step(130000);
  game.users.shift();
  await step(130900);
  assert.equal(advances.length, 2, 'only the first active GM advances world time');

  clock.resetAnchor();
  await step(131500);
  assert.equal(advances.length, 2, 'an external world-time change resets the elapsed anchor');
  clock.onSettingChanged(false);
  assert.equal(interval, null);

  // Foundry V14 supplies (worldTime, dt, options, userId). A module-generated
  // tick must not reset the elapsed anchor; an external change must do so.
  const hookCode = main.slice(main.indexOf('Hooks.on("updateWorldTime"'), main.indexOf('Hooks.on("pauseGame"'));
  assert.ok(hookCode.startsWith('Hooks.on("updateWorldTime"'));
  let updateWorldTime;
  let resets = 0;
  let refreshes = 0;
  vm.runInNewContext(hookCode, {
    Hooks: { on(_name, callback) { updateWorldTime = callback; } },
    CALENDAR_REALTIME_SYNC_OPTION: 'dioCombatHudCalendarRealTimeSync',
    calendarSync: { resetAnchor() { resets++; } },
    areaLifecycle: { onTime() {} },
    refreshVisibleEffectDurationTooltip() { refreshes++; }
  });
  updateWorldTime(30, 1, { dioCombatHudCalendarRealTimeSync: true }, 'gm-a');
  assert.equal(resets, 0);
  updateWorldTime(36, 6, {}, 'gm-a');
  assert.equal(resets, 1);
  assert.equal(refreshes, 2);
  console.log('PASS: calendar-sync-behavior.cjs');
})().catch(error => { console.error(error); process.exitCode = 1; });
