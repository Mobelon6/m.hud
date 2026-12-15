'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'combat-carousel', 'index.js'), 'utf8');
const extract = (start, end) => {
  const a = source.indexOf(`  ${start}`), b = source.indexOf(`  ${end}`, a);
  assert.ok(a >= 0 && b > a);
  return source.slice(a, b);
};
let now = 100000;
const owner = { id: 'player', isGM: false, active: true };
const stranger = { id: 'other', isGM: false };
const gm = { id: 'gm', isGM: true, isActiveGM: true };
const actor = { id: 'actor', uuid: 'Actor.actor', testUserPermission: user => user.id === owner.id || user.isGM };
const combatant = { id: 'combatant', actor };
const combat = { id: 'combat', started: true, round: 1, turn: 0, combatant, state: null };
const key = 'combat:1:0:combatant';
const baseState = () => ({
  key, remainingMs: 60000, startedAt: now, status: 'running',
  interactionHolds: {}, pausedByGame: false, resumeAfterInteraction: false,
  ownerId: owner.id
});
combat.state = baseState();
const context = vm.createContext({
  TURN_TIMER_SOCKET_TYPE: 'timer', moduleId: 'dio-combat-hud',
  timerCommandQueue: Promise.resolve(), console,
  game: {
    paused: false, user: gm,
    combats: { get: id => id === combat.id ? combat : null, contents: [combat] },
    users: { get: id => [gm, owner, stranger].find(user => user.id === id) }
  },
  carouselSettings: () => ({ turnTimerEnabled: true, turnTimerSeconds: 60 }),
  turnTimerEnabled: () => true,
  currentCombatForCanvas: () => combat,
  combatTurnKey: value => value.combatant.id === 'combatant' ? key : 'combat:1:1:next',
  turnTimerState: value => value.state,
  combatantActor: value => value.actor,
  collectionContents: value => value.contents,
  timerNow: () => now,
  timerRemainingMs: state => state.status !== 'running'
    ? state.remainingMs : Math.max(0, state.remainingMs - Math.max(0, now - state.startedAt)),
  writeTurnTimerState: async (value, state) => { value.state = state; return true; },
  requesterMayStartTimer: (requester, state) => requester?.isGM || requester?.id === state.ownerId,
  ensureTurnTimerState: () => {},
  sendTimerCommand: () => {}
});
vm.runInContext(extract('function exactCarouselCombat(', 'async function writeActionEconomyState('), context);
vm.runInContext(extract('function interactionHoldIds(', 'async function applyTimerCommand('), context);
vm.runInContext(extract('async function applyTimerCommand(', 'async function applyEndTurnCommand('), context);
vm.runInContext(extract('async function applyTurnTimerGamePause(', 'function sendTimerCommand('), context);
vm.runInContext(extract('function queueTimerMutation(', 'function handleTimerSocket('), context);
const apply = vm.runInContext('applyTimerCommand', context);
const syncPause = vm.runInContext('syncTurnTimerGamePause', context);
const beginRequest = vm.runInContext('beginRequestHold', context);
const endRequest = vm.runInContext('endRequestHold', context);
const drain = () => vm.runInContext('timerCommandQueue', context);
const command = (action, phase, sessionId, requesterId = owner.id, extra = {}) => ({
  type: 'timer', combatId: combat.id, key, action, phase, sessionId,
  requesterId, actorId: actor.id, ...extra
});

