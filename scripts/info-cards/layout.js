// Screen-space callout placement. No Documents, permissions, DOM or mutable state.
const GAP = 8;
const TAU = Math.PI * 2;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const angle = (point, origin) => (Math.atan2(point.y - origin.y, point.x - origin.x) + Math.PI / 2 + TAU) % TAU;
const center = r => ({ x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 });
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function overlap(a, b, padding = 0) {
  return Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left) + padding)
    * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) + padding);
}

function segmentCrosses(a, b, c, d) {
  const cross = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  // Shared endpoints/tangencies do not count as crossed leaders.
  return cross(a, b, c) * cross(a, b, d) < -0.01 && cross(c, d, a) * cross(c, d, b) < -0.01;
}

function segmentHits(a, b, r, padding = 0) {
  // Same slab clipping, without allocating axis arrays for each candidate.
  const dx = b.x - a.x, dy = b.y - a.y;
  const left = r.left - padding, right = r.right + padding;
  const top = r.top - padding, bottom = r.bottom + padding;
  let near = 0, far = 1;
  if (Math.abs(dx) < 0.0001) {
    if (a.x < left || a.x > right) return false;
  } else {
    const t1 = (left - a.x) / dx, t2 = (right - a.x) / dx;
    near = Math.max(near, Math.min(t1, t2));
    far = Math.min(far, Math.max(t1, t2));
    if (near > far) return false;
  }
  if (Math.abs(dy) < 0.0001) return a.y >= top && a.y <= bottom;
  const t1 = (top - a.y) / dy, t2 = (bottom - a.y) / dy;
  return Math.max(near, Math.min(t1, t2)) <= Math.min(far, Math.max(t1, t2));
}

function candidate(item, left, top, viewport) {
  left = clamp(left, viewport.left, viewport.right - item.width);
  top = clamp(top, viewport.top, viewport.bottom - item.height);
  const rect = { left, top, right: left + item.width, bottom: top + item.height };
  // Collision bounds include external badges; leaders attach to the body corner.
  const scale = Math.min(1, item.width / (item.body?.outerWidth ?? item.width), item.height / (item.body?.outerHeight ?? item.height));
  const body = item.body ? { left: left + item.body.x * scale, top: top + item.body.y * scale,
    right: left + (item.body.x + item.body.width) * scale, bottom: top + (item.body.y + item.body.height) * scale } : rect;
  const corners = [
    { x: body.left, y: body.top, corner: "top-left" }, { x: body.right, y: body.top, corner: "top-right" },
    { x: body.left, y: body.bottom, corner: "bottom-left" }, { x: body.right, y: body.bottom, corner: "bottom-right" }
  ];
  const nearest = corners.reduce((a, b) => distance(item.center, a) <= distance(item.center, b) ? a : b);
  const anchor = { x: nearest.x, y: nearest.y }, corner = nearest.corner;
  return { rect, anchor, corner };

}

function diagonalPenalty(item, placement) {
  if (item.offscreen) return 0;
  const dx = Math.abs(item.center.x - placement.anchor.x), dy = Math.abs(item.center.y - placement.anchor.y);
  // Prefer a visibly diagonal leader when there is room. Collisions and screen
  // limits still win; a 45-degree line is not a hard placement constraint.
  return Math.max(0, 0.6 - Math.min(dx, dy) / Math.max(1, dx, dy)) * 160;
}

