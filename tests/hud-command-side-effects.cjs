'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');

async function run(main, hud, assert) {
  const names=['useHudItem','togglePassiveEffectFromHud'];
  const source=names.map(name=>{
    const start=main.indexOf('async function '+name+'('),end=main.indexOf('\n}',start);
    assert.ok(start>=0&&end>start,name);return main.slice(start,end+2);
  }).join('\n');
  assert.ok(hud.includes('return await useHudItem(actor, item, event);'));
  const actor={isOwner:true,items:new Map()};
  let currentActor=true, itemCalls=0, sessions=0, beforeCallback=null;
  const item={id:'i',isOwner:true,async use(config,dialog){itemCalls++;return {config,dialog};}};
  actor.items.set(item.id,item);
  let live=null, allowed=true, propagation=true, beforeCopy=null, beforeFlag=null, writes=0, deletes=0, unsets=0;
  const e={resourceActorCanWrite:a=>a===actor&&currentActor&&a.isOwner,
    actorItemById:(a,id)=>a.items.get(id),
    runHudUse:async(kind,callback,{validate})=>{
      sessions++;assert.equal(kind,'item');assert.equal(validate(),true);
      beforeCallback?.();return callback();
    },
    effectActor:()=>actor,effectIsCurrentDocument:effect=>effect===live,
    canHudEffectAction:(a,e,kind)=>a===actor&&e.isOwner&&allowed&&(kind==='apply'||kind==='remove'),
    effectHasAdjustableDuration:()=>false,effectMustBeDeletedWhenEnded:()=>false,
    removeTemporaryItemCopy:async()=>{beforeCopy?.();return true;},
    refreshNativeEffectDuration:()=>{},scheduleRender:()=>{},
    customDnd5eSelectedStatusPropagationEnabled:()=>propagation,
    MODULE_ID:'m',CUSTOM_DND5E_ID:'custom',PASSIVE_HUD_DISABLED_FLAG:'passive',console:{warn(){}}
  };
  const api=new Function(...Object.keys(e),source+'\nreturn {'+names.join(',')+'};')(...Object.values(e));
  const event={shiftKey:true};
  assert.deepEqual(await api.useHudItem(actor,item,event),{config:{event,legacy:false},dialog:{event}});
  assert.equal(itemCalls,1);
  beforeCallback=()=>actor.items.set(item.id,{...item});
  assert.equal(await api.useHudItem(actor,item,event),null);assert.equal(itemCalls,1);
  assert.equal(await api.useHudItem(actor,item,event),undefined);assert.equal(sessions,2);
  actor.items.set(item.id,item);beforeCallback=()=>{item.isOwner=false;};
  assert.equal(await api.useHudItem(actor,item,event),null);assert.equal(itemCalls,1);
  item.isOwner=true;currentActor=false;assert.equal(await api.useHudItem(actor,item,event),undefined);
  currentActor=true;
  const make=(parent,disabled=false,ignore=false)=>({
    parent:{documentName:parent},disabled,isOwner:true,ignore,
    async update(delta){writes++;this.disabled=delta.disabled;},
    async delete(){deletes++;live=null;},
    getFlag(){return this.ignore;},
    async setFlag(){this.ignore=true;beforeFlag?.();},
    async unsetFlag(){unsets++;this.ignore=false;}
  });
  const a=make('Item',true);live=a;
  beforeCopy=()=>{live=make('Item',true);};
  assert.equal(await api.togglePassiveEffectFromHud(a),false);assert.equal(writes,0);
  live=a;beforeCopy=()=>{allowed=false;};
  assert.equal(await api.togglePassiveEffectFromHud(a),false);assert.equal(writes,0);
  allowed=true;beforeCopy=null;
  assert.equal(await api.togglePassiveEffectFromHud(a),true);assert.equal(a.disabled,false);assert.equal(writes,1);
  const b=make('Actor');live=b;
  beforeFlag=()=>{allowed=false;};
  assert.equal(await api.togglePassiveEffectFromHud(b),false);assert.equal(b.ignore,false);assert.equal(unsets,1);assert.equal(deletes,0);
  allowed=true;beforeFlag=()=>{live=make('Actor');};
  assert.equal(await api.togglePassiveEffectFromHud(b),false);assert.equal(deletes,0);assert.equal(unsets,1);
  const c=make('Actor',false,true);live=c;beforeFlag=null;
  assert.equal(await api.togglePassiveEffectFromHud(c),true);assert.equal(deletes,1);assert.equal(unsets,1);
  const d=make('Actor');live=d;d.delete=async()=>{throw Error('veto');};
  let rejected=false;try{await api.togglePassiveEffectFromHud(d);}catch(error){rejected=error.message==='veto';}
  assert.equal(rejected,true);assert.equal(d.ignore,false);assert.equal(unsets,2);
}

run(fs.readFileSync(path.join(__dirname,'../scripts/main.js'),'utf8'),fs.readFileSync(path.join(__dirname,'../scripts/main-hud/index.js'),'utf8'),assert).then(()=>console.log('PASS: direct Item use and passive effect authority')).catch(error=>{console.error(error);process.exitCode=1;});
