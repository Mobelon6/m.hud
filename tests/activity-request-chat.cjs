'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{const api=await import('data:text/javascript;base64,'+Buffer.from(fs.readFileSync(path.join(__dirname,'../scripts/activity-execution/request-chat.js'),'utf8')).toString('base64'));
const {createActivityRequestChat:create,normalizeRequestFormat:format}=api;
class Node{constructor(tag){this.tagName=tag.toUpperCase();this.children=[];this.parentElement=null;this.isConnected=true;}
 append(n){n.parentElement=this;this.children.push(n);}remove(){this.isConnected=false;if(this.parentElement)this.parentElement.children=this.parentElement.children.filter(x=>x!==this);this.parentElement=null;}
 addEventListener(k,f){this[k]=f;}}
const document={createElement:t=>new Node(t)};
const gm={id:"g",active:true,isGM:true},p={id:"p",active:true,isGM:false},other={id:"g2",active:true,isGM:true};
let current=gm,active=gm,rows=[],messages=[],refreshes=[],decisions=[],release,errors=0;
const users=new Map([gm,p,other].map(u=>[u.id,u]));
const inbox={pendingRequests:()=>rows,decide:async(id,choice)=>{decisions.push({id,choice});await new Promise(r=>release=r);rows=[];return true;}};
const adapter={inbox,document,currentUser:()=>current,activeGM:()=>active,lookupUser:id=>users.get(id),localize:k=>k,
 createMessage:async data=>{const m={data,isContentVisible:true};messages.push(m);return m;},
 refreshMessage:async(m,o)=>refreshes.push([m,o]),onError:()=>errors++};
const chat=create(adapter);
const row={id:"private-id",requesterId:"p",request:{scope:"secret",actorUuid:"Actor.secret"},
 presentation:{actorName:"<img>",activityName:"Spell",reasons:["charges","unknown","charges"]},spendModes:["native","remaining","invalid"]};
const flush=async()=>{for(let n=0;n<10;n++)await Promise.resolve();};
assert.equal(format("bad"),"window");assert.equal(format("both"),"both");
rows=[row];chat.sync("window");assert.equal(messages.length,0);
chat.sync("both");chat.sync("both");await flush();assert.equal(messages.length,1);assert.equal(refreshes.length,1);
assert.equal(messages[0].data.whisper.join(","),"g,p");
const raw=JSON.stringify(messages[0].data);
for(const value of ["private-id","Actor.secret","Spell","<img>","charges","remaining","flags","secret"])assert.equal(raw.includes(value),false);
const m=messages[0],root=new Node("li"),pop=new Node("li");
assert.equal(chat.render({...m},root),false);assert.equal(chat.render(m,root),true);assert.equal(chat.render(m,root),true);assert.equal(root.children.length,1);
assert.equal(chat.render(m,pop),true);assert.equal(root.children[0].children[0].textContent,"<img> — Spell");
assert.equal(root.children[0].children.length,5);
const old=root.children[0].children[2];current=other;assert.equal(chat.render(m,new Node("li")),false);
await old.click({stopPropagation(){}});assert.equal(decisions.length,0);current=gm;
const a=old.click({stopPropagation(){}});await pop.children[0].children[3].click({stopPropagation(){}});
assert.equal(decisions.length,1);assert.equal(decisions[0].choice.spend,"native");
release();await a;assert.equal(root.children.length,0);assert.equal(pop.children.length,0);
assert.equal(chat.render(m,root),false);
rows=[{...row,id:"second"}];chat.sync("chat");await flush();assert.equal(messages.length,2);
assert.equal(chat.needsWindow("second"),true,"message without rendered controls needs fallback");
const root2=new Node("li");assert.equal(chat.render(messages[1],root2),true);
assert.equal(chat.needsWindow("second"),false);
root2.children[0].isConnected=false;assert.equal(chat.needsWindow("second"),true);
await root2.children[0].children[2].click({stopPropagation(){}});assert.equal(decisions.length,1);
chat.deleted(messages[1]);chat.sync("chat");await flush();assert.equal(messages.length,2);assert.equal(chat.needsWindow("second"),true);
assert.equal(decisions.length,1);assert.equal(rows.length,1);
chat.dispose();assert.equal(chat.render(messages[1],root),false);
const failure=create({...adapter,createMessage:async()=>{throw Error("denied");}});
failure.sync("chat");await flush();assert.equal(errors,1);assert.equal(failure.needsWindow("second"),true);
failure.sync("chat");await flush();assert.equal(errors,1);failure.dispose();

console.log('PASS: request chat projection, private DTO, local authority and duplicate controls');
})().catch(error=>{console.error(error);process.exitCode=1;});
