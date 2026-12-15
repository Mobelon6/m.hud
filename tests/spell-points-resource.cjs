'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const {loadSpellPointsSource}=require('./load-runtime-source.cjs');
const main=fs.readFileSync(path.join(__dirname,'../scripts/main.js'),'utf8');
const method=name=>main.match(new RegExp('(?:async )?function '+name+'\\([^]*?\\n\\}'))[0];
let active=true,canEdit=true,selection=[],group=[];
const game={user:{isGM:false},actors:new Map(),modules:{get:()=>({active})}};
const canvas={tokens:{placeables:[]}};
const context=vm.createContext({console,game,canvas,moduleSetting:(key,fallback)=>key==='allowPlayerResourcePanel'?canEdit:fallback,localize:key=>key,
 handEquipmentReconcileQueues:new Map(),
 canEditHudResourceValues:()=>canEdit,canUseStatAdjuster:()=>canEdit,
 selectedTokenTargets:()=>selection,activeHudGroupEntries:()=>group,uiState:{token:null},MODULE_ID:'dio-combat-hud'});
vm.runInContext(loadSpellPointsSource()+'\nglobalThis.spellPointsResource=createSpellPointsResourceAdapter({localize});',context);
for(const name of ['collectionContents','hudActorCanRead','hudTokenCanRead','hudTargetCanExecute','magicResource','playerResourceKindAllowed','statAdjustmentSpec','resourceActorCanWrite','resourceSpecCanWrite','actorLayoutCanWrite','queueActorLayoutOperation','setHudResourceValue','adjustActorStat','uniqueStatTargets','runTargetSequence','adjustSelectedActorStats'])vm.runInContext(method(name),context);
const makeActor=(id,type='character')=>{
 const actor={id,uuid:'Actor.'+id,type,isOwner:true,items:new Map(),flags:{},writes:[],
 getFlag(scope,key){
  if(scope==='dnd5espellpoints')throw new Error('Flag scope "dnd5espellpoints" is not valid or not currently active');
  return this.flags?.[scope]?.[key];
 },
 system:{attributes:{hp:{value:30,max:40,temp:4}},resources:{tertiary:{value:99,max:120,label:'Spell Points'}},spells:{spell1:{value:2,max:4}}},
 async update(update){this.writes.push(update);}};
 const item={id:'sp-'+id,type:'feat',isOwner:true,name:'Переименованная мана',parent:actor,writes:[],
  system:{identifier:'spell-points',uses:{max:38,value:23,spent:15}},async update(update){this.writes.push(update);
   for(const [key,value] of Object.entries(update))this.system.uses[key.split('.').at(-1)]=value;}};
 actor.items.set(item.id,item);game.actors.set(id,actor);return{actor,item};
};
(async()=>{
 const {actor,item}=makeActor('a');
 let resource=context.magicResource(actor);
 assert.equal(resource.value,23,'stale tertiary mirror is not the displayed source');assert.equal(resource.max,38);
 assert.equal(resource.document,item);assert.equal(resource.label,item.name,'renaming does not break lookup');
 assert.equal(await context.setHudResourceValue(actor,'sp',17),true);
 assert.deepEqual(JSON.parse(JSON.stringify(item.writes.at(-1))),{'system.uses.value':17,'system.uses.spent':21});
 assert.equal(actor.writes.length,0,'no write to the actor mirror');
 await context.adjustActorStat(actor,'sp','up',5);assert.equal(item.system.uses.value,22);
 await context.adjustActorStat(actor,'sp','zero');assert.equal(item.system.uses.value,0);
 assert.equal(context.magicResource(actor).show,true,'zero points still expose the canonical pool');
 await context.adjustActorStat(actor,'sp','full');assert.equal(item.system.uses.value,38);
 await context.setHudResourceValue(actor,'sp',1000);assert.equal(item.system.uses.value,38);
 await context.setHudResourceValue(actor,'sp',-10);assert.equal(item.system.uses.value,0);
 canEdit=false;assert.equal(await context.setHudResourceValue(actor,'sp',5),false);await context.adjustActorStat(actor,'sp','up',5);assert.equal(item.system.uses.value,0);canEdit=true;
 actor.isOwner=false;await context.adjustActorStat(actor,'sp','up',5);assert.equal(item.system.uses.value,0);actor.isOwner=true;
 // Provider API/actor flag select the same real Item the module uses even when
 // a second feat has the familiar identifier and the selected item is renamed.
 const replacement={...item,id:'actual',system:{identifier:'custom-mana',uses:{max:20,value:8,spent:12}},writes:[]};
 actor.items.set(replacement.id,replacement);actor.flags.dnd5espellpoints={item:replacement.id};
 assert.equal(context.magicResource(actor).document,replacement);
 context.getSpellPointsItem=owner=>owner===actor?replacement:null;
 assert.equal(context.magicResource(actor).document,replacement);
 context.getSpellPointsItem=()=>makeActor('foreign').item;
 assert.equal(context.magicResource(actor).document,replacement,'a foreign document is not accepted');
 delete context.getSpellPointsItem;
 actor.items.delete('actual');delete actor.flags.dnd5espellpoints;
 assert.equal(context.magicResource(actor).document,item,'resolution follows replacement/deletion each time');
 // The ordinary feat's uses.value wins over a disagreeing spent snapshot.
 item.system.uses={max:38,value:0,spent:0};assert.equal(context.magicResource(actor).value,0);
 delete item.system.uses.value;item.system.uses.spent=18;assert.equal(context.magicResource(actor).value,20);
 // The same real selection/write functions serve multi-token and Group members,
 // and linked token aliases do not spend twice.
 const b=makeActor('b','npc');item.system.uses={max:38,value:20,spent:18};
 selection=[actor,actor,b.actor].map((owner,index)=>({actor:owner,token:{id:'t'+(index+1),actor:owner,isOwner:true}}));
 canvas.tokens.placeables=selection.map(target=>target.token);group=selection;
 const before=item.writes.length;
 await context.adjustSelectedActorStats({type:'group'},'sp','down',3);
 assert.equal(item.system.uses.value,17);assert.equal(b.item.system.uses.value,20);
 assert.equal(item.writes.length,before+1);assert.equal(b.actor.writes.length,0);
 selection=[];group=[];
 // Legacy resource integration still works without the owning module; its
 // actor mirror remains read-only when Advanced Magic is active but itemless.
 const legacy=makeActor('legacy').actor;legacy.items.clear();
 assert.equal(context.magicResource(legacy).editablePath,null);
 active=false;await context.setHudResourceValue(legacy,'sp',4);
 assert.deepEqual(JSON.parse(JSON.stringify(legacy.writes.at(-1))),{'system.resources.tertiary.value':4});
 legacy.system.resources.tertiary={};assert.equal(context.magicResource(legacy).value,2);
 assert.equal(context.magicResource(legacy).editablePath,null,'aggregated slots are not a writable point pool');
 legacy.system.spells = {spell3:{value:0,max:2},spell1:{value:2,max:4},pact:{value:1,max:2,level:3},
  spell2:{value:0,max:0},spellPoints:{value:55,max:60},spell4:{value:null,max:3}};
 const ordinary = context.magicResource(legacy);
 assert.equal(ordinary.source,'spell-slots');
 assert.equal(ordinary.value,3); assert.equal(ordinary.max,8);
 assert.deepEqual(JSON.parse(JSON.stringify(ordinary.slots)),[
  {key:'spell1',level:1,value:2,max:4},{key:'spell3',level:3,value:0,max:2},{key:'pact',level:3,value:1,max:2}]);
 assert.equal(await context.setHudResourceValue(legacy,'sp',1),false);
 actor.system.spells = {pact:{value:2,max:2,level:4}};
 assert.equal(context.magicResource(actor).document,item,'pact slots do not replace SP Item');
 assert.equal(context.magicResource(actor).slots[0].level,4);
 assert.equal(context.magicResource(actor).slots[0].value,2);
 legacy.system.spells = {spell1:{value:99,max:4},pact:{value:-1,max:2}};
 assert.deepEqual(JSON.parse(JSON.stringify(context.magicResource(legacy).slots)),[
  {key:'spell1',level:1,value:4,max:4},{key:'pact',level:null,value:0,max:2}]);
 await context.setHudResourceValue(legacy,'hp',10);
 assert.deepEqual(JSON.parse(JSON.stringify(legacy.writes.at(-1))),{'system.attributes.hp.value':10});
 console.log('PASS: canonical SP Item read/write, provider/flag/identifier lookup, zero/max/spent, rename/replacement, permissions, solo/multi/Group shared edits, linked-token deduplication and legacy fallback');
})().catch(error=>{console.error(error);process.exitCode=1;});
