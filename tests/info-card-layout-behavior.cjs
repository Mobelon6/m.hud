'use strict';
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const { loadInfoCardsSource } = require('./load-runtime-source.cjs');
const main = fs.readFileSync(path.join(__dirname, '../scripts/main.js'), 'utf8');
const groupHelpers = main.slice(main.indexOf('function isDnd5eGroupActor('), main.indexOf('function groupActorSourceEntry('));

function model({ width = 1280, height = 800, badge = false, sidebar = null } = {}) {
  const settings = { customAltTokenHud: true }, frames = new Map();
  const counts = { html: 0, measures: 0, observers: 0, summaries: 0, skills: 0 };
  let serial = 0, pan = { x: 0, y: 0 };
  class Element {
    constructor() {
      this.children = []; this.style = {}; this.dataset = {}; this.attrs = {}; this.hidden = false;
      const classes = new Set();
      this.classList = { add: x => classes.add(x), toggle(x, active) { active ? classes.add(x) : classes.delete(x); }, contains: x => classes.has(x) };
    }
    get isConnected() { return this === body || Boolean(this.parent?.isConnected); }
    append(...nodes) { for (const node of nodes) this.appendChild(node); }
    appendChild(node) { node.remove(); this.children.push(node); node.parent = this; }
    remove() { if (this.parent) this.parent.children.splice(this.parent.children.indexOf(this), 1); this.parent = null; }
    setAttribute(k, v) { this.attrs[k] = v; }
    set innerHTML(v) { counts.html++; this.html = v; }
    get innerHTML() { return this.html; }
    getBoundingClientRect() {
      counts.measures++;
      const left = parseFloat(this.style.left) || 0, top = parseFloat(this.style.top) || 0;
      const w = Math.min(180, parseFloat(this.style.maxWidth) || 180), h = 80;
      return { left, top, width: w, height: h, right: left + w, bottom: top + h };
    }
    querySelectorAll() {
      if (!badge || !this.html?.includes('dio-alt-token-legendary-outer')) return [];
      return [{ getBoundingClientRect: () => { const r = this.getBoundingClientRect(); return { left: r.left + 8, top: r.top - 12, right: r.right - 8, bottom: r.top + 6 }; } }];
    }
  }
  const body = new Element();
  const document = { body, createElement: () => new Element(), createElementNS: () => new Element(),
    documentElement: { clientWidth: width, clientHeight: height }, getElementById: id => id === 'sidebar' && sidebar ? { getBoundingClientRect: () => sidebar } : null };
  const tokens = [];
  const canvas = { ready: true, scene: {tokens: new Map()}, tokens: { placeables: tokens, highlightObjects: true, get: id => tokens.find(t => t.id === id) },
    stage: { toGlobal: p => ({ x: p.x + pan.x, y: p.y + pan.y }) },
    app: { canvas: { getBoundingClientRect: () => ({ left: 0, top: 0, right: width, bottom: height, width, height }) }, renderer: { screen: { width, height } } } };
  canvas.activeLayer = canvas.tokens;
  const game = { user: { isGM: false }, actors: new Map(), i18n: { lang: 'ru' }, modules: new Map(), settings: { get: () => true } };
  const deps = { MODULE_ID: 'dio-combat-hud', TOKEN_HUD_STEALTHY_FIELDS: [{ kind: 'stealth' }, { kind: 'perception' }],
    TOKEN_RESOURCE_SLOT_ORDER: ['primary', 'secondary', 'tertiary'], WORLD_LAYOUT_DEFAULTS: {},
    activePresetId: () => 'preset1', actorSummary: () => { counts.summaries++; return { classTooltip: 'Wizard 7' }; },
    clampTokenHudNumber: (n, lo, hi, fallback) => Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : fallback,
    clone: structuredClone, escapeHTML: v => String(v ?? '').replaceAll('<', '&lt;'), hudNumber: n => String(n),
    layoutSettings: () => ({}), localize: key => key, moduleSetting: (key, fallback) => { if (key.startsWith('altTokenHudNonOwner') || key.startsWith('altTokenHudHealthEstimate')) throw Error('Legacy card setting was read'); return settings[key] ?? fallback; },
    movementEntries: () => [{ label: 'walk', icon: 'fa-person-walking', value: 30, unit: 'ft' }],
    normalizeHexColor: (v, fallback) => v || fallback,
    tokenConfiguredBarAttribute: (t, i) => t.barAttrs ? t.barAttrs[i] : i === 0 ? 'attributes.hp' : '',
    tokenConfiguredBarData: (t, i) => t.barData ? t.barData[i] : i === 0 && t.actor ? { value: t.actor.system.attributes.hp.value, max: 100 } : null,
    tokenResourceSlotFromAttribute: attr => /^resources\.(primary|secondary|tertiary)$/.exec(attr)?.[1] ?? null,
    tokenResourceBarData: () => { throw Error('Unconfigured resource was requested'); },
    tokenHudRadialStates: new Map(), tokenHudRootElement: () => null,
    tokenHudStealthyFieldState: () => { counts.skills++; return { actor: {}, value: 99, passive: false }; }, tokenHudStealthyValueMasked: (_actor, _kind, _passive, token) => {
      assert.ok(token && tokens.includes(token), 'Stealthy privacy requires exact visible token scope');
      return true;
    } };
  const context = vm.createContext({ console, assert, document, canvas, game, deps, window: { innerWidth: width, innerHeight: height },
    CONST: { TOKEN_DISPLAY_MODES: { NONE: 0, CONTROL: 10, OWNER_HOVER: 20, HOVER: 30, OWNER: 40, ALWAYS: 50 } },
    PIXI: { Point: class { constructor(x, y) { this.x = x; this.y = y; } } },
    ResizeObserver: class { constructor(fn) { this.fn = fn; counts.observers++; } observe() {} disconnect() { counts.observers--; } },
    requestAnimationFrame: fn => { frames.set(++serial, fn); return serial; }, cancelAnimationFrame: id => frames.delete(id) });
  vm.runInContext('function collectionContents(c) { return Array.isArray(c) ? c : c?.contents ?? []; }\n' + groupHelpers
    + '\nObject.assign(deps, { isDnd5eGroupActor, groupActorMemberActors });\n' + loadInfoCardsSource() + '\nglobalThis.api = createInfoCardsSubsystem(deps);', context);
  const add = (id, x = 600, y = 380, size = 60) => {
    const t = { id, w: size, h: size, mesh: {}, isVisible: true, hover: true,
      document: { x: x - size / 2, y: y - size / 2, name: id, displayName: 30, displayBars: 30, isOwner: false },
      actor: { level: 0, isOwner: false, testUserPermission(user, permission) { assert.ok(['LIMITED', 'OBSERVER', 'OWNER'].includes(permission)); return user.isGM || this.level >= ({LIMITED:1,OBSERVER:2,OWNER:3}[permission]); }, system: { attributes: { hp: { value: 47 }, ac: { value: 17 } }, resources: { legact: { value: 2, max: 3 } } } } };
    Object.assign(t.document, {id, parent: canvas.scene, object: t});
    canvas.scene.tokens.set(id,t.document);
    tokens.push(t); return t;
  };
  const cards = () => body.children[0]?.children[1]?.children ?? [];
  const lines = () => body.children[0]?.children[0]?.children ?? [];
  const tick = () => { const batch = [...frames.values()]; frames.clear(); batch.forEach(fn => fn()); };
  return { api: context.api, layout: vm.runInContext('layoutInfoCards', context), add, cards, lines, tick, frames, settings, game, canvas, counts,
    pan: (x, y) => { pan = { x, y }; } };
}

