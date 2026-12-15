'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const load=async file=>import('data:text/javascript;base64,'+Buffer.from(fs.readFileSync(path.join(__dirname,'../scripts/activity-execution',file),'utf8')).toString('base64'));
(async()=>{const [chan,life,box,trans]=await Promise.all([load('request-channel.js'),load('request-lifecycle.js'),load('request-inbox.js'),load('request-transport.js')]);
const {createActivityRequestChannel:channel}=chan;
const name="dio-combat-hud.activityRequest",ids=["g","p","q","g2"];
const clients=new Map();let active="g",packets=[],intercept=null;
function client(id,tab=id){
 const queries={}, users=new Map();
 for(const target of ids)users.set(target,{id:target,isGM:target.startsWith("g"),active:true,
   async query(key,data,options){
     packets.push({from:id,to:target,key,data,options});
     const deliver=async dest=>{
       const fn=dest?.queries[key];
       if(!fn)throw Error("missing remote query");
       return JSON.parse(JSON.stringify(await fn(JSON.parse(JSON.stringify(data)),{user:dest.users.get(id)})));
     };
     return intercept?intercept({from:id,to:target,data,deliver}):deliver(clients.get(target));
   }});
 const env={queries,users,queryName:name,currentUser:()=>users.get(id),activeGM:()=>users.get(active),lookupUser:key=>users.get(key),timeoutMs:1234};
 const lifecycle=life.createActivityRequestLifecycle({...env,sessionId:tab});
 const actor={uuid:"Actor.a",name:"A",items:new Map(),testUserPermission:u=>u.id==="p"};
 const item={id:"i",actor,system:{activities:new Map()},testUserPermission:u=>u.id==="p"};
 const activity={id:"a",uuid:"Actor.a.Item.i.Activity.a",name:"Spell",actor,item};
 actor.items.set(item.id,item);item.system.activities.set(activity.id,activity);
 let wire, holds=0,releases=0;
 const inbox=box.createActivityRequestInbox({...env,resolveUuid:async uuid=>uuid===actor.uuid?actor:activity,
   inspect:async()=>({scope:"scope",spendModes:["native"],approvals:[{category:"charges",state:"violation"}]}),
   sendDecision:(u,d)=>wire.query(u,d),sendTerminal:(u,d)=>wire.query(u,d),
   beginHold:()=>{holds++;return {};},endHold:()=>releases++});
 wire=channel({...env,handler:box.createActivityRequestQueryHandler({inbox,lifecycle})});
 const timers=new Map();let timerId=0;
 const transport=trans.createActivityRequestTransport({lifecycle,lookupUser:env.lookupUser,query:wire.query,waitMs:5000,
   schedule:fn=>{timers.set(++timerId,fn);return timerId;},unschedule:id=>timers.delete(id)});
 const entry={...env,wire,lifecycle,inbox,transport,timers,stats:()=>[holds,releases]};
 clients.set(tab,entry);return entry;
}
const g=client("g"),p=client("p"),q=client("q"),g2=client("g2"),tab=client("p","p-tab-2");
assert.equal(g.wire.register(),true);assert.equal(g.wire.register(),true);
assert.equal(p.wire.register(),true);assert.equal(q.wire.register(),true);assert.equal(g2.wire.register(),true);assert.equal(tab.wire.register(),true);
const colliding=channel({...g,handler:()=>({status:"wrong"})});assert.equal(colliding.register(),false);assert.equal(colliding.dispose(),false);
let executions=0;
const opts={scope:"scope",validate:async()=>true,execute:async()=>++executions};
const selection={actorUuid:"Actor.a",activityUuid:"Actor.a.Item.i.Activity.a",selection:{slot:null,scaling:0,action:false,spellSlot:false,resources:[0]}};
const flush=async()=>{for(let n=0;n<40;n++)await Promise.resolve();};
const op={},h=p.transport.start(op,opts,selection);selection.selection.resources.push(1);await flush();
assert.equal(g.inbox.pendingRequests().length,1);assert.equal(g.inbox.pendingRequests()[0].request.selection.resources.join(","),"0");
assert.equal(packets[0].options.timeout,1234);
const decision={kind:"decision",id:h.id,decision:{kind:"approve",spend:"native",scope:"scope"}};
assert.equal((await q.wire.query(q.users.get("p"),decision)).status,"rejected");
assert.equal((await g2.wire.query(g2.users.get("p"),decision)).status,"rejected");
assert.equal((await p.queries[name](decision,{user:{...p.users.get("g")}})).status,"rejected");
assert.equal((await tab.queries[name](decision,{user:tab.users.get("g")})).status,"rejected");
assert.equal(executions,0);
assert.equal(await g.inbox.decide(h.id,{kind:"approve",spend:"native"}),true);
assert.equal((await h.result).state,"completed");assert.equal(executions,1);
assert.equal((await g.wire.query(g.users.get("p"),decision)).status,"rejected");
assert.equal(g.stats().join(","),"1,1");
// Sender-scoped early cancel: reordered submit never creates a hold.
const raw={id:"early",scope:"scope",...selection};
assert.equal((await p.wire.query(p.users.get("g"),{kind:"cancel",id:raw.id})).status,"cancelled");
assert.equal((await p.wire.query(p.users.get("g"),{kind:"submit",request:raw})).status,"rejected");
assert.equal((await q.wire.query(q.users.get("g"),{kind:"cancel",id:"other"})).status,"cancelled");
assert.equal((await p.wire.query(p.users.get("g"),{kind:"submit",request:{...raw,id:"other"}})).status,"pending");
await p.wire.query(p.users.get("g"),{kind:"cancel",id:"other"});
const pending=p.transport.start({},opts,selection);await flush();active="g2";g.inbox.reconcileAuthority();p.lifecycle.reconcileAuthority();
assert.equal((await pending.result).state,"unavailable");assert.equal(g.inbox.pendingRequests().length,0);assert.equal(g.stats().join(","),"3,3");
assert.equal((await g.wire.query(g.users.get("p"),decision)).status,"rejected");
active="g";
const offline=p.transport.start({},opts,selection);await flush();
intercept=async({from,to,data,deliver})=>{if(data.kind==="decision")return deliver(tab);return deliver(clients.get(to));};
assert.equal(await g.inbox.decide(offline.id,{kind:"approve",spend:"native"}),false);
assert.equal(executions,1);[...p.timers.values()][0]();assert.equal((await offline.result).state,"expired");await flush();
intercept=null;assert.equal(p.timers.size,0);
assert.equal(g.wire.dispose(),true);assert.equal(g.wire.dispose(),false);
assert.equal((await g.wire.query(g.users.get("p"),decision)).status,"rejected");
assert.equal(g.wire.register(),true);

console.log('PASS: request channel modeled independent clients, sender, replay, timeout and authority');
})().catch(error=>{console.error(error);process.exitCode=1;});
