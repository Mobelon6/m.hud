'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const vm = require('node:vm');
const { loadRuntimeSource } = require('./load-runtime-source.cjs');

// An optional source root lets the same scenario demonstrate the previous
// eager allocation safely, without allocating millions of entries on failure.
const root = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(__dirname, '..');
const context = vm.createContext({
  console, structuredClone,
  CONFIG: { DND5E: { weightUnits: { lb: { conversion: 1 }, kg: { conversion: 2.5 } } } },
  Hooks: { once() {}, on() {} }, window: { addEventListener() {} },
  ui: { notifications: { warn() {} } },
  game: { actors: new Map(), i18n: { lang: 'en', localize: key => key }, settings: { get() {} }, user: { id: 'player' } }
});
vm.runInContext(`${loadRuntimeSource(root)}
  const originalArrayFrom = Array.from;
  Array.from = function guardedArrayFrom(source, ...args) {
    if (source?.length > 1000) throw new Error('Eager container allocation: ' + source.length);
    return originalArrayFrom.call(this, source, ...args);
  };
  globalThis.hud = { actorLayout, resolvedContainerItemSlots, renderItems, toggleCandidate,
    clearHudSlot, reorderPinned, choose: chooser => { uiState.chooser = chooser; } };
`, context);
const hud = context.hud;
function makeItem(id, type, system = {}) {
  return { id, type, name: id, img: `${id}.webp`, system, getFlag() {} };
}
const bag = makeItem('bag', 'container', { equipped: true, capacity: { weight: { value: 999999999, units: 'lb' } } });
const items = ['a', 'b', 'c', 'd'].map(id => makeItem(id, 'consumable', { container: bag.id }));
const loose = makeItem('loose', 'consumable');
const nested = makeItem('nested', 'consumable', { container: 'other-bag' });
let saved = { version: 5, items: [], containerItems: {} };
let writes = 0;
const actor = {
  id: 'actor', isOwner: true, items: new Map([bag, ...items, loose, nested].map(item => [item.id, item])),
  getFlag() { return saved; },
  async setFlag(moduleId, key, value) {
    assert.equal(moduleId, 'dio-combat-hud'); assert.equal(key, 'layout');
    writes++; saved = structuredClone(value);
  }
};
context.game.actors.set(actor.id, actor);
const settings = { itemsOffsetX: 71, itemsOffsetY: -241, itemsSize: 100 };
const keys = () => Array.from(hud.resolvedContainerItemSlots(actor, hud.actorLayout(actor), bag), entry => entry?.key ?? null);
function check(expected) {
  assert.deepEqual(keys(), expected);
  const before = JSON.stringify(saved), beforeWrites = writes;
  const html = hud.renderItems(actor, hud.actorLayout(actor), settings);
  const group = html.match(/<div class="dio-hud-item-group is-container"[\s\S]*?<\/section>/)?.[0] ?? '';
  assert.match(group, new RegExp(`--dio-item-group-slots:${expected.length}(?:[;" ])`));
  assert.equal((group.match(/data-slot-type="container-items:bag"/g) ?? []).length, expected.length);
  assert.ok(html.length < 40000, 'large capacity must not enlarge the generated panel');
  assert.equal(JSON.stringify(saved), before, 'render must not rewrite layout flags');
  assert.equal(writes, beforeWrites, 'render must not write Actor documents');
}
async function pin(key, slotIndex) {
  hud.choose({ type: 'container-items', containerId: bag.id, slotIndex });
  await hud.toggleCandidate(actor, key);
}

