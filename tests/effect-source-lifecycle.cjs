'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const text = fs.readFileSync(path.join(__dirname, '../scripts/main.js'), 'utf8');
function fn(name) {
  const m = text.match(new RegExp(`^(?:async )?function ${name}\\([^]*?^}`, 'm'));
  assert.ok(m, name); return m[0];
}
const documents = new Map();
const gm = { id: 'gm', isGM: true, isActiveGM: true, active: true };
const registry = { added: [], removed: [], add(e) { this.added.push(e.uuid); }, delete(e) { this.removed.push(e.uuid); } };
let copies = 0;
let nativeDeletes = 0;
const ctx = vm.createContext({
  console, queueMicrotask, Set, Map, Object, Number, Boolean,
  foundry: { utils: { deepClone: x => structuredClone(x) } },
  MODULE_ID: 'dio-combat-hud', PASSIVE_HUD_DISABLED_FLAG: 'passiveHudDisabled', EFFECT_EXPIRY_DISABLE_OPTION: 'dioCombatHudExpiryDisable', EFFECT_TIMER_FLAG: 'effectTimer',
  EFFECT_TIMER_UNITS: { seconds: {}, minutes: {} }, temporaryItemEffectTasks: new Map(),
  game: { user: gm, users: Object.assign(new Map([['gm',gm]]), { activeGM: gm }), combat: null, time: { worldTime: 100 } },
  CONFIG: { ActiveEffect: {} }, ActiveEffect: { registry },
  fromUuid: async uuid => documents.get(uuid), fromUuidSync: uuid => documents.get(uuid),
  collectionContents: x => Array.from(x?.values?.() ?? x ?? []),
  normalizedEffectTimerUnit: unit => unit, effectTimerUnitWithinBoundary: () => true,
  nativeEffectStart: () => ({ time: 100 }), clearLegacyEffectTimerFlag: async () => {},
  refreshNativeEffectDuration: e => e.duration, refreshVisibleEffectDurationTooltip: () => {}, scheduleRender: () => {},
  effectHasAdjustableDuration: () => false, effectMustBeDeletedWhenEnded: () => false,
  effectIsConcentrationLifecycle: () => false, customDnd5eSelectedStatusPropagationEnabled: () => false,
  canHudEffectAction: (a,e) => Boolean(a?.isOwner && e?.isOwner && documents.get(e.uuid) === e)
});
ctx.loadedActiveEffectsForTimerRegistry = () => [...documents.values()].filter(e => e.duration);
ctx.effectDurationSourceConfig = e => e.duration?.value > 0;
ctx.nativeEffectDurationInfo = e => ({ remaining: e.duration.remaining, unit: e.duration.units, expiry: e.duration.expiry ?? null });
for (const name of ['effectIsCurrentDocument','lifecycleAuthority','effectActor','isItemEnchantmentEffect','isPersistentItemEffect','activeEffectDurationRegistry',
  'effectDurationExpired','syncEffectTimerRegistryMembership','queueExpiredItemEffectDisable',
  'protectExpiredItemEffectFromDeletion','removeTemporaryItemCopy','finishTemporaryItemEffect',
  'temporaryItemEffect','writeNativeEffectDuration','expireEffectFromHud','togglePassiveEffectFromHud',
  'migrateItemSourceTimers']) vm.runInContext(fn(name),ctx);
