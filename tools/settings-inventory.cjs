'use strict';

// Capture actual init registrations in the existing minimal Foundry model.
// This inventories settings contracts; it does not render real settings menus.

const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const entries = require('../module.json').esmodules.map(file => pathToFileURL(path.join(root, file)).href);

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
    register(moduleId, key, spec) { registrations.push([moduleId, key, {...spec, type:spec.type?.name, onChange:typeof spec.onChange === "function"}]); },
    registerMenu(moduleId, key, spec) { menus.push([moduleId, key, {...spec, type:spec.type?.name}]); }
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
for (const url of entries.slice(1)) await import(url);
for (const fn of callbacks.get('init') ?? []) await fn();
if (!moduleRecord.api) throw new Error('Expected Dio module API during init');
diagnostics?.dispose();
console.log(JSON.stringify({registrations,menus,characterFlags:CONFIG.DND5E.characterFlags},null,2));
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
