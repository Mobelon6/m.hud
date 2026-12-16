'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
async function run(source, assert) {
  function fn(name) {
    const m=source.match(new RegExp('^(?:async )?function '+name+'\\([^]*?^}', 'm'));
    if(!m)throw Error('Missing function '+name);return m[0];
  }
  let checks=0;const eq=(a,b)=>{assert.equal(a,b);checks++;};
  const names=['nativeEffectDurationInfo','effectHasAdjustableDuration','effectDurationExpired','effectDurationDisplayText','adjustEffectDuration','canHudEffectDurationChange','migrateItemSourceTimers'];
  let writes=[],removed=0,rendered=0,allowRemove=true,result=true;
  const effects=[];
  const env={hudEffectDurationTasks:new Map(),EFFECT_TIMER_UNITS:{seconds:{},rounds:{}},normalizedEffectTimerUnit:u=>u,effectTimerAbbreviation:()=> 's',
    refreshNativeEffectDuration:e=>e.duration,isPersistentItemEffect:e=>Boolean(e.item),isItemEnchantmentEffect:()=>false,
    effectDurationSourceConfig:e=>e.duration,loadedActiveEffectsForTimerRegistry:()=>effects,
    game:{user:{isGM:true,isActiveGM:true}},MODULE_ID:'dio',EFFECT_EXPIRY_DISABLE_OPTION:'preserve',console:{error(){}},
    writeNativeEffectDuration:async(e,value,unit,opts)=>{writes.push({e,value,unit,opts});return result;},
    expireEffectFromHud:async()=>{removed++;return result;},scheduleRender:()=>{rendered++;},
    effectActor:e=>e.actor,effectIsCurrentDocument:e=>Boolean(e),
    canHudEffectAction:(_a,_e,k)=>k!=='remove'||allowRemove};
  const api=new Function(...Object.keys(env),names.map(fn).join('\n')+'\nreturn {'+names.join(',')+'};')(...Object.values(env));
  const effect=(remaining,expiry=null,expired=false)=>({duration:{value:60,units:'seconds',remaining,expiry,expired},_source:{duration:{value:60,units:'seconds',expiry}},disabled:false,start:{time:100}});
  for(const missing of [null,undefined,NaN,Infinity,'', '0']){
    const e=effect(missing);
    eq(api.nativeEffectDurationInfo(e).remaining,null);eq(api.effectDurationExpired(e),false);
    eq(api.effectHasAdjustableDuration(e),true);eq(api.effectDurationDisplayText(e),'');
    eq(api.canHudEffectDurationChange({},e,-1),false);eq(await api.adjustEffectDuration(e,-1),false);
  }
  eq(writes.length,0);eq(removed,0);
  const pending=effect(0,'sourceStart');
  eq(api.effectDurationExpired(pending),false);eq(api.nativeEffectDurationInfo(pending).remaining,0);
  eq(api.effectDurationDisplayText(pending),'0 s');
  eq(api.effectDurationExpired(effect(0,'sourceStart',true)),true);
  eq(api.effectDurationExpired(effect(0)),true);
  eq(api.effectDurationExpired(effect(0,'turnEnd')),false);
  const stale=effect(0,null);stale._source.duration.expiry='sourceStart';
  eq(api.nativeEffectDurationInfo(stale).expiry,null);eq(api.effectDurationExpired(stale),true);
  const eventFromSource=effect(0,undefined);delete eventFromSource.duration.expiry;eventFromSource._source.duration.expiry='turnEnd';
  eq(api.effectDurationExpired(eventFromSource),false);
  const live=effect(3,'sourceStart');
  eq(api.canHudEffectDurationChange({},live,-1),true);
  eq(await api.adjustEffectDuration(live,-1),true);eq(writes.at(-1).value,2);eq(writes.at(-1).opts.expiry,'sourceStart');
  result=false;eq(await api.adjustEffectDuration(live,1),false);eq(rendered,1);
  allowRemove=false;eq(api.canHudEffectDurationChange({},live,-3),false);
  result=true;eq(await api.adjustEffectDuration(live,-3),false);eq(removed,0);
  allowRemove=true;eq(await api.adjustEffectDuration(live,-3),true);eq(removed,1);
  eq(await api.adjustEffectDuration(live,NaN),false);
  eq(await api.adjustEffectDuration(effect(0,null,true),1),false);
  let updates=0;
  for(const e of [effect(null),effect(0,'sourceStart'),effect(0),effect(50)]){
    e.item=true;e.update=async()=>{updates++;};effects.push(e);
  }
  const oldWrites=writes.length;
  await api.migrateItemSourceTimers();
  eq(updates,1);eq(writes.length,oldWrites+1);eq(writes.at(-1).value,50);
  return checks;
}
run(fs.readFileSync(path.join(__dirname,'../scripts/main.js'),'utf8'),assert).then(n=>console.log('PASS native effect duration facts: '+n+' assertions')).catch(e=>{console.error(e);process.exitCode=1;});
