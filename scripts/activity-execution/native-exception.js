// Restricted native consumption exception planning; not a production hook.
import {nativeConsumptionFacts} from "./native-facts.js";
import {evaluateActivityPolicies} from "./policy.js";
const integer=n=>Number.isSafeInteger(n)&&n>=0;
const supported=["activityUses","itemUses","material"];
const keys=["action","spellSlot","resources"];
function selectionOf(config,count){
  const c=config?.consume;
  if(!c||typeof c!=="object"||Array.isArray(c)||Object.keys(c).some(k=>!keys.includes(k))||
    (c.action!=null&&typeof c.action!=="boolean")||typeof c.spellSlot!=="boolean"||!Array.isArray(c.resources)||
    c.resources.some(i=>!integer(i)||i>=count))return null;
  // Wire DTO sorts indices: never change the actual native calculation order.
  if(c.resources.some((v,i)=>i>0&&v<=c.resources[i-1]))return null;
  const slot=config.spell?.slot??null;
  if(slot!==null&&(typeof slot!=="string"||! /^(spell[1-9]|pact)$/.test(slot)))return null;
  if(c.spellSlot&&slot===null)return null;
  if(config.scaling!==undefined&&config.scaling!==0&&config.scaling!==false)return null;
  return {slot,scaling:0,action:c.action===true,spellSlot:c.spellSlot,resources:[...c.resources]};
}
function signature(target){
  if(!target||!supported.includes(target.type)||target.scaling?.mode||target.combatOnly)return null;
  const value=target.value;
  if(!(integer(value)||typeof value==="string"&&/^\d+$/.test(value.trim())&&integer(Number(value))))return null;
  if(target.target!=null&&typeof target.target!=="string")return null;
  return [target.type,target.target??"",Number(value)];
}
const key=f=>JSON.stringify([f.category,f.code,f.subject]);
export function inspectNativeException(activity,config,{
  nativePath=false,providerFree=false,policies,activationTypes,initialConsume,allowRemaining=false
}={}){
  if(nativePath!==true||providerFree!==true||config?.cause||config?.dioTimedCastStage||initialConsume===undefined)return null;
  const actor=activity?.actor,item=activity?.item;
  const live=actor?.items?.get?.(item?.id),liveActivity=live?.system?.activities?.get?.(activity?.id);
  if(!actor?.uuid||!item?.uuid||!activity?.uuid||!liveActivity||
     live.uuid!==item.uuid||liveActivity.uuid!==activity.uuid)return null;
  const targets=activity.consumption?.targets,liveTargets=liveActivity.consumption?.targets;
  if(!Array.isArray(targets)||!Array.isArray(liveTargets)||targets.length!==liveTargets.length)return null;
  const selection=selectionOf(config,targets.length);
  const counted=activationTypes?.[activity.activation?.type]?.consume;
  if(!selection||selection.action!==Boolean(counted && counted.canConsume?.(activity)!==false)||selection.spellSlot!==Boolean(activity.requiresSpellSlot&&activity.consumption?.spellSlot)||
     activity.requiresSpellSlot!==liveActivity.requiresSpellSlot||
     activity.consumption?.spellSlot!==liveActivity.consumption?.spellSlot)return null;
  if(selection.resources.length!==targets.length||
     selection.resources.some((index,n)=>index!==n)||
     activity.activation?.type!==liveActivity.activation?.type||
     activity.activation?.value!==liveActivity.activation?.value)return null;
  const signatures=selection.resources.map(index=>signature(targets[index]));
  if(signatures.some(s=>!s)||selection.resources.some((index,n)=>JSON.stringify(signature(liveTargets[index]))!==JSON.stringify(signatures[n])))return null;
  if(selection.spellSlot){
    const pool=actor.system?.spells?.[selection.slot];
    if(item.type!=="spell"||!integer(item.system?.level)||item.system.level<1||
       item.system.level!==live.system?.level||item.system.method!==live.system?.method||
       pool?.level!==item.system.level)return null;
  }
  // Both ends must see the same preparation state and policy.
  if(item.type!==live.type)return null;
  const observation=nativeConsumptionFacts(activity,config,{nativePath:true,activationTypes,initialConsume,includeCosts:true});
  if(observation.unresolved.length||observation.facts.some(f=>f.state==="unknown"))return null;
  const rows=observation.costs;
  if(rows.length!==selection.resources.length+Number(selection.spellSlot)+Number(selection.action)||
     rows.some(r=>!integer(r.required)||!integer(r.available)||r.selector===null)||
     new Set(rows.map(r=>r.subject)).size!==rows.length)return null;
  const policy=evaluateActivityPolicies({policies,facts:observation.facts,gmAvailable:true});
  if(policy.decision!=="request"||!policy.approvals.length)return null;
  const deficits=rows.filter(r=>r.required>r.available);
  const approved=new Set(policy.approvals.filter(f=>f.category!=="preparation").map(key));
  if(deficits.length!==approved.size||deficits.some(r=>!approved.has(key({...r,code:"insufficient"}))))return null;
  const skip=new Set(deficits.map(r=>r.selector));
  const consume={action:selection.action&&!skip.has("action"),spellSlot:selection.spellSlot&&!skip.has("spellSlot"),
    resources:selection.resources.filter(i=>!skip.has(i))};
  // A positive remainder is meaningful only on fixed divisible targets.
  // Empty slots and empty pools are still skipped; all sufficient costs stay.
  const partial=deficits.filter(r=>Number.isSafeInteger(r.selector)&&r.available>0);
  const remaining=allowRemaining===true&&partial.length?Object.freeze({
    consume:Object.freeze({action:consume.action,spellSlot:consume.spellSlot,
      resources:Object.freeze(selection.resources.filter(i=>!skip.has(i)||partial.some(r=>r.selector===i)))}),
    costs:Object.freeze(partial.map(r=>Object.freeze({index:r.selector,from:r.required,to:r.available})))
  }):null;
  // Scope is a canonical comparison, not a secret or a grant.
  const scope=JSON.stringify(["native-fixed-v4",Boolean(remaining),policy.approvals.map(key),observation.facts.find(f=>f.category==="preparation")?.state,actor.uuid,item.uuid,activity.uuid,selection,signatures,activity.activation?.type??null,activity.activation?.value??null,
    rows.map(r=>[r.category,r.subject,r.required,r.available,r.selector])]);
  if(scope.length>4096)return null;
  const spendModes=remaining?["skip-deficit","remaining"]:deficits.length?["skip-deficit"]:["native"];
  return Object.freeze({scope,spendModes:Object.freeze(spendModes),remaining,
    approvals:Object.freeze(policy.approvals.map(Object.freeze)),
    selection:Object.freeze({...selection,resources:Object.freeze(selection.resources)}),
    consume:Object.freeze({...consume,resources:Object.freeze(consume.resources)})});
}
// The caller must own the captured original native continuation.
export function createNativeExceptionContinuation({inspect,consume,consumeRemaining=null}={}){
  if(typeof inspect!=="function"||typeof consume!=="function")throw TypeError("Missing native continuation");
  let claimed=false;
  return async function resume(expectedScope,choice){
    if(claimed||choice?.kind!=="approve"||!["native","skip-deficit","remaining"].includes(choice.spend))return false;
    const plan=inspect();
    if(!plan||plan.scope!==expectedScope||!plan.spendModes.includes(choice.spend))return false;
    if(choice.spend==="remaining"){
      if(!plan.remaining||typeof consumeRemaining!=="function")return false;
      claimed=true;
      return consumeRemaining({...plan.remaining.consume,resources:[...plan.remaining.consume.resources]},plan.remaining.costs);
    }
    claimed=true;
    return consume({...plan.consume,resources:[...plan.consume.resources]});
  };
}
