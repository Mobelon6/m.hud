'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{const dir=path.join(__dirname,'../scripts/activity-execution');const load=file=>'data:text/javascript;base64,'+Buffer.from(fs.readFileSync(path.join(dir,file),'utf8').replace(/from "\.\/(.*?)"/g,(_m,dep)=>'from "'+load(dep)+'"')).toString('base64');const api=await import(load('native-consumption-probe.js'));
const {runNativeConsumptionProbe:run}=api;
let ids=0,created=0,deleted=0,failRefund=false,handlers=new Map();
const actors=new Map(),modules=new Map([["dio-combat-hud",{id:"dio-combat-hud",active:true}]]);
const host={game:{ready:true,user:{isGM:true},system:{id:"dnd5e",version:"6.0.5"},release:{generation:14},version:"14.test",actors,modules,combats:[]},
 foundry:{utils:{randomID:()=>String(++ids).padStart(16,"0")}},Hooks:{on:(n,f)=>{handlers.set(1,f);return 1},off:()=>handlers.clear()},
 CONFIG:{DND5E:{activityActivationTypes:{action:{}}},Actor:{documentClass:{create:async src=>{
  created++;
  const actor={id:"synthetic",name:src.name,uuid:"Actor.synthetic",isOwner:true,items:new Map(),delete:async()=>{deleted++;actors.delete(actor.id)}};
  const pool=u=>({max:Number(u.max),spent:u.spent,get value(){return this.max-this.spent}});
  for(const s of src.items){
    const item={id:s._id,uuid:actor.uuid+".Item."+s._id,actor,type:s.type,isOwner:true,system:{quantity:s.system.quantity,uses:s.system.uses?pool(s.system.uses):undefined,activities:new Map()}};
    actor.items.set(item.id,item);
    if(!s.system.activities)continue;
    const def=Object.values(s.system.activities)[0];
    const make=i=>{
      const a={id:def._id,uuid:item.uuid+".Activity."+def._id,item:i,actor,activation:def.activation,requiresSpellSlot:false,uses:pool(def.uses),consumption:{spellSlot:false,targets:[]}};
      a.consumption.targets=def.consumption.targets.map(t=>({...t,parent:a,scaling:{},toObject(){return {value:this.value}},updateSource({value}){this.value=value}}));
      a.consume=async function(c,m){
        if([...handlers.values()].some(h=>h(this)===false))return false;
        const deltas={item:{}};
        const delta=(id,keyPath,v)=>{(deltas.item[id]??=[]).push({keyPath,delta:v})};
        for(const index of c.consume.resources){
          const t=this.consumption.targets[index],v=Number(t.value);
          if(t.type==="activityUses"){live.uses.spent+=v;delta(item.id,"system.activities."+live.id+".uses.spent",v);}
          else if(t.type==="itemUses"){item.system.uses.spent+=v;delta(item.id,"system.uses.spent",v);}
          else {actor.items.get(t.target).system.quantity-=v;delta(t.target,"system.quantity",-v);}
        }
        m.data.system={deltas};return {};
      };
      a.refund=async d=>{if(failRefund)return;for(const [id,rows] of Object.entries(d.item))for(const r of rows){
        if(r.keyPath.startsWith("system.activities."))live.uses.spent-=r.delta;
        else if(r.keyPath==="system.uses.spent")item.system.uses.spent-=r.delta;
        else actor.items.get(id).system.quantity-=r.delta;
      }};
      i.system.activities.set(a.id,a);return a;
    };
    const live=make(item);
    item.clone=()=>{const i={...item,system:{...item.system,uses:{...item.system.uses},activities:new Map()}};make(i);return i;};
  }
  actors.set(actor.id,actor);return actor;
 }}}}};
let rejected=false;try{await run(host);}catch{rejected=true;}assert.equal(rejected,true);assert.equal(created,0);
modules.set("other",{id:"other",active:true});rejected=false;try{await run(host,{disposableWorld:true});}catch{rejected=true;}assert.equal(rejected,true);modules.delete("other");
const pass=await run(host,{disposableWorld:true});assert.equal(pass.status,"passed",pass.error);assert.equal(pass.cases.length,3);assert.equal(pass.cases.every(c=>c.restored&&c.calls===1),true);
assert.equal(pass.cleanup,"deleted");assert.equal(handlers.size,0);assert.equal(actors.size,0);
failRefund=true;const fail=await run(host,{disposableWorld:true});assert.equal(fail.status,"failed");assert.equal(fail.error,"refund mismatch");assert.equal(fail.cleanup,"deleted");assert.equal(deleted,2);assert.equal(actors.size,0);

console.log('PASS: native consumption probe model, deltas, refund, cancel and cleanup');
})().catch(error=>{console.error(error);process.exitCode=1;});
