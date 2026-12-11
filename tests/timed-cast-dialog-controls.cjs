'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../scripts/main.js'), 'utf8');
const from = source.indexOf('function lockTimedCastDialogControls(app)');
const to = source.indexOf('\nasync function refundIncompleteTimedCast', from);
assert.ok(from >= 0 && to > from);
let observations = [];
class Observer {
  constructor(callback) { this.callback = callback; observations.push(this); }
  observe(element, options) { this.element = element; this.options = options; }
  disconnect() { this.disconnected = true; }
}
function matches(node, selector) {
  if (selector === 'input[type="checkbox"]') return node.localName === 'input' && node.type === 'checkbox';
  const attr = selector.match(/^\[([^=^\]]+)(\^?=)?(?:"([^"]*)")?\]$/);
  if (attr) {
    const value = node.attrs[attr[1]];
    return attr[2] === '^=' ? value?.startsWith(attr[3]) : attr[2] === '=' ? value === attr[3] : value !== undefined;
  }
  return node.localName === selector;
}
class Node {
  constructor(tag, attrs = {}) {
    this.localName = tag; this.attrs = { ...attrs }; this.type = attrs.type;
    this.checked = true; this.disabled = false; this.children = []; this.textContent = '';
  }
  setAttribute(name, value) { this.attrs[name] = value; }
  append(...nodes) { this.children.push(...nodes); }
  querySelectorAll(selector) {
    const found = [];
    const choices = selector.split(',').map(s => s.trim());
    const visit = node => { for (const child of node.children) {
      if (choices.some(s => matches(child, s))) found.push(child); visit(child);
    } };
    visit(this); return found;
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
}
const context = vm.createContext({ MutationObserver: Observer, localize: key => key });
vm.runInContext(source.slice(from, to) + ';globalThis.lock = lockTimedCastDialogControls;', context);
function app(phase) {
  const root = new Node('div'); root.ownerDocument = { createElement: tag => new Node(tag) };
  const section = new Node('section', { 'data-application-part': 'creation' });
  const summon = new Node('dnd5e-checkbox', { name: 'create.summons' });
  const template = new Node('dnd5e-checkbox', { name: 'create.measuredTemplate' });
  const profile = new Node('select', { name: 'summons.profile' }); profile.value = 'chosen-profile';
  const createButton = new Node('button');
  section.append(summon, template, profile, createButton);
  const concentration = new Node('dnd5e-checkbox', { name: 'concentration.begin' });
  const fieldset = new Node('fieldset');
  const legend = new Node('legend'); legend.textContent = 'DND5E.USAGE.SECTION.Consumption';
  const slots = new Node('dnd5e-checkbox', { name: 'consume.spellSlot' });
  const points = new Node('input', { name: 'consume.spellPoints', type: 'checkbox' });
  fieldset.append(legend, slots, points);
  const scaling = new Node('select', { name: 'spell.slot' });
  const extension = new Node('input', { name: 'create.extensionResult', type: 'checkbox' });
  const linkedResource = new Node('input', { name: 'cause.resources.0', type: 'checkbox' });
  root.append(section, concentration, fieldset, scaling, extension, linkedResource);
  let closed;
  const a = { options: { classes: phase ? [`dio-timed-cast-${phase}`] : [] }, element: root,
    addEventListener: (event, callback) => { assert.equal(event, 'close'); closed = callback; } };
  return { a, root, section, summon, template, profile, createButton, concentration, slots, points,
    scaling, extension, linkedResource, close: () => closed?.() };
}
const start = app('start'); context.lock(start.a);
for (const node of [start.summon, start.template, start.profile, start.createButton, start.extension]) {
  assert.equal(node.disabled, true, 'every immediate creation control is disabled');
  assert.equal(node.attrs.disabled, '', 'custom controls receive the disabled attribute');
}
for (const node of [start.summon, start.template, start.extension]) assert.equal(node.checked, false);
assert.equal(start.profile.value, 'chosen-profile', 'creation selection is not rewritten');
assert.equal(start.concentration.checked, true); assert.equal(start.concentration.disabled, true);
for (const node of [start.slots, start.points, start.scaling, start.linkedResource]) {
  assert.equal(node.disabled, false, 'initial resource and level choices stay available');
}
assert.equal(start.section.querySelectorAll('[data-dio-delayed-creation]').length, 1);
assert.equal(start.section.querySelector('[data-dio-delayed-creation]').className, 'hint');
const firstObserver = start.a.__dioTimedCastConsumptionObserver;
const late = new Node('dnd5e-checkbox', { name: 'create.lateExtension' }); start.section.append(late);
firstObserver.callback();
assert.equal(late.disabled, true); assert.equal(late.checked, false);
assert.equal(start.section.querySelectorAll('[data-dio-delayed-creation]').length, 1, 'hint is not duplicated');
context.lock(start.a); assert.equal(firstObserver.disconnected, true, 'rerender replaces the observer');
start.close(); assert.equal(start.a.__dioTimedCastConsumptionObserver.disconnected, true);
const release = app('release'); context.lock(release.a);
for (const node of [release.summon, release.template, release.profile, release.createButton, release.extension]) {
  assert.equal(node.disabled, false, 'release can place summons and templates');
}
for (const node of [release.slots, release.points, release.linkedResource]) {
  assert.equal(node.disabled, true); assert.equal(node.checked, false, 'release consumption remains locked');
}
assert.equal(release.section.querySelector('[data-dio-delayed-creation]'), null);
const ordinary = app(null); context.lock(ordinary.a);
assert.equal(ordinary.summon.disabled, false); assert.equal(ordinary.points.disabled, false);
assert.equal(ordinary.a.__dioTimedCastConsumptionObserver, undefined, 'ordinary usage is unaffected');
const absentSection = app('start'); absentSection.root.children = [absentSection.extension];
context.lock(absentSection.a); assert.equal(absentSection.extension.disabled, true, 'extension fallback needs no creation section');
console.log('PASS: timed-cast-dialog-controls: native/custom creation controls, resource choices, release, ordinary usage, late extension rendering, one hint, observer cleanup. DOM modeled.');
