// Adapter for the restricted fixed native subset. It does not install a wrapper.
// verifyPath must be established by the actual integration (provider, native
// invocation, versions and permissions); no client DTO can establish that.
import {inspectNativeException,createNativeExceptionContinuation} from "./native-exception.js";
import {remainingCloneTargets,consumeRemainingOnClone} from "./native-remaining.js";
const owner=(document,user)=>document?.testUserPermission?.(user,"OWNER")===true;
function canonical(activity,activationTypes){
  const targets=activity?.consumption?.targets;
  if(!Array.isArray(targets)||targets.some(t=>t?.combatOnly))return null;
  const counted=activationTypes?.[activity.activation?.type]?.consume;
  return {action:Boolean(counted && counted.canConsume?.(activity)!==false),spellSlot:Boolean(activity.requiresSpellSlot&&activity.consumption?.spellSlot),
    resources:targets.map((_,i)=>i)};
}
function authorized(actor,activity,user,lookupUser){
  const item=activity?.item;
  if(!user?.id||user.isGM!==false||user.active!==true||lookupUser(user.id)!==user||
     !actor||activity?.actor!==actor||item?.actor!==actor||
     !owner(actor,user)||!owner(item,user))return false;
  const live=actor.items?.get?.(item.id),actual=live?.system?.activities?.get?.(activity.id);
  if(!live||live.uuid!==item.uuid||actual?.uuid!==activity.uuid||
     !owner(live,user))return false;
  for(const target of activity.consumption?.targets??[]){
    if(target.type==="material"||(target.type==="itemUses"&&target.target)){
      if(!owner(actor.items.get(target.target),user))return false;
    }
  }
  return true;
}
export function createNativeExceptionBinding({currentUser,lookupUser,verifyPath,readPolicies,readActivationTypes,verifyRemaining=null}={}){
  if([currentUser,lookupUser,verifyPath,readPolicies,readActivationTypes].some(fn=>typeof fn!=="function"))
    throw TypeError("Missing native integration adapters");
  const started=new WeakMap();
  function inspect(activity,config,user,side,initialConsume){
    const activationTypes=readActivationTypes();
    if(!activationTypes||!authorized(activity?.actor,activity,user,lookupUser)||
       verifyPath({activity,config,user,side})!==true)return null;
    const defaults=canonical(activity,activationTypes);
    if(!defaults)return null;
    const allowRemaining=typeof verifyRemaining==="function"&&verifyRemaining({activity,config,user,side})===true&&
      (side==="gm"||Boolean(remainingCloneTargets(activity)));
    return inspectNativeException(activity,config,{nativePath:true,providerFree:true,allowRemaining,
      policies:readPolicies(),activationTypes,initialConsume:initialConsume??defaults});
  }
  function inspectGM({request,sender,actor,activity}={}){
    // No original config or scope is trusted from the player. Rebuild only
    // the known canonical subset with a requested explicit slot.
    if(!request||actor!==activity?.actor||request.actorUuid!==actor?.uuid||
       request.activityUuid!==activity?.uuid)return null;
    const live=actor.items?.get?.(activity.item?.id);
    if(live?.system?.activities?.get?.(activity.id)!==activity)return null;
    const s=request.selection;
    if(!s||s.scaling!==0)return null;
    const config={consume:{action:s.action,spellSlot:s.spellSlot,resources:s.resources},scaling:0,
      spell:{slot:s.slot}};
    const plan=inspect(activity,config,sender,"gm");
    // Do not echo request.scope; equality is checked by the inbox as well.
    return plan&&plan.scope===request.scope?plan:null;
  }
  function capture({activity,usageConfig,messageConfig,initialConsume,originalConsume}={}){
    if(!usageConfig||typeof usageConfig!=="object"||typeof originalConsume!=="function"||
       !initialConsume||started.has(usageConfig))return null;
    const user=currentUser(),plan=inspect(activity,usageConfig,user,"requester",initialConsume);
    if(!plan)return null;
    // Keep the exact native invocation objects and the original consume
    // selection identity. A replacement during wait invalidates this call.
    const originalSelection=usageConfig.consume;
    const read=()=>currentUser()===user&&usageConfig.consume===originalSelection
      ?inspect(activity,usageConfig,user,"requester",initialConsume):null;
    const resume=createNativeExceptionContinuation({inspect:read,consume:consume=>{
      // Use the original usageConfig/messageConfig and this, preserving all
      // native stages/deltas. No second Activity.use or manual document write.
      usageConfig.consume=consume;
      return originalConsume.call(activity,usageConfig,messageConfig);
    },consumeRemaining:(consume,costs)=>consumeRemainingOnClone({activity,usageConfig,messageConfig,consume,costs,originalConsume})});
    const options=Object.freeze({scope:plan.scope,spendModes:plan.spendModes,
      validate:choice=>choice?.kind==="approve"&&plan.spendModes.includes(choice.spend)&&read()?.scope===plan.scope,
      execute:choice=>resume(plan.scope,choice)});
    const request=Object.freeze({options,selection:Object.freeze({actorUuid:activity.actor.uuid,
      activityUuid:activity.uuid,selection:plan.selection}),actorName:activity.actor.name,
      activityName:activity.name,approvals:plan.approvals});
    started.set(usageConfig,request);
    return request;
  }
  return Object.freeze({inspectGM,capture});
}
