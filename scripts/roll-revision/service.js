import {mountControls,mountPool} from "./card.js";
// Shared by the world integration and the disposable native test fixture.
import {createNativeD20Revision} from "./native-roll.js";
import {createRollRevisionCandidates} from "./candidates.js";
import {createNativeRevisionWriters} from "./native-writers.js";
import {createRollRevisionLifecycle} from "./lifecycle.js";
export function createRollRevisionService({classes,currentUser,lookupMessage,listMessages,systemVersion,
  verifyContext,queueActor,readCounter,canWriteActor,drawDie,localize,document,
  onRepeat=()=>{},animate=()=>{},onError=()=>{},onOutcome=()=>{}}={}){
  if(!document||[localize,onError,onOutcome].some(fn=>typeof fn!=="function"))throw TypeError("Missing presentation adapters");
  const revision=createNativeD20Revision(classes);
  const candidates=createRollRevisionCandidates({currentUser,lookupMessage,listMessages,systemVersion,readRoll:revision.read,verifyContext});
  const writers=createNativeRevisionWriters({candidates,revision,readCounter,canWriteActor,localize});
  const lifecycle=createRollRevisionLifecycle({candidates,revision,queueActor,readCounter,drawDie,...writers,animate,onError});
  const mounted=new Map();
  let active=0,disposed=false;
  const report=error=>{try{onError({stage:"presentation",error});}catch{}};
  const tr=k=>localize("DIOHUD.RollRevision."+k);
  function remove(root){
    mounted.get(root)?.remove();mounted.delete(root);
  }
  // Foundry may build multiple cards off-DOM before attaching the batch.
  // Never strip a newly rendered card while the next one is being prepared.
  function prune(){
    for(const [root,entry] of mounted){
      if(root.isConnected!==false)entry.attached=true;
      else if(entry.attached)remove(root);
    }
  }
  function refreshMounted(changed=null){
    prune();
    for(const [root,{message,buttons}] of [...mounted]){
      if(changed && changed!==message){
        for(const child of buttons)child.disabled=child.dataset?.revisionDisabled==="true";
        continue;
      }
      try{renderChat(message,root);}catch(error){remove(root);report(error);}
    }
  }
  async function run(operation){
    if(disposed)return {state:"unavailable"};
    if(active)return {state:"busy"};
    active++;
    // A native update may render another card before the counter debit
    // completes. Disable existing and newly rendered controls until both
    // writes settle; do not rely on the native render hook firing again.
    for(const {buttons} of mounted.values())for(const child of buttons)child.disabled=true;
    let outcome;
    try{outcome=await operation();}
    catch(error){report(error);outcome={state:"failed"};}
    finally{active--;refreshMounted(outcome?.message);}
    try{onOutcome(outcome.state,outcome);}catch(error){report(error);}
    return outcome;
  }
  function renderChat(message,root){
    if(disposed||!root?.querySelector)return false;
    remove(root);
    const target=root.matches?.(".message-content")?root:root.querySelector(".message-content");
    if(!target||!message?.id||lookupMessage(message.id)!==message)return false;
    const handle=candidates.select(message.id),ctx=handle&&candidates.recheck(handle);
    if(!ctx)return false;
    prune();
    const node=document.createElement("div");
    node.className="dio-roll-revision-controls";
    node.setAttribute("role","group");node.setAttribute("aria-label",tr("Label"));
    const buttons=[];
    const record={node,message,buttons,remove:()=>node.remove(),attached:root.isConnected!==false};mounted.set(root,record);
    function button(label,command,pressed){
      const b=document.createElement("button");b.type="button";b.textContent=label;
      b.setAttribute("aria-pressed",String(pressed));
      const unavailable=revision.needsDie(ctx.roll,command)===null;
      if(b.dataset)b.dataset.revisionDisabled=String(unavailable);
      b.disabled=active>0||unavailable;
      b.addEventListener("click",async event=>{
        event.preventDefault();event.stopPropagation();
        // Exact rendered snapshot, not a new lookup of a changed pool.
        if(disposed||active||mounted.get(root)!==record||node.isConnected===false||b.disabled)return;
        if(pressed&&(command.kind==="mode"||ctx.pool.mode==="normal")){
          if(candidates.recheck(handle))onRepeat(message);
          return;
        }
        await run(()=>lifecycle.reviseCaptured(handle,command));
      });
      buttons.push(b);return b;
    }
    for(const mode of ["advantage","disadvantage"]){
      const b=button(tr(mode==="advantage"?"Adv":"Dis"),{kind:"mode",mode},ctx.pool.mode===mode);
      b.title=tr(mode==="advantage"?"Advantage":"Disadvantage");
      b.setAttribute("aria-label",b.title);node.append(b);
    }
    const row=mountControls(target,node,"attack");
    const cleanup=ctx.pool.values.length>1?mountPool(row.details,node,ctx.pool,button,tr,document,row.compact):null;
    record.remove=()=>{cleanup?.();row.remove();};
    return true;
  }
  function forget(message){
    for(const [root,entry] of mounted)if(entry.message===message)remove(root);
  }
  function dispose(){
    if(active)return false;
    disposed=true;for(const root of mounted.keys())remove(root);
    return true;
  }
  return Object.freeze({revise:(id,command)=>run(()=>lifecycle.revise(id,command)),pick:(actor,id)=>{
    if(disposed||active||!canWriteActor(actor))return null;
    const handle=candidates.pick(actor,id);
    const ctx=handle&&candidates.recheck(handle);
    return ctx&&revision.needsDie(ctx.roll,{kind:"inspiration"})===true?handle:null;
  },
  prepareGift(id){
    if(disposed||active||!currentUser()?.isGM)return null;
    const handle=candidates.select(id),ctx=handle&&candidates.recheck(handle);
    if(!ctx||revision.needsDie(ctx.roll,{kind:"inspiration"})!==true)return null;
    return {target:ctx.actor,current:()=>Boolean(candidates.recheck(handle)),
      approve:gift=>run(()=>lifecycle.approve(handle,ctx.actor,gift))};
  },
  inspire:(actor,handle)=>run(()=>lifecycle.inspire(actor,handle)),renderChat,forget,refresh:refreshMounted,dispose,busy:()=>active>0});
}
