'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {sanitizeModuleSource}=require('./load-runtime-source.cjs');
const source=sanitizeModuleSource(fs.readFileSync(path.join(__dirname,'../scripts/time/area-lifecycle.js'),'utf8'));
async function run(source, assert) {
  const registry=new Map(), timers=[];let serial=0, maintenance=0, writes=0, count=0, enabled=true;
  const eq=(a,b)=>{assert.equal(a,b);count++;};
  const user={id:'gm',isGM:true};
  const actor={uuid:'Actor.A',documentName:'Actor',effects:new Map(),isOwner:true};
  const foreign={uuid:'Actor.B',documentName:'Actor',effects:new Map(),isOwner:true};
  registry.set(actor.uuid,actor);registry.set(foreign.uuid,foreign);
  const makeEffect=(parent,conc=false)=>{const id='e'+ ++serial;
    const e={id,uuid:parent.uuid+'.ActiveEffect.'+id,parent,conc,flags:{},duration:{units:'minutes',value:1,remaining:60},
      async delete(){parent.effects.delete(id);registry.delete(this.uuid);}};
    parent.effects.set(id,e);registry.set(e.uuid,e);return e;};
  const makeArea=(dependency=null)=>{const uuid='Scene.s.Region.'+ ++serial;
    const d={uuid,documentName:'Region',flags:{dnd5e:{dependentOn:dependency}},deleted:false,
      async update(data){writes++;for(const [key,value] of Object.entries(data)){const [,scope,flag]=key.split('.');(this.flags[scope]??={})[flag]=value;}if(this.afterUpdate)await this.afterUpdate();},
      async delete(){this.deleted=true;registry.delete(uuid);}};
    registry.set(uuid,d);return d;};
  const env={game:{user,users:{activeGM:user},settings:{get:()=>false}},CONFIG:{time:{roundTime:6}},
    foundry:{utils:{randomID:()=>String(++serial)}},globalThis:{fromUuidSync:u=>registry.get(u)},console:{warn(){}},
    setTimeout:fn=>{timers.push(fn);return timers.length;}};
  const factory=new Function(...Object.keys(env),source+'\nreturn createAreaLifecycle;')(...Object.values(env));
  const api=factory({moduleId:'dio',enabled:()=>enabled,durationFor:()=>({units:'minutes',value:1}),requiresConcentration:a=>a.concentration,
    isConcentration:e=>e.conc,createMaintenance:async(a,areas,runId)=>{maintenance++;const e=makeEffect(actor);e.flags.dio={regionMaintenance:{maintenance:true,runId}};return e;}});
  const drain=async()=>{for(let i=0;i<20;i++){await Promise.resolve();while(timers.length)await timers.shift()();}};
  const start=(concentration=true)=>{const activity={uuid:'Activity.a',id:'a',actor,item:{uuid:'Item.a'},target:{template:{type:'circle'}},concentration},workflow={},config={workflow};api.begin(activity,config);return{activity,workflow,config};};
  const post=(u,areas)=>api.postUse(u.activity,u.config,{templates:areas});
  let u=start(), d=makeArea();post(u,[d]);api.settled(u.workflow,{preamble:true});await drain();eq(writes,0);
  let e=makeEffect(actor,true);api.settled(u.workflow);await drain();eq(d.flags.dio.areaLifecycle.effectUuid,e.uuid);
  await e.delete();api.onEffect(e);await drain();eq(d.deleted,true);
  u=start();const other=makeEffect(foreign,true);d=makeArea(other.uuid);post(u,[d]);api.settled(u.workflow);await drain();eq(d.flags.dio,undefined);eq(d.deleted,false);
  u=start(false);const previous=makeEffect(actor);const another=makeEffect(actor);
  d=makeArea(previous.uuid);const d2=makeArea(another.uuid);post(u,[d,d2]);api.settled(u.workflow);await drain();eq(maintenance,0);eq(d.flags.dio,undefined);
  u=start();e=makeEffect(actor,true);d=makeArea();d.afterUpdate=async()=>{await e.delete();api.onEffect(e);};post(u,[d]);api.settled(u.workflow);await drain();eq(d.deleted,true);
  u=start();e=makeEffect(actor,true);d=makeArea();d.flags.dio={areaLifecycle:{runId:'other',effectUuid:'elsewhere'}};post(u,[d]);api.settled(u.workflow);await drain();eq(d.flags.dio.areaLifecycle.runId,'other');
  u=start(false);d=makeArea();post(u,[d]);api.settled(u.workflow);await drain();eq(maintenance,1);
  const synthetic=registry.get(d.flags.dio.areaLifecycle.effectUuid);eq(Boolean(synthetic),true);
  synthetic.disabled=true;api.onEffect(synthetic);await drain();eq(d.deleted,true);eq(registry.has(synthetic.uuid),false);
  u=start();e=makeEffect(actor,true);d=makeArea(e.uuid);post(u,[d]);api.settled(u.workflow);await drain();
  const replacement={...d,flags:{dnd5e:{dependentOn:'new'},dio:{areaLifecycle:{runId:'new',effectUuid:'new'}}}};
  registry.set(d.uuid,replacement);api.register(replacement);api.forget(d);
  await e.delete();api.onEffect(e);await drain();eq(replacement.deleted,false);
  eq(maintenance,1);
  // A denied link must not create a residual synthetic controller.
  u=start(false);d=makeArea();d.canUserModify=(_user,op)=>op!=='update';
  post(u,[d]);api.settled(u.workflow);await drain();eq(maintenance,2);eq(d.flags.dio,undefined);
  eq([...actor.effects.values()].filter(e=>e.flags.dio?.regionMaintenance).length,0);
  // Cancellation during link creation, including the completion/abort race.
  u=start(false);d=makeArea();let deletes=0;const remove=d.delete;
  d.delete=async function(){deletes++;await remove.call(this);};
  d.afterUpdate=async()=>{api.abort(u.workflow);api.onTime('updateWorldTime');};
  post(u,[d]);api.settled(u.workflow);await drain();eq(d.deleted,true);eq(deletes,1);
  eq([...actor.effects.values()].filter(e=>e.flags.dio?.regionMaintenance).length,0);
  // A native controller survives cancellation by the HUD.
  u=start();e=makeEffect(actor,true);d=makeArea(e.uuid);
  post(u,[d]);api.settled(u.workflow);await drain();api.abort(u.workflow);await drain();
  eq(d.deleted,true);eq(registry.get(e.uuid),e);
  // Reload all scenes. Unknown duration must not be interpreted as zero.
  u=start();e=makeEffect(actor,true);d=makeArea(e.uuid);post(u,[d]);api.settled(u.workflow);await drain();
  e.duration.remaining=null;env.game.scenes=[{regions:[d]}];api.restore();await drain();eq(d.deleted,false);
  e.duration.remaining=0;e.duration.expiry='turnEnd';e.isExpiryEvent=event=>event==='turnEnd';
  api.onTime('updateWorldTime');await drain();eq(d.deleted,false);
  // Non-elected client and denied delete do not remove the area.
  env.game.users.activeGM={id:'another-gm'};api.onTime('turnEnd');await drain();eq(d.deleted,false);
  env.game.users.activeGM=user;d.canUserModify=(_user,op)=>op!=='delete';
  api.onTime('turnEnd');await drain();eq(d.deleted,false);
  d.canUserModify=()=>true;
  // Disable before a queued check: no background expiry writes.
  api.onTime('turnEnd');enabled=false;await drain();eq(d.deleted,false);
  enabled=true;api.onTime('turnEnd');await drain();eq(d.deleted,true);eq(registry.get(e.uuid),e);
  // A stale foreign actor link must not delete an area on that effect's expiry.
  e=makeEffect(foreign,true);d=makeArea(e.uuid);d.flags.dio={areaLifecycle:{runId:'foreign',effectUuid:e.uuid,actorUuid:actor.uuid}};
  env.game.scenes=[{regions:[d]}];api.restore();e.disabled=true;api.onEffect(e);await drain();eq(d.deleted,false);
  // Restore an orphaned persisted area after native deletion.
  u=start();e=makeEffect(actor,true);d=makeArea(e.uuid);post(u,[d]);api.settled(u.workflow);await drain();
  await e.delete();env.game.scenes=[{regions:[d]}];api.restore();await drain();eq(d.deleted,true);
  return count;
}
run(source,assert).then(n=>console.log('PASS area controller lifecycle: '+n+' assertions')).catch(error=>{console.error(error);process.exitCode=1;});
