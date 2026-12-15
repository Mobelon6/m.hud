'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{const dir=path.join(__dirname,'../scripts/activity-execution');const load=file=>'data:text/javascript;base64,'+Buffer.from(fs.readFileSync(path.join(dir,file),'utf8').replace(/from "\.\/(.*?)"/g,(_m,dep)=>'from "'+load(dep)+'"')).toString('base64');const api=await import(load('request-probe.js'));
const {installActivityRequestProbe:install,ACTIVITY_PROBE_QUERY:name}=api;
class Node{constructor(tag){this.tagName=tag.toUpperCase();this.children=[];this.parentElement=null;this.isConnected=true;}
 append(...nodes){for(const node of nodes){node.parentElement=this;this.children.push(node);}}
 remove(){this.isConnected=false;if(this.parentElement)this.parentElement.children=this.parentElement.children.filter(x=>x!==this);this.parentElement=null;}
 setAttribute(k,v){this[k]=v;}addEventListener(k,f){this[k]=f;}}
const clients=new Map();let active="g",seq=0,messages=[];
function make(id){
 const users=new Map(),queries={},callbacks=new Map(),timers=new Map();
 for(const target of ["g","p","g2"])users.set(target,{id:target,active:true,isGM:target.startsWith("g"),query:async(key,data)=>{
   const dest=clients.get(target);return dest.host.CONFIG.queries[key](JSON.parse(JSON.stringify(data)),{user:dest.host.game.users.get(id)});
 }});
 Object.defineProperty(users,"activeGM",{get:()=>users.get(active)});
 const document={body:new Node("body"),createElement:t=>new Node(t)};
 const host={game:{ready:true,user:users.get(id),users,i18n:{localize:k=>k}},document,CONFIG:{queries},
 crypto:{randomUUID:()=>id+"-session-"+(++seq)},Hooks:{on:(n,f)=>{const key=++seq;callbacks.set(key,[n,f]);return key;},off:(n,k)=>callbacks.delete(k)},
 setTimeout:(f,ms)=>{const key=++seq;timers.set(key,f);return key;},clearTimeout:k=>timers.delete(k),
 ChatMessage:{create:async data=>{const m={data,isContentVisible:true,root:new Node("li")};messages.push(m);return m;}},
 ui:{chat:{updateMessage:async m=>{for(const [n,f] of callbacks.values())if(n==="renderChatMessageHTML")f(m,m.root);}}}};
 const result={host,document,callbacks,timers};clients.set(id,result);result.probe=install(host);return result;
}
const g=make("g"),p=make("p"),g2=make("g2");
assert.equal(Object.keys(g.host.CONFIG.queries).join(","),name);
assert.equal(g.callbacks.size,4);
let collision=false;try{install(g.host);}catch{collision=true;}assert.equal(collision,true);
const flush=async()=>{for(let n=0;n<80;n++)await Promise.resolve();};
g.probe.setFormat("both");const h=p.probe.start();await flush();assert.equal(g.probe.status().holds,1);
assert.equal(messages.length,1);assert.equal(messages[0].data.content.includes("no game data"),true);
assert.equal(messages[0].data.whisper.join(","),"g,p");
const card=g.document.body.children[0].children[0];card.children[2].children[0].click({stopPropagation(){}});await flush();
assert.equal((await h.result).state,"completed");assert.equal(p.probe.status().executions,1);assert.equal(g.probe.status().releases,1);
const stale=p.probe.start();await flush();p.probe.invalidate();
g.document.body.children[0].children[0].children[2].children[0].click({stopPropagation(){}});await flush();
assert.equal((await stale.result).state,"stale");assert.equal(p.probe.status().executions,1);
const lost=p.probe.start();await flush();active="g2";for(const c of [g,p,g2])for(const [n,f] of c.callbacks.values())if(n==="userConnected")f();
await flush();assert.equal((await lost.result).state,"unavailable");assert.equal(g.probe.status().holds,g.probe.status().releases);
p.probe.dispose();g.probe.dispose();g2.probe.dispose();await flush();
assert.equal(p.callbacks.size,0);assert.equal(p.timers.size,0);assert.equal(Object.keys(g.host.CONFIG.queries).length,0);

console.log('PASS: isolated synthetic Foundry probe fixture and teardown');
})().catch(error=>{console.error(error);process.exitCode=1;});
