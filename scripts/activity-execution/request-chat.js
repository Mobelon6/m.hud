// GM-side optional chat projection. Chat documents are never an authority.
const modes=["native","skip-deficit","remaining"];
const categories=["actionEconomy","spellSlots","spellPoints","charges","materials","preparation","conditions","range"];
const prefix="DIOHUD.ActivityRequests.";
const escape=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
export function normalizeRequestFormat(value) {
  return ["window","chat","both"].includes(value)?value:"window";
}
export function createActivityRequestChat({inbox,currentUser,activeGM,lookupUser,document,localize,
 createMessage,refreshMessage,onChange=()=>{},onError=()=>{}}={}) {
  if(!inbox || !document || [currentUser,activeGM,lookupUser,localize,createMessage,refreshMessage].some(f=>typeof f!=="function"))
    throw new TypeError("Missing chat presentation adapters");
  const entries=new Map(), byMessage=new WeakMap();
  const changed=()=>{try{onChange();}catch(e){report(e);}};
  let disposed=false,currentFormat="window";
  const report=e=>{try{onError(e);}catch{}};
  const gm=()=>{const u=currentUser();return u?.active===true && u.isGM===true && activeGM()===u && lookupUser(u.id)===u?u:null;};
  const rowFor=id=>gm()&&!disposed?inbox.pendingRequests().find(r=>r.id===id):null;
  const tr=k=>localize(prefix+k);
  function removeControls(entry){
    for(const node of entry.nodes)node.remove();
    entry.nodes.clear();
  }
  function forget(entry){
    removeControls(entry);
    if(entry.message)byMessage.delete(entry.message);
    entries.delete(entry.id);
  }
  async function post(row,entry,author){
    try{
      // Do not persist actor/Activity names, reason subjects, request IDs,
      // scope, modes, buttons, or even an actionable marker in the document.
      const message=await createMessage({content:"<p>"+escape(tr("ChatPlaceholder"))+"</p>",
        whisper:[author.id,row.requesterId],blind:false,speaker:{}});
      if(!message || typeof message!=="object")throw Error("Chat message not created");
      if(disposed || entries.get(entry.id)!==entry || gm()!==author || !rowFor(entry.id))return;
      entry.message=message;byMessage.set(message,entry);
      // Initial native render may precede create resolution.
      await refreshMessage(message,{notify:false});
    }catch(e){entry.failed=true;report(e);}
    finally{changed();}
  }
  function sync(format){
    const mode=normalizeRequestFormat(format),author=gm();
    const restoring=currentFormat==="window"&&mode!=="window";
    currentFormat=mode;
    const rows=!disposed&&author?inbox.pendingRequests():[];
    const ids=new Set(rows.map(r=>r.id));
    for(const entry of entries.values())if(!ids.has(entry.id))forget(entry);
    if(mode==="window"){for(const entry of entries.values())removeControls(entry);return;}
    for(const row of rows){
      const existing=entries.get(row.id);
      if(existing){
        if(restoring&&existing.message&&!existing.failed){
          const message=existing.message;
          Promise.resolve().then(()=>{
            if(!disposed&&currentFormat!=="window"&&entries.get(row.id)===existing&&rowFor(row.id))
              return refreshMessage(message,{notify:false});
          }).catch(e=>{existing.failed=true;report(e);}).finally(changed);
        }
        continue;
      }
      const requester=lookupUser(row.requesterId);
      if(!requester?.active || requester.isGM!==false || requester===author)continue;
      const entry={id:row.id,message:null,nodes:new Set(),busy:false,failed:false};
      entries.set(row.id,entry);
      void post(row,entry,author);
    }
  }
  function render(message,html){
    const entry=byMessage.get(message),row=entry&&rowFor(entry.id);
    if(currentFormat==="window"||!row||message.isContentVisible!==true||!html?.append)return false;
    const model=row.presentation;
    const reasons=[...new Set((Array.isArray(model?.reasons)?model.reasons:[]).filter(c=>categories.includes(c)))];
    const choices=[...new Set((Array.isArray(row.spendModes)?row.spendModes:[]).filter(m=>modes.includes(m)))];
    if(!reasons.length||!choices.length)return false;
    // Keep popout and chat instances independent. No duplicate controls per root.
    for(const node of entry.nodes)if(node.parentElement===html)return true;
    for(const node of entry.nodes)if(node.isConnected===false)entry.nodes.delete(node);
    const node=document.createElement("section");node.className="dio-activity-request-chat-controls";
    const text=(tag,value)=>{const n=document.createElement(tag);n.textContent=value;node.append(n);return n;};
    text("strong",[model.actorName||tr("Actor"),model.activityName||tr("Activity")].join(" — "));
    for(const reason of reasons)text("div",tr("Reason."+reason));
    function button(label,choice){
      const b=text("button",label);b.type="button";b.disabled=entry.busy;
      b.addEventListener("click",async event=>{
        event.stopPropagation();
        const current=rowFor(entry.id);
        if(disposed||currentFormat==="window"||entry.busy||!entry.nodes.has(node)||node.isConnected===false||byMessage.get(message)!==entry||!current||message.isContentVisible!==true||
          (choice.kind==="approve"&&!current.spendModes.includes(choice.spend)))return;
        entry.busy=true;
        for(const view of entry.nodes)for(const child of view.children)if(child.tagName==="BUTTON")child.disabled=true;
        try{await inbox.decide(entry.id,choice);}catch(e){report(e);}
        finally{
          entry.busy=false;
          if(!rowFor(entry.id))forget(entry);
          else for(const view of entry.nodes)for(const child of view.children)if(child.tagName==="BUTTON")child.disabled=false;
        }
      });
    }
    for(const mode of choices)button(tr("Spend."+mode),{kind:"approve",spend:mode});
    button(tr("Deny"),{kind:"deny"});
    html.append(node);entry.nodes.add(node);changed();return true;
  }
  // Deletion and rerender never cancel/approve. No automatic repost.
  function deleted(message){
    const entry=byMessage.get(message);if(!entry)return;
    byMessage.delete(message);removeControls(entry);entry.message=null;entry.failed=true;changed();
  }
  function needsWindow(id){
    const entry=entries.get(id);
    return !entry?.message||entry.failed||![...entry.nodes].some(node=>node.isConnected!==false);
  }
  function dispose(){disposed=true;for(const entry of entries.values())forget(entry);}
  return Object.freeze({sync,render,deleted,needsWindow,dispose});
}
