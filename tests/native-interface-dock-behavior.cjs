'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../scripts/main-hud/native-interface-dock.js'), 'utf8').replace('export function', 'function');

function model({ width = 1920, height = 1080, scale = 1, ownScale = 1, parentScale = scale } = {}) {
  let clock = 0, nextFrame = 0, pickerSyncs = 0, actions = 0, coordinateWrites = 0, visibilityWrites = 0;
  const frames = new Map(), observers = [];
  const viewport = { width, height, scale, parentScale, ownScale };
  class Style {
    constructor() { this.values = new Map(); }
    getPropertyValue(key) { return this.values.get(key)?.value ?? ''; }
    getPropertyPriority(key) { return this.values.get(key)?.priority ?? ''; }
    setProperty(key, value, priority = '') {
      if (key === 'left' || key === 'bottom') coordinateWrites++;
      if (key === 'visibility') visibilityWrites++;
      this.values.set(key, { value: String(value), priority });
    }
    removeProperty(key) {
      if (key === 'left' || key === 'bottom') coordinateWrites++;
      if (key === 'visibility') visibilityWrites++;
      this.values.delete(key);
    }
  }
  class Element {
    constructor(id, w = 0, h = 0) {
      this.id = id; this.children = []; this.style = new Style(); this.events = new Map(); this.w = w; this.h = h; this.connected = false;
    }
    get isConnected() { return this.connected || Boolean(this.parentNode?.isConnected); }
    append(child) { child.remove(); this.children.push(child); child.parentNode = this; }
    remove() { if (this.parentNode) this.parentNode.children.splice(this.parentNode.children.indexOf(this), 1); this.parentNode = null; this.connected = false; }
    contains(child) { return child === this || this.children.some(c => c.contains(child)); }
    querySelector(selector) { const action = selector.match(/data-action="(.*?)"/)?.[1]; return this.descendants().find(c => c.action === action) ?? null; }
    querySelectorAll() { return this.panels ?? []; }
    descendants() { return this.children.flatMap(c => [c, ...c.descendants()]); }
    addEventListener(type, fn) { if (!this.events.has(type)) this.events.set(type, new Set()); this.events.get(type).add(fn); }
    removeEventListener(type, fn) { this.events.get(type)?.delete(fn); }
    dispatch(type) { for (const fn of this.events.get(type) ?? []) fn(); }
    dimensions() {
      if (this.style.getPropertyValue('display') === 'none') return { width: 0, height: 0 };
      if (this.w || this.h) return { width: this.w, height: this.h };
      const children = this.children.map(c => c.dimensions()).filter(c => c.width && c.height);
      return { width: Math.max(0, ...children.map(c => c.width)), height: children.reduce((sum, c) => sum + c.height, 0) + Math.max(0, children.length - 1) * 4 };
    }
    getBoundingClientRect() {
      if (this.rect) return { ...this.rect };
      const d = this.dimensions(), factor = viewport.parentScale * viewport.ownScale;
      const w = d.width * factor, h = d.height * factor;
      const fixed = this.style.getPropertyValue('position') === 'fixed';
      // Position offsets depend on the parent scale; the element's own scale
      // changes width/height independently, unlike the old ratio assumption.
      const animated = this.style.getPropertyValue('transition-property').split(',').map(p => p.trim());
      const leftOffset = this.simulateTransitions && (animated.includes('all') || animated.includes('left') || animated.includes('inset-inline-start')) ? 0 : Number.parseFloat(this.style.getPropertyValue('left')) || 0;
      const bottomOffset = this.simulateTransitions && (animated.includes('all') || animated.includes('bottom') || animated.includes('inset-block-end')) ? 0 : Number.parseFloat(this.style.getPropertyValue('bottom')) || 0;
      const left = fixed ? 31 + leftOffset * viewport.parentScale : 20;
      const bottom = fixed ? viewport.height - 17 * viewport.parentScale - bottomOffset * viewport.parentScale : viewport.height - 17;
      return { left, top: bottom - h, right: left + w, bottom, width: w, height: h };
    }
  }
  const parent = new Element('ui-bottom'); parent.connected = true;
  const root = new Element('hud'); root.connected = true;
  const panel = new Element('panel'); panel.rect = { left: 0, top: height - 440 * scale - 24 * scale,
    right: 640 * scale, bottom: height - 24 * scale, width: 640 * scale, height: 440 * scale };
  root.panels = [panel];
  const makeHotbar = () => {
    const hotbar = new Element('hotbar'), wrapper = new Element('bar-controls'), macros = new Element('macro-list', 600, 48);
    const mute = new Element('mute', 28, 28); mute.action = 'mute';
    const menu = new Element('menu', 28, 28); menu.action = 'menu';
    const page = new Element('page', 28, 28); page.action = 'page';
    wrapper.append(mute); wrapper.append(menu); wrapper.append(page);
    hotbar.append(wrapper); hotbar.append(macros); parent.append(hotbar);
    hotbar.style.setProperty('display', 'grid', 'important');
    hotbar.style.setProperty('bottom', '3px');
    mute.style.setProperty('color', 'var(--core-native-color)');
    hotbar.addEventListener('click', () => { actions++; });
    return { hotbar, wrapper, mute, menu, page, macros };
  };
  let bar = makeHotbar();
  let players = new Element('players', 200, 80); parent.append(players);
  players.style.setProperty('transform', 'translateY(3px)');
  players.style.setProperty('margin-left', '5px', 'important');
  const ui = { hotbar: { element: bar.hotbar }, players: { element: players } };
  const snapshot = e => JSON.stringify([...e.style.values]);
  const originals = new Map([bar.hotbar, bar.wrapper, bar.macros, bar.page, bar.mute, bar.menu, players].map(e => [e, snapshot(e)]));
  class ResizeObserver {
    constructor(callback) { this.callback = callback; this.elements = []; observers.push(this); }
    observe(e) { this.elements.push(e); }
    disconnect() { this.disconnected = true; }
  }
  const context = vm.createContext({ HTMLElement: Element, ui,
    document: { getElementById: id => id === 'players' ? ui.players.element : ui.hotbar.element },
    performance: { now: () => clock }, ResizeObserver,
    getComputedStyle: e => ({ display: e.style.getPropertyValue('display') || 'block', visibility: e.style.getPropertyValue('visibility') || 'visible', opacity: '1',
      getPropertyValue: name => e.style.getPropertyValue(name),
      [Symbol.iterator]: function* () { yield* ['left', 'bottom', 'inset-inline-start', 'inset-block-end', 'margin-inline-start', 'width', 'height', 'inline-size', 'block-size', 'transform', 'opacity', 'color']; } }),
    requestAnimationFrame: fn => { frames.set(++nextFrame, fn); return nextFrame; }, cancelAnimationFrame: id => frames.delete(id),
    deps: { coreUIScale: () => viewport.scale, syncPlayersActorButtonsGeometry: () => { pickerSyncs++; } } });
  vm.runInContext(source + '\nglobalThis.api=createNativeInterfaceDock(deps);', context);
  const tick = (advance = 16) => { clock += advance; const batch = [...frames.values()]; frames.clear(); batch.forEach(fn => fn()); };
  const update = () => context.api.update(root, root.panels.map(p => p.getBoundingClientRect()));
  return { api: context.api, viewport, root, panel, parent, ui, originals, observers, frames, snapshot, tick, update,
    get bar() { return bar; }, get players() { return players; }, get pickerSyncs() { return pickerSyncs; }, get actions() { return actions; },
    get coordinateWrites() { return coordinateWrites; }, get visibilityWrites() { return visibilityWrites; },
    replaceHotbar() { bar.hotbar.remove(); bar = makeHotbar(); ui.hotbar.element = bar.hotbar; return bar; },
    replacePlayers() { players.remove(); players = new Element('players', 220, 96); parent.append(players); ui.players.element = players; return players; },
    replaceMacros() { const old = bar.macros; old.remove(); bar.macros = new Element('new-macro-list', 600, 48); bar.hotbar.append(bar.macros); return old; },
    Element };
}

