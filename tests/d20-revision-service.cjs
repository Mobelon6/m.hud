'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{const dir=path.join(__dirname,'../scripts/roll-revision');const load=file=>'data:text/javascript;base64,'+Buffer.from(fs.readFileSync(path.join(dir,file),'utf8').replace(/from "\.\/(.*?)"/g,(_m,dep)=>'from "'+load(dep)+'"')).toString('base64');const api=await import(load('service.js'));
const {createRollRevisionService:create}=api;
const clone=x=>JSON.parse(JSON.stringify(x));
class RollTerm{
 static fromData(d){return new ({D20Die,NumericTerm,OperatorTerm,Die}[d.class])(d);}
 constructor(d){Object.assign(this,clone(d));}
 toJSON(){return clone({...this,class:this.constructor.name});}
}
class Die extends RollTerm{get total(){return this.results.filter(r=>r.active).reduce((s,r)=>s+r.result,0);}}
class D20Die extends Die{}
class NumericTerm extends RollTerm{get total(){return this.number;}}
class OperatorTerm extends RollTerm{}
class Roll{
 static getFormula(terms){return terms.map(t=>t instanceof Die?t.number+"d"+t.faces+t.modifiers.join(""):t.operator??t.number).join(" ");}
 static fromData(d){return new D20Roll(d);}
}
class D20Roll extends Roll{
 constructor(d){super();this.terms=d.terms.map(t=>RollTerm.fromData(t));this.total=d.total;this.options=clone(d.options);this.formula=d.formula;}
 toJSON(){return {class:"D20Roll",evaluated:true,formula:this.formula,total:this.total,terms:this.terms.map(t=>t.toJSON()),options:clone(this.options)};}
 static async toMessage(rolls,data){const mode=rolls[0].options.advantageMode;
 return {rolls:rolls.map(r=>r.toJSON()),flavor:data.flavor+(mode===1?" (Advantage)":mode===-1?" (Disadvantage)":"")};}
}
class Node{
 constructor(tag){this.tagName=tag;this.children=[];this.parent=null;this.isConnected=true;}
 append(...nodes){for(const node of nodes){node.parent=this;this.children.push(node);}}
 remove(){this.isConnected=false;if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);}
 setAttribute(k,v){this[k]=v;}addEventListener(k,f){this[k]=f;}
 get lastElementChild(){return this.children.at(-1);}
 querySelector(s){return s===".message-content"?this.children[0]:null;}
}
let repeats=0,charge=3,draws=0,updates=0,sets=0,allowed=true,errors=0,afterUpdate=null;
const outcomes=[],user={id:"p",isGM:false};
const actor={uuid:"Actor.a",testUserPermission:()=>allowed,async setFlag(ns,path,v){sets++;charge=v;return this;}};
const original=new D20Roll({formula:"1d20 + 4",total:11,options:{configured:true,advantageMode:0},
 terms:[{class:"D20Die",number:1,faces:20,results:[{result:7,active:true}],modifiers:[],options:{advantageMode:0}},
 {class:"OperatorTerm",operator:"+"},{class:"NumericTerm",number:4}]});
const message={id:"m",timestamp:1,type:"check",speakerActor:actor,isAuthor:true,isContentVisible:true,isRoll:true,
 canUserModify:()=>true,rolls:[original],flavor:"Ability check",whisper:["p"],blind:false,modified:1,
 toObject(){return {id:this.id,rolls:this.rolls.map(r=>r.toJSON()),flavor:this.flavor,whisper:this.whisper,blind:this.blind,_stats:{modifiedTime:this.modified}};},
 async update(patch,options){this.lastCue=options?.dioFlashD20;updates++;this.rolls=patch.rolls.map(Roll.fromData);this.flavor=patch.flavor;this.modified++;if(afterUpdate)afterUpdate();return this;}};
