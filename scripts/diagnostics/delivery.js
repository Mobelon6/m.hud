export function createDeliveryProtocol() {
  const maxWireBytes = 4 * 1024 * 1024;
  const bytes = s => s.length * 3; // conservative UTF-8 upper bound
  const segment = v => typeof v === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(v);
  const technical = v => typeof v === "string" && /^[A-Za-z0-9_.:-]{1,128}$/.test(v);
  const text = n => v => typeof v === "string" && v.length <= n;
  const count = v => Number.isSafeInteger(v) && v >= 0;
  const positive = v => count(v) && v > 0;
  const number = v => typeof v === "number" && Number.isFinite(v) && v >= 0;
  const bool = v => typeof v === "boolean";
  const oneOf = (...values) => v => values.includes(v);
  const array = (max, test) => v => Array.isArray(v) && v.length <= max && v.every(test);
  const optional = test => v => v === null || test(v);
  const iso = v => typeof v === "string" && v.length <= 27 && Number.isFinite(Date.parse(v)) && new Date(v).toISOString() === v;
  const object = (v, required, extra = {}) => {
    if (!v || typeof v !== "object" || Array.isArray(v)) return false;
    return Object.entries(required).every(([k, f]) => Object.prototype.hasOwnProperty.call(v, k) && f(v[k])) &&
      Object.keys(v).every(k => Object.prototype.hasOwnProperty.call(required, k) ||
        (Object.prototype.hasOwnProperty.call(extra, k) && extra[k](v[k])));
  };
  const idFields = { userId: technical, worldId: technical, sceneId: technical, role: v => count(v) && v <= 4 };
  const opFields = { operation: technical, subsystem: technical, stage: technical, correlationId: technical, location: technical };
  const uuid = v => typeof v === "string" && v.length <= 256 && /^(?:Actor|Scene|Item|ActiveEffect|ChatMessage|Combat|JournalEntry|RollTable|Compendium)\.[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*$/.test(v);
  const context = v => object(v, {}, {
    count: number, targetCount: number, itemCount: number, durationMs: number, attempt: number,
    retryable: bool, partial: bool, success: bool, status: oneOf("started", "pending", "completed", "failed", "cancelled", "denied", "skipped"),
    actorUuid: uuid, tokenUuid: uuid, itemUuid: uuid, effectUuid: uuid, activityUuid: uuid, documentUuid: uuid
  });
  const origin = oneOf("foundry", "browser", "rejection", "console", "explicit");
  const source = v => typeof v === "string" && /^(?:core|unknown|(?:module|system):[A-Za-z0-9_.-]{1,128})$/.test(v);
  const error = v => object(v, { name: technical, message: text(1024), stack: text(4096) });
  const validRecord = v => object(v, {
    schemaVersion: oneOf(1), recordId: text(400), sessionId: segment, clientId: segment, environmentPartial: bool,
    origin, source, sourceConfidence: oneOf("stack", "path", "explicit", "unknown"), severity: oneOf("error", "warning"),
    observedAt: iso, firstObservedAt: iso, lastObservedAt: iso, count: positive, firstEventSequence: count,
    lastEventSequence: count, error, context
  }, { ...idFields, ...opFields, path: text(1024), lastContext: context, lastOrigin: origin, lastSceneId: optional(technical) });
  const validEvent = v => object(v, { sequence: positive, observedAt: iso, event: technical, context }, { ...idFields, ...opFields, consoleText: text(512) });
  const environment = v => object(v, { partial: bool, packages: array(1024, p => object(p, { id: technical, version: technical })), omittedPackages: count },
    { moduleVersion: technical, buildId: technical, foundryVersion: technical, systemId: technical, systemVersion: technical });
  const stats = v => object(v, Object.fromEntries(["observations", "occurrences", "duplicateObservations", "evictedGroups", "evictedOccurrences",
    "droppedErrors", "evictedEvents", "droppedEvents", "droppedMetrics"].map(k => [k, count])));
  const limits = v => object(v, Object.fromEntries(["groups", "errorBytes", "events", "eventBytes", "metrics", "dedupMs", "recentObjects"].map(k => [k, positive])));
  const validSnapshot = v => object(v, { schemaVersion: oneOf(1), sessionId: segment, clientId: segment,
    identity: x => object(x, {}, idFields), environment, extended: bool,
    errors: array(4096, validRecord), events: array(5000, validEvent),
    performance: array(512, x => object(x, { name: technical, count: positive, totalMs: number, minMs: number, maxMs: number })),
    stats, limits, buffered: x => object(x, { errorBytes: count, eventBytes: count }) });
  const validScope = v => object(v, { worldId: segment, userId: segment });
  const sameScope = (a, b) => a?.worldId === b?.worldId && a?.userId === b?.userId;
  const validBatchId = v => typeof v === "string" && /^[A-Za-z0-9_-]{1,128}\.[1-9][0-9]{0,15}$/.test(v);
  const matchingIdentity = (v, scope) => (v.worldId === undefined || v.worldId === scope.worldId) && (v.userId === undefined || v.userId === scope.userId);
  function parse(raw) {
    if (typeof raw !== "string" || bytes(raw) > maxWireBytes) return null;
    let v;
    try { v = JSON.parse(raw); } catch { return null; }
    if (!object(v, { schemaVersion: oneOf(1), batchId: validBatchId, scope: validScope, snapshot: validSnapshot })) return null;
    const s = v.snapshot, prefix = s.sessionId + ":" + s.clientId + ":";
    if (!matchingIdentity(s.identity, v.scope)) return null;
    const recordIds = new Set(), sequences = new Set();
    for (const r of s.errors) {
      if (r.sessionId !== s.sessionId || r.clientId !== s.clientId || !r.recordId.startsWith(prefix) ||
          !/^[1-9][0-9]{0,15}$/.test(r.recordId.slice(prefix.length)) || recordIds.has(r.recordId) ||
          !matchingIdentity(r, v.scope) || r.lastEventSequence < r.firstEventSequence) return null;
      recordIds.add(r.recordId);
    }
    for (const e of s.events) {
      if (!matchingIdentity(e, v.scope) || sequences.has(e.sequence)) return null;
      sequences.add(e.sequence);
    }
    return v;
  }
  function encode(scope, batchId, snapshot) {
    let raw;
    try { raw = JSON.stringify({ schemaVersion: 1, batchId, scope, snapshot }); } catch { return null; }
    return parse(raw) ? raw : null;
  }
  function createQueue({ scope, queueId, maxBatches = 16, maxBytes = 8 * 1024 * 1024, now = Date.now }) {
    if (!validScope(scope) || !segment(queueId) || !positive(maxBatches) || maxBatches > 128 ||
        !positive(maxBytes) || maxBytes > 32 * 1024 * 1024) throw new TypeError("Invalid diagnostics queue configuration");
    scope = { ...scope };
    let entries = [], size = 0, sequence = 0, busy = false, retryAt = 0, failures = 0;
    let counters = { rejected: 0, acknowledged: 0, failedAttempts: 0 };
    const state = () => ({ pending: entries.length, bytes: size, retryAt, failures, busy, ...counters });
    function enqueue(snapshot) {
      if (sequence >= Number.MAX_SAFE_INTEGER) { counters.rejected++; return null; }
      const batchId = queueId + "." + (sequence + 1);
      const raw = encode(scope, batchId, snapshot);
      // Preserve already queued packets, including in-flight data. Overflow
      // rejects the new snapshot and is counted, never evicts older reports.
      if (!raw || entries.length >= maxBatches || size + bytes(raw) > maxBytes) { counters.rejected++; return null; }
      sequence++;
      entries.push({ batchId, raw });
      size += bytes(raw);
      return batchId;
    }
    function exportState() {
      return JSON.stringify({ schemaVersion: 1, scope, queueId, sequence, counters, packets: entries.map(e => e.raw) });
    }
    // Only a previously verified private, same-user local storage adapter may
    // use this. No localStorage/IndexedDB access or persistence is implicit.
    function restoreState(raw) {
      if (busy || entries.length || sequence || counters.rejected || counters.acknowledged || counters.failedAttempts ||
          typeof raw !== "string" || bytes(raw) > maxBytes * 3 + 16384) return false;
      let v;
      try { v = JSON.parse(raw); } catch { return false; }
      if (!object(v, { schemaVersion: oneOf(1), scope: validScope, queueId: segment, sequence: count,
        counters: x => object(x, { rejected: count, acknowledged: count, failedAttempts: count }),
        packets: array(maxBatches, x => typeof x === "string") }) || !sameScope(v.scope, scope)) return false;
      const restored = [], ids = new Set();
      let total = 0, maxOwnSequence = 0;
      for (const packet of v.packets) {
        const batch = parse(packet);
        if (!batch || !sameScope(batch.scope, scope) || ids.has(batch.batchId)) return false;
        total += bytes(packet);
        if (total > maxBytes) return false;
        ids.add(batch.batchId); restored.push({ batchId: batch.batchId, raw: packet });
        if (batch.batchId.startsWith(queueId + ".")) maxOwnSequence = Math.max(maxOwnSequence, Number(batch.batchId.slice(queueId.length + 1)));
      }
      if (v.queueId === queueId && v.sequence < maxOwnSequence) return false;
      entries = restored; size = total; counters = { ...v.counters };
      sequence = Math.max(maxOwnSequence, v.queueId === queueId ? v.sequence : 0);
      return true;
    }
    function retryAfterReconnect() { retryAt = 0; failures = 0; }
    async function flushOne(channel) {
      // 'verified' is trusted adapter state, NEVER an incoming packet flag.
      // No actual adapter is enabled by this protocol.
      if (!channel || channel.verified !== true || typeof channel.send !== "function") return { status: "unavailable" };
      if (busy) return { status: "busy" };
      if (!entries.length) return { status: "empty" };
      if (now() < retryAt) return { status: "backoff", retryAt };
      busy = true;
      const entry = entries[0];
      try {
        const reply = await channel.send(entry.raw);
        const ack = reply?.ack;
        if (reply?.verified !== true || !object(ack, { schemaVersion: oneOf(1), batchId: validBatchId, scope: validScope, status: oneOf("stored") }) ||
            !sameScope(ack.scope, scope) || ack.batchId !== entry.batchId) throw new Error("Unconfirmed durable write");
        entries.shift(); size -= bytes(entry.raw); counters.acknowledged++; retryAfterReconnect();
        return { status: "acknowledged", batchId: entry.batchId };
      } catch {
        counters.failedAttempts++;
        failures = Math.min(failures + 1, 16);
        retryAt = now() + Math.min(60000, 1000 * 2 ** (failures - 1));
        return { status: "retry", retryAt };
      } finally { busy = false; }
    }
    return Object.freeze({ enqueue, state, exportState, restoreState, flushOne, retryAfterReconnect });
  }
  function createReceiver({ getAuthority, writeOnce }) {
    // writeOnce is a backend contract: atomic insert-if-absent, identical-body
    // replay detection, rejection of conflicts, and authority/lease validation
    // at commit time. A successful upload alone does NOT meet this contract.
    return async function receive(raw, trusted) {
      if (trusted?.verified !== true || !segment(trusted.userId) || !segment(trusted.worldId)) return { status: "rejected" };
      const batch = parse(raw);
      if (!batch || !sameScope(batch.scope, trusted)) return { status: "rejected" };
      try {
        const lease = getAuthority();
        if (!lease) return { status: "unavailable" };
        const key = [batch.scope.worldId, batch.scope.userId, batch.snapshot.sessionId, batch.snapshot.clientId, batch.batchId + ".json"].join("/");
        const saved = await writeOnce({ key, body: raw, lease });
        if ((saved?.status !== "stored" && saved?.status !== "identical") || saved.key !== key) return { status: "unconfirmed" };
        return { status: "ack", ack: { schemaVersion: 1, batchId: batch.batchId, scope: batch.scope, status: "stored" } };
      } catch { return { status: "unconfirmed" }; }
    };
  }
  // Cumulative D1 snapshots are not deltas. Select max count per stable
  // record identity within the authenticated world/user partition.
  function mergeErrors(batches) {
    const records = new Map();
    for (const raw of batches) {
      const b = parse(raw);
      if (!b) continue;
      for (const r of b.snapshot.errors) {
        const key = JSON.stringify([b.scope.worldId, b.scope.userId, r.recordId]);
        const old = records.get(key);
        if (!old || r.count > old.record.count || (r.count === old.record.count && r.lastObservedAt > old.record.lastObservedAt))
          records.set(key, { scope: b.scope, record: r });
      }
    }
    return [...records.values()];
  }
  return Object.freeze({ encode, parse, createQueue, createReceiver, mergeErrors });
}
