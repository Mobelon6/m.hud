'use strict';
// Execute complete subsystem factories with deterministic canvas/DOM models.
// Operation counts verify eliminated work; they are not live Foundry timings.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { sanitizeModuleSource, loadAreaCompatibilitySource } = require('./load-runtime-source.cjs');
const read = file => (file === 'targeting/index.js' ? loadAreaCompatibilitySource() + '\n' : '')
  + sanitizeModuleSource(fs.readFileSync(path.join(__dirname, '../scripts', file), 'utf8'));
function scheduler() {
  let id = 0;
  const frames = new Map();
  return { frames, requestAnimationFrame(fn) { frames.set(++id, fn); return id; },
    cancelAnimationFrame(id) { frames.delete(id); },
    tick() { const batch = [...frames.values()]; frames.clear(); batch.forEach(fn => fn()); } };
}
function factory(file, name, globals, deps) {
  const context = vm.createContext({ console, queueMicrotask, ...globals, deps });
  vm.runInContext(read(file) + `\nglobalThis.api=${name}(deps);`, context);
  return { api: context.api, context };
}

function distanceModel(n = 100) {
  const q = scheduler();
  const counts = { measurements: 0, elements: 0, replacements: 0, filters: 0, destroyed: 0 };
  class Element {
    constructor() { counts.elements++; this.children = []; this.dataset = {}; this.style = { setProperty() {} }; this.textContent = ''; }
    get isConnected() { return this === body || Boolean(this.parent?.isConnected); }
    append(node) { node.remove(); this.children.push(node); node.parent = this; }
    remove() { if (this.parent) this.parent.children.splice(this.parent.children.indexOf(this), 1); this.parent = null; }
    replaceChildren() { counts.replacements++; for (const child of [...this.children]) child.remove(); }
  }
  const body = new Element(); counts.elements = 0;
  const document = { body, createElement: () => new Element(), getElementById: id => body.children.find(e => e.id === id) };
  const token = (id, x) => ({ id, actor: {}, parent: {}, w: 100, h: 100, mesh: {}, isVisible: true,
    document: { id, x, y: 0, elevation: 0, width: 1, height: 1 },
    get center() { return { x: this.document.x + this.w / 2, y: this.document.y + this.h / 2 }; } });
  const caster = token('caster', 0);
  const tokens = Array.from({ length: n }, (_, i) => token(`t${i}`, (i + 1) * 100));
  const activity = { range: { units: 'any' }, target: { template: { type: 'circle' } } };
  const state = { app: {} };
  const settings = { targetDistanceIndicatorEnabled: true, targetDistanceIndicatorSize: 100,
    rulerDragDistanceIndicatorEnabled: true, tokenDragDistanceIndicatorEnabled: true, tokenHoverDistanceIndicatorEnabled: true };
  let pan = 0;
  const scene = { id: 'scene', grid: { units: 'ft', distance: 5 }, tokens: new Map() };
  for (const t of [caster, ...tokens]) {
    t.document.parent = scene; t.document.object = t; scene.tokens.set(t.id, t.document);
  }
  const canvas = { ready: true, scene, dimensions: { size: 100 },
    controls: {}, tokens: { controlled: [caster], placeables: [caster, ...tokens], preview: { children: [] } },
    grid: { isSquare: true, measurePath(points) { counts.measurements++; return { distance: Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y) / 20 }; } },
    stage: { toGlobal: p => ({ x: p.x + pan, y: p.y }) },
    app: { canvas: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 20000, height: 1000 }) }, renderer: { screen: { width: 20000, height: 1000 } } } };
  const deps = { MODULE_ID: 'dio-combat-hud', uiState: {}, hudTargetConfirmationState: state,
    hudTargetConfirmationActivity: () => activity, hudTargetRangeSourceToken: () => caster, hudTargetTokenId: t => t.id,
    layoutSettings: () => settings, normalizeHexColor: () => '#ffffff', clampNumber: (v, lo, hi, fallback) => v ?? fallback,
    createOutlineFilter() { counts.filters++; return { destroy() { counts.destroyed++; } }; } };
  const { api, context } = factory('token-distance/index.js', 'createTokenDistanceSubsystem', {
    ...q, document, canvas, window: { innerWidth: 20000, innerHeight: 1000 }, game: { user: { isGM: false } },
    CONFIG: { DND5E: { movementUnits: { ft: { conversion: 1 } } } }, PIXI: { Point: class { constructor(x, y) { this.x = x; this.y = y; } } }
  }, deps);
  const root = () => body.children.find(e => e.id === 'dio-hud-target-distance-layer');
  return { api, context, q, counts, tokens, caster, activity, state, settings, canvas, root, pan: value => { pan = value; } };
}

