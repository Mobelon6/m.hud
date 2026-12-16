'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { spawnSync } = require('node:child_process');

const root = path.resolve(process.argv[2] ?? path.join(__dirname, '..'));
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'module.json'), 'utf8'));
const entries = manifest.esmodules.map(file => pathToFileURL(path.join(root, file)).href);

const source = String.raw`
const callbacks = new Map();
globalThis.Hooks = {
  on(name, fn) { if (!callbacks.has(name)) callbacks.set(name, []); callbacks.get(name).push(fn); return 1; },
  once(name, fn) { if (!callbacks.has(name)) callbacks.set(name, []); callbacks.get(name).push(fn); return 1; },
  off() {}
};
const registrations = [];
const menus = [];
const moduleRecord = { active: true };
globalThis.game = {
  settings: {
    get() { return undefined; },
    register(moduleId, key) { registrations.push([moduleId, key]); },
    registerMenu(moduleId, key) { menus.push([moduleId, key]); }
  },
  i18n: { localize: key => key, format: key => key },
  modules: { get: id => id === 'dio-combat-hud' ? moduleRecord : null },
  system: { id: 'dnd5e' },
  user: {}, users: []
};
globalThis.CONFIG = { ActiveEffect: {}, DND5E: { characterFlags: {} } };
globalThis.CONST = {};
globalThis.canvas = {};
globalThis.ui = { notifications: {} };
globalThis.foundry = { applications: { api: { ApplicationV2: class {} } }, utils: {} };
globalThis.document = { addEventListener() {}, removeEventListener() {}, createElement() { return {}; } };
globalThis.window = { addEventListener() {}, removeEventListener() {} };
globalThis.HTMLElement = class {};
globalThis.Node = class {};
globalThis.MutationObserver = class { observe() {} disconnect() {} };
globalThis.ResizeObserver = class { observe() {} disconnect() {} };
globalThis.requestAnimationFrame = () => 1;
globalThis.cancelAnimationFrame = () => {};

const entries = ${JSON.stringify(entries)};
const { diagnostics } = await import(entries[0]);
if (!diagnostics?.snapshot().events.some(event => event.event === "diagnostics.bootstrap")) throw new Error("Diagnostics must start independently before HUD");
for (const url of entries.slice(1)) await import(url);
for (const fn of callbacks.get('init') ?? []) await fn();
for (const key of ['autoPlayer', 'keepLast', 'customAltTokenHud']) {
  if (!registrations.some(([moduleId, registered]) => moduleId === 'dio-combat-hud' && registered === key)) throw new Error('Missing init setting: ' + key);
}
if (registrations.some(([,key]) => /altTokenHudNonOwner|altTokenHudHealthEstimate/.test(key))) throw new Error('Obsolete card setting registered');
for (const key of ['diagnosticsLocalMenu']) {
  if (!menus.some(([moduleId, registered]) => moduleId === 'dio-combat-hud' && registered === key)) throw new Error('Missing diagnostic menu: ' + key);
}
if (CONFIG.queries !== undefined) throw new Error('Diagnostics must not invent a query registry');
if (!registrations.some(([moduleId,key])=>moduleId==='dio-combat-hud'&&key==='diagnosticsDirectory')) throw new Error('Missing diagnostics directory setting');
if (menus.some(([,key])=>key==='diagnosticsProbeMenu')) throw new Error('Development probe exposed in production');
if (menus.length < 1) throw new Error('Expected Dio settings menus to register during init');
if (!moduleRecord.api) throw new Error('Expected Dio module API to be installed during init');
if (!registrations.some(([moduleId, key]) => moduleId === 'dio-combat-hud' && key === 'diagnosticsExtended')) throw new Error('Expected diagnostics setting registration');
if (!diagnostics.snapshot().events.some(event => event.event === 'foundry.init')) throw new Error('Expected diagnostics init lifecycle event');
diagnostics.dispose();
console.log('PASS: entry module imports and completes init registration.');
`;

// Newer Node versions detect module syntax in .js automatically and no longer
// accept --experimental-default-type=module.
const moduleFlags = Number(process.versions.node.split('.')[0]) >= 22 ? [] : ['--experimental-default-type=module'];
const result = spawnSync(process.execPath, [...moduleFlags, '--input-type=module', '--eval', source], {
  cwd: root,
  encoding: 'utf8'
});
if (result.stdout) process.stdout.write(result.stdout);
if (result.stderr) process.stderr.write(result.stderr);
if (result.status !== 0) process.exit(result.status || 1);
