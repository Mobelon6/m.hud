export function createLocalReportTools() {
  const valid = value => value && value.schemaVersion === 1 && Array.isArray(value.errors) && Array.isArray(value.events) &&
    Array.isArray(value.performance) && typeof value.sessionId === "string" && typeof value.clientId === "string";
  function createReview() {
    const seen = new Map();
    function rows(snapshot) {
      if (!valid(snapshot)) return [];
      const live = new Set(snapshot.errors.map(r => r.recordId));
      for (const id of seen.keys()) if (!live.has(id)) seen.delete(id);
      return snapshot.errors.map(record => ({ record, unread: (seen.get(record.recordId) ?? 0) < record.count }))
        .sort((a,b) => Number(b.unread) - Number(a.unread) || b.record.lastObservedAt.localeCompare(a.record.lastObservedAt));
    }
    function acknowledge(snapshot, id, observedCount) {
      if (!valid(snapshot)) return false;
      const row = snapshot.errors.find(r => r.recordId === id);
      if (!row || !Number.isSafeInteger(observedCount) || observedCount < 1 || observedCount > row.count) return false;
      seen.set(id, Math.max(seen.get(id) ?? 0, observedCount));
      return true;
    }
    return Object.freeze({ rows, acknowledge });
  }
  function reportFiles(snapshot, exportedAt = new Date().toISOString()) {
    if (!valid(snapshot)) throw Error("Diagnostic snapshot unavailable");
    const { errors, events, performance, environment, ...meta } = snapshot;
    const stringify = value => JSON.stringify(value, null, 2) + "\n";
    return {
      "manifest.json": stringify({ schemaVersion: 1, exportedAt, coverage: "local-client-only",
        serverReportsIncluded: false, otherClientsIncluded: false, persistence: "volatile-memory",
        completeHistory: false, notes: ["Remote clients and earlier page sessions are not included.",
          "Bounded buffers may have evicted data; inspect stats.", "Review error text before sharing outside the world."], ...meta }),
      "environment.json": stringify(environment),
      "errors.json": stringify(errors),
      "events.json": stringify(events),
      "performance.json": stringify(performance)
    };
  }
  function combinedReportFiles(local, collected, exportedAt = new Date().toISOString()) {
    if (!valid(local) || !Array.isArray(collected?.reports)) throw Error("Combined report unavailable");
    const clients=collected.reports, stringify=value=>JSON.stringify(value,null,2)+"\n";
    const provenance=c=>({userId:c.scope.userId,worldId:c.scope.worldId,sessionId:c.sessionId,clientId:c.clientId,server:c.server,local:c.local});
    const group=(c,key)=>({...provenance(c),[key]:c[key]});
    return {
      "manifest.json": stringify({schemaVersion:1,exportedAt,coverage:"world-server-and-local",target:collected.target,
        serverReportsIncluded:clients.some(c=>c.server),otherClientsIncluded:clients.some(c=>c.scope.userId!==local.identity?.userId||c.clientId!==local.clientId),
        completeHistory:false,unavailableClients:collected.unavailable,failedFiles:collected.failures,
        clients:clients.map(c=>({...provenance(c),stats:c.stats})),
        notes:["Includes readable reports in the current configured directory and this GM's current buffer.",
          "Cumulative counts are merged, not summed. Buffers may have evicted data. Review before sharing."]}),
      "environment.json": stringify(clients.map(c=>group(c,"environment"))),
      "errors.json": stringify(clients.flatMap(c=>c.errors)),
      "events.json": stringify(clients.map(c=>group(c,"events"))),
      "performance.json": stringify(clients.map(c=>group(c,"performance")))
    };
  }
  // ZIP32 STORE. Fixed ASCII filenames, UTF-8 content, no external library.
  function zip(files, encode) {
    const entries = Object.entries(files);
    if (!entries.length || entries.length > 32) throw Error("Invalid ZIP entries");
    const parts = [], central = [];
    let offset = 0, centralSize = 0;
    const crc = data => {
      let n = 0xffffffff;
      for (const b of data) {
        n ^= b;
        for (let k=0;k<8;k++) n = (n >>> 1) ^ ((n & 1) ? 0xedb88320 : 0);
      }
      return (n ^ 0xffffffff) >>> 0;
    };
    function header(size) {
      const buf = new Uint8Array(size), v = new DataView(buf.buffer);
      return { buf, u16: (p,n)=>v.setUint16(p,n,true), u32: (p,n)=>v.setUint32(p,n,true) };
    }
    for (const [name, content] of entries) {
      if (!/^[a-z][a-z0-9-]{0,40}\.json$/.test(name) || typeof content !== "string") throw Error("Invalid ZIP entry");
      const path = encode(name), data = encode(content);
      if (!(path instanceof Uint8Array) || !(data instanceof Uint8Array) || offset + data.length > 64*1024*1024) throw Error("Diagnostic ZIP too large");
      const sum = crc(data);
      const h = header(30);
      h.u32(0,0x04034b50); h.u16(4,20); h.u16(6,0x800); h.u16(12,33); // 1980-01-01
      h.u32(14,sum); h.u32(18,data.length); h.u32(22,data.length); h.u16(26,path.length);
      const c = header(46);
      c.u32(0,0x02014b50); c.u16(4,20); c.u16(6,20); c.u16(8,0x800); c.u16(14,33);
      c.u32(16,sum); c.u32(20,data.length); c.u32(24,data.length); c.u16(28,path.length); c.u32(42,offset);
      parts.push(h.buf,path,data); central.push(c.buf,path);
      offset += h.buf.length + path.length + data.length; centralSize += c.buf.length + path.length;
    }
    const end = header(22);
    end.u32(0,0x06054b50); end.u16(8,entries.length); end.u16(10,entries.length); end.u32(12,centralSize); end.u32(16,offset);
    const result = new Uint8Array(offset+centralSize+22);
    let at = 0;
    for (const part of [...parts,...central,end.buf]) { result.set(part,at); at += part.length; }
    return result;
  }
  return Object.freeze({ createReview, reportFiles, combinedReportFiles, zip });
}