function makeCandidates(item, placed, obstacles, viewport) {
  const result = [], seen = new Set();
  const push = (left, top) => {
    left = clamp(left, viewport.left, viewport.right - item.width);
    top = clamp(top, viewport.top, viewport.bottom - item.height);
    const key = `${Math.round(left * 2)}:${Math.round(top * 2)}`;
    if (seen.has(key)) return;
    seen.add(key);
    result.push(candidate(item, left, top, viewport));
  };
  const { width: w, height: h, tokenRect: r } = item;
  if (item.offscreen) {
    // Stay on the edge facing the actual offscreen source; never choose the
    // opposite edge just to get a lower collision score.
    const offsets = [0];
    const vertical = Math.ceil((viewport.bottom - viewport.top) / (h + GAP));
    const horizontal = Math.ceil((viewport.right - viewport.left) / (w + GAP));
    for (let n = 1; n <= Math.max(vertical, horizontal); n++) offsets.push(-n, n);
    const baseX = clamp(item.center.x - w / 2, viewport.left, viewport.right - w);
    const baseY = clamp(item.center.y - h / 2, viewport.top, viewport.bottom - h);
    for (const n of offsets) {
      if (r.right <= viewport.left) push(viewport.left, baseY + n * (h + GAP));
      if (r.left >= viewport.right) push(viewport.right - w, baseY + n * (h + GAP));
      if (r.bottom <= viewport.top) push(baseX + n * (w + GAP), viewport.top);
      if (r.top >= viewport.bottom) push(baseX + n * (w + GAP), viewport.bottom - h);
    }
    return result;
  }

  // Start at the source footprint, not the boundary of a distant Token cluster
  // or an estimated radial HUD which may not even be open.
  for (const extra of [0, 20, 48, 96]) {
    const gap = GAP + extra;
    for (const shift of [0, -16, 16, -(h + GAP), h + GAP, -2 * (h + GAP), 2 * (h + GAP)]) {
      for (const top of [item.center.y - h / 2 + shift, r.top - h, r.bottom]) {
        push(r.right + gap, top);
        push(r.left - gap - w, top);
      }
    }
    for (const shift of [0, -24, 24, -(w + GAP), w + GAP, -2 * (w + GAP), 2 * (w + GAP)]) {
      for (const left of [item.center.x - w / 2 + shift, r.left - w, r.right]) {
        push(left, r.top - gap - h);
        push(left, r.bottom + gap);
      }
    }
  }
  // Obstacle-edge candidates fill narrow gaps without a pixel-by-pixel search.
  for (const obstacle of [...placed.map(p => p.rect), ...obstacles.map(o => o.rect)]) {
    if (distance(center(obstacle), item.center) > Math.max(w, h) * 3 + 160) continue;
    for (const left of [obstacle.left - GAP - w, obstacle.right + GAP]) {
      push(left, item.center.y - h / 2);
      push(left, obstacle.top);
      push(left, obstacle.bottom - h);
    }
    for (const top of [obstacle.top - GAP - h, obstacle.bottom + GAP]) {
      push(item.center.x - w / 2, top);
      push(obstacle.left, top);
      push(obstacle.right - w, top);
    }
  }
  return result;
}

