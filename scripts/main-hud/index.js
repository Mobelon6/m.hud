import { changeSummary } from "./change-labels.js";
import { createNativeInterfaceDock } from "./native-interface-dock.js";

// Fixed HUD lives on body. Core offsets are already in viewport CSS pixels.
// Observe local layout only while open. Do not re-render or reset open menus.
function createViewportAnchor(onMove) {
  let root, resize, mutations, frame = 0, x = 0, y = 0;
  let watched = null;
  function measure() {
    const area = document.getElementById("interface");
    const board = document.getElementById("board");
    const camera = document.getElementById("camera-views") ?? document.getElementById("camera-dock");
    const nodes = [area, board, camera].filter(Boolean);
    if (!watched || nodes.length !== watched.length || nodes.some((n,i) => n !== watched[i])) {
      watched = nodes;
      resize?.disconnect();
      mutations?.disconnect();
      for (const node of new Set([document.body, ...nodes, ...nodes.map(n => n.parentElement)].filter(Boolean))) {
        mutations?.observe(node, {childList:true, attributes:true, attributeFilter:["class","style","hidden"]});
      }
      for (const node of nodes) resize?.observe(node);
    }
    let left = 0, bottom = 0;
    const w = window.innerWidth, h = window.innerHeight;
    for (const node of [area, board]) {
      const r = node?.getBoundingClientRect();
      if (!r?.width || !r.height) continue;
      left = Math.max(left, r.left);
      bottom = Math.max(bottom, h - r.bottom);
    }
    // Some layouts leave the canvas full screen beneath the dock.
    const r = camera?.getBoundingClientRect();
    if (r?.width && r.height && getComputedStyle(camera).visibility === "visible") {
      if (r.left <= 1 && r.height >= h - 2 && r.width < w / 2) left = Math.max(left, r.right);
      if (r.bottom >= h - 1 && r.width >= w - 2 && r.height < h / 2) bottom = Math.max(bottom, h - r.top);
    }
    const l = (left + x) + "px", b = (bottom + y) + "px";
    if (root.style.left === l && root.style.bottom === b) return false;
    root.style.left = l;
    root.style.bottom = b;
    return true;
  }
  function queue() {
    if (!root || frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (root?.isConnected && measure()) onMove();
    });
  }
  function clear() {
    resize?.disconnect();
    mutations?.disconnect();
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    watched = null;
    root = resize = mutations = null;
  }
  return {clear, update(element, offsetX, offsetY) {
    if (root !== element) {
      clear();
      root = element;
      if (typeof ResizeObserver === "function") resize = new ResizeObserver(queue);
      if (typeof MutationObserver === "function") mutations = new MutationObserver(queue);
    }
    x = offsetX;
    y = offsetY;
    measure();
  }};
}

// Main Combat HUD subsystem: rendered portrait/panels, popovers, interaction
// listeners, tooltips, and HUD-local lifecycle. Extracted mechanically from
// main.js. Foundry hook routing and domain/system integrations remain owned by main.js.

