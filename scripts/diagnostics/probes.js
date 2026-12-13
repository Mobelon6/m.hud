export function createProbeService(host) {
  const queryName = "dio-combat-hud.diagnosticProbe";
  const validId = id => typeof id === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id);
  const segment = id => typeof id === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(id);
  const game = () => host.game;
  const isGM = () => game()?.user?.isGM === true;
  const activeGM = () => isGM() && game().users?.activeGM?.id === game().user.id;
  const picker = () => host.foundry?.applications?.apps?.FilePicker;
  const fresh = () => {
    const id = host.crypto?.randomUUID?.();
    if (!validId(id)) throw Error("Secure random UUID unavailable");
    return id;
  };
  const directory = id => {
    if (!validId(id) || !segment(game()?.world?.id)) throw Error("Invalid probe scope");
    return "worlds/" + game().world.id + "/dio-diagnostics-probe-" + id;
  };
  const filename = "marker.json";
  const sample = id => JSON.stringify({ type: "dio-diagnostics-synthetic", marker: id });
  let running = false, pending = null, lastFile = null;
  function canRun() {
    if (!activeGM()) throw Error("Only the active GM may run probes");
    if (running) throw Error("Another probe is running");
  }
  function player(id) {
    const user = game()?.users?.get?.(id);
    if (!user?.active || user.isGM !== false || typeof user.query !== "function") throw Error("Select an active non-GM user");
    return user;
  }
  async function checkFile(id) {
    const target = directory(id);
    let listed = null, direct = "unavailable";
    try {
      const result = await picker().browse("data", target, { extensions: [".json"] });
      if (Array.isArray(result?.files)) listed = result.files.some(p => p === target + "/" + filename);
    } catch { /* Denied or unavailable; not proof of privacy. */ }
    try {
      const route = host.foundry?.utils?.getRoute;
      if (typeof route !== "function") return { listed, direct };
      const url = new host.URL(route(target + "/" + filename), host.location.href);
      if (url.origin !== host.location.origin || !/^https?:$/.test(url.protocol)) return { listed, direct };
      const controller = new host.AbortController();
      const timer = host.setTimeout(() => controller.abort(), 5000);
      try {
        const response = await host.fetch(url.href, { credentials: "same-origin", cache: "no-store", redirect: "error", signal: controller.signal });
        if (response.status === 401 || response.status === 403) direct = "denied";
        else if (response.status === 404) direct = "not-found";
        else if (response.ok && response.body?.getReader) {
          const reader = response.body.getReader(), decoder = new host.TextDecoder();
          let body = "", size = 0;
          try {
            for (;;) {
              const { done, value } = await reader.read();
              if (done) { body += decoder.decode(); break; }
              size += value.byteLength;
              if (size > 4096) { direct = "unexpected"; break; }
              body += decoder.decode(value, { stream: true });
            }
            if (size <= 4096) direct = body === sample(id) ? "marker-readable" : "unexpected";
          } finally { await reader.cancel().catch(() => {}); }
        } else direct = "unexpected";
      } finally { host.clearTimeout(timer); }
    } catch { /* Network failure remains unavailable, never "denied". */ }
    return { listed, direct };
  }
  async function handle(data, context) {
    // Sender must be supplied separately by Foundry. If absent, fail closed.
    // No core data, settings writes, arbitrary paths or game commands here.
    const sender = context?.user;
    if (!segment(sender?.id) || !data || typeof data !== "object" || Array.isArray(data) ||
        Object.keys(data).length !== 2 || !Object.hasOwn(data, "kind") || !Object.hasOwn(data, "id") || !validId(data.id)) return { status: "rejected" };
    if (data.kind === "push") {
      if (!activeGM() || !pending || sender.id !== pending.player || data.id !== pending.id || pending.received) return { status: "rejected" };
      pending.received = true;
      return { status: "received", id: data.id };
    }
    const currentGM = game()?.users?.activeGM;
    if (isGM() || !sender.isGM || sender.id !== currentGM?.id) return { status: "rejected" };
    if (data.kind === "roundtrip") {
      const result = await currentGM.query(queryName, { kind: "push", id: data.id }, { timeout: 5000 });
      return { status: result?.status === "received" && result.id === data.id ? "roundtrip" : "unconfirmed", id: data.id };
    }
    if (data.kind === "read") return { status: "read", id: data.id, ...(await checkFile(data.id)) };
    return { status: "rejected" };
  }
  async function network(playerId) {
    canRun();
    const user = player(playerId), id = fresh();
    running = true;
    pending = { id, player: user.id, received: false };
    try {
      const reply = await user.query(queryName, { kind: "roundtrip", id }, { timeout: 10000 });
      return { marker: id, returned: reply?.status === "roundtrip" && reply.id === id,
        receivedFromSelectedUser: pending.received && activeGM(), privacy: "not-verified" };
    } finally { pending = null; running = false; }
  }
  async function createFile() {
    canRun();
    const id = fresh(), target = directory(id);
    running = true;
    try {
      if (!picker()?.createDirectory || !picker()?.upload) throw Error("FilePicker API unavailable");
      await picker().createDirectory("data", target);
      if (!activeGM()) throw Error("Active GM changed");
      const file = new host.File([sample(id)], filename, { type: "application/json" });
      const response = await picker().upload("data", target, file, {}, { notify: false });
      lastFile = id;
      return { marker: id, target, uploadPath: response?.path === target + "/" + filename ? response.path : null,
        ...(await checkFile(id)), durable: "not-verified", cleanup: "manual-server-filesystem" };
    } finally { running = false; }
  }
  async function checkAsPlayer(playerId, id = lastFile) {
    canRun();
    const user = player(playerId);
    if (!validId(id)) throw Error("Enter a synthetic marker UUID");
    running = true;
    try {
      const local = await checkFile(id);
      if (!activeGM()) throw Error("Active GM changed");
      const reply = await user.query(queryName, { kind: "read", id }, { timeout: 10000 });
      const valid = reply?.status === "read" && reply.id === id && [true, false, null].includes(reply.listed) &&
        ["marker-readable", "denied", "not-found", "unavailable", "unexpected"].includes(reply.direct);
      return { marker: id, target: directory(id), gm: local, player: valid ? { listed: reply.listed, direct: reply.direct } : null,
        disclosure: valid && (reply.listed === true || reply.direct === "marker-readable") ? "observed" : "not-proven-private" };
    } finally { running = false; }
  }
  return Object.freeze({ handle, network, createFile, checkAsPlayer, queryName });
}
