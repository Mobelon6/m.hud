'use strict';

// Consolidated regression suite: inventory-equipment-regression.cjs
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { loadRuntimeSource } = require('./load-runtime-source.cjs');

// ---- equipment-menu-regression.cjs ----
{

const root = path.resolve(__dirname, "..");
const main = loadRuntimeSource(root);
const css = fs.readFileSync(path.join(root, "styles", "hud.css"), "utf8");
const ru = JSON.parse(fs.readFileSync(path.join(root, "lang", "ru.json"), "utf8"));
const manifest = JSON.parse(fs.readFileSync(path.join(root, "module.json"), "utf8"));


// Main hand remains weapon-only; off hand additionally accepts DnD5e shields.
const weaponBlock = main.match(/function weaponCandidates\(actor\) \{[\s\S]*?\n\}/);
assert.ok(weaponBlock, "weaponCandidates should exist");
assert.match(weaponBlock[0], /item\.type === "weapon"/);
assert.doesNotMatch(weaponBlock[0], /equipment/);
const shieldBlock = main.match(/function isShieldEquipment\(item\) \{[\s\S]*?\n\}/);
assert.ok(shieldBlock, "isShieldEquipment should exist");
assert.match(shieldBlock[0], /item\?\.type !== "equipment"/);
assert.match(shieldBlock[0], /equipmentType === "shield"/);
const handBlock = main.match(/function handCandidates\(actor, hand\) \{[\s\S]*?\n\}/);
assert.ok(handBlock, "handCandidates should exist");
assert.match(handBlock[0], /item\?\.type === "weapon"/);
assert.match(handBlock[0], /hand === "off" && isShieldEquipment\(item\)/);

// Equipment menu is intentionally restricted to DnD5e equipment Items.
assert.match(main, /function equipmentCandidates\(actor\)/);
const equipmentBlock = main.match(/function equipmentCandidates\(actor\) \{[\s\S]*?\n\}/);
assert.ok(equipmentBlock, "equipmentCandidates should exist");
assert.match(equipmentBlock[0], /item\?\.type === "equipment"/);
assert.doesNotMatch(equipmentBlock[0], /weapon|consumable/);
assert.match(main, /function equipmentItemCanAttune\(item\)/);
assert.match(main, /Boolean\(item\?\.system\?\.attunement\)/);
assert.match(main, /"system\.equipped": !item\.system\.equipped/);
assert.match(main, /"system\.attuned": !item\.system\.attuned/);

// Trigger and menu geometry/behavior.
assert.match(main, /class="dio-hud-equipment-trigger/);
assert.match(main, /data-command="toggle-equipment-menu"/);
assert.match(main, /function equipmentMenuAnchorFromElement/);
assert.match(main, /elementRect\.right/);
assert.match(main, /elementRect\.top/);
assert.match(main, /class="dio-hud-equipment-menu/);
assert.match(main, /data-command="toggle-equipment-equipped"/);
assert.match(main, /data-command="toggle-equipment-attuned"/);
assert.match(main, /data-command="use-equipment-item"/);
assert.match(main, /function equipmentItemUsable\(item\)/);
assert.match(main, /insideEquipmentMenu/);
assert.match(main, /equipmentTrigger/);
assert.match(main, /uiState\.equipmentMenu = false/);

// Equipment state rerenders must preserve the list scroll position.
assert.match(main, /equipmentMenuScrollTop:\s*0/);
assert.match(main, /equipmentList\.scrollTop/);
assert.match(main, /uiState\.equipmentMenuScrollTop = equipmentList\.scrollTop/);

// Attunement/configuration control must render before equip/unequip.
const menuBlock = main.match(/function renderEquipmentMenu\(actor\) \{[\s\S]*?\n\}/);
assert.ok(menuBlock, "renderEquipmentMenu should exist");
assert.ok(menuBlock[0].indexOf('data-command="toggle-equipment-attuned"') < menuBlock[0].indexOf('data-command="toggle-equipment-equipped"'));

assert.match(css, /\.dio-hud-equipment-trigger[\s\S]*left:\s*22px;[\s\S]*top:\s*322px;/);
assert.match(css, /\.dio-hud-equipment-trigger\.is-active[\s\S]*border-color:\s*var\(--dio-hud-accent\)/);
assert.match(css, /\.dio-hud-equipment-menu[\s\S]*z-index:\s*100200/);
assert.match(css, /\.dio-hud-equipment-menu\.is-anchored[\s\S]*transform:\s*translate\(0, -100%\)/);
assert.match(css, /\.dio-hud-equipment-list[\s\S]*flex-direction:\s*column/);
assert.match(css, /\.dio-hud-equipment-list[\s\S]*overflow-y:\s*auto/);
assert.match(css, /button\.dio-hud-equipment-name\.is-usable[\s\S]*cursor:\s*pointer/);

assert.equal(ru.DIOHUD.Equipment, "Экипировка");
assert.equal(ru.DIOHUD.EquipmentMenu.Equip, "Экипировать");
assert.equal(ru.DIOHUD.EquipmentMenu.Attune, "Настроиться на предмет");
}

// ---- inventory-routing-hand-equipment-regression.cjs ----
{

const root = path.resolve(__dirname, "..");
const main = loadRuntimeSource(root);
const manifest = JSON.parse(fs.readFileSync(path.join(root, "module.json"), "utf8"));


// Item strip and chooser are consumable-only.
const itemCandidates = main.match(/function itemCandidates\(actor\) \{[\s\S]*?\n\}/);
assert.ok(itemCandidates, "itemCandidates should exist");
assert.match(itemCandidates[0], /item\?\.type === "consumable"/);
assert.doesNotMatch(itemCandidates[0], /"equipment"|"weapon"|"tool"/);
assert.match(main, /if \(uiState\.chooser\.type === "items"\) return itemCandidates\(actor\)/);

// Equipment quick menu is equipment-only. Main hand is weapon-only; off hand also accepts shield equipment.
const equipmentCandidates = main.match(/function equipmentCandidates\(actor\) \{[\s\S]*?\n\}/);
assert.ok(equipmentCandidates, "equipmentCandidates should exist");
assert.match(equipmentCandidates[0], /item\?\.type === "equipment"/);
const weaponCandidates = main.match(/function weaponCandidates\(actor\) \{[\s\S]*?\n\}/);
assert.ok(weaponCandidates, "weaponCandidates should exist");
assert.match(weaponCandidates[0], /item\.type === "weapon"/);
const shieldPredicate = main.match(/function isShieldEquipment\(item\) \{[\s\S]*?\n\}/);
assert.ok(shieldPredicate, "isShieldEquipment should exist");
assert.match(shieldPredicate[0], /item\?\.type !== "equipment"/);
assert.match(shieldPredicate[0], /item\.system\?\.type\?\.value/);
assert.match(shieldPredicate[0], /equipmentType === "shield"/);
const handCandidates = main.match(/function handCandidates\(actor, hand\) \{[\s\S]*?\n\}/);
assert.ok(handCandidates, "handCandidates should exist");
assert.match(handCandidates[0], /item\?\.type === "weapon"/);
assert.match(handCandidates[0], /hand === "off" && isShieldEquipment\(item\)/);
assert.match(main, /if \(uiState\.chooser\.type === "hand"\) return handCandidates\(actor, uiState\.chooser\.hand\)/);

// Usable equipment names run through the same HUD-use pipeline and expose a command.
assert.match(main, /function equipmentItemUsable\(item\)/);
assert.match(main, /getActivities\(item\)/);
assert.match(main, /runHudUse\("equipment"/);
assert.match(main, /data-command="use-equipment-item"/);

// Hand layout changes are synchronized to DnD5e system.equipped state.
assert.match(main, /const previousHands = \{ \.\.\.layout\.hands \}/);
assert.match(main, /if \(handsChanged\)[\s\S]*?await syncHandEquipmentStates\(actor, previousHands, layout\.hands\)/);
assert.match(main, /async function syncHandEquipmentStates\(actor, previousHands, nextHands\)/);
assert.match(main, /async function setHandItemEquipped\(item, equipped\)/);
assert.match(main, /await setHandItemEquipped\(item, false\)/);
assert.match(main, /await setHandItemEquipped\(item, true\)/);
assert.match(main, /const handEquippable = item\?\.type === "weapon" \|\| isShieldEquipment\(item\)/);
}

// ---- sheet-hand-equipment-sync-regression.cjs ----
{

const root = path.resolve(__dirname, "..");
const main = loadRuntimeSource(root);
const manifest = JSON.parse(fs.readFileSync(path.join(root, "module.json"), "utf8"));


// Module-originated item updates carry a hook option so bidirectional sync cannot recurse.
assert.match(main, /const HAND_EQUIPMENT_SYNC_OPTION = "dioCombatHudHandEquipmentSync"/);
assert.match(main, /item\.update\(\{ "system\.equipped": Boolean\(equipped\) \}, \{ \[HAND_EQUIPMENT_SYNC_OPTION\]: true \}\)/);
assert.match(main, /!operation\?\.\[HAND_EQUIPMENT_SYNC_OPTION\]/);

// Sheet update hooks recognize both nested and flattened system.equipped changes.
assert.match(main, /function itemEquippedChangeValue\(changes\)/);
assert.match(main, /hasOwnProperty\.call\(changes, "system\.equipped"\)/);
assert.match(main, /hasOwnProperty\.call\(changes\.system, "equipped"\)/);
assert.match(main, /queueActorHandEquipmentReconcile\(actor, \{ itemId: item\.id, itemDocument: item, equipped \}\)/);

// Shield -> off hand and shield/two-handed mutual exclusion.
const reconcile = main.match(/async function reconcileActorHandsFromItemEquipmentChange\(actor, itemId, equipped\) \{[\s\S]*?\n\}/);
assert.ok(reconcile, "sheet hand reconciliation function should exist");
assert.match(reconcile[0], /if \(isShieldEquipment\(item\)\)/);
assert.match(reconcile[0], /if \(isTwoHanded\(mainItem\)\) next\.main = null/);
assert.match(reconcile[0], /next\.off = item\.id/);
assert.match(reconcile[0], /if \(isTwoHanded\(item\)\)/);
assert.match(reconcile[0], /next\.main = item\.id/);
assert.match(reconcile[0], /next\.off = null/);
assert.match(reconcile[0], /candidate\.type === "weapon" && isTwoHanded\(candidate\)/);
assert.match(reconcile[0], /if \(isShieldEquipment\(candidate\)\)/);

// A newly equipped second one-handed weapon claims the off hand.
assert.match(reconcile[0], /next\.off = item\.id/);
assert.match(reconcile[0], /otherEquippedOneHandedWeapon\(actor, \[item\.id, next\.off\]\)/);

// Existing equipped sheet state is adopted on the first HUD render without forcing unequips.
assert.match(main, /async function reconcileActorHandsFromCurrentEquipment\(actor\)/);
assert.match(main, /async function persistHandLayoutOnly\(actor, nextHands\)/);
assert.match(main, /ensureActorHandEquipmentBootstrap\(actor\);/);
assert.match(main, /const handEquipmentReconcileQueues = new Map\(\)/);


// Execute the reconciliation helpers with minimal Actor/Item mocks so the
// conflict rules are verified as behavior rather than source text alone.
const ru = JSON.parse(fs.readFileSync(path.join(root, "lang", "ru.json"), "utf8"));
const en = JSON.parse(fs.readFileSync(path.join(root, "lang", "en.json"), "utf8"));
const lookup = (data, key) => key.split(".").reduce((value, part) => value?.[part], data);
const context = {
  console,
  structuredClone,
  Hooks: { once() {}, on() {} },
  window: { addEventListener() {} },
  ui: { notifications: { warn() {} } },
  game: {
    i18n: { lang: "en", localize: key => lookup(en, key) || lookup(ru, key) || key },
    settings: { get() { return undefined; } },
    user: { id: "u1" }, actors: new Map()
  }
};
vm.createContext(context);
vm.runInContext(`${main}\nglobalThis.handSyncTest={reconcileActorHandsFromItemEquipmentChange,reconcileActorHandsFromCurrentEquipment,actorLayout};`, context);

function mockItem(id, type, { equipped = true, shield = false, twoHanded = false } = {}) {
  return {
    id,
    type,
    name: id,
    isOwner: true,
    system: {
      equipped,
      type: { value: shield ? "shield" : "" },
      properties: new Set(twoHanded ? ["two"] : [])
    },
    getFlag() { return undefined; },
    updateCalls: [],
    async update(changes, options = {}) {
      this.updateCalls.push({ changes, options });
      if (Object.prototype.hasOwnProperty.call(changes, "system.equipped")) this.system.equipped = changes["system.equipped"];
    }
  };
}

function mockActor(items, hands = { main: null, off: null }) {
  const map = new Map(items.map(item => [item.id, item]));
  let layout = { version: 4, actions: { action: [], bonus: [], reaction: [], special: [] }, actionExcluded: { action: [], bonus: [], reaction: [], special: [] }, items: [], resources: [], hands: { ...hands } };
  const actor = {
    id: `actor-${Math.random()}`,
    name: "Test Actor",
    isOwner: true,
    items: map,
    getFlag(_module, key) { return key === "layout" ? structuredClone(layout) : undefined; },
    async setFlag(_module, key, value) { if (key === "layout") layout = structuredClone(value); },
    readHands() { return structuredClone(layout.hands); }
  };
  context.game.actors.set(actor.id, actor);
  return actor;
}

(async () => {
  {
    const greatsword = mockItem("greatsword", "weapon", { twoHanded: true });
    const shield = mockItem("shield", "equipment", { shield: true });
    const actor = mockActor([greatsword, shield], { main: greatsword.id, off: null });
    await context.handSyncTest.reconcileActorHandsFromItemEquipmentChange(actor, shield.id, true);
    assert.deepStrictEqual(actor.readHands(), { main: null, off: shield.id });
    assert.strictEqual(greatsword.system.equipped, false, "shield should unequip the active two-handed weapon");
    assert.strictEqual(shield.system.equipped, true);
  }

  {
    const sword = mockItem("sword", "weapon");
    const greatsword = mockItem("greatsword", "weapon", { twoHanded: true });
    const shield = mockItem("shield", "equipment", { shield: true });
    const actor = mockActor([sword, greatsword, shield], { main: sword.id, off: shield.id });
    await context.handSyncTest.reconcileActorHandsFromItemEquipmentChange(actor, greatsword.id, true);
    assert.deepStrictEqual(actor.readHands(), { main: greatsword.id, off: null });
    assert.strictEqual(sword.system.equipped, false, "two-handed weapon should replace the former main-hand weapon");
    assert.strictEqual(shield.system.equipped, false, "two-handed weapon should unequip the shield");
  }

  {
    const sword1 = mockItem("sword1", "weapon");
    const sword2 = mockItem("sword2", "weapon");
    const shield = mockItem("shield", "equipment", { shield: true });
    const actor = mockActor([sword1, sword2, shield], { main: sword1.id, off: shield.id });
    await context.handSyncTest.reconcileActorHandsFromItemEquipmentChange(actor, sword2.id, true);
    assert.deepStrictEqual(actor.readHands(), { main: sword1.id, off: sword2.id });
    assert.strictEqual(shield.system.equipped, false, "newly equipped second weapon should displace the off-hand shield");
    assert.strictEqual(sword1.system.equipped, true);
    assert.strictEqual(sword2.system.equipped, true);
  }

  {
    const sword = mockItem("sword", "weapon");
    const shield = mockItem("shield", "equipment", { shield: true });
    const actor = mockActor([sword, shield]);
    await context.handSyncTest.reconcileActorHandsFromCurrentEquipment(actor);
    assert.deepStrictEqual(actor.readHands(), { main: sword.id, off: shield.id });
    assert.strictEqual(sword.updateCalls.length, 0, "bootstrap should not rewrite already-equipped items");
    assert.strictEqual(shield.updateCalls.length, 0, "bootstrap should be non-destructive");
  }

  {
    const sword = mockItem("sword", "weapon");
    const shield = mockItem("shield", "equipment", { shield: true, equipped: false });
    const actor = mockActor([sword, shield], { main: sword.id, off: shield.id });
    await context.handSyncTest.reconcileActorHandsFromItemEquipmentChange(actor, shield.id, false);
    assert.deepStrictEqual(actor.readHands(), { main: sword.id, off: null });
  }

})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
}

console.log('PASS: inventory-equipment-regression.cjs');