function scoreCandidate(c, item, placed, obstacles, routes, origin, multiple, bestScore, cleanLeaders) {
  // The first two components are lexicographic constraints: preserve the source
  // footprint, then avoid card/Token collisions. All candidates are in bounds.
  const ownOverlap = overlap(c.rect, item.tokenRect, 2);
  if (bestScore && ownOverlap > bestScore[0] + 0.001) return [ownOverlap, 0, 0];
  let collisions = 0, leaderCost = 0, orderCost = 0, cardHits = 0, crossings = 0;
  // Reject inferior collision geometry before testing leaders, routes and order.
  // Dense scenes otherwise pay the expensive part for hundreds of losing slots.
  const reject = () => bestScore && Math.abs(ownOverlap - bestScore[0]) < 0.001 && collisions > bestScore[1] + 0.001;
  for (const other of placed) {
    collisions += overlap(c.rect, other.rect, 6) * 2;
    if (reject()) return [ownOverlap, collisions, 0];
  }
  if (multiple) for (const obstacle of obstacles) {
    if (obstacle.id === item.id) continue;
    collisions += overlap(c.rect, obstacle.rect, 5);
    if (reject()) return [ownOverlap, collisions, 0];
  }
  const cardCenter = center(c.rect);
  const cardAngle = multiple && !item.central ? angle(cardCenter, origin) : 0;
  for (const other of placed) {
    if (segmentHits(item.center, c.anchor, other.rect, 2)) { leaderCost += 120; cardHits++; }
    if (segmentHits(other.item.center, other.anchor, c.rect, 2)) { leaderCost += 120; cardHits++; }
    if (segmentCrosses(item.center, c.anchor, other.item.center, other.anchor)) { leaderCost += 220; crossings++; }
    if (multiple && !item.central && !other.item.central) {
      const sourceDelta = (other.item.angle - item.angle + TAU) % TAU;
      const cardDelta = (other.angleForScore - cardAngle + TAU) % TAU;
      // Prefer the same clockwise order; near-identical/opposite bearings do not
      // have a meaningful angular order and must not cause arbitrary jumps.
      if (Math.abs(Math.sin(sourceDelta)) > 0.12 && (sourceDelta < Math.PI) !== (cardDelta < Math.PI)) orderCost += 3000;
    }
  }
  if (multiple) {
    for (const obstacle of obstacles) {
      if (obstacle.id === item.id) continue;
      if (segmentHits(item.center, c.anchor, obstacle.rect, 1)) leaderCost += 40;
    }
    // Routes remain a preference, below card/Token collisions. Their labels and
    // lines must not force every callout into a distant orbit.
    for (const zone of routes.rects ?? []) if (overlap(c.rect, zone, 3)) leaderCost += 90;
    for (const segment of routes.segments ?? []) {
      if (segmentHits(segment.a, segment.b, c.rect, Number(segment.padding) || 8)) leaderCost += 90;
      if (segmentCrosses(item.center, c.anchor, segment.a, segment.b)) leaderCost += 35;
    }
  }
  const dx = Math.max(item.tokenRect.left - c.rect.right, c.rect.left - item.tokenRect.right, 0);
  const dy = Math.max(item.tokenRect.top - c.rect.bottom, c.rect.top - item.tokenRect.bottom, 0);
  let direction = 0;
  if (multiple && !item.central) {
    const delta = Math.abs(cardAngle - item.angle);
    direction = Math.max(0, Math.min(delta, TAU - delta) - Math.PI / 6) * 800;
  }
  const previous = item.previous?.rect;
  const hysteresis = previous ? Math.min(30, distance(center(previous), cardCenter) * 0.04) : 0;
  return [ownOverlap, collisions, ...(cleanLeaders ? [cardHits, crossings] : []),
    Math.hypot(dx, dy) * 18 + distance(item.center, c.anchor) * 1.5 + diagonalPenalty(item, c) + direction + leaderCost + orderCost + hysteresis];
}

function better(a, b) {
  if (!b) return true;
  for (let i = 0; i < a.length; i++) {
    if (Math.abs(a[i] - b[i]) > 0.001) return a[i] < b[i];
  }
  return false;
}

function layoutLocalFallback(entries, { viewport, multiple = false, obstacles = [], routes = {}, reserved = [], cleanLeaders = false }) {
  if (!entries.length) return [];
  const onscreen = entries.filter(e => e.tokenRect.right > viewport.left && e.tokenRect.left < viewport.right
    && e.tokenRect.bottom > viewport.top && e.tokenRect.top < viewport.bottom);
  const origin = onscreen.length > 1
    ? { x: onscreen.reduce((s, e) => s + e.center.x, 0) / onscreen.length,
      y: onscreen.reduce((s, e) => s + e.center.y, 0) / onscreen.length }
    : center(viewport);
  const items = entries.map(e => ({ ...e,
    width: Math.min(e.width, viewport.right - viewport.left), height: Math.min(e.height, viewport.bottom - viewport.top),
    offscreen: e.tokenRect.right <= viewport.left || e.tokenRect.left >= viewport.right
      || e.tokenRect.bottom <= viewport.top || e.tokenRect.top >= viewport.bottom,
    angle: angle(e.center, origin), central: distance(e.center, origin) < 6
  })).sort((a, b) => Number(a.central) - Number(b.central) || a.angle - b.angle || a.id.localeCompare(b.id));
  const placements = new Map();
  const choose = item => {
    const placed = [...reserved, ...placements.values()].map(p => ({
      ...p, angleForScore: angle(center(p.rect), origin)
    }));
    let best = null;
    for (const c of makeCandidates(item, placed, multiple ? obstacles : [], viewport)) {
      c.score = scoreCandidate(c, item, placed, obstacles, routes, origin, multiple, best?.score, cleanLeaders);
      if (better(c.score, best?.score)) best = c;
    }
    return best ? { ...best, item, offscreen: item.offscreen } : null;
  };
  // Clockwise source order, with a bounded refinement pass. No global cluster
  // lanes, endless relaxation, timers or persistent document state.
  for (const item of items) {
    const p = choose(item);
    if (p) placements.set(item.id, p);
  }
  if (multiple) {
    for (const item of items) {
      const old = placements.get(item.id);
      placements.delete(item.id);
      const p = choose(item);
      if (p || old) placements.set(item.id, p ?? old);
    }
  }
  return items.map(item => placements.get(item.id)).filter(Boolean);
}


