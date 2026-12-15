'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
async function run(main, assert) {
  const names=['actorLayoutCanWrite','queueActorLayoutOperation','queueActorHandEquipmentReconcile','toggleEquipmentItemState','syncHandEquipmentStates'];
  const source=names.map(name=>{
    const start=main.indexOf('function '+name+'('),end=main.indexOf('\n}',start);
    assert.ok(start>=0&&end>start,name);
    return main.slice(main.slice(start-6,start)==='async '?start-6:start,end+2);
  }).join('\n');
  const game={actors:new Map(),scenes:new Map()};
  let writes=0,reconciles=0,layoutWrites=0,release;
  const deps={game,handEquipmentReconcileQueues:new Map(),handEquipmentBootstrappedActors:new WeakSet(),
    console:{warn(){}},MODULE_ID:'test',
    reconcileActorHandsFromItemEquipmentChange:async()=>{reconciles++;return true;},
    reconcileActorHandsFromCurrentEquipment:async()=>true,
    equipmentItemCanAttune:()=>true,handItemIdSet:h=>new Set(Object.values(h).filter(Boolean)),
    handItemAllowed:item=>item?.type==='weapon',isShieldEquipment:()=>false,
    setHandItemEquipped:async(item,equipped)=>{await item.update({'system.equipped':equipped});}};
  const api=new Function(...Object.keys(deps),source+'\nreturn {'+names.join(',')+'};')(...Object.values(deps));
  const actor={id:'a',isOwner:true,items:new Map()};
  game.actors.set(actor.id,actor);
  const item=(id,equipped=false)=>({id,isOwner:true,type:'weapon',system:{equipped},async update(changes){writes++;this.system.equipped=changes['system.equipped'];}});
  const old=item('old',true),next=item('next');
  actor.items.set(old.id,old);actor.items.set(next.id,next);
  const block=()=>api.queueActorLayoutOperation(actor,()=>new Promise(r=>release=r));
  const ready=async()=>{for(let i=0;i<4;i++)await Promise.resolve();assert.ok(release);};
  let hold=block();await ready();
  let queued=api.queueActorLayoutOperation(actor,()=>layoutWrites++);
  game.actors.set(actor.id,{...actor});release();await hold;
  assert.equal(await queued,false);assert.equal(layoutWrites,0);
  game.actors.set(actor.id,actor);release=null;hold=block();await ready();
  queued=api.queueActorHandEquipmentReconcile(actor,{itemId:next.id,itemDocument:next,equipped:true});
  const replacement=item(next.id,true);actor.items.set(next.id,replacement);release();await hold;
  assert.equal(await queued,false);assert.equal(reconciles,0);
  release=null;hold=block();await ready();
  queued=api.toggleEquipmentItemState(actor,next.id,'equipped');actor.items.set(next.id,next);release();await hold;
  assert.equal(await queued,false);assert.equal(writes,0);
  const scene={id:'s',tokens:new Map()},synthetic={id:'a',isOwner:true,isToken:true};
  const token={id:'t',parent:scene,actor:synthetic,hidden:true};synthetic.token=token;
  scene.tokens.set(token.id,token);game.scenes.set(scene.id,scene);
  assert.equal(api.actorLayoutCanWrite(synthetic),true);
  scene.tokens.set(token.id,{...token});assert.equal(api.actorLayoutCanWrite(synthetic),false);
  actor.items.set(next.id,next);
  old.update=async changes=>{writes++;old.system.equipped=changes['system.equipped'];actor.items.set(next.id,replacement);};
  let rejected=false;try{await api.syncHandEquipmentStates(actor,{main:old.id,off:null},{main:next.id,off:null});}catch{rejected=true;}
  assert.equal(rejected,true);assert.equal(writes,1);assert.equal(next.system.equipped,false);assert.equal(replacement.system.equipped,true);
  actor.items.set(next.id,next);actor.isOwner=false;
  assert.equal(await api.toggleEquipmentItemState(actor,next.id,'equipped'),false);
  assert.equal(writes,1);
  actor.isOwner=true;
  assert.equal(await api.toggleEquipmentItemState(actor,next.id,'equipped'),true);
  assert.equal(next.system.equipped,true);assert.equal(writes,2);
}

run(fs.readFileSync(path.join(__dirname,'../scripts/main.js'),'utf8'),assert).then(()=>console.log('PASS: Actor layout authority and stale item queue')).catch(e=>{console.error(e);process.exitCode=1;});
