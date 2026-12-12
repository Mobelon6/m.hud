'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

(async () => {
  const { createTransitionCompatibility } = await import(pathToFileURL(path.join(__dirname, '../scripts/compat/transition.js')));
  const hooks = new Map(), docs = new Map(), messages = [], rendered = [];
  const gm = { id: 'gm', isGM: true, active: true };
  const otherGM = { id: 'otherGM', isGM: true, active: false };
  const player = { id: 'player', isGM: false, active: false };
  const users = Object.assign([gm, otherGM, player], { activeGM: gm });
  const reads = { actors: 0, scenes: 0, tokens: 0, messages: 0 };
  let reverted = 0;
  const moduleId = 'dio-combat-hud';
  const actor = { uuid: 'Scene.offscreen.Token.t.Actor.a', isToken: true, isPolymorphed: false,
    getFlag: (_scope, key) => key === 'transformation' ? { controllerUuid: 'Actor.c.ActiveEffect.e', requestUuid: 'ChatMessage.transform', autoUndo: true } : undefined,
    async revertOriginalForm() { reverted++; this.isPolymorphed = false; return true; } };
  const token = { uuid: 'Scene.offscreen.Token.t', documentName: 'Token', get actor() { reads.tokens++; return actor; } };
  docs.set(token.uuid, token);
  docs.set(actor.uuid, actor);
  docs.set('Actor.c.ActiveEffect.e', { uuid: 'Actor.c.ActiveEffect.e', disabled: true });
  global.CONFIG = {};
  global.game = { user: gm, users, i18n: { localize: key => key },
    get actors() { reads.actors++; return []; },
    get scenes() { reads.scenes++; return [{ tokens: [token] }]; },
    get messages() { reads.messages++; return messages; } };
  global.ui = { chat: { updateMessage: card => rendered.push(card) }, notifications: { warn() {} } };
  global.fromUuid = async uuid => docs.get(uuid) ?? null;
  global.Hooks = { on(name, fn) { const list = hooks.get(name) ?? []; list.push(fn); hooks.set(name, list); } };
  const emit = (name, ...args) => { for (const fn of hooks.get(name) ?? []) fn(...args); };
  const flush = () => new Promise(resolve => setImmediate(resolve));
  const reset = () => { for (const key of Object.keys(reads)) reads[key] = 0; rendered.length = 0; };
  const noScan = () => assert.deepEqual(reads, { actors: 0, scenes: 0, tokens: 0, messages: 0 });
  const api = createTransitionCompatibility({ moduleId });
  api.ready(); await flush();
  assert.equal(reads.scenes, 1, 'initial restoration remains');
  const card = { flags: { [moduleId]: { actionRequest: { state: 'pending' } } } };
  messages.push(card, { flags: { [moduleId]: { transformRequest: { state: 'applied' } } } });
  reset();
  player.active = true; emit('userConnected', player, true); await flush();
  player.active = false; emit('userConnected', player, false); await flush();
  noScan(); assert.equal(rendered.length, 0, 'ordinary joins and departures do not refresh history');
  otherGM.active = true; emit('userConnected', otherGM, true); await flush();
  noScan(); assert.equal(rendered.length, 0, 'joining GM without authority change is also cheap');

  // Authority moves away, then returns. An expired transformation and a
  // pending revert command accumulated while another GM was responsible.
  users.activeGM = otherGM; emit('userConnected', otherGM, true); await flush();
  assert.equal(reads.scenes, 0); assert.deepEqual(rendered, [card]);
  actor.isPolymorphed = true;
  let command = { state: 'pending', actorUuid: actor.uuid, tokenUuid: token.uuid };
  const revertCard = { author: gm, getFlag: (_scope, key) => key === 'revertRequest' ? command : undefined,
    async setFlag(_scope, _key, data) { command = data; },
    async update(changes) { command = changes[`flags.${moduleId}.revertRequest`]; } };
  messages.push(revertCard); emit('createChatMessage', revertCard); await flush();
  assert.equal(command.state, 'pending', 'non-responsible GM does not execute');
  reset(); otherGM.active = false; users.activeGM = gm;
  emit('userConnected', otherGM, false); await flush();
  assert.equal(reads.scenes, 1, 'new responsible GM restores world once');
  assert.equal(reverted, 1, 'expired transformation is recovered');
  assert.equal(command.state, 'done', 'pending command is recovered');
  assert.deepEqual(rendered, [card]);
  reset(); emit('userConnected', otherGM, false); await flush(); noScan();
  emit('canvasReady'); await flush(); assert.equal(reads.scenes, 1, 'scene recovery remains intact');
  console.log('PASS: player connection performs zero world/history scans; GM handover and canvas recovery preserved.');
})().catch(error => { console.error(error); process.exitCode = 1; });