// Evaluate a whole composition, not the sum of sequential candidate scores.
// Reserved onscreen cards participate in the comparison but never move.
function compositionScore(placements, obstacles, reserved = []) {
  let cardOverlap = 0, tokenOverlap = 0, hits = 0, crossings = 0;
  for (let i = 0; i < placements.length; i++) {
    const a = placements[i];
    for (const obstacle of obstacles) tokenOverlap += overlap(a.rect, obstacle.rect);
    for (const b of [...reserved, ...placements.slice(0, i)]) {
      cardOverlap += overlap(a.rect, b.rect);
      if (segmentHits(a.item.center, a.anchor, b.rect, 1)) hits++;
      if (segmentHits(b.item.center, b.anchor, a.rect, 1)) hits++;
      if (segmentCrosses(a.item.center, a.anchor, b.item.center, b.anchor)) crossings++;
    }
  }
  return [cardOverlap, tokenOverlap, hits, crossings];
}

function layoutReadableFallback(entries, options) {
  const ordinary = layoutLocalFallback(entries, options);
  if (!options.multiple || entries.length < 2 && !options.reserved?.length) return ordinary;
  const score = compositionScore(ordinary, options.obstacles ?? [], options.reserved);
  if (!score[2] && !score[3]) return ordinary;
  // At most one extra solve, only on a problematic fallback. Keep the existing
  // composition if readability is not improved without additional overlap.
  const alternative = layoutLocalFallback(entries, { ...options, cleanLeaders: true });
  const next = compositionScore(alternative, options.obstacles ?? [], options.reserved);
  if (next[0] > score[0] + .001 || next[1] > score[1] + .001) return ordinary;
  return better(next, score) ? alternative : ordinary;
}

const SIDES = ["top", "right", "bottom", "left"];
const span = (items, key) => items.reduce((sum, item) => sum + item[key], 0) + Math.max(0, items.length - 1) * GAP;

// Least-squares one-dimensional packing via bounded isotonic regression. The
// source order is preserved; cards cannot trade positions to win a local score.
function packLane(items, coordinate, size, low, high) {
  if (!items.length) return [];
  const sorted = [...items].sort((a, b) => a.center[coordinate] - b.center[coordinate] || a.id.localeCompare(b.id));
  const total = span(sorted, size), blocks = [], offsets = [];
  let offset = 0;
  sorted.forEach((item, index) => {
    offsets.push(offset);
    blocks.push({ start: index, end: index, value: item.center[coordinate] - item[size] / 2 - offset, weight: 1 });
    offset += item[size] + GAP;
    while (blocks.length > 1 && blocks.at(-2).value > blocks.at(-1).value) {
      const b = blocks.pop(), a = blocks.pop(), weight = a.weight + b.weight;
      blocks.push({ start: a.start, end: b.end, value: (a.value * a.weight + b.value * b.weight) / weight, weight });
    }
  });
  const positions = [];
  for (const block of blocks) {
    const value = clamp(block.value, low, high - total);
    for (let i = block.start; i <= block.end; i++) positions.push({ item: sorted[i], position: value + offsets[i] });
  }
  return positions;
}

function unionBounds(nodes) {
  return { left: Math.min(...nodes.map(n => n.rect.left)), top: Math.min(...nodes.map(n => n.rect.top)),
    right: Math.max(...nodes.map(n => n.rect.right)), bottom: Math.max(...nodes.map(n => n.rect.bottom)) };
}

