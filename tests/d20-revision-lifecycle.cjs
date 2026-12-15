'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{const dir=path.join(__dirname,'../scripts/roll-revision');const load=file=>'data:text/javascript;base64,'+Buffer.from(fs.readFileSync(path.join(dir,file),'utf8')).toString('base64');const [api,pool,candidateApi]=await Promise.all(['lifecycle.js','pool.js','candidates.js'].map(file=>import(load(file))));
const {createRollRevisionLifecycle:create}=api;
const {reviseD20Pool,d20RevisionNeedsDie}=pool;
const {createRollRevisionCandidates}=candidateApi;
let charge=3,canSpend=true,draws=0,rollWrites=0,debits=0,restores=0,animations=0,errors=0;
let drawHook=null,rollState="applied",debitState="applied",restoreState="applied",animateThrows=false;
const user={id:"p",isGM:false};
const actor={uuid:"Actor.a",testUserPermission:()=>true};
const initial=()=>({values:[7],mode:"normal",selected:0});
const message={id:"m",timestamp:1,type:"check",speakerActor:actor,isAuthor:true,isContentVisible:true,isRoll:true,
  canUserModify:()=>true,rolls:[initial()],toObject(){return {id:this.id,rolls:this.rolls,whisper:[]};}};
const messages=new Map([[message.id,message]]);
const readRoll=r=>({snapshot:JSON.stringify(r),pool:r});
const candidates=createRollRevisionCandidates({currentUser:()=>user,lookupMessage:id=>messages.get(id),
 listMessages:()=>messages.values(),systemVersion:()=>"6.0.5",readRoll,verifyContext:()=>"native-check"});
const queue=new WeakMap();
const queueActor=(a,fn)=>{const task=(queue.get(a)??Promise.resolve()).then(fn);queue.set(a,task.catch(()=>{}));return task;};
const revision={needsDie:d20RevisionNeedsDie,reconstruct:(r,c,v)=>{const next=reviseD20Pool(r,c,v);return next?{...next,roll:next.pool}:null;}};
function setup(){
 return create({candidates,revision,queueActor,readCounter:()=>({property:"counters.i.value",value:charge,canSpend}),
  drawDie:async()=>{draws++;if(drawHook)await drawHook();return {total:14,terms:[{number:1,faces:20,modifiers:[],results:[{result:14,active:true}]}]};},
  writeRoll:async({handle,context,revision})=>{rollWrites++;
    if(rollState==="throw")throw Error("transport");
    if(rollState!=="applied")return {state:rollState};
    if(!candidates.recheck(handle))return {state:"not-applied"};
    const before=context.roll;message.rolls=[revision.roll];return {state:"applied",receipt:{before,after:revision.roll}};},
  debitCounter:async({counter,nextValue,receipt})=>{debits++;
    if(debitState==="throw")throw Error("transport");
    if(debitState!=="applied")return {state:debitState};
    if(charge!==counter.value||!canSpend||message.rolls[0]!==receipt.after)return {state:"not-applied"};
    charge=nextValue;return {state:"applied"};},
  restoreRoll:async({receipt})=>{restores++;
    if(restoreState!=="applied"||message.rolls[0]!==receipt.after)return {state:"not-applied"};
    message.rolls=[receipt.before];return {state:"applied"};},
  animate:async data=>{animations++;assert.equal(data.committed,true);if(animateThrows)throw Error("DSN");},
  onError:()=>errors++});
}
let service=setup();
assert.equal((await service.inspire(actor)).state,"completed");assert.equal(charge,2);assert.equal(message.rolls[0].values.join(","),"7,14");assert.equal(draws,1);assert.equal(animations,1);
assert.equal((await service.inspire(actor)).state,"completed");assert.equal(charge,1);assert.equal(message.rolls[0].values.length,3);
assert.equal((await service.revise("m",{kind:"mode",mode:"advantage"})).state,"completed");assert.equal(charge,1);assert.equal(draws,2);assert.equal(message.rolls[0].selected,1);
assert.equal((await service.revise("m",{kind:"inspiration"})).state,"unsupported");
canSpend=false;assert.equal((await service.inspire(actor)).state,"unavailable");assert.equal(draws,2);canSpend=true;
charge=0;assert.equal((await service.inspire(actor)).state,"unavailable");charge=3;
message.isContentVisible=false;assert.equal((await service.inspire(actor)).state,"unavailable");message.isContentVisible=true;
const saved=message.rolls[0];
drawHook=()=>{charge=2;};assert.equal((await service.inspire(actor)).state,"stale");assert.equal(message.rolls[0],saved);assert.equal(debits,2);drawHook=null;charge=3;
rollState="not-applied";assert.equal((await service.inspire(actor)).state,"failed");assert.equal(charge,3);assert.equal(debits,2);rollState="applied";
debitState="not-applied";assert.equal((await service.inspire(actor)).state,"failed");assert.equal(message.rolls[0],saved);assert.equal(charge,3);assert.equal(restores,1);
debitState="applied";animateThrows=true;
assert.equal((await service.inspire(actor)).state,"completed");assert.equal(charge,2);assert.equal(errors,1);animateThrows=false;
const pair=await Promise.all([service.inspire(actor),service.inspire(actor)]);
assert.equal(pair[0].state,"completed");assert.equal(pair[1].state,"stale");assert.equal(charge,1);
debitState="throw";const prevRestores=restores;assert.equal((await service.inspire(actor)).state,"uncertain");
assert.equal(restores,prevRestores);assert.equal((await service.inspire(actor)).state,"blocked");assert.equal((await service.revise("m",{kind:"mode",mode:"normal"})).state,"blocked");
service=setup();debitState="applied";rollState="throw";const prevDebits=debits;
assert.equal((await service.inspire(actor)).state,"uncertain");assert.equal(debits,prevDebits);
service=setup();rollState="applied";debitState="not-applied";restoreState="not-applied";
assert.equal((await service.inspire(actor)).state,"uncertain");assert.equal((await service.inspire(actor)).state,"blocked");

console.log('PASS: revision lifecycle, sequential charges and ambiguous writes');
})().catch(error=>{console.error(error);process.exitCode=1;});