function update(target, data) {
  // V14 permits an absent start block; a populated block needs numeric time.
  // Catch the previous nested-null reset before any simulated document write.
  assert.ok(!Object.hasOwn(data, 'start.time') || typeof data['start.time'] === 'number',
    'invalid nested start.time reset');
  assert.ok(!Object.hasOwn(data, 'start') || data.start === null || Number.isFinite(data.start?.time),
    'non-null start needs a finite time');
  for (const [key,value] of Object.entries(data)) {
    if (!key.includes('.')) { target[key] = structuredClone(value); continue; }
    const parts = key.split('.'); let obj = target;
    for (const part of parts.slice(0,-1)) obj = obj[part] ??= {};
    if (parts.at(-1).startsWith('-=')) delete obj[parts.at(-1).slice(2)];
    else obj[parts.at(-1)] = structuredClone(value);
  }
  target._source = { duration: structuredClone(target.duration), start: structuredClone(target.start) };
}
function actor(id) {
  return { documentName: 'Actor', uuid: `Actor.${id}`, isOwner: true, effects: new Map(),
    async createEmbeddedDocuments(_type, [data]) {
      copies++;
      const effect = { ...structuredClone(data), id: `copy-${copies}`, parent: this };
      effect.uuid = `${this.uuid}.ActiveEffect.${effect.id}`;
      effect._source = { duration: structuredClone(effect.duration) };
      effect.update = async delta => update(effect,delta);
      effect.delete = async () => { this.effects.delete(effect.id); documents.delete(effect.uuid); await ctx.finishTemporaryItemEffect(effect); };
      this.effects.set(effect.id,effect); documents.set(effect.uuid,effect); return [effect];
    }
  };
}
function source(a, id) {
  const item = { documentName: 'Item', uuid: `${a.uuid}.Item.${id}`, actor: a };
  const effect = { id: 'source', uuid: `${item.uuid}.ActiveEffect.source`, parent: item, actor: a,
    transfer: true, isOwner: true, disabled: false, duration: { value: 60, units: 'seconds', remaining: 50, expired: false },
    start: { time: 50 }, flags: {}, changes: [{ key: 'system.attributes.ac.bonus', mode: 2, value: '2' }],
    toObject() { return { _id: this.id, transfer: true, disabled: this.disabled, flags: structuredClone(this.flags),
      duration: structuredClone(this.duration), changes: structuredClone(this.changes), start: structuredClone(this.start) }; },
    async update(data) {
      update(this,data);
      // DnD5e 6's out-of-combat contract: duration.expired=true deletes the document,
      // including disabled Item definitions. Record that dangerous branch.
      if (data['duration.expired'] === true) { nativeDeletes++; documents.delete(this.uuid); }
    },
    async setFlag(scope,key,value) { await this.update({ [`flags.${scope}.${key}`]: value }); },
    async delete() { nativeDeletes++; documents.delete(this.uuid); }
  };
  effect._source = { duration: structuredClone(effect.duration) };
  documents.set(effect.uuid,effect); return effect;
}
(async () => {
  for (const id of ['character','npc','group-member','synthetic-token']) {
    const a = actor(id), e = source(a,'item');
    const original = structuredClone(e._source.duration);
    assert.equal(await ctx.writeNativeEffectDuration(e,30,'seconds',{ expiry: null }),true);
    assert.equal(copies,a.effects.size === 1 ? copies : -1);
    assert.equal(e.disabled,true,'source disabled so bonuses cannot apply twice');
    assert.deepEqual(e._source.duration,original,'source duration definition is preserved');
    const copy = documents.get(e.flags['dio-combat-hud'].temporaryHudCopy);
    assert.equal(copy.transfer,false);
    assert.equal(copy.disabled,false);
    assert.equal(copy.duration.value,30);
    assert.equal(copy.start.time,100);
    assert.deepEqual(copy.changes,e.changes);
    assert.equal(copy.flags['dio-combat-hud'].temporaryItemSource.uuid,e.uuid);
    assert.equal(copy.flags.dae.expiryMode,'delete');
    await ctx.writeNativeEffectDuration(e,20,'seconds',{ expiry: null });
    assert.equal(a.effects.size,1,'repeated edits reuse the one runtime copy');
    assert.equal(copy.duration.value,20);
    ctx.syncEffectTimerRegistryMembership(e);
    assert.ok(registry.removed.includes(e.uuid),'Item definition is not an expiring registry entry');
    ctx.syncEffectTimerRegistryMembership(copy);
    assert.ok(registry.added.includes(copy.uuid),'runtime copy participates in native countdown');
    await ctx.expireEffectFromHud(copy);
    assert.equal(a.effects.size,0);
    assert.equal(e.disabled,true,'expired temporary activation leaves source disabled');
    assert.equal(e.flags['dio-combat-hud'].temporaryHudCopy,undefined,'link cleared after copy deletion');
    await ctx.togglePassiveEffectFromHud(e);
    assert.equal(e.disabled,false,'ordinary passive toggle still works');
    assert.equal(e.start,null,'ordinary toggle must not start Item countdown');
    assert.equal(a.effects.size,0,'ordinary passive toggle does not manufacture a runtime copy');
    await ctx.expireEffectFromHud(e);
    assert.equal(documents.has(e.uuid),true,'manual expiry preserves original reusable definition');
    assert.equal(e.duration.expired,false,'disabled source never carries native delete trigger');
    assert.equal(e.duration.value,60);
  }
  assert.equal(nativeDeletes,0,'all original Item definitions survive');
  const a = actor('rollback'), e = source(a,'broken');
  a.createEmbeddedDocuments = async () => { throw new Error('simulated creation failure'); };
  await assert.rejects(() => ctx.writeNativeEffectDuration(e,20,'seconds'),/simulated creation failure/);
  assert.equal(e.disabled,false,'failed conversion restores passive activation');
  assert.equal(e.start.time,50,'failed conversion restores the original timer start');
  assert.equal(e.flags['dio-combat-hud']?.passiveHudDisabled,undefined,
    'failed conversion removes the temporary HUD suppression flag');
  const special = source(actor('enchant'),'applied'); special.isAppliedEnchantment = true;
  assert.equal(ctx.isPersistentItemEffect(special),false,'applied enchantment is distinguished from reusable definition');
  // dnd5e 6 distinguishes enchantment *definitions* from applied enchantments.
  // Both must be excluded: a non-applied type=enchantment cannot live on an Actor.
  const enchant = source(actor('definition'),'item'); enchant.type = 'enchantment';
  let attempted = 0;
  enchant.parent.actor.createEmbeddedDocuments = async () => { attempted++; return []; };
  assert.equal(ctx.isPersistentItemEffect(enchant),false,'enchantment definition is never an Actor timer source');
  assert.equal(await ctx.writeNativeEffectDuration(enchant,20,'seconds'),false,
    'manual duration change does not copy or mutate an enchantment');
  assert.equal(attempted,0,'enchantment is never submitted for Actor-level creation');
  assert.equal(enchant.disabled,false);
  assert.equal(enchant.start.time,50);
  assert.equal(enchant.flags['dio-combat-hud'],undefined);
  const opaque = source(actor('source-type'),'item'); opaque._source.type = 'enchantment';
  assert.equal(ctx.isPersistentItemEffect(opaque),false,'raw enchantment type is also excluded');
  // Reload migration: inactive/suppressed/expired definitions lose their start
  // as a whole; live definitions keep their remaining time on an Actor copy.
  documents.clear();
  const disabled = source(actor('disabled'),'item'); disabled.disabled = true;
  const suppressed = source(actor('suppressed'),'item'); suppressed.isSuppressed = true;
  const expired = source(actor('expired'),'item'); expired.duration.expired = true;
  const elapsed = source(actor('elapsed'),'item'); elapsed.duration.remaining = 0;
  const liveActor = actor('live'), live = source(liveActor,'item');
  const enchantOnLoad = source(actor('enchantment-on-load'),'item');
  enchantOnLoad.type = 'enchantment';
  const saved = [disabled,suppressed,expired,elapsed,live].map(e => structuredClone(e.changes));
  // An old, malformed base effect can also fail during creation. Migration must
  // report that effect while still migrating the valid ones and unblocking ready.
  const broken = source(actor('non-enchant-failure'),'item');
  broken.parent.actor.createEmbeddedDocuments = async () => [];
  const logged = [];
  const previousLog = ctx.console;
  ctx.console = { ...console, error: (...args) => logged.push(args) };
  await ctx.migrateItemSourceTimers();
  ctx.console = previousLog;
  assert.ok(logged.some(args => args[1] === broken.uuid), 'failed effect is logged by uuid');
  assert.equal(broken.disabled,false);
  assert.equal(broken.start.time,50);
  assert.equal(broken.flags['dio-combat-hud']?.passiveHudDisabled,undefined);
  assert.equal(enchantOnLoad.start.time,50,'startup migration leaves Item enchantment timer untouched');
  assert.equal(enchantOnLoad.disabled,false,'startup migration leaves Item enchantment enabled');
  assert.equal(enchantOnLoad.flags['dio-combat-hud'],undefined,'startup migration does not flag enchantment');
  for (const e of [disabled,suppressed,expired,elapsed,live]) {
    assert.equal(e.start,null);
    assert.equal(e.duration.value,60,'migration preserves duration definition');
    assert.equal(documents.has(e.uuid),true,'migration preserves Item definition');
  }
  assert.equal(liveActor.effects.size,1);
  const runtime = [...liveActor.effects.values()][0];
  assert.equal(runtime.duration.value,50,'migration preserves remaining time');
  assert.equal(runtime.start.time,100);
  const before = copies;
  await ctx.migrateItemSourceTimers();
  assert.equal(copies,before,'second reload does not create another runtime copy');
  [disabled,suppressed,expired,elapsed,live].forEach((e,i) => assert.deepEqual(e.changes,saved[i]));
  const queued = source(actor('queued'),'item'); queued.duration.expired = true;
  ctx.queueExpiredItemEffectDisable(queued);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(queued.start,null);
  assert.equal(queued.disabled,true);
  assert.equal(nativeDeletes,0);
  const initialActor=actor('initial'), initial=source(initialActor,'item');
  const nativeCreate=initialActor.createEmbeddedDocuments;
  let createdData;
  initialActor.createEmbeddedDocuments=async function(type, data) {
    createdData=structuredClone(data[0]);
    const result=await nativeCreate.call(this,type,data);
    result[0].update=async()=>{throw Error('unexpected second timer write');};
    return result;
  };
  assert.equal(await ctx.writeNativeEffectDuration(initial,13,'minutes',{expiry:null}),true);
  assert.equal(createdData.duration.value,13);
  assert.equal(createdData.duration.units,'minutes');
  assert.equal(createdData.duration.expiry,null);
  const partialActor=actor('partial'), partial=source(partialActor,'item');
  const nativeSetFlag=partial.setFlag;
  partial.setFlag=async function(...args){await nativeSetFlag.apply(this,args);throw Error('ambiguous binding');};
  await assert.rejects(()=>ctx.writeNativeEffectDuration(partial,9,'seconds'),/ambiguous binding/);
  assert.equal(partialActor.effects.size,0);
  assert.equal(partial.disabled,false);
  assert.equal(partial.start.time,50);
  assert.equal(partial.flags['dio-combat-hud'].temporaryHudCopy,undefined);
  const failActor=actor('failed-delete'), fail=source(failActor,'item');
  failActor.createEmbeddedDocuments=async function(type,data){const result=await nativeCreate.call(this,type,data);result[0].delete=async()=>{throw Error('delete failed');};return result;};
  fail.setFlag=async()=>{throw Error('binding failed');};
  await assert.rejects(()=>ctx.writeNativeEffectDuration(fail,7,'seconds'),/binding failed/);
  assert.equal(fail.disabled,true);
  assert.equal(failActor.effects.size,1);
  assert.equal(await ctx.writeNativeEffectDuration(fail,8,'seconds'),false,'unlinked copy blocks duplicate activation');
  assert.equal(failActor.effects.size,1);
  const vetoActor=actor('veto'), veto=source(vetoActor,'item');
  veto.update=async()=>{};
  await assert.rejects(()=>ctx.writeNativeEffectDuration(veto,8,'seconds'),/source changed/);
  assert.equal(veto.disabled,false);
  assert.equal(vetoActor.effects.size,0);
  const parallelActor=actor('parallel'), parallel=source(parallelActor,'item');
  assert.deepEqual(await Promise.all([ctx.writeNativeEffectDuration(parallel,20,'seconds'),ctx.writeNativeEffectDuration(parallel,40,'seconds')]),[true,true]);
  assert.equal(parallelActor.effects.size,1);
  assert.equal([...parallelActor.effects.values()][0].duration.value,40);
  // A command queued behind a native write must not run after permission loss.
  const queueActor=actor('queue-auth'), queuedSource=source(queueActor,'item');
  const nativeUpdate=queuedSource.update.bind(queuedSource);
  let release, entered, permitted=true;
  const barrier=new Promise(resolve=>{entered=resolve;});
  queuedSource.update=async delta=>{
    if (!release) {await new Promise(resolve=>{release=resolve;entered();});}
    return nativeUpdate(delta);
  };
  const first=ctx.writeNativeEffectDuration(queuedSource,20,'seconds');
  await barrier;
  const second=ctx.writeNativeEffectDuration(queuedSource,40,'seconds',{validate:()=>permitted});
  permitted=false;release();
  assert.equal(await first,true);assert.equal(await second,false);
  assert.equal([...queueActor.effects.values()][0].duration.value,20);
  assert.equal(ctx.temporaryItemEffectTasks.size,0);
  // A denied or superseded source-enable must not delete its runtime copy.
  const guardedActor=actor('guarded-copy'), guarded=source(guardedActor,'item');
  assert.equal(await ctx.writeNativeEffectDuration(guarded,20,'seconds'),true);
  const guardedCopy=[...guardedActor.effects.values()][0];
  assert.equal(await ctx.removeTemporaryItemCopy(guarded,()=>false),false);
  assert.equal(guardedActor.effects.size,1);
  guardedCopy.canUserModify=()=>false;
  assert.equal(await ctx.removeTemporaryItemCopy(guarded,()=>true),false);
  assert.equal(guardedActor.effects.size,1);
  guardedCopy.canUserModify=()=>true;
  assert.equal(await ctx.removeTemporaryItemCopy(guarded,()=>true),true);
  assert.equal(guardedActor.effects.size,0);
  const staleActor=actor('stale'), stale=source(staleActor,'item');
  source(staleActor,'item');
  assert.equal(await ctx.writeNativeEffectDuration(stale,20,'seconds'),false);
  assert.equal(staleActor.effects.size,0);
  console.log('PASS: Item definition/runtime-copy timers, no double bonuses, repeated edits, native registry, manual expiry, passive toggles, four actor contexts, failure rollback and applied enchantments.');
})().catch(error => { console.error(error); process.exitCode=1; });
