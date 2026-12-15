'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const {loadRuntimeSource}=require('./load-runtime-source.cjs');
const source=loadRuntimeSource(path.resolve(__dirname,'..'));
const context=vm.createContext({console,structuredClone,Hooks:{once(){},on(){}},window:{addEventListener(){}},
 ui:{notifications:{warn(){}}},game:{actors:new Map(),scenes:new Map(),i18n:{lang:'en',localize:k=>k},settings:{get(){}},user:{id:'u'}}});
vm.runInContext(source+'\n;globalThis.api={actorLayout,updateActorLayout,assignHandItem,handCandidates,ensureActorHandEquipmentBootstrap,queueActorHandEquipmentReconcile,queueActorLayoutOperation,reconcileActorHandsFromCurrentEquipment};',context);
function model(uuid, hands={main:null,off:null}) {
 let layout={version:4,hands,items:['old'],resources:['item:mana']};
 const actor={id:'shared',uuid,name:uuid,isOwner:true,items:new Map(),getFlag(_m,k){return k==='layout'?structuredClone(layout):undefined;},async setFlag(_m,k,v){if(k==='layout')layout=structuredClone(v);}};
 if(uuid.startsWith('Scene.')) {
  const scene={id:uuid,tokens:new Map()}, token={id:'token',parent:scene,actor};
  actor.isToken=true;actor.token=token;scene.tokens.set(token.id,token);context.game.scenes.set(scene.id,scene);
 } else context.game.actors.set(actor.id,actor);
 function add(id,{equipped=false,two=false,type='weapon',shield=false}={}){
  const item={id,name:id,type,isOwner:true,system:{equipped,properties:new Set(two?['two']:[]),type:{value:shield?'shield':''}},
    writes:0,getFlag(){},async update(changes){this.writes++;this.system.equipped=changes['system.equipped'];}};
  actor.items.set(id,item);return item;
 }
 return {actor,add,read:()=>layout};
}
(async()=>{
 const api=context.api;
 const m=model('Scene.s.Token.a.Actor.shared',{main:'old',off:null});
 const stale=m.add('old'), two=m.add('great',{two:true}), shield=m.add('shield',{type:'equipment',shield:true});
 await api.updateActorLayout(m.actor,l=>l.items.push('potion'));
 assert.equal(stale.system.equipped,false);assert.equal(stale.writes,0);
 assert.equal(m.read().version,5);assert.deepEqual(m.read().resources,['item:mana:']);
 assert.equal(api.handCandidates(m.actor,'off').some(x=>x.key==='great'),false);
 await api.updateActorLayout(m.actor,l=>api.assignHandItem(l,'off','great',m.actor));
 assert.equal(m.read().hands.off,null);assert.equal(two.writes,0);
 await api.updateActorLayout(m.actor,l=>api.assignHandItem(l,'off','shield',m.actor));
 assert.equal(shield.system.equipped,true);
 await api.updateActorLayout(m.actor,l=>api.assignHandItem(l,'main','great',m.actor));
 assert.deepEqual(m.read().hands,{main:'great',off:null});
 assert.equal(shield.system.equipped,false);assert.equal(two.system.equipped,true);
 const legacy=model('Actor.legacy',{main:'great',off:'shield'});
 const oldTwo=legacy.add('great',{two:true,equipped:true}),oldShield=legacy.add('shield',{type:'equipment',shield:true,equipped:true});
 await api.reconcileActorHandsFromCurrentEquipment(legacy.actor);
 assert.deepEqual(legacy.read().hands,{main:'great',off:null});
 assert.equal(oldTwo.writes+oldShield.writes,0,'legacy bootstrap is non-destructive');
 // A stale event does not resurrect an already unequipped item.
 await api.queueActorHandEquipmentReconcile(m.actor,{itemId:'shield',equipped:true});
 assert.equal(shield.system.equipped,false);
 const b=model('Scene.s.Token.b.Actor.shared');b.add('dagger',{equipped:true});
 let release;const blocked=api.queueActorLayoutOperation(m.actor,()=>new Promise(r=>{release=r;}));
 await Promise.resolve();await Promise.resolve();
 await api.queueActorHandEquipmentReconcile(b.actor,{bootstrap:true});
 assert.equal(b.read().hands.main,'dagger','same actor.id must not share a queue');
 release();await blocked;
 const first=api.updateActorLayout(b.actor,l=>l.items.push('first'));
 const second=api.updateActorLayout(b.actor,l=>l.items.push('second'));
 await Promise.all([first,second]);assert.deepEqual(b.read().items,['old','first','second']);
 const c=model('Actor.c',{main:'sword',off:null});const sword=c.add('sword',{equipped:true});const broken=c.add('broken',{two:true});
 broken.isOwner=false;
 await assert.rejects(api.updateActorLayout(c.actor,l=>api.assignHandItem(l,'main','broken',c.actor)),/unavailable/);
 assert.equal(sword.system.equipped,true);assert.equal(c.read().hands.main,'sword');
 console.log('PASS: hand-equipment-context.cjs');
})().catch(error=>{console.error(error);process.exitCode=1;});
