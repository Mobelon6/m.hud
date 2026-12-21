'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{const api=await import('data:text/javascript;base64,'+Buffer.from(fs.readFileSync(path.join(__dirname,'../scripts/roll-revision/candidates.js'),'utf8')).toString('base64'));
const {createRollRevisionCandidates:create,nativeRollCategory:category}=api;
const p={id:"p",isGM:false},q={id:"q",isGM:false},g={id:"g",isGM:true};
let user=p,version="6.0.5",provider="native-check",reads=0,hiddenReads=0;
const actor={uuid:"Actor.a",testUserPermission:u=>u===p||u===g};
const other={uuid:"Actor.b",testUserPermission:()=>true};
const synthetic={uuid:"Scene.s.Token.t.Actor.a",testUserPermission:()=>true};
const messages=new Map();
function make(id,time,who=p,subject=actor,type="check"){
 const r={value:7,pool:{values:[7],mode:"normal",selected:0}};
 const m={id,timestamp:time,author:who,speakerActor:subject,type,system:{},isContentVisible:true,isRoll:true,
  get isAuthor(){return this.author===user;},canUserModify:u=>u===g||u===who,
  rolls:[r],getFlag:()=>type,toObject(){return {id:this.id,timestamp:this.timestamp,type:this.type,system:this.system,
    author:this.author.id,blind:this.blind??false,whisper:this.whisper??[],rolls:this.rolls.map(x=>x.value)};}};
 messages.set(id,m);return m;
}
const a=make("a",10),b=make("b",20),damage=make("damage",30,p,actor,"damage");
make("other",40,p,other);make("synthetic",50,p,synthetic);
const foreign=make("foreign",60,q,actor);
const hidden=make("hidden",70);hidden.isContentVisible=false;
Object.defineProperty(hidden,"rolls",{get(){hiddenReads++;throw Error("hidden roll read");}});
const c=create({currentUser:()=>user,lookupMessage:id=>messages.get(id),listMessages:()=>messages.values(),
 systemVersion:()=>version,readRoll:r=>{reads++;return r.pool?{pool:r.pool,snapshot:JSON.stringify(r)}:null;},
 verifyContext:({category})=>category==="check"?provider:null});
let h=c.latest(actor);assert.equal(h.messageId,"b");assert.equal(hiddenReads,0);assert.equal(reads,1);
assert.equal(c.select("hidden"),null);assert.equal(c.select("foreign"),null);assert.equal(c.select("damage"),null);assert.equal(hiddenReads,0);
assert.equal(c.recheck(h).roll,b.rolls[0]);
assert.equal(c.recheck({...h}),null);
b.whisper=["p"];assert.equal(c.recheck(h),null);delete b.whisper;
h=c.latest(actor);b.blind=true;assert.equal(c.recheck(h),null);delete b.blind;
h=c.latest(actor);b.rolls[0].value=12;assert.equal(c.recheck(h),null);b.rolls[0].value=7;
h=c.latest(actor);provider="different";assert.equal(c.recheck(h),null);provider="native-check";
h=c.latest(actor);actor.testUserPermission=()=>false;assert.equal(c.recheck(h),null);assert.equal(c.latest(actor),null);actor.testUserPermission=u=>u===p||u===g;
h=c.latest(actor);const newest=make("new",80);assert.equal(c.recheck(h),null);assert.equal(c.latest(actor).messageId,"new");
newest.rolls.push({});assert.equal(c.latest(actor),null);messages.delete("new");
const tied=make("tie",20);assert.equal(c.latest(actor),null);messages.delete("tie");
h=c.latest(actor);messages.delete("b");assert.equal(c.recheck(h),null);messages.set("b",b);
h=c.latest(actor);messages.set("b",{...b});assert.equal(c.recheck(h),null);messages.set("b",b);
h=c.latest(actor);user=q;assert.equal(c.recheck(h),null);user=g;
assert.equal(c.select("foreign").messageId,"foreign");assert.equal(c.select("hidden"),null);assert.equal(c.latest(actor),null);
user=p;const death=make("death",90,p,actor,"save");death.system.type="death";assert.equal(category(death,version),"death");assert.equal(c.latest(actor),null);messages.delete("death");
version="5.3.3";assert.equal(category({getFlag:()=>"skill"},version),"skill");assert.equal(c.latest(actor).messageId,"b");
h=c.latest(actor);version="6.0.5";assert.equal(c.recheck(h),null);
version="6.1.2";
assert.equal(c.pick(actor,"b").messageId,"b");
assert.equal(c.pick(actor,"foreign"),null);
assert.equal(c.pick(actor,"hidden"),null);
version="6.0.5";
const combined=make("midi",100,p,actor,"usage");
combined.isRoll=false;
combined.rolls[0].options={"midi-qol":{rollType:"attack"}};
combined.rolls.push({value:4,options:{"midi-qol":{rollType:"defaultDamage"}}});
assert.equal(category(combined,version),"attack");
const mixed=create({currentUser:()=>user,lookupMessage:id=>messages.get(id),listMessages:()=>messages.values(),
 systemVersion:()=>version,readRoll:r=>r.pool?{pool:r.pool,snapshot:JSON.stringify(r)}:null,verifyContext:()=>provider});
assert.equal(mixed.recheck(mixed.latest(actor)).roll,combined.rolls[0]);
messages.delete("midi");
provider=null;assert.equal(c.latest(actor),null);assert.equal(hiddenReads,0);

console.log('PASS: roll candidate selection, visibility and stale-context guards');
})().catch(error=>{console.error(error);process.exitCode=1;});