const messages=new Map([[message.id,message]]);
let tail=Promise.resolve(),drawHook=null;
const service=create({onRepeat:m=>{assert.equal(m,message);repeats++;},classes:{Roll,RollTerm,D20Roll,D20Die,NumericTerm,OperatorTerm,Die},currentUser:()=>user,
 lookupMessage:id=>messages.get(id),listMessages:()=>messages.values(),systemVersion:()=>"6.0.5",
 verifyContext:()=>allowed?"native-check":null,queueActor:(_a,fn)=>{const t=tail.then(fn);tail=t.catch(()=>{});return t;},
 readCounter:()=>({property:"counters.i.value",value:charge,canSpend:allowed}),canWriteActor:()=>allowed,
 drawDie:async()=>{draws++;if(drawHook)await drawHook();return {total:14,terms:[{number:1,faces:20,modifiers:[],results:[{result:14,active:true}]}]};},
 localize:k=>k.split(".").at(-1),document:{createElement:t=>new Node(t)},onError:()=>errors++,onOutcome:s=>outcomes.push(s)});
const root=new Node("li"),content=new Node("div");root.append(content);
const click=b=>b.click({preventDefault(){},stopPropagation(){}});
assert.equal(service.renderChat(message,root),true);
assert.equal(content.children.length,1);assert.equal(content.children[0].children.length,2);
assert.equal(service.renderChat(message,root),true);assert.equal(content.children.length,1);
const otherRoot=new Node("li"),otherContent=new Node("div");otherRoot.append(otherContent);
assert.equal(service.renderChat(message,otherRoot),true);
const stale=content.children[0].children[1],otherStale=otherContent.children[0].children[1];
let during=false;
afterUpdate=()=>{
 assert.equal(service.renderChat(message,otherRoot),true);
 during=otherContent.children[0].children.every(b=>b.disabled);
};
const newer={...message,id:"newer",timestamp:2};
messages.set(newer.id,newer);
assert.equal(service.pick({...actor},message.id),null);
assert.equal(service.pick(actor,"missing"),null);
const picked=service.pick(actor,message.id);
assert.equal(picked.messageId,message.id);
assert.equal(draws,0);assert.equal(sets,0);
messages.set("third",{...newer,id:"third",timestamp:3});
assert.equal((await service.inspire(actor,picked)).state,"completed");
assert.equal(newer.rolls[0].terms[0].results.length,1);
assert.equal((await service.inspire(actor,picked)).state,"stale");
messages.delete("newer");messages.delete("third");
assert.equal(charge,2);assert.equal(draws,1);assert.equal(sets,1);
assert.equal(during,true);afterUpdate=null;
assert.equal(otherContent.children[0].children.length,4);
assert.equal(otherContent.children[0].children[3].disabled,false);
const outcomesBefore=outcomes.length;
await click(stale);await click(otherStale);assert.equal(outcomes.length,outcomesBefore);assert.equal(draws,1);assert.equal(updates,1);
let row=content.children[0];assert.equal(row.children.length,4);assert.equal(row.children[3].textContent,"14");
message.lastCue=null;
await click(row.children[3]);assert.equal(message.lastCue,0,"manual selection flashes the primary roll");
const beforeRepeat=updates;
await click(content.children[0].children[3]);
assert.equal(repeats,1);assert.equal(updates,beforeRepeat);
assert.equal(message.rolls[0].total,18);assert.equal(charge,2);assert.equal(draws,1);
row=content.children[0];await click(row.children[1]);assert.equal(message.rolls[0].total,11);assert.equal(charge,2);
assert.equal(content.children[0].children.length,4);
const writes=updates;
await click(content.children[0].children[1]);
assert.equal(repeats,2);assert.equal(draws,1);assert.equal(updates,writes);assert.equal(charge,2);
assert.equal((await service.inspire(actor)).state,"completed");assert.equal(charge,1);assert.equal(draws,2);
assert.equal(message.rolls[0].terms[0].results.length,3);assert.equal(message.whisper.join(","),"p");
message.isContentVisible=false;assert.equal(service.renderChat(message,root),false);assert.equal(content.children.length,0);
assert.equal((await service.inspire(actor)).state,"unavailable");assert.equal(charge,1);message.isContentVisible=true;
allowed=false;assert.equal(service.renderChat(message,root),false);assert.equal((await service.inspire(actor)).state,"unavailable");allowed=true;
let resolve;drawHook=()=>new Promise(r=>resolve=r);const pending=service.inspire(actor);for(let n=0;n<10&&!resolve;n++)await Promise.resolve();
assert.equal(service.busy(),true);assert.equal(service.dispose(),false);
assert.equal(service.renderChat(message,root),true);
assert.equal(content.children[0].children.every(b=>b.disabled),true);
assert.equal((await service.inspire(actor)).state,"busy");
resolve();assert.equal((await pending).state,"completed");assert.equal(charge,0);
assert.equal(service.renderChat(message,root),true);assert.equal(service.dispose(),true);assert.equal(content.children.length,0);assert.equal(otherContent.children.length,0);
assert.equal(service.renderChat(message,root),false);assert.equal((await service.inspire(actor)).state,"unavailable");
assert.equal(errors,0);

