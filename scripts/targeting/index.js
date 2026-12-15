import { areaActivityMatches } from "../compat/dnd5e-area.js";

const DEFAULT_DRAG_THRESHOLD = 6;
const DEFAULT_DOUBLE_RIGHT_MS = 350;
const DEFAULT_DOUBLE_RIGHT_DISTANCE = 18;

export const TARGETING_SETTINGS = Object.freeze({
  indicatorImage: "targetIndicatorImage",
  indicatorColor: "targetIndicatorColor"
});
export const TARGETING_DEFAULTS = Object.freeze({
  indicatorImage: "modules/dio-combat-hud/assets/target/target.svg",
  indicatorColor: "#ff3b30"
});

function stringId(value) { return String(value ?? "").trim(); }
function collectionContents(collection) {
  if (!collection) return [];
  if (Array.isArray(collection)) return collection;
  if (Array.isArray(collection.contents)) return collection.contents;
  if (typeof collection.values === "function") return Array.from(collection.values());
  return Object.values(collection);
}
function tokenId(token) { return stringId(token?.id ?? token?.document?.id); }
function selectedTargetIds() { return new Set(collectionContents(game.user?.targets).map(tokenId).filter(Boolean)); }
function sameIds(a, b) {
  const left = new Set(Array.from(a ?? []).map(stringId).filter(Boolean));
  const right = new Set(Array.from(b ?? []).map(stringId).filter(Boolean));
  if (left.size !== right.size) return false;
  for (const id of left) if (!right.has(id)) return false;
  return true;
}
function normalizedIndicatorColor(value) {
  const color = stringId(value);
  return /^#[0-9a-f]{6}$/i.test(color) ? color : TARGETING_DEFAULTS.indicatorColor;
}
function indicatorTint(value) { return Number.parseInt(normalizedIndicatorColor(value).slice(1), 16); }

function eventIsCanvas(event) {
  const target = event?.target;
  if (!target) return false;
  if (target?.id === "board") return true;
  const view = canvas?.app?.view ?? canvas?.app?.canvas ?? null;
  return Boolean(view && target === view);
}

function canvasPointFromPointer(event) {
  if (!eventIsCanvas(event) || typeof canvas?.canvasCoordinatesFromClient !== "function") return null;
  try { return canvas.canvasCoordinatesFromClient({ x: Number(event.clientX) || 0, y: Number(event.clientY) || 0 }); }
  catch (_error) { return null; }
}

function canvasPointFromClient(client) {
  if (typeof canvas?.canvasCoordinatesFromClient !== "function") return null;
  try { return canvas.canvasCoordinatesFromClient({ x: Number(client?.x) || 0, y: Number(client?.y) || 0 }); }
  catch (_error) { return null; }
}

function normalizedRect(a, b) {
  const ax = Number(a?.x) || 0;
  const ay = Number(a?.y) || 0;
  const bx = Number(b?.x) || 0;
  const by = Number(b?.y) || 0;
  return { x: Math.min(ax, bx), y: Math.min(ay, by), width: Math.abs(bx - ax), height: Math.abs(by - ay) };
}

function pointInRect(point, rect) {
  const x = Number(point?.x);
  const y = Number(point?.y);
  return Number.isFinite(x) && Number.isFinite(y)
    && x >= rect.x && x <= (rect.x + rect.width)
    && y >= rect.y && y <= (rect.y + rect.height);
}

function tokenVisibleToUser(token) {
  if (!token?.document) return false;
  if (game.user?.isGM) return true;
  if (token.document.hidden === true) return false;
  try { return token.isVisible !== false; }
  catch (_error) { return true; }
}

function areaTokenVisible(token) {
  const doc = token?.document;
  const scene = canvas?.scene;
  if (!scene || !doc?.id || doc.parent !== scene || token.destroyed
    || scene.tokens?.get?.(doc.id) !== doc || doc.object !== token) return false;
  if (game.user?.isGM) return true;
  if (doc.hidden) return false;
  try { return token.isVisible === true; }
  catch (_error) { return false; }
}

function tokenAtPoint(point) {
  if (!point) return null;
  const placeables = Array.from(canvas?.tokens?.placeables ?? []);
  for (let i = placeables.length - 1; i >= 0; i -= 1) {
    const token = placeables[i];
    if (!tokenVisibleToUser(token)) continue;
    try { if (token?.bounds?.contains?.(point.x, point.y)) return token; }
    catch (_error) { /* Continue through overlapping placeables. */ }
  }
  return null;
}

function tokenCanBeControlledByUser(token) {
  if (!token?.document) return false;
  return Boolean(game.user?.isGM || token.document.isOwner === true || token.actor?.isOwner === true);
}

function activateTokenTool(tool) {
  if (!canvas?.tokens?.activate) return false;
  try { canvas.tokens.activate({ tool }); return true; }
  catch (_error) { return false; }
}

function replaceTargets(ids) {
  const wanted = new Set(Array.from(ids ?? []).map(stringId).filter(Boolean));
  const layer = canvas?.tokens;
  if (typeof layer?.setTargets === "function") {
    layer.setTargets(wanted, { mode: "replace" });
    return;
  }
  const current = selectedTargetIds();
  for (const token of canvas?.tokens?.placeables ?? []) {
    const id = tokenId(token);
    if (!id) continue;
    const shouldTarget = wanted.has(id);
    if (current.has(id) === shouldTarget) continue;
    token.setTarget?.(shouldTarget, { releaseOthers: false });
  }
}

function distanceBetween(a, b) {
  if (!a || !b) return Infinity;
  return Math.hypot((Number(a.x) || 0) - (Number(b.x) || 0), (Number(a.y) || 0) - (Number(b.y) || 0));
}

function normalizedMaximum(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.max(1, Math.floor(number)) : null;
}

