// Movement-range subsystem: reachable movement field and its cached canvas geometry.

export function createMovementRangeSubsystem(deps) {
  const {
    MODULE_ID, MOVEMENT_RANGE_DEFAULT_BORDER_COLOR, MOVEMENT_RANGE_DEFAULT_BORDER_OPACITY,
    MOVEMENT_RANGE_DEFAULT_CORNER_SMOOTHING, MOVEMENT_RANGE_DEFAULT_FILL_COLOR,
    MOVEMENT_RANGE_DEFAULT_FILL_OPACITY, MOVEMENT_RANGE_HIGHLIGHT_ID, clampNumber,
    layoutSettings, moduleSetting, movementControlModel, normalizeHexColor
  } = deps;

  const movementRangeOverlayState = {
    frame: 0, redrawFrame: 0, generation: 0, tokenId: null, cache: null, movementSequences: new Map()
  };

  function movementRangeOverlayEnabled() {
    return Boolean(moduleSetting("movementRangeOverlay", true));
  }

  function movementRangeStyleSettings() {
    const settings = layoutSettings?.() ?? {};
    const fillHex = normalizeHexColor(settings.movementRangeFillColor, MOVEMENT_RANGE_DEFAULT_FILL_COLOR);
    const borderHex = normalizeHexColor(settings.movementRangeBorderColor, MOVEMENT_RANGE_DEFAULT_BORDER_COLOR);
    return {
      fillHex,
      borderHex,
      fillColor: Number.parseInt(fillHex.slice(1), 16),
      borderColor: Number.parseInt(borderHex.slice(1), 16),
      fillAlpha: clampNumber(settings.movementRangeFillOpacity, 0, 100, MOVEMENT_RANGE_DEFAULT_FILL_OPACITY) / 100,
      borderAlpha: clampNumber(settings.movementRangeBorderOpacity, 0, 100, MOVEMENT_RANGE_DEFAULT_BORDER_OPACITY) / 100,
      cornerSmoothing: clampNumber(settings.movementRangeCornerSmoothing, 0, 50, MOVEMENT_RANGE_DEFAULT_CORNER_SMOOTHING)
    };
  }

  function movementRangeOffsetKey(offset) {
    return `${Number(offset?.i) || 0}:${Number(offset?.j) || 0}`;
  }

  function movementRangeClearLayer() {
    try { canvas?.interface?.grid?.clearHighlightLayer?.(MOVEMENT_RANGE_HIGHLIGHT_ID); }
    catch (_error) {}
  }

  function movementRangeInvalidate({ clearCache = true, clearLayer = true } = {}) {
    if (movementRangeOverlayState.frame) cancelAnimationFrame(movementRangeOverlayState.frame);
    if (movementRangeOverlayState.redrawFrame) cancelAnimationFrame(movementRangeOverlayState.redrawFrame);
    movementRangeOverlayState.frame = 0;
    movementRangeOverlayState.redrawFrame = 0;
    movementRangeOverlayState.generation += 1;
    if (clearCache) {
      movementRangeOverlayState.cache = null;
      movementRangeOverlayState.tokenId = null;
    }
    if (clearLayer) movementRangeClearLayer();
  }

  function movementRangeClear() {
    movementRangeInvalidate({ clearCache: true, clearLayer: true });
    movementRangeOverlayState.movementSequences.clear();
  }

  function movementRangeEnsureLayer() {
    const gridLayer = canvas?.interface?.grid;
    if (!gridLayer) return null;
    let layer = gridLayer.getHighlightLayer?.(MOVEMENT_RANGE_HIGHLIGHT_ID) ?? null;
    if (!layer) layer = gridLayer.addHighlightLayer?.(MOVEMENT_RANGE_HIGHLIGHT_ID) ?? null;
    return layer;
  }

  function scheduleMovementRangeOverlayRefresh() {
    if (!movementRangeOverlayEnabled()) {
      movementRangeClear();
      return;
    }
    if (movementRangeOverlayState.redrawFrame) {
      cancelAnimationFrame(movementRangeOverlayState.redrawFrame);
      movementRangeOverlayState.redrawFrame = 0;
    }
    movementRangeOverlayState.generation += 1;
    if (movementRangeOverlayState.frame) return;
    movementRangeOverlayState.frame = requestAnimationFrame(() => {
      movementRangeOverlayState.frame = 0;
      const generation = movementRangeOverlayState.generation;
      refreshMovementRangeOverlay(generation);
    });
  }

  function movementRangeCurrentDocument(document) {
    return Boolean(canvas?.ready && document?.parent === canvas.scene
      && document.id && canvas.scene?.tokens?.get?.(document.id) === document);
  }

  function movementRangeVisibleToken(token) {
    if (!token || token.destroyed || !movementRangeCurrentDocument(token.document)
      || token.document.object !== token) return false;
    return Boolean(game.user?.isGM || (!token.document.hidden && token.isVisible === true));
  }

  function movementRangeControlledToken() {
    const controlled = (canvas?.tokens?.controlled ?? []).filter(token =>
      token?.actor && token.document?.isOwner !== false && movementRangeVisibleToken(token));
    return controlled.length === 1 ? controlled[0] : null;
  }

  function movementRangePending(token) {
    return Boolean(token && movementRangeOverlayState.movementSequences.has(token.document));
  }

  function movementRangeCachedControlledToken() {
    const cache = movementRangeOverlayState.cache;
    if (!cache) return null;
    const token = movementRangeControlledToken();
    return token && !movementRangePending(token) && cache.token === token
      && cache.scene === canvas.scene && cache.level === canvas.level ? token : null;
  }

  function redrawMovementRangeOverlayFromCache() {
    movementRangeClearLayer();
    if (!movementRangeOverlayEnabled() || !canvas?.ready || canvas?.grid?.isGridless) return;
    const cache = movementRangeOverlayState.cache;
    const token = movementRangeCachedControlledToken();
    if (!cache || !token) {
      movementRangeOverlayState.cache = null;
      movementRangeOverlayState.tokenId = null;
      if (movementRangeControlledToken() && !movementRangePending(movementRangeControlledToken())) scheduleMovementRangeOverlayRefresh();
      return;
    }
    const model = movementControlModel(token.actor, token);
    const budget = model?.sceneBudget;
    if (!Number.isFinite(budget) || budget < 0) {
      movementRangeOverlayState.cache = null;
      movementRangeOverlayState.tokenId = null;
      return;
    }
    const blocked = movementRangeBlockingOffsets(token);
    // Vision clipping must always be redrawn. Reachability can be reused only
    // when visible blockers and the movement inputs still match. In particular,
    // a disappearing blocker must never leave a revealing hole in the field.
    if (!model || cache.token !== token || cache.geometry !== movementRangeTokenGeometry(token)
      || cache.budget !== budget || cache.movementType !== model.selectedType
      || cache.blockedOffsets.size !== blocked.size || [...blocked].some(key => !cache.blockedOffsets.has(key))) {
      movementRangeInvalidate({ clearCache: true, clearLayer: false });
      refreshMovementRangeOverlay();
      return;
    }
    movementRangeDraw(token, cache.budget, cache.movementType, cache.reached);
  }

  function movementRangeTokenGeometry(token) {
    const doc = token?.document;
    return [doc?.x, doc?.y, doc?.elevation, doc?.width, doc?.height, doc?.rotation, doc?.level,
      doc?.shape, doc?.depth, canvas?.level?.id, canvas?.grid?.size, canvas?.grid?.sizeX,
      canvas?.grid?.sizeY, canvas?.grid?.distance].join(":");
  }

  function onVisibilityRefresh() {
    movementRangeClearLayer();
    // A full refresh already queued by a movement/wall change supersedes redraw.
    if (movementRangeOverlayState.frame) return;
    if (movementRangeOverlayState.cache) scheduleMovementRangeOverlayRedraw();
    else scheduleMovementRangeOverlayRefresh();
  }

  function scheduleMovementRangeOverlayRedraw() {
    if (!movementRangeOverlayEnabled()) {
      movementRangeClear();
      return;
    }
    if (!movementRangeOverlayState.cache) {
      movementRangeClearLayer();
      return;
    }
    if (movementRangeOverlayState.frame || movementRangeOverlayState.redrawFrame) return;
    movementRangeOverlayState.redrawFrame = requestAnimationFrame(() => {
      movementRangeOverlayState.redrawFrame = 0;
      redrawMovementRangeOverlayFromCache();
    });
  }

  function movementRangeSelectedTokenId() {
    return movementRangeControlledToken()?.document.id ?? null;
  }

  function movementRangeBeginMovement(tokenDocument) {
    if (!movementRangeCurrentDocument(tokenDocument) || !movementRangeVisibleToken(tokenDocument.object)) return null;
    // Unique object identity survives overlapping movement and cannot collide
    // with an old animation after canvas teardown or sequence-map cleanup.
    const marker = {};
    movementRangeOverlayState.movementSequences.set(tokenDocument, marker);
    if (movementRangeControlledToken()?.document === tokenDocument) {
      movementRangeInvalidate({ clearCache: true, clearLayer: true });
    }
    return marker;
  }

  function movementRangeAnimationPromise(tokenDocument) {
    const object = tokenDocument?.object;
    const promise = object?.movementAnimationPromise;
    return promise && typeof promise.then === "function" ? promise : null;
  }

  function movementRangeQueueAfterMovement(tokenDocument) {
    // Every accepted movement supersedes the earlier completion for this
    // document, including overlapping native moveToken events.
    const marker = movementRangeBeginMovement(tokenDocument);
    if (!marker) return;
    void (async () => {
      await Promise.resolve();
      if (movementRangeOverlayState.movementSequences.get(tokenDocument) !== marker) return;
      const animation = movementRangeAnimationPromise(tokenDocument);
      if (animation) {
        try { await animation; }
        catch (_error) {}
      }
      // A superseded or torn-down animation must not enqueue another frame.
      if (movementRangeOverlayState.movementSequences.get(tokenDocument) !== marker) return;
      if (!movementRangeCurrentDocument(tokenDocument)) {
        movementRangeOverlayState.movementSequences.delete(tokenDocument);
        return;
      }
      await new Promise(resolve => requestAnimationFrame(resolve));
      if (movementRangeOverlayState.movementSequences.get(tokenDocument) !== marker) return;
      movementRangeOverlayState.movementSequences.delete(tokenDocument);
      if (movementRangeCurrentDocument(tokenDocument)) scheduleMovementRangeOverlayRefresh();
    })();
  }

  function onTokenDeleted(tokenDocument) {
    if (tokenDocument?.parent !== canvas?.scene) return;
    movementRangeOverlayState.movementSequences.delete(tokenDocument);
    movementRangeInvalidate({ clearCache: true, clearLayer: true });
    scheduleMovementRangeOverlayRefresh();
  }

  function movementRangeSamePlane(source, other) {
    const a = source?.document ?? source;
    const b = other?.document ?? other;
    if (!a || !b) return false;
    const levelA = String(a.level ?? "").trim();
    const levelB = String(b.level ?? "").trim();
    if (levelA && levelB && levelA !== levelB) return false;
    // A Level can contain several elevations (for example a flying Token).
    // Same Level alone does not establish that the Tokens share a plane.
    const elevationA = Number(a.elevation ?? 0);
    const elevationB = Number(b.elevation ?? 0);
    if (Number.isFinite(elevationA) && Number.isFinite(elevationB)) {
      const tolerance = Math.max(0.01, Number(canvas?.grid?.distance ?? canvas?.scene?.grid?.distance ?? 5) * 0.2);
      return Math.abs(elevationA - elevationB) <= tolerance;
    }
    return true;
  }

  function movementRangeBlockingOffsets(token) {
    const blocked = new Set();
    for (const other of canvas?.tokens?.placeables ?? []) {
      if (other === token || !movementRangeVisibleToken(other)) continue;
      if (!movementRangeSamePlane(token, other)) continue;
      // For players, unseen Tokens must not affect the visible reachable-area
      // silhouette. A hidden/invisible blocker would otherwise reveal its exact
      // occupied cells as a hole in the overlay. Token#isVisible applies the
      // current user's Foundry vision/detection semantics.
      let offsets = [];
      try { offsets = other.document?.getOccupiedGridSpaceOffsets?.() ?? []; }
      catch (_error) { offsets = []; }
      for (const offset of offsets) blocked.add(movementRangeOffsetKey(offset));
    }
    return blocked;
  }

  function movementRangeCandidatePosition(tokenDocument, offset, anchorDelta) {
    const topLeft = canvas.grid.getTopLeftPoint(offset);
    return {
      x: Number(topLeft?.x ?? 0) + anchorDelta.x,
      y: Number(topLeft?.y ?? 0) + anchorDelta.y,
      elevation: Number(tokenDocument?.elevation ?? 0)
    };
  }

  function movementRangeCandidateOffsets(tokenDocument, position) {
    try { return tokenDocument?.getOccupiedGridSpaceOffsets?.(position) ?? []; }
    catch (_error) { return []; }
  }

  function movementRangePositionBlocked(tokenDocument, position, blockedOffsets) {
    const occupied = movementRangeCandidateOffsets(tokenDocument, position);
    if (!occupied.length) return true;
    return occupied.some(offset => blockedOffsets.has(movementRangeOffsetKey(offset)));
  }

  function movementRangeSceneContains(offset) {
    try {
      const center = canvas.grid.getCenterPoint(offset);
      const bounds = canvas?.dimensions?.sceneRect ?? canvas?.dimensions?.rect;
      if (!bounds?.contains) return true;
      return bounds.contains(center.x, center.y);
    } catch (_error) {
      return true;
    }
  }

  function movementRangeWallCollision(token, fromPosition, toPosition, movementType) {
    const config = CONFIG.Token?.movement?.actions?.[movementType];
    const wallType = config?.walls === undefined ? "move" : config.walls;
    if (wallType === null) return false;
    try {
      const document = token?.document;
      const origin = document?.getMovementOrigin?.(fromPosition) ?? token?.center ?? fromPosition;
      const destination = document?.getMovementOrigin?.(toPosition) ?? toPosition;
      return Boolean(token?.checkCollision?.(destination, { origin, type: wallType, mode: "any" }));
    } catch (_error) {
      return false;
    }
  }

  function movementRangeDiagonalCutsBlockedCorner(tokenDocument, currentOffset, nextOffset, anchorDelta, blockedOffsets) {
    if (!canvas?.grid?.isSquare) return false;
    const di = Number(nextOffset.i) - Number(currentOffset.i);
    const dj = Number(nextOffset.j) - Number(currentOffset.j);
    if (!di || !dj) return false;
    const orthogonalA = { i: Number(currentOffset.i) + di, j: Number(currentOffset.j) };
    const orthogonalB = { i: Number(currentOffset.i), j: Number(currentOffset.j) + dj };
    const posA = movementRangeCandidatePosition(tokenDocument, orthogonalA, anchorDelta);
    const posB = movementRangeCandidatePosition(tokenDocument, orthogonalB, anchorDelta);
    return movementRangePositionBlocked(tokenDocument, posA, blockedOffsets)
      || movementRangePositionBlocked(tokenDocument, posB, blockedOffsets);
  }

  function movementRangeReachableCells(token, budget, movementType, blockedOffsets = movementRangeBlockingOffsets(token)) {
    const grid = canvas?.grid;
    const tokenDocument = token?.document;
    if (!grid || grid.isGridless || !tokenDocument || !Number.isFinite(budget) || budget < 0) return [];
    const startPosition = {
      x: Number(tokenDocument.x ?? 0),
      y: Number(tokenDocument.y ?? 0),
      elevation: Number(tokenDocument.elevation ?? 0)
    };
    const startOffset = grid.getOffset(startPosition);
    const startTopLeft = grid.getTopLeftPoint(startOffset);
    const anchorDelta = {
      x: startPosition.x - Number(startTopLeft?.x ?? 0),
      y: startPosition.y - Number(startTopLeft?.y ?? 0)
    };
    const stepCost = Math.max(0.01, Number(grid.distance ?? canvas?.scene?.grid?.distance ?? 5) || 5);
    // House rule used by this world: every adjacent grid step costs one grid
    // distance, including diagonals. A breadth-first flood fill is therefore
    // sufficient; no full path construction or repeated Foundry path measurement
    // is needed for every candidate cell.
    const maxSteps = Math.max(0, Math.floor((Number(budget) + 1e-6) / stepCost));
    const startKey = movementRangeOffsetKey(startOffset);
    const visited = new Set([startKey]);
    const queue = [{ offset: startOffset, position: startPosition, steps: 0, cost: 0 }];
    const reached = [];
    let cursor = 0;
    const maxExplored = 3000;
    while (cursor < queue.length && reached.length < maxExplored) {
      const current = queue[cursor++];
      reached.push(current);
      if (current.steps >= maxSteps) continue;
      const adjacent = grid.getAdjacentOffsets(current.offset) ?? [];
      for (const nextOffset of adjacent) {
        const key = movementRangeOffsetKey(nextOffset);
        if (visited.has(key)) continue;
        if (!movementRangeSceneContains(nextOffset)) continue;
        if (movementRangeDiagonalCutsBlockedCorner(tokenDocument, current.offset, nextOffset, anchorDelta, blockedOffsets)) continue;
        const nextPosition = movementRangeCandidatePosition(tokenDocument, nextOffset, anchorDelta);
        if (movementRangePositionBlocked(tokenDocument, nextPosition, blockedOffsets)) continue;
        if (movementRangeWallCollision(token, current.position, nextPosition, movementType)) continue;
        const steps = current.steps + 1;
        if (steps > maxSteps) continue;
        visited.add(key);
        queue.push({
          offset: nextOffset,
          position: nextPosition,
          steps,
          cost: steps * stepCost
        });
      }
    }
    return reached;
  }

  function movementRangeCellVertices(offset) {
    try {
      const vertices = canvas?.grid?.getVertices?.(offset) ?? [];
      if (Array.isArray(vertices) && vertices.length >= 3) {
        return vertices.map(point => ({ x: Number(point?.x) || 0, y: Number(point?.y) || 0 }));
      }
    } catch (_error) {}
    try {
      const topLeft = canvas.grid.getTopLeftPoint(offset);
      const width = Number(canvas.grid.sizeX ?? canvas.grid.size ?? 0);
      const height = Number(canvas.grid.sizeY ?? canvas.grid.size ?? 0);
      if (width > 0 && height > 0) {
        const x = Number(topLeft?.x) || 0;
        const y = Number(topLeft?.y) || 0;
        return [
          { x, y },
          { x: x + width, y },
          { x: x + width, y: y + height },
          { x, y: y + height }
        ];
      }
    } catch (_error) {}
    return [];
  }

  function movementRangeCellCurrentlyVisible(offset, elevation = 0) {
    const visibility = canvas?.visibility;
    if (!visibility?.tokenVision) return true;
    if (typeof visibility.testVisibility !== "function") return Boolean(game.user?.isGM);
    const vertices = movementRangeCellVertices(offset);
    let center;
    try { center = canvas.grid.getCenterPoint(offset); }
    catch (_error) { center = null; }
    if (!center || !vertices.length) return false;

    // Stay slightly inside the cell boundary so a wall exactly on a grid edge does
    // not reject the otherwise visible cell. Requiring every sample to be visible
    // prevents the movement overlay from leaking into current fog/closed LOS.
    const cx = Number(center.x) || 0;
    const cy = Number(center.y) || 0;
    const samples = [{ x: cx, y: cy, elevation: Number(elevation) || 0 }];
    for (const vertex of vertices) {
      samples.push({
        x: cx + (Number(vertex.x) - cx) * 0.78,
        y: cy + (Number(vertex.y) - cy) * 0.78,
        elevation: Number(elevation) || 0
      });
    }
    return samples.every(point => {
      try { return Boolean(visibility.testVisibility(point, { tolerance: 0, object: null })); }
      catch (_error) { return false; }
    });
  }

  function movementRangeBoundaryEdges(cells) {
    const edges = new Map();
    const pointKey = point => `${Math.round(Number(point.x) * 1000)}:${Math.round(Number(point.y) * 1000)}`;
    for (const { offset } of cells.values()) {
      const vertices = movementRangeCellVertices(offset);
      if (vertices.length < 3) continue;
      for (let index = 0; index < vertices.length; index += 1) {
        const a = vertices[index];
        const b = vertices[(index + 1) % vertices.length];
        const aKey = pointKey(a);
        const bKey = pointKey(b);
        const edgeKey = aKey < bKey ? `${aKey}|${bKey}` : `${bKey}|${aKey}`;
        if (edges.has(edgeKey)) edges.delete(edgeKey);
        else edges.set(edgeKey, { a, b });
      }
    }
    return [...edges.values()];
  }

  function movementRangePointKey(point) {
    return `${Math.round(Number(point?.x) * 1000)}:${Math.round(Number(point?.y) * 1000)}`;
  }

  function movementRangeSquareBoundaryLoops(cells) {
    if (!canvas?.grid?.isSquare || !cells?.size) return [];
    const occupied = new Set(cells.keys());
    const edges = [];
    const addEdge = (cellKey, neighborKey, a, b) => {
      if (occupied.has(neighborKey)) return;
      edges.push({ cellKey, a, b, startKey: movementRangePointKey(a), endKey: movementRangePointKey(b) });
    };
    for (const [cellKey, { offset }] of cells.entries()) {
      const i = Number(offset?.i);
      const j = Number(offset?.j);
      if (!Number.isFinite(i) || !Number.isFinite(j)) continue;
      const topLeft = canvas.grid.getTopLeftPoint(offset);
      const x = Number(topLeft?.x) || 0;
      const y = Number(topLeft?.y) || 0;
      const width = Number(canvas.grid.sizeX ?? canvas.grid.size ?? 0);
      const height = Number(canvas.grid.sizeY ?? canvas.grid.size ?? 0);
      if (!(width > 0) || !(height > 0)) continue;
      const tl = { x, y };
      const tr = { x: x + width, y };
      const br = { x: x + width, y: y + height };
      const bl = { x, y: y + height };
      addEdge(cellKey, movementRangeOffsetKey({ i: i - 1, j }), tl, tr);
      addEdge(cellKey, movementRangeOffsetKey({ i, j: j + 1 }), tr, br);
      addEdge(cellKey, movementRangeOffsetKey({ i: i + 1, j }), br, bl);
      addEdge(cellKey, movementRangeOffsetKey({ i, j: j - 1 }), bl, tl);
    }
    if (!edges.length) return [];

    const outgoing = new Map();
    for (let index = 0; index < edges.length; index += 1) {
      const list = outgoing.get(edges[index].startKey) ?? [];
      list.push(index);
      outgoing.set(edges[index].startKey, list);
    }
    const used = new Set();
    const loops = [];
    const turnDelta = (edgeA, edgeB) => {
      const a = Math.atan2(edgeA.b.y - edgeA.a.y, edgeA.b.x - edgeA.a.x);
      const b = Math.atan2(edgeB.b.y - edgeB.a.y, edgeB.b.x - edgeB.a.x);
      return (b - a + Math.PI * 2) % (Math.PI * 2);
    };
    for (let startIndex = 0; startIndex < edges.length; startIndex += 1) {
      if (used.has(startIndex)) continue;
      const first = edges[startIndex];
      const points = [first.a];
      let currentIndex = startIndex;
      let guard = 0;
      while (guard++ < edges.length + 8) {
        if (used.has(currentIndex)) break;
        const current = edges[currentIndex];
        used.add(currentIndex);
        points.push(current.b);
        if (current.endKey === first.startKey) break;
        const candidates = (outgoing.get(current.endKey) ?? []).filter(index => !used.has(index));
        if (!candidates.length) break;
        let nextIndex = candidates.find(index => edges[index].cellKey === current.cellKey);
        if (nextIndex === undefined) {
          nextIndex = candidates.slice().sort((a, b) => turnDelta(current, edges[a]) - turnDelta(current, edges[b]))[0];
        }
        currentIndex = nextIndex;
      }
      if (points.length >= 4 && movementRangePointKey(points[0]) === movementRangePointKey(points.at(-1))) {
        points.pop();
        loops.push(points);
      }
    }
    return loops;
  }

  function movementRangePolygonArea(points) {
    let sum = 0;
    for (let index = 0; index < points.length; index += 1) {
      const a = points[index];
      const b = points[(index + 1) % points.length];
      sum += (Number(a.x) || 0) * (Number(b.y) || 0) - (Number(b.x) || 0) * (Number(a.y) || 0);
    }
    return sum / 2;
  }

  function movementRangePointInPolygon(point, polygon) {
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const xi = polygon[i].x, yi = polygon[i].y;
      const xj = polygon[j].x, yj = polygon[j].y;
      const intersects = ((yi > point.y) !== (yj > point.y))
        && (point.x < ((xj - xi) * (point.y - yi)) / ((yj - yi) || Number.EPSILON) + xi);
      if (intersects) inside = !inside;
    }
    return inside;
  }

  function movementRangeDrawRoundedLoop(graphics, points, radius) {
    if (!graphics || !Array.isArray(points) || points.length < 3) return;
    const r = Math.max(0, Number(radius) || 0);
    if (r <= 0.01 || typeof graphics.quadraticCurveTo !== "function") {
      graphics.drawPolygon?.(points);
      return;
    }
    const corners = points.map((point, index) => {
      const previous = points[(index - 1 + points.length) % points.length];
      const next = points[(index + 1) % points.length];
      const prevDx = previous.x - point.x;
      const prevDy = previous.y - point.y;
      const nextDx = next.x - point.x;
      const nextDy = next.y - point.y;
      const prevLength = Math.hypot(prevDx, prevDy);
      const nextLength = Math.hypot(nextDx, nextDy);
      const localRadius = Math.min(r, prevLength * 0.49, nextLength * 0.49);
      const start = prevLength > 0
        ? { x: point.x + (prevDx / prevLength) * localRadius, y: point.y + (prevDy / prevLength) * localRadius }
        : { ...point };
      const end = nextLength > 0
        ? { x: point.x + (nextDx / nextLength) * localRadius, y: point.y + (nextDy / nextLength) * localRadius }
        : { ...point };
      return { point, start, end };
    });
    graphics.moveTo?.(corners[0].end.x, corners[0].end.y);
    for (let index = 1; index < corners.length; index += 1) {
      const corner = corners[index];
      graphics.lineTo?.(corner.start.x, corner.start.y);
      graphics.quadraticCurveTo?.(corner.point.x, corner.point.y, corner.end.x, corner.end.y);
    }
    const first = corners[0];
    graphics.lineTo?.(first.start.x, first.start.y);
    graphics.quadraticCurveTo?.(first.point.x, first.point.y, first.end.x, first.end.y);
    graphics.closePath?.();
  }

  function movementRangeDrawRoundedSquareField(layer, cells, style) {
    const loops = movementRangeSquareBoundaryLoops(cells);
    if (!loops.length) return false;
    const radius = Math.min(Number(canvas.grid.sizeX ?? canvas.grid.size ?? 0), Number(canvas.grid.sizeY ?? canvas.grid.size ?? 0))
      * (style.cornerSmoothing / 100);
    const outers = [];
    const holes = [];
    for (const points of loops) {
      const area = movementRangePolygonArea(points);
      (area >= 0 ? outers : holes).push(points);
    }
    // Defensive fallback if a grid implementation happens to return the reverse winding.
    if (!outers.length && holes.length) {
      while (holes.length) outers.push(holes.pop().reverse());
    }
    for (const outer of outers) {
      layer.beginFill?.(style.fillColor, style.fillAlpha);
      movementRangeDrawRoundedLoop(layer, outer, radius);
      const containedHoles = holes.filter(hole => hole.length && movementRangePointInPolygon(hole[0], outer));
      if (containedHoles.length) {
        layer.beginHole?.();
        for (const hole of containedHoles) movementRangeDrawRoundedLoop(layer, hole, radius);
        layer.endHole?.();
      }
      layer.endFill?.();
    }
    const borderWidth = Math.max(1.5, 2.5 * Number(canvas?.dimensions?.uiScale ?? 1));
    layer.lineStyle?.({
      width: borderWidth,
      color: style.borderColor,
      alpha: style.borderAlpha,
      alignment: 0.5,
      cap: PIXI.LINE_CAP.ROUND,
      join: PIXI.LINE_JOIN.ROUND
    });
    for (const loop of loops) movementRangeDrawRoundedLoop(layer, loop, radius);
    return true;
  }

  function movementRangeDraw(token, budget, movementType, reached) {
    const layer = movementRangeEnsureLayer();
    if (!layer) return;
    layer.clear?.();
    const tokenDocument = token?.document;
    const elevation = Number(tokenDocument?.elevation ?? 0);
    const cells = new Map();
    for (const node of reached) {
      for (const offset of movementRangeCandidateOffsets(tokenDocument, node.position)) {
        const key = movementRangeOffsetKey(offset);
        if (!cells.has(key)) cells.set(key, { offset });
      }
    }

    // The overlay follows the current user's live field of view, not explored fog.
    // That keeps both the fill and its contour out of unrevealed or presently
    // occluded spaces, including for a GM who is currently viewing through a Token.
    for (const [key, cell] of [...cells.entries()]) {
      if (!movementRangeCellCurrentlyVisible(cell.offset, elevation)) cells.delete(key);
    }
    if (!cells.size) return;

    const style = movementRangeStyleSettings();

    // Square grids can be rendered as a true rounded union: the fill and the
    // outside contour share the same smoothed geometry instead of exposing the
    // original cell corners beneath a rounded stroke.
    if (movementRangeDrawRoundedSquareField(layer, cells, style)) return;

    // Hex/custom grids keep their exact cell geometry, but still use the same
    // configurable fill/border appearance and have no internal grid strokes.
    layer.beginFill?.(style.fillColor, style.fillAlpha);
    for (const { offset } of cells.values()) {
      const vertices = movementRangeCellVertices(offset);
      if (vertices.length >= 3) layer.drawPolygon?.(vertices);
    }
    layer.endFill?.();

    const borderWidth = Math.max(1.5, 2.5 * Number(canvas?.dimensions?.uiScale ?? 1));
    layer.lineStyle?.({
      width: borderWidth,
      color: style.borderColor,
      alpha: style.borderAlpha,
      alignment: 0.5,
      cap: PIXI.LINE_CAP.ROUND,
      join: PIXI.LINE_JOIN.ROUND
    });
    for (const edge of movementRangeBoundaryEdges(cells)) {
      layer.moveTo?.(edge.a.x, edge.a.y);
      layer.lineTo?.(edge.b.x, edge.b.y);
    }
  }

  function refreshMovementRangeOverlay(generation = movementRangeOverlayState.generation) {
    const gridLayer = canvas?.interface?.grid;
    if (!gridLayer) return;
    gridLayer.clearHighlightLayer?.(MOVEMENT_RANGE_HIGHLIGHT_ID);
    if (!movementRangeOverlayEnabled() || !canvas?.ready || canvas?.grid?.isGridless) return;
    movementRangeOverlayState.cache = null;
    movementRangeOverlayState.tokenId = null;
    const token = movementRangeControlledToken();
    if (!token || movementRangePending(token)) return;
    const model = movementControlModel(token.actor, token);
    if (!model) return;
    const budget = model.sceneBudget;
    if (!Number.isFinite(budget) || budget < 0) return;
    const blockedOffsets = movementRangeBlockingOffsets(token);
    const reached = movementRangeReachableCells(token, budget, model.selectedType, blockedOffsets);
    if (generation !== movementRangeOverlayState.generation) return;
    const tokenId = String(token.id ?? token.document?.id ?? "");
    movementRangeOverlayState.tokenId = tokenId;
    movementRangeOverlayState.cache = {
      tokenId,
      token,
      scene: canvas.scene,
      level: canvas.level,
      geometry: movementRangeTokenGeometry(token),
      blockedOffsets,
      budget,
      movementType: model.selectedType,
      reached
    };
    movementRangeDraw(token, budget, model.selectedType, reached);
  }

  function hasCache() {
    return Boolean(movementRangeOverlayState.cache);
  }

  function registerSettings() {
    game.settings.register(MODULE_ID, "movementRangeOverlay", {
      name: "DIOHUD.Settings.MovementRangeOverlay.Name",
      hint: "DIOHUD.Settings.MovementRangeOverlay.Hint",
      scope: "world",
      config: false,
      type: Boolean,
      default: true,
      onChange: () => scheduleMovementRangeOverlayRefresh()
    });
    for (const [key, name, hint, type, range, fallback] of [
      ["movementRangeBorderColor", "DIOHUD.Settings.MovementRangeOverlay.BorderColor", null, String, null, MOVEMENT_RANGE_DEFAULT_BORDER_COLOR],
      ["movementRangeFillColor", "DIOHUD.Settings.MovementRangeOverlay.FillColor", null, String, null, MOVEMENT_RANGE_DEFAULT_FILL_COLOR],
      ["movementRangeBorderOpacity", "DIOHUD.Settings.MovementRangeOverlay.BorderOpacity", null, Number, { min: 0, max: 100, step: 1 }, MOVEMENT_RANGE_DEFAULT_BORDER_OPACITY],
      ["movementRangeFillOpacity", "DIOHUD.Settings.MovementRangeOverlay.FillOpacity", null, Number, { min: 0, max: 100, step: 1 }, MOVEMENT_RANGE_DEFAULT_FILL_OPACITY],
      ["movementRangeCornerSmoothing", "DIOHUD.Settings.MovementRangeOverlay.CornerSmoothing", "DIOHUD.Settings.MovementRangeOverlay.CornerSmoothingHint", Number, { min: 0, max: 50, step: 1 }, MOVEMENT_RANGE_DEFAULT_CORNER_SMOOTHING]
    ]) {
      game.settings.register(MODULE_ID, key, {
        name,
        ...(hint ? { hint } : {}),
        scope: "world",
        config: false,
        type,
        ...(range ? { range } : {}),
        default: fallback,
        onChange: () => scheduleMovementRangeOverlayRedraw()
      });
    }
  }

  return Object.freeze({
    registerSettings,
    styleSettings: movementRangeStyleSettings,
    invalidate: movementRangeInvalidate,
    clear: movementRangeClear,
    scheduleRefresh: scheduleMovementRangeOverlayRefresh,
    scheduleRedraw: scheduleMovementRangeOverlayRedraw,
    onVisibilityRefresh,
    onTokenDeleted,
    selectedTokenId: movementRangeSelectedTokenId,
    beginMovement: movementRangeBeginMovement,
    queueAfterMovement: movementRangeQueueAfterMovement,
    hasCache
  });
}
