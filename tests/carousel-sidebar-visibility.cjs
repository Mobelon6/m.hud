'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'combat-carousel', 'index.js'), 'utf8');
const start = source.indexOf('  function restoreUiZone()');
const end = source.indexOf('  function remove({ clearHistory', start);
assert.ok(start >= 0 && end > start);
const box = { left: 0, top: 0, right: 50, bottom: 50, width: 50, height: 50 };
const root = {
  isConnected: true,
  querySelector: () => ({ getBoundingClientRect: () => box }),
  querySelectorAll: () => [],
  getBoundingClientRect: () => box,
  contains: () => false
};
const element = (id, nestedSidebar = false) => ({
  isConnected: true,
  style: { visibility: '' },
  matches: selector => selector.split(',').map(entry => entry.trim()).includes(id),
  closest: () => null,
  querySelector: selector => nestedSidebar && selector === '#sidebar' ? {} : null,
  contains: () => false,
  getBoundingClientRect: () => box
});
const sidebar = element('#sidebar');
const sidebarParent = element('#ui-right > *', true);
const otherControl = element('#navigation');
const ctx = vm.createContext({
  obscuredUi: new Map(),
  document: { querySelectorAll: () => [sidebar, sidebarParent, otherControl] },
  Set
});
vm.runInContext(source.slice(start, end), ctx);
ctx.root = root;
vm.runInContext('applyUiZone(root, true)', ctx);
assert.equal(sidebar.style.visibility, '', 'chat and all sidebar tabs remain visible');
assert.equal(sidebarParent.style.visibility, '', 'a sidebar ancestor must also stay visible');
assert.equal(otherControl.style.visibility, 'hidden', 'unrelated overlapping controls may still be hidden');
vm.runInContext('restoreUiZone()', ctx);
assert.equal(otherControl.style.visibility, '', 'temporary visibility is restored');
console.log('carousel sidebar visibility passed');