function componentPlan(nodes, viewport, obstacles, routes, rotation) {
  const items = nodes.map(n => n.item).filter(Boolean), bounds = unionBounds(nodes), origin = center(bounds);
  const lanes = { top: [], right: [], bottom: [], left: [] };
  const sourceWidth = bounds.right - bounds.left + GAP * 2, sourceHeight = bounds.bottom - bounds.top + GAP * 2;
  const available = SIDES.filter(side => {
    if (side === "left") return bounds.left - viewport.left >= Math.max(...items.map(i => i.width)) + GAP;
    if (side === "right") return viewport.right - bounds.right >= Math.max(...items.map(i => i.width)) + GAP;
    if (side === "top") return bounds.top - viewport.top >= Math.max(...items.map(i => i.height)) + GAP;
    return viewport.bottom - bounds.bottom >= Math.max(...items.map(i => i.height)) + GAP;
  });
  if (!available.length) return null;
  const ordered = [...items].sort((a, b) => distance(b.center, origin) - distance(a.center, origin) || a.id.localeCompare(b.id));
  for (const item of ordered) {
    const dx = (item.center.x - origin.x) / Math.max(24, sourceWidth / 2);
    const dy = (item.center.y - origin.y) / Math.max(24, sourceHeight / 2);
    const preferred = Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? "left" : "right") : (dy < 0 ? "top" : "bottom");
    let best = null;
    for (let n = 0; n < 4; n++) {
      const side = SIDES[(n + rotation) % 4];
      if (!available.includes(side)) continue;
      const next = [...lanes[side], item], horizontal = side === "top" || side === "bottom";
      const growth = Math.max(0, span(next, horizontal ? "width" : "height") - (horizontal ? sourceWidth : sourceHeight));
      const reach = side === "left" ? item.center.x - bounds.left : side === "right" ? bounds.right - item.center.x
        : side === "top" ? item.center.y - bounds.top : bounds.bottom - item.center.y;
      const cost = reach + growth * 0.65 + (side === preferred ? 0 : 200) + n * 0.01;
      if (!best || cost < best.cost) best = { side, cost };
    }
    lanes[best.side].push(item);
  }
  const innerWidth = Math.max(sourceWidth, span(lanes.top, "width"), span(lanes.bottom, "width"));
  const innerHeight = Math.max(sourceHeight, span(lanes.left, "height"), span(lanes.right, "height"));
  const extent = (side, dimension) => Math.max(0, ...lanes[side].map(item => item[dimension]));
  const minX = Math.max(viewport.left + extent("left", "width"), bounds.right + GAP - innerWidth);
  const maxX = Math.min(viewport.right - extent("right", "width") - innerWidth, bounds.left - GAP);
  const minY = Math.max(viewport.top + extent("top", "height"), bounds.bottom + GAP - innerHeight);
  const maxY = Math.min(viewport.bottom - extent("bottom", "height") - innerHeight, bounds.top - GAP);
  if (minX > maxX || minY > maxY) return null;
  const inner = { left: clamp(origin.x - innerWidth / 2, minX, maxX), top: clamp(origin.y - innerHeight / 2, minY, maxY) };
  inner.right = inner.left + innerWidth; inner.bottom = inner.top + innerHeight;
  const result = [];
  for (const side of SIDES) {
    const horizontal = side === "top" || side === "bottom";
    for (const { item, position } of packLane(lanes[side], horizontal ? "x" : "y", horizontal ? "width" : "height",
      horizontal ? inner.left : inner.top, horizontal ? inner.right : inner.bottom)) {
      const left = horizontal ? position : side === "left" ? inner.left - item.width : inner.right;
      const top = !horizontal ? position : side === "top" ? inner.top - item.height : inner.bottom;
      const c = candidate(item, left, top, viewport);
      result.push({ ...c, side, item: { ...item, central: true }, offscreen: false });
    }
  }
  let score = 0;
  const ownIds = new Set(nodes.map(n => n.id));
  for (const p of result) {
    score += distance(p.item.center, p.anchor) + diagonalPenalty(p.item, p);
    for (const obstacle of obstacles) if (!ownIds.has(obstacle.id)) score += overlap(p.rect, obstacle.rect, 4) * 1000;
    for (const zone of routes.rects ?? []) if (overlap(p.rect, zone, 3)) score += 60;
    for (const segment of routes.segments ?? []) if (segmentHits(segment.a, segment.b, p.rect, Number(segment.padding) || 8)) score += 60;
  }
  for (let i = 0; i < result.length; i++) for (let j = i + 1; j < result.length; j++) {
    const a = result[i], b = result[j];
    if (segmentCrosses(a.item.center, a.anchor, b.item.center, b.anchor)) score += 10000;
    if (segmentHits(a.item.center, a.anchor, b.rect, 1) || segmentHits(b.item.center, b.anchor, a.rect, 1)) score += 20000;
  }
  return { result, score };
}

