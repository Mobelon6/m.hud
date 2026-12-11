'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { sanitizeModuleSource } = require('./load-runtime-source.cjs');
let horizontalCalls = 0, sizeCalls = 0;
const seenPoints = new Set();
class Rectangle {
  constructor(x, y, width, height) { Object.assign(this, { x, y, width, height }); }
  getBounds() { return this; }
  contains(x, y) { horizontalCalls++; return x >= this.x && x <= this.x + this.width && y >= this.y && y <= this.y + this.height; }
}
class Circle {
  constructor(x, y, radius) { Object.assign(this, { x, y, radius }); }
  getBounds() { return new Rectangle(this.x - this.radius, this.y - this.radius, this.radius * 2, this.radius * 2); }
  contains(x, y) { horizontalCalls++; return (x - this.x) ** 2 + (y - this.y) ** 2 <= this.radius ** 2; }
}
const canvas = { grid: { size: 100, distance: 5, isSquare: true }, dimensions: { distancePixels: 20 },
  scene: { grid: { size: 100, distance: 5, units: 'ft' } } };
const context = vm.createContext({ canvas, PIXI: { Rectangle, Circle } });
vm.runInContext(require("./load-runtime-source.cjs").loadAreaCompatibilitySource() + "\n" + sanitizeModuleSource(fs.readFileSync(path.join(__dirname, '../scripts/targeting/area-volume.js'), 'utf8')), context);
const geometry = vm.runInContext('createAreaVolumeGeometry()', context);
function token(x = 0, y = 0, width = 1, height = width, elevation = 0) {
  return { document: { x, y, width, height, elevation, depth: 100,
    getSize() { sizeCalls++; return { width: this.width * 100, height: this.height * 100 }; },
    getContainmentTestPoints() { throw Error('corner/mesh containment must not run'); } } };
}
function legacy(shape, extra = {}) {
  const document = { x: 0, y: 0, elevation: 0, ...extra };
  const object = { document, shape };
  return { document, object };
}
function volume(area, activity = null) { return geometry.prepare(area.document, activity, area.object); }
const actor = token();
for (const [width, expected] of [[49.9, false], [50, true], [50.1, true], [100, true]]) {
  const v = volume(legacy(new Rectangle(0, 0, width, 100)));
  assert.equal(v.coverage, 'exact');
  assert.equal(v.contains(actor), expected, `exact ${width}% coverage`);
}
assert.equal(volume(legacy(new Rectangle(-100, 0, 100, 100))).contains(actor), false, 'edge-only contact has zero area');
assert.equal(volume(legacy(new Rectangle(0, 0, 1, 100))).contains(actor), false, 'thin line cannot qualify by touching corners');
assert.equal(volume(legacy(new Rectangle(0, 0, 100, 100), { x: 250, y: -100 })).contains(token(250, -100)), true,
  'native local coordinates are translated once');
assert.equal(volume(legacy(new Rectangle(0, 0, 50, 50))).contains(token(0, 0, 0.5)), true,
  'fractional tokens use their actual smaller footprint');
assert.equal(volume(legacy(new Rectangle(25, 0, 24.9, 50))).contains(token(0, 0, 0.5)), false);

// A rotated square (diamond) exactly covers half a 100x100 cell. Native
// quadrilaterals may include a repeated closing vertex and either winding.
function diamond(radius, reverse = false, closed = false) {
  const pairs = [[50 - radius, 50], [50, 50 - radius], [50 + radius, 50], [50, 50 + radius]];
  if (reverse) pairs.reverse();
  if (closed) pairs.push(pairs[0]);
  return { points: pairs.flat() };
}
for (const reverse of [false, true]) for (const closed of [false, true]) {
  assert.equal(volume(legacy(diamond(50, reverse, closed))).contains(actor), true);
  assert.equal(volume(legacy(diamond(49, reverse, closed))).contains(actor), false);
  assert.equal(volume(legacy(diamond(51, reverse, closed))).contains(actor), true);
}
const nativePoints = diamond(50).points;
const snapshot = [...nativePoints];
const nativeRegion = { documentName: 'Region', elevation: { bottom: 0, top: 10, topInclusive: true },
  shapes: [{ type: 'rectangle', width: 100 }], polygons: [{ points: nativePoints }],
  polygonTree: { testPoint() { throw Error('exact contour must not call sample containment'); } } };
const cube = { target: { template: { type: 'cube', size: 5, units: 'ft' } } };
const nativeVolume = geometry.prepare(nativeRegion, cube);
assert.equal(nativeVolume.coverage, 'exact'); assert.equal(nativeVolume.contains(actor), true);
assert.deepEqual(nativePoints, snapshot, 'Core polygon arrays remain unmodified');

// Width sets the conditional cube height, while planar height and Core depth
// are independent. The midpoint belongs to each cell of this token.
const band = { documentName: 'Region', elevation: { bottom: 2, top: 3, topInclusive: true },
  shapes: [{ type: 'rectangle' }], polygons: [{ points: [-1000, -1000, 1000, -1000, 1000, 1000, -1000, 1000] }] };
const bandVolume = geometry.prepare(band, null);
assert.equal(bandVolume.contains(token(0, 0, 1, 4)), true, 'height on the map does not change midpoint');
assert.equal(bandVolume.contains(token(0, 0, 2)), false, 'width=2 shifts midpoint from 2.5 to 5 ft');
assert.equal(bandVolume.contains(token(0, 0, 1, 1, -0.5)), true, 'negative base heights are valid');
band.elevation.topInclusive = false;
assert.equal(geometry.prepare(band, null).contains(token(0, 0, 1, 1, 0.5)), false, 'exclusive top tests the midpoint');

