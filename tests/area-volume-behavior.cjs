'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { sanitizeModuleSource, loadTargetingSource } = require('./load-runtime-source.cjs');
const source = require("./load-runtime-source.cjs").loadAreaCompatibilitySource() + "\n" + ['area-volume.js', 'area-preview.js'].map(name => sanitizeModuleSource(
  fs.readFileSync(path.join(__dirname, '../scripts/targeting', name), 'utf8'))).join('\n');
const frames = new Map(); let frameId = 0, writes = 0, pointCalls = 0, sizeCalls = 0, horizontalCalls = 0;
const game = { user: { isGM: false, targets: new Set() } };
const view = {}, wheelListeners = new Set();
const canvas = { scene: { tokens: new Map(), grid: { distance: 5, size: 100, units: 'ft' } }, grid: { distance: 5, size: 100 },
  dimensions: { distancePixels: 20 }, app: { view }, tokens: { placeables: [],
    setTargets(ids) { writes++; game.user.targets = new Set(this.placeables.filter(t => ids.has(t.id))); } } };
const context = vm.createContext({ game, canvas, console, queueMicrotask,
  dnd5e: { utils: { convertLength: (value, from, to) => from === 'm' && to === 'ft' ? value / 0.3048 : value } },
  document: { addEventListener: (_name, fn) => wheelListeners.add(fn), removeEventListener: (_name, fn) => wheelListeners.delete(fn) },
  requestAnimationFrame: fn => { const id = ++frameId; frames.set(id, fn); return id; }, cancelAnimationFrame: id => frames.delete(id) });
vm.runInContext(source, context);
const geometry = vm.runInContext('createAreaVolumeGeometry()', context);
function token(id, x, y, elevation, depth = 0, width = 0.1) {
  const doc = { x: x - width * 50, y: y - width * 50, width, height: width, depth, elevation, hidden: false,
    getSize() { sizeCalls++; return { width: this.width * 100, height: this.height * 100 }; },
    getContainmentTestPoints() { pointCalls++; return [{ x: this.x + this.width * 50, y: this.y + this.height * 50 }]; },
    getCenterPoint() { return { x: this.x + this.width * 50, y: this.y + this.height * 50 }; } };
  const t = { id, document: doc, isVisible: true };
  Object.assign(doc, { id, parent: canvas.scene, object: t });
  canvas.scene.tokens.set(id, doc);
  return t;
}
const activity = (type, extra = {}) => ({ uuid: `Activity.${type}`, target: { template: { type, size: 20, units: 'ft', ...extra } } });
function circle(radius) { return { contains(x, y) { horizontalCalls++; return x * x + y * y <= (radius * 20) ** 2; },
  getBounds() { return { x: -radius * 20, y: -radius * 20, width: radius * 40, height: radius * 40 }; }, clone() { return this; } }; }
function legacy(type, elevation, extra = {}) {
  const document = { t: type, x: 0, y: 0, distance: 20, width: 20, elevation, flags: {}, ...extra,
    updateSource(update) {
      for (const [key, value] of Object.entries(update)) {
        if (key === 'flags.dio-combat-hud.areaVolume') (this.flags['dio-combat-hud'] ??= {}).areaVolume = value;
        else this[key] = value;
      }
    } };
  return { document, shape: circle(20) };
}
const sphereActivity = activity('sphere');
const sphere = legacy('circle', 20);
let volume = geometry.prepare(sphere.document, sphereActivity, sphere);
assert.equal(volume.contains(token('equator', 380, 0, 20)), true);
assert.equal(volume.contains(token('cap-in', 200, 0, 35)), true); // 10²+15² < 20²
assert.equal(volume.contains(token('cap-out', 300, 0, 35)), false); // 15²+15² > 20²
assert.equal(volume.contains(token('above', 0, 0, 41)), false);
assert.equal(volume.contains(token('tip', 0, 0, 40)), false);
assert.equal(volume.contains(token('body', 200, 0, 0, 4)), false, 'depth is ignored; only width determines mid-height');
assert.equal(volume.contains(token('short', 200, 0, -5, 1)), false);
assert.equal(volume.contains(token('negative', 0, 0, -1)), false);
// Large tokens qualify through individual cells even with their centre outside.
const large = token('large', 450, 0, 10, 0, 4);
large.document.getContainmentTestPoints = () => { throw Error('native corner sampling must not run'); };
assert.equal(volume.contains(large), true);

const cube = legacy('ray', 10, { distance: 20, width: 20 });
cube.shape = { points: [0, -200, 400, -200, 400, 200, 0, 200], contains: (x, y) => x >= 0 && x <= 400 && y >= -200 && y <= 200,
  getBounds: () => ({ x: 0, y: -200, width: 400, height: 400 }) };