function activityTargetDescription(activity, maxTargets = null) {
  const templateType = stringId(activity?.target?.template?.type);
  const affectsType = stringId(activity?.target?.affects?.type);
  const rangeUnits = stringId(activity?.range?.units ?? activity?.item?.system?.range?.units);
  const count = normalizedMaximum(maxTargets ?? activity?.target?.affects?.count);
  return {
    mode: affectsType === "self" ? "self" : templateType ? "area" : (count === 1 ? "single" : "multiple"),
    affects: affectsType || null,
    template: templateType || null,
    rangeSelf: rangeUnits === "self",
    maximum: count
  };
}

function limitedTargetSet(ids, phase, preferredIds = []) {
  const values = Array.from(new Set(Array.from(ids ?? []).map(stringId).filter(Boolean)));
  // Area targeting is geometric: every eligible Token inside the Region/template
  // is a target. A numeric target count is meaningful for direct single/multi
  // selection, but must not truncate an AoE footprint.
  if (phase?.targetType?.mode === "area") return new Set(values);
  const maximum = normalizedMaximum(phase?.targetType?.maximum);
  if (!maximum || values.length <= maximum) return new Set(values);
  const ordered = [];
  for (const id of preferredIds) if (values.includes(id) && !ordered.includes(id)) ordered.push(id);
  for (const id of values) if (!ordered.includes(id)) ordered.push(id);
  return new Set(ordered.slice(0, maximum));
}

function sameSceneDocument(document) {
  return Boolean(canvas?.scene && document?.parent === canvas.scene);
}

function tokenInsideMeasuredTemplate(token, document) {
  const shape = document?.object?.shape ?? canvas?.templates?.get?.(document?.id)?.shape ?? null;
  if (!shape?.contains || !token?.document) return false;
  const ox = Number(document.x) || 0;
  const oy = Number(document.y) || 0;
  let points = [];
  try { points = token.document.getContainmentTestPoints?.() ?? []; }
  catch (_error) { points = []; }
  try {
    const center = token.document.getCenterPoint?.();
    if (center) points.push(center);
  } catch (_error) { /* Optional center point. */ }
  return points.some(point => {
    try { return shape.contains((Number(point.x) || 0) - ox, (Number(point.y) || 0) - oy); }
    catch (_error) { return false; }
  });
}

function tokenInsideRegion(token, region) {
  if (!token?.document || !region) return false;
  try { return Boolean(token.document.testInsideRegion?.(region)); }
  catch (_error) { return false; }
}

function combatTurnKey(combat) {
  if (!combat?.started || !combat?.combatant) return "";
  const combatId = stringId(combat.id);
  const combatantId = stringId(combat.combatant.id);
  if (!combatId || !combatantId) return "";
  const roundValue = Number(combat.round);
  const turnValue = Number(combat.turn);
  const round = Number.isFinite(roundValue) ? roundValue : 0;
  const turn = Number.isFinite(turnValue) ? turnValue : -1;
  return `${combatId}:${round}:${turn}:${combatantId}`;
}

function combatExpiryWindow() {
  const combat = game?.combat ?? null;
  const turnKey = combatTurnKey(combat);
  if (!turnKey) return null;
  return {
    combatId: stringId(combat.id),
    startTurnKey: turnKey,
    currentTurnKey: turnKey,
    nextTurnKey: null
  };
}

