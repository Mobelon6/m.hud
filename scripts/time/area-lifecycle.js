// One record per actual use. Never infer a concentration controller by Item
// name/UUID: a previous use of that Item can still be concentrating.
export function createAreaLifecycle({ moduleId, enabled, durationFor, requiresConcentration,
  createMaintenance, isConcentration, withinBoundary = () => true } = {}) {
  const flag = "areaLifecycle";
  const uses = new WeakMap();
  const byEffect = new Map();
  const documents = new Map();
  const pendingChecks = new Map();
  const deleting = new WeakMap();
  let checkTimer = null;
  let checking = false;
  const contents = c => Array.from(c?.contents ?? c?.values?.() ?? c ?? []);
  const resolve = uuid => {
    if (!uuid) return null;
    try { return globalThis.fromUuidSync?.(uuid, { strict: false }) ?? null; }
    catch { return null; }
  };
  const owner = actor => {
    const gm = game.users?.activeGM;
    if (gm) return String(gm.id) === String(game.user?.id);
    const user = contents(game.users).filter(u => u.active && actor?.testUserPermission?.(u, "OWNER"))
      .sort((a, b) => String(a.id).localeCompare(String(b.id)))[0];
    return user ? user.id === game.user?.id : Boolean(actor?.isOwner);
  };
  const live = effect => effect?.parent?.documentName === "Actor"
    && effect.parent.effects?.get?.(effect.id) === effect && !effect.disabled;
  const read = document => document?.flags?.[moduleId]?.[flag];
  const concentrationDisabled = () => {
    try { return game.settings.get("dnd5e", "disableConcentration") === true; }
    catch { return false; }
  };
  function forget(document) {
    const old = documents.get(document?.uuid);
    if (!old || old.document !== document) return;
    const entries = byEffect.get(old.effectUuid);
    entries?.delete(document.uuid);
    if (!entries?.size) byEffect.delete(old.effectUuid);
    documents.delete(document.uuid);
  }
  function register(document) {
    if (!document?.uuid || resolve(document.uuid) !== document) return;
    const previous = documents.get(document.uuid);
    if (previous) forget(previous.document);
    const data = read(document);
    if (!data?.runId || !data.effectUuid || !data.actorUuid) return;
    documents.set(document.uuid, { ...data, document });
    const entries = byEffect.get(data.effectUuid) ?? new Set();
    entries.add(document.uuid);
    byEffect.set(data.effectUuid, entries);
  }
  function begin(activity, config = {}) {
    if (!enabled() || !durationFor(activity) || !activity?.target?.template?.type
      || config.dioTimedCastStage?.phase === "start") return;
    const actor = activity.actor ?? activity.item?.actor;
    if (!actor?.uuid) return;
    const record = { runId: foundry.utils.randomID(), activity, actor, config,
      before: new Set(contents(actor?.effects).map(e => e.uuid)), areas: [], results: null,
      settled: false, task: null };
    uses.set(config, record);
    if (config.workflow && typeof config.workflow === "object") uses.set(config.workflow, record);
  }
  function sameDuration(effect, record) {
    const expected = durationFor(record.activity);
    const actual = effect?._source?.duration ?? effect?.duration;
    if (!expected || !actual) return false;
    if (actual.units === expected.units) return Number(actual.value) === Number(expected.value);
    const seconds = { seconds: 1, minutes: 60, hours: 3600, rounds: Number(CONFIG?.time?.roundTime) || 6 };
    return seconds[actual.units] && seconds[expected.units]
      && Number(actual.value) * seconds[actual.units] === Number(expected.value) * seconds[expected.units];
  }
  function candidate(effect, record) {
    if (!live(effect) || effect.parent !== record.actor || resolve(effect.uuid) !== effect || record.before.has(effect.uuid)) return false;
    if (requiresConcentration(record.activity) && !concentrationDisabled()) return isConcentration(effect);
    const application = effect.flags?.dae?.applicationData;
    if (application?.itemCardUuid && record.cardUuid && application.itemCardUuid !== record.cardUuid) return false;
    if (application?.activityId && record.activity.id && application.activityId !== record.activity.id) return false;
    const origin = String(effect.origin ?? "");
    const item = String(record.activity.item?.uuid ?? "");
    const activity = String(record.activity.uuid ?? "");
    return !isConcentration(effect) && sameDuration(effect, record)
      && Boolean(origin && ((item && (origin === item || origin.startsWith(`${item}.`))) || origin === activity));
  }
  function controller(record, workflow) {
    // Existing explicit native links are stronger evidence than origin matching.
    const dependencies = new Set(record.areas.map(d => d.flags?.dnd5e?.dependentOn).filter(Boolean));
    const cardEffect = workflow?.chatCard?.system?.concentration;
    if (cardEffect) {
      const effect = record.actor?.effects?.get?.(cardEffect);
      if (!effect?.uuid) return { conflict: true };
      dependencies.add(effect.uuid);
    }
    if (dependencies.size) {
      if (dependencies.size !== 1) return { conflict: true };
      const effect = resolve([...dependencies][0]);
      const concentration = requiresConcentration(record.activity) && !concentrationDisabled();
      if (!live(effect) || effect.parent !== record.actor || record.before.has(effect.uuid)
        || (concentration && !isConcentration(effect))) return { conflict: true };
      return { effect };
    }
    const effects = [...contents(record.results?.effects), ...contents(record.actor?.effects)];
    const valid = [...new Map(effects.filter(e => candidate(e, record)).map(e => [e.uuid, e])).values()];
    // Never choose arbitrarily between multiple effects or use target-local effects.
    return valid.length === 1 ? { effect: valid[0] } : { conflict: valid.length > 1 };
  }
  function currentUseArea(document, record) {
    if (!document?.uuid || resolve(document.uuid) !== document
      || !["Region", "MeasuredTemplate"].includes(document.documentName)) return false;
    const saved = read(document);
    return !saved || saved.runId === record.runId;
  }
  async function finish(record, workflow = null, { preamble = false } = {}) {
    if (!record || record.settled || !enabled()) return;
    if (record.task) return record.task;
    record.task = (async () => {
      const ids = new Set(contents(workflow?.templateUuids));
      for (const uuid of ids) { const doc = resolve(uuid); if (doc && !record.areas.includes(doc)) record.areas.push(doc); }
      record.areas = [...new Set(record.areas)].filter(d => currentUseArea(d, record));
      if (!record.areas.length) { if (!preamble) record.settled = true; return; }
      if (record.cancelled || workflow?.aborted) return;
      const selection = controller(record, workflow);
      let effect = selection.effect;
      if (!effect) {
        if (preamble) return;
        if (selection.conflict) {
          record.settled = true;
          console.warn(`${moduleId} | Conflicting area controllers for use`, record.runId);
          return;
        }
        // Native concentration creation is asynchronous under Midi. Only call
        // finish after PreambleComplete/complete, never during postUseActivity.
        // A cancelled, explicitly non-concentrating use must not gain a fake timer.
        if (requiresConcentration(record.activity) && !concentrationDisabled()) {
          record.settled = true;
          console.warn(`${moduleId} | No unambiguous concentration controller for area use`, record.runId);
          return;
        }
        effect = await createMaintenance(record.activity, record.areas, record.runId);
      }
      if (!effect?.uuid) return;
      record.controllerUuid = effect.uuid;
      if (record.cancelled || workflow?.aborted) {
        await deleteMaintenance(effect, record.runId, "workflow-abort");
        return;
      }
      for (const document of record.areas) {
        if (record.cancelled || workflow?.aborted || !enabled()) break;
        if (!currentUseArea(document, record)) continue;
        if (document.canUserModify?.(game.user, "update") === false) continue;
        const existing = document.flags?.dnd5e?.dependentOn;
        if (existing && existing !== effect.uuid) continue;
        const data = { runId: record.runId, effectUuid: effect.uuid, actorUuid: record.actor?.uuid,
          activityUuid: record.activity.uuid, maintenance: Boolean(effect.flags?.[moduleId]?.regionMaintenance?.maintenance) };
        const update = { [`flags.${moduleId}.${flag}`]: data };
        // Native system cleanup gets first opportunity to remove dependents.
        if (!existing) update["flags.dnd5e.dependentOn"] = effect.uuid;
        await document.update(update);
        register(document);
        // The controller can end while the asynchronous link write is in
        // flight, before the deletion hook knows about this Region.
        if (record.cancelled || workflow?.aborted) await cleanup(document, data, "workflow-abort", true);
        else if (!live(effect) || resolve(effect.uuid) !== effect) enqueue(effect.uuid, "updateActiveEffect");
      }
      if (record.cancelled || workflow?.aborted) {
        await deleteMaintenance(effect, record.runId, "workflow-abort");
      } else if (!byEffect.has(effect.uuid)) {
        // A synthetic controller created for no writable/live areas is not
        // a real spell effect and must not survive as an unrelated timer.
        await deleteMaintenance(effect, record.runId, "no-linked-areas");
      }
      record.settled = true;
    })();
    try { return await record.task; }
    finally { record.task = null; }
  }
  function postUse(activity, config, results) {
    const record = uses.get(config);
    if (!record) return;
    record.activity = activity;
    record.results = results;
    record.cardUuid = results?.message?.uuid ?? config.workflow?.itemCardUuid;
    record.areas = contents(results?.templates).flat(Infinity).filter(d => d?.uuid && typeof d.delete === "function");
    if (config.workflow) { uses.set(config.workflow, record); return; }
    // Let native subsequent actions start before deciding whether a fallback is needed.
    setTimeout(() => finish(record).catch(report), 0);
  }
  function settled(workflow, { preamble = false } = {}) {
    const record = uses.get(workflow);
    if (!record || workflow?.aborted) return;
    if (preamble && !requiresConcentration(record.activity)) return;
    // If completion arrives while preamble is writing links, retry once
    // after that task. A preamble without a controller is not terminal.
    const pending = record.task;
    if (!preamble && pending) {
      void pending.then(() => finish(record, workflow)).catch(report);
    } else void finish(record, workflow, { preamble }).catch(report);
  }
  function abort(workflow) {
    const record = uses.get(workflow);
    if (!record || record.cancelled) return;
    record.cancelled = true;
    record.settled = true;
    // Midi owns cancellation and refunds. Clean only this exact use's own
    // persisted links. The initiating client may compensate its writes without
    // waiting for a GM's unrelated workflow; ordinary expiry is still elected.
    void (async () => {
      // Finish owns writes already in flight; let it compensate those writes
      // before sweeping the remainder. No native controller is deleted here.
      try { await record.task; } catch (error) { report(error); }
      for (const document of record.areas) {
        const data = read(document);
        if (data?.runId === record.runId) {
          try { await cleanup(document, data, "workflow-abort", true); }
          catch (error) { report(error); }
        }
      }
      await deleteMaintenance(resolve(record.controllerUuid), record.runId, "workflow-abort");
    })().catch(report);
  }
  function report(error) { console.warn(`${moduleId} | Area lifecycle`, error); }
  async function deleteOnce(document, options) {
    if (deleting.has(document)) return deleting.get(document);
    const task = Promise.resolve().then(() => document.delete(options));
    deleting.set(document, task);
    try { await task; }
    finally { deleting.delete(document); }
  }
  async function deleteMaintenance(effect, runId, reason) {
    const data = effect?.flags?.[moduleId]?.regionMaintenance;
    if (!data?.maintenance || data.runId !== runId || resolve(effect.uuid) !== effect
      || effect.canUserModify?.(game.user, "delete") === false) return;
    await deleteOnce(effect, { dioCombatHudLifecycleEnded: reason });
  }
  async function cleanup(document, data, reason, initiating = false) {
    if (!initiating && (!enabled() || !owner(resolve(data.actorUuid)))) return;
    const current = resolve(document.uuid);
    if (!current) { forget(document); return; }
    if (current !== document) return;
    const saved = read(current);
    if (saved?.runId !== data.runId || saved.effectUuid !== data.effectUuid || saved.actorUuid !== data.actorUuid) return;
    const dependency = current.flags?.dnd5e?.dependentOn;
    if (dependency && dependency !== data.effectUuid) return;
    if (current.canUserModify?.(game.user, "delete") === false) return;
    await deleteOnce(current, { dioCombatHudAreaCleanup: true, reason });
    forget(document);
  }
  function due(effect, event, context) {
    if (effect.disabled || effect.duration?.expired) return true;
    const duration = effect.updateDuration?.() ?? effect.duration;
    if (!duration || !withinBoundary(duration.units)) return false;
    const remaining = duration.remaining == null ? NaN : Number(duration.remaining);
    // An event-only effect can have no numeric duration.
    const timeReached = duration.value == null || (Number.isFinite(remaining) && remaining <= 0);
    if (!timeReached) return false;
    if (!duration.expiry) return duration.value != null;
    return typeof effect.isExpiryEvent === "function" && effect.isExpiryEvent(event, context);
  }
  async function verify(uuid, checks) {
    if (!enabled()) return;
    const entries = byEffect.get(uuid);
    if (!entries?.size) return;
    const records = [...entries].map(key => documents.get(key)).filter(Boolean);
    if (!records.some(r => owner(resolve(r.actorUuid)))) return;
    const effect = resolve(uuid);
    if (effect && live(effect) && !checks.some(c => due(effect, c.event, c.context))) return;
    // Core/DAE had a full event-loop turn to act. Remove only linked residual
    // areas; never override a third-party effect's expiry/delete policy.
    for (const data of records) {
      // A stale flag must not bind an existing effect of another Actor.
      if (effect && effect.parent?.uuid !== data.actorUuid) continue;
      try { await cleanup(data.document, data, "lifecycle-backstop"); }
      catch (error) { report(error); }
    }
    // Only our own synthetic controller is disposable regardless of global policy.
    const runId = effect?.flags?.[moduleId]?.regionMaintenance?.runId;
    if (enabled() && runId && records.some(r => r.runId === runId && r.actorUuid === effect.parent?.uuid
      && owner(resolve(r.actorUuid))) && !byEffect.has(uuid)) {
      await deleteMaintenance(effect, runId, "expiry");
    }
  }
  function enqueue(uuid, event, context = {}) {
    if (!enabled() || !byEffect.has(uuid)) return;
    const checks = pendingChecks.get(uuid) ?? [];
    checks.push({ event, context });
    pendingChecks.set(uuid, checks);
    scheduleChecks();
  }
  function scheduleChecks() {
    if (checking || checkTimer != null || !pendingChecks.size) return;
    checkTimer = setTimeout(async () => {
      checkTimer = null;
      checking = true;
      const batch = [...pendingChecks]; pendingChecks.clear();
      try {
        for (const [id, events] of batch) { try { await verify(id, events); } catch (error) { report(error); } }
      } finally {
        checking = false;
        scheduleChecks();
      }
    }, 50);
  }
  function onEffect(effect) { enqueue(effect?.uuid, "updateActiveEffect"); }
  function onTime(event, context = {}) {
    if (!enabled()) return;
    // This is only the small set of controllers with active linked areas.
    // No Actor, Item, token or scene traversal on a time tick.
    for (const uuid of byEffect.keys()) enqueue(uuid, event, context);
  }
  function restore() {
    documents.clear(); byEffect.clear(); pendingChecks.clear();
    if (!enabled()) return;
    for (const scene of contents(game.scenes)) {
      for (const doc of [...contents(scene.regions), ...contents(scene.templates)]) register(doc);
    }
    onTime("ready");
  }
  return { begin, postUse, settled, abort, onEffect, onTime, register, forget, restore };
}