// Generic/native irregular footprints exercise exactly the new vote count.
const order = [[1, 1], [0, 0], [2, 0], [0, 2], [2, 2], [1, 0], [0, 1], [2, 1], [1, 2]];
const votes = count => new Set(order.slice(0, count).map(([i, j]) => `${i}:${j}`));
let accepted = votes(4);
const sampled = { documentName: 'Region', elevation: { bottom: 0, top: 5 },
  shapes: [{ type: 'circle' }], bounds: { x: 0, y: 0, width: 100, height: 100 },
  polygonTree: { testPoint(p, tolerance) {
    assert.equal(tolerance, 0, 'no outward tolerance dilates sample coverage');
    horizontalCalls++; seenPoints.add(p);
    assert.ok(p.x > 0 && p.x < 100 && p.y > 0 && p.y < 100, 'all samples are interior');
    return accepted.has(`${Math.floor(p.x * 3 / 100)}:${Math.floor(p.y * 3 / 100)}`);
  } } };
assert.equal(geometry.prepare(sampled, null).contains(actor), false, 'four of nine fails');
accepted = votes(5); assert.equal(geometry.prepare(sampled, null).contains(actor), true, 'five of nine qualifies');
accepted = votes(2); assert.equal(geometry.prepare(sampled, null).contains(actor), false, 'centre plus one point fails');
accepted = votes(9); seenPoints.clear(); horizontalCalls = 0;
for (let frame = 0; frame < 60; frame++) assert.equal(geometry.prepare(sampled, null).contains(actor), true);
assert.equal(horizontalCalls, 300, 'five hits stop each frame');
assert.equal(seenPoints.size, 5, 'identical cached sample objects are reused across frames');
const oldSizeCalls = sizeCalls;
actor.document.depth = 200; assert.equal(geometry.prepare(sampled, null).contains(actor), true);
assert.equal(sizeCalls, oldSizeCalls, 'depth does not rebuild cells');
actor.document.elevation = 10; assert.equal(geometry.prepare(sampled, null).contains(actor), false);
actor.document.elevation = 0; seenPoints.clear(); geometry.prepare(sampled, null).contains(actor);
assert.equal(sizeCalls, oldSizeCalls + 2, 'elevation changes rebuild the cached token once');

// Holes/native constraints are never bypassed just because an outer contour
// is a rectangle. A small patch surrounding the centre cannot hit a large cell.
const holed = { ...sampled, shapes: [{ type: 'rectangle' }, { type: 'rectangle', hole: true }],
  polygons: [{ points: [0, 0, 100, 0, 100, 100, 0, 100] }],
  polygonTree: { testPoint(p) { return !(p.x > 10 && p.x < 90 && p.y > 10 && p.y < 90); } } };
assert.equal(geometry.prepare(holed, null).coverage, 'samples');
assert.equal(geometry.prepare(holed, null).contains(actor), false);
assert.equal(volume(legacy(new Circle(50, 50, 10))).contains(actor), false, 'small circle inside a cell is below half coverage');

// Fully covered legacy circles need no native point tests; finite spheres
// still shrink at the token's middle height before that shortcut is allowed.
horizontalCalls = 0;
const sphereActivity = { target: { template: { type: 'sphere', size: 20, units: 'ft' } } };
const sphere = legacy(new Circle(0, 0, 400), { t: 'circle', distance: 20, elevation: 20 });
assert.equal(volume(sphere, sphereActivity).contains(token(-50, -50, 1, 1, 17.5)), true);
assert.equal(horizontalCalls, 0, 'full circle/sphere cell accepted analytically');
assert.equal(volume(sphere, sphereActivity).contains(token(295, -5, 0.1, 0.1, 35)), false, 'sphere cap shrinks even inside planar circle');
assert.equal(horizontalCalls, 0, 'disjoint cap rejected before native point calls');
assert.equal(volume(sphere, sphereActivity).contains(token(-5, -5, 0.1, 0.1, 39.75)), false, 'zero-area spherical tip fails');

// A large token is accepted through one occupied cell even when its global
// centre misses. Reject irrelevant cells before constructing samples.
assert.equal(volume(legacy(new Rectangle(0, 0, 100, 100))).contains(token(0, 0, 4)), true);
let hugeCalls = 0;
const distantPatch = { documentName: 'Region', shapes: [{ type: 'polygon' }], elevation: { bottom: null, top: null },
  bounds: { x: 90000, y: 90000, width: 100, height: 100 },
  polygonTree: { testPoint(p) { hugeCalls++; return p.x > 90000 && p.x < 90100 && p.y > 90000 && p.y < 90100; } } };
assert.equal(geometry.prepare(distantPatch, null).contains(token(0, 0, 1000)), true);
assert.equal(hugeCalls, 5, 'million-cell footprint only visits the one overlapping cell');
const beforeFar = hugeCalls;
assert.equal(geometry.prepare(distantPatch, null).contains(token(0, 0)), false);
assert.equal(hugeCalls, beforeFar, 'distant token rejected without sampling');

// Off-grid positions and gridless scenes retain token-relative tiles; the
// same rectangle occupies half a cell regardless of map grid alignment.
assert.equal(volume(legacy(new Rectangle(137, -31, 50, 100))).contains(token(137, -31)), true);
canvas.grid.isSquare = false; canvas.grid.isGridless = true;
assert.equal(volume(legacy(new Rectangle(137, -31, 49.9, 100))).contains(token(137, -31)), false);
console.log('PASS: exact half-cell coverage, rotation, nine interior samples, width-based mid-height, holes, cached points and huge-token pruning');