const near = (a, b, label) => assert.ok(Math.abs(a - b) < 0.001, `${label}: ${a} != ${b}`);
function geometry(m) {
  const result = m.update(), { hotbarRect, playersRect } = result;
  const hud = m.panel.rect;
  near(hotbarRect.left, hud.right + 8 * m.viewport.scale, 'HUD → controls gap');
  near(playersRect.left, hotbarRect.right + 6 * m.viewport.scale, 'controls → Players gap');
  near(hotbarRect.bottom, hud.bottom, 'controls bottom');
  near(playersRect.bottom, hud.bottom, 'Players bottom');
  assert.ok(hotbarRect.right < playersRect.left, 'buttons cannot overlap the list');
  assert.ok(hud.right < hotbarRect.left, 'buttons cannot overlap the HUD');
  assert.equal(m.bar.hotbar.parentNode, m.parent, 'Hotbar keeps its native parent');
  assert.equal(m.bar.mute.parentNode, m.bar.wrapper, 'buttons keep their native parent');
  assert.equal(m.bar.menu.parentNode, m.bar.wrapper);
  assert.equal(m.bar.macros.style.getPropertyValue('display'), 'none');
  assert.equal(m.bar.page.style.getPropertyValue('display'), 'none');
  assert.equal(m.bar.hotbar.style.getPropertyValue('visibility'), '');
  assert.equal(m.players.style.getPropertyValue('transform'), 'translateY(3px)', 'native animation property untouched');
  assert.equal(m.snapshot(m.bar.mute), m.originals.get(m.bar.mute), 'native button inline styling untouched');
  return result;
}