// Single chat document, two independent spends, manual pick and automatic modes.
message.rolls=[new D20Roll({...original.toJSON(),total:14,terms:original.toJSON().terms.map((t,i)=>i?t:{...t,results:[{result:10,active:true}]})})];
message.flavor="Ability check";charge=2;drawHook=null;afterUpdate=null;
const dice=[15,14],priorSets=sets;
const example=create({classes:{Roll,RollTerm,D20Roll,D20Die,NumericTerm,OperatorTerm,Die},currentUser:()=>user,
 lookupMessage:id=>messages.get(id),listMessages:()=>messages.values(),systemVersion:()=>"6.0.5",
 verifyContext:()=>"native-check",queueActor:(_a,fn)=>fn(),
 readCounter:()=>({property:"counters.i.value",value:charge,canSpend:true}),canWriteActor:()=>true,
 drawDie:async()=>{const result=dice.shift();assert.ok(result);return {total:result,terms:[{number:1,faces:20,modifiers:[],results:[{result,active:true}]}]};},
 localize:k=>k.split(".").at(-1),document:{createElement:t=>new Node(t)}});
example.renderChat(message,root);
for(const expected of [1,0]){
 assert.equal((await example.inspire(actor)).state,"completed");assert.equal(charge,expected);
}
assert.equal(sets-priorSets,2);assert.equal(messages.size,1);
assert.deepEqual(message.rolls[0].terms[0].results.map(r=>r.result),[10,15,14]);
for(const [button,total] of [[4,18],[0,19],[1,14],[2,14],[3,19],[2,14]]){
 await click(content.children[0].children[button]);
 assert.equal(message.rolls[0].total,total);
 assert.equal(message.rolls[0].terms[0].results.filter(r=>r.active).length,1);
 assert.deepEqual(content.children[0].children.slice(2).map(b=>b.textContent),["10","15","14"]);
}
assert.equal(sets-priorSets,2);assert.equal(dice.length,0);
example.forget(message);assert.equal(content.children.length,0);
// B offers a die on A's card. Only the GM owns the pending roll and writes.
const {createGifts}=await import(load('gifts.js'));
const gm={id:"gm",isGM:true,active:true},sender={id:"b",active:true};
const users=new Map([[gm.id,gm],[sender.id,sender]]);users.activeGM=gm;
let owned=true,balance=2,rolled=0,animations=0;
const donor={uuid:"Actor.b",img:"portrait.png",name:"B",testUserPermission:u=>owned&&u===sender,
 async setFlag(ns,k,v){assert.equal(k,"counters.i.value");balance=v;return this;}};
