import { createDiagnosticsCore } from "./core.js";

const MODULE_ID = "dio-combat-hud";
const MODE_KEY = "diagnosticsExtended";
const installations = new WeakMap();
const read = (object, key) => {
  try { return object?.[key]; } catch { return undefined; }
};

// Internal API. No global, network, storage or UI is exposed here.
export function installDiagnostics(host = globalThis, createCore = createDiagnosticsCore) {
  if (installations.has(host)) return installations.get(host);
  const freshId = () => host.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const core = createCore({ sessionId: freshId(), clientId: freshId() });
  const consoleObject = host.console;
  let consoleDetails = false;
  const originalWarn = consoleObject?.warn;
  const disposers = [];
  const errorListeners = new Set();
  const consoleListeners = new Set();
  let notificationPending = false;
  let active = true, busy = false, warned = false, initialized = false, ready = false, registered = false, extended = false;

  // Contain only failures in diagnostics; never catch or replace game errors.
  function guard(operation) {
    if (!active || busy) return undefined;
    busy = true;
    try { return operation(); }
    catch {
      if (!warned) {
        warned = true;
        try { originalWarn?.call(consoleObject, `${MODULE_ID} | Diagnostics adapter failed; collection may be incomplete.`); } catch { /* No recursive reporting. */ }
      }
      return undefined;
    } finally { busy = false; }
  }
  function refreshIdentity(sceneId = host.canvas?.scene?.id ?? null) {
    const game = host.game;
    core.setIdentity({ userId: game?.user?.id ?? null, role: game?.user?.role ?? null,
      worldId: game?.world?.id ?? null, sceneId });
  }
  function refreshEnvironment(partial) {
    const game = host.game;
    const packages = [];
    let examined = 0;
    for (const mod of game?.modules?.values?.() ?? []) {
      if (++examined > 4096) { partial = true; break; }
      if (mod?.active) packages.push({ id: mod.id, version: mod.version });
    }
    core.setEnvironment({ partial, moduleVersion: game?.modules?.get?.(MODULE_ID)?.version,
      foundryVersion: game?.version ?? game?.release?.version,
      systemId: game?.system?.id, systemVersion: game?.system?.version, packages });
  }
  function applyMode(value) {
    const userId = host.game?.user?.id;
    const mode = read(value, "mode");
    const ids = read(value, "userIds");
    extended = mode === "all" || (mode === "selected" && typeof userId === "string" &&
      Array.isArray(ids) && ids.includes(userId));
    consoleDetails = extended && read(value, "consoleDetails") === true;
    core.setExtended(extended);
  }
  function refreshMode() {
    if (registered) applyMode(host.game.settings.get(MODULE_ID, MODE_KEY));
  }
  function initialize() {
    if (initialized) return;
    initialized = true;
    guard(() => refreshIdentity());
    guard(() => refreshEnvironment(true));
    guard(() => core.recordEvent("foundry.init"));
    guard(() => {
      host.game.settings.register(MODULE_ID, MODE_KEY, {
        name: "DIOHUD.Diagnostics.Extended.Name", hint: "DIOHUD.Diagnostics.Extended.Hint",
        scope: "world", config: false, type: Object,
        default: { mode: "off", userIds: [] }, onChange: value => guard(() => applyMode(value))
      });
      registered = true;
      refreshMode();
    });
  }
  function onReady() {
    if (ready) return;
    ready = true;
    // These are separate boundaries: failure of setting registration must not
    // prevent the later environment snapshot or the global error listeners.
    if (!initialized) initialize();
    guard(() => refreshIdentity());
    guard(refreshMode);
    guard(() => {
      const start = extended ? host.performance?.now?.() : undefined;
      refreshEnvironment(false);
      if (Number.isFinite(start)) core.measure("diagnostics.environment", host.performance.now() - start);
    });
    guard(() => core.recordEvent("foundry.ready"));
  }
  function hook(name, callback) {
    guard(() => {
      const hooks = host.Hooks;
      if (typeof hooks?.on !== "function") return;
      const fn = (...args) => { if (active) callback(...args); };
      const id = hooks.on(name, fn);
      disposers.push(() => hooks.off?.(name, id ?? fn));
    });
  }
  function listen(name, callback) {
    guard(() => {
      const target = host.window ?? host;
      if (typeof target.addEventListener !== "function") return;
      target.addEventListener(name, callback);
      disposers.push(() => target.removeEventListener?.(name, callback));
    });
  }
  function capture(value, metadata) {
    const id = guard(() => core.capture(value, metadata));
    if (id && errorListeners.size && !notificationPending) {
      notificationPending = true;
      // Do not render or clone a snapshot inside an error hook.
      Promise.resolve().then(() => {
        notificationPending = false;
        if (!active) return;
        for (const listener of errorListeners) {
          try { listener(); } catch { /* UI failures must not recurse into collection. */ }
        }
      });
    }
    return id;
  }
  // Keep the original error for cross-channel deduplication. Never enumerate
  // logged objects, read DOM contents or call user-supplied formatters.
  function consoleEntry(level, args) {
    const serious = level === "error" || level === "warn";
    let message = "", error, uuid, cell;
    const documentId = /\b(?:JournalEntry\.[\w-]+(?:\.JournalEntryPage\.[\w-]+)?|RollTable\.[\w-]+)\b/;
    for (let i=0; i<Math.min(args.length,8); i++) {
      const arg = args[i];
      if (typeof arg === "string") {
        const part = arg.slice(0,2048);
        if (!message && !/^\s*(?:color|background|font-weight)\s*:/i.test(part)) message = part;
        uuid ??= part.match(documentId)?.[0];
      } else if (arg && typeof arg === "object") {
        const field = key => Object.getOwnPropertyDescriptor(arg,key)?.value;
        const nested = field("error") ?? field("err");
        if (nested && typeof read(nested,"message") === "string") error ??= nested;
        if (!error && (arg instanceof Error || typeof field("message") === "string" || typeof field("stack") === "string")) error = arg;
        const link = field("relevantUuid") ?? field("documentUuid");
        if (typeof link === "string") uuid ??= link.slice(0,256).match(documentId)?.[0];
        const id = field("cellId");
        if (typeof id === "string" && /^#?gm-screen-[\w-]{1,90}-cell-\d{1,6}$/.test(id)) cell = id.replace(/^#/,"");
      }
    }
    const meta = {origin:"console",operation:"console."+level,context:{documentUuid:uuid}};
    if (cell) meta.location = cell;
    if (level === "warn") meta.severity = "warning";
    if (!serious && !error) {
      if (message && core.recordEvent(meta.operation, {...meta, extendedOnly:true, consoleText:message})) {
        for (const listener of consoleListeners) listener();
      }
      return;
    }
    if (error) {
      if (message) meta.consolePrefix = message;
      return {value:error,meta};
    }
    // A warning logged as text has no native Error stack. Retain the caller.
    const trace = new Error();
    const stack = typeof trace.stack === "string" ? trace.stack.split("\n").slice(1)
      .filter(line=>!line.includes("diagnostics/client.js") && !/\b(consoleEntry|wrappedConsole|guard)\b/.test(line)).join("\n") : "";
    return {value:{name:"Console",message:message || meta.operation,stack},meta};
  }
  for (const level of ["error","warn","log","info","debug"]) guard(() => {
    const original = consoleObject?.[level];
    if (typeof original !== "function") return;
    function wrappedConsole(...args) {
      try { return Reflect.apply(original, this, args); }
      finally {
        if (active && !busy && (level === "error" || level === "warn" || consoleDetails)) {
          const entry = guard(()=>consoleEntry(level,args));
          if (entry) capture(entry.value,entry.meta);
        }
      }
    }
    consoleObject[level] = wrappedConsole;
    disposers.push(()=>{ if (consoleObject[level] === wrappedConsole) consoleObject[level] = original; });
  });
  listen("error", event => capture(read(event, "error") ?? read(event, "message") ?? "Browser error (details unavailable)",
    { origin: "browser", path: read(event, "filename") }));
  listen("unhandledrejection", event => capture(read(event, "reason"), { origin: "rejection" }));
  hook("error", (location, error) => capture(error, { origin: "foundry", location, path: location }));
  hook("init", initialize);
  hook("ready", onReady);
  hook("canvasReady", () => guard(() => { refreshIdentity(); core.recordEvent("canvas.ready"); }));
  hook("canvasTearDown", () => guard(() => { core.recordEvent("canvas.teardown"); refreshIdentity(null); }));
  hook("updateUser", (user, changes) => guard(() => {
    if (user?.id !== host.game?.user?.id || !changes || !("role" in changes)) return;
    refreshIdentity();
    refreshMode();
  }));
  hook("userConnected", (_user, connected) => guard(() => {
    if (typeof connected === "boolean") core.recordEvent(connected ? "user.connected" : "user.disconnected");
  }));
  hook("createCombat", () => guard(() => core.recordEvent("combat.created")));
  hook("deleteCombat", () => guard(() => core.recordEvent("combat.deleted")));
  hook("updateCombat", (_combat, changes) => guard(() => {
    if (changes && ("round" in changes || "turn" in changes || "started" in changes)) core.recordEvent("combat.turn");
  }));
  guard(() => core.recordEvent("diagnostics.bootstrap"));
  const api = Object.freeze({
    capture,
    recordEvent: (name, metadata) => guard(() => core.recordEvent(name, metadata)),
    measure: (name, durationMs) => guard(() => core.measure(name, durationMs)),
    snapshot: () => guard(() => core.snapshot()),
    subscribeConsole(listener) {
      if (!active || typeof listener !== "function") return () => {};
      consoleListeners.add(listener);
      return () => consoleListeners.delete(listener);
    },
    subscribeErrors(listener) {
      if (!active || typeof listener !== "function") return () => {};
      errorListeners.add(listener);
      return () => errorListeners.delete(listener);
    },
    dispose() {
      if (!active) return;
      active = false;
      errorListeners.clear();
      consoleListeners.clear();
      for (const dispose of disposers.reverse()) {
        try { dispose(); } catch { /* Other modules may own the current wrapper. */ }
      }
      installations.delete(host);
    }
  });
  installations.set(host, api);
  if (host.game?.ready === true) onReady();
  return api;
}