// A same-id replacement must not inherit stale content or hover.
{
  const m = model(), old = m.add('same-id');
  m.api.onHover(old,true);
  const oldCard=m.cards()[0];
  const fresh=m.add('same-id');
  fresh.document.name='replacement';
  m.canvas.tokens.placeables.splice(0,1);
  m.api.scheduleRefresh({refreshContent:false});m.tick();
  assert.equal(m.cards().length,0);
  m.api.onHover(old.document,true);
  assert.equal(m.cards().length,0);
  m.api.onHover(fresh,true);
  assert.equal(m.cards().length,1);
  assert.notEqual(m.cards()[0],oldCard);
  assert.match(m.cards()[0].innerHTML,/replacement/);
  m.api.onHover(old,false);
  m.api.onTokenDeleted(old.document);
  m.tick();
  assert.equal(m.cards().length,1);
  m.api.onHighlight(true);
  const replacement=m.add('same-id');
  replacement.document.name='new canonical';
  m.canvas.tokens.placeables.splice(0,1);
  m.api.scheduleRefresh({refreshContent:false});m.tick();
  assert.match(m.cards()[0].innerHTML,/new canonical/);
  assert.doesNotMatch(m.cards()[0].innerHTML,/replacement/);
  replacement.actor={...replacement.actor,system:{...replacement.actor.system,attributes:{hp:{value:81},ac:{value:17}}}};
  m.api.scheduleRefresh({refreshContent:false});m.tick();
  assert.match(m.cards()[0].innerHTML,/width:81%/);
  m.api.onHighlight(false);
  assert.equal(m.cards().length,0);
  m.api.onHover(replacement,true);
  m.canvas.scene.tokens.delete(replacement.id);
  m.api.onTokenDeleted(replacement.document);
  assert.equal(m.cards().length,0);
  assert.equal(m.frames.size,0);
}

