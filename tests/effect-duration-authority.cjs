'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
async function run(main,assert) {
 const names=['writeNativeEffectDuration','expireEffectFromHud','endConcentrationFromHud'];
 const source=names.map(name=>{const start=main.indexOf('async function '+name+'('),end=main.indexOf('\n}',start);assert.ok(start>=0&&end>start,name);return main.slice(start,end+2);}).join('\n');
 let live,allowed=true,writes=0,cleanups=0,registry=0,deletes=0,ends=0,temporaryCalls=0,afterUpdate=null,release;
 const actor={async endConcentration(){ends++;return [{}];}};
 const make=(item=false)=>({parent:actor,item,uuid:'same',canUserModify:()=>allowed,async update(){writes++;await afterUpdate?.();},async delete(){deletes++;}});
 const env={game:{user:{},combat:null},effectIsCurrentDocument:e=>Boolean(e&&e===live),isItemEnchantmentEffect:()=>false,isPersistentItemEffect:e=>Boolean(e.item),normalizedEffectTimerUnit:x=>x,nativeEffectStart:()=>({}),temporaryItemEffectTasks:new Map(),temporaryItemEffect:async()=>{temporaryCalls++;await new Promise(r=>{release=r;});return {};},clearLegacyEffectTimerFlag:async()=>{cleanups++;},refreshNativeEffectDuration:()=>{},syncEffectTimerRegistryMembership:()=>{registry++;},effectIsConcentrationLifecycle:()=>true,effectMustBeDeletedWhenEnded:()=>false};
 const api=new Function(...Object.keys(env),source+'\nreturn {'+names.join(',')+'};')(...Object.values(env));
 const e=make();live=e;
 assert.equal(await api.writeNativeEffectDuration(e,4,'rounds'),true);assert.equal(writes,1);assert.equal(cleanups,1);assert.equal(registry,1);
 allowed=false;assert.equal(await api.writeNativeEffectDuration(e,4,'rounds'),false);assert.equal(await api.expireEffectFromHud(e),false);assert.equal(ends,0);
 allowed=true;afterUpdate=()=>{live=make();};
 assert.equal(await api.writeNativeEffectDuration(e,4,'rounds'),true);assert.equal(cleanups,1);assert.equal(registry,1);
 assert.equal(await api.expireEffectFromHud(e),false);assert.equal(await api.endConcentrationFromHud(actor,e),false);
 assert.equal(await api.endConcentrationFromHud({},live),false);
 assert.equal(await api.endConcentrationFromHud(actor,live),true);assert.equal(ends,1);
 const item=make(true);live=item;afterUpdate=null;
 const first=api.writeNativeEffectDuration(item,4,'rounds');
 await Promise.resolve();await Promise.resolve();await Promise.resolve();
 assert.equal(temporaryCalls,1);
 let permitted=true;const second=api.writeNativeEffectDuration(item,8,'rounds',{validate:()=>permitted});permitted=false;release();
 assert.equal(await first,true);assert.equal(await second,false);assert.equal(temporaryCalls,1);assert.equal(env.temporaryItemEffectTasks.size,0);
 assert.equal(deletes,0);
}
run(fs.readFileSync(path.join(__dirname,'../scripts/main.js'),'utf8'),assert).then(()=>console.log('PASS: native duration queue and exact effect authority')).catch(error=>{console.error(error);process.exitCode=1;});
