// Shared by the world integration and the disposable native test fixture.
import {createNativeD20Revision} from "./native-roll.js";
import {createRollRevisionCandidates} from "./candidates.js";
import {createNativeRevisionWriters} from "./native-writers.js";
import {createRollRevisionLifecycle} from "./lifecycle.js";
export function createRollRevisionService({classes,currentUser,lookupMessage,listMessages,systemVersion,
  verifyContext,queueActor,readCounter,canWriteActor,drawDie,localize,document,
  animate=()=>{},onError=()=>{},onOutcome=()=>{}}={}){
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
    mounted.get(root)?.node.remove();mounted.delete(root);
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
    for(const [root,{message,node}] of [...mounted]){
      if(changed && changed!==message){
        for(const child of node.children)child.disabled=child.dataset?.revisionDisabled==="true";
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
    for(const {node} of mounted.values())for(const child of node.children)child.disabled=true;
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
    const target=root.querySelector(".message-content");
    if(!target||!message?.id||lookupMessage(message.id)!==message)return false;
    const handle=candidates.select(message.id),ctx=handle&&candidates.recheck(handle);
    if(!ctx)return false;
    prune();
    const node=document.createElement("div");
    node.className="dio-roll-revision-controls flexrow";
    node.setAttribute("role","group");node.setAttribute("aria-label",tr("Label"));
    const record={node,message,attached:root.isConnected!==false};mounted.set(root,record);
    function button(label,command,pressed){
      const b=document.createElement("button");b.type="button";b.textContent=label;
      b.setAttribute("aria-pressed",String(pressed));
      const unavailable=pressed||revision.needsDie(ctx.roll,command)===null;
      if(b.dataset)b.dataset.revisionDisabled=String(unavailable);
      b.disabled=active>0||unavailable;
      b.addEventListener("click",async event=>{
        event.preventDefault();event.stopPropagation();
        // Exact rendered snapshot, not a new lookup of a changed pool.
        if(disposed||active||mounted.get(root)!==record||node.isConnected===false||b.disabled)return;
        await run(()=>lifecycle.reviseCaptured(handle,command));
      });
      node.append(b);
    }
    for(const mode of ["normal","advantage","disadvantage"])
      button(tr(mode[0].toUpperCase()+mode.slice(1)),{kind:"mode",mode},ctx.pool.mode===mode);
    if(ctx.pool.values.length>1){
      ctx.pool.values.forEach((value,index)=>{
        button(String(value),{kind:"select",index},ctx.pool.selected===index);
        const die=node.lastElementChild;
        die.className="dio-revision-die";
        die.setAttribute("aria-label",tr("ChooseDie")+" "+(index+1)+": "+value);
        die.title=tr(ctx.pool.mode==="normal"?"ChooseDie":"Automatic");
      });
    }
    target.append(node);return true;
  }
  function forget(message){
    for(const [root,entry] of mounted)if(entry.message===message)remove(root);
  }
  function dispose(){
    if(active)return false;
    disposed=true;for(const root of mounted.keys())remove(root);
    return true;
  }
  return Object.freeze({inspire:actor=>run(()=>lifecycle.inspire(actor)),renderChat,forget,refresh:refreshMounted,dispose,busy:()=>active>0});
}