// Bounded, aligned slots around a dense component. Use only if ordinary
// component lanes cannot fit; never cover tokens or reduce the card count.
// The four strips are disjoint, including their corners.
function denseGridPlan(nodes, viewport, obstacles, routes) {
  const items = nodes.map(n => n.item).filter(Boolean);
  if (items.length < 16 || items.length > 32 || routes?.rects?.length || routes?.segments?.length) return null;
  const w = Math.max(...items.map(i => i.width)), h = Math.max(...items.map(i => i.height));
  if (!(w > 0 && h > 0)) return null;
  const bounds = unionBounds(nodes), origin = center(bounds), slots = [];
  const v = { left: viewport.left + GAP, top: viewport.top + GAP, right: viewport.right - GAP, bottom: viewport.bottom - GAP };
  if (bounds.left < v.left || bounds.right > v.right || bounds.top < v.top || bounds.bottom > v.bottom) return null;
  const add = (l, t, r, b) => {
    const nx = Math.floor((r - l + GAP) / (w + GAP)), ny = Math.floor((b - t + GAP) / (h + GAP));
    if (nx < 1 || ny < 1) return;
    if (nx * ny > 160 || slots.length + nx * ny > 160) return;
    const sx = (l + r - (nx * w + (nx - 1) * GAP)) / 2;
    const sy = (t + b - (ny * h + (ny - 1) * GAP)) / 2;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const rect = { left: sx + i * (w + GAP), top: sy + j * (h + GAP) };
      rect.right = rect.left + w; rect.bottom = rect.top + h;
      if (!obstacles.some(o => overlap(rect, o.rect, 2))) slots.push(rect);
    }
  };
  add(v.left, v.top, v.right, bounds.top - GAP);
  add(v.left, bounds.bottom + GAP, v.right, v.bottom);
  add(v.left, bounds.top - GAP, bounds.left - GAP, bounds.bottom + GAP);
  add(bounds.right + GAP, bounds.top - GAP, v.right, bounds.bottom + GAP);
  if (slots.length < items.length) return null;
  if (slots.some(r => r.left < v.left || r.top < v.top || r.right > v.right || r.bottom > v.bottom)) return null;
  const order = [...items].sort((a, b) => distance(b.center, origin) - distance(a.center, origin) || a.id.localeCompare(b.id));
  const make = (item, slot) => ({ ...candidate(item, (slot.left + slot.right - item.width) / 2,
    (slot.top + slot.bottom - item.height) / 2, viewport), item: { ...item, central: true }, offscreen: false });
  const pair = (p, b) => [
    Number(segmentHits(p.item.center, p.anchor, b.rect, 1)) + Number(segmentHits(b.item.center, b.anchor, p.rect, 1)),
    Number(segmentCrosses(p.item.center, p.anchor, b.item.center, b.anchor))
  ];
  const score = (p, placed) => {
    let hits = 0, crossings = 0;
    for (const b of placed) { const q = pair(p, b); hits += q[0]; crossings += q[1]; }
    return [hits, crossings, distance(p.item.center, p.anchor)];
  };
  const placed = [], used = new Set();
  for (const item of order) {
    let best = null;
    for (let i = 0; i < slots.length; i++) {
      if (used.has(i)) continue;
      const p = make(item, slots[i]), cost = score(p, placed);
      if (better(cost, best?.cost)) best = { p, cost, i };
    }
    used.add(best.i); placed.push({ ...best.p, slot: best.i });
  }
  // One bounded swap pass; only accept a lexicographic improvement of the
  // changed pairs. No global iterative relaxation.
  const combined = (a, b, others) => {
    const x = score(a, others), y = score(b, [...others, a]);
    return x.map((n, i) => n + y[i]);
  };
  for (let i = 0; i < placed.length; i++) for (let j = i + 1; j < placed.length; j++) {
    const a = placed[i], b = placed[j], others = placed.filter((_, k) => k !== i && k !== j);
    const aa = { ...make(a.item, slots[b.slot]), slot: b.slot }, bb = { ...make(b.item, slots[a.slot]), slot: a.slot };
    if (better(combined(aa, bb, others), combined(a, b, others))) { placed[i] = aa; placed[j] = bb; }
  }
  const metrics = compositionScore(placed, obstacles);
  // Quality gate: fully separated, at most one problematic line/card hit
  // or crossing per four cards. Bounded heuristic, not a global optimum.
  if (metrics[0] || metrics[1] || metrics[2] > items.length / 4 || metrics[3] > items.length / 4) return null;
  return placed.map(({ slot, ...p }) => p);
}

