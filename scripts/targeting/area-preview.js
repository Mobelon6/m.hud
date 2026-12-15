// Public placement boundaries only: RegionLayer callbacks (V14) and the
// DnD5e 6 TemplatePlacement plus legacy AbilityTemplate.drawPreview/refresh.
// No input handlers replaced.
import { createAreaVolumeGeometry } from "./area-volume.js";

export function createAreaPreviewTargeting({ getContext = () => null, onTargetsChanged = () => {}, onConfirmArea = () => {},
  geometry = createAreaVolumeGeometry() } = {}) {
  let regionPlacement = null;
  const wrappedLayers = new WeakSet();
  const wheelCleanups = new Set();
  const activeStates = new Set();
  let confirmed = null;
  let sceneGeneration = 0;

  // Capture only the wheel over the canvas while a public placement call is
  // pending. AbilityTemplate assigns view.onwheel privately; no replacement of
  // that handler is necessary, and allowRotation=false regions still work.
  function bindElevationWheel(state, currentArea) {
    let label = null;
    const view = canvas?.app?.view ?? canvas?.app?.canvas;
    const handler = event => {
      if (!state.valid() || !event.shiftKey || event.ctrlKey || event.metaKey || event.altKey || !event.deltaY) return;
      if (!view || (event.target !== view && !view.contains?.(event.target))) return;
      const area = currentArea();
      const doc = area?.document;
      if (!doc?.updateSource || area.object?.destroyed) return;
      const configured = Number(canvas?.grid?.distance ?? canvas?.scene?.grid?.distance);
      const step = Number.isFinite(configured) && configured > 0 ? configured : 1;
      const delta = event.deltaY < 0 ? step : -step;
      const elevation = doc.elevation;
      const volume = geometry.prepare(doc, state.activity, area.object, area.shape);
      let update, displayed;
      if (elevation && typeof elevation === "object") {
        const finite = value => value != null && Number.isFinite(Number(value));
        const bottom = finite(elevation.bottom) ? Number(elevation.bottom) + delta : null;
        const top = finite(elevation.top) ? Number(elevation.top) + delta : null;
        // A vertically unbounded area has no origin to move. The first wheel
        // gesture establishes its lower boundary at the viewed level; its open
        // upper boundary remains open. Finite ranges preserve their thickness.
        const levelBottom = Number(canvas?.level?.elevation?.bottom ?? 0);
        const base = Number.isFinite(levelBottom) ? levelBottom : 0;
        displayed = bottom ?? top ?? base + delta;
        if ((!finite(elevation.bottom) || !finite(elevation.top))
          && Number.isFinite(volume.bottom) && Number.isFinite(volume.top)) {
          update = { elevation: { ...elevation, bottom: volume.bottom + delta, top: volume.top + delta } };
          displayed = volume.origin + delta;
        } else {
          update = { elevation: { ...elevation, bottom: bottom ?? (top == null ? displayed : null), top } };
          if (Number.isFinite(volume.origin)) displayed = volume.origin + delta;
        }
      } else {
        const base = Number(elevation ?? 0);
        displayed = (Number.isFinite(base) ? base : 0) + delta;
        update = { elevation: displayed };
      }
      doc.updateSource(update);
      if (area.sourceDocument && area.sourceDocument !== doc) area.sourceDocument.updateSource?.(update);
      area.object?.refresh?.();
      schedule(state);
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!label && typeof globalThis.document?.createElement === "function") {
        label = globalThis.document.createElement("span");
        label.className = "dio-area-elevation";
        globalThis.document.body?.append?.(label);
      }
      if (label) {
        const title = game.i18n?.localize?.("DIOHUD.AreaElevation") ?? "Elevation";
        const units = String(canvas?.scene?.grid?.units ?? canvas?.grid?.units ?? "");
        label.textContent = `${title}: ${displayed} ${units}`.trim();
        label.style.left = `${Math.max(8, Math.min(event.clientX + 16, (globalThis.innerWidth ?? 1920) - 180))}px`;
        label.style.top = `${Math.max(8, Math.min(event.clientY + 16, (globalThis.innerHeight ?? 1080) - 40))}px`;
      }
    };
    globalThis.document?.addEventListener?.("wheel", handler, { capture: true, passive: false });
    const cleanup = (teardown = false) => {
      if (teardown) {
        state.closed = true;
        if (state.frame != null) { cancelAnimationFrame(state.frame); state.frame = null; }
      }
      globalThis.document?.removeEventListener?.("wheel", handler, true);
      label?.remove?.();
      wheelCleanups.delete(cleanup);
    };
    wheelCleanups.add(cleanup);
    return cleanup;
  }

  const ids = () => new Set(Array.from(game.user?.targets ?? []).map(t => t.id).filter(Boolean));
  const equal = (a, b) => a.size === b.size && [...a].every(id => b.has(id));
  function replace(wanted) {
    // A snapshot can outlive a visibility change, token deletion or redraw.
    // Revalidate at publication, including cancellation and Midi restoration.
    wanted = new Set((canvas?.tokens?.placeables ?? []).filter(token => wanted.has(token.id) && visible(token)).map(token => token.id));
    if (equal(ids(), wanted)) return wanted;
    if (typeof canvas?.tokens?.setTargets === "function") {
      canvas.tokens.setTargets(wanted, { mode: "replace" });
    } else {
      for (const token of canvas?.tokens?.placeables ?? []) {
        const target = wanted.has(token.id);
        if (Boolean(token.isTargeted) !== target) token.setTarget?.(target, { releaseOthers: false });
      }
    }
    return wanted;
  }
  function visible(token) {
    const doc = token?.document;
    const scene = canvas?.scene;
    if (!scene || !doc?.id || doc.parent !== scene || token.destroyed
      || scene.tokens?.get?.(doc.id) !== doc || doc.object !== token) return false;
    if (game.user?.isGM) return true;
    if (doc.hidden) return false;
    try { return token.isVisible === true; }
    catch (_error) { return false; }
  }
  function makeState(activity, valid = () => true) {
    const scene = canvas.scene;
    const generation = sceneGeneration;
    const state = { activity, scene, before: ids(), areas: new Map(), frame: null, closed: false, warnedTokens: new WeakSet(),
      valid: () => !state.closed && canvas.scene === scene && sceneGeneration === generation && valid() };
    return state;
  }
  function sync(state) {
    if (!state.valid()) return;
    const wanted = new Set();
    for (const area of state.areas.values()) {
      const { document, object } = area;
      // Legacy clearPreviewContainer destroys the placeable before drawPreview
      // resolves. Preserve PIXI geometry and Region membership while rendered.
      const liveShape = object?.shape ?? document?.object?.shape;
      if (liveShape?.contains) area.shape = liveShape.clone?.() ?? liveShape;
      const region = document?.documentName === "Region" || document?.shapes;
      const destroyed = object?.destroyed === true;
      if (!destroyed) geometry.initializeElevation?.(document, state.activity);
      const volume = destroyed && region ? null : geometry.prepare(document, state.activity, object, area.shape);
      const matching = new Set();
      for (const token of canvas.tokens?.placeables ?? []) {
        if (!visible(token)) continue;
        try {
          const included = destroyed && region ? area.targetIds?.has(token.id)
            : volume.contains(token);
          if (included) matching.add(token.id);
        } catch (error) {
          if (!state.warnedTokens.has(token)) {
            state.warnedTokens.add(token);
            console.warn("dio-combat-hud | Area preview containment failed", error);
          }
        }
      }
      area.targetIds = matching;
      for (const id of matching) wanted.add(id);
    }
    const published = replace(wanted);
    if (!state.lastTargets || !equal(state.lastTargets, published)) {
      state.lastTargets = new Set(published);
      onTargetsChanged(published, state.activity);
    }
  }
  function schedule(state) {
    if (!state.valid() || state.frame != null) return;
    state.frame = requestAnimationFrame(() => { state.frame = null; sync(state); });
  }
  function close(state, cancelled) {
    if (state.frame != null) cancelAnimationFrame(state.frame);
    if (state.valid()) {
      if (cancelled) { onTargetsChanged(replace(state.before), state.activity); }
      else if (state.lastTargets) {
        // Region previews may already be torn down when placement resolves.
        const published = replace(state.lastTargets);
        onTargetsChanged(published, state.activity);
        confirmed = { scene: state.scene, context: getContext(), activity: state.activity, targets: new Set(published) };
      }
    }
    state.closed = true;
    activeStates.delete(state);
  }
  function installRegionPlacement() {
    const layer = canvas?.regions;
    if (!layer || wrappedLayers.has(layer)) return;
    for (const method of ["placeRegion", "placeRegions"]) {
      const original = layer[method];
      if (typeof original !== "function") continue;
      layer[method] = async function (data, options = {}) {
        const context = getContext();
        if (!context?.activity?.target?.template?.type || regionPlacement) return original.call(this, data, options);
        const state = makeState(context.activity, () => getContext() === context);
        regionPlacement = state;
        confirmed = null;
        activeStates.add(state);
        let current = null;
        const unbindWheel = bindElevationWheel(state, () => current);
        const update = args => {
          if (!args?.document || !state.valid()) return;
          // Public callbacks identify the Region by document. Their `index`
          // refers to a shape, not to a Region in the placement batch.
          const key = args.document.id ?? args.document;
          const previous = state.areas.get(key);
          // preConfirm has no preview argument in V14. Keep the live placeable
          // instead of losing its snapped geometry at the exact click boundary.
          current = { ...previous, document: args.preview?.document ?? previous?.object?.document ?? args.document,
            sourceDocument: args.document, object: args.preview ?? previous?.object };
          geometry.initializeElevation?.(current.document, state.activity);
          if (current.sourceDocument !== current.document) {
            current.sourceDocument.updateSource?.({ elevation: current.document.elevation });
          }
          state.areas.set(key, current);
          schedule(state);
        };
        const callbacks = { ...options };
        for (const name of ["onChange", "onMove", "onRotate"]) {
          callbacks[name] = function (args) {
            const result = options[name]?.call(this, args);
            // Move/rotate callbacks precede Core's geometry refresh. Read the
            // live preview next frame, after Core has applied snapping/rotation.
            update(args);
            return result;
          };
        }
        callbacks.preConfirm = function (args) {
          const result = options.preConfirm?.call(this, args);
          if (result !== false && state.valid()) {
            update(args); sync(state);
            if (state.valid() && current) onConfirmArea(current);
          }
          return result;
        };
        callbacks.preCommit = async function (documents) {
          // Publish the exact confirmed footprint before the caller can roll.
          // Keep the last rendered previews: returned documents can lack their
          // placeables here. Recompute only while their geometry remains usable.
          const rendered = [...state.areas.values()].every(area => area.object && !area.object.destroyed);
          if (state.valid()) {
            if (rendered) sync(state);
            if (state.valid() && state.lastTargets) {
              state.lastTargets = replace(state.lastTargets);
              onTargetsChanged(state.lastTargets, state.activity);
            }
          }
          return options.preCommit?.call(this, documents);
        };
        try {
          const result = await original.call(this, data, callbacks);
          close(state, !result || (Array.isArray(result) && !result.length));
          return result;
        } catch (error) { close(state, true); throw error; }
        finally { unbindWheel(); if (regionPlacement === state) regionPlacement = null; }
      };
    }
    wrappedLayers.add(layer);
  }

  function prepareAbilityTemplates(_activity, templates) {
    // DnD5e 5.3.3 still uses legacy AbilityTemplate on V14. Share one snapshot
    // across multiple areas, so cancelling area 2 retains confirmed area 1.
    const context = getContext();
    const state = makeState(_activity, () => !context || getContext() === context);
    for (const template of templates ?? []) {
      if (!template || typeof template.drawPreview !== "function" || template.__dioLiveAreaTargets) continue;
      template.__dioLiveAreaTargets = true;
      geometry.markLegacy(template.document, _activity);
      geometry.initializeElevation?.(template.document, _activity);
      const draw = template.drawPreview;
      const refresh = template.refresh;
      let previewing = false;
      const update = () => {
        if (!previewing || !state.valid()) return;
        const shape = template.shape;
        state.areas.set(template, { document: template.document, object: template,
          shape: shape?.contains ? (shape.clone?.() ?? shape) : state.areas.get(template)?.shape,
          targetIds: state.areas.get(template)?.targetIds });
        schedule(state);
      };
      if (typeof refresh === "function") template.refresh = function (...args) {
        const result = refresh.apply(this, args);
        update();
        return result;
      };
      template.drawPreview = async function (...args) {
        if (!state.valid()) return draw.apply(this, args);
        previewing = true;
        confirmed = null;
        activeStates.add(state);
        // A new preview owns the target set only while it is actually drawn.
        const before = ids();
        const unbindWheel = bindElevationWheel(state, () => ({ document: template.document, object: template }));
        try {
          const pending = draw.apply(this, args);
          update();
          const result = await pending;
          if (!result || (Array.isArray(result) && !result.length)) {
            state.areas.delete(template);
            if (state.valid()) { onTargetsChanged(replace(before), state.activity); }
          } else {
            // The last refresh contains the geometry used by legacy creation;
            // final targeting is completed before Activity receives its result.
            sync(state);
            if (state.valid() && state.lastTargets) confirmed = {
              scene: state.scene, context, activity: state.activity, targets: new Set(state.lastTargets)
            };
          }
          return result;
        } catch (error) {
          state.areas.delete(template);
          if (state.valid()) { onTargetsChanged(replace(before), state.activity); }
          throw error;
        } finally {
          previewing = false;
          activeStates.delete(state);
          unbindWheel();
          if (state.frame != null) { cancelAnimationFrame(state.frame); state.frame = null; }
        }
      };
    }
  }
  function onCanvasTearDown() {
    sceneGeneration++;
    for (const cleanup of [...wheelCleanups]) cleanup(true);
    regionPlacement = null;
    activeStates.clear();
    confirmed = null;
    geometry.invalidate();
  }
  function onTokensChanged(document = null) {
    if (document && document.parent !== canvas?.scene) return;
    geometry.invalidate(document);
    onVisibilityChanged();
  }
  function onVisibilityChanged() {
    for (const state of activeStates) schedule(state);
  }
  function restoreConfirmedTargets(activity) {
    // Midi can perform its own planar auto-targeting when Core creates the
    // Region. Correct this once, before the first confirmation dialog snapshot;
    // never reapply the snapshot after the user has begun choosing targets.
    const sameActivity = confirmed && (confirmed.activity === activity
      || (activity?.uuid && confirmed.activity?.uuid === activity.uuid));
    const current = getContext();
    const nativePlacementFinished = !current && confirmed?.context?.dioNativePlacement === true;
    if (!confirmed || confirmed.scene !== canvas?.scene || (!nativePlacementFinished && confirmed.context !== current) || !sameActivity) return false;
    const snapshot = confirmed;
    confirmed = null;
    replace(snapshot.targets);
    return true;
  }
  return { installRegionPlacement, prepareAbilityTemplates, onCanvasTearDown, onTokensChanged, onVisibilityChanged, restoreConfirmedTargets };
}
