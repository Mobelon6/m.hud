'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

(async () => {
  const { createTransitionCompatibility } = await import(pathToFileURL(path.join(__dirname, '../scripts/compat/transition.js')));
  const documents = new Map(), hooks = new Map(), messages = [];
  const clone = data => JSON.parse(JSON.stringify(data));
  const gm = { id: 'gm', isGM: true, active: true, can: () => true };
  const player = { id: 'player', isGM: false, active: true, can: () => false };
  const other = { id: 'other', isGM: false, active: true, can: () => false };
  let id = 0, uses = 0, nativeSummons = 0, nativeEnchants = 0, nativeSceneWrites = 0, nativeEffects = 0;
  const localSummons = [], localEnchants = [], warnings = [], damageCalls = [];
  global.game = { user: player, users: Object.assign([gm, player, other], { activeGM: gm }), messages,
    actors: [], scenes: [], time: { worldTime: 100 }, i18n: { localize: key => key },
    settings: { get: (_scope, key) => key === 'autoCollapseChatTrays' ? 'manual' : false } };
  global.ui = { notifications: { warn: text => warnings.push(text) } };
  global.Hooks = { on(name, fn) { const entries = hooks.get(name) ?? []; entries.push(fn); hooks.set(name, entries); return fn; },
    off(name, fn) { hooks.set(name, (hooks.get(name) ?? []).filter(f => f !== fn)); },
    call: () => true, callAll(name, ...args) { for (const fn of hooks.get(name) ?? []) fn(...args); } };
  global.fromUuid = async uuid => documents.get(uuid) ?? null;
  global.fromUuidSync = uuid => documents.get(uuid) ?? null;
  const register = doc => { documents.set(doc.uuid, doc); return doc; };
  class Doc {
    constructor(uuid, name, kind) { this.uuid = uuid; this.id = uuid.split('.').at(-1); this.name = name; this.documentName = kind; this.flags = {}; register(this); }
    get isOwner() { return this.testUserPermission(game.user); }
    testUserPermission(user) { return Boolean(user.isGM || this.owner === user.id); }
    getFlag(scope, key) { return key.split('.').reduce((value, part) => value?.[part], this.flags[scope]); }
    async update(changes) { for (const [key, value] of Object.entries(changes)) {
      if (key.startsWith('flags.')) { const [, scope, name] = key.split('.'); this.flags[scope] ??= {}; this.flags[scope][name] = clone(value); }
      else this[key] = clone(value);
    } Hooks.callAll('updateChatMessage', this); return this; }
    async delete() { documents.delete(this.uuid); Hooks.callAll('deleteChatMessage', this); }
  }
  class Actor extends Doc {
    constructor(uuid, name, owner) { super(uuid, name, 'Actor'); this.owner = owner; this.effects = new Map();
      this.prototypeToken = { actorLink: false }; this.hp = 100; game.actors.push(this); }
    async applyDamage(damages, options) {
      assert.equal(game.user.isGM, true); assert.equal(options.origin.documentName, 'ChatMessage');
      assert.equal(options.originatingMessage, options.origin);
      assert.equal(damages[0].properties instanceof Set, true);
      damageCalls.push({ uuid: this.uuid, options, damages });
      this.hp -= damages.reduce((sum, d) => sum + d.value * options.multiplier, 0); return this;
    }
  }
  class Item extends Doc { constructor(uuid, name, actor) { super(uuid, name, 'Item'); this.actor = actor; this.owner = actor.owner; } }
  class Token extends Doc { constructor(uuid, name, scene, actor) { super(uuid, name, 'Token'); this.parent = scene; this.actor = actor; this.owner = actor.owner; } }
  class Scene extends Doc {
    constructor(uuid, name) { super(uuid, name, 'Scene'); this.tokens = []; game.scenes.push(this); }
    async createEmbeddedDocuments(name, data, options) {
      assert.equal(game.user.isGM, true, 'denied player create must never reach native mutation');
      nativeSceneWrites++;
      return data.map(row => Object.assign(new Doc(`${this.uuid}.${name}.${++id}`, row.name, name), clone(row), { options }));
    }
  }
  class Region {
    constructor(data, { parent }) { this.data = data; this.parent = parent; }
    canUserModify(user) { return user.isGM; }
  }
  class Message extends Doc {
    static applyMode(data, mode) { assert.equal(mode, 'gm'); data.blind = false; if (!data.whisper?.length) data.whisper = game.users.filter(u => u.isGM).map(u => u.id); return data; }
    constructor(data) { super(`ChatMessage.${++id}`, 'Chat', 'ChatMessage'); Object.assign(this, clone(data)); this.author = game.user; this.owner = game.user.id; this.system ??= {}; messages.push(this); }
    static async create(data) { const doc = new Message(data); Hooks.callAll('createChatMessage', doc); return doc; }
    static getSpeaker({ actor }) { return { actor: actor.id }; }
  }
  global.ChatMessage = Message;
  class Activity {
    constructor(data, { parent }) { this.parent = this.item = parent; this.actor = parent.actor;
      Object.assign(this, clone(data)); this.id = this._id; this.uuid = `${parent.uuid}.Activity.${this.id}`; }
    toObject() { return { _id: this.id, type: this.type, profiles: clone(this.profiles ?? []), effects: clone(this.effects ?? []), summon: clone(this.summon ?? {}), power: this.power ?? 1 }; }
    shouldHideChatButton(button) { return button.action === 'placeTemplate' && !game.user.can('REGION_CREATE'); }
    async use() { uses++; }
  }
  class Summon extends Activity {
    get canSummon() { return game.user.can('TOKEN_CREATE') && (game.user.isGM || game.settings.get('dnd5e', 'allowSummoning')); }
    async queryActor() { this.queries = (this.queries ?? 0) + 1; return this.profiles[0].uuid; }
    async getPlacement() { this.placementsAsked = (this.placementsAsked ?? 0) + 1; return [{ x: 123, y: 456, elevation: 10, level: 'floor', prototypeToken: { circular: this }, index: { total: 0, unique: 0 } }]; }
    async _finalizeUsage(config, results) { results.summoned = await this.placeSummons(config.summons); return results; }
    async placeSummons(options) {
      nativeSummons++;
      const source = await fromUuid(this.summon.mode === 'cr' ? await this.queryActor() : this.profiles[0].uuid);
      const placements = await this.getPlacement(source.prototypeToken, this.profiles[0], options);
      assert.equal(game.user.isGM || source.isOwner, true);
      const created = placements.map(p => Object.assign(new Token(`Scene.saved.Token.${++id}`, source.name, canvas.scene, source), p));
      Hooks.callAll('dnd5e.postSummon', this, this.profiles[0], created, options); return created;
    }
  }
  class Enchant extends Activity {
    async applyEnchantment(profile, item, options) {
      assert.equal(game.user.isGM || item.isOwner, true);
      nativeEnchants++; this.lastStrict = options.strict;
      const effect = Object.assign(new Doc(`${item.uuid}.ActiveEffect.${++id}`, profile, 'ActiveEffect'), { parent: item,
        system: { origin: { activity: this.uuid, message: options.chatMessage?.uuid } } });
      Hooks.callAll('dnd5e.applyEnchantment', item, effect, { activity: this, chatMessage: options.chatMessage }); return effect;
    }
  }
  class DamageRoll { constructor(total, type) { this.total = total; this.options = { type, properties: ['mgc'] }; } }
  global.CONFIG = { DND5E: { activityTypes: { summon: { documentClass: Summon }, enchant: { documentClass: Enchant }, damage: { documentClass: Activity } } },
    Scene: { documentClass: Scene }, Region: { documentClass: Region }, Dice: { DamageRoll } };
  global.dnd5e = { dice: { aggregateDamageRolls: rolls => rolls } };
  global.foundry = { documents: { modifyBatch: async operations => {
    assert.equal(game.user.isGM, true); nativeEffects++;
    return operations.map(op => {
      assert.equal(op.parent.documentName, 'Actor');
      return (op.data ?? op.updates).map(data => Object.assign(new Doc(`${op.parent.uuid}.ActiveEffect.${++id}`, data.name, 'ActiveEffect'), { parent: op.parent, data }));
    });
  } } };
  global.document = { createElement(name) {
    if (name === 'effect-application') return { async _prepareEffectData(effect, actor) {
      assert.equal(game.user.isGM, true);
      return { action: 'create', data: { name: effect.name, disabled: false, flags: { dnd5e: { dependentOn: this.chatMessage.system.concentration } },
        system: { origin: { activity: this.chatMessage.getAssociatedActivity().uuid, message: this.chatMessage.uuid }, targetUuid: actor.uuid } } };
    } };
    return {};
  } };
  const scene = new Scene('Scene.saved', 'Arena');
  global.canvas = { ready: true, scene, tokens: { controlled: [] } };
  const caster = new Actor('Actor.caster', 'Caster', player.id);
  const enemy = new Actor('Actor.enemy', 'Enemy', gm.id);
  const secondEnemy = new Actor('Scene.saved.Token.two.Actor.enemy', 'Enemy copy', gm.id);
  const template = new Actor('Actor.template', 'Summon template', gm.id);
  const castingItem = new Item('Actor.caster.Item.spell', 'Spell', caster);
  const targetItem = new Item('Actor.enemy.Item.weapon', 'Sword', enemy);
  const one = new Token('Scene.saved.Token.one', 'Enemy', scene, enemy);
  const two = new Token('Scene.saved.Token.two', 'Enemy copy', scene, secondEnemy);
  const linked = new Token('Scene.saved.Token.linked', 'Enemy linked copy', scene, enemy);
  const owned = new Token('Scene.saved.Token.owned', 'Caster', scene, caster);
  const activity = register(new Summon({ _id: 'summon', type: 'summon', summon: { mode: 'fixed' }, profiles: [{ _id: 'profile', uuid: template.uuid }] }, { parent: castingItem }));
  const enchant = register(new Enchant({ _id: 'enchant', type: 'enchant', effects: [{ _id: 'bless' }] }, { parent: castingItem }));
  const effectActivity = register(new Activity({ _id: 'effects', type: 'damage', effects: [{ _id: 'slow' }] }, { parent: castingItem }));
  const usage = await Message.create({});
  usage.getAssociatedActivity = () => activity; usage.getAssociatedActor = () => caster;
  const effectMessage = await Message.create({});
  effectMessage.getAssociatedActivity = () => effectActivity; effectMessage.getAssociatedActor = () => caster;
  const effect = new Doc('Actor.caster.Item.spell.ActiveEffect.slow', 'Slow', 'ActiveEffect');
  effectMessage.system.getEffects = async () => [effect];
  const enchantMessage = await Message.create({});
  enchantMessage.getAssociatedActivity = () => enchant; enchantMessage.getAssociatedActor = () => caster;
  Hooks.on('dnd5e.postSummon', (_activity, _profile, tokens) => { if (!game.user.isGM) localSummons.push(tokens); });
  Hooks.on('dnd5e.applyEnchantment', (_item, effect) => { if (!game.user.isGM) localEnchants.push(effect); });
  const adapter = createTransitionCompatibility({ moduleId: 'dio-combat-hud' }); adapter.ready(); adapter.install();
  const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
  const latest = () => messages.filter(m => m.flags['dio-combat-hud']?.actionRequest).at(-1);
  const action = card => card.flags['dio-combat-hud']?.actionRequest;
  const approve = async card => { game.user = gm; await adapter.applyAction(card); game.user = player; await flush(); };
  const cancel = async card => { const data = clone(action(card)); data.state = 'cancelled'; await card.update({ 'flags.dio-combat-hud.actionRequest': data }); await flush(); };
  const rows = (...docs) => docs.map(d => ({ uuid: d.uuid, name: d.name, actorUuid: d.actor?.uuid ?? null }));

  assert.equal(activity.canSummon, true, 'permission gate exposes a request rather than granting TOKEN_CREATE');
  assert.equal(player.can('TOKEN_CREATE'), false);
  assert.equal(effectActivity.shouldHideChatButton({ action: 'placeTemplate' }), false, 'foreign creation gate must leave the request button visible');
  await activity.use();
  const result = { message: usage };
  const summonPromise = activity._finalizeUsage({ summons: { profile: 'profile' } }, result);
  await flush(); const summonCard = latest();
  assert.equal(action(summonCard).messageUuid, usage.uuid);
  assert.equal(nativeSummons, 0, 'request must precede mutation');
  assert.equal(action(summonCard).payload.placements[0].prototypeToken, undefined, 'no circular Documents in persisted placement');
  assert.deepEqual(summonCard.whisper, [gm.id]);
  assert.equal(summonCard.blind, false, 'requester retains access to the private GM request');
  canvas.scene = new Scene('Scene.other', 'Other'); game.user = gm;
  await assert.rejects(adapter.applyAction(summonCard), /SceneRequired/);
  assert.equal(action(summonCard).state, 'pending'); assert.equal(nativeSummons, 0);
  canvas.scene = scene; await approve(summonCard); await summonPromise;
  assert.equal(result.summoned[0].x, 123); assert.equal(result.summoned[0].y, 456);
  assert.equal(result.summoned[0].elevation, 10); assert.equal(result.summoned[0].level, 'floor');
  assert.equal(nativeSummons, 1); assert.equal(uses, 1, 'Activity.use / resources must not be replayed');
  assert.equal(localSummons.length, 1, 'Midi observer must receive the returned tokens on the originating client');
  await approve(summonCard); assert.equal(nativeSummons, 1, 'second GM click must do nothing');
  assert.equal(activity.placementsAsked, 1, 'player placement chosen exactly once');

  const enchantPromise = enchant.applyEnchantment('bless', targetItem, { chatMessage: enchantMessage, strict: false });
  await flush(); const enchantCard = latest(); assert.equal(nativeEnchants, 0);
  await approve(enchantCard); const enchanted = await enchantPromise;
  assert.equal(enchanted.parent, targetItem); assert.equal(nativeEnchants, 1); assert.equal(localEnchants[0], enchanted);
  assert.equal(enchanted.system.origin.message, enchantMessage.uuid);
  assert.equal(action(enchantCard).state, 'applied');

  const effectsPromise = adapter.requestAction('effects', effectActivity, effectMessage, rows(one, two, linked, owned), {
    effectUuids: [effect.uuid], effectNames: [effect.name]
  });
  await flush(); const effectsCard = latest(); assert.equal(nativeEffects, 0);
  await approve(effectsCard); const effectUuids = await effectsPromise;
  assert.equal(effectUuids.length, 3, 'linked shared actors once, unlinked exact actors separately');
  assert.deepEqual(effectUuids.map(uuid => documents.get(uuid).parent.uuid), [enemy.uuid, secondEnemy.uuid, caster.uuid]);
  assert.equal(documents.get(effectUuids[0]).data.system.origin.message, effectMessage.uuid);

  effectMessage.rolls = [new DamageRoll(12, 'fire')];
  const damages = [{ properties: new Set(['mgc']), type: 'fire', value: 12 }];
  const damagePromise = adapter.requestAction('damage', effectActivity, effectMessage, rows(one, two), {
    damages, options: [{ multiplier: .5, ignore: { resistance: new Set(['fire']) } }, { multiplier: 1 }]
  });
  await flush(); enemy.hp = 80; await approve(latest()); await damagePromise;
  assert.equal(enemy.hp, 74, 'calculate damage against HP at confirmation, not a stale HP snapshot');
  assert.equal(secondEnemy.hp, 88);
  assert.equal(damageCalls[0].options.ignore.resistance instanceof Set, true);
  assert.equal(damageCalls[0].options.ignore.resistance.has('fire'), true);

  const areaData = [{ name: 'Spell area', shapes: [{ type: 'rectangle', x: 500, y: 600, width: 200, height: 300 }], levels: ['floor'],
    flags: { dnd5e: { activity: effectActivity.uuid }, 'dio-combat-hud': { areaHeight: 20 } } }];
  const areaPromise = scene.createEmbeddedDocuments('Region', areaData, { dnd5e: { marker: true } });
  await flush(); assert.equal(nativeSceneWrites, 0); await approve(latest()); const regions = await areaPromise;
  assert.deepEqual(regions[0].shapes, areaData[0].shapes); assert.deepEqual(regions[0].levels, ['floor']);
  assert.equal(regions[0].flags['dio-combat-hud'].areaHeight, 20); assert.equal(nativeSceneWrites, 1);

  const cancelPromise = enchant.applyEnchantment('bless', targetItem, { chatMessage: enchantMessage });
  const cancelRejection = assert.rejects(cancelPromise, /cancelled/);
  await flush(); await cancel(latest()); await cancelRejection; assert.equal(nativeEnchants, 1);

  const duplicateA = adapter.requestAction('effects', effectActivity, effectMessage, rows(one), { effectUuids: [effect.uuid], effectNames: [effect.name] });
  const duplicateB = adapter.requestAction('effects', effectActivity, effectMessage, rows(one), { effectUuids: [effect.uuid], effectNames: [effect.name] });
  const rejectedA = assert.rejects(duplicateA, /cancelled/), rejectedB = assert.rejects(duplicateB, /cancelled/);
  await flush(); const duplicateCard = latest();
  assert.equal(messages.filter(m => action(m)?.state === 'pending').length, 1, 'identical pending requests share one card');
  await adapter.cancelActions({ itemCardUuid: effectMessage.uuid }); await Promise.all([rejectedA, rejectedB]);
  assert.equal(action(duplicateCard).state, 'cancelled');

  const stale = adapter.requestAction('effects', effectActivity, effectMessage, rows(one), { effectUuids: [effect.uuid], effectNames: [effect.name] });
  const staleRejected = assert.rejects(stale, /cancelled/);
  await flush(); const staleCard = latest(); effectActivity.power = 2; game.user = gm;
  await assert.rejects(adapter.applyAction(staleCard), /SourceChanged/); game.user = player;
  assert.equal(action(staleCard).state, 'pending'); await cancel(staleCard); await staleRejected; effectActivity.power = 1;

  const wrongActor = adapter.requestAction('effects', effectActivity, effectMessage, rows(two), { effectUuids: [effect.uuid], effectNames: [effect.name] });
  const wrongActorRejected = assert.rejects(wrongActor, /cancelled/);
  await flush(); const wrongCard = latest(); two.actor = enemy; game.user = gm;
  await assert.rejects(adapter.applyAction(wrongCard), /TargetChanged/); game.user = player;
  await cancel(wrongCard); await wrongActorRejected; two.actor = secondEnemy;

  const partial = adapter.requestAction('damage', effectActivity, effectMessage, rows(one, two), {
    damages, options: [{ multiplier: 1 }, { multiplier: 1 }]
  }); const partialRejected = assert.rejects(partial, /mid-operation/);
  await flush(); const partialCard = latest(), prior = enemy.hp;
  const nativeDamage = secondEnemy.applyDamage; secondEnemy.applyDamage = async () => { throw new Error('mid-operation'); };
  await approve(partialCard); await partialRejected;
  assert.equal(enemy.hp, prior - 12); assert.equal(action(partialCard).state, 'failed');
  await approve(partialCard); assert.equal(enemy.hp, prior - 12, 'partial failure is terminal, never retries earlier targets');
  secondEnemy.applyDamage = nativeDamage;

  game.user = other;
  await assert.rejects(adapter.requestAction('effects', effectActivity, effectMessage, rows(one), { effectUuids: [effect.uuid], effectNames: [effect.name] }), /SourcePermission/);
  game.user = player;
  // Capture must suppress the native handler synchronously, before a mixed
  // owned/foreign set could partly apply. The original component choices survive.
  const listeners = [];
  const component = { tagName: 'EFFECT-APPLICATION', targetList: { targets: [owned.uuid, one.uuid] },
    effects: [effect], effectChecked: uuid => uuid === effect.uuid };
  const button = { disabled: false, closest: selector => selector.includes('effect-application') ? component : null };
  const root = { querySelectorAll: () => [], querySelector: selector => selector === 'effect-application' ? component : null,
    addEventListener: (name, fn, capture) => listeners.push({ name, fn, capture }) };
  adapter.renderChat(effectMessage, root);
  let stopped = false, prevented = false;
  listeners.find(e => e.capture).fn({ target: { closest: selector => selector.includes('applyDamage') ? button : null },
    preventDefault: () => { prevented = true; }, stopImmediatePropagation: () => { stopped = true; } });
  assert.equal(stopped, true); assert.equal(prevented, true); assert.equal(button.disabled, true);
  await flush(); const captured = latest(); assert.deepEqual(action(captured).targets.map(t => t.uuid), [owned.uuid, one.uuid]);
  await approve(captured); await flush(); assert.equal(button.disabled, false);

  // A consumed last Item is reconstructed by the native message API, rather
  // than being treated as a permission error or used/consumed again.
  documents.delete(effectActivity.uuid);
  const consumed = adapter.requestAction('effects', effectActivity, effectMessage, rows(one), {
    effectUuids: [effect.uuid], effectNames: [effect.name]
  });
  await flush(); await approve(latest()); await consumed; register(effectActivity);

  // Automatic area creation keeps the exact usage message through the public
  // pre-create hook, even though Scene.createEmbeddedDocuments has no message arg.
  effectActivity._finalizeUsage = async function(_config, results) {
    const data = clone(areaData);
    Hooks.callAll('dnd5e.createMeasuredTemplate', this, data);
    results.templates = await scene.createEmbeddedDocuments('Region', data);
    return results;
  };
  // A new configured subclass represents the normal method present at install.
  class AreaActivity extends Activity {
    async _finalizeUsage(config, results) { return effectActivity._finalizeUsage.call(this, config, results); }
  }
  CONFIG.DND5E.activityTypes.area = { documentClass: AreaActivity };
  const areaActivity = register(new AreaActivity({ _id: 'area', type: 'area' }, { parent: castingItem }));
  const areaMessage = await Message.create({});
  areaMessage.getAssociatedActor = () => caster; areaMessage.getAssociatedActivity = () => areaActivity;
  areaData[0].flags.dnd5e.activity = areaActivity.uuid; adapter.install();
  const automaticArea = areaActivity._finalizeUsage({}, { message: areaMessage });
  await flush(); const automaticCard = latest(); assert.equal(action(automaticCard).messageUuid, areaMessage.uuid);
  await approve(automaticCard); assert.equal((await automaticArea).templates.length, 1);

  // No-GM requests remain reviewable/cancellable; no client tries a foreign write.
  const previousGM = game.users.activeGM; game.users.activeGM = null; gm.active = false;
  const absent = adapter.requestAction('effects', effectActivity, effectMessage, rows(one), { effectUuids: [effect.uuid], effectNames: [effect.name] });
  const absentRejected = assert.rejects(absent, /cancelled/);
  await flush(); const absentCard = latest(); assert.equal(action(absentCard).state, 'pending');
  assert.equal(warnings.some(w => /NoGM/.test(w)), true); await cancel(absentCard); await absentRejected;
  game.users.activeGM = previousGM; gm.active = true;

  // A client disconnect cannot be approved as though its awaited continuation
  // were still live. Source/target review failures occur before any write.
  const disconnected = adapter.requestAction('effects', effectActivity, effectMessage, rows(one), { effectUuids: [effect.uuid], effectNames: [effect.name] });
  const disconnectedRejected = assert.rejects(disconnected, /cancelled/);
  await flush(); const disconnectedCard = latest(); player.active = false; game.user = gm;
  await assert.rejects(adapter.applyAction(disconnectedCard), /SourcePermission/);
  game.user = player; player.active = true; await cancel(disconnectedCard); await disconnectedRejected;

  // Native permissions still pass through; CR selection is not prompted twice.
  const priorSettings = game.settings.get, priorCan = player.can, priorOwner = template.owner;
  game.settings.get = (_scope, key) => key === 'allowSummoning' ? true : priorSettings(_scope, key);
  player.can = key => key === 'TOKEN_CREATE'; template.owner = player.id;
  activity.summon.mode = 'cr'; const priorQueries = activity.queries ?? 0, priorCards = messages.length;
  await activity.placeSummons({ profile: 'profile' });
  assert.equal(activity.queries, priorQueries + 1); assert.equal(messages.length, priorCards);
  assert.equal(Object.hasOwn(activity, 'queryActor'), false, 'per-invocation source choice is restored');
  game.settings.get = priorSettings;
  // A disabled player summoning policy remains a GM request even with TOKEN_CREATE.
  const policy = activity.placeSummons({ profile: 'profile' }); const policyRejected = assert.rejects(policy, /cancelled/);
  await flush(); assert.equal(action(latest()).state, 'pending'); await cancel(latest()); await policyRejected;
  player.can = priorCan; template.owner = priorOwner; activity.summon.mode = 'fixed';

  // The native RecordedTargets getter is an Iterator, and excludes unchecked
  // foreign pills. Never read all <option>s and accidentally apply to those too.
  const damageListeners = [], cyclicMessage = {}; cyclicMessage.self = cyclicMessage;
  const damageComponent = { tagName: 'DAMAGE-APPLICATION', damages, targetList: {
    get targets() { return [one.uuid].values(); }, querySelectorAll: () => [{ value: one.uuid }, { value: two.uuid }]
  }, getMergedOptions: () => ({ originatingMessage: cyclicMessage, multiplier: .5, ignore: { resistance: new Set(['fire']) } }) };
  const damageButton = { disabled: false, closest: selector => selector.includes('damage-application') ? damageComponent : null };
  const damageRoot = { querySelectorAll: () => [], querySelector: () => component,
    addEventListener: (_name, fn, capture) => damageListeners.push({ fn, capture }) };
  adapter.renderChat(effectMessage, damageRoot);
  damageListeners.find(e => e.capture).fn({ target: { closest: selector => selector.includes('applyDamage') ? damageButton : null },
    preventDefault() {}, stopImmediatePropagation() {} });
  await flush(); const damageCapture = latest();
  assert.deepEqual(action(damageCapture).targets.map(t => t.uuid), [one.uuid]);
  assert.equal(action(damageCapture).payload.options[0].originatingMessage, undefined, 'no serialized ChatMessage per target');
  assert.deepEqual(action(damageCapture).payload.options[0].ignore.resistance.dioTransitionSet, ['fire']);
  await approve(damageCapture); await flush(); assert.equal(damageButton.disabled, false);

  // Additional native tray is confined to native usage cards; a Midi-owned
  // card already has its workflow/socket effect application.
  const appended = [];
  const hiddenRoot = { querySelectorAll: () => [], querySelector: () => null, appendChild: c => appended.push(c), addEventListener() {} };
  effectMessage.system.midi = { hasEffects: true }; adapter.renderChat(effectMessage, hiddenRoot); await flush();
  assert.equal(appended.length, 0); delete effectMessage.system.midi;
  adapter.renderChat(effectMessage, hiddenRoot); await flush(); assert.equal(appended.length, 1);
  assert.deepEqual(appended[0].effects, [effect]);

  const conc = new Doc('Actor.caster.ActiveEffect.conc', 'Concentration', 'ActiveEffect'); conc.disabled = true;
  caster.effects.set(conc.id, conc); effectMessage.system.concentration = conc.id;
  const ended = adapter.requestAction('effects', effectActivity, effectMessage, rows(one), { effectUuids: [effect.uuid], effectNames: [effect.name] });
  const endedRejected = assert.rejects(ended, /cancelled/); await flush(); const endedCard = latest(); game.user = gm;
  await assert.rejects(adapter.applyAction(endedCard), /ConcentrationEnded/);
  game.user = player; await cancel(endedCard); await endedRejected; delete effectMessage.system.concentration;

  const snapshotCards = messages.length;
  await assert.rejects(scene.createEmbeddedDocuments('Region', [{ name: 'Unrelated manual region' }]), /denied player create/);
  assert.equal(messages.length, snapshotCards, 'arbitrary manual document writes are not promoted to GM requests');

  // A GM-owned existing operation bypasses delegation and creates no card.
  game.user = gm; const count = messages.length;
  await enchant.applyEnchantment('bless', targetItem, { chatMessage: enchantMessage }); assert.equal(messages.length, count);
  game.user = player;
  // Independent adapter instances share only ChatMessage events, not waiter
  // maps. A GM acknowledgement must wake the source client through its hook.
  game.user = gm;
  const gmAdapter = createTransitionCompatibility({ moduleId: 'dio-combat-hud' }); gmAdapter.ready();
  game.user = player;
  const crossClient = adapter.requestAction('effects', effectActivity, effectMessage, rows(one), {
    effectUuids: [effect.uuid], effectNames: [effect.name]
  });
  await flush(); const crossCard = latest(); game.user = gm; await gmAdapter.applyAction(crossCard);
  game.user = player; const crossUuids = await crossClient; assert.equal(crossUuids.length, 1);

  console.log('PASS: transition request/response, summon placement and local Midi hooks, enchantment results, mixed effects, damage Sets/current HP, areas, deduplication, abort/cancel, stale source/target, partial failure and synchronous chat capture. Modeled native APIs.');
})().catch(error => { console.error(error); process.exitCode = 1; });
