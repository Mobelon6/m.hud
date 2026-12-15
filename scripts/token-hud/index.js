// Token HUD subsystem: Foundry TokenHUD radial replacement, native/third-party
// controls, Stealthy compatibility, elevation editor, and token resource bars.
// Extracted mechanically from main.js. Hook routing remains owned by main.js.

export function createTokenHudSubsystem(deps) {
  const {
    MODULE_ID, clone, currentMovementType, escapeHTML, formatMovementNumber, localize,
    moduleSetting, movementEntries, rollSkill, subsystemSettingsCheckboxMarkup, subsystemSettingsFooterMarkup,
    decorateTransformation = () => {}
  } = deps;

  function tokenHudRootElement(app, element) {
    if (element instanceof HTMLElement) return element;
    if (element?.[0] instanceof HTMLElement) return element[0];
    if (app?.element instanceof HTMLElement) return app.element;
    return null;
  }

  const TOKEN_HUD_RESOURCE_FIELD_SELECTOR = ".col.middle, .attribute.bar1, .attribute.bar2, .attribute.bar3, .attribute.primary, .attribute.secondary, .attribute.tertiary";
  const TOKEN_HUD_COMPAT_CONTROL_SELECTOR = "[data-dio-token-hud-compat-control]";
  const TOKEN_HUD_CONTROL_SELECTOR = `.control-icon, button, [role='button'], [data-action], ${TOKEN_HUD_COMPAT_CONTROL_SELECTOR}`;
  const TOKEN_HUD_NATIVE_PANEL_SELECTOR = ".palette, [role='menu'], [popover]";
  // Some modules expose Token HUD flyouts without Foundry palette semantics or
  // aria-controls. Keep those exceptions declarative so the radial layout engine
  // can still treat the foreign panel exactly like a native palette without
  // modifying the other module's DOM/event logic.
  const TOKEN_HUD_PANEL_COMPATIBILITY = Object.freeze([
    Object.freeze({
      moduleId: "token-hud-wildcard",
      controlSelector: '[data-action="thwildcard-selector"]',
      panelSelector: ".thwildcard-selector-wrap"
    })
  ]);
  const TOKEN_HUD_PANEL_SELECTOR = [
    TOKEN_HUD_NATIVE_PANEL_SELECTOR,
    ...TOKEN_HUD_PANEL_COMPATIBILITY.map(adapter => adapter.panelSelector)
  ].join(", ");
  const tokenHudRadialStates = new WeakMap();
  const tokenHudRootsByApp = new WeakMap();
  const TOKEN_HUD_RADIAL_SETTLE_MS = 48;
  const TOKEN_HUD_RADIAL_INITIAL_SETTLE_MS = 42;
  const TOKEN_HUD_RADIAL_INITIAL_MAX_WAIT_MS = 180;
  // Keep the elevation editor UI state on the TokenHUD application rather than
  // on one rendered DOM tree. Foundry may re-render the HUD after an elevation
  // submission, replacing the elevation control while keeping the same HUD app.
  const tokenHudElevationUiStates = new WeakMap();

  // Token resource bars shown over the canvas token are a separate surface from
  // TokenHUD. Foundry v14 owns two native bars (bar1 = primary, bar2 = secondary),
  // while DnD5e actors may also expose a tertiary character resource. Keep the
  // native hover/displayBars visibility behavior, but compact the actual Graphics
  // inside token.bars into consecutive rows. If the middle row is absent, the
  // tertiary row closes the gap automatically.
  const TOKEN_RESOURCE_SLOT_ORDER = Object.freeze(["primary", "secondary", "tertiary"]);
  const tokenResourceCustomBars = new WeakMap();
  const tokenResourceLayoutQueued = new WeakSet();

  function normalizedTokenBarAttribute(attribute) {
    return String(attribute ?? "").trim().replace(/^system\./, "");
  }

  function tokenResourceSlotFromAttribute(attribute) {
    const path = normalizedTokenBarAttribute(attribute);
    const match = /^resources\.(primary|secondary|tertiary)$/.exec(path);
    return match?.[1] ?? null;
  }

  function tokenConfiguredBarAttribute(token, index) {
    const barName = `bar${Number(index) + 1}`;
    return normalizedTokenBarAttribute(token?.document?.[barName]?.attribute);
  }

  function tokenConfiguredBarData(token, index) {
    const barName = `bar${Number(index) + 1}`;
    try {
      const data = token?.document?.getBarAttribute?.(barName);
      const value = Number(data?.value);
      const max = Number(data?.max);
      if (data && Number.isFinite(value) && Number.isFinite(max) && max > 0) {
        return { ...data, value, max };
      }
    } catch (_error) {}
    return null;
  }

  function tokenResourceBarData(token, slot) {
    const alternative = `resources.${slot}`;
    try {
      const data = token?.document?.getBarAttribute?.("bar1", { alternative });
      const value = Number(data?.value);
      const max = Number(data?.max);
      if (data && Number.isFinite(value) && Number.isFinite(max) && max > 0) {
        return { ...data, attribute: data.attribute ?? alternative, value, max };
      }
    } catch (_error) {}

    const resource = token?.actor?.system?.resources?.[slot];
    if (!resource || typeof resource !== "object") return null;
    const value = Number(resource.value);
    const max = Number(resource.max);
    if (!Number.isFinite(value) || !Number.isFinite(max) || max <= 0) return null;
    return { ...resource, attribute: alternative, value, max, type: "bar", editable: true };
  }

  function removeCustomTokenResourceBars(token) {
    const bars = tokenResourceCustomBars.get(token);
    if (bars?.size) {
      for (const bar of bars) {
        try {
          if (bar?.parent) bar.parent.removeChild(bar);
          bar?.destroy?.();
        } catch (_error) {}
      }
    }
    tokenResourceCustomBars.delete(token);
  }

  function tokenNativeBarEntries(token) {
    const bars = Array.from(token?.bars?.children ?? [])
      .filter(child => !child?._dioCombatHudResourceSlot)
      .slice(0, 2);
    return bars.map((bar, index) => ({
      bar,
      index,
      attribute: tokenConfiguredBarAttribute(token, index),
      slot: tokenResourceSlotFromAttribute(tokenConfiguredBarAttribute(token, index)),
      data: tokenConfiguredBarData(token, index)
    }));
  }

  function tokenResourceBarHeight(token, bar) {
    try {
      const bounds = bar?.getLocalBounds?.();
      const height = Number(bounds?.height);
      if (Number.isFinite(height) && height > 0) return height;
    } catch (_error) {}
    const scale = Math.max(0.5, Number(canvas?.dimensions?.uiScale) || 1);
    return 8 * (Number(token?.document?.height ?? 1) >= 2 ? 1.5 : 1) * scale;
  }

  function drawCustomTokenResourceBar(token, slot, drawIndex = 1) {
    const Graphics = globalThis.PIXI?.Graphics;
    if (!Graphics || !token?.bars?.addChild || typeof token?._drawBar !== "function") return null;
    const data = tokenResourceBarData(token, slot);
    if (!data) return null;
    const bar = new Graphics();
    bar.name = `dio-resource-${slot}`;
    bar._dioCombatHudResourceSlot = slot;
    try {
      // Draw before attaching so a failing native or third-party renderer
      // cannot leave an untracked child inside the native bars container.
      token._drawBar(drawIndex, bar, data);
      token.bars.addChild(bar);
    } catch (error) {
      if (bar.parent) bar.parent.removeChild(bar);
      bar.destroy?.();
      throw error;
    }
    let custom = tokenResourceCustomBars.get(token);
    if (!custom) {
      custom = new Set();
      tokenResourceCustomBars.set(token, custom);
    }
    custom.add(bar);
    return bar;
  }

  function layoutTrackedTokenResourceBars(token) {
    if (!token?.bars) return;

    // Core redraws replace/repaint the native Graphics, so any synthetic tertiary
    // row is rebuilt after that redraw rather than trying to survive it.
    removeCustomTokenResourceBars(token);

    // drawBars owns visibility. A valid attribute does not by itself grant
    // permission to make a native hidden bar visible.
    const allNativeEntries = tokenNativeBarEntries(token);
    const nativeEntries = allNativeEntries.filter(entry => entry?.bar && entry.data && entry.bar.visible);
    if (!nativeEntries.length) return;

    // Foundry calls bar1 the primary resource bar and bar2 the secondary bar, but
    // draws them on opposite token edges by default. Preserve their semantic order
    // while using the uppermost currently occupied edge as the compact stack anchor.
    // This makes the visible hover bars read top-to-bottom as primary -> secondary
    // -> tertiary rather than top/bottom.
    const orderedNative = nativeEntries.sort((a, b) => a.index - b.index);
    const anchorY = Math.min(...orderedNative.map(entry => Number(entry.bar?.position?.y) || 0));
    const anchorX = Number(orderedNative[0]?.bar?.position?.x) || 0;

    const rows = orderedNative.map(entry => ({
      kind: entry.index === 0 ? "primary" : "secondary",
      bar: entry.bar
    }));

    // Foundry only has bar1/bar2 in v14. When DnD5e's tertiary character resource
    // is populated and is not already one of the two configured native bars, add a
    // third Graphics row. If bar2 is missing, this row naturally becomes row 2.
    const tertiaryAlreadyNative = allNativeEntries.some(entry => entry.slot === "tertiary");
    if (!tertiaryAlreadyNative) {
      const tertiary = drawCustomTokenResourceBar(token, "tertiary", 1);
      if (tertiary) rows.push({ kind: "tertiary", bar: tertiary });
    }

    const rowHeight = Math.max(1, ...rows.map(row => tokenResourceBarHeight(token, row.bar)));
    const scale = Math.max(0.5, Number(canvas?.dimensions?.uiScale) || 1);
    const gap = Math.max(1, Math.round(scale));

    rows.forEach((row, index) => {
      row.bar.position?.set?.(anchorX, anchorY + (index * (rowHeight + gap)));
    });
  }

  function scheduleTokenResourceBarLayout(token) {
    if (!token?.bars || tokenResourceLayoutQueued.has(token)) return;
    tokenResourceLayoutQueued.add(token);
    const run = () => {
      tokenResourceLayoutQueued.delete(token);
      if (token?.bars && tokenHudCanonicalToken(token) === token) {
        try { layoutTrackedTokenResourceBars(token); }
        catch (error) { console.warn(`${MODULE_ID} | Failed to arrange token hover resource bars`, error); }
      }
    };
    if (typeof requestAnimationFrame === "function") requestAnimationFrame(run);
    else queueMicrotask(run);
  }

  function redrawTokenResourceBarsForActor(actor) {
    if (!actor || !canvas?.ready) return;
    for (const token of canvas.tokens?.placeables ?? []) {
      const tokenActor = token?.actor;
      if (!tokenActor) continue;
      const sameActor = tokenActor === actor
        || (Boolean(tokenActor.uuid && actor.uuid) && tokenActor.uuid === actor.uuid);
      if (!sameActor) continue;
      try {
        token.drawBars?.();
        scheduleTokenResourceBarLayout(token);
      } catch (error) {
        console.warn(`${MODULE_ID} | Failed to refresh token hover resource bars`, error);
      }
    }
  }

  // Stealthy v14 injects its banked Perception and Stealth values as raw inputs
  // directly into the native TokenHUD left/right columns. Those columns collapse
  // in radial mode, so keep Stealthy's original input nodes and event listeners
  // but wrap them as first-class radial controls while the replacement HUD is on.
  const TOKEN_HUD_STEALTHY_FIELDS = Object.freeze([
    Object.freeze({
      kind: "perception",
      skill: "prc",
      inputSelector: '#ste_prc_inp_box, input[name="prc_inp_box"]',
      sourceIconSelector: "i.fa-binoculars",
      fallbackIconClass: "fa-solid fa-binoculars",
      flagMethod: "getPerceptionFlag",
      valueMethod: "getPerceptionValue",
      setterMethod: "setPerceptionValue",
      clearMethod: "clearPerception",
      bankMethod: "bankPerception"
    }),
    Object.freeze({
      kind: "stealth",
      skill: "ste",
      inputSelector: '#ste_ste_inp_box, input[name="ste_inp_box"]',
      fallbackIconClass: "fa-solid fa-eye-slash",
      flagMethod: "getStealthFlag",
      valueMethod: "getStealthValue",
      setterMethod: "setStealthValue",
      clearMethod: "clearStealth",
      bankMethod: "bankStealth"
    })
  ]);

  function tokenHudStealthyFieldWrapper(input) {
    return input?.closest?.('.dio-token-hud-stealthy-field[data-dio-token-hud-compat-module="stealthy"]') ?? null;
  }

  function tokenHudSkillActor(app) {
    return app?.object?.actor ?? app?.object?.document?.actor ?? null;
  }

  function tokenHudSkillLabel(skill) {
    const configured = CONFIG.DND5E?.skills?.[skill];
    const key = configured?.label ?? configured;
    if (!key) return String(skill ?? "");
    return game.i18n?.localize?.(key) ?? String(key);
  }

  function tokenHudSkillRollLabel(skill) {
    const label = tokenHudSkillLabel(skill);
    try { return game.i18n.format("DIOHUD.TokenHud.SkillRoll", { skill: label }); }
    catch (_error) { return `Roll ${label}`; }
  }

  function tokenHudPassiveSkillValue(actor, skill) {
    const value = Number(actor?.system?.skills?.[skill]?.passive);
    return Number.isFinite(value) ? value : null;
  }

  const TOKEN_HUD_STEALTHY_PRIVACY_FLAG = "stealthyRollPrivacy";

  function canEditTokenHudStealthy(app) {
    const actor = tokenHudSkillActor(app);
    if (!actor) return false;
    if (game.user?.isGM) return true;
    return Boolean(moduleSetting("allowPlayerStealthPerceptionEdit", false) && actor.isOwner);
  }

  function canResetTokenHudStealthy(app) {
    const actor = tokenHudSkillActor(app);
    if (!actor) return false;
    return Boolean(game.user?.isGM || actor.isOwner);
  }

  function midiQolConfigSettingsSnapshot() {
    if (!game.modules?.get?.("midi-qol")?.active) return null;
    const api = globalThis.MidiQOL ?? globalThis.MidiQol ?? globalThis.midiQOL;
    for (const candidate of [api?.configSettings, api?.getConfigSettings]) {
      try {
        const value = typeof candidate === "function" ? candidate.call(api) : candidate;
        if (value && typeof value === "object") return value;
      } catch (_error) {}
    }
    for (const key of ["ConfigSettings", "configSettings"]) {
      try {
        const value = game.settings.get("midi-qol", key);
        if (value && typeof value === "object") return value;
      } catch (_error) {}
    }
    return null;
  }

  function midiQolBlindSelectionIncludes(value, key) {
    const normalizedKey = String(key ?? "").trim().toLowerCase();
    if (!normalizedKey) return false;
    if (value === true) return true;
    const values = value instanceof Set ? [...value] : Array.isArray(value) ? value : typeof value === "string" ? value.split(/[;,\s]+/) : value && typeof value === "object" ? Object.entries(value).filter(([, enabled]) => Boolean(enabled)).map(([entry]) => entry) : [];
    const normalized = values.map(entry => String(entry ?? "").trim().toLowerCase()).filter(Boolean);
    if (normalized.includes("all") || normalized.includes(normalizedKey)) return true;
    const configured = CONFIG.DND5E?.skills?.[normalizedKey];
    const labelKey = configured?.label ?? configured;
    const localized = labelKey ? String(game.i18n?.localize?.(labelKey) ?? labelKey).trim().toLowerCase() : "";
    return Boolean(localized && normalized.includes(localized));
  }

  function midiQolForcesBlindSkill(skill) {
    const settings = midiQolConfigSettingsSnapshot();
    return Boolean(settings && midiQolBlindSelectionIncludes(settings.rollSkillsBlind, skill));
  }

  function tokenHudGmVisibilityMetadata() {
    return {
      restricted: true,
      visibleUserIds: (game.users ?? []).filter(user => user?.isGM).map(user => String(user.id))
    };
  }

  function tokenHudStealthyPrivacyDocument(actor, kind, token = null, runtime = tokenHudStealthyRuntime()) {
    if (!token || !runtime || !tokenHudSameActor(token.actor, actor)) return actor;
    const spec = TOKEN_HUD_STEALTHY_FIELDS.find(entry => entry.kind === kind);
    if (!spec) return actor;
    // Stealthy v14.0.0 gives an existing Actor effect precedence over
    // token flags, even when the configured destination is Token.
    try {
      const flag = runtime.engine?.[spec.flagMethod]?.(token);
      if (flag?.effect) return actor;
      if (flag && !flag.passive) return token.document;
      const toActor = runtime.api?.[kind === "perception" ? "perceptionToActor" : "stealthToActor"];
      if (toActor === false) return token.document;
    } catch (_error) {}
    return actor;
  }

  function tokenHudStealthyPrivacyOnDocument(doc, kind) {
    return doc?.getFlag?.(MODULE_ID, TOKEN_HUD_STEALTHY_PRIVACY_FLAG)?.[kind] ?? null;
  }

  function tokenHudStealthyRollPrivacy(actor, kind, token = null) {
    return tokenHudStealthyPrivacyOnDocument(tokenHudStealthyPrivacyDocument(actor, kind, token), kind);
  }

  function tokenHudStealthyValueMasked(actor, kind, passive = false, token = null) {
    if (game.user?.isGM || passive) return false;
    const doc = tokenHudStealthyPrivacyDocument(actor, kind, token);
    const scoped = tokenHudStealthyPrivacyOnDocument(doc, kind);
    const legacy = doc !== actor ? tokenHudStealthyPrivacyOnDocument(actor, kind) : null;
    // Old Actor-scoped flags have no token identity. Keep their restrictions
    // until an exact scoped marker exists; unresolved new restrictions are
    // also conservative because their source token could not be established.
    const markers = [scoped ?? legacy];
    if (scoped && legacy?.unresolved) markers.push(legacy);
    return markers.some(privacy => privacy?.restricted
      && !(Array.isArray(privacy.visibleUserIds) && privacy.visibleUserIds.map(String).includes(String(game.user?.id ?? ""))));
  }

  function tokenHudMessageVisibilityMetadata(message) {
    if (!message) return { restricted: false, visibleUserIds: [] };
    let source = message;
    try { source = message.toObject?.() ?? message; }
    catch (_error) {}

    const whisper = Array.from(message.whisper ?? source?.whisper ?? []).map(String).filter(Boolean);
    const blind = Boolean(message.blind ?? source?.blind);
    const authorId = String(message.author?.id ?? message.user?.id ?? source?.user ?? "");
    const rawModeValues = [
      message.messageMode, source?.messageMode,
      message.rollMode, source?.rollMode, message.mode, source?.mode,
      foundry.utils.getProperty(source, "flags.core.rollMode"),
      foundry.utils.getProperty(source, "flags.core.messageMode"),
      foundry.utils.getProperty(source, "flags.dnd5e.rollMode")
    ].filter(value => value !== undefined && value !== null);
    const rawModes = [];
    for (const value of rawModeValues) {
      rawModes.push(String(value).toLowerCase());
      for (const enumObject of [CONST.CHAT_MESSAGE_MODES, CONST.CHAT_MESSAGE_STYLES, CONST.CHAT_MESSAGE_TYPES]) {
        if (!enumObject || typeof enumObject !== "object") continue;
        const entry = Object.entries(enumObject).find(([, enumValue]) => enumValue === value);
        if (entry) rawModes.push(String(entry[0]).toLowerCase());
      }
    }

    const modeText = rawModes.join(" ");
    if (blind || /blind/.test(modeText)) return tokenHudGmVisibilityMetadata();
    if (whisper.length) return { restricted: true, visibleUserIds: whisper };
    if (/gmroll|private.*gm|gm.*private|gm/.test(modeText)) return tokenHudGmVisibilityMetadata();
    if (/selfroll|self/.test(modeText) && authorId) return { restricted: true, visibleUserIds: [authorId] };
    return { restricted: false, visibleUserIds: [] };
  }

  async function setTokenHudStealthyRollPrivacy(actor, kind, privacy, token = null) {
    const doc = tokenHudStealthyPrivacyDocument(actor, kind, token);
    if (!doc?.update || !["perception", "stealth"].includes(kind)) return;
    // Actor-only observations cannot identify a token-backed roll. They may
    // restrict display, but must not overwrite exact metadata with public.
    if (!token && !privacy?.restricted) return;
    const current = tokenHudStealthyPrivacyOnDocument(doc, kind);
    if (current?.restricted && !privacy?.restricted && !privacy?.messageId) return;
    const marker = {
      restricted: Boolean(privacy?.restricted),
      visibleUserIds: Array.isArray(privacy?.visibleUserIds) ? [...new Set(privacy.visibleUserIds.map(String))] : [],
      messageId: privacy?.messageId ?? null,
      unresolved: !token,
      updatedAt: Date.now()
    };
    await doc.update({ [`flags.${MODULE_ID}.${TOKEN_HUD_STEALTHY_PRIVACY_FLAG}.${kind}`]: marker });
  }

  async function clearTokenHudStealthyRollPrivacy(actor, kind, token = null, captured = null) {
    const doc = captured?.doc ?? tokenHudStealthyPrivacyDocument(actor, kind, token);
    if (!doc?.update || !["perception", "stealth"].includes(kind)) return;
    const current = tokenHudStealthyPrivacyOnDocument(doc, kind);
    if (!current || (captured && JSON.stringify(current) !== JSON.stringify(captured.marker))) return;
    // Delete only this kind, not the sibling marker or whole flags object.
    await doc.update({ [`flags.${MODULE_ID}.${TOKEN_HUD_STEALTHY_PRIVACY_FLAG}.-=${kind}`]: null });
  }

  function tokenHudStealthyRollFromResult(rolls) {
    return Array.isArray(rolls) ? rolls[0] ?? null : rolls ?? null;
  }

  function tokenHudStealthySetting(key, fallback = false) {
    try {
      const value = game.settings.get("stealthy", key);
      return value ?? fallback;
    } catch (_error) {
      return fallback;
    }
  }

  function tokenHudStealthyBankingEnabled(runtime, spec) {
    if (!runtime || !spec) return false;
    if (spec.kind !== "perception") return true;
    const runtimeValue = runtime.api?.bankingPerception;
    if (typeof runtimeValue === "boolean") return runtimeValue;
    return Boolean(tokenHudStealthySetting("activeSpot", true));
  }

  function tokenHudSameActor(a, b) {
    return Boolean(a && b && (a === b || (a.uuid && b.uuid && a.uuid === b.uuid)));
  }

  function tokenHudCanonicalToken(token) {
    const doc = token?.document ?? token;
    const scene = canvas?.scene;
    if (!canvas?.ready || !doc?.id || !scene || doc.parent !== scene) return null;
    const live = canvas.tokens?.get?.(doc.id);
    // Never recover a deleted token or a same-ID token on a different scene.
    // The provider requires a current canvas Token, not a stale document.
    if (!live || live.destroyed || live.document !== doc) return null;
    return live;
  }

  function tokenHudStealthyActiveBankState(runtime, token, spec) {
    if (!runtime || !token || !spec) return null;
    let flag = null;
    try { flag = runtime.engine?.[spec.flagMethod]?.(token) ?? null; }
    catch (_error) { flag = null; }
    if (!flag || flag.passive) return null;
    let value;
    try { value = runtime.engine?.[spec.valueMethod]?.(flag); }
    catch (_error) { value = undefined; }
    const number = Number(value);
    if (!Number.isFinite(number)) return null;
    return { flag, value: number };
  }

  function tokenHudStealthyExpectedRollValue(actor, spec, roll) {
    let value = Number(roll?.total);
    if (!Number.isFinite(value)) return null;
    if (spec?.kind === "perception" && !tokenHudStealthySetting("ignorePassiveFloor", false)) {
      const passive = tokenHudPassiveSkillValue(actor, spec.skill);
      if (passive !== null) value = Math.max(value, passive);
    }
    return value;
  }

  async function tokenHudStealthyPerceptionBankValue(actor, spec, roll) {
    const total = Number(roll?.total);
    if (!Number.isFinite(total)) return null;

    // Mirror Stealthy 14's DnD5e rollPerception semantics when its own hook could
    // not bank the roll (notably token-backed values when the HUD token is not in
    // canvas.tokens.controlled). The public bankPerception API is still used for
    // storage; this only builds the normal/disadvantaged pair it expects.
    const perception = { normal: total, disadvantaged: total };
    if (!roll?.hasDisadvantage && tokenHudStealthySetting("perceptionDisadvantage", true)) {
      const die = roll?.dice?.[0];
      if (roll?.hasAdvantage) {
        const first = Number(die?.results?.[0]?.result);
        const second = Number(die?.results?.[1]?.result);
        const delta = second - first;
        if (Number.isFinite(delta) && delta > 0) perception.disadvantaged -= delta;
      } else {
        const first = Number(die?.results?.[0]?.result);
        if (Number.isFinite(first)) {
          const disadvantageRoll = await new Roll("1d20").evaluate();
          const delta = first - Number(disadvantageRoll?.total);
          if (Number.isFinite(delta) && delta > 0) perception.disadvantaged -= delta;
        }
      }
    }

    if (!tokenHudStealthySetting("ignorePassiveFloor", false)) {
      const passive = tokenHudPassiveSkillValue(actor, spec.skill) ?? -100;
      perception.normal = Math.max(perception.normal, passive);
      const skill = String(spec.skill ?? "prc");
      const actorHasDisadvantage = Number(actor?.flags?.["midi-qol"]?.disadvantage?.skill?.[skill] ?? 0) > 0;
      perception.disadvantaged = Math.max(perception.disadvantaged, actorHasDisadvantage ? passive : passive - 5);
    }
    return perception;
  }

  async function bankTokenHudStealthyRoll(runtime, token, actor, spec, roll, stillCurrent = () => true) {
    if (!runtime || !token || !actor || !spec || !roll) return { banked: false, reason: "unavailable" };
    if (!tokenHudStealthyBankingEnabled(runtime, spec)) return { banked: false, reason: "disabled" };

    const liveToken = tokenHudCanonicalToken(token);
    if (!liveToken || !tokenHudSameActor(liveToken.actor, actor)) return { banked: false, reason: "missing-token" };

    const expected = tokenHudStealthyExpectedRollValue(actor, spec, roll);
    if (!Number.isFinite(expected)) return { banked: false, reason: "invalid-roll" };

    // Stealthy's own dnd5e.rollSkill hook runs inside the wrapped core roll,
    // before Midi-QOL finishes its roll/message pipeline. If it already stored the
    // same final normal value, keep its complete Perception pair rather than
    // generating a second independent disadvantage die in our compatibility path.
    const existing = tokenHudStealthyActiveBankState(runtime, liveToken, spec);
    if (existing && Number(existing.value) === expected) {
      return { banked: true, existing: true, value: existing.value };
    }

    const bank = runtime.api?.[spec.bankMethod];
    if (typeof bank !== "function") return { banked: false, reason: "no-bank-api" };

    const bankValue = spec.kind === "perception"
      ? await tokenHudStealthyPerceptionBankValue(actor, spec, roll)
      : Number(roll.total);
    if (bankValue === null || bankValue === undefined) return { banked: false, reason: "invalid-bank-value" };

    if (!stillCurrent() || tokenHudCanonicalToken(liveToken) !== liveToken || !tokenHudSameActor(liveToken.actor, actor)) {
      return { banked: false, reason: "stale-token" };
    }
    await bank.call(runtime.api, liveToken, bankValue);

    // Re-resolve the scene token after the awaited embedded-document update. This
    // avoids reading a stale TokenHUD object/document when Stealthy stores values
    // on the Token rather than on an Actor ActiveEffect.
    const verifiedToken = tokenHudCanonicalToken(liveToken);
    const verified = tokenHudSameActor(verifiedToken?.actor, actor)
      ? tokenHudStealthyActiveBankState(runtime, verifiedToken, spec) : null;
    return {
      banked: Boolean(verified && Number(verified.value) === expected),
      existing: false,
      value: verified?.value ?? null
    };
  }

  function tokenHudStealthyPrivacyForRoll(spec, roll) {
    const message = roll?.parent ?? null;
    const privacy = midiQolForcesBlindSkill(spec?.skill)
      ? tokenHudGmVisibilityMetadata()
      : tokenHudMessageVisibilityMetadata(message ?? { rollMode: roll?.options?.rollMode });
    privacy.messageId = message?.id ?? null;
    return privacy;
  }

  async function syncTokenHudStealthyAfterSkillRoll(target, spec, rolls) {
    const roll = tokenHudStealthyRollFromResult(rolls);
    const runtime = tokenHudStealthyRuntime();
    const token = tokenHudCanonicalToken(target?.token);
    const actor = target?.actor;
    if (!roll || !runtime || !token || !tokenHudSameActor(token.actor, actor)) return false;
    if (!game.user?.isGM && !actor.isOwner) return false;

    if (!tokenHudStealthyBankingEnabled(runtime, spec)) {
      syncRenderedCoreTokenHudStealthyState();
      return false;
    }

    let result = { banked: false };
    try {
      result = await bankTokenHudStealthyRoll(runtime, token, actor, spec, roll);
    } catch (error) {
      console.warn(`${MODULE_ID} | Failed to bank Stealthy ${spec.kind} result from radial skill roll`, error);
    }

    try {
      // A failed/obsolete operation cannot justify exposing an existing bank.
      if (result.banked && tokenHudCanonicalToken(token) === token && tokenHudSameActor(token.actor, actor)
        && (game.user?.isGM || actor.isOwner)) {
        await setTokenHudStealthyRollPrivacy(actor, spec.kind, tokenHudStealthyPrivacyForRoll(spec, roll), token);
      }
    } catch (error) {
      console.warn(`${MODULE_ID} | Failed to synchronize Stealthy ${spec.kind} roll visibility`, error);
    }

    syncRenderedCoreTokenHudStealthyState();
    return Boolean(result.banked);
  }

  async function captureTokenHudStealthyRollPrivacy(rolls, context = {}) {
    const skill = String(context?.skill ?? "");
    const spec = TOKEN_HUD_STEALTHY_FIELDS.find(entry => entry.skill === skill);
    const actor = context?.subject;
    const runtime = tokenHudStealthyRuntime();
    if (!spec || !actor || !runtime) return;
    if (!tokenHudStealthyBankingEnabled(runtime, spec)) return;
    if (!game.user?.isGM && !actor.isOwner) return;
    const roll = tokenHudStealthyRollFromResult(rolls);
    if (!roll) return;
    const privacy = tokenHudStealthyPrivacyForRoll(spec, roll);
    const token = tokenHudTokenFromMessage(roll.parent, actor);
    try { await setTokenHudStealthyRollPrivacy(actor, spec.kind, privacy, token); }
    catch (error) { console.warn(`${MODULE_ID} | Failed to persist ${spec.kind} roll visibility`, error); }
    setTimeout(() => {
      try { syncRenderedCoreTokenHudStealthyState(); }
      catch (_error) {}
    }, 75);
  }

  function tokenHudSkillFromMessage(message) {
    const source = message?.toObject?.() ?? message ?? {};
    return String(
      message?.system?.skill
      ?? source?.system?.skill
      ?? foundry.utils.getProperty(source, "flags.dnd5e.roll.skillId")
      ?? foundry.utils.getProperty(source, "flags.dnd5e.roll.skill")
      ?? message?.rolls?.[0]?.options?.skill
      ?? source?.rolls?.[0]?.options?.skill
      ?? ""
    );
  }

  function tokenHudActorFromMessage(message) {
    const speaker = message?.speaker ?? message?.toObject?.()?.speaker ?? {};
    if (speaker.token) {
      // An explicit token speaker must not fall back to a world Actor with
      // the same base ID when the source token cannot be resolved.
      if (!speaker.scene || String(speaker.scene) !== String(canvas?.scene?.id)) return null;
      const token = tokenHudCanonicalToken(canvas.tokens?.get?.(String(speaker.token)));
      if (!token?.actor || (speaker.actor && String(token.actor.id) !== String(speaker.actor))) return null;
      return token.actor;
    }
    if (message?.actor) return message.actor;
    return speaker.actor ? game.actors?.get?.(String(speaker.actor)) ?? null : null;
  }

  function tokenHudTokenFromMessage(message, actor = tokenHudActorFromMessage(message)) {
    const speaker = message?.speaker ?? message?.toObject?.()?.speaker ?? {};
    if (!actor || !canvas?.ready || (speaker.scene && String(speaker.scene) !== String(canvas.scene?.id))) return null;
    if (speaker.token) {
      if (!speaker.scene) return null;
      const token = tokenHudCanonicalToken(canvas.tokens?.get?.(String(speaker.token)));
      return tokenHudSameActor(token?.actor, actor) ? token : null;
    }
    // Actor-only messages do not identify a token if several linked tokens
    // are present. Do not select one arbitrarily or match synthetic base IDs.
    const candidates = (canvas.tokens?.placeables ?? []).filter(token =>
      tokenHudCanonicalToken(token) === token && tokenHudSameActor(token.actor, actor));
    return candidates.length === 1 ? candidates[0] : null;
  }

  async function captureTokenHudStealthyPrivacyFromMessage(message) {
    if (!game.user?.isGM || !message || game.users?.activeGM?.id !== game.user.id) return;
    const skill = tokenHudSkillFromMessage(message);
    const spec = TOKEN_HUD_STEALTHY_FIELDS.find(entry => entry.skill === skill);
    const actor = tokenHudActorFromMessage(message);
    const runtime = tokenHudStealthyRuntime();
    const token = tokenHudTokenFromMessage(message, actor);
    const roll = message.rolls?.[0] ?? null;
    if (!spec || !actor || !runtime || !token || !roll) return;

    if (!tokenHudStealthyBankingEnabled(runtime, spec)) {
      syncRenderedCoreTokenHudStealthyState();
      return;
    }

    const privacy = midiQolForcesBlindSkill(skill)
      ? tokenHudGmVisibilityMetadata()
      : tokenHudMessageVisibilityMetadata(message);
    privacy.messageId = message.id ?? null;
    try { await setTokenHudStealthyRollPrivacy(actor, spec.kind, privacy, token); }
    catch (error) { console.warn(`${MODULE_ID} | Failed to persist ${spec.kind} ChatMessage visibility`, error); }

    // Midi-QOL v14 creates its final skill ChatMessage after core DnD5e has fired
    // dnd5e.rollSkill. Stealthy's token-backed hook banks by looking only at
    // canvas.tokens.controlled, so a TokenHUD roll can legitimately have no bank.
    // The GM can see an actual blind ChatMessage and therefore repairs that missing
    // bank against the specific speaker token without exposing the total to players.
    setTimeout(async () => {
      if (game.users?.activeGM?.id !== game.user?.id || tokenHudCanonicalToken(token) !== token
        || !tokenHudSameActor(token.actor, actor)) return;
      // Do not recover an earlier roll after a later message/reset replaced
      // its marker. This is a local freshness check, not a transaction.
      const stillCurrent = () => game.users?.activeGM?.id === game.user?.id
        && tokenHudStealthyRollPrivacy(actor, spec.kind, token)?.messageId === message.id;
      if (!message.id || !stillCurrent()) return;
      // This delayed recovery is only for a missing bank. A different active
      // value may be a newer native roll or a manual edit.
      if (tokenHudStealthyActiveBankState(runtime, token, spec)) return;
      try {
        await bankTokenHudStealthyRoll(runtime, token, actor, spec, roll, stillCurrent);
      } catch (error) {
        console.warn(`${MODULE_ID} | Failed to recover Stealthy ${spec.kind} bank from skill ChatMessage`, error);
      }
      // Never clear privacy of a possibly still-active bank on failed repair.
      syncRenderedCoreTokenHudStealthyState();
    }, 180);
  }

  function tokenHudStealthyRuntime() {
    const module = game.modules?.get?.("stealthy");
    if (!module?.active) return null;
    const api = globalThis.stealthy;
    const engine = api?.engine;
    if (!engine) return null;
    const required = ["getPerceptionFlag", "getPerceptionValue", "getStealthFlag", "getStealthValue"];
    if (!required.every(method => typeof engine[method] === "function")) return null;
    return { api, engine };
  }

  function tokenHudStealthyFieldState(app, spec) {
    const runtime = tokenHudStealthyRuntime();
    const token = tokenHudCanonicalToken(app?.object);
    const actor = token?.actor ?? tokenHudSkillActor(app);
    if (!runtime || !token || !actor) return null;

    let flag = null;
    try { flag = runtime.engine[spec.flagMethod]?.(token) ?? null; }
    catch (_error) { flag = null; }

    if (flag && !flag?.passive) {
      let value;
      try { value = runtime.engine[spec.valueMethod]?.(flag); }
      catch (_error) { value = undefined; }
      if (value !== undefined && value !== null && value !== "") {
        return {
          runtime,
          flag,
          value,
          passive: false,
          actor
        };
      }
    }

    // Privacy metadata never creates an active value by itself. A secret result is
    // masked only after Stealthy has a real banked value; if banking failed, the
    // radial control remains on its passive fallback instead of getting stuck on '?'.

    // Engine5e exposes passive Perception as a synthetic flag. Treat that as the
    // visual baseline only; it is not an active banked roll.
    if (flag?.passive) {
      let value;
      try { value = runtime.engine[spec.valueMethod]?.(flag); }
      catch (_error) { value = undefined; }
      if (value !== undefined && value !== null && value !== "") {
        return {
          runtime,
          flag: null,
          value,
          passive: true,
          actor
        };
      }
    }

    const passiveValue = tokenHudPassiveSkillValue(actor, spec.skill);
    if (passiveValue === null) return null;
    return {
      runtime,
      flag: null,
      value: passiveValue,
      passive: true,
      actor
    };
  }

  function updateTokenHudStealthyVisualState(wrapper, passive, { masked = false, editable = false } = {}) {
    if (!(wrapper instanceof HTMLElement)) return;
    wrapper.classList.toggle("is-passive", Boolean(passive));
    wrapper.classList.toggle("is-active", !passive);
    wrapper.classList.toggle("is-masked", Boolean(masked));
    wrapper.classList.toggle("is-editable", Boolean(editable));
    wrapper.dataset.dioTokenHudStealthyPassive = passive ? "true" : "false";
    wrapper.dataset.dioTokenHudStealthyMasked = masked ? "true" : "false";
    wrapper.dataset.dioTokenHudStealthyEditable = editable ? "true" : "false";
    const mask = wrapper.querySelector?.(".dio-token-hud-stealthy-value-mask");
    // Preserve the same radial geometry in masked and unmasked states. The
    // question mark is rendered in the original input, not a third grid cell.
    if (mask instanceof HTMLElement) mask.hidden = true;
  }

  function syncTokenHudStealthyControlState(wrapper, app, spec, state = tokenHudStealthyFieldState(app, spec)) {
    if (!(wrapper instanceof HTMLElement)) return state;
    const data = wrapper._dioTokenHudStealthyData;
    if (!state) {
      if (data?.input instanceof HTMLInputElement) {
        data.input.readOnly = true;
        data.input.value = "";
      }
      return state;
    }
    const input = data?.input ?? wrapper.querySelector?.(".dio-token-hud-stealthy-field-input");
    const masked = tokenHudStealthyValueMasked(state.actor, spec.kind, state.passive, tokenHudCanonicalToken(app?.object));
    const sameTarget = !data || (tokenHudCanonicalToken(app?.object)?.document === data.tokenDocument
      && tokenHudSameActor(state.actor, data.boundActor));
    const editable = sameTarget && !masked && !(game.user?.isGM && data?.originalDisabled) && canEditTokenHudStealthy(app)
      && (game.user?.isGM || Boolean(state.flag && typeof state.runtime?.engine?.[spec.setterMethod] === "function"));
    if (input instanceof HTMLInputElement) {
      // Stealthy v14.0.0 disables its native input for every non-GM.
      // Dio's explicit world setting authorizes the compatibility setter.
      input.disabled = Boolean(data?.originalDisabled && !editable);
      input.readOnly = !editable;
      if (!sameTarget) input.value = "";
      else if (masked) input.value = "?";
      else if (document.activeElement !== input) input.value = state.value ?? "";
    }
    updateTokenHudStealthyVisualState(wrapper, state.passive, { masked, editable });
    if (data) {
      data.flag = state.flag;
      data.runtime = state.runtime;
      data.actor = state.actor;
    }
    return state;
  }

  async function clearTokenHudStealthyBank(runtime, token, actor, spec) {
    const liveToken = tokenHudCanonicalToken(token);
    const liveActor = liveToken?.actor ?? actor;
    if (!runtime || !liveToken || !liveActor || !spec) return false;

    // Stealthy 14.0.0's distributed clearStealth/clearPerception implementation
    // writes { "flags.stealthy.-=<key>": true } for token-backed banks. Foundry
    // v14 requires the deprecated -= deletion key to have the value null and
    // rejects that update. Resolve Stealthy's authoritative flag first and clear
    // the actual storage location ourselves, while keeping the same semantics.
    let flag = null;
    try { flag = runtime.engine?.[spec.flagMethod]?.(liveToken) ?? null; }
    catch (_error) { flag = null; }

    const effect = flag?.effect ?? null;
    const effectId = effect?.id ?? effect?._id ?? null;
    if (effectId) {
      const ownedEffect = liveActor.effects?.get?.(effectId);
      if (!ownedEffect || (ownedEffect !== effect && (!ownedEffect.uuid || ownedEffect.uuid !== effect.uuid))
        || typeof liveActor.deleteEmbeddedDocuments !== "function") return false;
      await liveActor.deleteEmbeddedDocuments("ActiveEffect", [effectId]);
      return true;
    }

    const key = spec.kind === "perception" ? "perception" : spec.kind === "stealth" ? "stealth" : null;
    if (!key) return false;
    const tokenDocument = liveToken?.document ?? liveToken;
    const stealthyFlags = tokenDocument?.flags?.stealthy;
    const hasBank = Boolean(stealthyFlags && Object.prototype.hasOwnProperty.call(stealthyFlags, key));
    if (!hasBank) return false;

    const update = { _id: tokenDocument?.id ?? liveToken?.id };
    update[`flags.stealthy.-=${key}`] = null;
    const scene = tokenDocument?.parent ?? canvas?.scene;
    if (update._id && typeof scene?.updateEmbeddedDocuments === "function") {
      await scene.updateEmbeddedDocuments("Token", [update]);
      return true;
    }
    if (typeof tokenDocument?.update === "function") {
      delete update._id;
      await tokenDocument.update(update);
      return true;
    }
    return false;
  }

  async function resetTokenHudStealthyToPassive(app, spec) {
    const runtime = tokenHudStealthyRuntime();
    const token = tokenHudCanonicalToken(app?.object);
    const actor = token?.actor ?? tokenHudSkillActor(app);
    if (!runtime || !token || !actor || !canResetTokenHudStealthy(app)) return false;

    const privacyDoc = tokenHudStealthyPrivacyDocument(actor, spec.kind, token, runtime);
    const captured = { doc: privacyDoc, marker: clone(tokenHudStealthyPrivacyOnDocument(privacyDoc, spec.kind)) };
    await clearTokenHudStealthyBank(runtime, token, actor, spec);
    if (tokenHudCanonicalToken(token) !== token || !tokenHudSameActor(token.actor, actor)) return false;
    // A provider read failure is not proof that the active bank disappeared.
    let remaining;
    try { remaining = runtime.engine[spec.flagMethod](token); }
    catch (_error) { return false; }
    if (remaining && !remaining.passive) return false;
    await clearTokenHudStealthyRollPrivacy(actor, spec.kind, token, captured);

    // Never write the passive value into Stealthy state. Once the active bank is
    // removed, Stealthy's normal getter falls back to the DnD5e passive score.
    try {
      if (spec.kind === "stealth") {
        const socket = runtime.api?.socket;
        if (typeof socket?.executeForEveryone === "function") await socket.executeForEveryone("RefreshPerception");
        else runtime.api?.refreshPerception?.();
      } else runtime.api?.refreshPerception?.();
    } catch (_error) {}

    // Refresh the existing radial HUD in place. Rebinding the whole TokenHUD here
    // briefly recreates Foundry's DOM and makes the ring collapse to an
    // intermediate radius before the passive fallback is measured. Keeping the
    // same DOM tree lets the shared radial transition animate the value/state
    // change without a flash or a second open animation.
    syncRenderedCoreTokenHudStealthyState();
    return true;
  }

  function createTokenHudStealthyRollButton(app, spec, icon) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "dio-token-hud-stealthy-roll-button";
    const label = tokenHudSkillRollLabel(spec.skill);
    button.title = label;
    button.setAttribute("aria-label", label);
    button.appendChild(icon);

    const onPointerdown = event => event.stopPropagation();
    const onClick = async event => {
      event.preventDefault();
      event.stopPropagation();
      const token = tokenHudCanonicalToken(app?.object);
      const actor = token?.actor;
      if (!button.isConnected || !actor || (!game.user?.isGM && !actor.isOwner)) return ui.notifications?.warn(localize("DIOHUD.Unavailable"));
      const target = { token, actor };
      const rolls = await rollSkill(actor, spec.skill, event);
      await syncTokenHudStealthyAfterSkillRoll(target, spec, rolls);
    };
    const onContextMenu = async event => {
      event.preventDefault();
      event.stopPropagation();
      if (!button.isConnected) return;
      try {
        await resetTokenHudStealthyToPassive(app, spec);
      } catch (error) {
        console.error(`${MODULE_ID} | Failed to reset Stealthy ${spec.kind} value`, error);
        ui.notifications?.error(localize("DIOHUD.Error"));
      }
    };
    button.addEventListener("pointerdown", onPointerdown);
    button.addEventListener("click", onClick);
    button.addEventListener("contextmenu", onContextMenu);
    return { button, onPointerdown, onClick, onContextMenu };
  }

  function tokenHudStealthyEditContext(wrapper, app, spec) {
    const data = wrapper?._dioTokenHudStealthyData;
    const token = tokenHudCanonicalToken(app?.object);
    if (!wrapper?.isConnected || !data || !token || token.document !== data.tokenDocument
      || !tokenHudSameActor(token.actor, data.boundActor) || !canEditTokenHudStealthy(app)) return null;
    const state = tokenHudStealthyFieldState(app, spec);
    if (!state || !tokenHudSameActor(state.actor, token.actor)
      || tokenHudStealthyValueMasked(state.actor, spec.kind, state.passive, tokenHudCanonicalToken(app?.object))) return null;
    const setter = state.runtime?.engine?.[spec.setterMethod];
    const bank = state.runtime?.api?.[spec.bankMethod];
    if (!data.synthetic && ((game.user?.isGM && data.originalDisabled) || (!game.user?.isGM && (!state.flag || typeof setter !== "function")))) return null;
    if (data.synthetic && !(state.flag && typeof setter === "function") && typeof bank !== "function") return null;
    return { token, actor: state.actor, state, setter, bank, data };
  }

  function guardTokenHudStealthyEdit(event, wrapper, app, spec) {
    const target = wrapper?._dioTokenHudStealthyData?.input;
    if (event.target !== target) return;
    const raw = String(target.value ?? "").trim();
    if (raw && Number.isFinite(Number(raw)) && tokenHudStealthyEditContext(wrapper, app, spec)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    syncTokenHudStealthyControlState(wrapper, app, spec);
  }

  async function applyTokenHudStealthyEdit(wrapper, app, spec, raw) {
    const context = tokenHudStealthyEditContext(wrapper, app, spec);
    const next = Number(String(raw ?? "").trim());
    if (!context || !String(raw ?? "").trim() || !Number.isFinite(next)) return false;
    const { token, actor, state, setter, bank, data } = context;
    // The native GM listener is authoritative. Its async completion is not
    // exposed by the DOM event; never infer a successful write from that event.
    if (!data.synthetic && game.user?.isGM) return false;
    if (data.editPending) return false;
    data.editPending = true;
    try {
      if (state.flag && typeof setter === "function") await setter.call(state.runtime.engine, state.flag, next);
      else await bank.call(state.runtime.api, token, next);
      if (tokenHudCanonicalToken(token) !== token || !tokenHudSameActor(token.actor, actor)) return false;
      const verified = tokenHudStealthyActiveBankState(state.runtime, token, spec);
      // A manual edit does not declassify a private roll. Keep its audience.
      // No privacy mutation on failure or on an unverified provider result.
      return Boolean(verified && Number(verified.value) === next);
    } catch (error) {
      console.warn(`${MODULE_ID} | Failed to edit Stealthy ${spec.kind} value`, error);
      return false;
    } finally {
      data.editPending = false;
      syncRenderedCoreTokenHudStealthyState();
    }
  }

  function createTokenHudStealthyField(root, app, spec) {
    const input = root.querySelector(spec.inputSelector);
    if (!(input instanceof HTMLInputElement)) return null;
    const existing = tokenHudStealthyFieldWrapper(input);
    if (existing instanceof HTMLElement) {
      syncTokenHudStealthyControlState(existing, app, spec);
      return existing;
    }

    // If a temporary passive/engine-backed control was created before Stealthy
    // injected its authoritative banked input, retire the fallback immediately.
    const synthetic = root.querySelector(`.dio-token-hud-stealthy-${spec.kind}[data-dio-token-hud-stealthy-synthetic="true"]`);
    if (synthetic instanceof HTMLElement) restoreTokenHudStealthyField(synthetic);

    const parent = input.parentNode;
    if (!(parent instanceof Node)) return null;

    let sourceIcon = null;
    if (spec.sourceIconSelector) {
      const previous = input.previousElementSibling;
      if (previous instanceof HTMLElement && previous.matches(spec.sourceIconSelector)) sourceIcon = previous;
    }

    const firstNode = sourceIcon ?? input;
    const anchor = document.createComment(`dio-token-hud-stealthy-${spec.kind}`);
    parent.insertBefore(anchor, firstNode);

    const wrapper = document.createElement("div");
    wrapper.className = `dio-token-hud-stealthy-field dio-token-hud-stealthy-${spec.kind}`;
    wrapper.dataset.dioTokenHudCompatControl = `stealthy-${spec.kind}`;
    wrapper.dataset.dioTokenHudCompatModule = "stealthy";
    wrapper.dataset.dioTokenHudStealthyKind = spec.kind;
    wrapper.title = String(input.title ?? "");
    parent.insertBefore(wrapper, anchor);

    const addedAriaLabel = !input.hasAttribute("aria-label") && Boolean(input.title);
    let icon = sourceIcon;
    let generatedIcon = false;
    if (!(icon instanceof HTMLElement)) {
      icon = document.createElement("i");
      icon.className = spec.fallbackIconClass;
      icon.setAttribute("aria-hidden", "true");
      generatedIcon = true;
    }
    icon.classList.add("dio-token-hud-stealthy-field-icon");
    const originalReadOnly = input.readOnly;
    const originalDisabled = input.disabled;
    input.classList.add("dio-token-hud-stealthy-field-input");
    if (!input.getAttribute("aria-label") && input.title) input.setAttribute("aria-label", input.title);
    const roll = createTokenHudStealthyRollButton(app, spec, icon);
    const valueMask = document.createElement("span");
    valueMask.className = "dio-token-hud-stealthy-value-mask";
    valueMask.textContent = "?";
    valueMask.hidden = true;
    valueMask.setAttribute("aria-hidden", "true");
    const guardChange = event => guardTokenHudStealthyEdit(event, wrapper, app, spec);
    const onNativeChange = async event => {
      if (game.user?.isGM) {
        // Preserve the provider's original listener, without a second write.
        setTimeout(() => syncRenderedCoreTokenHudStealthyState(), 0);
        return;
      }
      await applyTokenHudStealthyEdit(wrapper, app, spec, event.currentTarget?.value);
    };
    wrapper.addEventListener("change", guardChange, true);
    input.addEventListener("change", onNativeChange);
    wrapper.append(roll.button, input, valueMask);

    // Keep compatibility controls as direct TokenHUD children while radial mode
    // is active. The original Stealthy input node and its own listeners remain
    // authoritative for active banked values.
    root.appendChild(wrapper);

    wrapper._dioTokenHudStealthyData = {
      input,
      icon,
      rollButton: roll.button,
      rollPointerdown: roll.onPointerdown,
      rollClick: roll.onClick,
      rollContextMenu: roll.onContextMenu,
      generatedIcon,
      sourceIcon,
      addedAriaLabel,
      originalReadOnly,
      originalDisabled,
      valueMask,
      onNativeChange,
      guardChange,
      tokenDocument: tokenHudCanonicalToken(app?.object)?.document,
      boundActor: tokenHudCanonicalToken(app?.object)?.actor,
      anchor,
      spec,
      app
    };
    syncTokenHudStealthyControlState(wrapper, app, spec);
    return wrapper;
  }

  function createTokenHudStealthyFallback(root, app, spec) {
    if (!(root instanceof HTMLElement)) return null;
    const existing = root.querySelector(`.dio-token-hud-stealthy-${spec.kind}[data-dio-token-hud-compat-module="stealthy"]`);
    const state = tokenHudStealthyFieldState(app, spec);

    if (existing instanceof HTMLElement) {
      const data = existing._dioTokenHudStealthyData;
      if (data?.synthetic && data?.input instanceof HTMLInputElement) {
        if (!state) {
          restoreTokenHudStealthyField(existing);
          return null;
        }
        if (tokenHudCanonicalToken(app?.object)?.document !== data.tokenDocument
          || !tokenHudSameActor(state.actor, data.boundActor)) {
          restoreTokenHudStealthyField(existing);
          return createTokenHudStealthyFallback(root, app, spec);
        }
        if (document.activeElement !== data.input) data.input.value = state.value ?? "";
        const setterAvailable = typeof state.runtime?.engine?.[spec.setterMethod] === "function";
        const bankAvailable = typeof state.runtime?.api?.[spec.kind === "stealth" ? "bankStealth" : "bankPerception"] === "function";
        const masked = tokenHudStealthyValueMasked(state.actor, spec.kind, state.passive, tokenHudCanonicalToken(app?.object));
        const editable = !masked && canEditTokenHudStealthy(app) && ((setterAvailable && Boolean(state.flag)) || bankAvailable);
        data.input.disabled = false;
        data.input.readOnly = !editable;
        if (masked) data.input.value = "?";
        updateTokenHudStealthyVisualState(existing, state.passive, { masked, editable });
        data.flag = state.flag;
        data.runtime = state.runtime;
        data.actor = state.actor;
      }
      return existing;
    }

    if (!state) return null;

    const wrapper = document.createElement("div");
    wrapper.className = `dio-token-hud-stealthy-field dio-token-hud-stealthy-${spec.kind} dio-token-hud-stealthy-${spec.kind}-fallback`;
    wrapper.dataset.dioTokenHudCompatControl = `stealthy-${spec.kind}`;
    wrapper.dataset.dioTokenHudCompatModule = "stealthy";
    wrapper.dataset.dioTokenHudStealthyKind = spec.kind;
    wrapper.dataset.dioTokenHudStealthySynthetic = "true";

    const title = tokenHudSkillLabel(spec.skill);
    wrapper.title = title;

    const icon = document.createElement("i");
    icon.className = `${spec.fallbackIconClass} dio-token-hud-stealthy-field-icon`;
    icon.setAttribute("aria-hidden", "true");
    const roll = createTokenHudStealthyRollButton(app, spec, icon);

    const input = document.createElement("input");
    input.type = "text";
    input.value = state.value ?? "";
    input.className = "dio-token-hud-stealthy-field-input";
    input.setAttribute("aria-label", title);
    const setterAvailable = typeof state.runtime?.engine?.[spec.setterMethod] === "function";
    const bankAvailable = typeof state.runtime?.api?.[spec.kind === "stealth" ? "bankStealth" : "bankPerception"] === "function";
    const masked = tokenHudStealthyValueMasked(state.actor, spec.kind, state.passive, tokenHudCanonicalToken(app?.object));
    const editable = !masked && canEditTokenHudStealthy(app) && ((setterAvailable && Boolean(state.flag)) || bankAvailable);
    input.disabled = false;
    input.readOnly = !editable;
    if (masked) input.value = "?";
    const valueMask = document.createElement("span");
    valueMask.className = "dio-token-hud-stealthy-value-mask";
    valueMask.textContent = "?";
    valueMask.hidden = !masked;
    valueMask.setAttribute("aria-hidden", "true");
    updateTokenHudStealthyVisualState(wrapper, state.passive, { masked, editable });

    const guardChange = event => guardTokenHudStealthyEdit(event, wrapper, app, spec);
    const onChange = async event => {
      await applyTokenHudStealthyEdit(wrapper, app, spec, event.currentTarget?.value);
    };
    wrapper.addEventListener("change", guardChange, true);
    input.addEventListener("change", onChange);

    wrapper.append(roll.button, input, valueMask);
    root.appendChild(wrapper);
    wrapper._dioTokenHudStealthyData = {
      input,
      icon,
      rollButton: roll.button,
      rollPointerdown: roll.onPointerdown,
      rollClick: roll.onClick,
      rollContextMenu: roll.onContextMenu,
      generatedIcon: true,
      sourceIcon: null,
      addedAriaLabel: true,
      originalReadOnly: false,
      valueMask,
      anchor: null,
      synthetic: true,
      flag: state.flag,
      runtime: state.runtime,
      actor: state.actor,
      spec,
      app,
      tokenDocument: tokenHudCanonicalToken(app?.object)?.document,
      boundActor: state.actor,
      guardChange,
      onChange
    };
    return wrapper;
  }

  function ensureTokenHudStealthyCompatibility(root, app = null) {
    if (!(root instanceof HTMLElement)) return [];
    const runtime = tokenHudStealthyRuntime();
    if (!runtime) {
      restoreTokenHudStealthyCompatibility(root);
      return [];
    }

    const controls = [];
    for (const spec of TOKEN_HUD_STEALTHY_FIELDS) {
      const nativeWrapper = createTokenHudStealthyField(root, app, spec);
      if (nativeWrapper instanceof HTMLElement) {
        controls.push(nativeWrapper);
        continue;
      }
      // No active banked input is present. Display DnD5e's passive skill score as
      // a grey fallback without writing it into Stealthy's flags. This keeps the
      // visual baseline separate from Stealthy's actual hidden/detection state.
      const fallback = createTokenHudStealthyFallback(root, app, spec);
      if (fallback instanceof HTMLElement) controls.push(fallback);
    }
    return controls;
  }

  function restoreTokenHudStealthyField(wrapper) {
    const data = wrapper?._dioTokenHudStealthyData;
    if (!data) return;
    const {
      input, icon, rollButton, rollPointerdown, rollClick, rollContextMenu,
      generatedIcon, sourceIcon, addedAriaLabel, originalReadOnly, originalDisabled, valueMask,
      onNativeChange, anchor, onChange, guardChange
    } = data;
    if (guardChange) wrapper.removeEventListener("change", guardChange, true);
    if (onChange && input instanceof HTMLInputElement) input.removeEventListener("change", onChange);
    if (onNativeChange && input instanceof HTMLInputElement) input.removeEventListener("change", onNativeChange);
    if (rollButton instanceof HTMLElement) {
      if (rollPointerdown) rollButton.removeEventListener("pointerdown", rollPointerdown);
      if (rollClick) rollButton.removeEventListener("click", rollClick);
      if (rollContextMenu) rollButton.removeEventListener("contextmenu", rollContextMenu);
    }
    const parent = anchor?.parentNode;
    if (parent) {
      if (sourceIcon instanceof Node) parent.insertBefore(sourceIcon, anchor);
      if (input instanceof Node) parent.insertBefore(input, anchor);
    }
    input?.classList?.remove("dio-token-hud-stealthy-field-input");
    if (input instanceof HTMLInputElement && typeof originalReadOnly === "boolean") input.readOnly = originalReadOnly;
    if (input instanceof HTMLInputElement && typeof originalDisabled === "boolean") input.disabled = originalDisabled;
    valueMask?.remove?.();
    if (addedAriaLabel) input?.removeAttribute?.("aria-label");
    icon?.classList?.remove("dio-token-hud-stealthy-field-icon");
    if (generatedIcon) icon?.remove?.();
    wrapper.remove();
    anchor?.remove?.();
    delete wrapper._dioTokenHudStealthyData;
  }

  function restoreTokenHudStealthyCompatibility(root) {
    if (!(root instanceof HTMLElement)) return;
    for (const wrapper of [...root.querySelectorAll('.dio-token-hud-stealthy-field[data-dio-token-hud-compat-module="stealthy"]')]) {
      restoreTokenHudStealthyField(wrapper);
    }
  }

  function clampTokenHudNumber(value, min, max, fallback = min) {
    const number = Number(value);
    if (!Number.isFinite(number)) return fallback;
    return Math.max(min, Math.min(max, number));
  }

  function resetCoreTokenHudRingItem(item) {
    if (!(item instanceof HTMLElement)) return;
    restoreCoreTokenHudMovementSpeedIndicator(item);
    delete item.dataset.dioTokenHudRingItem;
    delete item.dataset.dioTokenHudRingSized;
    delete item.dataset.dioTokenHudFixedSlot;
    delete item.dataset.dioTokenHudStealthyOutwardSide;
    item.classList.remove("dio-token-hud-ring-sized", "dio-token-hud-awaiting-ring-layout");
    for (const property of [
      "--dio-token-hud-angle",
      "--dio-token-hud-counter-angle",
      "--dio-token-hud-item-width",
      "--dio-token-hud-item-height",
      "--dio-token-hud-icon-size",
      "--dio-token-hud-stealthy-pill-rotation",
      "--dio-token-hud-stealthy-content-rotation",
      "--dio-token-hud-stealthy-anchor-shift",
      "--dio-token-hud-movement-pill-rotation",
      "--dio-token-hud-movement-content-rotation",
      "--dio-token-hud-movement-anchor-shift",
    ]) item.style.removeProperty(property);
  }

  function resetCoreTokenHudRadialPanel(panel) {
    if (!(panel instanceof HTMLElement)) return;
    panel.classList.remove("dio-token-hud-radial-palette", "dio-token-hud-radial-palette-nested");
    delete panel.dataset.dioTokenHudPaletteAnchor;
    for (const property of [
      "--dio-token-hud-palette-anchor-x",
      "--dio-token-hud-palette-anchor-y",
      "--dio-token-hud-palette-shift-x",
      "--dio-token-hud-palette-shift-y",
      "--dio-token-hud-palette-origin-x",
      "--dio-token-hud-palette-origin-y"
    ]) panel.style.removeProperty(property);
  }

  const TOKEN_HUD_ELEVATION_STEP = 1;

  function coreTokenHudObjectKey(app) {
    const token = app?.object;
    const document = token?.document ?? token;
    const tokenId = String(document?.id ?? token?.id ?? "");
    const sceneId = String(document?.parent?.id ?? canvas?.scene?.id ?? "");
    return `${sceneId}:${tokenId}`;
  }

  function coreTokenHudElevationUiState(app) {
    if (!app) return { objectKey: "", open: false, amount: String(TOKEN_HUD_ELEVATION_STEP) };
    const objectKey = coreTokenHudObjectKey(app);
    let ui = tokenHudElevationUiStates.get(app);
    if (!ui || ui.objectKey !== objectKey) {
      ui = { objectKey, open: false, amount: String(TOKEN_HUD_ELEVATION_STEP) };
      tokenHudElevationUiStates.set(app, ui);
    }
    return ui;
  }

  function coreTokenHudElevationLabel() {
    const key = "DIOHUD.TokenHud.Elevation.Label";
    const localized = localize(key);
    return localized && localized !== key ? localized : "Elevation";
  }

  function coreTokenHudElevationInput(item) {
    if (!(item instanceof HTMLElement)) return null;
    return item.querySelector("input, select, textarea");
  }

  function readCoreTokenHudElevationValue(state, item) {
    const input = item?._dioTokenHudElevationData?.nativeInput ?? coreTokenHudElevationInput(item);
    const data = item?._dioTokenHudElevationData;
    // The native field can be level-relative. While it contains our signed
    // command, retain its last displayed value instead of showing the delta.
    const rawValue = data?.submittedCommand != null && input?.value === data.submittedCommand
      ? data.displayBeforeSubmit
      : input?.value ?? state?.app?.object?.document?.elevation ?? 0;
    const number = Number(rawValue);
    return Number.isFinite(number) ? number : 0;
  }

  function dispatchCoreTokenHudElevationInput(data, command) {
    const input = data.nativeInput;
    if (!(input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement) || input.disabled || input.readOnly) return false;
    const previous = input.value;
    input.value = command;
    // A numeric or otherwise incompatible replacement field may discard "+".
    // Never submit an altered command as an absolute value.
    if (input.value !== command) {
      input.value = previous;
      return false;
    }
    data.submittedCommand = command;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }

  function syncCoreTokenHudElevationControl(state, item) {
    const data = item?._dioTokenHudElevationData;
    if (!data) return;
    const value = readCoreTokenHudElevationValue(state, item);
    const displayValue = Number.isInteger(value) ? String(value) : String(value);
    data.value.textContent = displayValue;
    data.indicator.setAttribute("aria-label", `${coreTokenHudElevationLabel()}: ${displayValue}`);
    data.indicator.setAttribute("title", coreTokenHudElevationLabel());
  }

  function closeCoreTokenHudElevationPopovers(state, except = null) {
    if (!state?.root) return;
    let closed = false;
    for (const item of state.root.querySelectorAll(".attribute.elevation.dio-token-hud-elevation-open")) {
      if (item === except) continue;
      const data = item._dioTokenHudElevationData;
      if (!data) continue;
      item.classList.remove("dio-token-hud-elevation-open");
      data.popover.hidden = true;
      data.indicator.setAttribute("aria-expanded", "false");
      closed = true;
    }
    if (closed || !except) coreTokenHudElevationUiState(state.app).open = false;
  }

  function applyCoreTokenHudElevationOpenState(state, item, { focus = false } = {}) {
    const data = item?._dioTokenHudElevationData;
    if (!data) return;
    const ui = coreTokenHudElevationUiState(state.app);
    item.classList.toggle("dio-token-hud-elevation-open", ui.open);
    data.popover.hidden = !ui.open;
    data.indicator.setAttribute("aria-expanded", ui.open ? "true" : "false");
    if (!ui.open) return;
    data.amountInput.value = ui.amount;
    syncCoreTokenHudElevationControl(state, item);
    if (!focus) return;
    const token = state.app?.object;
    requestAnimationFrame(() => {
      if (tokenHudRadialStates.get(state.root) !== state || !state.root?.isConnected
        || !item.isConnected || !state.root.contains(item) || item._dioTokenHudElevationData !== data
        || state.app?.object !== token || !coreTokenHudElevationUiState(state.app).open) return;
      try {
        data.amountInput.focus({ preventScroll: true });
      } catch (_error) {
        data.amountInput.focus();
      }
      data.amountInput.select?.();
    });
  }

  function setCoreTokenHudElevationOpen(state, item, open) {
    const data = item?._dioTokenHudElevationData;
    if (!data) return;
    const ui = coreTokenHudElevationUiState(state.app);
    if (open) closeCoreTokenHudElevationPopovers(state, item);
    ui.open = Boolean(open);
    ui.amount = String(data.amountInput.value || ui.amount || TOKEN_HUD_ELEVATION_STEP);
    applyCoreTokenHudElevationOpenState(state, item, { focus: open });
  }

  function stepCoreTokenHudElevationValue(state, item, direction) {
    const data = item?._dioTokenHudElevationData;
    if (!data) return;
    const ui = coreTokenHudElevationUiState(state.app);
    if (!item.isConnected || !state.root?.contains(item)) return;
    const enteredAmount = Math.abs(Number(data.amountInput.value));
    const sign = Math.sign(Number(direction));
    if (!Number.isFinite(enteredAmount) || enteredAmount === 0 || !sign || !Number.isFinite(sign)) return;
    // Foundry's native HUD interprets a leading +/- as a relative change.
    // Send the requested delta, not an absolute height (which may be negative
    // or relative to a viewed level). Leave movement and bounds to Foundry.
    const amount = enteredAmount;
    const command = `${sign < 0 ? "-" : "+"}${amount}`;
    data.displayBeforeSubmit = readCoreTokenHudElevationValue(state, item);
    // Persist the editor state before Foundry receives the native elevation
    // change. That submission may re-render the TokenHUD immediately.
    ui.open = true;
    ui.amount = String(data.amountInput.value || amount);
    dispatchCoreTokenHudElevationInput(data, command);
    syncCoreTokenHudElevationControl(state, item);
  }

  function restoreCoreTokenHudElevationControl(item) {
    const data = item?._dioTokenHudElevationData;
    if (!data) return;
    data.indicator.removeEventListener("pointerdown", data.handlers.indicatorPointerdown);
    data.indicator.removeEventListener("click", data.handlers.toggle);
    data.decrease.removeEventListener("click", data.handlers.decrease);
    data.increase.removeEventListener("click", data.handlers.increase);
    data.popover.removeEventListener("pointerdown", data.handlers.absorbPointer);
    data.nativeInput.removeEventListener("input", data.handlers.sync);
    data.nativeInput.removeEventListener("change", data.handlers.sync);
    data.amountInput.removeEventListener("input", data.handlers.amountInput);
    data.amountInput.removeEventListener("change", data.handlers.amountInput);
    data.amountInput.removeEventListener("keydown", data.handlers.amountKeydown);
    item.classList.remove("dio-token-hud-elevation-control", "dio-token-hud-elevation-open");
    data.indicator.remove();
    data.popover.remove();
    data.nativeInput.classList.remove("dio-token-hud-elevation-native-input");
    data.amountInput.remove();
    data.nativeIcon?.classList.remove("dio-token-hud-elevation-native-icon");
    for (const child of data.originalChildren) {
      if (child.parentNode === item) item.appendChild(child);
      else if (child instanceof Node) item.appendChild(child);
    }
    delete item._dioTokenHudElevationData;
  }

  function ensureCoreTokenHudElevationControl(state, item) {
    if (!(item instanceof HTMLElement)) return null;
    let data = item._dioTokenHudElevationData;
    // The elevation wrapper and all of its module-owned descendants are core HUD
    // UI, never late third-party ring controls. Clear any stale pending-layout
    // marker left by an earlier render/module version before synchronizing it.
    item.classList.remove("dio-token-hud-awaiting-ring-layout");
    if (data?.nativeInput?.isConnected) {
      data.indicator?.classList?.remove("dio-token-hud-awaiting-ring-layout");
      data.popover?.classList?.remove("dio-token-hud-awaiting-ring-layout");
      data.popover?.querySelectorAll?.(".dio-token-hud-awaiting-ring-layout")?.forEach?.(node => node.classList.remove("dio-token-hud-awaiting-ring-layout"));
      syncCoreTokenHudElevationControl(state, item);
      return data;
    }
    const nativeInput = coreTokenHudElevationInput(item);
    if (!(nativeInput instanceof HTMLElement)) return null;
    const nativeIcon = item.querySelector(":scope > i, i");
    const indicator = document.createElement("button");
    indicator.type = "button";
    indicator.className = "dio-token-hud-elevation-indicator";
    indicator.setAttribute("aria-haspopup", "true");
    indicator.setAttribute("aria-expanded", "false");
    indicator.dataset.dioTokenHudElevationToggle = "true";
    const value = document.createElement("span");
    value.className = "dio-token-hud-elevation-value";
    indicator.appendChild(value);

    const popover = document.createElement("div");
    popover.className = "dio-token-hud-elevation-popover";
    popover.hidden = true;
    popover.setAttribute("role", "group");
    popover.setAttribute("aria-label", coreTokenHudElevationLabel());

    const decrease = document.createElement("button");
    decrease.type = "button";
    decrease.className = "dio-token-hud-elevation-step dio-token-hud-elevation-step-decrease";
    decrease.textContent = "−";
    decrease.setAttribute("aria-label", localize("DIOHUD.TokenHud.Elevation.Decrease"));

    const increase = document.createElement("button");
    increase.type = "button";
    increase.className = "dio-token-hud-elevation-step dio-token-hud-elevation-step-increase";
    increase.textContent = "+";
    increase.setAttribute("aria-label", localize("DIOHUD.TokenHud.Elevation.Increase"));

    const amountInput = document.createElement("input");
    amountInput.type = "number";
    amountInput.inputMode = "decimal";
    amountInput.min = "0";
    amountInput.step = "any";
    amountInput.value = coreTokenHudElevationUiState(state.app).amount;
    amountInput.className = "dio-token-hud-elevation-amount-input";
    amountInput.setAttribute("aria-label", localize("DIOHUD.TokenHud.Elevation.Amount"));
    amountInput.setAttribute("title", localize("DIOHUD.TokenHud.Elevation.Amount"));

    nativeInput.classList.add("dio-token-hud-elevation-native-input");
    // Preserve native input type and attributes: text input carries signed
    // delta syntax, and native disabled/readonly state must remain intact.
    nativeIcon?.classList.add("dio-token-hud-elevation-native-icon");

    const handlers = {
      indicatorPointerdown: event => {
        if (event.button !== 0) return;
        // BasePlaceableHUD deliberately lets non-interactive HUD space fall
        // through to the Canvas. Keep this custom trigger inside the HUD event
        // boundary so pressing it cannot be interpreted as a Canvas click which
        // closes the Token HUD before the click handler runs.
        event.stopPropagation();
      },
      toggle: event => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.stopPropagation();
        setCoreTokenHudElevationOpen(state, item, !item.classList.contains("dio-token-hud-elevation-open"));
      },
      decrease: event => {
        event.preventDefault();
        event.stopPropagation();
        stepCoreTokenHudElevationValue(state, item, -1);
      },
      increase: event => {
        event.preventDefault();
        event.stopPropagation();
        stepCoreTokenHudElevationValue(state, item, 1);
      },
      absorbPointer: event => {
        event.stopPropagation();
      },
      sync: () => syncCoreTokenHudElevationControl(state, item),
      amountInput: event => {
        // This is a local amount editor, not a native document form field.
        event.stopPropagation();
        coreTokenHudElevationUiState(state.app).amount = String(amountInput.value || TOKEN_HUD_ELEVATION_STEP);
      },
      amountKeydown: event => {
        if (event.key === "Enter") {
          event.preventDefault();
          event.stopPropagation();
          return;
        }
        if (event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        setCoreTokenHudElevationOpen(state, item, false);
        indicator.focus();
      }
    };

    indicator.addEventListener("pointerdown", handlers.indicatorPointerdown);
    indicator.addEventListener("click", handlers.toggle);
    decrease.addEventListener("click", handlers.decrease);
    increase.addEventListener("click", handlers.increase);
    popover.addEventListener("pointerdown", handlers.absorbPointer);
    nativeInput.addEventListener("input", handlers.sync);
    nativeInput.addEventListener("change", handlers.sync);
    amountInput.addEventListener("input", handlers.amountInput);
    amountInput.addEventListener("change", handlers.amountInput);
    amountInput.addEventListener("keydown", handlers.amountKeydown);

    data = {
      nativeInput,
      amountInput,
      nativeIcon,
      indicator,
      value,
      popover,
      decrease,
      increase,
      handlers,
      originalChildren: [...item.childNodes]
    };
    item._dioTokenHudElevationData = data;
    item.classList.add("dio-token-hud-elevation-control");
    item.append(indicator, popover);
    popover.append(decrease, amountInput, increase);
    item.classList.remove("dio-token-hud-awaiting-ring-layout");
    indicator.classList.remove("dio-token-hud-awaiting-ring-layout");
    popover.classList.remove("dio-token-hud-awaiting-ring-layout");
    syncCoreTokenHudElevationControl(state, item);
    applyCoreTokenHudElevationOpenState(state, item);
    return data;
  }

  function tokenHudControlIsExcluded(root, node, elevation = null) {
    if (!(node instanceof HTMLElement) || !root.contains(node)) return true;
    if (node === elevation) return false;
    if (node.matches("input, select, textarea, option")) return true;
    if (node.closest(TOKEN_HUD_RESOURCE_FIELD_SELECTOR)) return true;
    if (node.closest(TOKEN_HUD_PANEL_SELECTOR)) return true;
    if (node.classList.contains("dio-token-hud-standard-status-hidden")) return true;
    if (node.hidden || node.getAttribute("aria-hidden") === "true") return true;

    // Prefer the outer interactive control when a module nests an icon/action
    // node inside its own button. This prevents one third-party button from
    // being counted more than once.
    const ancestor = node.parentElement?.closest?.(TOKEN_HUD_CONTROL_SELECTOR);
    if (ancestor && ancestor !== root && root.contains(ancestor)) return true;
    return false;
  }

  function tokenHudPaletteForControl(root, control) {
    if (!(control instanceof HTMLElement)) return null;
    const paletteName = String(control.dataset?.palette ?? "").trim();
    if (paletteName) {
      const escaped = CSS.escape(paletteName);
      const palette = root.querySelector(`.palette[data-palette="${escaped}"]`);
      if (palette) return palette;
    }
    const controlledId = String(control.getAttribute("aria-controls") ?? "").trim();
    if (controlledId) {
      const target = root.querySelector(`#${CSS.escape(controlledId)}`) ?? document.getElementById(controlledId);
      if (target instanceof HTMLElement && (root.contains(target) || target === root)) return target;
    }

    // Compatibility fallback for third-party Token HUD controls whose flyout is
    // a custom sibling rather than a Foundry palette/menu. This intentionally
    // runs only after semantic discovery and requires an exact control selector,
    // avoiding a broad heuristic that could accidentally reposition unrelated
    // module content inside the HUD.
    for (const adapter of TOKEN_HUD_PANEL_COMPATIBILITY) {
      if (!control.matches?.(adapter.controlSelector)) continue;
      const panel = root.querySelector(adapter.panelSelector);
      if (panel instanceof HTMLElement) return panel;
    }
    return null;
  }

  function isStandardTokenHudStatusControl(root, control) {
    if (!(control instanceof HTMLElement)) return false;
    if (control.closest(TOKEN_HUD_PANEL_SELECTOR)) return false;
    if (!control.classList.contains("control-icon")) return false;
    const action = String(control.dataset?.action ?? "").toLowerCase();
    const paletteName = String(control.dataset?.palette ?? "").toLowerCase();
    if (/status|effect|condition/.test(action) || /status|effect|condition/.test(paletteName)) return true;

    // Foundry's standard status control is a palette trigger. Detect it by the
    // contents of the linked native palette instead of depending on one exact
    // data-palette name, which has changed across Foundry releases.
    const palette = tokenHudPaletteForControl(root, control);
    if (!palette) return false;
    return Boolean(palette.querySelector('[data-action="effect"][data-status-id], [data-status-id], .status-effect'));
  }

  function applyCoreTokenHudStatusVisibility(root) {
    const hideStatus = Boolean(moduleSetting("hideStandardTokenHudStatus", false));
    root.querySelectorAll(".dio-token-hud-standard-status-hidden")
      .forEach(node => node.classList.remove("dio-token-hud-standard-status-hidden"));
    if (!hideStatus) return;
    for (const control of root.querySelectorAll(TOKEN_HUD_CONTROL_SELECTOR)) {
      if (isStandardTokenHudStatusControl(root, control)) control.classList.add("dio-token-hud-standard-status-hidden");
    }
  }

  function coreTokenHudMovementRawSpeed(movement, type) {
    const speeds = movement?.speeds ?? movement ?? {};
    const value = Number(speeds?.[type] ?? movement?.[type] ?? 0);
    return Number.isFinite(value) && value > 0 ? value : 0;
  }

  function coreTokenHudMovementActionSpeed(actor, type) {
    const movement = actor?.system?.attributes?.movement ?? {};
    const direct = coreTokenHudMovementRawSpeed(movement, type);
    if (direct > 0) return direct;

    const walk = coreTokenHudMovementRawSpeed(movement, "walk");
    const movementType = CONFIG?.DND5E?.movementTypes?.[type];
    // DnD5e 5.3.3 marks Climb and Swim with walkFallback and charges one
    // additional foot per foot when the actor has no dedicated speed. Crawl
    // uses the same doubled-cost rule through its dedicated movement action.
    if (movementType?.walkFallback || type === "crawl") return walk / 2;
    return 0;
  }

  function coreTokenHudMovementActionLabel(type) {
    const config = CONFIG?.Token?.movement?.actions?.[type]
      ?? CONFIG?.DND5E?.movementTypes?.[type]
      ?? null;
    const label = config?.label ?? type;
    try { return game.i18n.localize(label); }
    catch (_error) { return String(label ?? type); }
  }

  function coreTokenHudMovementSpeedModel(app) {
    const token = app?.object;
    const actor = token?.actor ?? token?.document?.actor ?? null;
    if (!token || !actor) return null;
    const tokenDocument = token?.document ?? token;
    const movement = actor?.system?.attributes?.movement ?? {};
    const selectedType = String(tokenDocument?.movementAction
      ?? CONFIG?.Token?.movement?.defaultAction
      ?? "walk").trim() || "walk";
    const value = coreTokenHudMovementActionSpeed(actor, selectedType);
    const unit = movement?.units || "ft";
    return {
      type: selectedType,
      value,
      display: formatMovementNumber(value),
      unit,
      label: coreTokenHudMovementActionLabel(selectedType)
    };
  }

  function restoreCoreTokenHudMovementSpeedIndicator(item) {
    if (!(item instanceof HTMLElement)) return;
    const data = item._dioTokenHudMovementSpeedData;
    data?.valueElement?.remove?.();
    item.classList.remove("dio-token-hud-movement-speed-control");
    delete item.dataset.dioTokenHudMovementSpeed;
    delete item.dataset.dioTokenHudMovementType;
    delete item._dioTokenHudMovementSpeedData;
  }

  function ensureCoreTokenHudMovementSpeedIndicator(state, item) {
    if (!(item instanceof HTMLElement)) return null;
    const model = coreTokenHudMovementSpeedModel(state?.app);
    if (!model) {
      restoreCoreTokenHudMovementSpeedIndicator(item);
      return null;
    }

    let data = item._dioTokenHudMovementSpeedData;
    if (!data?.valueElement?.isConnected) {
      const valueElement = document.createElement("span");
      valueElement.className = "dio-token-hud-movement-speed-value";
      valueElement.setAttribute("aria-hidden", "true");
      item.appendChild(valueElement);
      data = { valueElement };
      item._dioTokenHudMovementSpeedData = data;
    }

    data.valueElement.textContent = model.display;
    data.valueElement.title = `${model.label}: ${model.display} ${model.unit}`;
    item.classList.add("dio-token-hud-movement-speed-control");
    item.dataset.dioTokenHudMovementSpeed = model.display;
    item.dataset.dioTokenHudMovementType = model.type;
    return model;
  }

  function coreTokenHudCanonicalControlKind(root, control) {
    if (!(control instanceof HTMLElement)) return null;
    if (control.matches?.(".attribute.elevation")) return "elevation";
    if (control.classList.contains("dio-token-hud-revert")) return "revert";

    const action = String(control.dataset?.action ?? "").trim().toLowerCase();
    if (action === "sort") return "sort";
    if (action === "level") return "level";
    if (action === "config") return "config";
    if (action === "locked" || action === "lock") return "locked";
    if (action === "visibility") return "visibility";
    if (action === "target") return "target";
    if (action === "combat") return "combat";
    if (action === "movementaction" || action === "movement-action") return "movement";

    // In Foundry v14 the visible movement control may be a palette trigger while
    // the actual movementAction buttons live inside the linked palette. Detect
    // that relationship semantically rather than relying on an icon or DOM order.
    const paletteName = String(control.dataset?.palette ?? "").trim().toLowerCase();
    if (/(?:^|[-_])movement(?:action)?(?:$|[-_])/.test(paletteName)) return "movement";
    if (/(?:^|[-_])levels?(?:$|[-_])/.test(paletteName)) return "level";
    const palette = tokenHudPaletteForControl(root, control);
    if (palette?.querySelector?.('[data-action="movementAction"], [data-action="movement-action"]')) return "movement";
    if (palette?.querySelector?.('[data-action="level"]')) return "level";
    return null;
  }

  function stabilizeCoreTokenHudStealthyOrder(items) {
    const ordered = [...items];
    const slots = [];
    const controls = [];
    const semanticOrder = new Map([["perception", 0], ["stealth", 1]]);

    for (let index = 0; index < ordered.length; index += 1) {
      const item = ordered[index];
      if (!item?.matches?.('.dio-token-hud-stealthy-field[data-dio-token-hud-compat-module="stealthy"]')) continue;
      const kind = String(item.dataset?.dioTokenHudStealthyKind ?? "").trim();
      if (!semanticOrder.has(kind)) continue;
      slots.push(index);
      controls.push(item);
    }

    // A passive fallback is replaced by a newly wrapped native Stealthy input
    // once that skill becomes banked. The replacement is appended later in the
    // TokenHUD DOM, so raw DOM order can invert Perception and Stealth even
    // though they represent the same two radial slots. Re-apply their semantic
    // order inside the slots they already occupy, without disturbing unrelated
    // core or third-party controls.
    if (controls.length < 2) return ordered;
    controls.sort((a, b) => {
      const aKind = String(a.dataset?.dioTokenHudStealthyKind ?? "").trim();
      const bKind = String(b.dataset?.dioTokenHudStealthyKind ?? "").trim();
      return (semanticOrder.get(aKind) ?? 99) - (semanticOrder.get(bKind) ?? 99);
    });
    slots.forEach((slot, index) => { ordered[slot] = controls[index]; });
    return ordered;
  }

  function orderCoreTokenHudRingItems(root, items, elevation) {
    if (!(elevation instanceof HTMLElement) || !items.includes(elevation)) return stabilizeCoreTokenHudStealthyOrder(items);

    const canonical = new Map([["elevation", elevation]]);
    for (const item of items) {
      if (item === elevation) continue;
      const kind = coreTokenHudCanonicalControlKind(root, item);
      if (kind && !canonical.has(kind)) canonical.set(kind, item);
    }

    // The elevation indicator remains the fixed 12 o'clock anchor. Keep the
    // user-facing core controls adjacent to it in a stable semantic sequence:
    // clockwise/right: elevation -> visibility -> movement speed;
    // counter-clockwise/left: elevation -> level -> sort -> locked.
    // In the clockwise array the left-side controls therefore appear in reverse
    // order at the end so wrapping around 360deg places level immediately left
    // of elevation. Target/combat remain stable after movement on the right,
    // config stays farther around the left side, and third-party controls remain
    // adaptive in the unreserved arc. Revert occupies the next left-side slot
    // beside config rather than joining the third-party extras.
    const reservedKinds = new Set(["elevation", "visibility", "movement", "target", "combat", "config", "revert", "locked", "sort", "level"]);
    const reservedItems = new Set(
      [...reservedKinds].map(kind => canonical.get(kind)).filter(Boolean)
    );
    const extras = stabilizeCoreTokenHudStealthyOrder(items.filter(item => !reservedItems.has(item)));
    const ordered = [
      canonical.get("elevation"),
      canonical.get("visibility"),
      canonical.get("movement"),
      canonical.get("target"),
      canonical.get("combat"),
      ...extras,
      canonical.get("config"),
      canonical.get("revert"),
      canonical.get("locked"),
      canonical.get("sort"),
      canonical.get("level")
    ].filter(Boolean);

    // Keep duplicate controls even when another module reuses a core data-action.
    // Only the first semantic match owns a reserved slot; duplicates remain in the
    // adaptive portion of the ring.
    for (const item of items) {
      if (ordered.includes(item)) continue;
      ordered.splice(Math.max(4, ordered.length - 4), 0, item);
    }

    for (const item of ordered) {
      const kind = coreTokenHudCanonicalControlKind(root, item);
      if (kind && reservedKinds.has(kind) && canonical.get(kind) === item) item.dataset.dioTokenHudFixedSlot = kind;
      else delete item.dataset.dioTokenHudFixedSlot;
    }
    return ordered;
  }

  function collectCoreTokenHudRingItems(root) {
    const elevation = root.querySelector(".col.left > .attribute.elevation, .attribute.elevation");
    const candidates = [...root.querySelectorAll(TOKEN_HUD_CONTROL_SELECTOR)]
      .filter(node => !tokenHudControlIsExcluded(root, node, elevation));
    const items = [];
    if (elevation instanceof HTMLElement) items.push(elevation);
    for (const node of candidates) {
      if (node === elevation || elevation?.contains?.(node)) continue;
      if (!items.includes(node)) items.push(node);
    }
    return orderCoreTokenHudRingItems(root, items, elevation);
  }

  function coreTokenHudDisplayedTokenSize(app, root) {
    const token = app?.object;
    const rootRect = root?.getBoundingClientRect?.();
    const stageScaleX = Math.abs(Number(canvas?.stage?.scale?.x) || 1);
    const stageScaleY = Math.abs(Number(canvas?.stage?.scale?.y) || stageScaleX || 1);
    const tokenWidth = Math.max(1, Number(token?.w ?? token?.bounds?.width) || 100);
    const tokenHeight = Math.max(1, Number(token?.h ?? token?.bounds?.height) || 100);
    const fallbackWidth = tokenWidth * stageScaleX;
    const fallbackHeight = tokenHeight * stageScaleY;
    const baseWidth = Number(rootRect?.width) > 16 ? Number(rootRect.width) : fallbackWidth;
    const baseHeight = Number(rootRect?.height) > 16 ? Number(rootRect.height) : fallbackHeight;

    // Retained as a diagnostic/compatibility metric for existing adapters. The
    // radial ring itself is intentionally screen-space UI and no longer uses
    // Token footprint or texture scale to determine control size or spacing.
    return {
      width: Math.max(24, baseWidth),
      height: Math.max(24, baseHeight)
    };
  }

  function coreTokenHudBaseItemSize(_app, _root, count) {
    // Token scene footprint must not change the screen-space appearance of the
    // radial HUD. Keep the nominal control size stable and only compact it when
    // the number of controls itself requires more circumference.
    let size = 36;
    if (count > 12) size *= Math.sqrt(12 / count);
    return clampTokenHudNumber(size, 27, 42, 36);
  }

  function coreTokenHudIntrinsicSize(state, item) {
    let stored = state.intrinsicSizes.get(item);
    if (stored) return stored;
    const rect = item.getBoundingClientRect?.();
    let width = Number(rect?.width) || Number(item.offsetWidth) || 36;
    let height = Number(rect?.height) || Number(item.offsetHeight) || 36;
    width = clampTokenHudNumber(width, 18, 160, 36);
    height = clampTokenHudNumber(height, 18, 100, 36);
    stored = { width, height };
    state.intrinsicSizes.set(item, stored);
    return stored;
  }

  function coreTokenHudItemMetrics(state, item, baseSize) {
    const intrinsic = coreTokenHudIntrinsicSize(state, item);
    const isElevation = item.matches?.(".attribute.elevation");
    const isStealthyField = item.matches?.('.dio-token-hud-stealthy-field[data-dio-token-hud-compat-module="stealthy"]');
    const isMovementSpeedControl = item.classList?.contains("dio-token-hud-movement-speed-control");
    const hasField = Boolean(item.querySelector?.("input, select, textarea"));
    const aspect = clampTokenHudNumber(intrinsic.width / Math.max(1, intrinsic.height), 0.45, 3.2, 1);
    let width = baseSize;
    let height = baseSize;
    if (isElevation) {
      width = Math.max(30, baseSize);
      height = width;
    } else if (isStealthyField || isMovementSpeedControl) {
      height = baseSize;
      width = clampTokenHudNumber(baseSize * 1.75, 54, 74, 63);
    } else if (hasField || aspect > 1.3) {
      height = baseSize;
      width = Math.min(baseSize * 3.2, baseSize * aspect);
    } else if (aspect < 0.77) {
      width = baseSize;
      height = Math.min(baseSize * 2.4, baseSize / aspect);
    }
    const diameter = Math.hypot(width, height);
    // Packing around a ring is governed by the control's tangential footprint,
    // not by the diagonal of its bounding box. Using the diagonal for every
    // circular button reserves about 41% too much arc for square controls.
    // Stealthy pill controls rotate their long axis radially, so only the short
    // side consumes tangential arc space around the ring.
    const radialPill = isStealthyField || isMovementSpeedControl;
    const packingSpan = radialPill ? height : Math.max(width, height);
    return { item, width, height, diameter, packingSpan, halfDiagonal: diameter / 2, radialPill };
  }

  function coreTokenHudRingGeometry(app, root, metrics, baseSize) {
    const tokenSize = coreTokenHudDisplayedTokenSize(app, root);
    const count = Math.max(1, metrics.length);

    // Geometry is screen-space UI, not token-footprint geometry. A 0.5x, 1x or
    // 4x Token with the same controls therefore gets the same button size, arc
    // spacing and ring radius. Only the actual control count/intrinsic sizes may
    // expand the ring to prevent overlap. tokenSize remains in the returned
    // diagnostics for compatibility but deliberately does not influence radius.
    const gap = clampTokenHudNumber(baseSize * 0.12, 3, 6, 4);
    const packedSpan = metrics.reduce((sum, metric) => sum + metric.packingSpan, 0);
    const requiredCircumference = packedSpan + (gap * count);
    const crowdRadius = requiredCircumference / (Math.PI * 2);
    const minimumRadius = Math.max(36, baseSize * 1.05);
    const radius = Math.max(minimumRadius, crowdRadius);

    const circumference = Math.PI * 2 * radius;
    const distributedGap = Math.max(gap, (circumference - packedSpan) / count);

    let cursor = 0;
    const firstCenterArc = metrics[0]?.packingSpan / 2 || 0;
    const placed = metrics.map(metric => {
      const centerArc = cursor + (metric.packingSpan / 2);
      const angleRadians = (centerArc - firstCenterArc) / radius;
      const angle = (angleRadians * 180) / Math.PI;
      cursor += metric.packingSpan + distributedGap;
      return { ...metric, angle };
    });
    return { radius, baseSize, gap: distributedGap, tokenSize, placed };
  }

  function tokenHudPanelForRingItem(root, item) {
    return tokenHudPaletteForControl(root, item);
  }

  function coreTokenHudPanelCornerAnchor(metric, radius, nested = false) {
    const radians = metric.angle * (Math.PI / 180);
    const radialX = Math.sin(radians);
    const radialY = -Math.cos(radians);

    if (metric.radialPill && !nested) {
      const tangentX = Math.cos(radians);
      const tangentY = Math.sin(radians);
      const xDirection = radialX < -0.001 ? -1 : 1;
      const yDirection = radialY < -0.001 ? -1 : 1;
      const quadrantX = xDirection;
      const quadrantY = yDirection;
      const tangentDot = (tangentX * quadrantX) + (tangentY * quadrantY);
      const tangentSign = tangentDot < 0 ? -1 : 1;
      const centerX = radialX * radius;
      const centerY = radialY * radius;
      const anchorX = centerX + (radialX * metric.width / 2) + (tangentX * tangentSign * metric.height / 2);
      const anchorY = centerY + (radialY * metric.width / 2) + (tangentY * tangentSign * metric.height / 2);
      const shiftX = xDirection < 0 ? "-100%" : "0%";
      const shiftY = yDirection < 0 ? "-100%" : "0%";
      const originX = xDirection < 0 ? "100%" : "0%";
      const originY = yDirection < 0 ? "100%" : "0%";
      const parentVertical = yDirection < 0 ? "top" : "bottom";
      const parentHorizontal = xDirection < 0 ? "left" : "right";
      const panelVertical = yDirection < 0 ? "bottom" : "top";
      const panelHorizontal = xDirection < 0 ? "right" : "left";
      const anchorName = `parent-radial-${parentVertical}-${parentHorizontal}--panel-${panelVertical}-${panelHorizontal}`;
      return { anchorX, anchorY, shiftX, shiftY, originX, originY, anchorName };
    }

    // A palette grows into the same quadrant as its parent control. Its inward
    // corner is pinned directly to the parent's outward corner, so opening the
    // menu never sends it back across the token or over the ring centre.
    const xDirection = radialX < -0.001 ? -1 : 1;
    const yDirection = radialY < -0.001 ? -1 : 1;

    // Native Foundry palettes are positioned in TokenHUD/root coordinates, but
    // some third-party flyouts (Token HUD Wildcard among them) are DOM children
    // of their trigger control. An absolutely positioned nested flyout therefore
    // uses the trigger itself as its containing block. Feeding root-space ring
    // coordinates into that local coordinate system adds the ring displacement a
    // second time and sends the menu far away. For nested flyouts the parent's
    // centre is the local origin; only the half-control corner offset is needed.
    const centerX = nested ? 0 : radialX * radius;
    const centerY = nested ? 0 : radialY * radius;
    const anchorX = centerX + (xDirection * metric.width / 2);
    const anchorY = centerY + (yDirection * metric.height / 2);
    const shiftX = xDirection < 0 ? "-100%" : "0%";
    const shiftY = yDirection < 0 ? "-100%" : "0%";
    const originX = xDirection < 0 ? "100%" : "0%";
    const originY = yDirection < 0 ? "100%" : "0%";

    const parentVertical = yDirection < 0 ? "top" : "bottom";
    const parentHorizontal = xDirection < 0 ? "left" : "right";
    const panelVertical = yDirection < 0 ? "bottom" : "top";
    const panelHorizontal = xDirection < 0 ? "right" : "left";
    const anchorName = `parent-${parentVertical}-${parentHorizontal}--panel-${panelVertical}-${panelHorizontal}`;
    return { anchorX, anchorY, shiftX, shiftY, originX, originY, anchorName };
  }

  function positionCoreTokenHudPanels(state, geometry) {
    const activePanels = new Set();
    for (const metric of geometry.placed) {
      // Elevation has its own purpose-built popover and must not inherit the
      // generic radial palette positioning used by every other ring control.
      if (metric.item.matches?.(".attribute.elevation")) continue;
      const panel = tokenHudPanelForRingItem(state.root, metric.item);
      if (!(panel instanceof HTMLElement)) continue;

      const nested = metric.item.contains(panel);
      const anchor = coreTokenHudPanelCornerAnchor(metric, geometry.radius, nested);
      panel.classList.add("dio-token-hud-radial-palette");
      panel.classList.toggle("dio-token-hud-radial-palette-nested", nested);
      panel.dataset.dioTokenHudPaletteAnchor = anchor.anchorName;
      panel.style.setProperty("--dio-token-hud-palette-anchor-x", `${anchor.anchorX.toFixed(2)}px`);
      panel.style.setProperty("--dio-token-hud-palette-anchor-y", `${anchor.anchorY.toFixed(2)}px`);
      panel.style.setProperty("--dio-token-hud-palette-shift-x", anchor.shiftX);
      panel.style.setProperty("--dio-token-hud-palette-shift-y", anchor.shiftY);
      panel.style.setProperty("--dio-token-hud-palette-origin-x", anchor.originX);
      panel.style.setProperty("--dio-token-hud-palette-origin-y", anchor.originY);
      activePanels.add(panel);
    }
    for (const panel of state.panels) if (!activePanels.has(panel)) resetCoreTokenHudRadialPanel(panel);
    state.panels = activePanels;
  }

  function clearCoreTokenHudRing(state) {
    if (state.frame) cancelAnimationFrame(state.frame);
    if (state.settleTimer) clearTimeout(state.settleTimer);
    state.frame = state.settleTimer = 0;
    for (const timer of state.timers) clearTimeout(timer);
    state.timers.clear();
    for (const item of state.items) {
      resetCoreTokenHudRingItem(item);
      restoreCoreTokenHudElevationControl(item);
    }
    for (const panel of state.panels) resetCoreTokenHudRadialPanel(panel);
    state.items.clear();
    state.panels.clear();
    state.root.querySelectorAll(".dio-token-hud-resource-fields-hidden")
      .forEach(node => node.classList.remove("dio-token-hud-resource-fields-hidden"));
    state.root.querySelectorAll(".dio-token-hud-awaiting-ring-layout")
      .forEach(node => node.classList.remove("dio-token-hud-awaiting-ring-layout"));
    restoreTokenHudStealthyCompatibility(state.root);
    state.root.classList.remove("dio-token-hud-radial", "dio-token-hud-layout-pending");
    state.root.style.removeProperty("--dio-token-hud-ring-radius");
    state.root.style.removeProperty("--dio-token-hud-base-item-size");
    if (state.initialSettleTimer) clearTimeout(state.initialSettleTimer);
    if (state.initialMaxTimer) clearTimeout(state.initialMaxTimer);
    state.initialSettleTimer = 0;
    state.initialMaxTimer = 0;
    state.initializing = false;
    state.hasLaidOut = false;
  }






  function layoutCoreTokenHud(state) {
    const { root, app } = state;
    if (!root?.isConnected) {
      teardownCoreTokenHudRadial(root);
      return;
    }
    applyCoreTokenHudStatusVisibility(root);
    const enabled = Boolean(moduleSetting("replaceTokenHud", false));
    root.classList.toggle("dio-token-hud-radial", enabled);
    if (!enabled) {
      clearCoreTokenHudRing(state);
      applyCoreTokenHudStatusVisibility(root);
      return;
    }

    root.querySelectorAll(TOKEN_HUD_RESOURCE_FIELD_SELECTOR)
      .forEach(node => node.classList.add("dio-token-hud-resource-fields-hidden"));

    ensureTokenHudStealthyCompatibility(root, app);
    decorateTransformation(app, root);

    const items = collectCoreTokenHudRingItems(root);
    for (const item of items) {
      if (item.dataset?.dioTokenHudFixedSlot === "movement") ensureCoreTokenHudMovementSpeedIndicator(state, item);
    }
    const activeItems = new Set(items);
    for (const oldItem of state.items) if (!activeItems.has(oldItem)) {
      resetCoreTokenHudRingItem(oldItem);
      restoreCoreTokenHudElevationControl(oldItem);
    }

    const baseSize = coreTokenHudBaseItemSize(app, root, items.length);
    const metrics = items.map(item => coreTokenHudItemMetrics(state, item, baseSize));
    const geometry = coreTokenHudRingGeometry(app, root, metrics, baseSize);
    root.style.setProperty("--dio-token-hud-ring-radius", `${geometry.radius.toFixed(2)}px`);
    root.style.setProperty("--dio-token-hud-base-item-size", `${baseSize.toFixed(2)}px`);

    for (const metric of geometry.placed) {
      const { item } = metric;
      if (item.matches?.(".attribute.elevation")) ensureCoreTokenHudElevationControl(state, item);
      item.dataset.dioTokenHudRingItem = "true";
      item.dataset.dioTokenHudRingSized = "true";
      item.classList.add("dio-token-hud-ring-sized");
      item.classList.remove("dio-token-hud-awaiting-ring-layout");
      item.style.setProperty("--dio-token-hud-angle", `${metric.angle.toFixed(3)}deg`);
      item.style.setProperty("--dio-token-hud-counter-angle", `${(-metric.angle).toFixed(3)}deg`);
      item.style.setProperty("--dio-token-hud-item-width", `${metric.width.toFixed(2)}px`);
      item.style.setProperty("--dio-token-hud-item-height", `${metric.height.toFixed(2)}px`);
      item.style.setProperty("--dio-token-hud-icon-size", `${Math.max(16, baseSize * 0.53).toFixed(2)}px`);
      if (item.matches?.('.dio-token-hud-stealthy-field[data-dio-token-hud-compat-module="stealthy"]')) {
        const pillRotation = metric.angle - 90;
        const anchorShift = Math.max(0, (metric.width / 2) - 14);
        item.style.setProperty("--dio-token-hud-stealthy-pill-rotation", `${pillRotation.toFixed(3)}deg`);
        item.style.setProperty("--dio-token-hud-stealthy-content-rotation", `${(-pillRotation).toFixed(3)}deg`);
        item.style.setProperty("--dio-token-hud-stealthy-anchor-shift", `${anchorShift.toFixed(2)}px`);
      }
      if (item.classList?.contains("dio-token-hud-movement-speed-control")) {
        const pillRotation = metric.angle - 90;
        const anchorShift = Math.max(0, (metric.width / 2) - 14);
        item.style.setProperty("--dio-token-hud-movement-pill-rotation", `${pillRotation.toFixed(3)}deg`);
        item.style.setProperty("--dio-token-hud-movement-content-rotation", `${(-pillRotation).toFixed(3)}deg`);
        item.style.setProperty("--dio-token-hud-movement-anchor-shift", `${anchorShift.toFixed(2)}px`);
      }
    }

    state.items = activeItems;
    positionCoreTokenHudPanels(state, geometry);
    state.hasLaidOut = true;

    // Reveal only the fully assembled circle. No zoom, per-button transition, or
    // intermediate radial animation is used.
    root.classList.remove("dio-token-hud-layout-pending");
  }

  function coreTokenHudMutationAffectsLayout(records = []) {
    const selector = `${TOKEN_HUD_CONTROL_SELECTOR}, ${TOKEN_HUD_PANEL_SELECTOR}, ${TOKEN_HUD_RESOURCE_FIELD_SELECTOR}`;
    for (const record of records) {
      for (const node of [...(record.addedNodes ?? []), ...(record.removedNodes ?? [])]) {
        if (!(node instanceof HTMLElement)) continue;
        if (node.matches?.(selector) || node.querySelector?.(selector)) return true;
      }
    }
    return false;
  }

  function markCoreTokenHudAddedControlsPending(state, records = []) {
    const root = state?.root;
    if (!(root instanceof HTMLElement)) return;
    const elevation = root.querySelector(".col.left > .attribute.elevation, .attribute.elevation");
    const candidates = new Set();
    for (const record of records) {
      for (const added of record.addedNodes ?? []) {
        if (!(added instanceof HTMLElement)) continue;
        if (added.matches?.(TOKEN_HUD_CONTROL_SELECTOR)) candidates.add(added);
        for (const node of added.querySelectorAll?.(TOKEN_HUD_CONTROL_SELECTOR) ?? []) candidates.add(node);
      }
    }
    for (const node of candidates) {
      if (node.dataset?.dioTokenHudRingItem === "true") continue;
      // Elevation is a Dio-owned composite control. ensureCoreTokenHudElevationControl
      // inserts its clickable indicator and +/- popover into the native elevation
      // wrapper. Those inner buttons match TOKEN_HUD_CONTROL_SELECTOR but they are
      // not independent ring items and must never be hidden as late third-party
      // controls. Otherwise the outer elevation slot remains present while its
      // only visible indicator is permanently visibility:hidden.
      if (elevation instanceof HTMLElement && (node === elevation || elevation.contains(node))) continue;
      if (tokenHudControlIsExcluded(root, node, elevation)) continue;
      // MutationObserver callbacks run before the browser paints the DOM mutation.
      // Hiding the raw control here prevents a module's native column placement
      // from ever becoming visible while we wait for the debounced radial layout.
      node.classList.add("dio-token-hud-awaiting-ring-layout");
    }
  }

  function finalizeCoreTokenHudInitialLayout(state) {
    if (!state?.initializing) return;
    if (state.initialSettleTimer) clearTimeout(state.initialSettleTimer);
    if (state.initialMaxTimer) clearTimeout(state.initialMaxTimer);
    state.initialSettleTimer = 0;
    state.initialMaxTimer = 0;
    state.initializing = false;
    if (tokenHudRadialStates.get(state.root) !== state) return;
    if (!state.root?.isConnected) {
      teardownCoreTokenHudRadial(state.root);
      return;
    }
    layoutCoreTokenHud(state);
  }

  function scheduleCoreTokenHudInitialLayout(state, { resetQuiet = true } = {}) {
    if (!state || tokenHudRadialStates.get(state.root) !== state) return;
    if (!state.root.isConnected) {
      teardownCoreTokenHudRadial(state.root);
      return;
    }
    if (!moduleSetting("replaceTokenHud", false)) return;
    state.initializing = true;
    state.root.classList.add("dio-token-hud-radial", "dio-token-hud-layout-pending");

    if (resetQuiet && state.initialSettleTimer) clearTimeout(state.initialSettleTimer);
    if (!state.initialSettleTimer || resetQuiet) {
      state.initialSettleTimer = setTimeout(() => {
        state.initialSettleTimer = 0;
        finalizeCoreTokenHudInitialLayout(state);
      }, TOKEN_HUD_RADIAL_INITIAL_SETTLE_MS);
    }
    if (!state.initialMaxTimer) {
      state.initialMaxTimer = setTimeout(() => {
        state.initialMaxTimer = 0;
        finalizeCoreTokenHudInitialLayout(state);
      }, TOKEN_HUD_RADIAL_INITIAL_MAX_WAIT_MS);
    }
  }

  function scheduleCoreTokenHudLayout(state, { settle = false } = {}) {
    if (!state || tokenHudRadialStates.get(state.root) !== state) return;
    if (!state.root.isConnected) {
      teardownCoreTokenHudRadial(state.root);
      return;
    }
    if (!moduleSetting("replaceTokenHud", false)) {
      if (state.initializing || state.hasLaidOut || state.frame || state.settleTimer || state.timers.size) clearCoreTokenHudRing(state);
      applyCoreTokenHudStatusVisibility(state.root);
      return;
    }
    if (state.initializing || !state.hasLaidOut) {
      scheduleCoreTokenHudInitialLayout(state, { resetQuiet: true });
      return;
    }
    if (settle) {
      if (state.settleTimer) clearTimeout(state.settleTimer);
      state.settleTimer = setTimeout(() => {
        state.settleTimer = 0;
        scheduleCoreTokenHudLayout(state);
      }, TOKEN_HUD_RADIAL_SETTLE_MS);
      return;
    }
    if (state.settleTimer) {
      clearTimeout(state.settleTimer);
      state.settleTimer = 0;
    }
    if (state.frame) return;
    state.frame = requestAnimationFrame(() => {
      state.frame = 0;
      if (tokenHudRadialStates.get(state.root) === state) layoutCoreTokenHud(state);
    });
  }

  function teardownCoreTokenHudRadial(root, app = null) {
    // closeTokenHUD may run after the application has lost its element.
    root = (app && tokenHudRootsByApp.get(app)) || root;
    const state = tokenHudRadialStates.get(root);
    if (!state) return;
    tokenHudRadialStates.delete(root);
    if (state.app && tokenHudRootsByApp.get(state.app) === root) tokenHudRootsByApp.delete(state.app);
    if (state.frame) cancelAnimationFrame(state.frame);
    if (state.settleTimer) clearTimeout(state.settleTimer);
    if (state.initialSettleTimer) clearTimeout(state.initialSettleTimer);
    if (state.initialMaxTimer) clearTimeout(state.initialMaxTimer);
    for (const timer of state.timers) clearTimeout(timer);
    state.mutationObserver?.disconnect?.();
    state.resizeObserver?.disconnect?.();
    document.removeEventListener("pointerdown", state.documentPointerdown, true);
    document.removeEventListener("keydown", state.documentKeydown, true);
    clearCoreTokenHudRing(state);
    root.querySelectorAll(".dio-token-hud-standard-status-hidden")
      .forEach(node => node.classList.remove("dio-token-hud-standard-status-hidden"));
  }

  function ensureCoreTokenHudRadialState(app, root) {
    let state = tokenHudRadialStates.get(root);
    if (state && state.app !== app) {
      teardownCoreTokenHudRadial(root);
      state = null;
    }
    if (state) return state;
    state = {
      app,
      root,
      frame: 0,
      settleTimer: 0,
      initialSettleTimer: 0,
      initialMaxTimer: 0,
      initializing: false,
      hasLaidOut: false,
      timers: new Set(),
      items: new Set(),
      panels: new Set(),
      intrinsicSizes: new WeakMap(),
      mutationObserver: null,
      resizeObserver: null,
      documentPointerdown: event => {
        if (!root.isConnected) {
          teardownCoreTokenHudRadial(root);
          return;
        }
        const openItem = root.querySelector(".attribute.elevation.dio-token-hud-elevation-open");
        if (!(openItem instanceof HTMLElement)) return;
        if (event.target instanceof Node && openItem.contains(event.target)) return;
        closeCoreTokenHudElevationPopovers(state);
      },
      documentKeydown: event => {
        if (!root.isConnected) {
          teardownCoreTokenHudRadial(root);
          return;
        }
        if (event.key !== "Escape") return;
        closeCoreTokenHudElevationPopovers(state);
      }
    };
    state.mutationObserver = new MutationObserver(records => {
      if (tokenHudRadialStates.get(root) !== state) return;
      if (!root.isConnected || !moduleSetting("replaceTokenHud", false)) {
        scheduleCoreTokenHudLayout(state);
        return;
      }
      markCoreTokenHudAddedControlsPending(state, records);
      if (!coreTokenHudMutationAffectsLayout(records)) return;
      if (state.initializing || !state.hasLaidOut) {
        scheduleCoreTokenHudInitialLayout(state, { resetQuiet: true });
        return;
      }
      scheduleCoreTokenHudLayout(state, { settle: true });
    });
    state.mutationObserver.observe(root, { childList: true, subtree: true });
    if (globalThis.ResizeObserver) {
      state.resizeObserver = new ResizeObserver(() => scheduleCoreTokenHudLayout(state));
      state.resizeObserver.observe(root);
    }
    document.addEventListener("pointerdown", state.documentPointerdown, true);
    document.addEventListener("keydown", state.documentKeydown, true);
    tokenHudRadialStates.set(root, state);
    if (app) tokenHudRootsByApp.set(app, root);
    return state;
  }

  function decorateCoreTokenHud(app, element) {
    const root = tokenHudRootElement(app, element);
    const previousRoot = app && tokenHudRootsByApp.get(app);
    if (previousRoot && previousRoot !== root) teardownCoreTokenHudRadial(previousRoot);
    if (!root) return;
    decorateTransformation(app, root);
    const enabled = Boolean(moduleSetting("replaceTokenHud", false));
    const hideStatus = Boolean(moduleSetting("hideStandardTokenHudStatus", false));
    if (!enabled && !hideStatus) {
      teardownCoreTokenHudRadial(root);
      root.classList.remove("dio-token-hud-radial", "dio-token-hud-layout-pending");
      root.querySelectorAll(".dio-token-hud-standard-status-hidden")
        .forEach(node => node.classList.remove("dio-token-hud-standard-status-hidden"));
      return;
    }

    const state = ensureCoreTokenHudRadialState(app, root);
    if (enabled) {
      // Collect late third-party controls while hidden, then reveal the finished
      // radial layout immediately. This preserves the pre-animation interaction
      // feel without bringing back the temporary native vertical column.
      root.classList.add("dio-token-hud-radial", "dio-token-hud-layout-pending");
      scheduleCoreTokenHudInitialLayout(state, { resetQuiet: true });
    } else {
      scheduleCoreTokenHudLayout(state);
      return;
    }

    // Repeated renders of the same root must not accumulate delayed work.
    for (const timer of state.timers) clearTimeout(timer);
    state.timers.clear();
    for (const delay of [60, 180]) {
      const timer = setTimeout(() => {
        state.timers.delete(timer);
        scheduleCoreTokenHudLayout(state);
      }, delay);
      state.timers.add(timer);
    }
  }

  function syncRenderedCoreTokenHudStealthyState() {
    const hud = canvas?.hud?.token;
    const root = tokenHudRootElement(hud, hud?.element);
    if (!(root instanceof HTMLElement) || !hud?.object) return false;
    decorateTransformation(hud, root);
    if (!Boolean(moduleSetting("replaceTokenHud", false))) return false;

    // Refresh the already-open HUD directly from Stealthy's authoritative state.
    // Stealthy injects its inputs only during renderTokenHUD, so a passive fallback
    // that becomes active after a roll otherwise has no native re-render event of
    // its own. Reusing the compatibility pass updates value, passive/active colour,
    // editability and blind masking without rebuilding the entire TokenHUD.
    ensureTokenHudStealthyCompatibility(root, hud);
    const state = tokenHudRadialStates.get(root);
    if (state) scheduleCoreTokenHudLayout(state, { settle: true });
    return true;
  }

  function relayoutRenderedCoreTokenHud() {
    const root = tokenHudRootElement(canvas?.hud?.token, canvas?.hud?.token?.element);
    const state = root ? tokenHudRadialStates.get(root) : null;
    if (state) scheduleCoreTokenHudLayout(state);
  }

  function rerenderCoreTokenHud() {
    const hud = canvas?.hud?.token;
    if (!hud?.rendered || !hud.object) return;
    void hud.bind(hud.object);
  }

  let TokenHudSettingsConfigClass = null;
  function getTokenHudSettingsConfigClass() {
    if (TokenHudSettingsConfigClass) return TokenHudSettingsConfigClass;
    const { ApplicationV2 } = foundry.applications.api;
    TokenHudSettingsConfigClass = class DioHUDTokenHudSettingsConfig extends ApplicationV2 {
      static DEFAULT_OPTIONS = {
        id: "dio-hud-token-hud-settings-config",
        tag: "form",
        classes: ["dio-hud-token-hud-settings-config"],
        position: { width: 650 },
        window: { title: "DIOHUD.Settings.TokenHudMenu.Name", icon: "fa-solid fa-circle-nodes" },
        form: { closeOnSubmit: false, submitOnChange: false, handler: this.handleSubmit }
      };

      static async handleSubmit(_event, form, _formData) {
        if (!game.user?.isGM) return;
        let changed = false;
        for (const key of ["replaceTokenHud", "hideStandardTokenHudStatus", "allowPlayerStealthPerceptionEdit"]) {
          if (!game.user?.isGM) return;
          const input = form?.querySelector?.(`[name="${key}"]`);
          if (!input || input.disabled) continue;
          const value = Boolean(input.checked);
          if (moduleSetting(key, false) === value) continue;
          await game.settings.set(MODULE_ID, key, value);
          changed = true;
        }
        if (!game.user?.isGM) return;
        if (changed) rerenderCoreTokenHud();
        ui.notifications?.info(localize("DIOHUD.Settings.TokenHudMenu.Saved"));
      }

      async _renderHTML() {
        const element = document.createElement("div");
        element.className = "dio-token-hud-settings-content";
        element.innerHTML = `
          <p class="dio-token-hud-settings-hint">${escapeHTML(localize("DIOHUD.Settings.TokenHudMenu.Hint"))}</p>
          ${subsystemSettingsCheckboxMarkup("replaceTokenHud", "DIOHUD.Settings.ReplaceTokenHud.Name", "DIOHUD.Settings.ReplaceTokenHud.Hint", Boolean(moduleSetting("replaceTokenHud", false)))}
          ${subsystemSettingsCheckboxMarkup("hideStandardTokenHudStatus", "DIOHUD.Settings.HideStandardTokenHudStatus.Name", "DIOHUD.Settings.HideStandardTokenHudStatus.Hint", Boolean(moduleSetting("hideStandardTokenHudStatus", false)))}
          ${subsystemSettingsCheckboxMarkup("allowPlayerStealthPerceptionEdit", "DIOHUD.Settings.AllowPlayerStealthPerceptionEdit.Name", "DIOHUD.Settings.AllowPlayerStealthPerceptionEdit.Hint", Boolean(moduleSetting("allowPlayerStealthPerceptionEdit", false)))}
          ${subsystemSettingsFooterMarkup()}`;
        return element;
      }

      _replaceHTML(result, content) { content.replaceChildren(result); }
    };
    return TokenHudSettingsConfigClass;
  }

  function registerSettings() {
    for (const [key, name, hint] of [
      ["replaceTokenHud", "DIOHUD.Settings.ReplaceTokenHud.Name", "DIOHUD.Settings.ReplaceTokenHud.Hint"],
      ["hideStandardTokenHudStatus", "DIOHUD.Settings.HideStandardTokenHudStatus.Name", "DIOHUD.Settings.HideStandardTokenHudStatus.Hint"],
      ["allowPlayerStealthPerceptionEdit", "DIOHUD.Settings.AllowPlayerStealthPerceptionEdit.Name", "DIOHUD.Settings.AllowPlayerStealthPerceptionEdit.Hint"]
    ]) {
      game.settings.register(MODULE_ID, key, {
        name, hint, scope: "world", config: false, type: Boolean, default: false, onChange: rerenderCoreTokenHud
      });
    }
  }

  function registerMenu() {
    game.settings.registerMenu(MODULE_ID, "tokenHudMenu", {
      name: "DIOHUD.Settings.TokenHudMenu.Name",
      label: "DIOHUD.Settings.TokenHudMenu.Label",
      hint: "DIOHUD.Settings.TokenHudMenu.Hint",
      icon: "fa-solid fa-circle-nodes",
      type: getTokenHudSettingsConfigClass(),
      restricted: true
    });
  }

  return {
    getTokenHudSettingsConfigClass,
    registerSettings,
    registerMenu,
    stealthyFields: TOKEN_HUD_STEALTHY_FIELDS,
    resourceSlotOrder: TOKEN_RESOURCE_SLOT_ORDER,
    radialStates: tokenHudRadialStates,
    rootElement: tokenHudRootElement,
    configuredBarAttribute: tokenConfiguredBarAttribute,
    configuredBarData: tokenConfiguredBarData,
    resourceBarData: tokenResourceBarData,
    resourceSlotFromAttribute: tokenResourceSlotFromAttribute,
    clampNumber: clampTokenHudNumber,
    stealthyFieldState: tokenHudStealthyFieldState,
    stealthyValueMasked: tokenHudStealthyValueMasked,
    captureStealthyRollPrivacy: captureTokenHudStealthyRollPrivacy,
    captureStealthyPrivacyFromMessage: captureTokenHudStealthyPrivacyFromMessage,
    scheduleResourceBarLayout: scheduleTokenResourceBarLayout,
    redrawResourceBarsForActor: redrawTokenResourceBarsForActor,
    decorate: decorateCoreTokenHud,
    syncStealthyState: syncRenderedCoreTokenHudStealthyState,
    relayout: relayoutRenderedCoreTokenHud,
    rerender: rerenderCoreTokenHud,
    teardown: teardownCoreTokenHudRadial
  };
}
