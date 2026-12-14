'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(process.argv[2] || path.join(__dirname, '..'));
let source = require(path.join(root, 'tests/load-runtime-source.cjs')).loadRuntimeSource(root);
// Expose the real private resolver for assertions; no production API changes.
source = source.replace('return {\n    renderHUD,', 'return {\n    resolveCurrentActor,\n    renderHUD,');
const listeners = new Map();
let mounted = false, timerId = 0, controls = 0, releases = 0, doubleClick = false;
const timers = new Map();
const rootNode = {
  id: 'dio-combat-hud-root', dataset: {}, style: { setProperty() {} },
  querySelector: () => null, querySelectorAll: () => [], contains: () => false,
  addEventListener(type, fn) { if (!listeners.has(type)) listeners.set(type, []); listeners.get(type).push(fn); },
  classList: { contains: () => false, add() {}, remove() {} },
  getBoundingClientRect: () => ({ width: 1180, height: 560, left: 0, top: 0 })
};
const context = vm.createContext({
  console, structuredClone,
  requestAnimationFrame: () => 1,
  setTimeout(fn) { const id = ++timerId; timers.set(id, fn); return id; },
  clearTimeout: id => timers.delete(id),
  Hooks: { once() {}, on() {} },
  window: { innerWidth: 1920, innerHeight: 1080, addEventListener() {} },
  document: {
    body: { classList: { contains: () => false }, append: () => { mounted = true; } },
    documentElement: { classList: { contains: () => false } },
    getElementById: id => mounted && id === rootNode.id ? rootNode : null,
    createElement: () => rootNode, querySelector: () => null
  },
  game: {
    user: { id: 'gm', isGM: true, role: 4 }, actors: new Map(), modules: new Map(), system: { id: 'dnd5e' },
    i18n: { lang: 'ru', localize: key => key, format: key => key },
    settings: { get: (_module, key) => key === 'doubleClickPortraitSheet' ? doubleClick : undefined }
  },
  CONFIG: { DND5E: {}, statusEffects: [] },
  canvas: { ready: false, tokens: { controlled: [], placeables: [] } },
  foundry: { utils: { deepClone: structuredClone, getProperty: (obj, key) => key.split('.').reduce((v, k) => v?.[k], obj) } }
});
vm.runInContext(`${source}\nglobalThis.api = { uiState, mainHudSubsystem, selectMultiPortraitToken, togglePortraitSceneTokenSelection, selectedTokenTargets, selectedUniqueActors, activeHudGroupEntries, clearPortraitSceneSelectionContext, actorSceneToken, portraitSceneTokenForEntry };`, context);
const api = context.api, state = api.uiState, canvas = context.canvas;
const actors = ['character', 'character', 'npc', 'character'].map((type, i) => ({
  id: `a${i}`, type, name: `Actor ${i}`, img: 'test.png', isOwner: true, items: [], effects: [],
  getFlag() {},
  system: { attributes: { hp: { value: 10 + i, max: 20 + i, temp: 0 }, ac: { value: 13 + i }, movement: { walk: 30, units: 'ft' } },
    details: {}, resources: {}, currency: {}, traits: {}, spells: {} }
}));
const tokens = actors.map((actor, i) => ({
  id: `t${i}`, actor, controlled: true,
  document: { id: `t${i}`, actorId: actor.id, texture: { src: 'test.png' }, name: actor.name },
  release() { releases++; this.controlled = false; canvas.tokens.controlled = canvas.tokens.controlled.filter(t => t !== this); },
  control() { controls++; this.controlled = true; if (!canvas.tokens.controlled.includes(this)) canvas.tokens.controlled.push(this); return true; }
}));
for (const actor of actors) context.game.actors.set(actor.id, actor);
canvas.tokens.controlled = [...tokens]; canvas.tokens.placeables = [...tokens];
state.startupIgnoreControlledTokens = false;
function render() { api.mainHudSubsystem.renderHUD(); }
function expectFocus(id, actor, token) {
  assert.equal(state.multiFocusTokenId, id);
  assert.equal(state.actor, actor);
  const name = rootNode.innerHTML.match(/data-character-summary-trigger[^>]*>([^<]+)/)?.[1];
  assert.equal(name, actor.name, 'rendered identity must agree with the focused portrait');
  assert.ok(rootNode.innerHTML.includes(`aria-label="DIOHUD.HP: ${actor.system.attributes.hp.value}"`), 'resource belongs to focused Actor');
  const selected = api.selectedTokenTargets();
  assert.equal(selected.length, 1, 'focused command has exactly one target');
  assert.equal(selected[0].actor, actor, 'focused commands must never fall back to live selected subset');
  assert.equal(selected[0].token, token);
  assert.equal(api.selectedUniqueActors()[0], actor);
}
async function clickPortrait(id, shiftKey = false) {
  const target = { dataset: { multiTokenId: id }, closest: selector => selector === '[data-multi-token-id]' ? target : null };
  const event = { target, shiftKey, preventDefault() {}, stopPropagation() {} };
  for (const fn of listeners.get('click') || []) await fn(event);
}
(async () => {
  render();
  // Actual Shift+click listener pins all four portraits, then releases left/bottom.
  await clickPortrait('t2', true); await clickPortrait('t3', true);
  assert.equal(state.portraitSceneSelectionContext.mode, 'tokens');
  assert.equal(api.activeHudGroupEntries().length, 4);
  assert.equal(canvas.tokens.controlled.length, 2);
  render();
  for (const i of [0, 1, 2, 3, 1, 3, 0, 2]) {
    await clickPortrait(tokens[i].id); render(); expectFocus(tokens[i].id, actors[i], tokens[i]);
  }
  // Double-click preference still uses the native single-click delay.
  doubleClick = true;
  await clickPortrait('t3');
  for (const [id, fn] of [...timers]) { timers.delete(id); fn(); }
  render(); expectFocus('t3', actors[3], tokens[3]); doubleClick = false;
  // No controlled Tokens / one controlled Token must not invalidate pinned focus.
  tokens[1].release();
  await clickPortrait('t2'); render(); expectFocus('t2', actors[2], tokens[2]);
  tokens[0].release();
  await clickPortrait('t3'); render(); expectFocus('t3', actors[3], tokens[3]);
  assert.equal(controls, 0, 'focus changes never select or control scene Tokens');
  assert.equal(releases, 4, 'only explicit Shift actions release Tokens');
  // Clicking the same portrait exits focus without changing Canvas selection.
  await clickPortrait('t3'); render();
  assert.equal(state.multiFocusTokenId, null);
  assert.equal(state.actor, actors[0], 'full pinned composition uses its own first member');
  assert.equal(canvas.tokens.controlled.length, 0);
  assert.deepEqual(Array.from(api.selectedTokenTargets(), t => t.actor), actors, 'zero selected tokens still targets all displayed actors');
  tokens[1].control(); render();
  assert.deepEqual(Array.from(api.selectedTokenTargets(), t => t.actor), actors, 'unfocused group commands ignore the smaller Canvas subset');
  assert.deepEqual(Array.from(api.selectedUniqueActors()), actors);
  // One Actor document may be represented by two linked tokens, but mutations deduplicate it.
  const original = tokens[3].actor;
  tokens[3].actor = actors[0];
  assert.equal(api.selectedTokenTargets().length, 4, 'token-specific operations retain token contexts');
  assert.equal(api.selectedUniqueActors().length, 3, 'linked Actor documents are mutated once');
  tokens[3].actor = original;
  // Deletion of a focused Token invalidates the focus, never another Actor's data.
  await clickPortrait('t2'); render();
  canvas.tokens.placeables = tokens.filter(t => t.id !== 't2');
  assert.equal(api.selectedTokenTargets().length,0,'stale focused command must not address the remaining group');
  render();
  assert.equal(state.multiFocusTokenId, null);
  assert.equal(state.actor, actors[0]);
  // Ordinary scene selection leaves pinned context and returns to solo mode.
  api.clearPortraitSceneSelectionContext(); canvas.tokens.controlled = [tokens[1]]; render();
  assert.equal(state.actor, actors[1]); assert.equal(state.multiFocusTokenId, null);
  // Manual actor-grid composition and Group Actor members use the same focus routing.
  canvas.tokens.placeables = [...tokens]; state.manualGroupActorIds = actors.map(a => a.id);
  for (const actor of actors) { await clickPortrait(`actor:${actor.id}`); render(); expectFocus(`actor:${actor.id}`, actor, tokens[actors.indexOf(actor)]); }
  const group = { ...actors[0], id: 'group', type: 'group', name: 'Group', system: { ...actors[0].system, members: actors.map(actor => ({ actor })) } };
  context.game.actors.set(group.id, group); state.manualGroupActorIds = []; state.manualActorId = group.id; state.multiFocusTokenId = null;
  for (const actor of actors) { const id = `group-member:group:${actor.id}`; await clickPortrait(id); render(); expectFocus(id, actor, tokens[actors.indexOf(actor)]); }
  await clickPortrait('group-member:group:a3'); render();
  assert.equal(state.multiFocusTokenId, null);
  assert.deepEqual(Array.from(api.selectedTokenTargets(), t => t.actor), actors, 'group source is excluded from member commands');
  // autoPlayer=false still suppresses restored scene selection until explicit interaction.
  context.game.user.isGM = false; canvas.tokens.controlled = [...tokens];
  state.manualActorId = null; state.manualGroupActorIds = []; state.multiFocusTokenId = null; state.lastActor = null;
  api.mainHudSubsystem.initializeAutoPlayerOnReady();
  assert.equal(api.mainHudSubsystem.resolveCurrentActor(), null);
  // Model an explicitly opened HUD while restored controls are still suppressed.
  state.actor = actors[0];
  // Model an explicit native selection event; restored selection alone stays closed.
  api.mainHudSubsystem.onStartupPointerDown({button:0,target:{id:"board"}});
  assert.equal(api.mainHudSubsystem.onStartupTokenControl(tokens[2],true),true);
  await clickPortrait('t2'); render(); expectFocus('t2', actors[2], tokens[2]);
  // Same base Actor id does not imply the same document. Manual world-Actor
  // and synthetic contexts must never borrow each other's Token.
  const base = { ...actors[0], uuid: 'Actor.a0' };
  const synthetic1 = { ...base, isToken: true, uuid: 'Scene.s.Token.u1.Actor.a0' };
  const synthetic2 = { ...base, isToken: true, uuid: 'Scene.s.Token.u2.Actor.a0' };
  const linked = { id: 'linked', actor: base, controlled: false, isOwner: true };
  const u1 = { id: 'u1', actor: synthetic1, controlled: true, isOwner: true };
  const u2 = { id: 'u2', actor: synthetic2, controlled: true, isOwner: true };
  context.game.actors.set(base.id,base);
  canvas.tokens.placeables = [u1, u2, linked];
  assert.equal(api.actorSceneToken(base), linked);
  assert.equal(api.actorSceneToken(synthetic1), u1);
  assert.equal(api.actorSceneToken(synthetic2), u2);
  state.token = u1;
  assert.equal(api.portraitSceneTokenForEntry(null, synthetic2), u2);
  canvas.tokens.placeables = [u1, u2];
  assert.equal(api.actorSceneToken(base), null);
  canvas.tokens.controlled = [];
  state.manualActorId = null; state.manualGroupActorIds = []; state.autoHudTokenId = null;
  state.stickyCanvasGroupIds = []; state.portraitSceneSelectionContext = null; state.multiFocusTokenId = null;
  state.actor = base; state.lastActor = null;
  assert.equal(api.selectedTokenTargets(base)[0].token, null);
  assert.equal(api.selectedTokenTargets(synthetic2).length, 0);
  assert.equal(api.selectedTokenTargets(synthetic1)[0].token, u1);
  console.log('PASS: multitoken-focus-behavior.cjs');
})().catch(error => { console.error(error); process.exit(1); });
