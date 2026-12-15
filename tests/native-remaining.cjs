'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{const dir=path.join(__dirname,'../scripts/activity-execution');const load=file=>'data:text/javascript;base64,'+Buffer.from(fs.readFileSync(path.join(dir,file),'utf8').replace(/from "\.\/(.*?)"/g,(_m,dep)=>'from "'+load(dep)+'"')).toString('base64');const [native,binding,remaining]=await Promise.all([import(load('native-exception.js')),import(load('native-binding.js')),import(load('native-remaining.js'))]);
const {inspectNativeException:inspect,createNativeExceptionContinuation:continuation}=native;
const {createNativeExceptionBinding:create}=binding;
const {consumeRemainingOnClone:apply,remainingCloneTargets:cloneTargets}=remaining;
const user={id:"p",active:true,isGM:false},gm={id:"g",active:true,isGM:true},users=new Map([[user.id,user],[gm.id,gm]]);
const owner=u=>u===user, pool=(value,max=5)=>({value,max,spent:max-value,autoDestroy:false});
function fixture(){
 const actor={uuid:"Actor.a",name:"A",isOwner:true,items:new Map(),system:{spells:{}},testUserPermission:owner};
 const item={id:"i",uuid:"Actor.a.Item.i",type:"feat",actor,isOwner:true,testUserPermission:owner,system:{uses:pool(2),activities:new Map()}};
 const material={id:"m",uuid:"Actor.a.Item.m",isOwner:true,testUserPermission:owner,system:{quantity:1,uses:{autoDestroy:false}}};
 const sufficient={id:"s",uuid:"Actor.a.Item.s",isOwner:true,testUserPermission:owner,system:{quantity:3,uses:{autoDestroy:false}}};
 function activityFor(i){
   const a={id:"a",uuid:item.uuid+".Activity.a",name:"Use",actor,item:i,requiresSpellSlot:false,activation:{type:"action",value:1},uses:pool(0),consumption:{spellSlot:false,targets:[]}};
   a.consumption.targets=[["activityUses","","2"],["itemUses","","4"],["material","m","3"],["material","s","1"]].map(([type,target,value])=>({
     type,target,value,parent:a,scaling:{},toObject(){return {value:this.value}},updateSource({value}){this.value=value}
   }));
   i.system.activities.set(a.id,a);return a;
 }
 const live=activityFor(item);actor.items.set(item.id,item);actor.items.set(material.id,material);actor.items.set(sufficient.id,sufficient);
 const cloneItem={...item,system:{...item.system,uses:{...item.system.uses},activities:new Map()}};
 const clone=activityFor(cloneItem);
 return {actor,item,material,sufficient,live,clone};
}
const a=fixture(),b=fixture(),initial={action:false,spellSlot:false,resources:[0,1,2,3]};
const config=()=>({consume:{...initial,resources:[...initial.resources]},scaling:0,spell:{slot:null}});
const ctx={nativePath:true,providerFree:true,initialConsume:initial,allowRemaining:true};
const plan=inspect(a.clone,config(),ctx);assert.ok(plan);assert.equal(plan.spendModes.join(","),"skip-deficit,remaining");
assert.equal(plan.consume.resources.join(","),"3");assert.equal(plan.remaining.consume.resources.join(","),"1,2,3");
assert.equal(JSON.stringify(plan.remaining.costs),JSON.stringify([{index:1,from:4,to:2},{index:2,from:3,to:1}]));
assert.equal(inspect(a.clone,config(),{...ctx,allowRemaining:false}).spendModes.join(","),"skip-deficit");
assert.ok(cloneTargets(a.clone));assert.equal(cloneTargets(a.live),null);
let calls=0;const msg={data:{}},usage=config();
const opts={lookupUser:id=>users.get(id),verifyPath:()=>true,readPolicies:()=>({}),readActivationTypes:()=>({action:{}}),verifyRemaining:()=>true};
const requester=create({...opts,currentUser:()=>user}),master=create({...opts,currentUser:()=>gm});
const capture=requester.capture({activity:a.clone,usageConfig:usage,messageConfig:msg,initialConsume:initial,
 originalConsume:async function(c,m){
   calls++;assert.equal(this,a.clone);assert.equal(c,usage);assert.equal(m,msg);
   assert.equal(c.consume.resources.join(","),"1,2,3");assert.equal(this.consumption.targets.map(t=>t.value).join(","),"2,2,1,1");
   assert.equal(a.live.consumption.targets.map(t=>t.value).join(","),"2,4,3,1");
   // Model only: the native method owns the actual updates and deltas.
   m.data.deltas={charges:2,material:1,sufficient:1};return {updated:true};
 }});
assert.ok(capture);const request={scope:capture.options.scope,...capture.selection};
assert.equal(master.inspectGM({request,sender:user,actor:b.actor,activity:b.live}).scope,request.scope);
const without=create({...opts,currentUser:()=>gm,verifyRemaining:null});
assert.equal(without.inspectGM({request,sender:user,actor:b.actor,activity:b.live}),null);
const choice={kind:"approve",spend:"remaining"};
assert.equal(capture.options.validate(choice),true);
assert.equal((await capture.options.execute(choice)).updated,true);
assert.equal(await capture.options.execute(choice),false);assert.equal(calls,1);
assert.equal(a.clone.consumption.targets.map(t=>t.value).join(","),"2,4,3,1");assert.equal(msg.data.deltas.charges,2);
let error=false;try{await apply({activity:a.clone,usageConfig:config(),messageConfig:{},consume:plan.remaining.consume,costs:plan.remaining.costs,
 originalConsume:async()=>{throw Error("native failed");}});}catch{error=true;}
assert.equal(error,true);assert.equal(a.clone.consumption.targets.map(t=>t.value).join(","),"2,4,3,1");
assert.equal(await apply({activity:a.live,usageConfig:config(),messageConfig:{},consume:plan.remaining.consume,costs:plan.remaining.costs,originalConsume:()=>{calls++;}}),false);
assert.equal(calls,1);
a.clone.consumption.targets[1]=a.live.consumption.targets[1];
assert.equal(cloneTargets(a.clone),null);
const noPartial=fixture();noPartial.item.system.uses=pool(0);noPartial.clone.item.system.uses=pool(0);noPartial.material.system.quantity=0;
assert.equal(inspect(noPartial.clone,config(),ctx).spendModes.join(","),"skip-deficit");

console.log('PASS: opt-in remainder plan and isolated native clone experiment');
})().catch(error=>{console.error(error);process.exitCode=1;});