// Full native display-mode matrix at None/Limited/Observer/Owner, controlled or
// not, hover or Alt. Prototype defaults and obsolete Dio switches cannot override it.
let permissionCases = 0;
for (const level of [0, 1, 2, 3]) {
  const m = model(), t = m.add('public');
  t.actor.level = level; t.actor.isOwner = t.document.isOwner = level === 3;
  t.actor.prototypeToken = { displayName: 50, displayBars: 50 };
  m.settings.altTokenHudNonOwnerShowName = true;
  m.settings.altTokenHudNonOwnerShowAC = true;
  const allowed = mode => mode === 50 || mode === 30 || ([20, 40].includes(mode) && level === 3) || (mode === 10 && t.controlled);
  for (const alt of [false, true]) for (const controlled of [false, true]) {
    t.controlled = controlled;
    for (const nameMode of [0, 10, 20, 30, 40, 50]) for (const barsMode of [0, 10, 20, 30, 40, 50]) {
      t.document.displayName = nameMode; t.document.displayBars = barsMode;
      m.api.onHover(t, true); m.api.onHighlight(alt);
      const card = m.cards()[0], html = card.innerHTML || '';
      const name = allowed(nameMode), resources = allowed(barsMode), details = level >= 2;
      assert.equal(card.hidden, !(name || resources || details), `level ${level}, name ${nameMode}, bars ${barsMode}, control ${controlled}, Alt ${alt}`);
      if (!card.hidden) {
        assert.equal(html.includes('<strong>public</strong>'), Boolean(name));
        assert.equal(html.includes('Wizard 7'), details, 'identity is independent of name visibility');
        assert.equal(html.includes('DIOHUD.AC'), details);
        assert.equal(html.includes('fa-person-walking'), details);
        assert.equal(html.includes('dio-alt-token-legendary-outer'), details);
        assert.equal(html.includes('47 / 100'), Boolean(resources && level === 3));
        assert.equal(html.includes('width:47%'), Boolean(resources), 'all permitted HP uses the same fill');
        assert.doesNotMatch(html, /health-estimate|ранен|невредим/);
      }
      permissionCases++;
    }
  }
  if (level < 2) assert.equal(m.counts.summaries, 0, 'Actor details are never collected below Observer');
  m.api.onCanvasTearDown(); assert.equal(m.cards().length, 0); assert.equal(m.frames.size, 0); assert.equal(m.counts.observers, 0);
}
assert.equal(permissionCases, 576);

// Local availability probe never returns actual values, IDs or hidden-token records.
{
  const m = model(), t = m.add('probe-secret');
  for (const field of ['Name','HealthBar','HealthValues','AC','LegendaryActions']) m.settings['infoCardPermission'+field] = 'visible';
  const available = m.api.inspectAvailability(t.id);
  assert.equal(available.fields.HealthValues.rendered,true);
  assert.equal(available.fields.AC.rendered,true);
  assert.equal(available.fields.LegendaryActions.rendered,true);
  assert.doesNotMatch(JSON.stringify(available),/probe-secret|47|100/);
  t.barData = [{value:null,max:100},null];
  t.actor.system.attributes.ac.value = null;
  t.actor.system.resources.legact = {max:3,value:null};
  const missing = m.api.inspectAvailability(t.id);
  assert.equal(missing.fields.HealthValues.permitted,true);
  assert.equal(missing.fields.HealthValues.rendered,false);
  assert.equal(missing.fields.AC.rendered,false);
  assert.equal(missing.fields.LegendaryActions.rendered,false);
  t.document.hidden = true;
  assert.equal(m.api.inspectAvailability(t.id),null);
  assert.equal(m.api.inspectAvailability('missing'),null);
}

