// Isolated requester transport. No registration or production deadline policy.
// The caller supplies the authenticated User.query adapter and explicit deadline.
export function createActivityRequestTransport({
  lifecycle, lookupUser, query, waitMs, schedule, unschedule, onError = () => {}
} = {}) {
  if (!lifecycle || [lookupUser,query,schedule,unschedule].some(fn=>typeof fn!=="function") ||
      !Number.isSafeInteger(waitMs) || waitMs<=0 || waitMs>2147483647)
    throw new TypeError("Missing request transport or explicit deadline");
  const started=new WeakMap();
  const report=e=>{try{onError(e);}catch{}};
  function start(operation, options, selection) {
    const existing=started.get(operation);
    if(existing)return existing;
    const handle=lifecycle.open(operation,options);
    started.set(operation,handle);
    if(lifecycle.state(operation)!=="pending")return handle;
    const gm=lookupUser(handle.gmId);
    if(!gm || typeof handle.scope!=="string" || !handle.scope.trim()){
      lifecycle.abort(operation,"unavailable");return handle;
    }
    const selected=selection?.selection;
    const request={id:handle.id,scope:handle.scope,actorUuid:selection?.actorUuid,
      activityUuid:selection?.activityUuid,selection:selected && {
        slot:selected.slot,scaling:selected.scaling,action:selected.action,
        spellSlot:selected.spellSlot,resources:Array.isArray(selected.resources)?[...selected.resources]:selected.resources
      }};
    let timer, armed=false, dispatched=false;
    const cancelRemote=()=> {
      if(!dispatched)return;
      // Best effort only. Never retry a submit/decision after ambiguous delivery.
      Promise.resolve().then(()=>query(gm,{kind:"cancel",id:handle.id})).catch(report);
    };
    handle.result.then(({state})=>{
      if(armed){armed=false;try{unschedule(timer);}catch(e){report(e);}}
      if(["cancelled","expired","unavailable"].includes(state))cancelRemote();
    });
    try {
      timer=schedule(()=>lifecycle.abort(operation,"expired"),waitMs);
      armed=true;
    } catch(e){report(e);lifecycle.abort(operation,"unavailable");return handle;}
    if(lifecycle.state(operation)!=="pending")return handle;
    dispatched=true;
    Promise.resolve().then(()=>{
      if(lifecycle.state(operation)!=="pending")return null;
      return query(gm,{kind:"submit",request});
    }).then(reply=>{
      // A late submission ACK cannot revoke an already claimed decision.
      if(lifecycle.state(operation)==="pending" && reply?.status!=="pending")
        lifecycle.abort(operation,"unavailable");
    },e=>{
      report(e);
      if(lifecycle.state(operation)==="pending")lifecycle.abort(operation,"unavailable");
    });
    return handle;
  }
  return Object.freeze({start});
}