for (const config of [
  { width: 1024, height: 768, scale: 0.75 },
  { width: 1366, height: 768, scale: 1 },
  { width: 1920, height: 1080, scale: 1.25 },
  { width: 2560, height: 1440, scale: 1.5 },
  { width: 3840, height: 2160, scale: 0.9, parentScale: 0.67, ownScale: 1.4 }
]) {
  const m = model(config);
  const { playersRect } = geometry(m);
  assert.ok(playersRect.right <= config.width, 'modeled block fits test viewport');
  m.bar.hotbar.dispatch('click');
  assert.equal(m.actions, 1, 'native delegated click listener remains attached');
  const coordinates = m.coordinateWrites, visibility = m.visibilityWrites;
  for (let i = 0; i < 20; i++) geometry(m);
  assert.equal(m.coordinateWrites, coordinates, 'already aligned native elements need no probe writes');
  assert.equal(m.visibilityWrites, visibility, 'unchanged visibility does not mutate style');
  assert.equal(m.frames.size, 0, 'idle placement does not start a perpetual RAF loop');
  m.api.clear();
  for (const [element, original] of m.originals) assert.equal(m.snapshot(element), original, 'restore exact values and !important priorities');
  assert.equal(m.frames.size, 0);
  assert.ok(m.observers.every(observer => observer.disconnected));
}

{
  const m = model(); geometry(m);
  m.players.h = 320;
  m.observers.at(-1).callback();
  m.players.dispatch('transitionrun');
  assert.equal(m.frames.size, 1, 'transition subsumes queued resize frame');
  for (let i = 0; i < 100; i++) m.observers.at(-1).callback();
  assert.equal(m.frames.size, 1, 'resize signals do not duplicate transition frames');
  m.tick();
  near(m.players.getBoundingClientRect().bottom, m.panel.rect.bottom, 'expanded Players baseline');
  near(m.bar.hotbar.getBoundingClientRect().bottom, m.panel.rect.bottom, 'buttons remain at lower edge during expansion');
  m.players.h = 48; m.players.dispatch('transitionend'); m.tick(800);
  assert.equal(m.frames.size, 0, 'transition tracking stops');
  near(m.players.getBoundingClientRect().bottom, m.panel.rect.bottom, 'collapsed Players baseline');
  m.viewport.height = 768; m.viewport.scale = 1.25; m.viewport.parentScale = 1.25;
  m.panel.rect.right = 710; m.panel.rect.bottom = 738;
  m.observers.at(-1).callback(); m.observers.at(-1).callback();
  assert.equal(m.frames.size, 1, 'resize signals coalesce outside observer delivery');
  m.tick(); geometry(m);
  m.bar.hotbar.style.setProperty('background', 'var(--changed-native-theme)');
  m.api.clear();
  assert.equal(m.bar.hotbar.style.getPropertyValue('background'), 'var(--changed-native-theme)', 'unowned native/theme styles are not reset');
}