// Explicit world policy overrides native name/bar display without changing Actor ownership.
{
  const m = model(), t = m.add('foreign');
  t.document.displayName = t.document.displayBars = 0;
  m.settings.infoCardPermissionName = 'visible';
  m.settings.infoCardPermissionHealthBar = 'none';
  m.settings.infoCardPermissionHealthValues = 'visible';
  m.settings.infoCardPermissionAC = 'limited';
  m.api.onHover(t,true);
  let html = m.cards()[0].innerHTML;
  assert.ok(html.includes('<strong>foreign</strong>'));
  assert.ok(html.includes('47 / 100'));
  assert.ok(!html.includes('width:47%'));
  assert.ok(!html.includes('DIOHUD.AC'));
  t.actor.level = 1;
  m.api.scheduleRefresh({refreshContent:true});m.tick();
  html = m.cards()[0].innerHTML;
  assert.ok(html.includes('DIOHUD.AC'));
  m.settings.infoCardPermissionHealthBar = 'visible';
  m.settings.infoCardPermissionHealthValues = 'none';
  m.api.scheduleRefresh({refreshContent:true});m.tick();
  html = m.cards()[0].innerHTML;
  assert.ok(html.includes('width:47%'));
  assert.ok(!html.includes('47 / 100'));
  t.document.hidden = true;
  m.api.scheduleRefresh({refreshContent:true});m.tick();
  assert.equal(m.cards().length,0);
  assert.equal(t.actor.isOwner,false);
}

{
  const m = model(), t = m.add('owner-health');
  t.actor.level = 3; t.actor.isOwner = true;
  m.api.onHover(t, true); assert.match(m.cards()[0].innerHTML, /47 \/ 100/);
  // Both levels retain Observer details and permitted bars: a separate snapshot
  // bit must invalidate numeric HP when Owner is revoked during a position pass.
  t.actor.level = 2; t.actor.isOwner = false;
  m.api.onWindowResize(); m.tick();
  assert.match(m.cards()[0].innerHTML, /Wizard 7/);
  assert.match(m.cards()[0].innerHTML, /width:47%/);
  assert.doesNotMatch(m.cards()[0].innerHTML, /47 \/ 100|title="[^"]*47|aria-valuenow/);
  t.actor.level = 3; m.api.scheduleRefresh({ refreshContent: false }); m.tick();
  assert.match(m.cards()[0].innerHTML, /47 \/ 100/, 'Owner grant also invalidates numeric HP');
  t.document.displayBars = 0; m.game.user.isGM = true; m.api.syncSetting();
  assert.doesNotMatch(m.cards()[0].innerHTML, /47 \/ 100|width:47%/, 'GM does not bypass native bar display policy');
  t.document.displayBars = 30; t.actor.system.attributes.hp.value = 0;
  m.game.user.isGM = false; t.actor.level = 0; m.api.syncSetting();
  assert.match(m.cards()[0].innerHTML, /width:0%/); assert.doesNotMatch(m.cards()[0].innerHTML, /0 \/ 100/);
  m.api.onCanvasTearDown();
}

