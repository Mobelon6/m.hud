'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{const dir=path.join(__dirname,'../scripts/roll-revision');const load=file=>'data:text/javascript;base64,'+Buffer.from(fs.readFileSync(path.join(dir,file),'utf8')).toString('base64');const [api,candidateApi]=await Promise.all(['native-writers.js','candidates.js'].map(file=>import(load(file))));
const {createNativeRevisionWriters:create}=api;
const {createRollRevisionCandidates}=candidateApi;
let charge=3,allowed=true,visible=true,provider="native",updates=0,sets=0,mode="ok",setMode="ok",prepareHook=null;
const user={id:"p",isGM:false};
const actor={uuid:"Actor.a",testUserPermission:()=>true,async setFlag(ns,path,value){
 sets++;assert.equal(ns,"custom-dnd5e");assert.equal(path,"counters.i.value");
 if(setMode==="reject")throw Error("transport");
 charge=value;if(setMode==="ambiguous")return undefined;return this;
}};
class Roll{
 constructor(values,mode="normal",selected=0){this.pool={values,mode,selected};}
 toJSON(){return this.pool;}
 static async toMessage(rolls,data,opts){assert.equal(opts.create,false);assert.equal(opts.rollMode,"selfroll");
 if(prepareHook)await prepareHook();const m=rolls[0].pool.mode;
 return {rolls:rolls.map(r=>r.toJSON()),flavor:data.flavor+(m==="normal"?"":m==="advantage"?" (Advantage)":" (Disadvantage)"),whisper:["p"]};}
}
const message={id:"m",timestamp:1,type:"check",speakerActor:actor,isAuthor:true,get isContentVisible(){return visible;},isRoll:true,
 canUserModify:()=>true,rolls:[new Roll([7])],flavor:"Ability check",whisper:["p"],blind:false,modified:1,content:"original",
 toObject(){return {id:this.id,rolls:this.rolls.map(r=>r.toJSON()),flavor:this.flavor,whisper:this.whisper,blind:this.blind,
 content:this.content,_stats:{modifiedTime:this.modified,lastModifiedBy:"p"}};},
 async update(patch){updates++;assert.equal(Object.keys(patch).sort().join(","),"flavor,rolls");
 if(mode==="reject")throw Error("transport");
 this.rolls=patch.rolls.map(r=>new Roll(r.values,r.mode,r.selected));this.flavor=patch.flavor;this.modified++;
 if(mode==="changed")this.content="external";
 if(mode==="ambiguous")return null;
 return this;}};
const messages=new Map([["m",message]]);
const read=r=>r?.pool?{pool:r.pool,snapshot:JSON.stringify(r.pool)}:null;
const candidates=createRollRevisionCandidates({currentUser:()=>user,lookupMessage:id=>messages.get(id),
 listMessages:()=>messages.values(),systemVersion:()=>"6.0.5",readRoll:read,verifyContext:()=>provider});
const readCounter=()=>({property:"counters.i.value",value:charge,canSpend:allowed});
const writer=create({candidates,revision:{read},readCounter,canWriteActor:()=>allowed,localize:k=>k.endsWith(".Advantage")?"Advantage":"Disadvantage"});
function args(spend=true,mode="advantage"){
 const handle=candidates.latest(actor),context=candidates.recheck(handle),roll=new Roll([...context.pool.values,14],mode,context.pool.values.length);
 return {handle,context,revision:{roll,pool:roll.pool},spend};
}
let a=args(),r=await writer.writeRoll(a);
assert.equal(r.state,"applied");assert.equal(message.flavor,"Ability check (Advantage)");assert.equal(message.whisper.join(","),"p");
let debit={context:a.context,receipt:r.receipt,counter:readCounter(),nextValue:2};
assert.equal((await writer.debitCounter(debit)).state,"applied");assert.equal(charge,2);assert.equal(sets,1);
assert.equal((await writer.debitCounter(debit)).state,"unknown");assert.equal((await writer.restoreRoll(debit)).state,"not-applied");
a=args(true,"disadvantage");r=await writer.writeRoll(a);assert.equal(r.state,"applied");assert.equal(message.flavor,"Ability check (Disadvantage)");
debit={context:a.context,receipt:r.receipt,counter:readCounter(),nextValue:1};allowed=false;
assert.equal((await writer.debitCounter(debit)).state,"not-applied");assert.equal((await writer.restoreRoll(debit)).state,"applied");
assert.equal(message.flavor,"Ability check (Advantage)");assert.equal(charge,2);allowed=true;
a=args();r=await writer.writeRoll(a);assert.equal(r.state,"applied");debit={context:a.context,receipt:r.receipt,counter:readCounter(),nextValue:1};
setMode="reject";let rejected=false;try{await writer.debitCounter(debit);}catch{rejected=true;}assert.equal(rejected,true);
assert.equal((await writer.restoreRoll(debit)).state,"not-applied");setMode="ok";
a=args();prepareHook=()=>{message.content="other";};const u=updates;
assert.equal((await writer.writeRoll(a)).state,"not-applied");assert.equal(updates,u);prepareHook=null;
a=args();mode="ambiguous";assert.equal((await writer.writeRoll(a)).state,"unknown");mode="ok";
a=args();mode="changed";assert.equal((await writer.writeRoll(a)).state,"unknown");mode="ok";
a=args();r=await writer.writeRoll(a);assert.equal(r.state,"applied");debit={context:a.context,receipt:r.receipt,counter:readCounter(),nextValue:1};
charge=1;assert.equal((await writer.debitCounter(debit)).state,"not-applied");message.content="later";
assert.equal((await writer.restoreRoll(debit)).state,"not-applied");assert.equal(charge,1);
a=args(false,"normal");r=await writer.writeRoll(a);assert.equal(r.state,"applied");assert.equal(message.flavor,"Ability check");
assert.equal((await writer.debitCounter({context:a.context,receipt:r.receipt,counter:readCounter(),nextValue:0})).state,"unknown");
a=args();visible=false;assert.equal((await writer.writeRoll(a)).state,"not-applied");visible=true;
a=args();r=await writer.writeRoll(a);assert.equal(r.state,"applied");debit={context:a.context,receipt:r.receipt,counter:readCounter(),nextValue:0};
setMode="ambiguous";assert.equal((await writer.debitCounter(debit)).state,"unknown");assert.equal(charge,0);
assert.equal((await writer.restoreRoll(debit)).state,"not-applied");

console.log('PASS: native revision writer receipts, local readback and conditional restoration');
})().catch(error=>{console.error(error);process.exitCode=1;});
