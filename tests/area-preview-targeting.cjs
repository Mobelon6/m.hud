'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { sanitizeModuleSource } = require('./load-runtime-source.cjs');
const source = require("./load-runtime-source.cjs").loadAreaCompatibilitySource() + "\n" + ['area-volume.js', 'area-preview.js'].map(name => sanitizeModuleSource(
  fs.readFileSync(path.join(__dirname, '../scripts/targeting', name), 'utf8'))).join('\n');
let nextFrame = 0;
const frames = new Map();
const tokens = [
  { id: 'a', center: { x: 10, y: 0 } },
  { id: 'b', center: { x: 110, y: 0 } },
  { id: 'hidden', center: { x: 10, y: 0 }, hidden: true },
  { id: 'invisible', center: { x: 10, y: 0 }, isVisible: false },
  { id: 'large', center: { x: 210, y: 0 }, edge: { x: 190, y: 0 } }
];
const game = { user: { isGM: false, targets: new Set([tokens[1]]) } };
let writes = 0;
for (const token of tokens) token.document = {
  hidden: token.hidden,
  x: token.center.x - 5, y: token.center.y - 5, width: 0.1, height: 0.1, elevation: 0,
  getSize: () => ({ width: 10, height: 10 }),
  getCenterPoint: () => token.center,
  getContainmentTestPoints: () => [token.edge ?? token.center],
  testInsideRegion: region => region.contains(token.edge ?? token.center)
};
let place;
const scene = { tokens: new Map() };
for (const token of tokens) {
  Object.assign(token.document, { id: token.id, parent: scene, object: token });
  token.isVisible ??= true;
  scene.tokens.set(token.id, token.document);
}
const canvas = { scene, tokens: { placeables: tokens,
  setTargets(ids, options) {
    assert.equal(options.mode, 'replace'); writes++;
    game.user.targets = new Set(tokens.filter(t => ids.has(t.id)));
  } }, regions: {
    async placeRegion(data, options) { return this.placeRegions([data], options); },
    async placeRegions(data, options) { return place(data, options); }
  } };
