'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{const dir=path.join(__dirname,'../scripts/activity-execution');const load=file=>'data:text/javascript;base64,'+Buffer.from(fs.readFileSync(path.join(dir,file),'utf8').replace(/from "\.\/(.*?)"/g,(_m,dep)=>'from "'+load(dep)+'"')).toString('base64');const api=await import(load('execution-probe.js'));
const {createExecutionProbeFixture:create,resolveExecutionProbeFixture:resolve,installExecutionProbe:install}=api;
let created=0,ids=0;const player={id:"p",isGM:false,active:true},gm={id:"g",isGM:true,active:true};
const users=new Map([["p",player],["g",gm]]);users.activeGM=gm;
const game={ready:true,user:gm,system:{id:"dnd5e",version:"6.0.5"},release:{generation:14},users,actors:new Map(),modules:new Map(),combats:[]};
const host={game,foundry:{utils:{randomID:()=>String(++ids)}},CONFIG:{Actor:{documentClass:{create:async src=>{
  created++;const actor={id:"a",name:src.name,type:src.type,flags:src.flags,items:new Map()};
  const [i,m]=src.items;const item={id:i._id,type:i.type,system:{activities:new Map(),uses:{value:1}},actor};
  const activity={...Object.values(i.system.activities)[0],item,actor};item.system.activities.set(activity._id,activity);
  actor.items.set(item.id,item);actor.items.set(m._id,{id:m._id,type:m.type,system:{quantity:3}});
  game.actors.set(actor.id,actor);return actor;
}}}}};
let bad=false;try{await create(host,{playerId:"p"});}catch{bad=true;}assert.equal(bad,true);assert.equal(created,0);
game.modules.set("other",{id:"other",active:true});bad=false;try{await create(host,{disposableWorld:true,playerId:"p"});}catch{bad=true;}assert.equal(bad,true);game.modules.clear();
game.user=player;bad=false;try{await create(host,{disposableWorld:true,playerId:"p"});}catch{bad=true;}assert.equal(bad,true);game.user=gm;
const fixture=await create(host,{disposableWorld:true,playerId:"p"});assert.equal(created,1);
const record=resolve(game,fixture);assert.equal(record.meta.playerId,"p");assert.equal(record.activity.type,"utility");
assert.equal(resolve(game,{...fixture,nonce:"wrong"}),null);
record.activity.consumption.targets[1].value="2";assert.equal(resolve(game,fixture),null);record.activity.consumption.targets[1].value="1";
record.actor.items.set("extra",{});assert.equal(resolve(game,fixture),null);record.actor.items.delete("extra");
bad=false;try{install(host,{disposableWorld:true,fixture});}catch{bad=true;}assert.equal(bad,true);

console.log('PASS: E2E fixture guard and isolation');
})().catch(error=>{console.error(error);process.exitCode=1;});
