'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const main=fs.readFileSync(path.join(__dirname,'../scripts/main.js'),'utf8');
const method=name=>main.match(new RegExp('(?:async )?function '+name+'\\([^]*?\\n\\}'))[0];
function load(env){const ctx=vm.createContext(env);for(const name of ["collectionContents","hudTargetCanExecute","resourceActorCanWrite","actorLayoutCanWrite","queueActorLayoutOperation","actorItemById","getActivityCollection","getActivities","getActivity","limitedUses","featureUses","chargeEditSpec","setResourceCharges","useResourceItem"])vm.runInContext(method(name),ctx);return ctx;}
let allowed=true,sp=null,used=0;
const game={user:{isGM:false},actors:new Map()};
const env={game,handEquipmentReconcileQueues:new Map(),moduleSetting:()=>allowed,magicResource:()=>({document:sp}),runHudUse:(_kind,fn)=>fn()};
const ctx=load(env);
const actor={id:'a',isOwner:true,items:new Map()};
game.actors.set('a',actor);
const pool=(value,max=5)=>({value,max,spent:max-value,recovery:[{period:'lr'}]});
const item={id:'i',isOwner:true,system:{uses:pool(3),activities:new Map()},writes:[],async update(changes){
 this.writes.push(JSON.parse(JSON.stringify(changes)));
 for(const [key,spent] of Object.entries(changes)){
  const uses=key==='system.uses.spent'?this.system.uses:this.system.activities.get(key.split('.')[2]).uses;
  uses.spent=spent;uses.value=uses.max-spent;
 }
},async use(){used++;}};
actor.items.set(item.id,item);
const resource={type:'item',itemId:'i',activityId:null};
async function run(){
 assert.equal(await ctx.setResourceCharges(actor,resource,4),true);
 assert.deepEqual(item.writes.at(-1),{'system.uses.spent':1});
 allowed=false;assert.equal(await ctx.setResourceCharges(actor,resource,2),false);
 await ctx.useResourceItem(actor,resource);assert.equal(used,1);
 allowed=true;sp=item;assert.equal(ctx.chargeEditSpec(actor,resource),null);sp=null;
 const capture=ctx.chargeEditSpec(actor,resource);
 item.system.uses.value=2;
 assert.equal(await ctx.setResourceCharges(actor,resource,5,capture),false);
 assert.equal(await ctx.setResourceCharges(actor,resource,' '),false);
 assert.equal(await ctx.setResourceCharges(actor,resource,1.5),false);
 item.system.uses.autoDestroy=true;assert.equal(ctx.chargeEditSpec(actor,resource),null);
 item.system.uses={max:0,value:0};
 const activity={id:'act',uses:pool(2),async use(){used++;}};
 item.system.activities.set(activity.id,activity);
 const ar={...resource,activityId:'act'};
 assert.equal(await ctx.setResourceCharges(actor,ar,0),true);
 assert.deepEqual(item.writes.at(-1),{'system.activities.act.uses.spent':5});
 const before=ctx.chargeEditSpec(actor,ar);
 item.system.activities.delete('act');
 assert.equal(await ctx.setResourceCharges(actor,ar,3,before),false);
 await ctx.useResourceItem(actor,ar);assert.equal(used,1);
 actor.items.delete(item.id);assert.equal(await ctx.setResourceCharges(actor,resource,1),false);
}

run().then(()=>console.log('PASS: charge edit exact native paths, independent permissions, SP exclusion, stale state, deletion and normal use')).catch(error=>{console.error(error);process.exitCode=1;});
