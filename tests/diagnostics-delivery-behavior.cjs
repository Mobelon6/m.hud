'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
async function exercise(protocol, assert) {
  let checks = 0;
  const eq = (a, b, label) => { assert.equal(a, b, label); checks++; };
  const ok = (v, label) => { assert.ok(v, label); checks++; };
  const scope = { worldId: "world", userId: "player" };
  const timestamp = "2026-12-13T00:00:00.000Z";
  const make = (n = 1, client = "tab", session = "session") => ({
    schemaVersion: 1, sessionId: session, clientId: client, identity: { ...scope, role: 1 }, extended: false,
    environment: { partial: false, packages: [{ id: "midi-qol", version: "1" }], omittedPackages: 0, moduleVersion: "0.2.520" },
    errors: [{ schemaVersion: 1, recordId: `${session}:${client}:1`, sessionId: session, clientId: client, environmentPartial: true,
      origin: "console", source: "module:midi-qol", sourceConfidence: "stack", severity: "error", observedAt: timestamp,
      firstObservedAt: timestamp, lastObservedAt: timestamp, count: n, firstEventSequence: 0, lastEventSequence: 1,
      error: { name: "Error", message: "test error", stack: "at run (modules/midi-qol/test.js:1)" }, context: { count: 2 },
      lastContext: {}, lastOrigin: "console", lastSceneId: null }],
    events: [{ sequence: 1, observedAt: timestamp, event: "foundry.ready", context: {} }],
    performance: [{ name: "ready", count: 1, totalMs: 2, minMs: 2, maxMs: 2 }],
    stats: { observations: n, occurrences: n, duplicateObservations: 0, evictedGroups: 0, evictedOccurrences: 0, droppedErrors: 0, evictedEvents: 0, droppedEvents: 0, droppedMetrics: 0 },
    limits: { groups: 256, errorBytes: 1048576, events: 500, eventBytes: 262144, metrics: 128, dedupMs: 100, recentObjects: 256 },
    buffered: { errorBytes: 500, eventBytes: 200 }
  });
  const raw = protocol.encode(scope, "queue.1", make());
  ok(raw); eq(protocol.parse(raw).batchId, "queue.1");
  eq(protocol.parse("{"), null); eq(protocol.parse("x".repeat(1500000)), null);
  eq(protocol.encode({ ...scope, worldId: "../secret" }, "queue.1", make()), null);
  eq(protocol.encode(scope, "queue.1", { ...make(), action: "deleteActor" }), null);
  eq(protocol.parse(raw.slice(0, -1) + ',"path":"../../"}'), null);
  eq(protocol.encode(scope, "queue.1", { ...make(), identity: { userId: "other" } }), null);
  const bad = make(); bad.errors[0].context.raw = { secret: 1 }; eq(protocol.encode(scope, "queue.1", bad), null);
  const duplicate = make(); duplicate.errors.push(duplicate.errors[0]); eq(protocol.encode(scope, "queue.1", duplicate), null);
  const cross = make(); cross.errors[0].sessionId = "other"; eq(protocol.encode(scope, "queue.1", cross), null);
  const early = make(); early.identity = {}; ok(protocol.encode(scope, "queue.1", early));
  let clock = 0;
  const queue = protocol.createQueue({ scope, queueId: "q", maxBatches: 2, now: () => clock });
  const first = make(); eq(queue.enqueue(first), "q.1"); first.errors[0].count = 999;
  eq(queue.enqueue(make(3)), "q.2"); eq(queue.enqueue(make(5)), null);
  eq(queue.state().pending, 2); eq(queue.state().rejected, 1);
  let attempts = 0;
  const unverified = { verified: false, send() { attempts++; } };
  eq((await queue.flushOne(unverified)).status, "unavailable"); eq(attempts, 0);
  let lease = null, writes = 0;
  const disk = new Map();
  const receive = protocol.createReceiver({
    getAuthority: () => lease,
    async writeOnce({ key, body, lease: given }) {
      if (given !== lease) return { status: "unconfirmed" };
      if (disk.has(key)) return { key, status: disk.get(key) === body ? "identical" : "conflict" };
      disk.set(key, body); writes++; return { key, status: "stored" };
    }
  });
  const trusted = { ...scope, verified: true };
  eq((await receive(raw, { ...trusted, verified: false })).status, "rejected");
  eq((await receive(raw, { ...trusted, userId: "other" })).status, "rejected");
  eq((await receive(raw, trusted)).status, "unavailable"); eq(writes, 0);
  const channel = { verified: true, async send(body) { attempts++; return { verified: true, ...(await receive(body, trusted)) }; } };
  eq((await queue.flushOne(channel)).status, "retry"); eq(queue.state().pending, 2);
  eq((await queue.flushOne(channel)).status, "backoff"); eq(attempts, 1);
  lease = "GM-A"; clock = 1000;
  // A durable write happens but the acknowledgement is lost. No packet lost.
  const lostAck = { verified: true, async send(body) { await receive(body, trusted); throw Error("offline"); } };
  eq((await queue.flushOne(lostAck)).status, "retry"); eq(writes, 1); eq(queue.state().pending, 2);
  const persisted = queue.exportState();
  const reload = protocol.createQueue({ scope, queueId: "new", maxBatches: 2, now: () => clock });
  ok(reload.restoreState(persisted)); eq(reload.state().pending, 2);
  eq(reload.restoreState(persisted), false);
  const alien = protocol.createQueue({ scope: { ...scope, userId: "other" }, queueId: "new" });
  eq(alien.restoreState(persisted), false);
  const corrupted = protocol.createQueue({ scope, queueId: "new" });
  eq(corrupted.restoreState(persisted.slice(0, -1)), false);
  lease = "GM-B"; eq((await reload.flushOne(channel)).status, "acknowledged"); eq(writes, 1);
  eq((await reload.flushOne(channel)).status, "acknowledged"); eq(writes, 2);
  eq(reload.state().pending, 0); eq(reload.state().rejected, 1);
  const saved = [...disk.values()]; eq(protocol.parse(saved[0]).snapshot.errors[0].count, 1, "immutable snapshot");
  eq(protocol.mergeErrors([...saved, saved[0]])[0].record.count, 3, "cumulative counts not summed");
  eq(protocol.mergeErrors([...saved, protocol.encode(scope, "other.1", make(4, "tab2"))]).length, 2);
  const changedBody = protocol.encode(scope, "q.1", make(100));
  eq((await receive(changedBody, trusted)).status, "unconfirmed"); eq(writes, 2);
  const wrongAckQueue = protocol.createQueue({ scope, queueId: "ack" });
  wrongAckQueue.enqueue(make());
  eq((await wrongAckQueue.flushOne({ verified: true, send: async () => ({ verified: true, ack: { schemaVersion: 1, scope, batchId: "wrong.1", status: "stored" } }) })).status, "retry");
  eq(wrongAckQueue.state().pending, 1);
  wrongAckQueue.retryAfterReconnect();
  eq((await wrongAckQueue.flushOne({ verified: true, send: async () => ({ verified: false, ack: { schemaVersion: 1, scope, batchId: "ack.1", status: "stored" } }) })).status, "retry");
  eq(wrongAckQueue.state().pending, 1);
  wrongAckQueue.retryAfterReconnect();
  let resolveSend;
  const pending = wrongAckQueue.flushOne({ verified: true, send: () => new Promise(resolve => { resolveSend = resolve; }) });
  eq((await wrongAckQueue.flushOne(channel)).status, "busy");
  eq(wrongAckQueue.restoreState(persisted), false);
  resolveSend({ verified: true, ack: { schemaVersion: 1, scope, batchId: "ack.1", status: "stored" } });
  eq((await pending).status, "acknowledged");
  eq(wrongAckQueue.state().pending, 0);
  const tiny = protocol.createQueue({ scope, queueId: "tiny", maxBytes: 1 });
  eq(tiny.enqueue(make()), null); eq(tiny.state().rejected, 1);
  // Writer loses authority during async operation: backend must refuse commit.
  let current = "old";
  const guarded = protocol.createReceiver({ getAuthority: () => current, async writeOnce({ lease, key }) {
    current = "new"; return lease === current ? { status: "stored", key } : { status: "unconfirmed" };
  } });
  eq((await guarded(raw, trusted)).status, "unconfirmed");
  return checks;
}
(async () => {
  const {createDeliveryProtocol} = await import(pathToFileURL(path.join(__dirname, '../scripts/diagnostics/delivery.js')));
  const {createDiagnosticsCore} = await import(pathToFileURL(path.join(__dirname, '../scripts/diagnostics/core.js')));
  const p = createDeliveryProtocol();
  const checks = await exercise(p, assert);
  const core = createDiagnosticsCore({sessionId:'s',clientId:'c'});
  core.capture(new Error('early'));
  core.setIdentity({worldId:'world',userId:'player',role:1});
  core.recordEvent('ready'); core.setExtended(true); core.measure('ready', 5);
  core.capture('repeat'); core.capture('repeat');
  assert.ok(p.encode({worldId:'world',userId:'player'},'real.1',core.snapshot()), 'actual D1 snapshot fits v1 protocol');
  console.log('PASS: diagnostics delivery, '+(checks+1)+' assertions.');
})().catch(error => { console.error(error); process.exitCode = 1; });
