'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const load=async file=>import('data:text/javascript;base64,'+Buffer.from(fs.readFileSync(path.join(__dirname,'../scripts/activity-execution',file),'utf8')).toString('base64'));
(async()=>{const [life,wire,inboxApi]=await Promise.all([load('request-lifecycle.js'),load('request-transport.js'),load('request-inbox.js')]);
const gm={id:"g",active:true,isGM:true}, player={id:"p",active:true,isGM:false}, other={id:"g2",active:true,isGM:true};
const users=new Map([gm,player,other].map(u=>[u.id,u]));
let designated=gm, holds=0,releases=0,executions=0,clears=0,errors=0;
const lifecycle=life.createActivityRequestLifecycle({activeGM:()=>designated,lookupUser:id=>users.get(id),sessionId:"transport"});
const timers=new Map();let seq=0, packets=[], respond=async()=>({status:"pending"});
const transport=wire.createActivityRequestTransport({lifecycle,lookupUser:id=>users.get(id),waitMs:99,
 schedule:(fn,ms)=>{assert.equal(ms,99);timers.set(++seq,fn);return seq;},
 unschedule:id=>{clears++;timers.delete(id);},query:(u,d)=>{assert.equal(u,gm);packets.push(d);return respond(d);},onError:()=>errors++});
const options={scope:"scope",validate:async()=>true,execute:async()=>++executions,beginHold:()=>{holds++;return {};},endHold:()=>releases++};
const input={actorUuid:"Actor.a",activityUuid:"Actor.a.Item.i.Activity.a",selection:{slot:null,scaling:0,action:false,spellSlot:false,resources:[]}};
const flush=async()=>{for(let n=0;n<12;n++)await Promise.resolve();};
const op={},h=transport.start(op,options,input);assert.equal(transport.start(op,options,input),h);await flush();
assert.equal(packets.length,1);assert.equal(packets[0].request.id,h.id);assert.equal(holds,1);
const handler=inboxApi.createActivityRequestQueryHandler({inbox:{},lifecycle});
assert.equal((await handler({kind:"terminal",id:h.id,scope:"scope"},{user:other})).status,"rejected");
assert.equal((await handler({kind:"terminal",id:h.id,scope:"wrong"},{user:gm})).status,"rejected");
assert.equal((await handler({kind:"terminal",id:h.id,scope:"scope"},{user:gm})).status,"accepted");
assert.equal((await h.result).state,"stale");assert.equal(releases,1);assert.equal(timers.size,0);
assert.equal((await handler({kind:"terminal",id:h.id,scope:"scope"},{user:gm})).status,"rejected");
respond=async()=>({status:"rejected"});const rejected=transport.start({},options,input);assert.equal((await rejected.result).state,"unavailable");await flush();assert.equal(timers.size,0);
respond=async d=>{if(d.kind==="submit")throw Error("lost");return {status:"cancelled"};};
const lost=transport.start({},options,input);assert.equal((await lost.result).state,"unavailable");await flush();assert.equal(errors,1);
respond=d=>d.kind==="submit"?new Promise(()=>{}):Promise.resolve({status:"cancelled"});
const expired=transport.start({},options,input);await flush();assert.equal(timers.size,1);[...timers.values()][0]();
assert.equal((await expired.result).state,"expired");await flush();assert.equal(timers.size,0);
assert.equal(await lifecycle.decide(expired.id,{kind:"approve",spend:"native",scope:"scope"},gm),false);
const cancelOp={},cancel=transport.start(cancelOp,options,input);await flush();assert.equal(lifecycle.cancel(cancelOp),true);
assert.equal((await cancel.result).state,"cancelled");await flush();assert.equal(timers.size,0);
let finish;const runningOp={},running=transport.start(runningOp,{...options,execute:()=>new Promise(r=>finish=r)},input);
await flush();const approving=lifecycle.decide(running.id,{kind:"approve",spend:"native",scope:"scope"},gm);await flush();
assert.equal(lifecycle.state(runningOp),"executing");[...timers.values()][0]();assert.equal(lifecycle.state(runningOp),"executing");
finish("ok");await approving;assert.equal((await running.result).state,"completed");assert.equal(timers.size,0);
const disconnect=transport.start({},options,input);await flush();designated=other;lifecycle.reconcileAuthority();
assert.equal((await disconnect.result).state,"unavailable");await flush();assert.equal(timers.size,0);designated=gm;
const valid=transport.start({},options,input);await flush();await lifecycle.decide(valid.id,{kind:"approve",spend:"native",scope:"scope"},gm);
assert.equal((await valid.result).state,"completed");assert.equal(executions,1);assert.equal(holds,releases);assert.equal(holds,clears);
assert.equal(packets.filter(x=>x.kind==="submit").length,8);
assert.equal(packets.filter(x=>x.kind==="cancel").length,5);
// GM-side stale recheck actively notifies the waiting requester.
const actor={uuid:input.actorUuid,items:new Map(),testUserPermission:()=>true};
const item={id:"i",actor,testUserPermission:()=>true,system:{activities:new Map()}};
const activity={id:"a",uuid:input.activityUuid,actor,item};actor.items.set("i",item);item.system.activities.set("a",activity);
let scope="scope", terminals=0;
const inbox=inboxApi.createActivityRequestInbox({currentUser:()=>gm,activeGM:()=>gm,lookupUser:id=>users.get(id),
 resolveUuid:async id=>id===actor.uuid?actor:activity,inspect:async()=>({scope,spendModes:["native"]}),
 sendDecision:()=>{throw Error("must not approve stale");},sendTerminal:async(u,d)=>{assert.equal(u,player);terminals++;return handler(d,{user:gm});}});
respond=d=>d.kind==="submit"?inbox.submit(d.request,player):inbox.cancel(d.id,player);
const stale=transport.start({},options,input);await flush();assert.equal(inbox.pendingRequests().length,1);scope="different";
assert.equal(await inbox.decide(stale.id,{kind:"approve",spend:"native"}),false);
assert.equal((await stale.result).state,"stale");assert.equal(terminals,1);assert.equal(timers.size,0);assert.equal(holds,releases);

console.log('PASS: request transport terminal, timeout, hold release, disconnect, late decision and dedup');
})().catch(error=>{console.error(error);process.exitCode=1;});
