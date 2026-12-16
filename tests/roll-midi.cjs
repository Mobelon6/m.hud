"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
(async()=>{
  const load=f=>"data:text/javascript;base64,"+Buffer.from(fs.readFileSync(path.join(__dirname,"../scripts/roll-revision",f),"utf8")
    .replace(/from "\.\/(.*?)"/g,(_,name)=>'from "'+load(name)+'"')).toString("base64");
  const {installMidiGate,requiresConfirmation}=await import(load("midi.js"));
  const {createConfirmation}=await import(load("confirmation.js"));
  const activity={hasDamage:true,effects:[]},w={activity};
  const policy=(m,damage="noCard",effects="off")=>requiresConfirmation(w,"attack",m,{autoApplyDamage:damage,autoItemEffects:effects});
  assert.equal(await policy("automatic"),false);
  assert.equal(await policy("automatic","yesCard"),true);
  assert.equal(await policy("conditions","yes"),false);
  assert.equal(await policy("allRolls"),true);
  const effect={statuses:new Set()};
  activity.effects=[{getEffect:async()=>effect}];
  assert.equal(await policy("automatic","noCard","applyRemove"),true);
  assert.equal(await policy("conditions"),false);
  effect.statuses.add("frightened");
  assert.equal(await policy("conditions"),true);
  const user={id:"p",active:true},gm={id:"gm",isGM:true,active:true},other={id:"x",active:true};
  const target=id=>({id,actor:{},name:"Target "+id});
  const make=(total,type)=>({total,options:{"midi-qol":{rollType:type}}});
  const linked={id:"s",isContentVisible:true,speaker:{token:"a"},rolls:[make(9)]};
  const card={id:"c",author:user,isContentVisible:true,rolls:[],getAssociatedRolls:t=>t==="save"?[linked]:[]};
  const host={CONFIG:{queries:{}},game:{messages:new Map([["c",card]]),user:gm,users:new Map([user,gm,other].map(u=>[u.id,u]))},
    document:{querySelectorAll:()=>[]}};
  const confirmation=createConfirmation({host,enabled:()=>true});
  const request=host.CONFIG.queries["dio-combat-hud.confirmRoll"],payload={id:"c",stage:"attack",rows:[]};
  assert.equal(request(payload,{user:other}),null);
  const pending=request(payload,{user});
  assert.equal(request(payload,{user}),null);
  confirmation.forget(card);assert.equal(await pending,null);
  host.game.user=user;assert.equal(request(payload,{user}),null);
  for(const version of ["14.7.4","14.0.17"]){
    const events=[];
    let reject=false;
    linked.rolls=[make(9)];
    class Workflow{
      constructor(){
        this.activity=activity;this.itemCardId="c";this.attackRoll=make(8,"attack");this.damageRolls=[make(6,"defaultDamage")];
        this.hitTargets=new Set([target("a"),target("b")]);this.hitTargetsEC=new Set();
      }
      async flushCardWrites(){assert.equal(version,"14.7.4");}
      async performThrottledUpdate(_c,_d,immediate){assert.equal(version,"14.0.17");assert.equal(immediate,true);}
      async displayAttackRoll(){card.rolls=[this.attackRoll];}
      async displayDamageRolls(){card.rolls=[this.attackRoll,...this.damageRolls];}
      async setAttackRoll(r){this.attackRoll=r;}
      async setDamageRolls(rs){this.damageRolls=rs;}
      async WorkflowState_AttackRollComplete(){events.push(this.attackRoll.total);}
      async WorkflowState_DamageRollComplete(){events.push(this.damageRolls[0].total);}
      normalizeRollResults(results){return results;}
      async checkSaves(){
        const rows=this.normalizeRollResults([[make(9)],[make(7)]]);
        this.saveResults=rows.flat();
        for(const [i,t] of [...this.hitTargets].entries())await this.processTargetSaveResult(t,rows[i],{});
      }
      async processTargetSaveResult(t,rolls){events.push(t.id+rolls[0].total);}
    }
    const api={Workflow,configSettings:()=>({})};
    const revision={read:r=>({modifier:0,pool:{values:[9],selected:0,mode:"normal"}}),
      reconstruct:(_r,_cmd,v)=>({roll:make(v)})};
    const deps={api,revision,mode:()=>"allRolls",enabled:()=>true,lookup:()=>card,
      ask:async(_card,stage,rows)=>{
        if(reject)return null;
        events.push(stage);
        if(stage==="attack")card.rolls=[make(20,"attack")];
        if(stage==="damage")card.rolls[1]=make(11,"defaultDamage");
        if(stage==="save"){
          assert.equal(rows[0].id,"s");assert.equal(rows.length,2);
          linked.rolls=[make(17)];
          return {confirmed:true,edits:[null,[{command:{kind:"mode",mode:"advantage"},value:13}]]};
        }
        return {confirmed:true};
      },report:e=>{if(!reject)throw e;}};
    const before=Workflow.prototype.checkSaves;
    assert.equal(installMidiGate({...deps,version:"14.99.0"}),false);
    assert.equal(Workflow.prototype.checkSaves,before);
    assert.equal(installMidiGate({...deps,version}),true);
    const flow=new Workflow();
    await flow.WorkflowState_AttackRollComplete();await flow.WorkflowState_DamageRollComplete();await flow.checkSaves();
    assert.deepEqual(events,["attack",20,"damage",11,"save","a17","b13"]);
    assert.deepEqual(flow.saveResults.map(r=>r.total),[17,13]);
    await flow.checkSaves(false,true);assert.deepEqual(events.slice(-2),["a9","b7"]);
    reject=true;await flow.checkSaves();assert.ok(flow.aborted);assert.equal(events.length,9);
  }
  console.log("PASS: GM identity, confirmation modes, attack, damage, single grouped save pause, abort and compatibility");
})().catch(error=>{console.error(error.message,error.stack.split("\n")[1]?.slice(0,160));process.exitCode=1;});
