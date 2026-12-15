'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
async function run(source, assert) {
  const names=['effectIsCurrentDocument','queueDeleteEndedLifecycleEffect','queueExpiredItemEffectDisable','syncEffectTimerRegistryMembership','removeTemporaryItemCopy','finishTemporaryItemEffect'];
  const fn=n=>{const m=source.match(new RegExp('^(?:async )?function '+n+'\\([^]*?^}', 'm'));if(!m)throw Error(n);return m[0];};
  let checks=0;const eq=(a,b)=>{assert.equal(a,b);checks++;};
  const docs=new Map(), tasks=[], added=[], deleted=[], gm={id:'gm'}, actor={uuid:'Actor.a'};
  let authority=true, deletes=0, updates=0, boundary=true, resolveCopy;
  const registry={add:e=>added.push(e),delete:e=>deleted.push(e)};
  const env={game:{user:gm},MODULE_ID:'dio',TIMED_CAST_FLAG:'cast',PASSIVE_HUD_DISABLED_FLAG:'passive',EFFECT_EXPIRY_DISABLE_OPTION:'preserve',EFFECT_TIMER_UNITS:{seconds:{}},
    queueMicrotask:fn=>tasks.push(fn),console:{warn(){}},globalThis:{fromUuidSync:u=>docs.get(u),fromUuid:async u=>resolveCopy?await resolveCopy:docs.get(u)},
    lifecycleAuthority:()=>authority,effectActor:e=>e.actor,isPersistentItemEffect:e=>Boolean(e.item),isItemEnchantmentEffect:e=>Boolean(e.enchant),
    effectMustBeDeletedWhenEnded:e=>Boolean(e.lifecycle),effectDurationExpired:e=>Boolean(e.expired),activeEffectDurationRegistry:()=>registry,effectTimerUnitWithinBoundary:()=>boundary};
  const api=new Function(...Object.keys(env),names.map(fn).join('\n')+'\nreturn {'+names.join(',')+'};')(...Object.values(env));
  const effect=(uuid,props={})=>{const e={uuid,parent:actor,actor,flags:{dio:{}},duration:{value:60,units:'seconds'},async delete(){deletes++;docs.delete(uuid);},async update(){updates++;},...props};docs.set(uuid,e);return e;};
  const flush=async()=>{while(tasks.length)await tasks.shift()();};
  let e=effect('a',{disabled:true,lifecycle:true});
  api.queueDeleteEndedLifecycleEffect(e,'disabled');e.disabled=false;await flush();eq(deletes,0);
  e.disabled=true;api.queueDeleteEndedLifecycleEffect(e,'disabled');authority=false;await flush();eq(deletes,0);authority=true;
  api.queueDeleteEndedLifecycleEffect(e,'disabled');const replacement=effect('a',{disabled:true,lifecycle:true});await flush();eq(deletes,0);
  replacement.canUserModify=()=>false;api.queueDeleteEndedLifecycleEffect(replacement,'disabled');await flush();eq(deletes,0);
  replacement.canUserModify=()=>true;api.queueDeleteEndedLifecycleEffect(replacement,'disabled');api.queueDeleteEndedLifecycleEffect(replacement,'disabled');eq(tasks.length,1);await flush();eq(deletes,1);
  e=effect('cast',{expired:true,flags:{dio:{cast:{}}}});api.queueDeleteEndedLifecycleEffect(e,'timed-cast-expiry');e.expired=false;await flush();eq(deletes,1);
  e.expired=true;api.queueDeleteEndedLifecycleEffect(e,'timed-cast-expiry');await flush();eq(deletes,2);
  e=effect('item',{item:true,expired:true});api.queueExpiredItemEffectDisable(e);api.queueExpiredItemEffectDisable(e);eq(tasks.length,1);e.expired=false;await flush();eq(updates,0);
  e.expired=true;api.queueExpiredItemEffectDisable(e);authority=false;await flush();eq(updates,0);authority=true;
  api.queueExpiredItemEffectDisable(e);const item=effect('item',{item:true,expired:true});await flush();eq(updates,0);
  api.queueExpiredItemEffectDisable(item);await flush();eq(updates,1);
  eq(api.syncEffectTimerRegistryMembership(e),false);eq(deleted.at(-1),e);
  eq(api.syncEffectTimerRegistryMembership(item),false);eq(deleted.at(-1),item);
  e=effect('event',{duration:{expiry:'sourceStart'}});eq(api.syncEffectTimerRegistryMembership(e),true);eq(added.at(-1),e);
  e.duration={value:60,units:'seconds'};boundary=false;eq(api.syncEffectTimerRegistryMembership(e),true);eq(deleted.at(-1),e);boundary=true;
  e.isExpiryTrackable=false;eq(api.syncEffectTimerRegistryMembership(e),false);eq(deleted.at(-1),e);
  const sourceItem=effect('source',{item:true,flags:{dio:{temporaryHudCopy:'copy'}}});
  const copy=effect('copy',{flags:{dio:{temporaryItemSource:{uuid:'source'}}}});
  sourceItem.flags.dio.temporaryHudCopy='other';await api.removeTemporaryItemCopy(sourceItem);eq(deletes,2);
  sourceItem.flags.dio.temporaryHudCopy='copy';
  let resolve;resolveCopy=new Promise(r=>resolve=r);const p=api.removeTemporaryItemCopy(sourceItem);
  sourceItem.flags.dio.temporaryHudCopy='other';resolve(copy);await p;resolveCopy=null;eq(deletes,2);
  sourceItem.flags.dio.temporaryHudCopy='copy';await api.removeTemporaryItemCopy(sourceItem);eq(deletes,3);
  effect('copy');await api.finishTemporaryItemEffect(copy);eq(updates,1);
  docs.delete('copy');await api.finishTemporaryItemEffect(copy);eq(updates,2);
  return checks;
}
run(fs.readFileSync(path.join(__dirname,'../scripts/main.js'),'utf8'),assert).then(n=>console.log('PASS effect lifecycle races: '+n+' assertions')).catch(e=>{console.error(e);process.exitCode=1;});