export function createMainHudSubsystem(deps) {
  const {
    ACTION_KINDS, CANVAS, CONTROL_TOOLTIP_ID, CURRENCY_FALLBACKS, CURRENCY_KEYS, HAND_TOOLTIP_ID, MODULE_ID,
    PORTRAIT_HEX_VERTICES, ROOT_ID, TOOLTIP_LAYER_ID, WORLD_LAYOUT_DEFAULTS, actionTitle, activationTypeLabel,
    activeHudGroupEntries, activeMultiFocusToken, activityActivation, actorItemById, actorLayout, actorSceneToken,
    actorSummary, adjustCustomDnd5eInspiration, adjustEffectDuration, adjustSelectedActorStats, canEditHudResourceValues,
    canUseStatAdjuster, cancelPortraitSingleClick, clearHudSlot, clearPortraitSceneSelectionContext, collectionContents,
    colorWithOpacity, configuredStatusEffect, containerIdFromSlotType, containerItemCandidates,
    controlD20BackdropMarkup, coreUIScale, cornerConeGeometry, customDnd5eInspirationCounter, effectDocumentFromActor,
    effectDurationDisplayText, effectEntries, effectHasAdjustableDuration, effectIsConcentrationLifecycle, endConcentrationFromHud, expireEffectFromHud,
    hudEffectPermission, canHudEffectAction, canHudEffectDurationChange,
    emptySlots, ensureActorHandEquipmentBootstrap,
    equipmentCandidates, equipmentItemCanAttune, equipmentItemUsable, equippedHudContainers, escapeHTML,
    estimateHudNumberWidth, executableCandidates, executeEntry, exhaustionDescription, exhaustionLevel,
    formatMovementElevationNumber, formatMovementNumber, formatSvgNumber, groupActorModeEntries, groupTokenModeEntries,
    groupTokenModeSource, handCandidates, handContextAction, hudGroupEntryById, hudGroupEntryToken, hudActorCanRead, hudTokenCanRead, hudCombatTarget, hudTargetCanExecute, isDnd5eGroupActor,
    isTwoHanded, itemCandidates, itemKey, itemUses, kindFromActivation, layoutSettings, localize, magicResource,
    manualActorGroupEntries, moduleSetting, movementControlModel, normalizeSlotKeys, normalizedEffectTimerUnit, normalizedTimedEffectShiftRightClickMode,
    openActorSheet, pinnedEntry, pointAlongLine, positionedStyle, radialChildBackdropMarkup, renderCharacterIdentityTooltip,
    renderCustomDnd5eInspiration, renderEdgeSegments, renderEffects, renderEmptySlot, renderExhaustionArc,
    renderImageButton, renderMultiCommandGroup, renderMultiGroupReturnButton, renderMultiPortraitSurface,
    renderMultiStatusDecoration, renderStatusControl, renderSymmetricCornerConeBackings, renderSymmetricCornerConeFronts,
    reorderPinned, resolvedActionSlots, resolvedContainerItemSlots, resourceCandidates, rollSelectedAbility,
    rollSelectedDeathSave, rollSelectedInitiative, rollSelectedSkill, rollSelectedTool, useHudItem, schedulePortraitSingleClick,
    selectMultiPortraitToken, selectedResource, selectedResourceItemIds, selectedUniqueActors, setActorExhaustionLevel,
    setCharacterIdentityTooltipVisible, setHudResourceValue, setMovementType, setSelectedStatus, setSelectedStatusWithDuration,
    selectedTokenTargets,
    slotChooserType, slotContextAction, spellEntries, spellLevel, statAdjusterMarkup, stickyCanvasGroupEntries,
    syncEffectGeometry, syncMovementGeometry, syncPlayersActorButtonsGeometry, syncRollPopoverGeometry, syncStatusMenuGeometry, toggleCandidate, toggleEquipmentItemState,
    togglePassiveEffectFromHud, togglePortraitSceneTokenSelection, uiState, undoLastMovement, updateActorLayout,
    useCustomDnd5eInspiration, useEquipmentItem, useHandSlot, useResourceItem, chargeEditSpec, editResourceCharges, walletContainerForActor
  } = deps;

  const obscuredElements = new Map();
  const combatRounds = new Map();
  const resourceInputContexts = new WeakMap();
  const statusMenuContexts = new WeakMap();
  const viewportAnchor = createViewportAnchor(applyInterfaceCollision);
  const nativeInterfaceDock = createNativeInterfaceDock({ coreUIScale, syncPlayersActorButtonsGeometry });

  function renderRightPanelsToggle() {
    const shown = uiState.sidePanelsVisible !== false;
    const label = shown ? "Скрыть правые панели" : "Показать правые панели";
    const icon = shown ? "fa-angles-right" : "fa-angles-left";
    return `<button class="dio-hud-right-panels-toggle ${shown ? "is-expanded" : "is-collapsed"}" type="button"
      data-command="toggle-side-panels" aria-pressed="${shown}" aria-label="${escapeHTML(label)}" title="${escapeHTML(label)}">
      <i class="fa-solid ${icon}"></i>
    </button>`;
  }
  
  function renderPortrait(actor, token, layout, settings, multiTokens = [], options = {}) {
    const groupTokenMode = Boolean(options?.groupTokenMode);
    const multiPortraitMode = groupTokenMode || collectionContents(multiTokens).filter(candidate => candidate?.actor).length > 1;
    const groupSoloMode = multiPortraitMode && Boolean(options?.groupSoloMode);
    const fullMultiMode = multiPortraitMode && !groupSoloMode;
    const hp = actor.system?.attributes?.hp ?? {};
    const hpValue = Number(hp.value ?? 0);
    const hpMax = Number(hp.effectiveMax ?? hp.max ?? 0);
    const hpTemp = Math.max(0, Number(hp.temp ?? 0));
    const showTempHp = hpTemp > 0;
    const ac = Number(actor.system?.attributes?.ac?.value ?? actor.system?.attributes?.ac ?? 0);
    const magic = magicResource(actor);
    const canAdjustStats = canUseStatAdjuster(actor, "hp");
    const spAdjustable = canUseStatAdjuster(actor, "sp") && (fullMultiMode || Boolean(magic.editablePath));
    const canDirectEditHp = !fullMultiMode && canEditHudResourceValues(actor, "hp");
    const canDirectEditSp = !fullMultiMode && canEditHudResourceValues(actor, "sp") && Boolean(magic.editablePath);
    const hpPct = hpMax > 0 ? Math.max(0, Math.min(100, (hpValue / hpMax) * 100)) : 0;
    const hpTempPct = hpMax > 0 ? Math.max(0, Math.min(100, (hpTemp / hpMax) * 100)) : 0;
    const spPct = magic.max > 0 ? Math.max(0, Math.min(100, (magic.value / magic.max) * 100)) : 0;
    const hpValueColor = "#FFFFFF";
    const spValueColor = "#FFFFFF";
    const hpRatio = hpPct / 100;
    const hpTempRatio = hpTempPct / 100;
    const spRatio = spPct / 100;
    // Resource bars empty from the weapon slots downward toward the AC shield.
    // Therefore the remaining coloured segment is anchored at the shield end.
    // Local x follows the hex edge; local y points strictly into the portrait.
    const resourceBarEnd = 172.26284092;
    const resourceBarLength = resourceBarEnd - 12;
    const hpBarWidth = resourceBarLength * hpRatio;
    const hpTempBarWidth = resourceBarLength * hpTempRatio;
    const spBarWidth = resourceBarLength * spRatio;
    // Current HP/SP values are tied to the two radial sides of the lower-corner
    // backing instead of the previous cone-safe label bounds. The lower backing
    // extends `outerRadius` pixels from the bottom apex along each hex side; place
    // the current value at the midpoint plus 10% of that side (60% total).
    const bottomHexCorner = PORTRAIT_HEX_VERTICES[3];
    const bottomBacking = cornerConeGeometry(3);
    const currentResourceDistance = Math.max(0, Number(bottomBacking.outerRadius) || 0) * 0.60;
    const hpCurrentPoint = pointAlongLine(bottomHexCorner, PORTRAIT_HEX_VERTICES[4], currentResourceDistance);
    const spCurrentPoint = pointAlongLine(bottomHexCorner, PORTRAIT_HEX_VERTICES[2], currentResourceDistance);
  
    // Maximum values sit directly below their current values. A centre-to-centre
    // distance of 18 px leaves a small visual gap between the 20 px current label
    // and the 10 px maximum label, while putting the maximum outside the hex edge.
    const resourceMaxVerticalGap = 18;
    const hpMaxPoint = { x: hpCurrentPoint.x, y: hpCurrentPoint.y + resourceMaxVerticalGap };
    const spMaxPoint = { x: spCurrentPoint.x, y: spCurrentPoint.y + resourceMaxVerticalGap };
  
    // Temp HP is a separate readout to the left of the HP current/max stack. Its
    // vertical centre follows the visual centre of the combined two-line stack.
    // Both gaps around the divider are intentionally compact and depend on the
    // visual width of the current/temp numbers so the cluster stays tight for
    // both short and long values.
    const hpCurrentFontSize = 20;
    const hpMaxFontSize = 10;
    const hpStackTop = hpCurrentPoint.y - (hpCurrentFontSize / 2);
    const hpStackBottom = hpMaxPoint.y + (hpMaxFontSize / 2);
    const hpStackHeight = Math.max(1, hpStackBottom - hpStackTop);
    const hpStackCenterY = hpStackTop + (hpStackHeight / 2);
    const clampGap = (value) => Math.max(1.5, Math.min(3.25, value));
    const hpCurrentVisualWidth = estimateHudNumberWidth(hpValue, hpCurrentFontSize);
    const hpTempVisualWidth = estimateHudNumberWidth(hpTemp, hpCurrentFontSize);
    const hpTempBadgeDiameter = hpTempVisualWidth * 0.9;
    const hpStackLeft = hpCurrentPoint.x - (hpCurrentVisualWidth / 2);
    const hpTempSeparatorWidth = 1.5;
    const hpSeparatorToCurrentGap = clampGap(1.4 + (hpCurrentVisualWidth * 0.035)) + 2;
    const hpTempToSeparatorGap = clampGap(1.2 + (hpTempVisualWidth * 0.03));
    const hpTempSeparatorX = hpStackLeft - hpSeparatorToCurrentGap - (hpTempSeparatorWidth / 2);
    const hpTempRightX = hpTempSeparatorX - (hpTempSeparatorWidth / 2) - hpTempToSeparatorGap;
    const hpTempSeparatorHeight = hpStackHeight * 0.85;
    const summary = actorSummary(actor);
    const inspirationCounter = fullMultiMode ? "" : renderCustomDnd5eInspiration(actor);
    const death = actor.system?.attributes?.death ?? {};
    const atZero = hpValue <= 0 && hpMax > 0;
    const mainItem = layout.hands.main ? actor.items?.get?.(layout.hands.main) : null;
    const offItem = layout.hands.off ? actor.items?.get?.(layout.hands.off) : null;
    const offBlocked = isTwoHanded(mainItem);
    const success = Math.max(0, Math.min(3, Number(death.success ?? 0)));
    const failure = Math.max(0, Math.min(3, Number(death.failure ?? 0)));
    const exhaustion = exhaustionLevel(actor);
    const movement = fullMultiMode ? null : movementControlModel(actor, token);
    const effectGroups = fullMultiMode ? { temporary: [], item: [], feature: [] } : effectEntries(actor);
    const pips = !fullMultiMode && atZero && (success > 0 || failure > 0) ? `
      <div class="dio-hud-death-pips" aria-label="${success} / ${failure}">
        <span class="dio-hud-death-ray dio-hud-death-success">${Array.from({ length: success }, () => `<i></i>`).join("")}</span>
        <span class="dio-hud-death-ray dio-hud-death-failure">${Array.from({ length: failure }, () => `<i></i>`).join("")}</span>
      </div>` : "";
    const statusControlMarkup = fullMultiMode ? renderStatusControl(actor, multiTokens, { suppressTrigger: true }) : renderStatusControl(actor, []);
    const multiCommandMarkup = fullMultiMode ? renderMultiCommandGroup(multiTokens, settings, { groupTokenMode }) : (groupSoloMode ? renderMultiGroupReturnButton() : "");
    const stateButtonMarkup = fullMultiMode ? "" : `<button class="dio-hud-corner-button dio-hud-state-button${!fullMultiMode && atZero ? "" : " dio-hud-button-with-backdrop"}" type="button"
          data-command="${!fullMultiMode && atZero ? "death-save" : "initiative"}"
          data-hover-label="${escapeHTML(localize(!fullMultiMode && atZero ? "DIOHUD.DeathSave" : "DIOHUD.Initiative"))}"
          aria-label="${escapeHTML(localize(!fullMultiMode && atZero ? "DIOHUD.DeathSave" : "DIOHUD.Initiative"))}">
          ${!fullMultiMode && atZero ? "" : controlD20BackdropMarkup("dio-hud-control-backdrop-inline")}
          <i class="fa-solid ${!fullMultiMode && atZero ? "fa-skull" : "fa-dice-d20"}"></i>
        </button>
        ${pips}`;
    const rollLauncherMarkup = fullMultiMode ? "" : `<button class="dio-hud-corner-button dio-hud-roll-launcher dio-hud-button-with-backdrop${uiState.radialOpen || uiState.rollPanel ? " is-active" : ""}" type="button" data-command="toggle-radial"
          aria-expanded="${uiState.radialOpen}"
          data-hover-label="${escapeHTML(localize("DIOHUD.Roll.Title"))}"
          aria-label="${escapeHTML(localize("DIOHUD.Roll.Title"))}">
          ${controlD20BackdropMarkup("dio-hud-control-backdrop-inline")}
          <i class="fa-solid fa-dice-d20"></i>
        </button>
        <div class="dio-hud-radial ${uiState.radialOpen ? "is-open" : ""}">
          <button type="button" data-command="open-rolls" data-roll-panel="abilities" class="dio-hud-radial-abilities dio-hud-control-tooltip${uiState.rollPanel === "abilities" ? " is-active" : ""}" aria-expanded="${uiState.rollPanel === "abilities"}" data-hover-label="${escapeHTML(localize("DIOHUD.Roll.AbilitiesTooltip"))}" aria-label="${escapeHTML(localize("DIOHUD.Roll.AbilitiesTooltip"))}">${radialChildBackdropMarkup(settings, `${actor.id}-abilities`)}<i class="fa-solid fa-dice-d20"></i><b>Х</b></button>
          <button type="button" data-command="open-rolls" data-roll-panel="skills" class="dio-hud-radial-skills dio-hud-control-tooltip${uiState.rollPanel === "skills" ? " is-active" : ""}" aria-expanded="${uiState.rollPanel === "skills"}" data-hover-label="${escapeHTML(localize("DIOHUD.Roll.SkillsTools"))}" aria-label="${escapeHTML(localize("DIOHUD.Roll.SkillsTools"))}">${radialChildBackdropMarkup(settings, `${actor.id}-skills`)}<i class="fa-solid fa-dice-d20"></i><b>Н</b></button>
        </div>`;
  
    return `
      <section class="dio-hud-portrait-panel${fullMultiMode ? " is-multi" : ""}${groupSoloMode ? " is-group-solo" : ""}" aria-label="${escapeHTML(actor.name)}">
        <button class="dio-hud-close-button dio-hud-control-tooltip" type="button" data-command="close-hud" aria-label="${escapeHTML(localize("DIOHUD.Close"))}" data-hover-label="${escapeHTML(localize("DIOHUD.Close"))}"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
        ${multiPortraitMode ? renderMultiPortraitSurface(multiTokens, { selectedTokenId: uiState.multiFocusTokenId, groupTokenMode }) : `<div class="dio-hud-portrait-surface">
          <img class="dio-hud-portrait" src="${escapeHTML(actor.img)}" alt="">
          <div class="dio-hud-portrait-shade"></div>
        </div>`}
        ${fullMultiMode ? "" : renderEdgeSegments(actor, movement, effectGroups, settings)}
        ${fullMultiMode ? renderMultiStatusDecoration(multiTokens, settings) : ""}
  
        <svg class="dio-hud-portrait-facets" viewBox="0 0 440 440" aria-hidden="true">
          <polygon class="dio-hud-d20-outline outer" points="220,18 386,115 386,325 220,422 54,325 54,115"></polygon>
          <polygon class="dio-hud-d20-outline inner" points="220,29 377,121 377,319 220,411 63,319 63,121"></polygon>
          <path class="dio-hud-facet-lines" d="M220 29L219.917 79.857M63 121L219.917 79.857L377 121M63 121L111.129 284.782M219.917 79.857L111.129 284.782M219.917 79.857L326.653 284.683M377 121L326.653 284.683M111.129 284.782L326.653 284.683M63 319L111.129 284.782M111.129 284.782L220 411M326.653 284.683L220 411M326.653 284.683L377 319"></path>
          <circle class="dio-hud-node-ring dio-hud-movement-end-ring" cx="220" cy="18" r="46"></circle>
          <g class="dio-hud-inner-rings"><circle cx="220" cy="18" r="42"/><circle class="dio-hud-dice-inner-ring" cx="54" cy="115" r="24.5"/><circle class="dio-hud-dice-inner-ring" cx="386" cy="115" r="24.5"/><circle class="dio-hud-hand-inner-ring" cx="54" cy="325" r="24.5"/><circle class="dio-hud-hand-inner-ring" cx="386" cy="325" r="24.5"/></g>
          <circle class="dio-hud-node-ring dio-hud-dice-ring dio-hud-movement-start-ring" cx="54" cy="115" r="28"></circle>
          <circle class="dio-hud-node-ring dio-hud-dice-ring" cx="386" cy="115" r="28"></circle>
          <circle class="dio-hud-node-ring dio-hud-hand-ring" cx="54" cy="325" r="28"></circle>
          <circle class="dio-hud-node-ring dio-hud-hand-ring" cx="386" cy="325" r="28"></circle>
        </svg>
  
        ${statusControlMarkup}
        ${multiCommandMarkup}
  
        ${fullMultiMode ? "" : `<div class="dio-hud-identity">
          ${inspirationCounter}
          ${summary.race ? `<small class="dio-hud-identity-race">${escapeHTML(summary.race)}</small>` : ""}
          <strong class="dio-hud-identity-name" data-character-summary-trigger tabindex="0" aria-describedby="dio-hud-identity-tooltip">${escapeHTML(actor.name)}</strong>
          ${summary.classLevel ? `<small class="dio-hud-identity-class${summary.classTooltip ? " has-tooltip" : ""}"${summary.classTooltip ? ` data-hover-label="${escapeHTML(summary.classTooltip)}" tabindex="0"` : ""}>${escapeHTML(summary.classLevel)}</small>` : ""}
        </div>
        ${renderCharacterIdentityTooltip(actor)}`}
  
        ${fullMultiMode ? "" : renderSymmetricCornerConeBackings(settings)}
  
        <div class="dio-hud-resource-bars">
          <svg class="dio-hud-resource-bars-svg" viewBox="0 0 440 440" aria-hidden="true">
            <defs>
  <linearGradient id="dio-hud-resource-fade-hp-${actor.id}" gradientUnits="userSpaceOnUse" x1="0" y1="1" x2="0" y2="14">
  <stop offset="0%" stop-color="white" stop-opacity="1.000"/>
  <stop offset="10%" stop-color="white" stop-opacity="0.972"/>
  <stop offset="20%" stop-color="white" stop-opacity="0.896"/>
  <stop offset="30%" stop-color="white" stop-opacity="0.784"/>
  <stop offset="40%" stop-color="white" stop-opacity="0.648"/>
  <stop offset="50%" stop-color="white" stop-opacity="0.500"/>
  <stop offset="60%" stop-color="white" stop-opacity="0.352"/>
  <stop offset="70%" stop-color="white" stop-opacity="0.216"/>
  <stop offset="80%" stop-color="white" stop-opacity="0.104"/>
  <stop offset="90%" stop-color="white" stop-opacity="0.028"/>
  <stop offset="100%" stop-color="white" stop-opacity="0.000"/>
  </linearGradient>
  <linearGradient id="dio-hud-resource-edge-hp-${actor.id}" gradientUnits="userSpaceOnUse" x1="12" y1="0" x2="24" y2="0">
  <stop offset="0%" stop-color="white" stop-opacity="0.000"/>
  <stop offset="28%" stop-color="white" stop-opacity="0.360"/>
  <stop offset="62%" stop-color="white" stop-opacity="0.820"/>
  <stop offset="100%" stop-color="white" stop-opacity="1.000"/>
  </linearGradient>
  <mask id="dio-hud-resource-depth-hp-${actor.id}" maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse" x="0" y="0" width="200" height="14" style="mask-type:alpha"><rect width="200" height="14" fill="url(#dio-hud-resource-fade-hp-${actor.id})"/></mask>
  <mask id="dio-hud-resource-mask-hp-${actor.id}" maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse" x="0" y="0" width="200" height="14" style="mask-type:alpha"><g mask="url(#dio-hud-resource-depth-hp-${actor.id})"><path d="M12 0 H200 V14 H20 Q12 14 12 6 Z" fill="url(#dio-hud-resource-edge-hp-${actor.id})"/></g></mask>
  <linearGradient id="dio-hud-resource-fade-sp-${actor.id}" gradientUnits="userSpaceOnUse" x1="0" y1="1" x2="0" y2="14">
  <stop offset="0%" stop-color="white" stop-opacity="1.000"/>
  <stop offset="10%" stop-color="white" stop-opacity="0.972"/>
  <stop offset="20%" stop-color="white" stop-opacity="0.896"/>
  <stop offset="30%" stop-color="white" stop-opacity="0.784"/>
  <stop offset="40%" stop-color="white" stop-opacity="0.648"/>
  <stop offset="50%" stop-color="white" stop-opacity="0.500"/>
  <stop offset="60%" stop-color="white" stop-opacity="0.352"/>
  <stop offset="70%" stop-color="white" stop-opacity="0.216"/>
  <stop offset="80%" stop-color="white" stop-opacity="0.104"/>
  <stop offset="90%" stop-color="white" stop-opacity="0.028"/>
  <stop offset="100%" stop-color="white" stop-opacity="0.000"/>
  </linearGradient>
  <linearGradient id="dio-hud-resource-edge-sp-${actor.id}" gradientUnits="userSpaceOnUse" x1="12" y1="0" x2="24" y2="0">
  <stop offset="0%" stop-color="white" stop-opacity="0.000"/>
  <stop offset="28%" stop-color="white" stop-opacity="0.360"/>
  <stop offset="62%" stop-color="white" stop-opacity="0.820"/>
  <stop offset="100%" stop-color="white" stop-opacity="1.000"/>
  </linearGradient>
  <mask id="dio-hud-resource-depth-sp-${actor.id}" maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse" x="0" y="0" width="200" height="14" style="mask-type:alpha"><rect width="200" height="14" fill="url(#dio-hud-resource-fade-sp-${actor.id})"/></mask>
  <mask id="dio-hud-resource-mask-sp-${actor.id}" maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse" x="0" y="0" width="200" height="14" style="mask-type:alpha"><g mask="url(#dio-hud-resource-depth-sp-${actor.id})"><path d="M12 0 H200 V14 H20 Q12 14 12 6 Z" fill="url(#dio-hud-resource-edge-sp-${actor.id})"/></g></mask>
            </defs>
            <g transform="matrix(0.8634013687 0.5045176672 0.5045176672 -0.8634013687 54 325)">
              <g mask="url(#dio-hud-resource-mask-hp-${actor.id})">
                ${fullMultiMode ? `<rect class="dio-hud-resource-fill dio-hud-resource-fill-multi-hp" x="12" y="0" width="${resourceBarLength}" height="14"/>` : `<rect class="dio-hud-resource-track dio-hud-resource-track-hp" x="12" y="0" width="${resourceBarLength}" height="14"/>
                <rect class="dio-hud-resource-fill dio-hud-resource-fill-hp" x="${resourceBarEnd - hpBarWidth}" y="0" width="${hpBarWidth}" height="14"/>
                ${showTempHp ? `<rect class="dio-hud-resource-fill dio-hud-resource-fill-temp-hp" x="${resourceBarEnd - hpTempBarWidth}" y="0" width="${hpTempBarWidth}" height="14"/>` : ""}`}
              </g>
            </g>
            <path class="dio-hud-resource-hit dio-hud-resource-hit-hp${canAdjustStats ? " is-stat-editable" : ""}${uiState.statEditor === "hp" ? " is-active" : ""}" d="M64.3608164244 331.0542120064 L202.7319726265 411.9096466462" ${canAdjustStats ? 'data-stat-control="hp" tabindex="0"' : ""} aria-label="${escapeHTML(fullMultiMode ? localize("DIOHUD.HP") : `${localize("DIOHUD.HP")}: ${hpValue}/${hpMax}`)}"></path>
            <path class="dio-hud-resource-hover dio-hud-resource-hover-hp${uiState.statEditor === "hp" ? " is-active" : ""}" d="M64.3608164244 331.0542120064 L202.7319726265 411.9096466462" aria-hidden="true"></path>
            ${(fullMultiMode || magic.show) ? `<g transform="matrix(-0.8634013687 0.5045176672 -0.5045176672 -0.8634013687 386 325)">
              <g mask="url(#dio-hud-resource-mask-sp-${actor.id})">
                ${fullMultiMode ? `<rect class="dio-hud-resource-fill dio-hud-resource-fill-multi-sp" x="12" y="0" width="${resourceBarLength}" height="14"/>` : `<rect class="dio-hud-resource-track dio-hud-resource-track-sp" x="12" y="0" width="${resourceBarLength}" height="14"/>
                <rect class="dio-hud-resource-fill dio-hud-resource-fill-sp" x="${resourceBarEnd - spBarWidth}" y="0" width="${spBarWidth}" height="14"/>`}
              </g>
            </g>
            <path class="dio-hud-resource-hit dio-hud-resource-hit-sp${spAdjustable ? " is-stat-editable" : ""}${uiState.statEditor === "sp" ? " is-active" : ""}" d="M375.6391835756 331.0542120064 L237.2680273735 411.9096466462" ${spAdjustable ? 'data-stat-control="sp" tabindex="0"' : ""} aria-label="${escapeHTML(fullMultiMode ? localize("DIOHUD.SP") : `${magic.label}: ${magic.value}/${magic.max}`)}"></path>
            <path class="dio-hud-resource-hover dio-hud-resource-hover-sp${uiState.statEditor === "sp" ? " is-active" : ""}" d="M375.6391835756 331.0542120064 L237.2680273735 411.9096466462" aria-hidden="true"></path>` : ""}
          </svg>
        </div>
        ${statAdjusterMarkup(actor, uiState.statEditor)}
  
        ${fullMultiMode
          ? renderSymmetricCornerConeFronts(null, null, false, settings, [2, 3, 4], "dio-hud-multi-lower-cones")
          : renderSymmetricCornerConeFronts(mainItem, offItem, offBlocked, settings)}
  
  
        ${fullMultiMode ? "" : `<div class="dio-hud-ac-shield" aria-label="${escapeHTML(localize("DIOHUD.AC"))}: ${ac}">
          <svg class="dio-hud-ac-shield-icon" viewBox="0 0 96 110" aria-hidden="true" focusable="false">
            <path class="dio-hud-ac-shield-shadow" d="M48 5 C58 11 71 15 83 17 C87 18 90 21 90 25 V47 C90 71 75 87 48 104 C21 87 6 71 6 47 V25 C6 21 9 18 13 17 C25 15 38 11 48 5 Z"/>
            <path class="dio-hud-ac-shield-fill" d="M48 7 C57 12 69 15 81 17 C84 18 86 20 86 24 V46 C86 67 72 82 48 98 C24 82 10 67 10 46 V24 C10 20 12 18 15 17 C27 15 39 12 48 7 Z"/>
            <path class="dio-hud-ac-shield-inner" d="M48 13 C55 17 64 20 74 22 C76 23 78 24 78 27 V45 C78 61 67 73 48 87 C29 73 18 61 18 45 V27 C18 24 20 23 22 22 C32 20 41 17 48 13 Z"/>
          </svg>
          <span class="dio-hud-ac-shield-value"><b>${ac}</b></span>
        </div>`}
        ${fullMultiMode ? "" : `${canDirectEditHp
          ? `<input class="dio-hud-resource-value dio-hud-resource-value-current dio-hud-resource-value-hp dio-hud-resource-value-input${showTempHp ? " has-temp-hp" : ""}" type="number" inputmode="numeric" min="0" max="${hpMax}" step="1" value="${hpValue}" data-resource-value-edit="hp" data-original-value="${hpValue}" style="left:${hpCurrentPoint.x.toFixed(2)}px;top:${hpCurrentPoint.y.toFixed(2)}px;color:${hpValueColor}" aria-label="${escapeHTML(localize("DIOHUD.HP"))}: ${hpValue}">`
          : `<span class="dio-hud-resource-value dio-hud-resource-value-current dio-hud-resource-value-hp${showTempHp ? " has-temp-hp" : ""}" style="left:${hpCurrentPoint.x.toFixed(2)}px;top:${hpCurrentPoint.y.toFixed(2)}px;color:${hpValueColor}" aria-label="${escapeHTML(localize("DIOHUD.HP"))}: ${hpValue}">${hpValue}</span>`}
        <span class="dio-hud-resource-value dio-hud-resource-value-max dio-hud-resource-value-hp-max" style="left:${hpMaxPoint.x.toFixed(2)}px;top:${hpMaxPoint.y.toFixed(2)}px" aria-label="${escapeHTML(localize("DIOHUD.HP"))} max: ${hpMax}">${hpMax}</span>
        ${showTempHp ? `<span class="dio-hud-resource-value dio-hud-resource-value-current dio-hud-resource-value-temp-hp" style="left:${hpTempRightX.toFixed(2)}px;top:${hpStackCenterY.toFixed(2)}px;--dio-temp-hp-badge-size:${hpTempBadgeDiameter.toFixed(2)}px" aria-label="${escapeHTML(localize("DIOHUD.TempHP"))}: ${hpTemp}">${hpTemp}</span>
        <span class="dio-hud-resource-temp-separator" style="left:${hpTempSeparatorX.toFixed(2)}px;top:${hpStackCenterY.toFixed(2)}px;height:${hpTempSeparatorHeight.toFixed(2)}px" aria-hidden="true"></span>` : ""}
        ${magic.show ? `${canDirectEditSp
          ? `<input class="dio-hud-resource-value dio-hud-resource-value-current dio-hud-resource-value-sp dio-hud-resource-value-input" type="number" inputmode="numeric" min="0" max="${magic.max}" step="1" value="${magic.value}" data-resource-value-edit="sp" data-original-value="${magic.value}" style="left:${spCurrentPoint.x.toFixed(2)}px;top:${spCurrentPoint.y.toFixed(2)}px;color:${spValueColor}" aria-label="${escapeHTML(magic.label)}: ${magic.value}">`
          : `<span class="dio-hud-resource-value dio-hud-resource-value-current dio-hud-resource-value-sp" style="left:${spCurrentPoint.x.toFixed(2)}px;top:${spCurrentPoint.y.toFixed(2)}px;color:${spValueColor}" aria-label="${escapeHTML(magic.label)}: ${magic.value}">${magic.value}</span>`}
        <span class="dio-hud-resource-value dio-hud-resource-value-max dio-hud-resource-value-sp-max" style="left:${spMaxPoint.x.toFixed(2)}px;top:${spMaxPoint.y.toFixed(2)}px" aria-label="${escapeHTML(magic.label)} max: ${magic.max}">${magic.max}</span>` : ""}`}
        ${stateButtonMarkup}
  
        ${movement ? `<div class="dio-hud-movement" aria-label="${escapeHTML(localize("DIOHUD.Movement"))}">
          <button class="dio-hud-movement-trigger ${uiState.movementMenu ? "is-active" : ""} ${movement.showElevation ? "has-elevation" : ""}" type="button" data-command="toggle-movement-menu"
            aria-expanded="${uiState.movementMenu}" title="${escapeHTML(movement.selected.label)}">
            ${movement.showElevation ? `<span class="dio-hud-movement-elevation" aria-label="${escapeHTML(localize("DIOHUD.TokenHud.Elevation.Label"))}: ${escapeHTML(formatMovementElevationNumber(movement.relativeElevation))} ${escapeHTML(movement.selected.unit)}">${escapeHTML(movement.elevationDisplay)}</span>` : ""}
            <span class="dio-hud-movement-primary"><i class="fa-solid ${movement.selected.icon}"></i><b>${escapeHTML(movement.display)}</b></span>
          </button>
          <button class="dio-hud-movement-undo" type="button" data-command="undo-movement"
            ${movement.canUndo ? "" : "disabled"} aria-label="${escapeHTML(localize("DIOHUD.MovementUndo"))}" title="${escapeHTML(localize("DIOHUD.MovementUndo"))}">
            <i class="fa-solid fa-arrow-rotate-left"></i>
          </button>
          ${uiState.movementMenu ? `<div class="dio-hud-movement-menu" role="menu">
            ${movement.entries.map(entry => `<button type="button" role="menuitem" data-command="set-movement-type" data-movement-type="${escapeHTML(entry.type)}" class="${entry.type === movement.selectedType ? "is-active" : ""}">
              <i class="fa-solid ${entry.icon}"></i><span>${escapeHTML(entry.label)}</span><b>${formatMovementNumber(entry.remaining)} ${escapeHTML(entry.unit)}</b>
            </button>`).join("")}
          </div>` : ""}
        </div>` : ""}
        ${rollLauncherMarkup}
  
        ${fullMultiMode ? "" : `<button class="dio-hud-hand dio-hud-main-hand${uiState.chooser?.type === "hand" && uiState.chooser?.hand === "main" ? " is-active" : ""}" type="button" data-command="use-hand" data-hand="main" data-hover-label="${escapeHTML(localize("DIOHUD.MainHand"))}"${mainItem ? ` data-preview-key="${escapeHTML(itemKey(mainItem.id))}"` : ""} aria-expanded="${uiState.chooser?.type === "hand" && uiState.chooser?.hand === "main"}" aria-label="${escapeHTML(mainItem?.name ?? localize("DIOHUD.Unarmed.Main"))}">
          ${mainItem ? `<span>${escapeHTML(mainItem.name)}</span>` : `<i class="fa-solid fa-hand-fist"></i><span>${escapeHTML(localize("DIOHUD.Unarmed.Main"))}</span>`}
        </button>
        <button class="dio-hud-hand dio-hud-off-hand${offBlocked ? " is-blocked" : ""}${uiState.chooser?.type === "hand" && uiState.chooser?.hand === "off" ? " is-active" : ""}" type="button" data-command="use-hand" data-hand="off" data-hover-label="${escapeHTML(localize("DIOHUD.OffHand"))}"${offItem && !offBlocked ? ` data-preview-key="${escapeHTML(itemKey(offItem.id))}"` : ""} aria-disabled="${offBlocked}" aria-expanded="${uiState.chooser?.type === "hand" && uiState.chooser?.hand === "off"}" aria-label="${escapeHTML(offBlocked ? localize("DIOHUD.Blocked") : (offItem?.name ?? localize("DIOHUD.Unarmed.Offhand")))}">
          ${offItem && !offBlocked ? `<span>${escapeHTML(offItem.name)}</span>` : `<i class="fa-solid ${offBlocked ? "fa-ban" : "fa-hand"}"></i><span>${escapeHTML(offBlocked ? localize("DIOHUD.Blocked") : localize("DIOHUD.Unarmed.Offhand"))}</span>`}
        </button>
        <button class="dio-hud-equipment-trigger${uiState.equipmentMenu ? " is-active" : ""}" type="button" data-command="toggle-equipment-menu" aria-expanded="${uiState.equipmentMenu}" aria-label="${escapeHTML(localize("DIOHUD.Equipment"))}" title="${escapeHTML(localize("DIOHUD.Equipment"))}">
          <i class="fa-solid fa-shirt"></i>
        </button>
  
        ${renderExhaustionArc(actor, exhaustion)}
        ${renderEffects(effectGroups, settings)}
        ${fullMultiMode ? "" : renderRightPanelsToggle()}`}
      </section>`;
  }
  
  function renderResources(actor, layout) {
    const resources = layout.resources.map(key => selectedResource(actor, key)).filter(Boolean);
    return `
      <div class="dio-hud-resources" data-panel="resources" aria-label="${escapeHTML(localize("DIOHUD.Resources"))}">
        ${resources.map(resource => `
          <button class="dio-hud-resource" type="button" data-resource-key="${escapeHTML(resource.key)}" data-command="resource-use"
            data-preview-key="${escapeHTML(itemKey(resource.itemId, resource.activityId))}" aria-label="${escapeHTML(resource.name)}"${chargeEditSpec(actor, resource) ? ` title="${escapeHTML(localize("DIOHUD.EditChargesHint"))}"` : ""}>
            ${resource.img ? `<img src="${escapeHTML(resource.img)}" alt="">` : `<i class="fa-solid fa-fire-flame-curved"></i>`}
            <span>${resource.value}/${resource.max}</span>
            <small>${escapeHTML(resource.name)}</small>
          </button>`).join("")}
        <button class="dio-hud-resource dio-hud-add-resource" type="button" data-command="choose-resources" aria-label="${escapeHTML(localize("DIOHUD.Add"))}"><i class="fa-solid fa-plus"></i></button>
      </div>`;
  }
  
  function currencyDefinition(key) {
    const system = CONFIG.DND5E?.currencies?.[key] ?? {};
    const fallback = CURRENCY_FALLBACKS[key] ?? { conversion: 100, icon: "" };
    return {
      conversion: Number.isFinite(Number(system.conversion)) && Number(system.conversion) > 0 ? Number(system.conversion) : Number(fallback.conversion),
      icon: String(system.icon ?? fallback.icon ?? ""),
      label: String(system.label ?? system.abbreviation ?? key)
    };
  }
  
  function currencyCopperValue(key) {
    const conversion = currencyDefinition(key).conversion;
    return Math.max(1, Math.round(100 / conversion));
  }
  
  function sanitizeCurrencyCount(value) {
    const number = Number(value);
    if (!Number.isFinite(number)) return 0;
    return Math.max(0, Math.min(999999999, Math.trunc(number)));
  }
  
  function actorCurrencyWallet(actor) {
    const source = actor?.system?.currency ?? {};
    return Object.fromEntries(CURRENCY_KEYS.map(key => [key, sanitizeCurrencyCount(source?.[key])]));
  }
  
  function currencySourceForActor(actor) {
    if (uiState.moneySourceActor !== actor) {
      uiState.moneySourceActor = actor;
      uiState.moneyWalletMode = false;
      uiState.moneyWalletDocument = null;
      uiState.moneyMenu = false;
    }
    const wallet = walletContainerForActor(actor);
    if (uiState.moneyWalletMode && (!wallet || wallet !== uiState.moneyWalletDocument)) {
      uiState.moneyWalletMode = false;
      uiState.moneyWalletDocument = null;
      uiState.moneyMenu = false;
    }
    return uiState.moneyWalletMode ? wallet : actor;
  }

  function toggleCurrencySource(actor) {
    const wallet = walletContainerForActor(actor);
    if (!wallet) return false;
    currencySourceForActor(actor);
    uiState.moneyWalletMode = !uiState.moneyWalletMode;
    uiState.moneyWalletDocument = uiState.moneyWalletMode ? wallet : null;
    return true;
  }

  // A click from a still-rendered wallet panel must not become an Actor
  // currency update after deletion, rebinding or a synthetic Actor switch.
  function currencyCommandSource(actor) {
    const source = currencySourceForActor(actor);
    if (source && source === uiState.moneyRenderedSource) return source;
    scheduleRender();
    return null;
  }

  function normalizedCurrencyModifiers(source = uiState.moneyModifiers) {
    return Object.fromEntries(CURRENCY_KEYS.map(key => [key, sanitizeCurrencyCount(source?.[key])]));
  }
  
  function currencyWalletCopperTotal(wallet = {}) {
    return CURRENCY_KEYS.reduce((total, key) => total + (sanitizeCurrencyCount(wallet?.[key]) * currencyCopperValue(key)), 0);
  }
  
  function addCurrencyWallet(wallet = {}, modifiers = {}) {
    const next = Object.fromEntries(CURRENCY_KEYS.map(key => [key, sanitizeCurrencyCount(wallet?.[key])]));
    const delta = normalizedCurrencyModifiers(modifiers);
    for (const key of CURRENCY_KEYS) next[key] = sanitizeCurrencyCount(next[key] + delta[key]);
    return next;
  }
  
  function consolidateCurrencyWallet(wallet = {}) {
    let remainingCopper = currencyWalletCopperTotal(wallet);
    const next = Object.fromEntries(CURRENCY_KEYS.map(key => [key, 0]));
    const denominations = CURRENCY_KEYS
      .map((key, order) => ({ key, order, copper: currencyCopperValue(key) }))
      .sort((a, b) => (b.copper - a.copper) || (a.order - b.order));
  
    for (const denomination of denominations) {
      if (remainingCopper <= 0) break;
      const count = Math.floor(remainingCopper / denomination.copper);
      if (count <= 0) continue;
      next[denomination.key] = sanitizeCurrencyCount(count);
      remainingCopper -= count * denomination.copper;
    }
    return remainingCopper === 0 ? next : null;
  }
  
  function subtractCurrencyWallet(wallet = {}, modifiers = {}) {
    const next = Object.fromEntries(CURRENCY_KEYS.map(key => [key, sanitizeCurrencyCount(wallet?.[key])]));
    const delta = normalizedCurrencyModifiers(modifiers);
    const requiredCopper = currencyWalletCopperTotal(delta);
    if (requiredCopper > currencyWalletCopperTotal(next)) return null;
  
    for (let index = 0; index < CURRENCY_KEYS.length; index += 1) {
      const key = CURRENCY_KEYS[index];
      let remaining = delta[key];
      if (remaining <= 0) continue;
  
      const direct = Math.min(next[key], remaining);
      next[key] -= direct;
      remaining -= direct;
  
      while (remaining > 0) {
        let donorIndex = -1;
        for (let higher = index - 1; higher >= 0; higher -= 1) {
          if (next[CURRENCY_KEYS[higher]] > 0) {
            donorIndex = higher;
            break;
          }
        }
  
        if (donorIndex >= 0) {
          const donorKey = CURRENCY_KEYS[donorIndex];
          const donorCopper = currencyCopperValue(donorKey);
          const targetCopper = currencyCopperValue(key);
          const covered = Math.min(remaining, Math.max(1, Math.floor(donorCopper / targetCopper)));
          let changeCopper = donorCopper - (covered * targetCopper);
          next[donorKey] -= 1;
          remaining -= covered;
  
          // Make change through the nearest lower denominations instead of
          // dumping the entire remainder into the denomination being spent.
          // Electrum is treated as an explicit/special denomination: ordinary
          // pp/gp/sp/cp change does not introduce new ep unless ep itself is the
          // requested denomination or the coin being broken is already ep.
          const changeKeys = CURRENCY_KEYS
            .slice(donorIndex + 1, index + 1)
            .filter(changeKey => changeKey !== "ep" || key === "ep" || donorKey === "ep");
          for (const changeKey of changeKeys) {
            if (changeCopper <= 0) break;
            const coinCopper = currencyCopperValue(changeKey);
            const count = Math.floor(changeCopper / coinCopper);
            if (count <= 0) continue;
            next[changeKey] += count;
            changeCopper -= count * coinCopper;
          }
          if (changeCopper > 0) return null;
          continue;
        }
  
        let remainingCopper = remaining * currencyCopperValue(key);
        for (let lower = index + 1; lower < CURRENCY_KEYS.length && remainingCopper > 0; lower += 1) {
          const lowerKey = CURRENCY_KEYS[lower];
          const coinCopper = currencyCopperValue(lowerKey);
          const spend = Math.min(next[lowerKey], Math.floor(remainingCopper / coinCopper));
          if (spend <= 0) continue;
          next[lowerKey] -= spend;
          remainingCopper -= spend * coinCopper;
        }
        if (remainingCopper > 0) return null;
        remaining = 0;
      }
    }
    return next;
  }
  
  function canEditCurrency(actor) {
    if (!actor) return false;
    return Boolean(game.user?.isGM || actor.isOwner);
  }
  
  async function applyCurrencyAdjustment(actor, direction, modifiers = uiState.moneyModifiers) {
    if (!canEditCurrency(actor) || uiState.moneyBusy) return false;
    const delta = normalizedCurrencyModifiers(modifiers);
    if (!CURRENCY_KEYS.some(key => delta[key] > 0)) return true;
    const current = actorCurrencyWallet(actor);
    const next = direction < 0 ? subtractCurrencyWallet(current, delta) : addCurrencyWallet(current, delta);
    if (!next) {
      ui.notifications?.warn(localize("DIOHUD.Money.Insufficient"));
      return false;
    }
    const changes = {};
    for (const key of CURRENCY_KEYS) {
      if (next[key] !== current[key]) changes[`system.currency.${key}`] = next[key];
    }
    if (!Object.keys(changes).length) return true;
    uiState.moneyBusy = true;
    try {
      await actor.update(changes);
      return true;
    } finally {
      uiState.moneyBusy = false;
    }
  }
  
  async function consolidateActorCurrency(actor) {
    if (!canEditCurrency(actor) || uiState.moneyBusy) return false;
    const current = actorCurrencyWallet(actor);
    const next = consolidateCurrencyWallet(current);
    if (!next) return false;
    const changes = {};
    for (const key of CURRENCY_KEYS) {
      if (next[key] !== current[key]) changes[`system.currency.${key}`] = next[key];
    }
    if (!Object.keys(changes).length) return true;
    uiState.moneyBusy = true;
    try {
      await actor.update(changes);
      return true;
    } finally {
      uiState.moneyBusy = false;
    }
  }
  
  function currencyIconMarkup(key, { small = false } = {}) {
    const config = currencyDefinition(key);
    const label = game.i18n.localize(config.label);
    return config.icon
      ? `<img class="dio-hud-money-coin-icon${small ? " is-small" : ""}" src="${escapeHTML(config.icon)}" alt="" title="${escapeHTML(label)}">`
      : `<i class="fa-solid fa-coins dio-hud-money-coin-icon${small ? " is-small" : ""}" aria-hidden="true" title="${escapeHTML(label)}"></i>`;
  }
  
  function renderCurrencyEditor(actor) {
    const currencySource = currencySourceForActor(actor);
    if (!uiState.moneyMenu || !canEditCurrency(currencySource)) return "";
    const values = normalizedCurrencyModifiers(uiState.moneyModifiers);
    return `<aside class="dio-hud-popover dio-hud-money-editor" aria-label="${escapeHTML(localize("DIOHUD.Money.Modifiers"))}">
      <button class="dio-hud-money-reset" type="button" data-command="reset-money-modifiers" data-icon-glow="○" title="${escapeHTML(localize("DIOHUD.Money.Reset"))}" aria-label="${escapeHTML(localize("DIOHUD.Money.Reset"))}"><span aria-hidden="true">○</span></button>
      <button class="dio-hud-money-adjust is-plus" type="button" data-command="adjust-money" data-direction="1" data-icon-glow="+" title="${escapeHTML(localize("DIOHUD.Money.Add"))}" aria-label="${escapeHTML(localize("DIOHUD.Money.Add"))}">+</button>
      <button class="dio-hud-money-adjust is-minus" type="button" data-command="adjust-money" data-direction="-1" data-icon-glow="−" title="${escapeHTML(localize("DIOHUD.Money.Subtract"))}" aria-label="${escapeHTML(localize("DIOHUD.Money.Subtract"))}">−</button>
      <div class="dio-hud-money-editor-fields">
        ${CURRENCY_KEYS.map(key => `<label class="dio-hud-money-editor-field" title="${escapeHTML(game.i18n.localize(currencyDefinition(key).label))}">
          ${currencyIconMarkup(key, { small: true })}
          <input type="number" inputmode="numeric" min="0" max="999999999" step="1" name="money-${key}" data-money-modifier="${key}" value="${escapeHTML(String(values[key]))}" aria-label="${escapeHTML(game.i18n.localize(currencyDefinition(key).label))}">
        </label>`).join("")}
      </div>
    </aside>`;
  }
  
  function triggerCurrencyValueFlash(direction) {
    const className = Number(direction) < 0 ? "is-flash-subtract" : "is-flash-add";
    const serial = ++uiState.moneyFlashSerial;
    uiState.moneyFlashDirection = className;
    scheduleRender();
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const trigger = document.getElementById(ROOT_ID)?.querySelector?.(".dio-hud-money-trigger");
      if (!trigger || uiState.moneyFlashSerial !== serial) return;
      trigger.classList.remove("is-flash-add", "is-flash-subtract");
      void trigger.offsetWidth;
      trigger.classList.add(className);
      setTimeout(() => {
        if (uiState.moneyFlashSerial !== serial) return;
        uiState.moneyFlashDirection = null;
        trigger.classList.remove("is-flash-add", "is-flash-subtract");
      }, 520);
    }));
  }
  
  function renderCurrencyPanel(actor, settings, panelWidth) {
    const walletContainer = walletContainerForActor(actor);
    const currencySource = currencySourceForActor(actor);
    uiState.moneyRenderedSource = currencySource;
    const wallet = actorCurrencyWallet(currencySource);
    const editable = canEditCurrency(currencySource);
    const walletActive = Boolean(walletContainer && uiState.moneyWalletMode);
    const walletTitle = walletContainer
      ? `${localize("DIOHUD.Money.Wallet")}: ${walletContainer.name}`
      : localize("DIOHUD.Money.WalletUnassigned");
    const moneyScale = Math.max(0.01, Number(settings.moneySize) / 100);
    const moneyCenterShift = ((76 - 60) / 2) * moneyScale;
    return `<div class="dio-hud-money-position${uiState.moneyMenu ? " is-open" : ""}${walletActive ? " is-wallet" : ""}" style="--dio-panel-width:${panelWidth}px;--dio-money-x:${settings.moneyOffsetX}px;--dio-money-y:${-Number(settings.moneyOffsetY || 0)}px;--dio-money-scale:${moneyScale};--dio-money-center-shift:${moneyCenterShift}px">
      <button class="dio-hud-money-wallet${walletActive ? " is-active" : ""}" type="button" data-command="toggle-wallet-currency" title="${escapeHTML(walletTitle)}" aria-label="${escapeHTML(walletTitle)}" aria-pressed="${walletActive}"${walletContainer ? "" : ' aria-disabled="true"'}><i class="fa-solid fa-wallet" aria-hidden="true"></i></button>
      <button class="dio-hud-money-bank" type="button" data-command="consolidate-money" title="${escapeHTML(localize("DIOHUD.Money.Consolidate"))}" aria-label="${escapeHTML(localize("DIOHUD.Money.Consolidate"))}"${editable ? "" : ' aria-disabled="true"'}><i class="fa-solid fa-building-columns" aria-hidden="true"></i></button>
      <section class="dio-hud-panel dio-hud-money" data-panel="money" aria-label="${escapeHTML(localize("DIOHUD.Money.Title"))}">
        <button class="dio-hud-money-trigger${uiState.moneyFlashDirection ? ` ${uiState.moneyFlashDirection}` : ""}" type="button" data-command="toggle-money-menu" aria-expanded="${uiState.moneyMenu ? "true" : "false"}"${editable ? "" : " aria-disabled=\"true\""}>
          ${CURRENCY_KEYS.map(key => `<span class="dio-hud-money-coin" title="${escapeHTML(game.i18n.localize(currencyDefinition(key).label))}">
            ${currencyIconMarkup(key)}
            <strong>${escapeHTML(String(wallet[key]))}</strong>
          </span>`).join("")}
        </button>
      </section>
      ${renderCurrencyEditor(actor)}
    </div>`;
  }

  function actionExpansionShift(actionCount, settings = WORLD_LAYOUT_DEFAULTS) {
    const columns = Math.max(2, Math.ceil(Math.max(0, Number(actionCount) || 0) / 3));
    const extraColumns = Math.max(0, columns - 2);
    const columnStep = (Number(settings.actionCellSize) + 7) * (Number(settings.actionsSize) / 100);
    return extraColumns * columnStep;
  }
  
  function availableActionKinds(actor) {
    return ACTION_KINDS.filter(kind => executableCandidates(actor, { kind, spells: false }).length > 0);
  }
  
  function renderActions(actor, layout, settings) {
    const availableKinds = availableActionKinds(actor);
    if (!availableKinds.includes(uiState.actionKind)) uiState.actionKind = availableKinds[0] ?? "action";
    const resources = layout.resources.map(key => selectedResource(actor, key)).filter(Boolean);
    const slots = resolvedActionSlots(actor, layout, uiState.actionKind);
    const columns = Math.max(2, Math.ceil(Math.max(1, slots.length) / 3));
    const capacity = columns * 3;
    const cell = settings.actionCellSize;
    const panelWidth = (columns * cell) + ((columns - 1) * 7) + 20;
    // Dependent controls use the lower-left corner of the *minimum* Actions panel
    // as their stable reference. Extra action columns therefore grow only to the
    // right and never drag the action-kind buttons with the changing panel centre.
    const actionAnchorWidth = (2 * cell) + 7 + 20;
    const actionAnchorHeight = 33 + (3 * cell) + (2 * 7) + 18;
    const buttonScale = Math.max(0.01, Number(settings.actionButtonsSize) / Math.max(1, Number(settings.actionsSize)));
    return `
      <div class="dio-hud-positioned dio-hud-actions-position" style="${positionedStyle(settings.actionsOffsetX, settings.actionsOffsetY, settings.actionsSize, {
        "--dio-cell-size": `${cell}px`,
        "--dio-action-buttons-x": `${settings.actionButtonsOffsetX}px`,
        "--dio-action-buttons-y": `${settings.actionButtonsOffsetY}px`,
        "--dio-action-buttons-scale": buttonScale,
        "--dio-action-anchor-x": `${actionAnchorWidth / 2}px`,
        "--dio-action-anchor-y": `${actionAnchorHeight / 2}px`
      })}">
        ${renderResources(actor, layout)}
        <section class="dio-hud-panel dio-hud-actions" data-panel="actions" aria-label="${escapeHTML(actionTitle(uiState.actionKind))}" style="--dio-grid-columns:${columns};--dio-panel-width:${panelWidth}px">
          <header><strong>${escapeHTML(actionTitle(uiState.actionKind))}</strong></header>
          <div class="dio-hud-action-grid" style="--dio-grid-columns:${columns}">
            ${Array.from({ length: capacity }, (_, index) => {
              const entry = slots[index] ?? null;
              return entry
                ? renderImageButton({ entry, type: `action:${uiState.actionKind}`, index, resources })
                : renderEmptySlot(`action:${uiState.actionKind}`, index);
            }).join("")}
          </div>
        </section>
        ${renderCurrencyPanel(actor, settings, panelWidth)}
        ${renderActionPages(actor)}
      </div>`;
  }
  
  function renderActionPages(actor) {
    const kinds = availableActionKinds(actor);
    if (!kinds.length) return "";
    const letters = { action: "Д", bonus: "Б", reaction: "Р", special: "О" };
    return `<nav class="dio-hud-page-dots dio-hud-action-pages dio-hud-relative-control"
      aria-label="${escapeHTML(localize("DIOHUD.Actions"))}">
      ${kinds.map(kind => `<button class="dio-hud-page-dot ${kind === uiState.actionKind ? "is-active" : ""}" type="button" data-command="set-action-kind" data-action-kind="${kind}" aria-label="${escapeHTML(actionTitle(kind))}">${letters[kind]}</button>`).join("")}
    </nav>`;
  }
  
  function romanLevel(level) {
    return ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX"][Number(level)] ?? String(level);
  }
  
  function spellLevelColumns(levels) {
    const groups = [[0, 1, 2, 3], [4, 5, 6], [7, 8], [9]];
    const available = new Set(levels.map(Number));
    return groups.map(group => group.filter(level => available.has(level))).filter(group => group.length);
  }
  
  function renderSpellLevelButtons(levels) {
    return spellLevelColumns(levels).map((group, columnIndex) => `
          <span class="dio-hud-spell-page-column" data-column="${columnIndex + 1}">
            ${group.map(level => `<button class="dio-hud-page-dot ${level === uiState.spellLevel ? "is-active" : ""} ${level === 0 ? "is-cantrip" : ""}" type="button" data-command="set-spell-level" data-spell-level="${level}" aria-label="${escapeHTML(level === 0 ? localize("DIOHUD.Cantrips") : `${localize("DIOHUD.SpellLevel")} ${level}`)}">${romanLevel(level)}</button>`).join("")}
          </span>`).join("");
  }
  
  function spellScrollTarget(scrollTop, maxScrollTop, rowStep, direction) {
    const step = Math.max(1, Number(rowStep) || 1);
    const max = Math.max(0, Number(maxScrollTop) || 0);
    const currentRow = Math.round(Math.max(0, Number(scrollTop) || 0) / step);
    const maxRow = Math.ceil(max / step);
    const nextRow = Math.max(0, Math.min(maxRow, currentRow + Math.sign(Number(direction) || 0)));
    return Math.min(max, nextRow * step);
  }
  
  function toggledRollPanel(currentPanel, requestedPanel) {
    return currentPanel === requestedPanel ? null : requestedPanel;
  }
  
  function renderSpellSlotRows(slots) {
    return slots.map(pool => {
      const label = pool.key === "pact"
        ? [localize("DIOHUD.PactSlots"), pool.level ? romanLevel(pool.level) : ""].filter(Boolean).join(" ")
        : romanLevel(pool.level);
      return `<div class="dio-hud-spell-slot-row${pool.value === 0 ? " is-exhausted" : ""}"><span>${escapeHTML(label)}</span><b>${pool.value}/${pool.max}</b></div>`;
    }).join("");
  }

  function renderSpells(actor, settings) {
    const slots = magicResource(actor).slots ?? [];
    const slotsOpen = slots.length > 0 && uiState.spellSlotsActor === actor;
    const all = spellEntries(actor);
    const levels = [...new Set([0, ...all.map(spellLevel)])].sort((a, b) => a - b);
    if (!levels.includes(uiState.spellLevel)) uiState.spellLevel = levels[0] ?? 0;
    const visible = all.filter(entry => spellLevel(entry) === uiState.spellLevel);
    const columns = 3;
    const rows = 3;
    const capacity = columns * rows;
    const cell = settings.spellCellSize;
    const rowGap = 7;
    const gridPadding = 18;
    const scrollbarAllowance = 8;
    const rowStep = cell + rowGap;
    const viewportHeight = (rows * cell) + ((rows - 1) * rowGap) + gridPadding;
    const panelWidth = (columns * cell) + ((columns - 1) * rowGap) + gridPadding + scrollbarAllowance;
    const spellAnchorHeight = 33 + viewportHeight;
    const levelTitle = uiState.spellLevel === 0
      ? localize("DIOHUD.Cantrips")
      : localize("DIOHUD.Spells");
    const spellButtonsScale = Math.max(0.01, Number(settings.spellButtonsSize) / Math.max(1, Number(settings.spellsSize)));
    return `
      <div class="dio-hud-positioned dio-hud-spells-position" style="${positionedStyle(settings.spellsOffsetX, settings.spellsOffsetY, settings.spellsSize, {
        "--dio-panel-width": `${panelWidth}px`,
        "--dio-spell-buttons-x": `${settings.spellButtonsOffsetX}px`,
        "--dio-spell-buttons-y": `${settings.spellButtonsOffsetY}px`,
        "--dio-spell-buttons-scale": spellButtonsScale,
        "--dio-spell-anchor-x": `${panelWidth / 2}px`,
        "--dio-spell-anchor-y": `${spellAnchorHeight / 2}px`
      })}">
        <section class="dio-hud-panel dio-hud-spells" data-panel="spells" aria-label="${escapeHTML(localize("DIOHUD.Spells"))}"
          style="--dio-grid-columns:${columns};--dio-grid-rows:${rows};--dio-panel-width:${panelWidth}px;--dio-cell-size:${cell}px;--dio-spell-row-step:${rowStep}px;--dio-spell-viewport-height:${viewportHeight}px">
          <header><strong>${escapeHTML(levelTitle)}</strong>${slots.length ? `<button class="dio-hud-spell-slots-toggle" type="button" data-command="toggle-spell-slots" aria-expanded="${slotsOpen}" title="${escapeHTML(localize("DIOHUD.SpellSlots"))}" aria-label="${escapeHTML(localize("DIOHUD.SpellSlots"))}"><i class="fa-solid fa-layer-group" aria-hidden="true"></i></button>` : ""}<small class="dio-hud-current-level" aria-label="${escapeHTML(levelTitle)}">${uiState.spellLevel}</small></header>
          ${slotsOpen ? `<div class="dio-hud-spell-slot-breakdown" aria-label="${escapeHTML(localize("DIOHUD.SpellSlots"))}">${renderSpellSlotRows(slots)}</div>` : `<div class="dio-hud-spell-scroll${visible.length > capacity ? " is-scrollable" : ""}" data-spell-level="${uiState.spellLevel}">
            <div class="dio-hud-spell-grid" style="--dio-grid-columns:${columns}">
              ${visible.map((entry, index) => renderImageButton({ entry, type: "spell", index, className: entry.prepared ? "is-prepared" : "is-unprepared" })).join("")}
              ${emptySlots(Math.max(0, capacity - visible.length))}
            </div>
          </div>`}
        </section>
        <nav class="dio-hud-page-dots dio-hud-spell-pages dio-hud-relative-control" aria-label="${escapeHTML(localize("DIOHUD.SpellLevel"))}">
          ${renderSpellLevelButtons(levels)}
        </nav>
      </div>`;
  }
  
  function renderItems(actor, layout, settings) {
    const visibleCapacity = 5;
    const allowed = new Map(itemCandidates(actor).map(entry => [entry.key, entry]));
    const manualKeys = normalizeSlotKeys(layout.items);
    const manualCapacity = Math.max(visibleCapacity, manualKeys.length);
    const manualSlots = Array.from({ length: manualCapacity }, (_, index) => {
      const id = manualKeys[index];
      if (!id) return null;
      const candidate = allowed.get(id);
      if (!candidate) return null;
      const { item } = candidate;
      return { key: item.id, itemId: item.id, item, activity: null, kind: kindFromActivation(activityActivation(null, item)), name: item.name, img: item.img };
    });
  
    const containerGroups = equippedHudContainers(actor).map(container => {
      const slots = resolvedContainerItemSlots(actor, layout, container);
      return { container, slotCount: slots.length, slots };
    });
    // Preserve the exact pre-container panel geometry. Manual item slots keep
    // their original width; container groups extend only the scrollable strip.
    const panelWidth = (manualCapacity * 62) + ((manualCapacity - 1) * 6) + 14;
    const itemSlotStep = 58 + 7;
  
    const manualMarkup = `<div class="dio-hud-item-group is-base" style="--dio-item-group-slots:${manualCapacity}">
      <div class="dio-hud-item-group-backplate" aria-hidden="true"></div>
      <div class="dio-hud-item-group-slots">
        ${manualSlots.map((entry, index) => entry
          ? renderImageButton({ entry, type: "items", index })
          : renderEmptySlot("items", index)).join("")}
      </div>
    </div>`;
  
    const containerMarkup = containerGroups.map(({ container, slotCount, slots }) => {
      const slotType = `container-items:${container.id}`;
      return `<div class="dio-hud-item-group is-container" data-container-id="${escapeHTML(container.id)}" style="--dio-item-group-slots:${slotCount}">
        <div class="dio-hud-item-container-marker dio-hud-control-tooltip" data-hover-label="${escapeHTML(container.name)}" aria-label="${escapeHTML(container.name)}">
          ${container.img ? `<img src="${escapeHTML(container.img)}" alt="">` : `<i class="fa-solid fa-box-open" aria-hidden="true"></i>`}
        </div>
        <div class="dio-hud-item-group-backplate" aria-hidden="true"></div>
        <div class="dio-hud-item-group-slots">
          ${slots.map((entry, index) => entry
            ? renderImageButton({ entry, type: "items", index, slotType, dragType: slotType })
            : renderEmptySlot(slotType, index)).join("")}
        </div>
      </div>`;
    }).join("");
  
    return `
      <section class="dio-hud-positioned dio-hud-panel dio-hud-items${containerGroups.length ? " has-container-groups" : ""}" data-panel="items" aria-label="${escapeHTML(localize("DIOHUD.Items"))}"
        style="${positionedStyle(settings.itemsOffsetX, settings.itemsOffsetY, settings.itemsSize, { "--dio-panel-width": `${panelWidth}px`, "--dio-item-slot-step": `${itemSlotStep}px`, "--dio-item-quantity-indicator-scale": Math.max(0.01, Number(settings.itemQuantityIndicatorSize) / 100) })}">
        <div class="dio-hud-item-scroll">
          <div class="dio-hud-item-strip">${manualMarkup}${containerMarkup}</div>
        </div>
        <div class="dio-hud-item-scrollbar" role="scrollbar" aria-orientation="horizontal" aria-hidden="true">
          <div class="dio-hud-item-scrollbar-thumb"></div>
        </div>
      </section>`;
  }
  
  function rollPanelPresentationActor(actor = uiState.actor) {
    // Group Actors intentionally do not expose creature abilities/skills/tools.
    // In full multi-token mode the visible roll menu must therefore use the same
    // participant set that the command handlers will act upon. This mirrors the
    // existing ordinary multi-token behaviour, where the first selected actor
    // supplies the displayed rows while the action is dispatched to all targets.
    const selected = selectedUniqueActors(actor).filter(candidate => candidate && !isDnd5eGroupActor(candidate));
    return selected[0] ?? (!isDnd5eGroupActor(actor) ? actor : null);
  }
  
  function abilityRows(actor) {
    const abilities = actor.system?.abilities ?? {};
    const labels = CONFIG.DND5E?.abilities ?? {};
    return Object.entries(abilities).map(([key, data]) => {
      const labelKey = labels[key]?.label ?? labels[key] ?? key;
      const label = game.i18n.localize(labelKey);
      const numeric = (...values) => {
        for (const value of values) {
          if (typeof value === "number" && Number.isFinite(value)) return value;
          if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) return Number(value);
        }
        return 0;
      };
      const mod = numeric(data.mod, data.check?.total, data.check?.value, data.value);
      const save = numeric(data.save?.total, data.save?.value, data.save, data.savingThrow?.total, mod);
      const signed = value => `${value >= 0 ? "+" : ""}${value}`;
      return `<div class="dio-hud-roll-row">
        <span>${escapeHTML(label)}</span>
        <button type="button" data-command="roll-ability" data-ability="${escapeHTML(key)}">${signed(mod)}</button>
        <button type="button" data-command="roll-save" data-ability="${escapeHTML(key)}">${signed(save)}</button>
      </div>`;
    }).join("");
  }
  
  function skillRows(actor) {
    const skills = actor.system?.skills ?? {};
    const labels = CONFIG.DND5E?.skills ?? {};
    const abilityLabels = CONFIG.DND5E?.abilities ?? {};
    const grouped = new Map();
    for (const [key, data] of Object.entries(skills)) {
      const ability = data.ability ?? "other";
      if (!grouped.has(ability)) grouped.set(ability, []);
      const labelKey = labels[key]?.label ?? labels[key] ?? key;
      grouped.get(ability).push({ key, label: game.i18n.localize(labelKey), total: Number(data.total ?? data.mod ?? 0) });
    }
  
    const groups = [...grouped.entries()].map(([ability, entries]) => {
      const abilityKey = abilityLabels[ability]?.label ?? abilityLabels[ability] ?? ability;
      return {
        ability,
        title: game.i18n.localize(abilityKey),
        entries: entries.sort((a, b) => a.label.localeCompare(b.label, game.i18n.lang))
      };
    });
  
    // Pin Strength to the top of the left visual column. Then choose the subset
    // of the remaining ability groups that gives the two columns the closest
    // possible rendered height. A group's weight is its header plus skill rows.
    const strengthGroup = groups.find(group => group.ability === "str");
    let columns;
    if (strengthGroup && groups.length > 1) {
      const remaining = groups.filter(group => group !== strengthGroup);
      const groupWeight = group => group.entries.length + 1;
      const totalWeight = groups.reduce((sum, group) => sum + groupWeight(group), 0);
      let bestMask = 0;
      let bestDifference = Infinity;
      let bestLeftWeight = Infinity;
  
      for (let mask = 0; mask < (1 << remaining.length); mask++) {
        let leftWeight = groupWeight(strengthGroup);
        for (let index = 0; index < remaining.length; index++) {
          if (mask & (1 << index)) leftWeight += groupWeight(remaining[index]);
        }
        const difference = Math.abs(totalWeight - (leftWeight * 2));
        if (difference < bestDifference || (difference === bestDifference && leftWeight < bestLeftWeight)) {
          bestDifference = difference;
          bestLeftWeight = leftWeight;
          bestMask = mask;
        }
      }
  
      columns = [
        [strengthGroup, ...remaining.filter((_, index) => bestMask & (1 << index))],
        remaining.filter((_, index) => !(bestMask & (1 << index)))
      ];
    } else {
      // Fallback for actors without a Strength skill group: keep the existing
      // contiguous top-to-bottom split and balance by rendered row count.
      const totalWeight = groups.reduce((sum, group) => sum + group.entries.length + 1, 0);
      const target = totalWeight / 2;
      columns = [[], []];
      let currentColumn = 0;
      let currentWeight = 0;
      for (const group of groups) {
        const weight = group.entries.length + 1;
        if (currentColumn === 0 && columns[0].length && currentWeight + weight > target) currentColumn = 1;
        columns[currentColumn].push(group);
        currentWeight += weight;
      }
    }
  
    const renderGroup = group => {
      const rows = group.entries.map(entry => `<button class="dio-hud-skill-row" type="button" data-command="roll-skill" data-skill="${escapeHTML(entry.key)}"><span>${escapeHTML(entry.label)}</span><b>${entry.total >= 0 ? "+" : ""}${entry.total}</b></button>`).join("");
      return `<section class="dio-hud-skill-group"><h4>${escapeHTML(group.title)}</h4><div class="dio-hud-skill-group-grid">${rows}</div></section>`;
    };
  
    return `<div class="dio-hud-skill-grid">${columns.map(column => `<div class="dio-hud-skill-column">${column.map(renderGroup).join("")}</div>`).join("")}</div>`;
  }
  
  function traitValues(trait) {
    const value = trait?.value ?? trait ?? [];
    if (value instanceof Set) return [...value];
    if (Array.isArray(value)) return value;
    if (typeof value === "string") return value.split(/[;,]/).map(entry => entry.trim()).filter(Boolean);
    if (value && typeof value === "object") return Object.entries(value).filter(([, enabled]) => Boolean(enabled)).map(([key]) => key);
    return [];
  }
  
  function toolRows(actor) {
    const systemTools = actor.system?.tools ?? {};
    const toolLabel = key => {
      const label = globalThis.dnd5e?.documents?.Trait?.keyLabel?.(key, { trait: "tool" });
      if (label && label !== key) return label;
      const config = CONFIG.DND5E?.tools?.[key] ?? CONFIG.DND5E?.toolProficiencies?.[key];
      return game.i18n.localize(config?.label ?? config ?? key);
    };
    const tools = Object.entries(systemTools)
      .filter(([, data]) => Number(data?.value ?? data?.effectValue ?? 0) > 0)
      .map(([key, data]) => ({ key, label: toolLabel(key), total: Number(data?.total ?? 0) }));
  
    // Legacy actors are migrated by DnD5e 5.3.3, but retaining this read fallback
    // prevents an empty panel before the migrated document has been saved.
    if (!tools.length) {
      const legacy = actor.system?.traits?.toolProf ?? actor.system?.traits?.toolProficiencies ?? {};
      for (const key of traitValues(legacy)) tools.push({ key, label: toolLabel(key), total: null });
      const custom = String(legacy?.custom ?? "").split(/[;,]/).map(entry => entry.trim()).filter(Boolean);
      for (const label of custom) tools.push({ key: label, label, total: null });
    }
    tools.sort((a, b) => a.label.localeCompare(b.label, game.i18n.lang));
    if (!tools.length) return `<div class="dio-hud-empty">${escapeHTML(localize("DIOHUD.NoToolProficiencies"))}</div>`;
    return `<div class="dio-hud-tool-grid">${tools.map(tool => `<button class="dio-hud-tool-proficiency" type="button" data-command="roll-tool" data-tool="${escapeHTML(tool.key)}"><i class="fa-solid fa-hammer"></i><span>${escapeHTML(tool.label)}</span>${Number.isFinite(tool.total) ? `<b>${tool.total >= 0 ? "+" : ""}${tool.total}</b>` : ""}</button>`).join("")}</div>`;
  }
  
  function renderRollPanel(actor) {
    if (!uiState.rollPanel) return "";
    const presentationActor = rollPanelPresentationActor(actor);
    if (!presentationActor) return "";
    const titleKeys = { abilities: "DIOHUD.Roll.Abilities", skills: "DIOHUD.Roll.SkillsTools" };
    let content = "";
    if (uiState.rollPanel === "abilities") content = `<div class="dio-hud-ability-grid"><div class="dio-hud-roll-columns"><span></span><small>${escapeHTML(localize("DIOHUD.Roll.Check"))}</small><small>${escapeHTML(localize("DIOHUD.Roll.Save"))}</small></div>${abilityRows(presentationActor)}</div>`;
    if (uiState.rollPanel === "skills") content = `<div class="dio-hud-skills-tools">${skillRows(presentationActor)}<section class="dio-hud-tools-section"><h4>${escapeHTML(localize("DIOHUD.Roll.Tools"))}</h4>${toolRows(presentationActor)}</section></div>`;
    if (!content) return "";
    return `<aside class="dio-hud-popover dio-hud-roll-popover is-${escapeHTML(uiState.rollPanel)}" data-roll-panel="${escapeHTML(uiState.rollPanel)}"><header><strong>${escapeHTML(localize(titleKeys[uiState.rollPanel]))}</strong><button type="button" data-command="close-popovers"><i class="fa-solid fa-xmark"></i></button></header><div class="dio-hud-roll-content">${content}</div></aside>`;
  }
  
  function chooserCandidates(actor, layout = actorLayout(actor)) {
    if (!uiState.chooser) return [];
    if (uiState.chooser.type === "actions") {
      const resourceItems = selectedResourceItemIds(layout);
      return executableCandidates(actor, { kind: uiState.chooser.kind ?? uiState.actionKind, spells: false })
        .filter(entry => !resourceItems.has(entry.itemId));
    }
    if (uiState.chooser.type === "items") return itemCandidates(actor);
    if (uiState.chooser.type === "container-items") return containerItemCandidates(actor, uiState.chooser.containerId);
    if (uiState.chooser.type === "resources") return resourceCandidates(actor);
    if (uiState.chooser.type === "hand") return handCandidates(actor, uiState.chooser.hand);
    return [];
  }
  
  function chosenKeys(actor, layout) {
    if (!uiState.chooser) return [];
    if (uiState.chooser.type === "actions") return resolvedActionSlots(actor, layout, uiState.chooser.kind ?? uiState.actionKind).filter(Boolean).map(entry => entry.key);
    if (uiState.chooser.type === "items") return (layout.items ?? []).filter(Boolean);
    if (uiState.chooser.type === "container-items") return (layout.containerItems?.[uiState.chooser.containerId] ?? []).filter(Boolean);
    if (uiState.chooser.type === "resources") return layout.resources;
    if (uiState.chooser.type === "hand") return [layout.hands[uiState.chooser.hand]].filter(Boolean);
    return [];
  }
  
  function chooserAnchorFromElement(element, root = document.getElementById(ROOT_ID)) {
    const layout = root?.querySelector?.(".dio-hud-layout");
    if (!element || !layout) return null;
    const layoutRect = layout.getBoundingClientRect();
    const elementRect = element.getBoundingClientRect();
    const scaleX = layout.offsetWidth > 0 ? layoutRect.width / layout.offsetWidth : 1;
    const scaleY = layout.offsetHeight > 0 ? layoutRect.height / layout.offsetHeight : scaleX;
    if (![layoutRect.left, layoutRect.top, elementRect.right, elementRect.top, scaleX, scaleY].every(Number.isFinite) || scaleX <= 0 || scaleY <= 0) return null;
    return {
      x: (elementRect.right - layoutRect.left) / scaleX,
      y: (elementRect.top - layoutRect.top) / scaleY
    };
  }
  
  function setChooserAnchorFromElement(element, root = document.getElementById(ROOT_ID)) {
    uiState.chooserAnchor = chooserAnchorFromElement(element, root);
  }
  
  function equipmentMenuAnchorFromElement(element, root = document.getElementById(ROOT_ID)) {
    const layout = root?.querySelector?.(".dio-hud-layout");
    if (!element || !layout) return null;
    const layoutRect = layout.getBoundingClientRect();
    const elementRect = element.getBoundingClientRect();
    const scaleX = layout.offsetWidth > 0 ? layoutRect.width / layout.offsetWidth : 1;
    const scaleY = layout.offsetHeight > 0 ? layoutRect.height / layout.offsetHeight : scaleX;
    if (![layoutRect.left, layoutRect.top, elementRect.right, elementRect.top, scaleX, scaleY].every(Number.isFinite) || scaleX <= 0 || scaleY <= 0) return null;
    return {
      x: (elementRect.right - layoutRect.left) / scaleX,
      y: (elementRect.top - layoutRect.top) / scaleY
    };
  }
  
  function setEquipmentMenuAnchorFromElement(element, root = document.getElementById(ROOT_ID)) {
    uiState.equipmentMenuAnchor = equipmentMenuAnchorFromElement(element, root);
  }
  
  function renderEquipmentMenu(actor) {
    if (!uiState.equipmentMenu) return "";
    const items = equipmentCandidates(actor);
    const anchor = uiState.equipmentMenuAnchor;
    const anchorStyle = anchor && Number.isFinite(anchor.x) && Number.isFinite(anchor.y)
      ? `--dio-equipment-menu-x:${formatSvgNumber(anchor.x)}px;--dio-equipment-menu-y:${formatSvgNumber(anchor.y)}px;`
      : "";
    return `<aside class="dio-hud-equipment-menu${anchorStyle ? " is-anchored" : ""}"${anchorStyle ? ` style="${anchorStyle}"` : ""} role="menu" aria-label="${escapeHTML(localize("DIOHUD.Equipment"))}">
      <header><strong>${escapeHTML(localize("DIOHUD.Equipment"))}</strong></header>
      <div class="dio-hud-equipment-list">
        ${items.map(item => {
          const equipped = Boolean(item.system?.equipped);
          const canAttune = equipmentItemCanAttune(item);
          const attuned = Boolean(item.system?.attuned);
          const canEdit = Boolean(item.isOwner);
          const usable = equipmentItemUsable(item);
          const nameMarkup = usable
            ? `<button type="button" class="dio-hud-equipment-name is-usable" data-command="use-equipment-item" data-item-id="${escapeHTML(item.id)}" title="${escapeHTML(item.name)}">${escapeHTML(item.name)}</button>`
            : `<span class="dio-hud-equipment-name" title="${escapeHTML(item.name)}">${escapeHTML(item.name)}</span>`;
          return `<div class="dio-hud-equipment-row" data-equipment-item-id="${escapeHTML(item.id)}">
            <span class="dio-hud-equipment-icon" aria-hidden="true">${item.img ? `<img src="${escapeHTML(item.img)}" alt="">` : `<i class="fa-solid fa-shirt"></i>`}</span>
            ${nameMarkup}
            <span class="dio-hud-equipment-actions">
              ${canAttune ? `<button type="button" data-command="toggle-equipment-attuned" data-item-id="${escapeHTML(item.id)}" class="dio-hud-equipment-action is-attune${attuned ? " is-active" : ""}" ${canEdit ? "" : "disabled"} aria-pressed="${attuned}" aria-label="${escapeHTML(localize(attuned ? "DIOHUD.EquipmentMenu.Unattune" : "DIOHUD.EquipmentMenu.Attune"))}" title="${escapeHTML(localize(attuned ? "DIOHUD.EquipmentMenu.Unattune" : "DIOHUD.EquipmentMenu.Attune"))}"><i class="fa-solid fa-sun"></i></button>` : ""}
              <button type="button" data-command="toggle-equipment-equipped" data-item-id="${escapeHTML(item.id)}" class="dio-hud-equipment-action is-equip${equipped ? " is-active" : ""}" ${canEdit ? "" : "disabled"} aria-pressed="${equipped}" aria-label="${escapeHTML(localize(equipped ? "DIOHUD.EquipmentMenu.Unequip" : "DIOHUD.EquipmentMenu.Equip"))}" title="${escapeHTML(localize(equipped ? "DIOHUD.EquipmentMenu.Unequip" : "DIOHUD.EquipmentMenu.Equip"))}"><i class="fa-solid fa-shield-halved"></i></button>
            </span>
          </div>`;
        }).join("") || `<div class="dio-hud-empty">${escapeHTML(localize("DIOHUD.EquipmentMenu.Empty"))}</div>`}
      </div>
    </aside>`;
  }
  
  function renderChooser(actor, layout) {
    if (!uiState.chooser) return "";
    const candidates = chooserCandidates(actor, layout);
    const chosen = new Set(chosenKeys(actor, layout));
    const actionChooserKind = uiState.chooser.kind ?? uiState.actionKind;
    const containerChooser = uiState.chooser.type === "container-items" ? actorItemById(actor, uiState.chooser.containerId) : null;
    const titles = {
      actions: actionTitle(actionChooserKind),
      items: localize("DIOHUD.Items"),
      "container-items": containerChooser?.name ? `${localize("DIOHUD.Items")} · ${containerChooser.name}` : localize("DIOHUD.Items"),
      resources: localize("DIOHUD.Resources"),
      hand: uiState.chooser.hand === "main" ? localize("DIOHUD.MainHand") : localize("DIOHUD.OffHand")
    };
    const anchorPoint = uiState.chooserAnchor;
    const anchorStyle = anchorPoint && Number.isFinite(anchorPoint.x) && Number.isFinite(anchorPoint.y)
      ? `--dio-chooser-x:${formatSvgNumber(anchorPoint.x)}px;--dio-chooser-y:${formatSvgNumber(anchorPoint.y)}px;`
      : "";
    return `
      <aside class="dio-hud-popover dio-hud-chooser is-${escapeHTML(uiState.chooser.type)}${anchorStyle ? " is-anchored" : ""}"${anchorStyle ? ` style="${anchorStyle}"` : ""}>
        <header><strong>${escapeHTML(titles[uiState.chooser.type])}</strong><button type="button" data-command="close-popovers"><i class="fa-solid fa-xmark"></i></button></header>
        <div class="dio-hud-candidate-list">
          ${candidates.map(candidate => {
            const previewItemId = candidate.itemId ?? candidate.item?.id ?? candidate.key;
            const previewKind = uiState.chooser.type === "actions" ? actionChooserKind : "";
            return `
            <button type="button" data-command="toggle-candidate" data-candidate-key="${escapeHTML(candidate.key)}"
              data-preview-key="${escapeHTML(itemKey(previewItemId, candidate.activityId))}"
              data-preview-action-kind="${escapeHTML(previewKind)}"
              class="${chosen.has(candidate.key) ? "is-selected" : ""}">
              <span class="dio-hud-candidate-icon" aria-hidden="true">
                ${candidate.img ? `<img src="${escapeHTML(candidate.img)}" alt="">` : `<i class="fa-solid fa-gem"></i>`}
              </span>
              <span class="dio-hud-candidate-name">${escapeHTML(candidate.name)}</span>
              <i class="fa-solid ${chosen.has(candidate.key) ? "fa-check" : "fa-plus"}"></i>
            </button>`;
          }).join("") || `<div class="dio-hud-empty">${escapeHTML(localize("DIOHUD.NoCandidates"))}</div>`}
        </div>
      </aside>`;
  }
  
  function syncItemScrollbar(root = document.getElementById(ROOT_ID)) {
    const panel = root?.querySelector?.(".dio-hud-items");
    const viewport = root?.querySelector?.(".dio-hud-item-scroll");
    const scrollbar = root?.querySelector?.(".dio-hud-item-scrollbar");
    const thumb = scrollbar?.querySelector?.(".dio-hud-item-scrollbar-thumb");
    if (!panel || !viewport || !scrollbar || !thumb) return false;
  
    const maxScrollLeft = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
    const needed = maxScrollLeft > 1;
    const hasLeftFade = needed && (viewport.scrollLeft > 0.5);
    const hasRightFade = needed && ((maxScrollLeft - viewport.scrollLeft) > 0.5);
    panel.classList.toggle("has-scroll-left", hasLeftFade);
    panel.classList.toggle("has-scroll-right", hasRightFade);
    scrollbar.classList.toggle("is-needed", needed);
    scrollbar.setAttribute("aria-hidden", needed ? "false" : "true");
    if (!needed) {
      viewport.scrollLeft = 0;
      uiState.itemScrollLeft = 0;
      thumb.style.width = "100%";
      thumb.style.transform = "translateX(0px)";
      return false;
    }
  
    const trackWidth = Math.max(1, scrollbar.clientWidth);
    const ratio = Math.min(1, viewport.clientWidth / Math.max(1, viewport.scrollWidth));
    const thumbWidth = Math.max(22, Math.min(trackWidth, trackWidth * ratio));
    const travel = Math.max(0, trackWidth - thumbWidth);
    const offset = maxScrollLeft > 0 ? (viewport.scrollLeft / maxScrollLeft) * travel : 0;
    thumb.style.width = `${thumbWidth}px`;
    thumb.style.transform = `translateX(${offset}px)`;
    return true;
  }
  
  function statusEditorMatchesContext(editor) {
    return Boolean(editor && editor.actor === uiState.actor && editor.token === uiState.token &&
      editor.focus === uiState.multiFocusTokenId);
  }

  function currentStatusMenuContext(root) {
    const context = statusMenuContexts.get(root);
    return uiState.statusMenu && context && context.actor === uiState.actor && context.token === uiState.token &&
      context.focus === uiState.multiFocusTokenId && context.anchor === uiState.statusMenuAnchor ? context : null;
  }

  function captureStatusMenuInteraction(root) {
    const context = root && currentStatusMenuContext(root);
    if (!context) return null;
    const grid = root.querySelector(".dio-hud-status-grid");
    const active = root.ownerDocument.activeElement;
    const editor = uiState.statusDurationEditor;
    const field = editor && editor === context.editor && !editor.pending && context.form?.contains(active) &&
      ["duration-value", "duration-unit"].includes(active.name) ? active.name : null;
    return { scrollTop: grid?.scrollTop ?? 0, field, editor };
  }

  function restoreStatusMenuInteraction(root, snapshot) {
    const menu = root.querySelector(".dio-hud-status-menu");
    if (!uiState.statusMenu || !menu) {
      statusMenuContexts.delete(root);
      return;
    }
    const form = menu.querySelector("[data-status-duration-form]");
    const editor = uiState.statusDurationEditor;
    statusMenuContexts.set(root, { actor: uiState.actor, token: uiState.token, focus: uiState.multiFocusTokenId,
      anchor: uiState.statusMenuAnchor, editor, form });
    if (!snapshot) return;
    const grid = menu.querySelector(".dio-hud-status-grid");
    if (grid) grid.scrollTop = snapshot.scrollTop;
    if (snapshot.field && editor && snapshot.editor === editor && !editor.pending) {
      form?.querySelector(`[name="${snapshot.field}"]`)?.focus({ preventScroll: true });
    }
  }

  function currentStatusDurationForm(root, form) {
    const context = currentStatusMenuContext(root);
    const editor = uiState.statusDurationEditor;
    return form?.isConnected && context?.form === form && context.editor === editor &&
      statusEditorMatchesContext(editor) && String(editor.statusId) === String(form.dataset.statusId) ? editor : null;
  }

  async function submitStatusDuration(event) {
    const form = event.target.closest?.("[data-status-duration-form]");
    if (!form) return;
    event.preventDefault();
    event.stopPropagation();
    const root = event.currentTarget;
    const editor = currentStatusDurationForm(root, form);
    if (!editor || editor.pending || !hudEffectPermission("apply") || !hudEffectPermission("duration")) return;
    const valueInput = form.querySelector('[name="duration-value"]');
    const unitInput = form.querySelector('[name="duration-unit"]');
    const amount = Number(valueInput?.value);
    const unit = normalizedEffectTimerUnit(unitInput?.value);
    if (!Number.isFinite(amount) || amount <= 0 || (valueInput?.validity && !valueInput.validity.valid)) {
      valueInput?.focus?.();
      return;
    }
    uiState.statusDurationValue = String(amount);
    uiState.statusDurationUnit = unit;
    editor.pending = true;
    for (const control of form.querySelectorAll('input, select, button[type="submit"]')) control.disabled = true;
    try {
      const applied = await setSelectedStatusWithDuration(editor.actor, editor.statusId, amount, unit);
      // A late completion belongs to this editor only, even when the new
      // editor happens to have the same status id or Actor.
      if (applied && uiState.statusDurationEditor === editor && statusEditorMatchesContext(editor)) {
        uiState.statusDurationEditor = null;
      }
    } catch (error) {
      console.error(`${MODULE_ID} | Failed to apply timed status`, editor.statusId, error);
      ui.notifications?.error(localize("DIOHUD.Error"));
    } finally {
      editor.pending = false;
      scheduleRender();
    }
  }

  function updateStatusDurationDraft(event) {
    const form = event.target.closest?.("[data-status-duration-form]");
    if (!form) return;
    const editor = currentStatusDurationForm(event.currentTarget, form);
    if (!editor || editor.pending) return;
    if (event.target.matches?.('[name="duration-value"]')) uiState.statusDurationValue = event.target.value;
    if (event.target.matches?.('[name="duration-unit"]')) uiState.statusDurationUnit = normalizedEffectTimerUnit(event.target.value);
  }

  function renderHUD() {
    uiState.renderQueued = false;
    removeEntryPreview(true);
    hideHandTooltip();
    hideControlTooltip();
    // A render queued before a scene teardown must not erase a retained Actor-backed context.
    if (uiState.hudCanvasChanging) return;
    const actor = resolveCurrentActor();
    if (!actor) {
      // A render between pointer-down and native control must not cancel the gesture.
      removeHUD({manual: false});
      return;
    }
    uiState.actor = actor;
    uiState.lastActor = actor;
    deps.cancelInspirationPick?.(actor);
    ensureActorHandEquipmentBootstrap(actor);
    const layout = actorLayout(actor);
    const settings = layoutSettings();
    const multiTokens = activeHudGroupEntries();
    const groupTokenMode = Boolean(groupTokenModeSource(multiTokens));
    const hasMultiContext = groupTokenMode || multiTokens.length > 1;
    if (!hasMultiContext) uiState.multiFocusTokenId = null;
    const focusedMultiToken = activeMultiFocusToken(multiTokens);
    if (hasMultiContext && uiState.multiFocusTokenId && !focusedMultiToken) uiState.multiFocusTokenId = null;
    const activeFocusedToken = activeMultiFocusToken(multiTokens);
    const groupSoloMode = hasMultiContext && Boolean(activeFocusedToken?.actor) && !activeFocusedToken?._dioGroupSource;
    const fullMultiMode = hasMultiContext && !groupSoloMode;
    if (groupSoloMode && activeFocusedToken?.actor) {
      uiState.token = activeFocusedToken._dioGroupMember
        ? (activeFocusedToken._dioGroupSourceToken ?? hudGroupEntryToken(activeFocusedToken))
        : hudGroupEntryToken(activeFocusedToken);
      uiState.actor = activeFocusedToken.actor;
    }
    if (uiState.spellSlotsActor !== uiState.actor || fullMultiMode || !(magicResource(uiState.actor).slots?.length)) uiState.spellSlotsActor = null;
    if (fullMultiMode) {
      uiState.chooser = null;
      uiState.movementMenu = false;
      uiState.equipmentMenu = false;
      uiState.equipmentMenuAnchor = null;
      uiState.moneyMenu = false;
    } else {
      uiState.multiCommandOpen = false;
  
      const availableKinds = availableActionKinds(actor);
      if (!availableKinds.includes(uiState.actionKind)) uiState.actionKind = availableKinds[0] ?? "action";
      // Action panels are left-anchored and grow to the right. Every column beyond
      // the base 2-column layout pushes the spell and item stack by exactly one
      // rendered action-column step, regardless of the selected preset offsets.
      const actionExpansion = actionExpansionShift(resolvedActionSlots(actor, layout, uiState.actionKind).length, settings);
      settings.spellsOffsetX += actionExpansion;
      settings.itemsOffsetX += actionExpansion;
    }
    const uiScale = coreUIScale();
    const existing = document.getElementById(ROOT_ID);
    if (uiState.statusDurationEditor && !statusEditorMatchesContext(uiState.statusDurationEditor)) uiState.statusDurationEditor = null;
    const statusInteraction = captureStatusMenuInteraction(existing);
    if (uiState.equipmentMenu && existing) {
      const equipmentList = existing.querySelector?.(".dio-hud-equipment-list");
      if (equipmentList && Number.isFinite(equipmentList.scrollTop)) uiState.equipmentMenuScrollTop = equipmentList.scrollTop;
    }
    if (existing) {
      const itemScroll = existing.querySelector?.(".dio-hud-item-scroll");
      if (itemScroll && Number.isFinite(itemScroll.scrollLeft)) uiState.itemScrollLeft = itemScroll.scrollLeft;
    }
    const root = existing ?? document.createElement("div");
    root.id = ROOT_ID;
    root.dataset.theme = currentTheme();
    viewportAnchor.update(root, settings.generalOffsetX * uiScale, settings.generalOffsetY * uiScale);
    root.style.setProperty("--dio-hud-scale", String((settings.generalSize / 100) * uiScale));
    root.style.setProperty("--dio-canvas-width", `${CANVAS.width}px`);
    root.style.setProperty("--dio-canvas-height", `${CANVAS.height}px`);
    root.style.setProperty("--dio-effect-segment-fill", colorWithOpacity("#6D4B27", settings.effectBackplateOpacity, "#6D4B27"));
    root.style.setProperty("--dio-portrait-backing-fill", colorWithOpacity(settings.portraitBackingColor, settings.portraitBackingOpacity, WORLD_LAYOUT_DEFAULTS.portraitBackingColor));
    root.style.setProperty("--dio-portrait-facet-width", `${settings.portraitFacetWidth}px`);
    root.style.setProperty("--dio-hand-icon-color", settings.handIconColor);
    root.style.setProperty("--dio-status-button-color", settings.statusButtonColor);
    root.style.setProperty("--dio-initiative-button-color", settings.initiativeButtonColor);
    root.style.setProperty("--dio-rolls-button-color", settings.rollsButtonColor);
    root.style.setProperty("--dio-shield-color", settings.shieldColor);
    root.style.setProperty("--dio-ac-color", settings.acColor);
    root.innerHTML = `
      <div class="dio-hud-layout${fullMultiMode ? " is-multi-token" : ""}${uiState.sidePanelsVisible === false ? " is-side-panels-hidden" : ""}">
        ${renderPortrait(actor, uiState.token, layout, settings, multiTokens, { groupSoloMode, groupTokenMode })}
        ${fullMultiMode ? "" : renderActions(actor, layout, settings)}
        ${fullMultiMode ? "" : renderSpells(actor, settings)}
        ${fullMultiMode ? "" : renderItems(actor, layout, settings)}
        ${renderRollPanel(actor)}
        ${fullMultiMode ? "" : renderChooser(actor, layout)}
        ${fullMultiMode ? "" : renderEquipmentMenu(actor)}
      </div>`;
    const resourceInputs = root.querySelectorAll?.(".dio-hud-resource-value-input[data-resource-value-edit]") ?? [];
    if (resourceInputs.length) {
      const resourceActor = uiState.actor;
      const resourceTarget = selectedTokenTargets(resourceActor).find(target => target.actor === resourceActor);
      for (const input of resourceInputs) {
        if (resourceTarget) resourceInputContexts.set(input, {
          target: resourceTarget,
          document: input.dataset.resourceValueEdit === "sp" ? magicResource(resourceActor).document : resourceActor
        });
      }
    }
    if (!existing) {
      document.body.append(root);
      activateRootListeners(root);
    }
    if (uiState.equipmentMenu) {
      const equipmentList = root.querySelector?.(".dio-hud-equipment-list");
      if (equipmentList) equipmentList.scrollTop = Math.max(0, Number(uiState.equipmentMenuScrollTop) || 0);
    }
    const itemScroll = root.querySelector?.(".dio-hud-item-scroll");
    if (itemScroll) {
      const maxScrollLeft = Math.max(0, itemScroll.scrollWidth - itemScroll.clientWidth);
      itemScroll.scrollLeft = Math.min(maxScrollLeft, Math.max(0, Number(uiState.itemScrollLeft) || 0));
      syncItemScrollbar(root);
    }
  
    // Position geometry-dependent elements synchronously while the freshly
    // rendered roll popover is still visibility:hidden. This prevents a paint at
    // the fallback CSS coordinates. Re-measure once on the next frame as well in
    // case font/layout metrics settle after the synchronous pass.
    syncMovementGeometry(root);
    syncEffectGeometry(root);
    syncRollPopoverGeometry(root);
    syncStatusMenuGeometry(root);
    restoreStatusMenuInteraction(root, statusInteraction);
    fitIdentityName(root);
    requestAnimationFrame(() => {
      syncMovementGeometry(root);
      syncEffectGeometry(root);
      syncRollPopoverGeometry(root);
      syncStatusMenuGeometry(root);
      fitIdentityName(root);
      syncItemScrollbar(root);
      applyInterfaceCollision();
    });
  }
  
  function currentTheme() {
    const body = document.body;
    const html = document.documentElement;
    if (body.classList.contains("theme-light") || html.classList.contains("theme-light")) return "light";
    if (body.classList.contains("theme-dark") || html.classList.contains("theme-dark")) return "dark";
    try {
      const value = game.settings.get("core", "uiConfig")?.colorScheme ?? game.settings.get("core", "uiTheme");
      if (String(value).toLowerCase().includes("light")) return "light";
    } catch (_error) {}
    return "dark";
  }
  
  function tokenIdentity(token) {
    return String(token?.id ?? token?.document?.id ?? "");
  }

  function startupControlledTokenSuppressed(token) {
    if (!uiState.startupIgnoreControlledTokens) return false;
    const id = tokenIdentity(token);
    return Boolean(id && uiState.startupIgnoredControlledTokenIds?.has?.(id));
  }

  function captureStartupControlledTokens() {
    if (!uiState.startupIgnoreControlledTokens) return;
    uiState.startupIgnoredControlledTokenIds ??= new Set();
    for (const token of canvas?.tokens?.controlled ?? []) {
      const id = tokenIdentity(token);
      if (id) uiState.startupIgnoredControlledTokenIds.add(id);
    }
  }

  function clearCanvasSelectionIntent() {
    if (uiState.canvasSelectionIntentTimer !== null) clearTimeout(uiState.canvasSelectionIntentTimer);
    uiState.canvasSelectionIntentTimer = null;
    uiState.canvasSelectionIntent = false;
  }

  function onStartupTokenControl(token, controlledState, explicit = false) {
    if (uiState.hudCanvasChanging) return false;
    if (uiState.portraitSceneSelectionMutating) return true;
    if (!uiState.startupIgnoreControlledTokens) return true;
    const id = tokenIdentity(token);
    if (!id) return false;
    if ((explicit || uiState.canvasSelectionIntent) && controlledState) {
      uiState.startupIgnoreControlledTokens = false;
      uiState.startupIgnoredControlledTokenIds.clear();
      uiState.autoHudTokenId = null;
      uiState.autoHudCombatContext = null;
      return true;
    }
    // An explicitly released auto-opened Token obeys the same deselection setting.
    if ((explicit || uiState.canvasSelectionIntent) && !controlledState && uiState.autoHudTokenId === id &&
        !game.settings.get(MODULE_ID, "keepLast")) {
      uiState.autoHudTokenId = null;
      uiState.autoHudCombatContext = null;
      uiState.actor = null;
      uiState.lastActor = null;
      uiState.token = null;
      scheduleRender();
    }
    // Restored control and programmatic selection alone cannot open a closed HUD.
    if (controlledState) uiState.startupIgnoredControlledTokenIds.add(id);
    else uiState.startupIgnoredControlledTokenIds.delete(id);
    return false;
  }

  function onStartupPointerDown(event, allowReselect = false) {
    clearCanvasSelectionIntent();
    if (uiState.hudCanvasChanging || Number(event?.button ?? 0) !== 0 || event?.isTrusted === false) return false;
    const canvasElement = canvas?.app?.canvas ?? canvas?.app?.view ?? null;
    const isCanvasTarget = event?.target?.id === "board" || Boolean(canvasElement && event?.target === canvasElement);
    if (!isCanvasTarget) return false;
    // The pointer alone is not selection. Wait for the native controlToken event.
    const hovered = allowReselect && !event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey
      ? canvas?.tokens?.hover : null;
    uiState.canvasSelectionIntent = {
      reselectId: hovered?.controlled ? tokenIdentity(hovered) : null,
      x: event.clientX, y: event.clientY
    };
    return true;
  }

  function onCanvasPointerUp(event, reselect) {
    const intent = uiState.canvasSelectionIntent;
    if (!intent) return;
    if (uiState.canvasSelectionIntentTimer !== null) clearTimeout(uiState.canvasSelectionIntentTimer);
    // Allow Core's pointer-up/box-selection handling in this same event.
    // Core need not emit controlToken when a selected Token is clicked again.
    uiState.canvasSelectionIntentTimer = setTimeout(() => {
      if (uiState.canvasSelectionIntent !== intent) return;
      try {
        if (uiState.startupIgnoreControlledTokens && intent.reselectId && event?.isTrusted !== false &&
            event && Number(event.button ?? 0) === 0 &&
            Math.hypot(event.clientX - intent.x, event.clientY - intent.y) <= 4) {
          const token = canvas?.tokens?.hover;
          if (token?.controlled && tokenIdentity(token) === intent.reselectId &&
              (game.user?.isGM || token.isOwner) && canvas.tokens.controlled.includes(token)) reselect?.(token);
        }
      } finally { clearCanvasSelectionIntent(); }
    }, 0);
  }

  function guardRestoredControl() {
    uiState.startupIgnoreControlledTokens = true;
    uiState.startupIgnoredControlledTokenIds.clear();
    captureStartupControlledTokens();
  }

  function autoOpenCandidate(combat = null) {
    if (!canvas?.ready || uiState.hudCanvasChanging) return null;
    const sceneId = canvas.scene?.id;
    const combatants = combat ? collectionContents(combat.combatants) : null;
    const tokens = collectionContents(canvas.tokens?.placeables).filter(token => {
      const actor = token?.actor;
      if (actor?.type !== "character") return false;
      if (!game.user?.isGM && (!token.isOwner || !actor.isOwner || token.document?.hidden || token.visible === false ||
          (typeof token.can === "function" && !token.can(game.user, "control")))) return false;
      if (!combatants) return true;
      return combatants.some(c => {
        if (c.token?.uuid && token.document?.uuid) return c.token.uuid === token.document.uuid;
        const id = c.token?.id ?? c.tokenId;
        const scene = c.token?.parent?.id ?? c.sceneId ?? combat.scene?.id;
        return Boolean(scene && scene === sceneId && id === tokenIdentity(token));
      });
    });
    const contexts = tokens.map(token => ({ actor: token.actor, token }));
    // For combat-start only, consider actual participants beyond the viewed
    // Scene. Actor-only participants cannot borrow a visually nearby Token.
    for (const combatant of combatants ?? []) {
      const id = combatant.tokenId;
      const scene = combatant.sceneId ?? combatant.token?.parent?.id ?? combat?.scene?.id;
      if (id && scene === sceneId) continue;
      const target = hudCombatTarget(combat, combatant);
      if (target?.actor?.type === "character") contexts.push(target);
    }
    const main = game.user?.character;
    // A synthetic Token can belong to the assigned base Actor, but commands
    // must continue to use the actual Token's Actor document.
    const assigned = main ? contexts.filter(t => t.actor === main || (main.uuid && t.actor.uuid === main.uuid) ||
      (main.id && (t.token?.document?.actorId ?? t.tokenDocument?.actorId) === main.id)) : [];
    const candidates = assigned.length ? assigned : contexts;
    if (candidates.length === 1) return candidates[0];
    // Multiple representations of one assigned Actor: use its sole selected token.
    // Different eligible Actors without a designated character are ambiguous.
    if (assigned.length > 1) {
      const selected = assigned.filter(t => t.token?.controlled);
      if (selected.length === 1) return selected[0];
    }
    return null;
  }

  function tryAutoOpen(kind, combat = null) {
    const key = game.user?.isGM
      ? (kind === "scene" ? "autoGMScene" : "autoGMCombat")
      : (kind === "scene" ? "autoPlayer" : "autoPlayerCombat");
    if (!game.settings.get(MODULE_ID, key) || uiState.actor || uiState.manualActorId || uiState.manualGroupActorIds.length) return null;
    const candidate = autoOpenCandidate(combat);
    if (!candidate) return null;
    guardRestoredControl();
    const { actor, token } = candidate;
    uiState.autoHudTokenId = token ? tokenIdentity(token) : null;
    uiState.autoHudCombatContext = candidate.combatant ? candidate : null;
    uiState.actor = actor;
    uiState.lastActor = actor;
    uiState.token = token;
    return actor;
  }

  function onCanvasReady() {
    const redrawn = uiState.hudCanvasChanging;
    uiState.hudCanvasChanging = false;
    const sceneId = canvas?.scene?.id;
    if (!sceneId) return null;
    if (!uiState.hudReady) {
      guardRestoredControl();
      return null;
    }
    if (uiState.hudSceneId === sceneId) {
      // A redraw of the same scene is not a new auto-opening event.
      if (redrawn) {
        guardRestoredControl();
        if (uiState.actor && !uiState.manualActorId && !uiState.manualGroupActorIds.length && !uiState.autoHudTokenId) {
          for (const id of uiState.stickyCanvasGroupIds) uiState.startupIgnoredControlledTokenIds.delete(id);
        }
      }
      return null;
    }
    uiState.hudSceneId = sceneId;
    uiState.autoHudTokenId = null;
    uiState.autoHudCombatContext = null;
    uiState.stickyCanvasGroupIds = [];
    clearPortraitSceneSelectionContext();
    if (!uiState.manualActorId && !uiState.manualGroupActorIds.length) {
      uiState.actor = null;
      uiState.lastActor = null;
      uiState.multiFocusTokenId = null;
    }
    guardRestoredControl();
    return tryAutoOpen("scene");
  }

  function onCanvasTearDown() {
    // Preserve explicit Actor-backed composition across scenes. Token ids are
    // kept only until canvasReady decides whether this was a redraw or a new scene.
    const group = groupTokenModeSource(activeHudGroupEntries());
    if (group?.actor && !uiState.manualActorId) uiState.manualActorId = group.actor.id;
    uiState.hudCanvasChanging = true;
    clearCanvasSelectionIntent();
    cancelPortraitSingleClick();
    uiState.token = null;
    guardRestoredControl();
  }

  function rememberCombat(combat) {
    if (combat?.id) combatRounds.set(combat.id, Number(combat.round ?? 0));
  }

  function forgetCombat(combat) {
    if (combat?.id) combatRounds.delete(combat.id);
  }

  function onCombatUpdated(combat, changes = {}) {
    if (!combat?.id || !Object.hasOwn(changes, "round")) return null;
    const previous = combatRounds.get(combat.id) ?? combat.previous?.round;
    const round = Number(combat.round ?? changes.round);
    rememberCombat(combat);
    // updateCombat is delivered to players too; combatStart runs only on initiator.
    if (!uiState.hudReady || previous == null || Number(previous) > 0 || !(round > 0) || combat.started === false) return null;
    return tryAutoOpen("combat", combat);
  }

  function resolveCurrentActor() {
    if (uiState.hudCanvasChanging) return null;
    if (uiState.autoHudCombatContext) {
      const target = uiState.autoHudCombatContext;
      uiState.token = null;
      return hudTargetCanExecute(target) ? target.actor : null;
    }
    if (uiState.autoHudTokenId) {
      const token = collectionContents(canvas?.tokens?.placeables).find(t => tokenIdentity(t) === uiState.autoHudTokenId);
      if (!hudTokenCanRead(token)) {
        uiState.autoHudTokenId = null;
        uiState.autoHudCombatContext = null;
        return null;
      }
      uiState.token = token;
      return token.actor;
    }
    // Portrait Shift-selection pins the displayed composition even when some
    // scene Tokens are released. Resolve explicit focus from that same source,
    // rather than falling back to the smaller live controlled-token array.
    const groupEntries = activeHudGroupEntries();
    const focusedEntry = groupEntries.length > 1 ? activeMultiFocusToken(groupEntries) : null;
    if (focusedEntry?.actor && !focusedEntry._dioGroupSource) {
      uiState.token = focusedEntry._dioGroupMember
        ? (focusedEntry._dioGroupSourceToken ?? hudGroupEntryToken(focusedEntry))
        : hudGroupEntryToken(focusedEntry);
      return focusedEntry.actor;
    }
    if (uiState.portraitSceneSelectionContext?.mode === "tokens" && groupEntries.length) {
      uiState.multiFocusTokenId = null;
      const entry = groupEntries[0];
      uiState.token = hudGroupEntryToken(entry);
      return entry.actor;
    }
    const manualEntries = manualActorGroupEntries();
    if (manualEntries.length > 1) {
      const focused = activeMultiFocusToken(manualEntries);
      const entry = focused?.actor ? focused : manualEntries[0];
      uiState.token = hudGroupEntryToken(entry);
      return entry?.actor ?? null;
    }
    if (uiState.manualGroupActorIds?.length) {
      const remainingActor = manualEntries[0]?.actor ?? null;
      uiState.manualGroupActorIds = [];
      if (remainingActor) uiState.manualActorId = remainingActor.id;
    }
    if (uiState.manualActorId) {
      const manualActor = game.actors?.get?.(uiState.manualActorId);
      if (hudActorCanRead(manualActor)) {
        if (isDnd5eGroupActor(manualActor)) {
          const sourceToken = actorSceneToken(manualActor);
          const entries = groupActorModeEntries(manualActor, sourceToken);
          const focused = activeMultiFocusToken(entries);
          if (uiState.multiFocusTokenId && !focused) uiState.multiFocusTokenId = null;
          uiState.token = sourceToken;
          return focused?._dioGroupMember && focused.actor ? focused.actor : manualActor;
        }
        uiState.multiFocusTokenId = null;
        uiState.token = actorSceneToken(manualActor);
        return manualActor;
      }
      uiState.manualActorId = null;
    }
    const controlled = (canvas?.tokens?.controlled ?? []).filter(token => hudTokenCanRead(token) && !startupControlledTokenSuppressed(token));
    if (controlled.length === 1) {
      uiState.stickyCanvasGroupIds = [String(controlled[0].id ?? controlled[0].document?.id ?? "")].filter(Boolean);
      if (isDnd5eGroupActor(controlled[0].actor)) {
        const entries = groupTokenModeEntries(controlled[0]);
        const focused = activeMultiFocusToken(entries);
        if (uiState.multiFocusTokenId && !focused) uiState.multiFocusTokenId = null;
        uiState.token = controlled[0];
        return focused?._dioGroupMember && focused.actor ? focused.actor : controlled[0].actor ?? null;
      }
      uiState.multiFocusTokenId = null;
      uiState.token = controlled[0];
      return controlled[0].actor ?? null;
    }
    uiState.token = null;
    if (controlled.length > 1) {
      uiState.stickyCanvasGroupIds = controlled.map(token => String(token?.id ?? token?.document?.id ?? "")).filter(Boolean);
      const focused = activeMultiFocusToken(controlled);
      if (focused?.actor) {
        uiState.token = focused;
        return focused.actor;
      }
      return controlled.find(token => token?.actor)?.actor ?? null;
    }
    const keepLast = Boolean(game.settings.get(MODULE_ID, "keepLast"));
    const stickyEntries = keepLast ? stickyCanvasGroupEntries().filter(token => !startupControlledTokenSuppressed(token)) : [];
    if (stickyEntries.length > 1) {
      const focused = activeMultiFocusToken(stickyEntries);
      const entry = focused?.actor ? focused : stickyEntries[0];
      uiState.token = entry;
      return entry?.actor ?? null;
    }
    if (stickyEntries.length === 1) {
      if (isDnd5eGroupActor(stickyEntries[0].actor)) {
        const entries = groupTokenModeEntries(stickyEntries[0]);
        const focused = activeMultiFocusToken(entries);
        if (uiState.multiFocusTokenId && !focused) uiState.multiFocusTokenId = null;
        uiState.token = stickyEntries[0];
        return focused?._dioGroupMember && focused.actor ? focused.actor : stickyEntries[0].actor ?? null;
      }
      uiState.multiFocusTokenId = null;
      uiState.token = stickyEntries[0];
      return stickyEntries[0].actor ?? null;
    }
    uiState.multiFocusTokenId = null;
    // A canvas-backed Actor is never resurrected without a live token context.
    // Explicit Actor-backed contexts were handled above.
    return null;
  }

  function initializeAutoPlayerOnReady() {
    uiState.hudReady = true;
    for (const combat of collectionContents(game.combats)) rememberCombat(combat);
    guardRestoredControl();
    if (canvas?.ready) return onCanvasReady();
    return null;
  }

  function scheduleRender() {
    if (uiState.renderQueued) return;
    uiState.renderQueued = true;
    requestAnimationFrame(renderHUD);
  }
  
  function fitIdentityName(root) {
    const identity = root?.querySelector?.('.dio-hud-identity');
    const name = identity?.querySelector?.('.dio-hud-identity-name');
    if (!identity || !name) return;
    const maxWidth = Math.max(120, Math.floor(identity.clientWidth));
    const maxSize = 25;
    const minSize = 12;
    name.style.fontSize = `${maxSize}px`;
    name.style.letterSpacing = '';
    let size = maxSize;
    while (size > minSize && name.scrollWidth > maxWidth) {
      size -= 0.5;
      name.style.fontSize = `${size}px`;
    }
  }
  
  function removeHUD({manual = true} = {}) {
    deps.cancelInspirationPick?.();
    viewportAnchor.clear();
    document.getElementById(ROOT_ID)?.remove();
    removeEntryPreview(true);
    hideHandTooltip(true);
    hideControlTooltip(true);
    restoreInterfaceCollision();
    nativeInterfaceDock.clear();
    uiState.actor = null;
    uiState.lastActor = null;
    uiState.token = null;
    uiState.autoHudTokenId = null;
    uiState.autoHudCombatContext = null;
    uiState.multiFocusTokenId = null;
    if (manual) clearCanvasSelectionIntent();
    guardRestoredControl();
    uiState.radialOpen = false;
    uiState.rollPanel = null;
    uiState.chooser = null;
    uiState.chooserAnchor = null;
    uiState.equipmentMenu = false;
    uiState.equipmentMenuAnchor = null;
    uiState.pendingHandUse = null;
    uiState.spellSlotsActor = null;
    uiState.moneySourceActor = null;
    uiState.moneyWalletDocument = null;
    uiState.moneyRenderedSource = null;
    uiState.moneyWalletMode = false;
    uiState.moneyMenu = false;
    uiState.statEditor = null;
    uiState.movementMenu = false;
    uiState.inspirationControlsActorId = null;
    uiState.inspirationBusyActorId = null;
    uiState.manualActorId = null;
    uiState.manualGroupActorIds = [];
    uiState.stickyCanvasGroupIds = [];
    clearPortraitSceneSelectionContext();
    cancelPortraitSingleClick();
  }
  
  function rectanglesIntersect(a, b) {
    return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  }
  
  function restoreInterfaceCollision() {
    for (const [element, visibility] of obscuredElements) {
      if (element?.isConnected) element.style.visibility = visibility;
    }
    obscuredElements.clear();
  }

  function macroHotbarElement() { return nativeInterfaceDock.hotbarElement(); }

  function obscureInterfaceElement(element) {
    if (!(element instanceof HTMLElement) || obscuredElements.has(element)) return;
    obscuredElements.set(element, element.style.visibility);
    element.style.visibility = "hidden";
  }

  function applyInterfaceCollision() {
    restoreInterfaceCollision();
    const root = document.getElementById(ROOT_ID);
    if (!root) {
      nativeInterfaceDock.clear();
      return;
    }
    const hudRects = [...root.querySelectorAll(".dio-hud-portrait-panel, .dio-hud-panel, .dio-hud-resources, .dio-hud-page-dots")]
      .filter(element => {
        const style = getComputedStyle(element);
        return style.display !== "none" && style.visibility !== "hidden" && Number.parseFloat(style.opacity || "1") > 0.01;
      })
      .map(element => element.getBoundingClientRect())
      .filter(rect => rect.width && rect.height);
    const { players, hotbarRect } = nativeInterfaceDock.update(root, hudRects);
    if (!game.settings.get(MODULE_ID, "hideOverlap")) return;

    // The shifted online-player list is treated as part of Dio's occupied UI
    // footprint. External quick-action panels therefore hide under it by the
    // same rule that already applies when they overlap the main HUD itself.
    const collisionRects = [...hudRects];
    if (hotbarRect?.width && hotbarRect?.height) collisionRects.push(hotbarRect);
    const playersRect = players?.getBoundingClientRect?.();
    if (playersRect?.width && playersRect?.height) collisionRects.push(playersRect);

    const selectors = [
      "#hotbar",
      "#ui-bottom > *",
      "#ui-left-column > *",
      "#ui-right-column > *",
      "#token-action-hud",
      ".token-action-hud",
      "[data-interface-hud]"
    ];
    const elements = new Set(document.querySelectorAll(selectors.join(",")));
    for (const element of elements) {
      if (element === root || root.contains(element) || element.contains(root)) continue;
      if (players && (element === players || players.contains(element) || element.contains(players))) continue;
      const hotbar = macroHotbarElement();
      if (hotbar && (element === hotbar || hotbar.contains(element) || element.contains(hotbar))) continue;
      if (element.closest(".window-app, dialog, .application")) continue;
      const rect = element.getBoundingClientRect();
      if (!rect.width || !rect.height || !collisionRects.some(blocker => rectanglesIntersect(blocker, rect))) continue;
      obscureInterfaceElement(element);
    }
  }
  
  function closeStatEditorOnOutsideClick(event) {
    if (!uiState.statEditor) return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (target.closest("[data-stat-adjuster], [data-stat-control]")) return;
    uiState.statEditor = null;
    scheduleRender();
  }
  
  function closeSelectionMenusOnOutsideClick(event) {
    const target = event.target;
    if (!(target instanceof Element)) return;
  
    let changed = false;
  
    if (uiState.chooser) {
      const insideChooser = target.closest(`#${ROOT_ID} .dio-hud-chooser`);
      const chooserTrigger = target.closest(`#${ROOT_ID} [data-command="choose-actions"], #${ROOT_ID} [data-command="choose-items"], #${ROOT_ID} [data-command="choose-resources"]`);
      if (!insideChooser && !chooserTrigger) {
        uiState.chooser = null;
        uiState.chooserAnchor = null;
        changed = true;
      }
    }
  
    if (uiState.equipmentMenu) {
      const insideEquipmentMenu = target.closest(`#${ROOT_ID} .dio-hud-equipment-menu`);
      const equipmentTrigger = target.closest(`#${ROOT_ID} [data-command="toggle-equipment-menu"]`);
      if (!insideEquipmentMenu && !equipmentTrigger) {
        uiState.equipmentMenu = false;
        uiState.equipmentMenuAnchor = null;
        changed = true;
      }
    }
  
    if (uiState.rollPanel) {
      const insideRollPanel = target.closest(`#${ROOT_ID} .dio-hud-roll-popover`);
      const rollTrigger = target.closest(`#${ROOT_ID} [data-command="open-rolls"], #${ROOT_ID} [data-command="toggle-radial"]`);
      if (!insideRollPanel && !rollTrigger) {
        uiState.rollPanel = null;
        changed = true;
      }
    }
  
    if (uiState.movementMenu && !target.closest(`#${ROOT_ID} .dio-hud-movement`)) {
      uiState.movementMenu = false;
      changed = true;
    }
  
    if (uiState.statusMenu && !target.closest(`#${ROOT_ID} .dio-hud-status-trigger, #${ROOT_ID} .dio-hud-status-menu`)) {
      uiState.statusMenu = false;
      uiState.statusMenuAnchor = null;
      uiState.statusDurationEditor = null;
      changed = true;
    }
  
    if (uiState.moneyMenu && !target.closest(`#${ROOT_ID} .dio-hud-money-position`)) {
      uiState.moneyMenu = false;
      changed = true;
    }
  
    if (changed) scheduleRender();
  }
  
  function activateRootListeners(root) {
    root.addEventListener("wheel", event => {
      const itemViewport = event.target.closest?.(".dio-hud-item-scroll");
      if (itemViewport && itemViewport.scrollWidth > itemViewport.clientWidth + 1) {
        const direction = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
        if (direction) {
          const slotStep = Number.parseFloat(getComputedStyle(itemViewport).getPropertyValue("--dio-item-slot-step")) || 65;
          const maxScrollLeft = Math.max(0, itemViewport.scrollWidth - itemViewport.clientWidth);
          const target = spellScrollTarget(itemViewport.scrollLeft, maxScrollLeft, slotStep, direction);
          if (Math.abs(target - itemViewport.scrollLeft) >= 0.5) {
            event.preventDefault();
            itemViewport.scrollLeft = target;
            uiState.itemScrollLeft = target;
            syncItemScrollbar(root);
          }
          return;
        }
      }
  
      const viewport = event.target.closest?.(".dio-hud-spell-scroll");
      if (!viewport || !event.deltaY || viewport.scrollHeight <= viewport.clientHeight + 1) return;
      const rowStep = Number.parseFloat(getComputedStyle(viewport).getPropertyValue("--dio-spell-row-step")) || 61;
      const maxScrollTop = Math.max(0, viewport.scrollHeight - viewport.clientHeight);
      const target = spellScrollTarget(viewport.scrollTop, maxScrollTop, rowStep, event.deltaY);
      if (Math.abs(target - viewport.scrollTop) < 0.5) return;
      event.preventDefault();
      viewport.scrollTop = target;
    }, { passive: false });
  
    root.addEventListener("scroll", event => {
      if (!event.target?.classList?.contains("dio-hud-item-scroll")) return;
      uiState.itemScrollLeft = Math.max(0, Number(event.target.scrollLeft) || 0);
      syncItemScrollbar(root);
    }, true);
  
    root.addEventListener("pointerdown", event => {
      const scrollbar = event.target.closest?.(".dio-hud-item-scrollbar.is-needed");
      if (!scrollbar) return;
      const viewport = root.querySelector?.(".dio-hud-item-scroll");
      const thumb = scrollbar.querySelector?.(".dio-hud-item-scrollbar-thumb");
      if (!viewport || !thumb) return;
  
      event.preventDefault();
      event.stopPropagation();
      const trackRect = scrollbar.getBoundingClientRect();
      const thumbRect = thumb.getBoundingClientRect();
      const maxScrollLeft = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
      const maxThumbTravel = Math.max(1, trackRect.width - thumbRect.width);
      if (maxScrollLeft <= 0) return;
  
      if (event.target !== thumb) {
        const desiredThumbLeft = Math.min(maxThumbTravel, Math.max(0, event.clientX - trackRect.left - (thumbRect.width / 2)));
        viewport.scrollLeft = (desiredThumbLeft / maxThumbTravel) * maxScrollLeft;
        uiState.itemScrollLeft = viewport.scrollLeft;
        syncItemScrollbar(root);
      }
  
      const dragStartX = event.clientX;
      const dragStartScrollLeft = viewport.scrollLeft;
      const onPointerMove = moveEvent => {
        const delta = moveEvent.clientX - dragStartX;
        const next = Math.min(maxScrollLeft, Math.max(0, dragStartScrollLeft + (delta / maxThumbTravel) * maxScrollLeft));
        viewport.scrollLeft = next;
        uiState.itemScrollLeft = next;
        syncItemScrollbar(root);
      };
      const onPointerUp = () => {
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerup", onPointerUp);
        window.removeEventListener("pointercancel", onPointerUp);
      };
      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", onPointerUp, { once: true });
      window.addEventListener("pointercancel", onPointerUp, { once: true });
    });
  
    root.addEventListener("contextmenu", async event => {
      const inspirationValue = event.target.closest?.(".dio-hud-inspiration-value");
      if (inspirationValue) {
        event.preventDefault();
        event.stopPropagation();
        const counter = customDnd5eInspirationCounter(uiState.actor);
        if (!counter?.canEdit) return;
        const openingInspirationControls = uiState.inspirationControlsActorId !== uiState.actor?.id;
        if (openingInspirationControls) {
          uiState.statEditor = null;
          uiState.moneyMenu = false;
        }
        uiState.inspirationControlsActorId = openingInspirationControls ? uiState.actor?.id ?? null : null;
        return scheduleRender();
      }
  
      const exhaustionStep = event.target.closest?.('.dio-hud-exhaustion-step[data-exhaustion-level]');
      if (exhaustionStep) {
        event.preventDefault();
        event.stopPropagation();
        const clickedLevel = Math.max(0, Math.floor(Number(exhaustionStep.dataset.exhaustionLevel) || 0));
        try {
          await setActorExhaustionLevel(uiState.actor, Math.max(0, clickedLevel - 1));
        } catch (error) {
          console.error(`${MODULE_ID} | Failed to decrease exhaustion`, error);
          ui.notifications?.error(localize("DIOHUD.Error"));
        }
        return;
      }
  
      const effectButton = event.target.closest?.(".dio-hud-effect-icon[data-effect-id]");
      if (effectButton) {
        const effect = effectDocumentFromActor(uiState.actor, effectButton.dataset.effectId, effectButton.dataset.effectUuid);
        if (effect) {
          event.preventDefault();
          event.stopPropagation();
          try {
            if (effectHasAdjustableDuration(effect)) {
              const shiftMode = normalizedTimedEffectShiftRightClickMode();
              const shifted = Boolean(event.shiftKey);
              if (shifted && shiftMode === "none") return;

              const removeEffect = shiftMode === "delete" ? shifted : !shifted;
              if (removeEffect) {
                if (!canHudEffectAction(uiState.actor, effect, "remove")) return;
                if (effectIsConcentrationLifecycle(effect)) await endConcentrationFromHud(uiState.actor, effect);
                else await expireEffectFromHud(effect);
              } else {
                if (!canHudEffectDurationChange(uiState.actor, effect, -1)) return;
                await adjustEffectDuration(effect, -1);
              }
            } else if (effectIsConcentrationLifecycle(effect)) {
              if (!canHudEffectAction(uiState.actor, effect, "remove")) return;
              await endConcentrationFromHud(uiState.actor, effect);
            } else {
              if (!canHudEffectAction(uiState.actor, effect, effect.disabled && effect.parent?.documentName === "Item" ? "apply" : "remove")) return;
              await togglePassiveEffectFromHud(effect);
            }
          } catch (error) {
            console.error(`${MODULE_ID} | Failed to update effect from right-click`, error);
            ui.notifications?.error(localize("DIOHUD.Error"));
          }
          return;
        }
      }
      const statusOption = event.target.closest?.(".dio-hud-status-option[data-status-id]");
      if (statusOption) {
        event.preventDefault();
        event.stopPropagation();
        if (String(uiState.statusDurationEditor?.statusId ?? "") === String(statusOption.dataset.statusId ?? "")) uiState.statusDurationEditor = null;
        try {
          await setSelectedStatus(uiState.actor, statusOption.dataset.statusId, false);
        } catch (error) {
          console.error(`${MODULE_ID} | Failed to remove status`, statusOption.dataset.statusId, error);
          ui.notifications?.error(localize("DIOHUD.Error"));
        }
        return;
      }
  
      const resourceButton = event.target.closest?.(".dio-hud-resource[data-resource-key]");
      if (resourceButton) {
        event.preventDefault();
        event.stopPropagation();
        const key = resourceButton.dataset.resourceKey;
        if (!key) return;
        if (event.shiftKey) {
          const actor = uiState.actor;
          try { await editResourceCharges(actor, selectedResource(actor, key)); }
          catch (error) {
            console.error(`${MODULE_ID} | Charge edit failed`, error);
            ui.notifications?.error(localize("DIOHUD.Error"));
          }
          return;
        }
        uiState.chooser = null;
        uiState.rollPanel = null;
        await updateActorLayout(uiState.actor, layout => {
          const index = layout.resources.indexOf(key);
          if (index >= 0) layout.resources.splice(index, 1);
        });
        return scheduleRender();
      }
  
      const handButton = event.target.closest?.(".dio-hud-hand[data-hand]");
      if (handButton) {
        event.preventDefault();
        event.stopPropagation();
        const hand = handButton.dataset.hand;
        const layout = actorLayout(uiState.actor);
        const action = handContextAction(layout, hand, uiState.chooser);
        uiState.equipmentMenu = false;
        uiState.equipmentMenuAnchor = null;
  
        if (action === "clear") {
          uiState.chooser = null;
          uiState.rollPanel = null;
          await updateActorLayout(uiState.actor, nextLayout => { nextLayout.hands[hand] = null; });
          return scheduleRender();
        }
  
        if (action === "close") {
          uiState.chooser = null;
          uiState.rollPanel = null;
          return scheduleRender();
        }
  
        if (action === "open") {
          uiState.chooser = { type: "hand", hand };
          setChooserAnchorFromElement(handButton, root);
          uiState.rollPanel = null;
          return scheduleRender();
        }
        return;
      }
  
      const slot = event.target.closest?.(".dio-hud-slot[data-slot-type][data-slot-index]");
      if (slot) {
        const slotType = slot.dataset.slotType;
        if (slotChooserType(slotType)) {
          event.preventDefault();
          event.stopPropagation();
          uiState.equipmentMenu = false;
          uiState.equipmentMenuAnchor = null;
          const slotIndex = Number(slot.dataset.slotIndex);
          const occupied = Boolean(slot.dataset.key);
          const action = slotContextAction(slotType, occupied, slotIndex, uiState.chooser);
          if (action === "clear") {
            uiState.chooser = null;
            uiState.rollPanel = null;
            await clearHudSlot(uiState.actor, slotType, slotIndex);
            return scheduleRender();
          }
          if (action === "close") {
            uiState.chooser = null;
            uiState.rollPanel = null;
            return scheduleRender();
          }
          if (action === "open") {
            const chooserType = slotChooserType(slotType);
            uiState.chooser = {
              type: chooserType,
              slotIndex,
              ...(chooserType === "actions" ? { kind: slotType.split(":")[1] } : {}),
              ...(chooserType === "container-items" ? { containerId: containerIdFromSlotType(slotType) } : {})
            };
            setChooserAnchorFromElement(slot, root);
            uiState.rollPanel = null;
            return scheduleRender();
          }
        }
      }
  
      const panel = event.target.closest("[data-panel]");
      if (!panel) return;
      const type = panel.dataset.panel;
      if (type !== "resources") return;
      event.preventDefault();
      uiState.chooser = { type: "resources" };
      setChooserAnchorFromElement(panel, root);
      scheduleRender();
    });
  
    root.addEventListener("submit", submitStatusDuration);
    root.addEventListener("input", updateStatusDurationDraft);
  
    root.addEventListener("dblclick", async event => {
      const groupSourceSegment = event.target.closest?.(".dio-hud-group-token-source-hit[data-multi-token-id]");
      if (groupSourceSegment) {
        event.preventDefault();
        event.stopPropagation();
        cancelPortraitSingleClick();
        const target = hudGroupEntryById(groupSourceSegment.dataset.multiTokenId);
        if (target?._dioGroupSource && target.actor) await openActorSheet(target.actor);
        return;
      }
      if (!moduleSetting("doubleClickPortraitSheet", false)) return;
      const multiPortraitSegment = event.target.closest?.("[data-multi-token-id]");
      if (multiPortraitSegment) {
        event.preventDefault();
        event.stopPropagation();
        cancelPortraitSingleClick();
        const target = hudGroupEntryById(multiPortraitSegment.dataset.multiTokenId);
        if (target?.actor) await openActorSheet(target.actor);
        return;
      }
      const soloPortrait = event.target.closest?.(".dio-hud-portrait-surface");
      if (!soloPortrait) return;
      event.preventDefault();
      event.stopPropagation();
      await openActorSheet(uiState.actor);
    });
  
    root.addEventListener("click", async event => {
      if (!uiState.actor) return;
      const actor = uiState.actor;
  
      const exhaustionStep = event.target.closest?.('.dio-hud-exhaustion-step[data-exhaustion-level]');
      if (exhaustionStep) {
        event.preventDefault();
        event.stopPropagation();
        try {
          await setActorExhaustionLevel(actor, exhaustionStep.dataset.exhaustionLevel);
        } catch (error) {
          console.error(`${MODULE_ID} | Failed to set exhaustion`, error);
          ui.notifications?.error(localize("DIOHUD.Error"));
        }
        return;
      }
  
      const statusOption = event.target.closest?.(".dio-hud-status-option[data-status-id]");
      if (statusOption) {
        event.preventDefault();
        event.stopPropagation();
        if (event.shiftKey) {
          if (!hudEffectPermission("apply") || !hudEffectPermission("duration")) return;
          if (uiState.statusDurationEditor?.pending && statusEditorMatchesContext(uiState.statusDurationEditor) &&
              uiState.statusDurationEditor.statusId === statusOption.dataset.statusId) return;
          uiState.statusDurationEditor = { statusId: statusOption.dataset.statusId, actor,
            token: uiState.token, focus: uiState.multiFocusTokenId };
          scheduleRender();
          return;
        }
        uiState.statusDurationEditor = null;
        try {
          await setSelectedStatus(actor, statusOption.dataset.statusId, true);
        } catch (error) {
          console.error(`${MODULE_ID} | Failed to apply status`, statusOption.dataset.statusId, error);
          ui.notifications?.error(localize("DIOHUD.Error"));
        }
        return;
      }
  
      const effectButton = event.target.closest?.(".dio-hud-effect-icon[data-effect-id]");
      if (effectButton) {
        const effect = effectDocumentFromActor(actor, effectButton.dataset.effectId, effectButton.dataset.effectUuid);
        if (effectHasAdjustableDuration(effect)) {
          event.preventDefault();
          event.stopPropagation();
          try {
            if (!canHudEffectDurationChange(actor, effect, 1)) return;
            await adjustEffectDuration(effect, 1);
          } catch (error) {
            console.error(`${MODULE_ID} | Failed to increase effect duration`, error);
            ui.notifications?.error(localize("DIOHUD.Error"));
          }
          return;
        }
      }
  
      const multiPortraitSegment = event.target.closest?.("[data-multi-token-id]");
      if (multiPortraitSegment) {
        event.preventDefault();
        event.stopPropagation();
        const tokenId = multiPortraitSegment.dataset.multiTokenId;
        if (event.shiftKey) {
          cancelPortraitSingleClick();
          await togglePortraitSceneTokenSelection(tokenId);
          return;
        }
        if (multiPortraitSegment.dataset.groupSource === "true") return;
        if (moduleSetting("doubleClickPortraitSheet", false)) schedulePortraitSingleClick(tokenId);
        else selectMultiPortraitToken(tokenId);
        return;
      }
  
      const soloPortrait = event.target.closest?.(".dio-hud-portrait-surface");
      if (soloPortrait && event.shiftKey) {
        event.preventDefault();
        event.stopPropagation();
        cancelPortraitSingleClick();
        await togglePortraitSceneTokenSelection(null, actor);
        return;
      }
  
      const statControl = event.target.closest?.("[data-stat-control]");
      if (statControl && canUseStatAdjuster(actor, statControl.dataset.statControl)) {
        event.preventDefault();
        event.stopPropagation();
        const kind = statControl.dataset.statControl;
        const openingStatEditor = uiState.statEditor !== kind;
        if (openingStatEditor) {
          uiState.inspirationControlsActorId = null;
          uiState.moneyMenu = false;
        }
        uiState.statEditor = openingStatEditor ? kind : null;
        return scheduleRender();
      }
  
      const statAction = event.target.closest?.("[data-stat-action]");
      if (statAction && canUseStatAdjuster(actor, statAction.closest("[data-stat-adjuster]")?.dataset.statAdjuster)) {
        event.preventDefault();
        event.stopPropagation();
        const editor = statAction.closest("[data-stat-adjuster]");
        const kind = editor?.dataset.statAdjuster;
        const input = editor?.querySelector('input[type="number"]');
        uiState.statAdjustValue = String(input?.value ?? uiState.statAdjustValue ?? "1");
        try {
          await adjustSelectedActorStats(actor, kind, statAction.dataset.statAction, uiState.statAdjustValue);
        } catch (error) {
          console.error(`${MODULE_ID} | Stat adjustment failed`, kind, statAction.dataset.statAction, error);
          ui.notifications?.error(localize("DIOHUD.Error"));
        }
        return;
      }
  
      const button = event.target.closest("button[data-command]");
      if (!button) return;
      const command = button.dataset.command;
      try {
        if (command === "toggle-wallet-currency") {
          event.preventDefault();
          event.stopPropagation();
          if (button.getAttribute("aria-disabled") === "true" || !currencyCommandSource(actor)) return;
          if (toggleCurrencySource(actor)) return scheduleRender();
          return;
        }
        if (command === "consolidate-money") {
          event.preventDefault();
          event.stopPropagation();
          const currencySource = currencyCommandSource(actor);
          if (!canEditCurrency(currencySource)) return;
          return await consolidateActorCurrency(currencySource);
        }
        if (command === "toggle-money-menu") {
          event.preventDefault();
          event.stopPropagation();
          if (!canEditCurrency(currencySourceForActor(actor))) return;
          const opening = !uiState.moneyMenu;
          uiState.moneyMenu = opening;
          if (opening) {
            uiState.statEditor = null;
            uiState.inspirationControlsActorId = null;
            uiState.chooser = null;
            uiState.chooserAnchor = null;
            uiState.equipmentMenu = false;
            uiState.equipmentMenuAnchor = null;
            uiState.rollPanel = null;
          }
          return scheduleRender();
        }
        if (command === "reset-money-modifiers") {
          event.preventDefault();
          event.stopPropagation();
          if (!canEditCurrency(currencySourceForActor(actor))) return;
          for (const key of CURRENCY_KEYS) uiState.moneyModifiers[key] = "0";
          const editor = button.closest?.(".dio-hud-money-editor");
          for (const input of editor?.querySelectorAll?.("[data-money-modifier]") ?? []) input.value = "0";
          return;
        }
        if (command === "adjust-money") {
          event.preventDefault();
          event.stopPropagation();
          const currencySource = currencyCommandSource(actor);
          if (!canEditCurrency(currencySource)) return;
          const editor = button.closest?.(".dio-hud-money-editor");
          if (editor) {
            for (const input of editor.querySelectorAll?.("[data-money-modifier]") ?? []) {
              const key = String(input.dataset.moneyModifier ?? "");
              if (CURRENCY_KEYS.includes(key)) uiState.moneyModifiers[key] = String(sanitizeCurrencyCount(input.value));
            }
          }
          const direction = Number(button.dataset.direction) < 0 ? -1 : 1;
          const hasModifier = CURRENCY_KEYS.some(key => sanitizeCurrencyCount(uiState.moneyModifiers[key]) > 0);
          const adjusted = await applyCurrencyAdjustment(currencySource, direction, uiState.moneyModifiers);
          if (adjusted && hasModifier) triggerCurrencyValueFlash(direction);
          return;
        }
        if (command === "use-inspiration") {
          event.preventDefault();
          event.stopPropagation();
          return await useCustomDnd5eInspiration(actor, event);
        }
        if (command === "adjust-inspiration") {
          event.preventDefault();
          event.stopPropagation();
          return await adjustCustomDnd5eInspiration(actor, Number(button.dataset.delta));
        }
        if (command === "exit-multi-focus") {
          uiState.multiFocusTokenId = null;
          uiState.multiCommandOpen = false;
          uiState.radialOpen = false;
          uiState.rollPanel = null;
          uiState.chooser = null;
          uiState.statEditor = null;
          uiState.movementMenu = false;
          uiState.statusMenu = false;
          uiState.statusMenuAnchor = null;
          uiState.statusDurationEditor = null;
          uiState.inspirationControlsActorId = null;
          return scheduleRender();
        }
        if (command === "toggle-multi-command") {
          uiState.multiCommandOpen = !uiState.multiCommandOpen;
          if (!uiState.multiCommandOpen) {
            uiState.radialOpen = false;
            uiState.rollPanel = null;
          }
          uiState.statusMenu = false;
          uiState.statusDurationEditor = null;
          uiState.movementMenu = false;
          uiState.chooser = null;
          return scheduleRender();
        }
        if (command === "toggle-status-menu") {
          if (!uiState.statusMenu) {
            const panel = button.closest?.(".dio-hud-portrait-panel") ?? root.querySelector?.(".dio-hud-portrait-panel");
            const anchorElement = panel ?? root;
            const anchorBox = anchorElement.getBoundingClientRect();
            const buttonBox = button.getBoundingClientRect();
            const scaleX = anchorElement.offsetWidth > 0 ? anchorBox.width / anchorElement.offsetWidth : 1;
            const scaleY = anchorElement.offsetHeight > 0 ? anchorBox.height / anchorElement.offsetHeight : scaleX;
            // Pixel-exact corner join: the menu's bottom-left bounding-box corner
            // is anchored to the status button's top-right bounding-box corner.
            uiState.statusMenuAnchor = {
              x: (buttonBox.right - anchorBox.left) / (scaleX || 1),
              y: (buttonBox.top - anchorBox.top) / (scaleY || 1)
            };
          }
          uiState.statusMenu = !uiState.statusMenu;
          if (!uiState.statusMenu) {
            uiState.statusMenuAnchor = null;
            uiState.statusDurationEditor = null;
          }
          uiState.movementMenu = false;
          uiState.rollPanel = null;
          uiState.chooser = null;
          uiState.chooserAnchor = null;
          uiState.equipmentMenu = false;
          uiState.equipmentMenuAnchor = null;
          return scheduleRender();
        }
        if (command === "close-status-menu") {
          uiState.statusMenu = false;
          uiState.statusMenuAnchor = null;
          uiState.statusDurationEditor = null;
          return scheduleRender();
        }
        if (command === "close-status-duration") {
          uiState.statusDurationEditor = null;
          return scheduleRender();
        }
        if (command === "toggle-radial") {
          uiState.equipmentMenu = false;
          uiState.equipmentMenuAnchor = null;
          uiState.radialOpen = !uiState.radialOpen;
          if (activeHudGroupEntries().length > 1 && !uiState.multiFocusTokenId) uiState.multiCommandOpen = true;
          if (!uiState.radialOpen) uiState.rollPanel = null;
          uiState.statusMenu = false;
          uiState.statusDurationEditor = null;
          return scheduleRender();
        }
        if (command === "open-rolls") {
          uiState.equipmentMenu = false;
          uiState.equipmentMenuAnchor = null;
          uiState.rollPanel = toggledRollPanel(uiState.rollPanel, button.dataset.rollPanel);
          if (activeHudGroupEntries().length > 1 && !uiState.multiFocusTokenId) uiState.multiCommandOpen = true;
          uiState.chooser = null;
          uiState.statusMenu = false;
          uiState.statusDurationEditor = null;
          return scheduleRender();
        }
        if (command === "close-popovers") {
          uiState.rollPanel = null;
          uiState.radialOpen = false;
          uiState.multiCommandOpen = false;
          uiState.chooser = null;
          uiState.chooserAnchor = null;
          uiState.equipmentMenu = false;
          uiState.equipmentMenuAnchor = null;
          uiState.movementMenu = false;
          uiState.statusMenu = false;
          uiState.statusDurationEditor = null;
          return scheduleRender();
        }
        if (command === "toggle-equipment-menu") {
          const opening = !uiState.equipmentMenu;
          uiState.equipmentMenu = opening;
          if (opening) {
            uiState.equipmentMenuScrollTop = 0;
            setEquipmentMenuAnchorFromElement(button, root);
          } else {
            uiState.equipmentMenuAnchor = null;
            uiState.equipmentMenuScrollTop = 0;
          }
          uiState.rollPanel = null;
          uiState.radialOpen = false;
          uiState.multiCommandOpen = false;
          uiState.chooser = null;
          uiState.chooserAnchor = null;
          uiState.movementMenu = false;
          uiState.statusMenu = false;
          uiState.statusMenuAnchor = null;
          uiState.statusDurationEditor = null;
          return scheduleRender();
        }
        if (command === "toggle-equipment-equipped") {
          await toggleEquipmentItemState(actor, button.dataset.itemId, "equipped");
          return scheduleRender();
        }
        if (command === "toggle-equipment-attuned") {
          await toggleEquipmentItemState(actor, button.dataset.itemId, "attuned");
          return scheduleRender();
        }
        if (command === "use-equipment-item") {
          const item = actor.items?.get?.(button.dataset.itemId);
          return await useEquipmentItem(item, event);
        }
        if (command === "close-hud") {
          removeHUD();
          return;
        }
        if (command === "toggle-side-panels") {
          uiState.sidePanelsVisible = !(uiState.sidePanelsVisible !== false);
          uiState.chooser = null;
          uiState.chooserAnchor = null;
          uiState.equipmentMenu = false;
          uiState.equipmentMenuAnchor = null;
          uiState.movementMenu = false;
          uiState.statusMenu = false;
          uiState.statusDurationEditor = null;
          return scheduleRender();
        }
        if (command === "toggle-movement-menu") {
          uiState.movementMenu = !uiState.movementMenu;
          uiState.rollPanel = null;
          uiState.chooser = null;
          uiState.chooserAnchor = null;
          uiState.equipmentMenu = false;
          uiState.equipmentMenuAnchor = null;
          uiState.statusMenu = false;
          uiState.statusDurationEditor = null;
          return scheduleRender();
        }
        if (command === "set-movement-type") return await setMovementType(uiState.token, button.dataset.movementType);
        if (command === "undo-movement") return await undoLastMovement(uiState.token);
        if (command === "initiative") return await rollSelectedInitiative(actor, event);
        if (command === "death-save") return await rollSelectedDeathSave(actor, event);
        if (command === "roll-ability") return await rollSelectedAbility(actor, button.dataset.ability, false, event);
        if (command === "roll-save") return await rollSelectedAbility(actor, button.dataset.ability, true, event);
        if (command === "roll-skill") return await rollSelectedSkill(actor, button.dataset.skill, event);
        if (command === "use-item") {
          const item = actor.items?.get?.(button.dataset.itemId);
          return await useHudItem(actor, item, event);
        }
        if (command === "roll-tool") return await rollSelectedTool(actor, button.dataset.tool, event);
        if (command === "execute") return await executeEntry(actor, button.dataset.key, button.dataset.actionKind, event);
        if (command === "set-action-kind") {
          const kind = button.dataset.actionKind;
          if (!ACTION_KINDS.includes(kind)) return;
          uiState.actionKind = kind;
          uiState.chooser = null;
          return scheduleRender();
        }
        if (command === "toggle-spell-slots") {
          event.preventDefault();
          event.stopPropagation();
          if (!magicResource(actor).slots?.length) return;
          uiState.spellSlotsActor = uiState.spellSlotsActor === actor ? null : actor;
          return scheduleRender();
        }
        if (command === "set-spell-level") {
          const level = Number(button.dataset.spellLevel);
          if (!Number.isInteger(level) || level < 0 || level > 9) return;
          uiState.spellLevel = level;
          uiState.spellSlotsActor = null;
          return scheduleRender();
        }
        if (command === "choose-actions") { uiState.equipmentMenu = false; uiState.equipmentMenuAnchor = null; uiState.chooser = { type: "actions" }; setChooserAnchorFromElement(button, root); uiState.rollPanel = null; return scheduleRender(); }
        if (command === "choose-items") { uiState.equipmentMenu = false; uiState.equipmentMenuAnchor = null; uiState.chooser = { type: "items" }; setChooserAnchorFromElement(button, root); uiState.rollPanel = null; return scheduleRender(); }
        if (command === "choose-resources") { uiState.equipmentMenu = false; uiState.equipmentMenuAnchor = null; uiState.chooser = { type: "resources" }; setChooserAnchorFromElement(button, root); uiState.rollPanel = null; return scheduleRender(); }
        if (command === "use-hand") return await useHandSlot(actor, button.dataset.hand, event);
        if (command === "toggle-candidate") return await toggleCandidate(actor, button.dataset.candidateKey);
        if (command === "resource-use") {
          const resource = selectedResource(actor, button.dataset.resourceKey);
          if (resource?.type === "item") return await useResourceItem(actor, resource, event);
        }
      } catch (error) {
        console.error(`${MODULE_ID} | Command failed`, command, error);
        ui.notifications?.error(localize("DIOHUD.Error"));
      }
    });
  
    root.addEventListener("change", async event => {
      const input = event.target.closest?.(".dio-hud-resource-value-input[data-resource-value-edit]");
      if (!(input instanceof HTMLInputElement)) return;
      event.stopPropagation();
      const context = resourceInputContexts.get(input);
      const actor = context?.target?.actor;
      const kind = input.dataset.resourceValueEdit;
      if (!actor || actor !== uiState.actor || !hudTargetCanExecute(context.target) ||
          !canEditHudResourceValues(actor, kind) ||
          (kind === "sp" && magicResource(actor).document !== context.document)) return scheduleRender();
      const original = String(input.dataset.originalValue ?? "");
      const raw = String(input.value ?? "").trim();
      if (!raw.length || !Number.isFinite(Number(raw))) {
        input.value = original;
        return;
      }
      if (raw === original) return;
      try {
        const updated = await setHudResourceValue(actor, kind, raw, context.target);
        if (!updated) input.value = original;
      } catch (error) {
        console.error(`${MODULE_ID} | Direct resource value update failed`, kind, error);
        input.value = original;
        ui.notifications?.error(localize("DIOHUD.Error"));
      }
    });
  
    root.addEventListener("keydown", event => {
      const input = event.target.closest?.(".dio-hud-resource-value-input[data-resource-value-edit]");
      if (!(input instanceof HTMLInputElement)) return;
      if (event.key === "Enter") {
        event.preventDefault();
        input.blur();
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        input.value = String(input.dataset.originalValue ?? input.value ?? "");
        input.blur();
      }
    });
  
    root.addEventListener("input", event => {
      const moneyInput = event.target.closest?.(".dio-hud-money-editor input[data-money-modifier]");
      if (moneyInput && canEditCurrency(currencySourceForActor(uiState.actor))) {
        const key = String(moneyInput.dataset.moneyModifier ?? "");
        if (CURRENCY_KEYS.includes(key)) uiState.moneyModifiers[key] = String(moneyInput.value ?? "0");
        return;
      }
      const input = event.target.closest?.(".dio-hud-stat-adjuster input[type=\"number\"]");
      if (!input || !canUseStatAdjuster(uiState.actor, input.closest("[data-stat-adjuster]")?.dataset.statAdjuster)) return;
      uiState.statAdjustValue = String(input.value ?? "1");
    });
  
    root.addEventListener("pointerover", event => {
      const controlTarget = event.target.closest?.(".dio-hud-control-tooltip[data-hover-label]");
      if (controlTarget && !controlTarget.contains(event.relatedTarget)) showControlTooltip(root, controlTarget);
      const handTarget = event.target.closest?.(".dio-hud-hand[data-hover-label]");
      if (handTarget && !handTarget.contains(event.relatedTarget)) {
        uiState.pointer = { x: event.clientX, y: event.clientY };
        showHandTooltip(root, handTarget);
      }
      const linkedSlot = event.target.closest?.("[data-linked-resource]");
      if (linkedSlot && !linkedSlot.contains(event.relatedTarget)) {
        const key = linkedSlot.dataset.linkedResource;
        if (key) root.querySelector(`[data-resource-key="${CSS.escape(key)}"]`)?.classList.add("is-linked");
      }
      const multiPortraitHit = event.target.closest?.(".dio-hud-multi-portrait-hit[data-multi-token-index]");
      if (multiPortraitHit && !multiPortraitHit.contains(event.relatedTarget)) {
        const index = multiPortraitHit.dataset.multiTokenIndex;
        root.querySelector(`.dio-hud-multi-resource-ac-tooltip[data-multi-token-index="${CSS.escape(index)}"]`)?.classList.add("is-visible");
      }
      const exhaustionStep = event.target.closest?.('.dio-hud-exhaustion-step[data-exhaustion-level]');
      if (exhaustionStep && !exhaustionStep.contains(event.relatedTarget)) updateExhaustionArcHover(root, Number(exhaustionStep.dataset.exhaustionLevel));
      const identityName = event.target.closest?.('[data-character-summary-trigger]');
      if (identityName && !identityName.contains(event.relatedTarget)) setCharacterIdentityTooltipVisible(root, true);
      if (uiState.tooltipPinned) return;
      const previewTarget = event.target.closest?.("[data-preview-key]");
      const infoTarget = event.target.closest?.("[data-info-kind]");
      if (infoTarget && !infoTarget.contains(event.relatedTarget)) {
        uiState.pointer = { x: event.clientX, y: event.clientY };
        if (uiState.actor) showInfoPreview(root, uiState.actor, infoTarget, uiState.pointer);
        return;
      }
      if (!previewTarget || previewTarget.contains(event.relatedTarget)) return;
      uiState.pointer = { x: event.clientX, y: event.clientY };
      if (uiState.actor) {
        showEntryPreview(root, uiState.actor, previewTarget.dataset.previewKey, previewTarget, previewTarget.dataset.previewActionKind || null, uiState.pointer);
      }
    });
  
    root.addEventListener("pointermove", event => {
      uiState.pointer = { x: event.clientX, y: event.clientY };
      const preview = document.querySelector(`#${TOOLTIP_LAYER_ID} .dio-hud-card-preview`);
      if (preview && !uiState.tooltipPinned) positionEntryPreview(preview, event.clientX, event.clientY);
    });
  
    root.addEventListener("pointerout", event => {
      const controlTarget = event.target.closest?.(".dio-hud-control-tooltip[data-hover-label]");
      if (controlTarget && !controlTarget.contains(event.relatedTarget)) hideControlTooltip();
      const handTarget = event.target.closest?.(".dio-hud-hand[data-hover-label]");
      if (handTarget && !handTarget.contains(event.relatedTarget)) hideHandTooltip();
      const linkedSlot = event.target.closest?.("[data-linked-resource]");
      if (linkedSlot && !linkedSlot.contains(event.relatedTarget)) {
        const key = linkedSlot.dataset.linkedResource;
        if (key) root.querySelector(`[data-resource-key="${CSS.escape(key)}"]`)?.classList.remove("is-linked");
      }
      const multiPortraitHit = event.target.closest?.(".dio-hud-multi-portrait-hit[data-multi-token-index]");
      if (multiPortraitHit && !multiPortraitHit.contains(event.relatedTarget)) {
        const index = multiPortraitHit.dataset.multiTokenIndex;
        root.querySelector(`.dio-hud-multi-resource-ac-tooltip[data-multi-token-index="${CSS.escape(index)}"]`)?.classList.remove("is-visible");
      }
      const exhaustionStep = event.target.closest?.('.dio-hud-exhaustion-step[data-exhaustion-level]');
      if (exhaustionStep && !exhaustionStep.contains(event.relatedTarget)) updateExhaustionArcHover(root, 0);
      const identityName = event.target.closest?.('[data-character-summary-trigger]');
      if (identityName && !identityName.contains(event.relatedTarget)) setCharacterIdentityTooltipVisible(root, false);
      const previewTarget = event.target.closest?.("[data-preview-key]");
      const infoTarget = event.target.closest?.("[data-info-kind]");
      if ((previewTarget && !previewTarget.contains(event.relatedTarget))
        || (infoTarget && !infoTarget.contains(event.relatedTarget))) removeEntryPreview();
    });
  
    root.addEventListener("focusin", event => {
      const controlTarget = event.target.closest?.(".dio-hud-control-tooltip[data-hover-label]");
      if (controlTarget) showControlTooltip(root, controlTarget);
      const handTarget = event.target.closest?.(".dio-hud-hand[data-hover-label]");
      if (handTarget) showHandTooltip(root, handTarget);
      const exhaustionStep = event.target.closest?.('.dio-hud-exhaustion-step[data-exhaustion-level]');
      if (exhaustionStep) updateExhaustionArcHover(root, Number(exhaustionStep.dataset.exhaustionLevel));
      if (event.target.closest?.('[data-character-summary-trigger]')) setCharacterIdentityTooltipVisible(root, true);
    });
  
    root.addEventListener("focusout", event => {
      const controlTarget = event.target.closest?.(".dio-hud-control-tooltip[data-hover-label]");
      if (controlTarget && !controlTarget.contains(event.relatedTarget)) hideControlTooltip();
      const handTarget = event.target.closest?.(".dio-hud-hand[data-hover-label]");
      if (handTarget && !handTarget.contains(event.relatedTarget)) hideHandTooltip();
      const exhaustionStep = event.target.closest?.('.dio-hud-exhaustion-step[data-exhaustion-level]');
      if (exhaustionStep && !exhaustionStep.contains(event.relatedTarget)) updateExhaustionArcHover(root, 0);
      const identityName = event.target.closest?.('[data-character-summary-trigger]');
      if (identityName && !identityName.contains(event.relatedTarget)) setCharacterIdentityTooltipVisible(root, false);
    });
  
    root.addEventListener("mousedown", event => {
      if (event.button !== 1) return;
      // Middle-click is a toggle: pin an ordinary hover preview, or close the
      // currently pinned preview instead of leaving it stuck on screen.
      if (uiState.tooltipPinned) {
        event.preventDefault();
        removeEntryPreview(true);
        return;
      }
      const previewTarget = event.target.closest?.("[data-preview-key], [data-info-kind]");
      const preview = document.querySelector(`#${TOOLTIP_LAYER_ID} .dio-hud-card-preview`);
      if (!previewTarget || !preview) return;
      event.preventDefault();
      event.stopPropagation();
      uiState.tooltipPinned = true;
      const layer = document.getElementById(TOOLTIP_LAYER_ID);
      layer?.classList.add("is-pinned");
      preview.classList.add("is-pinned");
      requestAnimationFrame(() => positionEntryPreview(preview, uiState.pointer.x, uiState.pointer.y));
    });
  
    root.addEventListener("auxclick", event => {
      if (event.button === 1 && (uiState.tooltipPinned || event.target.closest?.("[data-preview-key], [data-info-kind]"))) event.preventDefault();
    });
  
    root.addEventListener("dragstart", event => {
      const slot = event.target.closest?.("[data-drag-type][data-index]");
      if (!slot) return;
      uiState.drag = { type: slot.dataset.dragType, index: Number(slot.dataset.index) };
      event.dataTransfer?.setData("text/plain", JSON.stringify(uiState.drag));
    });
  
    root.addEventListener("dragover", event => {
      if (event.target.closest?.("[data-drag-type][data-index]")) event.preventDefault();
    });
  
    root.addEventListener("drop", async event => {
      const target = event.target.closest?.("[data-drag-type][data-index]");
      if (!target || !uiState.drag || target.dataset.dragType !== uiState.drag.type) return;
      event.preventDefault();
      await reorderPinned(uiState.actor, uiState.drag.type, uiState.drag.index, Number(target.dataset.index));
      uiState.drag = null;
    });
  }
  
  function controlTooltipLayer(root) {
    let tooltip = document.getElementById(CONTROL_TOOLTIP_ID);
    if (!tooltip) {
      tooltip = document.createElement("div");
      tooltip.id = CONTROL_TOOLTIP_ID;
      tooltip.setAttribute("role", "tooltip");
      document.body.append(tooltip);
    }
    tooltip.dataset.theme = root?.dataset?.theme ?? currentTheme();
    const source = root ? getComputedStyle(root) : null;
    if (source) {
      for (const property of [
        "--dio-hud-panel-strong", "--dio-hud-text", "--dio-hud-line-soft", "--dio-hud-shadow"
      ]) tooltip.style.setProperty(property, source.getPropertyValue(property));
    }
    return tooltip;
  }
  
  function positionControlTooltip(tooltip, anchor) {
    if (!tooltip || !anchor) return;
    const gap = 6;
    const edge = 6;
    const anchorRect = anchor.getBoundingClientRect();
    const tooltipRect = tooltip.getBoundingClientRect();
    const placement = String(anchor.dataset?.tooltipPlacement ?? "");
    let left;
    let top;
    if (placement === "above") {
      left = anchorRect.left + ((anchorRect.width - tooltipRect.width) / 2);
      top = anchorRect.top - tooltipRect.height - gap;
      if (top < edge) top = anchorRect.bottom + gap;
    } else {
      left = anchorRect.right + gap;
      top = anchorRect.top + ((anchorRect.height - tooltipRect.height) / 2);
      if (left + tooltipRect.width > window.innerWidth - edge) left = anchorRect.left - gap - tooltipRect.width;
    }
    left = Math.max(edge, Math.min(left, window.innerWidth - tooltipRect.width - edge));
    top = Math.max(edge, Math.min(top, window.innerHeight - tooltipRect.height - edge));
    tooltip.style.left = `${Math.round(left)}px`;
    tooltip.style.top = `${Math.round(top)}px`;
  }
  
  function showControlTooltip(root, anchor) {
    const label = String(anchor?.dataset?.hoverLabel ?? "").trim();
    if (!label) return;
    const tooltip = controlTooltipLayer(root);
    tooltip.textContent = label;
    tooltip.classList.add("is-visible");
    positionControlTooltip(tooltip, anchor);
  }
  
  function hideControlTooltip(remove = false) {
    const tooltip = document.getElementById(CONTROL_TOOLTIP_ID);
    if (!tooltip) return;
    if (remove) tooltip.remove();
    else tooltip.classList.remove("is-visible");
  }
  
  function handTooltipLayer(root) {
    let tooltip = document.getElementById(HAND_TOOLTIP_ID);
    if (!tooltip) {
      tooltip = document.createElement("div");
      tooltip.id = HAND_TOOLTIP_ID;
      tooltip.setAttribute("role", "tooltip");
      document.body.append(tooltip);
    }
    tooltip.dataset.theme = root?.dataset?.theme ?? currentTheme();
    const source = root ? getComputedStyle(root) : null;
    if (source) {
      for (const property of [
        "--dio-hud-panel-strong", "--dio-hud-text", "--dio-hud-line-soft", "--dio-hud-shadow"
      ]) tooltip.style.setProperty(property, source.getPropertyValue(property));
    }
    return tooltip;
  }
  
  function positionHandTooltip(tooltip, anchor) {
    if (!tooltip || !anchor) return;
    const gap = 8;
    const edge = 6;
    const visualControlSize = 30;
    const anchorRect = anchor.getBoundingClientRect();
    const tooltipRect = tooltip.getBoundingClientRect();
  
    // The hand button has a deliberately tall 53x76px click target, while the
    // visible hand control is centered inside it. Anchor the label to a virtual
    // 30x30 control around that visual center, matching Status / Rolls / Initiative
    // instead of using the invisible top edge of the full click target.
    const centerX = anchorRect.left + (anchorRect.width / 2);
    const centerY = anchorRect.top + (anchorRect.height / 2);
    let left = centerX - (tooltipRect.width / 2);
    let top = centerY - (visualControlSize / 2) - tooltipRect.height - gap;
    left = Math.max(edge, Math.min(left, window.innerWidth - tooltipRect.width - edge));
    top = Math.max(edge, Math.min(top, window.innerHeight - tooltipRect.height - edge));
    tooltip.style.left = `${Math.round(left)}px`;
    tooltip.style.top = `${Math.round(top)}px`;
  }
  
  function showHandTooltip(root, anchor) {
    const label = String(anchor?.dataset?.hoverLabel ?? "").trim();
    if (!label) return;
    const tooltip = handTooltipLayer(root);
    tooltip.textContent = label;
    tooltip.classList.add("is-visible");
    positionHandTooltip(tooltip, anchor);
  }
  
  function hideHandTooltip(remove = false) {
    const tooltip = document.getElementById(HAND_TOOLTIP_ID);
    if (!tooltip) return;
    if (remove) tooltip.remove();
    else tooltip.classList.remove("is-visible");
  }
  
  function closePinnedPreviewOnGlobalMiddleClick(event) {
    if (event.button !== 1 || !uiState.tooltipPinned) return;
    event.preventDefault();
    removeEntryPreview(true);
  }
  
  function closePinnedPreviewOnOutsideClick(event) {
    if (!uiState.tooltipPinned) return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (target.closest(`#${TOOLTIP_LAYER_ID} .dio-hud-card-preview`)) return;
    removeEntryPreview(true);
  }
  
  function removeEntryPreview(force = false) {
    if (uiState.tooltipPinned && !force) return;
    uiState.tooltipRequest += 1;
    uiState.tooltipPinned = false;
    document.getElementById(TOOLTIP_LAYER_ID)?.remove();
  }
  
  function tooltipLayer(root) {
    let layer = document.getElementById(TOOLTIP_LAYER_ID);
    if (!layer) {
      layer = document.createElement("div");
      layer.id = TOOLTIP_LAYER_ID;
      layer.addEventListener("click", event => {
        if (event.target.closest?.("[data-command='close-preview']")) removeEntryPreview(true);
      });
      layer.addEventListener("mousedown", event => {
        if (event.button !== 1 || !uiState.tooltipPinned) return;
        event.preventDefault();
        removeEntryPreview(true);
      });
      layer.addEventListener("auxclick", event => {
        if (event.button === 1) event.preventDefault();
      });
      document.body.append(layer);
    }
    layer.dataset.theme = root.dataset.theme ?? currentTheme();
    const source = getComputedStyle(root);
    for (const property of [
      "--dio-hud-panel", "--dio-hud-panel-strong", "--dio-hud-panel-soft", "--dio-hud-text",
      "--dio-hud-muted", "--dio-hud-line", "--dio-hud-line-soft", "--dio-hud-accent", "--dio-hud-shadow"
    ]) layer.style.setProperty(property, source.getPropertyValue(property));
    return layer;
  }
  
  function positionEntryPreview(preview, clientX, clientY) {
    const gap = 14;
    const edge = 8;
    const rect = preview.getBoundingClientRect();
    const roomRight = window.innerWidth - clientX - gap - edge;
    const roomLeft = clientX - gap - edge;
    const roomBelow = window.innerHeight - clientY - gap - edge;
    const roomAbove = clientY - gap - edge;
    const openRight = roomRight >= rect.width || roomRight >= roomLeft;
    const openBelow = roomBelow >= rect.height || roomBelow >= roomAbove;
    const left = openRight ? clientX + gap : clientX - rect.width - gap;
    const top = openBelow ? clientY + gap : clientY - rect.height - gap;
    preview.style.left = `${Math.max(edge, Math.min(left, window.innerWidth - rect.width - edge))}px`;
    preview.style.top = `${Math.max(edge, Math.min(top, window.innerHeight - rect.height - edge))}px`;
    preview.classList.toggle("opens-left", !openRight);
    preview.classList.toggle("opens-above", !openBelow);
  }
  
  function firstText(...values) {
    for (const value of values) {
      if (typeof value === "string" && value.trim()) return value;
    }
    return "";
  }
  
  async function showEntryPreview(root, actor, key, anchor, forcedKind = null, pointer = uiState.pointer) {
    if (uiState.tooltipPinned) return;
    const entry = pinnedEntry(actor, key, forcedKind);
    if (!entry) return;
    const request = ++uiState.tooltipRequest;
    document.getElementById(TOOLTIP_LAYER_ID)?.remove();
    const item = entry.item;
    let chatData = {};
    try { chatData = await item.getChatData?.({ secrets: actor.isOwner }) ?? {}; }
    catch (error) { console.debug(`${MODULE_ID} | getChatData unavailable`, error); }
    if (request !== uiState.tooltipRequest || !anchor.isConnected || !anchor.matches(":hover")) return;
    const labels = item.labels ?? {};
    const labelValue = value => {
      const candidate = value?.label ?? value?.value ?? value ?? "";
      return ["string", "number"].includes(typeof candidate) && String(candidate).trim()
        ? game.i18n.localize(String(candidate)) : "";
    };
    const activation = activityActivation(entry.activity, item);
    const range = labelValue(labels.range
      ?? entry.activity?.range?.value
      ?? entry.activity?.system?.range?.value
      ?? item.system?.range?.value
      ?? "");
    const target = labelValue(labels.target
      ?? entry.activity?.target?.template?.size
      ?? entry.activity?.target?.affects?.count
      ?? entry.activity?.system?.target?.value
      ?? item.system?.target?.value
      ?? "");
    const duration = labelValue(labels.duration
      ?? entry.activity?.duration?.value
      ?? entry.activity?.system?.duration?.value
      ?? item.system?.duration?.value
      ?? "");
    const uses = itemUses(item);
    const identifiedDescription = item.system?.description?.value ?? "";
    const unidentifiedDescription = item.system?.unidentified?.description
      ?? item.system?.description?.unidentified
      ?? identifiedDescription;
    const systemDescription = item.system?.identified === false ? unidentifiedDescription : identifiedDescription;
    const activityDescription = typeof entry.activity?.description === "string"
      ? entry.activity.description
      : firstText(entry.activity?.description?.chatFlavor, entry.activity?.description?.value);
    const rawDescription = firstText(chatData.description?.value, chatData.description, systemDescription, activityDescription);
    let description = "";
    if (rawDescription) {
      try {
        const enrich = foundry.applications?.ux?.TextEditor?.implementation?.enrichHTML ?? globalThis.TextEditor?.enrichHTML;
        description = enrich ? await enrich(String(rawDescription), { async: true, secrets: actor.isOwner, relativeTo: item }) : escapeHTML(String(rawDescription));
      } catch (_error) {
        description = escapeHTML(String(rawDescription));
      }
    }
    const properties = collectionContents(chatData.properties)
      .map(labelValue)
      .filter(Boolean);
    let subtitle = item.type;
    if (item.type === "spell") {
      subtitle = [labels.level, labels.school].filter(Boolean).join(" · ") || item.type;
      properties.push(labelValue(CONFIG.DND5E?.spellSchools?.[item.system?.school]));
      properties.push(labelValue(labels.save), ...collectionContents(labels.components?.all).map(component => labelValue(component?.abbr)));
    } else if (item.type === "weapon") {
      subtitle = labelValue(CONFIG.DND5E?.weaponTypes?.[item.system?.type?.value]) || item.type;
      const weaponProperties = item.system?.properties;
      const propertyEntries = weaponProperties?.entries ? [...weaponProperties.entries()] : Object.entries(weaponProperties ?? {});
      for (const [property, enabled] of propertyEntries) {
        if (enabled) properties.push(labelValue(CONFIG.DND5E?.itemProperties?.[property]));
      }
    } else if (item.type === "consumable") {
      subtitle = labelValue(CONFIG.DND5E?.consumableTypes?.[item.system?.type?.value]) || item.type;
    } else if (item.type === "feat") {
      subtitle = item.system?.requirements || item.type;
    }
    const damage = collectionContents(labels.damages).map(part => [labelValue(part?.formula), labelValue(part?.damageType)].filter(Boolean).join(" ")).filter(Boolean).join("; ");
    const uniqueProperties = [...new Set(properties.filter(Boolean))];
    const preview = document.createElement("aside");
    preview.className = "dio-hud-card-preview";
    preview.innerHTML = `
      <header><img src="${escapeHTML(entry.img)}" alt=""><div><strong>${escapeHTML(entry.name)}</strong><small>${escapeHTML(subtitle)}</small></div><button class="dio-hud-card-close" type="button" data-command="close-preview" aria-label="Close"><i class="fa-solid fa-xmark"></i></button></header>
      <dl class="dio-hud-card-facts">
        <dt>${escapeHTML(localize("DIOHUD.Activation"))}</dt><dd>${escapeHTML(activationTypeLabel(activation, entry.kind, entry.activity?.activation?.value ?? item.system?.activation?.value))}</dd>
        ${range !== "" ? `<dt>${escapeHTML(localize("DIOHUD.Range"))}</dt><dd>${escapeHTML(range)}</dd>` : ""}
        ${target !== "" ? `<dt>${escapeHTML(localize("DIOHUD.Target"))}</dt><dd>${escapeHTML(target)}</dd>` : ""}
        ${duration !== "" ? `<dt>${escapeHTML(localize("DIOHUD.Duration"))}</dt><dd>${escapeHTML(duration)}</dd>` : ""}
        ${labelValue(labels.toHit) ? `<dt>${escapeHTML(localize("DIOHUD.ToHit"))}</dt><dd>${escapeHTML(labelValue(labels.toHit))}</dd>` : ""}
        ${damage ? `<dt>${escapeHTML(localize("DIOHUD.Damage"))}</dt><dd>${escapeHTML(damage)}</dd>` : ""}
        ${uses.max > 0 ? `<dt>${escapeHTML(localize("DIOHUD.Resources"))}</dt><dd>${uses.value}/${uses.max}</dd>` : ""}
      </dl>
      ${uniqueProperties.length ? `<div class="dio-hud-card-properties">${uniqueProperties.map(property => `<span>${escapeHTML(property)}</span>`).join("")}</div>` : ""}
      ${description ? `<div class="dio-hud-card-body">${description}</div>` : ""}`;
    if (request !== uiState.tooltipRequest || !anchor.isConnected || !anchor.matches(":hover")) return;
    tooltipLayer(root).append(preview);
    const currentPointer = uiState.pointer ?? pointer;
    positionEntryPreview(preview, currentPointer.x, currentPointer.y);
  }
  
  function updateExhaustionArcHover(root, level = 0) {
    const safeLevel = Math.max(0, Math.floor(Number(level) || 0));
    uiState.exhaustionHoverLevel = safeLevel;
    for (const step of root.querySelectorAll('.dio-hud-exhaustion-step[data-exhaustion-level]')) {
      const value = Number(step.dataset.exhaustionLevel) || 0;
      step.classList.toggle('is-hover-upto', safeLevel > 0 && value <= safeLevel);
    }
  }
  
  async function showInfoPreview(root, actor, anchor, pointer = uiState.pointer) {
    if (uiState.tooltipPinned) return;
    const request = ++uiState.tooltipRequest;
    document.getElementById(TOOLTIP_LAYER_ID)?.remove();
    const kind = anchor.dataset.infoKind;
    const id = anchor.dataset.infoId;
    let title = anchor.getAttribute("aria-label") || localize("DIOHUD.Information");
    let rawDescription = "";
    let isChangeSummary = false;
    let relativeTo = actor;
    let effect = null;
  
    if (kind === "exhaustion") {
      const level = exhaustionLevel(actor);
      title = `${localize("DIOHUD.Exhaustion.Title")} — ${level}`;
      rawDescription = exhaustionDescription(level);
    } else {
      effect = effectDocumentFromActor(actor, anchor.dataset.effectId, anchor.dataset.effectUuid);
      if (kind === "status") {
        const configured = configuredStatusEffect(id) ?? CONFIG.DND5E?.conditionTypes?.[id];
        // DnD5e status definitions store their full rules text behind `reference`.
        // ActiveEffect5e.fromStatusEffect() resolves that reference into the same
        // @Embed[...] description used by an actually-applied condition, without
        // creating or embedding anything on the Actor.
        if (!effect) {
          try { effect = await ActiveEffect.fromStatusEffect(String(id)); }
          catch (error) { console.debug(`${MODULE_ID} | Unable to build status preview effect`, id, error); }
        }
        title = game.i18n.localize(configured?.name ?? configured?.label ?? effect?.name ?? title);
        rawDescription = effect?.description ?? configured?.description ?? configured?.hint ?? "";
      } else {
        title = effect?.name ?? title;
        rawDescription = effect?.description ?? effect?.system?.description ?? "";
      }
      relativeTo = effect ?? actor;
      if (!rawDescription && effect?.origin) {
        try {
          const origin = await fromUuid(effect.origin);
          rawDescription = origin?.system?.description?.value ?? origin?.description ?? "";
          relativeTo = origin ?? relativeTo;
        } catch (_error) {}
      }
      if (!rawDescription && effect) {
        rawDescription = await changeSummary(effect, collectionContents, escapeHTML);
        isChangeSummary = true;
      }
    }
  
    let description = String(rawDescription ?? "");
    if (description && !isChangeSummary && kind !== "exhaustion") {
      try {
        const enrich = foundry.applications?.ux?.TextEditor?.implementation?.enrichHTML ?? globalThis.TextEditor?.enrichHTML;
        description = enrich ? await enrich(description, { async: true, secrets: actor.isOwner, relativeTo }) : escapeHTML(description);
      } catch (_error) { description = escapeHTML(description); }
    }
    if (request !== uiState.tooltipRequest || !anchor.isConnected || !anchor.matches(":hover")) return;
    const preview = document.createElement("aside");
    preview.className = "dio-hud-card-preview dio-hud-info-preview";
    const durationText = effect?.parent ? effectDurationDisplayText(effect) : "";
    const durationId = effect?.parent && effect?.id ? String(effect.id) : "";
    preview.innerHTML = `<header><div><strong>${escapeHTML(title)}</strong></div><span class="dio-hud-effect-duration" data-dio-effect-duration-id="${escapeHTML(durationId)}" data-dio-effect-duration-uuid="${escapeHTML(effect?.uuid ?? "")}">${escapeHTML(durationText)}</span><button class="dio-hud-card-close" type="button" data-command="close-preview" aria-label="Close"><i class="fa-solid fa-xmark"></i></button></header>
      <div class="dio-hud-card-body">${description || escapeHTML(localize("DIOHUD.NoDescription"))}</div>`;
    tooltipLayer(root).append(preview);
    const currentPointer = uiState.pointer ?? pointer;
    positionEntryPreview(preview, currentPointer.x, currentPointer.y);
  }

  return {
    renderHUD,
    scheduleRender,
    removeHUD,
    initializeAutoPlayerOnReady,
    captureStartupControlledTokens,
    onStartupTokenControl,
    onStartupPointerDown,
    onCanvasPointerUp,
    clearCanvasSelectionIntent,
    onCanvasReady,
    onCanvasTearDown,
    onCombatUpdated,
    rememberCombat,
    forgetCombat,
    applyInterfaceCollision,
    closeStatEditorOnOutsideClick,
    closeSelectionMenusOnOutsideClick,
    closePinnedPreviewOnOutsideClick,
    closePinnedPreviewOnGlobalMiddleClick,
    spellLevelColumns,
    subtractCurrencyWallet,
    addCurrencyWallet,
    consolidateCurrencyWallet,
    currencyWalletCopperTotal,
    renderCurrencyPanel,
    renderItems
  };
}
