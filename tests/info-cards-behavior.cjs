'use strict';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

(async () => {
  const root = path.resolve(__dirname, '..');
  const layoutSource = fs.readFileSync(path.join(root, 'scripts', 'info-cards', 'layout.js'), 'utf8');
  const layoutUrl = `data:text/javascript;base64,${Buffer.from(layoutSource).toString('base64')}`;
  const source = fs.readFileSync(path.join(root, 'scripts', 'info-cards', 'index.js'), 'utf8').replace('./layout.js', layoutUrl);
  const url = `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
  const mod = await import(url);

  globalThis.game = { i18n: { lang: 'ru' } };
  const normalizeHexColor = (value, fallback = '#000000') => {
    const raw = String(value ?? '').trim();
    if (/^#[0-9a-f]{6}$/i.test(raw)) return raw.toLowerCase();
    if (/^#[0-9a-f]{3}$/i.test(raw)) return `#${raw[1]}${raw[1]}${raw[2]}${raw[2]}${raw[3]}${raw[3]}`.toLowerCase();
    return String(fallback).toLowerCase();
  };
  const moduleSetting = (key, fallback) => {
    assert.doesNotMatch(key, /altTokenHudNonOwner|altTokenHudHealthEstimate/, 'obsolete settings must never be read');
    return fallback;
  };

  const subsystem = mod.createInfoCardsSubsystem({
    MODULE_ID: 'dio-combat-hud',
    TOKEN_HUD_STEALTHY_FIELDS: [],
    TOKEN_RESOURCE_SLOT_ORDER: [],
    WORLD_LAYOUT_DEFAULTS: mod.INFO_CARD_LAYOUT_DEFAULTS,
    activePresetId: () => 'preset1',
    actorSummary: () => ({}),
    clampTokenHudNumber: value => Number(value) || 0,
    clone: value => structuredClone(value),
    escapeHTML: value => String(value ?? ''),
    hudNumber: value => String(value ?? ''),
    layoutSettings: () => mod.INFO_CARD_LAYOUT_DEFAULTS,
    localize: key => key,
    moduleSetting,
    movementEntries: () => [],
    normalizeHexColor,
    normalizeLayoutSettings: value => structuredClone(value),
    presetColorControlMarkup: () => '',
    subsystemSettingsCheckboxMarkup: () => '',
    subsystemSettingsFooterMarkup: () => '',
    subsystemSettingsTextMarkup: () => '',
    subsystemSettingsSelectMarkup: key => key,
    tokenConfiguredBarAttribute: () => '',
    tokenConfiguredBarData: () => null,
    tokenHudRadialStates: new Map(),
    tokenHudRootElement: () => null,
    tokenHudStealthyFieldState: () => null,
    tokenHudStealthyValueMasked: () => false,
    tokenResourceBarData: () => null,
    tokenResourceSlotFromAttribute: () => null
  });

  assert.equal(mod.INFO_CARD_LAYOUT_DEFAULTS.altTokenHudPrimaryResourceColor, '#b53a2f');
  assert.ok(subsystem.resourceIconChoices.some(entry => entry.value === 'fa-heart'));
  assert.equal(typeof subsystem.registerSettings, 'function');
  assert.equal(typeof subsystem.registerMenu, 'function');

  // The actual settings renderer and submit handler no longer offer, read or
  // overwrite the obsolete duplicate permission switches.
  const registered = [], writes = [];
  game.settings = { register: (_module, key) => registered.push(key),
    set: async (_module, key, value) => { writes.push(key); return value; } };
  game.i18n.format = key => key;
  globalThis.foundry = { applications: { api: { ApplicationV2: class {} } } };
  globalThis.document = { createElement: () => ({ innerHTML: '' }) };
  globalThis.ui = { notifications: { info() {} } };
  subsystem.registerSettings();
  assert.ok(registered.includes('customAltTokenHud'));
  assert.equal(registered.filter(key => key.startsWith('infoCardPermission')).length,12);
  assert.ok(!registered.some(key => key.startsWith('altTokenHudHealthEstimate')));
  assert.ok(!registered.some(key => key.startsWith('altTokenHudNonOwner')));
  const Settings = subsystem.getSettingsConfigClass();
  const rendered = await new Settings()._renderHTML();
  assert.match(rendered.innerHTML,/infoCardPermissionHealthValues/);
  assert.doesNotMatch(rendered.innerHTML, /NonOwnerVisibility|altTokenHudNonOwner|non-owner-visibility-grid/);
  assert.doesNotMatch(rendered.innerHTML, /[Hh]ealthEstimate|health-estimate/);
  game.user = { isGM: true };
  await Settings.handleSubmit(null, { querySelector: () => null, querySelectorAll: () => [] }, {});
  assert.deepEqual(writes, [], 'unbound form cannot rewrite stored settings');
  assert.ok(!writes.some(key => /altTokenHudNonOwner|altTokenHudHealthEstimate/.test(key)), 'submit preserves obsolete stored preferences without using or rewriting them');

  console.log('PASS: info-cards-behavior.cjs');
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
