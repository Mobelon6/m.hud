"use strict";
const assert = require("node:assert/strict");
class Element {
  constructor(){this.children=[];}
  append(...nodes){for(const node of nodes){node.parent=this;this.children.push(node);}}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(c=>c!==this);}
  setAttribute(){}
  addEventListener(event,fn){this[event]=fn;}
}
(async()=>{
  const {installWorldActivityRequests}=await import("../scripts/activity-execution/runtime.js");
  const clients=new Map(),errors=[],notices=[],costs=[];
  let holds=0;
  function make(id){
    const hooks=new Map(),queries={},users=new Map(),timers=new Set(),body=new Element();
    for(const uid of ["g","p"])users.set(uid,{id:uid,isGM:uid==="g",active:true,
      async query(key,data){const dest=clients.get(uid);return dest.queries[key](structuredClone(data),{user:dest.users.get(id)});}});
    users.activeGM=users.get("g");
    const game={users,user:users.get(id),release:{generation:14},system:{id:"dnd5e",version:"6.0.5"},modules:new Map(),i18n:{localize:k=>k}};
    const owner={isOwner:true,testUserPermission:u=>u===users.get("p")};
    const actor={...owner,id:"a",uuid:"Actor.a",items:new Map(),system:{spells:{spell1:{level:1,max:2,value:0,type:"spell"}}}};
    const item={...owner,id:"b",uuid:"Actor.a.Item.b",actor,type:"feat",system:{activities:new Map(),uses:{value:1,max:3,spent:2}}};
    class Activity {
      constructor(item){
        Object.assign(this,{id:"c",uuid:item.uuid+".Activity.c",item,actor,activation:{type:"action",value:1},requiresSpellSlot:false,
          consumption:{spellSlot:false,targets:[]}});
        this.consumption.targets.push({type:"itemUses",value:"2",parent:this,
          updateSource(change){this.value=change.value;},toObject(){return {value:this.value};}});
      }
      async consume(config){costs.push([config.consume.resources.slice(),this.consumption.targets[0]?.value,config.consume.spellSlot,config.consume.action]);return {ok:true};}
    }
    const live=new Activity(item);
    actor.items.set(item.id,item);item.system.activities.set(live.id,live);
    const host={game,document:{body,createElement:()=>new Element()},crypto:{randomUUID:()=>id},
      CONFIG:{queries,DND5E:{activityActivationTypes:{action:{},legendary:{consume:{property:"resources.legact"}}},spellcasting:{spell:{}}}},
      fromUuidSync:key=>key===actor.uuid?actor:null,console:{warn:(_label,e)=>errors.push(e)},
      ui:{notifications:{warn:m=>notices.push(m)}},Hooks:{on(k,fn){hooks.set(k,fn);return k;},off(k){hooks.delete(k);}},
      setTimeout(fn){timers.add(fn);return fn;},clearTimeout(fn){timers.delete(fn);}};
    const settings={};
    const service=installWorldActivityRequests(host,{setting:(key,d)=>settings[key]??d,carousel:{
      beginRequestHold(){holds++;return {};},endRequestHold(){holds--;}}});
    const result={game,hooks,queries,users,actor,item,live,timers,body,settings,service,fresh(){
      const clone={...item,system:{...item.system,activities:new Map()}},activity=new Activity(clone);
      activity.activation=live.activation;activity.isSpell=item.type==="spell";
      if(activity.isSpell||live.activation.type==="legendary"){
        activity.consumption={spellSlot:activity.isSpell,targets:[]};activity.requiresSpellSlot=activity.isSpell;
      }
      clone.system.activities.set(live.id,activity);
      const config={consume:{resources:activity.consumption.targets.map((_,i)=>i),spellSlot:activity.isSpell,action:activity.activation.type==="legendary"},scaling:0};
      if(activity.isSpell)config.spell={slot:"spell1"};
      if(game.modules.get("midi-qol")?.active)config.workflow={actor,activity};
      // The HUD can request target confirmation even when Midi is absent.
      if (!game.modules.get("midi-qol")?.active) config.midiOptions={workflowOptions:{targetConfirmation:"always"}};
      const message={data:{}};
      hooks.get("dnd5e.preUseActivity")(activity,config,{},message);
      return {activity,config,run:()=>activity.consume(config,message)};
    }};
    clients.set(id,result);return result;
  }
  const gm=make("g"),p=make("p"),flush=()=>new Promise(resolve=>setImmediate(resolve));
  async function click(n){
    await flush();assert.equal(holds,1);
    gm.body.children[0].children[0].children[2].children[n].click({stopPropagation(){}});
  }
  const first=p.fresh();let pending=first.run();await flush();
  assert.equal(costs.length,0);assert.equal(Object.hasOwn(p.live,"consume"),false);
  await click(1);assert.deepEqual(await pending,{ok:true});await flush();
  assert.deepEqual(costs.pop(),[[0],"1",false,false]);assert.equal(first.activity.consumption.targets[0].value,"2");
  assert.equal(holds,0);assert.equal(await first.run(),false);
  pending=p.fresh().run();await click(2);assert.equal(await pending,false);assert.equal(costs.length,0);
  pending=p.fresh().run();await flush();assert.equal(holds,1);
  [...gm.timers][0]();assert.equal(holds,0);[...p.timers][0]();assert.equal(await pending,false);
  for(const c of clients.values()){
    c.game.modules.set("dnd5e-spellpoints",{active:true});
    c.game.system.version="6.1.2";
    c.game.modules.set("dae",{active:true,version:"14.6.13"});
    c.game.modules.set("midi-qol",{active:true,version:"14.7.4"});
  }
  pending=p.fresh().run();await click(0);assert.ok(await pending);assert.deepEqual(costs.pop(),[[],"2",false,false]);
  const stale=p.fresh();pending=stale.run();await flush();stale.config.workflow.aborted=true;
  await click(0);assert.equal(await pending,false);assert.equal(costs.length,0);
  for(const c of clients.values()){
    c.game.modules.clear();c.live.activation={type:"legendary",value:1};c.live.consumption.targets=[];
    c.actor.system.resources={legact:{value:0,max:3,spent:3}};c.settings.activityPolicyActionEconomy="gm";
  }
  pending=p.fresh().run();await click(0);assert.ok(await pending);assert.equal(costs.pop()[3],false);
  for(const c of clients.values()){
    c.live.activation={type:"action",value:1};c.item.type="spell";c.live.isSpell=c.live.requiresSpellSlot=c.live.consumption.spellSlot=true;
    Object.assign(c.item.system,{level:1,method:"spell",canPrepare:true,prepared:1});
  }
  const spell=p.fresh(),select={options:[{disabled:true,value:"spell1",textContent:"1"}],selectedIndex:-1};
  p.hooks.get("renderActivityUsageDialog")(spell,{querySelector:()=>select});
  assert.equal(select.options[0].disabled,false);assert.equal(select.selectedIndex,-1);
  pending=spell.run();await click(0);assert.ok(await pending);assert.equal(costs.pop()[2],false);
  for(const c of clients.values()){
    c.settings.activityPolicyPreparation="gm";c.actor.system.spells.spell1.value=1;c.item.system.prepared=0;
  }
  pending=p.fresh().run();await click(0);assert.ok(await pending);assert.equal(costs.pop()[2],true);
  p.game.modules.set("dnd5e-spellpoints",{active:true});
  assert.equal(Object.hasOwn(p.fresh().activity,"consume"),false);
  await flush();assert.deepEqual(errors,[]);assert.equal(holds,0);
  for(const c of clients.values()){assert.equal(c.timers.size,0);c.service.dispose();assert.equal(c.hooks.size,0);}
  console.log("PASS: world Activity hooks, two clients, partial/deny/expiry, Midi workflow, slot, preparation, counted action and SP isolation");
})().catch(error=>{console.error(error);process.exitCode=1;});