function distances() {
  const m = distanceModel();
  const { api, q, counts, tokens, caster, canvas } = m;
  api.scheduleDistanceRefresh(); q.tick();
  assert.equal(counts.measurements, 100);
  assert.equal(counts.elements, 101);
  const first = m.root().children[0];
  for (let i = 0; i < 60; i++) { api.onPointerActivity({ altKey: false }); q.tick(); }
  assert.equal(counts.measurements, 100, 'stationary area pointer does not remeasure distances');
  for (let i = 0; i < 5; i++) { api.scheduleTargetRangeRefresh(); q.tick(); q.tick(); }
  assert.equal(counts.measurements, 100, 'labels and highlights share geometric measurements');
  assert.equal(counts.elements, 101, 'labels are reused');
  assert.equal(counts.replacements, 0);
  assert.equal(counts.filters, 100);
  assert.equal(counts.destroyed, 0, 'unchanged highlights do not churn filters');
  const metrics = { stationaryPointerFrames: 60, measurements: counts.measurements,
    elementsCreated: counts.elements, replacements: counts.replacements,
    fiveRangeRefreshes: { additionalMeasurements: 0, filtersCreated: counts.filters, filtersDestroyed: counts.destroyed } };

  tokens[0].document.x = 200; // Render-time geometry also catches an animation without an update hook.
  api.onTokenDrawOrRefresh(tokens[0]); q.tick();
  assert.equal(counts.measurements, 101);
  assert.equal(m.root().children[0], first);
  assert.equal(first.textContent, '10 ft');
  m.pan(20); api.onCanvasPan(); q.tick();
  assert.equal(first.style.left, '270px');
  assert.equal(counts.measurements, 101, 'pan reprojects but does not remeasure');
  caster.document.elevation = 5;
  api.onTokenUpdated(caster, { elevation: 5 }); q.tick(); q.tick();
  assert.equal(first.textContent, '11.2 ft', 'height still counts exactly once');
  const measured = counts.measurements;
  api.targetTokenDistance(caster, tokens[0]); api.targetTokenDistance(caster, tokens[0]);
  assert.equal(counts.measurements, measured + 2, 'public range validation is uncached');

  const foreign = {};
  const oldMesh = tokens[0].mesh;
  oldMesh.filters.push(foreign);
  tokens[0].mesh = { filters: [foreign] };
  api.onTokenDrawOrRefresh(tokens[0]); q.tick(); q.tick();
  assert.equal(oldMesh.filters.length, 1);
  assert.equal(oldMesh.filters[0], foreign, 'other modules filters survive mesh replacement');
  assert.equal(tokens[0].mesh.filters.length, 2);
  assert.equal(counts.filters, 101);
  assert.equal(counts.destroyed, 1);
  const retained = tokens[0].mesh.filters[1];
  tokens[0].mesh.filters = [foreign];
  api.scheduleTargetRangeRefresh(); q.tick(); q.tick();
  assert.equal(tokens[0].mesh.filters[1], retained, 'detached filter is reattached, not recreated');

  tokens[1].document.hidden = true;
  api.onTokenUpdated(tokens[1], { hidden: true }); q.tick(); q.tick();
  assert.equal(m.root().children.length, 99);
  assert.equal(tokens[1].mesh.filters, null, 'hidden tokens lose outlines');
  assert.equal(counts.destroyed, 2);
  const beforeInvalidation = counts.measurements;
  api.onMeasurementChanged(); q.tick(); q.tick();
  assert.equal(counts.measurements, beforeInvalidation + 99, 'settings/wall/vision invalidation remeasures visible candidates once');
  m.activity.range = { units: 'ft', value: 12 };
  api.onMeasurementChanged(); q.tick(); q.tick();
  assert.equal(m.root().children.length, 1, 'range reduction removes stale labels');
  assert.equal(tokens[2].mesh.filters, null, 'out-of-range filters are removed');
  assert.equal(m.root().children[0], first, 'remaining label survives range changes');

  // Ambient modes retain live pointer updates and priority after confirmation closes.
  m.state.app = null;
  api.teardownTargetConfirmationOverlay(); q.tick();
  assert.equal(m.root(), undefined);
  assert.equal(tokens[0].mesh.filters.length, 1, 'teardown removes only Dio filters');
  canvas.controls.ruler = { active: true, destination: { x: 0, y: 50 } };
  api.onPointerActivity({ altKey: false }); q.tick();
  const rulerLabel = m.root().children[0];
  const rulerText = rulerLabel.textContent;
  canvas.controls.ruler.destination.x = 200;
  api.onPointerActivity({ altKey: false }); q.tick();
  assert.notEqual(rulerLabel.textContent, rulerText, 'native ruler updates while moving');
  canvas.controls.ruler.active = false;
  api.onPointerActivity({ altKey: false }); q.tick();
  assert.equal(m.root(), undefined, 'ending the ruler clears labels even without Alt changing');
  caster.isDragged = true; caster.sourceId = 'caster';
  const preview = { previewType: 'dragging', sourceId: 'caster', center: { x: 150, y: 50 } };
  canvas.tokens.preview.children = [preview];
  api.onPointerActivity({ altKey: false }); q.tick();
  const dragLabel = m.root().children[0], dragText = dragLabel.textContent;
  preview.center.x = 200;
  api.onPointerActivity({ altKey: false }); q.tick();
  assert.notEqual(dragLabel.textContent, dragText, 'drag preview center stays live');
  caster.isDragged = false;
  api.onPointerActivity({ altKey: false }); q.tick();
  assert.equal(m.root(), undefined, 'ending/cancelling a drag clears labels');
  api.onPointerActivity({ altKey: true }); q.tick();
  assert.equal(m.root().children[0].dataset.distanceMode, 'token-hover-all');
  api.onPointerActivity({ altKey: false }); q.tick();
  assert.equal(m.root(), undefined, 'Alt release clears ambient labels');
  canvas.ready = false; api.onCanvasTearDown(); q.tick();
  assert.equal(m.root(), undefined);
  assert.equal(q.frames.size, 0);
  return metrics;
}

