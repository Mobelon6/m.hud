'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

(async () => {
  const { createTransitionCompatibility } = await import(pathToFileURL(path.join(__dirname, '../scripts/compat/transition.js')));
  const documents = new Map();
  const events = new Map();
  let next = 0;
  const clone = x => JSON.parse(JSON.stringify(x));
  global.Hooks = {
    on(name, fn) { if (!events.has(name)) events.set(name, new Map()); const id = ++next; events.get(name).set(id, fn); return id; },
    off(name, id) { events.get(name)?.delete(id); }
  };
  const emit = (name, ...args) => [...(events.get(name)?.values() ?? [])].map(fn => fn(...args));
  const gm = { id: 'gm', isGM: true, active: true };
  const player = { id: 'player', isGM: false, active: true };
  const scene = { id: 'scene', name: 'Scene', tokens: [] };
  const warnings = [];
  global.game = { user: player, users: Object.assign([gm, player], { activeGM: gm }), time: { worldTime: 100 },
    actors: [], scenes: [scene], messages: [], i18n: { localize: x => x } };
  global.canvas = { ready: true, scene };
  global.ui = { notifications: { warn: x => warnings.push(x) } };
  global.MidiQOL = { configSettings: () => ({ autoUndoTransformations: true }) };
  global.fromUuid = async uuid => documents.get(uuid) ?? null;
  const register = doc => { documents.set(doc.uuid, doc); return doc; };
  class Doc {
    constructor(uuid, name) { this.uuid = uuid; this.id = uuid.split('.').at(-1); this.name = name; this.flags = {}; register(this); }
    getFlag(scope, key) { return key.split('.').reduce((v,k) => v?.[k],this.flags[scope]); }
    async setFlag(scope, key, value) { this.flags[scope] ??= {}; this.flags[scope][key] = clone(value); }
    async update(data) {
      for (const [key, value] of Object.entries(data)) {
        if (key.startsWith('flags.')) { const [,scope, ...tail] = key.split('.'); await this.setFlag(scope, tail.join('.'), value); }
        else this[key] = clone(value);
      }
    }
    async delete() { documents.delete(this.uuid); this.parent?.effects?.delete(this.id); emit('deleteActiveEffect',this); }
  }
  class Message extends Doc {
    static applyMode(data, mode) { assert.equal(mode, 'gm'); data.blind = false; if (!data.whisper?.length) data.whisper = game.users.filter(u => u.isGM).map(u => u.id); return data; }
    constructor(data = {}) { super(`ChatMessage.${++next}`, 'message'); this.system = {}; Object.assign(this, clone(data)); this.author = game.user; game.messages.push(this); }
    static getSpeaker({ actor }) { return { actor: actor.id }; }
    static async create(data) { const message = new Message(data); emit('createChatMessage', message); return message; }
  }
  global.ChatMessage = Message;
  class Settings {
    constructor(data = {}) { this.transformTokens = data.transformTokens ?? true; this.keep = new Set(data.keep ?? ['vision']); }
    toObject() { return { transformTokens: this.transformTokens, keep: [...this.keep] }; }
  }
  let nativeTransforms = 0, nativeReverts = 0, nativeCalls = 0;
  class Actor extends Doc {
    constructor(uuid, name, isToken = false) { super(uuid, name); this.documentName = 'Actor'; this.isToken = isToken; this.effects = new Map(); this.isPolymorphed = false; this.isOwner = true; game.actors.push(this); }
    testUserPermission(user) { return user?.id === player.id && this.isOwner; }
    getActiveTokens() { return scene.tokens.filter(t => t.actor === this).map(t => ({ id: t.id, document: t })); }
    async transformInto(source, settings, options) {
      assert.equal(game.user.isGM, true, 'only GM may update foreign targets');
      assert.equal(settings.keep.has('vision'), true, 'saved settings must retain Set semantics');
      nativeTransforms++;
      if (this.isToken) { this.isPolymorphed = true; this.previous = this.token; return this.token; }
      const poly = new Actor(`Actor.poly${nativeTransforms}`, source.name);
      poly.isPolymorphed = true;
      poly.original = this;
      for (const effect of this.effects.values()) {
        const copy = new Doc(`${poly.uuid}.ActiveEffect.${effect.id}`,effect.name);
        Object.assign(copy,{ parent:poly, disabled:effect.disabled, duration:clone(effect.duration ?? {}) });
        poly.effects.set(copy.id,copy);
      }
      emit('createActor', poly, options);
      if (!settings.transformTokens) return;
      const tokens = this.getActiveTokens(true).map(t => t.document);
      for (const t of tokens) { t.actor = poly; t.actorId = poly.id; }
      return tokens;
    }
    async revertOriginalForm() {
      assert.equal(game.user.isGM, true);
      nativeReverts++;
      if (this.isToken) { this.isPolymorphed = false; return this.token; }
      for (const t of this.getActiveTokens(true)) { t.document.actor = this.original; t.document.actorId = this.original.id; }
      documents.delete(this.uuid); this.isPolymorphed = false; return this.original;
    }
    async createEmbeddedDocuments(_type, data) {
      return data.map(d => { const e = new Doc(`${this.uuid}.ActiveEffect.timer${++next}`, d.name); Object.assign(e, clone(d)); e.parent = this; this.effects.set(e.id,e); register(e); return e; });
    }
  }
  const token = (id, actor, parent = scene) => {
    const d = new Doc(`Scene.${parent.id}.Token.${id}`, id); Object.assign(d, { documentName: 'Token', actor, actorId: actor.id, parent, isOwner: true,
      testUserPermission: user => user?.id === player.id && d.isOwner }); parent.tokens.push(d); if (actor.isToken) actor.token = d; return d;
  };
  const caster = new Actor('Actor.caster', 'Caster');
  const source = new Actor('Actor.frog', 'Frog');
  class Activity extends Doc {
    constructor() { super('Actor.caster.Item.spell.Activity.transform','Transform'); this.actor = caster; this.item = { name: 'Polymorph' }; this.settings = new Settings(); this.profiles = [{ _id: 'profile', uuid: source.uuid }]; this.duration = { value: 1, units: 'minute' }; this.requiresConcentration = true; this.transform = { mode: '' }; }
    async transformActor() { nativeCalls++; }
  }
  global.CONFIG = { DND5E: { activityTypes: { transform: { documentClass: Activity }, midiTransform: { documentClass: Activity } } } };
  let refreshed = 0;
  const api = createTransitionCompatibility({ moduleId: 'dio-combat-hud', refreshHud: () => refreshed++ });
  assert.equal(api.install(), 1);
  assert.equal(api.install(), 0, 'idempotent installation');
  const activity = new Activity();
  const target = new Actor('Scene.scene.Token.one.Actor.base', 'NPC', true);
  const first = token('one',target);
  target.isOwner = false;
  const sibling = new Actor('Scene.scene.Token.two.Actor.base','NPC',true);
  token('two',sibling);
  async function start(targets, options = {}) {
    game.user = player;
    const message = new Message({ flags: { dnd5e: { transform: { uuid: source.uuid, profile: 'profile' } } } });
    const workflow = { actor: caster, chatCard: message };
    await activity.transformActor({ workflow, midiOptions: { targetsToUse: new Set(targets) } }, message);
    const card = documents.get(message.getFlag('dio-combat-hud','transformRequestUuid'));
    if (!options.unsettled) {
      if (activity.requiresConcentration) {
        const effect = new Doc(`${caster.uuid}.ActiveEffect.concentration${++next}`, 'Concentration');
        effect.parent = caster; effect.disabled = false; effect.duration = {};
        caster.effects.set(effect.id,effect); message.system.concentration = effect.id;
      }
      await api.settled(workflow, options.abort);
    }
    return { message, workflow, card };
  }
  const use = await start([first]);
  assert.equal(nativeCalls,0);
  assert.equal(nativeTransforms,0);
  assert.equal(use.card.author,player);
  assert.deepEqual(use.card.whisper,['gm']);
  assert.equal(use.card.blind,false);
  assert.equal(use.card.getFlag('dio-combat-hud','transformRequest').state,'pending');
  assert.equal(use.workflow.transformedActorUuids,undefined);
  await assert.rejects(api.apply(use.card), /OtherGM/);
  game.user = gm;
  await api.apply(use.card);
  assert.equal(nativeTransforms,1);
  assert.equal(target.isPolymorphed,true);
  assert.equal(sibling.isPolymorphed,false, 'same-base sibling is untouched');
  await api.apply(use.card);
  assert.equal(nativeTransforms,1,'double approval does not retransform');
  assert.equal(use.card.getFlag('dio-combat-hud','transformRequest').state,'applied','state must persist without mutating getFlag data');
  const oldController = use.card.getFlag('dio-combat-hud','transformRequest').controllerUuid;
  const repeated = await start([first]);
  game.user = gm; await api.apply(repeated.card);
  assert.equal(nativeTransforms,2);
  assert.equal(nativeReverts,1,'repeat first reverts the previous form');
  await api.restore();
  api.effectChanged({ uuid: oldController },true);
  await new Promise(r => setImmediate(r));
  assert.equal(target.isPolymorphed,true,'old concentration must not remove a new form');
  const newController = repeated.card.getFlag('dio-combat-hud','transformRequest').controllerUuid;
  documents.delete(newController);
  await api.restore();
  assert.equal(target.isPolymorphed,false,'missing exact controller reverts its form');

  const cancelled = await start([first], { abort: true });
  game.user = gm; await api.apply(cancelled.card);
  assert.equal(nativeTransforms,2);
  const expired = await start([first]);
  documents.delete(expired.card.getFlag('dio-combat-hud','transformRequest').controllerUuid);
  game.user = gm; await api.apply(expired.card);
  assert.equal(expired.card.getFlag('dio-combat-hud','transformRequest').state,'cancelled');

  const linked = new Actor('Actor.linked','Linked');
  const linked1 = token('linked1',linked), linked2 = token('linked2',linked);
  const linkedUse = await start([linked1]);
  game.user = gm; await api.apply(linkedUse.card);
  assert.notEqual(linked1.actor,linked);
  assert.equal(linked2.actor,linked,'unselected linked token remains unchanged');
  assert.equal(Object.hasOwn(linked,'getActiveTokens'),false,'temporary adapter restored');
  await api.requestRevert(linked1);
  assert.equal(linked1.actor,linked);
  assert.equal(linked2.actor,linked);

  const elsewhere = { id: 'elsewhere', name: 'Elsewhere', tokens: [] }; game.scenes.push(elsewhere);
  const other = token('offscene',linked,elsewhere);
  const offscene = await start([other]);
  game.user = gm;
  const before = nativeTransforms;
  await assert.rejects(api.apply(offscene.card), /SceneRequired/);
  assert.equal(nativeTransforms,before,'scene mismatch checks precede mutation');
  assert.equal(offscene.card.getFlag('dio-combat-hud','transformRequest').state,'pending');
  canvas.scene = elsewhere; await api.apply(offscene.card);
  assert.equal(other.actor.isPolymorphed,true); await api.requestRevert(other); canvas.scene = scene;

  activity.requiresConcentration = false;
  const timerUse = await start([first]); game.user = gm; await api.apply(timerUse.card);
  const timerUuid = timerUse.card.getFlag('dio-combat-hud','transformRequest').controllerUuid;
  const timer = documents.get(timerUuid);
  assert.deepEqual(timer.start,{time:100});
  assert.deepEqual(timer.duration,{value:60,units:'seconds'});
  timer.disabled = true; await api.restore(); assert.equal(target.isPolymorphed,false);
  MidiQOL.configSettings = () => ({ autoUndoTransformations: false });
  const manual = await start([first]); game.user = gm; await api.apply(manual.card);
  assert.equal(manual.card.getFlag('dio-combat-hud','transformRequest').controllerUuid,null);
  assert.equal(target.isPolymorphed,true);
  target.isOwner = true;
  // Install actual event routing; revert request authority comes from ChatMessage.author.
  api.ready();
  game.user = player;
  await api.requestRevert(first);
  const command = game.messages.at(-1);
  assert.equal(command.author,player);
  assert.deepEqual(command.whisper,['gm']);
  assert.equal(command.blind,false);
  game.user = gm;
  await api.restore();
  assert.equal(command.getFlag('dio-combat-hud','revertRequest').state,'done');
  assert.equal(target.isPolymorphed,false);
  target.isPolymorphed = true; target.isOwner = false;
  game.user = player;
  const forged = await Message.create({ flags: { 'dio-combat-hud': { revertRequest: { tokenUuid: first.uuid, actorUuid: target.uuid, state:'pending' } } } });
  game.user = gm; await api.restore();
  assert.equal(forged.getFlag('dio-combat-hud','revertRequest').state,'failed');
  assert.equal(target.isPolymorphed,true,'foreign manual reversion cannot be requested by a non-owner');
  activity.requiresConcentration = true;
  MidiQOL.configSettings = () => ({ autoUndoTransformations: true });
  const casterToken = token('caster',caster);
  const self = await start([casterToken]);
  game.user = gm; await api.apply(self.card);
  const selfLink = casterToken.actor.getFlag('dio-combat-hud','transformation');
  assert.equal(selfLink.controllerAliases.length,1);
  const copiedController = documents.get(selfLink.controllerAliases[0]);
  await copiedController.delete();
  await new Promise(r => setImmediate(r));
  assert.equal(casterToken.actor,caster,'breaking copied concentration restores self form');
  assert.equal(documents.has(selfLink.controllerUuid),false,'original concentration must end after copied concentration breaks');
  activity.transform.mode = 'form'; await activity.transformActor({},{});
  assert.equal(nativeCalls,1,'effect form mode stays on the native path');
  // Actual HUD listeners and visibility, with a minimal DOM rather than
  // assertions that simply inspect the implementation's source text.
  class Element {
    constructor() { this.children = []; this.listeners = {}; this.dataset = {}; this.disabled = false; }
    querySelector(selector) {
      if (selector === '.col.right') return this;
      return this.children.find(c => c.className?.includes('dio-token-hud-revert')) ?? null;
    }
    appendChild(child) { child.parent = this; this.children.push(child); }
    setAttribute(key, value) { this[key] = value; }
    addEventListener(name, fn) { this.listeners[name] = fn; }
    remove() { this.parent.children = this.parent.children.filter(c => c !== this); }
  }
  global.document = { createElement: () => new Element() };
  const hudRoot = new Element();
  const app = { object: { document: first } };
  game.user = gm;
  api.decorateHud(app,hudRoot);
  assert.equal(hudRoot.children.length,1);
  api.decorateHud(app,hudRoot);
  assert.equal(hudRoot.children.length,1,'rerender does not duplicate the control');
  game.user = player; api.decorateHud(app,hudRoot);
  assert.equal(hudRoot.children.length,0,'foreign player never gets a revert control');
  target.isOwner = true; api.decorateHud(app,hudRoot);
  assert.equal(hudRoot.children.length,1,'owner gets the revert control');
  target.isPolymorphed = false; api.decorateHud(app,hudRoot);
  assert.equal(hudRoot.children.length,0,'control disappears with the transformation');
  const unsafe = new Element();
  const chatRoot = new Element();
  chatRoot.querySelectorAll = selector => selector.includes('data-action') ? [unsafe] : [];
  api.renderChat(use.message,chatRoot);
  assert.equal(unsafe.hidden,true); assert.equal(unsafe.disabled,true);
  activity.transform.mode = '';
  activity.item.name = '<script>alert(1)</script>';
  const toDecline = await start([first]);
  assert.ok(!toDecline.card.content.includes('<script>'),'chat labels must be escaped');
  const decline = new Element(); decline.dataset.dioTransform = 'cancel';
  chatRoot.querySelectorAll = () => [decline];
  game.user = gm; api.renderChat(toDecline.card,chatRoot);
  decline.listeners.click({ preventDefault(){},stopPropagation(){} });
  await new Promise(r => setImmediate(r));
  assert.equal(toDecline.card.getFlag('dio-combat-hud','transformRequest').state,'cancelled');
  assert.ok(refreshed > 0);
  console.log('PASS: transformation GM approval, exact targets, settings snapshot, repeat/abort/expiry, linked scenes, source timers, authenticated owner reversion.');
})().catch(error => { console.error(error); process.exitCode = 1; });
