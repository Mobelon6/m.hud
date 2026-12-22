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
    if (!p.split("/").every(x => x && x !== "." && x !== ".." && /^[\p{L}\p{N}_. -]+$/u.test(x))) return null;
    return p;
  };
  const path = () => {
    const world = game()?.world?.id;
    if (!segment(world)) throw Error("Invalid world");
    const root = normalize(game().settings.get(MODULE, KEY) ?? "");
    if (root === null) throw Error("Invalid diagnostic directory");
    return root || "modules/" + MODULE + "/reports";
  };
  const fresh = () => host.crypto?.randomUUID?.() ?? Date.now() + "-" + Math.random().toString(36).slice(2);
  const queryName = QUERY;
  let queue, scope, storageKey, timer = null, inFlight = null, serial = Promise.resolve(), writes = 0;
  let started = false, disposed = false, dirty = true, lastSignature = "", lastPath = null, lastStatus = "idle", storageStatus = "memory";
  let saved = 0, rejectedWrites = 0, reportSession = null, previousReport = null;
  const disposers = [];
  const status = () => ({ root: isGM() ? game()?.settings?.get(MODULE,KEY) ?? "" : "", target: isGM() && segment(game()?.world?.id) ? path() : null, lastPath, status: lastStatus, persistence: storageStatus, saved,
    rejectedWrites, queue: queue?.state() ?? null });
  function sanitized(snapshot) {
    // Core already filters common secrets, URLs and personal paths. Do not send
    // scene identities or document references to a publicly readable directory.
    const copy = JSON.parse(JSON.stringify(snapshot));
    const strip = row => {
      delete row.sceneId; delete row.lastSceneId;
      const clean = text => text.replace(/\b(JournalEntryPage|JournalEntry|RollTable)\.[\w-]+/g,"$1.[id]")
        .replace(/gm-screen-[\w-]+-cell-(\d+)/g,"gm-screen-cell-$1");
      if (row.error) {
        row.error.message = clean(row.error.message);
        row.error.stack = clean(row.error.stack);
      }
      if (row.location) row.location = clean(row.location);
      if (row.consoleText) row.consoleText = clean(row.consoleText);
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
  // One readable filename per GM tab session; reload in the same tab reuses it.
  function session() {
    if (reportSession) return reportSession;
    const world = game().world.id, user = game().user.id;
    const key = MODULE + ".reportSession." + world + "." + user;
    try {
      const reload = host.performance?.getEntriesByType?.("navigation")?.[0]?.type === "reload";
      const prior = reload ? JSON.parse(host.sessionStorage?.getItem(key) ?? "null") : null;
      if (prior && segment(prior.id) && typeof prior.startedAt === "string" &&
          Number.isFinite(Date.parse(prior.startedAt)) && new Date(prior.startedAt).toISOString() === prior.startedAt) reportSession = prior;
    } catch { /* Session storage may be unavailable. */ }
    if (!reportSession) {
      let now=Date.now();
      try {
        const last=JSON.parse(host.sessionStorage?.getItem(key)??"null");
        if (Number.isFinite(Date.parse(last?.startedAt))) now=Math.max(now,Date.parse(last.startedAt)+1);
      } catch {}
      reportSession = {id:fresh(),startedAt:new Date(now).toISOString()};
      try { host.sessionStorage?.setItem(key,JSON.stringify(reportSession)); } catch {}
    }
    return reportSession;
  }
  function fileName() {
    return "dio-report-" + game().world.id + "_" + session().startedAt.replace("T","_").replace(/[:.]/g,"-").replace("Z","") + ".json";
  }
  const clientKey = (userId,sessionId,clientId) => JSON.stringify([userId,sessionId,clientId]);
  function merge(clients, scope, snapshot, fromServer) {
    const key=clientKey(scope.userId,snapshot.sessionId,snapshot.clientId);
    let client=clients.get(key);
    if (!client) {
      client={scope,sessionId:snapshot.sessionId,clientId:snapshot.clientId,server:fromServer,local:!fromServer,
        environment:snapshot.environment,stats:{},errors:new Map(),events:new Map(),performance:new Map()};
      clients.set(key,client);
    }
    client.server ||= fromServer; client.local ||= !fromServer;
    if (client.environment.partial || !snapshot.environment.partial) client.environment=snapshot.environment;
    for (const [k,v] of Object.entries(snapshot.stats)) if (typeof v==="number"&&Number.isFinite(v)) client.stats[k]=Math.max(client.stats[k]??0,v);
    for (const r of snapshot.errors) {
      const old=client.errors.get(r.recordId);
      if (!old || r.count>old.count || (r.count===old.count && r.lastObservedAt>=old.lastObservedAt)) client.errors.set(r.recordId,{...r,userId:scope.userId});
    }
    for (const event of snapshot.events) client.events.set(event.sequence,event);
    for (const metric of snapshot.performance) if ((client.performance.get(metric.name)?.count??0)<=metric.count) client.performance.set(metric.name,metric);
  }
  const reportsOf = clients => [...clients.values()].map(c=>({...c,errors:[...c.errors.values()],
    events:[...c.events.values()].sort((a,b)=>a.sequence-b.sequence),performance:[...c.performance.values()]}));
  function sessionDocument(clients, meta, updatedAt) {
    const reports=reportsOf(clients);
    const provenance=c=>({userId:c.scope.userId,sessionId:c.sessionId,clientId:c.clientId});
    return {
      manifest:{schemaVersion:2,kind:"dio-session-report",worldId:game().world.id,sessionId:meta.id,
        startedAt:meta.startedAt,updatedAt,durationMs:Math.max(0,Date.parse(updatedAt)-Date.parse(meta.startedAt)),
        completeHistory:false,clients:reports.map(c=>({...provenance(c),stats:c.stats})),
        unavailableClients:Array.from(game().users??[]).filter(u=>u.active&&!reports.some(c=>c.scope.userId===u.id)).map(u=>u.id)},
      environment:reports.map(c=>({...provenance(c),environment:c.environment})),
      errors:reports.flatMap(c=>c.errors),
      events:reports.map(c=>({...provenance(c),events:c.events})),
      performance:reports.map(c=>({...provenance(c),performance:c.performance}))
    };
  }
  function decodeSession(raw, clients, expected = null) {
    const doc=JSON.parse(raw), m=doc?.manifest;
    if (m?.schemaVersion!==2 || m.kind!=="dio-session-report" || m.worldId!==game().world.id ||
        !segment(m.sessionId) || (expected && (m.sessionId!==expected.id || m.startedAt!==expected.startedAt)) ||
        !Array.isArray(m.clients) || !["environment","errors","events","performance"].every(k=>Array.isArray(doc[k]))) throw Error("Invalid session report");
    const groups = key => new Map(doc[key].map(c=>[clientKey(c.userId,c.sessionId,c.clientId),c[key]]));
    const env=groups("environment"), events=groups("events"), perf=groups("performance"), errors=new Map();
    for (const error of doc.errors) {
      const key=clientKey(error.userId,error.sessionId,error.clientId);
      if (!errors.has(key)) errors.set(key,[]);
      errors.get(key).push(error);
    }
    for (const c of m.clients) {
      const key=clientKey(c.userId,c.sessionId,c.clientId);
      if (![c.userId,c.sessionId,c.clientId].every(segment) || !env.get(key) || !Array.isArray(events.get(key)) ||
          !Array.isArray(perf.get(key)) || !c.stats || typeof c.stats!=="object") throw Error("Invalid client in session report");
      merge(clients,{worldId:m.worldId,userId:c.userId},{sessionId:c.sessionId,clientId:c.clientId,
        environment:env.get(key),stats:c.stats,errors:errors.get(key)??[],events:events.get(key),performance:perf.get(key)},true);
    }
    return m;
  }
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
          if (bytes > 64 * 1024 * 1024) throw Error("Report exceeds read limit");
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
    const target = path(), name = fileName(), full = target + "/" + name;
    try {
      await ensureDirectory(target);
      if (!activeGM()) return {status:"unavailable"};
      const old=await readText(full), clients=new Map(), meta=session();
      const prior=old===null?null:decodeSession(old,clients,meta);
      if (previousReport && previousReport.target!==target) decodeSession(previousReport.raw,clients,meta);
      merge(clients,batch.scope,batch.snapshot,true);
      // A repeated cumulative snapshot is a no-op, not another file/count.
      const unchanged=prior && JSON.stringify(sessionDocument(clients,meta,prior.updatedAt))===old;
      if (!unchanged) {
        const next=JSON.stringify(sessionDocument(clients,meta,new Date().toISOString()));
        if (next.length*3>64*1024*1024) throw Error("Session report exceeds write limit");
        if (!activeGM() || path()!==target) return {status:"unavailable"};
        const result=await picker().upload("data",target,new host.File([next],name,{type:"application/json"}),{}, {notify:false});
        if (result?.path!==full || await readText(full)!==next) throw Error("Unconfirmed report write");
        previousReport={target,raw:next};
        saved++;
      } else previousReport={target,raw:old};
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
    ensured=null; lastPath=null; lastSignature=""; mark();
  }
  async function collect({refreshPeers = false} = {}) {
    if (!isGM()) throw Error("GM only");
    const target=path();
    const clients=new Map(), unavailable=[], failures=[];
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
      let file;
      if (activeGM()) file=target+"/"+fileName();
      else {
        const listing=await picker().browse("data",target,{extensions:[".json"]});
        const prefix=target+"/dio-report-"+game().world.id+"_";
        file=(listing?.files??[]).filter(f=>typeof f==="string"&&f.startsWith(prefix)&&/^\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}-\d{3}\.json$/.test(f.slice(prefix.length))).sort().at(-1);
      }
      if (file) {
        const raw=await readText(file);
        if (raw!==null) decodeSession(raw,clients,activeGM()?session():null);
      }
    } catch { failures.push(target); }
    const local=diagnostics.snapshot();
    if (local && scope) merge(clients,scope,local,false);
    const reports=reportsOf(clients);
    const covered=new Set(reports.map(b=>b.scope.userId));
    for (const u of game().users ?? []) if (u.active && !covered.has(u.id) && !unavailable.includes(u.id)) unavailable.push(u.id);
    return {target,reports,errors:reports.flatMap(c=>c.errors),unavailable,failures};
  }
  function start() {
    if (started || disposed) return;
    started=true; registerQuery(); prepare();
    if (activeGM()) session();
    disposers.push(diagnostics.subscribeErrors(mark));
    if (diagnostics.subscribeConsole) disposers.push(diagnostics.subscribeConsole(mark));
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
    game().settings.register(MODULE,KEY,{name:"DIOHUD.Diagnostics.Local.Directory",scope:"world",config:false,type:String,default:"",onChange:()=>{ensured=null;lastSignature="";mark();}});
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
