// Scene overlay subsystem: current/next combat turn indicators.
// Foundry hook routing remains centralized in main.js.

export const TURN_INDICATOR_SETTINGS = Object.freeze({
  currentImage: "currentTurnIndicatorImage",
  currentColor: "currentTurnIndicatorColor",
  nextImage: "nextTurnIndicatorImage",
  nextColor: "nextTurnIndicatorColor"
});

export const TURN_INDICATOR_DEFAULTS = Object.freeze({
  currentImage: "modules/dio-combat-hud/assets/turn/current.svg",
  currentColor: "#6cb063",
  nextImage: "modules/dio-combat-hud/assets/turn/next.svg",
  nextColor: "#deb378"
});

function text(value) { return String(value ?? "").trim(); }
function tokenId(token) { return text(token?.id ?? token?.document?.id); }
function combatantId(combatant) { return text(combatant?.id ?? combatant?._id); }
function validColor(value, fallback) {
  const color = text(value);
  return /^#[0-9a-f]{6}$/i.test(color) ? color : fallback;
}
function tint(value, fallback) { return Number.parseInt(validColor(value, fallback).slice(1), 16); }

export function createTurnIndicatorOverlay(deps = {}) {
  const { MODULE_ID, moduleSetting } = deps;
  const state = {
    records: new Map(),
    textures: new Map(),
    desired: { current: "", next: "" },
    nativeCurrentMarker: null,
    primarySpriteClass: null,
    primaryApiUnavailable: false,
    animationTicker: null,
    animationCallback: null,
    animationStartedAt: 0,
    generation: 0
  };

  function setting(key, fallback) {
    try { return moduleSetting?.(key, fallback) ?? fallback; }
    catch (_error) { return fallback; }
  }

  function settings() {
    return {
      current: {
        image: text(setting(TURN_INDICATOR_SETTINGS.currentImage, TURN_INDICATOR_DEFAULTS.currentImage)) || TURN_INDICATOR_DEFAULTS.currentImage,
        color: validColor(setting(TURN_INDICATOR_SETTINGS.currentColor, TURN_INDICATOR_DEFAULTS.currentColor), TURN_INDICATOR_DEFAULTS.currentColor)
      },
      next: {
        image: text(setting(TURN_INDICATOR_SETTINGS.nextImage, TURN_INDICATOR_DEFAULTS.nextImage)) || TURN_INDICATOR_DEFAULTS.nextImage,
        color: validColor(setting(TURN_INDICATOR_SETTINGS.nextColor, TURN_INDICATOR_DEFAULTS.nextColor), TURN_INDICATOR_DEFAULTS.nextColor)
      }
    };
  }

  function activeCombat() {
    const combat = game?.combat ?? null;
    if (!combat?.started || combat.turn == null) return null;
    const sceneId = text(combat?.scene?.id ?? combat?.sceneId);
    const canvasSceneId = text(canvas?.scene?.id);
    if (sceneId && canvasSceneId && sceneId !== canvasSceneId) return null;
    return combat;
  }

  function combatantVisible(combatant, token) {
    if (!combatant || !token || token.destroyed || !token.parent) return false;
    if (game?.user?.isGM) return true;
    if (combatant.hidden === true || token?.document?.hidden === true) return false;
    // Token#isVisible is Foundry's semantic visibility for the current user. It
    // includes vision/detection modes (including Invisible/See Invisibility),
    // whereas PIXI.visible only describes renderer presentation and can leak a
    // hidden creature's position through our turn overlays.
    try { if (token.isVisible === false || token.renderable === false) return false; }
    catch (_error) { /* Fall through. */ }
    return true;
  }

  function rawTokenForCombatant(combatant) {
    if (!combatant) return null;
    const direct = combatant?.token?.object;
    if (direct) return direct;
    const id = text(combatant?.tokenId ?? combatant?.token?.id ?? combatant?.token?._id);
    return id ? (canvas?.tokens?.get?.(id) ?? null) : null;
  }

  function tokenForCombatant(combatant) {
    const token = rawTokenForCombatant(combatant);
    return combatantVisible(combatant, token) ? token : null;
  }

  function skipDefeated() {
    try { return Boolean(CONFIG?.Combat?.settings?.skipDefeated); }
    catch (_error) { return false; }
  }

  function combatantPair() {
    const combat = activeCombat();
    if (!combat) return { current: null, next: null };
    const turns = Array.from(combat.turns ?? []).filter(Boolean);
    const current = combat.combatant ?? turns[Number(combat.turn)] ?? null;
    if (!current || turns.length < 2) return { current, next: null };

    let index = turns.findIndex(entry => combatantId(entry) === combatantId(current));
    if (index < 0) index = Number.isInteger(Number(combat.turn)) ? Number(combat.turn) : -1;
    if (index < 0 || index >= turns.length) return { current, next: null };

    const shouldSkipDefeated = skipDefeated();
    let next = null;
    for (let offset = 1; offset < turns.length; offset += 1) {
      const candidate = turns[(index + offset) % turns.length];
      if (!candidate) continue;
      if (shouldSkipDefeated && candidate.defeated) continue;
      next = candidate;
      break;
    }
    return { current, next };
  }

  function restoreNativeCurrentMarker() {
    const record = state.nativeCurrentMarker;
    if (!record) return;
    try {
      if (record.marker && !record.marker.destroyed) record.marker.renderable = record.renderable;
    } catch (_error) { /* Core may already have destroyed the marker. */ }
    state.nativeCurrentMarker = null;
  }

  function hideNativeCurrentMarker(token) {
    const marker = token?.turnMarker;
    if (!marker) {
      restoreNativeCurrentMarker();
      return;
    }
    if (state.nativeCurrentMarker?.marker !== marker) {
      restoreNativeCurrentMarker();
      state.nativeCurrentMarker = { token, marker, renderable: marker.renderable !== false };
    }
    marker.renderable = false;
  }

  function reducedMotionPreferred() {
    try { return Boolean(globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches); }
    catch (_error) { return false; }
  }

  function stopAnimationTicker() {
    const ticker = state.animationTicker;
    const callback = state.animationCallback;
    if (ticker && callback) {
      try { ticker.remove?.(callback); }
      catch (_error) { /* Ticker may already be destroyed with the canvas. */ }
    }
    state.animationTicker = null;
    state.animationCallback = null;
    state.animationStartedAt = 0;
  }

  function applyIndicatorPulse(record, elapsedMs) {
    if (!record?.sprite || record.sprite.destroyed) return;
    const baseScale = Number(record.baseScale);
    if (!Number.isFinite(baseScale) || baseScale <= 0) return;
    const role = record.role === "current" ? "current" : "next";
    const amplitude = role === "current" ? 0.055 : 0.04;
    const periodMs = role === "current" ? 1800 : 2200;
    const phase = role === "current" ? 0 : Math.PI * 0.35;
    const pulse = reducedMotionPreferred()
      ? 1
      : 1 + (Math.sin(((elapsedMs / periodMs) * Math.PI * 2) + phase) * amplitude);
    record.sprite.scale?.set?.(baseScale * pulse);
    if (record.mode === "primary") {
      record.sprite.updateCanvasTransform?.();
      if (canvas?.primary) canvas.primary.renderDirty = true;
    }
  }

  function ensureAnimationTicker() {
    if (state.animationCallback || state.records.size === 0) return;
    const ticker = canvas?.app?.ticker ?? globalThis.PIXI?.Ticker?.shared ?? null;
    if (!ticker?.add) return;
    state.animationTicker = ticker;
    state.animationStartedAt = globalThis.performance?.now?.() ?? Date.now();
    state.animationCallback = () => {
      if (state.records.size === 0) {
        stopAnimationTicker();
        return;
      }
      const now = globalThis.performance?.now?.() ?? Date.now();
      const elapsedMs = Math.max(0, now - state.animationStartedAt);
      for (const record of state.records.values()) applyIndicatorPulse(record, elapsedMs);
    };
    ticker.add(state.animationCallback);
  }

  function destroyRecord(role) {
    const record = state.records.get(role);
    if (record?.sprite) {
      const wasPrimary = record.mode === "primary" && record.sprite.parent === canvas?.primary;
      try { record.sprite.parent?.removeChild?.(record.sprite); }
      catch (_error) { /* Already detached with the Token or PrimaryCanvasGroup. */ }
      if (wasPrimary && canvas?.primary) canvas.primary.renderDirty = true;
      try { record.sprite.destroy?.({ children: true, texture: false, textureSource: false }); }
      catch (_error) { try { record.sprite.destroy?.(); } catch (_ignored) { /* noop */ } }
    }
    state.records.delete(role);
    if (state.records.size === 0) stopAnimationTicker();
    if (role === "current") restoreNativeCurrentMarker();
  }

  function primaryIndicatorSpriteClass() {
    if (state.primarySpriteClass) return state.primarySpriteClass;
    if (state.primaryApiUnavailable) return null;
    const mixin = globalThis.foundry?.canvas?.primary?.PrimaryCanvasObjectMixin;
    const Sprite = globalThis.PIXI?.Sprite;
    const primary = canvas?.primary;
    if (typeof mixin !== "function" || typeof Sprite !== "function" || !primary?.addChild) {
      state.primaryApiUnavailable = true;
      return null;
    }
    const PrimarySprite = mixin(Sprite);
    state.primarySpriteClass = class DioTurnIndicatorPrimarySprite extends PrimarySprite {
      constructor(texture, token) {
        super(texture);
        this.dioToken = token;
      }

      get elevation() {
        const meshElevation = Number(this.dioToken?.mesh?.elevation);
        if (Number.isFinite(meshElevation)) return meshElevation;
        const documentElevation = Number(this.dioToken?.document?.elevation);
        return Number.isFinite(documentElevation) ? documentElevation : 0;
      }

      get sortLayer() {
        const tokenLayer = Number(globalThis.foundry?.canvas?.groups?.PrimaryCanvasGroup?.SORT_LAYERS?.TOKENS);
        return Number.isFinite(tokenLayer) ? tokenLayer - 1 : 699;
      }

      get sort() {
        const value = Number(this.dioToken?.mesh?.sort);
        return Number.isFinite(value) ? value : 0;
      }

      get zIndex() {
        const value = Number(this.dioToken?.mesh?.zIndex);
        return Number.isFinite(value) ? value : 0;
      }
    };
    return state.primarySpriteClass;
  }

  function createIndicatorSprite(texture, token) {
    const PrimarySprite = primaryIndicatorSpriteClass();
    if (PrimarySprite) {
      try {
        const sprite = new PrimarySprite(texture, token);
        canvas.primary.addChild(sprite);
        canvas.primary.sortChildren?.();
        canvas.primary.renderDirty = true;
        return { sprite, mode: "primary" };
      } catch (error) {
        console.warn(`${MODULE_ID} | Failed to attach turn indicator below the Token mesh; using Token-local fallback.`, error);
        state.primaryApiUnavailable = true;
      }
    }

    const Sprite = globalThis.PIXI?.Sprite;
    if (typeof Sprite !== "function") return null;
    const sprite = new Sprite(texture);
    token.addChild?.(sprite);
    return { sprite, mode: "token" };
  }

  function positionIndicator(role, token, sprite, mode = "token") {
    if (!token || !sprite) return;
    const width = Math.max(1, Number(token.w) || Number(token.width) || 1);
    const height = Math.max(1, Number(token.h) || Number(token.height) || 1);
    const footprint = Math.max(width, height);
    const size = footprint * (role === "current" ? 1.28 : 1.18);
    const textureWidth = Math.max(1, Number(sprite.texture?.width) || size);
    const textureHeight = Math.max(1, Number(sprite.texture?.height) || size);
    const scale = size / Math.max(textureWidth, textureHeight);
    sprite.anchor?.set?.(0.5);
    if (mode === "primary") {
      const center = token.center ?? {
        x: (Number(token.x) || 0) + (width / 2),
        y: (Number(token.y) || 0) + (height / 2)
      };
      sprite.position?.set?.(Number(center.x) || 0, Number(center.y) || 0);
      sprite.scale?.set?.(scale);
      sprite.updateCanvasTransform?.();
      if (canvas?.primary) canvas.primary.renderDirty = true;
      return scale;
    }
    sprite.position?.set?.(width / 2, height / 2);
    sprite.scale?.set?.(scale);
    return scale;
  }

  function loadTexture(path, fallback) {
    const wanted = text(path) || fallback;
    if (state.textures.has(wanted)) return state.textures.get(wanted);
    const loader = globalThis.PIXI?.Assets?.load;
    if (typeof loader !== "function") return Promise.resolve(null);
    const promise = Promise.resolve(loader.call(globalThis.PIXI.Assets, wanted)).catch(async error => {
      console.warn(`${MODULE_ID} | Failed to load turn indicator image: ${wanted}`, error);
      if (wanted === fallback) return null;
      try { return await globalThis.PIXI.Assets.load(fallback); }
      catch (fallbackError) {
        console.warn(`${MODULE_ID} | Failed to load fallback turn indicator: ${fallback}`, fallbackError);
        return null;
      }
    });
    state.textures.set(wanted, promise);
    return promise;
  }

  async function renderRole(role, token, roleSettings, generation) {
    const id = tokenId(token);
    if (!id || state.desired[role] !== id) {
      destroyRecord(role);
      return false;
    }
    const fallback = role === "current" ? TURN_INDICATOR_DEFAULTS.currentImage : TURN_INDICATOR_DEFAULTS.nextImage;
    const fallbackColor = role === "current" ? TURN_INDICATOR_DEFAULTS.currentColor : TURN_INDICATOR_DEFAULTS.nextColor;
    const texture = await loadTexture(roleSettings.image, fallback);
    if (generation !== state.generation || state.desired[role] !== id || !token?.parent || token.destroyed) return false;
    // Visibility can change while an async texture is loading. Re-check before
    // attaching the sprite so a stale render cannot briefly reveal an unseen
    // hostile/neutral Token.
    if (!game?.user?.isGM) {
      try {
        if (token.isVisible === false || token.document?.hidden === true) {
          destroyRecord(role);
          if (role === "current") hideNativeCurrentMarker(token);
          return false;
        }
      } catch (_error) {}
    }
    if (!texture || !globalThis.PIXI?.Sprite) {
      destroyRecord(role);
      return false;
    }

    let record = state.records.get(role);
    const recordAttached = record?.mode === "primary"
      ? record.sprite?.parent === canvas?.primary
      : record?.sprite?.parent === token;
    if (!record || record.token !== token || record.image !== roleSettings.image || !recordAttached) {
      destroyRecord(role);
      const created = createIndicatorSprite(texture, token);
      if (!created?.sprite) return false;
      const { sprite, mode } = created;
      sprite.name = `dio-${role}-turn-indicator`;
      sprite.eventMode = "none";
      sprite.interactive = false;
      record = { role, token, sprite, image: roleSettings.image, mode };
      state.records.set(role, record);
    } else if (record.sprite.texture !== texture) record.sprite.texture = texture;

    record.sprite.tint = tint(roleSettings.color, fallbackColor);
    record.sprite.alpha = 1;
    record.sprite.visible = true;
    record.baseScale = positionIndicator(role, token, record.sprite, record.mode);
    ensureAnimationTicker();
    const now = globalThis.performance?.now?.() ?? Date.now();
    applyIndicatorPulse(record, Math.max(0, now - (state.animationStartedAt || now)));
    if (role === "current") hideNativeCurrentMarker(token);
    return true;
  }

  function refresh({ reloadTextures = false } = {}) {
    if (reloadTextures) state.textures.clear();
    const generation = ++state.generation;
    const pair = combatantPair();
    const rawCurrentToken = rawTokenForCombatant(pair.current);
    const currentCombatantHidden = !game?.user?.isGM && pair.current?.hidden === true;
    const currentToken = currentCombatantHidden ? null : tokenForCombatant(pair.current);
    // Do not expose turn-order information past a combatant explicitly hidden
    // from this user's Combat Tracker.
    const nextToken = currentCombatantHidden ? null : tokenForCombatant(pair.next);
    const currentId = tokenId(currentToken);
    const nextId = tokenId(nextToken);

    state.desired.current = currentId;
    // A one-token combat or duplicate Combatant token should never stack both indicators.
    state.desired.next = nextId && nextId !== currentId ? nextId : "";

    if (!state.desired.current) destroyRecord("current");
    if (!state.desired.next) destroyRecord("next");

    // Dio must not accidentally re-expose Foundry's native current-turn marker
    // when our custom current marker is intentionally absent because the Token
    // is hidden or not detectable by this player.
    if (!game?.user?.isGM && rawCurrentToken && !combatantVisible(pair.current, rawCurrentToken)) {
      hideNativeCurrentMarker(rawCurrentToken);
    }

    const configured = settings();
    if (state.desired.current) void renderRole("current", currentToken, configured.current, generation);
    if (state.desired.next) void renderRole("next", nextToken, configured.next, generation);
  }

  function clear() {
    stopAnimationTicker();
    state.generation += 1;
    state.desired.current = "";
    state.desired.next = "";
    destroyRecord("current");
    destroyRecord("next");
    restoreNativeCurrentMarker();
  }

  function onTokenDrawOrRefresh(token) {
    const id = tokenId(token);
    if (!id) return;
    if (state.desired.current === id || state.desired.next === id) refresh();
  }

  function onTokenDeleted(token) {
    const id = tokenId(token);
    if (!id) return;
    for (const role of ["current", "next"]) {
      if (state.desired[role] === id || tokenId(state.records.get(role)?.token) === id) destroyRecord(role);
    }
    refresh();
  }

  function onCanvasReady() {
    state.primaryApiUnavailable = false;
    state.primarySpriteClass = null;
    refresh({ reloadTextures: true });
  }
  function onCanvasTearDown() {
    clear();
    state.textures.clear();
    state.primarySpriteClass = null;
    state.primaryApiUnavailable = false;
  }

  return Object.freeze({
    refresh,
    clear,
    onTokenDrawOrRefresh,
    onTokenDeleted,
    onCanvasReady,
    onCanvasTearDown
  });
}