// Exercise the actual main.js Group member resolver and the card renderer. A
// Group has no creature schema; touching the ordinary adapters would throw.
{
  const m = model(), t = m.add('Group');
  m.game.modules.set('stealthy', { active: true });
  const member = (id, level, name = id) => ({ id, type: 'character', name, img: `portraits/${id}.webp`, level,
    testUserPermission(user, permission) { assert.equal(permission, 'LIMITED'); return user.isGM || this.level >= 1; } });
  const alice = member('alice', 1, 'Alice <Mage>'), privateMember = member('secret', 0), bob = member('bob', 2);
  m.game.actors.set('bob', bob);
  t.actor.type = 'group'; t.actor.level = 2;
  t.actor.system = { members: [{ actor: alice }, { actor: privateMember }, { actor: 'bob' },
    { actor: alice }, { actor: null }, { actor: 'deleted' }, { actor: { id: 'nested', type: 'group' } }] };
  m.api.onHover(t, true);
  let html = m.cards()[0].innerHTML;
  assert.match(html, /Alice &lt;Mage>/); assert.match(html, /portraits\/alice.webp/); assert.match(html, />bob</);
  assert.equal((html.match(/Alice/g) ?? []).length, 1, 'duplicates and unresolved members are skipped');
  assert.doesNotMatch(html, /secret|Wizard|binoculars|DIOHUD.AC|walking|resource-track/);
  assert.equal(m.counts.skills, 0, 'Group never requests Stealthy sentinel values');
  assert.equal(m.counts.summaries, 0);
  assert.match(html, /width="14" height="14"/, 'portraits have fixed inline dimensions before loading');
  t.document.displayName = 0; m.api.syncSetting();
  assert.doesNotMatch(m.cards()[0].innerHTML, /<strong>Group</); assert.match(m.cards()[0].innerHTML, /Alice/);
  alice.level = bob.level = 0; m.api.scheduleRefresh(); m.tick();
  assert.equal(m.cards()[0].hidden, true); assert.equal(m.cards()[0].innerHTML, '', 'revocation clears stale member markup');
  m.game.user.isGM = true; m.api.syncSetting(); assert.match(m.cards()[0].innerHTML, /secret/);
  m.game.user.isGM = false; t.actor.level = 1; t.document.displayName = 50; m.api.syncSetting();
  assert.match(m.cards()[0].innerHTML, /Group/); assert.doesNotMatch(m.cards()[0].innerHTML, /alice|bob|secret/);
  m.api.onCanvasTearDown();
}

{
  const m = model(), t = m.add('public');
  m.api.onHover(t, true);
  m.settings.altTokenHudHealthEstimateEnabled = false;
  m.api.syncSetting(); assert.doesNotMatch(m.cards()[0].innerHTML, /47 \/ 100|ранен/, 'obsolete estimate preference does not reveal exact HP');
  assert.match(m.cards()[0].innerHTML, /width:47%/, 'obsolete disabled estimate cannot hide the permitted bar');
  // A synthetic actor controls its own access; owning some other World Actor
  // or having a Token owner flag must not grant access to synthetic Actor details.
  t.document.isOwner = true; m.api.syncSetting();
  assert.doesNotMatch(m.cards()[0].innerHTML, /Wizard|DIOHUD.AC|47 \/ 100/);
  t.actor.level = 2; m.api.scheduleRefresh(); m.tick();
  assert.match(m.cards()[0].innerHTML, /Wizard 7/);
  assert.doesNotMatch(m.cards()[0].innerHTML, /47 \/ 100/, 'Observer still has no numeric HP');
  t.document.isOwner = false;
  t.document.displayName = t.document.displayBars = 20; m.api.syncSetting();
  assert.doesNotMatch(m.cards()[0].innerHTML, /<strong>public<|47 \/ 100/);
  assert.match(m.cards()[0].innerHTML, /Wizard 7/);
  t.actor.level = 0; m.api.scheduleRefresh({ refreshContent: false }); m.tick(); assert.equal(m.cards()[0].hidden, true, 'revocation invalidates cached content even on a geometry-only refresh');
  t.actor.testUserPermission = () => { throw Error('unavailable'); };
  t.document.displayName = 50; m.api.syncSetting();
  assert.match(m.cards()[0].innerHTML, /public/); assert.doesNotMatch(m.cards()[0].innerHTML, /Wizard|DIOHUD.AC/);
  m.game.user.isGM = true; t.document.displayBars = 30; m.api.syncSetting();
  assert.match(m.cards()[0].innerHTML, /47 \/ 100/); assert.match(m.cards()[0].innerHTML, /\?/);
  assert.doesNotMatch(m.cards()[0].innerHTML, />99</, 'blind Stealthy result stays masked');
  m.game.user.isGM = false; t.actor.testUserPermission = () => true;
  m.game.modules.set('stealthy', { active: true }); m.api.syncSetting();
  assert.match(m.cards()[0].innerHTML, /\?/); assert.doesNotMatch(m.cards()[0].innerHTML, />99</);
  m.api.onCanvasTearDown();
}

