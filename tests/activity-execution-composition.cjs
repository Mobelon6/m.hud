'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{const dir=path.join(__dirname,'../scripts/activity-execution');const load=file=>'data:text/javascript;base64,'+Buffer.from(fs.readFileSync(path.join(dir,file),'utf8').replace(/from "\.\/(.*?)"/g,(_m,dep)=>'from "'+load(dep)+'"')).toString('base64');const api=await import(load('execution.js'));
const {createActivityExecution:create}=api;
class Node{constructor(tag){this.tagName=tag.toUpperCase();this.children=[];this.parentElement=null;this.isConnected=true;}
 append(...nodes){for(const node of nodes){node.parentElement=this;this.children.push(node);}}
 remove(){this.isConnected=false;if(this.parentElement)this.parentElement.children=this.parentElement.children.filter(x=>x!==this);this.parentElement=null;}
 setAttribute(k,v){this[k]=v;}addEventListener(k,f){this[k]=f;}}
const clients=new Map();let gmActive="g",calls=0,holds=0,releases=0,errors=0;
const pool=(value,max=5)=>({value,max,spent:max-value});
function make(id){
 const users=new Map(),queries={},document={body:new Node("body"),createElement:t=>new Node(t)},timers=new Map();
 for(const target of ["g","p"])users.set(target,{id:target,active:true,isGM:target==="g",query:async(key,data)=>{
   const dest=clients.get(target);return dest.queries[key](JSON.parse(JSON.stringify(data)),{user:dest.users.get(id)});
 }});
 const owner=u=>u.id==="p";
 const actor={uuid:"Actor.a",name:"Hero",isOwner:true,items:new Map(),system:{spells:{}},testUserPermission:owner};
 const item={id:"i",uuid:"Actor.a.Item.i",type:"feat",actor,isOwner:true,testUserPermission:owner,system:{uses:pool(0),activities:new Map()}};
 const material={id:"m",uuid:"Actor.a.Item.m",isOwner:true,testUserPermission:owner,system:{quantity:3,uses:{autoDestroy:false}}};
 const live={id:"a",uuid:item.uuid+".Activity.a",name:"Use",actor,item,requiresSpellSlot:false,activation:{type:"action",value:1},consumption:{spellSlot:false,targets:[{type:"itemUses",value:"1"},{type:"material",target:"m",value:"1"}]}};
 actor.items.set(item.id,item);actor.items.set(material.id,material);item.system.activities.set(live.id,live);
 const env={systemId:"dnd5e",systemVersion:"6.0.5",foundryGeneration:14,midiActive:false,spellPointsActive:false};
 let seq=0,policies={},notices=[];
 const service=create({environment:()=>env,verifyNative:()=>true,verifyGMPath:()=>true,readPolicies:()=>policies,readActivationTypes:()=>({action:{}}),
 currentUser:()=>users.get(id),lookupUser:key=>users.get(key),activeGM:()=>users.get(gmActive),
 queries,document,sessionId:id,resolveUuid:async uuid=>uuid===actor.uuid?actor:uuid===live.uuid?live:null,
 waitMs:1000,timeoutMs:100,schedule:fn=>{timers.set(++seq,fn);return seq;},unschedule:key=>timers.delete(key),localize:k=>k,
 createMessage:async()=>({}),refreshMessage:()=>{},beginHold:()=>{holds++;return {};},endHold:()=>releases++,
 notify:n=>notices.push(n),onError:()=>errors++});
 const fresh=()=>{
  const cloneItem={...item,system:{...item.system,activities:new Map()}},activity={...live,item:cloneItem};
  cloneItem.system.activities.set(activity.id,activity);
  const config={consume:{action:false,spellSlot:false,resources:[0,1]},scaling:0},message={data:{}};
  const native=function(c,m){calls++;assert.equal(this,activity);assert.equal(c,config);assert.equal(m,message);return {resources:[...c.consume.resources]};};
  return {activity,config,message,native};
 };
 const entry={service,users,queries,document,env,actor,item,material,live,timers,fresh,notices,setPolicies:p=>policies=p};
 clients.set(id,entry);return entry;
}
const g=make("g"),p=make("p");
assert.equal(g.service.register(),true);assert.equal(p.service.register(),true);
const flush=async()=>{for(let n=0;n<100;n++)await Promise.resolve();};
const observe=(x)=>p.service.observe(x.activity,x.config,x.message);
const invoke=(x)=>p.service.consume(x.activity,x.config,x.message,x.native);
const click=(index)=>g.document.body.children[0].children[0].children[2].children[index].click({stopPropagation(){}});
let a=p.fresh();delete a.config.consume.action;assert.equal(observe(a),true);let pending=invoke(a);await flush();
assert.equal(calls,0);assert.equal(holds,1);
assert.equal(await invoke(a),false);assert.equal(calls,0);
click(0);assert.equal((await pending).resources.join(","),"1");await flush();assert.equal(calls,1);assert.equal(holds,releases);
assert.equal(await invoke(a),false);
a=p.fresh();observe(a);pending=invoke(a);await flush();click(1);assert.equal(await pending,false);await flush();assert.equal(calls,1);
a=p.fresh();observe(a);pending=invoke(a);await flush();g.material.system.quantity=2;click(0);
assert.equal(await pending,false);g.material.system.quantity=3;await flush();assert.equal(calls,1);
a=p.fresh();observe(a);pending=invoke(a);await flush();p.env.spellPointsActive=true;click(0);
assert.equal(await pending,false);p.env.spellPointsActive=false;await flush();assert.equal(calls,1);
a=p.fresh();observe(a);pending=invoke(a);await flush();assert.equal(p.service.cancel(a.config),true);
assert.equal(await pending,false);await flush();assert.equal(holds,releases);
a=p.fresh();observe(a);pending=invoke(a);await flush();[...p.timers.values()][0]();assert.equal(await pending,false);await flush();assert.equal(holds,releases);
gmActive=null;a=p.fresh();observe(a);assert.equal(await invoke(a),false);assert.equal(p.notices.at(-1).kind,"unavailable");gmActive="g";
p.setPolicies({charges:"warn"});a=p.fresh();observe(a);assert.equal((await invoke(a)).resources.join(","),"0,1");assert.equal(p.notices.at(-1).kind,"warnings");assert.equal(calls,2);
p.setPolicies({});a=p.fresh();observe(a);a.config.consume.resources=[0];assert.equal(await invoke(a),false);assert.equal(p.notices.at(-1).kind,"unsupported");
a=p.fresh();assert.equal((await invoke(a)).resources.join(","),"0,1");assert.equal(calls,3);
a=p.fresh();observe(a);pending=invoke(a);await flush();p.service.dispose();assert.equal(await pending,false);await flush();assert.equal(holds,releases);
assert.equal(await invoke(a),false);assert.equal(p.timers.size,0);assert.equal(errors,0);
g.service.dispose();await flush();

console.log('PASS: full isolated native request execution composition');
})().catch(error=>{console.error(error);process.exitCode=1;});