async function markers() {
  let scans = 0, entries = 0, membershipChecks = 0, loads = 0, release;
  const tokens = Array.from({ length: 100 }, (_, i) => ({ id: `t${i}`, w: 100, h: 100, parent: {}, targetArrows: { renderable: true },
    targetPips: { renderable: true }, children: [], addChild(sprite) { sprite.parent = this; this.children.push(sprite); },
    removeChild(sprite) { this.children.splice(this.children.indexOf(sprite), 1); sprite.parent = null; } }));
  const targets = new Set(tokens);
  targets.has = t => { membershipChecks++; return Set.prototype.has.call(targets, t); };
  targets.values = function* () { scans++; for (const t of Set.prototype.values.call(targets)) { entries++; yield t; } };
  class Sprite { constructor(texture) { this.texture = texture; this.anchor = this.position = this.scale = { set() {} }; } destroy() {} }
  const game = { user: { targets }, settings: { get: () => null } };
  const canvas = { ready: true, tokens: { placeables: tokens } };
  const { api } = factory('targeting/index.js', 'createTargetingSubsystem', { game, canvas, PIXI: { Sprite,
    Assets: { load() { loads++; return new Promise(resolve => { release = resolve; }); } } } }, {});
  for (const token of tokens) api.onTokenDrawOrRefresh(token);
  targets.delete(tokens[0]); // Selection changed before asynchronous texture load completed.
  release({ width: 100, height: 100 }); await new Promise(resolve => setImmediate(resolve));
  assert.equal(scans, 0); assert.equal(entries, 0);
  assert.equal(membershipChecks, 200, 'constant-time membership before and after loading');
  assert.equal(loads, 1);
  assert.equal(tokens[0].children.length, 0, 'async untarget must not restore a stale marker');
  assert.equal(tokens[0].targetArrows.renderable, true);
  assert.equal(tokens[1].children.length, 1);
  assert.equal(tokens[1].targetArrows.renderable, false);
  assert.equal(tokens[1].targetPips.renderable, true, 'other-user pips stay native');
  api.onTokenDrawOrRefresh(tokens[1]); await new Promise(resolve => setImmediate(resolve));
  assert.equal(tokens[1].children.length, 1, 'sprite is reused');
  targets.delete(tokens[1]); api.onTargetToken(game.user, tokens[1], false);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(tokens[1].children.length, 0);
  assert.equal(tokens[1].targetArrows.renderable, true);
  api.onCanvasTearDown();
  assert.equal(tokens[99].children.length, 0);
  return { selected: 100, targetEntriesVisited: entries, selectedSetScans: scans, membershipChecksForInitialRefresh: 200, textureLoads: loads };
}

