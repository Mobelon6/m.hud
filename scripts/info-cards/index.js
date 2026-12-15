import { layoutInfoCards, snapshotInfoCardLayout, reuseInfoCardLayout } from "./layout.js";

// Token callout-card subsystem: hover/Alt cards, visibility policy, settings, and layout.
// Token silhouette highlighting/native border suppression is owned by token-highlighting/.
// Foundry hook routing remains in main.js; business/system adapters are injected by the composition root.

export const INFO_CARD_LAYOUT_DEFAULTS = Object.freeze({
  altTokenHudPrimaryResourceIcon: "",
  altTokenHudSecondaryResourceIcon: "",
  altTokenHudTertiaryResourceIcon: "",
  altTokenHudPrimaryResourceColor: "#b53a2f",
  altTokenHudSecondaryResourceColor: "#6cb063",
  altTokenHudTertiaryResourceColor: "#397bc1"
});

export const INFO_CARD_STRING_LAYOUT_KEYS = Object.freeze([
  "altTokenHudPrimaryResourceIcon",
  "altTokenHudSecondaryResourceIcon",
  "altTokenHudTertiaryResourceIcon"
]);

export const INFO_CARD_COLOR_LAYOUT_KEYS = Object.freeze([
  "altTokenHudPrimaryResourceColor",
  "altTokenHudSecondaryResourceColor",
  "altTokenHudTertiaryResourceColor"
]);

// World disclosure policy is independent of visual presets and edit rights.
export const INFO_CARD_PERMISSION_FIELDS = Object.freeze(["Name", "HealthBar", "HealthValues", "Resources", "Identity", "AC", "Movement", "Stealth", "Perception", "LegendaryActions", "LegendaryResistances", "Group"]);
export const INFO_CARD_PERMISSION_MODES = Object.freeze(["native", "visible", "limited", "observer", "owner", "gm", "none"]);

export function infoCardPermissionAllows(mode, { visible, native, isGM, permission }) {
  if (!visible) return false;
  switch (mode) {
    case "visible": return true;
    case "limited": case "observer": case "owner": return Boolean(isGM || permission(mode.toUpperCase()));
    case "gm": return Boolean(isGM);
    case "none": return false;
    case "native": default: return Boolean(native);
  }
}

