// Local presentation only. Never serialize this model as a grant or chat flag.
const categories=["actionEconomy","spellSlots","spellPoints","charges","materials","preparation","conditions","range"];
const spendModes=["native","skip-deficit","remaining"];
const namespace="DIOHUD.ActivityRequests.";
const name=value=>typeof value==="string"?value.trim().slice(0,200):"";
export function activityRequestPresentation({actorName,activityName,approvals}={}) {
  const reasons=new Set();
  for(const fact of Array.isArray(approvals)?approvals:[])
    if(fact?.state==="violation" && categories.includes(fact.category))reasons.add(fact.category);
  if(!reasons.size)return null;
  return Object.freeze({actorName:name(actorName),activityName:name(activityName),reasons:Object.freeze([...reasons])});
}

// A single nonmodal local panel. A dismissal is not a cancellation.
// Only the inbox owns approval; this module has no query or mutation API.
export function createActivityRequestPresentation({document,localize,inbox=null,showGMRow=()=>true,onError=()=>{}}={}) {
  if(!document?.body || typeof localize!=="function")throw new TypeError("Missing presentation adapters");
  const players=new Map(),gmCards=new Map(),busy=new Set();
  let root=null,disposed=false;
  const report=e=>{try{onError(e);}catch{}};
  const text=(tag,value,className)=>{
    const node=document.createElement(tag);node.textContent=value;
    if(className)node.className=className;
    return node;
  };
  const button=(label,action)=>{
    const node=text("button",label);node.type="button";
    node.addEventListener("click",event=>{event.stopPropagation();action();});
    return node;
  };
  const tr=key=>localize(namespace+key);
  function mount(){
    if(!root){root=document.createElement("aside");root.className="dio-activity-request-notices";
      root.setAttribute("aria-label",tr("Title"));document.body.append(root);}
    return root;
  }
  function clean(){
    if(!players.size && !gmCards.size){root?.remove();root=null;}
  }
  function card(model){
    const node=document.createElement("section");node.className="dio-activity-request-card";
    node.append(text("strong",[model.actorName||tr("Actor"),model.activityName||tr("Activity")].join(" — ")));
    const reasons=document.createElement("ul");
    for(const category of model.reasons)reasons.append(text("li",tr("Reason."+category)));
    node.append(reasons);return node;
  }
  const normalized=model=>activityRequestPresentation({actorName:model?.actorName,activityName:model?.activityName,
    approvals:(Array.isArray(model?.reasons)?model.reasons:[]).map(category=>({category,state:"violation"}))});
  function dismiss(id){
    const record=players.get(id);if(!record)return false;
    players.delete(id);record.node.remove();clean();return true;
  }
  function showPlayer(handle,model){
    if(disposed || !handle?.id || !handle.result?.then || players.has(handle.id))return false;
    const data=normalized(model);if(!data)return false;
    const node=card(data),status=text("div",tr("Waiting"),"dio-activity-request-status");
    status.setAttribute("role","status");node.append(status,button(tr("Close"),()=>dismiss(handle.id)));
    const record={node,status};players.set(handle.id,record);mount().append(node);
    handle.result.then(({state})=>{
      if(players.get(handle.id)!==record)return;
      const terminal=["completed","denied","stale","unavailable","cancelled","expired","failed"].includes(state)?state:"failed";
      status.textContent=tr("State."+terminal);
    },e=>{report(e);if(players.get(handle.id)===record)status.textContent=tr("State.failed");});
    return true;
  }
  function refreshGM(){
    if(disposed || !inbox)return;
    const rows=inbox.pendingRequests().filter(showGMRow),ids=new Set(rows.map(row=>row.id));
    for(const [id,entry] of gmCards)if(!ids.has(id)){entry.node.remove();gmCards.delete(id);}
    for(const row of rows){
      if(gmCards.has(row.id)||busy.has(row.id))continue;
      const model=normalized(row.presentation);
      if(!model)continue; // No client-supplied reason or raw UUID fallback.
      const node=card(model),actions=document.createElement("div");actions.className="dio-activity-request-actions";
      const choices=[...new Set((row.spendModes??[]).filter(mode=>spendModes.includes(mode)))];
      if(!choices.length)continue;
      const decide=async choice=>{
        if(disposed||busy.has(row.id)||gmCards.get(row.id)?.node!==node)return;
        busy.add(row.id);
        for(const control of actions.children)control.disabled=true;
        try{await inbox.decide(row.id,choice);}catch(e){report(e);}
        finally{
          busy.delete(row.id);
          // A pending row may remain after a non-claim. Rebuild only this row.
          const entry=gmCards.get(row.id);
          if(entry){entry.node.remove();gmCards.delete(row.id);}
          refreshGM();
        }
      };
      for(const mode of choices)actions.append(button(tr("Spend."+mode),()=>void decide({kind:"approve",spend:mode})));
      actions.append(button(tr("Deny"),()=>void decide({kind:"deny"})));
      node.append(actions);gmCards.set(row.id,{node});mount().append(node);
    }
    clean();
  }
  function dispose(){
    disposed=true;players.clear();gmCards.clear();busy.clear();root?.remove();root=null;
  }
  return Object.freeze({showPlayer,dismiss,refreshGM,dispose});
}
