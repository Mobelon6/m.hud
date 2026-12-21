// Local revision orchestration, not a server transaction. All writes are
// explicit provider adapters; no production hooks or direct document writes.
const result=state=>Object.freeze({state});
const validCounter=c=>c?.canSpend===true&&typeof c.property==="string"&&c.property.length>0&&
  Number.isSafeInteger(c.value)&&c.value>=1&&c.value<=5;
const sameCounter=(a,b)=>validCounter(a)&&validCounter(b)&&a.property===b.property&&a.value===b.value;
function singleD20(roll){
  const t=roll?.terms?.[0],r=t?.results?.[0];
  return roll?.terms?.length===1&&t?.faces===20&&t.number===1&&t.modifiers?.length===0&&
    t.results?.length===1&&r?.active===true&&!r.discarded&&!r.rerolled&&
    Number.isSafeInteger(r.result)&&r.result>=1&&r.result<=20&&roll.total===r.result?r.result:null;
}
export function createRollRevisionLifecycle({candidates,revision,queueActor,readCounter,drawDie,
  writeRoll,debitCounter,restoreRoll,animate=()=>{},onError=()=>{}}={}){
  if([candidates?.latest,candidates?.select,candidates?.recheck,revision?.needsDie,revision?.reconstruct,
    queueActor,readCounter,drawDie,writeRoll,debitCounter,restoreRoll,animate,onError].some(fn=>typeof fn!=="function"))
    throw TypeError("Missing revision lifecycle adapters");
  const uncertainActors=new WeakSet(),uncertainMessages=new WeakSet();
  const report=(stage,error)=>{try{onError({stage,error});}catch{}};
  // A thrown/rejected write is ambiguous, not a proof of no mutation.
  // "not-applied" is reserved for an adapter that can prove this operation
  // had no effect. "applied" requires readback and a verified write receipt.
  async function write(stage,fn){
    try{
      const r=await fn();
      if(r?.state==="applied"||r?.state==="not-applied")return r;
      report(stage,Error("Unverified write outcome"));
    }catch(error){report(stage,error);}
    return {state:"unknown"};
  }
  function uncertain(context,stage){
    uncertainActors.add(context.actor);uncertainMessages.add(context.message);
    report(stage,Error("Revision requires reconciliation; no automatic retry"));
    return result("uncertain");
  }
  async function execute(handle,command,spend,expectedActor,gift){
    const payer=gift?.donor??expectedActor;
    if(gift&&!gift.valid())return result("stale");
    let ctx=candidates.recheck(handle);
    if(!ctx||ctx.actor!==expectedActor)return result("stale");
    if(uncertainActors.has(payer)||uncertainActors.has(ctx.actor)||uncertainMessages.has(ctx.message))return result("blocked");
    const needs=revision.needsDie(ctx.roll,command);
    if(needs!==true&&needs!==false||spend&&needs!==true)return result("unsupported");
    let counter;
    if(spend){
      const c=readCounter(payer);
      if(!validCounter(c))return result("unavailable");
      counter=Object.freeze({property:c.property,value:c.value,canSpend:true});
    }
    let extraRoll,value,next;
    try{
      if(needs){
        extraRoll=gift?gift.roll:await drawDie(ctx);
        value=singleD20(extraRoll);
        if(value===null)return result("invalid-die");
      }
      // Awaiting a die is an opportunity for user, message, ownership,
      // provider, audience or counter changes. Recheck before any write.
      ctx=candidates.recheck(handle);
      if(!ctx||ctx.actor!==expectedActor||
         gift&&!gift.valid()||spend&&!sameCounter(counter,readCounter(payer)))return result("stale");
      next=revision.reconstruct(ctx.roll,command,value);
      if(!next)return result("unsupported");
    }catch(error){report("prepare",error);return result("failed");}
    // Persist the roll first: a confirmed rejection cannot lose a charge.
    // The host writer owns its full source/receipt validation. A successful
    // roll write must return a receipt before any counter write is attempted.
    const rollWrite=await write("roll",()=>writeRoll({handle,context:ctx,revision:next,spend}));
    if(rollWrite.state==="not-applied")return result("failed");
    if(rollWrite.state!=="applied"||!rollWrite.receipt)return uncertain(ctx,"roll");
    if(spend){
      // Never debit against a stale counter or a changed/deleted card.
      // The debit adapter must verify the exact receipt and current rights,
      // and use the exact captured property and value (not a fresh decrement).
      const debit=await write("counter",()=>debitCounter({context:ctx,receipt:rollWrite.receipt,
        counter,nextValue:counter.value-1,gift}));
      if(debit.state==="unknown")return uncertain(ctx,"counter");
      if(debit.state==="not-applied"){
        // Only a proven no-debit can justify restoring this roll. Restore
        // adapter MUST compare exact receipt/current source, and refuse if
        // anything else changed. Never compensate an ambiguous write.
        const restored=await write("restore",()=>restoreRoll({context:ctx,receipt:rollWrite.receipt}));
        return restored.state==="applied"?result("failed"):uncertain(ctx,"restore");
      }
    }
    return Object.freeze({state:"completed",revision:next,extraRoll,message:ctx.message});
  }
  async function run(handle,command,spend,actor,gift){
    if(!handle||!actor)return result("unavailable");
    // All operations share the pre-existing per-Actor queue (including
    // manual +/-); a queued stale handle is rejected, never redirected.
    let outcome;
    try{outcome=await queueActor(gift?.donor??actor,()=>execute(handle,command,spend,actor,gift));}
    catch(error){report("queue",error);return result("failed");}
    if(gift&&outcome?.state==="uncertain")uncertainActors.add(gift.donor);
    if(!outcome?.state)return result("unavailable");
    if(outcome.state==="completed"&&outcome.extraRoll){
      try{await animate({message:outcome.message,extraRoll:outcome.extraRoll,revision:outcome.revision,committed:true});}
      catch(error){report("animation",error);}
    }
    return outcome;
  }
  function inspire(actor,handle=candidates.latest(actor)){return run(handle,{kind:"inspiration"},true,actor);}
  function reviseCaptured(handle,command){
    if(!command||!["mode","select"].includes(command.kind))return Promise.resolve(result("unsupported"));
    const ctx=handle&&candidates.recheck(handle);
    if(!ctx)return Promise.resolve(result("stale"));
    return run(handle,Object.freeze({...command}),false,ctx.actor);
  }
  function revise(messageId,command){return reviseCaptured(candidates.select(messageId),command);}
  return Object.freeze({inspire,revise,reviseCaptured,
    approve:(handle,target,gift)=>run(handle,{kind:"inspiration"},true,target,gift)});
}
