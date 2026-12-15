'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{const api=await import('data:text/javascript;base64,'+Buffer.from(fs.readFileSync(path.join(__dirname,'../scripts/activity-execution/native-bridge.js'),'utf8')).toString('base64'));
const {installNativeConsumptionBridge:install}=api;
let registered=0,disposed=0,observed=0,calls=0,errors=0;
const callbacks=new Map(),hooks={on:(name,fn)=>{callbacks.set(name,fn);return name;},off:(name,id)=>callbacks.delete(id)};
const original=function(c,m,...rest){calls++;return {receiver:this,c,m,rest};};
const prototype={consume:original};const a=Object.create(prototype);
const tracked=new WeakSet();
const service={register:()=>{registered++;return true;},observe:(activity,c,m)=>{observed++;tracked.add(c);},
 consume:async(activity,c,m,native)=>tracked.has(c)?false:native.call(activity,c,m),dispose:()=>disposed++};
let bad=false;try{install({service,hooks,prototype,expectedConsume:()=>{}});}catch{bad=true;}
assert.equal(bad,true);assert.equal(registered,0);
const handle=install({service,hooks,prototype,expectedConsume:original,onError:()=>errors++});
assert.equal(registered,1);const c={},m={};const callback=callbacks.get("dnd5e.preUseActivity");
assert.equal(callback(a,c,{},m),undefined);assert.equal(observed,1);
assert.equal(await a.consume(c,m),false);assert.equal(calls,0);
const other={},r=await a.consume(other,m,7);assert.equal(r.receiver,a);assert.equal(r.c,other);assert.equal(r.m,m);assert.equal(r.rest[0],7);assert.equal(calls,1);
const direct={consume:original};callback(direct,{},null,{});assert.equal(observed,1);
handle.dispose();handle.dispose();assert.equal(disposed,1);assert.equal(callbacks.size,0);assert.equal(prototype.consume,original);
const second=install({service,hooks,prototype,expectedConsume:original});const newer=()=>true;prototype.consume=newer;second.dispose();
assert.equal(prototype.consume,newer);assert.equal(disposed,2);assert.equal(errors,0);
prototype.consume=original;bad=false;try{install({service:{...service,register:()=>false},hooks,prototype,expectedConsume:original});}catch{bad=true;}
assert.equal(bad,true);assert.equal(prototype.consume,original);assert.equal(callbacks.size,0);

console.log('PASS: explicit native consume bridge, preservation and cleanup');
})().catch(error=>{console.error(error);process.exitCode=1;});