const wheelListeners = new Set();
const labels = [];
const view = {}; canvas.app = { view }; canvas.grid = { distance: 5 }; canvas.scene.grid = { units: 'ft' };
const dom = {
  addEventListener(name, handler, options) { if (name === 'wheel') { assert.equal(options.capture, true); assert.equal(options.passive, false); wheelListeners.add(handler); } },
  removeEventListener(name, handler) { if (name === 'wheel') wheelListeners.delete(handler); },
  createElement() { return { style: {}, remove() { this.removed = true; } }; },
  body: { append(label) { labels.push(label); } }
};
const wheel = (deltaY, extra = {}) => {
  const event = { target: view, shiftKey: true, deltaY, clientX: 200, clientY: 200,
    preventDefault() { this.prevented = true; }, stopImmediatePropagation() { this.stopped = true; }, ...extra };
  for (const listener of wheelListeners) listener(event);
  return event;
};
const context = vm.createContext({ game, canvas, console, document: dom,
  requestAnimationFrame: fn => { const id = ++nextFrame; frames.set(id, fn); return id; },
  cancelAnimationFrame: id => frames.delete(id)
});
vm.runInContext(source, context);
let activeContext = { activity: { target: { template: { type: 'circle' } } } };
context.getContext = () => activeContext;
const api = vm.runInContext('createAreaPreviewTargeting({getContext})', context);
const selected = () => [...game.user.targets].map(t => t.id).sort();
const tick = () => { const queued = [...frames.values()]; frames.clear(); queued.forEach(fn => fn()); };
const circle = x => ({ documentName: 'Region', x, contains(p) { return Math.abs(p.x - this.x) <= 20; } });
const args = document => ({ document, preview: { document }, regionIndex: 0 });
(async () => {
  api.installRegionPlacement();
  api.installRegionPlacement();
  let priorMove = 0, priorRotate = 0, priorChange = 0, priorCommit = 0;
  place = async (_data, opts) => {
    const region = circle(10);
    assert.equal(opts.onMove(args(region)), false, 'existing callback return preserved');
    assert.deepEqual(selected(), ['b'], 'targets wait until Core has refreshed geometry');
    tick();
    assert.deepEqual(selected(), ['a'], 'real targets acquired before confirmation; hidden/invisible excluded');
    const baseline = writes;
    opts.onMove(args(region)); tick();
    assert.equal(writes, baseline, 'unchanged footprint causes no target broadcast');
    opts.onMove(args(region));
    region.x = 110; // Core applies snapped geometry AFTER the move callback.
    tick();
    assert.deepEqual(selected(), ['b'], 'leaving token is released and entering token acquired');
    opts.onRotate(args(region)); region.x = 190; tick();
    assert.deepEqual(selected(), ['large'], 'rotation/shape change and large-token containment');
    opts.onChange(args(region)); tick();
    opts.preConfirm(args(region));
    region.x = 10;
    await opts.preCommit([region]);
    assert.deepEqual(selected(), ['a'], 'confirmed footprint published before workflow continues');
    return [region];
  };
  await canvas.regions.placeRegion({}, {
    onMove() { priorMove++; return false; }, onRotate() { priorRotate++; },
    onChange() { priorChange++; }, preCommit() { priorCommit++; }
  });
  assert.equal(priorMove, 3); assert.equal(priorRotate, 1);
  assert.equal(priorChange, 1); assert.equal(priorCommit, 1);
  assert.deepEqual(selected(), ['a']); assert.equal(frames.size, 0);
  place = async (_data, opts) => {
    opts.onMove(args(circle(110))); tick(); assert.deepEqual(selected(), ['b']);
    return null;
  };
  await canvas.regions.placeRegions([{}]);
  assert.deepEqual(selected(), ['a'], 'cancel restores original targets');
  place = async (_data, opts) => { opts.onMove(args(circle(110))); tick(); throw Error('placement'); };
  await assert.rejects(canvas.regions.placeRegions([{}]), /placement/);
  assert.deepEqual(selected(), ['a'], 'failure restores targets');
  place = async (_data, opts) => {
    opts.onMove(args(circle(110)));
    activeContext = null; tick();
    return null;
  };
  await canvas.regions.placeRegions([{}]);
  assert.deepEqual(selected(), ['a'], 'replaced session ignores queued work and restoration');

  // Model public DnD5e AbilityTemplate boundary: document updates, then refresh,
  // drawPreview resolves on confirmation and rejects on right-click cancellation.
  function template(x) {
    let resolve, reject;
    return { document: { x, y: 0 },
      shape: { contains: (px, py) => Math.abs(px) <= 20 && Math.abs(py) <= 20 },
      refresh() { return this; },
      drawPreview() { return new Promise((yes, no) => { resolve = yes; reject = no; }); },
      confirm() { resolve([this.document]); }, cancel() { reject(undefined); }
    };
  }
  const first = template(10), second = template(110);
  api.prepareAbilityTemplates({}, [first, second]);
  let pending = first.drawPreview(); tick(); assert.deepEqual(selected(), ['a']);
  first.document.x = 110; first.refresh(); tick(); assert.deepEqual(selected(), ['b']);
  first.document.x = 10; first.refresh();
  first.confirm(); await pending;
  assert.deepEqual(selected(), ['a'], 'immediate click flushes pending geometry');
  pending = second.drawPreview(); tick(); assert.deepEqual(selected(), ['a', 'b'], 'multiple areas form union');
  const caught = pending.catch(() => {}); second.cancel(); await caught;
  assert.deepEqual(selected(), ['a'], 'cancel second area keeps first confirmed footprint');
  assert.equal(frames.size, 0);
  // Real AbilityTemplate confirmation clears the preview container BEFORE
  // the creation promise resolves. The 0.2.489 model omitted this lifecycle.
  const destroyedTemplate = template(110);
  api.prepareAbilityTemplates({}, [destroyedTemplate]);
  pending = destroyedTemplate.drawPreview(); tick();
  assert.deepEqual(selected(), ['b']);
  destroyedTemplate.shape = null;
  destroyedTemplate.destroyed = true;
  game.user.targets.clear(); // A creation-time integration also cleared native targets.
  destroyedTemplate.confirm(); await pending;
  assert.deepEqual(selected(), ['b'], 'destroyed legacy preview retains confirmed targets');

  activeContext = { activity: { target: { template: { type: 'circle' } } } };
  place = async (_data, opts) => {
    const region = circle(10);
    const preview = { document: region, destroyed: false };
    opts.onMove({ document: region, preview, regionIndex: 0 }); tick();
    assert.deepEqual(selected(), ['a']);
    preview.destroyed = true;
    region.contains = () => { throw Error('preview geometry destroyed'); };
    await opts.preCommit([region]);
    game.user.targets.clear();
    return [region];
  };
  await canvas.regions.placeRegions([{}]);
  assert.deepEqual(selected(), ['a'], 'destroyed region preview retains confirmed targets');

  place = async (_data, opts) => {
    const first = circle(10), second = circle(110);
    const preview = { document: first, destroyed: false };
    opts.onMove({ document: first, preview, index: 0 }); tick();
    preview.destroyed = true;
    opts.onMove({ document: second, preview: { document: second }, index: 0 }); tick();
    assert.deepEqual(selected(), ['a', 'b'], 'public document identity preserves multiple Regions without an internal regionIndex');
    await opts.preCommit([first, second]); return [first, second];
  };
  await canvas.regions.placeRegions([{}, {}]);

  game.user.isGM = true;
  const gmTemplate = template(10); api.prepareAbilityTemplates({}, [gmTemplate]);
  pending = gmTemplate.drawPreview(); tick();
  assert.deepEqual(selected(), ['a', 'hidden', 'invisible'], 'GM sees hidden tokens');
  gmTemplate.confirm(); await pending;
  game.user.isGM = false;
  const elevated = template(10);
  elevated.document.elevation = 0;
  elevated.document.updateSource = update => Object.assign(elevated.document, update);
  api.prepareAbilityTemplates({}, [elevated]);
  pending = elevated.drawPreview(); tick();
  assert.equal(wheelListeners.size, 1);
  assert.equal(wheel(-100).stopped, true);
  assert.equal(elevated.document.elevation, 5, 'wheel up raises by one scene grid distance');
  assert.equal(wheel(100).prevented, true);
  assert.equal(elevated.document.elevation, 0);
  wheel(100); assert.equal(elevated.document.elevation, -5, 'negative elevation allowed');
  assert.equal(wheel(-100, { shiftKey: false }).stopped, undefined, 'ordinary wheel remains native');
  assert.equal(wheel(-100, { ctrlKey: true }).stopped, undefined, 'modified browser zoom remains native');
  assert.equal(wheel(-100, { target: {} }).stopped, undefined, 'HUD/dialog scroll is not consumed');
  assert.match(labels.at(-1).textContent, /-5 ft/);
  elevated.confirm(); await pending;
  assert.equal(wheelListeners.size, 0, 'confirmation releases capture listener');
  assert.equal(labels.at(-1).removed, true);

  const rejected = template(10); rejected.document.updateSource = () => {};
  api.prepareAbilityTemplates({}, [rejected]); pending = rejected.drawPreview();
  const rejection = pending.catch(() => {}); rejected.cancel(); await rejection;
  assert.equal(wheelListeners.size, 0, 'cancellation releases capture listener');

  place = async (_data, opts) => {
    const region = circle(10); region.elevation = { bottom: 10, top: 25, topInclusive: true };
    region.updateSource = update => Object.assign(region, update);
    const preview = { document: region, refresh() {} };
    opts.onMove({ document: region, preview, regionIndex: 0 }); tick();
    wheel(-100); tick();
    assert.equal(region.elevation.bottom, 15); assert.equal(region.elevation.top, 30);
    assert.equal(region.elevation.topInclusive, true, 'region thickness and top inclusion retained');
    await opts.preCommit([region]); return [region];
  };
  await canvas.regions.placeRegions([{}], { allowRotation: false });
  assert.equal(wheelListeners.size, 0);
  place = async (_data, opts) => {
    const region = circle(10); region.elevation = { bottom: null, top: null };
    region.updateSource = update => Object.assign(region, update);
    opts.onMove({ document: region, preview: { document: region }, regionIndex: 0 });
    wheel(-100);
    assert.equal(region.elevation.bottom, 5); assert.equal(region.elevation.top, null);
    api.onCanvasTearDown(); assert.equal(wheelListeners.size, 0, 'scene teardown releases active capture');
    return null;
  };
  await canvas.regions.placeRegions([{}]);
  console.log('PASS: live area preview targets, snapping, rotation, visibility, cancellation and callback composition');
})().catch(error => { console.error(error); process.exitCode = 1; });
