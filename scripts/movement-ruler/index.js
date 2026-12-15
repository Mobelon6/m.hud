// Movement-ruler subsystem: cached traveled paths for all participants in the current Combat.
// Foundry hook routing remains centralized in main.js.

export const MOVEMENT_RULER_SETTINGS = Object.freeze({
  nodeSize: "traveledPathNodeSize"
});

export const MOVEMENT_RULER_DEFAULTS = Object.freeze({
  nodeSize: 14
});

const TOKEN_RULER_SUPPRESSION_MARKER = Symbol.for("dio-combat-hud.token-ruler-suppressed");

function text(value) { return String(value ?? "").trim(); }
function finite(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}
function clamp(value, min, max, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

export function createMovementRulerSubsystem(deps = {}) {
  const { MODULE_ID, moduleSetting } = deps;
  const state = {
    activeTurn: null,
    combatId: "",
    routes: new Map(),
    participantRoutes: new Map(),
    hoveredTokenId: "",
    graphics: null,
    renderedTokenId: "",
    liveGraphics: null,
    liveTokenId: "",
    liveToken: null,
    livePlan: null,
    movementIconCache: new Map(),
    pendingUndo: new Map()
  };

  function installCoreRulerSuppression() {
    const tokenConfig = globalThis.CONFIG?.Token;
    const BaseRuler = tokenConfig?.rulerClass;
    if (!tokenConfig || typeof BaseRuler !== "function") return false;
    if (BaseRuler[TOKEN_RULER_SUPPRESSION_MARKER]) return true;

    // TokenRuler#isVisible is public in Foundry V14. Override only that public
    // presentation accessor so Core can keep calculating planned movement,
    // snapping, waypoints, action/elevation data and movement history without
    // drawing its live/post-move Token Ruler. The standalone measurement Ruler
    // is a different class and is intentionally unaffected.
    class DioHiddenTokenRuler extends BaseRuler {
      get isVisible() { return false; }

      refresh(rulerData) {
        // Capture the public TokenRulerData before Core presentation runs. The
        // replacement remains available even though this subclass deliberately
        // reports isVisible=false to suppress Foundry's own ruler graphics.
        captureCoreRulerData(this.token, rulerData);
        return super.refresh(rulerData);
      }

      destroy() {
        clearLiveDragForToken(this.token);
        return super.destroy();
      }
    }
    Object.defineProperty(DioHiddenTokenRuler, TOKEN_RULER_SUPPRESSION_MARKER, { value: true });
    tokenConfig.rulerClass = DioHiddenTokenRuler;
    return true;
  }

  function setting(key, fallback) {
    try { return moduleSetting?.(key, fallback) ?? fallback; }
    catch (_error) { return fallback; }
  }

  function nodeSize() {
    return clamp(setting(MOVEMENT_RULER_SETTINGS.nodeSize, MOVEMENT_RULER_DEFAULTS.nodeSize), 8, 32, MOVEMENT_RULER_DEFAULTS.nodeSize);
  }

  function tokenId(token) { return text(token?.id ?? token?.document?.id); }
  function documentId(document) { return text(document?.id ?? document?._id); }
  function combatantId(combatant) { return text(combatant?.id ?? combatant?._id); }
  function combatId(combat) { return text(combat?.id ?? combat?._id); }
  function sceneId(document) {
    return text(document?.parent?.id ?? document?.scene?.id ?? document?.sceneId);
  }

  function currentSceneTokenDocument(document) {
    const scene = canvas?.scene;
    return Boolean(canvas?.ready && scene && document?.parent === scene
      && documentId(document) && scene.tokens?.get?.(documentId(document)) === document);
  }

  function combatantSceneToken(combatant, combat) {
    const id = text(combatant?.tokenId ?? combatant?.token?.id ?? combatant?.token?._id);
    const sid = text(combatant?.sceneId ?? combatant?.token?.parent?.id
      ?? combat?.scene?.id ?? (typeof combat?.scene === "string" ? combat.scene : combat?.sceneId));
    if (!id || !sid || sid !== text(canvas?.scene?.id)) return null;
    const document = canvas.scene.tokens?.get?.(id);
    if (!currentSceneTokenDocument(document)) return null;
    if (combatant?.token && combatant.token !== document) return null;
    return document;
  }

  function turnRefForCombatant(combatant, combat = game?.combat) {
    if (!combat?.started || !combatant) return null;
    const document = combatantSceneToken(combatant, combat);
    if (!document) return null;
    const tid = documentId(document);
    const round = Number(combat.round);
    const cid = combatantId(combatant);
    if (!combatId(combat) || !cid) return null;
    return {
      combatId: combatId(combat),
      combatantId: cid,
      tokenId: tid,
      sceneId: sceneId(document),
      round: Number.isFinite(round) ? round : 0,
      key: `${combatId(combat)}:${Number.isFinite(round) ? round : 0}:${cid}`,
      points: [],
      stops: [],
      operations: []
    };
  }

  function currentTurnRef(combat = game?.combat) {
    if (!combat?.started || combat.turn == null) return null;
    const turns = Array.from(combat.turns ?? []);
    const combatant = combat.combatant ?? turns[Number(combat.turn)] ?? null;
    return turnRefForCombatant(combatant, combat);
  }

  function participantTurnRef(tokenDocument, combat = game?.combat) {
    if (!combat?.started || !currentSceneTokenDocument(tokenDocument)) return null;
    const matches = Array.from(combat.turns ?? []).filter(candidate => combatantSceneToken(candidate, combat) === tokenDocument);
    return matches.length === 1 ? turnRefForCombatant(matches[0], combat) : null;
  }

  function canTrackTokenRoute(tokenDocument) {
    if (!currentSceneTokenDocument(tokenDocument)) return false;
    if (game?.user?.isGM) return true;
    if (tokenDocument.hidden) return false;
    const object = tokenDocument.object;
    if (!object || object.destroyed || object.document !== tokenDocument) return false;
    return object.isVisible === true;
  }

  function sameCanvasPoint(a, b, tolerance = 0.5) {
    if (!a || !b) return false;
    return Math.abs(finite(a.x) - finite(b.x)) < tolerance && Math.abs(finite(a.y) - finite(b.y)) < tolerance;
  }

  function samePosition(a, b, tolerance = 0.5) {
    return sameCanvasPoint(a, b, tolerance) && Math.abs(finite(a?.elevation) - finite(b?.elevation)) < 0.01;
  }

  function pushPoint(points, point) {
    if (!point || !Number.isFinite(Number(point.x)) || !Number.isFinite(Number(point.y))) return false;
    const normalized = { x: Number(point.x), y: Number(point.y), elevation: finite(point.elevation, 0) };
    if (points.length && samePosition(points[points.length - 1], normalized)) return false;
    points.push(normalized);
    return true;
  }

  function pushStop(stops, point, entries) {
    if (!point || !Array.isArray(entries) || !entries.length) return;
    const normalizedEntries = entries
      .filter(entry => entry && Number.isFinite(Number(entry.delta)) && Math.abs(Number(entry.delta)) > 0.001)
      .map(entry => ({ action: text(entry.action), label: text(entry.label), delta: Number(entry.delta) }));
    if (!normalizedEntries.length) return;
    const normalized = {
      x: Number(point.x),
      y: Number(point.y),
      elevation: finite(point.elevation, 0),
      entries: normalizedEntries
    };
    const previous = stops[stops.length - 1];
    // Consecutive operations can end at the same XY location, for example a
    // walking move followed by a vertical flying move. Keep one visual node and
    // stack the movement-action deltas at that point.
    if (previous && sameCanvasPoint(previous, normalized)) {
      previous.elevation = normalized.elevation;
      previous.entries.push(...normalized.entries);
      return;
    }
    stops.push(normalized);
  }

  function tokenCenterOffset(tokenDocument) {
    const object = tokenDocument?.object;
    const width = Number(object?.w ?? object?.width);
    const height = Number(object?.h ?? object?.height);
    if (Number.isFinite(width) && Number.isFinite(height)) return { x: width / 2, y: height / 2 };
    const gridSizeX = finite(canvas?.grid?.sizeX ?? canvas?.grid?.size, 100);
    const gridSizeY = finite(canvas?.grid?.sizeY ?? canvas?.grid?.size, gridSizeX);
    return {
      x: Math.max(1, finite(tokenDocument?.width, 1)) * gridSizeX / 2,
      y: Math.max(1, finite(tokenDocument?.height, 1)) * gridSizeY / 2
    };
  }

  function centerPoint(source, offset) {
    if (!source || !Number.isFinite(Number(source.x)) || !Number.isFinite(Number(source.y))) return null;
    return {
      x: Number(source.x) + offset.x,
      y: Number(source.y) + offset.y,
      elevation: finite(source.elevation, 0)
    };
  }

  function movementPoints(tokenDocument, movement) {
    const offset = tokenCenterOffset(tokenDocument);
    const points = [];
    pushPoint(points, centerPoint(movement?.origin, offset));
    const waypoints = Array.isArray(movement?.passed?.waypoints) ? movement.passed.waypoints : [];
    for (const waypoint of waypoints) pushPoint(points, centerPoint(waypoint, offset));
    pushPoint(points, centerPoint(movement?.destination, offset));
    return points;
  }

  function measuredPathDistance(points) {
    if (!Array.isArray(points) || points.length < 2) return 0;
    try {
      const measured = canvas?.grid?.measurePath?.(points);
      const distance = Number(measured?.distance ?? measured?.cost);
      if (Number.isFinite(distance) && distance >= 0) return distance;
    } catch (_error) {}
    const gridSize = Math.max(1, finite(canvas?.grid?.size ?? canvas?.grid?.sizeX, 100));
    const gridDistance = Math.max(0, finite(canvas?.scene?.grid?.distance, 5));
    let pixels = 0;
    for (let index = 1; index < points.length; index += 1) {
      pixels += Math.hypot(finite(points[index].x) - finite(points[index - 1].x), finite(points[index].y) - finite(points[index - 1].y));
    }
    return pixels * gridDistance / gridSize;
  }

  function movementActionConfig(action) {
    const id = text(action) || text(CONFIG?.Token?.movement?.defaultAction) || "move";
    return { id, config: CONFIG?.Token?.movement?.actions?.[id] ?? null };
  }

  function collectionContents(collection) {
    if (Array.isArray(collection?.contents)) return [...collection.contents];
    try { return Array.from(collection ?? []); }
    catch (_error) { return []; }
  }

  function actorOwner(actor, user) {
    if (!actor || !user || user.isGM) return false;
    const owner = Number(globalThis.CONST?.DOCUMENT_OWNERSHIP_LEVELS?.OWNER ?? 3);
    try { return Boolean(actor.testUserPermission?.(user, owner)); }
    catch (_error) { return false; }
  }

  function routeOwnerUser(tokenDocument) {
    const actor = tokenDocument?.actor ?? tokenDocument?.object?.actor ?? null;
    const users = collectionContents(game?.users);
    if (actor) {
      const owners = users.filter(user => actorOwner(actor, user));
      owners.sort((a, b) => {
        const aAssigned = a.character?.id === actor.id ? 0 : 1;
        const bAssigned = b.character?.id === actor.id ? 0 : 1;
        if (aAssigned !== bAssigned) return aAssigned - bAssigned;
        const aActive = a.active ? 0 : 1;
        const bActive = b.active ? 0 : 1;
        if (aActive !== bActive) return aActive - bActive;
        const byName = text(a.name).localeCompare(text(b.name), game?.i18n?.lang);
        return byName || text(a.id).localeCompare(text(b.id));
      });
      if (owners.length) return owners[0];
    }
    return game?.users?.activeGM ?? users.find(user => user?.isGM && user.active) ?? users.find(user => user?.isGM) ?? (game?.user?.isGM ? game.user : null);
  }

  function colorNumber(value, fallback = 0xdeb378) {
    let raw = text(value).replace(/^#/, "");
    if (/^[0-9a-f]{3}$/i.test(raw)) raw = raw.split("").map(char => `${char}${char}`).join("");
    if (/^[0-9a-f]{8}$/i.test(raw)) raw = raw.slice(0, 6);
    return /^[0-9a-f]{6}$/i.test(raw) ? Number.parseInt(raw, 16) : fallback;
  }

  function routeColorForToken(tokenIdValue) {
    const tokenDocument = canvas?.scene?.tokens?.get?.(tokenIdValue) ?? canvas?.tokens?.get?.(tokenIdValue)?.document ?? null;
    const owner = routeOwnerUser(tokenDocument);
    return colorNumber(owner?.color, 0xdeb378);
  }

  function cssContentGlyph(content) {
    const raw = text(content);
    if (!raw || raw === "none" || raw === "normal") return "";
    const unquoted = ((raw.startsWith('"') && raw.endsWith('"')) || (raw.startsWith("'") && raw.endsWith("'"))) ? raw.slice(1, -1) : raw;
    return unquoted.replace(/\\([0-9a-f]{1,6})\s?/gi, (_match, hex) => String.fromCodePoint(Number.parseInt(hex, 16)));
  }

  function resolveMovementIconFont(iconClass) {
    const key = text(iconClass);
    if (!key) return null;
    if (state.movementIconCache.has(key)) return state.movementIconCache.get(key);
    let resolved = null;
    try {
      const probe = document.createElement("i");
      probe.className = key;
      probe.setAttribute("aria-hidden", "true");
      probe.style.position = "fixed";
      probe.style.left = "-10000px";
      probe.style.top = "-10000px";
      probe.style.visibility = "hidden";
      document.body?.appendChild?.(probe);
      const pseudo = getComputedStyle(probe, "::before");
      const glyph = cssContentGlyph(pseudo?.content);
      if (glyph) resolved = {
        glyph,
        fontFamily: text(pseudo?.fontFamily).replace(/^['"]|['"]$/g, "") || "Font Awesome 6 Free",
        fontWeight: text(pseudo?.fontWeight) || "900"
      };
      probe.remove();
    } catch (_error) { resolved = null; }
    state.movementIconCache.set(key, resolved);
    return resolved;
  }

  function segmentDelta(a, b) {
    if (!a || !b) return 0;
    const elevationDelta = finite(b.elevation) - finite(a.elevation);
    // A vertical-only movement needs a sign so ascent/descent remains visible.
    if (sameCanvasPoint(a, b) && Math.abs(elevationDelta) > 0.001) return elevationDelta;
    return measuredPathDistance([a, b]);
  }

  function waypointDelta(previous, current, waypoint) {
    const cost = waypoint?.cost;
    if (typeof cost !== "number" || !Number.isFinite(cost) || cost < 0) return segmentDelta(previous, current);
    return sameCanvasPoint(previous, current) && current.elevation < previous.elevation ? -cost : cost;
  }

  function movementEntries(tokenDocument, movement) {
    const offset = tokenCenterOffset(tokenDocument);
    const defaultAction = text(tokenDocument?.movementAction ?? CONFIG?.Token?.movement?.defaultAction) || "move";
    const rawWaypoints = Array.isArray(movement?.passed?.waypoints) ? movement.passed.waypoints : [];
    const steps = [];
    let previous = centerPoint(movement?.origin, offset);

    const appendStep = (source, fallbackAction = defaultAction) => {
      const current = centerPoint(source, offset);
      if (!current || !previous || samePosition(previous, current)) return;
      const delta = waypointDelta(previous, current, source);
      const action = text(source?.action) || fallbackAction || defaultAction;
      if (Math.abs(delta) > 0.001) steps.push({ action, delta });
      previous = current;
    };

    for (const waypoint of rawWaypoints) appendStep(waypoint, defaultAction);
    const finalAction = text(rawWaypoints[rawWaypoints.length - 1]?.action) || text(movement?.destination?.action) || defaultAction;
    appendStep(movement?.destination, finalAction);


    // Intermediate measured waypoints usually share the same movement action.
    // Fold adjacent entries of the same type into one stop readout while keeping
    // action changes as separate stacked rows.
    const folded = [];
    for (const step of steps) {
      const last = folded[folded.length - 1];
      if (last && last.action === step.action && Math.sign(last.delta) === Math.sign(step.delta)) last.delta += step.delta;
      else folded.push({ ...step });
    }
    return folded.map(entry => ({ ...entry }));
  }

  function sceneDistanceUnit() {
    return text(canvas?.scene?.grid?.units ?? canvas?.scene?.grid?.unit) || "";
  }

  function formatNumber(value) {
    const numeric = finite(value, 0);
    return Math.abs(numeric - Math.round(numeric)) < 0.01
      ? String(Math.round(numeric))
      : String(Math.round(numeric * 10) / 10);
  }

  function formatSignedDistance(distance) {
    const value = finite(distance, 0);
    const sign = value < 0 ? "-" : "+";
    const unit = sceneDistanceUnit();
    const amount = formatNumber(Math.abs(value));
    return `${sign}${amount}${unit ? ` ${unit}` : ""}`;
  }

  function stopDistanceLabels(stop) {
    return (stop?.entries ?? []).map(entry => formatSignedDistance(entry.delta));
  }

  function destroyGraphics() {
    const graphics = state.graphics;
    if (!graphics) return;
    try { graphics.parent?.removeChild?.(graphics); } catch (_error) {}
    try { graphics.destroy?.({ children: true }); } catch (_error) { try { graphics.destroy?.(); } catch (_ignored) {} }
    state.graphics = null;
    state.renderedTokenId = "";
  }

  function destroyLiveGraphics({ preservePlan = false } = {}) {
    const graphics = state.liveGraphics;
    if (graphics) {
      try { graphics.parent?.removeChild?.(graphics); } catch (_error) {}
      try { graphics.destroy?.({ children: true }); } catch (_error) { try { graphics.destroy?.(); } catch (_ignored) {} }
    }
    state.liveGraphics = null;
    state.liveTokenId = "";
    if (!preservePlan) {
      state.liveToken = null;
      state.livePlan = null;
    }
  }

  function cross(ax, ay, bx, by) { return (ax * by) - (ay * bx); }

  function segmentLength(segment) {
    return Math.hypot(finite(segment?.b?.x) - finite(segment?.a?.x), finite(segment?.b?.y) - finite(segment?.a?.y));
  }

  function collinearOverlap(a, b, tolerance) {
    const arx = b.a.x - b.b.x;
    const ary = b.a.y - b.b.y;
    const brx = a.b.x - a.a.x;
    const bry = a.b.y - a.a.y;
    const lenA = segmentLength(a);
    const lenB = segmentLength(b);
    if (lenA < 1 || lenB < 1) return false;
    const parallel = Math.abs(cross(brx, bry, arx, ary)) / (lenA * lenB);
    if (parallel > 0.025) return false;
    const lineDistance = Math.abs(cross(b.a.x - a.a.x, b.a.y - a.a.y, brx, bry)) / lenA;
    if (lineDistance > tolerance) return false;
    const ux = brx / lenA;
    const uy = bry / lenA;
    const p1 = ((b.a.x - a.a.x) * ux) + ((b.a.y - a.a.y) * uy);
    const p2 = ((b.b.x - a.a.x) * ux) + ((b.b.y - a.a.y) * uy);
    const overlap = Math.min(lenA, Math.max(p1, p2)) - Math.max(0, Math.min(p1, p2));
    return overlap > Math.max(4, tolerance);
  }

  function shiftedSegment(segment, offset) {
    if (!offset) return { a: { ...segment.a }, b: { ...segment.b } };
    const dx = segment.b.x - segment.a.x;
    const dy = segment.b.y - segment.a.y;
    const length = Math.hypot(dx, dy) || 1;
    const nx = -dy / length;
    const ny = dx / length;
    return {
      a: { x: segment.a.x + nx * offset, y: segment.a.y + ny * offset },
      b: { x: segment.b.x + nx * offset, y: segment.b.y + ny * offset }
    };
  }

  function segmentIntersection(a, b) {
    const rx = a.b.x - a.a.x;
    const ry = a.b.y - a.a.y;
    const sx = b.b.x - b.a.x;
    const sy = b.b.y - b.a.y;
    const denominator = cross(rx, ry, sx, sy);
    if (Math.abs(denominator) < 0.0001) return null;
    const qpx = b.a.x - a.a.x;
    const qpy = b.a.y - a.a.y;
    const t = cross(qpx, qpy, sx, sy) / denominator;
    const u = cross(qpx, qpy, rx, ry) / denominator;
    // Shared endpoints are normal route joints. Only interior crossings need an
    // overpass gap.
    if (t <= 0.035 || t >= 0.965 || u <= 0.035 || u >= 0.965) return null;
    return { t, u, x: a.a.x + rx * t, y: a.a.y + ry * t };
  }

  function mergeGapIntervals(intervals) {
    const sorted = intervals
      .map(interval => ({ start: clamp(interval.start, 0, 1, 0), end: clamp(interval.end, 0, 1, 1) }))
      .filter(interval => interval.end > interval.start)
      .sort((left, right) => left.start - right.start);
    const merged = [];
    for (const interval of sorted) {
      const previous = merged[merged.length - 1];
      if (previous && interval.start <= previous.end) previous.end = Math.max(previous.end, interval.end);
      else merged.push({ ...interval });
    }
    return merged;
  }

  function routeDisplaySegments(points) {
    const source = [];
    for (let index = 1; index < (points?.length ?? 0); index += 1) {
      const a = points[index - 1];
      const b = points[index];
      if (!a || !b || sameCanvasPoint(a, b)) continue;
      source.push({ a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y }, sourceIndex: index - 1 });
    }
    const gridSize = Math.max(1, finite(canvas?.grid?.size ?? canvas?.grid?.sizeX, 100));
    const laneSpacing = clamp(gridSize * 0.055, 4, 9, 5.5);
    const overlapTolerance = Math.max(2.5, laneSpacing * 0.7);
    const crossingGap = Math.max(7, nodeSize() * 0.62);
    const rendered = [];

    for (let index = 0; index < source.length; index += 1) {
      const raw = source[index];
      let overlapCount = 0;
      for (let prior = 0; prior < index; prior += 1) {
        if (collinearOverlap(raw, source[prior], overlapTolerance)) overlapCount += 1;
      }
      let lane = 0;
      if (overlapCount) lane = Math.ceil(overlapCount / 2) * (overlapCount % 2 ? 1 : -1);
      const shifted = shiftedSegment(raw, lane * laneSpacing);
      const length = segmentLength(shifted);
      const gaps = [];
      for (const prior of rendered) {
        if (collinearOverlap(shifted, prior, overlapTolerance)) continue;
        const hit = segmentIntersection(shifted, prior);
        if (!hit || length < 1) continue;
        const half = Math.min(0.18, crossingGap / length);
        gaps.push({ start: hit.t - half, end: hit.t + half });
      }
      rendered.push({ ...shifted, gaps: mergeGapIntervals(gaps), lane, sourceIndex: raw.sourceIndex });
    }
    return rendered;
  }

  function traceSegmentPieces(graphics, segments) {
    for (const segment of segments) {
      const dx = segment.b.x - segment.a.x;
      const dy = segment.b.y - segment.a.y;
      let cursor = 0;
      const gaps = [...(segment.gaps ?? []), { start: 1, end: 1 }];
      for (const gap of gaps) {
        const end = Math.max(cursor, Math.min(1, gap.start));
        if (end - cursor > 0.001) {
          graphics.moveTo?.(segment.a.x + dx * cursor, segment.a.y + dy * cursor);
          graphics.lineTo?.(segment.a.x + dx * end, segment.a.y + dy * end);
        }
        cursor = Math.max(cursor, Math.min(1, gap.end));
      }
    }
  }

  function rulerRenderParent() {
    // InterfaceCanvasGroup is deliberately reverse-masked by Token silhouettes
    // in Foundry. The OverlayCanvasGroup is public, rendered above the canvas
    // groups, and is not subject to that Token mask. Project scene coordinates
    // into it so Dio's ruler remains visibly above Token artwork.
    if (canvas?.overlay?.addChild) return canvas.overlay;
    return canvas?.interface?.addChild ? canvas.interface : null;
  }

  function configurePassiveRulerContainer(container, name) {
    if (!container) return container;
    container.name = name;
    // PIXI v8's legacy `interactive = false` alias selects passive mode, so set
    // it first and then explicitly finish on eventMode="none". That guarantees
    // this presentation subtree is removed from hit testing altogether.
    container.interactive = false;
    container.eventMode = "none";
    container.interactiveChildren = false;

    // The ruler is pure presentation. When it lives in OverlayCanvasGroup its
    // visual children must not enlarge the parent's measured hit bounds: after
    // a completed drag those bounds can otherwise cover the Token and let the
    // next pointerdown fall through to the canvas selection workflow instead of
    // starting Token drag. boundsArea is a public PIXI bounds override and does
    // not clip rendering while culling is disabled (the default).
    const Rectangle = globalThis.PIXI?.Rectangle;
    if (Rectangle) container.boundsArea = new Rectangle(0, 0, 0, 0);
    return container;
  }

  function sceneProjection(parent) {
    const Point = globalThis.PIXI?.Point;
    const stage = canvas?.stage;
    const identity = {
      point: value => ({ x: finite(value?.x), y: finite(value?.y) }),
      scale: 1
    };
    if (!parent || !Point || !stage?.toGlobal || !parent?.toLocal) return identity;

    const point = value => {
      try {
        const global = stage.toGlobal(new Point(finite(value?.x), finite(value?.y)));
        const local = parent.toLocal(global);
        if (Number.isFinite(Number(local?.x)) && Number.isFinite(Number(local?.y))) {
          return { x: Number(local.x), y: Number(local.y) };
        }
      } catch (_error) {}
      return identity.point(value);
    };

    const origin = point({ x: 0, y: 0 });
    const unitX = point({ x: 1, y: 0 });
    const unitY = point({ x: 0, y: 1 });
    const sx = Math.hypot(unitX.x - origin.x, unitX.y - origin.y);
    const sy = Math.hypot(unitY.x - origin.x, unitY.y - origin.y);
    const scale = Math.max(0.01, (finite(sx, 1) + finite(sy, 1)) / 2);
    return { point, scale };
  }

  function projectSegments(segments, projection) {
    if (!projection || !Array.isArray(segments)) return segments ?? [];
    return segments.map(segment => ({
      ...segment,
      a: projection.point(segment.a),
      b: projection.point(segment.b)
    }));
  }

  function segmentFadeFactor(index, count) {
    // The newest ray keeps full emphasis. Every preceding ray adds exactly
    // 20 percentage points of transparency. Keep a 20% opacity floor so long
    // routes remain visible instead of older rays disappearing completely.
    const distanceFromNewest = Math.max(0, (count - 1) - index);
    return Math.max(0.2, 1 - (distanceFromNewest * 0.2));
  }

  function stopFadeFactor(stop, points, segments) {
    if (!stop || !Array.isArray(points) || !points.length || !Array.isArray(segments) || !segments.length) return 1;

    // A stop belongs to the ray which arrives at that route point. Stops can
    // merge multiple operations at the same XY (for example horizontal walk +
    // vertical fly), so prefer the latest matching route point and then the
    // latest visible ray whose source precedes that point.
    let pointIndex = -1;
    for (let index = points.length - 1; index >= 0; index -= 1) {
      if (!sameCanvasPoint(points[index], stop)) continue;
      pointIndex = index;
      break;
    }
    if (pointIndex < 1) return 1;

    let segmentIndex = -1;
    for (let index = segments.length - 1; index >= 0; index -= 1) {
      if (finite(segments[index]?.sourceIndex, -1) > pointIndex - 1) continue;
      segmentIndex = index;
      break;
    }
    if (segmentIndex < 0) return 1;
    return segmentFadeFactor(segmentIndex, segments.length);
  }

  function strokeRouteSegments(graphics, segments, { width, color, alpha }) {
    const count = segments.length;
    if (typeof graphics.stroke === "function") {
      for (let index = 0; index < count; index += 1) {
        const fade = segmentFadeFactor(index, count);
        traceSegmentPieces(graphics, [segments[index]]);
        graphics.stroke({ width, color, alpha: alpha * fade, cap: "round", join: "round" });
      }
      return;
    }
    if (typeof graphics.lineStyle === "function") {
      for (let index = 0; index < count; index += 1) {
        const fade = segmentFadeFactor(index, count);
        graphics.lineStyle(width, color, alpha * fade);
        traceSegmentPieces(graphics, [segments[index]]);
      }
    }
  }

  function pathToGraphics(graphics, points, color, projection = null) {
    if (!graphics || points.length < 2) return [];
    const sceneSegments = routeDisplaySegments(points);
    if (!sceneSegments.length) return sceneSegments;
    const segments = projectSegments(sceneSegments, projection);
    const scale = Math.max(0.01, finite(projection?.scale, 1));

    // Draw both passes independently so every route ray can carry its own
    // progressive opacity while preserving Dio's black edge and colored core.
    strokeRouteSegments(graphics, segments, { width: 8 * scale, color: 0x000000, alpha: 0.52 });
    strokeRouteSegments(graphics, segments, { width: 4 * scale, color, alpha: 0.92 });
    return sceneSegments;
  }

  function drawStopCircle(graphics, stop, radius, color, outline = 2, fade = 1) {
    if (!graphics || !stop) return;
    const alpha = clamp(fade, 0, 1, 1);
    if (typeof graphics.circle === "function" && typeof graphics.fill === "function") {
      graphics.circle(stop.x, stop.y, radius + outline).fill({ color: 0x000000, alpha: 0.78 * alpha });
      graphics.circle(stop.x, stop.y, radius).fill({ color, alpha });
      return;
    }
    if (typeof graphics.beginFill === "function" && typeof graphics.drawCircle === "function") {
      graphics.beginFill(0x000000, 0.78 * alpha); graphics.drawCircle(stop.x, stop.y, radius + outline); graphics.endFill?.();
      graphics.beginFill(color, alpha); graphics.drawCircle(stop.x, stop.y, radius); graphics.endFill?.();
    }
  }

  function outlinedText(label, baseStyle, outlineWidth) {
    const Text = globalThis.PIXI?.Text;
    const TextStyle = globalThis.PIXI?.TextStyle;
    if (!Text) return null;

    // PIXI v8's object-valued stroke is a real glyph stroke. Prefer it over a
    // shadow/duplicate underlay so the outline has the same thickness on every
    // side of narrow glyphs and distance text.
    const modernStyle = {
      ...baseStyle,
      stroke: { color: 0x000000, width: outlineWidth * 2, join: "round" }
    };
    try {
      return new Text(label, TextStyle ? new TextStyle(modernStyle) : modernStyle);
    } catch (_error) {
      // Defensive legacy signature fallback. Foundry V14 uses PIXI v8, but
      // keeping this path makes a failed TextStyle construction non-fatal.
      const legacyStyle = {
        ...baseStyle,
        stroke: 0x000000,
        strokeThickness: outlineWidth * 2,
        lineJoin: "round"
      };
      try { return new Text(label, legacyStyle); }
      catch (_ignored) { return null; }
    }
  }

  function createDistanceText(label, fontSize) {
    const outline = Math.max(0.01, fontSize * 0.10);
    return outlinedText(label, {
      fill: 0xffffff,
      fontFamily: "Arial, sans-serif",
      fontSize,
      fontWeight: "600",
      align: "center",
      lineHeight: Math.round(fontSize * 1.12)
    }, outline);
  }

  function createMovementIcon(action, fontSize) {
    const { config } = movementActionConfig(action);
    const iconSize = Math.max(8, fontSize * 0.95);
    const outline = Math.max(0.01, fontSize * 0.10);
    const Container = globalThis.PIXI?.Container;
    const Sprite = globalThis.PIXI?.Sprite;
    const Texture = globalThis.PIXI?.Texture;
    if (!Container) return null;

    const wrapper = new Container();
    wrapper.name = "dio-traveled-path-movement-icon";
    wrapper.eventMode = "none";
    wrapper.interactive = false;
    wrapper.__dioIconSize = iconSize;

    if (config?.img && Sprite && Texture?.from) {
      try {
        const texture = Texture.from(config.img);
        const center = outline;
        const samples = 20;
        // Do not scale up a black copy behind the icon: that creates a lumpy
        // pseudo-background rather than a uniform contour. Same-size copies
        // offset around a circle form an even alpha-dilated outline instead.
        for (let index = 0; index < samples; index += 1) {
          const angle = (Math.PI * 2 * index) / samples;
          const silhouette = new Sprite(texture);
          silhouette.width = iconSize;
          silhouette.height = iconSize;
          silhouette.position?.set?.(
            center + Math.cos(angle) * outline,
            center + Math.sin(angle) * outline
          );
          silhouette.tint = 0x000000;
          silhouette.alpha = 1;
          silhouette.eventMode = "none";
          silhouette.interactive = false;
          wrapper.addChild?.(silhouette);
        }

        const sprite = new Sprite(texture);
        sprite.width = iconSize;
        sprite.height = iconSize;
        sprite.position?.set?.(center, center);
        sprite.tint = 0xffffff;
        sprite.eventMode = "none";
        sprite.interactive = false;
        wrapper.addChild?.(sprite);
        wrapper.__dioIconSize = iconSize + outline * 2;
        return wrapper;
      } catch (_error) { /* Fall through to the configured Font Awesome icon. */ }
    }

    const resolved = resolveMovementIconFont(config?.icon);
    const Text = globalThis.PIXI?.Text;
    if (!resolved || !Text) {
      try { wrapper.destroy?.({ children: true }); } catch (_error) {}
      return null;
    }

    const baseStyle = {
      fontFamily: resolved.fontFamily,
      fontSize: iconSize,
      fontWeight: resolved.fontWeight,
      align: "center"
    };

    const glyph = outlinedText(resolved.glyph, { ...baseStyle, fill: 0xffffff }, outline);
    if (!glyph) {
      try { wrapper.destroy?.({ children: true }); } catch (_error) {}
      return null;
    }
    glyph.position?.set?.(0, 0);
    glyph.eventMode = "none";
    glyph.interactive = false;
    wrapper.addChild?.(glyph);
    wrapper.__dioIconSize = Math.max(iconSize, Number(glyph.width) || iconSize);
    return wrapper;
  }

  function renderStops(container, graphics, stops, color, points = [], segments = [], projection = null) {
    if (!container || !graphics || !Array.isArray(stops) || !stops.length) return;
    const Container = globalThis.PIXI?.Container;
    if (!Container) return;
    const sceneScale = Math.max(0.01, finite(projection?.scale, 1));
    const fontSize = nodeSize() * sceneScale;
    const radius = Math.max(4 * sceneScale, fontSize * 0.38);
    const rowGap = Math.max(2 * sceneScale, fontSize * 0.18);
    const iconGap = Math.max(3 * sceneScale, fontSize * 0.28);
    for (const sourceStop of stops) {
      const projected = projection?.point?.(sourceStop) ?? sourceStop;
      const stop = { ...sourceStop, x: projected.x, y: projected.y };
      const fade = stopFadeFactor(sourceStop, points, segments);
      drawStopCircle(graphics, stop, radius, color, 2 * sceneScale, fade);
      const entries = stop?.entries ?? [];
      if (!entries.length) continue;
      const labelGroup = new Container();
      labelGroup.name = "dio-traveled-path-distance";
      labelGroup.eventMode = "none";
      labelGroup.interactive = false;
      labelGroup.interactiveChildren = false;
      labelGroup.alpha = fade;
      let y = 0;
      let maxWidth = 0;
      for (const entry of entries) {
        const row = new Container();
        row.eventMode = "none";
        row.interactive = false;
        const icon = createMovementIcon(entry.action, fontSize);
        const distance = createDistanceText(formatSignedDistance(entry.delta), fontSize);
        if (!distance) continue;
        distance.anchor?.set?.(0, 0.5);
        let x = 0;
        let rowHeight = Math.max(fontSize * 1.12, Number(distance.height) || 0);
        if (icon) {
          const iconVisualSize = Math.max(fontSize, Number(icon.__dioIconSize) || Number(icon.height) || fontSize);
          rowHeight = Math.max(rowHeight, iconVisualSize);
          icon.position?.set?.(0, (rowHeight - iconVisualSize) / 2);
          row.addChild?.(icon);
          x = Math.max(iconVisualSize, Number(icon.width) || iconVisualSize) + iconGap;
        }
        distance.position?.set?.(x, rowHeight / 2);
        row.addChild?.(distance);
        row.position?.set?.(0, y);
        labelGroup.addChild?.(row);
        const rowWidth = x + (Number(distance.width) || fontSize * 2);
        maxWidth = Math.max(maxWidth, rowWidth);
        y += rowHeight + rowGap;
      }
      if (!labelGroup.children?.length) { labelGroup.destroy?.({ children: true }); continue; }
      const totalHeight = Math.max(0, y - rowGap);
      labelGroup.position?.set?.(stop.x - maxWidth / 2, stop.y - radius - (3 * sceneScale) - totalHeight);
      container.addChild?.(labelGroup);
    }
  }

  function cloneRoute(active, { working = false } = {}) {
    if (!active) return null;
    const route = {
      combatId: active.combatId,
      sceneId: active.sceneId,
      combatantId: active.combatantId,
      tokenId: active.tokenId,
      round: active.round,
      key: active.key,
      points: (active.points ?? []).map(point => ({ ...point })),
      stops: (active.stops ?? []).map(stop => ({ ...stop, entries: (stop.entries ?? []).map(entry => ({ ...entry })) }))
    };
    if (working) route.operations = (active.operations ?? []).map(operation => ({
      ...operation,
      origin: operation?.origin ? { ...operation.origin } : operation?.origin,
      destination: operation?.destination ? { ...operation.destination } : operation?.destination,
      beforeLastStop: cloneStop(operation?.beforeLastStop),
      droppedPoints: (operation?.droppedPoints ?? []).map(point => ({ ...point })),
      droppedStops: (operation?.droppedStops ?? []).map(cloneStop)
    }));
    return route;
  }

  function routeHasMovement(route) {
    return Boolean(route && ((route.points?.length ?? 0) >= 2 || (route.stops?.length ?? 0)));
  }

  function routeForToken(id) {
    const doc = canvas?.scene?.tokens?.get?.(id);
    if (!canTrackTokenRoute(doc)) return null;
    const ref = participantTurnRef(doc);
    if (!ref || ref.combatId !== state.combatId) return null;
    const matches = route => route?.combatId === ref.combatId && route?.sceneId === ref.sceneId
      && route?.combatantId === ref.combatantId;
    if (state.activeTurn?.tokenId === id && matches(state.activeTurn) && routeHasMovement(state.activeTurn)) return cloneRoute(state.activeTurn);
    const participant = state.participantRoutes.get(id);
    if (matches(participant) && routeHasMovement(participant)) return cloneRoute(participant);
    const cached = state.routes.get(id);
    return matches(cached) ? cached : null;
  }

  function plannedWaypointCenter(token, waypoint) {
    if (!waypoint || !Number.isFinite(Number(waypoint.x)) || !Number.isFinite(Number(waypoint.y))) return null;
    const gridSizeX = Math.max(1, finite(canvas?.grid?.sizeX ?? canvas?.grid?.size, 100));
    const gridSizeY = Math.max(1, finite(canvas?.grid?.sizeY ?? canvas?.grid?.size, gridSizeX));
    const widthSpaces = Math.max(0.01, finite(waypoint.width, token?.document?.width ?? 1));
    const heightSpaces = Math.max(0.01, finite(waypoint.height, token?.document?.height ?? 1));
    return {
      x: Number(waypoint.x) + (widthSpaces * gridSizeX / 2),
      y: Number(waypoint.y) + (heightSpaces * gridSizeY / 2),
      elevation: finite(waypoint.elevation, token?.document?.elevation ?? 0)
    };
  }

  function liveRouteFromPlan(token, plan) {
    const raw = Array.isArray(plan?.foundPath) ? plan.foundPath : [];
    if (!raw.length) return null;
    const points = [];
    const rawForPoint = [];
    for (const waypoint of raw) {
      const point = plannedWaypointCenter(token, waypoint);
      if (!point) continue;
      if (pushPoint(points, point)) rawForPoint.push(waypoint);
    }
    let center = null;
    try { center = token?.document?.getCenterPoint?.() ?? token?.center ?? null; }
    catch (_error) { center = token?.center ?? null; }
    if (center && points.length && !sameCanvasPoint(center, points[0])) {
      points.unshift({ x: finite(center.x), y: finite(center.y), elevation: finite(token?.document?.elevation, 0) });
      rawForPoint.unshift(null);
    }
    if (points.length < 2) return null;

    const stops = [];
    const defaultAction = text(token?.document?.movementAction ?? CONFIG?.Token?.movement?.defaultAction) || "move";
    let accumulatedAction = "";
    let accumulatedDelta = 0;
    for (let index = 1; index < points.length; index += 1) {
      const waypoint = rawForPoint[index];
      const action = text(waypoint?.action) || defaultAction;
      const delta = waypointDelta(points[index - 1], points[index], waypoint);

      // foundPath contains intermediate grid/pathfinding waypoints. They are
      // required for the line geometry but a label on every grid step would be
      // unreadable. Accumulate cost until an explicit/checkpoint waypoint, the
      // destination, or a movement-action change and render one familiar Dio
      // stop node for that meaningful segment.
      if (accumulatedAction && accumulatedAction !== action && Math.abs(accumulatedDelta) > 0.001) {
        pushStop(stops, points[index - 1], [{ action: accumulatedAction, label: "", delta: accumulatedDelta }]);
        accumulatedDelta = 0;
      }
      accumulatedAction = action;
      if (Math.abs(delta) > 0.001) accumulatedDelta += delta;

      const nextAction = index + 1 < points.length
        ? (text(rawForPoint[index + 1]?.action) || defaultAction)
        : "";
      const boundary = index === points.length - 1
        || waypoint?.explicit === true
        || waypoint?.checkpoint === true
        || (nextAction && nextAction !== accumulatedAction);
      if (boundary && Math.abs(accumulatedDelta) > 0.001) {
        pushStop(stops, points[index], [{ action: accumulatedAction, label: "", delta: accumulatedDelta }]);
        accumulatedDelta = 0;
      }
    }
    return { points, stops };
  }

  function renderLiveDragRoute(token, plan) {
    destroyLiveGraphics({ preservePlan: true });
    if (!token?.isDragged || token.destroyed || !token?.parent || !canTrackTokenRoute(token.document)) {
      state.liveToken = null;
      state.livePlan = null;
      return false;
    }
    const route = liveRouteFromPlan(token, plan);
    if (!route) {
      state.liveToken = null;
      state.livePlan = null;
      return false;
    }
    const Graphics = globalThis.PIXI?.Graphics;
    const Container = globalThis.PIXI?.Container;
    const parent = rulerRenderParent();
    if (!Graphics || !Container || !parent?.addChild) {
      state.liveToken = null;
      state.livePlan = null;
      return false;
    }
    try {
      const container = configurePassiveRulerContainer(new Container(), "dio-live-drag-ruler");
      const graphics = new Graphics();
      graphics.name = "dio-live-drag-ruler-lines";
      graphics.eventMode = "none";
      graphics.interactive = false;
      container.addChild(graphics);
      const color = routeColorForToken(tokenId(token));
      const projection = sceneProjection(parent);
      const segments = pathToGraphics(graphics, route.points, color, projection);
      renderStops(container, graphics, route.stops, color, route.points, segments, projection);
      parent.addChild(container);
      try { parent.setChildIndex?.(container, Math.max(0, (parent.children?.length ?? 1) - 1)); } catch (_error) {}
      state.liveGraphics = container;
      state.liveTokenId = tokenId(token);
      state.liveToken = token;
      state.livePlan = plan;
      return true;
    } catch (error) {
      console.warn(`${MODULE_ID} | Failed to render live drag ruler`, error);
      destroyLiveGraphics();
      return false;
    }
  }

  function plannedMovementForCurrentUser(rulerData) {
    const planned = rulerData?.plannedMovement;
    const userId = text(game?.user?.id);
    if (!planned || !userId) return null;
    if (planned instanceof Map) return planned.get(userId) ?? null;
    return planned[userId] ?? null;
  }

  function captureCoreRulerData(token, rulerData) {
    if (!token || token.destroyed || !token.parent || !token.isDragged || !canTrackTokenRoute(token.document)) {
      clearLiveDragForToken(token);
      return;
    }
    const plan = plannedMovementForCurrentUser(rulerData);
    if (!plan || !Array.isArray(plan.foundPath) || plan.foundPath.length < 1) {
      clearLiveDragForToken(token);
      return;
    }
    renderLiveDragRoute(token, plan);
  }

  function clearLiveDragForToken(token = null) {
    if (token && state.liveToken && token !== state.liveToken) return;
    destroyLiveGraphics();
  }

  function clearLiveDrag() { destroyLiveGraphics(); }

  function renderHoveredRoute() {
    destroyGraphics();
    const id = state.hoveredTokenId;
    if (!id || !canvas?.ready) return;
    const route = routeForToken(id);
    if (!route || route.sceneId !== text(canvas?.scene?.id) || (route.points.length < 2 && !route.stops.length)) return;
    const Graphics = globalThis.PIXI?.Graphics;
    const Container = globalThis.PIXI?.Container;
    const parent = rulerRenderParent();
    if (!Graphics || !Container || !parent?.addChild) return;
    try {
      const container = configurePassiveRulerContainer(new Container(), "dio-traveled-path");
      const graphics = new Graphics();
      graphics.name = "dio-traveled-path-lines";
      graphics.eventMode = "none";
      graphics.interactive = false;
      container.addChild(graphics);
      const routeColor = routeColorForToken(id);
      const projection = sceneProjection(parent);
      const segments = pathToGraphics(graphics, route.points, routeColor, projection);
      renderStops(container, graphics, route.stops, routeColor, route.points, segments, projection);
      parent.addChild(container);
      try { parent.setChildIndex?.(container, Math.max(0, (parent.children?.length ?? 1) - 1)); } catch (_error) {}
      state.graphics = container;
      state.renderedTokenId = id;
    } catch (error) {
      console.warn(`${MODULE_ID} | Failed to render traveled path overlay`, error);
      destroyGraphics();
    }
  }

  function canvasClientPoint(point) {
    const view = canvas?.app?.canvas ?? canvas?.app?.view;
    const rect = view?.getBoundingClientRect?.();
    if (!rect || !point) return null;
    let global = null;
    try { global = canvas.stage?.toGlobal?.(new PIXI.Point(Number(point.x) || 0, Number(point.y) || 0)); }
    catch (_error) {}
    if (!global) return null;
    const screen = canvas?.app?.renderer?.screen;
    const width = Number(screen?.width) || Number(view?.clientWidth) || rect.width || 1;
    const height = Number(screen?.height) || Number(view?.clientHeight) || rect.height || 1;
    return {
      x: rect.left + (Number(global.x) * rect.width / width),
      y: rect.top + (Number(global.y) * rect.height / height)
    };
  }

  function screenAvoidanceZones() {
    const id = state.renderedTokenId;
    if (!id || !state.graphics) return { segments: [], rects: [] };
    const route = routeForToken(id);
    if (!route) return { segments: [], rects: [] };
    const displaySegments = routeDisplaySegments(route.points);
    const segments = [];
    for (const segment of displaySegments) {
      const a = canvasClientPoint(segment.a);
      const b = canvasClientPoint(segment.b);
      if (a && b) segments.push({ a, b, padding: 8 });
    }

    const fontSize = nodeSize();
    const origin = route.stops?.[0] ?? route.points?.[0];
    let screenScale = 1;
    if (origin) {
      const a = canvasClientPoint(origin);
      const b = canvasClientPoint({ x: origin.x + fontSize, y: origin.y, elevation: origin.elevation });
      if (a && b) screenScale = Math.max(0.1, Math.hypot(b.x - a.x, b.y - a.y) / Math.max(1, fontSize));
    }
    const fontPx = Math.max(6, fontSize * screenScale);
    const radiusPx = Math.max(3, fontSize * 0.38 * screenScale);
    const rects = [];
    for (const stop of route.stops ?? []) {
      const center = canvasClientPoint(stop);
      if (!center) continue;
      const lines = stopDistanceLabels(stop);
      const longest = lines.reduce((max, line) => Math.max(max, line.length), 0);
      const labelWidth = Math.max(fontPx * 2.8, (fontPx * 1.25) + (longest * fontPx * 0.58));
      const labelHeight = Math.max(fontPx * 1.25, lines.length * fontPx * 1.34);
      rects.push({
        left: center.x - radiusPx - 3,
        top: center.y - radiusPx - 3,
        right: center.x + radiusPx + 3,
        bottom: center.y + radiusPx + 3,
        width: (radiusPx + 3) * 2,
        height: (radiusPx + 3) * 2
      });
      rects.push({
        left: center.x - labelWidth / 2 - 3,
        top: center.y - radiusPx - 3 - labelHeight - 4,
        right: center.x + labelWidth / 2 + 3,
        bottom: center.y - radiusPx + 1,
        width: labelWidth + 6,
        height: labelHeight + 5
      });
    }
    return { segments, rects };
  }

  function finalizeRouteRecord(route) {
    if (!route?.tokenId) return;
    if (routeHasMovement(route)) state.routes.set(route.tokenId, cloneRoute(route, { working: true }));
    else state.routes.delete(route.tokenId);
    if (state.hoveredTokenId === route.tokenId) renderHoveredRoute();
  }

  function finalizeActiveTurn() {
    const active = state.activeTurn;
    if (!active?.tokenId) return;
    // A route from the previous turn is kept throughout this turn until the
    // current turn actually records new movement. At turn end it is replaced
    // by the route just completed, or expires if the Token did not move.
    finalizeRouteRecord(active);
  }

  function finalizeParticipantRoutes(predicate = null) {
    for (const [id, route] of state.participantRoutes) {
      if (predicate && !predicate(route)) continue;
      finalizeRouteRecord(route);
      state.participantRoutes.delete(id);
    }
  }

  function syncCombat(combat = game?.combat, { reset = false } = {}) {
    // Movement is scene-local. Never let a foreign encounter update replace
    // the viewed combat or mix its routes with an encounter on this scene.
    if (combat !== game?.combat) return;
    const id = combat?.started ? combatId(combat) : "";
    if (reset || id !== state.combatId) {
      state.combatId = id;
      state.activeTurn = null;
      state.routes.clear();
      state.participantRoutes.clear();
      state.pendingUndo.clear();
      destroyGraphics();
    }
    const next = currentTurnRef(combat);
    if (!next) {
      if (state.activeTurn) finalizeActiveTurn();
      state.activeTurn = null;
      // The active combatant can be on another scene or tokenless; keep
      // local participant routes for this encounter and round.
      const round = Number(combat?.round);
      finalizeParticipantRoutes(route => route?.round !== round);
      return;
    }
    if (!state.activeTurn) {
      const participant = state.participantRoutes.get(next.tokenId);
      if (participant?.key === next.key) {
        state.participantRoutes.delete(next.tokenId);
        state.activeTurn = participant;
      } else state.activeTurn = next;
      return;
    }
    if (state.activeTurn.key === next.key) return;

    const previousRound = state.activeTurn.round;
    const previousCombatId = state.activeTurn.combatId;
    finalizeActiveTurn();
    if (previousCombatId !== next.combatId || previousRound !== next.round) {
      finalizeParticipantRoutes(route => route?.combatId !== next.combatId || route?.round !== next.round);
    }
    const participant = state.participantRoutes.get(next.tokenId);
    if (participant?.key === next.key) {
      state.participantRoutes.delete(next.tokenId);
      state.activeTurn = participant;
    } else state.activeTurn = next;
  }

  function trackedRouteForMovement(tokenDocument) {
    syncCombat(game?.combat);
    const id = documentId(tokenDocument);
    if (!id || !canTrackTokenRoute(tokenDocument)) return null;
    const ref = participantTurnRef(tokenDocument, game?.combat);
    if (!ref) return null;
    if (state.activeTurn?.tokenId === id && state.activeTurn?.key === ref.key) return state.activeTurn;

    let route = state.participantRoutes.get(id);
    if (route?.key !== ref.key) {
      if (route) finalizeRouteRecord(route);
      const cached = state.routes.get(id);
      route = cached?.key === ref.key ? cloneRoute(cached, { working: true }) : ref;
      state.participantRoutes.set(id, route);
    }
    return route;
  }


  function suppressCoreRuler(tokenDocument) {
    if (!currentSceneTokenDocument(tokenDocument)) return;
    const object = tokenDocument.object;
    const ruler = object?.ruler;
    if (!ruler || object.destroyed || object.isDragged || object.document !== tokenDocument) return;
    // TokenRuler#clear and #visible are public API. We only clear presentation;
    // the TokenDocument movement history remains untouched for movement rules.
    try { ruler.clear?.(); } catch (_error) {}
    try { ruler.visible = false; } catch (_error) {}
  }

  function onPreMoveToken(tokenDocument, movement) {
    if (!movement || !participantTurnRef(tokenDocument, game?.combat)) return;
    // This public movement option suppresses the movement-animation ruler after
    // drop for every participant in the active Combat. Live drag presentation
    // is independently suppressed by the configured TokenRuler accessor above.
    movement.showRuler = false;
  }

  function cloneStop(stop) {
    return stop ? { ...stop, entries: (stop.entries ?? []).map(entry => ({ ...entry })) } : null;
  }

  function beginMovementUndo(tokenDocument, entry = {}) {
    const id = documentId(tokenDocument);
    if (!id || !currentSceneTokenDocument(tokenDocument)) return false;
    syncCombat(game?.combat);
    if (state.activeTurn?.tokenId !== id) return false;
    const route = state.activeTurn;
    const last = route.operations?.at(-1);
    const movementId = text(entry?.id);
    if (!last || !movementId || last.movementId !== movementId || state.pendingUndo.has(id)) return false;
    state.pendingUndo.set(id, { movementId, route, last });
    return true;
  }

  function restoreRouteCheckpoint(active, last) {
    if (!active || !last) return false;
    const prefixPoints = last.droppedPoints ?? [];
    const prefixStops = last.droppedStops ?? [];
    active.points = [...prefixPoints, ...active.points.slice(0, Math.max(0, last.beforePointCount - prefixPoints.length))];
    active.stops = [...prefixStops.map(cloneStop), ...active.stops.slice(0, Math.max(0, last.beforeStopCount - prefixStops.length))];
    if (last.beforeStopCount > 0 && last.beforeLastStop) {
      active.stops[last.beforeStopCount - 1] = cloneStop(last.beforeLastStop);
    }
    active.operations.pop();
    return true;
  }

  function endMovementUndo(tokenDocument, restored = false) {
    const id = documentId(tokenDocument);
    if (!id || !currentSceneTokenDocument(tokenDocument)) return;
    const pending = state.pendingUndo.get(id);
    // Normally moveToken consumes the pending marker synchronously. If Foundry
    // completed a successful revert without emitting that hook locally, restore
    // the same checkpoint here so the route can never keep the cancelled leg.
    if (restored && pending && state.activeTurn === pending.route) {
      const last = state.activeTurn.operations?.at(-1);
      if (last === pending.last && last.movementId === pending.movementId) {
        restoreRouteCheckpoint(state.activeTurn, last);
        if (state.hoveredTokenId === id) renderHoveredRoute();
      }
    }
    state.pendingUndo.delete(id);
  }

  function movementUsesAction(movement, actionId) {
    const wanted = text(actionId);
    if (!wanted) return false;
    const candidates = [movement?.action, movement?.origin?.action, movement?.destination?.action];
    for (const waypoint of movement?.passed?.waypoints ?? []) candidates.push(waypoint?.action);
    return candidates.some(value => text(value) === wanted);
  }

  function reverseMatchesOperation(tokenDocument, movement, operationRecord) {
    if (!operationRecord) return false;
    const points = movementPoints(tokenDocument, movement);
    if (points.length < 2) return false;
    const start = points[0];
    const end = points[points.length - 1];
    return samePosition(start, operationRecord.destination) && samePosition(end, operationRecord.origin);
  }

  function rollbackLastRouteOperation(active, tokenDocument, movement, operation = {}) {
    const last = active?.operations?.[active.operations.length - 1];
    if (!last) return false;
    const id = documentId(tokenDocument);
    const pending = id ? state.pendingUndo.get(id) : null;
    const explicitlyMarked = Boolean(operation?.dioCombatHudUndo || (pending?.route === active && pending?.last === last));
    // V14 TokenDocument#revertRecordedMovement uses the public "displace"
    // movement action for its reverse move. Remote clients do not have our
    // local pendingUndo marker, so recognize only an exact reverse of the most
    // recently recorded route operation.
    const coreRevert = !explicitlyMarked
      && movementUsesAction(movement, "displace")
      && reverseMatchesOperation(tokenDocument, movement, last);
    if (!explicitlyMarked && !coreRevert) return false;
    if (!reverseMatchesOperation(tokenDocument, movement, last)) return false;
    if (pending && (pending.route !== active || pending.last !== last || pending.movementId !== last.movementId)) return false;

    restoreRouteCheckpoint(active, last);
    if (id) state.pendingUndo.delete(id);
    return true;
  }

  function onTokenMoved(tokenDocument, movement, operation = {}) {
    if (!currentSceneTokenDocument(tokenDocument)) return;
    const route = trackedRouteForMovement(tokenDocument);
    const id = documentId(tokenDocument);
    if (!route || !id) return;
    if (route.sceneId && sceneId(tokenDocument) && route.sceneId !== sceneId(tokenDocument)) return;

    if (rollbackLastRouteOperation(route, tokenDocument, movement, operation)) {
      suppressCoreRuler(tokenDocument);
      Promise.resolve(movement?.finished).catch(() => false).finally(() => suppressCoreRuler(tokenDocument));
      if (state.hoveredTokenId === id) renderHoveredRoute();
      return;
    }

    const movementId = text(movement?.id);
    if (movementId && route.operations?.some(entry => entry.movementId === movementId)) return;
    if (operation?.dioCombatHudUndo) {
      forgetTokenRoute(id);
      return;
    }
    const points = movementPoints(tokenDocument, movement);
    const entries = movementEntries(tokenDocument, movement);
    if (points.length >= 2) {
      // If this client did not observe an intermediate movement (for example
      // because the Token was not visible), never connect the old route to the
      // newly visible origin. Start a fresh contiguous route instead of
      // revealing the missing displacement as a synthetic straight segment.
      const previousPoint = route.points?.[route.points.length - 1];
      if (previousPoint && !samePosition(previousPoint, points[0])) {
        route.points = [];
        route.stops = [];
        route.operations = [];
      }
      const beforePointCount = route.points.length;
      const beforeStopCount = route.stops.length;
      const beforeLastStop = cloneStop(route.stops[beforeStopCount - 1]);
      for (const point of points) pushPoint(route.points, point);
      const destination = points[points.length - 1];
      pushStop(route.stops, destination, entries);
      // Keep native path arrays aligned; trim only stored history and retain
      // the evicted pre-operation prefix so Undo can reconstruct it.
      const droppedPoints = route.points.splice(0, Math.max(0, route.points.length - 500)).slice(0, beforePointCount);
      const droppedStops = route.stops.splice(0, Math.max(0, route.stops.length - 200)).slice(0, beforeStopCount).map(cloneStop);
      route.operations ??= [];
      route.operations.push({
        movementId,
        droppedPoints,
        droppedStops,
        origin: { ...points[0] },
        destination: { ...destination },
        beforePointCount,
        beforeStopCount,
        beforeLastStop
      });
      if (route.operations.length > 100) route.operations.splice(0, route.operations.length - 100);
    }
    suppressCoreRuler(tokenDocument);
    Promise.resolve(movement?.finished).catch(() => false).finally(() => suppressCoreRuler(tokenDocument));
    if (state.hoveredTokenId === id) renderHoveredRoute();
  }

  function onUpdateCombat(combat, changes = {}) {
    const turnChanged = ["round", "turn", "active", "scene", "started"].some(key => Object.prototype.hasOwnProperty.call(changes ?? {}, key));
    if (turnChanged && (combat === game?.combat || state.combatId === combatId(combat))) syncCombat(game?.combat);
  }

  function onHoverToken(token, hovered) {
    const id = tokenId(token);
    if (!id || !currentSceneTokenDocument(token?.document) || token.document.object !== token) return;
    if (hovered) {
      if (!canTrackTokenRoute(token.document)) return;
      state.hoveredTokenId = id;
      if (state.activeTurn?.tokenId === id) suppressCoreRuler(token?.document);
      renderHoveredRoute();
    } else if (state.hoveredTokenId === id) {
      state.hoveredTokenId = "";
      destroyGraphics();
    }
  }

  function refresh() {
    if (state.hoveredTokenId) renderHoveredRoute();
    else destroyGraphics();

    // Keep an active replacement drag ruler synchronized when canvasPan/zoom
    // causes this subsystem's refresh hook to run. Route geometry remains in
    // Scene coordinates and is re-projected into the overlay at the new zoom.
    const liveToken = state.liveToken;
    const livePlan = state.livePlan;
    if (liveToken?.isDragged && livePlan) renderLiveDragRoute(liveToken, livePlan);
    else destroyLiveGraphics();
  }

  function forgetTokenRoute(id) {
    state.routes.delete(id);
    state.participantRoutes.delete(id);
    state.pendingUndo.delete(id);
    if (state.activeTurn?.tokenId === id) {
      state.activeTurn.points = [];
      state.activeTurn.stops = [];
      state.activeTurn.operations = [];
    }
    if (state.hoveredTokenId === id) {
      state.hoveredTokenId = "";
      destroyGraphics();
    }
    if (state.liveTokenId === id) destroyLiveGraphics();
  }

  function onVisibilityRefresh() {
    // Check only cached participants, not all scene tokens; no redraw needed
    // when visibility remains unchanged.
    const ids = new Set([...state.routes.keys(), ...state.participantRoutes.keys(),
      state.activeTurn?.tokenId, state.hoveredTokenId, state.liveTokenId].filter(Boolean));
    for (const id of ids) {
      if (!canTrackTokenRoute(canvas?.scene?.tokens?.get?.(id))) forgetTokenRoute(id);
    }
  }

  function onTokenDeleted(tokenDocument) {
    if (tokenDocument?.parent !== canvas?.scene) return;
    const id = documentId(tokenDocument);
    if (id) forgetTokenRoute(id);
  }

  function onCombatantChanged() {
    syncCombat(game?.combat);
    const ids = new Set([...state.routes.keys(), ...state.participantRoutes.keys(), state.hoveredTokenId].filter(Boolean));
    for (const id of ids) {
      const doc = canvas?.scene?.tokens?.get?.(id);
      if (!participantTurnRef(doc)) forgetTokenRoute(id);
    }
  }

  function onCanvasReady() {
    state.hoveredTokenId = "";
    destroyGraphics();
    destroyLiveGraphics();
    state.activeTurn = null;
    state.combatId = "";
    state.routes.clear();
    state.participantRoutes.clear();
    state.pendingUndo.clear();
    syncCombat(game?.combat);
  }

  function onCanvasTearDown() {
    state.hoveredTokenId = "";
    destroyGraphics();
    destroyLiveGraphics();
    state.activeTurn = null;
    state.combatId = "";
    state.routes.clear();
    state.participantRoutes.clear();
    state.movementIconCache.clear();
    state.pendingUndo.clear();
  }

  function onDeleteCombat(combat) {
    if (!combat || state.combatId === combatId(combat)) {
      state.activeTurn = null;
      state.combatId = "";
      state.routes.clear();
      state.participantRoutes.clear();
      state.pendingUndo.clear();
      state.hoveredTokenId = "";
      destroyGraphics();
    }
  }

  function registerSettings({ onChange = null } = {}) {
    game.settings.register(MODULE_ID, MOVEMENT_RULER_SETTINGS.nodeSize, {
      name: "DIOHUD.Settings.TraveledPathNodeSize.Name",
      hint: "DIOHUD.Settings.TraveledPathNodeSize.Hint",
      scope: "world",
      config: false,
      type: Number,
      range: { min: 8, max: 32, step: 1 },
      default: MOVEMENT_RULER_DEFAULTS.nodeSize,
      onChange: () => {
        refresh();
        onChange?.();
      }
    });
  }

  return Object.freeze({
    registerSettings,
    beginMovementUndo,
    endMovementUndo,
    clearLiveDrag,
    installCoreRulerSuppression,
    onCanvasReady,
    onCanvasTearDown,
    onCombatantChanged,
    onDeleteCombat,
    onHoverToken,
    onVisibilityRefresh,
    onPreMoveToken,
    onTokenDeleted,
    onTokenMoved,
    onUpdateCombat,
    refresh,
    screenAvoidanceZones,
    syncCombat
  });
}