volume = geometry.prepare(cube.document, activity('cube'), cube);
assert.equal(volume.contains(token('cube-base', 200, 0, 10)), true);
assert.equal(volume.contains(token('cube-top', 200, 0, 29.75)), true);
assert.equal(volume.contains(token('cube-above', 200, 0, 31)), false);
assert.equal(volume.contains(token('cube-below', 200, 0, 0, 1)), false);
assert.equal(volume.contains(token('cube-touch', 200, 0, 5, 1)), false);
assert.equal(volume.contains(token('cube-away', 500, 0, 20)), false);
const rect = { ...cube, document: { ...cube.document, t: 'rect', distance: Math.hypot(20, 20) } };
assert.equal(geometry.prepare(rect.document, activity('cube'), rect).top, 30, 'cube diagonal is not its height');
volume = geometry.prepare(sphere.document, activity('cylinder', { height: 10 }), sphere);
assert.equal(volume.contains(token('cylinder-top', 380, 0, 29.75)), true, 'cylinder cross section does not shrink');
assert.equal(volume.contains(token('cylinder-above', 0, 0, 31)), false);
volume = geometry.prepare(sphere.document, activity('wall', { height: 3.048, units: 'm' }), sphere);
assert.equal(volume.top, 30, 'declared height converted to scene units');
volume = geometry.prepare(cube.document, activity('line', { width: 20 }), cube);
assert.equal(volume.contains(token('line-above', 200, 0, 31)), false);

const cone = legacy('cone', 10, { direction: 0, angle: 90 });
cone.shape = { contains: (x, y) => x >= 0 && Math.abs(y) <= x && x * x + y * y <= 400 ** 2 };
volume = geometry.prepare(cone.document, activity('cone'), cone);
assert.equal(volume.contains(token('cone-axis', 200, 0, 10)), true);
assert.equal(volume.contains(token('cone-perp-in', 200, 100, 15)), true);
assert.equal(volume.contains(token('cone-perp-out', 200, 160, 18)), false);
assert.equal(volume.contains(token('cone-cap-out', 380, 0, 18)), false);
cone.document.direction = 90;
cone.shape.contains = (x, y) => y >= 0 && Math.abs(x) <= y && x * x + y * y <= 400 ** 2;
assert.equal(geometry.prepare(cone.document, activity('cone'), cone).contains(token('turned', 0, 200, 15)), true);
assert.equal(geometry.prepare(cone.document, activity('cone'), cone).contains(token('behind', 200, 0, 10)), false);

function region(elevation, shape = { type: 'circle', x: 0, y: 0, radius: 400 }) {
  return { documentName: 'Region', elevation, shapes: [shape],
    bounds: { x: -400, y: -400, width: 800, height: 800 },
    polygonTree: { testPoint(p) { horizontalCalls++; return p.x * p.x + p.y * p.y <= 160000 && Math.abs(p.x - 100) > 8; } },
    updateSource(update) { Object.assign(this, update); } };
}
const nativeSphere = region({ bottom: 0, top: 40, topInclusive: true });
volume = geometry.prepare(nativeSphere, sphereActivity);
assert.equal(volume.origin, 20);
assert.equal(volume.contains(token('region-cap', 300, 0, 35)), false);
assert.equal(volume.contains(token('hole', 100, 0, 20)), false, 'native horizontal holes remain authoritative');
nativeSphere.elevation.topInclusive = false;
assert.equal(geometry.prepare(nativeSphere, sphereActivity).contains(token('excluded-top', 0, 0, 40)), false);
const unbounded = region({ bottom: null, top: null });
assert.equal(geometry.prepare(unbounded, sphereActivity).origin, 0, 'unbounded sphere uses viewed origin rather than Infinity');
assert.equal(geometry.prepare(unbounded, activity('circle')).contains(token('flat', 0, 0, 10000)), true, 'flat circles stay vertically unbounded');
const marked = legacy('circle', 20); geometry.markLegacy(marked.document, sphereActivity);
const converted = region({ bottom: 20, top: null }); converted.flags = marked.document.flags;
volume = geometry.prepare(converted, sphereActivity);
assert.equal(volume.origin, 20, 'converted legacy scalar still denotes sphere centre');
assert.equal(volume.contains(token('lower-half', 0, 0, 5)), true);
const twoCircles = region({ bottom: 0, top: 40 });
twoCircles.shapes.push({ type: 'circle', x: 1000, y: 0, radius: 400 });
twoCircles.bounds.width = 1800;
twoCircles.polygonTree.testPoint = p => Math.min(p.x * p.x + p.y * p.y, (p.x - 1000) ** 2 + p.y * p.y) <= 160000;
assert.equal(geometry.prepare(twoCircles, sphereActivity).contains(token('second', 1000, 0, 20)), true);
const specialCone = region({ bottom: 0, top: 40, topInclusive: true },
  { type: 'cone', x: 0, y: 0, radius: 400, angle: 90, curvature: 'semicircle' });
