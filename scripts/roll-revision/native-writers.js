// Concrete native document writers for the isolated revision lifecycle.
// No registration or new permissions. Readback is local evidence, NOT CAS.
const copy=v=>JSON.parse(JSON.stringify(v));
const canonical=v=>JSON.stringify(v,(_key,value)=>value&&typeof value==="object"&&!Array.isArray(value)?
  Object.fromEntries(Object.keys(value).sort().map(k=>[k,value[k]])):value);
const same=(a,b)=>canonical(a)===canonical(b);
const no=()=>({state:"not-applied"}),unknown=()=>({state:"unknown"});
function unaffected(source){
  const s=copy(source);delete s.rolls;delete s.flavor;
  if(s._stats){delete s._stats.modifiedTime;delete s._stats.lastModifiedBy;}
  return s;
}
export function createNativeRevisionWriters({candidates,revision,readCounter,canWriteActor,localize}={}){
  if([candidates?.recheck,candidates?.select,candidates?.latest,revision?.read,readCounter,canWriteActor,localize]
    .some(fn=>typeof fn!=="function"))throw TypeError("Missing native revision writer adapters");
  const receipts=new WeakMap();
  function current(ctx,latest=false){
    const h=latest?candidates.latest(ctx.actor):candidates.select(ctx.message.id);
    const now=h&&candidates.recheck(h);
    return now?.message===ctx.message&&now.actor===ctx.actor&&now.user===ctx.user&&
      now.providerContext===ctx.providerContext?now:null;
  }
  function unchanged(handle,ctx,source){
    const now=candidates.recheck(handle);
    return now?.message===ctx.message&&now.actor===ctx.actor&&now.user===ctx.user&&
      now.providerContext===ctx.providerContext&&same(now.message.toObject(),source);
  }
  async function writeRoll({handle,context:ctx,revision:next,spend=false}={}){
    if(!ctx?.user||!ctx.message||!ctx.actor||!next?.roll||!candidates.recheck(handle))return no();
    const before=copy(ctx.message.toObject()),old=revision.read(ctx.roll),model=revision.read(next.roll);
    if(!old||!model||!same(model.pool,next.pool)||!unchanged(handle,ctx,before)||
       !Array.isArray(before.rolls)||before.rolls.length!==1||typeof before.flavor!=="string"||
       typeof next.roll.constructor.toMessage!=="function")return no();
    const suffix=mode=>mode==="advantage"?" ("+localize("DND5E.Advantage")+")":
      mode==="disadvantage"?" ("+localize("DND5E.Disadvantage")+")":"";
    const oldSuffix=suffix(old.pool.mode);
    // Native D20Roll appends localized mode suffix. Strip only the exact
    // old suffix; do not guess a foreign locale or replace arbitrary HTML.
    if(old.pool.mode!==model.pool.mode&&oldSuffix&&!before.flavor.endsWith(oldSuffix))return no();
    let base=before.flavor;
    if(oldSuffix&&base.endsWith(oldSuffix))base=base.slice(0,-oldSuffix.length);
    // Native serialization in a transient self-only message. Use ONLY
    // rolls and the known flavor; never update author/whisper/blind/sound.
    const prepared=await next.roll.constructor.toMessage([next.roll],{flavor:base},{create:false,rollMode:"selfroll"});
    const flavor=old.pool.mode===model.pool.mode?before.flavor:base+suffix(model.pool.mode);
    if(!Array.isArray(prepared?.rolls)||prepared.rolls.length!==1||
       prepared.flavor!==base+suffix(model.pool.mode)||revision.read(next.roll)?.snapshot!==model.snapshot||
       !unchanged(handle,ctx,before))return no();
    const updated=await ctx.message.update({rolls:copy(prepared.rolls),flavor});
    const now=current(ctx),after=now&&copy(now.message.toObject());
    if(updated!==ctx.message||!after||!same(unaffected(before),unaffected(after))||
       after.flavor!==flavor||revision.read(now.roll)?.snapshot!==model.snapshot)return unknown();
    const receipt=Object.freeze({});
    receipts.set(receipt,{ctx,before,after,oldSnapshot:old.snapshot,newSnapshot:model.snapshot,
      state:spend?"ready":"complete"});
    return {state:"applied",receipt};
  }
  function match(context,record,latest=false){
    if(!record||record.ctx!==context)return null;
    const now=current(context,latest);
    return now&&same(now.message.toObject(),record.after)&&
      revision.read(now.roll)?.snapshot===record.newSnapshot?now:null;
  }
  async function debitCounter({context,receipt,counter,nextValue}={}){
    const record=receipts.get(receipt);
    if(!record||record.ctx!==context||record.state!=="ready")return unknown();
    const valid=()=>{const c=readCounter(context.actor);return canWriteActor(context.actor)===true&&
      c?.canSpend===true&&c.property===counter?.property&&c.value===counter?.value;};
    if(!Number.isSafeInteger(counter?.value)||counter.value<1||counter.value>5||
       nextValue!==counter.value-1||typeof counter.property!=="string"||
       !/^counters\.[^.]+\.value$/.test(counter.property)||!match(context,record,true)||!valid()){
      record.state="no-debit";return no();
    }
    record.state="debit-in-flight";
    const updated=await context.actor.setFlag("custom-dnd5e",counter.property,nextValue);
    const now=readCounter(context.actor);
    if(updated!==context.actor||!match(context,record,true)||canWriteActor(context.actor)!==true||
       now?.canSpend!==true||now.property!==counter.property||now.value!==nextValue)return unknown();
    record.state="complete";return {state:"applied"};
  }
  async function restoreRoll({context,receipt}={}){
    const record=receipts.get(receipt);
    if(!record||record.ctx!==context||record.state!=="no-debit"||!match(context,record))return no();
    record.state="restoring";
    const updated=await context.message.update({rolls:copy(record.before.rolls),flavor:record.before.flavor});
    const now=current(context),source=now&&now.message.toObject();
    if(updated!==context.message||!source||!same(unaffected(record.before),unaffected(source))||
       source.flavor!==record.before.flavor||revision.read(now.roll)?.snapshot!==record.oldSnapshot)return unknown();
    record.state="restored";return {state:"applied"};
  }
  return Object.freeze({writeRoll,debitCounter,restoreRoll});
}