function movement() {
  const q = scheduler(); let collisions = 0, visibility = 0, clipped = false, wall = false, budget = 10;
  const doc = (id, x) => ({ id, x, y: 0, elevation: 0, width: 1, height: 1, isOwner: true,
    getMovementOrigin: p => p, getOccupiedGridSpaceOffsets(p) { return [{ i: Math.floor((p?.y ?? this.y) / 100), j: Math.floor((p?.x ?? this.x) / 100) }]; } });
  const token = { id: 'caster', actor: {}, document: doc('caster', 0), isVisible: true, checkCollision() { collisions++; return wall; } };
  const blocker = { id: 'blocker', actor: {}, document: doc('blocker', 100), isVisible: true };
  let fill, hole = false;
  const graphics = { fills: [], clear() { this.fills = []; fill = null; },
    beginFill() { fill = { outer: null, holes: [] }; hole = false; }, endFill() { this.fills.push(fill); fill = null; },
    beginHole() { hole = true; }, endHole() { hole = false; },
    drawPolygon(points) { if (fill) { if (hole) fill.holes.push(points); else fill.outer = points; } },
    lineStyle() {}, moveTo() {}, lineTo() {} };
  const grid = { distance: 5, size: 100, isSquare: true, isGridless: false,
    getOffset: p => ({ i: Math.floor(p.y / 100), j: Math.floor(p.x / 100) }),
    getTopLeftPoint: p => ({ x: p.j * 100, y: p.i * 100 }), getCenterPoint: p => ({ x: p.j * 100 + 50, y: p.i * 100 + 50 }),
    getVertices: p => [{ x: p.j * 100, y: p.i * 100 }, { x: p.j * 100 + 100, y: p.i * 100 }, { x: p.j * 100 + 100, y: p.i * 100 + 100 }, { x: p.j * 100, y: p.i * 100 + 100 }],
    getAdjacentOffsets: p => [-1, 0, 1].flatMap(i => [-1, 0, 1].filter(j => i || j).map(j => ({ i: p.i + i, j: p.j + j }))) };
  const scene = { id: 'scene', grid, tokens: new Map() };
  for (const t of [token, blocker]) {
    t.document.parent = scene;
    t.document.object = t;
    scene.tokens.set(t.document.id, t.document);
  }
  const canvas = { ready: true, grid, scene, tokens: { controlled: [token], placeables: [token, blocker] },
    dimensions: { uiScale: 1, sceneRect: { contains: () => true } },
    visibility: { tokenVision: true, testVisibility() { visibility++; return !clipped; } },
    interface: { grid: { clearHighlightLayer() { graphics.clear(); }, getHighlightLayer: () => graphics } } };
  const { api } = factory('movement-range/index.js', 'createMovementRangeSubsystem', { ...q, canvas, game: { user: { isGM: false } },
    CONFIG: { Token: { movement: { actions: { walk: {} } } } }, PIXI: { LINE_CAP: { ROUND: 1 }, LINE_JOIN: { ROUND: 1 } } }, {
    MODULE_ID: 'dio-combat-hud', moduleSetting: () => true, layoutSettings: () => ({ movementRangeCornerSmoothing: 0 }),
    normalizeHexColor: () => '#ffffff', clampNumber: (v, a, b, f) => v ?? f,
    movementControlModel: () => ({ selectedType: 'walk', sceneBudget: budget, selected: { value: budget }, entries: [{ type: 'walk', remaining: budget }] }) });
  const inside = (point, points) => {
    let result = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const a = points[i], b = points[j];
      if ((a.y > point.y) !== (b.y > point.y) && point.x < (b.x - a.x) * (point.y - a.y) / (b.y - a.y) + a.x) result = !result;
    }
    return result;
  };
  const filled = (x, y) => graphics.fills.some(f => inside({ x, y }, f.outer) && !f.holes.some(h => inside({ x, y }, h)));
  api.scheduleRefresh(); q.tick();
  assert.equal(filled(150, 50), false, 'visible blocker occupies a hole');
  const firstCollisions = collisions, firstVisibility = visibility;
  api.onVisibilityRefresh(); api.onVisibilityRefresh(); q.tick();
  assert.equal(collisions, firstCollisions, 'unchanged visibility blockers avoid BFS/wall queries');
  assert.ok(visibility > firstVisibility, 'visibility still clips cached reachability');
  const metrics = { unchangedVisibilityRefreshes: 2, additionalWallCollisionCalls: 0, initialWallCollisionCalls: firstCollisions };
  blocker.isVisible = false;
  api.onVisibilityRefresh();
  assert.equal(graphics.fills.length, 0, 'clear immediately before redrawing for privacy');
  q.tick();
  assert.ok(collisions > firstCollisions, 'disappearing blocker rebuilds reachability');
  assert.equal(filled(150, 50), true, 'unseen blocker must leave no revealing hole');
  let baseline = collisions;
  clipped = true; api.onVisibilityRefresh(); q.tick();
  assert.equal(collisions, baseline);
  assert.equal(graphics.fills.length, 0, 'cached overlay disappears when sight closes');
  clipped = false; blocker.isVisible = true; api.onVisibilityRefresh(); q.tick();
  assert.ok(collisions > baseline); assert.equal(filled(150, 50), false);
  baseline = collisions; blocker.document.x = 200; api.onVisibilityRefresh(); q.tick();
  assert.ok(collisions > baseline); assert.equal(filled(150, 50), true); assert.equal(filled(250, 50), false);
  baseline = collisions; budget = 15; api.onVisibilityRefresh(); q.tick();
  assert.ok(collisions > baseline, 'changed movement budget is not reused');
  baseline = collisions; token.document.x = 100; api.onVisibilityRefresh(); q.tick();
  assert.ok(collisions > baseline, 'changed source position is not reused');
  wall = true; api.invalidate({ clearCache: true, clearLayer: true }); api.onVisibilityRefresh(); q.tick();
  assert.equal(filled(150, 50), true); assert.equal(filled(50, 50), false, 'wall invalidation recomputes collision-limited field');
  api.scheduleRefresh(); api.onVisibilityRefresh();
  assert.equal(q.frames.size, 1, 'full refresh supersedes visibility redraw');
  q.tick();
  api.onVisibilityRefresh(); api.scheduleRefresh();
  assert.equal(q.frames.size, 1, 'full refresh also cancels an earlier queued visibility redraw');
  q.tick(); api.clear(); q.tick();
  assert.equal(q.frames.size, 0); assert.equal(graphics.fills.length, 0);
  return metrics;
}

(async () => {
  const counts = { distances: distances(), markers: await markers(), movement: movement() };
  console.log('PASS: overlay performance behavior, cache invalidation, ambient modes, marker races and blocker privacy');
  console.log(JSON.stringify(counts, null, 2));
})().catch(error => { console.error(error); process.exitCode = 1; });