export function createTargetingSubsystem({
  moduleId = "dio-combat-hud",
  getSceneControl = () => stringId(ui?.controls?.control?.name),
  getSceneTool = () => stringId(ui?.controls?.tool?.name ?? ui?.controls?.control?.activeTool),
  canSelectToken = null,
  prepareArea = null,
  onCancelPhase = null,
  onBeforeClearTargets = null,
  onTargetsSettled = null
} = {}) {
  const state = {
    phase: null,
    pointer: null,
    shiftSelect: false,
    lastRight: null,
    suppressContextMenuUntil: 0,
    marqueeElement: null,
    indicatorRecords: new Map(),
    indicatorTexturePath: "",
    indicatorTexturePromise: null,
    trackedAreaDocuments: new Map(),
    areaTargetIds: new Map(),
    areaSyncQueued: new Map()
  };

  function active() { return Boolean(state.phase); }
  function phaseInfo() {
    if (!state.phase) return null;
    return {
      id: state.phase.id,
      source: state.phase.source,
      targetType: { ...state.phase.targetType },
      selectionMethods: new Set(state.phase.selectionMethods),
      activityUuid: state.phase.activityUuid,
      itemUuid: state.phase.itemUuid,
      progress: { ...state.phase.progress },
      nativeAttached: state.phase.nativeAttached !== false,
      retainedTargetIds: new Set(state.phase.retainedTargetIds ?? [])
    };
  }
  function activateTargetTool() { return active() ? activateTokenTool("target") : false; }

  function restoreNormalTool(phase = state.phase) {
    if (!phase) return;
    const previousControl = stringId(phase.previousControl);
    const previousTool = stringId(phase.previousTool);
    const tool = previousControl === "tokens" && previousTool && previousTool !== "target" ? previousTool : "select";
    if (!activateTokenTool(tool) && typeof ui?.controls?.activate === "function") {
      const result = ui.controls.activate({ control: "tokens", tool });
      result?.catch?.(() => {});
    }
  }

  function begin({ id = null, source = "hud-use", activity = null, maxTargets = null,
    selectionMethods = ["token", "rectangle", "template", "region"], cancel = null,
    autoAcquireAreas = true } = {}) {
    const targetType = activityTargetDescription(activity, maxTargets);
    // target.affects.type=self is intrinsic and requires no targeting phase.
    // Critically, do not replace an older grace-period phase if some unrelated
    // self-target workflow starts while it is still pending.
    if (targetType.mode === "self") return phaseInfo();
    const nextId = stringId(id) || `${Date.now()}-${Math.random()}`;
    if (state.phase?.id === nextId) return phaseInfo();
    if (state.phase) end({ restoreTool: false });
    state.phase = {
      id: nextId,
      source: stringId(source) || "hud-use",
      activity,
      scene: canvas?.scene ?? null,
      activityUuid: stringId(activity?.uuid),
      itemUuid: stringId(activity?.item?.uuid),
      targetType,
      selectionMethods: new Set(selectionMethods),
      cancel: typeof cancel === "function" ? cancel : null,
      previousControl: getSceneControl(),
      previousTool: getSceneTool(),
      combatExpiry: combatExpiryWindow(),
      progress: {
        rollStarted: false
      },
      nativeAttached: true,
      autoAcquireAreas: Boolean(autoAcquireAreas),
      selectionRevision: 0,
      retainedTargetIds: selectedTargetIds(),
      startedAt: Date.now()
    };
    state.pointer = null;
    state.shiftSelect = false;
    state.lastRight = null;
    removeMarquee();
    state.trackedAreaDocuments.clear();
    state.areaTargetIds.clear();
    state.areaSyncQueued.clear();
    activateTargetTool();
    const phase = state.phase;
    requestAnimationFrame(() => { if (state.phase === phase) scanExistingAreaDocuments(); });
    return phaseInfo();
  }

  function end({ restoreTool = true } = {}) {
    const phase = state.phase;
    state.phase = null;
    state.pointer = null;
    state.shiftSelect = false;
    state.lastRight = null;
    removeMarquee();
    state.trackedAreaDocuments.clear();
    state.areaTargetIds.clear();
    state.areaSyncQueued.clear();
    if (restoreTool) restoreNormalTool(phase);
    return Boolean(phase);
  }

  function snapshotTargetIds() {
    return new Set(state.phase?.retainedTargetIds ?? []);
  }

  function nativeTargetsAttached() {
    return Boolean(state.phase && state.phase.nativeAttached !== false);
  }

  function rememberTargets(ids) {
    if (!active()) return new Set();
    const remembered = new Set(Array.from(ids ?? []).map(stringId).filter(Boolean));
    if (!sameIds(state.phase.retainedTargetIds, remembered)) state.phase.selectionRevision++;
    state.phase.retainedTargetIds = remembered;
    return remembered;
  }

  function notifyTargetsSettled(method, extra = {}) {
    if (!active()) return;
    const phase = state.phase;
    const revision = phase.selectionRevision;
    const targetIds = snapshotTargetIds();
    queueMicrotask(() => {
      // A delayed resume/area notification must not refill a cache cleared or
      // edited in the meantime, nor cross into a different Activity's phase.
      if (state.phase !== phase || phase.selectionRevision !== revision) return;
      onTargetsSettled?.({ method, targetIds, nativeAttached: nativeTargetsAttached(), ...extra });
    });
  }

  function attachSnapshotToNativeTargets(method = "resume") {
    if (!active()) return false;
    const snapshot = snapshotTargetIds();
    const eligible = state.phase.targetType.mode === "area" ? visibleAreaIds(snapshot) : snapshot;
    const remembered = limitedTargetSet(eligible, state.phase, Array.from(eligible));
    rememberTargets(remembered);
    const alreadyAttached = state.phase.nativeAttached !== false;
    state.phase.nativeAttached = true;
    // Avoid re-applying an identical native target set on every LMB pointerdown.
    // Besides needless hooks/redraws, this could visibly pulse Core target art.
    if (!alreadyAttached || !sameIds(selectedTargetIds(), remembered)) replaceTargets(remembered);
    notifyTargetsSettled(method);
    return true;
  }

  function detachSnapshotFromNativeTargets() {
    if (!active()) return false;
    state.phase.nativeAttached = false;
    notifyTargetsSettled("turn-detach");
    return true;
  }

  function noteExplicitTargetState(tokenOrId, targeted) {
    if (!active()) return false;
    const id = typeof tokenOrId === "string" ? stringId(tokenOrId) : tokenId(tokenOrId);
    if (!id) return false;
    const remembered = snapshotTargetIds();
    if (targeted) remembered.add(id);
    else remembered.delete(id);
    state.phase.autoAcquireAreas = false;
    rememberTargets(limitedTargetSet(remembered, state.phase, [id, ...remembered]));
    return true;
  }

  function clearTargets() {
    if (!active()) return false;
    const hadTargets = snapshotTargetIds().size > 0;
    onBeforeClearTargets?.();
    state.phase.autoAcquireAreas = false;
    state.areaTargetIds.clear();
    rememberTargets(new Set());
    if (nativeTargetsAttached()) replaceTargets(new Set());
    notifyTargetsSettled("clear");
    return hadTargets;
  }

  function clearTargetsOutsidePhase() {
    if (active()) return clearTargets();
    if (!selectedTargetIds().size) return false;
    // Outside an Activity the Foundry User target pool is authoritative.
    // Do not create a targeting phase merely to clear ordinary retained targets.
    replaceTargets(new Set());
    return true;
  }

  async function cancelPhase(reason = "cancel") {
    const phase = state.phase;
    if (!phase) return false;
    const cancel = phase.cancel ?? onCancelPhase;
    if (typeof cancel === "function") {
      try { await cancel({ reason, phase: phaseInfo() }); }
      catch (error) { console.warn(`${moduleId} | Targeting phase cancellation failed`, error); }
    }
    if (state.phase?.id === phase.id) end();
    return true;
  }

  function clearOrCancel(reason = "cancel") {
    if (!active()) return false;
    if (clearTargets()) return true;
    void cancelPhase(reason);
    return true;
  }

  function handleKeyDown(event) {
    if (!active()) return false;
    if (event?.key === "Shift") {
      state.shiftSelect = true;
      activateTokenTool("select");
      return false;
    }
    if (event?.key !== "Escape") return false;
    event.preventDefault?.();
    event.stopPropagation?.();
    event.stopImmediatePropagation?.();
    clearOrCancel("escape");
    return true;
  }

  function handleKeyUp(event) {
    if (!active() || event?.key !== "Shift") return false;
    state.shiftSelect = false;
    // If a native Select gesture is still in progress, leave the tool alone
    // until pointerup so Core can finish token movement/selection cleanly.
    if (!state.pointer?.selectGesture) activateTargetTool();
    return false;
  }

  function targetIndicatorSettings() {
    let image = TARGETING_DEFAULTS.indicatorImage;
    let color = TARGETING_DEFAULTS.indicatorColor;
    try { image = stringId(game.settings.get(moduleId, TARGETING_SETTINGS.indicatorImage)) || image; }
    catch (_error) { /* Setting may not be registered during isolated tests. */ }
    try { color = normalizedIndicatorColor(game.settings.get(moduleId, TARGETING_SETTINGS.indicatorColor)); }
    catch (_error) { color = TARGETING_DEFAULTS.indicatorColor; }
    return { image, color };
  }

  function restoreNativeTargetArrows(token) {
    const arrows = token?.targetArrows;
    if (!arrows) return;
    // Do not force `visible`: Core owns whether an untargeted Graphics object
    // should be visible. We only suspend rendering while our image replaces it.
    arrows.renderable = true;
  }

  function hideNativeTargetArrows(token) {
    const arrows = token?.targetArrows;
    if (!arrows) return;
    // targetArrows is a documented public Token property in Foundry V14.
    // We don't override Token._refreshTarget; refreshToken/drawToken simply
    // re-assert this presentation after Core has refreshed it.
    arrows.renderable = false;
  }

  function destroyTargetIndicator(tokenOrId, { restoreNative = true } = {}) {
    const id = typeof tokenOrId === "string" ? stringId(tokenOrId) : tokenId(tokenOrId);
    const record = state.indicatorRecords.get(id);
    if (record?.sprite) {
      try { record.sprite.parent?.removeChild?.(record.sprite); }
      catch (_error) { /* Already detached with the Token. */ }
      try { record.sprite.destroy?.({ children: true, texture: false, textureSource: false }); }
      catch (_error) { try { record.sprite.destroy?.(); } catch (_ignored) { /* noop */ } }
    }
    state.indicatorRecords.delete(id);
    if (restoreNative) restoreNativeTargetArrows(record?.token ?? (typeof tokenOrId === "string" ? null : tokenOrId));
  }

  function positionTargetIndicator(token, sprite) {
    if (!token || !sprite) return;
    const width = Math.max(1, Number(token.w) || Number(token.width) || 1);
    const height = Math.max(1, Number(token.h) || Number(token.height) || 1);
    const size = Math.max(width, height) * 1.16;
    const textureWidth = Math.max(1, Number(sprite.texture?.width) || size);
    const textureHeight = Math.max(1, Number(sprite.texture?.height) || size);
    const scale = size / Math.max(textureWidth, textureHeight);
    sprite.anchor?.set?.(0.5);
    sprite.position?.set?.(width / 2, height / 2);
    sprite.scale?.set?.(scale);
  }

  function indicatorTexture(path) {
    const wanted = stringId(path) || TARGETING_DEFAULTS.indicatorImage;
    if (state.indicatorTexturePath === wanted && state.indicatorTexturePromise) return state.indicatorTexturePromise;
    state.indicatorTexturePath = wanted;
    const loader = globalThis.PIXI?.Assets?.load;
    if (typeof loader !== "function") return Promise.resolve(null);
    state.indicatorTexturePromise = Promise.resolve(loader.call(globalThis.PIXI.Assets, wanted)).catch(async error => {
      console.warn(`${moduleId} | Failed to load target indicator image: ${wanted}`, error);
      if (wanted === TARGETING_DEFAULTS.indicatorImage) return null;
      try { return await globalThis.PIXI.Assets.load(TARGETING_DEFAULTS.indicatorImage); }
      catch (fallbackError) {
        console.warn(`${moduleId} | Failed to load fallback target indicator`, fallbackError);
        return null;
      }
    });
    return state.indicatorTexturePromise;
  }

  async function refreshTargetIndicator(token) {
    const id = tokenId(token);
    if (!id) return false;
    const targeted = isSelectedTarget(token);
    if (!targeted) {
      destroyTargetIndicator(token);
      return false;
    }

    hideNativeTargetArrows(token);
    const settings = targetIndicatorSettings();
    const texture = await indicatorTexture(settings.image);
    // Target state or Scene may have changed while the texture was loading.
    if (!canvas?.ready || !isSelectedTarget(token) || !token?.parent) {
      destroyTargetIndicator(token);
      return false;
    }
    hideNativeTargetArrows(token);
    if (!texture || !globalThis.PIXI?.Sprite) {
      restoreNativeTargetArrows(token);
      return false;
    }

    let record = state.indicatorRecords.get(id);
    if (!record || record.token !== token || record.image !== settings.image || record.sprite?.parent !== token) {
      destroyTargetIndicator(id, { restoreNative: false });
      const sprite = new globalThis.PIXI.Sprite(texture);
      sprite.name = "dio-target-indicator";
      sprite.eventMode = "none";
      sprite.interactive = false;
      token.addChild?.(sprite);
      record = { token, sprite, image: settings.image };
      state.indicatorRecords.set(id, record);
    } else if (record.sprite.texture !== texture) record.sprite.texture = texture;

    record.sprite.tint = indicatorTint(settings.color);
    record.sprite.alpha = 1;
    record.sprite.visible = true;
    positionTargetIndicator(token, record.sprite);
    return true;
  }

  function isSelectedTarget(token) {
    // Foundry's User targets is a Set of live Tokens. Do not rebuild a Set of
    // every target for each sprite (including the post-texture-load check).
    const targets = game.user?.targets;
    return typeof targets?.has === "function" ? targets.has(token) : selectedTargetIds().has(tokenId(token));
  }

  function refreshTargetIndicators({ reloadTexture = false } = {}) {
    if (reloadTexture) {
      state.indicatorTexturePath = "";
      state.indicatorTexturePromise = null;
    }
    const liveIds = new Set();
    for (const token of canvas?.tokens?.placeables ?? []) {
      const id = tokenId(token);
      if (id) liveIds.add(id);
      void refreshTargetIndicator(token);
    }
    for (const [id, record] of state.indicatorRecords) {
      if (!liveIds.has(id)) destroyTargetIndicator(record?.token ?? id);
    }
  }

  function clearTargetIndicators() {
    for (const record of Array.from(state.indicatorRecords.values())) destroyTargetIndicator(record?.token);
    state.indicatorRecords.clear();
    state.indicatorTexturePath = "";
    state.indicatorTexturePromise = null;
  }

  function onTokenDrawOrRefresh(token) { void refreshTargetIndicator(token); }
  function onCanvasReady() { refreshTargetIndicators(); }

  function removeMarquee() {
    state.marqueeElement?.remove?.();
    state.marqueeElement = null;
  }

  function updateMarquee(startClient, endClient) {
    let element = state.marqueeElement;
    if (!element) {
      element = document.createElement("div");
      element.className = "dio-targeting-marquee";
      element.setAttribute("aria-hidden", "true");
      Object.assign(element.style, {
        position: "fixed",
        zIndex: "9997",
        pointerEvents: "none",
        border: "1px solid rgba(243, 234, 216, .9)",
        background: "rgba(243, 234, 216, .08)",
        boxShadow: "0 0 0 1px rgba(0, 0, 0, .55)",
        display: "none"
      });
      document.body.appendChild(element);
      state.marqueeElement = element;
    }
    const rect = normalizedRect(startClient, endClient);
    element.style.left = `${rect.x}px`;
    element.style.top = `${rect.y}px`;
    element.style.width = `${rect.width}px`;
    element.style.height = `${rect.height}px`;
    element.style.display = rect.width >= DEFAULT_DRAG_THRESHOLD || rect.height >= DEFAULT_DRAG_THRESHOLD ? "block" : "none";
  }

  function rectangleTargetIds(startClient, endClient) {
    const start = canvasPointFromClient(startClient);
    const end = canvasPointFromClient(endClient);
    if (!start || !end) return new Set();
    const rect = normalizedRect(start, end);
    const ids = new Set();
    for (const token of canvas?.tokens?.placeables ?? []) {
      if (!tokenVisibleToUser(token)) continue;
      if (state.phase?.targetType?.mode !== "area" && canSelectToken?.(token, state.phase?.activity) === false) continue;
      const id = tokenId(token);
      if (!id) continue;
      let center = token?.center ?? null;
      if (!center) {
        try { center = token.document?.getCenterPoint?.(); }
        catch (_error) { center = null; }
      }
      if (pointInRect(center, rect)) ids.add(id);
    }
    return ids;
  }

  function reconcileCustomRectangleTargets(startTargets, startClient, endClient) {
    state.phase.autoAcquireAreas = false;
    if (!state.phase?.selectionMethods.has("rectangle")) {
      rememberTargets(startTargets);
      replaceTargets(startTargets);
      return;
    }
    const inside = rectangleTargetIds(startClient, endClient);
    let nextTargets;
    if (state.phase.targetType.mode === "single") {
      const next = Array.from(inside).at(-1) ?? null;
      nextTargets = next ? new Set([next]) : new Set(startTargets);
    } else {
      const merged = new Set([...startTargets, ...inside]);
      nextTargets = limitedTargetSet(merged, state.phase, [...inside, ...startTargets]);
    }
    rememberTargets(nextTargets);
    state.phase.nativeAttached = true;
    replaceTargets(nextTargets);
    notifyTargetsSettled("rectangle");
  }

  function applyTokenClick(startTargets, id) {
    if (!id || !state.phase?.selectionMethods.has("token")) return;
    if (!startTargets.has(id) && state.phase.targetType.mode !== "area" && canSelectToken) {
      const token = Array.from(canvas?.tokens?.placeables ?? []).find(candidate => tokenId(candidate) === id);
      if (!token || canSelectToken(token, state.phase.activity) === false) return;
    }
    state.phase.autoAcquireAreas = false;
    const desired = new Set(startTargets);
    if (desired.has(id)) desired.delete(id);
    else if (state.phase.targetType.mode === "single") { desired.clear(); desired.add(id); }
    else desired.add(id);
    const nextTargets = limitedTargetSet(desired, state.phase, [id, ...startTargets]);
    rememberTargets(nextTargets);
    replaceTargets(nextTargets);
    notifyTargetsSettled("token");
  }

  function onPointerMove(event) {
    const gesture = state.pointer;
    if (!active() || !gesture?.customRectangle) return false;
    if (gesture.pointerId != null && event?.pointerId != null && gesture.pointerId !== event.pointerId) return false;
    updateMarquee(gesture.clientStart, { x: Number(event?.clientX) || 0, y: Number(event?.clientY) || 0 });
    return true;
  }

  function onPointerDown(event) {
    if (!eventIsCanvas(event)) return false;
    const point = canvasPointFromPointer(event);
    if (!point) return false;

    if (event.button === 2) {
      // Double-RMB clearing belongs to the blank Scene, regardless of combat
      // and whether this module currently owns a targeting phase. RMB on a
      // Token remains native (TokenHUD, selection, Token configuration).
      if (tokenAtPoint(point)) {
        state.lastRight = null;
        return false;
      }
      const now = Number(event.timeStamp) || performance.now();
      const client = { x: Number(event.clientX) || 0, y: Number(event.clientY) || 0 };
      const previous = state.lastRight;
      state.lastRight = { time: now, client };
      const isDouble = previous && (now - previous.time) <= DEFAULT_DOUBLE_RIGHT_MS
        && distanceBetween(client, previous.client) <= DEFAULT_DOUBLE_RIGHT_DISTANCE;
      if (!isDouble) return false;
      state.lastRight = null;
      if (!active() && !selectedTargetIds().size) return false;
      state.suppressContextMenuUntil = Date.now() + 450;
      event.preventDefault?.();
      event.stopPropagation?.();
      event.stopImmediatePropagation?.();
      if (active()) clearOrCancel("double-right-click");
      else clearTargetsOutsidePhase();
      return true;
    }

    state.lastRight = null;
    if (!active()) return false;
    if (event.button !== 0) return false;
    const token = tokenAtPoint(point);
    const selectGesture = Boolean(event.shiftKey || state.shiftSelect);
    if (selectGesture) {
      state.shiftSelect = true;
      activateTokenTool("select");
    } else {
      attachSnapshotToNativeTargets("resume-pointer");
      activateTargetTool();
    }
    const customRectangle = !selectGesture && !token && state.phase?.selectionMethods.has("rectangle");
    const customTokenClick = !selectGesture && Boolean(token) && state.phase?.selectionMethods.has("token");
    state.pointer = {
      phase: state.phase,
      revision: state.phase.selectionRevision,
      pointerId: event.pointerId,
      clientStart: { x: Number(event.clientX) || 0, y: Number(event.clientY) || 0 },
      tokenId: tokenId(token),
      startTargets: selectGesture ? snapshotTargetIds() : selectedTargetIds(),
      selectGesture,
      customRectangle,
      customTokenClick
    };
    if (customRectangle || customTokenClick) {
      // Core's native Target gestures use replace semantics unless Shift is
      // held. Own normal targeting pointerdown so neither a marquee nor a
      // direct Token click can visually clear the existing target pool before
      // our additive/toggle result is committed on pointerup.
      event.preventDefault?.();
      event.stopPropagation?.();
      event.stopImmediatePropagation?.();
      if (customRectangle) updateMarquee(state.pointer.clientStart, state.pointer.clientStart);
      return true;
    }
    return false;
  }

  function finishPointerGesture(event, { cancelled = false } = {}) {
    const gesture = state.pointer;
    if (!gesture || (gesture.pointerId != null && event?.pointerId != null && gesture.pointerId !== event.pointerId)) return false;
    const ownsGesture = Boolean(gesture.customRectangle || gesture.customTokenClick);
    if (ownsGesture) {
      event?.preventDefault?.();
      event?.stopPropagation?.();
      event?.stopImmediatePropagation?.();
    }
    state.pointer = null;
    const endClient = { x: Number(event?.clientX) || 0, y: Number(event?.clientY) || 0 };
    const moved = distanceBetween(endClient, gesture.clientStart) >= DEFAULT_DRAG_THRESHOLD;

    removeMarquee();
    setTimeout(() => {
      if (state.phase !== gesture.phase || state.phase?.selectionRevision !== gesture.revision) return;
      if (gesture.selectGesture) {
        // Shift explicitly delegates this whole gesture to Foundry's native
        // Select tool. Do not rewrite target state or controlled-token state.
        if (!state.shiftSelect) activateTargetTool();
        return;
      }
      if (cancelled) {
        rememberTargets(gesture.startTargets);
        state.phase.nativeAttached = true;
        replaceTargets(gesture.startTargets);
        notifyTargetsSettled("pointer-cancel");
        activateTargetTool();
        return;
      }
      if (gesture.tokenId) {
        if (moved) {
          rememberTargets(gesture.startTargets);
          state.phase.nativeAttached = true;
          replaceTargets(gesture.startTargets);
          notifyTargetsSettled("token-drag-no-target");
        } else applyTokenClick(gesture.startTargets, gesture.tokenId);
        activateTargetTool();
        return;
      }
      if (moved && gesture.customRectangle) {
        reconcileCustomRectangleTargets(gesture.startTargets, gesture.clientStart, endClient);
      } else if (moved) {
        // A non-custom blank-scene drag is left to the active Foundry tool.
        rememberTargets(gesture.startTargets);
        state.phase.nativeAttached = true;
        replaceTargets(gesture.startTargets);
        notifyTargetsSettled("blank-drag-no-target");
      } else {
        rememberTargets(gesture.startTargets);
        state.phase.nativeAttached = true;
        replaceTargets(gesture.startTargets); // Empty LMB does not clear targets.
        notifyTargetsSettled("empty-click");
      }
      activateTargetTool();
    }, 0);
    return ownsGesture;
  }

  function selectTokenFromRightClick(event) {
    if (!active() || event?.button !== 2 || !eventIsCanvas(event)) return false;
    const point = canvasPointFromPointer(event);
    const token = tokenAtPoint(point);
    if (!token?.actor || !tokenCanBeControlledByUser(token)) return false;
    // Do not consume the RMB event: Core remains responsible for toggling the
    // TokenHUD. Establish control only after the native click has run so the
    // main HUD follows the same public Token.control/controlToken path as a
    // normal selection without replacing Foundry's context interaction.
    setTimeout(() => {
      if (!active()) return;
      try { token.control?.({ releaseOthers: true, pan: false, renderSidebar: true }); }
      catch (error) { console.warn(`${moduleId} | Failed to control right-clicked targeting Token`, error); }
    }, 0);
    return false;
  }

  function onPointerUp(event) {
    if (!active()) return false;
    if (event?.button === 2) return selectTokenFromRightClick(event);
    return event?.button === 0 ? finishPointerGesture(event) : false;
  }
  function onPointerCancel(event) { return active() ? finishPointerGesture(event, { cancelled: true }) : false; }
  function onContextMenu(event) {
    if (!eventIsCanvas(event) || Date.now() > state.suppressContextMenuUntil) return false;
    event.preventDefault?.();
    event.stopPropagation?.();
    event.stopImmediatePropagation?.();
    state.suppressContextMenuUntil = 0;
    return true;
  }
  function onTargetToken(user, token, _targeted) {
    if (user !== game.user) return false;
    // Presentation is global for this User even outside a Dio targeting phase.
    // Defer until Core has finished refreshing its own arrows, then replace only
    // the current User's targetArrows; targetPips from other Users remain intact.
    queueMicrotask(() => { void refreshTargetIndicator(token); });
    if (!active()) return false;
    // Target events are global to the Foundry User, not to an Activity/workflow.
    // The session snapshot is therefore changed only by explicit targeting
    // gestures/UI actions owned by this subsystem. External/self-target flows
    // may temporarily replace game.user.targets without corrupting this phase.
    return false;
  }

  function markRollStarted() {
    if (!active() || !state.phase?.progress) return false;
    // A roll is an explicit resume of this workflow. Re-attach its logical
    // target snapshot immediately before the system consumes game.user.targets.
    attachSnapshotToNativeTargets("roll-resume");
    state.phase.progress.rollStarted = true;
    return true;
  }

  function areaDocumentKey(_kind, document) { return stringId(document?.id ?? document?.uuid); }
  function phaseSceneCurrent() {
    return Boolean(state.phase?.scene && state.phase.scene === canvas?.scene);
  }
  function currentAreaDocument(document) {
    if (!phaseSceneCurrent() || !sameSceneDocument(document)) return false;
    const collection = document.documentName === "Region" || document.shapes
      ? canvas.scene.regions : canvas.scene.templates;
    return collectionContents(collection).includes(document);
  }
  function phaseMatchesAreaDocument(kind, document, userId, { creating = false } = {}) {
    const phase = state.phase;
    if (!phase || phase.targetType.mode !== "area" || !phase.selectionMethods.has(kind)) return false;
    if (!currentAreaDocument(document)) return false;
    const key = areaDocumentKey(kind, document);
    if (!key) return false;
    const tracked = state.trackedAreaDocuments.get(key);
    if (tracked) return tracked.document === document;
    const originMatches = areaActivityMatches(document, phase);
    // A region created by the local user is not necessarily part of this Activity.
    // Generic regions can still be selected explicitly via targetRegion.
    if (!originMatches) return false;
    state.trackedAreaDocuments.set(key, { kind, document });
    return true;
  }

  function visibleAreaIds(ids) {
    if (!phaseSceneCurrent()) return new Set();
    return new Set((canvas?.tokens?.placeables ?? []).filter(token => ids.has(tokenId(token)) && areaTokenVisible(token)).map(tokenId));
  }

  function allAreaTargetIds() {
    const union = new Set();
    for (const ids of state.areaTargetIds.values()) for (const id of ids) union.add(id);
    return union;
  }

  function publishAreaTargets(ids, method, document) {
    const desired = visibleAreaIds(ids);
    rememberTargets(desired);
    if (nativeTargetsAttached() && !sameIds(selectedTargetIds(), desired)) replaceTargets(desired);
    notifyTargetsSettled(method, { document });
  }

  function refreshTrackedAreas() {
    if (!phaseSceneCurrent() || !state.phase.autoAcquireAreas || state.phase.targetType.mode !== "area") return;
    for (const {kind, document} of state.trackedAreaDocuments.values()) scheduleAreaTargetSync(kind, document);
  }

  function onVisibilityChanged() {
    if (!phaseSceneCurrent() || state.phase.targetType.mode !== "area") return;
    const before = snapshotTargetIds();
    const visible = visibleAreaIds(before);
    if (!sameIds(before, visible)) publishAreaTargets(visible, "area-visibility");
    refreshTrackedAreas();
  }

  function targetTokensInsideArea(kind, document) {
    if (!active() || !document || !phaseMatchesAreaDocument(kind, document, null, { creating: false })) return false;
    const key = areaDocumentKey(kind, document);
    const previousAreaTargets = allAreaTargetIds();
    const currentTargets = snapshotTargetIds();
    const preservedManualTargets = new Set(Array.from(currentTargets).filter(id => !previousAreaTargets.has(id)));
    const matching = new Set();
    const volume = prepareArea?.(document, state.phase.activity);
    for (const token of canvas?.tokens?.placeables ?? []) {
      if (!areaTokenVisible(token)) continue;
      const regionDocument = document?.documentName === "Region" || Array.isArray(document?.shapes) || document?.shapes?.size != null;
      const inside = volume ? volume.contains(token)
        : regionDocument ? tokenInsideRegion(token, document) : tokenInsideMeasuredTemplate(token, document);
      if (inside) matching.add(tokenId(token));
    }
    state.areaTargetIds.set(key, matching);
    const desired = limitedTargetSet(new Set([...preservedManualTargets, ...allAreaTargetIds()]), state.phase, [...matching, ...preservedManualTargets]);
    publishAreaTargets(desired, kind, document);
    return true;
  }

  function scanExistingAreaDocuments() {
    if (!phaseSceneCurrent() || !state.phase.autoAcquireAreas || state.phase?.targetType?.mode !== "area") return;
    // Foundry V14 uses RegionDocuments. DnD5e 6 records activity/item UUIDs;
    // legacy AbilityTemplate conversion carries them through origin instead.
    // Generic/module Regions retain the region selection method.
    for (const region of collectionContents(canvas?.scene?.regions)) {
      const phase = state.phase;
      const activityTemplate = areaActivityMatches(region, phase);
      const method = activityTemplate ? "template" : "region";
      if (phaseMatchesAreaDocument(method, region, null, { creating: false })) scheduleAreaTargetSync(method, region);
    }
  }

  function scheduleAreaTargetSync(kind, document) {
    if (!state.phase?.autoAcquireAreas || !currentAreaDocument(document)) return;
    const phase = state.phase;
    const key = areaDocumentKey(kind, document);
    if (state.areaSyncQueued.has(key)) return;
    const job = { document };
    state.areaSyncQueued.set(key, job);
    requestAnimationFrame(() => {
      if (state.phase !== phase || state.areaSyncQueued.get(key) !== job) return;
      state.areaSyncQueued.delete(key);
      if (!phase.autoAcquireAreas || !currentAreaDocument(document)
        || state.trackedAreaDocuments.get(key)?.document !== document) return;
      targetTokensInsideArea(kind, document);
    });
  }
  function areaMethodForRegion(region) {
    const phase = state.phase;
    const activityTemplate = Boolean(phase && areaActivityMatches(region, phase));
    return activityTemplate ? "template" : "region";
  }

  function onCreateRegion(region, _options, userId) {
    if (!state.phase?.autoAcquireAreas) return;
    const method = areaMethodForRegion(region);
    if (phaseMatchesAreaDocument(method, region, userId, { creating: true })) scheduleAreaTargetSync(method, region);
  }

  function onUpdateRegion(region) {
    if (!state.phase?.autoAcquireAreas || !currentAreaDocument(region)) return;
    const key = areaDocumentKey("region", region);
    const tracked = state.trackedAreaDocuments.get(key);
    if (tracked) {
      if (tracked.document !== region) return;
      scheduleAreaTargetSync(tracked.kind || areaMethodForRegion(region), region);
      return;
    }
    const method = areaMethodForRegion(region);
    if (phaseMatchesAreaDocument(method, region, null, { creating: false })) scheduleAreaTargetSync(method, region);
  }

  function onDeleteRegion(region) {
    if (!phaseSceneCurrent() || !state.phase.autoAcquireAreas || !sameSceneDocument(region)) return;
    const key = areaDocumentKey("region", region);
    if (state.trackedAreaDocuments.get(key)?.document !== region) return;
    const previousAreaTargets = allAreaTargetIds();
    const currentTargets = snapshotTargetIds();
    const preservedManualTargets = new Set(Array.from(currentTargets).filter(id => !previousAreaTargets.has(id)));
    state.trackedAreaDocuments.delete(key);
    state.areaTargetIds.delete(key);
    state.areaSyncQueued.delete(key);
    const desired = new Set([...preservedManualTargets, ...allAreaTargetIds()]);
    publishAreaTargets(desired, "region-delete", region);
  }

  function onUpdateToken(document, changes = {}) {
    if (!sameSceneDocument(document)) return;
    const token = document?.object ?? null;
    if (token) void refreshTargetIndicator(token);
    if (!active() || !state.phase.autoAcquireAreas || state.phase?.targetType?.mode !== "area" || !state.trackedAreaDocuments.size) return;
    const containmentChanged = ["x", "y", "elevation", "width", "height", "depth", "rotation", "shape", "hidden"]
      .some(key => Object.prototype.hasOwnProperty.call(changes ?? {}, key));
    if (!containmentChanged) return;
    onVisibilityChanged();
  }

  function onDeleteToken(document) {
    if (!sameSceneDocument(document)) return;
    const id = stringId(document?.id);
    if (id) destroyTargetIndicator(id, { restoreNative: false });
    if (!active()) return;
    if (!id) return;
    let changed = false;
    for (const ids of state.areaTargetIds.values()) changed = ids.delete(id) || changed;
    if (state.phase?.retainedTargetIds?.has?.(id)) {
      const retained = snapshotTargetIds();
      retained.delete(id);
      rememberTargets(retained);
      changed = true;
    }
    if (changed) notifyTargetsSettled("token-delete", { document });
  }

  function adoptAreaPreviewTargets(ids, activity) {
    const phase = state.phase;
    if (!phaseSceneCurrent() || !phase.autoAcquireAreas || phase.targetType.mode !== "area" || !nativeTargetsAttached()) return false;
    if (stringId(activity?.uuid) !== phase.activityUuid) return false;
    publishAreaTargets(new Set(ids), "area-preview");
    return true;
  }

  function targetExplicitArea(kind, document) {
    if (!currentAreaDocument(document) || state.phase.targetType.mode !== "area"
      || !state.phase.selectionMethods.has(kind)) return false;
    const key = areaDocumentKey(kind, document);
    if (!key || (state.trackedAreaDocuments.has(key) && state.trackedAreaDocuments.get(key).document !== document)) return false;
    state.trackedAreaDocuments.set(key, { kind, document });
    return targetTokensInsideArea(kind, document);
  }
  function targetRegion(region) { return targetExplicitArea("region", region); }
  function targetMeasuredTemplate(document) { return targetExplicitArea("template", document); }

  function onUpdateCombat(combat) {
    const phase = state.phase;
    const expiry = phase?.combatExpiry;
    if (!phase || !expiry || stringId(combat?.id) !== expiry.combatId) return false;
    if (!combat?.started) {
      void cancelPhase("combat-ended");
      return true;
    }
    const turnKey = combatTurnKey(combat);
    if (!turnKey || turnKey === expiry.currentTurnKey) return false;
    expiry.currentTurnKey = turnKey;
    if (!expiry.nextTurnKey) {
      // First transition after targeting begins: the next creature's turn has
      // just started. Preserve this workflow's logical targets, but release
      // ownership of game.user.targets so start-of-turn/self-target workflows
      // can use Foundry's single native target pool without being overwritten.
      expiry.nextTurnKey = turnKey;
      detachSnapshotFromNativeTargets();
      return false;
    }
    // The next transition means that creature's turn has ended. Target choice
    // alone no longer retires this deadline: only actually starting the roll /
    // action does. Otherwise the stale targeting phase and its targets are
    // cleared for this user at the end of the grace turn.
    if (phase.progress?.rollStarted) {
      phase.combatExpiry = null;
      return false;
    }
    clearTargets();
    void cancelPhase("next-combatant-turn-ended-without-roll");
    return true;
  }

  function onDeleteCombat(combat) {
    const expiry = state.phase?.combatExpiry;
    if (!expiry || stringId(combat?.id) !== expiry.combatId) return false;
    void cancelPhase("combat-ended");
    return true;
  }

  function onCanvasTearDown() {
    clearTargetIndicators();
    end({ restoreTool: false });
  }

  return {
    begin, end, active, phaseInfo, clearTargets, clearOrCancel, cancelPhase, markRollStarted, noteExplicitTargetState,
    attachSnapshotToNativeTargets, snapshotTargetIds, nativeTargetsAttached, handleKeyDown, handleKeyUp,
    onPointerDown, onPointerMove, onPointerUp, onPointerCancel, onContextMenu, onTargetToken,
    onCreateRegion, onUpdateRegion, onDeleteRegion, onUpdateToken, onDeleteToken, onVisibilityChanged,
    onUpdateCombat, onDeleteCombat,
    targetRegion, targetMeasuredTemplate, adoptAreaPreviewTargets,
    refreshTargetIndicators, onTokenDrawOrRefresh, onCanvasReady,
    onCanvasTearDown, selectedTargetIds
  };
}
