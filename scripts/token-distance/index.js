// Token-distance subsystem: target range, placement reach, ruler/drag/hover distance labels.

export function createTokenDistanceSubsystem(deps) {
  const {
    MODULE_ID, SPELL_PLACEMENT_RANGE_DEFAULT_COLOR, SPELL_PLACEMENT_RANGE_HIGHLIGHT_ID,
    TARGET_DISTANCE_INDICATOR_DEFAULT_COLOR, TARGET_RANGE_HIGHLIGHT_COLOR, clampNumber, clone, createOutlineFilter,
    hudTargetConfirmationActivity, hudTargetConfirmationState, hudTargetRangeSourceToken,
    hudTargetTokenId, layoutSettings, normalizeHexColor, uiState
  } = deps;
  const customAltTokenHudCreateOutlineFilter = createOutlineFilter;

  // Canvas-to-client projection is a local presentation primitive. Token distance
  // must not depend on the info-card subsystem merely to place a screen-space label.
  function customAltTokenHudCanvasClientPoint(point) {
    const view = canvas?.app?.canvas ?? canvas?.app?.view;
    const rect = view?.getBoundingClientRect?.();
    if (!rect || !point) return null;
    let global = null;
    try {
      global = canvas.stage?.toGlobal?.(new PIXI.Point(Number(point.x) || 0, Number(point.y) || 0));
    } catch (_error) {}
    if (!global) return null;
    const screen = canvas?.app?.renderer?.screen;
    const width = Number(screen?.width) || Number(view?.clientWidth) || rect.width || 1;
    const height = Number(screen?.height) || Number(view?.clientHeight) || rect.height || 1;
    return {
      x: rect.left + (Number(global.x) * rect.width / width),
      y: rect.top + (Number(global.y) * rect.height / height)
    };
  }

  const hudSpellPlacementRangeState = { sessionId: null, activity: null, tokenId: null, blocked: false };
  const hudTargetDistanceIndicatorState = { root: null, frame: 0, hoverTokenId: null, altActive: false, pointerDynamic: false, labels: new Map() };
  const rangeHighlights = new Map();
  let rangeRefreshFrame = 0;
  let indicatorDistances = new WeakMap();
  let distanceCanvasSuspended = false;
  let distanceGeneration = 0;
  let rangeGeneration = 0;

  // Presentation-only cache. Public range validation always measures afresh.
  // Measurement-affecting document/settings/vision hooks invalidate this cache.
  function indicatorGeometry(token) {
    const doc = token?.document;
    return [doc?.x, doc?.y, doc?.elevation, doc?.width, doc?.height, doc?.rotation, doc?.level, doc?.shape, doc?.depth,
      token?.w, token?.h, token?.center?.x, token?.center?.y].join(":");
  }

  function cachedIndicatorDistance(context, token) {
    const source = context.sourceToken ?? null;
    const point = context.sourcePoint ?? context.sourceCenter;
    const key = [context.sourcePoint ? "point" : "token", indicatorGeometry(context.sourceToken), indicatorGeometry(token),
      point?.x, point?.y, point?.elevation].join("|");
    const previous = indicatorDistances.get(token);
    if (previous?.source === source && previous.key === key) return previous.distance;
    const distance = hudDistanceForIndicatorContext(context, token);
    indicatorDistances.set(token, { source, key, distance });
    return distance;
  }

  function onMeasurementChanged() {
    indicatorDistances = new WeakMap();
    if (hudTargetConfirmationState.app) scheduleHudTargetRangeHighlightRefresh();
    scheduleHudTargetDistanceIndicatorRefresh();
  }

  function hudTargetRangeSceneUnits(value, units) {
    const amount = Number(value);
    if (!Number.isFinite(amount) || amount < 0) return null;
    const fromKey = String(units ?? "").trim();
    const sceneKey = String(canvas?.scene?.grid?.units ?? "").trim();
    if (!fromKey || !sceneKey || fromKey === sceneKey) return amount;
    const movementUnits = CONFIG?.DND5E?.movementUnits ?? {};
    const from = Number(movementUnits[fromKey]?.conversion);
    const to = Number(movementUnits[sceneKey]?.conversion);
    if (!Number.isFinite(from) || from <= 0 || !Number.isFinite(to) || to <= 0) return null;
    return amount * (from / to);
  }

  function hudTargetRangeLimit(activity = hudTargetConfirmationActivity()) {
    const range = activity?.range ?? activity?.item?.system?.range ?? null;
    if (!range) return null;
    const units = String(range.units ?? "").trim();
    if (units === "self" || units === "spec") return null;
    if (units === "any") return Infinity;
    if (units === "touch") return hudTargetRangeSceneUnits(5, "ft");

    const values = [range.value, range.long, range.reach]
      .map(value => Number(value))
      .filter(value => Number.isFinite(value) && value >= 0);
    if (!values.length) return null;
    return hudTargetRangeSceneUnits(Math.max(...values), units);
  }

  function hudActivityCreatesAreaPlacement(activity, usageConfig = null) {
    const templateType = String(activity?.target?.template?.type ?? "").trim();
    if (!templateType) return false;
    // DnD5e 5.x resolves this flag after the activity usage/configuration dialog.
    // Only show a placement-range guide when the system is actually going to
    // create the Region/Measured Template, not merely because the activity is
    // capable of defining one.
    return usageConfig?.create?.measuredTemplate === true;
  }

  function hudActivityCreatesTokenPlacement(activity, usageConfig = null) {
    const type = String(activity?.type ?? "");
    return type === "teleport" || (type === "summon" && usageConfig?.create !== false);
  }

  function hudSpellPlacementRangeRadiusPixels(activity) {
    const range = hudTargetRangeLimit(activity);
    if (!Number.isFinite(range) || range <= 0) return null;
    const sceneDistance = Number(canvas?.dimensions?.distance ?? canvas?.scene?.grid?.distance);
    const gridSize = Number(canvas?.dimensions?.size ?? canvas?.grid?.size);
    if (!Number.isFinite(sceneDistance) || sceneDistance <= 0 || !Number.isFinite(gridSize) || gridSize <= 0) return null;
    return (range / sceneDistance) * gridSize;
  }

  function clearHudSpellPlacementRange(session = null) {
    if (session && hudSpellPlacementRangeState.sessionId && String(session.id) !== String(hudSpellPlacementRangeState.sessionId)) return false;
    try { canvas?.interface?.grid?.clearHighlightLayer?.(SPELL_PLACEMENT_RANGE_HIGHLIGHT_ID); }
    catch (_error) {}
    hudSpellPlacementRangeState.sessionId = null;
    hudSpellPlacementRangeState.activity = null;
    hudSpellPlacementRangeState.tokenId = null;
    hudSpellPlacementRangeState.blocked = false;
    scheduleHudTargetDistanceIndicatorRefresh();
    return true;
  }

  function ensureHudSpellPlacementRangeLayer() {
    const gridLayer = canvas?.interface?.grid;
    if (!gridLayer) return null;
    let layer = gridLayer.getHighlightLayer?.(SPELL_PLACEMENT_RANGE_HIGHLIGHT_ID) ?? null;
    if (!layer) layer = gridLayer.addHighlightLayer?.(SPELL_PLACEMENT_RANGE_HIGHLIGHT_ID) ?? null;
    return layer;
  }

  function drawHudSpellPlacementRange() {
    const session = uiState.hudUseSession;
    if (!session || !hudSpellPlacementRangeState.sessionId
      || String(session.id) !== String(hudSpellPlacementRangeState.sessionId)
      || !canvas?.ready) {
      clearHudSpellPlacementRange();
      return false;
    }
    const activity = hudSpellPlacementRangeState.activity;
    const sourceToken = hudTargetRangeSourceToken(activity);
    const radius = hudSpellPlacementRangeRadiusPixels(activity);
    if (!isHudDistanceVisibleToken(sourceToken) || !sourceToken?.center || !Number.isFinite(radius) || radius <= 0) {
      clearHudSpellPlacementRange(session);
      return false;
    }
    const layer = ensureHudSpellPlacementRangeLayer();
    if (!layer) return false;
    layer.clear?.();
    const uiScale = Number(canvas?.dimensions?.uiScale ?? 1) || 1;
    const settings = layoutSettings();
    const areaHex = normalizeHexColor(settings.reachabilityAreaColor, SPELL_PLACEMENT_RANGE_DEFAULT_COLOR);
    const areaColor = hudSpellPlacementRangeState.blocked ? 0xf17368 : Number.parseInt(areaHex.slice(1), 16);
    layer.beginFill?.(areaColor, 0.16);
    layer.lineStyle?.({
      width: Math.max(2, 2.5 * uiScale),
      color: areaColor,
      alpha: 0.82,
      alignment: 0.5
    });
    layer.drawCircle?.(Number(sourceToken.center.x), Number(sourceToken.center.y), radius);
    layer.endFill?.();
    hudSpellPlacementRangeState.tokenId = String(sourceToken.id ?? sourceToken.document?.id ?? "") || null;
    scheduleHudTargetDistanceIndicatorRefresh();
    return true;
  }

  function beginHudSpellPlacementRange(activity, usageConfig) {
    const session = uiState.hudUseSession;
    if (!session || (!hudActivityCreatesAreaPlacement(activity, usageConfig)
      && !hudActivityCreatesTokenPlacement(activity, usageConfig))) {
      clearHudSpellPlacementRange(session);
      return false;
    }
    hudSpellPlacementRangeState.sessionId = session.id;
    hudSpellPlacementRangeState.activity = activity;
    hudSpellPlacementRangeState.tokenId = null;
    hudSpellPlacementRangeState.blocked = false;
    return drawHudSpellPlacementRange();
  }

  function setHudSpellPlacementBlocked(blocked) {
    if (!hudSpellPlacementRangeState.sessionId) return;
    const next = Boolean(blocked);
    if (hudSpellPlacementRangeState.blocked === next) return;
    hudSpellPlacementRangeState.blocked = next;
    drawHudSpellPlacementRange();
  }

  function hudSpellPlacementPointAllowed(point, activity = hudSpellPlacementRangeState.activity) {
    const session = uiState.hudUseSession;
    if (!session || String(session.id) !== String(hudSpellPlacementRangeState.sessionId)) return null;
    const current = hudSpellPlacementRangeState.activity;
    if (!current || (activity !== current && (!activity?.uuid || String(activity.uuid) !== String(current?.uuid ?? "")))) return null;
    const radius = hudSpellPlacementRangeRadiusPixels(current);
    const source = hudTargetRangeSourceToken(current);
    const center = source?.center;
    const x = Number(point?.x);
    const y = Number(point?.y);
    if (!isHudDistanceVisibleToken(source) || !Number.isFinite(radius) || !center || !Number.isFinite(x) || !Number.isFinite(y)) return null;
    const sceneDistance = Number(canvas?.dimensions?.distance ?? canvas?.scene?.grid?.distance);
    const gridSize = Number(canvas?.dimensions?.size ?? canvas?.grid?.size);
    const sourceElevation = Number(source?.document?.elevation ?? 0);
    const elevation = Number(point?.elevation ?? sourceElevation);
    const z = Number.isFinite(sceneDistance) && sceneDistance > 0 && Number.isFinite(gridSize) && gridSize > 0
      ? (elevation - sourceElevation) * gridSize / sceneDistance : 0;
    return Math.hypot(x - Number(center.x), y - Number(center.y), z) <= radius + 1e-6;
  }

  function committedTokenPosition(token) {
    const doc = token?.document ?? token;
    const source = doc?._source ?? {};
    const value = (key, fallback) => Number.isFinite(Number(source[key])) ? Number(source[key])
      : Number.isFinite(Number(doc?.[key])) ? Number(doc[key]) : fallback;
    const size = Number(canvas?.dimensions?.size) || 100;
    const width = value("width", (Number(token?.w) || size) / size) * size;
    const height = value("height", (Number(token?.h) || size) / size) * size;
    const x = value("x", 0), y = value("y", 0);
    return { x, y, width, height, elevation: value("elevation", 0), center: { x: x + width / 2, y: y + height / 2 } };
  }

  function hudTargetTokenCenterRect(token, centerOverride = null) {
    const overridden = centerOverride && Number.isFinite(Number(centerOverride.x)) && Number.isFinite(Number(centerOverride.y));
    const position = committedTokenPosition(token);
    const center = overridden ? { x: Number(centerOverride.x), y: Number(centerOverride.y) } : position.center;
    const gridSize = Number(canvas?.dimensions?.size) || 0;
    const { width, height } = position;
    if (!canvas?.grid?.isSquare || gridSize <= 0 || width <= 0 || height <= 0) {
      return { minX: center.x, maxX: center.x, minY: center.y, maxY: center.y };
    }
    const left = center.x - width / 2, top = center.y - height / 2;
    const insetX = Math.min(gridSize, width) / 2, insetY = Math.min(gridSize, height) / 2;
    return { minX: left + insetX, maxX: left + width - insetX,
      minY: top + insetY, maxY: top + height - insetY };
  }

  function closestHudTargetRangePoints(sourceToken, targetToken, sourceCenter = null) {
    const a = hudTargetTokenCenterRect(sourceToken, sourceCenter);
    const b = hudTargetTokenCenterRect(targetToken);
    const axis = (aMin, aMax, bMin, bMax) => {
      if (aMax < bMin) return [aMax, bMin];
      if (bMax < aMin) return [aMin, bMax];
      const shared = (Math.max(aMin, bMin) + Math.min(aMax, bMax)) / 2;
      return [shared, shared];
    };
    const [ax, bx] = axis(a.minX, a.maxX, b.minX, b.maxX);
    const [ay, by] = axis(a.minY, a.maxY, b.minY, b.maxY);
    return [{ x: ax, y: ay }, { x: bx, y: by }];
  }

  function closestHudPointToTokenRangePoints(sourcePoint, targetToken) {
    const rect = hudTargetTokenCenterRect(targetToken);
    const x = Number(sourcePoint?.x);
    const y = Number(sourcePoint?.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
    return [
      { x, y },
      { x: clamp(x, rect.minX, rect.maxX), y: clamp(y, rect.minY, rect.maxY) }
    ];
  }

  function hudTargetTokenElevation(token) {
    return committedTokenPosition(token).elevation;
  }

  function hudTargetElevationDelta(sourceToken, targetToken, sourceCenter = null) {
    if (!sourceToken || !targetToken) return 0;
    const elevation = typeof sourceCenter?.elevation === "number" && Number.isFinite(sourceCenter.elevation)
      ? sourceCenter.elevation : hudTargetTokenElevation(sourceToken);
    return Math.abs(hudTargetTokenElevation(targetToken) - elevation);
  }

  function hudMidiDistanceIncludesHeight() {
    const midi = globalThis.MidiQOL ?? globalThis.MidiQol ?? globalThis.midiQOL;
    try { return midi?.configSettings?.()?.optionalRules?.distanceIncludesHeight === true; }
    catch { return false; }
  }

  function midiSourceAtCenter(token, center) {
    if (!center) return token;
    const position = committedTokenPosition(token);
    const data = { ...(token.document?._source ?? {}),
      x: Number(center.x) - position.width / 2, y: Number(center.y) - position.height / 2,
      elevation: typeof center.elevation === "number" && Number.isFinite(center.elevation) ? center.elevation : position.elevation };
    // Preserve Token identity for Midi.getPlaceable while exposing a transient
    // origin. Bind other methods/accessors to their real objects (private fields).
    const document = new Proxy(token.document, { get(target, key) {
      if (key === "_source") return data;
      if (key === "x" || key === "y" || key === "elevation") return data[key];
      const value = Reflect.get(target, key, target);
      return typeof value === "function" ? value.bind(target) : value;
    } });
    return new Proxy(token, { get(target, key) {
      if (key === "document") return document;
      const value = Reflect.get(target, key, target);
      return typeof value === "function" ? value.bind(target) : value;
    } });
  }

  function midiTokenDistance(sourceToken, targetToken, options, sourceCenter) {
    const midi = globalThis.MidiQOL ?? globalThis.MidiQol ?? globalThis.midiQOL;
    if (typeof midi?.getDistance !== "function") return null;
    try {
      const result = midi.getDistance(midiSourceAtCenter(sourceToken, sourceCenter), targetToken,
        { wallsBlock: false, includeCover: false, ...options });
      const distance = Number(result?.distance ?? result);
      if (Number.isFinite(distance)) return distance >= 0 ? distance : Infinity;
    } catch (_error) {}
    return null;
  }

  function hudTargetTokenHorizontalDistance(sourceToken, targetToken, { sourceCenter = null } = {}) {
    if (!sourceToken || !targetToken) return Infinity;
    const midi = midiTokenDistance(sourceToken, targetToken, { includeElevation: false }, sourceCenter);
    if (midi != null) return midi;
    try {
      const measured = canvas?.grid?.measurePath?.(closestHudTargetRangePoints(sourceToken, targetToken, sourceCenter));
      const distance = Number(measured?.distance ?? measured?.cost);
      if (Number.isFinite(distance) && distance >= 0) return distance;
    } catch (_error) {}
    return Infinity;
  }

  function hudTargetTokenDistance(sourceToken, targetToken, { sourceCenter = null } = {}) {
    if (!sourceToken || !targetToken) return Infinity;
    // The same Midi API owns measurement mode, diagonals, token size and height
    // for the indicator and validation. Do not add elevation a second time.
    const midi = midiTokenDistance(sourceToken, targetToken, {}, sourceCenter);
    if (midi != null) return midi;
    const horizontal = hudTargetTokenHorizontalDistance(sourceToken, targetToken, { sourceCenter });
    return Number.isFinite(horizontal) ? Math.hypot(horizontal, hudTargetElevationDelta(sourceToken, targetToken, sourceCenter)) : Infinity;
  }

  function hudPointToTokenDistance(sourcePoint, targetToken) {
    if (!sourcePoint || !targetToken) return Infinity;
    try {
      const points = closestHudPointToTokenRangePoints(sourcePoint, targetToken);
      if (!points) return Infinity;
      const measured = canvas?.grid?.measurePath?.(points);
      const distance = Number(measured?.distance ?? measured?.cost);
      if (Number.isFinite(distance) && distance >= 0) return distance;
    } catch (_error) {}
    return Infinity;
  }

  function distanceTokenIsCurrent(token) {
    const doc = token?.document;
    return Boolean(canvas?.ready && doc?.id && doc.parent === canvas.scene && !token.destroyed
      && canvas.scene?.tokens?.get?.(doc.id) === doc && doc.object === token);
  }

  function isHudTargetRangeCandidate(token, sourceToken) {
    return Boolean(token?.actor && isHudDistanceVisibleToken(token, sourceToken));
  }

  function isHudDistanceVisibleToken(token, sourceToken = null) {
    if (!distanceTokenIsCurrent(token) || token === sourceToken || token.renderable === false) return false;
    if (game.user?.isGM) return token.visible !== false;
    if (token.document.hidden) return false;
    try { return token.isVisible === true; }
    catch (_error) { return false; }
  }

  function hudTargetDistanceFeet(sceneDistance) {
    const amount = Number(sceneDistance);
    if (!Number.isFinite(amount) || amount < 0) return null;
    const sceneKey = String(canvas?.scene?.grid?.units ?? "ft").trim() || "ft";
    const movementUnits = CONFIG?.DND5E?.movementUnits ?? {};
    const from = Number(movementUnits[sceneKey]?.conversion);
    const to = Number(movementUnits.ft?.conversion ?? 1);
    if (sceneKey === "ft") return amount;
    if (!Number.isFinite(from) || from <= 0 || !Number.isFinite(to) || to <= 0) return null;
    return amount * (from / to);
  }

  function hudTargetDistanceText(sceneDistance) {
    const feet = hudTargetDistanceFeet(sceneDistance);
    if (!Number.isFinite(feet)) return "";
    const rounded = Math.round(feet * 10) / 10;
    const number = Math.abs(rounded - Math.round(rounded)) < 1e-9 ? String(Math.round(rounded)) : rounded.toFixed(1);
    return `${number} ft`;
  }

  function ensureHudTargetDistanceIndicatorRoot() {
    let root = hudTargetDistanceIndicatorState.root;
    if (root?.isConnected) return root;
    hudTargetDistanceIndicatorState.labels.clear();
    root = document.getElementById?.("dio-hud-target-distance-layer") ?? document.createElement?.("div");
    if (!root) return null;
    root.id = "dio-hud-target-distance-layer";
    root.className = "dio-hud-target-distance-layer";
    if (!root.isConnected) document.body?.append?.(root);
    hudTargetDistanceIndicatorState.root = root;
    return root;
  }

  function clearHudTargetDistanceIndicators() {
    distanceGeneration++;
    if (hudTargetDistanceIndicatorState.frame > 0 && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(hudTargetDistanceIndicatorState.frame);
    }
    hudTargetDistanceIndicatorState.frame = 0;
    hudTargetDistanceIndicatorState.root?.remove?.();
    hudTargetDistanceIndicatorState.root = null;
    hudTargetDistanceIndicatorState.labels.clear();
  }

  function hudTargetDistanceIndicatorCanvasPoint(token) {
    const center = token?.center ?? {
      x: Number(token?.document?.x ?? 0) + ((Number(token?.w) || 0) / 2),
      y: Number(token?.document?.y ?? 0) + ((Number(token?.h) || 0) / 2)
    };
    const x = Number(center.x);
    const y = Number(center.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    return customAltTokenHudCanvasClientPoint({ x, y });
  }

  function hudControlledDistanceSourceToken() {
    const controlled = Array.from(canvas?.tokens?.controlled ?? []).filter(token => isHudDistanceVisibleToken(token));
    if (uiState.token && controlled.includes(uiState.token)) return uiState.token;
    return controlled.length === 1 ? controlled[0] : null;
  }

  function hudHoveredDistanceToken() {
    const id = String(hudTargetDistanceIndicatorState.hoverTokenId ?? "");
    const placeables = Array.from(canvas?.tokens?.placeables ?? []);
    return (id ? placeables.find(token => hudTargetTokenId(token) === id) : null)
      ?? placeables.find(token => token?.hover) ?? null;
  }

  function hudDraggedDistanceSourceToken() {
    // Foundry v14 exposes Token#isDragged on the original Token. The
    // previewType="dragging" value belongs to the temporary preview clone, not
    // to the controlled original, so checking previewType on placeables misses
    // normal token drags. Prefer the public isDragged accessor.
    const dragged = Array.from(canvas?.tokens?.placeables ?? []).filter(token => token?.isDragged === true && isHudDistanceVisibleToken(token));
    if (uiState.token && dragged.includes(uiState.token)) return uiState.token;
    return dragged.length === 1 ? dragged[0] : null;
  }

  function hudDraggedDistancePreviewToken(sourceToken) {
    if (!distanceTokenIsCurrent(sourceToken)) return null;
    const sourceId = String(sourceToken.sourceId ?? "");
    if (!sourceId) return null;
    const previews = Array.from(canvas?.tokens?.preview?.children ?? []).filter(token =>
      token?.previewType === "dragging" && !token.destroyed && String(token.sourceId ?? "") === sourceId);
    return previews.length === 1 ? previews[0] : null;
  }

  function hudStandardRulerDistanceContext(settings) {
    if (!settings.rulerDragDistanceIndicatorEnabled) return null;
    const ruler = canvas?.controls?.ruler;
    const destination = ruler?.destination;
    if (!ruler?.active || ruler?.visible === false || !destination) return null;
    const x = Number(destination.x);
    const y = Number(destination.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    return {
      mode: "ruler-drag",
      sourcePoint: { x, y, elevation: Number(destination.elevation ?? 0) || 0 },
      tokens: Array.from(canvas?.tokens?.placeables ?? []).filter(token => isHudDistanceVisibleToken(token))
    };
  }

  function hudTokenDragDistanceContext(settings) {
    if (!settings.tokenDragDistanceIndicatorEnabled) return null;
    const sourceToken = hudDraggedDistanceSourceToken();
    if (!sourceToken) {
      return (canvas?.tokens?.placeables ?? []).some(token => token?.isDragged === true && isHudDistanceVisibleToken(token))
        ? { mode: "suppressed", tokens: [] } : null;
    }
    const previewToken = hudDraggedDistancePreviewToken(sourceToken);
    const center = previewToken?.center;
    if (!center || !Number.isFinite(Number(center.x)) || !Number.isFinite(Number(center.y))) return { mode: "suppressed", tokens: [] };
    return {
      mode: "token-drag",
      sourceToken,
      sourceCenter: { x: Number(center.x), y: Number(center.y),
        elevation: typeof previewToken.document?.elevation === "number" && Number.isFinite(previewToken.document.elevation)
          ? previewToken.document.elevation : hudTargetTokenElevation(sourceToken) },
      tokens: Array.from(canvas?.tokens?.placeables ?? []).filter(token => isHudDistanceVisibleToken(token, sourceToken))
    };
  }

  function hudTokenHoverDistanceContext(settings) {
    if (!settings.tokenHoverDistanceIndicatorEnabled) return null;
    const sourceToken = hudControlledDistanceSourceToken();
    if (!sourceToken) return null;
    const allVisible = Array.from(canvas?.tokens?.placeables ?? []).filter(token => isHudDistanceVisibleToken(token, sourceToken));
    if (hudTargetDistanceIndicatorState.altActive) {
      return { mode: "token-hover-all", sourceToken, tokens: allVisible };
    }
    const hovered = hudHoveredDistanceToken();
    if (!hovered || !isHudDistanceVisibleToken(hovered, sourceToken)) return null;
    return { mode: "token-hover", sourceToken, tokens: [hovered] };
  }

  function hudTargetDistanceIndicatorContext(settings = layoutSettings()) {
    let activity = null;
    if (hudTargetConfirmationState.app) activity = hudTargetConfirmationActivity();
    else if (hudSpellPlacementRangeState.sessionId && uiState.hudUseSession
      && String(uiState.hudUseSession.id) === String(hudSpellPlacementRangeState.sessionId)) {
      activity = hudSpellPlacementRangeState.activity;
    }

    // Target-selection and area-placement workflows take precedence over the
    // ambient ruler/drag/hover modes. The existing target indicator toggle only
    // governs these action workflows; the three ambient modes have their own
    // preset toggles below.
    if (activity) {
      if (!settings.targetDistanceIndicatorEnabled) return { mode: "suppressed", tokens: [] };
      const range = hudTargetRangeLimit(activity);
      if (range === null || Number.isNaN(range) || range < 0) return { mode: "suppressed", tokens: [] };
      const sourceToken = hudTargetRangeSourceToken(activity);
      if (!isHudDistanceVisibleToken(sourceToken)) return { mode: "suppressed", tokens: [] };
      return {
        mode: "activity",
        activity,
        range,
        sourceToken,
        tokens: Array.from(canvas?.tokens?.placeables ?? []).filter(token => isHudTargetRangeCandidate(token, sourceToken))
      };
    }

    return hudStandardRulerDistanceContext(settings)
      ?? hudTokenDragDistanceContext(settings)
      ?? hudTokenHoverDistanceContext(settings);
  }

  function hudDistanceForIndicatorContext(context, token) {
    if (context?.sourcePoint) return hudPointToTokenDistance(context.sourcePoint, token);
    if (context?.sourceToken) return hudTargetTokenDistance(context.sourceToken, token, { sourceCenter: context.sourceCenter ?? null });
    return Infinity;
  }

  function refreshHudTargetDistanceIndicators() {
    hudTargetDistanceIndicatorState.frame = 0;
    if (distanceCanvasSuspended || !canvas?.ready || !canvas?.tokens) {
      clearHudTargetDistanceIndicators();
      return false;
    }
    const settings = layoutSettings();
    const context = hudTargetDistanceIndicatorContext(settings);
    if (!context || context.mode === "suppressed") {
      clearHudTargetDistanceIndicators();
      return false;
    }
    const root = ensureHudTargetDistanceIndicatorRoot();
    if (!root) return false;
    root.style.setProperty("--dio-target-distance-color", normalizeHexColor(settings.targetDistanceIndicatorColor, TARGET_DISTANCE_INDICATOR_DEFAULT_COLOR));
    root.style.setProperty("--dio-target-distance-scale", String(clampNumber(settings.targetDistanceIndicatorSize, 50, 200, 100) / 100));

    const wanted = new Set();
    for (const token of context.tokens ?? []) {
      const distance = cachedIndicatorDistance(context, token);
      if (!Number.isFinite(distance)) continue;
      if (Number.isFinite(context.range) && distance > (context.range + 1e-6)) continue;
      const point = hudTargetDistanceIndicatorCanvasPoint(token);
      const text = hudTargetDistanceText(distance);
      if (!point || !text) continue;
      if (point.x < -80 || point.x > window.innerWidth + 80 || point.y < -80 || point.y > window.innerHeight + 80) continue;
      const id = hudTargetTokenId(token);
      if (!id) continue;
      wanted.add(id);
      let label = hudTargetDistanceIndicatorState.labels.get(id);
      if (!label) {
        label = document.createElement("div");
        label.className = "dio-hud-target-distance-indicator";
        hudTargetDistanceIndicatorState.labels.set(id, label);
        root.append(label);
      }
      if (label.dataset.distanceMode !== context.mode) label.dataset.distanceMode = context.mode;
      const left = `${point.x}px`, top = `${point.y}px`;
      if (label.style.left !== left) label.style.left = left;
      if (label.style.top !== top) label.style.top = top;
      if (label.textContent !== text) label.textContent = text;
    }
    for (const [id, label] of hudTargetDistanceIndicatorState.labels) {
      if (wanted.has(id)) continue;
      label.remove?.();
      hudTargetDistanceIndicatorState.labels.delete(id);
    }
    if (!wanted.size) {
      clearHudTargetDistanceIndicators();
      return false;
    }
    return true;
  }

  function scheduleHudTargetDistanceIndicatorRefresh() {
    if (distanceCanvasSuspended || !canvas?.ready || hudTargetDistanceIndicatorState.frame) return;
    const generation = distanceGeneration;
    const run = () => {
      if (generation === distanceGeneration) refreshHudTargetDistanceIndicators();
    };
    if (typeof requestAnimationFrame === "function") hudTargetDistanceIndicatorState.frame = requestAnimationFrame(run);
    else {
      hudTargetDistanceIndicatorState.frame = -1;
      queueMicrotask(run);
    }
  }

  function onHudDistanceIndicatorHoverToken(token, hovered) {
    if (!distanceTokenIsCurrent(token)) return;
    const id = hudTargetTokenId(token);
    if (hovered && id && isHudDistanceVisibleToken(token)) hudTargetDistanceIndicatorState.hoverTokenId = id;
    else if (id && String(hudTargetDistanceIndicatorState.hoverTokenId ?? "") === id) hudTargetDistanceIndicatorState.hoverTokenId = null;
    scheduleHudTargetDistanceIndicatorRefresh();
  }

  function onHudDistanceIndicatorAltKey(event) {
    if (event.key !== "Alt") return;
    const active = event.type === "keydown";
    if (hudTargetDistanceIndicatorState.altActive === active) return;
    hudTargetDistanceIndicatorState.altActive = active;
    scheduleHudTargetDistanceIndicatorRefresh();
  }

  function onHudDistanceIndicatorWindowBlur() {
    if (!hudTargetDistanceIndicatorState.altActive) return;
    hudTargetDistanceIndicatorState.altActive = false;
    scheduleHudTargetDistanceIndicatorRefresh();
  }

  function onHudDistanceIndicatorPointerActivity(event) {
    let altChanged = false;
    if (event?.altKey !== undefined && hudTargetDistanceIndicatorState.altActive !== Boolean(event.altKey)) {
      hudTargetDistanceIndicatorState.altActive = Boolean(event.altKey);
      altChanged = true;
    }
    if (!canvas?.ready) return;
    const rulerActive = Boolean(canvas?.controls?.ruler?.active);
    const tokenDragging = (canvas?.tokens?.placeables ?? []).some(token => token?.isDragged === true && isHudDistanceVisibleToken(token));
    const dynamic = rulerActive || tokenDragging;
    const dynamicChanged = hudTargetDistanceIndicatorState.pointerDynamic !== dynamic;
    hudTargetDistanceIndicatorState.pointerDynamic = dynamic;
    // An area pointer does not move the caster or other Tokens. Their distances
    // and screen positions are refreshed by canvas/token hooks, not every move.
    if (dynamic || dynamicChanged || altChanged) {
      scheduleHudTargetDistanceIndicatorRefresh();
    }
  }

  function removeHudTargetRangeHighlight(id) {
    const record = rangeHighlights.get(id);
    const mesh = record?.mesh;
    const filter = record?.filter;
    if (mesh && filter) {
      try {
        const current = Array.isArray(mesh.filters) ? mesh.filters.filter(Boolean) : [];
        const next = current.filter(candidate => candidate !== filter);
        mesh.filters = next.length ? next : null;
      } catch (_error) {}
    }
    try { filter?.destroy?.(); }
    catch (_error) {}
    rangeHighlights.delete(id);
  }

  function removeHudTargetRangeHighlights() {
    for (const id of rangeHighlights.keys()) removeHudTargetRangeHighlight(id);
    rangeHighlights.clear();
  }

  function addHudTargetRangeHighlight(token) {
    const id = hudTargetTokenId(token);
    const mesh = token?.mesh;
    if (!id || !mesh || token.destroyed) return false;
    const record = rangeHighlights.get(id);
    if (record?.token === token && record.mesh === mesh) {
      const current = Array.isArray(mesh.filters) ? mesh.filters.filter(Boolean) : [];
      if (!current.includes(record.filter)) mesh.filters = [...current, record.filter];
      return true;
    }
    if (record) removeHudTargetRangeHighlight(id);
    const filter = customAltTokenHudCreateOutlineFilter(TARGET_RANGE_HIGHLIGHT_COLOR);
    if (!filter) return false;
    filter._dioCombatHudTargetRange = true;
    try {
      const current = Array.isArray(mesh.filters) ? mesh.filters.filter(Boolean) : [];
      mesh.filters = [...current, filter];
      rangeHighlights.set(id, { token, mesh, filter });
      return true;
    } catch (_error) {
      try { filter.destroy?.(); }
      catch (__error) {}
      return false;
    }
  }

  function refreshHudTargetRangeHighlights() {
    rangeRefreshFrame = 0;
    if (distanceCanvasSuspended || !hudTargetConfirmationState.app || !canvas?.ready || !canvas?.tokens) {
      removeHudTargetRangeHighlights();
      scheduleHudTargetDistanceIndicatorRefresh();
      return false;
    }

    const activity = hudTargetConfirmationActivity();
    const range = hudTargetRangeLimit(activity);
    if (range === null || Number.isNaN(range) || range < 0) {
      removeHudTargetRangeHighlights();
      scheduleHudTargetDistanceIndicatorRefresh();
      return false;
    }
    const sourceToken = hudTargetRangeSourceToken(activity);
    if (!isHudDistanceVisibleToken(sourceToken)) {
      removeHudTargetRangeHighlights();
      scheduleHudTargetDistanceIndicatorRefresh();
      return false;
    }

    const wanted = new Set();
    for (const token of canvas.tokens?.placeables ?? []) {
      if (!isHudTargetRangeCandidate(token, sourceToken)) continue;
      const distance = cachedIndicatorDistance({ sourceToken }, token);
      if (!Number.isFinite(distance) || (Number.isFinite(range) && distance > (range + 1e-6))) continue;
      if (addHudTargetRangeHighlight(token)) wanted.add(hudTargetTokenId(token));
    }
    for (const id of rangeHighlights.keys()) if (!wanted.has(id)) removeHudTargetRangeHighlight(id);
    scheduleHudTargetDistanceIndicatorRefresh();
    return wanted.size > 0;
  }

  function scheduleHudTargetRangeHighlightRefresh() {
    if (distanceCanvasSuspended || !canvas?.ready || rangeRefreshFrame) return;
    const generation = rangeGeneration;
    const run = () => {
      if (generation === rangeGeneration) refreshHudTargetRangeHighlights();
    };
    if (typeof requestAnimationFrame === "function") {
      rangeRefreshFrame = requestAnimationFrame(run);
    } else {
      rangeRefreshFrame = -1;
      queueMicrotask(run);
    }
  }

  function cancelTargetRangeRefresh() {
    rangeGeneration++;
    if (rangeRefreshFrame > 0 && typeof cancelAnimationFrame === "function") cancelAnimationFrame(rangeRefreshFrame);
    rangeRefreshFrame = 0;
  }

  function teardownTargetConfirmationOverlay() {
    cancelTargetRangeRefresh();
    removeHudTargetRangeHighlights();
    scheduleHudTargetDistanceIndicatorRefresh();
  }

  function hasSpellPlacementSession() {
    return Boolean(hudSpellPlacementRangeState.sessionId);
  }

  function spellPlacementTokenId() {
    return hudSpellPlacementRangeState.tokenId;
  }

  function onCanvasReady() {
    distanceCanvasSuspended = false;
    indicatorDistances = new WeakMap();
    clearHudSpellPlacementRange();
    hudTargetDistanceIndicatorState.hoverTokenId = null;
    hudTargetDistanceIndicatorState.altActive = false;
    hudTargetDistanceIndicatorState.pointerDynamic = false;
    clearHudTargetDistanceIndicators();
    teardownTargetConfirmationOverlay();
  }

  function onCanvasTearDown() {
    distanceCanvasSuspended = true;
    indicatorDistances = new WeakMap();
    clearHudSpellPlacementRange();
    hudTargetDistanceIndicatorState.hoverTokenId = null;
    hudTargetDistanceIndicatorState.altActive = false;
    hudTargetDistanceIndicatorState.pointerDynamic = false;
    clearHudTargetDistanceIndicators();
    teardownTargetConfirmationOverlay();
  }

  function onCanvasPan() {
    if (hudSpellPlacementRangeState.sessionId && typeof requestAnimationFrame === "function") {
      const scene = canvas.scene, sessionId = hudSpellPlacementRangeState.sessionId;
      requestAnimationFrame(() => {
        if (!distanceCanvasSuspended && canvas.scene === scene && hudSpellPlacementRangeState.sessionId === sessionId) drawHudSpellPlacementRange();
      });
    }
    scheduleHudTargetDistanceIndicatorRefresh();
  }

  function onTokenDeleted(token) {
    const doc = token?.document ?? token;
    if (!doc?.id || doc.parent !== canvas?.scene) return;
    const replacement = canvas.scene?.tokens?.get?.(doc.id);
    if (replacement && replacement !== doc) return;
    onMeasurementChanged();
    const id = hudTargetTokenId(token);
    const record = rangeHighlights.get(id);
    if (record?.token?.document === doc) removeHudTargetRangeHighlight(id);
    hudTargetDistanceIndicatorState.labels.get(id)?.remove?.();
    hudTargetDistanceIndicatorState.labels.delete(id);
    if (id && String(hudTargetDistanceIndicatorState.hoverTokenId ?? "") === String(id)) {
      hudTargetDistanceIndicatorState.hoverTokenId = null;
    }
    scheduleHudTargetDistanceIndicatorRefresh();
  }

  function onTokenDrawOrRefresh(token) {
    const record = rangeHighlights.get(hudTargetTokenId(token));
    if (record && (record.token !== token || record.mesh !== token?.mesh)) scheduleHudTargetRangeHighlightRefresh();
    scheduleHudTargetDistanceIndicatorRefresh();
  }

  function onTokenUpdated(token, changes) {
    const doc = token?.document ?? token;
    if (!doc?.id || doc.parent !== canvas?.scene || canvas.scene?.tokens?.get?.(doc.id) !== doc) return;
    onMeasurementChanged();
    const positionChanged = ["x", "y", "elevation"].some(key => Object.prototype.hasOwnProperty.call(changes ?? {}, key));
    if (positionChanged && hudSpellPlacementRangeState.sessionId
      && String(token?.id ?? "") === String(hudSpellPlacementRangeState.tokenId ?? "")) {
      const scene = canvas.scene, sessionId = hudSpellPlacementRangeState.sessionId;
      requestAnimationFrame(() => {
        if (!distanceCanvasSuspended && canvas.scene === scene && hudSpellPlacementRangeState.sessionId === sessionId) drawHudSpellPlacementRange();
      });
    }
    if (hudSpellPlacementRangeState.sessionId
      && ["x", "y", "elevation", "width", "height", "hidden"].some(key => Object.prototype.hasOwnProperty.call(changes ?? {}, key))) {
      scheduleHudTargetDistanceIndicatorRefresh();
    }
  }

  function registerSettings() {
    for (const key of ["targetDistanceIndicatorEnabled", "rulerDragDistanceIndicatorEnabled", "tokenDragDistanceIndicatorEnabled", "tokenHoverDistanceIndicatorEnabled"]) {
      game.settings.register(MODULE_ID, key, {
        name: `DIOHUD.Settings.Layout.${key}.Name`,
        hint: `DIOHUD.Settings.Layout.${key}.Hint`,
        scope: "world",
        config: false,
        type: Boolean,
        default: true,
        onChange: () => scheduleHudTargetDistanceIndicatorRefresh()
      });
    }
  }

  return Object.freeze({
    registerSettings,
    targetRangeLimit: hudTargetRangeLimit,
    targetTokenDistance: hudTargetTokenDistance,
    beginSpellPlacementRange: beginHudSpellPlacementRange,
    spellPlacementPointAllowed: hudSpellPlacementPointAllowed,
    spellPlacementActivity: () => hudSpellPlacementRangeState.activity,
    setSpellPlacementBlocked: setHudSpellPlacementBlocked,
    clearSpellPlacementRange: clearHudSpellPlacementRange,
    drawSpellPlacementRange: drawHudSpellPlacementRange,
    hasSpellPlacementSession,
    spellPlacementTokenId,
    clearDistanceIndicators: clearHudTargetDistanceIndicators,
    scheduleDistanceRefresh: scheduleHudTargetDistanceIndicatorRefresh,
    onHoverToken: onHudDistanceIndicatorHoverToken,
    onAltKey: onHudDistanceIndicatorAltKey,
    onWindowBlur: onHudDistanceIndicatorWindowBlur,
    onPointerActivity: onHudDistanceIndicatorPointerActivity,
    removeTargetRangeHighlights: removeHudTargetRangeHighlights,
    scheduleTargetRangeRefresh: scheduleHudTargetRangeHighlightRefresh,
    teardownTargetConfirmationOverlay,
    onCanvasReady,
    onCanvasTearDown,
    onCanvasPan,
    onMeasurementChanged,
    onTokenDrawOrRefresh,
    onTokenDeleted,
    onTokenUpdated
  });
}
