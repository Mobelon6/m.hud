'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(process.argv[2] ?? path.join(__dirname, '..'));
const main = fs.readFileSync(path.join(root, 'scripts/main.js'), 'utf8');
const hud = fs.readFileSync(path.join(root, 'scripts/main-hud/index.js'), 'utf8');
async function run(main, hud, assert) {
  const names = ['statusEditorMatchesContext', 'currentStatusMenuContext', 'captureStatusMenuInteraction',
    'restoreStatusMenuInteraction', 'currentStatusDurationForm', 'submitStatusDuration', 'updateStatusDurationDraft'];
  const code = names.map(name => {
    const match = hud.match(new RegExp('^  (?:async )?function ' + name + '\\([^]*?\\n  }', 'm'));
    assert.ok(match, name); return match[0];
  }).join('\n');
  const actor = {}, token = {}, anchor = {};
  const state = { actor, token, multiFocusTokenId: null, statusMenu: true, statusMenuAnchor: anchor,
    statusDurationValue: '1', statusDurationUnit: 'rounds' };
  const editor = () => ({ statusId: 'prone', actor: state.actor, token: state.token, focus: state.multiFocusTokenId });
  state.statusDurationEditor = editor();
  let form, calls = [], notice = 0, renders = 0, allowed = true, focused = null;
  const grid = { scrollTop: 140 };
  const makeForm = () => {
    const value = { value: '2', name: 'duration-value', validity: { valid: true }, focus: () => { focused = value; } };
    const unit = { value: 'seconds', name: 'duration-unit', focus: () => { focused = unit; } };
    const submit = {};
    return { isConnected: true, dataset: { statusId: 'prone' }, value, unit, submit,
      contains: e => e === value || e === unit, closest: () => form,
      querySelector: key => key.includes('duration-value') ? value : unit,
      querySelectorAll: () => [value, unit, submit] };
  };
  form = makeForm();
  const menu = { querySelector: key => key.includes('form') ? form : grid };
  const root = { ownerDocument: { get activeElement() { return focused; } },
    querySelector: key => key.includes('menu') ? menu : grid };
  const env = { uiState: state, statusMenuContexts: new WeakMap(), hudEffectPermission: () => allowed,
    normalizedEffectTimerUnit: x => x, MODULE_ID: 'test', localize: x => x, console: { error() {} },
    ui: { notifications: { error: () => notice++ } }, scheduleRender: () => renders++,
    setSelectedStatusWithDuration: (...args) => new Promise((resolve, reject) => calls.push({ args, resolve, reject })) };
  const api = new Function(...Object.keys(env), code + '\nreturn {' + names.join(',') + '};')(...Object.values(env));
  const event = (target = form) => ({ target, currentTarget: root, preventDefault() {}, stopPropagation() {} });
  api.restoreStatusMenuInteraction(root, null);
  assert.equal(api.currentStatusDurationForm(root, form), state.statusDurationEditor);
  focused = form.value;
  const snapshot = api.captureStatusMenuInteraction(root);
  const oldForm = form;
  form = makeForm(); oldForm.isConnected = false; grid.scrollTop = 0;
  api.restoreStatusMenuInteraction(root, snapshot);
  assert.equal(grid.scrollTop, 140);
  assert.equal(focused, form.value);
  assert.equal(api.currentStatusDurationForm(root, oldForm), null);
  form.value.value = '';
  form.value.closest = () => form; form.value.matches = selector => selector.includes('duration-value');
  api.updateStatusDurationDraft(event(form.value));
  assert.equal(state.statusDurationValue, '');
  form.value.value = '2';
  const firstEditor = state.statusDurationEditor;
  const pending = api.submitStatusDuration(event());
  assert.equal(calls.length, 1);
  assert.equal(firstEditor.pending, true);
  assert.ok(form.querySelectorAll().every(control => control.disabled));
  await api.submitStatusDuration(event());
  assert.equal(calls.length, 1);
  state.statusDurationEditor = editor();
  const secondEditor = state.statusDurationEditor;
  await api.submitStatusDuration(event()); // old form has not yet been rerendered
  assert.equal(calls.length, 1);
  form = makeForm(); api.restoreStatusMenuInteraction(root, snapshot);
  state.statusDurationValue = '7'; state.statusDurationUnit = 'rounds';
  calls[0].resolve(true); await pending;
  assert.equal(state.statusDurationEditor, secondEditor);
  assert.equal(state.statusDurationValue, '7'); assert.equal(state.statusDurationUnit, 'rounds');
  assert.equal(firstEditor.pending, false);
  allowed = false; await api.submitStatusDuration(event()); assert.equal(calls.length, 1);
  allowed = true; form.value.validity.valid = false; await api.submitStatusDuration(event()); assert.equal(calls.length, 1);
  form.value.validity.valid = true;
  const rejected = api.submitStatusDuration(event()); calls[1].reject(Error('veto')); await rejected;
  assert.equal(notice, 1); assert.equal(secondEditor.pending, false); assert.equal(state.statusDurationEditor, secondEditor);
  form = makeForm(); api.restoreStatusMenuInteraction(root, null);
  state.actor = {}; await api.submitStatusDuration(event()); assert.equal(calls.length, 2);
  state.actor = actor;
  const accepted = api.submitStatusDuration(event()); calls[2].resolve(true); await accepted;
  assert.equal(state.statusDurationEditor, null); assert.equal(renders, 3);
  assert.match(main, /statusDurationValue \?\? "1"/);
  assert.match(hud, /root\.addEventListener\("submit", submitStatusDuration\)/);
  assert.match(hud, /restoreStatusMenuInteraction\(root, statusInteraction\)/);
  // The domain command must never clear a later editor or overwrite its draft.
  const domain = main.match(/^async function setSelectedStatusWithDuration\([^]*?^}/m)[0];
  assert.doesNotMatch(domain, /uiState\.statusDuration/);
}
run(main, hud, assert).then(() => console.log('PASS: status editor interaction, identity, draft, submit and retry')).catch(error => { console.error(error); process.exitCode = 1; });
