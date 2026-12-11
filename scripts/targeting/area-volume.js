// Cell coverage at the token's mid-height. Core supplies horizontal contours;
// no mesh, wall raycast or per-token distance API runs in the placement loop.
import { areaTemplateMetadata } from "../compat/dnd5e-area.js";
export function createAreaVolumeGeometry() {
  let tokens = new WeakMap();
  const keys = ["x", "y", "width", "height", "elevation", "rotation", "shape"];
  const finite = value => value != null && Number.isFinite(Number(value));
  const number = (value, fallback = 0) => finite(value) ? Number(value) : fallback;
  const supported = new Set(["sphere", "cube", "cylinder", "cone", "line", "wall", "ring"]);
  function scale() {
    const distance = number(canvas?.grid?.distance ?? canvas?.scene?.grid?.distance, 1) || 1;
    const pixels = number(canvas?.dimensions?.distancePixels ?? canvas?.scene?.dimensions?.distancePixels,
      number(canvas?.grid?.size ?? canvas?.scene?.grid?.size, 100) / distance);
    return { distance, pixels: pixels > 0 ? pixels : 1 };
  }
  function tokenGeometry(token, units) {
    const doc = token.document;
    let cached = tokens.get(doc);
    let unchanged = cached && cached.distance === units.distance && cached.pixels === units.pixels;
    if (unchanged) for (const key of keys) if (cached[key] !== doc[key]) { unchanged = false; break; }
    if (unchanged) return cached;
    const size = doc.getSize?.() ?? { width: number(doc.width) * units.pixels * units.distance,
      height: number(doc.height) * units.pixels * units.distance };
    cached = { distance: units.distance, pixels: units.pixels, cells: new Map(),
      mid: number(doc.elevation) + Math.max(0, number(doc.width)) * units.distance / 2,
      bounds: finite(doc.x) && finite(doc.y) && number(size.width) > 0 && number(size.height) > 0
        ? { x: Number(doc.x), y: Number(doc.y), width: Number(size.width), height: Number(size.height) } : null };
    for (const key of keys) cached[key] = doc[key];
    tokens.set(doc, cached);
    return cached;
  }
  function cell(cached, column, row, step) {
    const key = `${column}:${row}`;
    const previous = cached.cells.get(key);
    if (previous) return previous;
    const b = cached.bounds;
    const x = b.x + column * step, y = b.y + row * step;
    const width = Math.min(step, b.x + b.width - x), height = Math.min(step, b.y + b.height - y);
    const result = { x, y, width, height, samples: null };
    // Huge tokens moving through a scene must not accumulate an unbounded
    // cache. Only visited cells are built, and only a small fixed number kept.
    if (cached.cells.size < 256) cached.cells.set(key, result);
    return result;
  }
  const sampleOrder = [[1, 1], [0, 0], [2, 0], [0, 2], [2, 2], [1, 0], [0, 1], [2, 1], [1, 2]];
  function samples(c) {
    if (c.samples) return c.samples;
    // Equal-area interior tiles: no corner or boundary votes. Allocate only
    // for boundary/complex cells that actually need sampling, then reuse.
    c.samples = sampleOrder.map(([i, j]) => ({ x: c.x + (i + 0.5) * c.width / 3,
      y: c.y + (j + 0.5) * c.height / 3 }));
    return c.samples;
  }
  function quad(points, ox = 0, oy = 0) {
    if (!points || (points.length !== 8 && points.length !== 10)) return null;
    const result = [];
    for (let i = 0; i < points.length; i += 2) {
      if (!finite(points[i]) || !finite(points[i + 1])) return null;
      result.push({ x: Number(points[i]) + ox, y: Number(points[i + 1]) + oy });
    }
    if (result.length === 5 && result[0].x === result[4].x && result[0].y === result[4].y) result.pop();
    if (result.length !== 4) return null;
    let sign = 0;
    for (let i = 0; i < 4; i++) {
      const a = result[i], b = result[(i + 1) % 4], c = result[(i + 2) % 4];
      const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
      if (!cross || (sign && Math.sign(cross) !== sign)) return null;
      sign = Math.sign(cross);
    }
    return result;
  }
  function polygonArea(points) {
    if (points.length < 3) return 0;
    // Translate to avoid cancellation at large scene coordinates.
    const origin = points[0]; let sum = 0;
    for (let i = 1; i + 1 < points.length; i++) {
      const a = points[i], b = points[i + 1];
      sum += (a.x - origin.x) * (b.y - origin.y) - (b.x - origin.x) * (a.y - origin.y);
    }
    return Math.abs(sum) / 2;
  }
  function coveredArea(polygon, b) {
    // Clip a convex native quadrilateral to the cell's four half-planes.
    let clipped = polygon;
    for (const [axis, edge, direction] of [["x", b.x, 1], ["x", b.x + b.width, -1],
      ["y", b.y, 1], ["y", b.y + b.height, -1]]) {
      if (!clipped.length) return 0;
      const output = []; let previous = clipped[clipped.length - 1];
      let previousInside = (previous[axis] - edge) * direction >= 0;
      for (const current of clipped) {
        const inside = (current[axis] - edge) * direction >= 0;
        if (inside !== previousInside) {
          const fraction = (edge - previous[axis]) / (current[axis] - previous[axis]);
          output.push({ x: previous.x + fraction * (current.x - previous.x),
            y: previous.y + fraction * (current.y - previous.y) });
        }
        if (inside) output.push(current);
        previous = current; previousInside = inside;
      }
      clipped = output;
    }
    return polygonArea(clipped);
  }
  function length(value, template) {
    if (!finite(value)) return undefined;
    const converted = globalThis.dnd5e?.utils?.convertLength?.(Number(value), template.units,
      canvas?.scene?.grid?.units, { strict: false });
    return finite(converted) ? Number(converted) : Number(value);
  }
  function casterElevation(activity) {
    const actor = activity?.actor ?? activity?.item?.actor;
    const token = activity?.getUsageToken?.() ?? actor?.token?.object ?? actor?.token ?? actor?.getActiveTokens?.()?.[0];
    const doc = token?.document ?? token;
    const base = number(doc?._source?.elevation ?? doc?.elevation, number(canvas?.level?.elevation?.bottom));
    const midi = globalThis.MidiQOL ?? globalThis.MidiQol ?? globalThis.midiQOL;
    let rules = {};
    try { rules = midi?.configSettings?.()?.optionalRules ?? {}; } catch {}
    const override = activity?.regionBehavior?.templateOrigin;
    const origin = override && override !== "default" ? override : rules.templateOriginHeight ?? "base";
    const height = number(doc?._source?.depth ?? doc?.depth, 1) * scale().distance;
    if (origin === "top") return base + height;
    if (origin === "eye") {
      const setting = doc?.flags?.["midi-qol"]?.visionSourceHeight;
      const fraction = finite(setting) ? Math.max(0, Math.min(100, Number(setting))) / 100
        : rules.visionTestHeight === "top" ? 1 : 0.5;
      return base + height * fraction;
    }
    return base;
  }
  const initializedPlacements = new WeakSet();
  const automaticPlacements = new WeakMap();
  function initializeElevation(doc, activity) {
    const type = activity?.target?.template?.type;
    if (!doc?.updateSource || !supported.has(type)) return;
    const region = doc?.documentName === "Region" || Boolean(doc.shapes);
    if (!initializedPlacements.has(doc)) {
      initializedPlacements.add(doc);
      if (region) {
        // Explicit finite custom bands are authoritative. The Core default's
        // open boundary at the viewed level is not an explicit volume origin.
        if (finite(doc.elevation?.bottom) && finite(doc.elevation?.top)) return;
        automaticPlacements.set(doc, { origin: casterElevation(activity), last: null, signature: null });
      } else {
        const midi = globalThis.MidiQOL ?? globalThis.MidiQol ?? globalThis.midiQOL;
        let configured = false;
        try { configured = Boolean(midi?.configSettings?.()?.optionalRules?.templateOriginHeight); } catch {}
        const override = activity?.regionBehavior?.templateOrigin;
        if (configured || (override && override !== "default")) doc.updateSource({ elevation: casterElevation(activity) });
        return;
      }
    }
    const state = automaticPlacements.get(doc);
    if (!state) return;
    const band = doc.elevation ?? {};
    const signature = Array.from(doc.shapes ?? []).map(shape => [shape.type, shape.radius, shape.width,
      shape.height, shape.outerWidth, shape.angle, shape.curvature].join(":")).join(";");
    const changed = state.last && (band.bottom !== state.last.bottom || band.top !== state.last.top);
    if (!changed && state.last && signature === state.signature) return;
    if (changed && finite(band.bottom) && finite(state.last.bottom)) {
      const origin = (type === "sphere" || type === "cone") && finite(band.top)
        ? (Number(band.bottom) + Number(band.top)) / 2 : Number(band.bottom);
      const previous = (type === "sphere" || type === "cone") && finite(state.last.top)
        ? (state.last.bottom + state.last.top) / 2 : state.last.bottom;
      state.origin += origin - previous;
    }
    // A preview's size can still change while drawing. Recompute its automatic
    // band only when its size or manually shifted height changes; translation
    // and ordinary pointer refreshes perform no document write.
    doc.updateSource({ elevation: { ...band, bottom: null, top: null } });
    const volume = prepare(doc, activity);
    if (Number.isFinite(volume.bottom) && Number.isFinite(volume.top)) {
      state.last = { bottom: volume.bottom, top: volume.top };
      doc.updateSource({ elevation: { ...band, ...state.last } });
    }
    state.signature = signature;
  }
  function metadata(doc) {
    return areaTemplateMetadata(doc);
  }
  function markLegacy(doc, activity) {
    const template = activity?.target?.template;
    if (!supported.has(template?.type) || !doc?.updateSource || doc?.shapes) return;
    // Retain the semantic type through V14's MeasuredTemplate -> Region
    // conversion. A legacy scalar elevation denotes the volume's origin:
    // centre for spheres/cones, lower face for prisms.
    doc.updateSource({ "flags.dio-combat-hud.areaVolume": {
      type: template.type, size: template.size, width: template.width, height: template.height,
      units: template.units, scalarOrigin: true
    } });
  }
  function prepare(doc, activity, object = doc?.object, cachedShape = null) {
    const units = scale();
    const saved = metadata(doc);
    const template = activity?.target?.template?.type ? activity.target.template : saved ?? {};
    const type = template.type;
    const region = doc?.documentName === "Region" || Boolean(doc?.shapes);
    const shape = cachedShape ?? object?.shape ?? doc?.object?.shape;
    const tree = region ? doc?.polygonTree : null;
    const bounds = region ? doc?.bounds ?? tree?.bounds : shape?.getBounds?.();
    const ox = region ? 0 : number(doc?.x), oy = region ? 0 : number(doc?.y);
    const areaBounds = bounds && finite(bounds.x) && finite(bounds.y) && finite(bounds.width) && finite(bounds.height)
      ? { x: Number(bounds.x) + ox, y: Number(bounds.y) + oy, width: Number(bounds.width), height: Number(bounds.height) } : null;
    const elevation = doc?.elevation;
    const declaredBottom = region && finite(elevation?.bottom) ? Number(elevation.bottom) : -Infinity;
    const declaredTop = region && finite(elevation?.top) ? Number(elevation.top) : Infinity;
    const inclusive = !region || elevation?.topInclusive !== false;
    let origin = region ? (Number.isFinite(declaredBottom) ? declaredBottom
      : Number.isFinite(declaredTop) ? declaredTop : automaticPlacements.get(doc)?.origin ?? casterElevation(activity)) : number(elevation);
    let base = declaredBottom, top = declaredTop;
    const models = [];
    const horizontal = region && tree?.testPoint ? p => tree.testPoint(p, 0)
      : !region && shape?.contains ? p => shape.contains(p.x - ox, p.y - oy) : null;
    if (supported.has(type) && horizontal) {
      let shapes = region ? Array.from(doc.shapes ?? []).filter(s => !s.hole) : [null];
      // Modified/compound templates without the corresponding native shape
      // retain their declared Region band, rather than guessing a 3D solid.
      if (region && ((type === "sphere" && shapes.some(s => s.type !== "circle"))
        || (type === "cone" && shapes.some(s => s.type !== "cone")))) shapes = [];
      if (type === "cone" && shapes.some(s => {
        const angle = number(s?.angle ?? doc.angle, 90);
        return angle <= 0 || angle >= 180 || s?.curvature === "semicircle";
      })) shapes = [];
      for (const source of shapes) {
        const radius = region ? number(source?.radius, NaN) / units.pixels : number(doc.distance, length(template.size, template));
        const side = region ? (finite(source?.width) ? Number(source.width) / units.pixels : length(template.size, template))
          : doc?.t === "ray" ? number(doc.width, length(template.size, template))
          : doc?.t === "rect" ? number(doc.distance, NaN) / Math.SQRT2 : length(template.size, template);
        const width = region ? number(source?.width ?? source?.outerWidth, NaN) / units.pixels
          : number(doc.width, length(template.width, template) ?? units.distance);
        const height = type === "sphere" ? 2 * radius : type === "cube" ? (finite(side) ? side : width)
          : type === "line" ? width : length(template.height, template);
        if (region) {
          if (finite(elevation?.bottom) && finite(elevation?.top)) origin = (type === "sphere" || type === "cone")
            ? (declaredBottom + declaredTop) / 2 : declaredBottom;
          else if (finite(elevation?.bottom)) origin = declaredBottom + (type === "sphere" && !saved?.scalarOrigin ? radius : 0);
          else if (finite(elevation?.top)) origin = declaredTop - (type === "sphere" ? radius : number(height));
        }
        let model = { bottom: origin, top: finite(height) ? origin + height : Infinity, origin };
        if (type === "sphere" && Number.isFinite(radius) && radius > 0 && (!region || source?.type === "circle")) {
          model = { ...model, kind: "sphere", radius2: (radius * units.pixels) ** 2,
            x: region ? number(source.x) : ox, y: region ? number(source.y) : oy,
            bottom: origin - radius, top: origin + radius };
        } else if (type === "cone" && Number.isFinite(radius) && radius > 0 && (!region || source?.type === "cone")) {
          const angle = number(source?.angle ?? doc.angle, 90) * Math.PI / 360;
          const direction = number(source?.rotation ?? doc.direction) * Math.PI / 180;
          const curvature = source?.curvature ?? "round";
          // Semicircle and cones >=180 degrees have a different native cap;
          // keep their native footprint/band rather than inventing a solid.
          if (angle > 0 && angle < Math.PI / 2 && curvature !== "semicircle") {
            const halfHeight = radius * (curvature === "flat" ? Math.tan(angle) : Math.sin(angle));
            model = { ...model, kind: "cone", x: region ? number(source.x) : ox, y: region ? number(source.y) : oy,
              cos: Math.cos(direction), sin: Math.sin(direction), tangent2: Math.tan(angle) ** 2,
              length: radius * units.pixels, round: curvature !== "flat",
              bottom: origin - halfHeight, top: origin + halfHeight };
          }
        }
        // A converted legacy scalar is an origin, not the lower clipping plane.
        // Native finite Region bounds remain authoritative for clipping.
        if (!(saved?.scalarOrigin && !finite(elevation?.top))) model.bottom = Math.max(model.bottom, declaredBottom);
        model.top = Math.min(model.top, declaredTop);
        const componentTree = source?.polygonTree;
        if (shapes.length > 1 && componentTree?.testPoint) model.horizontal = p => componentTree.testPoint(p, 0);
        models.push(model);
      }
      if (models.length) { base = Math.min(...models.map(m => m.bottom)); top = Math.max(...models.map(m => m.top)); }
    }
    // Exact coverage uses the actual Core contour, never just its bounding
    // box. Holes, multiple shapes, curved or non-quadrilateral contours use
    // bounded sampling through the authoritative native horizontal test.
    let polygon = null;
    if (!models.some(m => m.kind)) {
      if (region) {
        const polygons = doc.polygons ?? tree?.polygons;
        if (doc.shapes?.length === 1 && !doc.shapes[0].hole && polygons?.length === 1) polygon = quad(polygons[0].points);
      } else {
        polygon = quad(shape?.points, ox, oy);
        if (!polygon && globalThis.PIXI?.Rectangle && shape instanceof globalThis.PIXI.Rectangle) {
          polygon = quad([shape.x, shape.y, shape.x + shape.width, shape.y,
            shape.x + shape.width, shape.y + shape.height, shape.x, shape.y + shape.height], ox, oy);
        }
      }
    }
    const polygonBounds = polygon ? { x: Math.min(...polygon.map(p => p.x)), y: Math.min(...polygon.map(p => p.y)),
      width: Math.max(...polygon.map(p => p.x)) - Math.min(...polygon.map(p => p.x)),
      height: Math.max(...polygon.map(p => p.y)) - Math.min(...polygon.map(p => p.y)) } : null;
    const axisAligned = polygon && Math.abs(polygonArea(polygon) - polygonBounds.width * polygonBounds.height) < 1e-7;
    const searchBounds = polygonBounds ?? areaBounds;
    function inside(p, z) {
      if (!models.length) return horizontal(p);
      for (const model of models) {
        if (z < model.bottom || z > model.top || (!inclusive && z === model.top)) continue;
        if (model.horizontal && !model.horizontal(p)) continue;
        const dz = (z - model.origin) * units.pixels;
        if (model.kind === "sphere") {
          const dx = p.x - model.x, dy = p.y - model.y;
          if (dx * dx + dy * dy + dz * dz <= model.radius2 + 1e-7) return horizontal(p);
        } else if (model.kind === "cone") {
          const dx = p.x - model.x, dy = p.y - model.y;
          const along = dx * model.cos + dy * model.sin;
          const across = dy * model.cos - dx * model.sin;
          const perpendicular2 = across * across + dz * dz;
          if (along >= 0 && perpendicular2 <= along * along * model.tangent2 + 1e-7
            && (model.round ? along * along + perpendicular2 <= model.length ** 2 + 1e-7 : along <= model.length)) return horizontal(p);
        } else return horizontal(p);
      }
      return false;
    }
    const soleSphere = models.length === 1 && models[0].kind === "sphere" ? models[0] : null;
    const nativeCircle = !region && globalThis.PIXI?.Circle && shape instanceof globalThis.PIXI.Circle
      && models.length <= 1 && !models.some(m => m.kind === "cone") ? shape : null;
    const distance2ToCell = (x, y, c, farthest = false) => {
      const dx = farthest ? Math.max(Math.abs(x - c.x), Math.abs(x - c.x - c.width))
        : Math.max(c.x - x, 0, x - c.x - c.width);
      const dy = farthest ? Math.max(Math.abs(y - c.y), Math.abs(y - c.y - c.height))
        : Math.max(c.y - y, 0, y - c.y - c.height);
      return dx * dx + dy * dy;
    };
    function contains(token) {
      const cached = tokenGeometry(token, units), z = cached.mid;
      if (z < base || z > top || (!inclusive && z === top)) return false;
      const b = cached.bounds;
      if (searchBounds && b && (b.x + b.width <= searchBounds.x || b.x >= searchBounds.x + searchBounds.width
        || b.y + b.height <= searchBounds.y || b.y >= searchBounds.y + searchBounds.height)) return false;
      // A valid Core TokenDocument always supplies a pixel footprint. Retain
      // native fallback for incomplete/custom documents instead of guessing size.
      if (!horizontal && !polygon) return region ? Boolean(token.document.testInsideRegion?.(doc)) : false;
      if (!b) {
        const center = token.document.getCenterPoint?.() ?? token.center;
        return center && horizontal ? inside(center, z) : false;
      }
      const step = units.distance * units.pixels;
      let firstColumn = 0, firstRow = 0;
      let lastColumn = Math.ceil(b.width / step) - 1, lastRow = Math.ceil(b.height / step) - 1;
      if (searchBounds) {
        firstColumn = Math.max(0, Math.floor((searchBounds.x - b.x) / step));
        firstRow = Math.max(0, Math.floor((searchBounds.y - b.y) / step));
        lastColumn = Math.min(lastColumn, Math.ceil((searchBounds.x + searchBounds.width - b.x) / step) - 1);
        lastRow = Math.min(lastRow, Math.ceil((searchBounds.y + searchBounds.height - b.y) / step) - 1);
      }
      for (let row = firstRow; row <= lastRow; row++) for (let column = firstColumn; column <= lastColumn; column++) {
        const c = cell(cached, column, row, step);
        if (polygon) {
          const covered = axisAligned ? Math.max(0, Math.min(c.x + c.width, polygonBounds.x + polygonBounds.width)
              - Math.max(c.x, polygonBounds.x)) * Math.max(0, Math.min(c.y + c.height, polygonBounds.y + polygonBounds.height)
              - Math.max(c.y, polygonBounds.y)) : coveredArea(polygon, c);
          if (covered > 0 && covered + c.width * c.height * 1e-10 >= c.width * c.height / 2) return true;
        } else {
          const sectionRadius2 = soleSphere ? soleSphere.radius2 - ((z - soleSphere.origin) * units.pixels) ** 2 : null;
          if (soleSphere && distance2ToCell(soleSphere.x, soleSphere.y, c) >= sectionRadius2) continue;
          // Only an actual unmodified legacy Circle permits this shortcut.
          // Region holes and clipped/grid contours still use native sampling.
          if (nativeCircle && distance2ToCell(nativeCircle.x + ox, nativeCircle.y + oy, c, true) <= nativeCircle.radius ** 2
            && (!soleSphere || distance2ToCell(soleSphere.x, soleSphere.y, c, true) <= sectionRadius2)) return true;
          let hits = 0, misses = 0;
          for (const p of samples(c)) {
            if (inside(p, z)) { if (++hits >= 5) return true; }
            else if (++misses >= 5) break;
          }
        }
      }
      return false;
    }
    return { contains, bottom: base, top, origin, type, coverage: polygon ? "exact" : "samples" };
  }
  function invalidate(doc = null) { if (doc) tokens.delete(doc); else tokens = new WeakMap(); }
  return { prepare, invalidate, markLegacy, initializeElevation };
}
