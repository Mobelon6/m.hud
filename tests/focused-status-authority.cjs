'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
async function run(main,assert){
 const names=['createFocusedConfiguredStatus','deleteFocusedConfiguredStatus'];
 const source=names.map(name=>{const start=main.indexOf('async function '+name+'('),end=main.indexOf('\n}',start);assert.ok(start>=0&&end>start);return main.slice(start,end+2);}).join('\n');
 let allowed=true,valid=true,live=null,sourceHook=null,flagHook=null,creates=0,deletes=0,unsets=0;
 const actor={effects:new Map(),async deleteEmbeddedDocuments(_type,ids){deletes++;for(const id of ids)this.effects.delete(id);live=null;}};
 const token={actor},target={actor,token};
 const make=()=>({id:'s',parent:actor,isOwner:true,ignore:false,getFlag(){return this.ignore;},updateSource(){this.ignore=true;},async setFlag(){this.ignore=true;await flagHook?.();},async unsetFlag(){this.ignore=false;unsets++;}});
 const ActiveEffect={async fromStatusEffect(){await sourceHook?.();return make();},async create(e){creates++;actor.effects.set(e.id,e);live=e;return e;}};
 const env={getDocumentClass:()=>ActiveEffect,resourceActorCanWrite:a=>a===actor,hudTargetCanExecute:t=>t.actor===actor&&valid,hudEffectPermission:()=>allowed,actorConfiguredStatusEffect:()=>live,customDnd5eSelectedStatusPropagationEnabled:()=>true,effectIsCurrentDocument:e=>e===live,collectionContents:c=>[...c.values()],CUSTOM_DND5E_ID:'custom',MODULE_ID:'m',console:{warn(){}}};
 const api=new Function(...Object.keys(env),source+'\nreturn {'+names.join(',')+'};')(...Object.values(env));
 sourceHook=()=>{valid=false;};
 assert.equal(await api.createFocusedConfiguredStatus(actor,'s',target),false);assert.equal(creates,0);
 valid=true;sourceHook=()=>{live=make();};
 assert.equal(await api.createFocusedConfiguredStatus(actor,'s',target),false);assert.equal(creates,0);
 live=null;sourceHook=null;const effect=await api.createFocusedConfiguredStatus(actor,'s',target);
 assert.equal(effect,live);assert.equal(creates,1);assert.equal(effect.ignore,false);assert.equal(unsets,1);
 flagHook=()=>{effect.isConcealed=true;};
 assert.equal(await api.deleteFocusedConfiguredStatus(actor,'s',target),false);assert.equal(deletes,0);assert.equal(effect.ignore,false);assert.equal(unsets,2);
 effect.isConcealed=false;flagHook=()=>{valid=false;};
 assert.equal(await api.deleteFocusedConfiguredStatus(actor,'s',target),false);assert.equal(deletes,0);assert.equal(unsets,3);
 valid=true;flagHook=()=>{live=make();actor.effects.set(live.id,live);};
 assert.equal(await api.deleteFocusedConfiguredStatus(actor,'s',target),false);assert.equal(deletes,0);assert.equal(unsets,3);
 const replacement=live;flagHook=null;replacement.ignore=true;
 assert.equal(await api.deleteFocusedConfiguredStatus(actor,'s',target),true);assert.equal(deletes,1);assert.equal(unsets,3);
}
run(fs.readFileSync(path.join(__dirname,'../scripts/main.js'),'utf8'),assert).then(()=>console.log('PASS: focused status operation identity and permissions')).catch(error=>{console.error(error);process.exitCode=1;});
