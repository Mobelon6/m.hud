'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const manifest = require('../module.json');

(async () => {
  const { installDiagnostics } = await import(pathToFileURL(path.join(__dirname, '../scripts/diagnostics/client.js')));
  const { createDiagnosticsCore } = await import(pathToFileURL(path.join(__dirname, '../scripts/diagnostics/core.js')));
  let checks = 0;
  const equal = (a, b, message) => { assert.equal(a, b, message); checks++; };
  const deep = (a, b, message) => { assert.deepEqual(a, b, message); checks++; };
  const ok = (v, message) => { assert.ok(v, message); checks++; };
  const moduleId = 'dio-combat-hud';
  function fixture(userId = 'player', mode = { mode: 'off', userIds: [] }) {
    const callbacks = new Map(), listeners = new Map(), calls = [], warnings = [], settings = new Map();
    let next = 0, id = 0, reads = 0, settingReads = 0, perf = 0;
    const host = {
      crypto: { randomUUID: () => `${userId}-${++id}` }, performance: { now: () => ++perf },
      Hooks: {
        on(name, fn) { const list = callbacks.get(name) ?? new Map(); list.set(++next, fn); callbacks.set(name, list); return next; },
        off(name, key) { callbacks.get(name)?.delete(key); }
      },
      window: {
        addEventListener(name, fn) { const list = listeners.get(name) ?? new Set(); list.add(fn); listeners.set(name, list); },
        removeEventListener(name, fn) { listeners.get(name)?.delete(fn); }
      },
      console: { error(...args) { calls.push({ self: this, args }); return 123; }, warn(...args) { warnings.push(args); } },
      game: {
        user: { id: userId, role: userId === 'gm' ? 4 : 1 }, world: { id: 'world' }, version: '14.368',
        system: { id: 'dnd5e', version: '6.0.5' },
        modules: {
          get(id) { return id === moduleId ? { id, version: '0.2.520' } : undefined; },
          values() { reads++; return [{ id: moduleId, active: true, version: '0.2.520' }, { id: 'midi-qol', active: true, version: '1' }, { id: 'disabled', active: false, version: '1' }]; }
        },
        settings: {
          register(scope, key, data) { assert.equal(scope, moduleId); assert.ok(!settings.has(key)); settings.set(key, data); },
          get() { settingReads++; return mode; }
        },
        get actors() { throw Error('Must not inspect actors'); }, get scenes() { throw Error('Must not inspect scenes'); },
        get messages() { throw Error('Must not inspect chat'); }
      },
      canvas: { scene: { id: 'one' } }
    };
    return { host, calls, warnings, settings, callbacks, listeners, reads: () => reads, settingReads: () => settingReads,
      emit(name, ...args) { for (const fn of callbacks.get(name)?.values() ?? []) fn(...args); },
      event(name, value) { for (const fn of listeners.get(name) ?? []) fn(value); },
      setMode(value) { mode = value; settings.get('diagnosticsExtended').onChange(value); } };
  }
  equal(manifest.esmodules[0], 'scripts/diagnostics/bootstrap.js');
  equal(manifest.esmodules[1], 'scripts/main.js');
  const f = fixture(), original = f.host.console.error, api = installDiagnostics(f.host);
  equal(installDiagnostics(f.host), api, 'one installation per host');
  equal(f.callbacks.get('error').size, 1); equal(f.listeners.get('error').size, 1);
  const e = new Error('early'); e.stack = 'Error: early\n    at run (https://host/modules/midi-qol/file.js:2:3)';
  const receiver = {}, args = ['prefix', e, { secret: 'private' }];
  equal(f.host.console.error.call(receiver, ...args), 123); equal(f.calls[0].self, receiver); deep(f.calls[0].args, args);
  f.emit('error', 'someHook', e, { raw: 'do not retain' });
  f.event('error', { error: e, preventDefault() { throw Error('must not suppress native event'); } });
  let s = api.snapshot(); equal(s.errors.length, 1); equal(s.errors[0].count, 1); equal(s.stats.duplicateObservations, 2);
  equal(s.errors[0].source, 'module:midi-qol'); equal(s.errors[0].environmentPartial, true);
  f.event('unhandledrejection', { reason: 'promise failed', preventDefault() { throw Error('must not suppress native event'); } });
  equal(api.snapshot().errors.at(-1).origin, 'rejection');
  f.event('error', { message: 'browser message', filename: 'https://host/systems/dnd5e/file.js?secret=hidden' });
  equal(api.snapshot().errors.at(-1).source, 'system:dnd5e');
  f.emit('init'); f.emit('init'); equal(f.settings.size, 1);
  const setting = f.settings.get('diagnosticsExtended'); equal(setting.scope, 'world'); equal(setting.config, false);
  deep(setting.default, { mode: 'off', userIds: [] }); equal(f.reads(), 1);
  f.emit('ready'); f.emit('ready'); equal(f.reads(), 2);
  s = api.snapshot(); equal(s.environment.partial, false); equal(s.environment.foundryVersion, '14.368');
  deep(s.environment.packages.map(x => x.id), [moduleId, 'midi-qol']); equal(s.identity.userId, 'player');
  equal(s.errors[0].environmentPartial, true); equal(s.extended, false);
  equal(api.measure('test', 1), false);
  f.setMode({ mode: 'selected', userIds: ['gm'] }); equal(api.snapshot().extended, false);
  f.setMode({ mode: 'selected', userIds: ['player'] }); equal(api.snapshot().extended, true);
  equal(api.measure('test', 2), true); equal(api.recordEvent('trace', { extendedOnly: true }), true);
  f.setMode({ mode: 'all', userIds: [] }); equal(api.snapshot().extended, true);
  f.setMode({ mode: 'off', userIds: [] }); equal(api.measure('test', 3), false);
  equal(api.recordEvent('trace', { extendedOnly: true }), false);
  f.setMode({ mode: 'invalid', userIds: ['player'] }); equal(api.snapshot().extended, false);
  f.host.canvas.scene = { id: 'two' }; f.emit('canvasReady'); equal(api.snapshot().identity.sceneId, 'two');
  f.emit('canvasTearDown'); ok(!('sceneId' in api.snapshot().identity));
  f.host.canvas.scene = null; f.host.game.user.role = 2;
  const reads = f.settingReads(); f.emit('updateUser', f.host.game.user, { targets: [] }); equal(f.settingReads(), reads);
  f.emit('updateUser', f.host.game.user, { role: 2 }); equal(api.snapshot().identity.role, 2);
  f.emit('userConnected', { id: 'private-id', name: 'private-name' }, true);
  f.emit('userConnected', {}, false); f.emit('createCombat'); f.emit('updateCombat', {}, { turn: 1 }); f.emit('deleteCombat');
  const events = api.snapshot().events.map(x => x.event);
  for (const name of ['foundry.init', 'foundry.ready', 'canvas.ready', 'canvas.teardown', 'user.connected', 'user.disconnected', 'combat.created', 'combat.turn', 'combat.deleted']) ok(events.includes(name), name);
  equal(f.reads(), 2, 'no package rescans on gameplay hooks');
  ok(!JSON.stringify(api.snapshot()).includes('private-name')); ok(!JSON.stringify(api.snapshot()).includes('do not retain'));
  equal(f.warnings.length, 0); api.dispose(); equal(f.host.console.error, original);
  equal(f.callbacks.get('error').size, 0); equal(f.listeners.get('error').size, 0);
  const next = installDiagnostics(f.host); ok(next !== api); next.dispose();
  const second = fixture('gm', { mode: 'all', userIds: [] }); second.host.game.ready = true;
  const late = installDiagnostics(second.host); equal(late.snapshot().extended, true);
  equal(late.snapshot().environment.partial, false); equal(late.snapshot().performance[0].name, 'diagnostics.environment');
  const wrapper = second.host.console.error; const otherWrapper = (...args) => wrapper(...args);
  second.host.console.error = otherWrapper; late.dispose(); equal(second.host.console.error, otherWrapper);
  equal(second.host.console.error('after disposal'), 123);
  const bad = fixture(); let captured = 0;
  const broken = installDiagnostics(bad.host, options => {
    const core = createDiagnosticsCore(options);
    return { ...core, capture() { captured++; bad.host.console.error('nested'); throw Error('broken collector'); } };
  });
  equal(bad.host.console.error('first'), 123); equal(bad.host.console.error('second'), 123);
  equal(captured, 2); equal(bad.warnings.length, 1); equal(bad.calls.length, 4); broken.dispose();
  const throwing = fixture(); const originalException = Error('native console');
  throwing.host.console.error = () => { throw originalException; };
  const throwingApi = installDiagnostics(throwing.host);
  assert.throws(() => throwing.host.console.error('failure'), error => error === originalException); checks++;
  equal(throwingApi.snapshot().errors.length, 1); throwingApi.dispose();
  const failed = fixture(); failed.host.game.settings.register = () => { throw Error('register failed'); };
  const failedApi = installDiagnostics(failed.host); failed.emit('init'); failed.emit('ready');
  equal(failedApi.snapshot().environment.partial, false); equal(failed.warnings.length, 1);
  failed.event('unhandledrejection', { reason: 'still listening' }); equal(failedApi.snapshot().errors.at(-1).error.message, 'still listening'); failedApi.dispose();
  const browser = fixture(); delete browser.host.Hooks; delete browser.host.game;
  const browserApi = installDiagnostics(browser.host); browser.event('error', { message: 'pre-Foundry' });
  equal(browserApi.snapshot().errors[0].error.message, 'pre-Foundry'); browserApi.dispose();
  const trace = fixture("gm"), output = trace.host.console;
  const normal = output.warn;
  output.log = output.info = output.debug = () => 42;
  const adapter = installDiagnostics(trace.host);
  const nested = new Error("no application exists to render");
  nested.stack = "Error: render\n    at https://localhost:32000/modules/gm-screen/renderer.js:123:4";
  const issue = {cellId:"#gm-screen-demo-cell-4",relevantUuid:"JournalEntry.example",error:nested,
    get gridEntry(){throw Error("DOM must not be read")},other:"never export"};
  output.warn("gm-screen | error trying to render a gridEntry",issue);
  function missing(id) { output.warn("Missing entity",id); }
  for(const id of ["JournalEntry.one","JournalEntry.two.JournalEntryPage.three","RollTable.example"]) missing(id);
  output.log("not opted in");
  trace.emit("init"); trace.emit("ready");
  trace.setMode({mode:"selected",userIds:["gm"],consoleDetails:true});
  for (const level of ["log","debug","info"]) equal(output[level]("demo password=private",{secret:"never export"}),42);
  trace.setMode({mode:"off",userIds:[],consoleDetails:true});
  output.info("not opted in");
  const snap = adapter.snapshot();
  equal(snap.errors.length,4); equal(snap.errors[0].source,"module:gm-screen");
  equal(snap.errors[0].severity,"warning"); equal(snap.errors[0].location,"gm-screen-demo-cell-4");
  equal(snap.errors[0].context.documentUuid,"JournalEntry.example");
  equal(snap.errors.at(-1).context.documentUuid,"RollTable.example");
  equal(snap.events.filter(e=>e.consoleText).length,3);
  ok(!/never export|localhost|private|not opted in/.test(JSON.stringify(snap)));
  const {createDeliveryProtocol}=await import("../scripts/diagnostics/delivery.js");
  ok(createDeliveryProtocol().encode({worldId:"world",userId:"gm"},"test.1",snap));
  adapter.dispose(); equal(output.warn,normal);
  const small = createDiagnosticsCore({sessionId:"s",clientId:"c",maxGroups:2});
  small.capture("keep");
  for(let i=0;i<20;i++) small.capture("warn "+i,{severity:"warning"});
  equal(small.snapshot().errors[0].error.message,"keep");
  console.log(`PASS: diagnostic client, ${checks} assertions (mock Foundry/browser lifecycle).`);
})().catch(error => { console.error(error); process.exitCode = 1; });