function components(nodes) {
  const remaining = new Set(nodes), groups = [];
  while (remaining.size) {
    const seed = remaining.values().next().value, group = [seed]; remaining.delete(seed);
    for (let i = 0; i < group.length; i++) for (const next of [...remaining]) {
      const a = group[i].rect, b = next.rect;
      const dx = Math.max(a.left - b.right, b.left - a.right, 0), dy = Math.max(a.top - b.bottom, b.top - a.bottom, 0);
      if (Math.hypot(dx, dy) > 80) continue;
      remaining.delete(next); group.push(next);
    }
    groups.push(group);
  }
  return groups;
}

export function layoutInfoCards(entries, { viewport, multiple = false, obstacles = [], routes = {} }) {
  if (!multiple) return layoutLocalFallback(entries, { viewport, multiple: false });
  const intersectsViewport = r => r.right > viewport.left && r.left < viewport.right && r.bottom > viewport.top && r.top < viewport.bottom;
  const items = entries.map(item => ({ ...item, width: Math.min(item.width, viewport.right - viewport.left),
    height: Math.min(item.height, viewport.bottom - viewport.top) }));
  const on = items.filter(item => intersectsViewport(item.tokenRect)), off = items.filter(item => !intersectsViewport(item.tokenRect));
  const nodeMap = new Map(obstacles.filter(o => intersectsViewport(o.rect)).map(o => [o.id, { ...o }]));
  for (const item of on) nodeMap.set(item.id, { id: item.id, rect: item.tokenRect, item });
  let groups = components([...nodeMap.values()]), plans = [];
  // Conflicting callout fields are merged, not independently shuffled. Each merge
  // reduces component count, so the procedure has a finite scene-dependent bound.
  while (true) {
    plans = groups.map(nodes => {
      const members = nodes.map(n => n.item).filter(Boolean);
      if (!members.length) return [];
      if (nodes.length === 1) return layoutLocalFallback(members, { viewport, multiple: true, obstacles, routes });
      let best = null;
      for (let rotation = 0; rotation < 4; rotation++) {
        const plan = componentPlan(nodes, viewport, obstacles, routes, rotation);
        if (plan && (!best || plan.score < best.score)) best = plan;
      }
      return best?.result ?? denseGridPlan(nodes, viewport, obstacles, routes)
        ?? layoutReadableFallback(members, { viewport, multiple: true, obstacles, routes });
    });
    const parent = groups.map((_, i) => i);
    const root = i => { while (parent[i] !== i) i = parent[i]; return i; };
    let merged = false;
    for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) {
      const conflict = plans[i].some(a => plans[j].some(b => overlap(a.rect, b.rect, 6) > 0
        || segmentCrosses(a.item.center, a.anchor, b.item.center, b.anchor)
        || segmentHits(a.item.center, a.anchor, b.rect, 1)
        || segmentHits(b.item.center, b.anchor, a.rect, 1)) || groups[j].some(b => overlap(a.rect, b.rect, 4) > 0))
        || plans[j].some(a => groups[i].some(b => overlap(a.rect, b.rect, 4) > 0));
      if (conflict && root(i) !== root(j)) { parent[root(j)] = root(i); merged = true; }
    }
    if (!merged) break;
    const united = new Map();
    groups.forEach((nodes, i) => { const id = root(i); united.set(id, [...(united.get(id) ?? []), ...nodes]); });
    groups = [...united.values()];
  }
  const placed = plans.flat();
  return [...placed, ...layoutReadableFallback(off, { viewport, multiple: true, obstacles, routes, reserved: placed })];
}

