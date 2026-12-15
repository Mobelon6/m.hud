// Manual only, disposable test world, GM, DnD5e 5.3.3/6.0.5.
// Uses real synthetic documents and the public consume/refund methods. Never
// imported by main or granted to players. No actual player documents accepted.
import {inspectNativeException} from "./native-exception.js";
import {consumeRemainingOnClone} from "./native-remaining.js";

const supported=["5.3.3","6.0.5"];
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export async function runNativeConsumptionProbe(host=globalThis,{disposableWorld=false}={}){
  const game=host.game;
  if(disposableWorld!==true||game?.ready!==true||game.user?.isGM!==true||
     game.system?.id!=="dnd5e"||!supported.includes(game.system.version)||
     Number(game.release?.generation)!==14)throw Error("Use a disposable Foundry 14 DnD5e 5.3.3/6.0.5 world as GM");
  if([...game.modules.values()].some(m=>m.active&&m.id!=="dio-combat-hud"))
    throw Error("Disable all other modules for the native baseline");
  if(game.combats?.some(c=>c.started))throw Error("End test combats first");
  const uid=()=>host.foundry.utils.randomID();
  const activityId=uid(),itemId=uid(),materialId=uid(),sufficientId=uid();
  const name="DIO native consumption probe "+uid();
  const uses=(max,spent)=>({max:String(max),spent,recovery:[]});
  const targets=[
    {type:"activityUses",value:"3"},{type:"itemUses",value:"4"},
    {type:"material",target:materialId,value:"3"},{type:"material",target:sufficientId,value:"1"}
  ];
  const fixture={name,type:"npc",items:[
    {_id:itemId,name:"DIO probe charges",type:"feat",system:{uses:uses(5,3),activities:{
      [activityId]:{_id:activityId,type:"utility",name:"DIO probe activity",activation:{type:"action",value:1},
        uses:uses(5,4),consumption:{spellSlot:false,targets}}
    }}},
    {_id:materialId,name:"DIO probe deficient material",type:"loot",system:{quantity:1}},
    {_id:sufficientId,name:"DIO probe sufficient material",type:"loot",system:{quantity:3}}
  ]};
  const results={foundry:game.version,system:game.system.version,actorId:null,cases:[],cleanup:"not-created"};
  let actor;
  const assert=(condition,label)=>{if(!condition)throw Error(label);};
  try{
    actor=await host.CONFIG.Actor.documentClass.create(fixture,{keepId:true});
    results.actorId=actor?.id??null;
    assert(actor&&game.actors.get(actor.id)===actor&&actor.name===name,"fixture creation");
    const live=()=>actor.items.get(itemId)?.system?.activities?.get(activityId);
    const values=()=>[live()?.uses?.value,actor.items.get(itemId)?.system?.uses?.value,
      actor.items.get(materialId)?.system?.quantity,actor.items.get(sufficientId)?.system?.quantity];
    const definition=a=>a.consumption.targets.map(t=>String(t.value));
    const baseline=[1,2,1,3],original=["3","4","3","1"];
    const initial={action:false,spellSlot:false,resources:[0,1,2,3]};
    const expectedDeltas=(deltas,mode)=>{
      const rows=Object.entries(deltas?.item??{}).flatMap(([id,entries])=>entries.map(e=>[id,e.keyPath,e.delta]));
      const expected=[[sufficientId,"system.quantity",-1]];
      if(mode==="remaining")expected.push([itemId,"system.activities."+activityId+".uses.spent",1],
        [itemId,"system.uses.spent",2],[materialId,"system.quantity",-1]);
      return !deltas?.actor?.length&&!deltas?.created?.length&&!deltas?.deleted?.length&&
        equal(rows.map(x=>JSON.stringify(x)).sort(),expected.map(x=>JSON.stringify(x)).sort());
    };
    assert(equal(values(),baseline)&&equal(definition(live()),original),"fixture schema/derived uses differ");
    for(const mode of ["skip-deficit","remaining","cancel"]){
      const clone=live().item.clone({}, {keepId:true}).system.activities.get(activityId);
      assert(clone!==live()&&clone.actor===actor,"native clone not isolated");
      const config={consume:{...initial,resources:[...initial.resources]},scaling:0};
      const message={data:{}};
      const plan=inspectNativeException(clone,config,{nativePath:true,providerFree:true,initialConsume:initial,
        activationTypes:host.CONFIG.DND5E.activityActivationTypes,allowRemaining:true});
      assert(plan?.spendModes.includes("remaining"),"expected fixed remainder plan");
      const before=values();
      let calls=0,hook;
      const originalConsume=clone.consume;
      const consumeOnce=function(...args){calls++;return originalConsume.apply(this,args);};
      let update;
      try{
        if(mode==="cancel")hook=host.Hooks.on("dnd5e.preActivityConsumption",a=>a===clone?false:undefined);
        if(mode==="skip-deficit"){
          config.consume={...plan.consume,resources:[...plan.consume.resources]};
          update=await consumeOnce.call(clone,config,message);
        }else update=await consumeRemainingOnClone({activity:clone,usageConfig:config,messageConfig:message,
          consume:{...plan.remaining.consume,resources:[...plan.remaining.consume.resources]},
          costs:plan.remaining.costs,originalConsume:consumeOnce});
      }finally{if(hook!=null)host.Hooks.off("dnd5e.preActivityConsumption",hook);}
      const after=values(),deltas=message.data?.system?.deltas;
      const row={mode,before,after,calls,deltas:deltas??null,restored:false};
      results.cases.push(row);
      assert(calls===1&&equal(definition(live()),original)&&equal(definition(clone),original),"clone source or call count");
      if(mode==="cancel"){
        assert(update===false&&equal(after,before)&&!deltas,"cancel consumed resources");
      }else{
        assert(update!==false&&equal(after,mode==="remaining"?[0,0,0,2]:[1,2,1,2]),"actual native costs");
        assert(expectedDeltas(deltas,mode),"native delta mismatch");
        await live().refund(deltas);
        assert(equal(values(),baseline)&&equal(definition(live()),original),"refund mismatch");
      }
      row.restored=true;
    }
    results.status="passed";
  }catch(e){results.status="failed";results.error=String(e?.message??e);}
  finally{
    // Only the exact document created by this invocation, no caller-supplied ID.
    if(actor){
      try{
        if(game.actors.get(actor.id)===actor&&actor.name===name){await actor.delete();results.cleanup="deleted";}
        else results.cleanup="identity-changed-manual";
      }catch(e){results.cleanup="failed-manual";results.cleanupError=String(e?.message??e);}
    }
  }
  return results;
}