assert.equal(geometry.prepare(specialCone, activity('cone')).contains(token('native-low', 0, 0, 1)), true,
  'unsupported cone cap retains the entire native elevation band');
const modifiedSphere = region({ bottom: 0, top: 40, topInclusive: true }, { type: 'polygon' });
assert.equal(geometry.prepare(modifiedSphere, sphereActivity).contains(token('modified-low', 0, 0, 1)), true,
  'modified sphere retains the native band without inventing a half-volume');

// Count expensive operations rather than claim a machine-independent FPS.
geometry.invalidate(); pointCalls = 0; sizeCalls = 0; horizontalCalls = 0;
const population = Array.from({ length: 1000 }, (_, i) => token(`p${i}`, i < 10 ? i * 20 : 10000 + i * 100, 0, 20));
for (let frame = 0; frame < 60; frame++) {
  const prepared = geometry.prepare(sphere.document, sphereActivity, sphere);
  for (const t of population) prepared.contains(t);
}
assert.equal(sizeCalls, 1000, 'token footprints computed once each across 60 frames');
assert.equal(pointCalls, 0, 'Core corner generation is not needed');
assert.equal(horizontalCalls, 3000, 'only ten nearby cells sampled; five hits permit early acceptance');
population[0].document.elevation = 100;
assert.equal(geometry.prepare(sphere.document, sphereActivity, sphere).contains(population[0]), false);
const before = sizeCalls;
population[0].document.depth = 20;
assert.equal(geometry.prepare(sphere.document, sphereActivity, sphere).contains(population[0]), false, 'depth cannot change cube mid-height');
assert.equal(sizeCalls, before, 'ignored depth does not invalidate the geometry cache');
population[0].document.elevation = 20;
assert.equal(geometry.prepare(sphere.document, sphereActivity, sphere).contains(population[0]), true);
assert.equal(sizeCalls, before + 1, 'elevation change invalidates geometry');
geometry.invalidate(population[1].document);
geometry.prepare(sphere.document, sphereActivity, sphere).contains(population[1]);
assert.equal(sizeCalls, before + 2, 'single-token invalidation preserves every other cache');
canvas.grid.distance = 10; canvas.dimensions.distancePixels = 10;
assert.equal(geometry.prepare(sphere.document, sphereActivity, sphere).contains(population[2]), true);
assert.equal(sizeCalls, before + 3, 'grid change invalidates cache without depending on a hook');
canvas.grid.distance = 5; canvas.dimensions.distancePixels = 20;