{
  const m = model(); geometry(m);
  const oldMacros = m.replaceMacros(); m.update();
  assert.equal(m.bar.macros.style.getPropertyValue('display'), 'none', 'macro-only rerender remains hidden');
  assert.equal(oldMacros.style.getPropertyValue('display'), '', 'discarded native nodes released');
  const oldHotbar = m.bar.hotbar, oldPlayers = m.players;
  m.replaceHotbar(); m.replacePlayers();
  m.update();
  near(m.bar.hotbar.getBoundingClientRect().left, m.panel.rect.right + 8, 'new Hotbar placed');
  near(m.players.getBoundingClientRect().left, m.bar.hotbar.getBoundingClientRect().right + 6, 'new Players placed');
  assert.equal(m.snapshot(oldHotbar), m.originals.get(oldHotbar), 'old root styles restored after replacement');
  assert.equal(m.snapshot(oldPlayers), m.originals.get(oldPlayers));
  const stale = m.observers[0];
  stale.callback();
  assert.equal(m.frames.size, 0, 'disconnected observer cannot schedule on replacement root');
  m.root.connected = false;
  m.observers.at(-1).callback(); m.tick();
  assert.equal(m.bar.hotbar.style.getPropertyValue('position'), '', 'closing HUD restores native Hotbar layout');
  assert.equal(m.players.style.getPropertyValue('position'), '', 'closing HUD restores Players');
  assert.equal(m.frames.size, 0);
  m.observers.at(-1).callback();
  assert.equal(m.frames.size, 0, 'late observer delivery after clear is ignored');
}

{
  const m = model();
  m.bar.mute.w = m.bar.menu.w = 0;
  m.update();
  assert.equal(m.bar.hotbar.style.getPropertyValue('visibility'), 'hidden', 'zero-size render cannot paint buttons at origin');
  m.bar.mute.w = m.bar.menu.w = 28;
  m.observers.at(-1).callback(); m.tick();
  assert.equal(m.bar.hotbar.style.getPropertyValue('visibility'), '');
  near(m.bar.hotbar.getBoundingClientRect().left, m.panel.rect.right + 8, 'late valid size recovers');
  m.players.w = 0; m.update();
  assert.equal(m.players.style.getPropertyValue('visibility'), 'hidden', 'zero-size Players stays out of probe position');
  m.players.w = 200; m.observers.at(-1).callback(); m.tick();
  assert.equal(m.players.style.getPropertyValue('visibility'), '');
  m.api.clear();
}

{
  const m = model();
  m.players.simulateTransitions = m.bar.hotbar.simulateTransitions = true;
  m.players.style.setProperty('transition-property', 'height, all');
  m.players.style.setProperty('transition-duration', '0.3s, 0.1s');
  m.players.style.setProperty('transition-timing-function', 'cubic-bezier(0.1, 0.2, 0.3, 1), ease');
  m.bar.hotbar.style.setProperty('transition-property', 'all');
  m.bar.hotbar.style.setProperty('transition-duration', '0.2s');
  const playersStyle = m.snapshot(m.players), hotbarStyle = m.snapshot(m.bar.hotbar);
  geometry(m);
  const properties = m.players.style.getPropertyValue('transition-property').split(',').map(s => s.trim());
  const durations = m.players.style.getPropertyValue('transition-duration').split(',').map(s => s.trim());
  assert.equal(properties.includes('all'), false);
  assert.equal(properties.includes('left'), false);
  assert.equal(properties.includes('bottom'), false);
  assert.equal(properties.includes('inset-inline-start'), false);
  assert.equal(properties.includes('inset-block-end'), false);
  assert.equal(m.bar.hotbar.style.getPropertyValue('transition-property').includes('inline-size'), false);
  assert.equal(durations[properties.indexOf('height')], '0.3s', 'native explicit height transition retains duration');
  assert.ok(properties.includes('transform') && properties.includes('opacity'), 'native state transitions preserved');
  assert.ok(m.players.style.getPropertyValue('transition-timing-function').startsWith('cubic-bezier(0.1, 0.2, 0.3, 1)'), 'timing function commas parsed correctly');
  m.api.clear();
  assert.equal(m.snapshot(m.players), playersStyle);
  assert.equal(m.snapshot(m.bar.hotbar), hotbarStyle);
}

console.log('PASS: native interface dock geometry across 5 viewport/scale models, DOM/style preservation, lifecycle, resize, transitions and zero-size recovery');
