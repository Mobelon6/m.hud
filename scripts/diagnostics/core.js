export function createDiagnosticsCore(options = {}) {
  // No Foundry, DOM, timers or transport. Only the adapter supplies context.
  const read = (object, key) => {
    try { return object?.[key]; } catch { return undefined; }
  };
  const identifier = value => typeof value === "string" && /^[A-Za-z0-9_.:-]{1,128}$/.test(value) ? value : null;
  const sessionId = identifier(read(options, "sessionId")), clientId = identifier(read(options, "clientId"));
  if (!sessionId || !clientId || sessionId.includes(":") || clientId.includes(":")) throw new TypeError("Invalid diagnostics session/client identity");
  const limit = (key, fallback, maximum) => {
    const n = read(options, key);
    return Number.isSafeInteger(n) && n > 0 ? Math.min(n, maximum) : fallback;
  };
  const limits = Object.freeze({ groups: limit("maxGroups", 256, 4096), errorBytes: limit("maxErrorBytes", 1048576, 8388608),
    events: limit("maxEvents", 500, 5000), eventBytes: limit("maxEventBytes", 262144, 2097152),
    metrics: limit("maxMetrics", 128, 512), dedupMs: limit("dedupMs", 100, 1000), recentObjects: 256 });
  const clock = read(options, "now");
  const now = typeof clock === "function" ? clock : Date.now;
  const origins = new Set(["foundry", "browser", "rejection", "console", "explicit"]);
  const groups = new Map(), activeRecordIds = new Set(), events = new Map(), metrics = new Map(), objectIds = new WeakMap(), recentObjects = new Map();
  let objectSequence = 0, recordSequence = 0, eventSequence = 0, errorBytes = 0, eventBytes = 0, extended = false;
  let identity = {}, environment = { partial: true, packages: [], omittedPackages: 0 };
  const stats = { observations: 0, occurrences: 0, duplicateObservations: 0, evictedGroups: 0, evictedOccurrences: 0,
    droppedErrors: 0, evictedEvents: 0, droppedEvents: 0, droppedMetrics: 0 };
  const time = () => {
    let n;
    try { n = now(); } catch { /* The injected clock is optional. */ }
    return Number.isFinite(n) && Math.abs(n) <= 8640000000000000 ? n : Date.now();
  };
  const iso = n => new Date(n).toISOString();
  // Conservative UTF-8 upper bound for JSON; not an estimate of JS heap.
  const bytes = value => JSON.stringify(value).length * 3;
  const clone = value => JSON.parse(JSON.stringify(value));
  function codePath(value) {
    if (typeof value !== "string") return null;
    const path = value.slice(0, 16384).split(/[?#]/, 1)[0];
    const match = path.match(/(?:^|\/)((?:(?:modules|systems)\/[A-Za-z0-9_.-]+\/|scripts\/)[A-Za-z0-9_./@-]+\.(?:m?js|cjs|ts)(?::\d+(?::\d+)?)?)(?=[)\s]|$)/i);
    // Do not mistake a local user's absolute path containing a modules folder
    // for a Foundry URL. Only accept relative, rooted or HTTP(S)/WS code paths.
    if (!match || match[1].length > 1024 || match[1].includes("..")) return null;
    const prefix = path.slice(0, match.index);
    if (prefix && !/^(?:https?|wss?):\/\/[^\s]+$/i.test(prefix)) return null;
    return match[1];
  }
  function scrub(value, maximum = 1024) {
    if (typeof value !== "string") return "";
    let s = value.slice(0, 16384);
    if (/<\/?(?:html|body|div|span|section|p|script|iframe|img|svg|a|button|input|form|style|table|li|ul|ol)\b[^>]*>|<[a-z][a-z0-9-]*\s+[^>]*>/i.test(s)) return "[html omitted]";
    s = s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
      .replace(/\b(?:https?|wss?|file):\/\/[^\s<>"']+/gi, url => codePath(url) ?? "[url omitted]")
      .replace(/(^|[\s("'=])\/((?:modules|systems|scripts)\/[^\s<>"')]+)/g, (_match, prefix, path) => prefix + (codePath(path) ?? "[path omitted]"))
      .replace(/\b(?:Bearer|Basic)\s+[^\s,;]+/gi, "[credential omitted]")
      .replace(/\b(?:cookie|set-cookie|authorization|proxy-authorization)\s*["']?\s*[:=]\s*[^\r\n]*/gi, "[header omitted]")
      .replace(/(["']?\b(?:password|passwd|secret|api[_-]?key|access[_-]?token|refresh[_-]?token|auth[_-]?token|session[_-]?token|token|sessionId|credential)\b["']?\s*[:=]\s*)[^\r\n]*/gi, "$1[redacted]")
      .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, "[credential omitted]")
      .replace(/(?:[A-Za-z]:[\\/]|\\\\)[^\r\n]*/g, "[path omitted]")
      .replace(/(^|[\s("'=])\/(?!\/)(?:[^\s<>"'`)]+\/)+[^\r\n]*/g, "$1[path omitted]")
      .replace(/((?:modules|systems|scripts)\/[A-Za-z0-9_./@-]+\.(?:m?js|cjs|ts))[?#][^\s<>"')]+/gi, "$1")
      .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[email omitted]");
    return s.slice(0, maximum);
  }
  function normalizeError(value) {
    const type = typeof value;
    if (value === null || (type !== "object" && type !== "function")) {
      const message = type === "string" ? scrub(value) : value === null || ["undefined", "number", "boolean"].includes(type) ? String(value) : "[non-text rejection]";
      return { name: "NonError", message, stack: "" };
    }
    const name = read(value, "name"), message = read(value, "message"), stack = read(value, "stack");
    return { name: identifier(name) ?? "Error", message: typeof message === "string" ? scrub(message) : "[non-text error]",
      stack: typeof stack === "string" ? scrub(stack.slice(0, 16384).split(/\r?\n/).filter(line =>
        /^\s*at\s+/.test(line) || /^[^@\r\n]*@(?:(?:https?|wss?|file):\/\/|\/?(?:modules|systems|scripts)\/)/i.test(line)).slice(0, 16).join("\n"), 4096) : "" };
  }
  function pathSource(path) {
    const match = path.match(/(?:^|[\s(@])(?:\/)?(modules|systems)\/([A-Za-z0-9_.-]{1,128})\/[A-Za-z0-9_./@-]+\.(?:m?js|cjs|ts)(?=[:)\s]|$)/);
    if (match) return (match[1] === "modules" ? "module:" : "system:") + match[2];
    return /(?:^|[\s(@])(?:\/)?scripts\/[A-Za-z0-9_./@-]+\.(?:m?js|cjs|ts)(?=[:)\s]|$)/.test(path) ? "core" : null;
  }
  function classify(error, metadata) {
    for (const line of error.stack.split("\n")) {
      const source = pathSource(line);
      if (source) return { source, sourceConfidence: "stack" };
    }
    const source = pathSource(codePath(read(metadata, "path")) ?? "");
    if (source) return { source, sourceConfidence: "path" };
    const explicit = read(metadata, "source");
    return typeof explicit === "string" && /^(?:core|(?:module|system):[A-Za-z0-9_.-]{1,128})$/.test(explicit)
      ? { source: explicit, sourceConfidence: "explicit" } : { source: "unknown", sourceConfidence: "unknown" };
  }
  function fields(input, keys) {
    const result = {};
    for (const key of keys) {
      const value = identifier(read(input, key));
      if (value !== null) result[key] = value;
    }
    return result;
  }
  function context(input) {
    const result = {};
    for (const key of ["count", "targetCount", "itemCount", "durationMs", "attempt"]) {
      const n = read(input, key);
      if (typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 1e12) result[key] = n;
    }
    for (const key of ["retryable", "partial", "success"]) {
      const value = read(input, key);
      if (typeof value === "boolean") result[key] = value;
    }
    const status = read(input, "status");
    if (["started", "pending", "completed", "failed", "cancelled", "denied", "skipped"].includes(status)) result.status = status;
    // Adapters must check relevance and visibility before supplying UUIDs.
    for (const key of ["actorUuid", "tokenUuid", "itemUuid", "effectUuid", "activityUuid", "documentUuid"]) {
      const value = read(input, key);
      if (typeof value === "string" && value.length <= 256 && /^(?:Actor|Scene|Item|ActiveEffect|ChatMessage|Combat|JournalEntry|RollTable|Compendium)\.[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*$/.test(value)) result[key] = value;
    }
    return result;
  }
  function setIdentity(input = {}) {
    identity = { ...identity, ...fields(input, ["userId", "worldId", "sceneId"]) };
    for (const key of ["userId", "worldId", "sceneId"]) if (read(input, key) === null) delete identity[key];
    const role = read(input, "role");
    if (Number.isInteger(role) && role >= 0 && role <= 4) identity.role = role;
    else if (role === null) delete identity.role;
  }
  function setEnvironment(input = {}) {
    const packages = [], seen = new Set(), inputPackages = read(input, "packages");
    let omittedPackages = 0, packageBytes = 0, isArray = false;
    try { isArray = Array.isArray(inputPackages); } catch { /* Revoked proxy. */ }
    if (isArray) {
      const length = read(inputPackages, "length"), count = Number.isSafeInteger(length) && length >= 0 ? length : 0;
      const examined = Math.min(count, 4096);
      omittedPackages += count - examined;
      for (let i = 0; i < examined; i++) {
        const entry = read(inputPackages, i), id = identifier(read(entry, "id")), version = identifier(read(entry, "version"));
        if (!id || !version || seen.has(id)) { omittedPackages++; continue; }
        const item = { id, version }, size = bytes(item);
        if (packages.length >= 1024 || packageBytes + size > 131072) { omittedPackages++; continue; }
        seen.add(id); packages.push(item); packageBytes += size;
      }
    }
    packages.sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    const versions = fields(input, ["moduleVersion", "buildId", "foundryVersion", "systemId", "systemVersion"]);
    environment = { partial: read(input, "partial") !== false || omittedPackages > 0 || !isArray ||
      ["moduleVersion", "foundryVersion", "systemId", "systemVersion"].some(key => !versions[key]),
      ...versions, packages, omittedPackages };
  }
  const operationFields = input => fields(input, ["operation", "subsystem", "stage", "correlationId", "location"]);
  function recordEvent(name, metadata = {}) {
    if (!identifier(name) || (read(metadata, "extendedOnly") === true && !extended)) return false;
    const record = { sequence: ++eventSequence, observedAt: iso(time()), event: name, ...identity,
      ...operationFields(metadata), context: context(read(metadata, "context")) };
    if (extended && /^console\.(log|info|debug)$/.test(name) && typeof metadata.consoleText === "string")
      record.consoleText = scrub(metadata.consoleText,512);
    const size = bytes(record);
    if (size > limits.eventBytes) { stats.droppedEvents++; return false; }
    while (events.size >= limits.events || eventBytes + size > limits.eventBytes) {
      const key = events.keys().next().value, old = events.get(key);
      events.delete(key); eventBytes -= old.size; stats.evictedEvents++;
    }
    events.set(record.sequence, { record, size }); eventBytes += size;
    return true;
  }
  function capture(value, metadata = {}) {
    if (read(metadata, "expected") === true) return null;
    const t = time(), channel = read(metadata, "origin"), origin = origins.has(channel) ? channel : "explicit";
    stats.observations++;
    let objectId = null;
    if (value !== null && (typeof value === "object" || typeof value === "function")) {
      if (!objectIds.has(value)) objectIds.set(value, ++objectSequence);
      objectId = objectIds.get(value);
    }
    // Match object identity across channels even when hook metadata differs.
    // The bounded recent map never retains the original Error object.
    const isDuplicate = last => last && t >= last.time && t - last.time <= limits.dedupMs && !last.origins.includes(origin);
    const recent = objectId === null ? null : recentObjects.get(objectId);
    if (isDuplicate(recent) && activeRecordIds.has(recent.recordId)) {
      recent.origins.push(origin); stats.duplicateObservations++; return recent.recordId;
    }
    const error = normalizeError(value), attribution = classify(error, metadata), ops = operationFields(metadata);
    if (origin === "console") {
      const prefix = scrub(read(metadata,"consolePrefix"),256);
      const uuid = context(read(metadata,"context")).documentUuid;
      if (prefix && prefix !== error.message) error.message = (prefix+" | "+error.message).slice(0,1024);
      if (uuid && !error.message.includes(uuid)) error.message = (uuid+" | "+error.message).slice(0,1024);
    }
    const path = codePath(read(metadata, "path"));
    if (path) ops.path = path;
    const severity = read(metadata, "severity") === "warning" ? "warning" : "error";
    const key = JSON.stringify([identity.worldId, identity.userId, attribution.source, severity, error.name, error.message,
      error.stack.split("\n").slice(0, 3), ops.subsystem, ops.operation, ops.stage, ops.location, ops.path]);
    let entry = groups.get(key);
    // Do not collapse distinct Error objects. Primitive observations lack
    // identity; only exact group + different channel within the window match.
    if (objectId === null && isDuplicate(entry?.primitive)) {
      entry.primitive.origins.push(origin); stats.duplicateObservations++; return entry.record.recordId;
    }
    stats.occurrences++;
    const ctx = context(read(metadata, "context"));
    if (entry) {
      groups.delete(key); errorBytes -= entry.size;
      entry.record.count++;
      entry.record.lastObservedAt = iso(t); entry.record.lastEventSequence = eventSequence;
      entry.record.lastContext = ctx; entry.record.lastOrigin = origin; entry.record.lastSceneId = identity.sceneId ?? null;
    } else {
      const record = { schemaVersion: 1, recordId: sessionId + ":" + clientId + ":" + (++recordSequence),
        sessionId, clientId, ...identity, environmentPartial: environment.partial, origin, ...attribution, severity, ...ops,
        observedAt: iso(t), firstObservedAt: iso(t), lastObservedAt: iso(t), count: 1, firstEventSequence: eventSequence,
        lastEventSequence: eventSequence, error, context: ctx };
      entry = { record, primitive: null, size: 0 };
    }
    entry.primitive = objectId === null ? { time: t, origins: [origin] } : null;
    entry.size = bytes(entry.record) + key.length * 3 + 256;
    if (entry.size > limits.errorBytes) { activeRecordIds.delete(entry.record.recordId); stats.droppedErrors += entry.record.count; return null; }
    while (groups.size >= limits.groups || errorBytes + entry.size > limits.errorBytes) {
      let oldest;
      for (const [candidate, group] of groups) {
        if (group.record.severity === "warning") { oldest = candidate; break; }
      }
      if (oldest === undefined && severity === "warning") {
        activeRecordIds.delete(entry.record.recordId);
        stats.droppedErrors += entry.record.count;
        return null;
      }
      oldest ??= groups.keys().next().value;
      const removed = groups.get(oldest);
      groups.delete(oldest); activeRecordIds.delete(removed.record.recordId); errorBytes -= removed.size; stats.evictedGroups++; stats.evictedOccurrences += removed.record.count;
    }
    groups.set(key, entry); activeRecordIds.add(entry.record.recordId); errorBytes += entry.size;
    if (objectId !== null) {
      recentObjects.delete(objectId);
      if (recentObjects.size >= limits.recentObjects) recentObjects.delete(recentObjects.keys().next().value);
      // No references to original objects, group payloads or large group keys.
      recentObjects.set(objectId, { recordId: entry.record.recordId, time: t, origins: [origin] });
    }
    return entry.record.recordId;
  }
  function setExtended(value) { extended = value === true; }
  function measure(name, durationMs) {
    if (!extended || !identifier(name) || !Number.isFinite(durationMs) || durationMs < 0 || durationMs > 1e9) return false;
    let item = metrics.get(name);
    if (!item) {
      if (metrics.size >= limits.metrics) { stats.droppedMetrics++; return false; }
      item = { name, count: 0, totalMs: 0, minMs: durationMs, maxMs: durationMs }; metrics.set(name, item);
    }
    item.count++; item.totalMs += durationMs;
    item.minMs = Math.min(item.minMs, durationMs); item.maxMs = Math.max(item.maxMs, durationMs);
    return true;
  }
  function snapshot() {
    return clone({ schemaVersion: 1, sessionId, clientId, identity, environment, extended,
      errors: Array.from(groups.values(), e => e.record), events: Array.from(events.values(), e => e.record),
      performance: Array.from(metrics.values()), stats, limits, buffered: { errorBytes, eventBytes } });
  }
  setIdentity(read(options, "identity"));
  return Object.freeze({ capture, recordEvent, setIdentity, setEnvironment, setExtended, measure, snapshot });
}