{
  const m = model(), t = m.add('bars');
  t.actor.level = 2;
  t.barAttrs = ['resources.secondary', 'attributes.hp'];
  t.barData = [{ value: 13, max: 20 }, { value: 47, max: 100 }];
  m.api.onHover(t, true);
  let html = m.cards()[0].innerHTML;
  assert.match(html, /13 \/ 20/); assert.match(html, /width:47%/, 'both configured bars survive semantic-slot conflict');
  assert.doesNotMatch(html, /47 \/ 100/, 'health values remain owner-only even in bar2');
  t.barAttrs = ['resources.tertiary', '']; t.barData = [{ value: 8, max: 12 }, null];
  m.api.syncSetting(); html = m.cards()[0].innerHTML;
  assert.match(html, /dio-alt-token-resource-tertiary/); assert.match(html, /8 \/ 12/); assert.doesNotMatch(html, /47 \/ 100/);
  t.barData = [null, null]; m.api.syncSetting();
  assert.doesNotMatch(m.cards()[0].innerHTML, /dio-alt-token-resource-/, 'unselected Actor resources are never added');
  t.actor = null; m.api.syncSetting();
  assert.equal(m.cards()[0].hidden, false); assert.match(m.cards()[0].innerHTML, /bars/, 'Actor-less Token still has a permitted name');
  m.api.onCanvasTearDown();
}

{
  const m = model({ badge: true, sidebar: { left: 1000, right: 1280, top: 0, bottom: 800, width: 280, height: 800 } });
  m.game.user.isGM = true;
  const t = m.add('hover', 930, 60);
  m.api.onHover(t, true);
  const first = m.cards()[0], initial = [first.style.left, first.style.top];
  m.add('neighbor', 780, 100, 180); m.api.syncSetting();
  assert.deepEqual([first.style.left, first.style.top], initial, 'hover ignores all other Token footprints');
  assert.ok(parseFloat(first.style.top) >= 20, 'external legendary badges stay below the upper screen margin');
  assert.ok(parseFloat(first.style.left) + 180 <= 992, 'docked sidebar is excluded from visible map bounds');
  const end = m.lines()[0].attrs.d.split(' L ')[1].split(' ').map(Number);
  const cardLeft = parseFloat(first.style.left), cardTop = parseFloat(first.style.top);
  assert.ok([cardLeft, cardLeft + 180].some(x => Math.abs(x - end[0]) < .011));
  assert.ok([cardTop, cardTop + 80].some(y => Math.abs(y - end[1]) < .011), 'leader ends at the body corner, not the legendary badge bounds');
  m.api.onHighlight(true);
  assert.equal(m.cards()[0], first, 'hover -> Alt reuses the same card');
  m.api.onHighlight(false);
  assert.equal(m.cards().length, 1); assert.equal(m.cards()[0], first, 'Alt release preserves the hovered card');
  m.api.scheduleRefresh(); m.api.scheduleRefresh(); assert.equal(m.frames.size, 1, 'updates are coalesced');
  m.tick(); assert.equal(m.frames.size, 0, 'no perpetual placement loop');
  m.api.onHover(t, false); assert.equal(m.cards().length, 0); assert.equal(m.counts.observers, 0);
}

{
  const m = model();
  const outside = m.add('outside', -250, 300);
  outside.mesh.visible = false; outside.renderable = false;
  const hidden = m.add('hidden'); hidden.document.hidden = true;
  const unseen = m.add('unseen'); unseen.isVisible = false;
  const broken = m.add('broken'); Object.defineProperty(broken, 'isVisible', { get() { throw Error('destroyed'); } });
  m.api.onHighlight(true);
  assert.deepEqual(m.cards().map(c => c.dataset.tokenId), ['outside']);
  assert.equal(m.cards()[0].classList.contains('is-offscreen'), true);
  assert.equal(m.lines()[0].classList.contains('is-offscreen'), true);
  assert.match(m.lines()[0].attrs.d, /^M -250\.00 300\.00 L /, 'leader retains the true offscreen Token direction');
  const writes = m.counts.html, measured = m.counts.measures;
  m.pan(500, 0); m.api.onCanvasPan(); m.tick();
  assert.equal(m.cards()[0].classList.contains('is-offscreen'), false);
  assert.equal(m.counts.html, writes, 'camera movement does not rebuild unchanged card content');
  assert.equal(m.counts.measures, measured, 'camera movement reuses card measurements');
  outside.isVisible = false; m.api.onCanvasPan(); m.tick();
  assert.equal(m.cards().length, 0, 'visibility loss removes the edge card');
  m.api.onCanvasTearDown(); assert.equal(m.frames.size, 0);
}

