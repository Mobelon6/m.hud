'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const main=fs.readFileSync(path.join(__dirname,'../scripts/main.js'),'utf8');
const method=name=>main.match(new RegExp('(?:async )?function '+name+'\\([^]*?\\n\\}'))[0];
let panel=true,direct=true,hpAllowed=true,spAllowed=true,targets=[];
const game={user:{isGM:false},actors:new Map(),scenes:new Map()};
const context=vm.createContext({console,game,canvas:{tokens:{placeables:[]}},handEquipmentReconcileQueues:new Map(),
 moduleSetting:key=>({allowPlayerResourcePanel:panel,allowPlayerHpSpEdit:direct,allowPlayerHpResourceEdit:hpAllowed,allowPlayerSpResourceEdit:spAllowed})[key],
 selectedTokenTargets:()=>targets,selectedUniqueActors:()=>targets.map(t=>t.actor),
 activeHudGroupEntries:()=>targets,magicResource:()=>({editablePath:null}),MODULE_ID:'dio-combat-hud'});
for(const name of ['collectionContents','hudActorCanRead','hudTokenCanRead','hudTargetCanExecute','playerResourceKindAllowed','canUseStatAdjuster','canEditHudResourceValues','statAdjustmentSpec','resourceActorCanWrite','resourceSpecCanWrite','actorLayoutCanWrite','queueActorLayoutOperation','setHudResourceValue','adjustActorStat','uniqueStatTargets','runTargetSequence','adjustSelectedActorStats'])vm.runInContext(method(name),context);
function make(id,hp={value:20,max:30,effectiveMax:25,temp:6,tempmax:-5}){
 const actor={id,uuid:'Actor.'+id,isOwner:true,system:{attributes:{hp}},writes:[],async update(changes){
 this.writes.push(JSON.parse(JSON.stringify(changes)));
 await Promise.resolve();
 for(const [key,value] of Object.entries(changes))hp[key.split('.').at(-1)]=value;
 }};
 game.actors.set(id,actor);return actor;
}
(async()=>{
 const a=make('a'),hp=a.system.attributes.hp;
 targets=[{actor:a}];
 await context.adjustSelectedActorStats(a,'hp','down',4);
 assert.deepEqual(a.writes.at(-1),{'system.attributes.hp.temp':2});assert.equal(hp.value,20);
 await context.adjustSelectedActorStats(a,'hp','down',7);
 assert.deepEqual(a.writes.at(-1),{'system.attributes.hp.temp':0,'system.attributes.hp.value':15});
 await context.adjustSelectedActorStats(a,'hp','temp-up',10);
 await context.adjustSelectedActorStats(a,'hp','up',100);
 assert.equal(hp.value,25);assert.equal(hp.temp,10);assert.equal(hp.tempmax,-5);
 await context.setHudResourceValue(a,'hp',50);assert.equal(hp.value,25);assert.equal(hp.temp,10);
 await context.setHudResourceValue(a,'hp',3);assert.equal(hp.value,3);assert.equal(hp.temp,10);
 await context.adjustSelectedActorStats(a,'hp','zero');assert.equal(hp.value,0);assert.equal(hp.temp,0);
 await context.adjustSelectedActorStats(a,'hp','full');assert.equal(hp.value,25);
 const before=a.writes.length;
 await context.adjustSelectedActorStats(a,'hp','down',Infinity);
 await context.adjustSelectedActorStats(a,'hp','down',-1);
 await context.setHudResourceValue(a,'hp','');
 assert.equal(a.writes.length,before);
 panel=false;await context.adjustSelectedActorStats(a,'hp','down',2);assert.equal(hp.value,25);
 await context.setHudResourceValue(a,'hp',20);assert.equal(hp.value,20);
 panel=true;direct=false;assert.equal(await context.setHudResourceValue(a,'hp',10),false);
 await context.adjustSelectedActorStats(a,'hp','down',2);assert.equal(hp.value,18);
 direct=true;
 hpAllowed=false;
 assert.equal(await context.setHudResourceValue(a,'hp',8),false);
 await context.adjustSelectedActorStats(a,'hp','down',2);assert.equal(hp.value,18);
 assert.equal(context.canUseStatAdjuster(a,'sp'),true);
 hpAllowed=true;spAllowed=false;
 assert.equal(context.canUseStatAdjuster(a,'sp'),false);
 assert.equal(context.canEditHudResourceValues(a,'hp'),true);
 spAllowed=true;
 const b=make('b',{value:20,max:30,temp:0});targets=[{actor:a},{actor:a},{actor:b}];
 await context.adjustSelectedActorStats(a,'hp','down',3);assert.equal(hp.value,15);assert.equal(b.system.attributes.hp.value,17);
 targets=[{actor:a}];
 await Promise.all([context.adjustSelectedActorStats(a,'hp','down',2),context.adjustSelectedActorStats(a,'hp','down',2)]);
 assert.equal(hp.value,11,'parallel local clicks serialize and read fresh HP');
 const deleted=make('deleted');game.actors.delete(deleted.id);targets=[{actor:deleted}];
 assert.equal(await context.adjustSelectedActorStats(deleted,'hp','down',2),false);
 assert.equal(await context.setHudResourceValue(deleted,'hp',1),false);assert.equal(deleted.writes.length,0);
 const nohp=make('group',null);targets=[{actor:nohp}];await context.adjustSelectedActorStats(nohp,'hp','down',1);assert.equal(nohp.writes.length,0);
 const c=make('c',{value:20,max:30,effectiveMax:40,temp:0,tempmax:10});targets=[{actor:c}];
 await context.adjustSelectedActorStats(c,'hp','full');assert.equal(c.system.attributes.hp.value,40);
 console.log('PASS: HP/temp HP, effective maximum, separate permissions, exact targets, concurrent local updates');
})().catch(error=>{console.error(error);process.exitCode=1;});