// Cache only geometry, never Token, Actor or DOM objects. A rigid camera
// translation can reuse a composition without re-running the collision solver.
export function snapshotInfoCardLayout(placements, { viewport, multiple, obstacles, routes }) {
  if (!multiple || !placements.length || routes?.rects?.length || routes?.segments?.length) return null;
  return { viewport: { ...viewport },
    obstacles: obstacles.map(o => ({ id: o.id, rect: { ...o.rect } })),
    placements: placements.map(p => ({ rect: { ...p.rect }, anchor: { ...p.anchor },
      corner: p.corner, side: p.side, offscreen: p.offscreen,
      item: { id: p.item.id, center: { ...p.item.center }, tokenRect: { ...p.item.tokenRect },
        width: p.item.width, height: p.item.height, body: p.item.body ? { ...p.item.body } : null } })) };
}

export function reuseInfoCardLayout(snapshot, entries, { viewport, multiple, obstacles, routes }) {
  if (!snapshot || !multiple || routes?.rects?.length || routes?.segments?.length
    || snapshot.placements.length !== entries.length || snapshot.obstacles.length !== obstacles.length) return null;
  const keys = ["left", "top", "right", "bottom"];
  const same = (a, b) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) < .001;
  if (!keys.every(k => same(snapshot.viewport[k], viewport[k]))) return null;
  const items = new Map(entries.map(e => [e.id, e]));
  const first = snapshot.placements[0]?.item, current = items.get(first?.id);
  if (!current) return null;
  const dx = current.center.x - first.center.x, dy = current.center.y - first.center.y;
  // Large pans can materially change the available map area. Re-plan normally.
  if (!Number.isFinite(dx) || !Number.isFinite(dy) || Math.hypot(dx, dy) > 24) return null;
  const shifted = (a, b) => keys.every(k => same(a[k] + (k === "left" || k === "right" ? dx : dy), b[k]));
  const inside = r => r.left >= viewport.left && r.right <= viewport.right && r.top >= viewport.top && r.bottom <= viewport.bottom;
  const intersects = r => r.right > viewport.left && r.left < viewport.right && r.bottom > viewport.top && r.top < viewport.bottom;
  const oldObstacles = new Map(snapshot.obstacles.map(o => [o.id, o.rect]));
  for (const o of obstacles) {
    const old = oldObstacles.get(o.id);
    // Edge transitions, including obstacles without cards, require a fresh solve.
    if (!old || !shifted(old, o.rect) || inside(old) !== inside(o.rect)
      || intersects(old) !== intersects(o.rect)) return null;
  }
  const result = [];
  for (const p of snapshot.placements) {
    const item = items.get(p.item.id);
    if (!item || p.offscreen || !inside(p.item.tokenRect) || !inside(item.tokenRect)
      || !same(item.width, p.item.width) || !same(item.height, p.item.height)
      || !shifted(p.item.tokenRect, item.tokenRect)
      || !same(item.center.x, p.item.center.x + dx) || !same(item.center.y, p.item.center.y + dy)) return null;
    const body = item.body ?? null, oldBody = p.item.body;
    if (Boolean(body) !== Boolean(oldBody) || body && !Object.keys(oldBody).every(k => same(body[k], oldBody[k]))) return null;
    const c = candidate(item, p.rect.left + dx, p.rect.top + dy, viewport);
    result.push({ ...c, item, side: p.side, offscreen: false });
  }
  const oldScore = compositionScore(snapshot.placements, snapshot.obstacles);
  const nextScore = compositionScore(result, obstacles);
  if (nextScore.some((v, i) => v > oldScore[i] + .001)) return null;
  return result;
}