const readCounter=a=>({canSpend:a===donor,property:"counters.i.value",value:a===donor?balance:0});
message.rolls=[original];message.isAuthor=false;message.author={id:"a"};message.whisper=[];actor.name="A";
const originalSets=sets;
const gmService=create({classes:{Roll,RollTerm,D20Roll,D20Die,NumericTerm,OperatorTerm,Die},currentUser:()=>gm,
 lookupMessage:id=>messages.get(id),listMessages:()=>messages.values(),systemVersion:()=>"6.1.2",
 verifyContext:()=>"native-check",queueActor:(a,fn)=>{assert.equal(a,donor);return fn();},
 readCounter,canWriteActor:a=>a===donor,drawDie:()=>{throw Error("unexpected reroll");},
 animate:({extraRoll})=>{assert.equal(extraRoll.total,19);animations++;},
 localize:k=>k,document:{createElement:t=>new Node(t)}});
const card=new Node("li"),body=new Node("div");card.append(body);card.dataset={messageId:"m"};
card.querySelectorAll=()=>[...body.children];
class Extra{async evaluate(){rolled++;return {total:19,terms:[{number:1,faces:20,modifiers:[],results:[{result:19,active:true}]}]};}}
const host={game:{user:gm,users,messages,system:{version:"6.1.2"}},CONFIG:{queries:{}},foundry:{dice:{Roll:Extra}},
 fromUuidSync:id=>id===donor.uuid?donor:null,document:{createElement:t=>new Node(t),querySelectorAll:()=>[card]},
 ui:{notifications:{info(){},warn(){}}}};
const adapters={service:gmService,readCounter,canWriteActor:a=>a===donor,supported:()=>true,
 revision:{needsDie:()=>true},tr:k=>k,report:e=>{throw e;}};
createGifts(host,adapters);
const player=createGifts({...host,game:{...host.game,user:sender},CONFIG:{queries:{}}},{...adapters,service:{pick:()=>null}});
const query=host.CONFIG.queries["dio-combat-hud.giftD20"];
gm.query=(k,data)=>query(data,{user:sender});
const ask=()=>player.inspire(donor,player.pick(donor,"m"));
const show=async()=>{await new Promise(r=>setImmediate(r));const row=body.children[0];assert.ok(row);assert.equal(row.children[1].textContent,"B");assert.equal(row.children[3].textContent,"19");return row;};
const event={preventDefault(){},stopPropagation(){}};
const request={id:"m",donor:donor.uuid,stamp:1,value:20};
assert.equal(await query(request,{user:{...sender}}),"Unavailable");
message.whisper=["a"];assert.equal(player.pick(donor,"m"),null);message.whisper=[];
let waiting=ask(),line=await show();
assert.equal(balance,2);assert.equal(message.rolls[0].total,11);
assert.equal(await query(request,{user:sender}),"GiftBusy");
line.children[5].click(event);assert.equal((await waiting).state,"GiftDeclined");assert.equal(balance,2);
assert.equal(body.children.length,0);
waiting=ask();line=await show();owned=false;line.children[4].click(event);
assert.equal((await waiting).state,"Unavailable");assert.equal(balance,2);owned=true;
waiting=ask();line=await show();message.modified++;line.children[4].click(event);
assert.equal((await waiting).state,"Unavailable");assert.equal(balance,2);
waiting=ask();line=await show();line.children[4].click(event);line.children[4].click(event);
assert.equal((await waiting).state,"completed");assert.equal(balance,1);assert.equal(sets,originalSets);
assert.equal(rolled,4);assert.equal(animations,1);assert.equal(body.children.length,0);
assert.deepEqual(message.rolls[0].terms[0].results.map(r=>r.result),[7,19]);
console.log("PASS GM gift row, reject, stale, permission loss, double click and exact payer");
console.log('PASS: complete revision composition and stale rendered controls');
})().catch(error=>{console.error(error);process.exitCode=1;});
