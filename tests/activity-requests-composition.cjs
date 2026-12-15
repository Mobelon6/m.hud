'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
const dir=path.join(__dirname,'../scripts/activity-execution');
const src=fs.readFileSync(path.join(dir,'requests.js'),'utf8').replace(/from "\.\/(.*?)"/g,(_m,file)=>'from "data:text/javascript;base64,'+Buffer.from(fs.readFileSync(path.join(dir,file),'utf8')).toString('base64')+'"');
const api=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
const {createActivityRequests:create}=api;
class Node{constructor(tag){this.tagName=tag.toUpperCase();this.children=[];this.parentElement=null;this.isConnected=true;this.disabled=false;}
 append(...nodes){for(const node of nodes){node.parentElement=this;this.children.push(node);}}
 remove(){this.isConnected=false;if(this.parentElement)this.parentElement.children=this.parentElement.children.filter(x=>x!==this);this.parentElement=null;}
 setAttribute(k,v){this[k]=v;}addEventListener(k,f){this[k]=f;}}
const clients=new Map();let active="g",format="both",executes=0,holds=0,releases=0,failChat=false,messages=[],errors=0;
function make(id){
 const queries={},document={body:new Node("body"),createElement:t=>new Node(t)},users=new Map();
 for(const target of ["g","p","g2"])users.set(target,{id:target,active:true,isGM:target.startsWith("g"),query:async(key,data)=>{
   const dest=clients.get(target);return dest.queries[key](JSON.parse(JSON.stringify(data)),{user:dest.users.get(id)});
 }});
 const actor={uuid:"Actor.a",name:"Hero",items:new Map(),testUserPermission:u=>u.id==="p"};
 const item={id:"i",actor,system:{activities:new Map()},testUserPermission:u=>u.id==="p"};
 const activity={id:"a",uuid:"Actor.a.Item.i.Activity.a",name:"Spell",actor,item};
 actor.items.set(item.id,item);item.system.activities.set(activity.id,activity);
 const timers=new Map();let seq=0,service;
 service=create({queries,document,sessionId:id,currentUser:()=>users.get(id),activeGM:()=>users.get(active),lookupUser:key=>users.get(key),
 resolveUuid:async uuid=>uuid===actor.uuid?actor:activity,
 inspect:async()=>({scope:"scope",spendModes:["native"],approvals:[{category:"charges",state:"violation"}]}),
 waitMs:1000,timeoutMs:100,schedule:fn=>{timers.set(++seq,fn);return seq;},unschedule:id=>timers.delete(id),
 localize:k=>k,format:()=>format,
 createMessage:async data=>{if(failChat)throw Error("chat unavailable");const m={data,isContentVisible:true,root:new Node("li")};messages.push(m);return m;},
 refreshMessage:async m=>{service.renderChat(m,m.root);},beginHold:()=>{holds++;return {};},endHold:()=>releases++,onError:()=>errors++});
 const result={service,queries,users,document,timers};clients.set(id,result);return result;
}
const g=make("g"),p=make("p");assert.equal(g.service.register(),true);assert.equal(p.service.register(),true);
const request={options:{scope:"scope",validate:async()=>true,execute:async()=>++executes},
 selection:{actorUuid:"Actor.a",activityUuid:"Actor.a.Item.i.Activity.a",selection:{slot:null,scaling:0,action:false,spellSlot:false,resources:[]}},
 actorName:"Hero",activityName:"Spell",approvals:[{category:"charges",state:"violation"}]};
const flush=async()=>{for(let n=0;n<80;n++)await Promise.resolve();};
const op={},h=p.service.start(op,request);assert.equal(p.service.start(op,request),h);await flush();
assert.equal(holds,1);assert.equal(messages.length,1);assert.equal(g.document.body.children.length,1);assert.equal(p.document.body.children[0].children.length,1);
const msg=messages[0],chatButton=msg.root.children[0].children[2];
const windowButton=g.document.body.children[0].children[0].children[2].children[0];
format="chat";g.service.refresh();assert.equal(g.document.body.children.length,0);
format="window";g.service.refresh();assert.equal(msg.root.children.length,0);assert.equal(g.document.body.children.length,1);
await chatButton.click({stopPropagation(){}});assert.equal(executes,0);
format="both";g.service.refresh();g.service.renderChat(msg,msg.root);assert.equal(messages.length,1);assert.equal(msg.root.children.length,1);
windowButton.click({stopPropagation(){}});await flush();assert.equal(executes,0); // stale detached window
const live=g.document.body.children[0].children[0].children[2].children[0];
live.click({stopPropagation(){}});await msg.root.children[0]?.children[2]?.click({stopPropagation(){}});await flush();
assert.equal((await h.result).state,"completed");assert.equal(executes,1);assert.equal(holds,releases);assert.equal(msg.root.children.length,0);
format="chat";failChat=true;const denied=p.service.start({},request);await flush();
assert.equal(errors,1);assert.equal(g.document.body.children.length,1);
const actions=g.document.body.children[0].children[0].children[2];actions.children[1].click({stopPropagation(){}});await flush();
assert.equal((await denied.result).state,"denied");assert.equal(executes,1);
failChat=false;const pending=p.service.start({},request);await flush();const last=messages.at(-1);
assert.equal(g.document.body.children.length,0);g.service.deleteChat(last);assert.equal(g.document.body.children.length,1);
p.service.dispose();await flush();assert.equal((await pending.result).state,"cancelled");assert.equal(holds,releases);
assert.equal(g.document.body.children.length,0);assert.equal(p.timers.size,0);assert.equal(Object.keys(p.queries).length,0);
g.service.dispose();await flush();assert.equal(Object.keys(g.queries).length,0);assert.equal(g.service.register(),false);

console.log('PASS: request composition, presentation modes, single decision and teardown');
})().catch(error=>{console.error(error);process.exitCode=1;});
