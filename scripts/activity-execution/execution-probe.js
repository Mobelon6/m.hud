// Manual E2E acceptance only. Never imported by main.js.
// The only eligible actor is the disposable fixture explicitly created below.
import {createActivityExecution} from "./execution.js";
import {installNativeConsumptionBridge} from "./native-bridge.js";
export const EXECUTION_PROBE_QUERY="dio-combat-hud.activityExecutionProbe";
const namespace="dio-combat-hud",flag="executionProbe";
const baseline=[1,3],equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function environment(host){
  const game=host.game;
  return {systemId:game?.system?.id,systemVersion:game?.system?.version,
    foundryGeneration:Number(game?.release?.generation),midiActive:Boolean(game?.modules?.get("midi-qol")?.active),
    spellPointsActive:Boolean(game?.modules?.get("spellpoints")?.active)};
}
function safeWorld(host,disposableWorld){
  const game=host.game,env=environment(host);
  if(disposableWorld!==true||game?.ready!==true||!game.user||env.systemId!=="dnd5e"||
     !["5.3.3","6.0.5"].includes(env.systemVersion)||env.foundryGeneration!==14||
     !game.modules||[...game.modules.values()].some(m=>m.active&&m.id!==namespace)||
     game.combats?.some(c=>c.started))throw Error("Use a disposable Foundry 14 DnD5e 5.3.3/6.0.5 world, only HUD active, no combat");
  return game;
}
export async function createExecutionProbeFixture(host=globalThis,{disposableWorld=false,playerId}={}){
  const game=safeWorld(host,disposableWorld),player=game.users.get(playerId);
  if(game.user!==game.users.activeGM||player?.isGM!==false||player.active!==true)throw Error("Active GM and connected player required");
  const uid=()=>host.foundry.utils.randomID(),nonce=uid(),itemId=uid(),materialId=uid(),activityId=uid();
  const data={name:"DIO E2E "+nonce,type:"npc",ownership:{default:0,[playerId]:3},
    flags:{[namespace]:{[flag]:{nonce,playerId,itemId,materialId,activityId}}},items:[
      {_id:itemId,type:"feat",name:"DIO E2E charges",system:{uses:{max:"5",spent:4,recovery:[]},activities:{
        [activityId]:{_id:activityId,type:"utility",name:"DIO E2E use",activation:{type:"action",value:1},
          consumption:{spellSlot:false,targets:[{type:"itemUses",value:"2"},{type:"material",target:materialId,value:"1"}]}}}}},
      {_id:materialId,type:"loot",name:"DIO E2E material",system:{quantity:3}}
    ]};
  const actor=await host.CONFIG.Actor.documentClass.create(data,{keepId:true});
  if(!actor?.id)throw Error("Fixture creation failed");
  return {actorId:actor.id,nonce};
}
export function resolveExecutionProbeFixture(game,{actorId,nonce}={}){
  if(typeof actorId!=="string"||typeof nonce!=="string"||!nonce)return null;
  const actor=game.actors.get(actorId),meta=actor?.flags?.[namespace]?.[flag];
  if(!meta||meta.nonce!==nonce||actor.name!=="DIO E2E "+nonce||actor.type!=="npc"||actor.items.size!==2)return null;
  const item=actor.items.get(meta.itemId),material=actor.items.get(meta.materialId),activity=item?.system?.activities?.get(meta.activityId);
  const targets=activity?.consumption?.targets;
  if(item?.type!=="feat"||material?.type!=="loot"||activity?.type!=="utility"||
    item.system.activities.size!==1||!Array.isArray(targets)||targets.length!==2||
    targets[0].type!=="itemUses"||targets[0].target||Number(targets[0].value)!==2||
    targets[1].type!=="material"||targets[1].target!==material.id||Number(targets[1].value)!==1||
    activity.actor!==actor||activity.item!==item)return null;
  return {actor,item,material,activity,meta};
}
export function installExecutionProbe(host=globalThis,{disposableWorld=false,fixture,waitMs=60000,timeoutMs=10000}={}){
  const game=safeWorld(host,disposableWorld),first=resolveExecutionProbeFixture(game,fixture);
  if(!first||!host.CONFIG?.queries||!host.Hooks||!host.crypto?.randomUUID)throw Error("Missing test fixture or host API");
  const read=()=>resolveExecutionProbeFixture(game,fixture);
  const values=()=>{const r=read();return r?[r.item.system.uses.value,r.material.system.quantity]:null;};
  const original=first.activity.consume;
  const nativeClass=(host.dnd5e?.documents?.activity??game.system.documents?.activity)?.UtilityActivity;
  if(typeof original!=="function"||nativeClass?.prototype?.consume!==original)throw Error("Utility consume differs from exported native implementation");
  let prototype=Object.getPrototypeOf(first.activity);
  while(prototype&&!Object.hasOwn(prototype,"consume"))prototype=Object.getPrototypeOf(prototype);
  if(!prototype)throw Error("Native consume descriptor missing");
  const belongs=activity=>{const r=read();return Boolean(r&&activity?.actor===r.actor&&activity.item?.uuid===r.item.uuid&&activity.uuid===r.activity.uuid);};
  const liveEnvironment=()=>{safeWorld(host,true);return environment(host);};
  let disposed=false,running=false,operation=null,last=null,observed=0,nativeCalls=0,postCalls=0,holds=0,releases=0,errors=0;
  let deltas=null,refundAfter=null;
  const report=e=>{errors++;host.console?.warn?.("DIO E2E",e);};
  const execution=createActivityExecution({environment:liveEnvironment,
    verifyNative:({activity})=>belongs(activity),verifyGMPath:({activity,user})=>belongs(activity)&&user.id===read()?.meta.playerId,
    readPolicies:()=>({}),readActivationTypes:()=>host.CONFIG.DND5E.activityActivationTypes,
    currentUser:()=>game.user,activeGM:()=>game.users.activeGM,lookupUser:id=>game.users.get(id),
    resolveUuid:async uuid=>{const r=read();return uuid===r?.actor.uuid?r.actor:uuid===r?.activity.uuid?r.activity:null;},
    queries:host.CONFIG.queries,queryName:EXECUTION_PROBE_QUERY,sessionId:host.crypto.randomUUID(),
    waitMs,timeoutMs,schedule:(fn,ms)=>host.setTimeout(fn,ms),unschedule:id=>host.clearTimeout(id),
    document:host.document,localize:k=>game.i18n.localize(k),format:()=>"window",
    createMessage:()=>{throw Error("E2E uses window only");},refreshMessage:()=>{},
    beginHold:()=>{holds++;return {};},endHold:()=>{releases++;},onError:report});
  const hooks=[];
  const on=(name,fn)=>hooks.push([name,host.Hooks.on(name,fn)]);
  let bridge;
  function dispose(){
    if(disposed)return;disposed=true;
    for(const [name,id] of hooks)host.Hooks.off(name,id);
    bridge?.dispose();
  }
  try{
    bridge=installNativeConsumptionBridge({service:{...execution,
      observe(activity,config,message){
        if(!running||game.user.id!==first.meta.playerId||!belongs(activity))return false;
        const accepted=execution.observe(activity,config,message);
        if(accepted){observed++;operation=config;}return accepted;
      }},hooks:host.Hooks,prototype,expectedConsume:original,onError:report});
    on("dnd5e.preUseActivity",(activity,config)=>{
      // Test-only fail-fast: a missed observation must not accidentally
      // run this fixture without the intended GM gate.
      if(running&&belongs(activity)&&config!==operation)return false;
    });
    on("dnd5e.preActivityConsumption",(activity,config)=>{if(running&&belongs(activity)&&config===operation)nativeCalls++;});
    on("dnd5e.postActivityConsumption",(activity,config,message)=>{
      if(running&&belongs(activity)&&config===operation){postCalls++;deltas=message?.data?.system?.deltas??null;}
    });
    on("userConnected",()=>execution.reconcile());
    on("updateUser",()=>execution.reconcile());
  }catch(e){dispose();throw e;}
  async function start(){
    if(disposed||running||game.user.id!==first.meta.playerId||game.user.isGM!==false||!equal(values(),baseline))
      throw Error("Use the designated player and unchanged baseline fixture");
    safeWorld(host,true);
    const r=read();
    if(!r?.actor.isOwner||!r.item.isOwner)throw Error("Fixture ownership lost");
    running=true;operation=null;deltas=null;refundAfter=null;last=null;
    observed=nativeCalls=postCalls=0;
    try{
      const result=await r.activity.use({create:false,subsequentActions:false},{configure:false},{create:false});
      const after=values();
      last={completed:Boolean(result?.updates),after,observed,nativeCalls,postCalls,deltas};
      if(last.completed&&observed===1&&nativeCalls===1&&postCalls===1&&equal(after,[1,2])&&deltas)
        refundAfter=after;
      return last;
    }finally{running=false;operation=null;}
  }
  async function refund(){
    if(disposed||running||game.user.id!==first.meta.playerId||!refundAfter||!equal(values(),refundAfter))
      throw Error("No unchanged successful test result to refund");
    safeWorld(host,true);
    const d=deltas;refundAfter=null; // no retry on ambiguous failure
    await read().activity.refund(d);
    return values();
  }
  async function removeFixture(){
    if(!disposed||game.user!==game.users.activeGM)throw Error("Dispose all clients first; active GM only");
    const r=read();
    if(!r||r.actor!==first.actor)throw Error("Fixture identity changed");
    await r.actor.delete();
    return true;
  }
  return Object.freeze({start,refund,dispose,removeFixture,cancel:()=>operation?execution.cancel(operation):false,
    status:()=>({disposed,running,observed,nativeCalls,postCalls,holds,releases,errors,values:values(),last})});
}