{
  const m = model({ width: 120, height: 70, badge: true });
  m.game.user.isGM = true;
  m.api.onHover(m.add('small', 60, 35, 30), true);
  const card = m.cards()[0];
  assert.match(card.style.transform, /^scale\(/, 'a card taller than the viewport is uniformly scaled to fit');
  assert.ok(parseFloat(card.style.top) >= 8);
  m.api.onWindowResize(); m.tick();
  assert.equal(m.frames.size, 0);
  m.api.onCanvasTearDown(); assert.equal(m.counts.observers, 0);
}

const { layout } = model();
const viewport = { left: 8, top: 8, right: 1272, bottom: 792 };
function item(id, x, y, size = 50) { return { id, center: { x, y }, width: 180, height: 80,
  tokenRect: { left: x - size / 2, right: x + size / 2, top: y - size / 2, bottom: y + size / 2 } }; }
function intersects(a, b) { return Math.min(a.right, b.right) - Math.max(a.left, b.left) > .01
  && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > .01; }
function check(entries, { crowded = false } = {}) {
  const obstacles = entries.map(e => ({ id: e.id, rect: e.tokenRect }));
  const result = layout(entries, { viewport, multiple: true, obstacles });
  assert.equal(result.length, entries.length);
  for (const p of result) {
    assert.ok(p.rect.left >= viewport.left && p.rect.right <= viewport.right && p.rect.top >= viewport.top && p.rect.bottom <= viewport.bottom, `in bounds ${p.item.id}`);
    if (!crowded) {
      for (const obstacle of obstacles) assert.equal(intersects(p.rect, obstacle.rect), false, `card ${p.item.id} overlaps Token ${obstacle.id}`);
      for (const q of result) if (p !== q) assert.equal(intersects(p.rect, q.rect), false, `cards ${p.item.id}/${q.item.id} overlap`);
    }
  }
  return result;
}
{
  const one = item('one', 600, 400);
  const p = layout([one], { viewport })[0];
  const gap = Math.max(one.tokenRect.left - p.rect.right, p.rect.left - one.tokenRect.right, one.tokenRect.top - p.rect.bottom, p.rect.top - one.tokenRect.bottom, 0);
  assert.equal(gap, 8, 'isolated hover sits immediately outside its own footprint');
}
{
  const one = { ...item('compact', 600, 400), height: 24 };
  for (const multiple of [false, true]) {
    const p = layout([one], { viewport, multiple, obstacles: [{ id: one.id, rect: one.tokenRect }] })[0];
    const dx = Math.abs(p.anchor.x - one.center.x), dy = Math.abs(p.anchor.y - one.center.y);
    assert.ok(Math.min(dx, dy) / Math.max(dx, dy) >= .6, 'free compact hover/Alt card prefers a diagonal leader');
    assert.ok([p.rect.left, p.rect.right].includes(p.anchor.x) && [p.rect.top, p.rect.bottom].includes(p.anchor.y));
  }
  const decorated = { ...item('body', 600, 400), height: 92,
    body: { x: 0, y: 12, width: 180, height: 80, outerWidth: 180, outerHeight: 92 } };
  for (const bounds of [viewport, { left: 0, top: 0, right: 100, bottom: 60 }]) {
    const p = layout([decorated], { viewport: bounds })[0];
    const scale = Math.min(1, p.item.width / 180, p.item.height / 92);
    const xs = [p.rect.left, p.rect.left + 180 * scale], ys = [p.rect.top + 12 * scale, p.rect.top + 92 * scale];
    const nearest = Math.min(...xs.flatMap(x => ys.map(y => Math.hypot(x - 600, y - 400))));
    assert.ok(Math.abs(Math.hypot(p.anchor.x - 600, p.anchor.y - 400) - nearest) < .001, 'nearest body corner includes badge offset and viewport scale');
  }
}
{
  const ring = Array.from({ length: 8 }, (_, i) => { const a = i * Math.PI / 4 - Math.PI / 2; return item(String(i), 640 + Math.cos(a) * 270, 400 + Math.sin(a) * 220); });
  const result = check(ring);
  const clockwise = result.map(p => ({ id: p.item.id, angle: (Math.atan2((p.rect.top + p.rect.bottom) / 2 - 400, (p.rect.left + p.rect.right) / 2 - 640) + Math.PI / 2 + 2 * Math.PI) % (2 * Math.PI) })).sort((a, b) => a.angle - b.angle).map(p => p.id);
  const start = clockwise.indexOf('0');
  assert.deepEqual([...clockwise.slice(start), ...clockwise.slice(0, start)], ['0', '1', '2', '3', '4', '5', '6', '7'], 'card order matches clockwise Token order');
}
check(Array.from({ length: 9 }, (_, i) => item(String(i), 580 + i % 3 * 60, 330 + Math.floor(i / 3) * 60)));
{
  const entries = Array.from({ length: 9 }, (_, i) => ({ ...item(String(i), 570 + i % 3 * 65, 330 + Math.floor(i / 3) * 65),
    width: 150 + i % 3 * 20, height: 58 + i % 2 * 28 }));
  const result = check(entries);
  assert.ok(result.every(p => p.side), 'ordinary clusters use structured lanes');
  for (const side of ['top', 'right', 'bottom', 'left']) {
    const horizontal = side === 'top' || side === 'bottom', axis = horizontal ? 'x' : 'y';
    const lane = result.filter(p => p.side === side).sort((a, b) => a.item.center[axis] - b.item.center[axis] || a.item.id.localeCompare(b.item.id));
    const edge = side === 'top' ? 'bottom' : side === 'bottom' ? 'top' : side === 'left' ? 'right' : 'left';
    for (let i = 1; i < lane.length; i++) {
      assert.equal(lane[i].rect[edge], lane[0].rect[edge], `${side} shares an aligned inner edge`);
      assert.ok(lane[i].rect[horizontal ? 'left' : 'top'] >= lane[i - 1].rect[horizontal ? 'right' : 'bottom'] + 7.99, 'lane preserves source order and spacing');
    }
  }
  const key = ps => JSON.stringify(ps.map(p => [p.item.id, p.side, p.rect]));
  assert.equal(key(check([...entries].reverse())), key(result), 'collection iteration order cannot shuffle cards');
  const moved = entries.map(e => ({ ...e, center: { x: e.center.x + 15, y: e.center.y + 10 }, tokenRect: {
    left: e.tokenRect.left + 15, right: e.tokenRect.right + 15, top: e.tokenRect.top + 10, bottom: e.tokenRect.bottom + 10 } }));
  const next = check(moved);
  for (const p of result) {
    const q = next.find(q => q.item.id === p.item.id);
    assert.equal(q.side, p.side, 'small camera movement preserves the lane');
    assert.ok(Math.abs(q.rect.left - p.rect.left - 15) < .001 && Math.abs(q.rect.top - p.rect.top - 10) < .001);
    assert.ok([p.rect.left, p.rect.right].includes(p.anchor.x) && [p.rect.top, p.rect.bottom].includes(p.anchor.y), 'leader attaches to a corner');
    const nearest = Math.min(...[p.rect.left, p.rect.right].flatMap(x => [p.rect.top, p.rect.bottom].map(y => Math.hypot(x - p.item.center.x, y - p.item.center.y))));
    assert.ok(Math.abs(Math.hypot(p.anchor.x - p.item.center.x, p.anchor.y - p.item.center.y) - nearest) < .001, 'nearest corner');
  }
}
check([item('tl', 35, 35), item('tr', 1245, 35), item('bl', 35, 765), item('br', 1245, 765)]);
{
  const result = check(Array.from({ length: 5 }, (_, i) => item(String(i), 1500, 220 + i * 65)));
  for (const p of result) { assert.equal(p.offscreen, true); assert.equal(p.rect.right, viewport.right); }
}
check([item('northwest1', -100000, -100000), item('northwest2', -100001, -100001)]);
check(Array.from({ length: 40 }, (_, i) => item(String(i), 620 + i % 8 * 3, 380 + Math.floor(i / 8) * 3)), { crowded: true });
console.log('PASS: info-card-layout-behavior (nearest body corners/diagonals, ordered lanes, owner-only HP text/public bars, revocation, Group privacy, 576 permission cases, lifecycle).');