(async () => {
  assert.equal(await apply(command('interaction-begin', 'targets', 'wrong-combat', owner.id, {combatId:'deleted'})), false);
  assert.equal(await apply(command('interaction-begin', 'targets', 'no-key', owner.id, {key:undefined})), false);
  assert.equal(combat.state.status,'running');
  now += 10000;
  assert.equal(await apply(command('interaction-begin', 'targets', 'cast')), true);
  assert.equal(combat.state.status, 'paused');
  assert.equal(combat.state.remainingMs, 50000);
  now += 12000;
  assert.equal(await apply(command('interaction-begin', 'area', 'cast')), true);
  assert.equal(await apply(command('interaction-end', 'targets', 'cast')), true);
  assert.equal(combat.state.status, 'paused', 'overlapping area placement retains the pause');
  assert.equal(await apply(command('interaction-end', 'area', 'cast')), true);
  assert.equal(combat.state.status, 'running');
  assert.equal(combat.state.startedAt, now);
  assert.equal(combat.state.remainingMs, 50000, 'time in the dialog and preview was not spent');

  combat.state = { ...baseState(), status: 'paused', startedAt: null, remainingMs: 22000 };
  await apply(command('interaction-begin', 'targets', 'next'));
  await apply(command('interaction-end', 'targets', 'next'));
  assert.equal(combat.state.status, 'paused', 'manual GM pause stays paused');

  combat.state = baseState();
  await apply(command('interaction-begin', 'targets', 'stale'));
  await apply(command('toggle', '', '', gm.id));
  assert.equal(combat.state.status, 'running', 'GM can recover from an abandoned dialog');
  assert.equal(Object.keys(combat.state.interactionHolds).length, 0);
  assert.equal(await apply(command('interaction-end', 'targets', 'stale')), false);

  combat.state = baseState();
  await apply(command('interaction-begin', 'targets', 'pause'));
  context.game.paused = true;
  await apply(command('interaction-end', 'targets', 'pause'));
  assert.equal(combat.state.status, 'paused', 'game pause blocks automatic resumption');
  context.game.paused = false;
  await syncPause(false);
  assert.equal(combat.state.status, 'running');

  combat.state = baseState();
  await apply(command('interaction-begin', 'targets', 'world-pause'));
  context.game.paused = true;
  await syncPause(true);
  context.game.paused = false;
  await syncPause(false);
  assert.equal(combat.state.status, 'paused', 'unpausing the world does not bypass targeting');
  await apply(command('interaction-end', 'targets', 'world-pause'));
  assert.equal(combat.state.status, 'running');

  combat.state = { ...baseState(), status: 'waiting', startedAt: null };
  await apply(command('interaction-begin', 'targets', 'waiting'));
  await apply(command('start', '', '', owner.id));
  assert.equal(combat.state.status, 'paused', 'starting the turn during targeting does not spend time');
  await apply(command('interaction-end', 'targets', 'waiting'));
  assert.equal(combat.state.status, 'running');

  combat.state = baseState();
  assert.equal(await apply(command('interaction-begin', 'targets', 'foreign', stranger.id)), false);
  assert.equal(await apply(command('interaction-begin', 'targets', 'lost-owner')), true);
  owner.active=false;
  assert.equal(await apply(command('interaction-end', 'targets', 'lost-owner')), true);
  assert.equal(combat.state.status,'running');
  assert.equal(await apply(command('interaction-begin', 'targets', 'offline')), false);
  owner.active=true;
  assert.equal(combat.state.status, 'running');
  assert.equal(await apply(command('interaction-begin', 'targets', 'wrong-actor', owner.id, { actorId: 'other' })), false);

  await apply(command('interaction-begin', 'targets', 'old-turn'));
  combat.combatant = { id: 'next', actor };
  combat.state = { ...baseState(), key: 'combat:1:1:next' };
  assert.equal(await apply(command('interaction-end', 'targets', 'old-turn')), false);
  assert.equal(combat.state.status, 'running', 'old dialog cannot affect a later turn');

  combat.combatant = combatant;
  combat.state = baseState();
  const request = {id:'request:1', actorUuid:actor.uuid};
  assert.equal(await apply(command('interaction-begin','gm-request',request.id,owner.id,{actorUuid:actor.uuid})), false);
  assert.equal(beginRequest({request,sender:stranger,actor}), null);
  const hold = beginRequest({request,sender:owner,actor});
  assert.ok(hold);
  await drain();
  assert.equal(combat.state.status,'paused');
  assert.equal(combat.state.interactionHolds['player:gm-request:request:1'],owner.id);
  assert.equal(await apply(command('interaction-end','gm-request',request.id)),false);
  await apply(command('interaction-begin','area','overlap'));
  owner.active=false;
  endRequest(hold); await drain();
  assert.equal(combat.state.status,'paused');
  assert.equal(Object.keys(combat.state.interactionHolds).length,1);
  owner.active=true;
  await apply(command('interaction-end','area','overlap'));
  assert.equal(combat.state.status,'running');
  const second=beginRequest({request:{...request,id:'request:2'},sender:owner,actor});
  assert.ok(second); await drain();
  combat.combatant={id:'next',actor};
  combat.state={...baseState(),key:'combat:1:1:next'};
  endRequest(second);await drain();
  assert.equal(combat.state.status,'running');
  assert.equal(Object.keys(combat.state.interactionHolds).length,0);
  combat.combatant=combatant;combat.state=baseState();
  context.game.combats.contents.push({...combat,id:'other'});
  assert.equal(beginRequest({request,sender:owner,actor}),null);
  context.game.combats.contents.pop();
  const rapid=beginRequest({request:{...request,id:'rapid'},sender:owner,actor});
  endRequest(rapid);await drain();
  assert.equal(combat.state.status,'running');
  assert.equal(Object.keys(combat.state.interactionHolds).length,0);
  console.log('turn timer interaction holds passed');
})().catch(error => { console.error(error); process.exitCode = 1; });