// Full public preview lifecycle: wheel, coalescing, token update, one-shot
// correction of external creation-time targeting, and cancellation.
const active = { activity: sphereActivity };
context.getContext = () => active;
const api = vm.runInContext('createAreaPreviewTargeting({getContext})', context);
const ground = token('ground', 300, 0, 0), flying = token('flying', 300, 0, 35);
canvas.tokens.placeables = [ground, flying];
const selected = () => [...game.user.targets].map(t => t.id).sort();
const tick = () => { const queued = [...frames.values()]; frames.clear(); queued.forEach(fn => fn()); };
function preview() {
  let resolve, reject;
  return { ...legacy('circle', 20), refresh() {}, drawPreview() { return new Promise((yes, no) => { resolve = yes; reject = no; }); },
    confirm() { resolve([this.document]); }, cancel() { reject(undefined); } };
}
(async () => {
  const p = preview(); api.prepareAbilityTemplates(sphereActivity, [p]);
  const pending = p.drawPreview(); tick();
  assert.deepEqual(selected(), [], 'sphere excludes both low and high off-centre points');
  for (const listener of wheelListeners) listener({ target: view, shiftKey: true, deltaY: -1, preventDefault() {}, stopImmediatePropagation() {} });
  assert.equal(p.document.elevation, 25); tick();
  assert.deepEqual(selected(), ['flying'], 'wheel immediately changes spherical cross section');
  flying.document.elevation = 100; api.onTokensChanged(flying.document); api.onTokensChanged(flying.document);
  assert.equal(frames.size, 1, 'token hooks coalesce with placement updates'); tick();
  assert.deepEqual(selected(), []);
  flying.document.elevation = 25; api.onTokensChanged(flying.document); tick();
  assert.deepEqual(selected(), ['flying']);
  const baseline = writes; api.onVisibilityChanged(); tick(); assert.equal(writes, baseline);
  flying.isVisible = false; api.onVisibilityChanged(); tick(); assert.deepEqual(selected(), []);
  flying.isVisible = true; api.onVisibilityChanged(); tick();
  p.confirm(); await pending;
  game.user.targets = new Set([ground, flying]);
  assert.equal(api.restoreConfirmedTargets(sphereActivity), true); assert.deepEqual(selected(), ['flying']);
  game.user.targets.clear();
  assert.equal(api.restoreConfirmedTargets(sphereActivity), false, 'manual deselection is never overwritten by a second restoration');
  api.onTokensChanged(); assert.equal(frames.size, 0, 'no preview polling while idle');
  const cancelled = preview(); api.prepareAbilityTemplates(sphereActivity, [cancelled]);
  const promise = cancelled.drawPreview().catch(() => {}); tick(); cancelled.cancel(); await promise;
  assert.deepEqual(selected(), [], 'cancel restores prior targets');
  assert.equal(wheelListeners.size, 0);
  api.onCanvasTearDown(); assert.equal(frames.size, 0);

  // Public Region placement has no preview in preConfirm. Check a wholly
  // unbounded sphere, then its first elevation-wheel normalization.
  const native = region({ bottom: null, top: null });
  canvas.regions = { async placeRegions(_data, opts) {
    const object = { document: native, refresh() {} };
    opts.onMove({ document: native, preview: object, regionIndex: 0 }); tick();
    for (const listener of wheelListeners) listener({ target: view, shiftKey: true, deltaY: -1, preventDefault() {}, stopImmediatePropagation() {} });
    assert.equal(native.elevation.bottom, -15); assert.equal(native.elevation.top, 25);
    assert.equal(geometry.prepare(native, sphereActivity).origin, 5);
    opts.preConfirm({ document: native, regionIndex: 0 });
    assert.deepEqual(selected(), ['ground'], 'preConfirm retains the live sphere instead of returning a planar hit');
    await opts.preCommit([native]); return [native];
  } };
  api.installRegionPlacement(); await canvas.regions.placeRegions([{}]);
  assert.equal(wheelListeners.size, 0);

  // Rescanning committed Regions during confirmation uses the same volume,
  // instead of restoring the old planar set. Native membership is deliberately
  // too broad here, so this catches accidental use of the fallback.
  native.id = 'sphere-region'; native.parent = canvas.scene;
  native.elevation = { bottom: 5, top: 45, topInclusive: true };
  native.flags = { dnd5e: { origin: sphereActivity.uuid } };
  canvas.scene.regions = [native]; game.user.id = 'player';
  context.ui = { controls: { control: { name: 'tokens' }, tool: { name: 'target' } } };
  context.performance = { now: () => 1 };
  context.geometry = geometry;
  for (const t of [ground, flying]) t.document.testInsideRegion = () => true;
  vm.runInContext(loadTargetingSource(), context);
  const targeting = vm.runInContext('createTargetingSubsystem({prepareArea: (doc, activity) => geometry.prepare(doc, activity)})', context);
  game.user.targets = new Set([flying]);
  targeting.begin({ id: 'height-confirmation', activity: sphereActivity }); tick(); tick();
  assert.deepEqual(selected(), ['flying']);
  flying.document.elevation = 100;
  targeting.onUpdateToken(flying.document, { elevation: 100 }); tick();
  assert.deepEqual(selected(), [], 'moving token vertically removes it from confirmed area');
  flying.document.elevation = 0; flying.document.depth = 5;
  targeting.onUpdateToken(flying.document, { elevation: 0, depth: 5 }); tick();
  assert.deepEqual(selected(), [], 'depth cannot substitute for cube mid-height during confirmation');
  flying.document.elevation = 25;
  targeting.onUpdateToken(flying.document, { elevation: 25 }); tick();
  assert.deepEqual(selected(), ['flying'], 'confirmation uses the same mid-height membership as preview');
  targeting.end({ restoreTool: false });
  console.log('PASS: sphere/cube/cylinder/cone sections, width-based mid-height, region clipping, wheel lifecycle and cache invalidation');
  console.log(JSON.stringify({ tokens: 1000, frames: 60, nativePointBuilds: 0, tokenFootprintBuilds: 1000, detailedHorizontalTests: 3000,
    modelOnly: true }, null, 2));
})().catch(error => { console.error(error); process.exitCode = 1; });
