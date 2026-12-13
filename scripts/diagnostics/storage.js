import { createDeliveryProtocol } from "./delivery.js";

export function createDiagnosticStorage(host, diagnostics, protocol = createDeliveryProtocol()) {
  const MODULE = "dio-combat-hud", KEY = "diagnosticsDirectory", QUERY = MODULE + ".diagnosticReport";
  const game = () => host.game;
  const segment = v => typeof v === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(v);
  const isGM = () => game()?.user?.isGM === true;
  const activeGM = () => isGM() && game().users?.activeGM?.id === game().user.id;
  const picker = () => host.foundry?.applications?.apps?.FilePicker;
  const normalize = value => {
    if (typeof value !== "string" || value.length > 300) return null;
    const p = value.trim().replace(/\/+$/, "");
    if (!p) return "";
    if (!p.split("/").every(x => x && x !== "." && x !== ".." && /^[\p{L}\p{N}_. -]+$/u.test(x)) ||
        p.split("/")[0].toLowerCase() === "modules") return null;
    return p;
  };
  const path = () => {
    const world = game()?.world?.id;
    if (!segment(world)) throw Error("Invalid world");
    const root = normalize(game().settings.get(MODULE, KEY) ?? "");
    if (root === null) throw Error("Invalid diagnostic directory");
    return (root || "worlds/" + world) + "/dio-diagnostics-" + world;
  };
  const fresh = () => host.crypto?.randomUUID?.() ?? Date.now() + "-" + Math.random().toString(36).slice(2);
  const queryName = QUERY;
  let queue, scope, storageKey, timer = null, inFlight = null, serial = Promise.resolve(), writes = 0;
  let started = false, disposed = false, dirty = true, lastSignature = "", lastPath = null, lastStatus = "idle", storageStatus = "memory";
  let saved = 0, rejectedWrites = 0;
  const disposers = [];
  const status = () => ({ root: isGM() ? game()?.settings?.get(MODULE,KEY) ?? "" : "", target: isGM() && segment(game()?.world?.id) ? path() : null, lastPath, status: lastStatus, persistence: storageStatus, saved,
    rejectedWrites, queue: queue?.state() ?? null });
  function sanitized(snapshot) {
    // Core already filters common secrets, URLs and personal paths. Do not send
    // scene identities or document references to a publicly readable directory.
    const copy = JSON.parse(JSON.stringify(snapshot));
    const strip = row => {
      delete row.sceneId; delete row.lastSceneId;
      for (const ctx of [row.context, row.lastContext]) if (ctx) for (const key of Object.keys(ctx)) if (key.endsWith("Uuid")) delete ctx[key];
    };
    strip(copy.identity);
    for (const row of [...copy.errors, ...copy.events]) strip(row);
    return copy;
  }
  function persist() {
    try {
      if (!host.sessionStorage) return;
      if (queue.state().pending) host.sessionStorage.setItem(storageKey, queue.exportState());
      else host.sessionStorage.removeItem(storageKey);
      storageStatus = "session";
    } catch { storageStatus = "memory"; }
  }
  function prepare() {
    if (queue) return true;
    const worldId = game()?.world?.id, userId = game()?.user?.id;
    if (!segment(worldId) || !segment(userId)) return false;
    scope = { worldId, userId };
    storageKey = MODULE + ".diagnosticQueue." + worldId + "." + userId;
    queue = protocol.createQueue({ scope, queueId: fresh(), maxBatches: 16, maxBytes: 2 * 1024 * 1024 });
    try {
      const previous = host.sessionStorage?.getItem(storageKey);
      if (previous && !queue.restoreState(previous)) storageStatus = "invalid-reserve";
      else if (host.sessionStorage) storageStatus = "session";
    } catch { storageStatus = "memory"; }
    return true;
  }
  function mark() { dirty = true; schedule(10000); }
  function schedule(ms) {
    if (!started || disposed || timer !== null) return;
    timer = host.setTimeout(() => {
      timer = null;
      void flush().catch(() => { lastStatus = "failed"; });
    }, ms);
  }
  function fileName(batch) { return "dio-report-" + batch.batchId + ".json"; }
  async function readText(target) {
    const route = host.foundry?.utils?.getRoute;
    if (typeof route !== "function") throw Error("Missing file route API");
    const url = new host.URL(route(target), host.location.href);
    if (url.origin !== host.location.origin || !/^https?:$/.test(url.protocol)) throw Error("Invalid file URL");
    const controller = new host.AbortController(), deadline = host.setTimeout(() => controller.abort(), 10000);
    try {
      const response = await host.fetch(url.href, { credentials: "same-origin", cache: "no-store", redirect: "error", signal: controller.signal });
      if (response.status === 404) return null;
      if (!response.ok || !response.body?.getReader) throw Error("File read failed");
      const reader = response.body.getReader(), decoder = new host.TextDecoder();
      let bytes = 0, raw = "";
      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) return raw + decoder.decode();
          bytes += value.byteLength;
          if (bytes > 4 * 1024 * 1024) throw Error("Report exceeds read limit");
          raw += decoder.decode(value, {stream:true});
        }
      } finally { await reader.cancel().catch(() => {}); }
    } finally { host.clearTimeout(deadline); }
  }
  let ensured = null;
  async function ensureDirectory(target) {
    if (ensured === target) return;
    const fp = picker();
    if (!fp) throw Error("FilePicker unavailable");
    try {
      const listing = await fp.browse("data", target, {extensions:[".json"]});
      if (listing?.target !== undefined && listing.target !== target) throw Error("Directory missing");
    }
    catch {
      try { await fp.createDirectory("data", target); }
      catch { /* Another GM/tab may have created it. Verify below. */ }
      const listing = await fp.browse("data", target, {extensions:[".json"]});
      if (listing?.target !== undefined && listing.target !== target) throw Error("Directory unavailable");
    }
    ensured = target;
  }
  async function store(raw, batch) {
    if (!activeGM()) return {status:"unavailable"};
    const target = path(), name = fileName(batch), full = target + "/" + name;
    try {
      await ensureDirectory(target);
      if (!activeGM()) return {status:"unavailable"};
      const old = await readText(full);
      if (old !== null && old !== raw) { lastStatus="write-failed"; rejectedWrites++; return {status:"conflict"}; }
      if (old === null) {
        if (!activeGM()) return {status:"unavailable"};
        const result = await picker().upload("data", target, new host.File([raw], name, {type:"application/json"}), {}, {notify:false});
        // FilePicker confirmed this exact path in the live synthetic probe.
        if (result?.path !== full || await readText(full) !== raw) throw Error("Unconfirmed report write");
        saved++;
      }
      lastPath = full; lastStatus = "stored";
      return { status:"ack", ack:{schemaVersion:1,batchId:batch.batchId,scope:batch.scope,status:"stored"} };
    } catch {
      ensured = null; lastStatus = "write-failed"; rejectedWrites++;
      return {status:"unconfirmed"};
    }
  }
  async function receive(raw, sender) {
    if (!activeGM() || !segment(sender?.id)) return {status:"rejected"};
    const batch = protocol.parse(raw);
    if (!batch || batch.scope.userId !== sender.id || batch.scope.worldId !== game()?.world?.id) return {status:"rejected"};
    if (writes >= 16) return {status:"busy"};
    writes++;
    const task = serial.then(() => store(raw,batch));
    serial = task.catch(() => {});
    try { return await task; } finally { writes--; }
  }
  async function handle(data, context) {
    if (!data || typeof data !== "object" || !segment(context?.user?.id)) return {status:"rejected"};
    if (data.kind === "report" && Object.keys(data).length === 2) return receive(data.raw, context.user);
    if (data.kind === "flush" && Object.keys(data).length === 1 && context.user.isGM &&
        context.user.id === game()?.users?.activeGM?.id) {
      dirty = true;
      await flush();
      return {status:lastStatus,pending:queue?.state().pending ?? 0};
    }
    return {status:"rejected"};
  }
  function registerQuery() {
    const queries = host.CONFIG?.queries;
    if (!queries) return false;
    if (!Object.hasOwn(queries, QUERY)) queries[QUERY] = handle;
    return queries[QUERY] === handle;
  }
  async function run() {
    if (!prepare()) return;
    if (dirty) {
      dirty = false;
      const snapshot = diagnostics.snapshot();
      if (snapshot) {
        const signature = JSON.stringify([snapshot.stats.observations,snapshot.events.at(-1)?.sequence,
          snapshot.performance.map(p=>[p.name,p.count]),snapshot.extended,snapshot.environment.partial]);
        if (signature !== lastSignature) {
          if (queue.enqueue(sanitized(snapshot))) { lastSignature = signature; persist(); }
          else { dirty = true; lastStatus = "queue-full"; }
        }
      }
    }
    const gm = game()?.users?.activeGM;
    if (!gm || (!activeGM() && typeof gm.query !== "function")) { lastStatus = "waiting-gm"; return; }
    if (!queue.state().pending) return;
    const channel = {verified:true, async send(raw) {
      const reply = activeGM() ? await receive(raw, game().user) : await gm.query(QUERY,{kind:"report",raw},{timeout:30000});
      return {verified:true,ack:reply?.ack};
    }};
    // Drain queued batches serially on reconnect, stop immediately on failure.
    for (let i=0;i<16 && queue.state().pending;i++) {
      const result = await queue.flushOne(channel);
      lastStatus = result.status;
      persist();
      if (result.status !== "acknowledged") break;
    }
    if (queue.state().pending || dirty) schedule(Math.max(10000, (queue.state().retryAt || 0)-Date.now()));
  }
  function flush() {
    if (inFlight) return inFlight;
    if (disposed || !started) return Promise.resolve();
    if (timer !== null) { host.clearTimeout(timer); timer = null; }
    inFlight = run().finally(()=>{inFlight=null;});
    return inFlight;
  }
  async function saveDirectory(value) {
    if (!isGM()) throw Error("GM only");
    const root = normalize(value);
    if (root === null) throw Error("Invalid diagnostics directory");
    if (root) {
      const listing = await picker().browse("data",root);
      if (listing?.target !== undefined && listing.target !== root) throw Error("Directory unavailable");
    }
    await game().settings.set(MODULE,KEY,root);
    ensured=null; lastPath=null; mark();
  }
  async function collect({refreshPeers = false} = {}) {
    if (!isGM()) throw Error("GM only");
    const target=path();
    const clients=new Map(), unavailable=[], failures=[];
    function merge(scope, snapshot, fromServer) {
      const key=JSON.stringify([scope.userId,snapshot.sessionId,snapshot.clientId]);
      let client=clients.get(key);
      if (!client) {
        client={scope,sessionId:snapshot.sessionId,clientId:snapshot.clientId,server:fromServer,local:!fromServer,
          environment:snapshot.environment,stats:{},errors:new Map(),events:new Map(),performance:new Map()};
        clients.set(key,client);
      }
      client.server ||= fromServer; client.local ||= !fromServer;
      if (client.environment.partial || !snapshot.environment.partial) client.environment=snapshot.environment;
      for (const [k,v] of Object.entries(snapshot.stats)) client.stats[k]=Math.max(client.stats[k]??0,v);
      for (const r of snapshot.errors) {
        const old=client.errors.get(r.recordId);
        if (!old || r.count>old.count || (r.count===old.count && r.lastObservedAt>=old.lastObservedAt)) client.errors.set(r.recordId,{...r,userId:scope.userId});
      }
      for (const event of snapshot.events) client.events.set(event.sequence,event);
      for (const metric of snapshot.performance) if ((client.performance.get(metric.name)?.count??0)<=metric.count) client.performance.set(metric.name,metric);
    }
    if (refreshPeers && activeGM()) {
      // Only an explicit GM export asks peers to flush. Ordinary capture
      // remains batched and never opens an interface.
      dirty=true;
      try { await flush(); } catch { unavailable.push(game().user.id); }
      if (queue?.state().pending && !unavailable.includes(game().user.id)) unavailable.push(game().user.id);
      const peers = Array.from(game().users ?? []).filter(u=>u.active && u.id!==game().user.id);
      // Bound the explicit request duration; missing or slow clients are listed.
      await Promise.all(peers.map(async peer => {
        try {
          const reply=await peer.query(QUERY,{kind:"flush"},{timeout:35000});
          if (!reply || reply.pending || !["acknowledged","empty","idle","stored"].includes(reply.status)) unavailable.push(peer.id);
        } catch { unavailable.push(peer.id); }
      }));
    }
    try {
      if (activeGM()) await ensureDirectory(target);
      const listing=await picker().browse("data",target,{extensions:[".json"]});
      for (const file of listing?.files ?? []) {
        if (typeof file !== "string" || !file.startsWith(target+"/") || !/^dio-report-[A-Za-z0-9_-]{1,128}\.[1-9][0-9]{0,15}\.json$/.test(file.slice(target.length+1))) continue;
        if (!isGM()) throw Error("GM only");
        try {
          const raw=await readText(file), batch=protocol.parse(raw);
          if (!batch || batch.scope.worldId!==game().world.id || fileName(batch)!==file.slice(target.length+1)) throw Error("Invalid report");
          merge(batch.scope,batch.snapshot,true);
        } catch { failures.push(file); }
      }
    } catch { failures.push(target); }
    const local=diagnostics.snapshot();
    // Merge cumulative snapshots without multiplying counts; keep provenance.
    if (local && scope) merge(scope,local,false);
    const reports=[...clients.values()].map(c=>({...c,errors:[...c.errors.values()],
      events:[...c.events.values()].sort((a,b)=>a.sequence-b.sequence),performance:[...c.performance.values()]}));
    const covered=new Set(reports.map(b=>b.scope.userId));
    for (const u of game().users ?? []) if (u.active && !covered.has(u.id) && !unavailable.includes(u.id)) unavailable.push(u.id);
    return {target,reports,errors:reports.flatMap(c=>c.errors),unavailable,failures};
  }
  function start() {
    if (started || disposed) return;
    started=true; registerQuery(); prepare();
    disposers.push(diagnostics.subscribeErrors(mark));
    for (const event of ["canvasReady","createCombat","deleteCombat"]) {
      const id=host.Hooks.on(event,mark); disposers.push(()=>host.Hooks.off?.(event,id));
    }
    const combat=host.Hooks.on("updateCombat",(_combat,changes)=>{
      if(changes && ("round" in changes || "turn" in changes || "started" in changes)) mark();
    });
    disposers.push(()=>host.Hooks.off?.("updateCombat",combat));
    const id=host.Hooks.on("userConnected",()=>{queue?.retryAfterReconnect();mark();});
    disposers.push(()=>host.Hooks.off?.("userConnected",id));
    schedule(10000);
  }
  function register() {
    game().settings.register(MODULE,KEY,{name:"DIOHUD.Diagnostics.Local.Directory",scope:"world",config:false,type:String,default:"",onChange:()=>{ensured=null;mark();}});
    registerQuery();
    host.Hooks.once("ready",start);
    if (game().ready) start();
  }
  function dispose() {
    disposed=true;
    if(timer!==null)host.clearTimeout(timer);
    for(const fn of disposers)fn();
    if(host.CONFIG?.queries?.[QUERY]===handle)delete host.CONFIG.queries[QUERY];
  }
  return Object.freeze({register,start,handle,flush,mark,collect,status,saveDirectory,dispose,queryName});
}
