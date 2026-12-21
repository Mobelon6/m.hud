// Explicit, opt-in observation of the working configuration of one Activity.use.
// The caller installs hooks/wrappers only after verifying the live contracts.
// No registration or provider mutation here.
const nativeVersions=["5.3.3","6.0.5","6.1.2"];
function selection(c){
  if(!c||typeof c!=="object"||Array.isArray(c)||(c.action!=null&&typeof c.action!=="boolean")||
    typeof c.spellSlot!=="boolean"||!Array.isArray(c.resources)||
    c.resources.some(i=>!Number.isSafeInteger(i)||i<0)||
    c.resources.some((v,i)=>i>0&&v<=c.resources[i-1])||
    Object.keys(c).some(k=>!["action","spellSlot","resources"].includes(k)))return null;
  return Object.freeze({action:c.action===true,spellSlot:c.spellSlot,resources:Object.freeze([...c.resources])});
}
function context(activity){
  const item=activity?.item,actor=activity?.actor;
  const live=actor?.items?.get?.(item?.id),a=live?.system?.activities?.get?.(activity?.id);
  if(!item||!live||item===live||!a||a===activity||item.uuid!==live.uuid||
    activity.uuid!==a.uuid||item.actor!==actor)return null;
  return {actor,item,live,id:activity.id,uuid:activity.uuid};
}
export function createNativeInvocationTracker({environment,verifyNative,verifyMidi}={}){
  if(typeof environment!=="function"||typeof verifyNative!=="function")throw TypeError("Missing invocation adapters");
  const uses=new WeakMap();
  function path(activity,config,message){
    const env=environment(activity);
    if(!env||env.systemId!=="dnd5e"||!nativeVersions.includes(env.systemVersion)||
      env.foundryGeneration!==14||env.spellPointsActive!==false||config?.cause||config?.dioTimedCastStage||
      config?.consume?.spellPoints||config?.consume?.canUseSpellpoints||config?.spellPointsItem)return null;
    if(env.midiActive===false){
      if(config?.workflow||verifyNative({activity,config,message})!==true)return null;
      return "native";
    }
    // Older v14.0.17 matches simultaneous uses by UUID in its consumption
    // hooks. Do not treat it as the verified identity-scoped candidate.
    if(env.midiActive===true&&env.midiVersion==="14.7.4"&&["6.0.5","6.1.2"].includes(env.systemVersion)&&
      config?.workflow&&typeof config.workflow==="object"&&
      typeof verifyMidi==="function"&&verifyMidi({activity,config,message,workflow:config.workflow})===true)
      return "midi-14.7.4";
    return null;
  }
  function observe(activity,config,message){
    if(!config||typeof config!=="object"||!message||typeof message!=="object"||uses.has(config))return false;
    const c=context(activity),initial=selection(config.consume),kind=path(activity,config,message);
    if(!c||!initial||!kind)return false;
    uses.set(config,{...c,initial,kind,message,workflow:config.workflow??null,claimed:false});
    return true;
  }
  function match(activity,config,message,claim=null){
    const record=uses.get(config),c=context(activity);
    if(!record||(claim?record.claim!==claim:record.claimed)||!c||record.message!==message||
      record.actor!==c.actor||record.item!==c.item||record.live!==c.live||
      record.id!==c.id||record.uuid!==c.uuid||record.workflow!==(config.workflow??null)||
      path(activity,config,message)!==record.kind)return null;
    return record;
  }
  function claim(activity,config,message){
    const record=match(activity,config,message);
    if(!record)return null;
    record.claimed=true;
    record.claim=Object.freeze({initialConsume:record.initial,path:record.kind,workflow:record.workflow});
    return record.claim;
  }
  function peek(activity,config,message){
    const r=match(activity,config,message);
    return r?Object.freeze({initialConsume:r.initial,path:r.kind}):null;
  }
  return Object.freeze({observe,peek,claim,has:config=>uses.has(config),
    isCurrent:(activity,config,message,token)=>Boolean(token&&match(activity,config,message,token))});
}

// Native dialog context projection only: use a verified existing invocation
// gate. Never invent spell slots, change cost/config, or auto-select an empty
// slot. Returns a new options array or null (keep native presentation).
export function nativeEmptySlotOptions({activity,config,options,spellcasting,verified=false,policy}={}){
  if(verified!==true||policy!=="gm"||activity?.item?.type!=="spell"||
    activity.requiresSpellSlot!==true||activity.consumption?.spellSlot!==true||
    config?.cause||config?.dioTimedCastStage||config?.consume?.spellSlot!==true||config?.scaling===false||
    !Array.isArray(options)||!spellcasting)return null;
  const level=activity.item.system?.level,method=activity.item.system?.method;
  if(!Number.isSafeInteger(level)||level<1||level>9||!spellcasting[method])return null;
  const pools=activity.actor?.system?.spells;
  if(!pools)return null;
  let changed=false;
  const projected=options.map(o=>{
    const pool=pools[o?.value],model=spellcasting[pool?.type];
    // Only the base-level subset actually supported by native-exception.
    if(o?.disabled!==true||! /^(spell[1-9]|pact)$/.test(o.value)||!model||
       pool.level!==level||pool.value!==0||!Number.isSafeInteger(pool.max)||pool.max<=0||
       (spellcasting[method].exclusive?.spells&&method!==pool.type)||
       (model.exclusive?.slots&&method!==pool.type))return o;
    changed=true;
    return {...o,disabled:false,selected:false,requiresGM:true};
  });
  return changed?projected:null;
}
