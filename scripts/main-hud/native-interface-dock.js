// Keep Core's Players/Hotbar DOM, CSS ancestry and delegated actions intact.
// This adapter owns geometry only, while the HUD is open.
export function createNativeInterfaceDock({ coreUIScale = () => 1, syncPlayersActorButtonsGeometry = () => {} } = {}) {
  const state = { hotbar: null, players: null, root: null, styles: new Map(),
    controls: [], observer: null, frame: 0, followFrame: 0, followUntil: 0, hudRects: [] };
  const positionProperties = ["position", "left", "right", "top", "bottom", "margin-left", "margin-right", "margin-top", "margin-bottom"];

  function appElement(name) {
    const element = globalThis.ui?.[name]?.element;
    return element instanceof HTMLElement ? element : document.getElementById(name);
  }

  function save(element, properties) {
    let values = state.styles.get(element);
    if (!values) state.styles.set(element, values = new Map());
    for (const property of properties) if (!values.has(property)) {
      values.set(property, { value: element.style.getPropertyValue(property), priority: element.style.getPropertyPriority(property) });
    }
  }

  function set(element, property, value) {
    save(element, [property]);
    if (element.style.getPropertyValue(property) !== value || element.style.getPropertyPriority(property) !== "important") {
      element.style.setProperty(property, value, "important");
    }
  }

  function restore(element) {
    const values = state.styles.get(element);
    const apply = (property, { value, priority }) => {
      if (value) element.style.setProperty(property, value, priority);
      else element.style.removeProperty(property);
    };
    const transitions = [];
    for (const [property, value] of values ?? []) {
      if (property.startsWith("transition-")) transitions.push([property, value]);
      else apply(property, value);
    }
    // Commit restored geometry while its transitions are still excluded, so
    // closing the HUD cannot animate the native UI from our probe/dock offsets.
    if (transitions.length) element.getBoundingClientRect();
    for (const [property, value] of transitions) apply(property, value);
    state.styles.delete(element);
  }

  function clear() {
    if (state.frame) cancelAnimationFrame(state.frame);
    if (state.followFrame) cancelAnimationFrame(state.followFrame);
    state.frame = state.followFrame = state.followUntil = 0;
    state.observer?.disconnect();
    state.observer = null;
    state.players?.removeEventListener("transitionrun", follow, true);
    state.players?.removeEventListener("transitionend", queue, true);
    state.players?.removeEventListener("transitioncancel", queue, true);
    for (const element of [...state.styles.keys()]) restore(element);
    state.hotbar = state.players = state.root = null;
    state.controls = [];
    state.hudRects = [];
  }

  function queue() {
    if (!state.root || state.frame || state.followFrame) return;
    state.frame = requestAnimationFrame(() => { state.frame = 0; layout(); });
  }

  function follow() {
    if (!state.root) return;
    state.followUntil = performance.now() + 700;
    if (state.followFrame) return;
    if (state.frame) cancelAnimationFrame(state.frame);
    state.frame = 0;
    const tick = () => {
      state.followFrame = 0;
      layout();
      if (state.root?.isConnected && performance.now() < state.followUntil) state.followFrame = requestAnimationFrame(tick);
      else state.followUntil = 0;
    };
    state.followFrame = requestAnimationFrame(tick);
  }

  function bind(root, players, hotbar) {
    state.root = root; state.players = players; state.hotbar = hotbar;
    if (typeof ResizeObserver === "function") {
      // Never write layout during ResizeObserver delivery; coalesce it into RAF.
      const observer = new ResizeObserver(() => {
        if (state.observer === observer) queue();
      });
      state.observer = observer;
      for (const element of [root, players, hotbar]) if (element) observer.observe(element);
    }
    players?.addEventListener("transitionrun", follow, true);
    players?.addEventListener("transitionend", queue, true);
    players?.addEventListener("transitioncancel", queue, true);
  }

  function splitCSSList(value) {
    const result = []; let depth = 0, part = "";
    for (const char of String(value)) {
      if (char === "(") depth++;
      if (char === ")") depth--;
      if (char === "," && depth === 0) { result.push(part.trim()); part = ""; }
      else part += char;
    }
    if (part.trim()) result.push(part.trim());
    return result;
  }

  function excludeGeometryTransitions(element, properties) {
    const computed = getComputedStyle(element);
    const read = name => computed.getPropertyValue?.(name) ?? "";
    const native = splitCSSList(read("transition-property"));
    const excluded = new Set([...properties, "inset", "inset-inline", "inset-block", "inset-inline-start", "inset-inline-end", "inset-block-start", "inset-block-end",
      "margin", "margin-inline", "margin-block", "margin-inline-start", "margin-inline-end", "margin-block-start", "margin-block-end",
      "-webkit-margin-start", "-webkit-margin-end", "-webkit-margin-before", "-webkit-margin-after"]);
    if (properties.includes("width") || properties.includes("height")) {
      for (const prefix of ["", "min-", "max-"]) for (const name of ["inline-size", "block-size", "-webkit-logical-width", "-webkit-logical-height"]) excluded.add(prefix + name);
    }
    if (!native.some(property => property === "all" || excluded.has(property))) return;
    const names = Array.from(computed).filter(property => !property.startsWith("--") && !excluded.has(property));
    const duration = splitCSSList(read("transition-duration") || "0s");
    const delay = splitCSSList(read("transition-delay") || "0s");
    const timing = splitCSSList(read("transition-timing-function") || "ease");
    const tracks = [];
    native.forEach((property, i) => {
      const remaining = property === "all" ? names : property !== "none" && !excluded.has(property) ? [property] : [];
      for (const name of remaining) tracks.push({ name, duration: duration[i % duration.length], delay: delay[i % delay.length], timing: timing[i % timing.length] });
    });
    // Core's expand/collapse/opacity/transform transitions remain. Only our
    // coordinates must be immediate, or CSS "transition: all" defeats probes
    // and can leave the blocks following each other with a visible delay.
    for (const [property, value] of Object.entries({
      "transition-property": tracks.map(track => track.name).join(", ") || "none",
      "transition-duration": tracks.map(track => track.duration).join(", ") || "0s",
      "transition-delay": tracks.map(track => track.delay).join(", ") || "0s",
      "transition-timing-function": tracks.map(track => track.timing).join(", ") || "ease"
    })) set(element, property, value);
  }

  function prepareHotbar(hotbar, controls) {
    const visit = container => {
      excludeGeometryTransitions(container, [...positionProperties, "width", "height", "min-width", "min-height", "max-width", "max-height", "gap", "row-gap", "column-gap", "flex", "flex-basis"]);
      // Only structural ancestors are laid out as a column. Native button
      // styles, icons, hover/focus/mute states and click handling are untouched.
      for (const [property, value] of Object.entries({ display: "flex", "flex-direction": "column", "align-items": "center",
        "justify-content": "flex-start", position: "static", width: "max-content", height: "auto",
        "min-width": "0", "min-height": "0", "max-width": "none", "max-height": "none", flex: "0 0 auto", gap: "4px" })) {
        set(container, property, value);
      }
      for (const child of container.children) {
        if (controls.includes(child)) continue;
        if (controls.some(control => child.contains(control))) visit(child);
        else set(child, "display", "none");
      }
    };
    visit(hotbar);
  }

  function preparePosition(element) {
    excludeGeometryTransitions(element, positionProperties);
    save(element, positionProperties);
    set(element, "position", "fixed");
    set(element, "right", "auto");
    set(element, "top", "auto");
    for (const property of ["margin-left", "margin-right", "margin-top", "margin-bottom"]) set(element, property, "0px");
  }

  function restoreVisibility(element) {
    const original = state.styles.get(element)?.get("visibility");
    const value = original?.value ?? "", priority = original?.priority ?? "";
    if (element.style.getPropertyValue("visibility") === value
      && element.style.getPropertyPriority("visibility") === priority) return;
    if (value) element.style.setProperty("visibility", value, priority);
    else element.style.removeProperty("visibility");
  }

  function positionAt(element, wantedLeft, wantedBottom) {
    // Reuse actual geometry when already aligned. No cached transform/scale
    // assumption: an external layout change falls through to the same probe.
    const current = element.getBoundingClientRect();
    if (current.width && current.height && Math.abs(current.left - wantedLeft) < 0.001
      && Math.abs(current.bottom - wantedBottom) < 0.001) return current;
    // Probe the actual coordinate mapping. A bounding-width/offsetWidth ratio
    // includes the element's own scale, which need not scale its left/bottom
    // offsets. This also works inside a transformed or CSS-zoomed Core parent.
    set(element, "left", "0px"); set(element, "bottom", "0px");
    const base = element.getBoundingClientRect();
    if (!base.width || !base.height) return null;
    set(element, "left", "100px"); set(element, "bottom", "100px");
    const probe = element.getBoundingClientRect();
    const dx = (probe.left - base.left) / 100, dy = (base.bottom - probe.bottom) / 100;
    if (!Number.isFinite(dx) || !Number.isFinite(dy) || dx <= 0 || dy <= 0) return null;
    let left = (wantedLeft - base.left) / dx, bottom = (base.bottom - wantedBottom) / dy;
    const write = () => { set(element, "left", `${left}px`); set(element, "bottom", `${bottom}px`); };
    write();
    const result = element.getBoundingClientRect();
    if (Math.abs(result.left - wantedLeft) > 0.25 || Math.abs(result.bottom - wantedBottom) > 0.25) {
      left += (wantedLeft - result.left) / dx;
      bottom += (result.bottom - wantedBottom) / dy;
      write();
    }
    return element.getBoundingClientRect();
  }

  function layout() {
    if (!state.root?.isConnected) { clear(); return null; }
    if (appElement("players") !== state.players || appElement("hotbar") !== state.hotbar) {
      return update(state.root, state.hudRects);
    }
    const liveRects = [...state.root.querySelectorAll(".dio-hud-portrait-panel, .dio-hud-panel, .dio-hud-resources, .dio-hud-page-dots")]
      .filter(element => { const style = getComputedStyle(element); return style.display !== "none" && style.visibility !== "hidden" && Number.parseFloat(style.opacity || "1") > 0.01; })
      .map(element => element.getBoundingClientRect()).filter(rect => rect.width && rect.height);
    const rects = liveRects.length ? liveRects : state.hudRects;
    if (!rects.length) return null;
    const right = Math.max(...rects.map(rect => rect.right)), bottom = Math.max(...rects.map(rect => rect.bottom));
    const scale = Math.max(0.01, Number(coreUIScale()) || 1);
    const hudGap = 8 * scale, controlsGap = 6 * scale;
    let nextLeft = right + hudGap, hotbarRect = null;
    if (state.hotbar?.isConnected && state.controls.length) {
      preparePosition(state.hotbar);
      hotbarRect = positionAt(state.hotbar, nextLeft, bottom);
      // A pending/zero-size native render must never paint at probe/origin coords.
      if (hotbarRect) {
        restoreVisibility(state.hotbar);
        nextLeft = hotbarRect.right + controlsGap;
      } else set(state.hotbar, "visibility", "hidden");
    }
    let playersRect = null;
    if (state.players?.isConnected) {
      save(state.players, ["visibility"]);
      preparePosition(state.players);
      playersRect = positionAt(state.players, nextLeft, bottom);
      if (playersRect) restoreVisibility(state.players);
      else set(state.players, "visibility", "hidden");
    }
    syncPlayersActorButtonsGeometry();
    return { players: state.players, hotbar: state.hotbar, playersRect, hotbarRect };
  }

  function update(root, hudRects = []) {
    const players = appElement("players"), hotbar = appElement("hotbar");
    const controls = hotbar ? ["mute", "menu"].map(action => hotbar.querySelector(`[data-action="${action}"]`)).filter(Boolean) : [];
    if (!root?.isConnected || !hudRects.length) { clear(); return { players: null, hotbar: null }; }
    const changed = state.root !== root || state.players !== players || state.hotbar !== hotbar
      || controls.length !== state.controls.length || controls.some((control, i) => control !== state.controls[i]);
    if (changed) {
      clear(); bind(root, players, hotbar); state.controls = controls;
      if (hotbar) {
        set(hotbar, "visibility", "hidden");
      }
    }
    // Core may rerender only the macro list while retaining the control nodes.
    // Reconcile the native tree on every explicit update, without moving nodes.
    for (const element of [...state.styles.keys()]) if (!element.isConnected) restore(element);
    if (hotbar && controls.length) prepareHotbar(hotbar, controls);
    state.hudRects = hudRects;
    return layout() ?? { players, hotbar };
  }

  return Object.freeze({ update, clear, playersElement: () => appElement("players"), hotbarElement: () => appElement("hotbar") });
}
