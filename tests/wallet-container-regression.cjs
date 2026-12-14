'use strict';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { loadRuntimeSource } = require('./load-runtime-source.cjs');

const root = path.resolve(__dirname, '..');
const main = loadRuntimeSource(root);
const hud = fs.readFileSync(path.join(root, 'scripts', 'main-hud', 'index.js'), 'utf8');
const state = fs.readFileSync(path.join(root, 'scripts', 'main-hud', 'state.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'styles', 'hud.css'), 'utf8');
const ru = JSON.parse(fs.readFileSync(path.join(root, 'lang', 'ru.json'), 'utf8'));
const en = JSON.parse(fs.readFileSync(path.join(root, 'lang', 'en.json'), 'utf8'));

assert.match(main, /const WALLET_CONTAINER_FLAG = "walletContainerId"/);
assert.match(main, /function walletContainerForActor\(actor\)/);
assert.match(main, /item\?\.type === "container" \? item : null/);
assert.match(main, /function toggleWalletContainerBinding\(item\)/);
assert.match(main, /actor\.setFlag\(MODULE_ID, WALLET_CONTAINER_FLAG, String\(item\.id\)\)/);
assert.match(main, /actor\.unsetFlag\(MODULE_ID, WALLET_CONTAINER_FLAG\)/);

// DnD5e ApplicationV2 container sheets receive a third state toggle beside the
// system's identified/equipped controls without patching the sheet class.
assert.match(main, /function decorateWalletContainerItemSheet\(app\)/);
assert.match(main, /item\?\.documentName !== "Item" \|\| item\?\.type !== "container"/);
assert.match(main, /"header-control", "pseudo-header-control", "state-toggle"/);
assert.match(main, /"fa-wallet"/);
assert.match(main, /decorateWalletContainerItemSheet\(app\)/);
assert.match(main, /data-dio-wallet-container-toggle/);

// HUD money source is session-local and resets when the displayed Actor changes.
assert.match(state, /moneySourceActor:\s*null/);
assert.match(state, /moneyRenderedSource:\s*null/);
assert.match(main, /button\.dataset\.actorUuid !== actor\.uuid/);
assert.match(hud, /function currencyCommandSource\(actor\)/);
assert.match(state, /moneyWalletMode:\s*false/);
assert.match(hud, /function currencySourceForActor\(actor\)/);
assert.match(hud, /uiState\.moneyWalletMode \? wallet : actor/);
assert.match(hud, /data-command="toggle-wallet-currency"/);
assert.match(hud, /const currencySource = currencySourceForActor\(actor\)/);
assert.match(hud, /applyCurrencyAdjustment\(currencySource, direction, uiState\.moneyModifiers\)/);
assert.match(hud, /consolidateActorCurrency\(currencySource\)/);

const walletMarkup = hud.indexOf('data-command="toggle-wallet-currency"');
const bankMarkup = hud.indexOf('data-command="consolidate-money"', walletMarkup);
assert.ok(walletMarkup >= 0 && bankMarkup > walletMarkup, 'wallet button should render immediately before bank control');
assert.match(css, /\.dio-hud-money-wallet[\s\S]*?left:\s*-68px;/);
assert.match(css, /\.dio-hud-money-bank[\s\S]*?left:\s*-34px;/);
assert.match(css, /\.dio-hud-money-wallet\.is-active/);

assert.equal(ru.DIOHUD.Money.Wallet, 'Кошель');
assert.equal(ru.DIOHUD.Money.WalletUnassigned, 'Кошель не назначен');
assert.equal(ru.DIOHUD.Money.SetWallet, 'Назначить контейнер кошелем');
assert.equal(en.DIOHUD.Money.Wallet, 'Wallet');

console.log('PASS: wallet container binding and HUD currency-source regression checks.');