export function createInfoCardsSubsystem(deps) {
  const {
    MODULE_ID, TOKEN_HUD_STEALTHY_FIELDS, TOKEN_RESOURCE_SLOT_ORDER, WORLD_LAYOUT_DEFAULTS, activePresetId, actorSummary,
    clone, escapeHTML, hudNumber, layoutSettings, localize, moduleSetting, movementEntries,
    isDnd5eGroupActor, groupActorMemberActors,
    normalizeHexColor, normalizeLayoutSettings, updatePresetFields, presetColorControlMarkup, subsystemSettingsCheckboxMarkup,
    subsystemSettingsFooterMarkup, subsystemSettingsTextMarkup, subsystemSettingsSelectMarkup, tokenConfiguredBarAttribute, tokenConfiguredBarData,
    tokenHudStealthyFieldState, tokenHudStealthyValueMasked,
    tokenResourceSlotFromAttribute, routeAvoidanceZones = () => ({ segments: [], rects: [] }),
    onPresentationSettingChange = null
  } = deps;

  const customAltTokenHudState = {
    // `active` tracks the global Alt/highlight mode. Hovered tokens are tracked
    // independently so the same infocard layer can replace Foundry's ordinary
    // hover name/resource presentation without requiring Alt.
    active: false,
    hoveredTokenIds: new Map(),
    root: null,
    svg: null,
    cards: null,
    entries: new Map(),
    refreshFrame: 0,
    positionFrame: 0,
    pendingRefreshContent: false,
    layoutSnapshot: null,
    viewportObserver: null
  };

  function customAltTokenHudEnabled() {
    return Boolean(moduleSetting("customAltTokenHud", false));
  }

  function customAltTokenHudTokenId(token) {
    return String(token?.id ?? token?.document?.id ?? "");
  }

  function customAltTokenHudResolvePlaceable(tokenOrDocument) {
    const doc = tokenOrDocument?.document ?? tokenOrDocument;
    const scene = canvas?.scene;
    if (!doc?.id || !scene || doc.parent !== scene || scene.tokens?.get?.(doc.id) !== doc) return null;
    const token = doc.object;
    if (!token || token.destroyed || (tokenOrDocument.document && token !== tokenOrDocument)) return null;
    return token;
  }

  function customAltTokenHudTokenLayerHighlighted() {
    if (!canvas?.ready || !canvas?.tokens?.highlightObjects) return false;
    const activeLayer = canvas?.activeLayer;
    if (activeLayer) return activeLayer === canvas.tokens;
    return canvas?.tokens?.active !== false;
  }

  function customAltTokenHudTokenVisible(token) {
    const doc = token?.document;
    const scene = canvas?.scene;
    if (!token || token.destroyed || !token.mesh || !scene || !doc?.id || doc.parent !== scene
      || scene.tokens?.get?.(doc.id) !== doc || doc.object !== token) return false;
    // Rendering/culling is not visibility: an authorized Token outside the
    // camera still needs an edge card. Only Core semantic visibility can grant it.
    if (!game.user?.isGM && token.document?.hidden) return false;
    try { return token.isVisible === true; }
    catch (_error) { return false; }
  }

  function customAltTokenHudOwnsToken(token) {
    return Boolean(game.user?.isGM || token?.document?.isOwner || token?.actor?.isOwner);
  }

  function customAltTokenHudHasObserverAccess(token) {
    if (game.user?.isGM) return true;
    try { return token?.actor?.testUserPermission?.(game.user, "OBSERVER") === true; }
    catch (_error) { return false; }
  }

  function customAltTokenHudHasOwnerAccess(token) {
    if (game.user?.isGM) return true;
    try { return token?.actor?.testUserPermission?.(game.user, "OWNER") === true; }
    catch (_error) { return false; }
  }

  function customAltTokenHudDisplayModeAllows(token, mode) {
    const value = Number(mode ?? 0);
    const modes = CONST.TOKEN_DISPLAY_MODES ?? {};
    if (value === Number(modes.ALWAYS ?? 50)) return true;
    if (value === Number(modes.OWNER ?? 40)) return customAltTokenHudOwnsToken(token);
    // Alt/highlight is the explicit reveal gesture for HOVER modes. OWNER_HOVER
    // remains ownership-gated, while CONTROL still requires actual token control.
    if (value === Number(modes.HOVER ?? 30)) return true;
    if (value === Number(modes.OWNER_HOVER ?? 20)) return customAltTokenHudOwnsToken(token);
    if (value === Number(modes.CONTROL ?? 10)) return Boolean(token?.controlled);
    return false;
  }

  function customAltTokenHudVisibilitySnapshot(token) {
    // Native defaults preserve the placed Token's display modes and Actor
    // permissions. Explicit category settings override only disclosure here.
    const visible = customAltTokenHudTokenVisible(token);
    const isGM = Boolean(game.user?.isGM);
    const permission = level => {
      try { return token?.actor?.testUserPermission?.(game.user, level) === true; }
      catch (_error) { return false; }
    };
    const bars = customAltTokenHudDisplayModeAllows(token, token?.document?.displayBars);
    const details = customAltTokenHudHasObserverAccess(token);
    const defaults = {
      Name: customAltTokenHudDisplayModeAllows(token, token?.document?.displayName),
      HealthBar: bars, HealthValues: bars && customAltTokenHudHasOwnerAccess(token),
      Resources: bars, Identity: details, AC: details, Movement: details, Stealth: details,
      Perception: details, LegendaryActions: details, LegendaryResistances: details, Group: details
    };
    return Object.fromEntries(INFO_CARD_PERMISSION_FIELDS.map(field => [field, infoCardPermissionAllows(
      moduleSetting(`infoCardPermission${field}`, "native"), {visible, native: defaults[field], isGM, permission})]));
  }

  function customAltTokenHudPolicyChanged(before, after) {
    return INFO_CARD_PERMISSION_FIELDS.some(key => before?.[key] !== after[key]);
  }

  function customAltTokenHudEnsureRoot() {
    if (customAltTokenHudState.root?.isConnected) return customAltTokenHudState.root;
    customAltTokenHudState.viewportObserver?.disconnect();
    const root = document.createElement("div");
    root.id = "dio-alt-token-hud-layer";
    root.className = "dio-alt-token-hud-layer";
    root.setAttribute("aria-hidden", "true");
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.classList.add("dio-alt-token-hud-lines");
    svg.setAttribute("width", "100%");
    svg.setAttribute("height", "100%");
    svg.setAttribute("aria-hidden", "true");
    const cards = document.createElement("div");
    cards.className = "dio-alt-token-hud-cards";
    root.append(svg, cards);
    document.body.appendChild(root);
    customAltTokenHudState.root = root;
    customAltTokenHudState.svg = svg;
    customAltTokenHudState.cards = cards;
    if (typeof ResizeObserver === "function") {
      customAltTokenHudState.viewportObserver = new ResizeObserver(() => scheduleCustomAltTokenHudPosition());
      const view = canvas?.app?.canvas ?? canvas?.app?.view;
      for (const element of [view, document.getElementById?.("sidebar")].filter(Boolean)) {
        customAltTokenHudState.viewportObserver.observe(element);
      }
    }
    return root;
  }

  const ALT_TOKEN_HUD_RESOURCE_ICON_CHOICES = Object.freeze([
    { value: "", icon: "fa-ban" },
    { value: "fa-heart", icon: "fa-heart" },
    { value: "fa-heart-pulse", icon: "fa-heart-pulse" },
    { value: "fa-shield-halved", icon: "fa-shield-halved" },
    { value: "fa-bolt", icon: "fa-bolt" },
    { value: "fa-droplet", icon: "fa-droplet" },
    { value: "fa-fire", icon: "fa-fire" },
    { value: "fa-star", icon: "fa-star" },
    { value: "fa-wand-magic-sparkles", icon: "fa-wand-magic-sparkles" },
    { value: "fa-flask", icon: "fa-flask" },
    { value: "fa-vial", icon: "fa-vial" },
    { value: "fa-brain", icon: "fa-brain" },
    { value: "fa-skull", icon: "fa-skull" },
    { value: "fa-coins", icon: "fa-coins" },
    { value: "fa-gem", icon: "fa-gem" },
    { value: "fa-sun", icon: "fa-sun" },
    { value: "fa-moon", icon: "fa-moon" },
    { value: "fa-leaf", icon: "fa-leaf" },
    { value: "fa-feather", icon: "fa-feather" }
  ]);

  const ALT_TOKEN_HUD_RESOURCE_DEFAULT_COLORS = Object.freeze({
    primary: "#b53a2f",
    secondary: "#6cb063",
    tertiary: "#397bc1"
  });

  function customAltTokenHudResourceSettingKey(slot, suffix) {
    const prefix = slot === "primary" ? "Primary" : slot === "secondary" ? "Secondary" : "Tertiary";
    return `altTokenHud${prefix}Resource${suffix}`;
  }

  function customAltTokenHudResourceLabelSetting(slot) {
    return String(moduleSetting(customAltTokenHudResourceSettingKey(slot, "Name"), "") ?? "").trim();
  }

  function customAltTokenHudResourceIconSetting(slot) {
    const value = String(layoutSettings?.()?.[customAltTokenHudResourceSettingKey(slot, "Icon")] ?? "").trim();
    return ALT_TOKEN_HUD_RESOURCE_ICON_CHOICES.some(choice => choice.value === value) ? value : "";
  }

  function customAltTokenHudResourceColorSetting(slot) {
    const fallback = ALT_TOKEN_HUD_RESOURCE_DEFAULT_COLORS[slot] ?? "#ffffff";
    const value = String(layoutSettings?.()?.[customAltTokenHudResourceSettingKey(slot, "Color")] ?? fallback).trim();
    return /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : fallback;
  }

  function customAltTokenHudResourceLabel(_token, slot, _data) {
    // An empty configured name intentionally means "show no textual name".
    // Do not fall back to system/token labels: users explicitly control each
    // semantic resource slot from the Token HUD settings menu.
    return customAltTokenHudResourceLabelSetting(slot);
  }

  function customAltTokenHudConfiguredBars(token) {
    const bars = [0, 1].map(index => {
      const data = tokenConfiguredBarData(token, index);
      const attribute = tokenConfiguredBarAttribute(token, index);
      return { index, data, attribute, slot: tokenResourceSlotFromAttribute(attribute) };
    }).filter(entry => entry.data);
    const used = new Set(bars.map(entry => entry.slot).filter(Boolean));
    for (const entry of bars) {
      if (entry.slot) continue;
      const preferred = entry.index === 0 ? "primary" : "secondary";
      entry.slot = !used.has(preferred) ? preferred : TOKEN_RESOURCE_SLOT_ORDER.find(slot => !used.has(slot));
      if (entry.slot) used.add(entry.slot);
    }
    return bars;
  }

  function customAltTokenHudResourceData(token, slot) {
    // Only the two attributes actually selected on this Token are eligible.
    // Do not add an Actor tertiary resource that has no configured Token bar.
    const source = customAltTokenHudConfiguredBars(token).find(entry => entry.slot === slot);
    const data = source?.data;
    if (!data) return null;
    const value = data.value == null || data.value === "" ? NaN : Number(data.value);
    const max = data.max == null || data.max === "" ? NaN : Number(data.max);
    if (!Number.isFinite(value) || !Number.isFinite(max) || max <= 0) return null;
    const attribute = String(source?.attribute ?? data?.attribute ?? "").trim().replace(/^system\./, "");
    return {
      slot,
      label: customAltTokenHudResourceLabel(token, slot, data),
      icon: customAltTokenHudResourceIconSetting(slot),
      color: customAltTokenHudResourceColorSetting(slot),
      attribute,
      isHealth: attribute === "attributes.hp",
      value,
      max,
      pct: Math.max(0, Math.min(1, value / max))
    };
  }

  function customAltTokenHudStealthyAllowedForUser() {
    if (game.user?.isGM) return true;
    if (!game.modules?.get?.("stealthy")?.active) return false;
    try { return Boolean(game.settings.get("stealthy", "playerHud")); }
    catch (_error) { return false; }
  }

  function customAltTokenHudStealthyData(token, spec) {
    if (!customAltTokenHudStealthyAllowedForUser()) return null;
    const state = tokenHudStealthyFieldState({ object: token }, spec);
    if (!state) return null;
    const masked = tokenHudStealthyValueMasked(state.actor, spec.kind, state.passive, token);
    return {
      kind: spec.kind,
      value: masked ? "?" : state.value,
      passive: Boolean(state.passive),
      masked
    };
  }

  function customAltTokenHudLegendaryData(actor) {
    const resources = actor?.system?.resources ?? {};
    const specs = [
      { key: "legact", kind: "actions", icon: "fa-dragon", label: localize("DIOHUD.Settings.AltTokenHud.LegendaryActions") },
      { key: "legres", kind: "resistances", icon: "fa-shield-halved", label: localize("DIOHUD.Settings.AltTokenHud.LegendaryResistances") }
    ];
    return specs.map(spec => {
      const resource = resources?.[spec.key];
      const max = Number(resource?.max ?? 0);
      if (!Number.isFinite(max) || max <= 0) return null;
      let value = resource?.value == null || resource.value === "" ? NaN : Number(resource.value);
      if (!Number.isFinite(value) && resource?.spent != null && resource.spent !== "") {
        value = max - Number(resource.spent);
      }
      if (!Number.isFinite(value)) return null;
      value = Math.max(0, Math.min(max, value));
      return { ...spec, value, max };
    }).filter(Boolean);
  }

  function customAltTokenHudCardData(entry) {
    const token = entry?.token;
    const actor = token?.actor;
    if (!customAltTokenHudTokenVisible(token)) return null;
    const visibility = entry.visibility;
    const name = visibility.Name
      ? String(token.document?.name ?? token.name ?? actor?.name ?? "").trim()
      : "";
    if (isDnd5eGroupActor?.(actor)) {
      // GroupData has no creature skills, AC or movement. In particular, asking
      // Stealthy for its passive Perception can return its missing-skill sentinel.
      // Group Observer access does not grant access to otherwise private members.
      const members = visibility.Group ? groupActorMemberActors(actor).filter(member => {
        if (globalThis.game?.user?.isGM) return true;
        try { return member.testUserPermission(globalThis.game?.user, "LIMITED") === true; }
        catch (_) { return false; }
      }).map(member => ({ name: String(member.name ?? "").trim(), img: String(member.img ?? "").trim() }))
        .filter(member => member.name) : [];
      if (!name && !members.length) return null;
      return { name, identity: "", resources: [], ac: null, stealth: null, perception: null,
        movement: [], legendary: [], members };
    }
    // Observer access controls Actor details independently of the Token name.
    // Do not even collect the full summary for a public name/bar-only card.
    const summary = visibility.Identity && actor ? actorSummary(actor) : null;
    const identity = visibility.Identity
      ? String(summary?.isNpc ? summary.classLevel : (summary?.classTooltip || summary?.classLevel || "")).trim()
      : "";
    const resources = (visibility.HealthBar || visibility.HealthValues || visibility.Resources)
      ? TOKEN_RESOURCE_SLOT_ORDER.map(slot => customAltTokenHudResourceData(token, slot)).filter(Boolean)
        .filter(resource => resource.isHealth ? visibility.HealthBar || visibility.HealthValues : visibility.Resources)
        .map(resource => ({ ...resource, showBar: !resource.isHealth || visibility.HealthBar,
          showValue: !resource.isHealth || visibility.HealthValues }))
      : [];

    const acValue = visibility.AC ? actor?.system?.attributes?.ac?.value : null;
    const acRaw = acValue == null ? NaN : Number(acValue);
    const ac = Number.isFinite(acRaw) ? acRaw : null;
    const stealthSpec = TOKEN_HUD_STEALTHY_FIELDS.find(spec => spec.kind === "stealth");
    const perceptionSpec = TOKEN_HUD_STEALTHY_FIELDS.find(spec => spec.kind === "perception");
    const stealth = visibility.Stealth && stealthSpec ? customAltTokenHudStealthyData(token, stealthSpec) : null;
    const perception = visibility.Perception && perceptionSpec ? customAltTokenHudStealthyData(token, perceptionSpec) : null;
    const movement = visibility.Movement && actor ? movementEntries(actor) : [];
    const legendary = (visibility.LegendaryActions || visibility.LegendaryResistances)
      ? customAltTokenHudLegendaryData(actor).filter(resource => resource.kind === "actions" ? visibility.LegendaryActions : visibility.LegendaryResistances) : [];

    if (!name && !identity && !resources.length && ac === null && !stealth && !perception && !movement.length && !legendary.length) return null;
    return { name, identity, resources, ac, stealth, perception, movement, legendary };
  }

  // Read-only, local acceptance probe. It reports booleans, not names,
  // UUIDs, numbers, raw actor data or secret roll results. Never a socket RPC.
  function inspectAvailability(id) {
    const token = canvas?.scene?.tokens?.get?.(String(id ?? ""))?.object;
    if (!customAltTokenHudEnabled() || !customAltTokenHudTokenVisible(token)) return null;
    const visibility = customAltTokenHudVisibilitySnapshot(token);
    const data = customAltTokenHudCardData({ token, visibility });
    const hp = data?.resources?.filter(resource => resource.isHealth) ?? [];
    const availability = {
      Name: Boolean(data?.name), HealthBar: hp.some(resource => resource.showBar),
      HealthValues: hp.some(resource => resource.showValue),
      Resources: Boolean(data?.resources?.some(resource => !resource.isHealth)),
      Identity: Boolean(data?.identity), AC: data?.ac != null,
      Movement: Boolean(data?.movement?.length), Stealth: Boolean(data?.stealth),
      Perception: Boolean(data?.perception),
      LegendaryActions: Boolean(data?.legendary?.some(resource => resource.kind === "actions")),
      LegendaryResistances: Boolean(data?.legendary?.some(resource => resource.kind === "resistances")),
      Group: Boolean(data?.members?.length)
    };
    return {
      actorAvailable: Boolean(token.actor),
      actorSystemAvailable: Boolean(token.actor?.system),
      fields: Object.fromEntries(INFO_CARD_PERMISSION_FIELDS.map(field => [field, {
        permitted: visibility[field], rendered: availability[field]
      }]))
    };
  }

  function customAltTokenHudResourceHTML(resource) {
    const icon = resource.icon ? `<i class="fa-solid ${escapeHTML(resource.icon)}" aria-hidden="true"></i>` : "";
    const label = resource.label ? `<span>${escapeHTML(resource.label)}</span>` : "";
    const heading = icon || label ? `<span class="dio-alt-token-resource-heading">${icon}${label}</span>` : "";
    const value = resource.showValue ? `<strong>${escapeHTML(hudNumber(resource.value, 1))} / ${escapeHTML(hudNumber(resource.max, 1))}</strong>` : "";
    const pct = Math.round(resource.pct * 1000) / 10;
    return `<div class="dio-alt-token-resource dio-alt-token-resource-${escapeHTML(resource.slot)}" style="--dio-alt-resource-color:${escapeHTML(resource.color)}">
      <div class="dio-alt-token-resource-label">${heading}${value}</div>
      ${resource.showBar ? `<div class="dio-alt-token-resource-track" aria-hidden="true"><span style="width:${pct}%"></span></div>` : ""}
    </div>`;
  }

  function customAltTokenHudLegendaryGroupHTML(entry) {
    if (!entry) return "";
    const max = Math.max(0, Math.round(Number(entry.max) || 0));
    const value = Math.max(0, Math.min(max, Math.round(Number(entry.value) || 0)));
    if (max <= 0) return "";
    const iconClass = escapeHTML(entry.icon);
    const label = escapeHTML(entry.label);
    const kind = escapeHTML(entry.kind);
    if (max > 6) {
      return `<span class="dio-alt-token-legendary-group dio-alt-token-legendary-${kind}" title="${label}: ${value} / ${max}" aria-label="${label}: ${value} / ${max}"><i class="fa-solid ${iconClass} is-available" aria-hidden="true"></i><b>${value}/${max}</b></span>`;
    }
    const icons = Array.from({ length: max }, (_, index) => `<i class="fa-solid ${iconClass} ${index < value ? "is-available" : "is-spent"}" aria-hidden="true"></i>`).join("");
    return `<span class="dio-alt-token-legendary-group dio-alt-token-legendary-${kind}" title="${label}: ${value} / ${max}" aria-label="${label}: ${value} / ${max}">${icons}</span>`;
  }

  function customAltTokenHudLegendaryHTML(entries) {
    if (!entries?.length) return "";
    const left = customAltTokenHudLegendaryGroupHTML(entries.find(entry => entry.kind === "actions"));
    const right = customAltTokenHudLegendaryGroupHTML(entries.find(entry => entry.kind === "resistances"));
    if (!left && !right) return "";
    return `<div class="dio-alt-token-legendary-outer${left && right ? " has-both" : ""}">${left ? `<div class="dio-alt-token-legendary-anchor is-left">${left}</div>` : ""}${right ? `<div class="dio-alt-token-legendary-anchor is-right">${right}</div>` : ""}</div>`;
  }

  function customAltTokenHudStatHTML(data) {
    const parts = [];
    if (data.ac !== null) parts.push(`<span class="dio-alt-token-stat"><strong>${escapeHTML(localize("DIOHUD.AC"))}</strong>&nbsp;${escapeHTML(hudNumber(data.ac, 1))}</span>`);
    if (data.stealth) parts.push(`<span class="dio-alt-token-stat${data.stealth.passive ? " is-passive" : ""}${data.stealth.masked ? " is-masked" : ""}"><i class="fa-solid fa-eye" aria-hidden="true"></i>&nbsp;${escapeHTML(data.stealth.value)}</span>`);
    if (data.perception) parts.push(`<span class="dio-alt-token-stat${data.perception.passive ? " is-passive" : ""}${data.perception.masked ? " is-masked" : ""}"><i class="fa-solid fa-binoculars" aria-hidden="true"></i>&nbsp;${escapeHTML(data.perception.value)}</span>`);
    return parts.length ? `<div class="dio-alt-token-stats">${parts.join('<span class="dio-alt-token-separator">|</span>')}</div>` : "";
  }

  function customAltTokenHudMovementHTML(entries) {
    if (!entries?.length) return "";
    return `<div class="dio-alt-token-movement">${entries.map(entry => `<span class="dio-alt-token-speed" title="${escapeHTML(entry.label)}"><i class="fa-solid ${escapeHTML(entry.icon)}" aria-hidden="true"></i><span>${escapeHTML(hudNumber(entry.value, 2))}${entry.unit ? ` ${escapeHTML(entry.unit)}` : ""}</span></span>`).join('<span class="dio-alt-token-speed-separator">,</span>')}</div>`;
  }

  function customAltTokenHudRenderCard(entry) {
    const data = customAltTokenHudCardData(entry);
    entry.data = data;
    // The card is measured lazily on the next placement pass. Reusing this size
    // between content changes avoids a getBoundingClientRect() for every visible
    // infocard on every camera/token refresh.
    entry.cardSize = null;
    if (!data) {
      entry.card.innerHTML = "";
      entry.card.hidden = true;
      entry.line.style.display = "none";
      return;
    }
    const header = (data.name || data.identity)
      ? `<div class="dio-alt-token-header">${data.name ? `<strong>${escapeHTML(data.name)}</strong>` : ""}${data.name && data.identity ? '<span class="dio-alt-token-separator">|</span>' : ""}${data.identity ? `<span>${escapeHTML(data.identity)}</span>` : ""}</div>`
      : "";
    const resources = data.resources.map(customAltTokenHudResourceHTML).join("");
    const legendary = customAltTokenHudLegendaryHTML(data.legendary);
    const stats = customAltTokenHudStatHTML(data);
    const movement = customAltTokenHudMovementHTML(data.movement);
    const members = data.members?.length ? `<div class="dio-alt-token-group-members">${data.members.map(member =>
      `<div class="dio-alt-token-group-member">${member.img ? `<img src="${escapeHTML(member.img)}" alt="" width="14" height="14">` : ""}<span>${escapeHTML(member.name)}</span></div>`).join("")}</div>` : "";
    entry.card.innerHTML = `${legendary}${header}${header && (resources || stats || movement || members) ? '<div class="dio-alt-token-rule"></div>' : ""}${resources}${stats}${movement}${members}`;
    entry.card.hidden = false;
    entry.line.style.display = "";
  }

  function customAltTokenHudCreateEntry(token) {
    customAltTokenHudEnsureRoot();
    const card = document.createElement("div");
    card.className = "dio-alt-token-card";
    card.dataset.tokenId = customAltTokenHudTokenId(token);
    const line = document.createElementNS("http://www.w3.org/2000/svg", "path");
    line.classList.add("dio-alt-token-leader");
    customAltTokenHudState.cards.appendChild(card);
    customAltTokenHudState.svg.appendChild(line);
    const entry = {
      token,
      actor: token.actor,
      card,
      line,
      visibility: customAltTokenHudVisibilitySnapshot(token),
      data: null,
      screen: null,
      cardSize: null
    };
    customAltTokenHudState.entries.set(customAltTokenHudTokenId(token), entry);
    customAltTokenHudRenderCard(entry);
    return entry;
  }

  function customAltTokenHudDestroyEntry(entry) {
    if (!entry) return;
    entry.card?.remove?.();
    entry.line?.remove?.();
  }

  function customAltTokenHudPresentationWanted() {
    return Boolean(customAltTokenHudState.active || customAltTokenHudState.hoveredTokenIds.size);
  }

  function customAltTokenHudDesiredTokens() {
    const live = new Map();
    // Alt does not suspend hover identity validation.
    for (const [id, token] of customAltTokenHudState.hoveredTokenIds) {
      if (!customAltTokenHudTokenVisible(token) || token.hover === false) customAltTokenHudState.hoveredTokenIds.delete(id);
    }
    if (customAltTokenHudState.active) {
      for (const token of canvas.tokens?.placeables ?? []) {
        if (!customAltTokenHudTokenVisible(token)) continue;
        const id = customAltTokenHudTokenId(token);
        if (id) live.set(id, token);
      }
      return live;
    }

    // Outside Alt mode only the actually hovered tokens receive an infocard.
    // Keep this independent from the outline reason so a hover card can survive
    // an Alt release without being torn down and recreated.
    for (const [id, token] of customAltTokenHudState.hoveredTokenIds) live.set(id, token);
    return live;
  }

  function customAltTokenHudReconcile({ refreshContent = true } = {}) {
    if (!customAltTokenHudPresentationWanted()) return;
    customAltTokenHudEnsureRoot();
    const live = customAltTokenHudDesiredTokens();
    if (!customAltTokenHudState.active && !customAltTokenHudState.hoveredTokenIds.size) {
      customAltTokenHudStopPresentation();
      return;
    }
    for (const [id, token] of live) {
      let entry = customAltTokenHudState.entries.get(id);
      if (entry && entry.token !== token) {
        customAltTokenHudDestroyEntry(entry);
        customAltTokenHudState.entries.delete(id);
        customAltTokenHudState.layoutSnapshot = null;
        entry = null;
      }
      if (!entry) entry = customAltTokenHudCreateEntry(token);
      else {
        const actorChanged = entry.actor !== token.actor;
        entry.actor = token.actor;
        // Re-evaluate the display policy after ownership/settings changes.
        const visibility = customAltTokenHudVisibilitySnapshot(token);
        const policyChanged = customAltTokenHudPolicyChanged(entry.visibility, visibility);
        entry.visibility = visibility;
        if (refreshContent || policyChanged || actorChanged) customAltTokenHudRenderCard(entry);
      }
    }
    for (const [id, entry] of [...customAltTokenHudState.entries]) {
      if (live.has(id)) continue;
      customAltTokenHudDestroyEntry(entry);
      customAltTokenHudState.entries.delete(id);
    }
    customAltTokenHudPosition();
  }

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

  function customAltTokenHudTokenCenter(token) {
    try {
      const center = token?.document?.getCenterPoint?.();
      if (center) return customAltTokenHudCanvasClientPoint(center);
    } catch (_error) {}
    const x = Number(token?.document?.x ?? 0);
    const y = Number(token?.document?.y ?? 0);
    const width = Number(token?.w ?? token?.bounds?.width ?? 0);
    const height = Number(token?.h ?? token?.bounds?.height ?? 0);
    return customAltTokenHudCanvasClientPoint({ x: x + width / 2, y: y + height / 2 });
  }

  function customAltTokenHudTokenScreenSize(token) {
    const x = Number(token?.document?.x ?? 0);
    const y = Number(token?.document?.y ?? 0);
    const width = Math.max(1, Number(token?.w ?? token?.bounds?.width ?? 100));
    const height = Math.max(1, Number(token?.h ?? token?.bounds?.height ?? 100));
    const a = customAltTokenHudCanvasClientPoint({ x, y });
    const b = customAltTokenHudCanvasClientPoint({ x: x + width, y: y + height });
    if (!a || !b) return { width: 100, height: 100 };
    return { width: Math.max(1, Math.abs(b.x - a.x)), height: Math.max(1, Math.abs(b.y - a.y)) };
  }

  function customAltTokenHudViewport() {
    const width = Math.max(1, window.innerWidth || document.documentElement.clientWidth || 1);
    const height = Math.max(1, window.innerHeight || document.documentElement.clientHeight || 1);
    const view = canvas?.app?.canvas ?? canvas?.app?.view;
    const rect = view?.getBoundingClientRect?.();
    const viewport = {
      left: Math.max(0, Number(rect?.left) || 0), top: Math.max(0, Number(rect?.top) || 0),
      right: Math.min(width, Number(rect?.right) || width), bottom: Math.min(height, Number(rect?.bottom) || height)
    };
    // An expanded docked sidebar is not visible map area. Floating windows and
    // small controls do not change this rectangular viewport.
    const sidebar = document.getElementById?.("sidebar")?.getBoundingClientRect?.();
    if (sidebar?.width > 0 && sidebar.width < width / 2 && sidebar.height > height / 2) {
      if (sidebar.right >= viewport.right - 2) viewport.right = Math.min(viewport.right, sidebar.left);
      else if (sidebar.left <= viewport.left + 2) viewport.left = Math.max(viewport.left, sidebar.right);
    }
    const margin = Math.min(8, Math.max(0, (viewport.right - viewport.left - 1) / 2), Math.max(0, (viewport.bottom - viewport.top - 1) / 2));
    return { left: viewport.left + margin, top: viewport.top + margin, right: viewport.right - margin, bottom: viewport.bottom - margin };
  }

  function customAltTokenHudTokenObstacle(token) {
    const center = customAltTokenHudTokenCenter(token);
    if (!center) return null;
    const size = customAltTokenHudTokenScreenSize(token);
    const halfWidth = Math.max(1, size.width / 2), halfHeight = Math.max(1, size.height / 2);
    return { id: customAltTokenHudTokenId(token), center,
      rect: { left: center.x - halfWidth, top: center.y - halfHeight, right: center.x + halfWidth, bottom: center.y + halfHeight } };
  }

  function customAltTokenHudMeasureCard(entry) {
    if (entry.cardSize) return entry.cardSize;
    entry.card.style.transform = "";
    const rect = entry.card.getBoundingClientRect();
    // Legendary badges extend above the body. Include their real painted bounds
    // in both collisions and screen fitting, not just the card's border box.
    let left = rect.left, top = rect.top, right = rect.right, bottom = rect.bottom;
    for (const badge of entry.card.querySelectorAll(".dio-alt-token-legendary-group")) {
      const bounds = badge.getBoundingClientRect();
      left = Math.min(left, bounds.left); top = Math.min(top, bounds.top);
      right = Math.max(right, bounds.right); bottom = Math.max(bottom, bounds.bottom);
    }
    entry.cardSize = { width: Math.max(1, right - left), height: Math.max(1, bottom - top),
      offsetX: rect.left - left, offsetY: rect.top - top,
      bodyWidth: rect.width ?? rect.right - rect.left, bodyHeight: rect.height ?? rect.bottom - rect.top };
    return entry.cardSize;
  }

  function customAltTokenHudPosition() {
    if (customAltTokenHudState.positionFrame) cancelAnimationFrame(customAltTokenHudState.positionFrame);
    customAltTokenHudState.positionFrame = 0;
    if (!customAltTokenHudPresentationWanted()) return;
    const viewport = customAltTokenHudViewport();
    const width = viewport.right - viewport.left, height = viewport.bottom - viewport.top;
    const entries = [];
    for (const entry of customAltTokenHudState.entries.values()) {
      // Recheck before every presentation update, including camera-only changes.
      if (!customAltTokenHudTokenVisible(entry.token)) {
        entry.data = null;
        entry.card.innerHTML = "";
        entry.card.hidden = true; entry.line.style.display = "none";
        entry.visibility = null;
        continue;
      }
      const visibility = customAltTokenHudVisibilitySnapshot(entry.token);
      if (entry.actor !== entry.token.actor || customAltTokenHudPolicyChanged(entry.visibility, visibility)) {
        entry.actor = entry.token.actor;
        entry.visibility = visibility;
        customAltTokenHudRenderCard(entry);
      }
      if (!entry.data) continue;
      entry.card.hidden = false;
      entry.card.style.maxWidth = `${Math.min(244, width)}px`;
      entry.card.style.minWidth = `${Math.min(156, width)}px`;
      if (entry.viewportWidth !== width) entry.cardSize = null;
      entry.viewportWidth = width;
      const size = customAltTokenHudMeasureCard(entry);
      const obstacle = customAltTokenHudTokenObstacle(entry.token);
      if (!obstacle) { entry.card.hidden = true; entry.line.style.display = "none"; continue; }
      entries.push({ id: obstacle.id, entry, center: obstacle.center, tokenRect: obstacle.rect,
        width: size.width, height: size.height,
        body: { x: size.offsetX, y: size.offsetY, width: size.bodyWidth, height: size.bodyHeight,
          outerWidth: size.width, outerHeight: size.height },
        previous: entry.screen?.multiple === customAltTokenHudState.active ? entry.screen : null });
    }
    const multiple = customAltTokenHudState.active;
    const obstacles = multiple ? (canvas.tokens?.placeables ?? [])
      .filter(customAltTokenHudTokenVisible).map(customAltTokenHudTokenObstacle).filter(Boolean) : [];
    const routes = multiple ? routeAvoidanceZones?.() ?? {} : {};
    const options = { viewport, multiple, obstacles, routes };
    const placements = reuseInfoCardLayout(customAltTokenHudState.layoutSnapshot, entries, options)
      ?? layoutInfoCards(entries, { viewport, multiple, obstacles, routes });
    customAltTokenHudState.layoutSnapshot = snapshotInfoCardLayout(placements, options);
    for (const placement of placements) {
      const { item, rect, anchor, corner, offscreen } = placement;
      const entry = item.entry, size = entry.cardSize;
      // Only an unusually small viewport needs scaling; measure/collision geometry
      // uses the same scale so even a long card and its external badges fit.
      const scale = Math.min(1, item.width / size.width, item.height / size.height);
      entry.card.style.transformOrigin = "top left";
      entry.card.style.transform = scale < 1 ? `scale(${scale})` : "";
      entry.screen = { rect: { ...rect }, multiple };
      entry.card.style.left = `${(rect.left + size.offsetX * scale).toFixed(2)}px`;
      entry.card.style.top = `${(rect.top + size.offsetY * scale).toFixed(2)}px`;
      entry.card.dataset.anchorCorner = corner;
      entry.card.dataset.anchorSide = anchor.x >= item.center.x ? "right" : "left";
      entry.card.classList.toggle("is-offscreen", offscreen);
      entry.line.classList.toggle("is-offscreen", offscreen);
      entry.line.setAttribute("d", `M ${item.center.x.toFixed(2)} ${item.center.y.toFixed(2)} L ${anchor.x.toFixed(2)} ${anchor.y.toFixed(2)}`);
      entry.line.style.display = "";
    }
  }

  function scheduleCustomAltTokenHudPosition() {
    if (!customAltTokenHudPresentationWanted() || customAltTokenHudState.positionFrame) return;
    customAltTokenHudState.positionFrame = requestAnimationFrame(() => {
      customAltTokenHudState.positionFrame = 0;
      if (customAltTokenHudPresentationWanted()) customAltTokenHudPosition();
    });
  }

  function customAltTokenHudStartPresentation({ refreshContent = true } = {}) {
    if (!customAltTokenHudEnabled() || !customAltTokenHudPresentationWanted()) return;
    customAltTokenHudEnsureRoot();
    customAltTokenHudState.root.classList.add("is-active");
    // Positioning is event-driven rather than running the full collision solver on
    // every PIXI ticker frame. Token refresh, canvas pan, hover/Alt transitions and
    // document updates already provide authoritative dirty signals.
    customAltTokenHudReconcile({ refreshContent });
  }

  function customAltTokenHudStopPresentation() {
    customAltTokenHudState.viewportObserver?.disconnect();
    customAltTokenHudState.viewportObserver = null;
    if (customAltTokenHudState.refreshFrame) cancelAnimationFrame(customAltTokenHudState.refreshFrame);
    if (customAltTokenHudState.positionFrame) cancelAnimationFrame(customAltTokenHudState.positionFrame);
    customAltTokenHudState.refreshFrame = 0;
    customAltTokenHudState.positionFrame = 0;
    customAltTokenHudState.pendingRefreshContent = false;
    customAltTokenHudState.layoutSnapshot = null;
    for (const entry of customAltTokenHudState.entries.values()) customAltTokenHudDestroyEntry(entry);
    customAltTokenHudState.entries.clear();
    customAltTokenHudState.root?.remove?.();
    customAltTokenHudState.root = null;
    customAltTokenHudState.svg = null;
    customAltTokenHudState.cards = null;
  }

  function beginCustomAltTokenHud() {
    if (!customAltTokenHudEnabled() || !customAltTokenHudTokenLayerHighlighted()) return;
    customAltTokenHudState.active = true;
    customAltTokenHudStartPresentation({ refreshContent: true });
  }

  function endCustomAltTokenHud() {
    customAltTokenHudState.active = false;
    if (customAltTokenHudPresentationWanted()) customAltTokenHudStartPresentation({ refreshContent: true });
    else customAltTokenHudStopPresentation();
  }

  function resetCustomAltTokenHud() {
    customAltTokenHudState.active = false;
    customAltTokenHudState.hoveredTokenIds.clear();
    customAltTokenHudStopPresentation();
  }

  function scheduleCustomAltTokenHudRefresh({ refreshContent = true } = {}) {
    if (!customAltTokenHudPresentationWanted()) return;
    customAltTokenHudState.pendingRefreshContent ||= Boolean(refreshContent);
    if (customAltTokenHudState.refreshFrame) return;
    customAltTokenHudState.refreshFrame = requestAnimationFrame(() => {
      customAltTokenHudState.refreshFrame = 0;
      if (!customAltTokenHudPresentationWanted()) {
        customAltTokenHudState.pendingRefreshContent = false;
        return;
      }
      const pendingRefreshContent = customAltTokenHudState.pendingRefreshContent;
      customAltTokenHudState.pendingRefreshContent = false;
      customAltTokenHudStartPresentation({ refreshContent: pendingRefreshContent });
    });
  }

  function syncCustomAltTokenHudSetting() {
    if (!customAltTokenHudEnabled()) {
      resetCustomAltTokenHud();
      return;
    }
    if (customAltTokenHudPresentationWanted()) customAltTokenHudStartPresentation({ refreshContent: true });
  }

  function onCustomAltTokenHudHighlight(active) {
    if (!active) return endCustomAltTokenHud();
    if (!customAltTokenHudEnabled()) return;
    customAltTokenHudState.active = true;
    if (customAltTokenHudTokenLayerHighlighted()) customAltTokenHudStartPresentation({ refreshContent: true });
  }

  function onCustomAltTokenHudHover(token, hovered) {
    if (!customAltTokenHudEnabled()) return;
    const placeable = customAltTokenHudResolvePlaceable(token);
    const id = customAltTokenHudTokenId(placeable);
    if (!id) return;

    if (!hovered) {
      if (customAltTokenHudState.hoveredTokenIds.get(id) !== placeable) return;
      customAltTokenHudState.hoveredTokenIds.delete(id);
      if (customAltTokenHudState.active) customAltTokenHudStartPresentation({ refreshContent: true });
      else if (customAltTokenHudPresentationWanted()) customAltTokenHudStartPresentation({ refreshContent: true });
      else customAltTokenHudStopPresentation();
      return;
    }

    if (!customAltTokenHudTokenVisible(placeable)) return;
    customAltTokenHudState.hoveredTokenIds.set(id, placeable);
    customAltTokenHudStartPresentation({ refreshContent: true });
  }

  function onTokenDeleted(token) {
    const doc = token?.document ?? token;
    if (!doc?.id || doc.parent !== canvas?.scene) return;
    const id = doc.id, hovered = customAltTokenHudState.hoveredTokenIds.get(id);
    if (hovered?.document === doc) customAltTokenHudState.hoveredTokenIds.delete(id);
    const entry = customAltTokenHudState.entries.get(id);
    if (entry?.token?.document === doc) {
      customAltTokenHudDestroyEntry(entry);
      customAltTokenHudState.entries.delete(id);
      customAltTokenHudState.layoutSnapshot = null;
    }
    if (customAltTokenHudPresentationWanted()) scheduleCustomAltTokenHudRefresh({ refreshContent: true });
    else customAltTokenHudStopPresentation();
  }

  function onCanvasReady() {
    resetCustomAltTokenHud();
  }

  function onCanvasTearDown() {
    resetCustomAltTokenHud();
  }

  function onCanvasPan() {
    if (customAltTokenHudPresentationWanted()) scheduleCustomAltTokenHudRefresh({ refreshContent: false });
  }

  function onWindowResize() {
    if (!customAltTokenHudPresentationWanted()) return;
    for (const entry of customAltTokenHudState.entries.values()) entry.cardSize = null;
    scheduleCustomAltTokenHudPosition();
  }

  function resourceVisualsMarkup(values) {
    const iconPicker = slot => {
      const prefix = slot[0].toUpperCase() + slot.slice(1);
      const key = `altTokenHud${prefix}ResourceIcon`;
      const value = String(values?.[key] ?? "");
      const selected = ALT_TOKEN_HUD_RESOURCE_ICON_CHOICES.find(choice => choice.value === value) ?? ALT_TOKEN_HUD_RESOURCE_ICON_CHOICES[0];
      const choices = ALT_TOKEN_HUD_RESOURCE_ICON_CHOICES.map(choice => {
        const checked = choice.value === selected.value ? " checked" : "";
        return `<label class="dio-preset-icon-choice" title="${escapeHTML(choice.value || localize("DIOHUD.Settings.AltTokenHud.NoIcon"))}"><input type="radio" name="${escapeHTML(key)}" value="${escapeHTML(choice.value)}"${checked}><i class="fa-solid ${escapeHTML(choice.icon)}" aria-hidden="true"></i></label>`;
      }).join("");
      return `<div class="dio-preset-alt-resource-visual"><span>${escapeHTML(localize(`DIOHUD.Settings.AltTokenHud.${prefix}`))}</span><div class="dio-preset-icon-choices">${choices}</div>${presetColorControlMarkup(`altTokenHud${prefix}ResourceColor`, values?.[`altTokenHud${prefix}ResourceColor`])}</div>`;
    };
    return `<div class="dio-preset-alt-resource-visuals">${["primary", "secondary", "tertiary"].map(iconPicker).join("")}</div>`;
  }

  const infoSettingsForms = new WeakMap();
  let SettingsConfigClass = null;
  function getSettingsConfigClass() {
    if (SettingsConfigClass) return SettingsConfigClass;
    const { ApplicationV2 } = foundry.applications.api;
    SettingsConfigClass = class DioHUDInfoCardSettingsConfig extends ApplicationV2 {
      static DEFAULT_OPTIONS = {
        id: "dio-hud-info-card-settings-config",
        tag: "form",
        classes: ["dio-hud-token-hud-settings-config", "dio-hud-info-card-settings-config"],
        position: { width: 760 },
        window: { title: "DIOHUD.Settings.InfoCards.Menu.Name", icon: "fa-solid fa-message" },
        form: { closeOnSubmit: false, submitOnChange: false, handler: this.handleSubmit }
      };

      static async handleSubmit(_event, form, _formData) {
        const scope = form?.querySelector?.(".dio-info-card-settings-content") ?? form;
        const state = infoSettingsForms.get(scope);
        if (!state || !game.user?.isGM) return;
        const field = (key, suffix = "") => {
          const input = scope?.querySelector?.(`[name="${key}"]${suffix}`);
          return input && !input.disabled ? input : null;
        };
        let changed = false;
        const save = async (key, value) => {
          if (!game.user?.isGM || value === undefined || Object.is(value, state.world[key])) return;
          if (!Object.is(value, moduleSetting(key, undefined))) {
            await game.settings.set(MODULE_ID, key, value);
            changed = true;
          }
          state.world[key] = value;
        };
        const toggle = field("customAltTokenHud");
        if (toggle) await save("customAltTokenHud", Boolean(toggle.checked));
        const patch = {};
        for (const slot of ["Primary", "Secondary", "Tertiary"]) {
          const nameKey = `altTokenHud${slot}ResourceName`;
          const name = field(nameKey);
          if (name) await save(nameKey, String(name.value ?? "").trim());
          const iconKey = `altTokenHud${slot}ResourceIcon`;
          const colorKey = `altTokenHud${slot}ResourceColor`;
          const icon = field(iconKey, ":checked");
          if (icon && ALT_TOKEN_HUD_RESOURCE_ICON_CHOICES.some(choice => choice.value === icon.value)
            && !Object.is(icon.value, state.visual[iconKey])) patch[iconKey] = icon.value;
          const color = field(colorKey);
          const raw = String(color?.value ?? "").trim();
          if (color && /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(raw)) {
            const value = normalizeHexColor(raw, state.visual[colorKey]);
            if (!Object.is(value, state.visual[colorKey])) patch[colorKey] = value;
          }
        }
        for (const fieldName of INFO_CARD_PERMISSION_FIELDS) {
          const key = `infoCardPermission${fieldName}`;
          const value = field(key)?.value;
          if (INFO_CARD_PERMISSION_MODES.includes(value)) await save(key, value);
        }
        if (game.user?.isGM && Object.keys(patch).length) {
          changed = await updatePresetFields(state.id, patch) || changed;
          if (game.user?.isGM) Object.assign(state.visual, patch);
        }
        if (!game.user?.isGM) return;
        if (changed) {
          syncCustomAltTokenHudSetting();
          scheduleCustomAltTokenHudRefresh({ refreshContent: true });
          scheduleCustomAltTokenHudPosition();
        }
        ui.notifications?.info(localize("DIOHUD.Settings.InfoCards.Menu.Saved"));
      }

      async _renderHTML() {
        const element = document.createElement("div");
        element.className = "dio-token-hud-settings-content dio-info-card-settings-content";
        const presetId = activePresetId();
        const values = layoutSettings();
        const world = { customAltTokenHud: Boolean(moduleSetting("customAltTokenHud", false)) };
        for (const slot of ["Primary", "Secondary", "Tertiary"]) {
          const key = `altTokenHud${slot}ResourceName`;
          world[key] = String(moduleSetting(key, "") ?? "");
        }
        for (const field of INFO_CARD_PERMISSION_FIELDS) {
          const key = `infoCardPermission${field}`;
          world[key] = moduleSetting(key, "native");
        }
        infoSettingsForms.set(element, { id: presetId, visual: { ...values }, world });
        const activePresetNumber = String(presetId).replace(/^preset/, "") || "1";
        element.innerHTML = `
          <p class="dio-token-hud-settings-hint">${escapeHTML(localize("DIOHUD.Settings.InfoCards.Menu.Hint"))}</p>
          <fieldset class="dio-subsystem-settings-group"><legend>${escapeHTML(localize("DIOHUD.Settings.InfoCards.General"))}</legend>
            ${subsystemSettingsCheckboxMarkup("customAltTokenHud", "DIOHUD.Settings.AltTokenHud.Name", "DIOHUD.Settings.AltTokenHud.Hint", Boolean(moduleSetting("customAltTokenHud", false)))}
          </fieldset>
          <fieldset class="dio-subsystem-settings-group"><legend>${escapeHTML(localize("DIOHUD.Settings.InfoCards.Permissions"))}</legend>
            ${INFO_CARD_PERMISSION_FIELDS.map(field => {
              const key = `infoCardPermission${field}`;
              return subsystemSettingsSelectMarkup(key, `DIOHUD.Settings.InfoCards.Fields.${field}`,
                "DIOHUD.Settings.InfoCards.PermissionHint", moduleSetting(key, "native"),
                INFO_CARD_PERMISSION_MODES.map(value => ({value, label: `DIOHUD.Settings.InfoCards.Modes.${value}`})));
            }).join("")}
          </fieldset>
          <fieldset class="dio-subsystem-settings-group"><legend>${escapeHTML(localize("DIOHUD.Settings.InfoCards.Resources"))}</legend>
            <p class="dio-info-card-preset-note">${escapeHTML(game.i18n.format("DIOHUD.Settings.InfoCards.ActivePresetHint", { preset: activePresetNumber }))}</p>
            ${subsystemSettingsTextMarkup("altTokenHudPrimaryResourceName", "DIOHUD.Settings.AltTokenHud.PrimaryName", "DIOHUD.Settings.AltTokenHud.ResourceNamesHint", String(moduleSetting("altTokenHudPrimaryResourceName", "") ?? ""))}
            ${subsystemSettingsTextMarkup("altTokenHudSecondaryResourceName", "DIOHUD.Settings.AltTokenHud.SecondaryName", "DIOHUD.Settings.AltTokenHud.ResourceNamesHint", String(moduleSetting("altTokenHudSecondaryResourceName", "") ?? ""))}
            ${subsystemSettingsTextMarkup("altTokenHudTertiaryResourceName", "DIOHUD.Settings.AltTokenHud.TertiaryName", "DIOHUD.Settings.AltTokenHud.ResourceNamesHint", String(moduleSetting("altTokenHudTertiaryResourceName", "") ?? ""))}
            ${resourceVisualsMarkup(values)}
          </fieldset>
          ${subsystemSettingsFooterMarkup()}`;
        return element;
      }

      _replaceHTML(result, content) { content.replaceChildren(result); }

      async _postRender(context, options) {
        await super._postRender(context, options);
        const form = this.form;
        if (!form) return;
        for (const picker of form.querySelectorAll("[data-color-picker-for]")) {
          const key = String(picker.dataset.colorPickerFor || "");
          const textInput = form.querySelector(`[name="${key}"]`);
          picker.addEventListener("input", () => {
            const value = normalizeHexColor(picker.value, WORLD_LAYOUT_DEFAULTS[key] ?? "#000000");
            if (textInput) textInput.value = value.toUpperCase();
          });
        }
        for (const colorText of form.querySelectorAll("[data-color-text]")) {
          const key = String(colorText.name || "");
          const picker = form.querySelector(`[data-color-picker-for="${key}"]`);
          colorText.addEventListener("change", () => {
            const raw = String(colorText.value || "").trim();
            if (!/^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(raw)) return;
            const value = normalizeHexColor(raw, WORLD_LAYOUT_DEFAULTS[key] ?? "#000000");
            colorText.value = value.toUpperCase();
            if (picker) picker.value = value;
          });
        }
      }
    };
    return SettingsConfigClass;
  }

  function registerSettings() {
    game.settings.register(MODULE_ID, "customAltTokenHud", {
      name: "DIOHUD.Settings.AltTokenHud.Name",
      hint: "DIOHUD.Settings.AltTokenHud.Hint",
      scope: "world", config: false, type: Boolean, default: false,
      onChange: () => {
        syncCustomAltTokenHudSetting();
        onPresentationSettingChange?.();
      }
    });
    for (const field of INFO_CARD_PERMISSION_FIELDS) {
      game.settings.register(MODULE_ID, `infoCardPermission${field}`, {
        name: `DIOHUD.Settings.InfoCards.Fields.${field}`, hint: "DIOHUD.Settings.InfoCards.PermissionHint",
        scope: "world", config: false, type: String, default: "native",
        choices: Object.fromEntries(INFO_CARD_PERMISSION_MODES.map(value => [value, `DIOHUD.Settings.InfoCards.Modes.${value}`])),
        onChange: () => scheduleCustomAltTokenHudRefresh({ refreshContent: true })
      });
    }
    for (const [slot, nameKey] of [
      ["primary", "DIOHUD.Settings.AltTokenHud.PrimaryName"],
      ["secondary", "DIOHUD.Settings.AltTokenHud.SecondaryName"],
      ["tertiary", "DIOHUD.Settings.AltTokenHud.TertiaryName"]
    ]) {
      const prefix = slot[0].toUpperCase() + slot.slice(1);
      game.settings.register(MODULE_ID, `altTokenHud${prefix}ResourceName`, {
        name: nameKey, hint: "DIOHUD.Settings.AltTokenHud.ResourceNamesHint",
        scope: "world", config: false, type: String, default: "",
        onChange: () => scheduleCustomAltTokenHudRefresh({ refreshContent: true })
      });
      game.settings.register(MODULE_ID, `altTokenHud${prefix}ResourceIcon`, {
        name: "DIOHUD.Settings.AltTokenHud.ChooseIcon", hint: "DIOHUD.Settings.AltTokenHud.ResourceVisualHint",
        scope: "world", config: false, type: String, default: "",
        onChange: () => scheduleCustomAltTokenHudRefresh({ refreshContent: true })
      });
      game.settings.register(MODULE_ID, `altTokenHud${prefix}ResourceColor`, {
        name: "DIOHUD.Settings.AltTokenHud.Color", hint: "DIOHUD.Settings.AltTokenHud.ResourceVisualHint",
        scope: "world", config: false, type: String, default: ALT_TOKEN_HUD_RESOURCE_DEFAULT_COLORS[slot],
        onChange: () => scheduleCustomAltTokenHudRefresh({ refreshContent: true })
      });
    }
  }

  function registerMenu() {
    game.settings.registerMenu(MODULE_ID, "infoCardsMenu", {
      name: "DIOHUD.Settings.InfoCards.Menu.Name",
      label: "DIOHUD.Settings.InfoCards.Menu.Label",
      hint: "DIOHUD.Settings.InfoCards.Menu.Hint",
      icon: "fa-solid fa-message",
      type: getSettingsConfigClass(),
      restricted: true
    });
  }

  function legacyPresetVisualSettings() {
    return {
      altTokenHudPrimaryResourceIcon: String(moduleSetting("altTokenHudPrimaryResourceIcon", "") ?? ""),
      altTokenHudSecondaryResourceIcon: String(moduleSetting("altTokenHudSecondaryResourceIcon", "") ?? ""),
      altTokenHudTertiaryResourceIcon: String(moduleSetting("altTokenHudTertiaryResourceIcon", "") ?? ""),
      altTokenHudPrimaryResourceColor: normalizeHexColor(moduleSetting("altTokenHudPrimaryResourceColor", INFO_CARD_LAYOUT_DEFAULTS.altTokenHudPrimaryResourceColor), INFO_CARD_LAYOUT_DEFAULTS.altTokenHudPrimaryResourceColor),
      altTokenHudSecondaryResourceColor: normalizeHexColor(moduleSetting("altTokenHudSecondaryResourceColor", INFO_CARD_LAYOUT_DEFAULTS.altTokenHudSecondaryResourceColor), INFO_CARD_LAYOUT_DEFAULTS.altTokenHudSecondaryResourceColor),
      altTokenHudTertiaryResourceColor: normalizeHexColor(moduleSetting("altTokenHudTertiaryResourceColor", INFO_CARD_LAYOUT_DEFAULTS.altTokenHudTertiaryResourceColor), INFO_CARD_LAYOUT_DEFAULTS.altTokenHudTertiaryResourceColor)
    };
  }

  return Object.freeze({
    resourceIconChoices: ALT_TOKEN_HUD_RESOURCE_ICON_CHOICES,
    resourceDefaultColors: ALT_TOKEN_HUD_RESOURCE_DEFAULT_COLORS,
    resourceVisualsMarkup,
    getSettingsConfigClass,
    registerSettings,
    registerMenu,
    legacyPresetVisualSettings,
    enabled: customAltTokenHudEnabled,
    tokenId: customAltTokenHudTokenId,
    resolvePlaceable: customAltTokenHudResolvePlaceable,
    canvasClientPoint: customAltTokenHudCanvasClientPoint,
    resourceIconSetting: customAltTokenHudResourceIconSetting,
    resourceColorSetting: customAltTokenHudResourceColorSetting,
    presentationWanted: customAltTokenHudPresentationWanted,
    inspectAvailability,
    schedulePosition: scheduleCustomAltTokenHudPosition,
    scheduleRefresh: scheduleCustomAltTokenHudRefresh,
    syncSetting: syncCustomAltTokenHudSetting,
    reset: resetCustomAltTokenHud,
    onHighlight: onCustomAltTokenHudHighlight,
    onHover: onCustomAltTokenHudHover,
    onTokenDeleted,
    onCanvasReady,
    onCanvasTearDown,
    onCanvasPan,
    onWindowResize
  });
}
