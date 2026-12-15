// Local continuation ownership. No socket, ChatMessage, permanent grant,
// document mutation or automatic replay. Only a verified transport adapter
// may supply the authenticated sender; never read it from a request payload.
const spendOptions = ["native", "skip-deficit", "remaining"];
const cancellable = state => state === "pending" || state === "validating";

export function createActivityRequestLifecycle({
  activeGM, lookupUser, sessionId = globalThis.crypto?.randomUUID?.(), onError = () => {}
} = {}) {
  if (typeof activeGM !== "function" || typeof lookupUser !== "function" ||
      typeof sessionId !== "string" || !sessionId) throw new TypeError("Request lifecycle requires authority and session identity");
  const operations = new WeakMap(), pending = new Map();
  let sequence = 0;
  const report = error => {
    try { onError(error); } catch { /* Reporting cannot prevent settlement. */ }
  };
  const authorized = user => Boolean(user?.id && user.isGM === true && user.active === true &&
    lookupUser(user.id) === user && activeGM() === user);

  function finish(record, state, result) {
    if (!pending.delete(record.id)) return false;
    record.state = state;
    if (record.hold != null) {
      const hold = record.hold;
      record.hold = null;
      try { record.endHold(hold); } catch (error) { report(error); }
    }
    record.resolve(Object.freeze({ state, result }));
    // No captured documents or executable callbacks kept after terminal state.
    record.validate = record.execute = record.endHold = null;
    return true;
  }

  function open(operation, { validate, execute, spendModes = ["native"], scope, beginHold, endHold } = {}) {
    if (!operation || typeof operation !== "object") throw new TypeError("Expected an operation identity");
    const previous = operations.get(operation);
    if (previous) return previous.handle;
    if (typeof validate !== "function" || typeof execute !== "function" ||
        !Array.isArray(spendModes) || !spendModes.length ||
        spendModes.some(mode => !spendOptions.includes(mode)) ||
        (scope !== undefined && (typeof scope !== "string" || !scope.trim() || scope.length > 4096)) ||
        ((beginHold != null || endHold != null) &&
          (typeof beginHold !== "function" || typeof endHold !== "function"))) {
      throw new TypeError("Invalid request continuation");
    }
    const gm = activeGM();
    const id = sessionId + ":" + (++sequence);
    const allowed = Object.freeze([...new Set(spendModes)]);
    let resolve;
    const result = new Promise(done => { resolve = done; });
    const handle = Object.freeze({ id, gmId: authorized(gm) ? gm.id : null, spendModes: allowed, scope, result });
    const record = { id, handle, state: "pending", gm, validate, execute, resolve, endHold, hold: null };
    operations.set(operation, record);
    pending.set(id, record);
    if (!handle.gmId) finish(record, "unavailable");
    else if (beginHold) {
      try { record.hold = beginHold(); }
      catch (error) { report(error); finish(record, "failed"); }
    }
    return handle;
  }

  async function decide(id, decision, authenticatedUser) {
    const record = pending.get(id);
    if (record?.state !== "pending" || authenticatedUser !== record.gm ||
        !authorized(authenticatedUser) || !decision || typeof decision !== "object" ||
        decision.scope !== record.handle.scope) return false;
    if (decision.kind === "deny") {
      if (decision.spend !== undefined) return false;
      return finish(record, "denied");
    }
    if (decision.kind !== "approve" || !record.handle.spendModes.includes(decision.spend)) return false;
    const choice = Object.freeze({ kind: "approve", spend: decision.spend });
    // Claim synchronously, BEFORE awaiting context revalidation.
    record.state = "validating";
    try {
      const valid = await record.validate(choice);
      if (record.state !== "validating") return false;
      if (!authorized(authenticatedUser)) return finish(record, "unavailable");
      if (valid !== true) return finish(record, "stale");
      record.state = "executing";
      // execute is the existing continuation, never a new Activity.use.
      // False or a thrown/partial failure is terminal, never retried.
      const result = await record.execute(choice);
      return finish(record, result === false ? "failed" : "completed", result);
    } catch (error) {
      if (pending.has(id)) { report(error); finish(record, "failed"); }
      return false;
    }
  }

  // A local transport failure or explicit deadline cannot interrupt native
  // execution that has already started.
  function abort(operation, state) {
    const record = operations.get(operation);
    return Boolean(["unavailable","expired"].includes(state) && record &&
      cancellable(record.state) && finish(record,state));
  }

  function terminate(id, scope, authenticatedUser) {
    const record = pending.get(id);
    return Boolean(record && record.state === "pending" &&
      scope === record.handle.scope && authenticatedUser === record.gm &&
      authorized(authenticatedUser) && finish(record,"stale"));
  }

  function cancel(operation) {
    const record = operations.get(operation);
    return Boolean(record && cancellable(record.state) && finish(record, "cancelled"));
  }

  // The caller invokes this on transport failure/disconnect/GM changes,
  // not on a poll. No reassignment or automatic retry to another GM.
  function reconcileAuthority() {
    for (const record of pending.values()) {
      if (cancellable(record.state) && !authorized(record.gm)) finish(record, "unavailable");
    }
  }

  function cancelPending() {
    for (const record of pending.values()) {
      if (cancellable(record.state)) finish(record, "cancelled");
    }
  }

  return Object.freeze({ open, decide, cancel, abort, terminate, reconcileAuthority, cancelPending,
    state: operation => operations.get(operation)?.state ?? null });
}