(async () => {
  check([null]); // On 0.2.517 the guarded Array.from fails here at 99,999,999.
  await pin('a', 0); check(['a', null]);
  await pin('b', 1); check(['a', 'b', null]);
  await pin('c', 2); check(['a', 'b', 'c', null]);
  await hud.clearHudSlot(actor, 'container-items:bag', 1);
  check(['a', 'c', null]);
  await pin('b', 2); check(['a', 'c', 'b', null]);
  await hud.reorderPinned(actor, 'container-items:bag', 0, 2);
  check(['b', 'c', 'a', null]);
  await hud.reorderPinned(actor, 'container-items:bag', 0, 3);
  check(['c', 'a', 'b', null]);

  // No duplicate pin or automatic addition of every item in the container.
  await pin('a', 3); check(['c', 'b', 'a', null]);
  const beforeInvalid = JSON.stringify(saved);
  await pin('loose', 3); await pin('nested', 3); await pin('d', 99999999);
  await hud.reorderPinned(actor, 'container-items:bag', 0, 99999999);
  await hud.clearHudSlot(actor, 'container-items:bag', 99999999);
  assert.equal(JSON.stringify(saved), beforeInvalid, 'invalid/stale indices must not expand saved arrays');

  // Old sparse layouts are a compact view; their saved arrays stay unchanged
  // until an explicit user edit. Mutators address the same visible indices.
  saved.containerItems.bag = [null, 'a', null, 'missing', 'nested', 'b', 'a', null];
  check(['a', 'b', null]);
  await pin('c', 2); check(['a', 'b', 'c', null]);
  saved.containerItems.bag = [null, 'a', null, 'b', 'c', null];
  await hud.reorderPinned(actor, 'container-items:bag', 0, 2);
  check(['c', 'b', 'a', null]);
  saved.containerItems.bag = [null, 'a', null, 'b', 'c', null];
  await hud.clearHudSlot(actor, 'container-items:bag', 1);
  check(['a', 'c', null]);

  bag.system.capacity.weight.value = 30;
  await pin('b', 2); check(['a', 'c', 'b']);
  await pin('d', 3); check(['a', 'c', 'b']); // full: no next free slot
  await hud.clearHudSlot(actor, 'container-items:bag', 1); check(['a', 'b', null]);
  await pin('c', 2); check(['a', 'b', 'c']);
  bag.system.capacity.weight.value = 20;
  check(['a', 'b']); // capacity changes do not erase hidden saved pins
  await hud.clearHudSlot(actor, 'container-items:bag', 0); check(['b', 'c']);
  bag.system.capacity.weight.value = 40; check(['b', 'c', null]);

  actor.items.delete('b'); check(['c', null]);
  items[2].system.container = 'other-bag'; check([null]);
  bag.system.equipped = false;
  assert.deepEqual(keys(), []);
  assert.doesNotMatch(hud.renderItems(actor, hud.actorLayout(actor), settings), /data-container-id="bag"/);
  bag.system.equipped = true;
  bag.system.capacity.weight.value = 9.99;
  assert.deepEqual(keys(), []);
  for (const value of [10, 19.99, 20, 999999999, Number.MAX_VALUE]) {
    bag.system.capacity.weight.value = value;
    check([null]);
  }
  bag.system.capacity = { value: 35, type: 'weight', units: 'lb' }; check([null]);
  bag.system.capacity = { weight: { value: 10, units: 'kg' } }; check([null]);

  // Existing manual-panel routing and Actor OWNER requirement are retained.
  items[2].system.container = bag.id;
  saved.items = ['c'];
  await pin('c', 0); check(['c', null]);
  assert.ok(!saved.items.includes('c'));
  hud.choose({ type: 'items', slotIndex: 0 });
  await hud.toggleCandidate(actor, 'c'); check([null]);
  assert.equal(saved.items[0], 'c');
  const beforeOwner = JSON.stringify(saved), ownerWrites = writes;
  actor.isOwner = false;
  await pin('a', 0);
  assert.equal(JSON.stringify(saved), beforeOwner);
  assert.equal(writes, ownerWrites);

  console.log('PASS: progressive container slots, huge capacities, one free slot, compact legacy indices, pin/clear/drag, capacity changes and OWNER checks.');
})().catch(error => { console.error(error); process.exitCode = 1; });
