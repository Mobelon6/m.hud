// Token-highlighting subsystem: replaces Foundry's rectangular Token border with
// a live alpha-silhouette outline for hover/control/TokenHUD/Alt highlight states.
// It also owns suppression/restoration of native nameplates/resource bars while
// the replacement hover/Alt presentation is active. Foundry hook routing stays in main.js.

export function createTokenHighlightingSubsystem(deps) {
  const { MODULE_ID, moduleSetting } = deps;

  const state = {
    altActive: false,
    outlines: new Map(),
    nativeBorders: new Map(),
    nativeDecorations: new Map(),
    warnedOutlineFilter: false
  };

  function enabled() {
    return Boolean(moduleSetting("customAltTokenHud", false));
  }

  function tokenId(token) {
    return String(token?.id ?? token?.document?.id ?? "");
  }

  function resolvePlaceable(tokenOrDocument) {
    if (!tokenOrDocument) return null;
    if (tokenOrDocument.mesh && tokenOrDocument.document) return tokenOrDocument;
    const id = String(tokenOrDocument.id ?? tokenOrDocument._id ?? "");
    return id ? (canvas?.tokens?.get?.(id) ?? null) : null;
  }

  function tokenVisible(token) {
    if (!token || token.destroyed || !token.mesh) return false;
    if (token.renderable === false || token.mesh.visible === false) return false;
    if (game.user?.isGM) return token.visible !== false;
    if (token.document?.hidden) return false;
    try { return token.isVisible !== false; }
    catch (_error) { return true; }
  }

  function dispositionColor(token) {
    const disposition = Number(token?.document?.disposition ?? CONST.TOKEN_DISPOSITIONS?.NEUTRAL ?? 0);
    if (disposition === Number(CONST.TOKEN_DISPOSITIONS?.NEUTRAL ?? 0)) return 0xFFFFFF;
    try {
      const resolved = Number(token?.getDispositionColor?.());
      if (Number.isFinite(resolved)) return resolved >>> 0;
    } catch (_error) {}
    const colors = CONFIG?.Canvas?.dispositionColors ?? {};
    const dispositions = CONST.TOKEN_DISPOSITIONS ?? {};
    const key = disposition === Number(dispositions.FRIENDLY ?? 1) ? "FRIENDLY"
      : disposition === Number(dispositions.HOSTILE ?? -1) ? "HOSTILE"
        : disposition === Number(dispositions.SECRET ?? -2) ? "SECRET"
          : "NEUTRAL";
    const fallback = Number(colors[key]);
    return Number.isFinite(fallback) ? fallback >>> 0 : 0xFFFFFF;
  }

  function colorVector(color) {
    const value = Number(color) >>> 0;
    return [((value >> 16) & 0xFF) / 255, ((value >> 8) & 0xFF) / 255, (value & 0xFF) / 255];
  }

  function createOutlineFilter(color = 0xFFFFFF) {
    const Filter = globalThis.PIXI?.Filter;
    if (!Filter) return null;
    const fragment = `
      varying vec2 vTextureCoord;
      uniform sampler2D uSampler;
      uniform vec4 inputSize;
      uniform float outlineSize;
      uniform float outlineAlpha;
      uniform vec3 outlineColor;

      float sampleAlpha(vec2 uv) {
        return texture2D(uSampler, clamp(uv, vec2(0.0), vec2(1.0))).a;
      }

      void main(void) {
        vec4 base = texture2D(uSampler, vTextureCoord);
        vec2 px = inputSize.zw * outlineSize;
        vec2 softPx = px * 1.9;
        float nearA = 0.0;
        float farA = 0.0;

        nearA = max(nearA, sampleAlpha(vTextureCoord + vec2( px.x, 0.0)));
        nearA = max(nearA, sampleAlpha(vTextureCoord + vec2(-px.x, 0.0)));
        nearA = max(nearA, sampleAlpha(vTextureCoord + vec2(0.0,  px.y)));
        nearA = max(nearA, sampleAlpha(vTextureCoord + vec2(0.0, -px.y)));
        nearA = max(nearA, sampleAlpha(vTextureCoord + vec2( px.x,  px.y) * 0.72));
        nearA = max(nearA, sampleAlpha(vTextureCoord + vec2(-px.x,  px.y) * 0.72));
        nearA = max(nearA, sampleAlpha(vTextureCoord + vec2( px.x, -px.y) * 0.72));
        nearA = max(nearA, sampleAlpha(vTextureCoord + vec2(-px.x, -px.y) * 0.72));

        farA = max(farA, sampleAlpha(vTextureCoord + vec2( softPx.x, 0.0)));
        farA = max(farA, sampleAlpha(vTextureCoord + vec2(-softPx.x, 0.0)));
        farA = max(farA, sampleAlpha(vTextureCoord + vec2(0.0,  softPx.y)));
        farA = max(farA, sampleAlpha(vTextureCoord + vec2(0.0, -softPx.y)));
        farA = max(farA, sampleAlpha(vTextureCoord + vec2( softPx.x,  softPx.y) * 0.72));
        farA = max(farA, sampleAlpha(vTextureCoord + vec2(-softPx.x,  softPx.y) * 0.72));
        farA = max(farA, sampleAlpha(vTextureCoord + vec2( softPx.x, -softPx.y) * 0.72));
        farA = max(farA, sampleAlpha(vTextureCoord + vec2(-softPx.x, -softPx.y) * 0.72));

        float hardEdge = clamp(nearA - base.a, 0.0, 1.0);
        float softEdge = clamp(farA - max(base.a, nearA * 0.35), 0.0, 1.0);
        float glow = clamp((hardEdge * 0.92) + (softEdge * 0.38), 0.0, 1.0) * outlineAlpha;
        vec4 outline = vec4(outlineColor * glow, glow);
        gl_FragColor = base + outline * (1.0 - base.a);
      }
    `;
    try {
      const filter = new Filter(undefined, fragment, {
        outlineSize: 2.35,
        outlineAlpha: 0.96,
        outlineColor: colorVector(color)
      });
      filter.padding = 9;
      filter.autoFit = true;
      filter._dioCombatHudAltOutline = true;
      return filter;
    } catch (error) {
      if (!state.warnedOutlineFilter) {
        state.warnedOutlineFilter = true;
        console.warn(`${MODULE_ID} | Unable to create the custom token alpha-outline filter`, error);
      }
      return null;
    }
  }

  function detachOutlineRecord(record) {
    if (!record) return;
    const mesh = record.mesh;
    const filter = record.filter;
    if (mesh && filter) {
      const current = Array.isArray(mesh.filters) ? mesh.filters.filter(Boolean) : [];
      const next = current.filter(candidate => candidate !== filter);
      mesh.filters = next.length ? next : null;
    }
    try { filter?.destroy?.(); }
    catch (_error) {}
    record.filter = null;
    record.mesh = null;
  }

  function hideNativeBorder(token) {
    if (!token || token.destroyed) return;
    const id = tokenId(token);
    const border = token?.border;
    if (!id || !border) return;
    let record = state.nativeBorders.get(id);
    if (!record || record.border !== border) {
      if (record?.border && record.border !== border) {
        try { record.border.renderable = record.renderable; }
        catch (_error) {}
      }
      record = { token, border, renderable: border.renderable !== false };
      state.nativeBorders.set(id, record);
    } else record.token = token;
    try { border.renderable = false; }
    catch (_error) {}
    try { border.visible = false; }
    catch (_error) {}
  }

  function restoreNativeBorder(tokenOrId) {
    const id = typeof tokenOrId === "string" ? tokenOrId : tokenId(tokenOrId);
    if (!id) return;
    const record = state.nativeBorders.get(id);
    if (!record) return;
    state.nativeBorders.delete(id);
    const token = typeof tokenOrId === "string" ? record.token : (tokenOrId ?? record.token);
    try { if (record.border) record.border.renderable = record.renderable; }
    catch (_error) {}
    try { token?.renderFlags?.set?.({ refreshBorder: true, refreshVisibility: true }); }
    catch (_error) {}
  }

  function hideAllNativeBorders() {
    if (!enabled()) return;
    for (const token of canvas?.tokens?.placeables ?? []) hideNativeBorder(token);
  }

  function restoreAllNativeBorders() {
    for (const id of [...state.nativeBorders.keys()]) restoreNativeBorder(id);
  }

  function suppressNativeDecorations(token) {
    if (!token || token.destroyed) return;
    const id = tokenId(token);
    if (!id) return;
    const nameplate = token?.nameplate ?? null;
    const bars = token?.bars ?? null;
    let record = state.nativeDecorations.get(id);
    if (!record || record.nameplate !== nameplate || record.bars !== bars) {
      if (record) {
        try { if (record.nameplate) record.nameplate.renderable = record.nameplateRenderable; } catch (_error) {}
        try { if (record.bars) record.bars.renderable = record.barsRenderable; } catch (_error) {}
      }
      record = {
        token, nameplate, bars,
        nameplateRenderable: nameplate?.renderable !== false,
        barsRenderable: bars?.renderable !== false
      };
      state.nativeDecorations.set(id, record);
    } else record.token = token;
    try { if (nameplate) { nameplate.renderable = false; nameplate.visible = false; } } catch (_error) {}
    try { if (bars) { bars.renderable = false; bars.visible = false; } } catch (_error) {}
  }

  function restoreNativeDecorations(tokenOrId) {
    const id = typeof tokenOrId === "string" ? tokenOrId : tokenId(tokenOrId);
    if (!id) return;
    const record = state.nativeDecorations.get(id);
    if (!record) return;
    state.nativeDecorations.delete(id);
    try { if (record.nameplate) record.nameplate.renderable = record.nameplateRenderable; } catch (_error) {}
    try { if (record.bars) record.bars.renderable = record.barsRenderable; } catch (_error) {}
  }

  function restoreAllNativeDecorations() {
    for (const id of [...state.nativeDecorations.keys()]) restoreNativeDecorations(id);
  }

  function restoreNative(token) {
    if (!token || token.destroyed) return;
    restoreNativeDecorations(token);
    try {
      token.renderFlags?.set?.({
        refreshBorder: true,
        refreshNameplate: true,
        refreshBars: true,
        refreshVisibility: true
      });
    } catch (_error) {}
    const run = () => {
      if (enabled()) hideNativeBorder(token);
      else restoreNativeBorder(token);
    };
    if (typeof requestAnimationFrame === "function") requestAnimationFrame(run);
    else queueMicrotask(run);
  }

  function ensureOutline(token, reason = "alt") {
    if (!enabled() || !tokenVisible(token)) return null;
    const id = tokenId(token);
    if (!id) return null;
    const mesh = token.mesh;
    const color = dispositionColor(token);
    let record = state.outlines.get(id);
    if (!record) {
      record = { token, mesh: null, filter: null, color: null, reasons: new Set() };
      state.outlines.set(id, record);
    }
    record.token = token;
    record.reasons.add(reason);
    if (!record.filter || record.mesh !== mesh || record.color !== color) {
      detachOutlineRecord(record);
      const filter = createOutlineFilter(color);
      if (filter) {
        const current = Array.isArray(mesh.filters) ? mesh.filters.filter(Boolean) : [];
        mesh.filters = [...current, filter];
        record.filter = filter;
        record.mesh = mesh;
        record.color = color;
      }
    }
    hideNativeBorder(token);
    return record;
  }

  function releaseOutline(tokenOrId, reason = "alt") {
    const token = typeof tokenOrId === "string" ? null : tokenOrId;
    const id = typeof tokenOrId === "string" ? tokenOrId : tokenId(tokenOrId);
    if (!id) return;
    const record = state.outlines.get(id);
    if (!record) return;
    record.reasons.delete(reason);
    if (record.reasons.size) {
      hideNativeBorder(record.token);
      return;
    }
    detachOutlineRecord(record);
    state.outlines.delete(id);
    restoreNative(token ?? record.token);
  }

  function clearOutlines() {
    for (const [id, record] of [...state.outlines]) {
      detachOutlineRecord(record);
      state.outlines.delete(id);
      restoreNative(record.token);
    }
  }

  function refreshOutline(tokenOrDocument) {
    const token = resolvePlaceable(tokenOrDocument);
    const id = tokenId(token);
    const record = id ? state.outlines.get(id) : null;
    if (!token || !record?.reasons?.size) return;
    const reasons = [...record.reasons];
    detachOutlineRecord(record);
    record.color = null;
    record.reasons.clear();
    for (const reason of reasons) ensureOutline(token, reason);
  }

  function hudTokenId() {
    const hud = canvas?.hud?.token;
    if (!hud?.rendered || !hud?.object) return "";
    return tokenId(resolvePlaceable(hud.object) ?? hud.object);
  }

  function syncOutlineReasons(tokenOrDocument) {
    const token = resolvePlaceable(tokenOrDocument);
    if (!token) return;
    const id = tokenId(token);
    if (!id) return;

    if (!enabled()) {
      for (const reason of ["hover", "control", "hud", "alt"]) releaseOutline(token, reason);
      restoreNativeBorder(token);
      restoreNativeDecorations(token);
      return;
    }

    hideNativeBorder(token);
    const wanted = new Set();
    if (token.hover) wanted.add("hover");
    if (token.controlled) wanted.add("control");
    if (hudTokenId() === id) wanted.add("hud");
    if (state.altActive && tokenVisible(token)) wanted.add("alt");

    const record = state.outlines.get(id);
    for (const reason of ["hover", "control", "hud", "alt"]) {
      if (wanted.has(reason)) ensureOutline(token, reason);
      else if (record?.reasons?.has(reason)) releaseOutline(token, reason);
    }

    if ((state.altActive && tokenVisible(token)) || token.hover) suppressNativeDecorations(token);
    else restoreNativeDecorations(token);
  }

  function syncAllOutlineReasons() {
    if (!enabled()) {
      clearOutlines();
      restoreAllNativeBorders();
      restoreAllNativeDecorations();
      return;
    }
    hideAllNativeBorders();
    for (const token of canvas?.tokens?.placeables ?? []) syncOutlineReasons(token);
  }

  function onHighlight(active) {
    state.altActive = Boolean(active);
    if (!enabled()) {
      if (!active) syncAllOutlineReasons();
      return;
    }
    syncAllOutlineReasons();
  }

  function onHover(token, hovered) {
    if (!enabled()) return;
    const placeable = resolvePlaceable(token) ?? token;
    if (!placeable) return;
    hideNativeBorder(placeable);
    if (hovered) {
      if (!tokenVisible(placeable)) return;
      suppressNativeDecorations(placeable);
      ensureOutline(placeable, "hover");
    } else {
      releaseOutline(placeable, "hover");
      if (state.altActive && tokenVisible(placeable)) suppressNativeDecorations(placeable);
      else restoreNativeDecorations(placeable);
    }
  }

  function onControl(token, controlled) {
    if (!enabled()) return;
    const placeable = resolvePlaceable(token) ?? token;
    hideNativeBorder(placeable);
    if (controlled) ensureOutline(placeable, "control");
    else releaseOutline(placeable, "control");
    queueMicrotask(() => syncOutlineReasons(placeable));
  }

  function onRenderHud(app) {
    if (!enabled()) return;
    const token = resolvePlaceable(app?.object);
    if (!token) return;
    hideNativeBorder(token);
    ensureOutline(token, "hud");
    queueMicrotask(() => syncOutlineReasons(token));
  }

  function onCloseHud(app) {
    const token = resolvePlaceable(app?.object);
    if (!token) return;
    releaseOutline(token, "hud");
    if (enabled()) {
      hideNativeBorder(token);
      queueMicrotask(() => syncOutlineReasons(token));
    }
  }

  function onTokenDrawOrRefresh(token) {
    if (enabled()) {
      hideNativeBorder(token);
      if ((state.altActive && tokenVisible(token)) || token?.hover) suppressNativeDecorations(token);
      else restoreNativeDecorations(token);
    }
    refreshOutline(token);
    syncOutlineReasons(token);
  }

  function onTokenDeleted(token) {
    const id = tokenId(token);
    if (!id) return;
    const outline = state.outlines.get(id);
    if (outline) detachOutlineRecord(outline);
    state.outlines.delete(id);
    state.nativeBorders.delete(id);
    state.nativeDecorations.delete(id);
  }

  function onCanvasReady() {
    state.altActive = false;
    clearOutlines();
    if (typeof requestAnimationFrame === "function") requestAnimationFrame(() => syncAllOutlineReasons());
    else queueMicrotask(() => syncAllOutlineReasons());
  }

  function onCanvasTearDown() {
    state.altActive = false;
    clearOutlines();
    restoreAllNativeBorders();
    restoreAllNativeDecorations();
  }

  function syncSetting() {
    if (!enabled()) {
      state.altActive = false;
      clearOutlines();
      restoreAllNativeBorders();
      restoreAllNativeDecorations();
      return;
    }
    syncAllOutlineReasons();
  }

  return Object.freeze({
    enabled,
    tokenId,
    resolvePlaceable,
    tokenVisible,
    createOutlineFilter,
    hideNativeBorder,
    restoreNativeBorder,
    restoreAllNativeBorders,
    suppressNativeDecorations,
    restoreNativeDecorations,
    restoreAllNativeDecorations,
    ensureOutline,
    releaseOutline,
    clearOutlines,
    refreshOutline,
    syncOutlineReasons,
    syncAllOutlineReasons,
    onHighlight,
    onHover,
    onControl,
    onRenderHud,
    onCloseHud,
    onTokenDrawOrRefresh,
    onTokenDeleted,
    onCanvasReady,
    onCanvasTearDown,
    syncSetting,
    isAltActive: () => state.altActive
  });
}
