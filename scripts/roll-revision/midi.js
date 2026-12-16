// Reviewed Midi-QOL Workflow contracts. No workflow restart or undo.
// Guard the internal adapter separately from native chat editing.
export async function requiresConfirmation(workflow,phase,mode,config){
  if(mode==="allRolls")return true;
  if(mode==="automatic"&&config.autoApplyDamage?.startsWith("yes")&&
     (phase==="damage"||[workflow.activity,workflow.otherActivity].some(a=>a?.hasDamage||a?.hasHealing)||workflow.damageRolls?.length)){
    if(config.autoApplyDamage!=="yesCardNPC"||
       [...workflow.targets].some(t=>t.actor?.type!=="character"))return true;
  }
  if(mode==="automatic"&&!workflow.forceApplyEffects&&(!config.autoItemEffects||config.autoItemEffects==="off"))return false;
  for(const activity of [workflow.activity,workflow.otherActivity]){
    for(const profile of activity?.effects??[]){
      if(activity.relevantLevel<profile.level?.min||activity.relevantLevel>profile.level?.max)continue;
      const effect=await profile.getEffect?.()??workflow.item?.effects?.get(profile._id??profile.id);
      if(!effect||effect.transfer||effect.type==="enchantment")continue;
      if(mode==="automatic"||effect.statuses?.size||effect.statuses?.length)return true;
    }
  }
  return false;
}

function targetsFor(workflow){
  const {hitTargets:h,hitTargetsEC:ec}=workflow;
  if(h.documents)return h.union(ec).documents.filter(t=>t.actor);
  return [...new Set([...h,...ec])].filter(t=>t.actor).map(t=>t.document??t);
}

function linkedSave(card,target,original,read){
  const linked=[...(card.getAssociatedRolls?.("save")??[]),...(card.getAssociatedRolls?.("check")??[])];
  const matches=linked.filter(m=>m.isContentVisible&&m.speaker?.token===target.id&&
    (!target.parent?.id||m.speaker.scene===target.parent.id)&&m.rolls?.length===1);
  if(matches.length!==1)return;
  const before=read(original),after=read(matches[0].rolls[0]);
  if(before&&after&&before.modifier===after.modifier&&
     before.pool.values.every((v,i)=>v===after.pool.values[i]))return matches[0];
}

export function installMidiGate({api,version,enabled,mode,lookup,ask,revision,report}){
  const p=api?.Workflow?.prototype;
  const attack="WorkflowState_AttackRollComplete",damage="WorkflowState_DamageRollComplete";
  const methods=[attack,damage,"displayAttackRoll","displayDamageRolls","setAttackRoll","setDamageRolls",
    "processTargetSaveResult","normalizeRollResults","checkSaves"];
  if(version==="14.7.4")methods.push("flushCardWrites");
  if(version==="14.0.17")methods.push("performThrottledUpdate");
  if(!["14.7.4","14.0.17"].includes(version)||typeof api?.configSettings!=="function"||
     methods.some(k=>typeof p?.[k]!=="function"||!Object.getOwnPropertyDescriptor(p,k)?.writable))return false;
  const active=w=>enabled()&&!w.aborted&&!w.readOnly&&w.ownsCard!==false&&w.itemCardId&&lookup(w.itemCardId);
  const required=(w,stage)=>requiresConfirmation(w,stage,mode(),api.configSettings());
  const detached=r=>r.constructor.fromData?r.constructor.fromData(JSON.parse(JSON.stringify(r.toJSON()))):r;
  const stop=(w,error)=>{w.aborted=true;report(error);return w.WorkflowState_Abort;};
  for(const [name,stage] of [[attack,"attack"],[damage,"damage"]]){
    const original=p[name];
    p[name]={[name]:async function(...args){
      const card=active(this),isAttack=stage==="attack";
      const before=isAttack?[this.attackRoll]:this.damageRolls;
      if(card&&before?.[0]){
        try{
          if(await required(this,stage)){
            if(isAttack)await this.displayAttackRoll();
            else await this.displayDamageRolls();
            if(version==="14.7.4")await this.flushCardWrites();
            else await this.performThrottledUpdate(card,{},true);
            const typed=()=>card.rolls.filter(r=>r.options?.["midi-qol"]?.rollType===(isAttack?"attack":"defaultDamage"));
            if(typed().length!==before.length)throw Error("Midi roll not on current card");
            const decision=await ask(card,stage,[]);
            if(!decision?.confirmed||lookup(card.id)!==card||this.aborted)throw Error("Midi confirmation interrupted");
            const current=typed();
            if(current.length!==before.length||current.some((r,i)=>r.constructor!==before[i].constructor))
              throw Error("Midi roll changed during confirmation");
            // Midi sets data and metadata on the rolls it owns. Keep that
            // mutation off the live ChatMessage and skip unchanged results.
            if(current.some((r,i)=>r.total!==before[i].total||r.formula!==before[i].formula||
               r.options.dioRevisionPool||r.options.dioDamageAlternate)){
              if(isAttack)await this.setAttackRoll(detached(current[0]));
              else await this.setDamageRolls(current.map(detached));
            }
          }
        }catch(error){return stop(this,error);}
      }
      return original.apply(this,args);
    }}[name];
  }
  // normalizeRollResults is synchronous. Keep references to its per-target
  // arrays, then pause once at the first awaited processTargetSaveResult.
  const groups=new WeakMap();
  const {checkSaves,normalizeRollResults,processTargetSaveResult}=p;
  p.checkSaves=async function(...args){
    if(args[1]||!active(this))return checkSaves.apply(this,args);
    groups.set(this,{});
    try{return await checkSaves.apply(this,args);}
    finally{groups.delete(this);}
  };
  p.normalizeRollResults=function(...args){
    const rows=normalizeRollResults.apply(this,args);
    const group=groups.get(this);
    if(group)group.rows=rows;
    return rows;
  };
  p.processTargetSaveResult=async function(...args){
    const group=groups.get(this);
    if(group&&!group.started){
      group.started=true;
      try{
        const card=active(this);
        if(card&&await required(this,"save")){
          const targets=targetsFor(this);
          if(!group.rows||group.rows.length!==targets.length||targets[0]?.id!==args[0]?.id)
            throw Error("Midi save group changed");
          const rows=group.rows.map((rolls,i)=>{
            const target=targets[i],roll=rolls[0],linked=roll&&linkedSave(card,target,roll,revision.read);
            const model=rolls.length===1&&roll&&revision.read(roll);
            return {name:target.name,total:rolls.reduce((sum,r)=>sum+r.total,0),
              id:linked?.id,pool:!linked&&model?.pool||null};
          });
          const reply=await ask(card,"save",rows);
          if(!reply?.confirmed||this.aborted||card!==lookup(card.id))throw Error("Save confirmation interrupted");
          for(const [i,rolls] of group.rows.entries()){
            const linked=rows[i].id&&linkedSave(card,targets[i],rolls[0],revision.read);
            if(rows[i].id){
              if(linked?.id!==rows[i].id)throw Error("Linked save changed");
              rolls[0]=detached(linked.rolls[0]);
            }else for(const edit of reply.edits?.[i]??[]){
              const next=revision.reconstruct(rolls[0],edit.command,edit.value);
              if(!next)throw Error("Invalid GM save selection");
              rolls[0]=next.roll;
            }
          }
          this.saveResults=group.rows.flat();
        }
      }catch(error){stop(this,error);return;}
    }
    if(!this.aborted)return processTargetSaveResult.apply(this,args);
  };
  return true;
}
