// GM inbox and User.query routing. Only the authenticated host context identifies the sender.
export const ACTIVITY_REQUEST_QUERY = "dio-combat-hud.activityRequest";
const modes = ["native", "skip-deficit", "remaining"];
const string = (v, max=512) => typeof v === "string" && v.trim().length > 0 && v.length <= max;
const keys = (v, expected) => v && typeof v === "object" && !Array.isArray(v) &&
  Object.keys(v).length === expected.length && expected.every(k => Object.hasOwn(v,k));
const integer = n => Number.isSafeInteger(n) && n >= 0;
const unique = a => [...new Set(a)];
function requestData(raw) {
  if (!keys(raw, ["id","actorUuid","activityUuid","scope","selection"]) ||
      !string(raw.id,160) || !string(raw.actorUuid) || !string(raw.activityUuid) ||
      !string(raw.scope,4096)) return null;
  const s = raw.selection;
  if (!keys(s, ["slot","scaling","action","spellSlot","resources"]) ||
      !(s.slot === null || (typeof s.slot === "string" && /^(spell[1-9]|pact)$/.test(s.slot))) ||
      !integer(s.scaling) || typeof s.action !== "boolean" || typeof s.spellSlot !== "boolean" ||
      !Array.isArray(s.resources) || s.resources.length > 128 || !s.resources.every(integer)) return null;
  return Object.freeze({id:raw.id, actorUuid:raw.actorUuid, activityUuid:raw.activityUuid,
    scope:raw.scope, selection:Object.freeze({slot:s.slot, scaling:s.scaling,
      action:s.action, spellSlot:s.spellSlot, resources:Object.freeze(unique(s.resources).sort((a,b)=>a-b))})});
}
const rejected = () => ({status:"rejected"});

