'use strict';

// Consolidated regression suite: panels-regression.cjs
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { loadRuntimeSource } = require('./load-runtime-source.cjs');

// ---- container-capacity-slots-regression.cjs ----
{

const root = path.resolve(__dirname, '..');
const main = loadRuntimeSource(root);
const css = fs.readFileSync(path.join(root, 'styles', 'hud.css'), 'utf8');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'module.json'), 'utf8'));

assert.match(main, /containerItems:\s*\{\}/);
assert.match(main, /function containerHudSlotCount\(container\)/);
assert.match(main, /Math\.floor\(\(containerCapacityPounds\(container\) \+ 1e-9\) \/ 10\)/);
assert.match(main, /container\?\.type !== "container" \|\| !container\.system\?\.equipped/);
assert.match(main, /function containerItemCandidates\(actor, containerId\)/);
assert.match(main, /itemContainerId\(entry\.item\) === id/);
assert.match(main, /container-items:\$\{container\.id\}/);
assert.match(main, /dio-hud-item-container-marker/);
assert.match(main, /capacity\.weight/);
assert.match(main, /const panelWidth = \(manualCapacity \* 62\)/);
assert.match(css, /\.dio-hud-items \{[\s\S]*?height: 76px;[\s\S]*?overflow: visible;/);
assert.match(css, /\.dio-hud-item-scroll \{[\s\S]*?position: absolute;[\s\S]*?top: -50px;[\s\S]*?bottom: -56px;[\s\S]*?scrollbar-width: none;/);
assert.doesNotMatch(css, /dio-hud-item-scroll[\s\S]{0,300}margin-top:\s*-30px/);
assert.match(css, /\.dio-hud-item-group\.is-container \.dio-hud-item-group-backplate[\s\S]*?background:\s*var\(--dio-hud-panel\)/);
assert.match(css, /\.dio-hud-item-group\.is-container::before/);
assert.match(css, /\.dio-hud-item-group\.is-container::after/);
assert.match(main, /spellScrollTarget\(itemViewport\.scrollLeft, maxScrollLeft, slotStep, direction\)/);

const context = {
  console,
  structuredClone,
  CONFIG: {
    DND5E: {
      weightUnits: {
        lb: { conversion: 1 },
        kg: { conversion: 2.5 }
      }
    }
  },
  Hooks: { once() {}, on() {} },
  window: { addEventListener() {} },
  ui: { notifications: { warn() {} } },
  game: {
    i18n: { lang: 'en', localize: key => key },
    settings: { get() { return undefined; } },
    user: { id: 'u1' }
  }
};
vm.createContext(context);
vm.runInContext(`${main}\nglobalThis.containerSlotTest={containerHudSlotCount,containerItemCandidates,resolvedContainerItemSlots,renderImageButton,renderItems};`, context);

function item(id, type, { container=null, equipped=false, capacity=null }={}) {
  return {
    id,
    type,
    name: id,
    img: `${id}.webp`,
    sort: 0,
    system: { container, equipped, ...(capacity ? { capacity } : {}) },
    getFlag() { return undefined; }
  };
}

const bag = item('bag', 'container', { equipped: true, capacity: { count: 0, volume: { value: 0, units: 'cubicFoot' }, weight: { value: 35, units: 'lb' } } });
const metricBag = item('metric-bag', 'container', { equipped: true, capacity: { count: 0, volume: { value: 0, units: 'liter' }, weight: { value: 10, units: 'kg' } } });
const stowedBag = item('stowed', 'container', { equipped: false, capacity: { count: 0, volume: { value: 0, units: 'cubicFoot' }, weight: { value: 40, units: 'lb' } } });
const potionA = item('potion-a', 'consumable', { container: 'bag' });
const potionB = item('potion-b', 'consumable', { container: 'bag' });
const nested = item('nested', 'container', { container: 'bag', equipped: false, capacity: { count: 0, volume: { value: 0, units: 'cubicFoot' }, weight: { value: 20, units: 'lb' } } });
const nestedPotion = item('nested-potion', 'consumable', { container: 'nested' });
const loosePotion = item('loose', 'consumable');
const weapon = item('weapon', 'weapon', { container: 'bag' });
const actor = { items: new Map([bag, metricBag, stowedBag, potionA, potionB, nested, nestedPotion, loosePotion, weapon].map(i => [i.id, i])) };

assert.strictEqual(context.containerSlotTest.containerHudSlotCount(bag), 3, '35 lb should create three full 10 lb slots');
assert.strictEqual(context.containerSlotTest.containerHudSlotCount(metricBag), 2, 'D&D5e 5.3.3 metric conversion (10 kg × 2.5 lb) should create two slots');
assert.strictEqual(context.containerSlotTest.containerHudSlotCount(stowedBag), 0, 'unequipped containers must not add HUD slots');
assert.deepStrictEqual(Array.from(context.containerSlotTest.containerItemCandidates(actor, 'bag'), e => e.key).sort(), ['potion-a', 'potion-b']);


const renderedItems = context.containerSlotTest.renderItems(actor, { items: [], containerItems: {} }, { itemsOffsetX: 71, itemsOffsetY: -241, itemsSize: 100 });
assert.match(renderedItems, /dio-hud-items has-container-groups/);
assert.match(renderedItems, /dio-hud-item-scroll/);
assert.match(renderedItems, /dio-hud-item-scrollbar/);
assert.match(main, /function syncItemScrollbar\(root/);
assert.match(main, /maxScrollLeft > 1/);
assert.match(main, /dio-hud-item-scrollbar\.is-needed/);
assert.match(css, /\.dio-hud-item-scrollbar \{[\s\S]*?top: -14px;[\s\S]*?visibility: hidden;/);
assert.match(css, /\.dio-hud-item-scrollbar\.is-needed \{[\s\S]*?visibility: visible;/);
assert.match(css, /\.dio-hud-item-scroll \{[\s\S]*?-webkit-mask-image:\s*linear-gradient/);
assert.match(css, /\.dio-hud-items\.has-scroll-left \{[\s\S]*?--dio-item-edge-fade-left:\s*18px/);
assert.match(css, /\.dio-hud-items\.has-scroll-right \{[\s\S]*?--dio-item-edge-fade-right:\s*18px/);
assert.match(main, /panel\.classList\.toggle\("has-scroll-left", hasLeftFade\)/);
assert.match(main, /panel\.classList\.toggle\("has-scroll-right", hasRightFade\)/);
assert.match(renderedItems, /data-container-id="bag"/);
assert.match(renderedItems, /--dio-panel-width:348px/);

const layout = { containerItems: { bag: ['potion-a', 'nested-potion', 'potion-b'] } };
const slots = context.containerSlotTest.resolvedContainerItemSlots(actor, layout, bag, 3);
assert.strictEqual(slots[0].key, 'potion-a');
assert.strictEqual(slots[1].key, 'potion-b', 'surviving pinned items retain their order after gaps or invalid container references');
assert.strictEqual(slots[2], null, 'one free slot follows the surviving items; nested child items are not assignable to the parent');

const renderEntry = { key: 'potion-a', itemId: 'potion-a', activityId: null, item: potionA, kind: 'special', name: 'Potion A', img: 'potion-a.webp' };
const normalButton = context.containerSlotTest.renderImageButton({ entry: renderEntry, type: 'items', index: 0 });
assert.match(normalButton, /data-slot-type="items"/);
assert.match(normalButton, /data-drag-type="items"/);
const containerButton = context.containerSlotTest.renderImageButton({ entry: renderEntry, type: 'items', index: 0, slotType: 'container-items:bag', dragType: 'container-items:bag' });
assert.match(containerButton, /data-slot-type="container-items:bag"/);
assert.match(containerButton, /data-drag-type="container-items:bag"/);
}

// ---- currency-panel-regression.cjs ----
{

const root = path.resolve(__dirname, '..');
const main = loadRuntimeSource(root);
const css = fs.readFileSync(path.join(root, 'styles', 'hud.css'), 'utf8');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'module.json'), 'utf8'));
const ru = JSON.parse(fs.readFileSync(path.join(root, 'lang', 'ru.json'), 'utf8'));

assert.match(main, /moneyOffsetX:\s*0/);
assert.match(main, /moneyOffsetY:\s*0/);
assert.match(main, /moneySize:\s*100/);
assert.match(main, /\{ key: "money", fields: \["moneyOffsetX", "moneyOffsetY", "moneySize"\] \}/);
assert.match(main, /renderCurrencyPanel\(actor, settings, panelWidth\)/);
assert.match(main, /data-command="toggle-money-menu"/);
assert.match(main, /data-command="adjust-money" data-direction="-1"/);
assert.match(main, /data-command="adjust-money" data-direction="1"/);
assert.match(main, /data-command="reset-money-modifiers"/);
assert.match(main, /data-command="consolidate-money"/);
assert.match(main, /function consolidateCurrencyWallet\(wallet = \{\}\)/);
assert.match(css, /\.dio-hud-money-bank \{[\s\S]*?left:\s*-34px;[\s\S]*?top:\s*50%;[\s\S]*?border-radius:\s*999px/);
assert.strictEqual(ru.DIOHUD.Money.Consolidate, 'Конвертировать в крупные номиналы');
assert.match(main, /for \(const key of CURRENCY_KEYS\) uiState\.moneyModifiers\[key\] = "0"/);
assert.match(css, /\.dio-hud-money-position \{[\s\S]*?top:\s*calc\(100% \+ var\(--dio-money-center-shift\)\);[\s\S]*?height:\s*60px/);
assert.match(css, /\.dio-hud-money \{[\s\S]*?height:\s*60px/);
assert.match(css, /\.dio-hud-money-trigger \{[\s\S]*?grid-template-columns:\s*repeat\(5/);
assert.match(css, /\.dio-hud-money-editor \{[\s\S]*?width:\s*100%;[\s\S]*?max-width:\s*100%/);
assert.match(css, /\.dio-hud-money-coin-icon \{[\s\S]*?width:\s*20px;[\s\S]*?height:\s*20px/);
assert.doesNotMatch(css, /\.dio-hud-money:hover \.dio-hud-money-coin strong/);
assert.match(css, /dio-hud-money-flash-add/);
assert.match(css, /dio-hud-money-flash-subtract/);
assert.match(main, /triggerCurrencyValueFlash\(direction\)/);
assert.match(css, /\.dio-hud-money-position \.dio-hud-popover\.dio-hud-money-editor \{[\s\S]*?left:\s*0;[\s\S]*?top:\s*calc\(100% \+ 6px\);[\s\S]*?width:\s*100%;[\s\S]*?min-width:\s*0;[\s\S]*?max-width:\s*100%/);
assert.match(css, /\.dio-hud-money-adjust \{[\s\S]*?width:\s*28px;[\s\S]*?height:\s*28px;[\s\S]*?border-radius:\s*999px/);
assert.match(css, /\.dio-hud-money-adjust\.is-plus \{[\s\S]*?left:\s*-34px;[\s\S]*?right:\s*auto;[\s\S]*?top:\s*0;[\s\S]*?transform:\s*none/);
assert.match(css, /\.dio-hud-money-adjust\.is-minus \{[\s\S]*?left:\s*-34px;[\s\S]*?right:\s*auto;[\s\S]*?top:\s*auto;[\s\S]*?bottom:\s*0;[\s\S]*?transform:\s*none/);
assert.match(css, /\.dio-hud-money-reset \{[\s\S]*?left:\s*-68px;[\s\S]*?top:\s*50%;[\s\S]*?width:\s*28px;[\s\S]*?height:\s*28px;[\s\S]*?border-radius:\s*999px/);
assert.strictEqual(ru.DIOHUD.Money.Reset, 'Обнулить значения модификаторов');
assert.match(css, /\.dio-hud-money-coin strong \{[\s\S]*?font:\s*700 14px\/20px/);
assert.match(main, /const moneyCenterShift = \(\(76 - 60\) \/ 2\) \* moneyScale/);
assert.strictEqual(ru.DIOHUD.Settings.Presets.Groups.money, 'Панель «Деньги»');

const context = {
  console,
  structuredClone,
  CONFIG: {
    DND5E: {
      currencies: {
        pp: { conversion: 0.1, icon: 'pp.webp', label: 'PP' },
        gp: { conversion: 1, icon: 'gp.webp', label: 'GP' },
        ep: { conversion: 2, icon: 'ep.webp', label: 'EP' },
        sp: { conversion: 10, icon: 'sp.webp', label: 'SP' },
        cp: { conversion: 100, icon: 'cp.webp', label: 'CP' }
      }
    }
  },
  Hooks: { once() {}, on() {} },
  window: { addEventListener() {} },
  ui: { notifications: { warn() {}, error() {} } },
  game: {
    i18n: { lang: 'ru', localize: key => key },
    settings: { get() { return undefined; } },
    user: { id: 'u1', isGM: true }
  }
};
vm.createContext(context);
vm.runInContext(`${main}\nglobalThis.currencyPanelTest={subtractCurrencyWallet,addCurrencyWallet,consolidateCurrencyWallet,currencyWalletCopperTotal,renderCurrencyPanel};`, context);

const start = { pp:0, gp:2, ep:0, sp:2, cp:0 };
const result = context.currencyPanelTest.subtractCurrencyWallet(start, { pp:0, gp:0, ep:0, sp:3, cp:0 });
assert.deepStrictEqual(JSON.parse(JSON.stringify(result)), { pp:0, gp:1, ep:0, sp:9, cp:0 }, '2gp 2sp - 3sp must become 1gp 9sp without introducing electrum');

const fromPlatinum = context.currencyPanelTest.subtractCurrencyWallet({pp:1,gp:0,ep:0,sp:0,cp:0}, {gp:1});
assert.deepStrictEqual(JSON.parse(JSON.stringify(fromPlatinum)), { pp:0, gp:9, ep:0, sp:0, cp:0 }, 'one platinum should break directly into gold when gold is requested');

const copperChange = context.currencyPanelTest.subtractCurrencyWallet({pp:0,gp:1,ep:0,sp:0,cp:0}, {cp:1});
assert.deepStrictEqual(JSON.parse(JSON.stringify(copperChange)), { pp:0, gp:0, ep:0, sp:9, cp:9 }, '1gp - 1cp must make nearest-denomination change as 9sp 9cp, not 99cp');

const platinumCopperChange = context.currencyPanelTest.subtractCurrencyWallet({pp:1,gp:0,ep:0,sp:0,cp:0}, {cp:1});
assert.deepStrictEqual(JSON.parse(JSON.stringify(platinumCopperChange)), { pp:0, gp:9, ep:0, sp:9, cp:9 }, '1pp - 1cp should cascade change through gp, sp, and cp without introducing electrum');

const electrumCopperChange = context.currencyPanelTest.subtractCurrencyWallet({pp:0,gp:0,ep:1,sp:0,cp:0}, {cp:1});
assert.deepStrictEqual(JSON.parse(JSON.stringify(electrumCopperChange)), { pp:0, gp:0, ep:0, sp:4, cp:9 }, '1ep - 1cp should make change through silver then copper');


const lowerPayment = context.currencyPanelTest.subtractCurrencyWallet({pp:0,gp:0,ep:0,sp:10,cp:0}, {gp:1});
assert.deepStrictEqual(JSON.parse(JSON.stringify(lowerPayment)), { pp:0, gp:0, ep:0, sp:0, cp:0 }, 'lower denominations should be able to satisfy an equivalent higher-denomination subtraction');

const insufficient = context.currencyPanelTest.subtractCurrencyWallet({pp:0,gp:0,ep:0,sp:2,cp:0}, {sp:3});
assert.strictEqual(insufficient, null, 'insufficient funds must fail transactionally');

const added = context.currencyPanelTest.addCurrencyWallet(start, { sp:3 });
assert.deepStrictEqual(JSON.parse(JSON.stringify(added)), { pp:0, gp:2, ep:0, sp:5, cp:0 }, 'adding should preserve the denomination explicitly entered');

const consolidated909gp = context.currencyPanelTest.consolidateCurrencyWallet({pp:0,gp:909,ep:0,sp:0,cp:0});
assert.deepStrictEqual(JSON.parse(JSON.stringify(consolidated909gp)), {pp:90,gp:9,ep:0,sp:0,cp:0}, '909gp must consolidate to 90pp 9gp at standard D&D5e exchange rates');

const consolidatedMixed = context.currencyPanelTest.consolidateCurrencyWallet({pp:0,gp:0,ep:0,sp:16,cp:17});
assert.deepStrictEqual(JSON.parse(JSON.stringify(consolidatedMixed)), {pp:0,gp:1,ep:1,sp:2,cp:7}, 'mixed lower coins should greedily consolidate through all configured denominations');
assert.strictEqual(context.currencyPanelTest.currencyWalletCopperTotal(consolidatedMixed), context.currencyPanelTest.currencyWalletCopperTotal({pp:0,gp:0,ep:0,sp:16,cp:17}), 'consolidation must preserve exact wallet value');

const actor = { isOwner:true, system:{ currency:start } };
const panel = context.currencyPanelTest.renderCurrencyPanel(actor, {moneyOffsetX:4,moneyOffsetY:-9,moneySize:100}, 163);
assert.match(panel, /--dio-panel-width:163px/);
assert.match(panel, /--dio-money-x:4px/);
assert.match(panel, /--dio-money-y:9px/);
assert.match(panel, /--dio-money-center-shift:8px/);
assert.match(panel, />2<\/strong>/);
assert.match(panel, /data-command="consolidate-money"/);
assert.match(panel, /fa-building-columns/);
}

// ---- item-quantity-indicator-size-regression.cjs ----
{
const root = path.resolve(__dirname, '..');
const main = loadRuntimeSource(root);
const css = fs.readFileSync(path.join(root, 'styles', 'hud.css'), 'utf8');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'module.json'), 'utf8'));
const ru = JSON.parse(fs.readFileSync(path.join(root, 'lang', 'ru.json'), 'utf8'));
assert.match(main, /itemQuantityIndicatorSize:\s*100/);
assert.match(main, /\{ key: "items", fields: \["itemsOffsetX", "itemsOffsetY", "itemsSize", "itemQuantityIndicatorSize"\] \}/);
assert.match(main, /--dio-item-quantity-indicator-scale/);
assert.match(css, /\.dio-hud-item-uses \{[\s\S]*?scale\(var\(--dio-item-quantity-indicator-scale, 1\)\)/);
assert.strictEqual(ru.DIOHUD.Settings.Layout.itemQuantityIndicatorSize.Name, 'Предметы — размер индикаторов количества');
}

console.log('PASS: panels-regression.cjs');