export function createActivityRequestInbox({ currentUser, activeGM, lookupUser, resolveUuid, inspect, waitMs, schedule, unschedule, sendDecision, sendTerminal = null, beginHold = null, endHold = null, onChange = () => {}, onError = () => {} } = {}) {
  if ([currentUser,activeGM,lookupUser,resolveUuid,inspect,sendDecision].some(fn=>typeof fn !== "function")) throw new TypeError("Missing request authority adapters");
  if ((beginHold != null || endHold != null) &&
      (typeof beginHold !== "function" || typeof endHold !== "function"))
    throw new TypeError("Expected paired GM hold callbacks");
  const records = new Map();
  const earlyCancels = new Map();
  const validUser = user => Boolean(user?.id && user.active === true && lookupUser(user.id) === user);
  const responsible = () => { const user=currentUser(); return validUser(user) && user.isGM === true && activeGM() === user; };
  const authorized = record => responsible() && currentUser() === record.gm && validUser(record.sender) && record.sender.isGM === false;
  const report = e => { try { onError(e); } catch {} };
  const changed=()=>{try{onChange();}catch(e){report(e);}};
  function releaseHold(record) {
    if (record.hold == null) return;
    const hold=record.hold; record.hold=null;
    try { endHold(hold); } catch(e) { report(e); }
  }
  const terminal = (record,state) => {
    if (record.deadline != null) {
      unschedule(record.deadline);
      record.deadline=null;
    }
    releaseHold(record);
    record.state=state;
    // Keep only session-local replay identity and status, not game data.
    record.request=record.review=null;
    changed();
  };
  async function review(record) {
    if (!authorized(record)) return null;
    const {request,sender} = record;
    const actor = await resolveUuid(request.actorUuid);
    const activity = await resolveUuid(request.activityUuid);
    const item = activity?.item;
    if (!actor || actor.uuid !== request.actorUuid || activity?.uuid !== request.activityUuid ||
        activity.actor !== actor || item?.actor !== actor ||
        actor.items?.get?.(item.id) !== item || item.system?.activities?.get?.(activity.id) !== activity ||
        actor.testUserPermission?.(sender,"OWNER") !== true ||
        item.testUserPermission?.(sender,"OWNER") !== true || !authorized(record)) return null;
    // The adapter must independently derive reasons/scope and allowed modes
    // from live native/provider evidence, never echo the request scope.
    const result = await inspect({request,sender,actor,activity});
    if (!authorized(record) || result?.scope !== request.scope ||
        !Array.isArray(result?.spendModes) || !result.spendModes.length ||
        result.spendModes.some(mode=>!modes.includes(mode))) return null;
    // Only the independently derived inspect result supplies local reasons.
    // The presentation layer strips raw subjects and unknown categories.
    const categories=["actionEconomy","spellSlots","spellPoints","charges","materials","preparation","conditions","range"];
    const reasons=unique((Array.isArray(result.approvals)?result.approvals:[])
      .filter(f=>f?.state==="violation" && categories.includes(f.category)).map(f=>f.category));
    const presentation=Object.freeze({
      actorName:typeof actor.name==="string"?actor.name.slice(0,200):"",
      activityName:typeof activity.name==="string"?activity.name.slice(0,200):"",
      reasons:Object.freeze(reasons)
    });
    return Object.freeze({scope:result.scope, spendModes:Object.freeze(unique(result.spendModes)), actor,presentation});
  }
  async function submit(raw,sender) {
    if (!responsible() || !validUser(sender) || sender.isGM !== false) return rejected();
    const request=requestData(raw);
    if (!request || records.has(request.id) || earlyCancels.get(sender.id)?.has(request.id)) return rejected();
    const record={id:request.id,request,sender,gm:currentUser(),state:"validating",review:null};
    records.set(record.id,record);
    try {
      const result=await review(record);
      if (record.state !== "validating") return rejected();
      if (!result) { terminal(record,"stale"); return rejected(); }
      record.review=result; record.state="pending";
      // A disconnected requester cannot be relied on to deliver cancel.
      if (schedule && unschedule && waitMs) record.deadline=schedule(()=>{
        if (["pending","rechecking"].includes(record.state)) terminal(record,"expired");
      },waitMs);
      if (beginHold) {
        try {
          const hold=beginHold({request,sender,actor:result.actor});
          if (record.state==="pending") record.hold=hold;
          else if (hold != null) endHold(hold);
        } catch(e) { report(e); }
      }
      changed();
      return {status:"pending"};
    } catch (e) {
      if (record.state === "validating") terminal(record,"failed");
      report(e); return rejected();
    }
  }
  function cancel(id,sender) {
    if (!string(id,160) || !validUser(sender) || sender.isGM !== false || !responsible()) return rejected();
    const record=records.get(id);
    // A cancel may overtake submit on the network. Remember only the
    // authenticated sender's own cancelled ID, not another player's request.
    if (!record) {
      let ids=earlyCancels.get(sender.id);
      if (!ids) earlyCancels.set(sender.id,ids=new Set());
      ids.add(id);
      return {status:"cancelled"};
    }
    if (record.sender !== sender || !["validating","pending","rechecking"].includes(record.state)) return rejected();
    terminal(record,"cancelled"); return {status:"cancelled"};
  }
  async function decide(id,choice) {
    const record=records.get(id);
    if (record?.state !== "pending" || !authorized(record)) return false;
    const deny=keys(choice,["kind"]) && choice.kind==="deny";
    const approve=keys(choice,["kind","spend"]) && choice.kind==="approve" && record.review.spendModes.includes(choice.spend);
    if (!deny && !approve) return false;
    const decision=Object.freeze(deny ? {kind:"deny",scope:record.review.scope} :
      {kind:"approve",spend:choice.spend,scope:record.review.scope});
    record.state="rechecking";
    changed();
    try {
      // A deny needs no resource evidence; an approval must still have the
      // same independently derived scope and supported mode.
      const current=approve ? await review(record) : record.review;
      if (record.state !== "rechecking") return false;
      if (!authorized(record) || !current || (approve && !current.spendModes.includes(decision.spend))) {
        const scope=decision.scope;
        terminal(record,"stale");
        if (authorized(record) && typeof sendTerminal === "function") {
          try { await sendTerminal(record.sender,{kind:"terminal",id,scope}); }
          catch (e) { report(e); } // requester deadline is the fallback
        }
        return false;
      }
      record.state="sending";
      releaseHold(record);
      // Transport failures are ambiguous; never re-send an approval.
      const reply=await sendDecision(record.sender,{kind:"decision",id,decision});
      terminal(record,reply?.status==="accepted" ? (deny?"denied":"delivered") : "undelivered");
      return reply?.status==="accepted";
    } catch(e) { if (["rechecking","sending"].includes(record.state)) terminal(record,"undelivered"); report(e); return false; }
  }
  function reconcileAuthority() {
    for (const record of records.values()) {
      if (["validating","pending","rechecking"].includes(record.state) && !authorized(record)) terminal(record,"unavailable");
    }
  }
  function cancelPending() {
    for (const record of records.values()) {
      if (["validating","pending","rechecking"].includes(record.state)) terminal(record,"cancelled");
    }
  }
  function pendingRequests() {
    if (!responsible()) return [];
    return [...records.values()].filter(r=>r.state==="pending" && authorized(r))
      .map(r=>Object.freeze({id:r.id, requesterId:r.sender.id, request:r.request, spendModes:r.review.spendModes,presentation:r.review.presentation}));
  }
  return Object.freeze({submit,cancel,decide,reconcileAuthority,cancelPending,pendingRequests});
}

export function createActivityRequestQueryHandler({inbox,lifecycle}) {
  return async (data,context) => {
    const sender=context?.user;
    if (!sender || !data || typeof data!=="object") return rejected();
    if (keys(data,["kind","request"]) && data.kind==="submit") return inbox.submit(data.request,sender);
    if (keys(data,["kind","id"]) && data.kind==="cancel" && string(data.id,160)) return inbox.cancel(data.id,sender);
    if (keys(data,["kind","id","scope"]) && data.kind==="terminal" &&
        string(data.id,160) && string(data.scope,4096)) {
      return {status:lifecycle.terminate(data.id,data.scope,sender) ? "accepted" : "rejected"};
    }
    if (keys(data,["kind","id","decision"]) && data.kind==="decision" && string(data.id,160)) {
      const d=data.decision;
      if (!string(d?.scope,4096) ||
          !(keys(d,["kind","scope"]) && d.kind==="deny" ||
            keys(d,["kind","scope","spend"]) && d.kind==="approve" && modes.includes(d.spend))) return rejected();
      return {status:await lifecycle.decide(data.id,d,sender) ? "accepted" : "rejected"};
    }
    return rejected();
  };
}
