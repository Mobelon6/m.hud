import { installChatContrast } from "./chat-contrast.js";
import { installWorldActivityRequests, requestPolicies, policyKey } from "./activity-execution/runtime.js";
import { ACTIVITY_POLICY_DEFAULTS } from "./activity-execution/policy.js";
import { createInfoCardsSubsystem, INFO_CARD_COLOR_LAYOUT_KEYS, INFO_CARD_LAYOUT_DEFAULTS, INFO_CARD_STRING_LAYOUT_KEYS } from "./info-cards/index.js";
import { TURN_INDICATOR_DEFAULTS, TURN_INDICATOR_SETTINGS, createTurnIndicatorOverlay } from "./scene-overlay/turn-indicators.js";
import { MOVEMENT_RULER_DEFAULTS, MOVEMENT_RULER_SETTINGS, createMovementRulerSubsystem } from "./movement-ruler/index.js";
import { createMovementRangeSubsystem } from "./movement-range/index.js";
import { createTokenDistanceSubsystem } from "./token-distance/index.js";
import { createTokenHighlightingSubsystem } from "./token-highlighting/index.js";
import { createTokenHudSubsystem } from "./token-hud/index.js";
import { createMainHudSubsystem } from "./main-hud/index.js";
import { createMainHudState } from "./main-hud/state.js";
import { createWorldRollRevision } from "./roll-revision/runtime.js";
import { createRollRevisionService } from "./roll-revision/service.js";
import { createCombatCarouselSubsystem } from "./combat-carousel/index.js";
import { createTargetingSubsystem, TARGETING_DEFAULTS, TARGETING_SETTINGS } from "./targeting/index.js";
import { createCalendarSync } from "./time/calendar-sync.js";
import { createAreaLifecycle } from "./time/area-lifecycle.js";
import { createTimedCastCompatibility } from "./compat/timed-cast.js";
import { installDnd5eSummonImportCompatibility } from "./compat/dnd5e-summon-import.js";
import { areaActivityMatches, createDnd5eAreaCompatibility } from "./compat/dnd5e-area.js";
import { createSpellPointsResourceAdapter } from "./compat/spell-points.js";
import { createTransitionCompatibility } from "./compat/transition.js";

import { createAreaPreviewTargeting } from "./targeting/area-preview.js";
import { createAreaVolumeGeometry } from "./targeting/area-volume.js";
import { createAttackKindSelector } from "./attack-kind/index.js";

const MODULE_ID = "dio-combat-hud";
const REMOTE_ROLL_SOCKET = `module.${MODULE_ID}`;
const REMOTE_ROLL_REQUEST_TYPE = "remote-roll-request";
const REMOTE_ROLL_RESPONSE_TYPE = "remote-roll-response";
const ROOT_ID = "dio-combat-hud-root";
const TOOLTIP_LAYER_ID = "dio-combat-hud-tooltip-layer";
const HAND_TOOLTIP_ID = "dio-combat-hud-hand-tooltip";
const CONTROL_TOOLTIP_ID = "dio-combat-hud-control-tooltip";
const CUSTOM_DND5E_ID = "custom-dnd5e";
const CUSTOM_DND5E_ACTOR_COUNTERS_SETTING = "actor-counters";
const CUSTOM_DND5E_SELECTED_STATUS_SETTING = "toggle-status-effect-on-selected-tokens";
const INSPIRATION_COUNTER_KEY = "inspiration";
const INSPIRATION_COUNTER_MAX = 5;
const EFFECT_TIMER_FLAG = "effectTimer"; // legacy v34 flag; removed after native-duration migration
const PASSIVE_HUD_DISABLED_FLAG = "passiveHudDisabled";
const EFFECT_EXPIRY_DISABLE_OPTION = "dioCombatHudExpiryDisable";
const HAND_EQUIPMENT_SYNC_OPTION = "dioCombatHudHandEquipmentSync";
const WALLET_CONTAINER_FLAG = "walletContainerId";
const MOVEMENT_TURN_STATE_FLAG = "movementTurnState";
const MOVEMENT_RANGE_HIGHLIGHT_ID = `${MODULE_ID}.movement-range`;
const SPELL_PLACEMENT_RANGE_HIGHLIGHT_ID = `${MODULE_ID}.spell-placement-range`;
const TARGET_RANGE_HIGHLIGHT_COLOR = 0x8FD8FF;
const SPELL_PLACEMENT_RANGE_DEFAULT_COLOR = "#8fd8ff";
const TARGET_DISTANCE_INDICATOR_DEFAULT_COLOR = "#bdefff";
const MOVEMENT_RANGE_DEFAULT_FILL_COLOR = "#D8D8D8";
const MOVEMENT_RANGE_DEFAULT_FILL_OPACITY = 50;
const MOVEMENT_RANGE_DEFAULT_BORDER_COLOR = "#FFFFFF";
const MOVEMENT_RANGE_DEFAULT_BORDER_OPACITY = 30;
const MOVEMENT_RANGE_DEFAULT_CORNER_SMOOTHING = 14;
const EFFECT_TIMER_UNITS = Object.freeze({
  seconds: Object.freeze({ seconds: 1, label: "DIOHUD.Status.Duration.Seconds", rank: 0 }),
  // DnD5e/Foundry can store round-based durations even though the existing HUD
  // editor exposes its historical per-turn choice. Rounds participate in the
  // processing boundary without adding a duplicate duration choice to that editor.
  rounds: Object.freeze({ seconds: 6, label: "DIOHUD.Status.Duration.Rounds", rank: 1, selectable: false }),
  turns: Object.freeze({ seconds: 6, label: "DIOHUD.Status.Duration.Turns", rank: 1 }),
  minutes: Object.freeze({ seconds: 60, label: "DIOHUD.Status.Duration.Minutes", rank: 2 }),
  hours: Object.freeze({ seconds: 3600, label: "DIOHUD.Status.Duration.Hours", rank: 3 }),
  days: Object.freeze({ seconds: 86400, label: "DIOHUD.Status.Duration.Days", rank: 4 }),
  months: Object.freeze({ seconds: 2592000, label: "DIOHUD.Status.Duration.Months", rank: 5 }),
  years: Object.freeze({ seconds: 31536000, label: "DIOHUD.Status.Duration.Years", rank: 6 })
});
const EFFECT_TIMER_MAX_UNIT_SETTING = "effectTimerMaxUnit";
const EFFECT_TIMER_MAX_UNIT_CHOICES = Object.freeze(["seconds", "rounds", "minutes", "hours", "days", "months", "years"]);
const TIMED_EFFECT_SHIFT_RMB_SETTING = "timedEffectShiftRightClick";
const TIMED_EFFECT_SHIFT_RMB_CHOICES = Object.freeze(["none", "decrease", "delete"]);
const TIMED_EFFECT_SHIFT_RMB_LABELS = Object.freeze({
  none: "DIOHUD.Settings.TimedEffectShiftRightClick.Choices.None",
  decrease: "DIOHUD.Settings.TimedEffectShiftRightClick.Choices.Decrease",
  delete: "DIOHUD.Settings.TimedEffectShiftRightClick.Choices.Delete"
});
const CALENDAR_REALTIME_SYNC_SETTING = "syncCalendarWithRealTime";
const CALENDAR_REALTIME_SYNC_OPTION = "dioCombatHudCalendarRealTimeSync";
const REGION_MAINTENANCE_FLAG = "regionMaintenance";
const TIMED_CAST_FLAG = "timedCast";
const TIMED_CAST_STAGE = "dioTimedCastStage";
const INSTANT_REGION_CLEANUP_SETTING = "deleteInstantRegionsAfterDamage";
const TIMED_REGION_CLEANUP_SETTING = "deleteRegionsOnSpellExpiry";
const SUBSYSTEM_SETTINGS_MIGRATION_SETTING = "subsystemSettingsV398Migrated";
const pendingInstantAreaDocuments = new Map();
let instantDamageRollOwners = new WeakMap();
let instantAreaOwners = new WeakMap();
const pendingHudWorkflowTargetCleanups = [];
let hudTargetCycle = 0;
const hudWorkflowTargetCycles = new WeakMap();
const releasingTimedCastActivities = new Set();
const completingTimedCastEffects = new WeakSet();
const startingTimedCasts = new Map();
const timedCastStartChoices = new Map();
const timedCastCompatibility = createTimedCastCompatibility();
const temporaryItemEffectTasks = new Map();
const ACTION_KINDS = ["action", "bonus", "reaction", "special"];
const CURRENCY_KEYS = Object.freeze(["pp", "gp", "ep", "sp", "cp"]);
const CURRENCY_FALLBACKS = Object.freeze({
  pp: Object.freeze({ conversion: 0.1, icon: "systems/dnd5e/icons/currency/platinum.webp" }),
  gp: Object.freeze({ conversion: 1, icon: "systems/dnd5e/icons/currency/gold.webp" }),
  ep: Object.freeze({ conversion: 2, icon: "systems/dnd5e/icons/currency/electrum.webp" }),
  sp: Object.freeze({ conversion: 10, icon: "systems/dnd5e/icons/currency/silver.webp" }),
  cp: Object.freeze({ conversion: 100, icon: "systems/dnd5e/icons/currency/copper.webp" })
});
const CANVAS = Object.freeze({ width: 1180, height: 560 });
const PRESET_COUNT = 5;
const LEGACY_LAYOUT_DEFAULTS = Object.freeze({
  generalOffsetX: 16,
  generalOffsetY: 16,
  generalSize: 100,
  effectSize: 18,
  effectGap: 2,
  actionsOffsetX: -140,
  actionsOffsetY: -145,
  actionsSize: 100,
  actionCellSize: 68,
  actionButtonsOffsetX: 72,
  actionButtonsOffsetY: -145,
  actionButtonsSize: 100,
  spellsOffsetX: 198,
  spellsOffsetY: -82,
  spellsSize: 100,
  spellCellSize: 54,
  itemsOffsetX: 100,
  itemsOffsetY: -242,
  itemsSize: 100
});
const WORLD_LAYOUT_DEFAULTS = Object.freeze({
  generalOffsetX: 16,
  generalOffsetY: 16,
  generalSize: 100,
  effectSize: 18,
  effectGap: 2,
  effectBackplateOpacity: 31,
  effectBackplateColor: "#6D4B27",
  portraitBackingOpacity: 31,
  portraitBackingColor: "#000000",
  portraitFacetWidth: 0.8,
  corner1OuterColor: "#b99a62",
  corner1InnerColor: "#b99a62",
  corner1SolidColor: "#b99a62",
  corner2OuterColor: "#b99a62",
  corner2InnerColor: "#b99a62",
  corner2SolidColor: "#b99a62",
  corner3OuterColor: "#b99a62",
  corner3InnerColor: "#b99a62",
  corner3SolidColor: "#b99a62",
  corner4OuterColor: "#b99a62",
  corner4InnerColor: "#b99a62",
  corner4SolidColor: "#b99a62",
  corner5OuterColor: "#b99a62",
  corner5InnerColor: "#b99a62",
  corner5SolidColor: "#b99a62",
  corner6OuterColor: "#b99a62",
  corner6InnerColor: "#b99a62",
  corner6SolidColor: "#b99a62",
  handIconColor: "#f3ead8",
  statusButtonColor: "#f3ead8",
  initiativeButtonColor: "#f3ead8",
  rollsButtonColor: "#f3ead8",
  shieldColor: "#f3ead8",
  acColor: "#ffffff",
  multiSectorColor: "#6D4B27",
  multiSectorGradientStart: 0,
  multiSectorOpaqueStart: 0,
  multiSectorGradientSharpness: 0,
  multiSectorGradientDirection: "inward",
  coneGradientStart: 0,
  coneOpaqueStart: 0,
  coneGradientSharpness: 0,
  coneGradientDirection: "inward",
  actionsOffsetX: -140,
  actionsOffsetY: -122,
  actionsSize: 100,
  actionCellSize: 68,
  actionButtonsOffsetX: 101,
  actionButtonsOffsetY: 0,
  actionButtonsSize: 100,
  moneyOffsetX: 0,
  moneyOffsetY: 0,
  moneySize: 100,
  spellsOffsetX: 173,
  spellsOffsetY: -78,
  spellsSize: 100,
  spellCellSize: 54,
  spellButtonsOffsetX: 171,
  spellButtonsOffsetY: 0,
  spellButtonsSize: 100,
  itemsOffsetX: 71,
  itemsOffsetY: -241,
  itemsSize: 100,
  itemQuantityIndicatorSize: 100,
  reachabilityAreaColor: SPELL_PLACEMENT_RANGE_DEFAULT_COLOR,
  targetDistanceIndicatorColor: TARGET_DISTANCE_INDICATOR_DEFAULT_COLOR,
  targetDistanceIndicatorSize: 100,
  movementRangeBorderColor: MOVEMENT_RANGE_DEFAULT_BORDER_COLOR,
  movementRangeFillColor: MOVEMENT_RANGE_DEFAULT_FILL_COLOR,
  movementRangeBorderOpacity: MOVEMENT_RANGE_DEFAULT_BORDER_OPACITY,
  movementRangeFillOpacity: MOVEMENT_RANGE_DEFAULT_FILL_OPACITY,
  movementRangeCornerSmoothing: MOVEMENT_RANGE_DEFAULT_CORNER_SMOOTHING,
  targetConfirmationVerticalPosition: 76,
  ...INFO_CARD_LAYOUT_DEFAULTS
});
const LAYOUT_RANGES = Object.freeze({
  generalOffsetX: { min: 0, max: 3840, step: 1 },
  generalOffsetY: { min: 0, max: 2160, step: 1 },
  generalSize: { min: 50, max: 160, step: 5 },
  effectSize: { min: 10, max: 40, step: 1 },
  effectGap: { min: 0, max: 30, step: 1 },
  effectBackplateOpacity: { min: 0, max: 100, step: 1 },
  portraitBackingOpacity: { min: 0, max: 100, step: 1 },
  portraitFacetWidth: { min: 0.1, max: 4, step: 0.1 },
  multiSectorGradientStart: { min: 0, max: 220, step: 1 },
  multiSectorOpaqueStart: { min: 0, max: 220, step: 1 },
  multiSectorGradientSharpness: { min: 0, max: 100, step: 1 },
  coneGradientStart: { min: 0, max: 220, step: 1 },
  coneOpaqueStart: { min: 0, max: 220, step: 1 },
  coneGradientSharpness: { min: 0, max: 100, step: 1 },
  actionsOffsetX: { min: -1600, max: 1600, step: 1 },
  actionsOffsetY: { min: -900, max: 900, step: 1 },
  actionsSize: { min: 50, max: 160, step: 5 },
  actionCellSize: { min: 36, max: 96, step: 2 },
  actionButtonsOffsetX: { min: -800, max: 800, step: 1 },
  actionButtonsOffsetY: { min: -600, max: 600, step: 1 },
  actionButtonsSize: { min: 50, max: 160, step: 5 },
  moneyOffsetX: { min: -800, max: 800, step: 1 },
  moneyOffsetY: { min: -600, max: 600, step: 1 },
  moneySize: { min: 50, max: 160, step: 5 },
  spellsOffsetX: { min: -1600, max: 1600, step: 1 },
  spellsOffsetY: { min: -900, max: 900, step: 1 },
  spellCellSize: { min: 32, max: 84, step: 2 },
  spellsSize: { min: 50, max: 160, step: 5 },
  spellButtonsOffsetX: { min: -800, max: 800, step: 1 },
  spellButtonsOffsetY: { min: -600, max: 600, step: 1 },
  spellButtonsSize: { min: 50, max: 160, step: 5 },
  itemsOffsetX: { min: -1600, max: 1600, step: 1 },
  itemsOffsetY: { min: -900, max: 900, step: 1 },
  itemsSize: { min: 50, max: 160, step: 5 },
  itemQuantityIndicatorSize: { min: 50, max: 160, step: 5 },
  targetDistanceIndicatorSize: { min: 50, max: 200, step: 5 },
  movementRangeBorderOpacity: { min: 0, max: 100, step: 1 },
  movementRangeFillOpacity: { min: 0, max: 100, step: 1 },
  movementRangeCornerSmoothing: { min: 0, max: 50, step: 1 },
  targetConfirmationVerticalPosition: { min: 15, max: 85, step: 1 }
});
const CORNER_COLOR_KEYS = Object.freeze(Array.from({ length: 6 }, (_, index) => {
  const corner = index + 1;
  return [`corner${corner}OuterColor`, `corner${corner}InnerColor`, `corner${corner}SolidColor`];
}).flat());
const BUTTON_COLOR_KEYS = Object.freeze([
  "handIconColor", "statusButtonColor", "initiativeButtonColor",
  "rollsButtonColor", "shieldColor", "acColor"
]);
const CONE_GRADIENT_KEYS = Object.freeze(["coneGradientStart", "coneOpaqueStart", "coneGradientSharpness"]);
const MULTI_SECTOR_GRADIENT_KEYS = Object.freeze(["multiSectorGradientStart", "multiSectorOpaqueStart", "multiSectorGradientSharpness"]);
const STRING_LAYOUT_KEYS = new Set(["coneGradientDirection", "multiSectorGradientDirection", ...INFO_CARD_STRING_LAYOUT_KEYS]);

const PRESET_GROUPS = Object.freeze([
  { key: "general", fields: ["generalOffsetX", "generalOffsetY", "generalSize"] },
  { key: "cornerColors", custom: "cornerColors", wide: true },
  { key: "buttonColors", fields: BUTTON_COLOR_KEYS, wide: true },
  { key: "multiSectorGradient", custom: "multiSectorGradient", wide: true },
  { key: "coneGradient", custom: "coneGradient", wide: true },
  { key: "effects", fields: ["effectSize", "effectGap"] },
  { key: "effectBackplates", fields: ["effectBackplateOpacity", "effectBackplateColor"] },
  { key: "portraitBacking", fields: ["portraitBackingOpacity", "portraitBackingColor"] },
  { key: "portraitGrid", fields: ["portraitFacetWidth"] },
  { key: "actions", fields: ["actionsOffsetX", "actionsOffsetY", "actionsSize", "actionCellSize"] },
  { key: "actionButtons", fields: ["actionButtonsOffsetX", "actionButtonsOffsetY", "actionButtonsSize"] },
  { key: "money", fields: ["moneyOffsetX", "moneyOffsetY", "moneySize"] },
  { key: "spells", fields: ["spellsOffsetX", "spellsOffsetY", "spellsSize", "spellCellSize"] },
  { key: "spellButtons", fields: ["spellButtonsOffsetX", "spellButtonsOffsetY", "spellButtonsSize"] },
  { key: "items", fields: ["itemsOffsetX", "itemsOffsetY", "itemsSize", "itemQuantityIndicatorSize"] },
  { key: "sceneOverlay", fields: ["reachabilityAreaColor", "targetDistanceIndicatorColor", "targetDistanceIndicatorSize", "movementRangeBorderColor", "movementRangeFillColor", "movementRangeBorderOpacity", "movementRangeFillOpacity", "movementRangeCornerSmoothing", "targetConfirmationVerticalPosition"], wide: true }
]);

const COLOR_LAYOUT_KEYS = new Set(["effectBackplateColor", "portraitBackingColor", "multiSectorColor", "reachabilityAreaColor", "targetDistanceIndicatorColor", "movementRangeBorderColor", "movementRangeFillColor", ...INFO_CARD_COLOR_LAYOUT_KEYS, ...CORNER_COLOR_KEYS, ...BUTTON_COLOR_KEYS]);
const BOOLEAN_LAYOUT_KEYS = new Set();
const PERCENT_LAYOUT_KEYS = new Set(["effectBackplateOpacity", "portraitBackingOpacity", "movementRangeBorderOpacity", "movementRangeFillOpacity", "movementRangeCornerSmoothing", "targetConfirmationVerticalPosition"]);

const DEFAULT_LAYOUT = Object.freeze({
  version: 5,
  actions: { action: [], bonus: [], reaction: [], special: [] },
  actionExcluded: { action: [], bonus: [], reaction: [], special: [] },
  items: [],
  containerItems: {},
  resources: [],
  hands: { main: null, off: null }
});

const uiState = createMainHudState();



const remoteRollRequests = new Map();
const handEquipmentReconcileQueues = new Map();
const handEquipmentBootstrappedActors = new WeakSet();
let remoteRollSocketlib = null;
let remoteRollSocketlibRegistered = false;
let remoteRollSocketlibReady = false;
let remoteRollNativeSocketRegistered = false;

const playerActorPickerState = {
  userId: null,
  anchor: null,
  element: null,
  selectedActorIds: new Set(),
  shiftSelecting: false
};

// The player-list actor picker is attached directly to Foundry's native user
// rows. No extra per-user buttons or overlay controls are created.
const playersActorButtonsState = {
  root: null,
  clickHandler: null,
  resizeObserver: null,
  mutationObserver: null,
  transitionHandler: null,
  transitionEndHandler: null,
  geometryRaf: 0,
  followRaf: 0,
  followUntil: 0
};

const hudTargetConfirmationState = {
  app: null,
  scene: null,
  root: null,
  context: null,
  targetHookId: null,
  tokenUpdateHookId: null,
  cachedTargetIds: new Set(),
  cachedTargetPresentation: new Map(),
  manuallyDisabledTargetIds: new Set(),
  suppressedTargetEvents: new Map(),
  history: [],
  renderQueued: false,
  closing: false,
  relationFilter: "all",
  includeUnconscious: true,
  wrapsCorners: true
};

// closeApplicationV2 fires after target-state teardown. Preserve whether a
// target dialog was confirmed or cancelled so the generic HUD-use lifecycle
// does not mistake a successful confirmation for an aborted action.
const hudTargetApplicationResolution = new WeakMap();
const hudTargetTimerHolds = new WeakMap();


let recentGMActorWrite = Promise.resolve();

const movementTurnStates = new Map();
const movementTurnStateWrites = new Map();
const movementUndoSuppression = new Set();

const localize = key => game.i18n.localize(key);
const escapeHTML = value => String(value ?? "")
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;")
  .replaceAll("'", "&#039;");

function estimateHudNumberWidth(value, fontSize) {
  const text = String(value ?? "");
  const size = Math.max(1, Number(fontSize) || 1);
  const perGlyph = Array.from(text).reduce((sum, ch) => {
    if (ch === '1') return sum + 0.42;
    if (ch === '0') return sum + 0.58;
    return sum + 0.54;
  }, 0);
  return Math.max(size * 0.65, (perGlyph * size) + 2);
}

const clone = value => {
  if (globalThis.foundry?.utils?.deepClone) return foundry.utils.deepClone(value);
  return structuredClone(value);
};

function moduleSetting(key, fallback = undefined) {
  try { return game.settings.get(MODULE_ID, key); }
  catch (_error) { return fallback; }
}

const calendarSync = createCalendarSync({
  moduleId: MODULE_ID,
  setting: CALENDAR_REALTIME_SYNC_SETTING,
  option: CALENDAR_REALTIME_SYNC_OPTION,
  moduleSetting,
  collectionContents
});

// Token HUD subsystem ---------------------------------------------------------
const transitionCompatibility = createTransitionCompatibility({
  moduleId: MODULE_ID,
  refreshHud: () => { rerenderCoreTokenHud(); scheduleRender(); }
});
// Foundry hooks stay in main.js with the same order/cadence. The subsystem
// owns only TokenHUD state, DOM adaptation, radial geometry, compatibility
// controls and token resource bars.
const tokenHudSubsystem = createTokenHudSubsystem({
  MODULE_ID,
  clone,
  currentMovementType,
  escapeHTML,
  formatMovementNumber,
  localize,
  moduleSetting,
  movementEntries,
  rollSkill,
  subsystemSettingsCheckboxMarkup,
  subsystemSettingsFooterMarkup,
  decorateTransformation: (app, root) => transitionCompatibility.decorateHud(app, root)
});

const TOKEN_HUD_STEALTHY_FIELDS = tokenHudSubsystem.stealthyFields;
const TOKEN_RESOURCE_SLOT_ORDER = tokenHudSubsystem.resourceSlotOrder;
const tokenHudRadialStates = tokenHudSubsystem.radialStates;

function tokenHudRootElement(app, element) { return tokenHudSubsystem.rootElement(app, element); }
function tokenConfiguredBarAttribute(token, index) { return tokenHudSubsystem.configuredBarAttribute(token, index); }
function tokenConfiguredBarData(token, index) { return tokenHudSubsystem.configuredBarData(token, index); }
function tokenResourceBarData(token, slot) { return tokenHudSubsystem.resourceBarData(token, slot); }
function tokenResourceSlotFromAttribute(attribute) { return tokenHudSubsystem.resourceSlotFromAttribute(attribute); }
function clampTokenHudNumber(value, min, max, fallback = min) { return tokenHudSubsystem.clampNumber(value, min, max, fallback); }
function tokenHudStealthyFieldState(app, spec) { return tokenHudSubsystem.stealthyFieldState(app, spec); }
function tokenHudStealthyValueMasked(actor, kind, passive = false, token = null) { return tokenHudSubsystem.stealthyValueMasked(actor, kind, passive, token); }
async function captureTokenHudStealthyRollPrivacy(rolls, context = {}) { return tokenHudSubsystem.captureStealthyRollPrivacy(rolls, context); }
async function captureTokenHudStealthyPrivacyFromMessage(message) { return tokenHudSubsystem.captureStealthyPrivacyFromMessage(message); }
function scheduleTokenResourceBarLayout(token) { return tokenHudSubsystem.scheduleResourceBarLayout(token); }
function redrawTokenResourceBarsForActor(actor) { return tokenHudSubsystem.redrawResourceBarsForActor(actor); }
function decorateCoreTokenHud(app, element) { return tokenHudSubsystem.decorate(app, element); }
function syncRenderedCoreTokenHudStealthyState() { return tokenHudSubsystem.syncStealthyState(); }
function relayoutRenderedCoreTokenHud() { return tokenHudSubsystem.relayout(); }
function rerenderCoreTokenHud() { return tokenHudSubsystem.rerender(); }
function teardownCoreTokenHudRadial(root, app = null) { return tokenHudSubsystem.teardown(root, app); }

function playerResourceKindAllowed(kind) {
  if (kind === "hp") return moduleSetting("allowPlayerHpResourceEdit", true) !== false;
  if (kind === "sp") return moduleSetting("allowPlayerSpResourceEdit", true) !== false;
  return false;
}

function canUseStatAdjuster(actor, kind = "hp") {
  if (!["hp", "sp"].includes(kind)) return false;
  if (game.user?.isGM) return true;
  const actors = selectedUniqueActors(actor);
  return Boolean(playerResourceKindAllowed(kind) && moduleSetting("allowPlayerResourcePanel", false) && actors.length && actors.every(candidate => candidate?.isOwner));
}

function canEditHudResourceValues(actor, kind = "hp") {
  if (!actor || !["hp", "sp"].includes(kind)) return false;
  if (game.user?.isGM) return true;
  return Boolean(playerResourceKindAllowed(kind) && moduleSetting("allowPlayerHpSpEdit", false) && actor.isOwner);
}

function normalizeHexColor(value, fallback = "#000000") {
  const raw = String(value ?? "").trim();
  if (/^#[0-9a-f]{6}$/i.test(raw)) return raw.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(raw)) return `#${raw[1]}${raw[1]}${raw[2]}${raw[2]}${raw[3]}${raw[3]}`.toLowerCase();
  return String(fallback ?? "#000000").toLowerCase();
}

function clampNumber(value, minimum, maximum, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(Number(minimum ?? number), Math.min(Number(maximum ?? number), number));
}

function colorWithOpacity(color, opacityPercent, fallback = "#000000") {
  const hex = normalizeHexColor(color, fallback);
  const alpha = clampNumber(opacityPercent, 0, 100, 100) / 100;
  const red = Number.parseInt(hex.slice(1, 3), 16);
  const green = Number.parseInt(hex.slice(3, 5), 16);
  const blue = Number.parseInt(hex.slice(5, 7), 16);
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

function normalizeLayoutSettings(source = {}) {
  const normalized = Object.fromEntries(Object.entries(WORLD_LAYOUT_DEFAULTS).map(([key, fallback]) => {
    if (COLOR_LAYOUT_KEYS.has(key)) return [key, normalizeHexColor(source?.[key], String(fallback))];
    if (BOOLEAN_LAYOUT_KEYS.has(key)) return [key, source?.[key] === undefined ? Boolean(fallback) : Boolean(source[key])];
    if (STRING_LAYOUT_KEYS.has(key)) {
      if (key === "coneGradientDirection" || key === "multiSectorGradientDirection") return [key, String(source?.[key] ?? fallback) === "outward" ? "outward" : "inward"];
      return [key, String(source?.[key] ?? fallback)];
    }
    const range = LAYOUT_RANGES[key] ?? {};
    const value = clampNumber(source?.[key], range.min, range.max, Number(fallback));
    return [key, value];
  }));
  // Cone fade boundaries are absolute distances in HUD pixels from the physical
  // apex. Keeping the second boundary at or beyond the first makes the fade interval
  // deterministic and lets values such as 30 -> 100 mean exactly 70 px of feathering.
  normalized.coneOpaqueStart = Math.max(normalized.coneGradientStart, normalized.coneOpaqueStart);
  return normalized;
}

function activePresetId() {
  const value = String(moduleSetting("activePreset", "preset1") ?? "preset1");
  return /^preset[1-5]$/.test(value) ? value : "preset1";
}

function layoutSettings() {
  const presets = moduleSetting("layoutPresets", {}) ?? {};
  const visual = normalizeLayoutSettings(presets[activePresetId()] ?? WORLD_LAYOUT_DEFAULTS);
  return {
    ...visual,
    targetDistanceIndicatorEnabled: Boolean(moduleSetting("targetDistanceIndicatorEnabled", true)),
    rulerDragDistanceIndicatorEnabled: Boolean(moduleSetting("rulerDragDistanceIndicatorEnabled", true)),
    tokenDragDistanceIndicatorEnabled: Boolean(moduleSetting("tokenDragDistanceIndicatorEnabled", true)),
    tokenHoverDistanceIndicatorEnabled: Boolean(moduleSetting("tokenHoverDistanceIndicatorEnabled", true))
  };
}

function legacyLayoutSettings() {
  return Object.fromEntries(Object.entries(LEGACY_LAYOUT_DEFAULTS).map(([key, fallback]) => {
    const value = Number(moduleSetting(key, fallback));
    return [key, Number.isFinite(value) ? value : fallback];
  }));
}

function migrateLegacyLayoutToPreset(legacy = legacyLayoutSettings()) {
  const isLegacyDefault = Object.entries(LEGACY_LAYOUT_DEFAULTS).every(([key, fallback]) => Number(legacy[key]) === Number(fallback));
  if (isLegacyDefault) return normalizeLayoutSettings(WORLD_LAYOUT_DEFAULTS);
  const actionScale = Math.max(0.01, Number(legacy.actionsSize) / 100 || 1);
  const baseActionWidth = (2 * Number(legacy.actionCellSize || 68)) + 7 + 20;
  const actionCenterX = Number(legacy.actionsOffsetX) + (baseActionWidth * actionScale / 2);
  const relativeActionButtonsX = (Number(legacy.actionButtonsOffsetX) - actionCenterX) / actionScale;
  const relativeActionButtonsY = (Number(legacy.actionButtonsOffsetY) - Number(legacy.actionsOffsetY)) / actionScale;
  return normalizeLayoutSettings({
    ...legacy,
    actionButtonsOffsetX: Number.isFinite(relativeActionButtonsX) ? relativeActionButtonsX : WORLD_LAYOUT_DEFAULTS.actionButtonsOffsetX,
    actionButtonsOffsetY: Number.isFinite(relativeActionButtonsY) ? relativeActionButtonsY : WORLD_LAYOUT_DEFAULTS.actionButtonsOffsetY,
    spellButtonsOffsetX: WORLD_LAYOUT_DEFAULTS.spellButtonsOffsetX,
    spellButtonsOffsetY: WORLD_LAYOUT_DEFAULTS.spellButtonsOffsetY,
    spellButtonsSize: WORLD_LAYOUT_DEFAULTS.spellButtonsSize
  });
}

async function ensureLayoutPresets() {
  const stored = moduleSetting("layoutPresets", {}) ?? {};
  if (stored && Object.keys(stored).length) return stored;
  const first = migrateLegacyLayoutToPreset();
  const presets = {};
  for (let i = 1; i <= PRESET_COUNT; i += 1) presets[`preset${i}`] = clone(i === 1 ? first : WORLD_LAYOUT_DEFAULTS);
  await game.settings.set(MODULE_ID, "layoutPresets", presets);
  await game.settings.set(MODULE_ID, "activePreset", "preset1");
  return presets;
}

async function migrateStatusBackplateDefaultColor() {
  if (!game.user?.isGM) return;
  const stored = moduleSetting("layoutPresets", {}) ?? {};
  if (!stored || !Object.keys(stored).length) return;
  const presets = clone(stored);
  let changed = false;
  for (const values of Object.values(presets)) {
    if (!values || typeof values !== "object") continue;
    // 0.2.295 and earlier used black as the untouched default. Preserve any
    // deliberately customised colour while migrating the former default to the
    // new brown status-zone colour.
    if (normalizeHexColor(values.effectBackplateColor, "#000000") !== "#000000") continue;
    values.effectBackplateColor = "#6D4B27";
    changed = true;
  }
  if (changed) await game.settings.set(MODULE_ID, "layoutPresets", presets);
}

function coreUIScale() {
  try {
    const raw = Number(game.settings.get("core", "uiConfig")?.uiScale ?? 1);
    if (!Number.isFinite(raw) || raw <= 0) return 1;
    return raw > 10 ? raw / 100 : raw;
  } catch (_error) {
    return 1;
  }
}

function positionedStyle(x, y, size = 100, extra = {}) {
  const values = {
    "--dio-pos-x": `${x}px`,
    "--dio-pos-y": `${y}px`,
    "--dio-panel-scale": String(size / 100),
    ...extra
  };
  return Object.entries(values).map(([key, value]) => `${key}:${value}`).join(";");
}

function collectionContents(collection) {
  if (!collection) return [];
  if (Array.isArray(collection)) return collection;
  if (Array.isArray(collection.contents)) return collection.contents;
  if (typeof collection.values === "function") return Array.from(collection.values());
  return Object.values(collection);
}

function normalizedCompatibilityName(value) {
  return String(value ?? "").trim().replace(/^@+/, "").toLocaleLowerCase();
}

function customDnd5eIsActive() {
  return Boolean(game.modules?.get?.(CUSTOM_DND5E_ID)?.active);
}

function customDnd5eWorldActorCounters() {
  if (!customDnd5eIsActive()) return {};
  try {
    return game.settings.get(CUSTOM_DND5E_ID, CUSTOM_DND5E_ACTOR_COUNTERS_SETTING) ?? {};
  } catch (_error) {
    return {};
  }
}

function customDnd5eActorCounterDefinitions(actor) {
  if (!actor || !customDnd5eIsActive()) return [];
  const definitions = new Map();
  const worldCounters = customDnd5eWorldActorCounters();
  for (const [key, definition] of Object.entries(worldCounters)) {
    if (!definition || typeof definition !== "object" || definition.type !== "number") continue;
    if (Array.isArray(definition.actorTypes) && definition.actorTypes.length && !definition.actorTypes.includes(actor.type)) continue;
    definitions.set(String(key), { key: String(key), definition, source: "world" });
  }

  const actorCounters = actor.getFlag?.(CUSTOM_DND5E_ID, "counters") ?? {};
  for (const [key, definition] of Object.entries(actorCounters)) {
    // Values of world counters also live below flags.custom-dnd5e.counters, but
    // only actor-local counter definitions contain their own type metadata.
    if (!definition || typeof definition !== "object" || definition.type !== "number") continue;
    definitions.set(String(key), { key: String(key), definition, source: "actor" });
  }
  return [...definitions.values()];
}

function customDnd5eInspirationCounter(actor, spender = game.user) {
  if (!hudActorCanRead(actor) || !customDnd5eIsActive()) return null;
  const aliases = new Set(["inspiration", "вдохновение"]);
  const candidates = customDnd5eActorCounterDefinitions(actor)
    .map(candidate => {
      const keyName = normalizedCompatibilityName(candidate.key);
      const labelName = normalizedCompatibilityName(candidate.definition?.label);
      let score = 0;
      if (keyName === INSPIRATION_COUNTER_KEY) score = 100;
      else if (aliases.has(labelName)) score = 80;
      return { ...candidate, score };
    })
    .filter(candidate => candidate.score > 0)
    .sort((a, b) => b.score - a.score || a.key.localeCompare(b.key));

  let match = candidates[0] ?? null;
  if (!match) {
    // A known but inapplicable definition must not turn into a permissive
    // legacy counter simply because it was not selected.
    const worldDefinition = customDnd5eWorldActorCounters()[INSPIRATION_COUNTER_KEY];
    const actorDefinition = actor.getFlag?.(CUSTOM_DND5E_ID, "counters")?.[INSPIRATION_COUNTER_KEY];
    if (worldDefinition || actorDefinition?.type || !actor.isOwner) return null;
    const directValue = actor.getFlag?.(CUSTOM_DND5E_ID, `counters.${INSPIRATION_COUNTER_KEY}.value`);
    if (typeof directValue === "undefined") return null;
    match = { key: INSPIRATION_COUNTER_KEY, definition: {}, source: "direct", score: 100 };
  }

  const role = Number(spender?.role ?? 0);
  if (role < Number(match.definition?.viewRole ?? 1)) return null;
  const property = `counters.${match.key}.value`;
  const rawValue = actor.getFlag?.(CUSTOM_DND5E_ID, property) ?? 0;
  const numericValue = Number(rawValue);
  const value = Number.isFinite(numericValue) ? numericValue : 0;
  const editRole = Number(match.definition?.editRole ?? 1);
  const canSpend = Boolean(actor.isOwner && role >= editRole);
  const canEdit = canSpend && (game.user?.isGM || moduleSetting("allowPlayerInspirationEdit", true) !== false);
  return {
    key: match.key,
    property,
    value,
    canSpend,
    canEdit,
    label: String(match.definition?.label ?? "Inspiration")
  };
}

async function changeCustomDnd5eInspiration(actor, delta) {
  const captured = customDnd5eInspirationCounter(actor);
  if (!resourceActorCanWrite(actor) || !captured?.canEdit) return false;
  return queueActorLayoutOperation(actor, async () => {
    if (!resourceActorCanWrite(actor)) return false;
    const counter = customDnd5eInspirationCounter(actor);
    if (counter?.property !== captured.property || !counter?.canEdit) return false;
    const current = Math.max(0, Math.trunc(Number(counter.value) || 0));
    const next = Math.max(0, Math.min(INSPIRATION_COUNTER_MAX, current + Math.sign(delta)));
    if (next === current) return false;
    await actor.setFlag(CUSTOM_DND5E_ID, counter.property, next);
    return true;
  });
}

async function adjustCustomDnd5eInspiration(actor, delta) {
  const numeric = Number(delta);
  if (!Number.isFinite(numeric) || !numeric) return false;
  return changeCustomDnd5eInspiration(actor, numeric);
}

let rollRevisionAcceptance = null;
let worldRollRevision = null;

function renderWorldRevision(message, root) {
  if (!worldRollRevision || rollRevisionAcceptance) return;
  try { worldRollRevision.renderChat(message, root); }
  catch (error) { console.warn(MODULE_ID + " | Roll card", error); }
}

function refreshWorldRollCards() {
  if (!worldRollRevision) return;
  worldRollRevision.refresh();
  for (const root of document.querySelectorAll(".chat-message[data-message-id]")) {
    const message = game.messages.get(root.dataset.messageId);
    if (message) renderWorldRevision(message, root);
  }
}

function startWorldRollRevision() {
  if (worldRollRevision) return;
  try {
    worldRollRevision = createWorldRollRevision(globalThis, {
      queueActor: queueActorLayoutOperation, canWriteActor: resourceActorCanWrite,
      readCounter: customDnd5eInspirationCounter,
      enabled: () => !rollRevisionAcceptance && moduleSetting("rollRevisionEnabled", true)
    });
    // The core hook fires before DnD5e replaces .message-content.
    Hooks.on("dnd5e.renderChatMessage", renderWorldRevision);
    Hooks.on("renderChatMessageHTML", (message, root) => {
      requestAnimationFrame(() => {
        if (!root.querySelector?.(".dio-roll-revision-controls, .dio-confirm-box")) renderWorldRevision(message, root);
      });
    });
    Hooks.on("deleteChatMessage", message => worldRollRevision.forget(message));
    refreshWorldRollCards();
  } catch (error) { console.warn(MODULE_ID + " | Roll revision unavailable", error); }
}

// Explicit, temporary acceptance entry. Never called by ready or init.
// Only the designated owned Actor in a disposable, native-check test world.
function installRollRevisionAcceptance(actor, { disposableWorld = false } = {}) {
  const user = game.user;
  const safe = () => disposableWorld === true && game.ready === true && game.user === user &&
    Number(game.release?.generation) === 14 && game.system?.id === "dnd5e" &&
    ["5.3.3", "6.0.5"].includes(game.system.version) &&
    game.modules?.get?.(CUSTOM_DND5E_ID)?.active === true &&
    [...game.modules.values()].every(m => !m.active || [MODULE_ID, CUSTOM_DND5E_ID].includes(m.id)) &&
    !game.combats?.some(c => c.started) && resourceActorCanWrite(actor) && actor?.isOwner === true;
  if (rollRevisionAcceptance || !safe() || !customDnd5eInspirationCounter(actor))
    throw Error("Roll Revision acceptance requires a disposable world, designated owned Actor, and only HUD + Custom D&D5e");
  const dice = foundry.dice, terms = dice.terms;
  const service = createRollRevisionService({
    classes: { Roll: dice.Roll, RollTerm: terms.RollTerm, D20Roll: CONFIG.Dice.D20Roll,
      D20Die: CONFIG.Dice.D20Die, NumericTerm: terms.NumericTerm, OperatorTerm: terms.OperatorTerm, Die: terms.Die },
    currentUser: () => game.user, lookupMessage: id => game.messages.get(id), listMessages: () => game.messages.values(),
    systemVersion: () => game.system.version,
    verifyContext: ctx => safe() && ctx.actor === actor && ["check", "skill", "tool"].includes(ctx.category) ? "acceptance-native-check" : null,
    queueActor: queueActorLayoutOperation, canWriteActor: a => a === actor && safe(),
    readCounter: a => a === actor && safe() ? customDnd5eInspirationCounter(a) : null,
    drawDie: () => new dice.Roll("1d20").evaluate({ allowInteractive: false }),
    localize, document,
    onError: ({stage}) => console.warn(MODULE_ID + " | Roll Revision acceptance: " + stage),
    onOutcome: state => {
      if (state !== "completed") ui.notifications?.warn(["uncertain", "blocked"].includes(state)
        ? localize("DIOHUD.RollRevision.Uncertain") : localize("DIOHUD.RollRevision.Unavailable"));
    }
  });
  const hook = Hooks.on("renderChatMessageHTML", (message, html) => { service.renderChat(message, html); });
  const entry = { actor, service };
  rollRevisionAcceptance = entry;
  worldRollRevision?.refresh();
  return Object.freeze({ dispose() {
    if (rollRevisionAcceptance !== entry || !service.dispose()) return false;
    Hooks.off("renderChatMessageHTML", hook);
    rollRevisionAcceptance = null;
    refreshWorldRollCards();
    scheduleRender();
    return true;
  } });
}

async function useCustomDnd5eInspiration(actor, event) {
  const counter = customDnd5eInspirationCounter(actor);
  if (!resourceActorCanWrite(actor) || !counter?.canSpend) return false;
  const service = rollRevisionAcceptance?.actor === actor ? rollRevisionAcceptance.service : worldRollRevision;
  if (!service) {
    ui.notifications?.warn(localize("DIOHUD.RollRevision.Unavailable"));
    return false;
  }
  if (counter.value <= 0) {
    ui.notifications?.info(localize("DIOHUD.InspirationCounter.Empty"));
    return false;
  }
  if (service.busy()) return false;
  const picked = service.pickCard ? await service.pickCard(actor, event) : undefined;
  if (service.pickCard && !picked) return false;
  uiState.inspirationBusyActorId = actor.id;
  scheduleRender();
  try { return (await service.inspire(actor, picked)).state === "completed"; }
  finally {
    if (uiState.inspirationBusyActorId === actor.id) uiState.inspirationBusyActorId = null;
    scheduleRender();
  }
}

function renderCustomDnd5eInspiration(actor) {
  const counter = customDnd5eInspirationCounter(actor);
  if (!counter) return "";
  const value = Math.max(0, Math.trunc(Number(counter.value) || 0));
  const open = uiState.inspirationControlsActorId === actor.id;
  const busy = uiState.inspirationBusyActorId === actor.id;
  const editable = counter.canEdit && !busy;
  const spendable = counter.canSpend && !busy && (rollRevisionAcceptance?.actor === actor || moduleSetting("rollRevisionEnabled", true));
  const tooltip = game.i18n.format("DIOHUD.InspirationCounter.Tooltip", { value });
  const hoverLabel = localize("DIOHUD.InspirationCounter.Label");
  return `<div class="dio-hud-inspiration${open ? " is-adjusting" : ""}${editable ? "" : " is-readonly"}" data-inspiration-counter data-counter-key="${escapeHTML(counter.key)}">
    <button class="dio-hud-inspiration-adjust dio-hud-inspiration-minus" type="button" data-command="adjust-inspiration" data-delta="-1" aria-label="${escapeHTML(localize("DIOHUD.InspirationCounter.Decrease"))}"${editable && value > 0 ? "" : " disabled"}>−</button>
    <button class="dio-hud-inspiration-value dio-hud-control-tooltip" type="button" data-command="use-inspiration" data-hover-label="${escapeHTML(hoverLabel)}" aria-label="${escapeHTML(tooltip)}"${spendable ? "" : " disabled"}><i class="dio-hud-inspiration-d20 fa-solid fa-dice-d20" aria-hidden="true"></i><span>${escapeHTML(value)}</span></button>
    <button class="dio-hud-inspiration-adjust dio-hud-inspiration-plus" type="button" data-command="adjust-inspiration" data-delta="1" aria-label="${escapeHTML(localize("DIOHUD.InspirationCounter.Increase"))}"${editable && value < INSPIRATION_COUNTER_MAX ? "" : " disabled"}>+</button>
  </div>`;
}

function hudActorCanRead(actor) {
  return Boolean(actor && (game.user?.isGM || actor.isOwner || actor.testUserPermission?.(game.user, "OBSERVER")));
}

function hudTokenCanRead(token) {
  return Boolean(hudActorCanRead(token?.actor) && (game.user?.isGM ||
    (token.actor.isOwner && token.isOwner !== false && !token.document?.hidden && token.visible !== false)));
}

function controlledActorTokens() {
  return collectionContents(canvas?.tokens?.controlled).filter(hudTokenCanRead);
}

// Combat can reference a different Scene or an Actor without a Token.
// Capture the actual documents, without borrowing a Canvas placeable.
function hudCombatTarget(combat, combatant) {
  if (!combatant || !combat) return null;
  const tokenId = combatant.tokenId;
  const sceneId = combatant.sceneId ?? combatant.token?.parent?.id ?? combat.scene?.id;
  const tokenDocument = tokenId && sceneId ? game.scenes?.get?.(sceneId)?.tokens?.get?.(tokenId) ?? null : null;
  if (tokenId && !tokenDocument) return null;
  const actor = tokenDocument ? tokenDocument.actor : combatant.actor;
  const target = { actor, token: null, tokenDocument, combat, combatant };
  return hudTargetCanExecute(target) ? target : null;
}

// Check the captured document, not whichever Actor or Token the HUD displays now.
// A deleted/recreated document with the same id is not the captured document.
function hudTargetCanExecute(target) {
  const { actor, token, tokenDocument, combat, combatant } = target ?? {};
  if (!actor || (!game.user?.isGM && !actor.isOwner)) return false;
  if (!actor.isToken && game.actors?.get?.(actor.id) !== actor) return false;
  if (combatant) {
    if (!combat || game.combats?.get?.(combat.id) !== combat ||
        !collectionContents(combat.combatants).includes(combatant) || combatant.actor !== actor) return false;
    if ((combatant.tokenId ?? null) !== (tokenDocument?.id ?? null)) return false;
    if (tokenDocument && (combatant.sceneId ?? combatant.token?.parent?.id ?? combat.scene?.id) !== tokenDocument.parent?.id) return false;
  }
  if (tokenDocument) {
    const scene = tokenDocument.parent;
    if (!scene || game.scenes?.get?.(scene.id) !== scene ||
        scene.tokens?.get?.(tokenDocument.id) !== tokenDocument || tokenDocument.actor !== actor) return false;
    if (!game.user?.isGM && (tokenDocument.hidden || tokenDocument.isOwner === false)) return false;
    if (!token) return true;
    if (token.document !== tokenDocument) return false;
  }
  if (!token) return !actor.isToken;
  if (token.actor !== actor || !hudTokenCanRead(token)) return false;
  const document = token.document;
  const scene = document?.parent;
  if (scene?.tokens) {
    if (game.scenes?.get?.(scene.id) !== scene || scene.tokens.get(document.id) !== document) return false;
    return document.actor === actor && document.object === token;
  }
  return collectionContents(canvas?.tokens?.placeables).includes(token);
}

function isDnd5eGroupActor(actor) {
  return Boolean(actor && (actor.type === "group" || actor.system?.isGroup === true));
}

function groupActorMemberActors(groupActor) {
  if (!isDnd5eGroupActor(groupActor)) return [];
  const seen = new Set();
  const members = collectionContents(groupActor.system?.members);
  return members.flatMap(member => {
    let actor = member?.actor ?? null;
    if (typeof actor === "string") actor = game.actors?.get?.(actor) ?? null;
    if (!actor?.id || isDnd5eGroupActor(actor) || seen.has(actor.id)) return [];
    seen.add(actor.id);
    return [actor];
  });
}

function groupActorSourceEntry(groupActor, token = null) {
  if (!isDnd5eGroupActor(groupActor) || !hudActorCanRead(groupActor)) return null;
  return {
    // Group HUD identity belongs to the Actor, not to one scene-specific Token.
    // A Token is optional Canvas context only, so this id stays stable across scenes.
    id: `group-source:${String(groupActor.id)}`,
    actor: groupActor,
    document: token?.document ?? null,
    texture: token?.texture ?? token?.document?.texture ?? null,
    combatant: token?.combatant ?? null,
    controlled: Boolean(token?.controlled),
    isOwner: token ? (token.isOwner ?? groupActor.isOwner) : groupActor.isOwner,
    _dioGroupSource: true,
    _dioGroupSourceToken: token ?? null,
    _dioToken: token ?? null
  };
}

function groupActorMemberEntries(groupActor, sourceToken = null) {
  if (!isDnd5eGroupActor(groupActor)) return [];
  // Main HUD exposes full Actor details; Info Cards apply their own LIMITED-name policy.
  return groupActorMemberActors(groupActor).filter(hudActorCanRead).map((actor, index) => {
    const sceneToken = actorSceneToken(actor);
    return {
      // Member focus is Actor-based as well. Scene changes may replace every Token id,
      // but they do not change which Actor is a member of this Group Actor.
      id: `group-member:${String(groupActor.id)}:${actor.id}`,
      actor,
      document: sceneToken?.document ?? null,
      texture: sceneToken?.texture ?? sceneToken?.document?.texture ?? null,
      combatant: sceneToken?.combatant ?? null,
      controlled: Boolean(sceneToken?.controlled),
      isOwner: sceneToken ? sceneToken.isOwner : actor.isOwner,
      _dioGroupMember: true,
      _dioGroupMemberIndex: index,
      _dioGroupSourceToken: sourceToken ?? null,
      _dioToken: sceneToken ?? null
    };
  });
}

function groupActorModeEntries(groupActor, sourceToken = null) {
  const source = groupActorSourceEntry(groupActor, sourceToken);
  if (!source) return [];
  return [source, ...groupActorMemberEntries(groupActor, sourceToken)];
}

function groupTokenModeEntries(token) {
  return groupActorModeEntries(token?.actor, token ?? null);
}

function groupTokenModeSource(entries = []) {
  return collectionContents(entries).find(entry => entry?._dioGroupSource) ?? null;
}

function groupTokenModeActive() {
  return Boolean(groupTokenModeSource(activeHudGroupEntries()));
}

function manualGroupEntryId(actorId) {
  return `actor:${String(actorId ?? "")}`;
}

function manualActorGroupActors() {
  const ids = Array.isArray(uiState.manualGroupActorIds) ? uiState.manualGroupActorIds : [];
  const seen = new Set();
  return ids.flatMap(id => {
    const key = String(id ?? "");
    if (!key || seen.has(key)) return [];
    seen.add(key);
    const actor = game.actors?.get?.(key);
    return hudActorCanRead(actor) ? [actor] : [];
  });
}

function manualActorGroupEntries() {
  return manualActorGroupActors().map(actor => {
    const token = actorSceneToken(actor);
    return {
      id: manualGroupEntryId(actor.id),
      actor,
      document: token?.document ?? null,
      texture: token?.texture ?? null,
      combatant: token?.combatant ?? null,
      controlled: Boolean(token?.controlled),
      isOwner: token ? token.isOwner : actor.isOwner,
      _dioManualGroup: true,
      _dioToken: token ?? null
    };
  });
}

function manualActorGroupActive() {
  return manualActorGroupActors().length > 1;
}

function hudGroupEntryToken(entry) {
  if (!entry) return null;
  if (entry._dioManualGroup || entry._dioGroupMember || entry._dioGroupSource) return entry._dioToken ?? null;
  return entry;
}

function multiPortraitEntryName(entry) {
  const token = hudGroupEntryToken(entry);
  return String(token?.document?.name ?? token?.name ?? entry?.document?.name ?? entry?.actor?.name ?? "").trim();
}

function stickyCanvasGroupEntries() {
  const ids = Array.isArray(uiState.stickyCanvasGroupIds) ? uiState.stickyCanvasGroupIds.map(String).filter(Boolean) : [];
  if (!ids.length) return [];
  return ids.map(id => controlledTokenById(id)).filter(hudTokenCanRead);
}

function activeHudGroupEntries() {
  if (uiState.autoHudCombatContext) return [];
  if (uiState.manualGroupActorIds?.length) return manualActorGroupEntries();

  // Explicit actor selection normally suppresses Canvas multi-selection. A Group Actor
  // is the exception: its canonical HUD is always the dedicated group composition.
  if (uiState.manualActorId) {
    const manualActor = game.actors?.get?.(uiState.manualActorId) ?? null;
    return isDnd5eGroupActor(manualActor)
      ? groupActorModeEntries(manualActor, actorSceneToken(manualActor))
      : [];
  }

  if (uiState.autoHudTokenId) {
    const token = controlledTokenById(uiState.autoHudTokenId);
    return hudTokenCanRead(token) ? [token] : [];
  }

  // Shift-selection from portrait segments intentionally keeps the original
  // multi-token composition visible even after one of its Tokens is released.
  // Selection highlighting then reflects the live controlled state without
  // making a deselected portrait disappear from the HUD.
  const portraitContext = uiState.portraitSceneSelectionContext;
  if (portraitContext?.mode === "tokens" && Array.isArray(portraitContext.tokenIds)) {
    const entries = portraitContext.tokenIds.map(id => controlledTokenById(id)).filter(hudTokenCanRead);
    return entries;
  }

  const controlled = controlledActorTokens().filter(token => !uiState.startupIgnoreControlledTokens ||
    !uiState.startupIgnoredControlledTokenIds.has(String(token.id ?? token.document?.id ?? "")));
  if (controlled.length === 1 && isDnd5eGroupActor(controlled[0].actor)) return groupTokenModeEntries(controlled[0]);
  if (controlled.length) return controlled;

  const sticky = game.settings.get(MODULE_ID, "keepLast")
    ? stickyCanvasGroupEntries().filter(token => !uiState.startupIgnoreControlledTokens ||
      !uiState.startupIgnoredControlledTokenIds.has(String(token.id ?? token.document?.id ?? ""))) : [];
  if (sticky.length === 1 && isDnd5eGroupActor(sticky[0].actor)) return groupTokenModeEntries(sticky[0]);
  if (sticky.length) return sticky;

  // Scene changes invalidate scene-local Token ids. If the HUD still owns a Group Actor,
  // rebuild the same group composition directly from Actor.system.members instead of
  // degrading the Group Actor into the normal solo-character HUD.
  const actor = game.settings.get(MODULE_ID, "keepLast") && isDnd5eGroupActor(uiState.actor)
    ? uiState.actor
    : (game.settings.get(MODULE_ID, "keepLast") && isDnd5eGroupActor(uiState.lastActor) ? uiState.lastActor : null);
  return actor ? groupActorModeEntries(actor, actorSceneToken(actor)) : [];
}

function hudGroupEntryById(entryId, entries = activeHudGroupEntries()) {
  const wanted = String(entryId ?? "");
  if (!wanted) return null;
  return collectionContents(entries).find(entry => String(entry?.id ?? entry?.document?.id ?? "") === wanted) ?? null;
}

function selectedTokenTargets(fallbackActor = uiState.actor) {
  if (uiState.hudCanvasChanging) return [];
  if (uiState.autoHudCombatContext) {
    const target = uiState.autoHudCombatContext;
    return hudTargetCanExecute(target) ? [target] : [];
  }
  const groupEntries = activeHudGroupEntries();
  const focused = activeMultiFocusToken(groupEntries);
  // A stale click on the last rendered focused portrait cannot become a group
  // command merely because its member was deleted or lost permission.
  if (uiState.multiFocusTokenId && (!focused?.actor || focused._dioGroupSource)) return [];
  if (focused?.actor && !focused._dioGroupSource) {
    const target = { token: hudGroupEntryToken(focused), actor: focused.actor };
    return hudTargetCanExecute(target) ? [target] : [];
  }
  // Commands follow the displayed composition, not the live Canvas selection.
  // Group source is an aggregate Actor, not an additional creature target.
  const entries = groupTokenModeSource(groupEntries)
    ? groupEntries.filter(entry => entry?._dioGroupMember && entry.actor)
    : groupEntries;
  if (groupEntries.length) {
    return entries.filter(entry => entry?.actor)
      .map(entry => ({ token: hudGroupEntryToken(entry), actor: entry.actor }))
      .filter(hudTargetCanExecute);
  }
  if (uiState.manualActorId) {
    const manualActor = game.actors?.get?.(uiState.manualActorId);
    const target = { token: actorSceneToken(manualActor), actor: manualActor };
    return hudTargetCanExecute(target) && !isDnd5eGroupActor(manualActor) ? [target] : [];
  }
  if (uiState.autoHudTokenId || uiState.manualGroupActorIds?.length || uiState.portraitSceneSelectionContext?.mode === "tokens") return [];
  if (!fallbackActor || isDnd5eGroupActor(fallbackActor)) return [];
  const token = uiState.token;
  // Never send a different Actor's Token as context. A synthetic Actor must
  // retain its own concrete Token; a world Actor can be used without one.
  const target = { token: sameHudActor(token?.actor, fallbackActor) ? token : null, actor: fallbackActor };
  return hudTargetCanExecute(target) ? [target] : [];
}

function controlledTokenById(tokenId) {
  if (!tokenId) return null;
  return canvas?.tokens?.get?.(tokenId)
    ?? collectionContents(canvas?.tokens?.placeables).find(token => (token?.id ?? token?.document?.id) === tokenId)
    ?? null;
}

function activeMultiFocusToken(tokens = activeHudGroupEntries()) {
  if (!uiState.multiFocusTokenId) return null;
  return collectionContents(tokens).find(token => (token?.id ?? token?.document?.id) === uiState.multiFocusTokenId) ?? null;
}

function sameHudActor(left, right) {
  // Synthetic Actors may share a base Actor id. Only document identity or full UUID
  // identifies the actual Actor whose data the HUD displays.
  return Boolean(left && right && (left === right || (left.uuid && left.uuid === right.uuid)));
}

function actorSceneToken(actor) {
  if (!actor) return null;
  const tokens = collectionContents(canvas?.tokens?.placeables).filter(token => sameHudActor(token?.actor, actor) && hudTokenCanRead(token));
  const controlled = tokens.filter(token => token.controlled);
  if (controlled.length === 1) return controlled[0];
  return tokens.length === 1 ? tokens[0] : null;
}

function resetHudPopovers() {
  uiState.statEditor = null;
  uiState.movementMenu = false;
  uiState.statusMenu = false;
  uiState.statusMenuAnchor = null;
  uiState.statusDurationEditor = null;
  uiState.rollPanel = null;
  uiState.radialOpen = false;
  uiState.multiCommandOpen = false;
  uiState.chooser = null;
  uiState.chooserAnchor = null;
  uiState.equipmentMenu = false;
  uiState.equipmentMenuAnchor = null;
  uiState.inspirationControlsActorId = null;
}

function openHudForActor(actor) {
  if (!hudActorCanRead(actor) || (!game.user?.isGM && !actor.isOwner)) return false;
  uiState.autoHudTokenId = null;
  uiState.autoHudCombatContext = null;
  uiState.startupIgnoreControlledTokens = true;
  mainHudSubsystem.captureStartupControlledTokens();
  clearPortraitSceneSelectionContext();
  cancelPortraitSingleClick();
  uiState.manualActorId = actor.id;
  uiState.manualGroupActorIds = [];
  uiState.stickyCanvasGroupIds = [];
  uiState.multiFocusTokenId = null;
  resetHudPopovers();
  uiState.actor = actor;
  uiState.lastActor = actor;
  uiState.token = actorSceneToken(actor);
  scheduleRender();
  return true;
}

async function openActorSheet(actor) {
  if (!actor) return false;
  if (!game.user?.isGM && !actor.testUserPermission?.(game.user, "OBSERVER")) return false;
  const sheet = actor.sheet;
  if (!sheet?.render) return false;
  await sheet.render(true);
  return true;
}

function cancelPortraitSingleClick() {
  if (uiState.portraitClickTimer) clearTimeout(uiState.portraitClickTimer);
  uiState.portraitClickTimer = null;
  uiState.portraitClickTokenId = null;
}

function schedulePortraitSingleClick(tokenId) {
  cancelPortraitSingleClick();
  uiState.portraitClickTokenId = tokenId;
  uiState.portraitClickTimer = setTimeout(() => {
    const pending = uiState.portraitClickTokenId;
    uiState.portraitClickTimer = null;
    uiState.portraitClickTokenId = null;
    if (pending) selectMultiPortraitToken(pending);
  }, 220);
}

function selectMultiPortraitToken(tokenId) {
  const target = hudGroupEntryById(tokenId);
  if (!target?.actor || target._dioGroupSource) return false;
  resetHudPopovers();
  const id = target.id ?? target.document?.id ?? tokenId;
  if (uiState.multiFocusTokenId === id) {
    uiState.multiFocusTokenId = null;
    const entries = activeHudGroupEntries();
    const first = groupTokenModeSource(entries) ?? entries[0];
    if (first?.actor) {
      uiState.actor = first.actor;
      uiState.token = hudGroupEntryToken(first);
    }
    scheduleRender();
    return true;
  }
  uiState.multiFocusTokenId = target.id ?? target.document?.id ?? tokenId;
  uiState.token = target._dioGroupMember ? (target._dioGroupSourceToken ?? hudGroupEntryToken(target)) : hudGroupEntryToken(target);
  uiState.actor = target.actor;
  scheduleRender();
  return true;
}

function clearPortraitSceneSelectionContext() {
  uiState.portraitSceneSelectionContext = null;
  uiState.portraitShiftSelecting = false;
  uiState.portraitSceneSelectionMutating = false;
}

function portraitSceneTokenForEntry(entryId = null, actor = uiState.actor) {
  if (uiState.autoHudCombatContext) return null;
  if (entryId) {
    const entry = hudGroupEntryById(entryId);
    const token = hudGroupEntryToken(entry);
    if (token?.document || token?.actor) return token;
    if (entry?.actor) return actorSceneToken(entry.actor);
  }
  if (sameHudActor(uiState.token?.actor, actor)) return uiState.token;
  return actorSceneToken(actor);
}

function beginPortraitSceneSelectionContext() {
  if (uiState.portraitSceneSelectionContext) return uiState.portraitSceneSelectionContext;
  const entries = activeHudGroupEntries();
  const groupSource = groupTokenModeSource(entries);
  if (groupSource?.actor) {
    // Pin a Group Actor by Actor identity while its scene Tokens are toggled.
    // Otherwise controlling a member would replace the dedicated Group HUD with
    // the ordinary Canvas multi-token composition.
    uiState.manualActorId = groupSource.actor.id;
    uiState.manualGroupActorIds = [];
    const context = { mode: "group", groupActorId: String(groupSource.actor.id) };
    uiState.portraitSceneSelectionContext = context;
    return context;
  }

  if (entries.length > 1) {
    const tokenIds = entries
      .map(entry => hudGroupEntryToken(entry))
      .map(token => String(token?.id ?? token?.document?.id ?? ""))
      .filter(Boolean);
    if (tokenIds.length) {
      const context = { mode: "tokens", tokenIds: [...new Set(tokenIds)] };
      uiState.portraitSceneSelectionContext = context;
      return context;
    }
  }

  const context = { mode: "solo", actorId: String(uiState.actor?.id ?? "") };
  uiState.portraitSceneSelectionContext = context;
  return context;
}

function sceneTokenCenter(token) {
  const bounds = token?.bounds;
  if (bounds && [bounds.x, bounds.y, bounds.width, bounds.height].every(Number.isFinite)) {
    return { x: bounds.x + (bounds.width / 2), y: bounds.y + (bounds.height / 2) };
  }
  const x = Number(token?.x ?? token?.document?.x ?? 0);
  const y = Number(token?.y ?? token?.document?.y ?? 0);
  const gridSize = Number(canvas?.dimensions?.size) || 100;
  const width = Math.max(1, Number(token?.w) || (Number(token?.document?.width) || 1) * gridSize);
  const height = Math.max(1, Number(token?.h) || (Number(token?.document?.height) || 1) * gridSize);
  return { x: x + (width / 2), y: y + (height / 2) };
}

function sceneTokenBounds(token) {
  const bounds = token?.bounds;
  if (bounds && [bounds.x, bounds.y, bounds.width, bounds.height].every(Number.isFinite)) {
    return { left: bounds.x, top: bounds.y, right: bounds.x + bounds.width, bottom: bounds.y + bounds.height };
  }
  const x = Number(token?.x ?? token?.document?.x ?? 0);
  const y = Number(token?.y ?? token?.document?.y ?? 0);
  const gridSize = Number(canvas?.dimensions?.size) || 100;
  const width = Math.max(1, Number(token?.w) || (Number(token?.document?.width) || 1) * gridSize);
  const height = Math.max(1, Number(token?.h) || (Number(token?.document?.height) || 1) * gridSize);
  return { left: x, top: y, right: x + width, bottom: y + height };
}

async function panToPortraitSceneToken(token) {
  if (!token || !canvas?.ready || typeof canvas.animatePan !== "function") return false;
  const center = sceneTokenCenter(token);
  await canvas.animatePan({ x: center.x, y: center.y, duration: 180 });
  return true;
}

async function fitPortraitSelectedSceneTokens() {
  if (!canvas?.ready || typeof canvas.animatePan !== "function") return false;
  const tokens = controlledActorTokens();
  if (!tokens.length) return false;
  if (tokens.length === 1) {
    const center = sceneTokenCenter(tokens[0]);
    await canvas.animatePan({ x: center.x, y: center.y, duration: 240 });
    return true;
  }

  const bounds = tokens.map(sceneTokenBounds);
  const centers = tokens.map(sceneTokenCenter);
  const x = centers.reduce((sum, point) => sum + point.x, 0) / centers.length;
  const y = centers.reduce((sum, point) => sum + point.y, 0) / centers.length;
  const minX = Math.min(...bounds.map(rect => rect.left));
  const maxX = Math.max(...bounds.map(rect => rect.right));
  const minY = Math.min(...bounds.map(rect => rect.top));
  const maxY = Math.max(...bounds.map(rect => rect.bottom));
  // Keep the arithmetic mean of Token centres at screen centre, then size the
  // view symmetrically around that mean so every selected Token remains visible.
  const spanWidth = Math.max(1, 2 * Math.max(x - minX, maxX - x));
  const spanHeight = Math.max(1, 2 * Math.max(y - minY, maxY - y));
  const screen = Array.isArray(canvas.screenDimensions) ? canvas.screenDimensions : [];
  const screenWidth = Math.max(1, Number(screen[0]) || Number(canvas.app?.renderer?.screen?.width) || window.innerWidth || 1);
  const screenHeight = Math.max(1, Number(screen[1]) || Number(canvas.app?.renderer?.screen?.height) || window.innerHeight || 1);
  const paddingRatio = 0.76;
  const scale = Math.max(0.15, Math.min(2, (screenWidth * paddingRatio) / spanWidth, (screenHeight * paddingRatio) / spanHeight));
  await canvas.animatePan({ x, y, scale, duration: 320 });
  return true;
}

async function togglePortraitSceneTokenSelection(entryId = null, actor = uiState.actor) {
  const token = portraitSceneTokenForEntry(entryId, actor);
  if (!token) return false;
  beginPortraitSceneSelectionContext();
  uiState.portraitShiftSelecting = true;
  uiState.portraitSceneSelectionMutating = true;
  let selected = false;
  try {
    if (token.controlled) {
      token.release?.({ renderSidebar: true });
    } else {
      selected = token.control?.({ releaseOthers: false, pan: false, renderSidebar: true }) !== false;
    }
  } finally {
    uiState.portraitSceneSelectionMutating = false;
  }
  if (selected) await panToPortraitSceneToken(token);
  scheduleRender();
  return true;
}

function onPortraitSceneSelectionKeyUp(event) {
  if (event.key !== "Shift" || !uiState.portraitShiftSelecting) return;
  uiState.portraitShiftSelecting = false;
  void fitPortraitSelectedSceneTokens();
  scheduleRender();
}

function selectedUniqueActors(fallbackActor = uiState.actor) {
  const unique = new Map();
  for (const { actor } of selectedTokenTargets(fallbackActor)) {
    if (!actor) continue;
    const key = actor.uuid ?? actor.id ?? actor;
    if (!unique.has(key)) unique.set(key, actor);
  }
  return [...unique.values()];
}

function isHudSelectionActorId(actorId) {
  if (!actorId) return false;
  if (actorId === uiState.actor?.id) return true;
  if (manualActorGroupActors().some(actor => actor.id === actorId)) return true;
  if (activeHudGroupEntries().some(entry => entry.actor?.id === actorId)) return true;
  return controlledActorTokens().some(token => token.actor?.id === actorId);
}

function getActivityCollection(item) {
  return item?.system?.activities ?? item?.activities ?? null;
}

function getActivities(item) {
  return collectionContents(getActivityCollection(item));
}

function getActivity(item, id) {
  const collection = getActivityCollection(item);
  if (!collection || !id) return null;
  if (typeof collection.get === "function") return collection.get(id) ?? null;
  return getActivities(item).find(activity => (activity.id ?? activity._id) === id) ?? null;
}

function activityActivation(activity, item) {
  return activity?.activation?.type
    || activity?.system?.activation?.type
    || item?.system?.activation?.type
    || "special";
}

function timedCastDuration(activity) {
  const item = activity?.item;
  const own = activity?.activation?.type ? activity.activation
    : activity?.system?.activation?.type ? activity.system.activation : null;
  const activation = own ?? item?.system?.activation ?? {};
  const units = { minute: "minutes", hour: "hours", day: "days" }[String(activation.type ?? "").toLowerCase()];
  const value = Number(activation.value ?? 1);
  return units && Number.isFinite(value) && value > 0 ? { value, units } : null;
}

function timedCastActivityKey(activity) {
  const item = activity?.item;
  const actor = activity?.actor ?? item?.actor;
  return `${actor?.uuid ?? actor?.id ?? ""}:${item?.id ?? ""}:${activity?.id ?? ""}`;
}

function lockTimedCastDialogControls(app) {
  const release = app?.options?.classes?.includes("dio-timed-cast-release");
  const start = app?.options?.classes?.includes("dio-timed-cast-start");
  if ((!release && !start) || !app.element) return;
  const element = app.element;
  const disable = () => {
    if (start) {
      const concentration = element.querySelector('[name="concentration.begin"]');
      if (concentration) {
        concentration.checked = true;
        concentration.disabled = true;
      }
      // Keep the native creation section visible. Its controls describe the
      // eventual result, not something that can happen when the cast starts.
      const lockCreation = control => {
        if ((control.type === "checkbox" || control.localName === "dnd5e-checkbox") && control.checked !== false) {
          control.checked = false;
        }
        if (control.disabled !== true) control.disabled = true;
        if (!control.hasAttribute?.("disabled")) control.setAttribute?.("disabled", "");
      };
      for (const section of element.querySelectorAll('[data-application-part="creation"]')) {
        for (const control of section.querySelectorAll("input, select, textarea, button, dnd5e-checkbox")) {
          lockCreation(control);
        }
        if (!section.querySelector("[data-dio-delayed-creation]")) {
          const hint = element.ownerDocument?.createElement("p");
          if (hint) {
            hint.className = "hint";
            hint.setAttribute("data-dio-delayed-creation", "");
            hint.textContent = localize("DIOHUD.Cast.DelayedCreation");
            section.append(hint);
          }
        }
      }
      // Also cover extension controls rendered outside the native section.
      for (const control of element.querySelectorAll('[name^="create."], [name^="summons."]')) {
        lockCreation(control);
      }
    }
    if (!release) return;
    const sections = Array.from(element.querySelectorAll("fieldset"))
      .filter(fieldset => fieldset.querySelector("legend")?.textContent?.trim()
        === localize("DND5E.USAGE.SECTION.Consumption"));
    for (const fieldset of sections) {
      for (const input of fieldset.querySelectorAll('input[type="checkbox"]')) {
        input.checked = false;
        input.disabled = true;
      }
    }
    // DnD5e and extensions can render additional consumption controls.
    for (const input of element.querySelectorAll('[name^="consume."], [name^="cause.resources."]')) {
      if (input.type === "checkbox" || input.localName === "dnd5e-checkbox") input.checked = false;
      input.disabled = true;
    }
  };
  app.__dioTimedCastConsumptionObserver?.disconnect();
  disable();
  if (typeof MutationObserver === "function") {
    app.__dioTimedCastConsumptionObserver = new MutationObserver(disable);
    app.__dioTimedCastConsumptionObserver.observe(element, { childList: true, subtree: true });
    app.addEventListener("close", () => app.__dioTimedCastConsumptionObserver?.disconnect(), { once: true });
  }
}

async function refundIncompleteTimedCast(activity, results, fallbackDeltas = undefined) {
  const deltas = results?.message?.system?.deltas ?? results?.message?.data?.system?.deltas ?? fallbackDeltas;
  if (!deltas || typeof activity?.refund !== "function") return;
  try { await activity.refund(deltas); }
  catch (error) { console.warn(`${MODULE_ID} | Failed to refund incomplete cast`, error); }
}

function kindFromActivation(type) {
  const value = String(type ?? "").toLowerCase();
  if (["action", "attack"].includes(value)) return "action";
  if (["bonus", "bonusaction"].includes(value)) return "bonus";
  if (value.startsWith("reaction")) return "reaction";
  // DnD5e also permits minute/hour/day, legendary, lair, crew and module
  // activation types. They are usable from the special panel; "none" is passive.
  return value && value !== "none" ? "special" : null;
}

function normalizeSlotKeys(values, { parse = false } = {}) {
  if (!Array.isArray(values)) return [];
  const seen = new Set();
  return values.map(value => {
    if (value == null || value === "") return null;
    const key = String(value);
    if (parse && !parseItemKey(key).itemId) return null;
    if (seen.has(key)) return null;
    seen.add(key);
    return key;
  });
}

function actorLayout(actor) {
  const stored = actor?.getFlag?.(MODULE_ID, "layout") ?? {};
  const layout = clone(DEFAULT_LAYOUT);
  layout.version = 5;
  for (const kind of ACTION_KINDS) {
    layout.actions[kind] = normalizeSlotKeys(stored.actions?.[kind], { parse: true });
    layout.actionExcluded[kind] = Array.isArray(stored.actionExcluded?.[kind])
      ? [...new Set(stored.actionExcluded[kind].map(String).filter(key => parseItemKey(key).itemId))]
      : [];
  }
  layout.items = normalizeSlotKeys(stored.items);
  layout.containerItems = {};
  if (stored.containerItems && typeof stored.containerItems === "object" && !Array.isArray(stored.containerItems)) {
    for (const [containerId, slots] of Object.entries(stored.containerItems)) {
      if (!containerId) continue;
      layout.containerItems[String(containerId)] = normalizeSlotKeys(slots);
    }
  }
  layout.resources = Array.isArray(stored.resources)
    ? [...new Set(stored.resources.map(key => {
      const value = String(key);
      return /^item:[^:]+$/.test(value) ? `${value}:` : value;
    }))]
    : [];
  layout.hands = {
    main: stored.hands?.main ?? null,
    off: stored.hands?.off ?? null
  };
  return layout;
}

async function updateActorLayout(actor, mutate) {
  if (!actor?.isOwner) {
    ui.notifications?.warn(localize("DIOHUD.OwnerOnly"));
    return;
  }
  return queueActorLayoutOperation(actor, () => writeActorLayout(actor, mutate));
}

// Called inside the Actor's queue, including by sheet reconciliation.
async function writeActorLayout(actor, mutate) {
  if (!actorLayoutCanWrite(actor)) return false;
  const layout = actorLayout(actor);
  const previousHands = { ...layout.hands };
  mutate(layout);
  layout.version = 5;
  const handsChanged = !handsEqual(previousHands, layout.hands);
  // Pinning a spell/consumable must never re-equip a stale hand entry.
  if (handsChanged) {
    try {
      await syncHandEquipmentStates(actor, previousHands, layout.hands);
    } catch (error) {
      // The sheet remains authoritative if a native write fails midway.
      await reconcileActorHandsFromCurrentEquipment(actor);
      throw error;
    }
  }
  if (!actorLayoutCanWrite(actor)) return false;
  await actor.setFlag(MODULE_ID, "layout", layout);
  return true;
}

function itemKey(itemId, activityId = null) {
  return `${itemId}:${activityId ?? ""}`;
}

function parseItemKey(key) {
  const [itemId, activityId = ""] = String(key).split(":");
  return { itemId, activityId: activityId || null };
}

function executableCandidates(actor, { kind = null, spells = false } = {}) {
  if (!actor) return [];
  const result = [];
  for (const item of collectionContents(actor.items)) {
    if ((item.type === "spell") !== spells) continue;
    if (!spells && item.type !== "feat") continue;
    const activities = getActivities(item);
    if (!activities.length) continue;
    const activityKinds = activities
      .map(activity => ({ activity, kind: kindFromActivation(activityActivation(activity, item)) }))
      .filter(entry => entry.kind);
    const matching = kind ? activityKinds.filter(entry => entry.kind === kind) : activityKinds;
    for (const match of matching.slice(0, 1)) {
      const activityId = match.activity?.id ?? match.activity?._id ?? null;
      result.push({
        key: item.id,
        itemId: item.id,
        activityId,
        item,
        activity: match.activity,
        kind: match.kind,
        name: item.name,
        img: item.img
      });
    }
  }
  return result.sort((a, b) => a.name.localeCompare(b.name, game.i18n.lang));
}

function resolvedActionSlots(actor, layout, kind) {
  const candidates = executableCandidates(actor, { kind, spells: false });
  const allowed = new Map(candidates.map(entry => [entry.key, entry]));
  const excluded = new Set(layout.actionExcluded?.[kind] ?? []);
  const resourceItems = selectedResourceItemIds(layout);
  const seen = new Set();
  const slots = [];
  for (const key of layout.actions?.[kind] ?? []) {
    if (!key) {
      slots.push(null);
      continue;
    }
    const parsed = parseItemKey(key);
    const entry = allowed.get(key) ?? candidates.find(candidate => candidate.itemId === parsed.itemId);
    if (!entry || excluded.has(entry.key) || excluded.has(entry.itemId) || seen.has(entry.key)) {
      slots.push(null);
      continue;
    }
    // A feature promoted to the resource strip is visually moved out of the
    // action grid. Do not leave a hole for it: subsequent occupied cells slide
    // into the vacated position while the stored action order remains intact.
    if (resourceItems.has(entry.itemId)) continue;
    slots.push(entry);
    seen.add(entry.key);
  }
  for (const entry of candidates) {
    if (resourceItems.has(entry.itemId)) continue;
    if (excluded.has(entry.key) || excluded.has(entry.itemId) || seen.has(entry.key)) continue;
    slots.push(entry);
    seen.add(entry.key);
  }
  return slots;
}

function pinnedEntry(actor, key, forcedKind = null) {
  const { itemId, activityId } = parseItemKey(key);
  const item = actor?.items?.get?.(itemId) ?? actor?.items?.find?.(candidate => candidate.id === itemId);
  if (!item) return null;
  const activities = getActivities(item);
  const keyedActivity = getActivity(item, activityId);
  const activity = forcedKind
    ? (keyedActivity && kindFromActivation(activityActivation(keyedActivity, item)) === forcedKind
      ? keyedActivity
      : activities.find(candidate => kindFromActivation(activityActivation(candidate, item)) === forcedKind) ?? null)
    : keyedActivity ?? activities[0] ?? null;
  return {
    key: item.id,
    itemId,
    activityId,
    item,
    activity,
    kind: forcedKind ?? kindFromActivation(activityActivation(activity, item)),
    name: item.name,
    img: item.img
  };
}

function preparedSpell(item) {
  if (Number(item?.system?.level ?? 0) === 0) return true;
  const method = String(item?.system?.method ?? item?.system?.preparation?.mode ?? "").toLowerCase();
  if (["always", "atwill", "innate", "pact"].includes(method)) return true;
  if (item?.system?.prepared != null) return Number(item.system.prepared) > 0 || item.system.prepared === true;
  const preparation = item?.system?.preparation ?? {};
  if (method === "prepared" || method === "spell") return Boolean(preparation.prepared);
  return preparation.prepared !== false;
}

function spellEntries(actor) {
  return executableCandidates(actor, { spells: true })
    .map(entry => ({ ...entry, prepared: preparedSpell(entry.item) }))
    .sort((a, b) => Number(b.prepared) - Number(a.prepared)
      || a.name.localeCompare(b.name, game.i18n.lang));
}

function spellLevel(entry) {
  return Number(entry?.item?.system?.level ?? 0);
}

function isVirtualUnarmedItem(item) {
  return Boolean(item?.getFlag?.(MODULE_ID, "virtualUnarmed"));
}

function itemCandidates(actor) {
  return collectionContents(actor?.items)
    .filter(item => item?.type === "consumable" && !isVirtualUnarmedItem(item))
    .map(item => ({ key: item.id, item, name: item.name, img: item.img }))
    .sort((a, b) => a.name.localeCompare(b.name, game.i18n.lang));
}

function actorItemById(actor, itemId) {
  if (!actor || !itemId) return null;
  return actor.items?.get?.(itemId) ?? collectionContents(actor.items).find(item => String(item?.id ?? "") === String(itemId)) ?? null;
}

function itemContainerId(item) {
  const value = item?.system?.container;
  if (value == null || value === "") return null;
  return String(value);
}

function containerItemCandidates(actor, containerId) {
  const id = String(containerId ?? "");
  if (!id) return [];
  return itemCandidates(actor).filter(entry => itemContainerId(entry.item) === id);
}

function poundsWeightUnitKey() {
  const units = CONFIG.DND5E?.weightUnits ?? {};
  for (const key of ["lb", "lbs", "pound", "pounds"]) if (units[key]) return key;
  return Object.keys(units).find(key => /(^|[^a-z])(lb|lbs|pound|pounds)([^a-z]|$)/i.test(key)) ?? null;
}

function weightValueInPounds(value, unit) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric <= 0) return 0;
  const fromKey = String(unit ?? "").trim();
  if (!fromKey || /^(lb|lbs|pound|pounds)$/i.test(fromKey)) return numeric;

  const units = CONFIG.DND5E?.weightUnits ?? {};
  const poundKey = poundsWeightUnitKey();
  const from = units[fromKey];
  const pounds = poundKey ? units[poundKey] : null;
  const fromConversion = Number(from?.conversion);
  const poundConversion = Number(pounds?.conversion);
  if (Number.isFinite(fromConversion) && Number.isFinite(poundConversion) && poundConversion > 0) {
    return numeric * fromConversion / poundConversion;
  }

  // DnD5e 4.2+ stores explicit capacity units. Keep a small compatibility
  // fallback for worlds whose unit configuration has been altered or wrapped.
  if (/^(kg|kilogram|kilograms)$/i.test(fromKey)) return numeric * 2.2046226218;
  if (/^(g|gram|grams)$/i.test(fromKey)) return numeric / 453.59237;
  if (/^(oz|ounce|ounces)$/i.test(fromKey)) return numeric / 16;
  return numeric;
}

function containerCapacityPounds(container) {
  if (container?.type !== "container") return 0;
  const capacity = container.system?.capacity ?? {};

  // DnD5e 5.3.x stores container weight capacity in capacity.weight.{value,units}.
  // Retain the older flat shape as a compatibility fallback for migrated worlds
  // or modules which still expose the pre-5.3 representation.
  const weight = capacity.weight;
  if (weight && typeof weight === "object" && !Array.isArray(weight)) {
    return weightValueInPounds(weight.value, weight.units ?? weight.unit ?? null);
  }

  const capacityType = String(capacity.type ?? "weight").toLowerCase();
  if (capacityType && capacityType !== "weight") return 0;
  return weightValueInPounds(capacity.value, capacity.units ?? capacity.unit ?? null);
}

function containerHudSlotCount(container) {
  if (container?.type !== "container" || !container.system?.equipped) return 0;
  return Math.max(0, Math.floor((containerCapacityPounds(container) + 1e-9) / 10));
}

function equippedHudContainers(actor) {
  return collectionContents(actor?.items)
    .filter(item => containerHudSlotCount(item) > 0)
    .sort((a, b) => (Number(a.sort) || 0) - (Number(b.sort) || 0) || a.name.localeCompare(b.name, game.i18n.lang));
}

function walletContainerForActor(actor) {
  const containerId = String(actor?.getFlag?.(MODULE_ID, WALLET_CONTAINER_FLAG) ?? "").trim();
  if (!containerId) return null;
  const item = actor?.items?.get?.(containerId) ?? null;
  return item?.type === "container" ? item : null;
}

function syncWalletContainerSheetButtons(actor) {
  if (!actor?.uuid || typeof document === "undefined") return;
  const activeId = String(actor.getFlag?.(MODULE_ID, WALLET_CONTAINER_FLAG) ?? "");
  for (const button of document.querySelectorAll?.("[data-dio-wallet-container-toggle]") ?? []) {
    if (button.dataset.actorUuid !== actor.uuid) continue;
    const active = String(button.dataset.itemId ?? "") === activeId;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", active ? "true" : "false");
    const label = localize(active ? "DIOHUD.Money.UnsetWallet" : "DIOHUD.Money.SetWallet");
    button.setAttribute("aria-label", label);
    button.title = label;
  }
}

async function toggleWalletContainerBinding(item) {
  const actor = item?.parent;
  if (item?.type !== "container" || actor?.documentName !== "Actor" || !actor.isOwner) return false;
  return queueActorLayoutOperation(actor, async () => {
    if (!item.isOwner || actor.items?.get?.(item.id) !== item) return false;
    const currentId = String(actor.getFlag?.(MODULE_ID, WALLET_CONTAINER_FLAG) ?? "");
    if (currentId === String(item.id ?? "")) await actor.unsetFlag(MODULE_ID, WALLET_CONTAINER_FLAG);
    else await actor.setFlag(MODULE_ID, WALLET_CONTAINER_FLAG, String(item.id));
    syncWalletContainerSheetButtons(actor);
    if (isHudSelectionActorId(actor.id)) scheduleRender();
    return true;
  });
}

function decorateWalletContainerItemSheet(app) {
  const item = app?.document;
  const root = app?.element;
  if (!root?.querySelector || item?.documentName !== "Item" || item?.type !== "container" || item?.parent?.documentName !== "Actor") return;
  const actor = item.parent;
  if (!actor.isOwner || app.isEditable === false) {
    root.querySelector?.("[data-dio-wallet-container-toggle]")?.remove?.();
    return;
  }

  let button = root.querySelector?.("[data-dio-wallet-container-toggle]");
  if (!button) {
    button = document.createElement("button");
    button.type = "button";
    button.classList.add("header-control", "pseudo-header-control", "state-toggle", "fa-solid", "icon", "fa-wallet", "dio-wallet-container-toggle");
    button.dataset.dioWalletContainerToggle = "true";
    const sibling = root.querySelector?.('.pseudo-header-control.toggle-identified, .pseudo-header-control.toggle-equipped, [data-action="copyUuid"], [data-action="close"]');
    sibling?.before?.(button);
    if (!button.isConnected) root.querySelector?.(".window-header")?.append?.(button);
  }
  button.dataset.actorUuid = String(actor.uuid ?? "");
  button.dataset.itemId = String(item.id ?? "");
  button.onclick = async event => {
    event.preventDefault();
    event.stopPropagation();
    try { await toggleWalletContainerBinding(item); }
    catch (error) {
      console.error(`${MODULE_ID} | Failed to toggle wallet container`, error);
      ui.notifications?.error(localize("DIOHUD.Error"));
    }
  };
  syncWalletContainerSheetButtons(actor);
}

function pinnedContainerItemCandidates(actor, layout, containerId) {
  const allowed = new Map(containerItemCandidates(actor, containerId).map(entry => [entry.key, entry]));
  // Old layouts can have gaps or stale references. Keep the surviving pinned
  // order, independent of capacity, without changing saved data during render.
  return normalizeSlotKeys(layout?.containerItems?.[containerId]).map(key => allowed.get(key)).filter(Boolean);
}

function resolvedContainerItemSlots(actor, layout, container, slotCount = containerHudSlotCount(container)) {
  const count = Math.max(0, Math.floor(Number(slotCount) || 0));
  if (!count) return [];
  const slots = pinnedContainerItemCandidates(actor, layout, container?.id).slice(0, count).map(candidate => {
    const { item } = candidate;
    return {
      key: item.id, itemId: item.id, item, activity: null,
      kind: kindFromActivation(activityActivation(null, item)), name: item.name, img: item.img
    };
  });
  // Capacity is only an upper bound, never an allocation size. Even a Bag of
  // Holding with a huge capacity contributes at most one unoccupied slot.
  if (slots.length < count) slots.push(null);
  return slots;
}

function removeItemFromContainerLayouts(layout, key, exceptContainerId = null) {
  if (!layout?.containerItems || typeof layout.containerItems !== "object") return;
  for (const [containerId, values] of Object.entries(layout.containerItems)) {
    if (exceptContainerId != null && String(containerId) === String(exceptContainerId)) continue;
    layout.containerItems[containerId] = normalizeSlotKeys(values).map(value => value === key ? null : value);
  }
}

function weaponCandidates(actor) {
  return collectionContents(actor?.items)
    .filter(item => item.type === "weapon" && !isVirtualUnarmedItem(item))
    .map(item => ({ key: item.id, item, name: item.name, img: item.img }))
    .sort((a, b) => a.name.localeCompare(b.name, game.i18n.lang));
}

function isShieldEquipment(item) {
  if (item?.type !== "equipment") return false;
  const equipmentType = String(item.system?.type?.value ?? item.system?.armor?.type ?? "").toLowerCase();
  return equipmentType === "shield";
}

function handCandidates(actor, hand) {
  return collectionContents(actor?.items)
    .filter(item => {
      if (isVirtualUnarmedItem(item)) return false;
      if (item?.type === "weapon") return hand === "main" || (hand === "off" && !isTwoHanded(item));
      return hand === "off" && isShieldEquipment(item);
    })
    .map(item => ({ key: item.id, item, name: item.name, img: item.img }))
    .sort((a, b) => a.name.localeCompare(b.name, game.i18n.lang));
}

function equipmentCandidates(actor) {
  return collectionContents(actor?.items)
    .filter(item => item?.type === "equipment" && !isVirtualUnarmedItem(item))
    .sort((a, b) => a.name.localeCompare(b.name, game.i18n.lang));
}

function equipmentItemUsable(item) {
  if (!item) return false;
  const activities = getActivities(item);
  if (!activities.length) return false;
  return typeof item.use === "function" || activities.some(activity => typeof activity?.use === "function");
}

async function useHudItem(actor, item, event = null) {
  const validate = () => resourceActorCanWrite(actor) && item?.isOwner &&
    actorItemById(actor, item.id) === item && typeof item.use === "function";
  if (!validate()) return;
  // Keep the native Item chooser and avoid selecting an Activity implicitly.
  return runHudUse("item", () => validate() ? item.use({ event, legacy: false }, { event }) : null, { validate });
}

async function useEquipmentItem(item, event = null) {
  const actor = item?.actor ?? item?.parent;
  const valid = () => resourceActorCanWrite(actor) && item?.isOwner && actor.items?.get?.(item.id) === item;
  if (!valid() || !equipmentItemUsable(item)) return;
  const activities = getActivities(item).filter(candidate => candidate?.canUse !== false && typeof candidate?.use === "function");
  if (activities.length === 1) {
    const [activity] = activities;
    const validate = () => valid() && getActivity(item, activity.id ?? activity._id) === activity;
    return runHudUse("equipment", () => validate() ? activity.use({ event, legacy: false }, { event }) : null, { activity, validate });
  }
  // Preserve DnD5e's native ActivityChoiceDialog when an equipment Item exposes
  // multiple usable activities; targeting preflight starts once a concrete HUD
  // Activity is known rather than guessing a different action here.
  if (typeof item.use === "function") return runHudUse("equipment", () => valid() ? item.use({ event, legacy: false }, { event }) : null, { validate: valid });
  return ui.notifications?.warn(localize("DIOHUD.Unavailable"));
}

function equipmentItemCanAttune(item) {
  return Boolean(item?.system?.attunement) && item?.system?.identified !== false;
}

async function toggleEquipmentItemState(actor, itemId, state) {
  const item = actor?.items?.get?.(itemId);
  if (!actorLayoutCanWrite(actor) || !item?.isOwner) return false;
  return queueActorLayoutOperation(actor, async () => {
    if (actor.items?.get?.(itemId) !== item || !item.isOwner) return false;
    if (state === "equipped" && item.system && ("equipped" in item.system)) {
      await item.update({ "system.equipped": !item.system.equipped });
      return true;
    }
    if (state === "attuned" && equipmentItemCanAttune(item)) {
      await item.update({ "system.attuned": !item.system.attuned });
      return true;
    }
    return false;
  });
}

function limitedUses(document) {
  const uses = document?.system?.uses ?? document?.uses ?? {};
  const max = Number(uses.max ?? 0);
  const spent = Number(uses.spent ?? 0);
  const value = Number(uses.value ?? Math.max(0, max - spent));
  const recovery = collectionContents(uses.recovery).filter(profile => {
    if (!profile) return false;
    if (typeof profile === "string") return profile.trim() !== "";
    return Boolean(profile.period || profile.type || profile.formula);
  });
  return { value, max, recovery };
}

function itemUses(item) {
  const uses = limitedUses(item);
  return { ...uses, label: item?.name ?? "" };
}

function itemInventoryQuantity(item) {
  const quantity = Number(item?.system?.quantity);
  return Number.isFinite(quantity) ? Math.max(0, quantity) : null;
}

function featureUses(item) {
  const itemLevel = limitedUses(item);
  if (itemLevel.max > 0 && itemLevel.recovery.length) return { ...itemLevel, activity: null };
  for (const activity of getActivities(item)) {
    const activityLevel = limitedUses(activity);
    if (activityLevel.max > 0 && activityLevel.recovery.length) return { ...activityLevel, activity };
  }
  return null;
}

function resourceCandidates(actor) {
  const resources = [];
  for (const item of collectionContents(actor?.items)) {
    if (item.type !== "feat") continue;
    const uses = featureUses(item);
    if (!uses) continue;
    const activityId = uses.activity?.id ?? uses.activity?._id ?? "";
    resources.push({
      key: `item:${item.id}:${activityId}`,
      type: "item",
      itemId: item.id,
      activityId: activityId || null,
      name: uses.activity?.name || item.name,
      value: uses.value,
      max: uses.max,
      img: item.img
    });
  }
  return resources.sort((a, b) => a.name.localeCompare(b.name, game.i18n.lang));
}

function chargeEditSpec(actor, resource) {
  if (resource?.type !== "item" || !resourceActorCanWrite(actor) ||
      (!game.user?.isGM && !moduleSetting("allowPlayerChargeEdit", false))) return null;
  const item = actorItemById(actor, resource.itemId);
  if (!item?.isOwner || typeof item.update !== "function" || item.system?.uses?.autoDestroy) return null;
  const activity = resource.activityId ? getActivity(item, resource.activityId) : null;
  if (resource.activityId && !activity) return null;
  const uses = featureUses(item);
  if (!uses || (uses.activity ?? null) !== activity ||
      !Number.isSafeInteger(uses.max) || uses.max <= 0 ||
      !Number.isSafeInteger(uses.value) || uses.value < 0 || uses.value > uses.max) return null;
  // Do not bypass the SP-specific permission or provider adapter.
  if (!activity && magicResource(actor).document === item) return null;
  const path = activity ? `system.activities.${activity.id ?? activity._id}.uses.spent` : "system.uses.spent";
  return { item, activity, path, max: uses.max, value: uses.value };
}

async function setResourceCharges(actor, resource, rawValue, captured = null) {
  const spec = captured ?? chargeEditSpec(actor, resource);
  if (!spec || rawValue == null || String(rawValue).trim() === "") return false;
  const value = Number(rawValue);
  if (!Number.isSafeInteger(value)) return false;
  return queueActorLayoutOperation(actor, async () => {
    const current = chargeEditSpec(actor, resource);
    // Do not overwrite consumption or recovery while the dialog was open.
    if (!current || current.item !== spec.item || current.activity !== spec.activity ||
        current.path !== spec.path || current.max !== spec.max || current.value !== spec.value) return false;
    const next = Math.max(0, Math.min(current.max, value));
    if (next !== current.value) await current.item.update({ [current.path]: current.max - next });
    return true;
  });
}

async function editResourceCharges(actor, resource) {
  const captured = chargeEditSpec(actor, resource);
  if (!captured) return false;
  const value = await foundry.applications.api.DialogV2.prompt({
    window: { title: localize("DIOHUD.EditCharges") },
    content: `<div class="form-group"><label>${escapeHTML(actor.name)} — ${escapeHTML(resource.name)}</label><input name="charges" type="number" min="0" max="${captured.max}" step="1" value="${captured.value}" required></div>`,
    rejectClose: false,
    ok: { callback: (_event, button) => button.form.elements.charges.valueAsNumber }
  });
  if (value == null) return false;
  const updated = await setResourceCharges(actor, resource, value, captured);
  if (!updated) ui.notifications?.warn(localize("DIOHUD.ChargesChanged"));
  return updated;
}

async function useResourceItem(actor, resource, event = null) {
  if (resource?.type !== "item" || !resourceActorCanWrite(actor)) return;
  const item = actorItemById(actor, resource.itemId);
  if (!item?.isOwner) return;
  const activity = getActivity(item, resource.activityId);
  const valid = () => resourceActorCanWrite(actor) && item.isOwner && actorItemById(actor, item.id) === item;
  if (resource.activityId && typeof activity?.use !== "function") return;
  if (typeof activity?.use === "function") {
    const validate = () => valid() && getActivity(item, resource.activityId) === activity;
    return runHudUse("resource-item", () => validate() ? activity.use({ event, legacy: false }, { event }) : null, { activity, validate });
  }
  if (typeof item.use === "function") return runHudUse("resource-item", () => valid() ? item.use({ event, legacy: false }, { event }) : null, { validate: valid });
}

function selectedResource(actor, key) {
  return resourceCandidates(actor).find(resource => resource.key === key) ?? null;
}

function selectedResourceItemIds(layout) {
  const ids = new Set();
  for (const key of layout?.resources ?? []) {
    const match = /^item:([^:]+)(?::.*)?$/.exec(String(key));
    if (match?.[1]) ids.add(match[1]);
  }
  return ids;
}

function handItemIdSet(hands) {
  return new Set([hands?.main, hands?.off].filter(Boolean).map(String));
}

async function setHandItemEquipped(item, equipped) {
  if (!item?.isOwner || !("equipped" in (item.system ?? {})) || Boolean(item.system.equipped) === Boolean(equipped)) return false;
  await item.update({ "system.equipped": Boolean(equipped) }, { [HAND_EQUIPMENT_SYNC_OPTION]: true });
  return true;
}

async function syncHandEquipmentStates(actor, previousHands, nextHands) {
  if (!actorLayoutCanWrite(actor)) throw new Error("Actor unavailable during hand update");
  const before = handItemIdSet(previousHands);
  const after = handItemIdSet(nextHands);
  const removed = [...before].filter(id => !after.has(id));
  const captured = new Map([...new Set([...before, ...after])].map(id => [id, actor.items?.get?.(id)]));
  const valid = () => actorLayoutCanWrite(actor) && [...after].every(id => {
    const item = captured.get(id);
    return item && item.isOwner && actor.items?.get?.(id) === item
      && Object.entries(nextHands).every(([hand, key]) => key !== id || handItemAllowed(item, hand));
  });
  // Validate the requested equipment before removing anything.
  for (const [hand, id] of Object.entries(nextHands)) {
    if (!id) continue;
    const item = actor.items?.get?.(id);
    if (!handItemAllowed(item, hand) || !item.isOwner || !("equipped" in (item.system ?? {}))) {
      throw new Error("Requested hand equipment is unavailable");
    }
  }

  for (const id of removed) {
    if (!valid()) throw new Error("Hand item changed during update");
    const item = captured.get(id);
    if (actor.items?.get?.(id) !== item) continue;
    const handEquippable = item?.type === "weapon" || isShieldEquipment(item);
    if (!handEquippable) continue;
    if (!item.isOwner) throw new Error("Item ownership changed during hand update");
    await setHandItemEquipped(item, false);
  }
  // Only an explicit hand change can reassert equipment.
  for (const id of after) {
    if (!valid()) throw new Error("Hand item changed during update");
    const item = captured.get(id);
    const handEquippable = item?.type === "weapon" || isShieldEquipment(item);
    if (!handEquippable) throw new Error("Hand item changed during update");
    await setHandItemEquipped(item, true);
  }
  if (!valid()) throw new Error("Hand item changed during update");
}

function isTwoHanded(item) {
  if (!item) return false;
  const properties = item.system?.properties;
  if (properties?.has?.("two")) return true;
  if (properties?.has?.("twoHanded")) return true;
  if (Array.isArray(properties) && properties.some(value => ["two", "twoHanded"].includes(value))) return true;
  const weaponType = String(item.system?.type?.value ?? "").toLowerCase();
  return weaponType === "twohanded";
}


function itemEquippedChangeValue(changes) {
  if (!changes || typeof changes !== "object") return undefined;
  if (Object.prototype.hasOwnProperty.call(changes, "system.equipped")) return Boolean(changes["system.equipped"]);
  if (changes.system && Object.prototype.hasOwnProperty.call(changes.system, "equipped")) return Boolean(changes.system.equipped);
  return undefined;
}

function handItemAllowed(item, hand) {
  if (!item || isVirtualUnarmedItem(item)) return false;
  if (hand === "main") return item.type === "weapon";
  return hand === "off" && ((item.type === "weapon" && !isTwoHanded(item)) || isShieldEquipment(item));
}

function validEquippedHandItem(actor, itemId, hand) {
  if (!itemId) return null;
  const item = actor?.items?.get?.(itemId) ?? null;
  return item?.system?.equipped && handItemAllowed(item, hand) ? item : null;
}

function currentEquippedHandItems(actor) {
  return collectionContents(actor?.items).filter(item => {
    if (!item?.system?.equipped || isVirtualUnarmedItem(item)) return false;
    return item.type === "weapon" || isShieldEquipment(item);
  });
}

function handsEqual(a, b) {
  return String(a?.main ?? "") === String(b?.main ?? "") && String(a?.off ?? "") === String(b?.off ?? "");
}

async function persistHandLayoutOnly(actor, nextHands) {
  if (!actorLayoutCanWrite(actor)) return false;
  const layout = actorLayout(actor);
  if (handsEqual(layout.hands, nextHands)) return false;
  layout.hands = { main: nextHands?.main ?? null, off: nextHands?.off ?? null };
  layout.version = 5;
  await actor.setFlag(MODULE_ID, "layout", layout);
  return true;
}

async function reconcileActorHandsFromCurrentEquipment(actor) {
  if (!actorLayoutCanWrite(actor)) return false;
  const layout = actorLayout(actor);
  const next = { ...layout.hands };

  // Remove stale/missing entries without changing system.equipped. This path is
  // used only to bootstrap the HUD from an already-equipped sheet state.
  if (!validEquippedHandItem(actor, next.main, "main")) next.main = null;
  if (!validEquippedHandItem(actor, next.off, "off")) next.off = null;
  if (next.main && next.off && String(next.main) === String(next.off)) next.off = null;
  // Adopt a legacy two-handed slot without modifying sheet equipment.
  if (isTwoHanded(validEquippedHandItem(actor, next.main, "main"))) next.off = null;

  const equipped = currentEquippedHandItems(actor);
  const shields = equipped.filter(isShieldEquipment);
  const weapons = equipped.filter(item => item.type === "weapon");
  let mainItem = validEquippedHandItem(actor, next.main, "main");

  // A pre-existing equipped shield belongs in the HUD off hand whenever that
  // slot is free and the stored main hand is not a two-handed weapon.
  if (!next.off && !isTwoHanded(mainItem)) {
    const shield = shields.find(item => String(item.id) !== String(next.main ?? ""));
    if (shield) next.off = shield.id;
  }

  // Fill an empty main hand from an already-equipped weapon. If an off-hand
  // item is present, only a one-handed weapon can coexist with it.
  if (!next.main) {
    const occupied = new Set([next.off].filter(Boolean).map(String));
    const compatible = weapons.find(item => !occupied.has(String(item.id)) && (!next.off || !isTwoHanded(item)));
    if (compatible) next.main = compatible.id;
  }

  mainItem = validEquippedHandItem(actor, next.main, "main");
  if (!next.off && mainItem && !isTwoHanded(mainItem)) {
    const occupied = new Set([next.main].filter(Boolean).map(String));
    const shield = shields.find(item => !occupied.has(String(item.id)));
    const secondWeapon = weapons.find(item => !occupied.has(String(item.id)) && !isTwoHanded(item));
    next.off = shield?.id ?? secondWeapon?.id ?? null;
  }

  return await persistHandLayoutOnly(actor, next);
}

function otherEquippedOneHandedWeapon(actor, excludedIds = []) {
  const excluded = new Set(excludedIds.filter(Boolean).map(String));
  return currentEquippedHandItems(actor).find(item => item.type === "weapon" && !isTwoHanded(item) && !excluded.has(String(item.id))) ?? null;
}

async function reconcileActorHandsFromItemEquipmentChange(actor, itemId, equipped) {
  if (!actorLayoutCanWrite(actor)) return false;
  const item = actor.items?.get?.(itemId) ?? null;
  const layout = actorLayout(actor);
  const next = { ...layout.hands };

  // Always discard slots which no longer describe an equipped hand item.
  if (!validEquippedHandItem(actor, next.main, "main")) next.main = null;
  if (!validEquippedHandItem(actor, next.off, "off")) next.off = null;
  if (next.main && next.off && String(next.main) === String(next.off)) next.off = null;

  if (item && Boolean(item.system?.equipped) !== Boolean(equipped)) return false;
  if (!equipped || !item) {
    if (String(next.main ?? "") === String(itemId ?? "")) next.main = null;
    if (String(next.off ?? "") === String(itemId ?? "")) next.off = null;
    if (handsEqual(layout.hands, next)) return false;
    return persistHandLayoutOnly(actor, next);
  }

  if (isShieldEquipment(item)) {
    // Equipping a shield from the sheet always claims the off hand. A shield
    // and a two-handed weapon are mutually exclusive in both HUD and sheet.
    const mainItem = validEquippedHandItem(actor, next.main, "main");
    if (isTwoHanded(mainItem)) next.main = null;
    next.off = item.id;
  } else if (item.type === "weapon") {
    if (isTwoHanded(item)) {
      // Two-handed weapons occupy the main-hand role and release the off hand.
      next.main = item.id;
      next.off = null;
    } else if (String(next.main ?? "") !== String(item.id) && String(next.off ?? "") !== String(item.id)) {
      const mainItem = validEquippedHandItem(actor, next.main, "main");
      if (mainItem && !isTwoHanded(mainItem)) {
        // A newly-equipped second one-handed weapon replaces whatever currently
        // occupies the HUD off hand (including a shield).
        next.off = item.id;
      } else if (mainItem && isTwoHanded(mainItem)) {
        next.main = item.id;
      } else {
        // The first weapon may have been equipped before this module version or
        // before the HUD was opened. Recover it so the newly equipped weapon is
        // correctly treated as the second weapon and placed in the off hand.
        const firstWeapon = otherEquippedOneHandedWeapon(actor, [item.id, next.off]);
        if (firstWeapon) {
          next.main = firstWeapon.id;
          next.off = item.id;
        } else {
          next.main = item.id;
        }
      }
    }
  } else {
    return false;
  }

  let changed = false;
  if (!handsEqual(layout.hands, next)) {
    changed = await writeActorLayout(actor, handLayout => {
      handLayout.hands.main = next.main;
      handLayout.hands.off = next.off;
    });
    if (!changed) return false;
  }

  // Resolve sheet-level conflicts only while the original sheet event remains
  // valid. Native updates may have yielded to a different Item or Actor.
  const sourceCurrent = () => actorLayoutCanWrite(actor) && item.isOwner
    && actor.items?.get?.(item.id) === item && Boolean(item.system?.equipped);
  if (!sourceCurrent()) return changed;
  if (isShieldEquipment(item)) {
    for (const candidate of currentEquippedHandItems(actor)) {
      if (!sourceCurrent()) break;
      if (actor.items?.get?.(candidate.id) !== candidate) continue;
      if (candidate.type === "weapon" && isTwoHanded(candidate) && String(candidate.id) !== String(item.id)) {
        changed = (await setHandItemEquipped(candidate, false)) || changed;
      }
    }
  } else if (item.type === "weapon" && isTwoHanded(item)) {
    for (const candidate of currentEquippedHandItems(actor)) {
      if (!sourceCurrent()) break;
      if (actor.items?.get?.(candidate.id) !== candidate) continue;
      if (isShieldEquipment(candidate)) changed = (await setHandItemEquipped(candidate, false)) || changed;
    }
  }

  return changed;
}

// Actor sheet operations may legitimately address hidden or off-scene owned
// synthetic Actors. Check document identity separately from HUD visibility.
function actorLayoutCanWrite(actor) {
  if (!actor?.isOwner) return false;
  if (!actor.isToken) return game.actors?.get?.(actor.id) === actor;
  const token = actor.token;
  const scene = token?.parent;
  return Boolean(scene && game.scenes?.get?.(scene.id) === scene
    && scene.tokens?.get?.(token.id) === token && token.actor === actor);
}

function queueActorLayoutOperation(actor, operation) {
  if (!actorLayoutCanWrite(actor)) return Promise.resolve(false);
  // Linked Tokens share this Actor document; synthetic Tokens do not, even
  // when their base actor.id is the same. Serialize only the exact Actor.
  const previous = handEquipmentReconcileQueues.get(actor) ?? Promise.resolve(false);
  const task = previous.catch(() => false).then(() => actorLayoutCanWrite(actor) ? operation() : false);
  handEquipmentReconcileQueues.set(actor, task);
  const clear = () => {
    if (handEquipmentReconcileQueues.get(actor) === task) handEquipmentReconcileQueues.delete(actor);
  };
  void task.then(clear, clear);
  return task;
}

function queueActorHandEquipmentReconcile(actor, { itemId = null, itemDocument = null, equipped = undefined, bootstrap = false } = {}) {
  if (!actorLayoutCanWrite(actor)) return Promise.resolve(false);
  const captured = itemDocument ?? actor.items?.get?.(itemId);
  return queueActorLayoutOperation(actor, async () => {
    try {
      if (itemId && equipped !== undefined) {
        if (!captured || actor.items?.get?.(itemId) !== captured || !captured.isOwner) return false;
        return await reconcileActorHandsFromItemEquipmentChange(actor, itemId, equipped);
      }
      if (bootstrap) return await reconcileActorHandsFromCurrentEquipment(actor);
      return false;
    } catch (error) {
      if (bootstrap) handEquipmentBootstrappedActors.delete(actor);
      console.warn(`${MODULE_ID} | Failed to reconcile hand equipment for ${actor.name ?? actor.id}`, error);
      return false;
    }
  });
}

function ensureActorHandEquipmentBootstrap(actor) {
  if (!actorLayoutCanWrite(actor) || handEquipmentBootstrappedActors.has(actor)) return;
  handEquipmentBootstrappedActors.add(actor);
  void queueActorHandEquipmentReconcile(actor, { bootstrap: true });
}

function assignHandItem(layout, hand, key, actor) {
  if (!layout?.hands || !["main", "off"].includes(hand)) return;
  const item = actor?.items?.get?.(key);
  if (!handItemAllowed(item, hand)) return;
  const other = hand === "main" ? "off" : "main";
  if (layout.hands[hand] === key) {
    layout.hands[hand] = null;
    return;
  }

  // A physical Item can occupy only one HUD hand at a time.
  if (layout.hands[other] === key) layout.hands[other] = null;
  layout.hands[hand] = key;

  if (hand === "main" && isTwoHanded(item)) layout.hands.off = null;
  if (hand === "off") {
    const mainItem = actor?.items?.get?.(layout.hands.main);
    if (isTwoHanded(mainItem)) layout.hands.main = null;
  }
}

function handContextAction(layout, hand, chooser = null) {
  if (!layout?.hands || !["main", "off"].includes(hand)) return "none";
  if (layout.hands[hand]) return "clear";
  return chooser?.type === "hand" && chooser.hand === hand ? "close" : "open";
}

function sceneControlName() {
  return String(ui?.controls?.control?.name ?? "");
}

function sceneToolName() {
  return String(ui?.controls?.tool?.name ?? ui?.controls?.control?.activeTool ?? "");
}

// Targeting subsystem ----------------------------------------------------------
// Foundry hooks and document-level input listeners remain routed from main.js;
// scripts/targeting owns the active targeting phase, target-selection gesture
// semantics, cancellation rules, and area-to-target acquisition.
const areaVolumeGeometry = createAreaVolumeGeometry();
const targetingSubsystem = createTargetingSubsystem({
  moduleId: MODULE_ID,
  getSceneControl: sceneControlName,
  getSceneTool: sceneToolName,
  canSelectToken: (token, activity) => hudTargetWithinActivityRange(token, activity),
  prepareArea: (document, activity) => {
    const ownTemplate = areaActivityMatches(document, activity);
    return areaVolumeGeometry.prepare(document, ownTemplate ? activity : null);
  },
  onCancelPhase: () => hudTargetConfirmationState.app
    ? cancelHudTargetConfirmation()
    : cancelHudUseSession("targeting-cancel"),
  onBeforeClearTargets: prepareHudTargetClear,
  onTargetsSettled: ({ method, targetIds } = {}) => {
    if (hudTargetConfirmationState.app) {
      if (method === "clear" || method === "area-preview") {
        hudTargetConfirmationState.cachedTargetIds.clear();
        hudTargetConfirmationState.manuallyDisabledTargetIds.clear();
      }
      if (method !== "clear") {
        for (const id of Array.from(targetIds ?? [])) {
          const key = String(id ?? "");
          if (!key) continue;
          const token = hudTargetTokenById(key);
          if (!token) continue;
          hudTargetConfirmationState.cachedTargetIds.add(key);
          hudTargetContextPresentation(token);
        }
      }
      scheduleHudTargetConfirmationRender();
      scheduleHudTargetRangeHighlightRefresh();
    }
    scheduleHudTargetDistanceIndicatorRefresh();
  }
});

let hudAreaPreviewContext = null;
const dnd5eAreaCompatibility = createDnd5eAreaCompatibility({
  geometry: areaVolumeGeometry,
  onBegin: () => areaPreviewTargeting.installRegionPlacement()
});
const areaPreviewTargeting = createAreaPreviewTargeting({
  geometry: areaVolumeGeometry,
  getContext: () => hudAreaPreviewContext?.session === uiState.hudUseSession
    ? hudAreaPreviewContext : dnd5eAreaCompatibility.getContext(),
  onConfirmArea: area => dnd5eAreaCompatibility.capture(area),
  onTargetsChanged: (ids, activity) => targetingSubsystem.adoptAreaPreviewTargets(ids, activity)
});

function beginHudUseSession(kind = "use", activity = null) {
  // Retire only targets owned by an earlier use, not arbitrary preselected
  // scene targets. Late completion of an older workflow cannot own this cycle.
  const oldTargets = new Set(pendingHudWorkflowTargetCleanups.splice(0).flatMap(record => record.targetIds ?? []));
  for (const token of hudTargetSelectedTokens()) {
    if (oldTargets.has(hudTargetTokenId(token))) setHudTargetState(token, false);
  }
  hudTargetCycle++;
  const tokenIds = collectionContents(canvas?.tokens?.controlled).map(token => token?.id).filter(Boolean);
  const session = {
    id: globalThis.foundry?.utils?.randomID?.() ?? `${Date.now()}-${Math.random()}`,
    kind,
    started: Date.now(),
    control: sceneControlName(),
    tool: sceneToolName(),
    tokenIds,
    rangeScene: canvas?.scene ?? null,
    rangeSourceDocument: hudTargetRangeSourceToken(activity, null)?.document ?? null,
    callbackSettled: false,
    targetPromptSeen: false,
    targetCleanupTimer: 0
  };
  uiState.hudUseSession = session;
  return session;
}

function isHudUseSessionActive(session = uiState.hudUseSession) {
  return Boolean(session && uiState.hudUseSession?.id === session.id);
}

async function restoreHudTargetingMode(session = uiState.hudUseSession) {
  if (session && !isHudUseSessionActive(session)) return false;
  const targeting = sceneToolName() === "target";
  if (!targeting) return false;
  try {
    if (typeof ui?.controls?.activate === "function") {
      await ui.controls.activate({ control: "tokens", tool: "select" });
    } else {
      canvas?.tokens?.activate?.();
    }
  } catch (error) {
    console.warn(`${MODULE_ID} | Failed to restore token-select controls after cancelled HUD use`, error);
    canvas?.tokens?.activate?.();
  }
  return true;
}

function scheduleHudUseTargetCleanup(session = uiState.hudUseSession, { delay = 500, force = false } = {}) {
  if (!session) return;
  if (session.targetCleanupTimer) clearTimeout(session.targetCleanupTimer);
  const cleanup = () => {
    session.targetCleanupTimer = 0;
    if (!isHudUseSessionActive(session)) return;
    // Activity.use can resolve before an ApplicationV2 target prompt finishes
    // rendering, especially on player clients outside combat. Never return the
    // Scene tool to Select while our target prompt/phase is still alive.
    if (!force && (hudTargetConfirmationState.app || targetingSubsystem.active())) {
      session.targetCleanupTimer = setTimeout(cleanup, 250);
      return;
    }
    void restoreHudTargetingMode(session);
    if (isHudUseSessionActive(session)) uiState.hudUseSession = null;
  };
  session.targetCleanupTimer = setTimeout(cleanup, Math.max(0, Number(delay) || 0));
}

async function cancelHudUseSession(reason = "cancel", session = uiState.hudUseSession) {
  if (!session || !isHudUseSessionActive(session)) return;
  uiState.pendingHandUse = null;
  clearHudSpellPlacementRange(session);
  if (session.targetCleanupTimer) {
    clearTimeout(session.targetCleanupTimer);
    session.targetCleanupTimer = 0;
  }
  scheduleHudUseTargetCleanup(session, { delay: 0, force: true });
}

async function beginTimedCast(activity, useArgs = []) {
  const duration = timedCastDuration(activity);
  const item = activity?.item;
  const actor = activity?.actor ?? item?.actor;
  if (!duration || !actorLayoutCanWrite(actor) || !item?.isOwner || activity?.canUse === false) return null;
  const liveItem = actorItemById(actor, item.id);
  const liveActivity = getActivity(liveItem, activity.id ?? activity._id);
  if (!liveItem?.isOwner || !liveActivity
    || (liveItem !== item && (!item.uuid || liveItem.uuid !== item.uuid))
    || (liveItem === item && liveActivity !== activity)) return null;
  if (typeof actor.beginConcentrating !== "function") {
    ui.notifications?.error(localize("DIOHUD.Cast.ConcentrationUnavailable"));
    return null;
  }
  const key = timedCastActivityKey(activity);
  if (startingTimedCasts.has(key)) return startingTimedCasts.get(key);
  const pending = (async () => {
    // Run the real usage dialog and consumption now. DnD5e still creates the
    // concentration effect, but it does not create a template, chat card or
    // execute subsequent actions until the countdown has finished.
    const previousEffects = new Set(collectionContents(actor.effects).map(effect => effect.uuid));
    const [initialUsage = {}, initialDialog = {}, initialMessage = {}] = useArgs;
    const usage = {
      ...initialUsage,
      [TIMED_CAST_STAGE]: { phase: "start", key },
      create: false,
      subsequentActions: false,
      concentration: { ...initialUsage.concentration, begin: true }
    };
    const dialog = {
      ...initialDialog,
      options: {
        ...initialDialog.options,
        classes: [...(initialDialog.options?.classes ?? []), "dio-timed-cast-start"]
      }
    };
    let results;
    releasingTimedCastActivities.add(key);
    let use;
    try { use = timedCastCompatibility.start(activity, usage, dialog, { ...initialMessage, create: false }); }
    finally { releasingTimedCastActivities.delete(key); }
    try { results = await use; }
    catch (error) {
      const choice = timedCastStartChoices.get(key);
      timedCastStartChoices.delete(key);
      await refundIncompleteTimedCast(activity, { message: { system: { deltas: choice?.deltas } } });
      throw error;
    }
    const choice = timedCastStartChoices.get(key);
    timedCastStartChoices.delete(key);
    // Closing the dialog or failing resource validation must not start a cast.
    if (!results?.updates) {
      await refundIncompleteTimedCast(activity, { message: { system: { deltas: choice?.deltas } } });
      return null;
    }
    // Both supported DnD5e branches return created AND ended concentration
    // documents. The native usage message identifies the new one explicitly.
    const concentrationId = results.message?.system?.concentration ?? results.message?.data?.system?.concentration;
    const candidates = [...new Set(results.effects ?? [])].filter(candidate =>
      candidate?.parent === actor && !previousEffects.has(candidate.uuid)
      && effectIsCurrentDocument(candidate) && effectIsConcentrationLifecycle(candidate)
      && !candidate.disabled && typeof candidate.update === "function");
    const matching = concentrationId ? candidates.filter(candidate => candidate.id === concentrationId) : candidates;
    const effect = matching.length === 1 ? matching[0] : null;
    if (!effect) {
      await refundIncompleteTimedCast(activity, results, choice?.deltas);
      ui.notifications?.error(localize("DIOHUD.Cast.ConcentrationUnavailable"));
      return null;
    }
    const spellName = String(item.name ?? activity.name ?? "").trim();
    const castData = {
      actorUuid: String(actor.uuid ?? ""),
      itemId: String(item.id),
      activityId: String(activity.id),
      userId: String(game.user?.id ?? ""),
      spellSlot: String(choice?.spellSlot ?? "")
    };
    try {
      await effect.update({
        name: `${localize("DIOHUD.Cast.Prefix")}: ${spellName}`,
        "duration.value": duration.value,
        "duration.units": duration.units,
        "duration.expired": false,
        "duration.expiry": null,
        start: nativeEffectStart(game.combat),
        "flags.dae.expiryMode": "delete",
        [`flags.${MODULE_ID}.${TIMED_CAST_FLAG}`]: castData
      });
      const committed = effect.flags?.[MODULE_ID]?.[TIMED_CAST_FLAG];
      if (!effectIsCurrentDocument(effect) || effect.disabled || effect.duration?.value !== duration.value
        || effect.duration?.units !== duration.units || effect.duration?.expired === true
        || effect.duration?.expiry != null || !Number.isFinite(effect.start?.time)
        || !Object.keys(castData).every(key => committed?.[key] === castData[key])) {
        throw new Error("Timed cast timer was not committed");
      }
      syncEffectTimerRegistryMembership(effect);
      return effect;
    } catch (error) {
      // Never leave an unmarked concentration effect behind when its timer
      // cannot be installed: such an effect could never release the Activity.
      try {
        if (effectIsCurrentDocument(effect) && effect.parent === actor && effectIsConcentrationLifecycle(effect)) {
          await actor.endConcentration(effect);
        }
      } catch (cleanupError) { console.warn(`${MODULE_ID} | Failed to end incomplete cast`, cleanupError); }
      // If a committed timed cast survives a failed rollback, refunding its
      // resources would allow a free release. Leave it paid and report failure.
      if (!effectIsCurrentDocument(effect) || !effect.flags?.[MODULE_ID]?.[TIMED_CAST_FLAG]) {
        await refundIncompleteTimedCast(activity, results, choice?.deltas);
      }
      throw error;
    }
  })();
  startingTimedCasts.set(key, pending);
  try { return await pending; }
  finally { startingTimedCasts.delete(key); }
}

async function runHudUse(kind, callback, { activity = null, finishTimedCast = false, validate = null } = {}) {
  const valid = () => !validate || validate();
  if (!valid()) return null;
  const previous = uiState.hudUseSession;
  if (previous) {
    // A replaced preflight must settle its waiting Activity.use invocation.
    if (hudTargetConfirmationState.app) await cancelHudTargetConfirmation();
    uiState.pendingHandUse = null;
    clearHudSpellPlacementRange(previous);
    if (previous.targetCleanupTimer) clearTimeout(previous.targetCleanupTimer);
    await restoreHudTargetingMode(previous);
    if (isHudUseSessionActive(previous)) uiState.hudUseSession = null;
  }
  // The timed-cast path enters native use before callback(), so validate
  // the captured HUD command here as well as after target confirmation.
  if (!valid()) return null;
  if (!finishTimedCast && activity?.canUse !== false && timedCastDuration(activity)
    && !releasingTimedCastActivities.has(timedCastActivityKey(activity))) {
    return beginTimedCast(activity);
  }
  const session = beginHudUseSession(kind, activity);
  try {
    // When Midi-QOL Target Confirmation is available and enabled, keep the
    // existing Midi-driven integration. If that client setting is disabled or
    // unavailable, Dio supplies the equivalent pre-use target phase itself so
    // HUD actions do not depend on a per-client option the GM may not be able
    // to force world-wide.
    if (hudActivityNeedsTargetPreflight(activity)
      && (!hudMidiTargetConfirmationEnabled() || hudActivityNeedsTargetFallback(activity))) {
      const confirmed = await runHudTargetPreflight(activity, session);
      if (!confirmed || !isHudUseSessionActive(session) || !valid()) {
        session.callbackSettled = true;
        await cancelHudUseSession("target-preflight-cancel", session);
        return null;
      }
      session.targetPreflight = {
        confirmed: true,
        ...hudActivityWorkflowIdentity(activity)
      };
      // Remember the chosen native target set before entering Activity.use().
      // Midi-QOL RollComplete remains the normal cleanup boundary.
      queueHudWorkflowTargetCleanupForActivity(activity);
    }

    if (!valid()) {
      session.callbackSettled = true;
      await cancelHudUseSession("stale-context", session);
      return null;
    }
    const result = await callback();
    session.callbackSettled = true;
    clearHudSpellPlacementRange(session);
    // Keep the session alive long enough for late player-side target dialogs.
    // If a prompt is already active, scheduleHudUseTargetCleanup keeps waiting.
    scheduleHudUseTargetCleanup(session, { delay: session.targetPromptSeen ? 500 : 900 });
    return result;
  } catch (error) {
    session.callbackSettled = true;
    await cancelHudUseSession("error", session);
    throw error;
  }
}

// DnD5e's preUseActivity hook is synchronous, so it cannot wait for a player
// to pick targets. Isolate the asynchronous bridge at the public Activity.use
// boundary. This also covers native sheet and chat-card activity invocations;
// no DOM click handlers or system/private methods need to be replaced.
const dioWrappedActivityClasses = new WeakSet();
function installDioActivityTargetBridge() {
  for (const entry of Object.values(CONFIG?.DND5E?.activityTypes ?? {})) {
    const cls = entry?.documentClass;
    if (typeof cls !== "function" || dioWrappedActivityClasses.has(cls)) continue;
    const original = cls.prototype?.use;
    if (typeof original !== "function") continue;
    try {
      cls.prototype.use = async function dioActivityTargetBridge(...args) {
        if (this.item?.isEmbedded === false || this.item?.isOwner === false || this.canUse === false) {
          return original.apply(this, args);
        }
        args = prepareHudActivityUse(this, args);
        if (timedCastDuration(this) && !releasingTimedCastActivities.has(timedCastActivityKey(this))) {
          return beginTimedCast(this, args);
        }
        const preflight = hudActivityNeedsTargetPreflight(this);
        const area = Boolean(String(this?.target?.template?.type ?? "").trim());
        if ((!preflight && !area)
          || (preflight && hudMidiTargetConfirmationEnabled() && !hudActivityNeedsTargetFallback(this))
          || hudActivityWorkflowIdentityMatches(uiState.hudUseSession?.targetPreflight, this)) {
          return original.apply(this, args);
        }
        const existing = uiState.hudUseSession;
        if (!existing || existing.callbackSettled) {
          return runHudUse(`activity:${String(this.type ?? "use")}`,
            () => original.apply(this, args), { activity: this });
        }
        if (!preflight) return original.apply(this, args);
        // Item.use may select an Activity after a HUD session was created.
        // The sheet likewise can trigger a linked Activity during an active use.
        const confirmed = await runHudTargetPreflight(this, existing);
        if (!confirmed || !isHudUseSessionActive(existing)) return null;
        existing.targetPreflight = { confirmed: true, ...hudActivityWorkflowIdentity(this) };
        queueHudWorkflowTargetCleanupForActivity(this);
        return original.apply(this, args);
      };
      dioWrappedActivityClasses.add(cls);
    } catch (error) {
      console.warn(`${MODULE_ID} | Unable to install targeting bridge for ${String(entry?.type ?? cls.name)}`, error);
    }
  }
}

function onHudUseEscape(event) {
  if (targetingSubsystem.handleKeyDown(event)) return;
  if (event.key !== "Escape") return;
  if (hudTargetConfirmationState.app) {
    event.preventDefault();
    event.stopPropagation();
    void cancelHudTargetConfirmation();
    return;
  }
  let rerender = false;
  if (uiState.statusDurationEditor) {
    uiState.statusDurationEditor = null;
    rerender = true;
  } else if (uiState.statusMenu) {
    uiState.statusMenu = false;
    uiState.statusMenuAnchor = null;
    rerender = true;
  }
  if (uiState.movementMenu) {
    uiState.movementMenu = false;
    rerender = true;
  }
  if (rerender) scheduleRender();
  if (!uiState.hudUseSession) return;
  const session = uiState.hudUseSession;
  // Let the dnd5e dialog process Escape first, then restore the normal token tool.
  setTimeout(() => void cancelHudUseSession("escape", session), 0);
}

function midiTargetConfirmationClass() {
  return globalThis.MidiQOL?.apps?.TargetConfirmationDialog
    ?? globalThis.MidiQol?.apps?.TargetConfirmationDialog
    ?? globalThis.midiQOL?.apps?.TargetConfirmationDialog
    ?? null;
}

function isMidiTargetConfirmationApplication(application) {
  const TargetConfirmationDialog = midiTargetConfirmationClass();
  if (TargetConfirmationDialog && application instanceof TargetConfirmationDialog) return true;
  // Midi's global API shape can differ between GM and player clients. Do not
  // require that public class export to exist before recognizing the dialog.
  if (application?.constructor?.name === "TargetConfirmationDialog") return true;
  const signature = [
    application?.constructor?.name,
    application?.id,
    application?.options?.id,
    ...(Array.isArray(application?.options?.classes) ? application.options.classes : [])
  ].filter(Boolean).join(" ").toLowerCase().replace(/[^a-z0-9]+/g, "");
  return signature.includes("targetconfirmation");
}

function hudTargetTokenId(token) {
  return String(token?.id ?? token?.document?.id ?? "");
}

function hudTargetSelectedTokens() {
  return Array.from(game.user?.targets ?? []).filter(token => token?.document);
}

function hudTargetConfirmationWorkflowIdentity() {
  const app = hudTargetConfirmationState.app;
  const activity = hudTargetConfirmationActivity();
  const item = activity?.item ?? app?.data?.item ?? null;
  const actor = activity?.actor ?? item?.actor ?? app?.data?.actor ?? null;
  return {
    activityUuid: String(activity?.uuid ?? ""),
    activityId: String(activity?.id ?? ""),
    itemUuid: String(item?.uuid ?? ""),
    itemId: String(item?.id ?? ""),
    actorUuid: String(actor?.uuid ?? ""),
    actorId: String(actor?.id ?? "")
  };
}

function hudActivityWorkflowIdentity(activity) {
  const item = activity?.item ?? null;
  const actor = activity?.actor ?? item?.actor ?? null;
  return {
    activityUuid: String(activity?.uuid ?? ""),
    activityId: String(activity?.id ?? ""),
    itemUuid: String(item?.uuid ?? ""),
    itemId: String(item?.id ?? ""),
    actorUuid: String(actor?.uuid ?? ""),
    actorId: String(actor?.id ?? "")
  };
}

function queueHudWorkflowTargetCleanupForActivity(activity, targets = hudTargetSelectedTokens(), workflow = null) {
  const workflowCycle = workflow && hudWorkflowTargetCycles.get(workflow);
  if (workflowCycle != null && workflowCycle !== hudTargetCycle) return false;
  const targetIds = Array.from(targets ?? []).map(target => typeof target === "string" ? target : hudTargetTokenId(target)).filter(Boolean);
  const identity = activity ? hudActivityWorkflowIdentity(activity) : hudTargetConfirmationWorkflowIdentity();
  const now = Date.now();
  for (let i = pendingHudWorkflowTargetCleanups.length - 1; i >= 0; i--) {
    if ((now - Number(pendingHudWorkflowTargetCleanups[i]?.createdAt ?? 0)) > 300000) pendingHudWorkflowTargetCleanups.splice(i, 1);
  }
  const existing = pendingHudWorkflowTargetCleanups.find(record => record.cycle === hudTargetCycle
    && hudWorkflowTargetCleanupMatches(record, { activity, __dioIdentityOnly: true }) && (!workflow || !record.workflow || record.workflow === workflow));
  const record = {
    ...identity,
    targetIds: Array.from(new Set(targetIds)),
    cycle: hudTargetCycle,
    workflow: workflow ?? existing?.workflow ?? null,
    createdAt: now
  };
  if (existing) Object.assign(existing, record);
  else pendingHudWorkflowTargetCleanups.push(record);
  if (workflow) hudWorkflowTargetCycles.set(workflow, hudTargetCycle);
  if (pendingHudWorkflowTargetCleanups.length > 16) pendingHudWorkflowTargetCleanups.splice(0, pendingHudWorkflowTargetCleanups.length - 16);
  return true;
}

function queueHudWorkflowTargetCleanup() {
  return queueHudWorkflowTargetCleanupForActivity(hudTargetConfirmationActivity());
}

function hudWorkflowIdentity(workflow) {
  const activity = workflow?.activity ?? workflow?.subject ?? null;
  const item = activity?.item ?? workflow?.item ?? null;
  const actor = activity?.actor ?? workflow?.actor ?? item?.actor ?? null;
  return {
    activityUuid: String(activity?.uuid ?? ""),
    activityId: String(activity?.id ?? workflow?.activityId ?? ""),
    itemUuid: String(item?.uuid ?? ""),
    itemId: String(item?.id ?? workflow?.itemId ?? ""),
    actorUuid: String(actor?.uuid ?? ""),
    actorId: String(actor?.id ?? "")
  };
}

function hudWorkflowTargetCleanupMatches(record, workflow) {
  if (!record || !workflow) return false;
  const cycle = hudWorkflowTargetCycles.get(workflow);
  if (cycle != null && record.cycle !== cycle) return false;
  if (record.workflow && record.workflow !== workflow && !workflow.__dioIdentityOnly) return false;
  const identity = hudWorkflowIdentity(workflow);
  if (record.actorUuid && identity.actorUuid && record.actorUuid !== identity.actorUuid) return false;
  if (!record.actorUuid && record.actorId && identity.actorId && record.actorId !== identity.actorId) return false;
  if (record.itemUuid && identity.itemUuid && record.itemUuid !== identity.itemUuid) return false;
  if (!record.itemUuid && record.itemId && identity.itemId && record.itemId !== identity.itemId) return false;
  if (record.activityUuid && identity.activityUuid && record.activityUuid !== identity.activityUuid) return false;
  if (!record.activityUuid && record.activityId && identity.activityId && record.activityId !== identity.activityId) return false;
  return Boolean((record.itemUuid && identity.itemUuid) || (record.itemId && identity.itemId));
}

function clearHudWorkflowTargets(workflow) {
  const now = Date.now();
  for (let i = pendingHudWorkflowTargetCleanups.length - 1; i >= 0; i--) {
    if ((now - Number(pendingHudWorkflowTargetCleanups[i]?.createdAt ?? 0)) > 300000) pendingHudWorkflowTargetCleanups.splice(i, 1);
  }
  const index = pendingHudWorkflowTargetCleanups.findIndex(record => hudWorkflowTargetCleanupMatches(record, workflow));
  if (index < 0) return false;
  const [record] = pendingHudWorkflowTargetCleanups.splice(index, 1);
  const wanted = new Set((record?.targetIds ?? []).map(String));
  for (const token of hudTargetSelectedTokens()) {
    if (!wanted.has(hudTargetTokenId(token))) continue;
    setHudTargetState(token, false);
  }
  scheduleHudTargetDistanceIndicatorRefresh();
  return true;
}

function hudTargetConfirmationActivity() {
  return hudTargetConfirmationState.app?.data?.activity ?? null;
}

function hudRangeSourceIsCurrent(token) {
  const doc = token?.document;
  if (!canvas?.ready || !doc?.id || doc.parent !== canvas.scene || token.destroyed
    || canvas.scene?.tokens?.get?.(doc.id) !== doc || doc.object !== token) return false;
  try { return hudTokenCanRead(token) && Boolean(game.user?.isGM || token.isVisible === true); }
  catch (_error) { return false; }
}

function hudTargetRangeSourceToken(activity = hudTargetConfirmationActivity(), session = uiState.hudUseSession) {
  const actor = activity?.actor ?? activity?.item?.actor ?? session?.rangeSourceDocument?.actor ?? uiState.actor ?? null;
  if (!actor) return null;
  const matches = token => hudRangeSourceIsCurrent(token) && sameHudActor(token.actor, actor);
  // A HUD use keeps its original source, even if the player subsequently
  // selects another linked token of the same Actor or changes scenes.
  if (session && Object.prototype.hasOwnProperty.call(session, "rangeScene")) {
    if (session.rangeScene !== canvas?.scene) return null;
    const source = session.rangeSourceDocument?.object;
    return matches(source) && source.document === session.rangeSourceDocument ? source : null;
  }
  if (actor.token || actor.isToken) {
    const doc = actor.token?.document ?? actor.token;
    return matches(doc?.object) && doc.object.document === doc ? doc.object : null;
  }
  const current = uiState.token;
  if (matches(current)) return current;
  const candidates = Array.from(canvas?.tokens?.placeables ?? []).filter(matches);
  const controlled = candidates.filter(token => (canvas?.tokens?.controlled ?? []).includes(token));
  if (controlled.length === 1) return controlled[0];
  return candidates.length === 1 ? candidates[0] : null;
}

// Distance labels, target-range outline, and placement-reach implementation moved to scripts/scene-overlay/distance-overlay.js.


function hudTargetTokenById(id) {
  const wanted = String(id ?? "");
  const scene = hudTargetConfirmationState.scene;
  if (!wanted || !scene || scene !== canvas?.scene) return null;
  const doc = scene.tokens?.get?.(wanted);
  const token = doc?.object;
  if (!doc || doc.parent !== scene || token?.document !== doc || token.destroyed) return null;
  if (game.user?.isGM) return token;
  if (doc.hidden) return null;
  try { return token.isVisible === true ? token : null; }
  catch (_error) { return null; }
}

function hudTargetCachedTokens() {
  const tokens = [];
  for (const id of Array.from(hudTargetConfirmationState.cachedTargetIds)) {
    const token = hudTargetTokenById(id);
    if (!token?.document) {
      hudTargetConfirmationState.cachedTargetIds.delete(id);
      hudTargetConfirmationState.manuallyDisabledTargetIds.delete(id);
      hudTargetConfirmationState.cachedTargetPresentation.delete(id);
      continue;
    }
    tokens.push(token);
  }
  return tokens;
}

function hudTargetConfirmationSnapshot() {
  return {
    cachedTargetIds: Array.from(hudTargetConfirmationState.cachedTargetIds),
    manuallyDisabledTargetIds: Array.from(hudTargetConfirmationState.manuallyDisabledTargetIds),
    relationFilter: String(hudTargetConfirmationState.relationFilter ?? "all"),
    includeUnconscious: Boolean(hudTargetConfirmationState.includeUnconscious),
    wrapsCorners: Boolean(hudTargetConfirmationState.wrapsCorners)
  };
}

function sameHudTargetConfirmationSnapshot(a, b) {
  if (!a || !b) return false;
  if (a.relationFilter !== b.relationFilter
    || a.includeUnconscious !== b.includeUnconscious
    || a.wrapsCorners !== b.wrapsCorners) return false;
  const ai = Array.isArray(a.cachedTargetIds) ? a.cachedTargetIds : [];
  const bi = Array.isArray(b.cachedTargetIds) ? b.cachedTargetIds : [];
  if (ai.length !== bi.length || !ai.every((id, index) => id === bi[index])) return false;
  const ad = Array.isArray(a.manuallyDisabledTargetIds) ? a.manuallyDisabledTargetIds : [];
  const bd = Array.isArray(b.manuallyDisabledTargetIds) ? b.manuallyDisabledTargetIds : [];
  return ad.length === bd.length && ad.every((id, index) => id === bd[index]);
}

function pushHudTargetConfirmationHistory() {
  const snapshot = hudTargetConfirmationSnapshot();
  const last = hudTargetConfirmationState.history.at?.(-1) ?? hudTargetConfirmationState.history[hudTargetConfirmationState.history.length - 1];
  if (!sameHudTargetConfirmationSnapshot(last, snapshot)) hudTargetConfirmationState.history.push(snapshot);
}

function suppressHudTargetEvent(id, targeted) {
  const key = String(id ?? "");
  if (!key) return;
  const value = Boolean(targeted);
  hudTargetConfirmationState.suppressedTargetEvents.set(key, value);
  queueMicrotask(() => {
    if (hudTargetConfirmationState.suppressedTargetEvents.get(key) === value) {
      hudTargetConfirmationState.suppressedTargetEvents.delete(key);
    }
  });
}

function setHudTargetState(token, targeted, { suppressCache = false } = {}) {
  if (!token || typeof token.setTarget !== "function") return;
  const value = Boolean(targeted);
  const id = hudTargetTokenId(token);
  if (suppressCache && id) suppressHudTargetEvent(id, value);
  targetingSubsystem?.noteExplicitTargetState?.(token, value);
  token.setTarget(value, { user: game.user, releaseOthers: false, groupSelection: true });
}

function syncHudTargetSelectionFromCache({ resumeNative = true } = {}) {
  if (!hudTargetConfirmationState.app) return 0;
  if (hudTargetConfirmationState.scene !== canvas?.scene) {
    hudTargetCachedTokens();
    return 0;
  }
  // Prune inaccessible cards even during grace-turn detachment; do not
  // resume or write another workflow's native target pool.
  const available = hudTargetCachedTokens();
  if (targetingSubsystem.active() && !targetingSubsystem.nativeTargetsAttached()) {
    if (!resumeNative) {
      scheduleHudTargetConfirmationRender();
      scheduleHudTargetRangeHighlightRefresh();
      scheduleHudTargetDistanceIndicatorRefresh();
      return 0;
    }
    targetingSubsystem.attachSnapshotToNativeTargets("hud-resume");
  }
  const sourceToken = hudTargetRangeSourceToken();
  const cachedIds = hudTargetConfirmationState.cachedTargetIds;
  const activeIds = new Set(hudTargetSelectedTokens().map(hudTargetTokenId).filter(Boolean));
  let changed = 0;

  for (const token of available) {
    const id = hudTargetTokenId(token);
    const shouldTarget = !hudTargetConfirmationState.manuallyDisabledTargetIds.has(id)
      && hudTargetPassesUiFilters(token, sourceToken);
    const targeted = activeIds.has(id);
    if (shouldTarget === targeted) continue;
    changed += 1;
    setHudTargetState(token, shouldTarget, { suppressCache: true });
  }

  // The cache is authoritative while this dialog is open. Any scene target
  // absent from the restored/current cache must be released; ordinary user
  // additions arrive through targetToken first and are inserted into the cache.
  for (const token of hudTargetSelectedTokens()) {
    const id = hudTargetTokenId(token);
    if (!id || cachedIds.has(id)) continue;
    changed += 1;
    setHudTargetState(token, false, { suppressCache: true });
  }

  if (changed) {
    scheduleHudTargetRangeHighlightRefresh();
    scheduleHudTargetDistanceIndicatorRefresh();
  }
  scheduleHudTargetConfirmationRender();
  return changed;
}

function restoreHudTargetConfirmationSnapshot(snapshot) {
  if (!snapshot) return false;
  hudTargetConfirmationState.cachedTargetIds = new Set((snapshot.cachedTargetIds ?? []).map(String));
  hudTargetConfirmationState.manuallyDisabledTargetIds = new Set((snapshot.manuallyDisabledTargetIds ?? []).map(String)
    .filter(id => hudTargetConfirmationState.cachedTargetIds.has(id)));
  hudTargetConfirmationState.relationFilter = ["all", "allies", "enemies"].includes(snapshot.relationFilter)
    ? snapshot.relationFilter : "all";
  hudTargetConfirmationState.includeUnconscious = snapshot.includeUnconscious !== false;
  hudTargetConfirmationState.wrapsCorners = snapshot.wrapsCorners !== false;
  syncHudTargetSelectionFromCache();
  return true;
}

function removeHudTargetConfirmationRoot() {
  hudTargetConfirmationState.root?.remove?.();
  hudTargetConfirmationState.root = null;
}

function teardownHudTargetConfirmation(application = null) {
  if (application && hudTargetConfirmationState.app && application !== hudTargetConfirmationState.app) return;
  const holdApp = application ?? hudTargetConfirmationState.app;
  const hold = holdApp && hudTargetTimerHolds.get(holdApp);
  if (hold) {
    combatCarousel.endInteractionHold(hold);
    hudTargetTimerHolds.delete(holdApp);
  }
  targetingSubsystem.end();
  if (hudTargetConfirmationState.targetHookId !== null) {
    Hooks.off("targetToken", hudTargetConfirmationState.targetHookId);
    hudTargetConfirmationState.targetHookId = null;
  }
  if (hudTargetConfirmationState.tokenUpdateHookId !== null) {
    Hooks.off("updateToken", hudTargetConfirmationState.tokenUpdateHookId);
    hudTargetConfirmationState.tokenUpdateHookId = null;
  }
  tokenDistanceSubsystem.teardownTargetConfirmationOverlay();
  removeHudTargetConfirmationRoot();
  hudTargetConfirmationState.app = null;
  hudTargetConfirmationState.scene = null;
  hudTargetConfirmationState.context = null;
  hudTargetConfirmationState.cachedTargetIds = new Set();
  hudTargetConfirmationState.cachedTargetPresentation = new Map();
  hudTargetConfirmationState.manuallyDisabledTargetIds = new Set();
  hudTargetConfirmationState.suppressedTargetEvents.clear();
  hudTargetConfirmationState.history = [];
  hudTargetConfirmationState.renderQueued = false;
  hudTargetConfirmationState.closing = false;
  hudTargetConfirmationState.relationFilter = "all";
  hudTargetConfirmationState.includeUnconscious = true;
  hudTargetConfirmationState.wrapsCorners = true;
  scheduleHudTargetDistanceIndicatorRefresh();
}

function hudTargetConfirmationVerticalPosition() {
  const value = Number(layoutSettings()?.targetConfirmationVerticalPosition ?? 76);
  return Number.isFinite(value) ? Math.max(15, Math.min(85, value)) : 76;
}

function applyHudTargetConfirmationVerticalPosition(root = hudTargetConfirmationState.root) {
  root?.style?.setProperty?.("--dio-target-confirmation-top", `${hudTargetConfirmationVerticalPosition()}%`);
}

function ensureHudTargetConfirmationRoot() {
  let root = hudTargetConfirmationState.root;
  if (root?.isConnected) return root;
  root = document.createElement("div");
  root.id = "dio-hud-target-confirmation";
  root.className = "dio-hud-target-confirmation";
  root.innerHTML = `<section class="dio-hud-target-confirmation-panel" role="dialog" aria-modal="false" aria-label="${escapeHTML(localize("DIOHUD.TargetConfirmation.Title"))}">
    <div class="dio-hud-target-confirmation-content">
      <header class="dio-hud-target-confirmation-header"></header>
      <div class="dio-hud-target-confirmation-body">
        <aside class="dio-hud-target-confirmation-sidebar">
          <div class="dio-hud-target-confirmation-filter-group" role="radiogroup" aria-label="${escapeHTML(localize("DIOHUD.TargetConfirmation.FilterGroup"))}">
            <button type="button" class="dio-hud-target-confirmation-filter-row" data-target-filter="all" role="radio">
              <span>${escapeHTML(localize("DIOHUD.TargetConfirmation.FilterAll"))}</span><span class="dio-hud-target-confirmation-marker is-gray" aria-hidden="true"></span>
            </button>
            <button type="button" class="dio-hud-target-confirmation-filter-row" data-target-filter="allies" role="radio">
              <span>${escapeHTML(localize("DIOHUD.TargetConfirmation.FilterAllies"))}</span><span class="dio-hud-target-confirmation-marker is-green" aria-hidden="true"></span>
            </button>
            <button type="button" class="dio-hud-target-confirmation-filter-row" data-target-filter="enemies" role="radio">
              <span>${escapeHTML(localize("DIOHUD.TargetConfirmation.FilterEnemies"))}</span><span class="dio-hud-target-confirmation-marker is-red" aria-hidden="true"></span>
            </button>
          </div>
          <div class="dio-hud-target-confirmation-toggle-group">
            <label class="dio-hud-target-confirmation-toggle-row">
              <span>${escapeHTML(localize("DIOHUD.TargetConfirmation.IncludeUnconscious"))}</span>
              <input type="checkbox" data-target-option="includeUnconscious">
            </label>
            <label class="dio-hud-target-confirmation-toggle-row">
              <span>${escapeHTML(localize("DIOHUD.TargetConfirmation.WrapsCorners"))}</span>
              <input type="checkbox" data-target-option="wrapsCorners">
            </label>
          </div>
        </aside>
        <div class="dio-hud-target-confirmation-targets-wrap">
          <div class="dio-hud-target-confirmation-targets"></div>
        </div>
      </div>
      <nav class="dio-hud-target-confirmation-controls" aria-label="${escapeHTML(localize("DIOHUD.TargetConfirmation.Controls"))}">
        <button type="button" data-target-confirmation-action="confirm" class="is-confirm" title="${escapeHTML(localize("DIOHUD.TargetConfirmation.Roll"))}" aria-label="${escapeHTML(localize("DIOHUD.TargetConfirmation.Roll"))}"><i class="fa-solid fa-check" aria-hidden="true"></i></button>
        <button type="button" data-target-confirmation-action="undo" class="is-undo" title="${escapeHTML(localize("DIOHUD.TargetConfirmation.Undo"))}" aria-label="${escapeHTML(localize("DIOHUD.TargetConfirmation.Undo"))}"><i class="fa-solid fa-arrow-rotate-left" aria-hidden="true"></i></button>
        <button type="button" data-target-confirmation-action="clear" class="is-clear" title="${escapeHTML(localize("DIOHUD.TargetConfirmation.Clear"))}" aria-label="${escapeHTML(localize("DIOHUD.TargetConfirmation.Clear"))}"><span aria-hidden="true">⭕</span></button>
        <button type="button" data-target-confirmation-action="cancel" class="is-cancel" title="${escapeHTML(localize("DIOHUD.TargetConfirmation.Cancel"))}" aria-label="${escapeHTML(localize("DIOHUD.TargetConfirmation.Cancel"))}"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
      </nav>
    </div>
  </section>`;
  root.addEventListener("click", event => {
    const button = event.target?.closest?.("[data-target-confirmation-action]");
    if (button) {
      event.preventDefault();
      event.stopPropagation();
      const action = button.dataset.targetConfirmationAction;
      if (action === "confirm") void confirmHudTargetConfirmation();
      else if (action === "cancel") void cancelHudTargetConfirmation();
      else if (action === "clear") clearHudTargetConfirmationTargets();
      else if (action === "undo") undoHudTargetConfirmationTarget();
      return;
    }
    const portraitTarget = event.target?.closest?.("[data-target-token-id]");
    if (portraitTarget?.dataset?.targetTokenId) {
      event.preventDefault();
      event.stopPropagation();
      toggleHudTargetConfirmationCachedTarget(portraitTarget.dataset.targetTokenId);
      return;
    }
    const filterRow = event.target?.closest?.("[data-target-filter]");
    if (filterRow?.dataset?.targetFilter) {
      event.preventDefault();
      event.stopPropagation();
      setHudTargetConfirmationRelationFilter(filterRow.dataset.targetFilter);
      return;
    }
    if (event.target?.closest?.(".dio-hud-target-confirmation-toggle-row")) {
      // Preserve the native label/checkbox toggle but keep the click entirely
      // inside the overlay so document-level target handlers cannot treat it as
      // a canvas click and clear the current target set.
      event.stopPropagation();
    }
  });
  root.addEventListener("contextmenu", event => {
    const portraitTarget = event.target?.closest?.("[data-target-token-id]");
    if (!portraitTarget?.dataset?.targetTokenId) return;
    event.preventDefault();
    event.stopPropagation();
    toggleHudTargetConfirmationCachedTarget(portraitTarget.dataset.targetTokenId);
  });
  root.addEventListener("change", event => {
    const option = event.target?.closest?.("[data-target-option]");
    if (!option?.dataset?.targetOption) return;
    setHudTargetConfirmationFlag(option.dataset.targetOption, option.checked);
  });
  root.addEventListener("keydown", event => {
    if (!['Enter', ' '].includes(event.key)) return;
    const portraitTarget = event.target?.closest?.("[data-target-token-id]");
    if (!portraitTarget?.dataset?.targetTokenId) return;
    event.preventDefault();
    event.stopPropagation();
    toggleHudTargetConfirmationCachedTarget(portraitTarget.dataset.targetTokenId);
  });
  applyHudTargetConfirmationVerticalPosition(root);
  document.body.appendChild(root);
  hudTargetConfirmationState.root = root;
  return root;
}

function hudTargetContextPresentation(token) {
  const id = hudTargetTokenId(token);
  if (!id || hudTargetTokenById(id) !== token) return null;
  const cached = hudTargetConfirmationState.cachedTargetPresentation.get(id);
  if (cached) return cached;

  const contextTargets = Array.isArray(hudTargetConfirmationState.context?.targets)
    ? hudTargetConfirmationState.context.targets
    : [];
  const uuid = String(token?.document?.uuid ?? "");
  const context = contextTargets.find(entry => String(entry?.uuid ?? "") === uuid) ?? {};
  let img = String(context.img ?? token?.actor?.img ?? token?.document?.texture?.src ?? "icons/svg/mystery-man.svg");
  if (/\.(?:webm|mp4|m4v|ogv|ogg)(?:[?#]|$)/i.test(img)) {
    img = String(token?.actor?.img ?? token?.document?.texture?.src ?? "icons/svg/mystery-man.svg");
  }
  const presentation = Object.freeze({
    img,
    name: String(context.name ?? token?.document?.name ?? token?.name ?? token?.actor?.name ?? ""),
    details: String(context.details ?? ""),
    disposition: String(context.displayedDisposition ?? "")
  });
  hudTargetConfirmationState.cachedTargetPresentation.set(id, presentation);
  return presentation;
}

function cacheHudTargetConfirmationPresentations(tokens = hudTargetCachedTokens()) {
  for (const token of tokens ?? []) hudTargetContextPresentation(token);
}

function hudTargetContextEntries() {
  const activeIds = targetingSubsystem.active()
    ? targetingSubsystem.snapshotTargetIds()
    : new Set(hudTargetSelectedTokens().map(hudTargetTokenId).filter(Boolean));
  const sourceToken = hudTargetRangeSourceToken();
  return hudTargetCachedTokens().map(token => {
    const id = hudTargetTokenId(token);
    const uuid = String(token.document?.uuid ?? "");
    const presentation = hudTargetContextPresentation(token) ?? {};
    return {
      token,
      id,
      uuid,
      img: String(presentation.img ?? "icons/svg/mystery-man.svg"),
      name: String(presentation.name ?? ""),
      details: String(presentation.details ?? ""),
      disposition: String(presentation.disposition ?? ""),
      active: activeIds.has(id),
      manuallyDisabled: hudTargetConfirmationState.manuallyDisabledTargetIds.has(id),
      eligible: hudTargetPassesUiFilters(token, sourceToken)
    };
  });
}

function hudTargetDispositionKind(token) {
  const value = Number(token?.document?.disposition ?? CONST.TOKEN_DISPOSITIONS?.NEUTRAL ?? 0);
  const dispositions = CONST.TOKEN_DISPOSITIONS ?? {};
  if (value === Number(dispositions.FRIENDLY ?? 1)) return "friendly";
  if (value === Number(dispositions.HOSTILE ?? -1) || value === Number(dispositions.SECRET ?? -2)) return "hostile";
  return "neutral";
}

function hudTargetMatchesRelationFilter(token, sourceToken = hudTargetRangeSourceToken()) {
  const filter = String(hudTargetConfirmationState.relationFilter ?? "all");
  if (filter === "all") return true;
  const sourceKind = hudTargetDispositionKind(sourceToken);
  const targetKind = hudTargetDispositionKind(token);
  if (filter === "allies") return sourceKind !== "neutral" && targetKind === sourceKind;
  if (filter === "enemies") {
    if (sourceKind === "friendly") return targetKind === "hostile";
    if (sourceKind === "hostile") return targetKind === "friendly";
    return false;
  }
  return true;
}

function hudTargetIsUnconscious(token) {
  return actorHasConfiguredStatus(token?.actor, "unconscious");
}

function hudTargetPassesCornerRule(token, sourceToken = hudTargetRangeSourceToken()) {
  if (hudTargetConfirmationState.wrapsCorners) return true;
  if (!sourceToken || !token || sourceToken === token) return true;
  try {
    const origin = sourceToken.center ?? new PIXI.Point(sourceToken.x + ((sourceToken.w ?? 0) / 2), sourceToken.y + ((sourceToken.h ?? 0) / 2));
    const destination = token.center ?? new PIXI.Point(token.x + ((token.w ?? 0) / 2), token.y + ((token.h ?? 0) / 2));
    const collision = CONFIG?.Canvas?.polygonBackends?.sight?.testCollision?.(origin, destination, { mode: "any", type: "sight" });
    return !collision;
  } catch (_error) {
    return true;
  }
}

function hudTargetPassesUiFilters(token, sourceToken = hudTargetRangeSourceToken()) {
  if (!token?.document) return false;
  if (!hudTargetWithinActivityRange(token, hudTargetConfirmationActivity(), sourceToken)) return false;
  if (!hudTargetMatchesRelationFilter(token, sourceToken)) return false;
  if (!hudTargetConfirmationState.includeUnconscious && hudTargetIsUnconscious(token)) return false;
  if (!hudTargetPassesCornerRule(token, sourceToken)) return false;
  return true;
}

function hudTargetWithinActivityRange(token, activity, sourceToken = hudTargetRangeSourceToken(activity)) {
  if (!activity || String(activity?.target?.template?.type ?? "").trim()) return true;
  const limit = hudTargetRangeLimit(activity);
  if (limit === null || limit === Infinity || !sourceToken || sourceToken === token) return true;
  const distance = hudTargetTokenDistance(sourceToken, token);
  return !Number.isFinite(distance) || distance <= limit + 1e-6;
}

function applyHudTargetConfirmationUiFilters() {
  return syncHudTargetSelectionFromCache();
}

function setHudTargetConfirmationRelationFilter(value) {
  const next = ["all", "allies", "enemies"].includes(String(value)) ? String(value) : "all";
  if (hudTargetConfirmationState.relationFilter === next) return;
  pushHudTargetConfirmationHistory();
  hudTargetConfirmationState.relationFilter = next;
  syncHudTargetSelectionFromCache();
}

function setHudTargetConfirmationFlag(flag, active) {
  const key = String(flag);
  if (!["includeUnconscious", "wrapsCorners"].includes(key)) return;
  const value = Boolean(active);
  if (hudTargetConfirmationState[key] === value) return;
  pushHudTargetConfirmationHistory();
  hudTargetConfirmationState[key] = value;
  syncHudTargetSelectionFromCache();
}

function toggleHudTargetConfirmationCachedTarget(id) {
  const key = String(id ?? "");
  if (!key || !hudTargetConfirmationState.cachedTargetIds.has(key) || !hudTargetTokenById(key)) return false;
  pushHudTargetConfirmationHistory();
  const disabled = hudTargetConfirmationState.manuallyDisabledTargetIds.has(key);
  if (disabled) hudTargetConfirmationState.manuallyDisabledTargetIds.delete(key);
  else hudTargetConfirmationState.manuallyDisabledTargetIds.add(key);
  syncHudTargetSelectionFromCache();
  return true;
}

function hudTargetConfirmationActivityName() {
  const app = hudTargetConfirmationState.app;
  const activity = app?.data?.activity;
  return String(activity?.name ?? activity?.item?.name ?? "").trim();
}

function renderHudTargetConfirmation() {
  hudTargetConfirmationState.renderQueued = false;
  const app = hudTargetConfirmationState.app;
  if (!app) return;
  const root = ensureHudTargetConfirmationRoot();
  const entries = hudTargetContextEntries();
  const header = root.querySelector(".dio-hud-target-confirmation-header");
  const targets = root.querySelector(".dio-hud-target-confirmation-targets");
  const maxRaw = Number(app?.data?.maxTargets);
  const hasMax = Number.isFinite(maxRaw) && maxRaw > 0;
  const activityName = hudTargetConfirmationActivityName();
  const activeCount = targetingSubsystem.active()
    ? targetingSubsystem.snapshotTargetIds().size
    : hudTargetSelectedTokens().length;
  const count = hasMax ? `${activeCount}/${Math.round(maxRaw)}` : String(activeCount);
  if (header) {
    header.innerHTML = `<strong>${escapeHTML(activityName || localize("DIOHUD.TargetConfirmation.Title"))}</strong><span>${escapeHTML(localize("DIOHUD.TargetConfirmation.Targets"))}: ${escapeHTML(count)}</span>`;
  }
  const columns = Math.max(1, Math.min(8, entries.length || 1));
  const gridWidth = (columns * 74) + (Math.max(0, columns - 1) * 12);
  const panelWidth = 188 + 14 + gridWidth + 68;
  root.style.setProperty("--dio-target-columns", String(columns));
  root.style.setProperty("--dio-target-grid-width", `${gridWidth}px`);
  root.style.setProperty("--dio-target-panel-width", `${panelWidth}px`);
  if (targets) {
    if (!entries.length) {
      const areaPlacement = app.__dioTargetPreflight && String(app?.data?.activity?.target?.template?.type ?? "").trim();
      const instruction = localize(areaPlacement ? "DIOHUD.TargetConfirmation.PlaceArea" : "DIOHUD.TargetConfirmation.SelectTargets");
      targets.innerHTML = `<div class="dio-hud-target-confirmation-empty"><i class="fa-solid fa-crosshairs" aria-hidden="true"></i><span>${escapeHTML(instruction)}</span></div>`;
    } else {
      targets.innerHTML = entries.map(entry => {
        const detailText = [entry.name, entry.details, entry.disposition].filter(Boolean).join(" • ");
        const inactiveClass = entry.eligible && entry.active ? "" : " is-filtered-out";
        const manualClass = entry.manuallyDisabled ? " is-manually-disabled" : "";
        return `<div class="dio-hud-target-confirmation-target${inactiveClass}${manualClass}" data-target-token-id="${escapeHTML(entry.id)}" title="${escapeHTML(detailText)}" aria-label="${escapeHTML(detailText || entry.name || "target")}" role="button" tabindex="0" aria-pressed="${entry.active ? "true" : "false"}">
          <span class="dio-hud-target-confirmation-portrait"><img src="${escapeHTML(entry.img)}" alt=""></span>
          ${entry.name ? `<span class="dio-hud-target-confirmation-name">${escapeHTML(entry.name)}</span>` : ""}
        </div>`;
      }).join("");
    }
  }
  for (const row of root.querySelectorAll('[data-target-filter]')) {
    const active = String(row.dataset.targetFilter ?? "") === String(hudTargetConfirmationState.relationFilter ?? "all");
    row.classList.toggle('is-active', active);
    row.setAttribute('aria-checked', active ? 'true' : 'false');
  }
  for (const option of root.querySelectorAll('[data-target-option]')) {
    if (option.dataset.targetOption === 'includeUnconscious') option.checked = Boolean(hudTargetConfirmationState.includeUnconscious);
    if (option.dataset.targetOption === 'wrapsCorners') option.checked = Boolean(hudTargetConfirmationState.wrapsCorners);
  }
  const clear = root.querySelector('[data-target-confirmation-action="clear"]');
  const undo = root.querySelector('[data-target-confirmation-action="undo"]');
  if (clear) clear.disabled = entries.length === 0;
  if (undo) undo.disabled = hudTargetConfirmationState.history.length === 0;
  requestAnimationFrame(() => root.classList.add("is-visible"));
}

function scheduleHudTargetConfirmationRender() {
  if (hudTargetConfirmationState.renderQueued) return;
  hudTargetConfirmationState.renderQueued = true;
  requestAnimationFrame(renderHudTargetConfirmation);
}

function beginHudTargetConfirmation(application, context = null) {
  if (!application || !uiState.hudUseSession) return false;
  uiState.hudUseSession.targetPromptSeen = true;
  if (uiState.hudUseSession.targetCleanupTimer) {
    clearTimeout(uiState.hudUseSession.targetCleanupTimer);
    uiState.hudUseSession.targetCleanupTimer = 0;
  }
  const isNewApplication = hudTargetConfirmationState.app !== application;
  if (!isNewApplication && hudTargetConfirmationState.scene !== canvas?.scene) return false;
  if (hudTargetConfirmationState.app && isNewApplication) teardownHudTargetConfirmation();
  if (isNewApplication) areaPreviewTargeting.restoreConfirmedTargets(application?.data?.activity);
  hudTargetConfirmationState.app = application;
  if (isNewApplication) hudTargetConfirmationState.scene = canvas?.scene ?? null;
  hudTargetConfirmationState.context = context ?? hudTargetConfirmationState.context;
  if (!hudTargetTimerHolds.has(application)) {
    const hold = combatCarousel.beginInteractionHold("targets", application?.data?.activity, application?.id ?? uiState.hudUseSession?.id);
    if (hold) hudTargetTimerHolds.set(application, hold);
  }
  targetingSubsystem.begin({
    id: String(application?.id ?? uiState.hudUseSession?.id ?? "hud-targeting"),
    source: "hud-target-confirmation",
    activity: application?.data?.activity ?? null,
    maxTargets: application?.data?.maxTargets ?? null,
    selectionMethods: ["token", "rectangle", "template", "region"],
    autoAcquireAreas: false,
    cancel: () => cancelHudTargetConfirmation()
  });
  if (isNewApplication) {
    hudTargetConfirmationState.relationFilter = "all";
    hudTargetConfirmationState.includeUnconscious = true;
    hudTargetConfirmationState.wrapsCorners = true;
    const selected = hudTargetSelectedTokens().filter(token => hudTargetTokenById(hudTargetTokenId(token)) === token);
    hudTargetConfirmationState.cachedTargetIds = new Set(selected.map(hudTargetTokenId).filter(Boolean));
    hudTargetConfirmationState.cachedTargetPresentation = new Map();
    cacheHudTargetConfirmationPresentations(selected);
    hudTargetConfirmationState.manuallyDisabledTargetIds = new Set();
    hudTargetConfirmationState.suppressedTargetEvents.clear();
    hudTargetConfirmationState.history = [];
  }
  if (hudTargetConfirmationState.targetHookId === null) {
    hudTargetConfirmationState.targetHookId = Hooks.on("targetToken", (user, token, targeted) => {
      if (user !== game.user || !hudTargetConfirmationState.app
        || hudTargetConfirmationState.scene !== canvas?.scene) return;
      // Foundry exposes one target pool per User. Once this targeting session
      // crosses into the next combatant's turn it becomes logically detached
      // from that pool, so self-target/start-of-turn workflows may use it
      // without rewriting this older workflow's cached target snapshot.
      if (targetingSubsystem.active() && !targetingSubsystem.nativeTargetsAttached()) {
        scheduleHudTargetConfirmationRender();
        scheduleHudTargetDistanceIndicatorRefresh();
        return;
      }
      const id = hudTargetTokenId(token);
      if (!id) return;
      const suppressed = hudTargetConfirmationState.suppressedTargetEvents.get(id);
      if (suppressed === Boolean(targeted)) {
        hudTargetConfirmationState.suppressedTargetEvents.delete(id);
        scheduleHudTargetConfirmationRender();
        return;
      }

      // Midi may already have rejected a target in an earlier hook. Update
      // both owners from the actual pool, rather than an older event argument.
      targeted = game.user?.targets?.has(token) === true;
      if (hudTargetTokenById(id) !== token) {
        // Never cache an invisible, destroyed or replaced Token from a late
        // native/Midi hook. Release only this actual target, not a same-ID one.
        if (targeted) setHudTargetState(token, false, { suppressCache: true });
        hudTargetCachedTokens();
        scheduleHudTargetConfirmationRender();
        scheduleHudTargetDistanceIndicatorRefresh();
        return;
      }
      targetingSubsystem.noteExplicitTargetState(token, targeted);

      pushHudTargetConfirmationHistory();
      if (targeted) {
        hudTargetConfirmationState.cachedTargetIds.add(id);
        hudTargetContextPresentation(token);
        hudTargetConfirmationState.manuallyDisabledTargetIds.delete(id);
      } else {
        hudTargetConfirmationState.cachedTargetIds.delete(id);
        hudTargetConfirmationState.manuallyDisabledTargetIds.delete(id);
      }

      if (targeted && !hudTargetPassesUiFilters(token)) {
        setHudTargetState(token, false, { suppressCache: true });
      }
      scheduleHudTargetConfirmationRender();
      scheduleHudTargetDistanceIndicatorRefresh();
    });
  }
  if (hudTargetConfirmationState.tokenUpdateHookId === null) {
    hudTargetConfirmationState.tokenUpdateHookId = Hooks.on("updateToken", (_document, changes) => {
      if (!hudTargetConfirmationState.app || !changes
        || _document?.parent !== hudTargetConfirmationState.scene || _document.parent !== canvas?.scene) return;
      const relevant = ["x", "y", "elevation", "width", "height", "hidden"].some(key => key in changes);
      if (relevant) {
        scheduleHudTargetRangeHighlightRefresh();
        syncHudTargetSelectionFromCache({ resumeNative: false });
      }
    });
  }
  syncHudTargetSelectionFromCache();
  scheduleHudTargetConfirmationRender();
  scheduleHudTargetRangeHighlightRefresh();
  return true;
}

function hideNativeHudTargetConfirmation(element) {
  if (!(element instanceof HTMLElement)) return;
  element.hidden = true;
  element.inert = true;
  element.setAttribute("aria-hidden", "true");
  element.style.display = "none";
}

function hudActivityTargetsSelf(activity) {
  return String(activity?.target?.affects?.type ?? "").trim() === "self";
}

function hudActivityRangeIsSelf(activity) {
  return String(activity?.range?.units ?? activity?.item?.system?.range?.units ?? "").trim() === "self";
}

function hudActivityTargetMaximum(activity) {
  if (!hudActivityNeedsDirectSelection(activity)) return null;
  const value = Number(activity?.target?.affects?.count);
  return Number.isFinite(value) && value > 0 ? Math.max(1, Math.floor(value)) : null;
}

function hudMidiTargetConfirmationEnabled() {
  try {
    const setting = game.settings?.get?.("midi-qol", "TargetConfirmation");
    return setting === true || (setting && typeof setting === "object" && setting.enabled === true);
  } catch (_error) {
    return false;
  }
}

function hudActivityNeedsDirectSelection(activity) {
  if (!activity || hudActivityTargetsSelf(activity)) return false;
  // DnD5e places area templates during Activity.use. A concrete creature or
  // object target on an area is not a prerequisite to place an empty area.
  if (String(activity?.target?.template?.type ?? "").trim()) return false;
  if (["summon", "enchant", "forward", "cast"].includes(String(activity?.type ?? ""))) return false;
  // 'special' text, an affected count, and a self range do not describe a
  // selectable token. Only concrete creature/object targets use our picker.
  const type = String(activity?.target?.affects?.type ?? "").trim().toLowerCase();
  if (!type) return hudActivityNeedsTargetFallback(activity);
  return !["none", "self", "special", "space", "area"].includes(type);
}

function hudActivityNeedsTargetFallback(activity) {
  // Some imported attack activities omit the target type. An attack with a
  // concrete range still requires an attacked token; do not infer targets for
  // untargeted utilities, area effects, summons, or explicit "none" targets.
  if (String(activity?.type ?? "").toLowerCase() !== "attack"
    || String(activity?.target?.affects?.type ?? "").trim()
    || String(activity?.target?.template?.type ?? "").trim()) return false;
  const range = activity?.range ?? activity?.item?.system?.range;
  const units = String(range?.units ?? "").trim().toLowerCase();
  return !["self", "spec"].includes(units)
    && (units === "touch" || units === "any"
      || (range?.value != null && Number.isFinite(Number(range.value)) && Number(range.value) > 0));
}

function hudActivityNeedsTargetPreflight(activity) {
  if (!activity || hudActivityTargetsSelf(activity)) return false;
  if (["summon", "enchant", "forward", "cast"].includes(String(activity?.type ?? ""))) return false;
  // DnD5e places templates during Activity.use, then resolves creatures in
  // their area. A token picker before the spell-use dialog is a false step.
  return hudActivityNeedsDirectSelection(activity);
}

function hudActivityWorkflowIdentityMatches(identity, activity) {
  if (!identity || !activity) return false;
  const current = hudActivityWorkflowIdentity(activity);
  if (identity.actorUuid && current.actorUuid && identity.actorUuid !== current.actorUuid) return false;
  if (!identity.actorUuid && identity.actorId && current.actorId && identity.actorId !== current.actorId) return false;
  if (identity.itemUuid && current.itemUuid && identity.itemUuid !== current.itemUuid) return false;
  if (!identity.itemUuid && identity.itemId && current.itemId && identity.itemId !== current.itemId) return false;
  if (identity.activityUuid && current.activityUuid && identity.activityUuid !== current.activityUuid) return false;
  if (!identity.activityUuid && identity.activityId && current.activityId && identity.activityId !== current.activityId) return false;
  return Boolean(
    (identity.activityUuid && current.activityUuid)
    || (identity.activityId && current.activityId && (identity.itemUuid || identity.itemId))
  );
}

function hudTargetPreflightRequiresSelection(application) {
  return Boolean(application?.__dioTargetPreflight && hudActivityNeedsDirectSelection(application?.data?.activity));
}

function warnHudTargetPreflightEmpty(application) {
  if (!hudTargetPreflightRequiresSelection(application)) return false;
  const count = targetingSubsystem.active()
    ? targetingSubsystem.snapshotTargetIds().size
    : hudTargetSelectedTokens().length;
  if (count > 0) return false;
  ui.notifications?.warn(localize("DIOHUD.TargetConfirmation.SelectTargets"));
  return true;
}

function createHudTargetPreflightController(activity, session) {
  let resolveResult;
  let settled = false;
  const promise = new Promise(resolve => { resolveResult = resolve; });
  const controller = {
    id: `dio-target-preflight-${String(session?.id ?? Date.now())}`,
    __dioTargetPreflight: true,
    data: {
      activity,
      maxTargets: hudActivityTargetMaximum(activity)
    },
    doCallback(value) {
      if (settled) return;
      settled = true;
      resolveResult(Boolean(value));
    },
    async close() {
      teardownHudTargetConfirmation(controller);
    }
  };
  return { controller, promise };
}

async function runHudTargetPreflight(activity, session) {
  if (!hudActivityNeedsTargetPreflight(activity)) return true;
  const { controller, promise } = createHudTargetPreflightController(activity, session);
  session.targetPromptSeen = true;
  if (!beginHudTargetConfirmation(controller, null)) controller.doCallback(false);
  return promise;
}

function autoResolveHudPreflightMidiTargetConfirmation(application, element) {
  const session = uiState.hudUseSession;
  const activity = application?.data?.activity ?? null;
  if (!session?.targetPreflight?.confirmed || !hudActivityWorkflowIdentityMatches(session.targetPreflight, activity)) return false;
  session.targetPromptSeen = true;
  hideNativeHudTargetConfirmation(element);
  // The user already confirmed Dio's own pre-use target phase. If Midi's client
  // setting is enabled as well, resolve its duplicate confirmation silently so
  // the workflow behaves identically whether that setting is on or off.
  queueMicrotask(async () => {
    try {
      hudTargetApplicationResolution.set(application, true);
      application.doCallback?.(true);
      await application.close?.();
    } catch (error) {
      console.warn(`${MODULE_ID} | Failed to auto-confirm duplicate Midi target dialog`, error);
    }
  });
  return true;
}

function autoResolveSelfTargetConfirmation(application, element) {
  if (!application || !hudActivityTargetsSelf(application?.data?.activity)) return false;
  hideNativeHudTargetConfirmation(element);
  // Target=self is an intrinsic DnD5e target type and requires no user choice.
  // Do not start/replace an existing Dio targeting phase. Midi/System remains
  // responsible for its temporary self-target and normal workflow semantics.
  queueMicrotask(async () => {
    try {
      hudTargetApplicationResolution.set(application, true);
      application.doCallback?.(true);
      await application.close?.();
    } catch (error) {
      console.warn(`${MODULE_ID} | Failed to auto-confirm self-target activity`, error);
    }
  });
  return true;
}

function onHudTargetConfirmationApplicationRendered(application, element, context) {
  if (!uiState.hudUseSession || !isMidiTargetConfirmationApplication(application)) return;
  if (autoResolveHudPreflightMidiTargetConfirmation(application, element)) return;
  // A grace-period target prompt may remain open while another combatant starts
  // an unrelated automatic workflow. Do not hijack that second workflow's
  // TargetConfirmationDialog or confuse its targets with the retained snapshot.
  if (hudTargetConfirmationState.app && application !== hudTargetConfirmationState.app) return;
  const activity = application?.data?.activity ?? null;
  if (hudActivityTargetsSelf(activity)) {
    autoResolveSelfTargetConfirmation(application, element);
    return;
  }
  // Range=self only describes where range originates. It does not imply
  // target=self, so a creature/object targeting prompt remains interactive.
  if (hudActivityRangeIsSelf(activity)) {
    hideNativeHudTargetConfirmation(element);
    beginHudTargetConfirmation(application, context);
    return;
  }
  hideNativeHudTargetConfirmation(element);
  beginHudTargetConfirmation(application, context);
}

function onHudTargetConfirmationApplicationClosed(application) {
  if (hudTargetConfirmationState.app !== application) return;
  teardownHudTargetConfirmation(application);
}

function prepareHudTargetClear() {
  if (!hudTargetConfirmationState.app) return;
  pushHudTargetConfirmationHistory();
  // A bulk clear is one history transaction. Per-token Core/Midi hooks must
  // not add intermediate empty snapshots, which would break the first Undo.
  for (const token of hudTargetSelectedTokens()) suppressHudTargetEvent(hudTargetTokenId(token), false);
  hudTargetConfirmationState.cachedTargetIds.clear();
  hudTargetConfirmationState.manuallyDisabledTargetIds.clear();
}

function clearHudTargetConfirmationTargets() {
  const sessionTargets = targetingSubsystem.active() ? targetingSubsystem.snapshotTargetIds() : null;
  if (!(sessionTargets?.size ?? 0) && !hudTargetConfirmationState.cachedTargetIds.size
    && !hudTargetSelectedTokens().length) return;
  if (targetingSubsystem.active()) targetingSubsystem.clearTargets();
  else {
    const tokens = hudTargetSelectedTokens();
    prepareHudTargetClear();
    for (const token of tokens) setHudTargetState(token, false, { suppressCache: true });
  }
  scheduleHudTargetConfirmationRender();
  scheduleHudTargetDistanceIndicatorRefresh();
}

function undoHudTargetConfirmationTarget() {
  const snapshot = hudTargetConfirmationState.history.pop();
  if (!snapshot) return false;
  restoreHudTargetConfirmationSnapshot(snapshot);
  return true;
}

function warnHudTargetMaximum(app) {
  const max = Number(app?.data?.maxTargets);
  const count = targetingSubsystem.active()
    ? targetingSubsystem.snapshotTargetIds().size
    : (game.user?.targets?.size ?? 0);
  if (!Number.isFinite(max) || max <= 0 || count <= max) return false;
  const key = "midi-qol.wrongNumberTargets";
  const message = game.i18n?.format?.(key, { allowedTargets: max }) ?? `${localize("DIOHUD.TargetConfirmation.TooManyTargets")}: ${max}`;
  ui.notifications?.warn(message);
  return true;
}

async function finishHudTargetConfirmation(value) {
  const app = hudTargetConfirmationState.app;
  if (!app || hudTargetConfirmationState.closing) return;
  if (value) syncHudTargetSelectionFromCache();
  if (value && warnHudTargetMaximum(app)) return;
  if (value && warnHudTargetPreflightEmpty(app)) return;
  if (value && !app.__dioTargetPreflight) {
    targetingSubsystem.markRollStarted();
    queueHudWorkflowTargetCleanup();
  }
  hudTargetConfirmationState.closing = true;
  hudTargetApplicationResolution.set(app, Boolean(value));
  try {
    app.doCallback?.(Boolean(value));
    await app.close?.();
  } catch (error) {
    console.error(`${MODULE_ID} | Custom target confirmation failed`, error);
    teardownHudTargetConfirmation(app);
  }
}

async function confirmHudTargetConfirmation() {
  return finishHudTargetConfirmation(true);
}

async function cancelHudTargetConfirmation() {
  return finishHudTargetConfirmation(false);
}

function applicationLooksLikeTargetPrompt(application) {
  const classes = Array.isArray(application?.options?.classes) ? application.options.classes.join(" ") : "";
  const text = [
    application?.constructor?.name,
    application?.id,
    application?.options?.id,
    classes
  ].filter(Boolean).join(" ").toLowerCase();
  return text.includes("target");
}

function onHudUseApplicationClosed(application) {
  const session = uiState.hudUseSession;
  if (!session || !applicationLooksLikeTargetPrompt(application)) return;
  if (targetingSubsystem.active() && hudTargetConfirmationState.app
    && application !== hudTargetConfirmationState.app) return;
  const resolution = hudTargetApplicationResolution.get(application);
  if (resolution !== undefined) hudTargetApplicationResolution.delete(application);
  if (resolution === true) {
    // Confirming targets is normal workflow progression, not cancellation.
    scheduleHudUseTargetCleanup(session, { delay: 700 });
    return;
  }
  requestAnimationFrame(() => void cancelHudUseSession("target-application-close", session));
}

function unarmedItemSource(hand = "main") {
  const main = hand !== "off";
  return {
    _id: globalThis.foundry?.utils?.randomID?.() ?? undefined,
    name: localize(main ? "DIOHUD.Unarmed.Main" : "DIOHUD.Unarmed.Offhand"),
    type: "weapon",
    img: "systems/dnd5e/icons/svg/items/weapon.svg",
    effects: [],
    system: {
      type: { value: "natural" },
      proficient: 1,
      ability: "str",
      actionType: "mwak",
      attack: { bonus: "", flat: false },
      activation: { type: "action", cost: 1, condition: "" },
      damage: {
        parts: [[main ? "1 + @mod" : "1", "bludgeoning"]],
        versatile: ""
      },
      range: { value: 5, long: null, units: "ft" },
      target: { value: 1, units: "", type: "creature" },
      properties: []
    },
    flags: {
      [MODULE_ID]: { virtualUnarmed: hand }
    }
  };
}

function prepareUnarmedItemSource(hand = "main") {
  const source = unarmedItemSource(hand);
  source._id ??= foundry.utils.randomID();
  const attackClass = CONFIG.DND5E?.activityTypes?.attack?.documentClass;
  if (typeof attackClass?.createInitialActivity === "function") {
    attackClass.createInitialActivity(source);
    const activity = Object.values(source.system.activities ?? {})[0];
    if (activity) {
      activity.name = source.name;
      activity.attack ??= {};
      activity.attack.ability = "str";
      activity.attack.type = { value: "melee", classification: "unarmed" };
      activity.target ??= {};
      activity.target.prompt = true;
    }
  }
  return source;
}

async function ensureUnarmedItem(actor, hand = "main") {
  if (!actor?.isOwner || !["main", "off"].includes(hand)) return null;
  // Retain the existing compatible Item path until the nonpersistent chat
  // lifecycle is resolved. Serialize creation, not the attack/dialog.
  return queueActorLayoutOperation(actor, async () => {
    if (!unarmedHandAvailable(actor, hand)) return null;
    const existing = collectionContents(actor.items).find(item => item?.getFlag?.(MODULE_ID, "virtualUnarmed") === hand);
    if (existing) return existing.isOwner ? existing : null;
    if (typeof actor.createEmbeddedDocuments !== "function") return null;
    const [created] = await actor.createEmbeddedDocuments("Item", [prepareUnarmedItemSource(hand)]);
    return created ?? null;
  });
}

function unarmedHandAvailable(actor, hand) {
  if (!actor?.isOwner || !["main", "off"].includes(hand) ||
      !hudTargetCanExecute({ actor, tokenDocument: actor.isToken ? actor.token : null })) return false;
  const hands = actorLayout(actor).hands;
  if (hands[hand]) return false;
  return hand !== "off" || !isTwoHanded(actor.items?.get?.(hands.main));
}

async function useUnarmedStrike(actor, hand, event = null) {
  const item = await ensureUnarmedItem(actor, hand);
  if (!item || !unarmedHandAvailable(actor, hand)) return ui.notifications?.warn(localize("DIOHUD.Unavailable"));
  const valid = () => unarmedHandAvailable(actor, hand) && item.isOwner && actor.items?.get?.(item.id) === item;
  const activity = getActivities(item).find(candidate => candidate?.type === "attack") ?? getActivities(item)[0];
  if (typeof activity?.use === "function") {
    const validate = () => valid() && getActivity(item, activity.id ?? activity._id) === activity;
    return runHudUse(`unarmed:${hand}`, () => validate() ? activity.use({ event, legacy: false }, { event }) : false, { activity, validate });
  }
  if (typeof item.use === "function") return runHudUse(`unarmed:${hand}`, () => valid() ? item.use({ event, legacy: false }, { event }) : false, { validate: valid });
  return ui.notifications?.warn(localize("DIOHUD.Unavailable"));
}

async function useHandSlot(actor, hand, event = null) {
  if (!resourceActorCanWrite(actor) || !["main", "off"].includes(hand)) return;
  const layout = actorLayout(actor);
  const itemId = layout.hands[hand];
  const mainItem = layout.hands.main ? actor.items?.get?.(layout.hands.main) : null;

  if (hand === "off" && isTwoHanded(mainItem)) {
    return ui.notifications?.warn(localize("DIOHUD.Blocked"));
  }
  if (!itemId) return useUnarmedStrike(actor, hand, event);

  const item = actor.items?.get?.(itemId);
  if (!item?.isOwner || !item?.system?.equipped || !handItemAllowed(item, hand)) return ui.notifications?.warn(localize("DIOHUD.Unavailable"));

  const activities = getActivities(item).filter(candidate => candidate?.canUse !== false);
  const activity = activities.length === 1 ? activities[0] : null;
  const validate = () => {
    if (!resourceActorCanWrite(actor) || !item.isOwner || actor.items?.get?.(itemId) !== item
      || !item.system?.equipped || !handItemAllowed(item, hand)) return false;
    const hands = actorLayout(actor).hands;
    return hands[hand] === itemId && (hand !== "off" || !isTwoHanded(actor.items?.get?.(hands.main)))
      && (!activity || getActivity(item, activity.id ?? activity._id) === activity);
  };
  const pending = { actorId: actor.id, actor, item, itemId: item.id, hand, expires: Date.now() + 120000 };
  const config = { event, legacy: false };
  // Item.use owns the native ActivityChoiceDialog. Do not preselect the attack
  // or lock handedness before the native attack-kind form can offer a choice.
  return runHudUse(`hand:${hand}`, async () => {
    if (!validate()) return null;
    uiState.pendingHandUse = pending;
    try {
      let result;
      if (typeof item.use === "function") result = await item.use(config, { event });
      else if (typeof activity?.use === "function") result = await activity.use(config, { event });
      else return ui.notifications?.warn(localize("DIOHUD.Unavailable"));
      if (!result && uiState.pendingHandUse === pending) uiState.pendingHandUse = null;
      return result;
    } catch (error) {
      if (uiState.pendingHandUse === pending) uiState.pendingHandUse = null;
      throw error;
    }
  }, { activity, validate });
}

// Apply options only after Item.use has chosen an Activity and before Midi
// constructs/clones its workflow. Each call receives its own configuration.
// Native Activity.use in DnD5e 5.3.3 and 6.0.5 clones its embedded Item
// with keepId:true. Accept that same full Item UUID in the exact captured
// Actor context, but never a different synthetic Actor or replacement Item.
function matchesPendingHandItem(pending, actor, item) {
  return Boolean(pending && actor && actor === pending.actor && item &&
    actor.items?.get?.(pending.itemId) === pending.item &&
    (item === pending.item || (item.uuid && item.uuid === pending.item?.uuid && item.id === pending.itemId)));
}

function versatileHandWeapon(item) {
  const modes = collectionContents(item?.system?.attackModes);
  return item?.type === "weapon" && modes.some(mode => mode.value === "oneHanded") &&
    modes.some(mode => mode.value === "twoHanded");
}

function canUseVersatileTwoHanded(pending) {
  const { actor, item, hand, itemId } = pending;
  if (!actor?.isOwner || !item?.isOwner || actor.items?.get?.(itemId) !== item ||
      !item.system?.equipped || !versatileHandWeapon(item)) return false;
  const hands = actorLayout(actor).hands;
  if (hands[hand] !== itemId) return false;
  const other = hand === "main" ? "off" : "main";
  return !validEquippedHandItem(actor, hands[other], other);
}

function prepareHudActivityUse(activity, args) {
  const [initial = {}, ...rest] = args;
  let usage = initial;
  const area = Boolean(String(activity?.target?.template?.type ?? "").trim());
  const choose = activity?.target?.affects?.choice === true
    || activity?.midiProperties?.confirmTargets === "always";
  if (area && choose && !hudActivityTargetsSelf(activity)
    && !["summon", "enchant", "forward", "cast"].includes(String(activity?.type ?? ""))) {
    // An explicit Choose Targets on the activity must work on every client,
    // including players whose client workflow defaults suppress confirmation.
    usage = { ...usage, midiOptions: { ...usage.midiOptions,
      workflowOptions: { ...usage.midiOptions?.workflowOptions, targetConfirmation: "always" } } };
  }
  const pending = uiState.pendingHandUse;
  const item = activity?.item;
  const actor = activity?.actor ?? item?.actor;
  if (pending && pending.expires >= Date.now() && matchesPendingHandItem(pending, actor, item)) {
    if (!attackKindSelector.eligible({ subject: activity })) uiState.pendingHandUse = null;
    else {
      pending.activityId = activity.id;
    }
  }
  return [usage, ...rest];
}

function pendingHandAttack(config) {
  const pending = uiState.pendingHandUse;
  if (!pending || pending.expires < Date.now()) {
    uiState.pendingHandUse = null;
    return null;
  }
  const activity = config?.subject ?? config?.activity;
  const item = activity?.item ?? config?.item;
  const actor = activity?.actor ?? item?.actor;
  if (!matchesPendingHandItem(pending, actor, item)
    || activity?.type !== "attack" || item?.type !== "weapon"
    || (pending.activityId && activity.id !== pending.activityId)) return null;
  return { pending, activity, item, actor };
}

const attackKindSelector = createAttackKindSelector({ localize });

function prepareHudAttackKind(config, dialog) {
  const match = pendingHandAttack(config);
  let defaultKind = null;
  let canUseTwoHanded = null;
  if (match) {
    uiState.pendingHandUse = null;
    defaultKind = match.pending.hand === "off" ? "bonus" : "action";
    if (versatileHandWeapon(match.pending.item)) {
      // The native attackMode dropdown is the grip selector for this attack.
      // Keep other hand equipment unchanged; release it explicitly to use two hands.
      canUseTwoHanded = () => canUseVersatileTwoHanded(match.pending);
    }
  }
  // The slot supplies only an initial choice: main=Action, off=Bonus Action.
  // The user can switch either way in the native form before rolling.
  attackKindSelector.prepare(config, dialog, { defaultKind, canUseTwoHanded });
}

function applyAmbidextrousOffhandDamage(config) {
  const activity = config?.subject ?? config?.activity;
  const item = activity?.item ?? config?.item;
  const actor = activity?.actor ?? item?.actor;
  if (!actor || item?.type !== "weapon" || !actor.getFlag?.("dnd5e", "dioAmbidextrous")) return;
  if (!String(config?.attackMode ?? "").endsWith("offhand")) return;
  // The chosen native offhand mode now determines handedness, independently
  // of the HUD slot from which this weapon was used.

  // DnD5e removes a positive @mod from native offhand damage. The custom
  // character flag restores it while preserving attackMode=offhand so other
  // automation modules still receive the correct handedness metadata.
  const rolls = collectionContents(config.rolls);
  const roll = rolls.find(candidate => candidate?.base) ?? rolls[0];
  if (!roll || !Array.isArray(roll.parts) || roll.parts.some(part => String(part).includes("@mod"))) return;
  const mod = Number(roll.data?.mod ?? 0);
  if (Number.isFinite(mod) && mod > 0) roll.parts.push("@mod");
}

function registerAmbidextrousCharacterFlag() {
  const flags = CONFIG.DND5E?.characterFlags;
  if (!flags || flags.dioAmbidextrous) return;
  flags.dioAmbidextrous = {
    name: localize("DIOHUD.Ambidextrous.Name"),
    hint: localize("DIOHUD.Ambidextrous.Hint"),
    section: game.i18n.localize("DND5E.Feats"),
    type: Boolean
  };
}

function entryConsumesResource(entry, resource) {
  if (!entry || !resource) return false;
  if (resource.type === "item" && resource.itemId === entry.itemId) return true;
  const consumption = entry.activity?.consumption
    ?? entry.activity?.system?.consumption
    ?? entry.item?.system?.consume
    ?? null;
  if (!consumption) return false;
  const serialized = JSON.stringify(consumption);
  if (resource.type === "item") return serialized.includes(resource.itemId);
  return serialized.includes(`resources.${resource.resourceKey}`) || serialized.includes(resource.resourceKey);
}

function linkedResourceKey(entry, resources) {
  return resources.find(resource => entryConsumesResource(entry, resource))?.key ?? "";
}

function actionTitle(kind) {
  const keys = {
    action: "DIOHUD.Action.Main",
    bonus: "DIOHUD.Action.Bonus",
    reaction: "DIOHUD.Action.Reaction",
    special: "DIOHUD.Action.Special"
  };
  return localize(keys[kind] ?? keys.special);
}

function activationTypeLabel(type, fallbackKind = "special", count = null) {
  const value = String(type ?? "").toLowerCase();
  if (value && !["action", "attack", "bonus", "bonusaction", "special"].includes(value) && !value.startsWith("reaction")) {
    const configured = CONFIG.DND5E?.activityActivationTypes?.[value]
      ?? CONFIG.DND5E?.abilityActivationTypes?.[value];
    if (configured) {
      const label = game.i18n.localize(configured.label ?? configured);
      const amount = Number(count);
      return ["minute", "hour", "day"].includes(value) && Number.isFinite(amount) && amount > 0
        ? `${amount} ${label}` : label;
    }
  }
  const kind = kindFromActivation(value) ?? fallbackKind ?? "special";
  const keys = {
    action: "DIOHUD.ActivationTypes.Action",
    bonus: "DIOHUD.ActivationTypes.Bonus",
    reaction: "DIOHUD.ActivationTypes.Reaction",
    special: "DIOHUD.ActivationTypes.Special"
  };
  return localize(keys[kind] ?? keys.special);
}

function identityTooltipAlignment(actor) {
  const raw = actor?.system?.details?.alignment;
  const value = String(raw ?? "").trim();
  if (!value) return "";
  const configured = CONFIG.DND5E?.alignments?.[value];
  const label = configured?.label ?? configured;
  if (label) {
    try { return String(game.i18n?.localize?.(label) ?? label); }
    catch (_error) {}
  }
  return value;
}

function dnd5eHudUtils() {
  return game?.dnd5e?.utils ?? globalThis.dnd5e?.utils ?? null;
}

function hudNumber(value, maximumFractionDigits = 1) {
  const number = Number(value);
  if (!Number.isFinite(number)) return "";
  try {
    return new Intl.NumberFormat(game.i18n?.lang ?? undefined, {
      maximumFractionDigits,
      minimumFractionDigits: 0
    }).format(number);
  } catch (_error) {
    return Number.isInteger(number) ? String(number) : String(Number(number.toFixed(maximumFractionDigits)));
  }
}

function hudDefaultUnit(type, fallback) {
  const utils = dnd5eHudUtils();
  try {
    const unit = utils?.defaultUnits?.(type);
    if (unit) return String(unit);
  } catch (_error) {}
  try {
    if (type === "weight") return game.settings.get("dnd5e", "metricWeightUnits") ? "kg" : "lb";
    if (type === "length") return game.settings.get("dnd5e", "metricLengthUnits") ? "m" : "ft";
  } catch (_error) {}
  return fallback;
}

function formatHudWeight(value, actor) {
  const number = Number(value);
  if (!Number.isFinite(number)) return "";
  const utils = dnd5eHudUtils();
  const unit = String(actor?.system?.attributes?.encumbrance?.units ?? hudDefaultUnit("weight", "lb"));
  try {
    const formatted = utils?.formatWeight?.(number, unit, { maximumFractionDigits: 1, unitDisplay: "short" });
    if (formatted) return String(formatted);
  } catch (_error) {}
  return `${hudNumber(number, 1)} ${unit}`.trim();
}

function formatHudLengthFromFeet(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return "";
  const utils = dnd5eHudUtils();
  const unit = hudDefaultUnit("length", "ft");
  let converted = number;
  if (unit !== "ft") {
    try { converted = Number(utils?.convertLength?.(number, "ft", unit) ?? (number * 0.3048)); }
    catch (_error) { converted = number * 0.3048; }
  }
  try {
    const formatted = utils?.formatLength?.(converted, unit, { maximumFractionDigits: 2, unitDisplay: "short" });
    if (formatted) return String(formatted);
  } catch (_error) {}
  return `${hudNumber(converted, 2)} ${unit}`.trim();
}

function characterIdentityTooltipData(actor) {
  const details = actor?.system?.details ?? {};
  const attributes = actor?.system?.attributes ?? {};
  const strength = Number(actor?.system?.abilities?.str?.value);
  const strengthModRaw = Number(actor?.system?.abilities?.str?.mod);
  const strengthMod = Number.isFinite(strengthModRaw)
    ? strengthModRaw
    : (Number.isFinite(strength) ? Math.floor((strength - 10) / 2) : NaN);
  const rows = [];
  const add = (labelKey, value, detail = "") => {
    const text = String(value ?? "").trim();
    if (!text) return;
    rows.push({ label: localize(labelKey), value: text, detail: String(detail ?? "").trim() });
  };

  add("DIOHUD.IdentityTooltip.Alignment", identityTooltipAlignment(actor));
  add("DIOHUD.IdentityTooltip.Height", details.height);
  add("DIOHUD.IdentityTooltip.Weight", details.weight);

  const carrying = Number(attributes.encumbrance?.max);
  if (Number.isFinite(carrying)) {
    add(
      "DIOHUD.IdentityTooltip.Carrying",
      formatHudWeight(carrying, actor),
      `${localize("DIOHUD.IdentityTooltip.PushPull")}: ${formatHudWeight(carrying * 2, actor)}`
    );
  }

  if (Number.isFinite(strength)) {
    const runningLong = Math.max(0, strength);
    const standingLong = runningLong / 2;
    add(
      "DIOHUD.IdentityTooltip.LongJump",
      formatHudLengthFromFeet(standingLong),
      `${localize("DIOHUD.IdentityTooltip.Running")}: ${formatHudLengthFromFeet(runningLong)}`
    );
  }

  if (Number.isFinite(strengthMod)) {
    const runningHigh = Math.max(0, 3 + strengthMod);
    const standingHigh = runningHigh / 2;
    add(
      "DIOHUD.IdentityTooltip.HighJump",
      formatHudLengthFromFeet(standingHigh),
      `${localize("DIOHUD.IdentityTooltip.Running")}: ${formatHudLengthFromFeet(runningHigh)}`
    );
  }

  return rows;
}

function renderCharacterIdentityTooltip(actor) {
  const rows = characterIdentityTooltipData(actor);
  if (!rows.length) return "";
  return `<div id="dio-hud-identity-tooltip" class="dio-hud-identity-tooltip" role="tooltip" aria-hidden="true">
    ${rows.map(row => `<div class="dio-hud-identity-tooltip-row"><span class="dio-hud-identity-tooltip-label">${escapeHTML(row.label)}</span><span class="dio-hud-identity-tooltip-value">${escapeHTML(row.value)}${row.detail ? ` <small>(${escapeHTML(row.detail)})</small>` : ""}</span></div>`).join("")}
  </div>`;
}

function setCharacterIdentityTooltipVisible(root, visible) {
  const tooltip = root?.querySelector?.("#dio-hud-identity-tooltip");
  if (!tooltip) return;
  tooltip.classList.toggle("is-visible", Boolean(visible));
  tooltip.setAttribute("aria-hidden", visible ? "false" : "true");
}

function actorSummary(actor) {
  const details = actor?.system?.details ?? {};
  const isNpc = actor?.type === "npc";
  const classItems = collectionContents(actor?.items).filter(item => item.type === "class");

  const formatCreatureType = () => {
    const typeData = details.type;
    try {
      if (typeof actor?.constructor?.formatCreatureType === "function") {
        const formatted = actor.constructor.formatCreatureType(typeData);
        if (formatted) return String(formatted);
      }
    } catch (_error) {}
    const label = actor?.labels?.creatureType ?? actor?.labels?.type;
    if (label) return String(label);
    if (typeof typeData === "string") return typeData;
    const key = String(typeData?.value ?? "");
    if (key === "custom") return String(typeData?.custom ?? "");
    const config = CONFIG.DND5E?.creatureTypes?.[key];
    const base = config?.label ? game.i18n.localize(config.label) : (typeof config === "string" ? game.i18n.localize(config) : key);
    const subtype = String(typeData?.subtype ?? "").trim();
    return subtype ? `${base} (${subtype})` : String(base || "");
  };

  const formatChallengeRating = value => {
    const raw = value?.value ?? value;
    if (raw === null || raw === undefined || raw === "") return "";
    if (typeof raw === "string" && raw.includes("/")) return raw;
    const numeric = Number(raw);
    if (!Number.isFinite(numeric)) return String(raw);
    const fractions = new Map([[0.125, "1/8"], [0.25, "1/4"], [0.5, "1/2"]]);
    for (const [number, label] of fractions) {
      if (Math.abs(numeric - number) < 0.0001) return label;
    }
    return Number.isInteger(numeric) ? String(numeric) : String(numeric);
  };

  if (isNpc) {
    const creatureType = formatCreatureType();
    const cr = formatChallengeRating(details.cr);
    return {
      race: creatureType,
      classText: "",
      level: 0,
      classLevel: cr ? `CR: ${cr}` : "",
      classTooltip: "",
      isNpc: true,
      isMulticlass: false
    };
  }

  const raceValue = details.race?.name ?? details.race ?? details.species?.name ?? details.species ?? "";
  const classText = classItems.map(item => item.name).filter(Boolean).join(" / ");
  const classLevels = classItems.map(item => ({
    name: String(item.name ?? "").trim(),
    levels: Number(item.system?.levels ?? 0)
  })).filter(entry => entry.name);
  const calculatedLevel = classLevels.reduce((sum, entry) => sum + (Number.isFinite(entry.levels) ? entry.levels : 0), 0);
  const level = Number(details.level ?? calculatedLevel) || calculatedLevel;
  const isMulticlass = classLevels.length > 1;
  const classTooltip = isMulticlass
    ? classLevels.map(entry => `${entry.name} ${entry.levels}`).join(" • ")
    : "";
  const classLevel = isMulticlass
    ? game.i18n.format("DIOHUD.TotalLevel", { level })
    : [classText, level || ""].filter(Boolean).join(" ").trim();

  return {
    race: String(raceValue || ""),
    classText,
    level,
    classLevel,
    classTooltip,
    isNpc: false,
    isMulticlass
  };
}

const spellPointsResource = createSpellPointsResourceAdapter({ localize });
function magicResource(actor) { return spellPointsResource.get(actor); }

function movementEntries(actor) {
  const movement = actor?.system?.attributes?.movement ?? {};
  const speeds = movement.speeds ?? movement;
  const icons = {
    walk: "fa-person-walking", fly: "fa-feather-pointed", swim: "fa-person-swimming",
    climb: "fa-person-hiking", burrow: "fa-mound"
  };
  const unit = movement.units || "ft";
  return ["walk", "fly", "swim", "climb", "burrow"]
    .map(type => ({ type, value: Number(speeds[type] ?? movement[type] ?? 0) }))
    .filter(entry => Number.isFinite(entry.value) && entry.value > 0)
    .map(entry => {
      const config = CONFIG.DND5E?.movementTypes?.[entry.type];
      const label = game.i18n.localize(config?.label ?? config ?? entry.type);
      return { ...entry, unit, label, icon: icons[entry.type] ?? "fa-person-walking" };
    });
}

function movementDocument(token = uiState.token) {
  return token?.document ?? token ?? null;
}

function movementDocumentKey(tokenDocument) {
  // Local state/queues belong to the exact TokenDocument, not a reusable UUID.
  return tokenDocument ?? null;
}

function activeMovementTurn(tokenDocument) {
  const combat = game.combat;
  const combatant = combat?.combatant;
  if (!tokenDocument || !combat || !combatant || Number(combat.round ?? 0) < 1
    || !canvas?.ready || tokenDocument.parent !== canvas.scene
    || canvas.scene?.tokens?.get?.(tokenDocument.id) !== tokenDocument) return null;
  const tokenId = combatant.tokenId ?? combatant.token?.id ?? combatant.token?.document?.id;
  if (String(tokenId ?? "") !== String(tokenDocument.id ?? "")) return null;
  const combatSceneId = combatant.sceneId ?? combatant.token?.parent?.id ?? combatant.scene?.id
    ?? combat.scene?.id ?? (typeof combat.scene === "string" ? combat.scene : combat.sceneId);
  const tokenSceneId = tokenDocument.parent?.id;
  if (!combatSceneId || String(combatSceneId) !== String(tokenSceneId)) return null;
  if (combatant.token && combatant.token !== tokenDocument) return null;
  return {
    combat,
    combatant,
    key: `${combat.id}:${combat.round ?? 0}:${combat.turn ?? 0}:${combatant.id}`
  };
}

function normalizedMovementTurnState(value, expectedTurnKey = "") {
  if (!value || typeof value !== "object") return null;
  const turnKey = String(value.turnKey ?? "");
  if (!turnKey || (expectedTurnKey && turnKey !== expectedTurnKey)) return null;
  const history = Array.isArray(value.history) ? value.history.map(entry => ({
    id: String(entry?.id ?? ""),
    cost: Math.max(0, Number(entry?.cost) || 0),
    origin: movementPosition(entry?.origin),
    destination: movementPosition(entry?.destination),
    recorded: Boolean(entry?.recorded)
  })).slice(-50) : [];
  return {
    turnKey,
    spent: Math.max(0, Number(value.spent) || 0),
    history
  };
}

function movementTurnFlagState(tokenDocument, turnKey = "") {
  try {
    return normalizedMovementTurnState(tokenDocument?.getFlag?.(MODULE_ID, MOVEMENT_TURN_STATE_FLAG), turnKey);
  } catch (_error) {
    return null;
  }
}

function movementTurnState(tokenDocument, create = false) {
  const turn = activeMovementTurn(tokenDocument);
  if (!turn) return null;
  const key = movementDocumentKey(tokenDocument);
  let state = movementTurnStates.get(key);
  if (state?.turnKey === turn.key) return state;

  const synced = movementTurnFlagState(tokenDocument, turn.key);
  if (synced) {
    movementTurnStates.set(key, synced);
    return synced;
  }

  if (!create) return null;
  state = { turnKey: turn.key, spent: 0, history: [] };
  movementTurnStates.set(key, state);
  return state;
}

function serializeMovementTurnState(state) {
  if (!state?.turnKey) return null;
  return {
    turnKey: String(state.turnKey),
    spent: Math.max(0, Number(state.spent) || 0),
    history: (Array.isArray(state.history) ? state.history : []).slice(-50).map(entry => ({
      id: String(entry?.id ?? ""),
      cost: Math.max(0, Number(entry?.cost) || 0),
      origin: movementPosition(entry?.origin),
      destination: movementPosition(entry?.destination),
      recorded: Boolean(entry?.recorded)
    }))
  };
}

function queueMovementTurnStateWrite(tokenDocument, state) {
  if (!tokenDocument || tokenDocument.isOwner === false || typeof tokenDocument.setFlag !== "function") return Promise.resolve(false);
  const key = movementDocumentKey(tokenDocument);
  if (!key) return Promise.resolve(false);
  const payload = serializeMovementTurnState(state);
  const capturedTurn = activeMovementTurn(tokenDocument);
  if (!payload || capturedTurn?.key !== payload.turnKey) return Promise.resolve(false);
  const previous = movementTurnStateWrites.get(key) ?? Promise.resolve();
  const write = previous.catch(() => {}).then(async () => {
    const liveTurn = activeMovementTurn(tokenDocument);
    if (liveTurn?.key !== payload.turnKey || liveTurn.combat !== capturedTurn.combat
      || liveTurn.combatant !== capturedTurn.combatant || tokenDocument.isOwner === false) return false;
    await tokenDocument.setFlag(MODULE_ID, MOVEMENT_TURN_STATE_FLAG, payload);
    return true;
  }).catch(error => {
    console.error(`${MODULE_ID} | Failed to synchronize movement state`, error);
    return false;
  }).finally(() => {
    if (movementTurnStateWrites.get(key) === write) movementTurnStateWrites.delete(key);
  });
  movementTurnStateWrites.set(key, write);
  return write;
}

function refreshMovementTurnStateFromFlag(tokenDocument, userId) {
  const turn = activeMovementTurn(tokenDocument);
  const key = movementDocumentKey(tokenDocument);
  if (!key) return;
  if (!turn) {
    movementTurnStates.delete(key);
    return;
  }
  // An earlier flag write can be acknowledged after another move was already
  // added locally. Do not replace that newer optimistic history with our echo.
  if (userId && userId === game.user?.id && movementTurnStateWrites.has(key)
    && movementTurnStates.get(key)?.turnKey === turn.key) return;
  const synced = movementTurnFlagState(tokenDocument, turn.key);
  if (synced) movementTurnStates.set(key, synced);
}

function formatMovementNumber(value) {
  const number = Math.max(0, Number(value) || 0);
  return String(Math.round(number * 100) / 100);
}

function formatMovementElevationNumber(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return "0";
  return String(Math.round(number * 100) / 100);
}

function movementLevelFloorElevation(tokenDocument) {
  const scene = tokenDocument?.parent ?? canvas?.scene ?? null;
  const levelId = String(tokenDocument?.level ?? "").trim();
  let level = levelId ? scene?.levels?.get?.(levelId) ?? null : null;
  if (!level && scene === canvas?.scene && (!levelId || canvas?.level?.id === levelId)) level = canvas?.level ?? null;
  level ??= scene?.initialLevel ?? null;

  // Foundry v14's Placeable HUD expresses elevation relative to the active
  // Level base. Prefer the same public value when available; fall back to the
  // Level's lower elevation bound for compatibility with earlier v14 builds.
  const base = level?.elevation?.base;
  if (base !== null && base !== undefined && Number.isFinite(Number(base))) return Number(base);
  const bottom = level?.elevation?.bottom;
  if (bottom !== null && bottom !== undefined && Number.isFinite(Number(bottom))) return Number(bottom);
  return 0;
}

function movementRelativeElevation(tokenDocument) {
  const elevation = Number(tokenDocument?.elevation ?? 0);
  const absolute = Number.isFinite(elevation) ? elevation : 0;
  return absolute - movementLevelFloorElevation(tokenDocument);
}

function movementDisplayValues(entries, selectedType, spent = 0) {
  const available = Array.isArray(entries) ? entries.filter(entry => Number(entry?.value) > 0) : [];
  if (!available.length) return null;
  const selected = available.find(entry => entry.type === selectedType)
    ?? available.find(entry => entry.type === "walk")
    ?? available.reduce((best, entry) => Number(entry.value) > Number(best.value) ? entry : best, available[0]);
  const consumed = Math.max(0, Number(spent) || 0);
  const remaining = entry => Math.max(0, Number(entry.value) - consumed);
  const selectedRemaining = remaining(selected);
  const maxBase = Math.max(...available.map(entry => Number(entry.value)));
  const maxRemaining = Math.max(...available.map(remaining));
  return {
    selected,
    spent: consumed,
    selectedRemaining,
    maxRemaining,
    showMax: maxBase > Number(selected.value) + 1e-9
  };
}

function currentMovementType(tokenDocument, entries) {
  const available = new Set(entries.map(entry => entry.type));
  const coreType = String(tokenDocument?.movementAction ?? "").trim();
  if (available.has(coreType)) return coreType;
  const fallbackFlag = String(tokenDocument?.getFlag?.(MODULE_ID, "movementType") ?? "").trim();
  if (available.has(fallbackFlag)) return fallbackFlag;
  const coreDefault = String(CONFIG.Token?.movement?.defaultAction ?? "").trim();
  if (available.has(coreDefault)) return coreDefault;
  if (available.has("walk")) return "walk";
  return entries.reduce((best, entry) => Number(entry.value) > Number(best.value) ? entry : best, entries[0])?.type ?? null;
}

// Native movement cost is expressed in Scene units, while DnD5e speed uses
// the Actor's movement units. Keep persisted cost unchanged and convert only
// at the model boundary; DnD5e intentionally uses 5 ft = 1.5 m.
function convertMovementUnits(value, fromUnit, toUnit) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return null;
  const from = String(fromUnit ?? "").trim(), to = String(toUnit ?? "").trim();
  if (value === 0 || from === to) return value;
  const units = CONFIG?.DND5E?.movementUnits ?? {};
  const a = Number(units[from]?.conversion), b = Number(units[to]?.conversion);
  if (!Number.isFinite(a) || a <= 0 || !Number.isFinite(b) || b <= 0) return null;
  const converted = value * (a / b);
  return Number.isFinite(converted) ? converted : null;
}

function movementControlModel(actor, token = uiState.token) {
  const entries = movementEntries(actor);
  if (!entries.length) return null;
  const tokenDocument = movementDocument(token);
  const selectedType = currentMovementType(tokenDocument, entries);
  const state = tokenDocument ? movementTurnState(tokenDocument, false) : null;
  const actorUnit = entries[0].unit;
  const sceneUnit = String(tokenDocument?.parent?.grid?.units ?? "").trim() || actorUnit;
  const spent = convertMovementUnits(state?.spent ?? 0, sceneUnit, actorUnit);
  if (spent === null) return null;
  const values = movementDisplayValues(entries, selectedType, spent);
  if (!values) return null;
  const sceneBudget = convertMovementUnits(values.selectedRemaining, actorUnit, sceneUnit);
  const selectedTotal = Math.max(0, Number(values.selected.value) || 0);
  const display = `${formatMovementNumber(values.selectedRemaining)} / ${formatMovementNumber(selectedTotal)} ${values.selected.unit}`;
  const relativeElevation = tokenDocument ? movementRelativeElevation(tokenDocument) : 0;
  const roundedRelativeElevation = Math.round(relativeElevation * 100) / 100;
  const showElevation = roundedRelativeElevation !== 0;
  return {
    entries: entries.map(entry => ({ ...entry, remaining: Math.max(0, entry.value - values.spent) })),
    selected: values.selected,
    selectedType: values.selected.type,
    display,
    relativeElevation,
    showElevation,
    elevationDisplay: showElevation ? `(${formatMovementElevationNumber(roundedRelativeElevation)})` : "",
    spent: values.spent,
    sceneBudget,
    inTurn: Boolean(state),
    canUndo: Boolean(state?.history?.length && tokenDocument?.isOwner !== false)
  };
}


// Independent canvas/token presentation subsystems ----------------------------
// Foundry hook routing stays in main.js. Each subsystem owns only its own state,
// cleanup and rendering. Cross-subsystem dependencies are narrow read-only APIs.
const movementRulerSubsystem = createMovementRulerSubsystem({ MODULE_ID, moduleSetting });
const tokenHighlightingSubsystem = createTokenHighlightingSubsystem({ MODULE_ID, moduleSetting });

const infoCardsSubsystem = createInfoCardsSubsystem({
  MODULE_ID,
  TOKEN_HUD_STEALTHY_FIELDS,
  TOKEN_RESOURCE_SLOT_ORDER,
  WORLD_LAYOUT_DEFAULTS,
  activePresetId,
  actorSummary,
  isDnd5eGroupActor,
  groupActorMemberActors,
  clone,
  escapeHTML,
  hudNumber,
  localize,
  layoutSettings,
  moduleSetting,
  movementEntries,
  normalizeHexColor,
  normalizeLayoutSettings,
  updatePresetFields,
  presetColorControlMarkup,
  subsystemSettingsCheckboxMarkup,
  subsystemSettingsFooterMarkup,
  subsystemSettingsTextMarkup,
  subsystemSettingsSelectMarkup,
  tokenConfiguredBarAttribute,
  tokenConfiguredBarData,
  tokenHudStealthyFieldState,
  tokenHudStealthyValueMasked,
  tokenResourceSlotFromAttribute,
  routeAvoidanceZones: () => movementRulerSubsystem.screenAvoidanceZones(),
  onPresentationSettingChange: () => tokenHighlightingSubsystem.syncSetting()
});

const tokenDistanceSubsystem = createTokenDistanceSubsystem({
  MODULE_ID,
  SPELL_PLACEMENT_RANGE_DEFAULT_COLOR,
  SPELL_PLACEMENT_RANGE_HIGHLIGHT_ID,
  TARGET_DISTANCE_INDICATOR_DEFAULT_COLOR,
  TARGET_RANGE_HIGHLIGHT_COLOR,
  clampNumber,
  clone,
  createOutlineFilter: color => tokenHighlightingSubsystem.createOutlineFilter(color),
  hudTargetConfirmationActivity,
  hudTargetConfirmationState,
  hudTargetRangeSourceToken,
  hudTargetTokenId,
  layoutSettings,
  normalizeHexColor,
  uiState
});

const movementRangeSubsystem = createMovementRangeSubsystem({
  MODULE_ID,
  MOVEMENT_RANGE_DEFAULT_BORDER_COLOR,
  MOVEMENT_RANGE_DEFAULT_BORDER_OPACITY,
  MOVEMENT_RANGE_DEFAULT_CORNER_SMOOTHING,
  MOVEMENT_RANGE_DEFAULT_FILL_COLOR,
  MOVEMENT_RANGE_DEFAULT_FILL_OPACITY,
  MOVEMENT_RANGE_HIGHLIGHT_ID,
  clampNumber,
  layoutSettings,
  moduleSetting,
  movementControlModel,
  normalizeHexColor
});

const turnIndicatorSubsystem = createTurnIndicatorOverlay({ MODULE_ID, moduleSetting });

// Stable compatibility facade names for the rest of main.js. The implementations
// and mutable state live in their dedicated subsystems above.
function customAltTokenHudEnabled() { return infoCardsSubsystem.enabled(); }
function customAltTokenHudTokenId(token) { return infoCardsSubsystem.tokenId(token); }
function customAltTokenHudCreateOutlineFilter(color) { return tokenHighlightingSubsystem.createOutlineFilter(color); }
function customAltTokenHudCanvasClientPoint(point) { return infoCardsSubsystem.canvasClientPoint(point); }
function customAltTokenHudResourceIconSetting(slot) { return infoCardsSubsystem.resourceIconSetting(slot); }
function customAltTokenHudResourceColorSetting(slot) { return infoCardsSubsystem.resourceColorSetting(slot); }
function customAltTokenHudPresentationWanted() { return infoCardsSubsystem.presentationWanted(); }
function scheduleCustomAltTokenHudPosition() { return infoCardsSubsystem.schedulePosition(); }
function resetCustomAltTokenHud() { return infoCardsSubsystem.reset(); }
function scheduleCustomAltTokenHudRefresh(options) { return infoCardsSubsystem.scheduleRefresh(options); }
function syncCustomAltTokenHudSetting() {
  infoCardsSubsystem.syncSetting();
  tokenHighlightingSubsystem.syncSetting();
}
function customAltTokenHudClearOutlines() { return tokenHighlightingSubsystem.clearOutlines(); }
function customAltTokenHudRestoreAllNativeBorders() { return tokenHighlightingSubsystem.restoreAllNativeBorders(); }
function customAltTokenHudRestoreAllNativeDecorations() { return tokenHighlightingSubsystem.restoreAllNativeDecorations(); }
function customAltTokenHudSyncAllOutlineReasons() { return tokenHighlightingSubsystem.syncAllOutlineReasons(); }
function customAltTokenHudRefreshOutline(token) { return tokenHighlightingSubsystem.refreshOutline(token); }
function customAltTokenHudSyncOutlineReasons(token) { return tokenHighlightingSubsystem.syncOutlineReasons(token); }
function onCustomAltTokenHudHighlight(active) {
  tokenHighlightingSubsystem.onHighlight(active);
  return infoCardsSubsystem.onHighlight(active);
}
function onCustomAltTokenHudHover(token, hovered) {
  tokenHighlightingSubsystem.onHover(token, hovered);
  return infoCardsSubsystem.onHover(token, hovered);
}
function onCustomAltTokenHudControl(token, controlled) {
  tokenHighlightingSubsystem.onControl(token, controlled);
  scheduleCustomAltTokenHudRefresh({ refreshContent: true });
}
function onCustomAltTokenHudRenderHud(app) { return tokenHighlightingSubsystem.onRenderHud(app); }
function onCustomAltTokenHudCloseHud(app) { return tokenHighlightingSubsystem.onCloseHud(app); }

function hudTargetRangeLimit(activity) { return tokenDistanceSubsystem.targetRangeLimit(activity); }
function hudTargetTokenDistance(sourceToken, targetToken, options) { return tokenDistanceSubsystem.targetTokenDistance(sourceToken, targetToken, options); }
function beginHudSpellPlacementRange(activity, usageConfig) { return tokenDistanceSubsystem.beginSpellPlacementRange(activity, usageConfig); }
function hudSpellPlacementPointAllowed(point, activity) { return tokenDistanceSubsystem.spellPlacementPointAllowed(point, activity); }
function clearHudSpellPlacementRange(session) {
  if (session?.areaTimerHold) {
    combatCarousel.endInteractionHold(session.areaTimerHold);
    session.areaTimerHold = null;
  }
  const cleared = tokenDistanceSubsystem.clearSpellPlacementRange(session);
  if (cleared) hudSpellPlacementFeedback(false);
  return cleared;
}
function drawHudSpellPlacementRange() { return tokenDistanceSubsystem.drawSpellPlacementRange(); }
function clearHudTargetDistanceIndicators() { return tokenDistanceSubsystem.clearDistanceIndicators(); }
function scheduleHudTargetDistanceIndicatorRefresh() { return tokenDistanceSubsystem.scheduleDistanceRefresh(); }
function onHudDistanceIndicatorHoverToken(token, hovered) { return tokenDistanceSubsystem.onHoverToken(token, hovered); }
function onHudDistanceIndicatorAltKey(event) { return tokenDistanceSubsystem.onAltKey(event); }
function onHudDistanceIndicatorWindowBlur() { return tokenDistanceSubsystem.onWindowBlur(); }
function onHudDistanceIndicatorPointerActivity(event) { return tokenDistanceSubsystem.onPointerActivity(event); }
function removeHudTargetRangeHighlights() { return tokenDistanceSubsystem.removeTargetRangeHighlights(); }
function scheduleHudTargetRangeHighlightRefresh() { return tokenDistanceSubsystem.scheduleTargetRangeRefresh(); }

function hudSpellPlacementTokenPoint(document) {
  const x = Number(document?.x);
  const y = Number(document?.y);
  const gridSize = Number(canvas?.dimensions?.size ?? canvas?.grid?.size);
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(gridSize) || gridSize <= 0) return null;
  const width = Number(document?.width ?? 1);
  const height = Number(document?.height ?? 1);
  return {
    x: x + (Math.max(0, width) * gridSize / 2),
    y: y + (Math.max(0, height) * gridSize / 2),
    elevation: document?.elevation
  };
}

let hudSpellPlacementHint = null;
function hudSpellPlacementFeedback(blocked, event = null) {
  tokenDistanceSubsystem.setSpellPlacementBlocked(blocked);
  if (!blocked) {
    hudSpellPlacementHint?.remove();
    hudSpellPlacementHint = null;
    return;
  }
  if (!hudSpellPlacementHint) {
    hudSpellPlacementHint = document.createElement("div");
    hudSpellPlacementHint.textContent = localize("DIOHUD.TargetConfirmation.PlacementHint");
    hudSpellPlacementHint.style.cssText = "position:fixed;z-index:10000;pointer-events:none;padding:5px 9px;border:1px solid #f17368;border-radius:6px;background:#241b23ee;color:#ffeae7;font:13px sans-serif;box-shadow:0 2px 9px #0009";
    document.body.append(hudSpellPlacementHint);
  }
  const native = event?.nativeEvent ?? event;
  if (Number.isFinite(native?.clientX) && Number.isFinite(native?.clientY)) {
    hudSpellPlacementHint.style.left = `${Math.min(window.innerWidth - 240, native.clientX + 16)}px`;
    hudSpellPlacementHint.style.top = `${Math.min(window.innerHeight - 40, native.clientY + 16)}px`;
  }
}

// Foundry 14 placeRegions/placeTokens accepts a preConfirm callback. Returning
// false there leaves the cursor preview open. A preCreate* veto happens after
// confirmation and resolves the placement as cancelled, ending spell use.
function installHudSpellPlacementPreviewGuards() {
  for (const [layer, method, kind] of [
    [canvas?.regions, "placeRegion", "region"], [canvas?.regions, "placeRegions", "region"],
    [canvas?.tokens, "placeTokens", "token"]
  ]) {
    if (!layer || typeof layer[method] !== "function") continue;
    const original = layer[method];
    if (original._dioHudPlacementGuard) continue;
    const guarded = function (data, options = {}) {
      const activity = tokenDistanceSubsystem.spellPlacementActivity();
      const sessionId = uiState.hudUseSession?.id;
      if (!activity || !sessionId || (kind === "token" && !["summon", "teleport"].includes(activity.type))) {
        return original.call(this, data, options);
      }
      const previous = options?.preConfirm;
      const preConfirm = args => {
        if (sessionId === uiState.hudUseSession?.id && activity === tokenDistanceSubsystem.spellPlacementActivity()) {
          const shape = args.shape;
          const point = kind === "token" ? hudSpellPlacementTokenPoint(args.document)
            : (shape?.x != null && shape?.y != null && Number.isFinite(Number(shape.x)) && Number.isFinite(Number(shape.y))
              ? { x: Number(shape.x), y: Number(shape.y) }
              : canvas?.stage?.toLocal?.(args.event?.global));
          if (hudSpellPlacementPointAllowed(point, activity) === false) {
            hudSpellPlacementFeedback(true, args.event);
            return false;
          }
          hudSpellPlacementFeedback(false);
        }
        return previous?.(args);
      };
      return original.call(this, data, { ...options, preConfirm });
    };
    guarded._dioHudPlacementGuard = true;
    layer[method] = guarded;
  }
}

function preventOutOfRangeSpellPlacementClick(event) {
  if (event?.button !== 0 || !uiState.hudUseSession || !tokenDistanceSubsystem.spellPlacementActivity()) return false;
  const view = canvas?.app?.view ?? canvas?.app?.canvas;
  if (event.target?.id !== "board" && event.target !== view) return false;
  if (typeof canvas?.canvasCoordinatesFromClient !== "function") return false;
  const point = canvas.canvasCoordinatesFromClient({ x: event.clientX, y: event.clientY });
  if (hudSpellPlacementPointAllowed(point) !== false) return false;
  hudSpellPlacementFeedback(true, event);
  event.preventDefault();
  event.stopPropagation();
  event.stopImmediatePropagation();
  return true;
}

function onHudSpellPlacementPointerMove(event) {
  if (!tokenDistanceSubsystem.spellPlacementActivity()) {
    hudSpellPlacementFeedback(false);
    return;
  }
  const view = canvas?.app?.view ?? canvas?.app?.canvas;
  if ((event.target?.id !== "board" && event.target !== view)
    || typeof canvas?.canvasCoordinatesFromClient !== "function") {
    hudSpellPlacementFeedback(false);
    return;
  }
  const point = canvas.canvasCoordinatesFromClient({ x: event.clientX, y: event.clientY });
  hudSpellPlacementFeedback(hudSpellPlacementPointAllowed(point) === false, event);
}

function movementRangeStyleSettings() { return movementRangeSubsystem.styleSettings(); }
function movementRangeInvalidate(options) { return movementRangeSubsystem.invalidate(options); }
function movementRangeClear() { return movementRangeSubsystem.clear(); }
function scheduleMovementRangeOverlayRefresh() { return movementRangeSubsystem.scheduleRefresh(); }
function scheduleMovementRangeOverlayRedraw() { return movementRangeSubsystem.scheduleRedraw(); }
function movementRangeSelectedTokenId() { return movementRangeSubsystem.selectedTokenId(); }
function movementRangeBeginMovement(tokenDocument) { return movementRangeSubsystem.beginMovement(tokenDocument); }
function movementRangeQueueAfterMovement(tokenDocument) { return movementRangeSubsystem.queueAfterMovement(tokenDocument); }


function movementCommandCanWrite(tokenDocument) {
  return Boolean(tokenDocument && canvas?.ready && tokenDocument.parent === canvas.scene
    && canvas.scene?.tokens?.get?.(tokenDocument.id) === tokenDocument
    && tokenDocument.isOwner !== false
    && hudTargetCanExecute({ actor: tokenDocument.actor, tokenDocument }));
}

async function setMovementType(token, type) {
  const tokenDocument = movementDocument(token);
  if (!movementCommandCanWrite(tokenDocument)) return false;
  const allowed = movementEntries(tokenDocument.actor).some(entry => entry.type === type);
  if (!allowed) return false;
  const coreAction = CONFIG.Token?.movement?.actions?.[type];
  try {
    if (coreAction) await tokenDocument.update({ movementAction: type });
    else if (typeof tokenDocument.setFlag === "function") await tokenDocument.setFlag(MODULE_ID, "movementType", type);
    else return false;
    if (movementDocument(uiState.token) === tokenDocument && movementCommandCanWrite(tokenDocument)) uiState.movementMenu = false;
    scheduleRender();
    // Native movementAction updates are handled by the shared updateToken hook,
    // which also covers Foundry's own Token HUD. The module-flag fallback has
    // no movementAction diff, so request its recalculation explicitly here.
    if (!coreAction) scheduleMovementRangeOverlayRefresh();
    return true;
  } catch (error) {
    console.error(`${MODULE_ID} | Failed to select movement type`, type, error);
    ui.notifications?.error(localize("DIOHUD.Error"));
    return false;
  }
}

function movementOperationCost(movement) {
  const cost = movement?.passed?.cost;
  if (typeof cost === "number" && Number.isFinite(cost)) return Math.max(0, cost);
  const distance = movement?.passed?.distance;
  return typeof distance === "number" && Number.isFinite(distance) ? Math.max(0, distance) : 0;
}

function movementPosition(source = {}) {
  const position = {};
  for (const key of ["x", "y", "elevation", "rotation"]) {
    const value = Number(source?.[key]);
    if (Number.isFinite(value)) position[key] = value;
  }
  return position;
}

function onTokenMoved(tokenDocument, movement, operation, user) {
  const key = movementDocumentKey(tokenDocument);
  if (!key) return;
  movementRangeQueueAfterMovement(tokenDocument);
  // Undo is a real Token update and therefore fires moveToken on every client.
  // Mark it in the update operation so remote clients do not count the reverse
  // movement as additional spent movement.
  if (operation?.dioCombatHudUndo) {
    if (tokenDocument.actorId === uiState.actor?.id) scheduleRender();
    return;
  }
  if (movementUndoSuppression.has(key)) {
    if (tokenDocument.actorId === uiState.actor?.id) scheduleRender();
    return;
  }
  const state = movementTurnState(tokenDocument, true);
  if (!state) {
    if (tokenDocument.actorId === uiState.actor?.id) scheduleRender();
    return;
  }
  const movementId = String(movement?.id ?? "");
  if (movementId && state.history.some(entry => entry.id === movementId)) return;
  const origin = movementPosition(movement?.origin);
  const destination = movementPosition(movement?.destination);
  const changedPosition = ["x", "y", "elevation"].some(field =>
    (field in origin || field in destination) && Number(origin[field]) !== Number(destination[field]));
  if (!changedPosition) return;
  const cost = movementOperationCost(movement);
  state.spent = Math.max(0, state.spent + cost);
  state.history.push({
    id: movementId || `${Date.now()}:${state.history.length}`,
    cost,
    origin,
    destination,
    recorded: Boolean(movement?.recorded)
  });
  if (state.history.length > 50) state.history.splice(0, state.history.length - 50);
  // moveToken fires on every connected client. Only the client whose User
  // initiated the movement persists the shared Token flag, avoiding write races
  // while every client still updates its local HUD immediately.
  if (user?.isSelf || String(user?.id ?? "") === String(game.user?.id ?? "")) {
    void queueMovementTurnStateWrite(tokenDocument, state);
  }
  if (tokenDocument.actorId === uiState.actor?.id) scheduleRender();
}

function movementMatchesPosition(tokenDocument, position) {
  return ["x", "y", "elevation"].every(field => typeof position?.[field] === "number"
    && Number.isFinite(position[field]) && Math.abs(Number(tokenDocument?.[field]) - position[field]) < 0.01);
}

async function undoLastMovement(token = uiState.token) {
  const tokenDocument = movementDocument(token);
  if (!movementCommandCanWrite(tokenDocument)) return false;
  const turn = activeMovementTurn(tokenDocument);
  const state = turn ? movementTurnState(tokenDocument, false) : null;
  const entry = state?.history?.at?.(-1) ?? state?.history?.[state.history.length - 1];
  if (!turn || !state || !entry) return false;
  const key = movementDocumentKey(tokenDocument);
  if (!key || movementUndoSuppression.has(key) || !movementMatchesPosition(tokenDocument, entry.destination)
    || !["x", "y", "elevation"].every(field => Number.isFinite(entry.origin?.[field]))) return false;
  movementUndoSuppression.add(key);
  movementRulerSubsystem.beginMovementUndo(tokenDocument, entry);
  let restored = false;
  try {
    if (entry.recorded) {
      // Native refusal is not authorization to teleport or rewrite history.
      if (entry.id && typeof tokenDocument.revertRecordedMovement === "function") {
        restored = Boolean(await tokenDocument.revertRecordedMovement(entry.id));
      }
    } else if (typeof tokenDocument.update === "function") {
      await tokenDocument.update(entry.origin, { animate: true, dioCombatHudUndo: true });
      restored = true;
    }
    restored = restored && movementMatchesPosition(tokenDocument, entry.origin);
  } catch (error) {
    console.error(`${MODULE_ID} | Failed to undo token movement`, error);
    ui.notifications?.error(localize("DIOHUD.Error"));
  } finally {
    movementRulerSubsystem.endMovementUndo(tokenDocument, restored);
    movementUndoSuppression.delete(key);
  }
  if (!restored) return false;
  const liveTurn = activeMovementTurn(tokenDocument);
  const current = movementTurnState(tokenDocument, false);
  if (!movementCommandCanWrite(tokenDocument) || liveTurn?.key !== turn.key
    || liveTurn.combat !== turn.combat || liveTurn.combatant !== turn.combatant
    || current?.turnKey !== state.turnKey || current.history.at(-1) !== entry) {
    scheduleRender();
    return true;
  }
  current.history.pop();
  current.spent = Math.max(0, current.spent - Number(entry.cost || 0));
  await queueMovementTurnStateWrite(tokenDocument, current);
  scheduleRender();
  return true;
}

function exhaustionLevel(actor) {
  return Math.max(0, Number(actor.system?.attributes?.exhaustion ?? 0));
}

function exhaustionDescription(level) {
  let rulesVersion = "legacy";
  try { rulesVersion = String(game.settings.get("dnd5e", "rulesVersion") || "legacy"); }
  catch (_error) {}
  if (rulesVersion === "modern") {
    const config = CONFIG.DND5E?.conditionTypes?.exhaustion ?? {};
    const rollPenalty = Number(config.reduction?.rolls ?? 2) * level;
    const speedPenalty = Number(config.reduction?.speed ?? 5) * level;
    const maximum = Number(config.levels ?? 6);
    const consequences = [
      game.i18n.format("DIOHUD.Exhaustion.ModernRolls", { penalty: rollPenalty }),
      game.i18n.format("DIOHUD.Exhaustion.ModernSpeed", { penalty: speedPenalty })
    ];
    if (level >= maximum) consequences.push(localize("DIOHUD.Exhaustion.Death"));
    return consequences.join("<br>");
  }
  const effects = [
    "DIOHUD.Exhaustion.Legacy1", "DIOHUD.Exhaustion.Legacy2", "DIOHUD.Exhaustion.Legacy3",
    "DIOHUD.Exhaustion.Legacy4", "DIOHUD.Exhaustion.Legacy5", "DIOHUD.Exhaustion.Legacy6"
  ];
  return effects.slice(0, Math.min(level, effects.length)).map(key => localize(key)).join("<br>");
}

const EXHAUSTION_ARC_LEVELS = Object.freeze([1, 2, 3, 4, 5, 6]);

function canEditExhaustion(actor) {
  if (actor?.system?.attributes?.exhaustion == null || !resourceActorCanWrite(actor)) return false;
  return Boolean(game.user?.isGM || moduleSetting("allowPlayerExhaustionEdit", true) !== false);
}

async function setActorExhaustionLevel(actor, level) {
  if (!canEditExhaustion(actor) || level == null || String(level).trim() === "" || !Number.isFinite(Number(level))) return false;
  return queueActorLayoutOperation(actor, async () => {
    if (!canEditExhaustion(actor)) return false;
    const configured = Number(CONFIG.DND5E?.conditionTypes?.exhaustion?.levels ?? 6);
    const max = Number.isInteger(configured) && configured > 0 ? Math.min(6, configured) : 6;
    const safeLevel = Math.max(0, Math.min(max, Math.floor(Number(level))));
    if (safeLevel !== exhaustionLevel(actor)) await actor.update({ "system.attributes.exhaustion": safeLevel });
    return true;
  });
}

function renderExhaustionArc(actor, level) {
  if (actor?.system?.attributes?.exhaustion == null) return "";
  const currentLevel = Math.max(0, Number(level) || 0);
  const hoverLevel = Math.max(0, Number(uiState.exhaustionHoverLevel) || 0);
  const centerX = 220;
  const centerY = 418;
  const radius = 60;
  const angles = Object.freeze({ 1: 222, 2: 240, 3: 258, 4: 282, 5: 300, 6: 318 });
  const editable = canEditExhaustion(actor);
  const title = localize("DIOHUD.Exhaustion.Title");
  const buttons = EXHAUSTION_ARC_LEVELS.map(step => {
    const radians = (angles[step] * Math.PI) / 180;
    const x = centerX + (Math.cos(radians) * radius);
    const y = centerY + (Math.sin(radians) * radius);
    const classes = ["dio-hud-exhaustion-step"];
    if (step <= currentLevel) classes.push("is-active");
    if (hoverLevel && step <= hoverLevel) classes.push("is-hover-upto");
    if (!editable) classes.push("is-readonly");
    const content = step === 6
      ? '<i class="fa-solid fa-skull" aria-hidden="true"></i><span class="sr-only">6</span>'
      : `<span>${step}</span>`;
    return `<button class="${classes.join(" ")}" type="button" data-exhaustion-level="${step}" data-info-kind="exhaustion" style="left:${x.toFixed(2)}px;top:${y.toFixed(2)}px" aria-label="${escapeHTML(title)} ${step}" ${editable ? '' : 'disabled'}>${content}</button>`;
  }).join("");
  return `<div class="dio-hud-exhaustion-arc" aria-label="${escapeHTML(title)}">${buttons}</div>`;
}

function isImageLikeIconSource(source) {
  const value = String(source ?? "").trim();
  if (!value) return false;
  return /^(?:data:|https?:|icons\/|systems\/|modules\/|worlds\/|assets\/|\.\/|\.\.\/|\/)/i.test(value)
    || /\.(?:svg|png|jpe?g|webp|gif|avif)(?:[?#].*)?$/i.test(value);
}

function resolveVisualSpec(...sources) {
  let fontIcon = "";
  for (const source of sources) {
    const value = String(source ?? "").trim();
    if (!value) continue;
    if (isImageLikeIconSource(value)) return { kind: "image", value };
    if (!fontIcon) fontIcon = value;
  }
  return fontIcon ? { kind: "icon", value: fontIcon } : { kind: "image", value: "icons/svg/aura.svg" };
}

function isDnd5eSvgIconSource(source) {
  const value = String(source ?? "").trim();
  if (!value) return false;
  return /^systems\/dnd5e\//i.test(value) && /\.svg(?:[?#].*)?$/i.test(value);
}

function effectGroupKey(entry) {
  return String(entry?.group ?? "temporary");
}

function effectOriginDocument(effect) {
  const origin = String(effect?.origin ?? "").trim();
  if (!origin || typeof globalThis.fromUuidSync !== "function") return null;
  try {
    return globalThis.fromUuidSync(origin) ?? null;
  } catch {
    return null;
  }
}

function documentItem(document) {
  if (!document) return null;
  if (document.documentName === "Item") return document;
  if (document.item?.documentName === "Item") return document.item;
  if (document.parent?.documentName === "Item") return document.parent;
  return null;
}

function actorItemFromOrigin(actor, origin) {
  const value = String(origin ?? "").trim();
  if (!value) return null;
  const matches = [...value.matchAll(/(?:^|\.)Item\.([^.]+)/g)];
  const itemId = matches.at(-1)?.[1];
  if (!itemId) return null;
  return actor?.items?.get?.(itemId)
    ?? collectionContents(actor?.items).find(item => item?.id === itemId)
    ?? null;
}

function effectSourceItem(effect, actor = null) {
  // Transferred DnD5e effects can still be parented by their source item. Prefer
  // that direct relationship before attempting to resolve the origin UUID.
  const parentItem = documentItem(effect?.parent);
  if (parentItem) return parentItem;

  const originItem = documentItem(effectOriginDocument(effect));
  if (originItem) return originItem;

  // A synchronous UUID lookup is not guaranteed in every render/test context.
  // Actor UUIDs still contain the embedded Item id, so recover it locally.
  return actorItemFromOrigin(actor, effect?.origin);
}


function normalizedEffectTimerUnit(unit) {
  const key = String(unit ?? "").trim();
  return Object.hasOwn(EFFECT_TIMER_UNITS, key) ? key : "turns";
}

function normalizedEffectTimerMaxUnit(unit = moduleSetting(EFFECT_TIMER_MAX_UNIT_SETTING, "years")) {
  const key = String(unit ?? "").trim();
  return EFFECT_TIMER_MAX_UNIT_CHOICES.includes(key) ? key : "years";
}

function normalizedTimedEffectShiftRightClickMode(mode = moduleSetting(TIMED_EFFECT_SHIFT_RMB_SETTING, "decrease")) {
  const key = String(mode ?? "").trim();
  return TIMED_EFFECT_SHIFT_RMB_CHOICES.includes(key) ? key : "decrease";
}

function effectTimerUnitWithinBoundary(unit, maximum = normalizedEffectTimerMaxUnit()) {
  const normalized = normalizedEffectTimerUnit(unit);
  const max = normalizedEffectTimerMaxUnit(maximum);
  const rank = Number(EFFECT_TIMER_UNITS[normalized]?.rank);
  const maxRank = Number(EFFECT_TIMER_UNITS[max]?.rank);
  return Number.isFinite(rank) && Number.isFinite(maxRank) && rank <= maxRank;
}

function activeEffectDurationRegistry() {
  return globalThis.ActiveEffect?.registry ?? CONFIG.ActiveEffect?.documentClass?.registry ?? null;
}

function syncEffectTimerRegistryMembership(effect) {
  const registry = activeEffectDurationRegistry();
  if (!registry || !effect) return false;
  // Preserve dnd5e's own enchantment lifecycle; this HUD only owns Actor timers.
  if (isItemEnchantmentEffect(effect)) return false;
  try {
    if (!effectIsCurrentDocument(effect) || isPersistentItemEffect(effect) || effect.isExpiryTrackable === false) {
      registry.delete(effect);
      return false;
    }
    const source = effect?._source?.duration ?? effect?.duration ?? null;
    const unit = String(source?.units ?? "");
    const value = source?.value;
    // Core.add also unregisters ineligible documents. Do not discard native
    // event-only effects merely because there is no numeric duration.
    if (!Object.hasOwn(EFFECT_TIMER_UNITS, unit) || !Number.isFinite(value) || value <= 0
      || effectTimerUnitWithinBoundary(unit)) registry.add(effect);
    else registry.delete(effect);
    return true;
  } catch (error) {
    console.warn(`${MODULE_ID} | Failed to synchronize ActiveEffect timer registry membership`, effect?.uuid, error);
    return false;
  }
}

function loadedActiveEffectsForTimerRegistry() {
  const unique = new Map();
  const addEffect = effect => {
    if (!effectIsCurrentDocument(effect)) return;
    const key = String(effect.uuid ?? `${effect.parent?.uuid ?? ""}:${effect.id ?? ""}`);
    if (key && !unique.has(key)) unique.set(key, effect);
  };
  const addItem = item => collectionContents(item?.effects).forEach(addEffect);
  const addActor = actor => {
    if (!actor) return;
    collectionContents(actor.effects).forEach(addEffect);
    collectionContents(actor.items).forEach(addItem);
  };

  try {
    const registry = activeEffectDurationRegistry();
    for (const effect of registry?.values?.() ?? []) {
      if (!effectIsCurrentDocument(effect)) registry.delete(effect);
      else addEffect(effect);
    }
  } catch (_error) {}
  collectionContents(game.actors).forEach(addActor);
  collectionContents(game.items).forEach(addItem);
  for (const scene of collectionContents(game.scenes)) {
    for (const tokenDocument of collectionContents(scene?.tokens)) addActor(tokenDocument?.actor);
  }
  return Array.from(unique.values());
}

function reconcileEffectTimerRegistry() {
  for (const effect of loadedActiveEffectsForTimerRegistry()) syncEffectTimerRegistryMembership(effect);
  refreshVisibleEffectDurationTooltip();
}

function refreshEffectMovement(effect) {
  const actor = effectActor(effect);
  const selectedId = movementRangeSelectedTokenId();
  const selected = selectedId && (canvas?.tokens?.controlled ?? []).find(t => String(t.id) === String(selectedId));
  if (selected?.actor?.uuid === actor?.uuid) scheduleMovementRangeOverlayRefresh();
}

function effectActor(effect) {
  return effect?.actor ?? effect?.target?.actor ?? (effect?.parent?.documentName === "Actor" ? effect.parent : effect?.parent?.actor) ?? null;
}

function nativeEffectStart(combat = game.combat) {
  const implementation = globalThis.ActiveEffect?.implementation ?? CONFIG.ActiveEffect?.documentClass ?? globalThis.ActiveEffect;
  try {
    const start = implementation?.getEffectStart?.(combat);
    if (start) return foundry.utils.deepClone(start);
  } catch (_error) {}
  return {
    combat: combat?.id ?? null,
    combatant: combat?.combatant?.id ?? null,
    initiative: Number.isFinite(Number(combat?.combatant?.initiative)) ? Number(combat.combatant.initiative) : null,
    round: Number.isFinite(Number(combat?.round)) ? Number(combat.round) : null,
    time: Number(game?.time?.worldTime) || 0,
    turn: Number.isFinite(Number(combat?.turn)) ? Number(combat.turn) : null
  };
}

function refreshNativeEffectDuration(effect) {
  if (!effect) return null;
  try { return effect.updateDuration?.({ combat: game.combat }) ?? effect.duration ?? null; }
  catch (_error) { return effect.duration ?? null; }
}

function nativeEffectDurationInfo(effect) {
  const duration = refreshNativeEffectDuration(effect);
  if (!duration || duration.value == null) return null;
  const rawUnit = String(duration.units ?? effect?._source?.duration?.units ?? "");
  if (!Object.hasOwn(EFFECT_TIMER_UNITS, rawUnit)) return null;
  const value = Number(duration.value);
  if (!Number.isFinite(value) || value <= 0) return null;
  const unit = normalizedEffectTimerUnit(rawUnit);
  // Missing derived time is unknown, not zero or a freshly restarted timer.
  const remaining = Number.isFinite(duration.remaining) ? Math.max(0, duration.remaining) : null;
  return {
    unit,
    value,
    remaining,
    label: String(duration.label ?? ""),
    expired: Boolean(duration.expired),
    expiry: duration.expiry !== undefined ? duration.expiry : (effect?._source?.duration?.expiry ?? null)
  };
}

function effectHasAdjustableDuration(effect) {
  if (isPersistentItemEffect(effect) || isItemEnchantmentEffect(effect)) return false;
  const native = nativeEffectDurationInfo(effect);
  return Boolean(native && !effect?.disabled && !native.expired);
}

function effectDurationExpired(effect) {
  const duration = refreshNativeEffectDuration(effect) ?? effect?.duration ?? effect?._source?.duration ?? null;
  if (!duration) return false;
  if (duration.expired === true || effect?._source?.duration?.expired === true) return true;
  // A duration with an expiry event is not ended simply because its counter
  // reaches zero. Core/DAE must observe the event and mark it expired.
  const expiry = duration.expiry !== undefined ? duration.expiry : effect?._source?.duration?.expiry;
  if (expiry != null) return false;
  const value = duration.value ?? effect?._source?.duration?.value;
  const remaining = duration.remaining;
  return Number.isFinite(value) && value > 0 && Number.isFinite(remaining) && remaining <= 0;
}

function timedCastEffectFinished(effect) {
  if (effectDurationExpired(effect)) return true;
  // The registry may delete a document before its derived `remaining` is
  // available to a deletion hook. Fall back to the effect's stored timer;
  // read the current duration so edits to the countdown are respected.
  const duration = effectDurationSourceConfig(effect);
  const native = refreshNativeEffectDuration(effect);
  if (!duration || duration.expiry != null || native?.expiry != null
    || Number.isFinite(native?.remaining)) return false;
  const seconds = { seconds: 1, minutes: 60, hours: 3600, days: 86400 }[duration.unit];
  const start = effect?.start?.time ?? effect?._source?.start?.time;
  const now = game?.time?.worldTime;
  return Boolean(seconds && Number.isFinite(duration.value) && duration.value > 0
    && Number.isFinite(start) && Number.isFinite(now)
    && now >= start + (duration.value * seconds));
}

async function completeTimedCastEffect(effect, userId, operation = {}) {
  const cast = effect?.flags?.[MODULE_ID]?.[TIMED_CAST_FLAG];
  if (!cast || effect.disabled || effect.isSuppressed || !effect.uuid
    || operation.dioCombatHudTemporaryRollback
    || ["disabled", "hud-concentration", "hud-expiry", "hud-toggle"].includes(operation.dioCombatHudLifecycleEnded)
    || !timedCastEffectFinished(effect)) return false;
  // Release only after deletion, not while the old concentration still
  // occupies a slot; never act on a stale hook for a replacement document.
  try { if (globalThis.fromUuidSync(effect.uuid, { strict: false })) return false; }
  catch (_error) { return false; }
  const actor = effectActor(effect) ?? await globalThis.fromUuid?.(cast.actorUuid);
  if (!actor || actor.uuid !== cast.actorUuid || !actor.isOwner) return false;
  // The client that started the cast owns its completion dialog when online.
  // If it disconnected, the client that performed native expiry takes over.
  const starter = game.users?.get?.(cast.userId);
  const starterCanUse = starter?.active && (starter.isGM || actor?.testUserPermission?.(starter, "OWNER"));
  const executorId = starterCanUse ? cast.userId : userId;
  if (!executorId || String(executorId) !== String(game.user?.id ?? "")) return false;
  const effectKey = String(effect.uuid ?? `${cast.actorUuid}:${effect.id}`);
  if (completingTimedCastEffects.has(effect)) return false;
  completingTimedCastEffects.add(effect);
  try {
    const item = actorItemById(actor, cast.itemId);
    const activity = getActivity(item, cast.activityId);
    if (!activity || typeof activity.use !== "function" || !actor?.isOwner) {
      ui.notifications?.warn(localize("DIOHUD.Cast.ActivityUnavailable"));
      return false;
    }
    const kind = item.type === "spell" ? "spell" : "action:special";
    // Target selection can remain open for a long time. Bypass the timer only
    // for the synchronous entry into this particular Activity.use call.
    const validate = () => actorLayoutCanWrite(actor) && item.isOwner
      && actorItemById(actor, cast.itemId) === item && getActivity(item, cast.activityId) === activity;
    const use = () => {
      // Preflight may wait while ownership or the selected Activity changes.
      if (!validate()) return null;
      const key = timedCastActivityKey(activity);
      releasingTimedCastActivities.add(key);
      try {
        const usage = {
          legacy: false,
          [TIMED_CAST_STAGE]: { phase: "release" },
          // Keep the original cast level even if the last slot was expended.
          ...(cast.spellSlot ? { spell: { slot: cast.spellSlot } } : {}),
          consume: { action: false, resources: false, spellSlot: false }
        };
        return activity.use(usage, { options: { classes: ["dio-timed-cast-release"] } });
      }
      finally { releasingTimedCastActivities.delete(key); }
    };
    const result = await runHudUse(kind, use, { activity, finishTimedCast: true, validate });
    return result != null && result !== false;
  } catch (error) {
    console.error(`${MODULE_ID} | Failed to finish timed cast`, effectKey, error);
    ui.notifications?.error(localize("DIOHUD.Cast.Failed"));
    return false;
  }
}

function effectDurationSourceConfig(effect) {
  const source = effect?._source?.duration ?? effect?.duration ?? null;
  if (!source) return null;
  const value = Number(source.value);
  const unit = String(source.units ?? "");
  if (!Number.isFinite(value) || value <= 0 || !Object.hasOwn(EFFECT_TIMER_UNITS, unit)) return null;
  return { value, unit, expiry: source.expiry ?? null };
}

function effectIsMaintenanceLifecycle(effect) {
  return Boolean(regionMaintenanceFlagData(effect)?.maintenance);
}

function effectIsConcentrationLifecycle(effect) {
  if (isPersistentItemEffect(effect)) return false;
  if (!effect) return false;
  const concentrationStatus = String(CONFIG?.specialStatusEffects?.CONCENTRATING ?? "concentrating");
  const statuses = effect.statuses;
  if (statuses?.has?.(concentrationStatus)) return true;
  if (Array.isArray(statuses) && statuses.includes(concentrationStatus)) return true;
  const sourceStatuses = effect?._source?.statuses;
  if (Array.isArray(sourceStatuses) && sourceStatuses.includes(concentrationStatus)) return true;
  return false;
}

function effectMustBeDeletedWhenEnded(effect) {
  if (isPersistentItemEffect(effect)) return false;
  return effectIsMaintenanceLifecycle(effect) || effectIsConcentrationLifecycle(effect);
}

// Deferred writes must target the exact current world document, not a stale
// embedded instance with a reused ID. Core resolves even synthetic Actor UUIDs.
function effectIsCurrentDocument(effect) {
  if (!effect?.uuid || !effect.parent) return false;
  try { return globalThis.fromUuidSync?.(effect.uuid, { strict: false }) === effect; }
  catch (_error) { return false; }
}

function queueDeleteEndedLifecycleEffect(effect, reason = "ended") {
  if (!effect || !effect.parent || effect._dioCombatHudLifecycleDeleteQueued || !lifecycleAuthority(effectActor(effect))) return;
  effect._dioCombatHudLifecycleDeleteQueued = true;
  queueMicrotask(async () => {
    try {
      if (!effectIsCurrentDocument(effect) || !lifecycleAuthority(effectActor(effect))
        || effect.canUserModify?.(game.user, "delete") === false || isPersistentItemEffect(effect)
        || isItemEnchantmentEffect(effect)) return;
      // A newer update may have re-enabled the effect or restarted its timer.
      if (reason === "disabled") {
        if (!effect.disabled || !effectMustBeDeletedWhenEnded(effect)) return;
      } else if (reason === "timed-cast-expiry") {
        if (!effect.flags?.[MODULE_ID]?.[TIMED_CAST_FLAG] || !effectDurationExpired(effect)) return;
      } else if (reason === "temporary-item-expiry") {
        if (!effect.flags?.[MODULE_ID]?.temporaryItemSource || !effectDurationExpired(effect)) return;
      } else return;
      await effect.delete({ dioCombatHudLifecycleEnded: reason });
    } catch (error) {
      console.warn(`${MODULE_ID} | Failed to delete ended lifecycle ActiveEffect`, effect?.uuid, error);
    } finally {
      try { delete effect._dioCombatHudLifecycleDeleteQueued; } catch (_error) {}
    }
  });
}

function lifecycleAuthority(actor) {
  const gm = game.users?.activeGM;
  if (gm) return String(gm.id) === String(game.user?.id);
  const user = collectionContents(game.users).filter(user => user.active && actor?.testUserPermission?.(user, "OWNER"))
    .sort((a, b) => String(a.id).localeCompare(String(b.id)))[0];
  return user ? user.id === game.user?.id : Boolean(actor?.isOwner);
}

function isItemEnchantmentEffect(effect) {
  // The item-enchantment type and the applied-enchantment state are distinct.
  // Neither belongs on an Actor as a runtime copy, nor may HUD timer migration
  // rewrite the item's own enchantment document.
  return effect?.parent?.documentName === "Item"
    && (effect.isAppliedEnchantment === true
      || effect.type === "enchantment"
      || effect._source?.type === "enchantment");
}

function isPersistentItemEffect(effect) {
  return effect?.parent?.documentName === "Item" && !isItemEnchantmentEffect(effect);
}

function queueExpiredItemEffectDisable(effect) {
  if (!isPersistentItemEffect(effect) || !lifecycleAuthority(effectActor(effect))
    || effect._dioCombatHudExpiryDisableQueued) return;
  effect._dioCombatHudExpiryDisableQueued = true;
  queueMicrotask(async () => {
    try {
      if (!effectIsCurrentDocument(effect) || !isPersistentItemEffect(effect)
        || !lifecycleAuthority(effectActor(effect)) || !effectDurationExpired(effect)
        || effect.canUserModify?.(game.user, "update") === false) return;
      await effect.update({ disabled: true, "duration.expired": false,
        start: null,
        [`flags.${MODULE_ID}.${PASSIVE_HUD_DISABLED_FLAG}`]: true }, { [EFFECT_EXPIRY_DISABLE_OPTION]: true });
    } catch (error) { console.warn(`${MODULE_ID} | Failed to preserve Item effect definition`, error); }
    finally { delete effect._dioCombatHudExpiryDisableQueued; }
  });
}

function protectExpiredItemEffectFromDeletion(effect, operation = {}) {
  if (!isPersistentItemEffect(effect) || operation?.[EFFECT_EXPIRY_DISABLE_OPTION]) return;
  if (!effectDurationExpired(effect)) return;
  queueExpiredItemEffectDisable(effect);
  return false;
}

async function removeTemporaryItemCopy(source, validate = null) {
  const uuid = source?.flags?.[MODULE_ID]?.temporaryHudCopy;
  if (!uuid) return true;
  const actor = effectActor(source);
  const copy = await globalThis.fromUuid?.(uuid);
  if (!effectIsCurrentDocument(source) || effectActor(source) !== actor ||
      source.flags?.[MODULE_ID]?.temporaryHudCopy !== uuid ||
      (validate ? !validate() : (!lifecycleAuthority(actor) || source.disabled))) return false;
  if (!copy) return true;
  if (!effectIsCurrentDocument(copy) || copy.parent !== actor ||
      copy.flags?.[MODULE_ID]?.temporaryItemSource?.uuid !== source.uuid ||
      copy.canUserModify?.(game.user, "delete") === false) return false;
  await copy.delete({ dioCombatHudTemporarySourceEnabled: true });
  return !effectIsCurrentDocument(copy);
}

async function finishTemporaryItemEffect(effect) {
  const binding = effect?.flags?.[MODULE_ID]?.temporaryItemSource;
  if (!binding?.uuid || !lifecycleAuthority(effectActor(effect))) return;
  const source = await globalThis.fromUuid?.(binding.uuid);
  if (!effectIsCurrentDocument(source) || !isPersistentItemEffect(source)
    || !lifecycleAuthority(effectActor(source)) || effectActor(source) !== effectActor(effect)
    || source.flags?.[MODULE_ID]?.temporaryHudCopy !== effect.uuid
    || source.canUserModify?.(game.user, "update") === false) return;
  // A delete hook may be delayed past a replacement with the same UUID.
  if (globalThis.fromUuidSync?.(effect.uuid, { strict: false })) return;
  // Ending a HUD-assigned Item timer leaves the reusable definition disabled.
  // A concurrent explicit enable on the Item sheet remains enabled.
  await source.update({ "duration.expired": false, start: null,
    [`flags.${MODULE_ID}.-=temporaryHudCopy`]: null,
    [`flags.${MODULE_ID}.${PASSIVE_HUD_DISABLED_FLAG}`]: Boolean(source.disabled) },
    { [EFFECT_EXPIRY_DISABLE_OPTION]: true });
}

async function temporaryItemEffect(source, amount, unit, { expiry = undefined, validate = null } = {}) {
  const actor = effectActor(source);
  const valid = () => actor?.isOwner && effectIsCurrentDocument(source) && effectActor(source) === actor &&
    source.canUserModify?.(game.user, "update") !== false && (!validate || validate());
  if (!valid()) return null;
  const copyUuid = source.flags?.[MODULE_ID]?.temporaryHudCopy;
  const existing = copyUuid ? await globalThis.fromUuid?.(copyUuid, { strict: false }) : null;
  if (!valid()) return null;
  if (effectIsCurrentDocument(existing) && existing.parent === actor
    && existing.flags?.[MODULE_ID]?.temporaryItemSource?.uuid === source.uuid) {
    if (!source.disabled || source.flags?.[MODULE_ID]?.temporaryHudCopy !== copyUuid) return null;
    return await writeNativeEffectDuration(existing, amount, unit, { expiry, validate: valid }) ? existing : null;
  }
  const liveCopies = () => collectionContents(actor.effects).filter(e =>
    e?.flags?.[MODULE_ID]?.temporaryItemSource?.uuid === source.uuid);
  if (liveCopies().length) {
    console.warn(`${MODULE_ID} | Unresolved temporary Item effect binding`, source.uuid);
    return null;
  }
  const data = source.toObject();
  delete data._id;
  data.transfer = false;
  data.disabled = false;
  data.origin = source.parent.uuid;
  data.flags ??= {};
  data.flags.dnd5e = { ...data.flags.dnd5e };
  delete data.flags.dnd5e.dependentOn;
  data.flags[MODULE_ID] = { ...data.flags[MODULE_ID], temporaryItemSource: { uuid: source.uuid } };
  delete data.flags[MODULE_ID].temporaryHudCopy;
  delete data.flags[MODULE_ID][PASSIVE_HUD_DISABLED_FLAG];
  delete data.flags[MODULE_ID][EFFECT_TIMER_FLAG];
  data.flags.dae = { ...data.flags.dae, expiryMode: "delete" };
  data.start = nativeEffectStart(game.combat);
  // Native create hooks must see the requested duration on first creation.
  data.duration = { ...data.duration, value: amount, units: unit, expired: false };
  if (expiry !== undefined) data.duration.expiry = expiry;
  const previous = {
    disabled: Boolean(source.disabled),
    start: foundry.utils.deepClone(source.start ?? null),
    passiveHudDisabled: source.flags?.[MODULE_ID]?.[PASSIVE_HUD_DISABLED_FLAG],
    copyUuid
  };
  const sourceSuppressed = () => effectIsCurrentDocument(source) && effectActor(source) === actor
    && source.disabled === true && source.start == null
    && source.flags?.[MODULE_ID]?.[PASSIVE_HUD_DISABLED_FLAG] === true;
  let copy;
  try {
    await source.update({ disabled: true, "duration.expired": false, start: null, [`flags.${MODULE_ID}.${PASSIVE_HUD_DISABLED_FLAG}`]: true },
      { [EFFECT_EXPIRY_DISABLE_OPTION]: true });
    if (!sourceSuppressed() || !valid() || source.flags?.[MODULE_ID]?.temporaryHudCopy !== previous.copyUuid
      || liveCopies().length) throw new Error("Temporary Item source changed during activation");
    [copy] = await actor.createEmbeddedDocuments("ActiveEffect", [data]);
    if (!effectIsCurrentDocument(copy) || copy.parent !== actor
      || copy.flags?.[MODULE_ID]?.temporaryItemSource?.uuid !== source.uuid
      || copy.disabled || copy.duration?.value !== amount || copy.duration?.units !== unit
      || (expiry !== undefined && copy.duration?.expiry !== expiry)) throw new Error("Temporary Item effect was not created as requested");
    if (!sourceSuppressed() || !valid() || source.flags?.[MODULE_ID]?.temporaryHudCopy !== previous.copyUuid
      || liveCopies().length !== 1) throw new Error("Temporary Item source changed during creation");
    await source.setFlag(MODULE_ID, "temporaryHudCopy", copy.uuid);
    if (!sourceSuppressed() || source.flags?.[MODULE_ID]?.temporaryHudCopy !== copy.uuid
      || !effectIsCurrentDocument(copy)) throw new Error("Temporary Item effect binding was not committed");
    await clearLegacyEffectTimerFlag(copy);
    await clearLegacyEffectTimerFlag(source);
    syncEffectTimerRegistryMembership(copy);
    return copy;
  } catch (error) {
    // A native call can reject after it has committed. Remove only the exact
    // returned copy; do not reactivate the source while another copy survives.
    try {
      if (effectIsCurrentDocument(copy) && copy.parent === actor
        && copy.flags?.[MODULE_ID]?.temporaryItemSource?.uuid === source.uuid) {
        await copy.delete({ dioCombatHudTemporaryRollback: true });
      }
    } catch (rollbackError) { console.error(`${MODULE_ID} | Failed to remove temporary Item effect after error`, source.uuid, rollbackError); }
    if (!sourceSuppressed() || liveCopies().length) throw error;
    const binding = source.flags?.[MODULE_ID]?.temporaryHudCopy;
    if (binding !== previous.copyUuid && binding !== copy?.uuid && binding !== undefined) throw error;
    const restore = { disabled: previous.disabled, start: previous.start };
    // Never replay expired=true on a reusable Item definition.
    if (previous.passiveHudDisabled === undefined) restore[`flags.${MODULE_ID}.-=${PASSIVE_HUD_DISABLED_FLAG}`] = null;
    else restore[`flags.${MODULE_ID}.${PASSIVE_HUD_DISABLED_FLAG}`] = previous.passiveHudDisabled;
    if (previous.copyUuid === undefined) restore[`flags.${MODULE_ID}.-=temporaryHudCopy`] = null;
    else restore[`flags.${MODULE_ID}.temporaryHudCopy`] = previous.copyUuid;
    try { await source.update(restore, { [EFFECT_EXPIRY_DISABLE_OPTION]: true }); }
    catch (rollbackError) { console.error(`${MODULE_ID} | Failed to restore Item effect after error`, source.uuid, rollbackError); }
    throw error;
  }
}

async function migrateItemSourceTimers() {
  if (!game.user?.isGM || !game.user?.isActiveGM) return;
  for (const source of loadedActiveEffectsForTimerRegistry()) {
    if (!game.user?.isActiveGM || !effectIsCurrentDocument(source) || source.canUserModify?.(game.user, "update") === false ||
        !isPersistentItemEffect(source) || source.start?.time == null || !effectDurationSourceConfig(source)) continue;
    try {
      const native = nativeEffectDurationInfo(source);
      if (!source.disabled && !source.isSuppressed && !source.duration?.expired
        && (!Number.isFinite(native?.remaining) || (native.remaining <= 0 && native.expiry != null))) {
        // A missing countdown or a pending expiry event is not proof of an
        // ended definition. Leave its source state untouched.
        continue;
      }
      if (!source.disabled && !source.isSuppressed && native?.remaining > 0 && !source.duration?.expired) {
        await writeNativeEffectDuration(source, native.remaining, native.unit, {
          expiry: native.expiry, validate: () => Boolean(game.user?.isGM && game.user?.isActiveGM)
        });
      } else {
        await source.update({ "duration.expired": false, start: null },
          { [EFFECT_EXPIRY_DISABLE_OPTION]: true });
      }
    } catch (error) {
      // One invalid legacy effect must not abort the remainder of ready(),
      // including the event handlers and the initial Combat HUD render.
      console.error(`${MODULE_ID} | Failed to migrate Item effect timer`, source.uuid, error);
    }
  }
}

function effectTimerAbbreviation(unit) {
  const ru = String(game.i18n?.lang ?? "").toLowerCase().startsWith("ru");
  const labels = ru
    ? { seconds: "с", rounds: "раунд", turns: "ход", minutes: "мин", hours: "ч", days: "д", months: "мес", years: "г" }
    : { seconds: "s", rounds: "round", turns: "turn", minutes: "min", hours: "h", days: "d", months: "mo", years: "y" };
  return labels[normalizedEffectTimerUnit(unit)] ?? "";
}

function effectDurationDisplayText(effect) {
  const native = nativeEffectDurationInfo(effect);
  if (!native) return "";
  if (native.label) return native.label;
  if (!Number.isFinite(native.remaining)) return "";
  const value = ["turns", "rounds", "seconds"].includes(native.unit)
    ? Math.max(0, Math.ceil(native.remaining))
    : Math.max(0, Math.ceil(native.remaining * 10) / 10);
  return `${value} ${effectTimerAbbreviation(native.unit)}`.trim();
}

async function clearLegacyEffectTimerFlag(effect) {
  if (!effect) return;
  const legacy = effect.flags?.[MODULE_ID]?.[EFFECT_TIMER_FLAG];
  if (legacy == null) return;
  try { await effect.unsetFlag(MODULE_ID, EFFECT_TIMER_FLAG); }
  catch (error) { console.warn(`${MODULE_ID} | Failed to clear legacy v34 timer flag`, error); }
}

async function writeNativeEffectDuration(effect, value, unit, { expiry = undefined, validate = null } = {}) {
  const amount = Number(value);
  const valid = () => effectIsCurrentDocument(effect) &&
    effect.canUserModify?.(game.user, "update") !== false && (!validate || validate());
  if (!valid() || isItemEnchantmentEffect(effect) || !Number.isFinite(amount) || amount <= 0) return false;
  const normalizedUnit = normalizedEffectTimerUnit(unit);
  if (isPersistentItemEffect(effect)) {
    const key = effect;
    const previous = temporaryItemEffectTasks.get(key) ?? Promise.resolve();
    const pending = previous.catch(() => {}).then(async () => {
      if (!valid()) return false;
      return Boolean(await temporaryItemEffect(effect, amount, normalizedUnit, { expiry, validate }));
    });
    temporaryItemEffectTasks.set(key, pending);
    try { return await pending; }
    finally { if (temporaryItemEffectTasks.get(key) === pending) temporaryItemEffectTasks.delete(key); }
  }
  const update = {
    "duration.value": amount,
    "duration.units": normalizedUnit,
    "duration.expired": false,
    start: nativeEffectStart(game.combat)
  };
  if (expiry !== undefined) update["duration.expiry"] = expiry;
  await effect.update(update);
  if (!effectIsCurrentDocument(effect) || effect.canUserModify?.(game.user, "update") === false) return true;
  await clearLegacyEffectTimerFlag(effect);
  if (!effectIsCurrentDocument(effect)) return true;
  refreshNativeEffectDuration(effect);
  syncEffectTimerRegistryMembership(effect);
  return true;
}

async function setEffectTimer(effect, value, unit, validate = null) {
  // v35+ delegates countdown and expiry to Foundry v14 ActiveEffectRegistry.
  // A duration created from the HUD is duration-driven only, without an
  // additional expiry event requirement.
  return writeNativeEffectDuration(effect, value, unit, { expiry: null, validate });
}

async function expireEffectFromHud(effect) {
  if (!effectIsCurrentDocument(effect) || effect.canUserModify?.(game.user, isPersistentItemEffect(effect) ? "update" : "delete") === false) return false;
  if (effectIsConcentrationLifecycle(effect)) {
    return endConcentrationFromHud(effect.parent, effect);
  }
  if (effectMustBeDeletedWhenEnded(effect)) {
    await effect.delete({ dioCombatHudLifecycleEnded: "hud-expiry" });
    return true;
  }
  // If the displayed effect document itself belongs to an Item, keep the Item's
  // effect definition and disable it. Actor-embedded effects are disposable.
  if (isPersistentItemEffect(effect)) {
    // Item-owned effects are the source definition itself in Foundry V14.
    // Expiration must never delete or erase that definition; disable it while
    // retaining the configured duration so it can be restarted later.
    await effect.update({
      disabled: true,
      "duration.expired": false,
      start: null,
      [`flags.${MODULE_ID}.${PASSIVE_HUD_DISABLED_FLAG}`]: true
    }, { [EFFECT_EXPIRY_DISABLE_OPTION]: true });
    await clearLegacyEffectTimerFlag(effect);
    return true;
  }
  await effect.delete();
  return true;
}

async function togglePassiveEffectFromHud(effect) {
  const actor = effectActor(effect);
  const wasDisabled = Boolean(effect?.disabled);
  const kind = wasDisabled && effect?.parent?.documentName === "Item" && !effectMustBeDeletedWhenEnded(effect) ? "apply" : "remove";
  const valid = () => effectIsCurrentDocument(effect) && effectActor(effect) === actor &&
    canHudEffectAction(actor, effect, kind) && Boolean(effect.disabled) === wasDisabled &&
    !effectHasAdjustableDuration(effect);
  if (!valid()) return false;
  if (effectMustBeDeletedWhenEnded(effect)) {
    await effect.delete({ dioCombatHudLifecycleEnded: "hud-toggle" });
    scheduleRender();
    return true;
  }
  if (effect.parent?.documentName === "Item") {
    const disabled = !wasDisabled;
    const update = {
      disabled,
      [`flags.${MODULE_ID}.${PASSIVE_HUD_DISABLED_FLAG}`]: disabled
    };
    // Re-enabling a passive definition does not start a temporary timer.
    if (!disabled) {
      if (!await removeTemporaryItemCopy(effect, valid) || !valid()) return false;
      update["duration.expired"] = false;
      update.start = null;
    }
    await effect.update(update);
    refreshNativeEffectDuration(effect);
    scheduleRender();
    return true;
  }

  // Actor-owned passive effects are disposable copies/documents. If Custom
  // D&D selected-status propagation is enabled, use the same one-operation
  // guard as focused status removal so deleting one Actor effect cannot be
  // mirrored onto the other currently controlled tokens.
  const bypassSelectedPropagation = customDnd5eSelectedStatusPropagationEnabled();
  const hadIgnoreFlag = Boolean(effect.getFlag?.(CUSTOM_DND5E_ID, "ignore"));
  const addedGuard = bypassSelectedPropagation && !hadIgnoreFlag;
  try {
    if (addedGuard) await effect.setFlag(CUSTOM_DND5E_ID, "ignore", true);
    if (!valid()) return false;
    await effect.delete();
    scheduleRender();
    return true;
  } finally {
    // Roll back our one-operation flag only on the surviving exact document.
    if (addedGuard && effectIsCurrentDocument(effect) && effect.isOwner &&
        effect.getFlag?.(CUSTOM_DND5E_ID, "ignore")) {
      try { await effect.unsetFlag(CUSTOM_DND5E_ID, "ignore"); }
      catch (restoreError) { console.warn(`${MODULE_ID} | Failed to restore Custom D&D passive-effect guard`, restoreError); }
    }
  }
}

const hudEffectDurationTasks = new Map();

async function adjustEffectDuration(effect, delta) {
  const actor = effectActor(effect);
  if (!effectIsCurrentDocument(effect) || !canHudEffectDurationChange(actor, effect, delta)) return false;
  // Resolve the relative change only after the previous HUD write completes.
  // Never redirect a queued click to a different document with the same id.
  const previous = hudEffectDurationTasks.get(effect) ?? Promise.resolve();
  const pending = previous.catch(() => {}).then(async () => {
    if (!effectIsCurrentDocument(effect) || effectActor(effect) !== actor ||
        !canHudEffectDurationChange(actor, effect, delta)) return false;
    const native = nativeEffectDurationInfo(effect);
    if (!native || native.expired || !Number.isFinite(native.remaining) || !Number.isFinite(delta)) return false;
    const next = native.remaining + delta;
    if (next <= 0) {
      const ended = await expireEffectFromHud(effect);
      if (ended) scheduleRender();
      return ended;
    }
    // Preserve native expiry semantics and re-anchor at the current time.
    const validate = () => effectActor(effect) === actor && canHudEffectAction(actor, effect, "duration");
    const updated = await writeNativeEffectDuration(effect, next, native.unit, { expiry: native.expiry, validate });
    if (updated) scheduleRender();
    return updated;
  });
  hudEffectDurationTasks.set(effect, pending);
  try { return await pending; }
  finally { if (hudEffectDurationTasks.get(effect) === pending) hudEffectDurationTasks.delete(effect); }
}

function actorHudDisabledItemEffects(actor) {
  if (!actor) return [];
  const unique = new Map();
  for (const item of collectionContents(actor.items)) {
    if (!item) continue;
    const candidates = item.transferredEffects == null
      ? collectionContents(item.effects).filter(effect => effect?.transfer === true)
      : collectionContents(item.transferredEffects);
    for (const effect of candidates) {
      if (!effect || !effect.disabled) continue;
      const copyUuid = effect.flags?.[MODULE_ID]?.temporaryHudCopy;
      if (copyUuid && globalThis.fromUuidSync?.(copyUuid)) continue;
      if (effect.flags?.[MODULE_ID]?.[PASSIVE_HUD_DISABLED_FLAG] !== true) continue;
      unique.set(String(effect.uuid ?? `${item.uuid}:${effect.id}`), effect);
    }
  }
  return [...unique.values()];
}

function effectDocumentFromActor(actor, effectId, effectUuid = "") {
  if (!actor || (!effectId && !effectUuid)) return null;
  const candidates = [
    ...collectionContents(actor.effects),
    ...collectionContents(actor.appliedEffects ?? actor.effects),
    ...actorHudDisabledItemEffects(actor)
  ];
  const wantedUuid = String(effectUuid ?? "");
  if (wantedUuid) return candidates.find(candidate => String(candidate?.uuid ?? "") === wantedUuid) ?? null;
  const wantedId = String(effectId ?? "");
  // Embedded ids are only unique within their own parent. Never guess.
  const matches = [...new Set(candidates.filter(candidate => String(candidate?.id ?? "") === wantedId))];
  return matches.length === 1 ? matches[0] : null;
}

function refreshVisibleEffectDurationTooltip() {
  const badge = document.querySelector(`#${TOOLTIP_LAYER_ID} [data-dio-effect-duration-id]`);
  if (!badge) return;
  const actor = uiState.actor;
  const effect = effectDocumentFromActor(actor, badge.dataset.dioEffectDurationId, badge.dataset.dioEffectDurationUuid);
  if (!effect) {
    badge.textContent = "";
    return;
  }
  badge.textContent = effectDurationDisplayText(effect);
}

async function migrateLegacyV34EffectTimer(effect) {
  if (!game.user?.isGM || !game.user?.isActiveGM || !effectIsCurrentDocument(effect)) return false;
  const legacy = effect?.flags?.[MODULE_ID]?.[EFFECT_TIMER_FLAG];
  if (!legacy || typeof legacy !== "object") return false;
  const unit = normalizedEffectTimerUnit(legacy.unit);
  const remaining = Math.max(0, Number(legacy.baseRemaining) || 0);
  if (remaining <= 0) {
    return expireEffectFromHud(effect);
  }
  return writeNativeEffectDuration(effect, remaining, unit, {
    expiry: null, validate: () => Boolean(game.user?.isGM && game.user?.isActiveGM)
  });
}

async function migrateLegacyV34EffectTimers() {
  if (!game.user?.isGM || !game.user?.isActiveGM) return;
  const seen = new Set();
  const effects = [];
  const collectActor = actor => {
    if (!actor) return;
    for (const effect of [...collectionContents(actor.effects), ...collectionContents(actor.appliedEffects)]) {
      const uuid = String(effect?.uuid ?? `${actor.uuid}.${effect?.id ?? ""}`);
      if (!effect || seen.has(uuid)) continue;
      seen.add(uuid);
      if (effect.flags?.[MODULE_ID]?.[EFFECT_TIMER_FLAG]) effects.push(effect);
    }
  };
  for (const actor of collectionContents(game.actors)) collectActor(actor);
  for (const token of collectionContents(canvas?.tokens?.placeables)) collectActor(token?.actor);
  for (const effect of effects) {
    try { await migrateLegacyV34EffectTimer(effect); }
    catch (error) { console.warn(`${MODULE_ID} | Failed to migrate a legacy v34 timed effect`, effect?.uuid, error); }
  }
}

function effectDurationIsFinite(effect) {
  const duration = refreshNativeEffectDuration(effect) ?? effect?.duration ?? {};
  return Number.isFinite(Number(duration.value)) && Number(duration.value) > 0;
}

function classifyEffectGroup(effect, effectStatuses = [], actor = null) {
  const sourceItem = effectSourceItem(effect, actor);
  if (sourceItem) {
    const itemType = String(sourceItem.type ?? "").toLowerCase();
    // Spell-produced effects belong with temporary effects. Character features
    // belong on the upper-right edge. Every other Item source is treated as
    // equipment/inventory rather than guessing individual equipment subtypes.
    if (itemType === "spell") return "temporary";
    if (["feat", "class", "subclass", "background", "race", "species"].includes(itemType)) return "feature";
    return "item";
  }

  // Effects without a resolvable Item source include conditions, manual actor
  // effects and other transient states. Keep them out of the source-specific
  // item/feature tracks.
  if ((effectStatuses?.length ?? 0) > 0) return "temporary";
  if (effect?.isTemporary === true || effectDurationIsFinite(effect)) return "temporary";
  return "temporary";
}

function activeActorEffects(actor) {
  const hudDisabledItemEffects = actorHudDisabledItemEffects(actor);
  const hudDisabledUuids = new Set(hudDisabledItemEffects.map(effect => String(effect?.uuid ?? "")).filter(Boolean));
  const merged = [
    ...collectionContents(actor?.appliedEffects),
    ...collectionContents(actor?.effects),
    ...hudDisabledItemEffects
  ];
  const unique = new Map();
  for (const effect of merged) {
    if (!effect || effect.isSuppressed || effect.isConcealed) continue;
    const uuid = String(effect.uuid ?? "");
    // Preserve the previous behavior for disabled Actor effects. The only
    // disabled Item effects deliberately kept in the HUD are ones disabled by
    // this HUD itself, so they can be right-clicked again to re-enable them.
    if (effect.disabled && !hudDisabledUuids.has(uuid)) continue;
    const parentKey = effect.parent?.uuid ?? effect.parent?.id ?? "";
    const key = effect.uuid ?? `${parentKey}:${effect.id ?? effect.name ?? unique.size}`;
    if (!unique.has(key)) unique.set(key, effect);
  }
  return Array.from(unique.values());
}

function effectEntries(actor) {
  const grouped = { temporary: [], item: [], feature: [] };
  const seenStatuses = new Set();
  for (const effect of activeActorEffects(actor)) {
    const effectStatuses = collectionContents(effect.statuses).map(String).filter(Boolean);
    const group = classifyEffectGroup(effect, effectStatuses, actor);
    for (const statusId of effectStatuses) {
      if (statusId === "exhaustion" || seenStatuses.has(statusId)) continue;
      seenStatuses.add(statusId);
      const configured = collectionContents(CONFIG.statusEffects).find(status => status.id === statusId)
        ?? CONFIG.DND5E?.conditionTypes?.[statusId];
      grouped[group].push({
        group,
        type: "status",
        id: statusId,
        effectId: effect.id,
        effectUuid: effect.uuid ?? "",
        disabled: Boolean(effect.disabled),
        name: game.i18n.localize(configured?.name ?? configured?.label ?? effect.name ?? statusId),
        visual: resolveVisualSpec(configured?.img, effect.img, effect.icon, configured?.icon)
      });
    }
    if (!effectStatuses.length) {
      grouped[group].push({
        group,
        type: "effect",
        id: effect.id,
        effectId: effect.id,
        effectUuid: effect.uuid ?? "",
        disabled: Boolean(effect.disabled),
        name: effect.name,
        visual: resolveVisualSpec(effect.img, effect.icon, "icons/svg/aura.svg")
      });
    }
  }
  return grouped;
}


function configuredStatusEffects(actor = uiState.actor) {
  const configured = CONFIG.statusEffects ?? {};
  const entries = Array.isArray(configured)
    ? configured.map((status, index) => [status?.id ?? String(index), status])
    : configured instanceof Map
      ? Array.from(configured.entries())
      : Object.entries(configured);
  const actorType = actor?.type ?? null;
  const seen = new Set();
  return entries.flatMap(([key, status], index) => {
    if (!status || typeof status !== "object") return [];
    const id = String(status.id ?? key ?? "").trim();
    if (!id || seen.has(id)) return [];
    if (status.hud === false) return [];
    if (status.hud && typeof status.hud === "object") {
      const actorTypes = status.hud.actorTypes;
      if (Array.isArray(actorTypes) && actorType && !actorTypes.includes(actorType)) return [];
    }
    seen.add(id);
    const labelKey = status.name ?? status.label ?? id;
    return [{
      ...status,
      id,
      label: game.i18n.localize(labelKey),
      visual: resolveVisualSpec(status.img, status.icon, "icons/svg/aura.svg"),
      _dioOrder: Number.isFinite(Number(status.order)) ? Number(status.order) : index,
      _dioIndex: index
    }];
  }).sort((a, b) => (a._dioOrder - b._dioOrder) || (a._dioIndex - b._dioIndex));
}

function configuredStatusEffect(statusId) {
  const wanted = String(statusId ?? "");
  if (!wanted) return null;
  const configured = CONFIG.statusEffects ?? {};
  const entries = Array.isArray(configured)
    ? configured.map((status, index) => [status?.id ?? String(index), status])
    : configured instanceof Map
      ? Array.from(configured.entries())
      : Object.entries(configured);
  for (const [key, status] of entries) {
    if (!status || typeof status !== "object") continue;
    const id = String(status.id ?? key ?? "");
    if (id === wanted) return status;
  }
  return null;
}

function actorConfiguredStatusEffect(actor, statusId) {
  if (!actor || !statusId) return null;
  const configured = configuredStatusEffect(statusId);
  const configuredId = String(configured?._id ?? "");
  if (configuredId) {
    const direct = actor.effects?.get?.(configuredId)
      ?? collectionContents(actor.effects).find(effect => String(effect?.id ?? effect?._id ?? "") === configuredId);
    if (direct) return direct;
  }
  const wanted = String(statusId);
  return [...collectionContents(actor.effects), ...collectionContents(actor.appliedEffects)]
    .find(effect => collectionContents(effect?.statuses).map(String).includes(wanted))
    ?? null;
}

function actorHasConfiguredStatus(actor, statusId) {
  const effect = actorConfiguredStatusEffect(actor, statusId);
  return Boolean(effect && !effect.disabled);
}

function statusOperationTargets(actor = uiState.actor) {
  return selectedTokenTargets(actor).filter(target => target?.actor);
}

function statusSelectionState(actor, statusId) {
  const targets = statusOperationTargets(actor);
  if (!targets.length) return { active: 0, total: 0, all: false, partial: false };
  let active = 0;
  const seenActors = new Set();
  for (const { actor: targetActor } of targets) {
    const key = targetActor.uuid ?? targetActor.id ?? targetActor;
    if (seenActors.has(key)) continue;
    seenActors.add(key);
    if (actorHasConfiguredStatus(targetActor, statusId)) active += 1;
  }
  const total = seenActors.size;
  return { active, total, all: total > 0 && active === total, partial: active > 0 && active < total };
}

function renderConfiguredStatusVisual(status) {
  const visual = status.visual ?? resolveVisualSpec(status.img, status.icon, "icons/svg/aura.svg");
  if (visual.kind === "icon") return `<i class="${escapeHTML(visual.value)}" aria-hidden="true"></i>`;
  if (isDnd5eSvgIconSource(visual.value)) {
    return `<dnd5e-icon class="dio-hud-status-option-dnd5e" src="${escapeHTML(visual.value)}" aria-hidden="true"></dnd5e-icon>`;
  }
  return `<img src="${escapeHTML(visual.value)}" alt="">`;
}

function statusMenuAnchorPoint(centered = false) {
  const fallback = centered ? { x: 220, y: 220 } : { x: HUD_CONTROL_LAYOUT.status.x, y: HUD_CONTROL_LAYOUT.status.y };
  const point = uiState.statusMenuAnchor;
  if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return fallback;
  return {
    x: Math.max(-40, Math.min(480, Number(point.x))),
    y: Math.max(-40, Math.min(480, Number(point.y)))
  };
}

function renderStatusControl(actor, multiTokens = [], options = {}) {
  const multiCount = collectionContents(multiTokens).filter(token => token?.actor).length;
  const centered = multiCount >= 3;
  const suppressTrigger = Boolean(options?.suppressTrigger);
  const statuses = configuredStatusEffects(actor);
  const anchor = statusMenuAnchorPoint(centered);
  const menuStyle = `--dio-status-menu-x:${formatSvgNumber(anchor.x)}px; --dio-status-menu-y:${formatSvgNumber(anchor.y)}px;`;
  const editorStatusId = String(uiState.statusDurationEditor?.statusId ?? "");
  const editorStatus = statuses.find(status => status.id === editorStatusId) ?? null;
  const durationEditor = editorStatus ? `
    <form class="dio-hud-status-duration" data-status-duration-form data-status-id="${escapeHTML(editorStatus.id)}">
      <div class="dio-hud-status-duration-title">
        ${renderConfiguredStatusVisual(editorStatus)}
        <strong>${escapeHTML(editorStatus.label)}</strong>
      </div>
      <div class="dio-hud-status-duration-fields">
        <input type="number" name="duration-value" min="0.01" step="any" inputmode="decimal"
          value="${escapeHTML(uiState.statusDurationValue ?? "1")}"${uiState.statusDurationEditor?.pending ? " disabled" : ""} aria-label="${escapeHTML(localize("DIOHUD.Status.Duration.Value"))}">
        <select name="duration-unit"${uiState.statusDurationEditor?.pending ? " disabled" : ""} aria-label="${escapeHTML(localize("DIOHUD.Status.Duration.Unit"))}">
          ${Object.entries(EFFECT_TIMER_UNITS).filter(([, data]) => data.selectable !== false).map(([unit, data]) => `<option value="${unit}"${uiState.statusDurationUnit === unit ? " selected" : ""}>${escapeHTML(localize(data.label))}</option>`).join("")}
        </select>
        <button class="dio-hud-status-duration-apply" type="submit"${uiState.statusDurationEditor?.pending ? " disabled" : ""} title="${escapeHTML(localize("DIOHUD.Status.Duration.Apply"))}" aria-label="${escapeHTML(localize("DIOHUD.Status.Duration.Apply"))}"><i class="fa-solid fa-check"></i></button>
        <button class="dio-hud-status-duration-cancel" type="button" data-command="close-status-duration" title="${escapeHTML(localize("DIOHUD.Close"))}" aria-label="${escapeHTML(localize("DIOHUD.Close"))}"><i class="fa-solid fa-xmark"></i></button>
      </div>
    </form>` : "";
  const menu = uiState.statusMenu ? `
    <aside class="dio-hud-popover dio-hud-status-menu" style="${menuStyle}" role="menu" aria-label="${escapeHTML(localize("DIOHUD.Status.Title"))}">
      <header>
        <strong>${escapeHTML(localize("DIOHUD.Status.Title"))}</strong>
        <button type="button" data-command="close-status-menu" aria-label="${escapeHTML(localize("DIOHUD.Close"))}"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
      </header>
      <div class="dio-hud-status-grid">
        ${statuses.map(status => {
          const state = statusSelectionState(actor, status.id);
          const stateClass = state.all ? " is-active" : state.partial ? " is-partial" : "";
          const durationClass = editorStatusId === status.id ? " is-duration-editing" : "";
          return `<button class="dio-hud-status-option${stateClass}${durationClass}" type="button" role="menuitem"
            data-status-id="${escapeHTML(status.id)}"
            data-info-kind="status"
            data-info-id="${escapeHTML(status.id)}"
            title="${escapeHTML(`${status.label} — ${localize("DIOHUD.Status.LeftApply")}; ${localize("DIOHUD.Status.RightRemove")}; ${localize("DIOHUD.Status.ShiftDuration")}`)}"
            aria-label="${escapeHTML(status.label)}">
            ${renderConfiguredStatusVisual(status)}
          </button>`;
        }).join("") || `<span class="dio-hud-status-empty">${escapeHTML(localize("DIOHUD.Status.Empty"))}</span>`}
      </div>
      ${durationEditor}
    </aside>` : "";
  const trigger = suppressTrigger ? "" : `<button class="dio-hud-status-trigger dio-hud-button-with-backdrop${centered ? " is-centered" : ""}${uiState.statusMenu ? " is-active" : ""}" type="button"
      data-command="toggle-status-menu" aria-expanded="${uiState.statusMenu}"
      data-hover-label="${escapeHTML(localize("DIOHUD.Status.Title"))}"
      aria-label="${escapeHTML(localize("DIOHUD.Status.Title"))}">
      <i class="fa-solid fa-person" aria-hidden="true"></i>
    </button>`;
  return `${trigger}
    ${menu}`;
}

function uniqueStatusTargets(actor = uiState.actor) {
  const unique = new Map();
  for (const target of statusOperationTargets(actor)) {
    if (!target?.actor) continue;
    const key = target.actor.uuid ?? target.actor.id ?? target.actor;
    if (!unique.has(key)) unique.set(key, target);
  }
  return [...unique.values()];
}

function statusTargetNeedsChange(target, statusId, active) {
  if (!target?.actor) return false;
  const isActive = actorHasConfiguredStatus(target.actor, statusId);
  return Boolean(active) ? !isActive : isActive;
}

function nativeStatusSelectionMatches(targets) {
  const controlled = collectionContents(canvas?.tokens?.controlled);
  // Compare exact placeables, not Actor ids, and do not collapse native
  // duplicates: two linked tokens must not toggle the same Actor twice.
  return Boolean(targets.length && controlled.length === targets.length &&
    targets.every(target => target.token && controlled.includes(target.token) && hudTargetCanExecute(target)));
}

function standardStatusAnchorTarget(targets, statusId, active) {
  return targets.find(target => statusTargetNeedsChange(target, statusId, active)) ?? null;
}

async function waitForStandardStatusOutcome(targets, statusId, active, timeout = 1800) {
  const deadline = Date.now() + Math.max(0, Number(timeout) || 0);
  const reached = () => targets.every(target =>
    hudTargetCanExecute(target) && !statusTargetNeedsChange(target, statusId, active));
  if (reached()) return true;
  while (Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, 25));
    if (reached()) return true;
  }
  return reached();
}

function focusedStatusTarget(actor = uiState.actor) {
  if (uiState.autoHudCombatContext) return uiState.autoHudCombatContext;
  if (uiState.manualActorId) {
    const manualActor = game.actors?.get?.(uiState.manualActorId);
    // A Group Actor is a group context, never a single status target. Its members
    // are resolved below through activeHudGroupEntries().
    if (manualActor && !isDnd5eGroupActor(manualActor) && (!actor || sameHudActor(manualActor, actor))) {
      return { token: actorSceneToken(manualActor), actor: manualActor };
    }
  }
  const entries = activeHudGroupEntries();
  if (entries.length <= 1) return null;
  const focused = activeMultiFocusToken(entries);
  if (!focused?.actor) return null;
  if (actor && !sameHudActor(focused.actor, actor)) return null;
  return { token: hudGroupEntryToken(focused), actor: focused.actor };
}

function customDnd5eSelectedStatusPropagationEnabled() {
  if (!game.modules?.get?.(CUSTOM_DND5E_ID)?.active) return false;
  try {
    return Boolean(game.settings.get(CUSTOM_DND5E_ID, CUSTOM_DND5E_SELECTED_STATUS_SETTING));
  } catch (_error) {
    return false;
  }
}

async function createFocusedConfiguredStatus(actor, statusId, target = { actor }) {
  const ActiveEffect = getDocumentClass("ActiveEffect");
  if (!ActiveEffect?.fromStatusEffect || typeof ActiveEffect.create !== "function") {
    throw new Error("Foundry ActiveEffect status API is unavailable.");
  }

  const effect = await ActiveEffect.fromStatusEffect(String(statusId));
  if (!resourceActorCanWrite(actor) || !hudTargetCanExecute(target) || target.actor !== actor ||
      !hudEffectPermission("apply") || !effect || actorConfiguredStatusEffect(actor, statusId)) return false;
  const bypassSelectedPropagation = customDnd5eSelectedStatusPropagationEnabled();
  const hadIgnoreFlag = Boolean(effect.getFlag?.(CUSTOM_DND5E_ID, "ignore"));
  if (bypassSelectedPropagation) {
    // Custom D&D 5e deliberately skips its selected-token propagation hook for
    // effects carrying this flag. Put it on the source before creation so its
    // createActiveEffect hook sees the bypass immediately.
    effect.updateSource({ [`flags.${CUSTOM_DND5E_ID}.ignore`]: true });
  }

  const created = await ActiveEffect.create(effect, {
    parent: actor,
    keepId: true,
    animate: false
  });

  // The flag is only a one-operation compatibility guard. Remove it afterwards
  // so a later status operation in normal full-multi mode retains Custom D&D's
  // configured selected-token behavior.
  if (bypassSelectedPropagation && created && !hadIgnoreFlag &&
      effectIsCurrentDocument(created) && created.parent === actor && created.isOwner) {
    try { await created.unsetFlag(CUSTOM_DND5E_ID, "ignore"); }
    catch (error) { console.warn(`${MODULE_ID} | Failed to clear temporary Custom D&D status guard`, error); }
  }
  return created;
}

async function deleteFocusedConfiguredStatus(actor, statusId, target = { actor }) {
  const effect = actorConfiguredStatusEffect(actor, statusId);
  // Only the captured Actor-owned effect may be deleted by embedded id.
  const valid = () => effect?.isOwner && !effect.isConcealed &&
    collectionContents(actor.effects).includes(effect) &&
    actorConfiguredStatusEffect(actor, statusId) === effect &&
    resourceActorCanWrite(actor) && target.actor === actor && hudTargetCanExecute(target) &&
    hudEffectPermission("remove");
  if (!valid()) return false;
  const bypassSelectedPropagation = customDnd5eSelectedStatusPropagationEnabled();
  const hadIgnoreFlag = Boolean(effect.getFlag?.(CUSTOM_DND5E_ID, "ignore"));
  const addedGuard = bypassSelectedPropagation && !hadIgnoreFlag;
  try {
    if (addedGuard) await effect.setFlag(CUSTOM_DND5E_ID, "ignore", true);
    if (!valid()) return false;
    await actor.deleteEmbeddedDocuments("ActiveEffect", [effect.id], { animate: false });
    return true;
  } finally {
    if (addedGuard && effectIsCurrentDocument(effect) && effect.isOwner &&
        effect.getFlag?.(CUSTOM_DND5E_ID, "ignore")) {
      try { await effect.unsetFlag(CUSTOM_DND5E_ID, "ignore"); }
      catch (restoreError) { console.warn(`${MODULE_ID} | Failed to restore Custom D&D status guard`, restoreError); }
    }
  }
}

async function runManualActorGroupStatusAction(actor, statusId, active, targets = uniqueStatusTargets(actor)) {
  return runTargetSequence(targets, async target => {
    const targetActor = target.actor;
    if (!hudTargetCanExecute(target) || !hudEffectPermission(active ? "apply" : "remove")) return false;
    const currentlyActive = actorHasConfiguredStatus(targetActor, statusId);
    const shouldBeActive = Boolean(active);
    if (currentlyActive === shouldBeActive) return false;
    if (shouldBeActive) {
      const existing = actorConfiguredStatusEffect(targetActor, statusId);
      if (existing?.disabled) {
        if (!existing.isOwner || existing.isConcealed) return false;
        await existing.update({ disabled: false });
        return true;
      }
      return Boolean(await createFocusedConfiguredStatus(targetActor, statusId, target));
    }
    return await deleteFocusedConfiguredStatus(targetActor, statusId, target);
  }, "Manual actor-group status action failed");
}

async function runFocusedActorStatusAction(actor, statusId, active, targets = uniqueStatusTargets(actor)) {
  return runManualActorGroupStatusAction(actor, statusId, active, targets);
}

async function runConfiguredStatusAction(actor, statusId, active, targets = uniqueStatusTargets(actor)) {
  if (!targets.length || !hudEffectPermission(active ? "apply" : "remove")) return false;
  if (focusedStatusTarget(actor)) return runFocusedActorStatusAction(actor, statusId, active, targets);
  if (manualActorGroupActive() || groupTokenModeActive()) return runManualActorGroupStatusAction(actor, statusId, active, targets);
  // The Core status action is a toggle on current Canvas selection. Keep the
  // normal native path only for the identical selection and a uniform change.
  if (!nativeStatusSelectionMatches(targets) ||
      !targets.every(target => statusTargetNeedsChange(target, statusId, active))) {
    return runManualActorGroupStatusAction(actor, statusId, active, targets);
  }
  return runStandardTokenHudStatusAction(actor, statusId, active, targets);
}

async function runStandardTokenHudStatusAction(actor, statusId, active, targets = uniqueStatusTargets(actor)) {
  const anchor = standardStatusAnchorTarget(targets, statusId, active);
  if (!anchor?.token) return false;

  const hud = canvas?.hud?.token;
  if (!hud || typeof hud.bind !== "function") {
    throw new Error("Foundry TokenHUD is unavailable.");
  }

  const priorObject = hud.object ?? null;
  const priorRendered = Boolean(hud.rendered);
  const priorPalette = hud.activePalette ?? null;
  const shield = document.createElement("style");
  const hudId = String(hud.id ?? "token-hud");
  shield.dataset.dioHudStatusProxy = "true";
  shield.textContent = `#${CSS.escape(hudId)} { visibility: hidden !important; pointer-events: none !important; }`;
  document.head.appendChild(shield);

  try {
    // Bind the real core TokenHUD and interact with its actual rendered status
    // button. This intentionally goes through ApplicationV2's normal DOM action
    // listener rather than calling Actor/ActiveEffect APIs or an internal action
    // handler from dio-combat-hud.
    await hud.bind(anchor.token);
    if (!hudEffectPermission(active ? "apply" : "remove")) return false;
    if (hud.object !== anchor.token || !nativeStatusSelectionMatches(targets) ||
        !targets.every(target => statusTargetNeedsChange(target, statusId, active))) {
      return await runManualActorGroupStatusAction(actor, statusId, active, targets);
    }
    const root = hud.element;
    const selector = `[data-action="effect"][data-status-id="${CSS.escape(String(statusId))}"]`;
    const button = root?.querySelector?.(selector);
    if (!button) throw new Error(`Foundry TokenHUD has no status button for "${statusId}".`);

    const buttonIsActive = button.classList.contains("active");
    if (Boolean(active) === buttonIsActive) return false;

    const event = new PointerEvent("click", {
      bubbles: true,
      cancelable: true,
      composed: true,
      button: 0,
      buttons: 1,
      view: window
    });
    const accepted = button.dispatchEvent(event);
    if (!accepted && event.defaultPrevented) {
      // A normal ApplicationV2 action listener may prevent the browser default;
      // that is not an operation failure. The resulting Actor state below is
      // the source of truth.
    }
    return await waitForStandardStatusOutcome(targets, statusId, active);
  } finally {
    try {
      if (hud.object === anchor.token && priorRendered && priorObject) {
        await hud.bind(priorObject);
        if (priorPalette && hud.activePalette !== priorPalette && typeof hud.togglePalette === "function") {
          hud.togglePalette(priorPalette, true);
        }
      } else if (hud.object === anchor.token && hud.rendered && typeof hud.close === "function") {
        await hud.close();
      }
    } catch (restoreError) {
      console.warn(`${MODULE_ID} | Failed to restore the standard TokenHUD after status proxy action`, restoreError);
    }
    shield.remove();
  }
}

function hudEffectPermission(kind) {
  const key = { apply: "allowPlayerEffectApply", remove: "allowPlayerEffectRemove", duration: "allowPlayerEffectDuration" }[kind];
  return Boolean(key && (game.user?.isGM || moduleSetting(key, true) !== false));
}

function canHudEffectAction(actor, effect, kind) {
  if (!hudEffectPermission(kind) || !resourceActorCanWrite(actor) || !effect?.isOwner ||
      effect.isConcealed || effectDocumentFromActor(actor, effect.id, effect.uuid) !== effect) return false;
  return true;
}

function canHudEffectDurationChange(actor, effect, delta) {
  if (!canHudEffectAction(actor, effect, "duration")) return false;
  const native = nativeEffectDurationInfo(effect);
  if (!native || native.expired || !Number.isFinite(native.remaining) || !Number.isFinite(delta)) return false;
  return native.remaining + delta > 0 || canHudEffectAction(actor, effect, "remove");
}

async function setSelectedStatus(actor, statusId, active) {
  if (!statusId || !hudEffectPermission(active ? "apply" : "remove")) return;
  await runConfiguredStatusAction(actor, String(statusId), Boolean(active));
  scheduleRender();
}

async function setSelectedStatusWithDuration(actor, statusId, value, unit) {
  if (!actor || !statusId || !hudEffectPermission("apply") || !hudEffectPermission("duration")) return false;
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) throw new Error("Duration must be greater than zero.");
  const normalizedUnit = normalizedEffectTimerUnit(unit);
  const targets = uniqueStatusTargets(actor);
  await runConfiguredStatusAction(actor, String(statusId), true, targets);
  // Capture the resulting effects before any per-Actor timer write awaits.
  // Never apply a later timer to a replacement effect with the same status/id.
  const effects = targets.map(target => ({ target, effect: actorConfiguredStatusEffect(target.actor, statusId) }));
  for (const { target, effect } of effects) {
    if (!hudTargetCanExecute(target) || !hudEffectPermission("duration") ||
        !effect?.isOwner || effect.disabled || effect.isConcealed ||
        actorConfiguredStatusEffect(target.actor, statusId) !== effect || !effectIsCurrentDocument(effect)) continue;
    const validate = () => hudTargetCanExecute(target) && hudEffectPermission("duration") &&
      effect.isOwner && !effect.isConcealed && effectActor(effect) === target.actor;
    await setEffectTimer(effect, amount, normalizedUnit, validate);
  }
  scheduleRender();
  return true;
}

const EDGE_SEGMENT_CENTER = Object.freeze({ x: 220, y: 220 });
const EDGE_SEGMENT_OUTER_DEPTH = 0;
const EDGE_SEGMENT_OUTER_FADE_START = 3;
const EDGE_SEGMENT_INNER_FADE_TAIL = 22;
const EDGE_SEGMENT_HEX_EDGES = Object.freeze({
  topLeft: Object.freeze([{ x: 54, y: 115 }, { x: 220, y: 18 }]),
  topRight: Object.freeze([{ x: 220, y: 18 }, { x: 386, y: 115 }]),
  left: Object.freeze([{ x: 54, y: 115 }, { x: 54, y: 325 }]),
  right: Object.freeze([{ x: 386, y: 115 }, { x: 386, y: 325 }])
});

function formatSvgNumber(value, digits = 2) {
  const number = Number(value);
  if (!Number.isFinite(number)) return "0";
  return String(Math.round(number * (10 ** digits)) / (10 ** digits));
}

function pointBetween(a, b, t = 0.5) {
  return {
    x: Number(a?.x ?? 0) + ((Number(b?.x ?? 0) - Number(a?.x ?? 0)) * t),
    y: Number(a?.y ?? 0) + ((Number(b?.y ?? 0) - Number(a?.y ?? 0)) * t)
  };
}

function vectorLength(vector) {
  return Math.hypot(Number(vector?.x ?? 0), Number(vector?.y ?? 0));
}

function normalizeVector(vector, fallback = { x: 0, y: -1 }) {
  const length = vectorLength(vector);
  if (length <= 1e-9) return { x: Number(fallback.x) || 0, y: Number(fallback.y) || -1 };
  return { x: Number(vector.x) / length, y: Number(vector.y) / length };
}

function projectDistance(point, origin, normal) {
  return ((Number(point?.x ?? 0) - Number(origin?.x ?? 0)) * Number(normal?.x ?? 0))
    + ((Number(point?.y ?? 0) - Number(origin?.y ?? 0)) * Number(normal?.y ?? 0));
}

function clampUnit(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.max(0, Math.min(1, number));
}

function edgeSegmentBasis(kind = "topRight") {
  const edge = EDGE_SEGMENT_HEX_EDGES[kind] ?? EDGE_SEGMENT_HEX_EDGES.topRight;
  const [a, b] = edge;
  const mid = pointBetween(a, b, 0.5);
  const edgeVector = { x: b.x - a.x, y: b.y - a.y };
  const edgeLength = Math.max(1, vectorLength(edgeVector));
  const tangent = normalizeVector(edgeVector, { x: 1, y: 0 });
  const normalA = { x: -tangent.y, y: tangent.x };
  const normalB = { x: tangent.y, y: -tangent.x };
  const towardCenter = { x: EDGE_SEGMENT_CENTER.x - mid.x, y: EDGE_SEGMENT_CENTER.y - mid.y };
  const dotA = (normalA.x * towardCenter.x) + (normalA.y * towardCenter.y);
  const normal = dotA >= 0 ? normalA : normalB;
  const centerDepth = projectDistance(EDGE_SEGMENT_CENTER, mid, normal);
  return {
    kind,
    edgeStart: a,
    edgeEnd: b,
    edgeLength,
    halfLength: edgeLength / 2,
    mid,
    tangent,
    normal,
    centerDepth
  };
}

function edgeSegmentPoint(basis, along, depth) {
  return {
    x: basis.mid.x + (basis.tangent.x * along) + (basis.normal.x * depth),
    y: basis.mid.y + (basis.tangent.y * along) + (basis.normal.y * depth)
  };
}

function edgeSegmentHalfWidthAtDepth(basis, depth) {
  // The status-zone sides are rays from the two real hex corners to the HUD
  // centre. Any cross-section therefore narrows linearly from the complete
  // corner-to-corner edge to zero at the centre.
  const denominator = Math.max(1, basis.centerDepth - EDGE_SEGMENT_OUTER_DEPTH);
  const ratio = clampUnit((basis.centerDepth - depth) / denominator);
  return basis.halfLength * ratio;
}

function edgeSegmentGeometry(kind, innerEndDepth) {
  const basis = edgeSegmentBasis(kind);
  const safeEnd = Math.min(basis.centerDepth - 8, Math.max(0, Number(innerEndDepth) || 0));
  const innerHalf = edgeSegmentHalfWidthAtDepth(basis, safeEnd);
  // Depth zero is the actual hex edge, so these two points are exactly its
  // corner endpoints. The truncated inner edge lies on the two corner→centre
  // rays defined by edgeSegmentHalfWidthAtDepth().
  const outerA = { ...basis.edgeStart };
  const outerB = { ...basis.edgeEnd };
  const innerA = edgeSegmentPoint(basis, -innerHalf, safeEnd);
  const innerB = edgeSegmentPoint(basis, innerHalf, safeEnd);
  const outerMid = edgeSegmentPoint(basis, 0, EDGE_SEGMENT_OUTER_DEPTH);
  const innerMid = edgeSegmentPoint(basis, 0, safeEnd);
  return {
    kind,
    basis,
    innerEndDepth: safeEnd,
    outerA,
    outerB,
    innerA,
    innerB,
    outerMid,
    innerMid,
    polygonPoints: `${formatSvgNumber(outerA.x)},${formatSvgNumber(outerA.y)} ${formatSvgNumber(outerB.x)},${formatSvgNumber(outerB.y)} ${formatSvgNumber(innerB.x)},${formatSvgNumber(innerB.y)} ${formatSvgNumber(innerA.x)},${formatSvgNumber(innerA.y)}`,
    contourPath: `M ${formatSvgNumber(innerA.x)} ${formatSvgNumber(innerA.y)} L ${formatSvgNumber(innerB.x)} ${formatSvgNumber(innerB.y)}`
  };
}

function edgeSegmentDepthFraction(depth, geometry) {
  const span = Math.max(1, geometry.innerEndDepth - EDGE_SEGMENT_OUTER_DEPTH);
  return clampUnit((Number(depth) - EDGE_SEGMENT_OUTER_DEPTH) / span);
}

function effectBackplateSpec(group, entryCount, settings = WORLD_LAYOUT_DEFAULTS) {
  const segmentKind = group === "temporary" ? "left" : group === "item" ? "right" : "topRight";
  const basis = edgeSegmentBasis(segmentKind);
  const pyramid = effectPyramidOptions(settings, group);
  const rows = effectPyramidRows(entryCount, pyramid.firstRowCapacity);
  const deepestRow = rows.length ? (rows.length - 1) : 0;
  const deepestPoint = {
    x: pyramid.centerX + (pyramid.inwardX * pyramid.rowStep * deepestRow),
    y: pyramid.centerY + (pyramid.inwardY * pyramid.rowStep * deepestRow)
  };
  const occupiedDepth = entryCount > 0
    ? projectDistance(deepestPoint, basis.mid, basis.normal)
    : 0;
  const innerFadeStartDepth = Math.max(0, occupiedDepth);
  const innerEndDepth = innerFadeStartDepth + Math.max(EDGE_SEGMENT_INNER_FADE_TAIL, pyramid.iconSize);
  const geometry = edgeSegmentGeometry(segmentKind, innerEndDepth);
  return {
    kind: segmentKind,
    geometry,
    outer: edgeSegmentDepthFraction(EDGE_SEGMENT_OUTER_FADE_START, geometry),
    inner: edgeSegmentDepthFraction(innerFadeStartDepth, geometry)
  };
}

function renderEdgeSegments(actor, movement, effectGroups, settings = WORLD_LAYOUT_DEFAULTS) {
  const actorId = escapeHTML(String(actor?.id ?? "actor"));
  const groups = [
    { key: "feature", count: effectGroups?.feature?.length ?? 0 },
    { key: "temporary", count: effectGroups?.temporary?.length ?? 0 },
    { key: "item", count: effectGroups?.item?.length ?? 0 }
  ].filter(group => group.count > 0);
  if (!groups.length) return "";
  const specs = groups.map(group => effectBackplateSpec(group.key, group.count, settings));
  const defs = [];
  const shapes = [];
  for (const spec of specs) {
    const slug = `${spec.kind}-${actorId}`;
    const gradientId = `dio-hud-edge-segment-gradient-${slug}`;
    const maskId = `dio-hud-edge-segment-mask-${slug}`;
    const filterId = `dio-hud-edge-segment-soft-filter-${slug}`;
    const outerOffset = `${formatSvgNumber(spec.outer * 100)}%`;
    const innerOffset = `${formatSvgNumber(spec.inner * 100)}%`;
    defs.push(`<linearGradient id="${gradientId}" gradientUnits="userSpaceOnUse" x1="${formatSvgNumber(spec.geometry.outerMid.x)}" y1="${formatSvgNumber(spec.geometry.outerMid.y)}" x2="${formatSvgNumber(spec.geometry.innerMid.x)}" y2="${formatSvgNumber(spec.geometry.innerMid.y)}"><stop offset="0%" stop-color="white" stop-opacity="0"/><stop offset="${outerOffset}" stop-color="white" stop-opacity="1"/><stop offset="${innerOffset}" stop-color="white" stop-opacity="1"/><stop offset="100%" stop-color="white" stop-opacity="0"/></linearGradient>`);
    defs.push(`<filter id="${filterId}" x="-25%" y="-25%" width="150%" height="150%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="8.5"/></filter>`);
    defs.push(`<mask id="${maskId}" maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse" x="-80" y="-80" width="600" height="600" style="mask-type:alpha"><polygon points="${spec.geometry.polygonPoints}" fill="url(#${gradientId})" filter="url(#${filterId})"/></mask>`);
    shapes.push(`<polygon class="dio-hud-edge-segment is-${spec.kind}" points="${spec.geometry.polygonPoints}" mask="url(#${maskId})"></polygon>`);
  }
  return `<svg class="dio-hud-edge-segments" viewBox="0 0 440 440" aria-hidden="true" focusable="false"><defs>${defs.join("")}</defs>${shapes.join("")}</svg>`;
}

function effectAnchorSpec(anchor = "feature", iconSize = WORLD_LAYOUT_DEFAULTS.effectSize, gap = 0) {
  const safeSize = Math.max(8, Number(iconSize) || WORLD_LAYOUT_DEFAULTS.effectSize);
  const safeGap = Math.max(0, Number(gap) || 0);
  const rowStep = safeSize + Math.max(safeGap, 4);
  const specs = {
    // Exactly the successful upper-right diagonal from 0.2.115.
    feature: {
      edgeStart: { x: 220, y: 18 },
      edgeEnd: { x: 386, y: 115 },
      inwardSign: 1,
      firstRowCapacity: 5
    },
    // The first column sits on the left vertical edge. Overflow columns step
    // rightward, into the portrait hex.
    temporary: {
      edgeStart: { x: 54, y: 145 },
      edgeEnd: { x: 54, y: 301 },
      inwardSign: -1,
      firstRowCapacity: 5
    },
    // The first column sits on the right vertical edge. Overflow columns step
    // leftward, into the portrait hex.
    item: {
      edgeStart: { x: 386, y: 145 },
      edgeEnd: { x: 386, y: 301 },
      inwardSign: 1,
      firstRowCapacity: 5
    }
  };
  const chosen = specs[String(anchor)] ?? specs.feature;
  const dx = chosen.edgeEnd.x - chosen.edgeStart.x;
  const dy = chosen.edgeEnd.y - chosen.edgeStart.y;
  const edgeLength = Math.max(1, Math.hypot(dx, dy));
  const ux = dx / edgeLength;
  const uy = dy / edgeLength;
  const inwardX = (-uy) * chosen.inwardSign;
  const inwardY = ux * chosen.inwardSign;
  const centerSpacing = safeSize + safeGap;
  // Align the outer edge of the first row/column slightly inside the hex edge
  // instead of centering icon circles directly on the edge line.
  const edgeInset = (safeSize / 2) + 3;
  return {
    centerX: ((chosen.edgeStart.x + chosen.edgeEnd.x) / 2) + (inwardX * edgeInset),
    centerY: ((chosen.edgeStart.y + chosen.edgeEnd.y) / 2) + (inwardY * edgeInset),
    ux,
    uy,
    inwardX,
    inwardY,
    rowStep,
    centerSpacing,
    firstRowCapacity: chosen.firstRowCapacity,
    edgeInset
  };
}

function effectPyramidOptions(settings = {}, anchor = "feature") {
  const iconSize = Math.max(8, Number(settings.effectSize) || WORLD_LAYOUT_DEFAULTS.effectSize);
  const gap = Math.max(0, Number(settings.effectGap) || 0);
  return {
    iconSize,
    gap,
    anchor,
    ...effectAnchorSpec(anchor, iconSize, gap)
  };
}

function effectPyramidRows(total, firstRowCapacity = 5) {
  let remaining = Math.max(0, Number(total) || 0);
  let capacity = Math.max(1, Number(firstRowCapacity) || 1);
  const rows = [];
  while (remaining > 0) {
    const count = Math.min(capacity, remaining);
    rows.push(count);
    remaining -= count;
    capacity = Math.max(1, capacity - 1);
  }
  return rows;
}

function effectPyramidPosition(index, total, options = {}) {
  const current = Math.max(0, Number(index) || 0);
  const rows = effectPyramidRows(total, options.firstRowCapacity);
  let offset = 0;
  let row = 0;
  for (; row < rows.length; row += 1) {
    if (current < offset + rows[row]) break;
    offset += rows[row];
  }
  const rowCount = rows[row] ?? 1;
  const rowIndex = Math.max(0, current - offset);
  const numeric = (value, fallback) => {
    const number = Number(value);
    return Number.isFinite(number) ? number : fallback;
  };
  const spacing = Math.max(1, numeric(options.centerSpacing, 20));
  const along = (rowIndex - ((rowCount - 1) / 2)) * spacing;
  const inward = row * numeric(options.rowStep, spacing);
  const centerX = numeric(options.centerX, 303);
  const centerY = numeric(options.centerY, 66.5);
  const ux = numeric(options.ux, 0.8634013687);
  const uy = numeric(options.uy, 0.5045176672);
  const inwardX = numeric(options.inwardX, -0.5045176672);
  const inwardY = numeric(options.inwardY, 0.8634013687);
  return {
    x: centerX + (ux * along) + (inwardX * inward),
    y: centerY + (uy * along) + (inwardY * inward),
    row,
    rowIndex,
    rowCount
  };
}

function effectTrackPosition(index, total, options = {}) {
  return effectPyramidPosition(index, total, options);
}


function renderEffectVisual(entry) {
  const visual = entry.visual ?? resolveVisualSpec(entry.img, entry.icon, "icons/svg/aura.svg");
  if (visual.kind === "icon") return `<i class="${escapeHTML(visual.value)}" aria-hidden="true"></i>`;
  if (entry.type === "status" && isDnd5eSvgIconSource(visual.value)) {
    return `<dnd5e-icon class="dio-hud-dnd5e-status-icon" src="${escapeHTML(visual.value)}" aria-hidden="true"></dnd5e-icon>`;
  }
  return `<img src="${escapeHTML(visual.value)}" alt="">`;
}

function renderEffectGroup(entries, settings = WORLD_LAYOUT_DEFAULTS, group = "feature") {
  const pyramid = effectPyramidOptions(settings, group);
  // Only the two side icon groups are nudged upward. Keep this as a visual
  // render offset rather than changing effectPyramidOptions(), because the
  // same pyramid geometry also drives the status-zone backplates. The requested
  // offset is half of an icon radius: diameter / 4.
  const sideIconYOffset = ["temporary", "item"].includes(String(group)) ? -(pyramid.iconSize / 2) : 0;
  return entries.map((entry, index) => {
    const position = effectTrackPosition(index, entries.length, pyramid);
    const renderedY = position.y + sideIconYOffset;
    return `<button class="dio-hud-effect-icon is-${entry.type} is-group-${effectGroupKey(entry)}${entry.disabled ? " is-disabled" : ""}" type="button"
      style="left:${position.x}px;top:${renderedY}px;--dio-effect-size:${pyramid.iconSize}px"
      data-effect-group="${escapeHTML(effectGroupKey(entry))}"
      data-effect-index="${index}"
      data-info-kind="${entry.type}" data-info-id="${escapeHTML(entry.id)}"
      data-effect-id="${escapeHTML(entry.effectId ?? entry.id)}" data-effect-uuid="${escapeHTML(entry.effectUuid ?? "")}" aria-label="${escapeHTML(entry.name)}">
      ${renderEffectVisual(entry)}<span>${escapeHTML(entry.name)}</span>
    </button>`;
  }).join("");
}

function renderEffects(effectGroups, settings = WORLD_LAYOUT_DEFAULTS) {
  const looksGrouped = effectGroups && typeof effectGroups === "object"
    && ["temporary", "item", "feature"].some(key => key in effectGroups)
    && ["temporary", "item", "feature"].every(key => Array.isArray(effectGroups[key] ?? []));
  const groups = looksGrouped ? effectGroups : effectEntries(effectGroups);
  return ["temporary", "item", "feature"].map(group => {
    const entries = groups[group] ?? [];
    return `<div class="dio-hud-effect-track is-${group}" data-positioned="true" data-effect-group="${group}" data-effect-size="${settings.effectSize}" data-effect-gap="${settings.effectGap}">${renderEffectGroup(entries, settings, group)}</div>`;
  }).join("");
}


// The cell invokes Item.use, not the preview Activity. A count is safe only
// when every possible Activity has the same known number of remaining uses.
// Read native consumption targets; never evaluate formulas or spend resources here.
function activityChargeCount(item, activity) {
  const targets = collectionContents(activity?.consumption?.targets ?? activity?.system?.consumption?.targets);
  if (targets.length !== 1) return null;
  const target = targets[0];
  const cost = Number(target?.value);
  if (!Number.isSafeInteger(cost) || cost <= 0 || target.scaling?.mode) return null;
  if (target.combatOnly && !item?.actor?.inCombat) return null;
  let source;
  if (target.type === "activityUses") source = activity;
  else if (target.type === "itemUses") {
    source = target.target ? actorItemById(item?.actor, target.target) : item;
    // Auto-destroying stacks have native quantity/reset semantics, not one pool.
    if (source?.system?.uses?.autoDestroy) return null;
  } else return null;
  if (!source) return null;
  const { max, value } = limitedUses(source);
  if (!Number.isFinite(max) || max <= 0 || !Number.isFinite(value)) return null;
  return Math.floor(Math.max(0, Math.min(max, value)) / cost);
}

function entryChargeCount(entry) {
  const activities = getActivities(entry?.item);
  if (!activities.length) return null;
  const counts = activities.map(activity => activityChargeCount(entry.item, activity));
  const count = counts[0];
  return count !== null && counts.every(value => value === count) ? count : null;
}

function renderImageButton({ entry, type, index, resources = [], className = "", slotType = null, dragType = null }) {
  if (!entry) return "";
  const resolvedSlotType = slotType ?? type;
  const resolvedDragType = dragType ?? resolvedSlotType;
  const resourceKey = linkedResourceKey(entry, resources);
  const draggable = type !== "spell";
  const forcedKind = type === "items" ? "" : (entry.kind ?? "special");
  // Each panel cell represents an Item; the preview Activity is not a selection.
  const executionKey = entry.itemId ?? entry.key;
  const uses = type === "items" ? itemUses(entry.item) : null;
  const inventoryQuantity = type === "items" ? itemInventoryQuantity(entry.item) : null;
  const usesBadge = uses?.max > 0 && inventoryQuantity !== null
    ? `<b class="dio-hud-item-uses" aria-label="${escapeHTML(String(inventoryQuantity))}">${escapeHTML(inventoryQuantity)}</b>`
    : "";
  const chargeCount = type === "items" ? null : entryChargeCount(entry);
  const chargeBadge = chargeCount === null ? "" : `<b class="dio-hud-action-uses">${escapeHTML(chargeCount)}</b>`;
  const exhausted = chargeCount === 0 ? " is-exhausted" : "";
  return `
    <button class="dio-hud-slot dio-hud-kind-${escapeHTML(entry.kind ?? "special")} ${escapeHTML(className)}${exhausted}" type="button"
      draggable="${draggable}" data-command="execute" data-key="${escapeHTML(executionKey)}"
      data-slot-type="${escapeHTML(resolvedSlotType)}" data-slot-index="${index}"
      data-action-kind="${escapeHTML(forcedKind)}"
      data-preview-key="${escapeHTML(itemKey(entry.itemId, entry.activityId))}"
      data-preview-action-kind="${escapeHTML(forcedKind)}"
      ${draggable ? `data-drag-type="${escapeHTML(resolvedDragType)}" data-index="${index}"` : ""}
      data-linked-resource="${escapeHTML(resourceKey)}" aria-label="${escapeHTML(chargeCount === null ? entry.name : `${entry.name} (${chargeCount})`)}">
      <img src="${escapeHTML(entry.img)}" alt="">
      <span>${escapeHTML(entry.name)}</span>
      ${usesBadge}${chargeBadge}
    </button>`;
}

function renderEmptySlot(type, index) {
  return `<span class="dio-hud-slot dio-hud-slot-empty" data-slot-type="${escapeHTML(type)}" data-slot-index="${index}" aria-hidden="true"></span>`;
}

function emptySlots(count, type = "", startIndex = 0) {
  return Array.from({ length: Math.max(0, count) }, (_, offset) => renderEmptySlot(type, startIndex + offset)).join("");
}

function centeredGapGeometry(start, end, outwardOffset = 0) {
  const dx = Number(end.x) - Number(start.x);
  const dy = Number(end.y) - Number(start.y);
  const distance = Math.hypot(dx, dy);
  if (!Number.isFinite(distance) || distance <= 0) return null;
  const ux = dx / distance;
  const uy = dy / distance;
  const startRadius = Math.max(0, Number(start.r) || 0);
  const endRadius = Math.max(0, Number(end.r) || 0);
  const gapStartX = Number(start.x) + ux * startRadius;
  const gapStartY = Number(start.y) + uy * startRadius;
  const gapEndX = Number(end.x) - ux * endRadius;
  const gapEndY = Number(end.y) - uy * endRadius;
  const normalX = uy;
  const normalY = -ux;
  return {
    x: (gapStartX + gapEndX) / 2 + normalX * outwardOffset,
    y: (gapStartY + gapEndY) / 2 + normalY * outwardOffset,
    angle: Math.atan2(dy, dx) * 180 / Math.PI,
    gap: Math.max(0, distance - startRadius - endRadius)
  };
}

function svgCircleGeometry(circle) {
  if (!circle) return null;
  const x = Number(circle.getAttribute("cx"));
  const y = Number(circle.getAttribute("cy"));
  const r = Number(circle.getAttribute("r"));
  return [x, y, r].every(Number.isFinite) ? { x, y, r } : null;
}

function syncMovementGeometry(root = document.getElementById(ROOT_ID)) {
  const panel = root?.querySelector?.(".dio-hud-portrait-panel");
  const movement = panel?.querySelector?.(".dio-hud-movement");
  const start = svgCircleGeometry(panel?.querySelector?.(".dio-hud-movement-start-ring"));
  const end = svgCircleGeometry(panel?.querySelector?.(".dio-hud-movement-end-ring"));
  if (!movement || !start || !end) return;
  const geometry = centeredGapGeometry(start, end, 10);
  if (!geometry) return;
  movement.style.left = `${geometry.x}px`;
  movement.style.top = `${geometry.y}px`;
  movement.style.setProperty("--dio-movement-angle", `${geometry.angle}deg`);
  movement.style.setProperty("--dio-movement-angle-inverse", `${-geometry.angle}deg`);
  movement.style.setProperty("--dio-movement-gap", `${geometry.gap}px`);
}

function syncEffectGeometry(root = document.getElementById(ROOT_ID)) {
  const tracks = Array.from(root?.querySelectorAll?.(".dio-hud-effect-track") ?? []);
  for (const track of tracks) {
    const buttons = Array.from(track.querySelectorAll(".dio-hud-effect-icon"));
    const pyramid = effectPyramidOptions({
      effectSize: Number(track.dataset.effectSize),
      effectGap: Number(track.dataset.effectGap)
    }, track.dataset.effectGroup || "feature");
    const sideIconYOffset = ["temporary", "item"].includes(String(track.dataset.effectGroup || "")) ? -(pyramid.iconSize / 2) : 0;
    for (const [index, button] of buttons.entries()) {
      const position = effectTrackPosition(index, buttons.length, pyramid);
      button.style.left = `${position.x}px`;
      button.style.top = `${position.y + sideIconYOffset}px`;
      button.style.setProperty("--dio-effect-size", `${pyramid.iconSize}px`);
    }
    track.dataset.positioned = "true";
  }
}


function rollPopoverAnchorGeometry(buttonRect, layoutRect, scaleX, scaleY, panelHeight) {
  const sx = Number(scaleX);
  const sy = Number(scaleY);
  if (![buttonRect?.right, buttonRect?.top, layoutRect?.left, layoutRect?.top, sx, sy, panelHeight].every(Number.isFinite) || sx <= 0 || sy <= 0) return null;
  return {
    left: (buttonRect.right - layoutRect.left) / sx,
    top: (buttonRect.top - layoutRect.top) / sy - panelHeight
  };
}

// Preserve the status-button corner anchor when it fits. The scaled HUD
// uses local coordinates, while viewport bounds are measured in CSS pixels.
function syncStatusMenuGeometry(root = document.getElementById(ROOT_ID)) {
  const menu = root?.querySelector?.(".dio-hud-status-menu");
  const parent = menu?.offsetParent;
  if (!parent || !parent.offsetWidth || !parent.offsetHeight) return;
  const rect = parent.getBoundingClientRect();
  const sx = rect.width / parent.offsetWidth, sy = rect.height / parent.offsetHeight;
  if (!(sx > 0) || !(sy > 0)) return;
  const viewport = menu.ownerDocument.documentElement;
  const edge = 4;
  const maxHeight = Math.max(0, Math.min(360, (viewport.clientHeight - 2 * edge) / sy));
  const set = (key, value) => { if (menu.style[key] !== value) menu.style[key] = value; };
  set("maxHeight", `${maxHeight}px`);
  const anchor = statusMenuAnchorPoint();
  // The rendered custom properties include the centered fallback for groups.
  const style = getComputedStyle(menu);
  const x = Number.parseFloat(style.getPropertyValue("--dio-status-menu-x"));
  const y = Number.parseFloat(style.getPropertyValue("--dio-status-menu-y"));
  const wantedX = rect.left + (Number.isFinite(x) ? x : anchor.x) * sx;
  const wantedY = rect.top + (Number.isFinite(y) ? y : anchor.y) * sy;
  const box = menu.getBoundingClientRect();
  const left = Math.max(edge, Math.min(wantedX, viewport.clientWidth - edge - box.width));
  const bottom = Math.max(edge + box.height, Math.min(wantedY, viewport.clientHeight - edge));
  set("left", `${(left - rect.left) / sx}px`);
  set("top", `${(bottom - rect.top) / sy}px`);
}

function syncRollPopoverGeometry(root = document.getElementById(ROOT_ID)) {
  const panel = root?.querySelector?.(".dio-hud-roll-popover");
  const layout = root?.querySelector?.(".dio-hud-layout");
  const panelType = panel?.dataset?.rollPanel;
  if (!panel || !layout || !panelType) return;
  const selector = `button[data-roll-panel="${CSS.escape(panelType)}"]`;
  const anchor = root.querySelector(selector);
  if (!anchor) return;

  const layoutRect = layout.getBoundingClientRect();
  const buttonRect = anchor.getBoundingClientRect();
  const scaleX = layout.offsetWidth > 0 ? layoutRect.width / layout.offsetWidth : 1;
  const scaleY = layout.offsetHeight > 0 ? layoutRect.height / layout.offsetHeight : scaleX;
  const geometry = rollPopoverAnchorGeometry(buttonRect, layoutRect, scaleX, scaleY, panel.offsetHeight);
  if (!geometry) return;

  // The submenu's bottom-left corner is pinned to the triggering button's
  // top-right corner. Measuring the actual button keeps Х/Н correct even
  // when their radial radius, HUD scale or general position changes.
  panel.style.left = `${geometry.left}px`;
  panel.style.top = `${geometry.top}px`;
  panel.style.bottom = "auto";
  // The panel is rendered hidden at its neutral CSS position. Reveal it only
  // after the anchor geometry has been measured and applied, so Х/Н never
  // flash for one frame at (0, 0) before snapping to their button.
  panel.dataset.positioned = "true";
}

const MULTI_PORTRAIT_HEX = Object.freeze([
  Object.freeze({ x: 220, y: 18 }),
  Object.freeze({ x: 386, y: 115 }),
  Object.freeze({ x: 386, y: 325 }),
  Object.freeze({ x: 220, y: 422 }),
  Object.freeze({ x: 54, y: 325 }),
  Object.freeze({ x: 54, y: 115 })
]);
const MULTI_PORTRAIT_TWO_SPLIT = Object.freeze({
  start: Object.freeze({ x: 220, y: 18 }),
  end: Object.freeze({ x: 220, y: 422 })
});

function multiPortraitSectorAngles(index, total) {
  const count = Math.max(2, Math.trunc(Number(total) || 2));
  const center = { x: 220, y: 220 };
  const sweep = (Math.PI * 2) / count;
  const diagonal = Math.atan2(MULTI_PORTRAIT_TWO_SPLIT.start.y - center.y, MULTI_PORTRAIT_TWO_SPLIT.start.x - center.x);
  const startBase = count === 2 ? diagonal : (-Math.PI / 2) - (sweep / 2);
  const start = startBase + (index * sweep);
  return { start, end: start + sweep, sweep, center };
}

function clipPolygonToRayHalfPlane(points, center, angle, keepPositive) {
  const dir = { x: Math.cos(angle), y: Math.sin(angle) };
  const side = point => (dir.x * (point.y - center.y)) - (dir.y * (point.x - center.x));
  const inside = value => keepPositive ? value >= -1e-7 : value <= 1e-7;
  const output = [];
  for (let index = 0; index < points.length; index += 1) {
    const current = points[index];
    const next = points[(index + 1) % points.length];
    const currentSide = side(current);
    const nextSide = side(next);
    const currentInside = inside(currentSide);
    const nextInside = inside(nextSide);
    if (currentInside) output.push(current);
    if (currentInside === nextInside) continue;
    const denominator = currentSide - nextSide;
    if (Math.abs(denominator) <= 1e-9) continue;
    const t = currentSide / denominator;
    output.push({
      x: current.x + ((next.x - current.x) * t),
      y: current.y + ((next.y - current.y) * t)
    });
  }
  return output;
}

function multiPortraitVisiblePolygon(index, total) {
  const { start, end, center } = multiPortraitSectorAngles(index, total);
  let polygon = MULTI_PORTRAIT_HEX.map(point => ({ ...point }));
  polygon = clipPolygonToRayHalfPlane(polygon, center, start, true);
  polygon = clipPolygonToRayHalfPlane(polygon, center, end, false);
  return polygon;
}

function polygonAreaCentroid(points = []) {
  if (points.length < 3) {
    const count = Math.max(1, points.length);
    return {
      x: points.reduce((sum, point) => sum + Number(point.x || 0), 0) / count,
      y: points.reduce((sum, point) => sum + Number(point.y || 0), 0) / count
    };
  }
  let twiceArea = 0;
  let x = 0;
  let y = 0;
  for (let index = 0; index < points.length; index += 1) {
    const current = points[index];
    const next = points[(index + 1) % points.length];
    const cross = (current.x * next.y) - (next.x * current.y);
    twiceArea += cross;
    x += (current.x + next.x) * cross;
    y += (current.y + next.y) * cross;
  }
  if (Math.abs(twiceArea) <= 1e-9) {
    return {
      x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
      y: points.reduce((sum, point) => sum + point.y, 0) / points.length
    };
  }
  return { x: x / (3 * twiceArea), y: y / (3 * twiceArea) };
}

function multiPortraitImageViewport(points = []) {
  const center = polygonAreaCentroid(points);
  const halfWidth = Math.max(1, ...points.map(point => Math.abs(point.x - center.x)));
  const halfHeight = Math.max(1, ...points.map(point => Math.abs(point.y - center.y)));
  return {
    x: center.x - halfWidth,
    y: center.y - halfHeight,
    width: halfWidth * 2,
    height: halfHeight * 2
  };
}

function multiPortraitPolygonPoints(points = []) {
  return points.map(point => `${formatSvgNumber(point.x)},${formatSvgNumber(point.y)}`).join(" ");
}

function multiPortraitDividerMarkup(total) {
  const count = Math.max(2, Math.trunc(Number(total) || 2));
  const center = { x: 220, y: 220 };
  if (count === 2) return `<line class="dio-hud-multi-portrait-divider" x1="${formatSvgNumber(MULTI_PORTRAIT_TWO_SPLIT.start.x)}" y1="${formatSvgNumber(MULTI_PORTRAIT_TWO_SPLIT.start.y)}" x2="${formatSvgNumber(MULTI_PORTRAIT_TWO_SPLIT.end.x)}" y2="${formatSvgNumber(MULTI_PORTRAIT_TWO_SPLIT.end.y)}"></line>`;
  const sweep = (Math.PI * 2) / count;
  const startBase = (-Math.PI / 2) - (sweep / 2);
  return Array.from({ length: count }, (_, index) => {
    const angle = startBase + (index * sweep);
    const x = center.x + Math.cos(angle) * 760;
    const y = center.y + Math.sin(angle) * 760;
    return `<line class="dio-hud-multi-portrait-divider" x1="${center.x}" y1="${center.y}" x2="${formatSvgNumber(x)}" y2="${formatSvgNumber(y)}"></line>`;
  }).join("");
}

const GROUP_TOKEN_DIAGONAL_START = Object.freeze({ x: 386, y: 115 });
const GROUP_TOKEN_DIAGONAL_END = Object.freeze({ x: 54, y: 325 });

function groupTokenSourcePolygon() {
  return [
    { x: 54, y: 325 },
    { x: 54, y: 115 },
    { x: 220, y: 18 },
    { x: 386, y: 115 }
  ];
}

function groupTokenMemberSectorAngles(index, memberCount) {
  const count = Math.max(1, Math.trunc(Number(memberCount) || 1));
  const center = { x: 220, y: 220 };
  const startBase = Math.atan2(GROUP_TOKEN_DIAGONAL_START.y - center.y, GROUP_TOKEN_DIAGONAL_START.x - center.x);
  const sweep = Math.PI / count;
  const start = startBase + (Math.max(0, Math.trunc(Number(index) || 0)) * sweep);
  return { start, end: start + sweep, sweep, center };
}

function groupTokenMemberVisiblePolygon(index, memberCount) {
  const { start, end, center } = groupTokenMemberSectorAngles(index, memberCount);
  let polygon = MULTI_PORTRAIT_HEX.map(point => ({ ...point }));
  polygon = clipPolygonToRayHalfPlane(polygon, center, start, true);
  polygon = clipPolygonToRayHalfPlane(polygon, center, end, false);
  return polygon;
}

function groupTokenPortraitSource(entry) {
  const token = entry?._dioGroupSource ? entry._dioGroupSourceToken : entry?._dioToken;
  if (entry?._dioGroupSource) {
    return entry?.actor?.img
      ?? token?.document?.texture?.src
      ?? token?.texture?.src
      ?? entry?.actor?.prototypeToken?.texture?.src
      ?? "icons/svg/mystery-man.svg";
  }
  // Match the regular multi-token portrait logic for group members so their
  // portraits are sourced and framed the same way as in the standard multi HUD.
  return entry?.actor?.img
    ?? token?.document?.texture?.src
    ?? token?.texture?.src
    ?? "icons/svg/mystery-man.svg";
}

function groupTokenPortraitDividerMarkup(memberCount) {
  const count = Math.max(0, Math.trunc(Number(memberCount) || 0));
  const center = { x: 220, y: 220 };
  const diagonal = `<line class="dio-hud-multi-portrait-divider dio-hud-group-token-diagonal" x1="${GROUP_TOKEN_DIAGONAL_END.x}" y1="${GROUP_TOKEN_DIAGONAL_END.y}" x2="${GROUP_TOKEN_DIAGONAL_START.x}" y2="${GROUP_TOKEN_DIAGONAL_START.y}"></line>`;
  if (count <= 1) return diagonal;
  const rays = Array.from({ length: count - 1 }, (_, offset) => {
    const boundary = groupTokenMemberSectorAngles(offset + 1, count).start;
    const x = center.x + (Math.cos(boundary) * 760);
    const y = center.y + (Math.sin(boundary) * 760);
    return `<line class="dio-hud-multi-portrait-divider dio-hud-group-member-divider" x1="${center.x}" y1="${center.y}" x2="${formatSvgNumber(x)}" y2="${formatSvgNumber(y)}"></line>`;
  }).join("");
  return `${diagonal}${rays}`;
}

function renderGroupTokenPortraitSurface(entries = [], options = {}) {
  const allEntries = collectionContents(entries).filter(entry => entry?.actor);
  const source = allEntries.find(entry => entry?._dioGroupSource) ?? null;
  if (!source) return "";
  const members = allEntries.filter(entry => entry?._dioGroupMember && entry.actor);
  const selectedTokenId = String(options?.selectedTokenId ?? "");
  const hexPoints = multiPortraitPolygonPoints(MULTI_PORTRAIT_HEX);
  const defs = [`<clipPath id="dio-hud-group-token-portrait-hex"><polygon points="${hexPoints}"></polygon></clipPath>`];

  const sourcePoints = groupTokenSourcePolygon();
  const sourcePolygon = multiPortraitPolygonPoints(sourcePoints);
  const sourceViewport = multiPortraitImageViewport(sourcePoints);
  const sourceClipId = "dio-hud-group-token-source-segment";
  defs.push(`<clipPath id="${sourceClipId}"><polygon points="${sourcePolygon}"></polygon></clipPath>`);
  const sourceId = String(source.id ?? "");
  const sourceSceneSelected = Boolean(hudGroupEntryToken(source)?.controlled);
  const sourceName = multiPortraitEntryName(source);
  const sourceMarkup = `<g class="dio-hud-multi-portrait-segment dio-hud-group-token-source-segment${sourceSceneSelected ? " is-scene-selected" : ""}" data-multi-token-id="${escapeHTML(sourceId)}" data-group-source="true">
    <polygon class="dio-hud-group-token-source-bg" points="${sourcePolygon}"></polygon>
    <image class="dio-hud-multi-portrait-image dio-hud-group-token-source-image" href="${escapeHTML(groupTokenPortraitSource(source))}"
      x="${formatSvgNumber(sourceViewport.x)}" y="${formatSvgNumber(sourceViewport.y)}"
      width="${formatSvgNumber(sourceViewport.width)}" height="${formatSvgNumber(sourceViewport.height)}"
      preserveAspectRatio="xMidYMid slice" clip-path="url(#${sourceClipId})"></image>
    <polygon class="dio-hud-multi-portrait-hit dio-hud-group-token-source-hit dio-hud-control-tooltip${sourceSceneSelected ? " is-scene-selected" : ""}" points="${sourcePolygon}"
      data-multi-token-id="${escapeHTML(sourceId)}" data-group-source="true"
      data-hover-label="${escapeHTML(sourceName)}" data-tooltip-placement="above" tabindex="0"
      aria-label="${escapeHTML(sourceName)}"></polygon>
  </g>`;

  const memberMarkup = members.map((entry, index) => {
    const points = groupTokenMemberVisiblePolygon(index, members.length);
    const polygonPoints = multiPortraitPolygonPoints(points);
    const viewport = multiPortraitImageViewport(points);
    const clipId = `dio-hud-group-token-member-segment-${index}`;
    defs.push(`<clipPath id="${clipId}"><polygon points="${polygonPoints}"></polygon></clipPath>`);
    const entryId = String(entry.id ?? "");
    const selected = entryId && entryId === selectedTokenId;
    const sceneSelected = Boolean(hudGroupEntryToken(entry)?.controlled);
    const entryName = multiPortraitEntryName(entry);
    return `<g class="dio-hud-multi-portrait-segment dio-hud-group-member-segment${selected ? " is-selected" : ""}${sceneSelected ? " is-scene-selected" : ""}" data-multi-token-id="${escapeHTML(entryId)}" data-multi-token-index="${index}">
      <image class="dio-hud-multi-portrait-image" href="${escapeHTML(groupTokenPortraitSource(entry))}"
        x="${formatSvgNumber(viewport.x)}" y="${formatSvgNumber(viewport.y)}"
        width="${formatSvgNumber(viewport.width)}" height="${formatSvgNumber(viewport.height)}"
        preserveAspectRatio="xMidYMid slice" clip-path="url(#${clipId})"></image>
      <polygon class="dio-hud-multi-portrait-hit dio-hud-control-tooltip${selected ? " is-selected" : ""}${sceneSelected ? " is-scene-selected" : ""}" points="${polygonPoints}"
        data-multi-token-id="${escapeHTML(entryId)}" data-multi-token-index="${index}"
        data-hover-label="${escapeHTML(entryName)}" data-tooltip-placement="above" tabindex="0"
        aria-label="${escapeHTML(entryName)}"></polygon>
    </g>`;
  }).join("");

  return `<svg class="dio-hud-multi-portrait-surface dio-hud-group-token-portrait-surface" viewBox="0 0 440 440" role="group"><defs>${defs.join("")}</defs><g clip-path="url(#dio-hud-group-token-portrait-hex)">${sourceMarkup}${memberMarkup}<polygon class="dio-hud-multi-portrait-shade" points="${hexPoints}"></polygon>${groupTokenPortraitDividerMarkup(members.length)}</g></svg>`;
}

function renderMultiPortraitSurface(tokens = [], options = {}) {
  if (options?.groupTokenMode) return renderGroupTokenPortraitSurface(tokens, options);
  const entries = collectionContents(tokens).filter(token => token?.actor);
  if (entries.length < 2) return "";
  const selectedTokenId = String(options?.selectedTokenId ?? "");
  const hexPoints = multiPortraitPolygonPoints(MULTI_PORTRAIT_HEX);
  const defs = [`<clipPath id="dio-hud-multi-portrait-hex"><polygon points="${hexPoints}"></polygon></clipPath>`];
  const segments = entries.map((token, index) => {
    const points = multiPortraitVisiblePolygon(index, entries.length);
    const polygonPoints = multiPortraitPolygonPoints(points);
    const viewport = multiPortraitImageViewport(points);
    const clipId = `dio-hud-multi-portrait-segment-${index}`;
    defs.push(`<clipPath id="${clipId}"><polygon points="${polygonPoints}"></polygon></clipPath>`);
    const src = token.actor?.img ?? token.document?.texture?.src ?? token.texture?.src ?? "icons/svg/mystery-man.svg";
    const tokenId = String(token.id ?? token.document?.id ?? "");
    const selected = tokenId && tokenId === selectedTokenId;
    const sceneSelected = Boolean(token.controlled);
    const tokenName = multiPortraitEntryName(token);
    return `<g class="dio-hud-multi-portrait-segment${selected ? " is-selected" : ""}${sceneSelected ? " is-scene-selected" : ""}" data-multi-token-id="${escapeHTML(tokenId)}" data-multi-token-index="${index}">
      <image class="dio-hud-multi-portrait-image" href="${escapeHTML(src)}"
        x="${formatSvgNumber(viewport.x)}" y="${formatSvgNumber(viewport.y)}"
        width="${formatSvgNumber(viewport.width)}" height="${formatSvgNumber(viewport.height)}"
        preserveAspectRatio="xMidYMid slice" clip-path="url(#${clipId})"></image>
      <polygon class="dio-hud-multi-portrait-hit dio-hud-control-tooltip${selected ? " is-selected" : ""}${sceneSelected ? " is-scene-selected" : ""}" points="${polygonPoints}"
        data-multi-token-id="${escapeHTML(tokenId)}" data-multi-token-index="${index}"
        data-hover-label="${escapeHTML(tokenName)}" data-tooltip-placement="above" tabindex="0"
        aria-label="${escapeHTML(tokenName)}"></polygon>
    </g>`;
  }).join("");
  return `<svg class="dio-hud-multi-portrait-surface" viewBox="0 0 440 440" role="group"><defs>${defs.join("")}</defs><g clip-path="url(#dio-hud-multi-portrait-hex)">${segments}<polygon class="dio-hud-multi-portrait-shade" points="${hexPoints}"></polygon>${multiPortraitDividerMarkup(entries.length)}</g></svg>`;
}


function multiTwoTokenLowerAxis(index) {
  const apex = PORTRAIT_HEX_VERTICES[3];
  const center = { x: 220, y: 220 };
  const outerCorner = PORTRAIT_HEX_VERTICES[index === 0 ? 2 : 4];
  const innerUnit = coneUnitVector(apex, center);
  const outerUnit = coneUnitVector(apex, outerCorner);
  const x = innerUnit.x + outerUnit.x;
  const y = innerUnit.y + outerUnit.y;
  const length = Math.hypot(x, y) || 1;
  return { apex, direction: { x: x / length, y: y / length } };
}

function multiActorResourceData(actor) {
  const hp = actor?.system?.attributes?.hp ?? {};
  const value = Number(hp.value ?? 0);
  const max = Number(hp.max ?? 0);
  const temp = Math.max(0, Number(hp.temp ?? 0));
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  const color = pct <= 25 ? "#DA490B" : pct <= 50 ? "#E96025" : pct <= 75 ? "#F58D61" : "#FFFFFF";
  const ac = Number(actor?.system?.attributes?.ac?.value ?? actor?.system?.attributes?.ac ?? 0);
  return { hp: value, max, temp, pct, color, ac };
}

function multiCommandCenter(total) {
  return total === 2 ? { x: 220, y: 422 } : { x: 220, y: 220 };
}

function multiCommandTokenAxis(index, total) {
  if (total === 2) {
    const axis = multiTwoTokenLowerAxis(index);
    const center = axis.apex;
    const sharedPoint = { x: 220, y: 220 };
    const outerPoint = PORTRAIT_HEX_VERTICES[index === 0 ? 2 : 4];
    const sharedAngle = Math.atan2(sharedPoint.y - center.y, sharedPoint.x - center.x);
    const outerAngle = Math.atan2(outerPoint.y - center.y, outerPoint.x - center.x);
    return {
      center,
      angle: Math.atan2(axis.direction.y, axis.direction.x),
      direction: axis.direction,
      startAngle: index === 0 ? sharedAngle : outerAngle,
      endAngle: index === 0 ? outerAngle : sharedAngle
    };
  }
  const sector = multiPortraitSectorAngles(index, total);
  const angle = sector.start + (sector.sweep / 2);
  return {
    center: sector.center,
    angle,
    direction: { x: Math.cos(angle), y: Math.sin(angle) },
    startAngle: sector.start,
    endAngle: sector.end
  };
}

function multiCommandForwardBoundaryDistance(center, direction, polygon = MULTI_PORTRAIT_HEX) {
  const cross = (a, b) => (a.x * b.y) - (a.y * b.x);
  let best = Infinity;
  for (let index = 0; index < polygon.length; index += 1) {
    const a = polygon[index];
    const b = polygon[(index + 1) % polygon.length];
    const segment = { x: b.x - a.x, y: b.y - a.y };
    const rel = { x: a.x - center.x, y: a.y - center.y };
    const denominator = cross(direction, segment);
    if (Math.abs(denominator) <= 1e-9) continue;
    const t = cross(rel, segment) / denominator;
    const u = cross(rel, direction) / denominator;
    // The two-token command apex lies on the hex boundary. Ignore the trivial
    // t=0 intersection at that same vertex and use the next forward edge.
    if (t > 0.5 && u >= -1e-7 && u <= 1 + 1e-7) best = Math.min(best, t);
  }
  return Number.isFinite(best) ? Math.max(1, best) : 180;
}

function multiCommandPositiveSweep(startAngle, endAngle) {
  const tau = Math.PI * 2;
  let sweep = Number(endAngle) - Number(startAngle);
  while (sweep <= 0) sweep += tau;
  while (sweep > tau) sweep -= tau;
  return sweep;
}

function multiCommandBackdropRadius(total) {
  const count = Math.max(2, Number(total) || 2);
  if (count <= 3) return 29;
  if (count === 4) return 27;
  if (count === 5) return 25;
  return 23;
}

function multiCommandSectorDiameter(index, total) {
  const axis = multiCommandTokenAxis(index, total);
  const center = multiCommandCenter(total);
  const sweep = multiCommandPositiveSweep(axis.startAngle, axis.endAngle);
  const edgeDistance = multiCommandForwardBoundaryDistance(center, axis.direction);
  const sectorDiameter = Math.max(1, 2 * edgeDistance * Math.sin(Math.min(Math.PI / 2, sweep / 2)));
  return { axis, center, sweep, edgeDistance, sectorDiameter };
}

function multiCommandGroupIconSize(total) {
  const count = Math.max(2, Math.trunc(Number(total) || 2));
  const diameters = Array.from({ length: count }, (_, index) => multiCommandSectorDiameter(index, count).sectorDiameter);
  const limitingDiameter = Math.min(...diameters.filter(Number.isFinite));
  return Math.max(26, Math.min(44, limitingDiameter * 0.22));
}

function fitTextToWidth(text, maxFontSize, maxWidth) {
  let size = Math.max(8, Number(maxFontSize) || 8);
  const widthLimit = Math.max(8, Number(maxWidth) || 8);
  while (size > 8 && estimateHudNumberWidth(text, size) > widthLimit) size -= 1;
  return size;
}

function multiCommandResourceGeometry(index, total, sharedBadgeSize = null) {
  const { axis, center, sweep, edgeDistance, sectorDiameter } = multiCommandSectorDiameter(index, total);
  const tempBadgeSize = Number.isFinite(Number(sharedBadgeSize))
    ? Number(sharedBadgeSize)
    : multiCommandGroupIconSize(total);
  const pctClamp = (value) => Math.max(0, Math.min(1, Number(value) || 0));
  const tooltipSize = Math.max(18, Math.min(42, sectorDiameter * 0.28));
  const backdropRadius = multiCommandBackdropRadius(total);
  return {
    ...axis,
    center,
    sweep,
    edgeDistance,
    sectorDiameter,
    backdropRadius,
    tempBadgeSize,
    tempFontSize: Math.max(8, Math.min(14, tempBadgeSize * 0.44)),
    hpFontMax: 20,
    tooltipSize,
    pctClamp
  };
}
function groupTokenMemberResourceGeometry(index, memberCount, sharedBadgeSize = null) {
  const visualTotal = Math.max(2, Math.trunc(Number(memberCount) || 0) + 1);
  const sector = groupTokenMemberSectorAngles(index, memberCount);
  const angle = sector.start + (sector.sweep / 2);
  const direction = { x: Math.cos(angle), y: Math.sin(angle) };
  const edgeDistance = multiCommandForwardBoundaryDistance(sector.center, direction);
  const sectorDiameter = Math.max(1, 2 * edgeDistance * Math.sin(Math.min(Math.PI / 2, sector.sweep / 2)));
  const tempBadgeSize = Number.isFinite(Number(sharedBadgeSize))
    ? Number(sharedBadgeSize)
    : Math.max(26, Math.min(44, sectorDiameter * 0.22));
  const pctClamp = value => Math.max(0, Math.min(1, Number(value) || 0));
  return {
    center: sector.center,
    angle,
    direction,
    startAngle: sector.start,
    endAngle: sector.end,
    sweep: sector.sweep,
    edgeDistance,
    sectorDiameter,
    backdropRadius: multiCommandBackdropRadius(visualTotal),
    tempBadgeSize,
    tempFontSize: Math.max(8, Math.min(14, tempBadgeSize * 0.44)),
    hpFontMax: 20,
    tooltipSize: Math.max(18, Math.min(42, sectorDiameter * 0.28)),
    pctClamp
  };
}

function groupTokenMemberSharedBadgeSize(memberCount) {
  const count = Math.max(1, Math.trunc(Number(memberCount) || 1));
  const diameters = Array.from({ length: count }, (_, index) => groupTokenMemberResourceGeometry(index, count).sectorDiameter);
  const limitingDiameter = Math.min(...diameters.filter(Number.isFinite));
  return Math.max(26, Math.min(44, limitingDiameter * 0.22));
}

function multiCommandRayPoint(center, angle, radius = 700) {
  return {
    x: center.x + (Math.cos(angle) * radius),
    y: center.y + (Math.sin(angle) * radius)
  };
}

function multiCommandSectorClipPath(geometry, radius = 700) {
  const start = multiCommandRayPoint(geometry.center, geometry.startAngle, radius);
  const end = multiCommandRayPoint(geometry.center, geometry.endAngle, radius);
  return `M ${formatSvgNumber(geometry.center.x)} ${formatSvgNumber(geometry.center.y)} L ${formatSvgNumber(start.x)} ${formatSvgNumber(start.y)} L ${formatSvgNumber(end.x)} ${formatSvgNumber(end.y)} Z`;
}

function multiCommandSectorValuePath(geometry, axisDistance = 0) {
  const distance = Math.max(0, Math.min(geometry.edgeDistance, Number(axisDistance) || 0));
  const axisPoint = {
    x: geometry.center.x + (geometry.direction.x * distance),
    y: geometry.center.y + (geometry.direction.y * distance)
  };
  const pointOnBoundaryRay = (angle) => {
    const ray = { x: Math.cos(angle), y: Math.sin(angle) };
    const projection = (ray.x * geometry.direction.x) + (ray.y * geometry.direction.y);
    const rayDistance = distance / Math.max(0.05, projection);
    return {
      x: geometry.center.x + (ray.x * rayDistance),
      y: geometry.center.y + (ray.y * rayDistance)
    };
  };
  const start = pointOnBoundaryRay(geometry.startAngle);
  const end = pointOnBoundaryRay(geometry.endAngle);
  // The front edge is the line between start/end. Because both points are
  // chosen from the plane perpendicular to the sector axis through axisPoint,
  // that edge always intersects the central axis exactly at axisPoint.
  return `M ${formatSvgNumber(geometry.center.x)} ${formatSvgNumber(geometry.center.y)} L ${formatSvgNumber(start.x)} ${formatSvgNumber(start.y)} L ${formatSvgNumber(end.x)} ${formatSvgNumber(end.y)} Z`;
}

function multiCommandSectorOuterPoint(geometry, inset = 0) {
  const distance = Math.max(0, geometry.edgeDistance - inset);
  return {
    x: geometry.center.x + (geometry.direction.x * distance),
    y: geometry.center.y + (geometry.direction.y * distance)
  };
}

function multiCommandSectorColor(pctRatio) {
  const ratio = Math.max(0, Math.min(1, Number(pctRatio) || 0));
  // The HP wedge always uses #F41A1A. At exactly 100% HP it is fully
  // transparent. Below 100% it begins at 70% transparency (30% opacity),
  // then ramps to the minimum 20% transparency (80% opacity) at 25% HP.
  // From 25% HP down to 0 HP the opacity remains capped at 80%.
  if (ratio >= 1) return "rgba(244, 26, 26, 0)";
  const clampedRatio = Math.max(0.25, ratio);
  const progress = (1 - clampedRatio) / 0.75;
  const alpha = 0.30 + (0.50 * progress);
  return `rgba(244, 26, 26, ${alpha.toFixed(3)})`;
}

function multiCommandShieldTooltipMarkup(data, geometry, settings, anchorPoint = null, index = null) {
  const shieldColor = normalizeHexColor(settings?.shieldColor, WORLD_LAYOUT_DEFAULTS.shieldColor);
  const iconScale = geometry.tooltipSize / 96;
  const tooltipPoint = anchorPoint && Number.isFinite(Number(anchorPoint.x)) && Number.isFinite(Number(anchorPoint.y))
    ? { x: Number(anchorPoint.x), y: Number(anchorPoint.y) }
    : multiCommandSectorOuterPoint(geometry, geometry.edgeDistance * 0.52);
  return `<g class="dio-hud-multi-resource-ac-tooltip"${index !== null ? ` data-multi-token-index="${index}"` : ""} transform="translate(${formatSvgNumber(tooltipPoint.x)} ${formatSvgNumber(tooltipPoint.y)})">
    <g transform="scale(${formatSvgNumber(iconScale)}) translate(-48 -55)" style="color:${escapeHTML(shieldColor)}">
      <path class="dio-hud-multi-resource-shield-shadow" d="M48 5 C58 11 71 15 83 17 C87 18 90 21 90 25 V47 C90 71 75 87 48 104 C21 87 6 71 6 47 V25 C6 21 9 18 13 17 C25 15 38 11 48 5 Z"></path>
      <path class="dio-hud-multi-resource-shield" d="M48 7 C57 12 69 15 81 17 C84 18 86 20 86 24 V46 C86 67 72 82 48 98 C24 82 10 67 10 46 V24 C10 20 12 18 15 17 C27 15 39 12 48 7 Z"></path>
      <path class="dio-hud-multi-resource-shield-inner" d="M48 13 C55 17 64 20 74 22 C76 23 78 24 78 27 V45 C78 61 67 73 48 87 C29 73 18 61 18 45 V27 C18 24 20 23 22 22 C32 20 41 17 48 13 Z"></path>
    </g>
    <text class="dio-hud-multi-resource-tooltip-value" x="0" y="0" style="font-size:${formatSvgNumber(Math.max(10, geometry.tooltipSize * 0.4))}px">${escapeHTML(data.ac)}</text>
  </g>`;
}

function multiCommandResourceUnitMarkup(data, geometry, index, total, settings, defs, multiHexClipId) {
  const sectorClipId = `dio-hud-multi-resource-sector-${total}-${index}`;
  defs.push(`<clipPath id="${sectorClipId}"><path d="${multiCommandSectorClipPath(geometry)}"></path></clipPath>`);

  const pctRatio = geometry.pctClamp((Number(data.max) > 0 ? Number(data.hp) / Number(data.max) : 0));
  const hpColor = multiCommandSectorColor(pctRatio);
  const hpText = String(data.hp);
  const availableWidth = Math.max(14, geometry.sectorDiameter * 0.56);
  const hpFontSize = fitTextToWidth(hpText, geometry.hpFontMax, availableWidth);
  const hpTextWidth = estimateHudNumberWidth(hpText, hpFontSize);
  const hpTextBoundaryRadius = Math.max((hpTextWidth * 0.5), (hpFontSize * 0.58));
  const labelDistanceFloor = geometry.backdropRadius + hpTextBoundaryRadius + 2;
  const rawFillDistance = geometry.edgeDistance * pctRatio;
  // HP marker and HP front edge use one and the same axis distance. The only
  // exception is the shared lower bound around the central button: once the
  // text boundary reaches that backdrop, both marker and fill front stop there.
  const labelDistance = Math.min(geometry.edgeDistance, Math.max(labelDistanceFloor, rawFillDistance));
  const fillPath = multiCommandSectorValuePath(geometry, labelDistance);
  const hpPoint = {
    x: geometry.center.x + (geometry.direction.x * labelDistance),
    y: geometry.center.y + (geometry.direction.y * labelDistance)
  };
  const hpOuterRadius = (Math.max(hpFontSize * 0.72, (hpTextWidth * 0.34)) + 1.5) * 1.5;
  const hpInnerRadius = Math.max(0, hpOuterRadius - 2.2);
  const hpScaleMaskId = `dio-hud-multi-resource-hp-cutout-${total}-${index}`;
  const hpScaleCutoutRadius = hpOuterRadius + 0.6;
  defs.push(`<mask id="${hpScaleMaskId}" maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse" x="0" y="0" width="440" height="440"><rect x="0" y="0" width="440" height="440" fill="white"></rect><circle cx="${formatSvgNumber(hpPoint.x)}" cy="${formatSvgNumber(hpPoint.y)}" r="${formatSvgNumber(hpScaleCutoutRadius)}" fill="black"></circle></mask>`);
  const axisGradientId = `dio-hud-multi-resource-axis-${total}-${index}`;
  const axisFadeStartDistance = labelDistance + hpOuterRadius;
  const axisFadeEndDistance = axisFadeStartDistance + (hpOuterRadius * 0.5);
  const axisEndPoint = {
    x: geometry.center.x + (geometry.direction.x * axisFadeEndDistance),
    y: geometry.center.y + (geometry.direction.y * axisFadeEndDistance)
  };
  const axisLength = Math.max(1, axisFadeEndDistance);
  const axisFadeStartOffset = Math.max(0, Math.min(1, axisFadeStartDistance / axisLength));
  defs.push(`<linearGradient id="${axisGradientId}" gradientUnits="userSpaceOnUse" x1="${formatSvgNumber(geometry.center.x)}" y1="${formatSvgNumber(geometry.center.y)}" x2="${formatSvgNumber(axisEndPoint.x)}" y2="${formatSvgNumber(axisEndPoint.y)}"><stop offset="0%" stop-color="#6D4B27" stop-opacity="0.88"></stop><stop offset="${formatSvgNumber(axisFadeStartOffset * 100)}%" stop-color="#6D4B27" stop-opacity="0.88"></stop><stop offset="100%" stop-color="#6D4B27" stop-opacity="0"></stop></linearGradient>`);
  // Temp HP follows the current-HP marker. Its center sits on the outward
  // intersection of the sector axis with the midpoint between the two rings.
  const hpRingMidRadius = (hpOuterRadius + hpInnerRadius) / 2;
  const tempPoint = {
    x: hpPoint.x + (geometry.direction.x * hpRingMidRadius),
    y: hpPoint.y + (geometry.direction.y * hpRingMidRadius)
  };
  // Temp HP backdrop diameter is 90% of the rendered Temp HP text width.
  const tempText = String(data.temp);
  const tempTextWidth = estimateHudNumberWidth(tempText, geometry.tempFontSize);
  const tempBackdropRadius = tempTextWidth * 0.45;
  const tempBackdropMarkup = data.temp > 0
    ? `<circle class="dio-hud-multi-resource-temp-backdrop" cx="${formatSvgNumber(tempPoint.x)}" cy="${formatSvgNumber(tempPoint.y)}" r="${formatSvgNumber(tempBackdropRadius)}"></circle>`
    : "";
  const tempValueMarkup = data.temp > 0
    ? `<text class="dio-hud-multi-resource-temp-value" x="${formatSvgNumber(tempPoint.x)}" y="${formatSvgNumber(tempPoint.y)}" style="font-size:${formatSvgNumber(geometry.tempFontSize)}px">${escapeHTML(tempText)}</text>`
    : "";
  const hpRingMarkup = `<g class="dio-hud-multi-resource-hp-rings"><circle class="dio-hud-multi-resource-hp-ring-outer" cx="${formatSvgNumber(hpPoint.x)}" cy="${formatSvgNumber(hpPoint.y)}" r="${formatSvgNumber(hpOuterRadius)}"></circle><circle class="dio-hud-multi-resource-hp-ring-inner" cx="${formatSvgNumber(hpPoint.x)}" cy="${formatSvgNumber(hpPoint.y)}" r="${formatSvgNumber(hpInnerRadius)}"></circle></g>`;
  const axisMarkup = `<line class="dio-hud-multi-resource-axis" x1="${formatSvgNumber(geometry.center.x)}" y1="${formatSvgNumber(geometry.center.y)}" x2="${formatSvgNumber(axisEndPoint.x)}" y2="${formatSvgNumber(axisEndPoint.y)}" stroke="url(#${axisGradientId})"></line>`;
  const acTooltipMarkup = multiCommandShieldTooltipMarkup(data, geometry, settings, hpPoint, index);
  return `<g class="dio-hud-multi-resource-unit">
    <g clip-path="url(#${multiHexClipId})">
      <g clip-path="url(#${sectorClipId})">
        <path class="dio-hud-multi-resource-hit" d="${multiCommandSectorClipPath(geometry)}"></path>
        <path class="dio-hud-multi-resource-fill" d="${fillPath}" mask="url(#${hpScaleMaskId})" style="fill:${escapeHTML(hpColor)}"></path>
        ${axisMarkup}
      </g>
    </g>
    ${hpRingMarkup}
    <text class="dio-hud-multi-resource-value dio-hud-multi-resource-hp" x="${formatSvgNumber(hpPoint.x)}" y="${formatSvgNumber(hpPoint.y)}" style="font-size:${formatSvgNumber(hpFontSize)}px">${escapeHTML(hpText)}</text>
    ${tempBackdropMarkup}
    ${tempValueMarkup}
    ${acTooltipMarkup}
  </g>`;
}

function radialChildBackdropMarkup(settings = WORLD_LAYOUT_DEFAULTS, suffix = "roll") {
  // Solid regular hexagon only, with no internal facet/grid lines.
  return `<svg class="dio-hud-radial-button-backdrop" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
    <polygon class="dio-hud-radial-button-backdrop-hex" points="50,0 93.301,25 93.301,75 50,100 6.699,75 6.699,25"></polygon>
  </svg>`;
}

function controlD20BackdropMarkup(extraClass = "") {
  const klass = ["dio-hud-control-backdrop", "dio-hud-control-backdrop-d20", extraClass].filter(Boolean).join(" ");
  return `<svg class="${klass}" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
    <polygon points="50,2 80,17 96,50 80,83 50,98 20,83 4,50 20,17"></polygon>
  </svg>`;
}

function renderMultiCommandGroup(tokens = [], settings = WORLD_LAYOUT_DEFAULTS, options = {}) {
  const entries = collectionContents(tokens).filter(token => token?.actor);
  const groupTokenMode = Boolean(options?.groupTokenMode) && entries.some(entry => entry?._dioGroupSource);
  const members = groupTokenMode ? entries.filter(entry => entry?._dioGroupMember && entry.actor) : entries;
  const total = entries.length;
  if (!groupTokenMode && total < 2) return "";

  const center = groupTokenMode ? { x: 220, y: 220 } : multiCommandCenter(total);
  const childRadius = groupTokenMode ? 58 : (total === 2 ? 62 : 58);
  const childAngles = [-140, -90, -40].map(value => value * (Math.PI / 180));
  const [initiativeAngle, statusAngle, rollsAngle] = childAngles;
  const positions = {
    initiative: { x: center.x + (Math.cos(initiativeAngle) * childRadius), y: center.y + (Math.sin(initiativeAngle) * childRadius) },
    status: { x: center.x + (Math.cos(statusAngle) * childRadius), y: center.y + (Math.sin(statusAngle) * childRadius) },
    rolls: { x: center.x + (Math.cos(rollsAngle) * childRadius), y: center.y + (Math.sin(rollsAngle) * childRadius) }
  };

  const sectorColor = normalizeHexColor(settings?.multiSectorColor, WORLD_LAYOUT_DEFAULTS.multiSectorColor);
  const sharedBadgeSize = groupTokenMode
    ? (members.length ? groupTokenMemberSharedBadgeSize(members.length) : 26)
    : multiCommandGroupIconSize(total);
  const resourceEntries = members.map((token, index) => ({
    token,
    data: multiActorResourceData(token.actor),
    geometry: groupTokenMode
      ? groupTokenMemberResourceGeometry(index, members.length, sharedBadgeSize)
      : multiCommandResourceGeometry(index, total, sharedBadgeSize)
  }));
  const backdropRadius = multiCommandBackdropRadius(groupTokenMode ? Math.max(2, members.length + 1) : total);
  const gradientId = `dio-hud-multi-center-gradient-${total}-${Math.round(center.x)}-${Math.round(center.y)}`;
  const multiHexClipId = `dio-hud-multi-command-hex-${total}`;
  const defs = [`<radialGradient id="${gradientId}" gradientUnits="userSpaceOnUse" cx="${formatSvgNumber(center.x)}" cy="${formatSvgNumber(center.y)}" r="${formatSvgNumber(backdropRadius)}">${multiSectorGradientStopMarkup(settings, backdropRadius, sectorColor)}</radialGradient>`, `<clipPath id="${multiHexClipId}"><polygon points="${multiPortraitPolygonPoints(MULTI_PORTRAIT_HEX)}"></polygon></clipPath>`];
  const resourceMarkup = resourceEntries.map(({ data, geometry }, index) => multiCommandResourceUnitMarkup(data, geometry, index, total, settings, defs, multiHexClipId)).join("");
  const centerBackdrop = `<circle class="dio-hud-multi-command-backdrop" cx="${formatSvgNumber(center.x)}" cy="${formatSvgNumber(center.y)}" r="${formatSvgNumber(backdropRadius)}" style="fill:url(#${gradientId})"></circle>`;

  const multiMenuOpen = uiState.multiCommandOpen;
  const radialOpen = uiState.radialOpen;
  const groupClasses = `dio-hud-multi-command-group${multiMenuOpen ? " is-open" : ""}${radialOpen ? " has-rolls-open" : ""}`;

  return `<div class="${groupClasses}" aria-hidden="false">
    <svg class="dio-hud-multi-command-segments" viewBox="0 0 440 440" aria-hidden="true"><defs>${defs.join("")}</defs>${centerBackdrop}${resourceMarkup}</svg>
    <button class="dio-hud-multi-command-center${multiMenuOpen ? " is-active" : ""}" type="button" data-command="toggle-multi-command" aria-expanded="${multiMenuOpen}" aria-label="${escapeHTML(localize("DIOHUD.Roll.Title"))}" style="left:${formatSvgNumber(center.x)}px;top:${formatSvgNumber(center.y)}px">
      <i class="dio-hud-multi-command-shadow fa-solid fa-dice-d20" aria-hidden="true"></i>
      <i class="dio-hud-multi-command-main fa-solid fa-dice-d20" aria-hidden="true"></i>
    </button>
    <div class="dio-hud-multi-command-children">
      <button class="dio-hud-corner-button dio-hud-state-button dio-hud-button-with-backdrop dio-hud-multi-native-child" type="button"
        data-command="initiative"
        data-hover-label="${escapeHTML(localize("DIOHUD.Initiative"))}"
        aria-label="${escapeHTML(localize("DIOHUD.Initiative"))}"
        style="left:${formatSvgNumber(positions.initiative.x)}px;top:${formatSvgNumber(positions.initiative.y)}px">
        ${controlD20BackdropMarkup("dio-hud-control-backdrop-inline")}
        <i class="fa-solid fa-dice-d20"></i>
      </button>
      <button class="dio-hud-status-trigger dio-hud-button-with-backdrop dio-hud-multi-native-child${uiState.statusMenu ? " is-active" : ""}" type="button"
        data-command="toggle-status-menu" aria-expanded="${uiState.statusMenu}"
        data-hover-label="${escapeHTML(localize("DIOHUD.Status.Title"))}"
        aria-label="${escapeHTML(localize("DIOHUD.Status.Title"))}"
        style="left:${formatSvgNumber(positions.status.x)}px;top:${formatSvgNumber(positions.status.y)}px">
        <i class="fa-solid fa-person" aria-hidden="true"></i>
      </button>
      <button class="dio-hud-corner-button dio-hud-roll-launcher dio-hud-button-with-backdrop dio-hud-multi-native-child${radialOpen || uiState.rollPanel ? " is-active" : ""}" type="button" data-command="toggle-radial"
        aria-expanded="${radialOpen}"
        data-hover-label="${escapeHTML(localize("DIOHUD.Roll.Title"))}"
        aria-label="${escapeHTML(localize("DIOHUD.Roll.Title"))}"
        style="left:${formatSvgNumber(positions.rolls.x)}px;top:${formatSvgNumber(positions.rolls.y)}px">
        ${controlD20BackdropMarkup("dio-hud-control-backdrop-inline")}
        <i class="fa-solid fa-dice-d20"></i>
      </button>
    </div>
    <div class="dio-hud-radial dio-hud-multi-native-roll-radial ${radialOpen ? "is-open" : ""}" style="left:${formatSvgNumber(positions.rolls.x)}px;top:${formatSvgNumber(positions.rolls.y)}px">
      <button type="button" data-command="open-rolls" data-roll-panel="abilities" class="dio-hud-radial-abilities dio-hud-control-tooltip${uiState.rollPanel === "abilities" ? " is-active" : ""}" aria-expanded="${uiState.rollPanel === "abilities"}" data-hover-label="${escapeHTML(localize("DIOHUD.Roll.AbilitiesTooltip"))}" aria-label="${escapeHTML(localize("DIOHUD.Roll.AbilitiesTooltip"))}">${radialChildBackdropMarkup(settings, `multi-${total}-abilities`)}<i class="fa-solid fa-dice-d20"></i><b>Х</b></button>
      <button type="button" data-command="open-rolls" data-roll-panel="skills" class="dio-hud-radial-skills dio-hud-control-tooltip${uiState.rollPanel === "skills" ? " is-active" : ""}" aria-expanded="${uiState.rollPanel === "skills"}" data-hover-label="${escapeHTML(localize("DIOHUD.Roll.SkillsTools"))}" aria-label="${escapeHTML(localize("DIOHUD.Roll.SkillsTools"))}">${radialChildBackdropMarkup(settings, `multi-${total}-skills`)}<i class="fa-solid fa-dice-d20"></i><b>Н</b></button>
    </div>
  </div>`;
}

function renderMultiGroupReturnButton() {
  const label = localize("DIOHUD.MultiToken.ReturnGroup");
  return `<div class="dio-hud-multi-command-group dio-hud-multi-return-group">
    <button class="dio-hud-multi-command-center dio-hud-multi-return-center dio-hud-control-tooltip" type="button" data-command="exit-multi-focus" data-hover-label="${escapeHTML(label)}" aria-label="${escapeHTML(label)}" style="left:220px;top:220px">
      <span class="dio-hud-multi-return-arrow" aria-hidden="true"></span>
      <i class="fa-solid fa-users dio-hud-multi-return-main" aria-hidden="true"></i>
    </button>
  </div>`;
}

function renderMultiStatusDecoration(tokens = [], settings = WORLD_LAYOUT_DEFAULTS) {
  const total = collectionContents(tokens).filter(token => token?.actor).length;
  if (total < 2) return "";

  // Multi-token mode keeps the complete thin/thick corner-arc framework visible
  // at all six vertices, but intentionally omits every solid corner cone.
  return renderSymmetricCornerConeBackings(settings);
}

function pointAlongLine(start, end, distance) {
  const dx = Number(end?.x ?? 0) - Number(start?.x ?? 0);
  const dy = Number(end?.y ?? 0) - Number(start?.y ?? 0);
  const length = Math.hypot(dx, dy) || 1;
  const scale = Math.max(0, Number(distance) || 0) / length;
  return {
    x: Number(start?.x ?? 0) + (dx * scale),
    y: Number(start?.y ?? 0) + (dy * scale)
  };
}

const HUD_CORNER_LAYOUT = Object.freeze([
  Object.freeze({ outerRadius: 50, innerRadius: 45, frontRadius: 40, frontShift: 6, outerStroke: 1.15, innerStroke: 2.3, solidMode: "translate" }),
  Object.freeze({ outerRadius: 55, innerRadius: 50, frontRadius: 45, frontShift: 6, outerStroke: 1.15, innerStroke: 2.3, solidMode: "translate" }),
  Object.freeze({ outerRadius: 60, innerRadius: 55, frontRadius: 50, frontShift: 6, outerStroke: 1.15, innerStroke: 2.3, solidMode: "translate" }),
  Object.freeze({ outerRadius: 62.62840909090905, innerRadius: 56.62840909090905, frontRadius: 40, frontShift: 6, outerStroke: 1.15, innerStroke: 2.3, solidMode: "translate" }),
  Object.freeze({ outerRadius: 60, innerRadius: 55, frontRadius: 50, frontShift: 6, outerStroke: 1.15, innerStroke: 2.3, solidMode: "translate" }),
  Object.freeze({ outerRadius: 55, innerRadius: 50, frontRadius: 45, frontShift: 6, outerStroke: 1.15, innerStroke: 2.3, solidMode: "translate" })
]);

const HUD_CONTROL_LAYOUT = Object.freeze({
  status: Object.freeze({ x: 220, y: 35, width: 30, height: 30, iconSize: 21 }),
  upperLeft: Object.freeze({ x: 73, y: 125.5, width: 30, height: 30, iconSize: 27 }),
  upperRight: Object.freeze({ x: 367, y: 125.5, width: 30, height: 30, iconSize: 27 }),
  mainHand: Object.freeze({ x: 72, y: 315, width: 53, height: 76, iconSize: 25 }),
  offHand: Object.freeze({ x: 368, y: 315, width: 53, height: 76, iconSize: 25 })
});

const HUD_ITEM_IMAGE_LAYOUT = Object.freeze({
  scale: 1,
  offsetX: 0,
  offsetY: 0,
  clipToCone: true
});

function cornerConeGeometry(index) {
  return HUD_CORNER_LAYOUT[index] ?? HUD_CORNER_LAYOUT[0];
}

const PORTRAIT_HEX_VERTICES = Object.freeze([
  Object.freeze({ x: 220, y: 18 }),
  Object.freeze({ x: 386, y: 115 }),
  Object.freeze({ x: 386, y: 325 }),
  Object.freeze({ x: 220, y: 422 }),
  Object.freeze({ x: 54, y: 325 }),
  Object.freeze({ x: 54, y: 115 })
]);

function coneUnitVector(from, to) {
  const dx = Number(to?.x ?? 0) - Number(from?.x ?? 0);
  const dy = Number(to?.y ?? 0) - Number(from?.y ?? 0);
  const length = Math.hypot(dx, dy) || 1;
  return { x: dx / length, y: dy / length };
}

function coneMinorArcSweep(apex, startRayPoint, endRayPoint) {
  const start = Math.atan2(startRayPoint.y - apex.y, startRayPoint.x - apex.x);
  const end = Math.atan2(endRayPoint.y - apex.y, endRayPoint.x - apex.x);
  const positiveDelta = ((end - start) % (Math.PI * 2) + (Math.PI * 2)) % (Math.PI * 2);
  return positiveDelta <= Math.PI ? 1 : 0;
}

function cornerConeArcPath(apex, startRayPoint, endRayPoint, radius) {
  const startPoint = pointAlongLine(apex, startRayPoint, radius);
  const endPoint = pointAlongLine(apex, endRayPoint, radius);
  const sweep = coneMinorArcSweep(apex, startRayPoint, endRayPoint);
  return [
    `M ${formatSvgNumber(startPoint.x)} ${formatSvgNumber(startPoint.y)}`,
    `A ${formatSvgNumber(radius)} ${formatSvgNumber(radius)} 0 0 ${sweep} ${formatSvgNumber(endPoint.x)} ${formatSvgNumber(endPoint.y)}`
  ].join(' ');
}

function cornerConeSectorPath(apex, startRayPoint, endRayPoint, radius) {
  const startPoint = pointAlongLine(apex, startRayPoint, radius);
  const endPoint = pointAlongLine(apex, endRayPoint, radius);
  const sweep = coneMinorArcSweep(apex, startRayPoint, endRayPoint);
  return [
    `M ${formatSvgNumber(apex.x)} ${formatSvgNumber(apex.y)}`,
    `L ${formatSvgNumber(startPoint.x)} ${formatSvgNumber(startPoint.y)}`,
    `A ${formatSvgNumber(radius)} ${formatSvgNumber(radius)} 0 0 ${sweep} ${formatSvgNumber(endPoint.x)} ${formatSvgNumber(endPoint.y)}`,
    'Z'
  ].join(' ');
}

function cornerConeShiftedApexSectorPath(apex, startRayPoint, endRayPoint, radius, outward, shift) {
  const shiftedApex = {
    x: apex.x + (outward.x * shift),
    y: apex.y + (outward.y * shift)
  };
  const startPoint = pointAlongLine(apex, startRayPoint, radius);
  const endPoint = pointAlongLine(apex, endRayPoint, radius);
  const sweep = coneMinorArcSweep(apex, startRayPoint, endRayPoint);
  return [
    `M ${formatSvgNumber(shiftedApex.x)} ${formatSvgNumber(shiftedApex.y)}`,
    `L ${formatSvgNumber(startPoint.x)} ${formatSvgNumber(startPoint.y)}`,
    `A ${formatSvgNumber(radius)} ${formatSvgNumber(radius)} 0 0 ${sweep} ${formatSvgNumber(endPoint.x)} ${formatSvgNumber(endPoint.y)}`,
    'Z'
  ].join(' ');
}

function cornerConeSpec(index) {
  const count = PORTRAIT_HEX_VERTICES.length;
  const apex = PORTRAIT_HEX_VERTICES[index];
  const previous = PORTRAIT_HEX_VERTICES[(index + count - 1) % count];
  const next = PORTRAIT_HEX_VERTICES[(index + 1) % count];
  const previousUnit = coneUnitVector(apex, previous);
  const nextUnit = coneUnitVector(apex, next);
  const inwardX = previousUnit.x + nextUnit.x;
  const inwardY = previousUnit.y + nextUnit.y;
  const inwardLength = Math.hypot(inwardX, inwardY) || 1;
  return {
    apex,
    previous,
    next,
    outward: { x: -(inwardX / inwardLength), y: -(inwardY / inwardLength) }
  };
}

function cornerPresetColor(settings, index, part) {
  const corner = Math.max(1, Math.min(6, Number(index) + 1));
  const suffix = part === "outer" ? "OuterColor" : part === "inner" ? "InnerColor" : "SolidColor";
  const key = `corner${corner}${suffix}`;
  return normalizeHexColor(settings?.[key], WORLD_LAYOUT_DEFAULTS[key] ?? "#b99a62");
}

function coneGradientCurve(t, sharpnessPercent) {
  const x = Math.max(0, Math.min(1, Number(t) || 0));
  const sharpness = Math.max(0, Math.min(1, (Number(sharpnessPercent) || 0) / 100));

  // Low sharpness must look like a feathered cinematic mask rather than a short
  // S-curve.  A cosine ease has a long, soft shoulder at both ends.  Increasing
  // sharpness progressively blends toward a normalized logistic transition.
  const feather = 0.5 - (0.5 * Math.cos(Math.PI * x));
  if (sharpness <= 0.0001) return feather;

  const k = 2 + (26 * sharpness);
  const logistic = value => 1 / (1 + Math.exp(-k * (value - 0.5)));
  const low = logistic(0);
  const high = logistic(1);
  const hard = Math.max(0, Math.min(1, (logistic(x) - low) / Math.max(0.000001, high - low)));
  return Math.max(0, Math.min(1, feather + ((hard - feather) * sharpness)));
}

function coneGradientStopData(settings = WORLD_LAYOUT_DEFAULTS) {
  const startPx = clampNumber(settings?.coneGradientStart, 0, 220, 0);
  const endPx = Math.max(startPx, clampNumber(settings?.coneOpaqueStart, 0, 220, 0));
  const sharpness = clampNumber(settings?.coneGradientSharpness, 0, 100, 0);
  const direction = String(settings?.coneGradientDirection ?? WORLD_LAYOUT_DEFAULTS.coneGradientDirection) === "outward" ? "outward" : "inward";

  // Boundaries are returned in absolute HUD pixels.  The SVG gradient later uses
  // gradientUnits=userSpaceOnUse, so 30 -> 100 is a real 70 px feather regardless
  // of whether a particular corner's original solid cone radius is 40, 45 or 50 px.
  if (endPx <= 0.0001) return [{ offset: 0, alpha: 1 }, { offset: 1, alpha: 1 }];

  const stops = [{ offset: 0, alpha: 0 }];
  if (startPx > 0) stops.push({ offset: startPx, alpha: 0 });

  if (endPx <= startPx + 0.0001) {
    stops.push({ offset: startPx, alpha: 0 }, { offset: startPx, alpha: 1 });
  } else {
    const samples = 48;
    for (let index = 1; index < samples; index += 1) {
      const t = index / samples;
      stops.push({
        offset: startPx + ((endPx - startPx) * t),
        alpha: coneGradientCurve(t, sharpness)
      });
    }
    stops.push({ offset: endPx, alpha: 1 });
  }

  // Direction is named by the direction in which the fade travels:
  // inward  = opaque at the apex -> transparent toward the HUD centre
  // outward = transparent at the apex -> opaque toward the HUD centre
  return direction === "inward" ? stops.map(stop => ({ ...stop, alpha: 1 - stop.alpha })) : stops;
}

function coneGradientStopMarkup(settings = WORLD_LAYOUT_DEFAULTS, gradientRadius = 1) {
  const radius = Math.max(0.0001, Number(gradientRadius) || 1);
  return coneGradientStopData(settings).map(stop => {
    const percent = Math.max(0, Math.min(100, (Number(stop.offset) / radius) * 100));
    return `<stop offset="${formatSvgNumber(percent)}%" stop-color="white" stop-opacity="${formatSvgNumber(stop.alpha)}"></stop>`;
  }).join("");
}

function multiSectorGradientStopData(settings = WORLD_LAYOUT_DEFAULTS) {
  const startPx = clampNumber(settings?.multiSectorGradientStart, 0, 220, 0);
  const endPx = Math.max(startPx, clampNumber(settings?.multiSectorOpaqueStart, 0, 220, 0));
  const sharpness = clampNumber(settings?.multiSectorGradientSharpness, 0, 100, 0);
  const direction = String(settings?.multiSectorGradientDirection ?? WORLD_LAYOUT_DEFAULTS.multiSectorGradientDirection) === "outward" ? "outward" : "inward";

  if (endPx <= 0.0001) return [{ offset: 0, alpha: 1 }, { offset: 1, alpha: 1 }];

  const stops = [{ offset: 0, alpha: 0 }];
  if (startPx > 0) stops.push({ offset: startPx, alpha: 0 });

  if (endPx <= startPx + 0.0001) {
    stops.push({ offset: startPx, alpha: 0 }, { offset: startPx, alpha: 1 });
  } else {
    const samples = 48;
    for (let index = 1; index < samples; index += 1) {
      const t = index / samples;
      stops.push({
        offset: startPx + ((endPx - startPx) * t),
        alpha: coneGradientCurve(t, sharpness)
      });
    }
    stops.push({ offset: endPx, alpha: 1 });
  }

  return direction === "inward" ? stops.map(stop => ({ ...stop, alpha: 1 - stop.alpha })) : stops;
}

function multiSectorGradientStopMarkup(settings = WORLD_LAYOUT_DEFAULTS, gradientRadius = 1, color = "#6D4B27") {
  const radius = Math.max(0.0001, Number(gradientRadius) || 1);
  const stopColor = normalizeHexColor(color, WORLD_LAYOUT_DEFAULTS.multiSectorColor);
  return multiSectorGradientStopData(settings).map(stop => {
    const percent = Math.max(0, Math.min(100, (Number(stop.offset) / radius) * 100));
    return `<stop offset="${formatSvgNumber(percent)}%" stop-color="${escapeHTML(stopColor)}" stop-opacity="${formatSvgNumber(stop.alpha)}"></stop>`;
  }).join("");
}

function renderSymmetricCornerConeBackings(settings = WORLD_LAYOUT_DEFAULTS, indices = null) {
  const cornerIndices = Array.isArray(indices)
    ? indices.map(index => Math.max(0, Math.min(PORTRAIT_HEX_VERTICES.length - 1, Number(index) || 0)))
    : PORTRAIT_HEX_VERTICES.map((_, index) => index);
  const groups = cornerIndices.map(index => {
    const { innerRadius, outerRadius, outerStroke, innerStroke } = cornerConeGeometry(index);
    const { apex, previous, next } = cornerConeSpec(index);
    // Both arc endpoints and the SVG radius are derived from the same radius
    // around the real corner apex. This keeps the visible curvature genuinely
    // concentric instead of merely moving a pre-shaped curve.
    const outerPath = cornerConeArcPath(apex, previous, next, outerRadius);
    const innerPath = cornerConeArcPath(apex, previous, next, innerRadius);
    const outerColor = cornerPresetColor(settings, index, "outer");
    const innerColor = cornerPresetColor(settings, index, "inner");
    return `<g class="dio-hud-corner-cone dio-hud-corner-cone-${index}">
      <path class="dio-hud-bottom-cone-outline" d="${outerPath}" stroke-width="${formatSvgNumber(outerStroke)}" style="stroke:${outerColor}"></path>
      <path class="dio-hud-bottom-cone-inner-line" d="${innerPath}" stroke-width="${formatSvgNumber(innerStroke)}" style="stroke:${innerColor}"></path>
    </g>`;
  }).join('');
  return `<svg class="dio-hud-corner-cones-backing" viewBox="0 0 440 440" aria-hidden="true" focusable="false">${groups}</svg>`;
}

function handItemImageMarkup(index, item, geometry, transform, blocked = false) {
  if (!item?.img || blocked) return "";
  const control = index === 4 ? HUD_CONTROL_LAYOUT.mainHand : index === 2 ? HUD_CONTROL_LAYOUT.offHand : null;
  if (!control) return "";

  const scale = Math.max(0.1, Number(HUD_ITEM_IMAGE_LAYOUT.scale) || 1);
  const width = control.width * scale;
  const height = control.height * scale;
  const x = control.x - (width / 2) + HUD_ITEM_IMAGE_LAYOUT.offsetX;
  const y = control.y - (height / 2) + HUD_ITEM_IMAGE_LAYOUT.offsetY;
  const clipId = `dio-hud-hand-item-clip-${index}`;
  const clipAttr = HUD_ITEM_IMAGE_LAYOUT.clipToCone ? ` clip-path="url(#${clipId})"` : "";
  const transformedClip = transform ? ` transform="${transform}"` : "";

  return `<defs><clipPath id="${clipId}" clipPathUnits="userSpaceOnUse"><path d="${geometry}"${transformedClip}></path></clipPath></defs>
    <image class="dio-hud-hand-item-image" href="${escapeHTML(item.img)}" x="${formatSvgNumber(x)}" y="${formatSvgNumber(y)}" width="${formatSvgNumber(width)}" height="${formatSvgNumber(height)}" preserveAspectRatio="xMidYMid slice"${clipAttr}></image>`;
}

function renderSymmetricCornerConeFronts(mainItem = null, offItem = null, offBlocked = false, settings = WORLD_LAYOUT_DEFAULTS, indices = null, className = "") {
  const fadeStart = clampNumber(settings?.coneGradientStart, 0, 220, 0);
  const fadeEnd = Math.max(fadeStart, clampNumber(settings?.coneOpaqueStart, 0, 220, 0));
  const maskEnabled = fadeEnd > 0.0001;
  const direction = String(settings?.coneGradientDirection ?? WORLD_LAYOUT_DEFAULTS.coneGradientDirection) === "outward" ? "outward" : "inward";
  const defs = [];

  const cornerIndices = Array.isArray(indices)
    ? indices.map(index => Math.max(0, Math.min(PORTRAIT_HEX_VERTICES.length - 1, Number(index) || 0)))
    : PORTRAIT_HEX_VERTICES.map((_, index) => index);
  const groups = cornerIndices.map(index => {
    const { frontRadius, frontShift, solidMode } = cornerConeGeometry(index);
    const { apex, previous, next, outward } = cornerConeSpec(index);
    let itemClipPath;
    let fillPath;
    let transform = "";
    let gradientApex = { ...apex };

    if (solidMode === "apexOnly") {
      itemClipPath = cornerConeShiftedApexSectorPath(apex, previous, next, frontRadius, outward, frontShift);
      fillPath = itemClipPath;
      gradientApex = {
        x: apex.x + (outward.x * frontShift),
        y: apex.y + (outward.y * frontShift)
      };
    } else {
      itemClipPath = cornerConeSectorPath(apex, previous, next, frontRadius);
      const shiftX = outward.x * frontShift;
      const shiftY = outward.y * frontShift;
      transform = `translate(${formatSvgNumber(shiftX)} ${formatSvgNumber(shiftY)})`;
      gradientApex = { x: apex.x + shiftX, y: apex.y + shiftY };
    }

    // For the commonly wanted "opaque at the vertex -> dissolve inward" direction,
    // the coloured carrier is allowed to continue past the old solid-cone arc all the
    // way to the requested fade end.  Because alpha reaches zero there, this extends
    // the softness without creating a new visible hard edge.  The item image itself
    // remains clipped to the original solid-cone geometry.
    const carrierRadius = maskEnabled && direction === "inward"
      ? Math.max(frontRadius, fadeEnd)
      : frontRadius;

    if (carrierRadius > frontRadius + 0.0001) {
      if (solidMode === "apexOnly") {
        fillPath = cornerConeShiftedApexSectorPath(apex, previous, next, carrierRadius, outward, frontShift);
      } else {
        fillPath = cornerConeSectorPath(apex, previous, next, carrierRadius);
      }
    }

    const solidColor = cornerPresetColor(settings, index, "solid");
    let maskAttr = "";
    if (maskEnabled) {
      const gradientId = `dio-hud-cone-opacity-gradient-${index}`;
      const maskId = `dio-hud-cone-opacity-mask-${index}`;
      const gradientRadius = Math.max(frontRadius, fadeEnd, 0.0001);
      const gradientStops = coneGradientStopMarkup(settings, gradientRadius);
      defs.push(`<radialGradient id="${gradientId}" gradientUnits="userSpaceOnUse" cx="${formatSvgNumber(gradientApex.x)}" cy="${formatSvgNumber(gradientApex.y)}" r="${formatSvgNumber(gradientRadius)}" fx="${formatSvgNumber(gradientApex.x)}" fy="${formatSvgNumber(gradientApex.y)}">${gradientStops}</radialGradient>`);
      defs.push(`<mask id="${maskId}" maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse" x="-100" y="-100" width="640" height="640" style="mask-type:alpha"><rect x="-100" y="-100" width="640" height="640" fill="url(#${gradientId})"></rect></mask>`);
      maskAttr = ` mask="url(#${maskId})"`;
    }

    const item = index === 4 ? mainItem : index === 2 ? offItem : null;
    const itemMarkup = item ? handItemImageMarkup(index, item, itemClipPath, transform, index === 2 && offBlocked) : "";
    const transformAttr = transform ? ` transform="${transform}"` : "";
    return `<g class="dio-hud-corner-cone dio-hud-corner-cone-${index}">
      <path class="dio-hud-bottom-cone-fill" d="${fillPath}"${transformAttr}${maskAttr} style="fill:${solidColor}"></path>
      ${itemMarkup}
    </g>`;
  }).join('');
  return `<svg class="dio-hud-corner-cones-front${className ? ` ${escapeHTML(className)}` : ""}" viewBox="0 0 440 440" aria-hidden="true" focusable="false">${defs.length ? `<defs>${defs.join("")}</defs>` : ""}${groups}</svg>`;
}

function statAdjusterMarkup(actor, kind) {
  if (!kind || !canUseStatAdjuster(actor, kind) || uiState.statEditor !== kind) return "";
  const isHp = kind === "hp";
  const label = isHp ? localize("DIOHUD.HP") : localize("DIOHUD.SP");
  const value = escapeHTML(uiState.statAdjustValue || "1");
  return `<div class="dio-hud-stat-adjuster dio-hud-stat-adjuster-${kind}${isHp ? " has-temp-row" : ""}" data-stat-adjuster="${kind}" aria-label="${escapeHTML(label)}">
    ${isHp ? `<button type="button" class="dio-hud-stat-adjust-temp-down" data-stat-action="temp-down" data-icon-glow="▼" title="${escapeHTML(localize("DIOHUD.StatAdjust.TempDown"))}" aria-label="${escapeHTML(localize("DIOHUD.StatAdjust.TempDown"))}">▼</button>
    <button type="button" class="dio-hud-stat-adjust-temp-zero" data-stat-action="temp-zero" data-icon-glow="○" title="${escapeHTML(localize("DIOHUD.StatAdjust.TempZero"))}" aria-label="${escapeHTML(localize("DIOHUD.StatAdjust.TempZero"))}">○</button>
    <button type="button" class="dio-hud-stat-adjust-temp-up" data-stat-action="temp-up" data-icon-glow="▲" title="${escapeHTML(localize("DIOHUD.StatAdjust.TempUp"))}" aria-label="${escapeHTML(localize("DIOHUD.StatAdjust.TempUp"))}">▲</button>` : ""}
    <button type="button" class="dio-hud-stat-adjust-zero" data-stat-action="zero" data-icon-glow="○" title="${escapeHTML(localize("DIOHUD.StatAdjust.Zero"))}" aria-label="${escapeHTML(localize("DIOHUD.StatAdjust.Zero"))}">○</button>
    <button type="button" class="dio-hud-stat-adjust-down" data-stat-action="down" data-icon-glow="▼" title="${escapeHTML(localize("DIOHUD.StatAdjust.Down"))}" aria-label="${escapeHTML(localize("DIOHUD.StatAdjust.Down"))}">▼</button>
    <input type="number" inputmode="numeric" min="0" step="1" value="${value}" aria-label="${escapeHTML(localize("DIOHUD.StatAdjust.Amount"))}">
    <button type="button" class="dio-hud-stat-adjust-up" data-stat-action="up" data-icon-glow="▲" title="${escapeHTML(localize("DIOHUD.StatAdjust.Up"))}" aria-label="${escapeHTML(localize("DIOHUD.StatAdjust.Up"))}">▲</button>
    <button type="button" class="dio-hud-stat-adjust-full" data-stat-action="full" data-icon-glow="●" title="${escapeHTML(localize("DIOHUD.StatAdjust.Full"))}" aria-label="${escapeHTML(localize("DIOHUD.StatAdjust.Full"))}">●</button>
  </div>`;
}

function statAdjustmentSpec(actor, kind) {
  if (kind === "hp") {
    const hp = actor?.system?.attributes?.hp;
    if (!hp || hp.value == null || (hp.effectiveMax ?? hp.max) == null) return null;
    const value = Number(hp.value);
    const max = Number(hp.effectiveMax ?? hp.max);
    if (!Number.isFinite(value) || !Number.isFinite(max)) return null;
    return { path: "system.attributes.hp.value", value, max: Math.max(0, max) };
  }
  if (kind === "sp") {
    const magic = magicResource(actor);
    if (!magic.editablePath) return null;
    return {
      path: magic.editablePath,
      resource: magic,
      value: Number(magic.value ?? 0),
      max: Math.max(0, Number(magic.max ?? 0))
    };
  }
  return null;
}

function resourceActorCanWrite(actor) {
  return Boolean(actor && hudTargetCanExecute({ actor, tokenDocument: actor.isToken ? actor.token : null }));
}

function resourceSpecCanWrite(actor, spec) {
  if (!spec?.path || !Number.isFinite(spec.value) || !Number.isFinite(spec.max)) return false;
  const document = spec.resource?.document ?? actor;
  if (!document || typeof document.update !== "function" || (!game.user?.isGM && !document.isOwner)) return false;
  return document === actor || actor.items?.get?.(document.id) === document;
}

async function setHudResourceValue(actor, kind, rawValue, target = null) {
  const valid = () => canEditHudResourceValues(actor, kind) && resourceActorCanWrite(actor) &&
    (!target || (target.actor === actor && hudTargetCanExecute(target)));
  if (!valid()) return false;
  const captured = statAdjustmentSpec(actor, kind);
  if (!resourceSpecCanWrite(actor, captured) || rawValue == null || String(rawValue).trim() === "") return false;
  const value = Number(rawValue);
  if (!Number.isFinite(value)) return false;
  return queueActorLayoutOperation(actor, async () => {
    if (!valid()) return false;
    const spec = statAdjustmentSpec(actor, kind);
    if (!resourceSpecCanWrite(actor, spec) || spec.path !== captured.path ||
        spec.resource?.document !== captured.resource?.document) return false;
    const next = Math.max(0, Math.min(spec.max, Math.trunc(value)));
    if (next === spec.value) return true;
    if (spec.resource) return spellPointsResource.write(spec.resource, next);
    await actor.update({ [spec.path]: next });
    return true;
  });
}

async function adjustActorStat(actor, kind, action, amount = 0) {
  // The caller fixes the group at launch. Never re-evaluate the live HUD selection
  // when executing the next member's adjustment.
  if (!resourceActorCanWrite(actor) || (!game.user?.isGM && (!playerResourceKindAllowed(kind) || !moduleSetting("allowPlayerResourcePanel", false)))) return false;
  const numeric = Number(amount);
  if (!Number.isFinite(numeric) || numeric < 0) return false;
  const delta = Math.trunc(numeric);
  const spec = statAdjustmentSpec(actor, kind);
  if (!resourceSpecCanWrite(actor, spec)) return false;
  if (kind === "hp" && ["temp-down", "temp-zero", "temp-up"].includes(action)) {
    const hp = actor.system.attributes.hp;
    const currentTemp = Math.max(0, Math.trunc(Number(hp.temp ?? 0) || 0));
    let nextTemp = currentTemp;
    if (action === "temp-zero") nextTemp = 0;
    else if (action === "temp-down") nextTemp = currentTemp - delta;
    else if (action === "temp-up") nextTemp = currentTemp + delta;
    nextTemp = Math.max(0, Math.trunc(Number(nextTemp) || 0));
    if (!Number.isFinite(nextTemp)) return false;
    if (nextTemp !== currentTemp) await actor.update({ "system.attributes.hp.temp": nextTemp });
    return true;
  }
  // The arrow receives already-calculated damage, not a damage formula.
  // Consume temporary HP first, in one update, without applying resistance
  // a second time or changing the temporary maximum HP.
  if (kind === "hp" && action === "down") {
    const temp = Math.max(0, Number(actor.system.attributes.hp.temp ?? 0));
    if (!Number.isFinite(temp)) return false;
    const absorbed = Math.min(temp, delta);
    const nextHp = Math.max(0, Math.min(spec.max, spec.value - (delta - absorbed)));
    const changes = {};
    if (absorbed) changes["system.attributes.hp.temp"] = temp - absorbed;
    if (nextHp !== spec.value) changes[spec.path] = nextHp;
    if (Object.keys(changes).length) await actor.update(changes);
    return true;
  }
  let next = spec.value;
  if (action === "zero") next = 0;
  else if (action === "full") next = spec.max;
  else if (action === "down") next = spec.value - delta;
  else if (action === "up") next = spec.value + delta;
  else return false;
  next = Math.max(0, Math.min(spec.max, Math.trunc(next)));
  if (kind === "hp" && action === "zero") {
    if (spec.value !== 0 || Number(actor.system.attributes.hp.temp ?? 0) !== 0) {
      await actor.update({ [spec.path]: next, "system.attributes.hp.temp": 0 });
    }
    return true;
  }
  if (next === spec.value) return true;
  if (spec.resource) return spellPointsResource.write(spec.resource, next);
  await actor.update({ [spec.path]: next });
  return true;
}

function uniqueStatTargets(actor) {
  const targets = selectedTokenTargets(actor);
  const unique = new Map();
  for (const target of targets) {
    if (!target?.actor) continue;
    const key = target.actor.uuid ?? target.actor.id ?? target.actor;
    // Linked tokens can share one Actor document. Mutating the same Actor twice
    // would double the requested delta, so retain one token context per document.
    if (!unique.has(key)) unique.set(key, target);
  }
  return [...unique.values()];
}

async function runTargetSequence(targets, callback, errorLabel = "Multi-token action failed") {
  const snapshot = Array.from(targets ?? [], target => ({ ...target }));
  const results = [];
  for (const originalTarget of snapshot) {
    const target = { ...originalTarget, multiTokenOperation: snapshot.length > 1 };
    try {
      if (!hudTargetCanExecute(target)) {
        results.push({ status: "fulfilled", value: false });
        continue;
      }
      results.push({ status: "fulfilled", value: await callback(target) });
    } catch (reason) {
      results.push({ status: "rejected", reason });
      console.error(`${MODULE_ID} | ${errorLabel}`, target?.token?.id ?? target?.actor?.id ?? "unknown", reason);
    }
  }
  return results;
}

async function adjustSelectedActorStats(actor, kind, action, amount = 0) {
  if (!canUseStatAdjuster(actor, kind)) return;
  const targets = uniqueStatTargets(actor);
  if (!targets.length) return false;
  const captured = targets.map(target => ({ ...target, spec: statAdjustmentSpec(target.actor, kind) }));
  const execute = target => queueActorLayoutOperation(target.actor, () => {
    if (!hudTargetCanExecute(target)) return false;
    const spec = statAdjustmentSpec(target.actor, kind);
    if (!spec || spec.path !== target.spec?.path || spec.resource?.document !== target.spec?.resource?.document) return false;
    return adjustActorStat(target.actor, kind, action, amount);
  });
  if (captured.length === 1) return execute(captured[0]);
  return runTargetSequence(captured, execute, "Multi-token stat adjustment failed");
}

function normalizedRemoteRollEvent(_event = null) {
  // Shift is the delegation gesture owned by Dio Combat HUD. A synthetic event
  // without a real DOM target is unsafe for DnD5e's chat-origin lookup, so the
  // returned GM fallback intentionally uses the normal no-modifier dialog.
  return null;
}

function actorOwnerLevel(actor, user) {
  if (!actor || !user) return 0;
  try {
    const owner = CONST?.DOCUMENT_OWNERSHIP_LEVELS?.OWNER ?? 3;
    return actor.testUserPermission?.(user, owner) ? owner : 0;
  } catch (_error) {
    return 0;
  }
}

function activeRemoteRollOwner(actor) {
  if (!actor || !game.user?.isGM) return null;
  const users = collectionContents(game.users).filter(user => user?.active && !user.isGM && actorOwnerLevel(actor, user));
  if (!users.length) return null;
  // Prefer the player who has this Actor assigned as their Character, then use
  // a deterministic name/id ordering for shared ownership.
  users.sort((a, b) => {
    const aCharacter = a.character?.id === actor.id ? 0 : 1;
    const bCharacter = b.character?.id === actor.id ? 0 : 1;
    if (aCharacter !== bCharacter) return aCharacter - bCharacter;
    const byName = String(a.name ?? "").localeCompare(String(b.name ?? ""), game.i18n?.lang);
    return byName || String(a.id ?? "").localeCompare(String(b.id ?? ""));
  });
  return users[0] ?? null;
}

function tokenDocumentForRemoteRoll(token) {
  if (!token) return null;
  if (token.documentName === "Token") return token;
  return token.document?.documentName === "Token" ? token.document : null;
}

function remoteRollTargetReference(actor, token = null) {
  const tokenDocument = tokenDocumentForRemoteRoll(token);
  return {
    actorId: actor?.id ?? null,
    actorUuid: actor?.uuid ?? null,
    sceneId: tokenDocument?.parent?.id ?? tokenDocument?.scene?.id ?? null,
    tokenId: tokenDocument?.id ?? null,
    tokenUuid: tokenDocument?.uuid ?? null
  };
}

async function resolveRemoteRollTarget(data = {}) {
  const unavailable = { actor: null, token: null, tokenDocument: null };
  let tokenDocument = null;
  if (data.sceneId || data.tokenId || data.tokenUuid) {
    // A deleted or inaccessible synthetic Token must never become its base Actor.
    if (data.sceneId && data.tokenId) {
      tokenDocument = game.scenes?.get?.(data.sceneId)?.tokens?.get?.(data.tokenId) ?? null;
    } else if (data.tokenUuid && typeof globalThis.fromUuid === "function") {
      try { tokenDocument = await globalThis.fromUuid(data.tokenUuid); }
      catch (_error) { return unavailable; }
    }
    const actor = tokenDocument?.actor;
    if (!actor || (data.tokenUuid && tokenDocument.uuid !== data.tokenUuid) ||
        (data.actorUuid && actor.uuid !== data.actorUuid) || (data.actorId && actor.id !== data.actorId)) return unavailable;
    return { actor, token: tokenDocument.object ?? null, tokenDocument };
  }
  let actor = data.actorId ? game.actors?.get?.(data.actorId) ?? null : null;
  if (!actor && data.actorUuid && typeof globalThis.fromUuid === "function") {
    try { actor = await globalThis.fromUuid(data.actorUuid); }
    catch (_error) { return unavailable; }
  }
  if (!actor || actor.isToken || (data.actorUuid && actor.uuid !== data.actorUuid)) return unavailable;
  return { actor, token: null, tokenDocument: null };
}

function remoteRollResultCompleted(result) {
  if (Array.isArray(result)) return result.length > 0;
  return result !== null && result !== undefined && result !== false;
}

async function executeRemoteRollDescriptor(actor, token, roll = {}, tokenDocument = null) {
  if (!actor) return false;
  switch (roll.kind) {
    case "death-save": {
      const result = await actor.rollDeathSave?.({ event: null });
      return remoteRollResultCompleted(result);
    }
    case "ability": {
      const result = await rollAbility(actor, roll.ability, false, null);
      return remoteRollResultCompleted(result);
    }
    case "save": {
      const result = await rollAbility(actor, roll.ability, true, null);
      return remoteRollResultCompleted(result);
    }
    case "skill": {
      const result = await rollSkill(actor, roll.skill, null);
      return remoteRollResultCompleted(result);
    }
    case "tool": {
      const result = await rollToolProficiency(actor, roll.tool, null);
      return remoteRollResultCompleted(result);
    }
    case "initiative": {
      if (roll.combatId || roll.combatantId) {
        const combat = game.combats?.get?.(roll.combatId);
        const combatant = combat?.combatants?.get?.(roll.combatantId);
        if (!combat || !combatant) return false;
        const target = { actor, token, tokenDocument, combat, combatant };
        return remoteRollResultCompleted(await rollInitiative(actor, token, null, { target, combat, combatant }));
      }
      const result = await rollInitiative(actor, token, null, { target: { actor, token, tokenDocument } });
      return remoteRollResultCompleted(result);
    }
    default:
      return false;
  }
}

async function handleSocketlibRemoteOwnerRoll(payload = {}) {
  const requester = game.users?.get?.(payload.requesterId);
  if (!requester?.active || !requester.isGM) return { status: "unavailable" };

  const { actor, token, tokenDocument } = await resolveRemoteRollTarget(payload.target ?? {});
  const owner = CONST?.DOCUMENT_OWNERSHIP_LEVELS?.OWNER ?? 3;
  if (!actor?.testUserPermission?.(game.user, owner)) return { status: "unavailable" };

  try {
    const rolled = await executeRemoteRollDescriptor(actor, token, payload.roll ?? {}, tokenDocument);
    return { status: rolled ? "rolled" : "cancelled" };
  } catch (error) {
    console.error(`${MODULE_ID} | SocketLib remote owner roll failed`, error);
    return { status: "failed" };
  }
}

function remoteRollModuleSocketEnabled() {
  return game.modules?.get?.(MODULE_ID)?.socket === true;
}

function remoteRollSocketlibApi() {
  try {
    if (globalThis.socketlib?.registerModule) return globalThis.socketlib;
    if (typeof window !== "undefined" && window.socketlib?.registerModule) return window.socketlib;
  } catch (_error) {}
  return null;
}

function registerRemoteRollSocketlib() {
  if (remoteRollSocketlibRegistered) return remoteRollSocketlib;
  // SocketLib explicitly requires function registration from socketlib.ready.
  // Registering during Foundry init can leave a half-created local socket and
  // prevent the later ready hook from registering the handler on every client.
  if (!remoteRollSocketlibReady) return null;
  if (!remoteRollModuleSocketEnabled()) return null;
  const api = remoteRollSocketlibApi();
  if (!api?.registerModule) return null;
  try {
    remoteRollSocketlib = api.registerModule(MODULE_ID);
    remoteRollSocketlib.register("remoteOwnerRoll", handleSocketlibRemoteOwnerRoll);
    remoteRollSocketlibRegistered = true;
    console.debug(`${MODULE_ID} | Remote roll SocketLib transport ready for user ${game.user?.id ?? "unknown"}`);
  } catch (error) {
    console.warn(`${MODULE_ID} | SocketLib remote-roll registration failed`, error);
    remoteRollSocketlib = null;
    remoteRollSocketlibRegistered = false;
  }
  return remoteRollSocketlib;
}

function registerRemoteRollNativeSocket() {
  if (remoteRollNativeSocketRegistered) return true;
  if (!remoteRollModuleSocketEnabled()) return false;
  if (!game.socket?.on) return false;
  game.socket.on(REMOTE_ROLL_SOCKET, handleRemoteRollSocket);
  remoteRollNativeSocketRegistered = true;
  console.debug(`${MODULE_ID} | Remote roll native socket transport ready for user ${game.user?.id ?? "unknown"}`);
  return true;
}

function emitRemoteRollSocket(payload) {
  try { game.socket?.emit?.(REMOTE_ROLL_SOCKET, payload); }
  catch (error) { console.error(`${MODULE_ID} | Remote roll socket emit failed`, error); }
}

async function handleRemoteRollRequest(message) {
  if (message?.type !== REMOTE_ROLL_REQUEST_TYPE) return;
  if (String(message.recipientId ?? "") !== String(game.user?.id ?? "")) return;
  const requester = game.users?.get?.(message.requesterId);
  if (!requester?.active || !requester.isGM) return;

  const { actor, token, tokenDocument } = await resolveRemoteRollTarget(message.target ?? {});
  const owner = CONST?.DOCUMENT_OWNERSHIP_LEVELS?.OWNER ?? 3;
  if (!actor?.testUserPermission?.(game.user, owner)) {
    emitRemoteRollSocket({
      type: REMOTE_ROLL_RESPONSE_TYPE,
      requestId: message.requestId,
      requesterId: message.requesterId,
      responderId: game.user.id,
      status: "unavailable"
    });
    return;
  }

  // Acknowledge before opening a modal dialog. This lets the GM distinguish an
  // active player who is currently deciding from a client that never received
  // the request (for example while still loading the world).
  emitRemoteRollSocket({
    type: REMOTE_ROLL_RESPONSE_TYPE,
    requestId: message.requestId,
    requesterId: message.requesterId,
    responderId: game.user.id,
    status: "accepted"
  });

  let status = "cancelled";
  try {
    status = await executeRemoteRollDescriptor(actor, token, message.roll ?? {}, tokenDocument) ? "rolled" : "cancelled";
  } catch (error) {
    console.error(`${MODULE_ID} | Remote owner roll failed`, error);
    status = "failed";
  }
  emitRemoteRollSocket({
    type: REMOTE_ROLL_RESPONSE_TYPE,
    requestId: message.requestId,
    requesterId: message.requesterId,
    responderId: game.user.id,
    status
  });
}

function handleRemoteRollResponse(message) {
  if (message?.type !== REMOTE_ROLL_RESPONSE_TYPE) return;
  if (String(message.requesterId ?? "") !== String(game.user?.id ?? "")) return;
  const pending = remoteRollRequests.get(message.requestId);
  if (!pending || String(pending.ownerId) !== String(message.responderId ?? "")) return;
  if (message.status === "accepted") {
    pending.accepted = true;
    if (pending.ackTimer) clearTimeout(pending.ackTimer);
    pending.ackTimer = null;
    return;
  }
  pending.finish({ status: message.status ?? "failed" });
}

function handleRemoteRollSocket(message) {
  if (message?.type === REMOTE_ROLL_REQUEST_TYPE) return void handleRemoteRollRequest(message);
  if (message?.type === REMOTE_ROLL_RESPONSE_TYPE) handleRemoteRollResponse(message);
}

function requestRemoteOwnerRollNative(owner, target, roll) {
  return new Promise(resolve => {
    const requestId = foundry.utils.randomID();
    let settled = false;
    let presenceTimer = null;
    let ackTimer = null;
    const pending = { ownerId: owner.id, accepted: false, ackTimer: null, finish: null };
    const finish = result => {
      if (settled) return;
      settled = true;
      if (presenceTimer) clearInterval(presenceTimer);
      if (ackTimer) clearTimeout(ackTimer);
      remoteRollRequests.delete(requestId);
      resolve(result);
    };
    pending.finish = finish;
    remoteRollRequests.set(requestId, pending);

    // An active user can still be loading and not have registered the module
    // socket handler yet. If no acknowledgement arrives, fall back locally.
    ackTimer = setTimeout(() => finish({ status: "unavailable" }), 2000);
    pending.ackTimer = ackTimer;

    // If the selected owner disconnects while their dialog is open, immediately
    // return control to the requesting GM instead of leaving the request stuck.
    presenceTimer = setInterval(() => {
      if (game.users?.get?.(owner.id)?.active) return;
      finish({ status: "offline" });
    }, 1000);

    emitRemoteRollSocket({
      type: REMOTE_ROLL_REQUEST_TYPE,
      requestId,
      requesterId: game.user.id,
      recipientId: owner.id,
      target: remoteRollTargetReference(target.actor, target.token ?? target.tokenDocument),
      roll
    });
  });
}

async function requestRemoteOwnerRoll(owner, target, roll) {
  if (!remoteRollModuleSocketEnabled()) {
    console.error(`${MODULE_ID} | Remote roll transport unavailable because the running world did not load module socket=true. Return to Setup or restart the world after installing this module version.`);
    return { status: "reload-required" };
  }
  const payload = {
    requesterId: game.user?.id,
    target: remoteRollTargetReference(target.actor, target.token ?? target.tokenDocument),
    roll
  };

  const socket = remoteRollSocketlibReady ? registerRemoteRollSocketlib() : null;
  if (socket?.executeAsUser) {
    try {
      const result = await socket.executeAsUser("remoteOwnerRoll", owner.id, payload);
      if (result && typeof result === "object") return result;
      return { status: result ? "rolled" : "cancelled" };
    } catch (error) {
      console.warn(`${MODULE_ID} | SocketLib executeAsUser failed; using native module socket fallback`, error);
    }
  }

  return requestRemoteOwnerRollNative(owner, target, roll);
}

function remoteRollDelegationRequested(event = null) {
  if (!game.user?.isGM) return false;
  if (event?.shiftKey) return true;
  try {
    const KeyboardManager = foundry?.helpers?.interaction?.KeyboardManager;
    const shift = KeyboardManager?.MODIFIER_KEYS?.SHIFT ?? "SHIFT";
    return Boolean(game.keyboard?.isModifierActive?.(shift));
  } catch (_error) {
    return false;
  }
}

async function runRollForTarget(target, roll, event, localRoll) {
  const delegate = remoteRollDelegationRequested(event);
  if (!hudTargetCanExecute(target)) return false;
  if (!delegate) return localRoll(event);

  const owner = activeRemoteRollOwner(target?.actor);
  if (!owner) return localRoll(normalizedRemoteRollEvent(event));

  const response = await requestRemoteOwnerRoll(owner, target, roll);
  if (response?.status === "rolled") return response;

  // Cancellation, permission loss, disconnect, or a remote error all return the
  // normal configuration dialog to the requesting GM for this same Actor.
  return hudTargetCanExecute(target) ? localRoll(normalizedRemoteRollEvent(event)) : false;
}

async function runSelectedTokenAction(actor, callback, { concurrent=false }={}) {
  const targets = selectedTokenTargets(actor);
  if (!targets.length) return;
  if (targets.length === 1) return hudTargetCanExecute(targets[0]) ? callback(targets[0]) : false;
  if (!concurrent) return runTargetSequence(targets, callback, "Multi-token action failed");

  // Delegated roll prompts are UI requests rather than state mutations. Start
  // every target immediately so an online player's open dialog cannot block
  // the next group member. Targets without an active owner therefore open on
  // the GM at once, while remote cancellations can independently fall back to
  // the GM later. Other multi-token operations remain deliberately sequential.
  const snapshot = Array.from(targets ?? []);
  const tasks = snapshot.map(originalTarget => {
    const target = { ...originalTarget, multiTokenOperation: snapshot.length > 1 };
    try {
      return Promise.resolve(hudTargetCanExecute(target) ? callback(target) : false);
    } catch (reason) {
      console.error(`${MODULE_ID} | Multi-token roll request failed`, target?.token?.id ?? target?.actor?.id ?? "unknown", reason);
      return Promise.reject(reason);
    }
  });
  return Promise.allSettled(tasks);
}

function initiativeCombatantCandidates(combat, target) {
  const { actor, token } = target ?? {};
  if (!combat || !actor) return [];
  if (target.combatant) return target.combat === combat && hudTargetCanExecute(target) ? [target.combatant] : [];
  const tokenDocument = target.tokenDocument ?? tokenDocumentForRemoteRoll(token);
  const sceneId = tokenDocument?.parent?.id ?? tokenDocument?.scene?.id;
  const matching = collectionContents(combat.combatants).filter(c => sameHudActor(c.actor, actor));
  if (token || tokenDocument) {
    // IDs are only unique inside their Scene. An equal tokenId in a different
    // Scene (or a combatant for the base Actor) is not this target.
    if (!tokenDocument?.id || !sceneId) return [];
    return matching.filter(c => c.tokenId === tokenDocument.id && c.sceneId === sceneId);
  }
  if (actor.isToken) return [];
  // An explicit Actor-only combatant wins. Otherwise only a unique existing
  // combatant (possibly off-scene) is unambiguous. Never choose the first.
  const actorOnly = matching.filter(c => !c.tokenId);
  return actorOnly.length ? actorOnly : matching;
}

async function ensureInitiativeCombatantContext(target) {
  const actor = target?.actor;
  if (!game.user?.isGM || !hudTargetCanExecute(target)) return null;
  const tokenDocument = tokenDocumentForRemoteRoll(target.token);
  const targetSceneId = tokenDocument?.parent?.id ?? tokenDocument?.scene?.id;
  if (target.token && (!tokenDocument?.id || !targetSceneId)) return null;

  let combat = game.combat ?? null;
  if (!combat) {
    const sceneId = targetSceneId ?? canvas?.scene?.id ?? game.scenes?.active?.id ?? null;
    if (!sceneId) return null;
    try {
      combat = await CONFIG.Combat.documentClass.create({ scene: sceneId, active: true });
    } catch (error) {
      console.warn(`${MODULE_ID} | Failed to create combat for initiative request`, error);
      return null;
    }
  }
  if (!hudTargetCanExecute(target) || game.combat !== combat) return null;
  const candidates = initiativeCombatantCandidates(combat, target);
  if (candidates.length > 1) return null;
  let combatant = candidates[0] ?? null;
  if (!combatant) {
    // Do not insert a Token from another Scene into a scene-bound encounter.
    if (tokenDocument && combat.scene?.id && combat.scene.id !== targetSceneId) return null;
    try {
      const created = await combat.createEmbeddedDocuments("Combatant", [{
        actorId: actor.id,
        ...(tokenDocument ? { tokenId: tokenDocument.id, sceneId: targetSceneId } : {}),
        name: String(actor.name ?? tokenDocument?.name ?? "")
      }]);
      combatant = created?.[0] ?? null;
    } catch (error) {
      console.warn(`${MODULE_ID} | Failed to create combatant for initiative request`, error);
      return null;
    }
  }
  if (!hudTargetCanExecute(target) || game.combat !== combat ||
      initiativeCombatantCandidates(combat, target).length !== 1 ||
      initiativeCombatantCandidates(combat, target)[0] !== combatant) return null;
  if (combatant && String(combatant.name ?? "") !== String(actor.name ?? "")) {
    try { await combatant.update({ name: String(actor.name ?? "") }); }
    catch (error) { console.warn(`${MODULE_ID} | Failed to update combatant name`, error); }
  }
  return combatant;
}

function initiativeEligibleTarget(target) {
  const hp = target?.actor?.system?.attributes?.hp ?? {};
  return Number(hp.value ?? 0) > 0;
}

async function rollSelectedInitiative(actor, _event = null) {
  const targets = selectedTokenTargets(actor);
  const eligibleTargets = targets.length <= 1 ? targets : targets.filter(initiativeEligibleTarget);
  if (!eligibleTargets.length) return;

  let launchCombat = targets[0]?.combat ?? game.combat ?? null;
  const runTarget = async target => {
    if (!hudTargetCanExecute(target) || (launchCombat && (target.combat ? target.combat !== launchCombat : game.combat !== launchCombat))) return false;
    const combatant = target.combatant ?? (game.user?.isGM
      ? await ensureInitiativeCombatantContext(target)
      : (() => {
          const candidates = initiativeCombatantCandidates(launchCombat, target);
          return candidates.length === 1 ? candidates[0] : null;
        })());
    launchCombat ??= game.combat ?? null;
    if (!combatant || !launchCombat || (!target.combat && game.combat !== launchCombat) ||
        !hudTargetCanExecute(target) ||
        initiativeCombatantCandidates(launchCombat, target).length !== 1 ||
        initiativeCombatantCandidates(launchCombat, target)[0] !== combatant) {
      ui.notifications?.warn(localize("DIOHUD.Unavailable"));
      return false;
    }

    // The existing group path uses native Combat.rollInitiative, addressed to
    // the validated Combatant rather than a placeable's combatant getter.
    if (targets.length > 1 && typeof launchCombat.rollInitiative === "function") {
      return launchCombat.rollInitiative([combatant.id]);
    }
    return rollInitiative(target.actor, target.token, null, { target, combat: launchCombat, combatant });
  };

  if (eligibleTargets.length === 1) return runTarget(eligibleTargets[0]);
  return runTargetSequence(eligibleTargets, runTarget, "Multi-token initiative failed");
}

async function rollSelectedDeathSave(actor, event = null) {
  return runSelectedTokenAction(actor, target => runRollForTarget(
    target,
    { kind: "death-save" },
    event,
    localEvent => target.actor?.rollDeathSave?.({ event: localEvent })
  ), { concurrent: remoteRollDelegationRequested(event) });
}

async function rollSelectedAbility(actor, ability, save = false, event = null) {
  return runSelectedTokenAction(actor, target => runRollForTarget(
    target,
    { kind: save ? "save" : "ability", ability },
    event,
    localEvent => rollAbility(target.actor, ability, save, localEvent)
  ), { concurrent: remoteRollDelegationRequested(event) });
}

async function rollSelectedSkill(actor, skill, event = null) {
  return runSelectedTokenAction(actor, target => runRollForTarget(
    target,
    { kind: "skill", skill },
    event,
    localEvent => rollSkill(target.actor, skill, localEvent)
  ), { concurrent: remoteRollDelegationRequested(event) });
}

async function rollSelectedTool(actor, tool, event = null) {
  return runSelectedTokenAction(actor, target => runRollForTarget(
    target,
    { kind: "tool", tool },
    event,
    localEvent => rollToolProficiency(target.actor, tool, localEvent)
  ), { concurrent: remoteRollDelegationRequested(event) });
}

function actorOwnedByAnyPlayer(actor) {
  if (!actor) return false;
  const ownerLevel = Number(CONST?.DOCUMENT_OWNERSHIP_LEVELS?.OWNER ?? 3);
  return collectionContents(game.users).some(user => !user?.isGM && Number(actor.getUserLevel?.(user) ?? 0) >= ownerLevel);
}

function actorPickerBlacklistNames() {
  const stored = moduleSetting("actorPickerBlacklist", ["Group Map"]);
  const values = Array.isArray(stored) ? stored : [];
  return [...new Set(values.map(value => String(value ?? "").trim()).filter(Boolean))];
}

function actorPickerEligible(actor) {
  if (!actor) return false;
  // DnD5e's GroupTemplate exposes system.isGroup for every multi-actor
  // collection model. This is the system-level semantic check and is more
  // reliable than relying on one document type property alone.
  if (actor.system?.isGroup === true) return false;
  const documentTypes = [
    actor?._source?.type,
    actor?.type,
    actor?.system?.constructor?._systemType
  ].map(value => String(value ?? "").trim().toLowerCase()).filter(Boolean);
  if (documentTypes.some(type => type === "group" || type === "encounter")) return false;

  // Picker blacklist is an exact full-name match after trimming whitespace.
  // It intentionally does not use substring, wildcard, or fuzzy matching.
  const actorName = String(actor.name ?? "").trim();
  return !actorPickerBlacklistNames().includes(actorName);
}

function recordRecentGMActor(actor) {
  if (!game.user?.isGM || !actor || actorOwnedByAnyPlayer(actor) || !actorPickerEligible(actor)) return recentGMActorWrite;
  recentGMActorWrite = recentGMActorWrite.then(async () => {
    const stored = moduleSetting("recentGMActorIds", []);
    const ids = Array.isArray(stored) ? stored.map(String) : [];
    const next = [String(actor.id), ...ids.filter(id => id !== String(actor.id))].slice(0, 50);
    try { await game.settings.set(MODULE_ID, "recentGMActorIds", next); }
    catch (error) { console.warn(`${MODULE_ID} | Failed to store recent GM actors`, error); }
  });
  return recentGMActorWrite;
}

function playerOwnedActors(user) {
  if (!user) return [];
  const ownerLevel = Number(CONST?.DOCUMENT_OWNERSHIP_LEVELS?.OWNER ?? 3);
  const actors = collectionContents(game.actors).filter(actor => {
    if (!actorPickerEligible(actor)) return false;
    if (Number(actor.getUserLevel?.(user) ?? 0) < ownerLevel) return false;
    return Boolean(game.user?.isGM || actor.testUserPermission?.(game.user, "OWNER"));
  });
  actors.sort((a, b) => {
    if (user.character?.id === a.id && user.character?.id !== b.id) return -1;
    if (user.character?.id === b.id && user.character?.id !== a.id) return 1;
    return String(a.name ?? "").localeCompare(String(b.name ?? ""), game.i18n?.lang);
  });
  return actors;
}

function gmRecentActors() {
  if (!game.user?.isGM) return [];
  const count = Math.max(1, Math.min(20, Math.trunc(Number(moduleSetting("actorPickerRecentCount", 5)) || 5)));
  const stored = moduleSetting("recentGMActorIds", []);
  const ids = Array.isArray(stored) ? stored : [];
  const actors = [];
  for (const id of ids) {
    const actor = game.actors?.get?.(String(id));
    if (!actor || actorOwnedByAnyPlayer(actor) || !actorPickerEligible(actor)) continue;
    actors.push(actor);
    if (actors.length >= count) break;
  }
  return actors;
}

function playerActorPickerCandidates(userId) {
  const user = game.users?.get?.(userId);
  if (!user) return [];
  return (user.isGM ? gmRecentActors() : playerOwnedActors(user)).filter(actorPickerEligible);
}

function closePlayerActorPicker() {
  stopPlayersActorButtonsFollow();
  if (playersActorButtonsState.geometryRaf) cancelAnimationFrame(playersActorButtonsState.geometryRaf);
  playersActorButtonsState.geometryRaf = 0;
  playerActorPickerState.element?.remove?.();
  playerActorPickerState.anchor?.classList?.remove?.("dio-hud-player-actor-anchor-active");
  playerActorPickerState.anchor?.removeAttribute?.("aria-expanded");
  playerActorPickerState.userId = null;
  playerActorPickerState.anchor = null;
  playerActorPickerState.element = null;
  playerActorPickerState.selectedActorIds.clear();
  playerActorPickerState.shiftSelecting = false;
}

async function activateActorPickerGroup(actorIds) {
  const actors = [...new Set(actorIds)].map(id => game.actors?.get?.(id))
    .filter(actor => actorPickerEligible(actor) && (game.user?.isGM || actor.isOwner));
  if (actors.length < 2) {
    if (actors[0]) openHudForActor(actors[0]);
    return false;
  }

  // Picker-created groups are Actor-backed rather than Canvas-selection-backed.
  // Any member which also has a Token on the active Scene automatically reuses
  // that live Token context; members from another Scene (or with no placed
  // Token at all) remain fully valid Actor participants for Actor-level HUD
  // operations.
  uiState.autoHudTokenId = null;
  uiState.autoHudCombatContext = null;
  uiState.startupIgnoreControlledTokens = true;
  mainHudSubsystem.captureStartupControlledTokens();
  clearPortraitSceneSelectionContext();
  cancelPortraitSingleClick();
  uiState.manualActorId = null;
  uiState.stickyCanvasGroupIds = [];
  uiState.manualGroupActorIds = actors.map(actor => String(actor.id));
  uiState.multiFocusTokenId = null;
  resetHudPopovers();
  uiState.actor = actors[0];
  uiState.lastActor = actors[0];
  uiState.token = actorSceneToken(actors[0]);
  scheduleRender();
  return true;
}

async function commitPlayerActorPickerShiftSelection() {
  if (!playerActorPickerState.shiftSelecting) return false;
  const actorIds = [...playerActorPickerState.selectedActorIds];
  closePlayerActorPicker();
  if (!actorIds.length) return false;
  if (actorIds.length === 1) {
    const actor = game.actors?.get?.(actorIds[0]);
    return openHudForActor(actor);
  }
  return await activateActorPickerGroup(actorIds);
}

function positionPlayerActorTiles(overlay, button) {
  if (!overlay || !button?.isConnected) return;
  const rect = button.getBoundingClientRect();
  // A square 1:1 CSS box plus the polygon below produces a true regular
  // pointy-top hexagon. Offset rows form a conventional honeycomb grid.
  const tileSize = 48;
  const visualHexWidth = tileSize * (Math.sqrt(3) / 2);
  const gap = 3;
  const columnStep = visualHexWidth + gap;
  const rowStep = (tileSize * 0.75) + gap;
  const rowSize = 4;
  const tiles = Array.from(overlay.querySelectorAll(".dio-hud-player-actor-tile-wrap"));
  const viewport = overlay.ownerDocument?.documentElement;
  const width = viewport?.clientWidth || Infinity;
  const height = viewport?.clientHeight || Infinity;
  const edge = 4;
  const clamp = (value, min, max) => Math.max(min, Math.min(value, max));
  const horizontal = extent => {
    const right = rect.right + 12;
    if (right + extent <= width - edge) return right;
    const left = rect.left - 12 - extent;
    if (left >= edge) return left;
    return clamp(right, edge, width - edge - extent);
  };
  const positions = tiles.map(tile => {
    const index = Number(tile.dataset.index ?? 0);
    const row = Math.floor(index / rowSize);
    const column = index % rowSize;
    return { tile, x: column * columnStep + (row % 2 ? columnStep * 0.5 : 0), y: -row * rowStep };
  });
  const extent = Math.max(tileSize, ...positions.map(position => position.x + tileSize));
  const rise = Math.max(0, ...positions.map(position => -position.y));
  const scroll = overlay.querySelector(".dio-hud-player-actor-scroll");
  const content = scroll?.firstElementChild;
  const overflow = Boolean(content && rise + tileSize > height - 2 * edge);
  if (scroll) {
    // Use a scrollable viewport only when the full honeycomb cannot fit.
    // The normal picker retains its transparent, non-intercepting overlay.
    const wasOverflow = scroll.classList.contains("is-overflow");
    const previousTop = scroll.scrollTop;
    scroll.classList.toggle("is-overflow", overflow);
    if (overflow) {
      // A small inset accommodates the focus glow. Reserve space for the
      // native scrollbar; never rely on a particular platform scrollbar width.
      const padding = 6;
      const scrollWidth = Math.min(width - 2 * edge, Math.ceil(extent) + 2 * padding + 20);
      const scrollHeight = height - 2 * edge;
      scroll.style.left = `${Math.round(horizontal(scrollWidth))}px`;
      scroll.style.top = `${edge}px`;
      scroll.style.width = `${scrollWidth}px`;
      scroll.style.height = `${scrollHeight}px`;
      content.style.width = `${Math.ceil(extent) + 2 * padding}px`;
      content.style.height = `${rise + tileSize + 2 * padding}px`;
      for (const { tile, x, y } of positions) {
        tile.style.left = `${Math.round(padding + x)}px`;
        tile.style.top = `${Math.round(padding + rise + y)}px`;
      }
      // Index zero is at the bottom, as in the ordinary upward-growing grid.
      // Keep scroll position across geometry refreshes and selection changes.
      scroll.scrollTop = wasOverflow ? previousTop : scroll.scrollHeight;
      return;
    }
  }
  const baseLeft = horizontal(extent);
  // Retain row alignment when the honeycomb fits; otherwise keep it visible.
  const baseTop = clamp(rect.top + ((rect.height - tileSize) / 2), edge + rise, height - edge - tileSize);
  for (const { tile, x, y } of positions) {
    tile.style.left = `${Math.round(baseLeft + x)}px`;
    tile.style.top = `${Math.round(baseTop + y)}px`;
  }
  const empty = overlay.querySelector(".dio-hud-player-actor-empty");
  if (empty) {
    empty.style.left = `${Math.round(horizontal(empty.offsetWidth))}px`;
    empty.style.top = `${Math.round(clamp(rect.top + ((rect.height - empty.offsetHeight) / 2), edge, height - edge - empty.offsetHeight))}px`;
  }
}

function togglePlayerActorPickerSelection(tile, actorId) {
  const id = String(actorId ?? "");
  if (!id || !tile) return false;
  const nextSelected = !playerActorPickerState.selectedActorIds.has(id);
  if (nextSelected) playerActorPickerState.selectedActorIds.add(id);
  else playerActorPickerState.selectedActorIds.delete(id);
  tile.classList.toggle("is-selected", nextSelected);
  tile.setAttribute("aria-pressed", nextSelected ? "true" : "false");
  return nextSelected;
}

function openPlayerActorPicker(anchor, userId) {
  if (!(anchor instanceof HTMLElement) || !userId) return;
  if (playerActorPickerState.userId === userId && playerActorPickerState.element) {
    closePlayerActorPicker();
    return;
  }
  closePlayerActorPicker();

  const actors = playerActorPickerCandidates(userId);
  const overlay = document.createElement("div");
  overlay.id = "dio-hud-player-actor-picker";
  overlay.className = "dio-hud-player-actor-picker";
  overlay.dataset.userId = userId;
  if (actors.length) {
    overlay.innerHTML = `<div class="dio-hud-player-actor-scroll"><div class="dio-hud-player-actor-content">${actors.map((actor, index) => `<span class="dio-hud-player-actor-tile-wrap" data-index="${index}" data-name="${escapeHTML(actor.name)}">
      <button class="dio-hud-player-actor-tile" type="button" data-actor-id="${escapeHTML(actor.id)}" aria-label="${escapeHTML(actor.name)}" aria-pressed="false">
        <img src="${escapeHTML(actor.img ?? "icons/svg/mystery-man.svg")}" alt="">
      </button>
    </span>`).join("")}</div></div>`;
  } else {
    overlay.innerHTML = `<span class="dio-hud-player-actor-empty">${escapeHTML(localize("DIOHUD.ActorPicker.Empty"))}</span>`;
  }

  overlay.addEventListener("wheel", event => {
    const scroll = event.target.closest?.(".dio-hud-player-actor-scroll.is-overflow");
    if (!scroll) return;
    event.stopPropagation();
    // Chromium normally turns Shift+wheel into horizontal scrolling. Keep
    // vertical navigation available while building a multi-Actor selection.
    if (!event.shiftKey || !event.deltaY) return;
    event.preventDefault();
    const unit = event.deltaMode === 1 ? 39 : event.deltaMode === 2 ? scroll.clientHeight : 1;
    scroll.scrollTop += event.deltaY * unit;
  }, { passive: false });

  overlay.addEventListener("click", async event => {
    const tile = event.target.closest?.(".dio-hud-player-actor-tile[data-actor-id]");
    if (!tile) return;
    event.preventDefault();
    event.stopPropagation();
    const actor = game.actors?.get?.(tile.dataset.actorId);
    if (!actor) return;
    if (event.shiftKey || playerActorPickerState.shiftSelecting) {
      playerActorPickerState.shiftSelecting = true;
      overlay.classList.add("is-shift-selecting");
      togglePlayerActorPickerSelection(tile, actor.id);
      return;
    }
    closePlayerActorPicker();
    openHudForActor(actor);
  });

  document.body.append(overlay);
  anchor.classList.add("dio-hud-player-actor-anchor-active");
  anchor.setAttribute("aria-expanded", "true");
  playerActorPickerState.userId = userId;
  playerActorPickerState.anchor = anchor;
  playerActorPickerState.element = overlay;
  positionPlayerActorTiles(overlay, anchor);
}

function playerRowElement(root, userId) {
  if (!root || !userId) return null;
  const escaped = CSS.escape(String(userId));
  const candidates = [
    ...root.querySelectorAll(`[data-user-id="${escaped}"]`),
    ...root.querySelectorAll(`[data-user="${escaped}"]`)
  ];
  for (const candidate of candidates) {
    const row = candidate.matches?.("li, .player, .player-row")
      ? candidate
      : candidate.closest?.("li, .player, .player-row, [data-user-id], [data-user]");
    if (row && root.contains(row)) return row;
  }
  return null;
}

function stopPlayersActorButtonsFollow() {
  if (playersActorButtonsState.followRaf) cancelAnimationFrame(playersActorButtonsState.followRaf);
  playersActorButtonsState.followRaf = 0;
  playersActorButtonsState.followUntil = 0;
}

function queuePlayersActorButtonsGeometry() {
  if (!playerActorPickerState.element || playersActorButtonsState.geometryRaf || playersActorButtonsState.followRaf) return;
  playersActorButtonsState.geometryRaf = requestAnimationFrame(() => {
    playersActorButtonsState.geometryRaf = 0;
    syncPlayersActorButtonsGeometry();
  });
}

function followPlayersActorButtonsDuringNativeTransition(duration = 700) {
  if (!playerActorPickerState.element) return;
  playersActorButtonsState.followUntil = Math.max(playersActorButtonsState.followUntil, performance.now() + duration);
  if (playersActorButtonsState.followRaf) return;
  if (playersActorButtonsState.geometryRaf) cancelAnimationFrame(playersActorButtonsState.geometryRaf);
  playersActorButtonsState.geometryRaf = 0;
  const tick = () => {
    playersActorButtonsState.followRaf = 0;
    syncPlayersActorButtonsGeometry();
    if (!playerActorPickerState.element || performance.now() >= playersActorButtonsState.followUntil) {
      stopPlayersActorButtonsFollow();
      return;
    }
    playersActorButtonsState.followRaf = requestAnimationFrame(tick);
  };
  playersActorButtonsState.followRaf = requestAnimationFrame(tick);
}

function teardownPlayersActorButtons() {
  stopPlayersActorButtonsFollow();
  if (playersActorButtonsState.geometryRaf) cancelAnimationFrame(playersActorButtonsState.geometryRaf);
  playersActorButtonsState.geometryRaf = 0;
  playersActorButtonsState.resizeObserver?.disconnect?.();
  playersActorButtonsState.resizeObserver = null;
  playersActorButtonsState.mutationObserver?.disconnect?.();
  playersActorButtonsState.mutationObserver = null;
  const root = playersActorButtonsState.root;
  if (root instanceof HTMLElement) {
    if (playersActorButtonsState.clickHandler) root.removeEventListener("click", playersActorButtonsState.clickHandler, true);
    if (playersActorButtonsState.transitionHandler) {
      root.removeEventListener("transitionrun", playersActorButtonsState.transitionHandler, true);
      root.removeEventListener("transitionstart", playersActorButtonsState.transitionHandler, true);
    }
    if (playersActorButtonsState.transitionEndHandler) {
      root.removeEventListener("transitionend", playersActorButtonsState.transitionEndHandler, true);
      root.removeEventListener("transitioncancel", playersActorButtonsState.transitionEndHandler, true);
    }
  }
  if (playerActorPickerState.anchor && root?.contains?.(playerActorPickerState.anchor)) closePlayerActorPicker();
  playersActorButtonsState.clickHandler = null;
  playersActorButtonsState.transitionHandler = null;
  playersActorButtonsState.transitionEndHandler = null;
  playersActorButtonsState.root = null;
}

function syncPlayersActorButtonsGeometry() {
  const root = playersActorButtonsState.root;
  const anchor = playerActorPickerState.anchor;
  const overlay = playerActorPickerState.element;
  if (!overlay) return;
  if (!(root instanceof HTMLElement) || !root.isConnected || !(anchor instanceof HTMLElement)
    || !anchor.isConnected || !root.contains(anchor) || !overlay.isConnected) {
    closePlayerActorPicker();
    return;
  }
  const rootRect = root.getBoundingClientRect();
  const anchorRect = anchor.getBoundingClientRect();
  const style = getComputedStyle(anchor);
  const centerY = anchorRect.top + (anchorRect.height / 2);
  const visible = anchorRect.width > 0 && anchorRect.height > 0
    && style.display !== "none" && style.visibility !== "hidden"
    && Number.parseFloat(style.opacity || "1") > 0.01
    && centerY >= rootRect.top - 0.5 && centerY <= rootRect.bottom + 0.5;
  if (!visible) return closePlayerActorPicker();
  positionPlayerActorTiles(overlay, anchor);
}

function playerRowUserId(row) {
  if (!(row instanceof HTMLElement)) return "";
  return String(row.dataset.userId ?? row.dataset.user ?? "");
}

function decoratePlayersList(app, renderedElement = null) {
  const root = renderedElement instanceof HTMLElement ? renderedElement : app?.element;
  if (!(root instanceof HTMLElement)) return;

  if (playersActorButtonsState.root !== root) {
    teardownPlayersActorButtons();
    playersActorButtonsState.root = root;

    if (typeof ResizeObserver === "function") {
      playersActorButtonsState.resizeObserver = new ResizeObserver(() => queuePlayersActorButtonsGeometry());
      playersActorButtonsState.resizeObserver.observe(root);
    }
    if (typeof MutationObserver === "function") {
      playersActorButtonsState.mutationObserver = new MutationObserver(() => queuePlayersActorButtonsGeometry());
      playersActorButtonsState.mutationObserver.observe(root, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ["class", "style", "hidden"]
      });
    }
    playersActorButtonsState.transitionHandler = () => followPlayersActorButtonsDuringNativeTransition();
    playersActorButtonsState.transitionEndHandler = () => queuePlayersActorButtonsGeometry();
    root.addEventListener("transitionrun", playersActorButtonsState.transitionHandler, true);
    root.addEventListener("transitionstart", playersActorButtonsState.transitionHandler, true);
    root.addEventListener("transitionend", playersActorButtonsState.transitionEndHandler, true);
    root.addEventListener("transitioncancel", playersActorButtonsState.transitionEndHandler, true);

    playersActorButtonsState.clickHandler = event => {
      if (event.button != null && event.button !== 0) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      const marker = target.closest?.("[data-user-id], [data-user]");
      if (!(marker instanceof HTMLElement) || !root.contains(marker)) return;
      const userId = playerRowUserId(marker);
      if (!userId || !game.users?.get?.(userId)) return;
      const row = playerRowElement(root, userId) ?? marker;

      // Do not steal clicks from a genuine Core control embedded into a row.
      // Clicking ordinary row content/name/color/latency opens Dio's actor picker.
      const nativeControl = target.closest?.("button, a, input, select, textarea, [contenteditable='true'], [data-action]");
      if (nativeControl && nativeControl !== row && row.contains(nativeControl)) return;

      event.preventDefault();
      event.stopPropagation();
      openPlayerActorPicker(row, userId);
    };
    root.addEventListener("click", playersActorButtonsState.clickHandler, true);
  }

  queuePlayersActorButtonsGeometry();
}

function closePlayerActorPickerOnOutsideClick(event) {
  if (!playerActorPickerState.element) return;
  if (event.target.closest?.("#dio-hud-player-actor-picker")) return;
  const anchor = playerActorPickerState.anchor;
  if (anchor instanceof HTMLElement && anchor.contains(event.target)) return;
  closePlayerActorPicker();
}

async function onPlayerActorPickerKeyUp(event) {
  if (event.key !== "Shift" || !playerActorPickerState.element) return;
  if (!playerActorPickerState.shiftSelecting) {
    closePlayerActorPicker();
    return;
  }
  await commitPlayerActorPickerShiftSelection();
}

async function executeEntry(actor, key, forcedKind = null, event = null) {
  const unavailable = () => { ui.notifications?.warn(localize("DIOHUD.Unavailable")); return null; };
  if (!resourceActorCanWrite(actor)) return unavailable();
  const entry = pinnedEntry(actor, key, forcedKind);
  if (!entry?.item?.isOwner) return unavailable();
  const item = entry.item;
  const valid = () => resourceActorCanWrite(actor) && item.isOwner &&
    actorItemById(actor, item.id) === item;
  const kind = item.type === "spell" ? "spell" : `action:${forcedKind ?? entry.kind ?? "use"}`;
  // Only an explicitly keyed Activity bypasses the native Item chooser.
  // Missing explicit Activities must not fall through to a different action.
  const activityId = parseItemKey(key).activityId;
  const runActivity = activity => {
    const id = activity?.id ?? activity?._id;
    if (!id || typeof activity.use !== "function") return unavailable();
    const validate = () => valid() && getActivity(item, id) === activity;
    return runHudUse(kind, () => {
      if (!validate()) return unavailable();
      return activity.use({ event, legacy: false }, { event });
    }, { activity, validate });
  };
  if (activityId) return runActivity(getActivity(item, activityId));
  if (typeof item.use === "function") return runHudUse(kind, () => {
    if (!valid() || typeof item.use !== "function") return unavailable();
    return item.use({ event, legacy: false }, { event });
  }, { validate: valid });
  const usable = getActivities(item).filter(activity => activity?.canUse !== false && typeof activity?.use === "function");
  if (usable.length === 1) return runActivity(usable[0]);
  return unavailable();
}

// The DnD5e Actor dialog eventually calls Actor.rollInitiative with
// createCombatants:true. That can expand a single HUD target into all linked
// Tokens. Configure with the same system dice workflow, then address Combat
// by the captured Combatant id. The prepared roll is supplied to that instance
// only while the native Combat operation runs (never while the dialog is open).
const hudInitiativePending = new WeakSet();

function hudInitiativeAddressValid(combat, target, combatant) {
  if (!combat || !combatant || !hudTargetCanExecute(target)) return false;
  if (target.combat ? target.combat !== combat : game.combat !== combat) return false;
  if (game.combats?.get && game.combats.get(combat.id) !== combat) return false;
  const matches = initiativeCombatantCandidates(combat, target);
  return matches.length === 1 && matches[0] === combatant &&
    collectionContents(combat.combatants).includes(combatant);
}

async function rollInitiative(actor, token, _event = null, captured = null) {
  const target = captured?.target ?? { actor, token };
  const combat = captured?.combat ?? target.combat ?? game.combat;
  const candidates = initiativeCombatantCandidates(combat, target);
  const combatant = captured?.combatant ?? (candidates.length === 1 ? candidates[0] : null);
  const valid = () => hudInitiativeAddressValid(combat, target, combatant);
  const unavailable = () => { ui.notifications?.warn(localize("DIOHUD.Unavailable")); return false; };
  if (!valid() || typeof combat.rollInitiative !== "function" || hudInitiativePending.has(combatant)) return unavailable();

  const { BasicRoll, D20Roll } = CONFIG.Dice ?? {};
  if (typeof actor.getInitiativeRollConfig !== "function" ||
      typeof BasicRoll?.getMessageMode !== "function" ||
      typeof D20Roll?.build !== "function" ||
      typeof combatant.getInitiativeRoll !== "function") return unavailable();

  hudInitiativePending.add(combatant);
  try {
    const rollConfig = actor.getInitiativeRollConfig({ event: null });
    if (!rollConfig) return unavailable();
    const message = { rollMode: BasicRoll.getMessageMode() };
    let roll;
    if (rollConfig.options?.fixed !== undefined) {
      roll = new BasicRoll(String(rollConfig.options.fixed), rollConfig.data, rollConfig.options);
    } else {
      const rolls = await D20Roll.build({
        evaluate: false, event: null,
        hookNames: ["initiativeDialog", "abilityCheck", "d20Test"],
        rolls: [rollConfig], subject: actor
      }, { options: {
        title: game.i18n.localize("DND5E.InitiativeRoll"),
        window: { subtitle: String(actor.name ?? token?.name ?? "") }
      } }, message);
      roll = rolls?.[0];
    }
    if (!roll) return false;
    // The dialog can stay open across selection, combat and permission changes.
    if (!valid() || typeof roll.clone !== "function") return unavailable();
    if (Hooks.call("dnd5e.preRollInitiative", actor, roll) === false) return false;
    if (!valid()) return unavailable();

    const previous = Object.getOwnPropertyDescriptor(combatant, "getInitiativeRoll");
    if (previous ? !previous.configurable : !Object.isExtensible(combatant)) return unavailable();
    const prepared = () => roll.clone();
    Object.defineProperty(combatant, "getInitiativeRoll", { configurable: true, writable: true, value: prepared });
    let result;
    try {
      // Core V14 messageMode, DnD5e system Combat override (grouping, chat,
      // turn ordering and initiative recovery) all remain in the native path.
      result = await combat.rollInitiative([combatant.id], { messageMode: message.rollMode });
    } finally {
      if (Object.getOwnPropertyDescriptor(combatant, "getInitiativeRoll")?.value === prepared) {
        if (previous) Object.defineProperty(combatant, "getInitiativeRoll", previous);
        else delete combatant.getInitiativeRoll;
      } else {
        console.warn(`${MODULE_ID} | Initiative roll provider changed during native operation`, combatant.id);
      }
    }
    if (!result) return false;
    Hooks.callAll("dnd5e.rollInitiative", actor, [combatant]);
    return result;
  } finally {
    hudInitiativePending.delete(combatant);
  }
}

let combatCarousel = null;

function refreshCombatCarouselForActor(actor) {
  return combatCarousel?.refreshForActor(actor) ?? false;
}

async function rollAbility(actor, ability, save = false, event = null) {
  // DnD5e 5.3 roll methods take a configuration object. Passing the ability
  // string directly breaks wrappers such as Midi-QOL, which expect to attach
  // their own options to that configuration object.
  const config = { ability, event };
  if (save) {
    if (typeof actor.rollSavingThrow === "function") return actor.rollSavingThrow(config);
    if (typeof actor.rollAbilitySave === "function") return actor.rollAbilitySave(ability);
  } else {
    if (typeof actor.rollAbilityCheck === "function") return actor.rollAbilityCheck(config);
    if (typeof actor.rollAbilityTest === "function") return actor.rollAbilityTest(ability);
  }
  return ui.notifications?.warn(localize("DIOHUD.Unavailable"));
}

async function rollSkill(actor, skill, event = null) {
  if (typeof actor.rollSkill === "function") return actor.rollSkill({ skill, event });
  return ui.notifications?.warn(localize("DIOHUD.Unavailable"));
}

async function rollToolProficiency(actor, key, event = null) {
  if (typeof actor.rollToolCheck === "function") return actor.rollToolCheck({ tool: key, event });
  if (typeof actor.rollTool === "function") return actor.rollTool(key);
  const labelConfig = CONFIG.DND5E?.toolProficiencies?.[key] ?? CONFIG.DND5E?.tools?.[key];
  const label = game.i18n.localize(labelConfig?.label ?? labelConfig ?? key);
  const tool = collectionContents(actor.items).find(item => item.type === "tool" && (
    item.system?.type?.value === key
    || item.system?.toolType === key
    || item.name.localeCompare(label, game.i18n.lang, { sensitivity: "base" }) === 0
  ));
  if (typeof tool?.use === "function") return tool.use();
  return ui.notifications?.warn(localize("DIOHUD.ToolRollUnavailable"));
}

async function toggleCandidate(actor, key) {
  const chooser = uiState.chooser;
  if (!chooser) return;
  const actionKind = chooser.kind ?? uiState.actionKind;
  await updateActorLayout(actor, layout => {
    if (chooser.type === "actions" && Number.isInteger(chooser.slotIndex)) {
      const kind = actionKind;
      const slots = resolvedActionSlots(actor, layout, kind).map(entry => entry?.key ?? null);
      layout.actions[kind] = moveSlotKey(slots, key, chooser.slotIndex);
      const excluded = layout.actionExcluded[kind] ?? (layout.actionExcluded[kind] = []);
      for (let index = excluded.length - 1; index >= 0; index -= 1) {
        if (excluded[index] === key || parseItemKey(excluded[index]).itemId === parseItemKey(key).itemId) excluded.splice(index, 1);
      }
      return;
    }
    if (chooser.type === "items" && Number.isInteger(chooser.slotIndex)) {
      const slots = normalizeSlotKeys(layout.items);
      layout.items = moveSlotKey(slots, key, chooser.slotIndex);
      removeItemFromContainerLayouts(layout, key);
      return;
    }
    if (chooser.type === "container-items" && Number.isInteger(chooser.slotIndex)) {
      const containerId = String(chooser.containerId ?? "");
      if (!containerId || !containerItemCandidates(actor, containerId).some(entry => entry.key === key)) return;
      const container = actorItemById(actor, containerId);
      const slots = pinnedContainerItemCandidates(actor, layout, containerId).map(entry => entry.key);
      const visibleCount = Math.min(containerHudSlotCount(container), slots.length + 1);
      if (chooser.slotIndex < 0 || chooser.slotIndex >= visibleCount) return;
      layout.items = normalizeSlotKeys(layout.items).map(value => value === key ? null : value);
      removeItemFromContainerLayouts(layout, key, containerId);
      layout.containerItems[containerId] = moveSlotKey(slots, key, chooser.slotIndex).filter(Boolean);
      return;
    }
    if (chooser.type === "actions") {
      const list = layout.actions[actionKind];
      const excluded = layout.actionExcluded[actionKind];
      const excludedIndex = excluded.indexOf(key);
      if (excludedIndex >= 0) {
        excluded.splice(excludedIndex, 1);
        if (!list.includes(key)) list.push(key);
      } else {
        excluded.push(key);
        const index = list.indexOf(key);
        if (index >= 0) list[index] = null;
      }
    }
    if (chooser.type === "items") {
      const index = layout.items.indexOf(key);
      if (index >= 0) layout.items[index] = null;
      else {
        layout.items.push(key);
        removeItemFromContainerLayouts(layout, key);
      }
    }
    if (chooser.type === "resources") {
      const index = layout.resources.indexOf(key);
      index >= 0 ? layout.resources.splice(index, 1) : layout.resources.push(key);
    }
    if (chooser.type === "hand") assignHandItem(layout, chooser.hand, key, actor);
  });
  if (chooser.type === "resources") uiState.chooser = null;
  if (["hand", "actions", "items", "container-items"].includes(chooser.type) && Number.isInteger(chooser.slotIndex) || chooser.type === "hand") uiState.chooser = null;
}


async function reorderPinned(actor, dragType, fromIndex, toIndex) {
  if (!Number.isInteger(fromIndex) || !Number.isInteger(toIndex) || fromIndex === toIndex) return;
  await updateActorLayout(actor, layout => {
    let list;
    const containerId = containerIdFromSlotType(dragType);
    if (dragType.startsWith("action:")) {
      const kind = dragType.split(":")[1];
      list = resolvedActionSlots(actor, layout, kind).map(entry => entry?.key ?? null);
      layout.actions[kind] = list;
    } else if (dragType.startsWith("container-items:")) {
      const container = actorItemById(actor, containerId);
      list = pinnedContainerItemCandidates(actor, layout, containerId).map(entry => entry.key);
      const capacity = containerHudSlotCount(container);
      if (fromIndex < 0 || fromIndex >= Math.min(capacity, list.length)
        || toIndex < 0 || toIndex >= Math.min(capacity, list.length + 1)) return;
      layout.containerItems[containerId] = list;
    } else {
      list = normalizeSlotKeys(layout.items);
      layout.items = list;
    }
    if (!Array.isArray(list) || fromIndex < 0 || fromIndex >= list.length || toIndex < 0) return;
    while (list.length <= toIndex) list.push(null);
    const entry = list[fromIndex];
    if (!entry) return;
    const displaced = list[toIndex] ?? null;
    list[toIndex] = entry;
    list[fromIndex] = displaced;
    if (containerId) layout.containerItems[containerId] = list.filter(Boolean);
  });
}


function moveSlotKey(slots, key, targetIndex) {
  const next = Array.isArray(slots) ? [...slots] : [];
  const target = Number(targetIndex);
  if (!Number.isInteger(target) || target < 0) return next;
  while (next.length <= target) next.push(null);
  for (let index = 0; index < next.length; index += 1) {
    if (index !== target && next[index] === key) next[index] = null;
  }
  next[target] = key;
  return next;
}

function slotChooserType(slotType) {
  const value = String(slotType ?? "");
  if (value.startsWith("action:")) return "actions";
  if (value === "items") return "items";
  if (value.startsWith("container-items:")) return "container-items";
  return null;
}

function containerIdFromSlotType(slotType) {
  const value = String(slotType ?? "");
  return value.startsWith("container-items:") ? value.slice("container-items:".length) : null;
}

function slotContextAction(slotType, occupied, slotIndex, chooser = null) {
  if (occupied) return "clear";
  const type = slotChooserType(slotType);
  if (!type) return "none";
  const kind = String(slotType).startsWith("action:") ? String(slotType).split(":")[1] : null;
  const containerId = containerIdFromSlotType(slotType);
  const same = chooser?.type === type
    && chooser?.slotIndex === slotIndex
    && (type !== "actions" || chooser?.kind === kind)
    && (type !== "container-items" || String(chooser?.containerId ?? "") === String(containerId ?? ""));
  return same ? "close" : "open";
}

async function clearHudSlot(actor, slotType, slotIndex) {
  if (!actor || !Number.isInteger(slotIndex) || slotIndex < 0) return;
  await updateActorLayout(actor, layout => {
    if (String(slotType).startsWith("action:")) {
      const kind = String(slotType).split(":")[1];
      const slots = resolvedActionSlots(actor, layout, kind).map(entry => entry?.key ?? null);
      while (slots.length <= slotIndex) slots.push(null);
      const key = slots[slotIndex];
      slots[slotIndex] = null;
      layout.actions[kind] = slots;
      if (key) {
        const excluded = layout.actionExcluded[kind] ?? (layout.actionExcluded[kind] = []);
        if (!excluded.includes(key)) excluded.push(key);
      }
      return;
    }
    if (slotType === "items") {
      const slots = normalizeSlotKeys(layout.items);
      while (slots.length <= slotIndex) slots.push(null);
      slots[slotIndex] = null;
      layout.items = slots;
      return;
    }
    const containerId = containerIdFromSlotType(slotType);
    if (containerId) {
      const container = actorItemById(actor, containerId);
      const slots = pinnedContainerItemCandidates(actor, layout, containerId).map(entry => entry.key);
      if (slotIndex >= Math.min(containerHudSlotCount(container), slots.length)) return;
      slots.splice(slotIndex, 1);
      layout.containerItems[containerId] = slots;
    }
  });
}


const mainHudSubsystem = createMainHudSubsystem({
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
    cancelInspirationPick: actor => worldRollRevision?.cancelPick(actor), useCustomDnd5eInspiration, useEquipmentItem, useHandSlot, useResourceItem, chargeEditSpec, editResourceCharges, walletContainerForActor,
});

// Compatibility facade: existing hook routing and domain code keep their original
// call sites while the rendered Main HUD is owned by scripts/main-hud/.
function scheduleRender() { return mainHudSubsystem.scheduleRender(); }
function removeHUD() { return mainHudSubsystem.removeHUD(); }
function applyInterfaceCollision() { return mainHudSubsystem.applyInterfaceCollision(); }
function closeStatEditorOnOutsideClick(event) { return mainHudSubsystem.closeStatEditorOnOutsideClick(event); }
function closeSelectionMenusOnOutsideClick(event) { return mainHudSubsystem.closeSelectionMenusOnOutsideClick(event); }
function closePinnedPreviewOnOutsideClick(event) { return mainHudSubsystem.closePinnedPreviewOnOutsideClick(event); }
function closePinnedPreviewOnGlobalMiddleClick(event) { return mainHudSubsystem.closePinnedPreviewOnGlobalMiddleClick(event); }
// Compatibility wrappers retained for regression helpers and any external macros
// which referenced these historically-global module functions.
function spellLevelColumns(level) { return mainHudSubsystem.spellLevelColumns(level); }
function subtractCurrencyWallet(wallet, modifiers) { return mainHudSubsystem.subtractCurrencyWallet(wallet, modifiers); }
function addCurrencyWallet(wallet, modifiers) { return mainHudSubsystem.addCurrencyWallet(wallet, modifiers); }
function consolidateCurrencyWallet(wallet) { return mainHudSubsystem.consolidateCurrencyWallet(wallet); }
function currencyWalletCopperTotal(wallet) { return mainHudSubsystem.currencyWalletCopperTotal(wallet); }
function renderCurrencyPanel(actor, settings, panelWidth) { return mainHudSubsystem.renderCurrencyPanel(actor, settings, panelWidth); }
function renderItems(actor, layout, settings) { return mainHudSubsystem.renderItems(actor, layout, settings); }

function presetFieldValue(form, key, fallback) {
  const input = key.startsWith("altTokenHud") && key.endsWith("ResourceIcon")
    ? form?.querySelector?.(`[name="${key}"]:checked`)
    : form?.querySelector?.(`[name="${key}"]`);
  if (!input || input.disabled) return fallback;
  if (COLOR_LAYOUT_KEYS.has(key)) return normalizeHexColor(input.value, String(fallback));
  if (BOOLEAN_LAYOUT_KEYS.has(key)) return Boolean(input.checked);
  if (STRING_LAYOUT_KEYS.has(key)) {
    if (key === "coneGradientDirection" || key === "multiSectorGradientDirection") return String(input?.value ?? fallback) === "outward" ? "outward" : "inward";
    return String(input?.value ?? fallback);
  }
  const range = LAYOUT_RANGES[key] ?? {};
  const raw = String(input.value ?? "").trim();
  return raw ? clampNumber(raw, range.min, range.max, Number(fallback)) : fallback;
}

function collectPresetForm(form, base = WORLD_LAYOUT_DEFAULTS) {
  const values = {};
  for (const [key, fallback] of Object.entries(WORLD_LAYOUT_DEFAULTS)) values[key] = presetFieldValue(form, key, base?.[key] ?? fallback);
  return normalizeLayoutSettings(values);
}

function presetColorControlMarkup(key, value, { compact = false } = {}) {
  const normalized = normalizeHexColor(value, WORLD_LAYOUT_DEFAULTS[key] ?? "#000000");
  return `<div class="dio-preset-color-control${compact ? " is-compact" : ""}">
    <input type="color" value="${escapeHTML(normalized)}" data-color-picker-for="${escapeHTML(key)}" aria-label="${escapeHTML(localize(`DIOHUD.Settings.Layout.${key}.Name`))}">
    <input class="dio-preset-color-text" type="text" name="${escapeHTML(key)}" value="${escapeHTML(normalized.toUpperCase())}" maxlength="7" spellcheck="false" data-color-text>
  </div>`;
}

function presetRangeUnit(key) {
  return ["coneGradientStart", "coneOpaqueStart", "multiSectorGradientStart", "multiSectorOpaqueStart"].includes(key) ? "px" : "%";
}

function presetPreciseRangeMarkup(key, value) {
  const range = LAYOUT_RANGES[key] ?? { min: 0, max: 100, step: 1 };
  const normalized = clampNumber(value, range.min, range.max, Number(WORLD_LAYOUT_DEFAULTS[key] ?? 0));
  const unit = presetRangeUnit(key);
  return `<div class="dio-preset-precise-range">
    <input type="range" value="${escapeHTML(normalized)}" min="${range.min}" max="${range.max}" step="${range.step}" data-range-for="${escapeHTML(key)}">
    <input type="number" name="${escapeHTML(key)}" value="${escapeHTML(normalized)}" min="${range.min}" max="${range.max}" step="${range.step}" data-range-number>
    <output>${escapeHTML(String(normalized))}${unit}</output>
  </div>`;
}

function presetFieldMarkup(key, value) {
  const name = localize(`DIOHUD.Settings.Layout.${key}.Name`);
  const hint = localize(`DIOHUD.Settings.Layout.${key}.Hint`);
  if (COLOR_LAYOUT_KEYS.has(key)) {
    return `<label class="dio-preset-field is-color" title="${escapeHTML(hint)}">
      <span>${escapeHTML(name)}</span>
      ${presetColorControlMarkup(key, value)}
    </label>`;
  }
  if (BOOLEAN_LAYOUT_KEYS.has(key)) {
    const described = ["rulerDragDistanceIndicatorEnabled", "tokenDragDistanceIndicatorEnabled", "tokenHoverDistanceIndicatorEnabled"].includes(key);
    return `<label class="dio-preset-field is-checkbox${described ? " is-described" : ""}" title="${escapeHTML(hint)}">
      <span>${described ? `<b>${escapeHTML(name)}</b><small>${escapeHTML(hint)}</small>` : escapeHTML(name)}</span>
      <input type="checkbox" name="${escapeHTML(key)}" ${value ? "checked" : ""}>
    </label>`;
  }
  const range = LAYOUT_RANGES[key] ?? { min: -9999, max: 9999, step: 1 };
  if (PERCENT_LAYOUT_KEYS.has(key)) {
    return `<label class="dio-preset-field is-range" title="${escapeHTML(hint)}">
      <span>${escapeHTML(name)}</span>
      ${presetPreciseRangeMarkup(key, value)}
    </label>`;
  }
  return `<label class="dio-preset-field" title="${escapeHTML(hint)}">
    <span>${escapeHTML(name)}</span>
    <input type="number" name="${escapeHTML(key)}" value="${escapeHTML(value)}" min="${range.min}" max="${range.max}" step="${range.step}">
  </label>`;
}

function presetCornerColorsMarkup(values) {
  const rows = Array.from({ length: 6 }, (_, index) => {
    const corner = index + 1;
    return `<div class="dio-preset-corner-row">
      <b>${corner}</b>
      ${presetColorControlMarkup(`corner${corner}OuterColor`, values[`corner${corner}OuterColor`], { compact: true })}
      ${presetColorControlMarkup(`corner${corner}InnerColor`, values[`corner${corner}InnerColor`], { compact: true })}
      ${presetColorControlMarkup(`corner${corner}SolidColor`, values[`corner${corner}SolidColor`], { compact: true })}
    </div>`;
  }).join("");
  return `<div class="dio-preset-corner-colors">
    <div class="dio-preset-corner-head"><span>${escapeHTML(localize("DIOHUD.Settings.Presets.Corner"))}</span><span>${escapeHTML(localize("DIOHUD.Settings.Presets.OuterArc"))}</span><span>${escapeHTML(localize("DIOHUD.Settings.Presets.InnerArc"))}</span><span>${escapeHTML(localize("DIOHUD.Settings.Presets.SolidCone"))}</span></div>
    ${rows}
    <small>${escapeHTML(localize("DIOHUD.Settings.Presets.CornerOrderHint"))}</small>
  </div>`;
}

function presetGradientMarkup(values, options = {}) {
  const prefix = String(options.prefix ?? "cone");
  const keys = Array.isArray(options.keys) ? options.keys : CONE_GRADIENT_KEYS;
  const directionKey = String(options.directionKey ?? `${prefix}GradientDirection`);
  const previewAttr = String(options.previewAttr ?? `data-${prefix}-gradient-preview`);
  const directionAttr = String(options.directionAttr ?? `data-${prefix}-gradient-direction`);
  const directionFallbackKey = prefix === "multiSector" ? "multiSectorGradientDirection" : "coneGradientDirection";
  const directionFallback = WORLD_LAYOUT_DEFAULTS[directionFallbackKey] ?? "inward";
  const fields = keys.map(key => `<label class="dio-preset-gradient-field" title="${escapeHTML(localize(`DIOHUD.Settings.Layout.${key}.Hint`))}">
    <span><b>${escapeHTML(localize(`DIOHUD.Settings.Layout.${key}.Name`))}</b><small>${escapeHTML(localize(`DIOHUD.Settings.Layout.${key}.Hint`))}</small></span>
    ${presetPreciseRangeMarkup(key, values[key])}
  </label>`).join("");
  const direction = String(values?.[directionKey] ?? directionFallback) === "outward" ? "outward" : "inward";
  const directionField = `<label class="dio-preset-gradient-field" title="${escapeHTML(localize(`DIOHUD.Settings.Layout.${directionKey}.Hint`))}">
    <span><b>${escapeHTML(localize(`DIOHUD.Settings.Layout.${directionKey}.Name`))}</b><small>${escapeHTML(localize(`DIOHUD.Settings.Layout.${directionKey}.Hint`))}</small></span>
    <select name="${directionKey}" ${directionAttr}>
      <option value="inward" ${direction === "inward" ? "selected" : ""}>${escapeHTML(localize(`DIOHUD.Settings.Layout.${directionKey}.Inward`))}</option>
      <option value="outward" ${direction === "outward" ? "selected" : ""}>${escapeHTML(localize(`DIOHUD.Settings.Layout.${directionKey}.Outward`))}</option>
    </select>
  </label>`;
  return `<div class="dio-preset-gradient-controls">${directionField}${fields}
    <div class="dio-preset-gradient-preview-wrap">
      <div class="dio-preset-gradient-axis"><span>${escapeHTML(localize(options.startLabelKey ?? "DIOHUD.Settings.Presets.ConeApex"))}</span><span>${escapeHTML(localize(options.endLabelKey ?? "DIOHUD.Settings.Presets.ConeInnerArc"))}</span></div>
      <div class="dio-preset-gradient-preview"><i ${previewAttr}></i></div>
    </div>
  </div>`;
}

function presetConeGradientMarkup(values) {
  return presetGradientMarkup(values, {
    prefix: "cone",
    keys: CONE_GRADIENT_KEYS,
    directionKey: "coneGradientDirection",
    previewAttr: "data-cone-gradient-preview",
    directionAttr: "data-cone-gradient-direction"
  });
}

function presetMultiSectorGradientMarkup(values) {
  const gradient = presetGradientMarkup(values, {
    prefix: "multiSector",
    keys: MULTI_SECTOR_GRADIENT_KEYS,
    directionKey: "multiSectorGradientDirection",
    previewAttr: "data-multi-sector-gradient-preview",
    directionAttr: "data-multi-sector-gradient-direction",
    startLabelKey: "DIOHUD.Settings.Presets.MultiBackdropCenter",
    endLabelKey: "DIOHUD.Settings.Presets.MultiBackdropEdge"
  });
  return `<div class="dio-preset-multi-center-backdrop">
    <div class="dio-preset-fields">${presetFieldMarkup("multiSectorColor", values.multiSectorColor)}</div>
    ${gradient}
  </div>`;
}


function presetGroupMarkup(group, values) {
  let body = "";
  if (group.custom === "cornerColors") body = presetCornerColorsMarkup(values);
  else if (group.custom === "coneGradient") body = presetConeGradientMarkup(values);
  else if (group.custom === "multiSectorGradient") body = presetMultiSectorGradientMarkup(values);
  else if (group.custom === "altTokenHudVisuals") body = infoCardsSubsystem.resourceVisualsMarkup(values);
  else body = `<div class="dio-preset-fields">${group.fields.map(key => presetFieldMarkup(key, values[key])).join("")}</div>`;
  return `<fieldset class="dio-preset-group${group.wide ? " is-wide" : ""}">
    <legend>${escapeHTML(localize(`DIOHUD.Settings.Presets.Groups.${group.key}`))}</legend>
    ${body}
  </fieldset>`;
}

function updateGradientPreview(form, options = {}) {
  const preview = form?.querySelector?.(options.previewSelector);
  if (!preview) return;
  const settings = {};
  for (const key of options.keys ?? []) settings[key] = Number(form.querySelector(`[name="${key}"]`)?.value ?? 0);
  settings[options.directionKey] = String(form.querySelector(`[name="${options.directionKey}"]`)?.value ?? "inward");
  const stops = options.stopData(settings);
  const domain = Math.max(1, Number(settings[options.domainKey]) || 1);
  const color = options.color || "185, 154, 98";
  preview.style.background = `linear-gradient(90deg, ${stops.map(stop => `rgba(${color}, ${Math.max(0, Math.min(1, stop.alpha)).toFixed(4)}) ${Math.max(0, Math.min(100, (Number(stop.offset) / domain) * 100)).toFixed(3)}%`).join(", ")})`;
}

function updateConeGradientPreview(form) {
  updateGradientPreview(form, {
    previewSelector: "[data-cone-gradient-preview]",
    keys: CONE_GRADIENT_KEYS,
    directionKey: "coneGradientDirection",
    domainKey: "coneOpaqueStart",
    stopData: coneGradientStopData,
    color: "185, 154, 98"
  });
}

function updateMultiSectorGradientPreview(form) {
  updateGradientPreview(form, {
    previewSelector: "[data-multi-sector-gradient-preview]",
    keys: MULTI_SECTOR_GRADIENT_KEYS,
    directionKey: "multiSectorGradientDirection",
    domainKey: "multiSectorOpaqueStart",
    stopData: multiSectorGradientStopData,
    color: "109, 75, 39"
  });
}

// Both local preset editors merge changed keys into the latest stored map.
let presetWriteTail = Promise.resolve();
async function updatePresetFields(presetId, patch) {
  if (!/^preset[1-5]$/.test(presetId) || !game.user?.isGM) return false;
  const changes = Object.entries(patch ?? {}).filter(([key]) => Object.hasOwn(WORLD_LAYOUT_DEFAULTS, key));
  if (!changes.length) return false;
  const operation = async () => {
    if (!game.user?.isGM) return false;
    const presets = clone(moduleSetting("layoutPresets", {}) ?? {});
    const stored = presets[presetId] ?? {};
    const current = normalizeLayoutSettings(stored);
    const delta = Object.fromEntries(changes.filter(([key, value]) => !Object.is(current[key], value)));
    if (!Object.keys(delta).length) return false;
    const normalized = normalizeLayoutSettings({ ...current, ...delta });
    if (Object.hasOwn(delta, "coneGradientStart") || Object.hasOwn(delta, "coneOpaqueStart")) {
      for (const key of ["coneGradientStart", "coneOpaqueStart"]) {
        if (Object.hasOwn(delta,key) || !Object.is(current[key],normalized[key])) delta[key] = normalized[key];
      }
    }
    presets[presetId] = { ...stored, ...delta };
    await game.settings.set(MODULE_ID, "layoutPresets", presets);
    scheduleRender();
    return true;
  };
  const task = presetWriteTail.then(operation, operation);
  presetWriteTail = task;
  return task;
}

const presetFormStates = new WeakMap();
function presetFormState(form) {
  return presetFormStates.get(form?.querySelector?.(".dio-presets-content") ?? form);
}

let LayoutPresetsConfigClass = null;
function getLayoutPresetsConfigClass() {
  if (LayoutPresetsConfigClass) return LayoutPresetsConfigClass;
  const { ApplicationV2 } = foundry.applications.api;
  LayoutPresetsConfigClass = class DioHUDLayoutPresetsConfig extends ApplicationV2 {
    static DEFAULT_OPTIONS = {
      id: "dio-hud-presets-config",
      tag: "form",
      classes: ["dio-hud-presets-config"],
      position: { width: 980 },
      window: { title: "DIOHUD.Settings.Presets.Name", icon: "fa-solid fa-sliders" },
      form: { closeOnSubmit: false, submitOnChange: false, handler: this.handleSubmit }
    };

    constructor(options = {}) {
      super(options);
      this._presetId = activePresetId();
      this._saving = Promise.resolve();
      this._liveSaveTimer = null;
    }

    static async handleSubmit(_event, form, _formData) {
      if (this._liveSaveTimer) clearTimeout(this._liveSaveTimer);
      this._liveSaveTimer = null;
      if (this._switching || !game.user?.isGM) return;
      await this.saveCurrentPreset(form?.querySelector?.(".dio-presets-content") ?? form);
      if (game.user?.isGM) ui.notifications?.info(localize("DIOHUD.Settings.Presets.Saved"));
    }

    async saveCurrentPreset(form = this.form) {
      const state = presetFormState(form);
      if (!state || !game.user?.isGM) return false;
      const snapshot = collectPresetForm(form, state.baseline);
      const operation = async () => {
        if (!game.user?.isGM) return false;
        const patch = Object.fromEntries(Object.entries(snapshot).filter(([key, value]) => !Object.is(state.baseline[key], value)));
        const changed = await updatePresetFields(state.id, patch);
        if (game.user?.isGM) state.baseline = snapshot;
        return changed;
      };
      this._saving = this._saving.then(operation, operation);
      return this._saving;
    }

    queueLiveSave(form = this.form) {
      if (!form || this._switching || !presetFormState(form)) return;
      if (this._liveSaveTimer) clearTimeout(this._liveSaveTimer);
      this._liveSaveTimer = setTimeout(() => {
        this._liveSaveTimer = null;
        void this.saveCurrentPreset(form).catch(error => console.warn(`${MODULE_ID} | Failed to save preset`, error));
      }, 120);
    }

    async _renderHTML(_context, _options) {
      const presets = moduleSetting("layoutPresets", {}) ?? {};
      this._presetId = activePresetId();
      const values = normalizeLayoutSettings(presets[this._presetId] ?? WORLD_LAYOUT_DEFAULTS);
      const element = document.createElement("div");
      element.className = "dio-presets-content";
      presetFormStates.set(element, { id: this._presetId, baseline: values });
      const presetOptions = Array.from({ length: PRESET_COUNT }, (_, index) => {
        const id = `preset${index + 1}`;
        return `<option value="${id}" ${id === this._presetId ? "selected" : ""}>${escapeHTML(localize("DIOHUD.Settings.Presets.Preset"))} ${index + 1}</option>`;
      }).join("");
      const groups = PRESET_GROUPS.map(group => presetGroupMarkup(group, values)).join("");
      element.innerHTML = `
        <div class="dio-preset-selector">
          <label><span>${escapeHTML(localize("DIOHUD.Settings.Presets.Selected"))}</span>
            <select name="presetSelector" data-preset-selector>${presetOptions}</select>
          </label>
        </div>
        <div class="dio-preset-groups">${groups}</div>
        <footer class="dio-preset-footer">
          <button type="submit"><i class="fa-solid fa-floppy-disk"></i> ${escapeHTML(localize("DIOHUD.Settings.Presets.Save"))}</button>
        </footer>`;
      return element;
    }

    _replaceHTML(result, content, _options) {
      content.replaceChildren(result);
    }

    async _postRender(context, options) {
      await super._postRender(context, options);
      const form = this.form?.querySelector?.(".dio-presets-content");
      const state = presetFormState(form);
      if (!form || !state) return;
      const selector = form.querySelector("[data-preset-selector]");
      selector?.addEventListener("change", async event => {
        const control = event.currentTarget;
        const next = String(control.value);
        if (!game.user?.isGM || this._switching || !/^preset[1-5]$/.test(next) || next === state.id) return;
        this._switching = true;
        control.disabled = true;
        if (this._liveSaveTimer) clearTimeout(this._liveSaveTimer);
        this._liveSaveTimer = null;
        try {
          await this.saveCurrentPreset(form);
          if (!game.user?.isGM) { control.value = state.id; return; }
          await game.settings.set(MODULE_ID, "activePreset", next);
          this._presetId = next;
          scheduleRender();
          await this.render({ force: true });
        } catch (error) {
          control.value = state.id;
          console.warn(`${MODULE_ID} | Failed to switch preset`, error);
        } finally {
          control.disabled = false;
          this._switching = false;
        }
      });
      const keepGradientOrder = changedKey => {
        const startInput = form.querySelector('[name="coneGradientStart"]');
        const opaqueInput = form.querySelector('[name="coneOpaqueStart"]');
        if (!startInput || !opaqueInput) return;
        let start = clampNumber(startInput.value, 0, 220, 0);
        let opaque = clampNumber(opaqueInput.value, 0, 220, 0);
        if (start > opaque) {
          if (changedKey === "coneGradientStart") opaque = start;
          else start = opaque;
          startInput.value = String(start);
          opaqueInput.value = String(opaque);
          const startRange = form.querySelector('[data-range-for="coneGradientStart"]');
          const opaqueRange = form.querySelector('[data-range-for="coneOpaqueStart"]');
          if (startRange) startRange.value = String(start);
          if (opaqueRange) opaqueRange.value = String(opaque);
          const startOutput = startRange?.parentElement?.querySelector?.("output");
          const opaqueOutput = opaqueRange?.parentElement?.querySelector?.("output");
          if (startOutput) startOutput.textContent = `${Math.round(start)}px`;
          if (opaqueOutput) opaqueOutput.textContent = `${Math.round(opaque)}px`;
        }
      };

      for (const rangeInput of form.querySelectorAll("[data-range-for]")) {
        const key = String(rangeInput.dataset.rangeFor || "");
        const numberInput = form.querySelector(`[name="${key}"]`);
        const output = rangeInput.parentElement?.querySelector?.("output");
        const sync = () => {
          if (numberInput) numberInput.value = rangeInput.value;
          keepGradientOrder(key);
          if (output) output.textContent = `${Math.round(Number(numberInput?.value ?? rangeInput.value) || 0)}${presetRangeUnit(key)}`;
          updateConeGradientPreview(form);
      updateMultiSectorGradientPreview(form);
          this.queueLiveSave(form);
        };
        rangeInput.addEventListener("input", sync);
      }
      for (const numberInput of form.querySelectorAll("[data-range-number]")) {
        const key = String(numberInput.name || "");
        const rangeInput = form.querySelector(`[data-range-for="${key}"]`);
        const output = numberInput.parentElement?.querySelector?.("output");
        const sync = () => {
          const range = LAYOUT_RANGES[key] ?? { min: 0, max: 100 };
          const value = clampNumber(numberInput.value, range.min, range.max, Number(WORLD_LAYOUT_DEFAULTS[key] ?? 0));
          numberInput.value = String(value);
          if (rangeInput) rangeInput.value = String(value);
          keepGradientOrder(key);
          if (output) output.textContent = `${Math.round(Number(numberInput.value) || 0)}${presetRangeUnit(key)}`;
          updateConeGradientPreview(form);
      updateMultiSectorGradientPreview(form);
          this.queueLiveSave(form);
        };
        numberInput.addEventListener("input", sync);
        numberInput.addEventListener("change", sync);
      }
      for (const picker of form.querySelectorAll("[data-color-picker-for]")) {
        const key = String(picker.dataset.colorPickerFor || "");
        const textInput = form.querySelector(`[name="${key}"]`);
        picker.addEventListener("input", () => {
          const value = normalizeHexColor(picker.value, WORLD_LAYOUT_DEFAULTS[key] ?? "#000000");
          if (textInput) textInput.value = value.toUpperCase();
          this.queueLiveSave(form);
        });
      }
      for (const colorText of form.querySelectorAll("[data-color-text]")) {
        const key = String(colorText.name || "");
        const picker = form.querySelector(`[data-color-picker-for="${key}"]`);
        const sync = () => {
          const raw = String(colorText.value || "").trim();
          if (!/^#[0-9a-f]{6}$/i.test(raw) && !/^#[0-9a-f]{3}$/i.test(raw)) return;
          const value = normalizeHexColor(raw, WORLD_LAYOUT_DEFAULTS[key] ?? "#000000");
          colorText.value = value.toUpperCase();
          if (picker) picker.value = value;
          this.queueLiveSave(form);
        };
        colorText.addEventListener("change", sync);
        colorText.addEventListener("input", () => {
          if (/^#[0-9a-f]{6}$/i.test(String(colorText.value || "").trim())) sync();
        });
      }
      for (const input of form.querySelectorAll(".dio-preset-field > input[type='number']")) {
        input.addEventListener("change", () => {
          if (!this._switching) void this.saveCurrentPreset(form).catch(error => console.warn(`${MODULE_ID} | Failed to save preset`, error));
        });
      }
      for (const iconInput of form.querySelectorAll('.dio-preset-icon-choice input[type="radio"]')) {
        iconInput.addEventListener("change", () => this.queueLiveSave(form));
      }
      const gradientDirection = form.querySelector("[data-cone-gradient-direction]");
      gradientDirection?.addEventListener("change", () => {
        updateConeGradientPreview(form);
      updateMultiSectorGradientPreview(form);
        this.queueLiveSave(form);
      });
      updateConeGradientPreview(form);
      updateMultiSectorGradientPreview(form);
    }
  };
  return LayoutPresetsConfigClass;
}

let ActorPickerBlacklistConfigClass = null;
function getActorPickerBlacklistConfigClass() {
  if (ActorPickerBlacklistConfigClass) return ActorPickerBlacklistConfigClass;
  const { ApplicationV2 } = foundry.applications.api;
  ActorPickerBlacklistConfigClass = class DioHUDActorPickerBlacklistConfig extends ApplicationV2 {
    static DEFAULT_OPTIONS = {
      id: "dio-hud-actor-picker-blacklist-config",
      tag: "form",
      classes: ["dio-hud-actor-picker-blacklist-config"],
      position: { width: 480 },
      window: { title: "DIOHUD.Settings.ActorPickerBlacklist.Name", icon: "fa-solid fa-ban" },
      form: { closeOnSubmit: false, submitOnChange: false, handler: this.handleSubmit }
    };

    static async handleSubmit(_event, form, _formData) {
      const raw = String(form?.querySelector?.('[name="actorPickerBlacklist"]')?.value ?? "");
      const names = [...new Set(raw.split(/\r?\n/).map(value => value.trim()).filter(Boolean))];
      await game.settings.set(MODULE_ID, "actorPickerBlacklist", names);
      closePlayerActorPicker();
      ui.notifications?.info(localize("DIOHUD.Settings.ActorPickerBlacklist.Saved"));
    }

    async _renderHTML(_context, _options) {
      const element = document.createElement("div");
      element.className = "dio-actor-picker-blacklist-content";
      const names = actorPickerBlacklistNames();
      element.innerHTML = `
        <p class="dio-actor-picker-blacklist-hint">${escapeHTML(localize("DIOHUD.Settings.ActorPickerBlacklist.WindowHint"))}</p>
        <textarea name="actorPickerBlacklist" rows="12" spellcheck="false">${escapeHTML(names.join("\n"))}</textarea>
        <footer>
          <button type="submit"><i class="fa-solid fa-floppy-disk"></i> ${escapeHTML(localize("DIOHUD.Settings.ActorPickerBlacklist.Save"))}</button>
        </footer>`;
      return element;
    }

    _replaceHTML(result, content, _options) {
      content.replaceChildren(result);
    }
  };
  return ActorPickerBlacklistConfigClass;
}

function subsystemSettingsCheckboxMarkup(key, nameKey, hintKey, checked, disabled = false) {
  return `<label class="dio-token-hud-settings-row${disabled ? " is-disabled" : ""}">
    <input type="checkbox" name="${escapeHTML(key)}"${checked ? " checked" : ""}${disabled ? " disabled" : ""}>
    <span><strong>${escapeHTML(localize(nameKey))}</strong><small>${escapeHTML(localize(hintKey))}</small></span>
  </label>`;
}

function subsystemSettingsNumberMarkup(key, nameKey, hintKey, value, min, max, step = 1, disabled = false) {
  return `<label class="dio-token-hud-settings-value-row${disabled ? " is-disabled" : ""}">
    <span><strong>${escapeHTML(localize(nameKey))}</strong><small>${escapeHTML(localize(hintKey))}</small></span>
    <input type="number" name="${escapeHTML(key)}" value="${escapeHTML(value)}" min="${min}" max="${max}" step="${step}"${disabled ? " disabled" : ""}>
  </label>`;
}

function subsystemSettingsTextMarkup(key, nameKey, hintKey, value) {
  return `<label class="dio-token-hud-settings-value-row">
    <span><strong>${escapeHTML(localize(nameKey))}</strong><small>${escapeHTML(localize(hintKey))}</small></span>
    <input type="text" name="${escapeHTML(key)}" value="${escapeHTML(value)}">
  </label>`;
}

function subsystemSettingsTextareaMarkup(key, nameKey, hintKey, value, rows = 4) {
  return `<label class="dio-token-hud-settings-value-row dio-token-hud-settings-textarea-row">
    <span><strong>${escapeHTML(localize(nameKey))}</strong><small>${escapeHTML(localize(hintKey))}</small></span>
    <textarea name="${escapeHTML(key)}" rows="${Math.max(2, Number(rows) || 4)}">${escapeHTML(value)}</textarea>
  </label>`;
}

function subsystemSettingsSelectMarkup(key, nameKey, hintKey, value, choices) {
  return `<label class="dio-token-hud-settings-value-row">
    <span><strong>${escapeHTML(localize(nameKey))}</strong><small>${escapeHTML(localize(hintKey))}</small></span>
    <select name="${escapeHTML(key)}">
      ${choices.map(choice => `<option value="${escapeHTML(choice.value)}"${String(choice.value) === String(value) ? " selected" : ""}>${escapeHTML(localize(choice.label))}</option>`).join("")}
    </select>
  </label>`;
}

function subsystemSettingsFooterMarkup(saveKey = "DIOHUD.Settings.Submenus.Save") {
  return `<footer><button type="submit"><i class="fa-solid fa-floppy-disk"></i> ${escapeHTML(localize(saveKey))}</button></footer>`;
}

function subsystemSettingsColorMarkup(key, nameKey, hintKey, value) {
  return `<label class="dio-token-hud-settings-value-row">
    <span><strong>${escapeHTML(localize(nameKey))}</strong><small>${escapeHTML(localize(hintKey))}</small></span>
    <span class="dio-token-hud-settings-color"><input type="color" name="${escapeHTML(key)}" value="${escapeHTML(value)}"></span>
  </label>`;
}

function subsystemSettingsFilePickerMarkup(key, nameKey, hintKey, value, type = "image") {
  return `<label class="dio-token-hud-settings-value-row dio-targeting-file-picker-row">
    <span><strong>${escapeHTML(localize(nameKey))}</strong><small>${escapeHTML(localize(hintKey))}</small></span>
    <file-picker name="${escapeHTML(key)}" type="${escapeHTML(type)}" value="${escapeHTML(value)}"></file-picker>
  </label>`;
}

let MainHudSettingsConfigClass = null;
function getMainHudSettingsConfigClass() {
  if (MainHudSettingsConfigClass) return MainHudSettingsConfigClass;
  const { ApplicationV2 } = foundry.applications.api;
  MainHudSettingsConfigClass = class DioHUDMainHudSettingsConfig extends ApplicationV2 {
    static DEFAULT_OPTIONS = {
      id: "dio-hud-main-hud-settings-config",
      tag: "form",
      classes: ["dio-hud-token-hud-settings-config", "dio-hud-main-hud-settings-config"],
      position: { width: 680 },
      window: { title: "DIOHUD.Settings.MainHudMenu.Name", icon: "fa-solid fa-dice-d20" },
      form: { closeOnSubmit: false, submitOnChange: false, handler: this.handleSubmit }
    };

    static async handleSubmit(_event, form, _formData) {
      // A role change or stale form must not reset fields that were not rendered.
      const gm = Boolean(game.user?.isGM);
      const autoKeys = gm ? ["autoGMScene", "autoGMCombat"] : ["autoPlayer", "autoPlayerCombat"];
      const field = key => form?.querySelector?.(`[name="${key}"]`);
      const saveCheckbox = async (key, world = false) => {
        const input = field(key);
        if (!input || input.disabled || (world && !game.user?.isGM)) return;
        const value = Boolean(input.checked);
        if (moduleSetting(key, undefined) !== value) await game.settings.set(MODULE_ID, key, value);
      };
      for (const key of [...autoKeys, "keepLast", "hideOverlap", "doubleClickPortraitSheet"]) {
        await saveCheckbox(key);
      }
      if (gm && game.user?.isGM) {
        const recentInput = field("actorPickerRecentCount");
        const recentRaw = Number(recentInput?.value);
        if (recentInput && !recentInput.disabled && String(recentInput.value).trim() && Number.isFinite(recentRaw)) {
          const value = Math.max(1, Math.min(20, Math.round(recentRaw)));
          if (moduleSetting("actorPickerRecentCount", 5) !== value) await game.settings.set(MODULE_ID, "actorPickerRecentCount", value);
        }
        for (const key of ["allowPlayerResourcePanel", "allowPlayerHpSpEdit", "allowPlayerHpResourceEdit",
          "allowPlayerSpResourceEdit", "allowPlayerInspirationEdit", "allowPlayerChargeEdit", "allowPlayerExhaustionEdit",
          "allowPlayerEffectApply", "allowPlayerEffectRemove", "allowPlayerEffectDuration"]) {
          await saveCheckbox(key, true);
        }
        const blacklist = field("actorPickerBlacklist");
        if (game.user?.isGM && blacklist && !blacklist.disabled) {
          const names = [...new Set(String(blacklist.value ?? "").split(/\r?\n/).map(value => value.trim()).filter(Boolean))];
          if (JSON.stringify(moduleSetting("actorPickerBlacklist", ["Group Map"])) !== JSON.stringify(names)) {
            await game.settings.set(MODULE_ID, "actorPickerBlacklist", names);
            closePlayerActorPicker();
          }
        }
      }
      scheduleRender();
      ui.notifications?.info(localize("DIOHUD.Settings.MainHudMenu.Saved"));
    }

    async _renderHTML() {
      const gm = Boolean(game.user?.isGM);
      const element = document.createElement("div");
      element.className = "dio-token-hud-settings-content";
      element.innerHTML = `
        <p class="dio-token-hud-settings-hint">${escapeHTML(localize("DIOHUD.Settings.MainHudMenu.Hint"))}</p>
        ${gm
          ? subsystemSettingsCheckboxMarkup("autoGMScene", "DIOHUD.Settings.AutoGMScene.Name", "DIOHUD.Settings.AutoGMScene.Hint", Boolean(moduleSetting("autoGMScene", false)))
            + subsystemSettingsCheckboxMarkup("autoGMCombat", "DIOHUD.Settings.AutoGMCombat.Name", "DIOHUD.Settings.AutoGMCombat.Hint", Boolean(moduleSetting("autoGMCombat", false)))
          : subsystemSettingsCheckboxMarkup("autoPlayer", "DIOHUD.Settings.AutoPlayer.Name", "DIOHUD.Settings.AutoPlayer.Hint", Boolean(moduleSetting("autoPlayer", false)))
            + subsystemSettingsCheckboxMarkup("autoPlayerCombat", "DIOHUD.Settings.AutoPlayerCombat.Name", "DIOHUD.Settings.AutoPlayerCombat.Hint", Boolean(moduleSetting("autoPlayerCombat", false)))}
        ${subsystemSettingsCheckboxMarkup("keepLast", "DIOHUD.Settings.KeepLast.Name", "DIOHUD.Settings.KeepLast.Hint", Boolean(moduleSetting("keepLast", false)))}
        ${subsystemSettingsCheckboxMarkup("hideOverlap", "DIOHUD.Settings.HideOverlap.Name", "DIOHUD.Settings.HideOverlap.Hint", Boolean(moduleSetting("hideOverlap", true)))}
        ${subsystemSettingsCheckboxMarkup("doubleClickPortraitSheet", "DIOHUD.Settings.DoubleClickPortraitSheet.Name", "DIOHUD.Settings.DoubleClickPortraitSheet.Hint", Boolean(moduleSetting("doubleClickPortraitSheet", true)))}
        ${gm ? subsystemSettingsNumberMarkup("actorPickerRecentCount", "DIOHUD.Settings.ActorPickerRecentCount.Name", "DIOHUD.Settings.ActorPickerRecentCount.Hint", Number(moduleSetting("actorPickerRecentCount", 5)) || 5, 1, 20, 1) : ""}
        <fieldset class="dio-subsystem-settings-group"><legend>${escapeHTML(localize("DIOHUD.Settings.MainHudMenu.WorldGroup"))}</legend>
          ${subsystemSettingsCheckboxMarkup("allowPlayerResourcePanel", "DIOHUD.Settings.AllowPlayerResourcePanel.Name", "DIOHUD.Settings.AllowPlayerResourcePanel.Hint", Boolean(moduleSetting("allowPlayerResourcePanel", false)), !gm)}
          ${subsystemSettingsCheckboxMarkup("allowPlayerHpSpEdit", "DIOHUD.Settings.AllowPlayerHpSpEdit.Name", "DIOHUD.Settings.AllowPlayerHpSpEdit.Hint", Boolean(moduleSetting("allowPlayerHpSpEdit", false)), !gm)}
          ${subsystemSettingsCheckboxMarkup("allowPlayerHpResourceEdit", "DIOHUD.Settings.AllowPlayerHpResourceEdit.Name", "DIOHUD.Settings.AllowPlayerHpResourceEdit.Hint", moduleSetting("allowPlayerHpResourceEdit", true) !== false, !gm)}
          ${subsystemSettingsCheckboxMarkup("allowPlayerSpResourceEdit", "DIOHUD.Settings.AllowPlayerSpResourceEdit.Name", "DIOHUD.Settings.AllowPlayerSpResourceEdit.Hint", moduleSetting("allowPlayerSpResourceEdit", true) !== false, !gm)}
          ${subsystemSettingsCheckboxMarkup("allowPlayerInspirationEdit", "DIOHUD.Settings.AllowPlayerInspirationEdit.Name", "DIOHUD.Settings.AllowPlayerInspirationEdit.Hint", moduleSetting("allowPlayerInspirationEdit", true) !== false, !gm)}
          ${subsystemSettingsCheckboxMarkup("allowPlayerChargeEdit", "DIOHUD.Settings.AllowPlayerChargeEdit.Name", "DIOHUD.Settings.AllowPlayerChargeEdit.Hint", Boolean(moduleSetting("allowPlayerChargeEdit", false)), !gm)}
          ${subsystemSettingsCheckboxMarkup("allowPlayerExhaustionEdit", "DIOHUD.Settings.AllowPlayerExhaustionEdit.Name", "DIOHUD.Settings.AllowPlayerExhaustionEdit.Hint", moduleSetting("allowPlayerExhaustionEdit", true) !== false, !gm)}
          ${subsystemSettingsCheckboxMarkup("allowPlayerEffectApply", "DIOHUD.Settings.AllowPlayerEffectApply.Name", "DIOHUD.Settings.AllowPlayerEffectApply.Hint", moduleSetting("allowPlayerEffectApply", true) !== false, !gm)}
          ${subsystemSettingsCheckboxMarkup("allowPlayerEffectRemove", "DIOHUD.Settings.AllowPlayerEffectRemove.Name", "DIOHUD.Settings.AllowPlayerEffectRemove.Hint", moduleSetting("allowPlayerEffectRemove", true) !== false, !gm)}
          ${subsystemSettingsCheckboxMarkup("allowPlayerEffectDuration", "DIOHUD.Settings.AllowPlayerEffectDuration.Name", "DIOHUD.Settings.AllowPlayerEffectDuration.Hint", moduleSetting("allowPlayerEffectDuration", true) !== false, !gm)}
          <label class="dio-subsystem-settings-textarea${gm ? "" : " is-disabled"}"><span><strong>${escapeHTML(localize("DIOHUD.Settings.ActorPickerBlacklist.Name"))}</strong><small>${escapeHTML(localize("DIOHUD.Settings.ActorPickerBlacklist.WindowHint"))}</small></span><textarea name="actorPickerBlacklist" rows="6" spellcheck="false"${gm ? "" : " disabled"}>${escapeHTML(actorPickerBlacklistNames().join("\n"))}</textarea></label>
        </fieldset>
        ${subsystemSettingsFooterMarkup()}`;
      return element;
    }

    _replaceHTML(result, content) { content.replaceChildren(result); }
  };
  return MainHudSettingsConfigClass;
}

// Restricted settings menus share the same small write gate. Missing/disabled
// inputs and invalid values are not requests to restore defaults.
async function saveWorldSettingField(form, key, read) {
  if (!game.user?.isGM) return false;
  const input = form?.querySelector?.(`[name="${key}"]`);
  if (!input || input.disabled) return false;
  const current = moduleSetting(key, undefined);
  const value = read(input, current);
  if (value === undefined || Object.is(value, current)) return false;
  await game.settings.set(MODULE_ID, key, value);
  return true;
}

function readWorldSettingNumber(input, min, max, integer = false) {
  const raw = String(input.value ?? "").trim();
  const number = Number(raw);
  if (!raw || !Number.isFinite(number)) return undefined;
  return Math.max(min, Math.min(max, integer ? Math.round(number) : number));
}

let SceneOverlaySettingsConfigClass = null;
function getSceneOverlaySettingsConfigClass() {
  if (SceneOverlaySettingsConfigClass) return SceneOverlaySettingsConfigClass;
  const { ApplicationV2 } = foundry.applications.api;
  SceneOverlaySettingsConfigClass = class DioHUDSceneOverlaySettingsConfig extends ApplicationV2 {
    static DEFAULT_OPTIONS = {
      id: "dio-hud-scene-overlay-settings-config",
      tag: "form",
      classes: ["dio-hud-token-hud-settings-config", "dio-hud-scene-overlay-settings-config"],
      position: { width: 680 },
      window: { title: "DIOHUD.Settings.SceneOverlayMenu.Name", icon: "fa-solid fa-layer-group" },
      form: { closeOnSubmit: false, submitOnChange: false, handler: this.handleSubmit }
    };

    static async handleSubmit(_event, form, _formData) {
      if (!game.user?.isGM) return;
      let changed = false;
      for (const key of ["movementRangeOverlay", "targetDistanceIndicatorEnabled", "rulerDragDistanceIndicatorEnabled", "tokenDragDistanceIndicatorEnabled", "tokenHoverDistanceIndicatorEnabled"]) {
        changed = await saveWorldSettingField(form, key, input => Boolean(input.checked)) || changed;
      }
      for (const [key, fallback] of [
        [TURN_INDICATOR_SETTINGS.currentImage, TURN_INDICATOR_DEFAULTS.currentImage],
        [TURN_INDICATOR_SETTINGS.nextImage, TURN_INDICATOR_DEFAULTS.nextImage],
        [TURN_INDICATOR_SETTINGS.currentColor, TURN_INDICATOR_DEFAULTS.currentColor],
        [TURN_INDICATOR_SETTINGS.nextColor, TURN_INDICATOR_DEFAULTS.nextColor]
      ]) {
        changed = await saveWorldSettingField(form, key, input => String(input.value ?? "").trim() || fallback) || changed;
      }
      changed = await saveWorldSettingField(form, MOVEMENT_RULER_SETTINGS.nodeSize,
        input => readWorldSettingNumber(input, 8, 32)) || changed;
      if (!game.user?.isGM) return;
      if (changed) {
        movementRulerSubsystem.refresh();
        turnIndicatorSubsystem.refresh({ reloadTextures: true });
        if (movementRangeSubsystem.hasCache()) scheduleMovementRangeOverlayRedraw();
        else scheduleMovementRangeOverlayRefresh();
        scheduleHudTargetDistanceIndicatorRefresh();
      }
      ui.notifications?.info(localize("DIOHUD.Settings.SceneOverlayMenu.Saved"));
    }

    async _renderHTML() {
      const element = document.createElement("div");
      element.className = "dio-token-hud-settings-content";
      element.innerHTML = `
        <p class="dio-token-hud-settings-hint">${escapeHTML(localize("DIOHUD.Settings.SceneOverlayMenu.Hint"))}</p>
        <fieldset class="dio-subsystem-settings-group"><legend>${escapeHTML(localize("DIOHUD.Settings.SceneOverlayMenu.Movement"))}</legend>
          ${subsystemSettingsCheckboxMarkup("movementRangeOverlay", "DIOHUD.Settings.MovementRangeOverlay.Name", "DIOHUD.Settings.MovementRangeOverlay.Hint", Boolean(moduleSetting("movementRangeOverlay", true)))}
          ${subsystemSettingsNumberMarkup(MOVEMENT_RULER_SETTINGS.nodeSize, "DIOHUD.Settings.TraveledPathNodeSize.Name", "DIOHUD.Settings.TraveledPathNodeSize.Hint", Number(moduleSetting(MOVEMENT_RULER_SETTINGS.nodeSize, MOVEMENT_RULER_DEFAULTS.nodeSize)), 8, 32, 1)}
        </fieldset>
        <fieldset class="dio-subsystem-settings-group"><legend>${escapeHTML(localize("DIOHUD.Settings.SceneOverlayMenu.Distance"))}</legend>
          ${subsystemSettingsCheckboxMarkup("targetDistanceIndicatorEnabled", "DIOHUD.Settings.Layout.targetDistanceIndicatorEnabled.Name", "DIOHUD.Settings.Layout.targetDistanceIndicatorEnabled.Hint", Boolean(moduleSetting("targetDistanceIndicatorEnabled", true)))}
          ${subsystemSettingsCheckboxMarkup("rulerDragDistanceIndicatorEnabled", "DIOHUD.Settings.Layout.rulerDragDistanceIndicatorEnabled.Name", "DIOHUD.Settings.Layout.rulerDragDistanceIndicatorEnabled.Hint", Boolean(moduleSetting("rulerDragDistanceIndicatorEnabled", true)))}
          ${subsystemSettingsCheckboxMarkup("tokenDragDistanceIndicatorEnabled", "DIOHUD.Settings.Layout.tokenDragDistanceIndicatorEnabled.Name", "DIOHUD.Settings.Layout.tokenDragDistanceIndicatorEnabled.Hint", Boolean(moduleSetting("tokenDragDistanceIndicatorEnabled", true)))}
          ${subsystemSettingsCheckboxMarkup("tokenHoverDistanceIndicatorEnabled", "DIOHUD.Settings.Layout.tokenHoverDistanceIndicatorEnabled.Name", "DIOHUD.Settings.Layout.tokenHoverDistanceIndicatorEnabled.Hint", Boolean(moduleSetting("tokenHoverDistanceIndicatorEnabled", true)))}
        </fieldset>
        <fieldset class="dio-subsystem-settings-group"><legend>${escapeHTML(localize("DIOHUD.Settings.SceneOverlayMenu.TurnIndicators"))}</legend>
          ${subsystemSettingsFilePickerMarkup(TURN_INDICATOR_SETTINGS.currentImage, "DIOHUD.Settings.CurrentTurnIndicatorImage.Name", "DIOHUD.Settings.CurrentTurnIndicatorImage.Hint", String(moduleSetting(TURN_INDICATOR_SETTINGS.currentImage, TURN_INDICATOR_DEFAULTS.currentImage)))}
          ${subsystemSettingsColorMarkup(TURN_INDICATOR_SETTINGS.currentColor, "DIOHUD.Settings.CurrentTurnIndicatorColor.Name", "DIOHUD.Settings.CurrentTurnIndicatorColor.Hint", String(moduleSetting(TURN_INDICATOR_SETTINGS.currentColor, TURN_INDICATOR_DEFAULTS.currentColor)))}
          ${subsystemSettingsFilePickerMarkup(TURN_INDICATOR_SETTINGS.nextImage, "DIOHUD.Settings.NextTurnIndicatorImage.Name", "DIOHUD.Settings.NextTurnIndicatorImage.Hint", String(moduleSetting(TURN_INDICATOR_SETTINGS.nextImage, TURN_INDICATOR_DEFAULTS.nextImage)))}
          ${subsystemSettingsColorMarkup(TURN_INDICATOR_SETTINGS.nextColor, "DIOHUD.Settings.NextTurnIndicatorColor.Name", "DIOHUD.Settings.NextTurnIndicatorColor.Hint", String(moduleSetting(TURN_INDICATOR_SETTINGS.nextColor, TURN_INDICATOR_DEFAULTS.nextColor)))}
        </fieldset>
        ${subsystemSettingsFooterMarkup()}`;
      return element;
    }

    _replaceHTML(result, content) { content.replaceChildren(result); }
  };
  return SceneOverlaySettingsConfigClass;
}

let CombatCarouselSettingsConfigClass = null;
function getCombatCarouselSettingsConfigClass() {
  if (CombatCarouselSettingsConfigClass) return CombatCarouselSettingsConfigClass;
  const { ApplicationV2 } = foundry.applications.api;
  const keys = combatCarousel.settings;
  CombatCarouselSettingsConfigClass = class DioHUDCombatCarouselSettingsConfig extends ApplicationV2 {
    static DEFAULT_OPTIONS = {
      id: "dio-hud-combat-carousel-settings-config",
      tag: "form",
      classes: ["dio-hud-token-hud-settings-config", "dio-hud-combat-carousel-settings-config"],
      position: { width: 650 },
      window: { title: "DIOHUD.Settings.CombatCarouselMenu.Name", icon: "fa-solid fa-images" },
      form: { closeOnSubmit: false, submitOnChange: false, handler: this.handleSubmit }
    };

    static async handleSubmit(_event, form, _formData) {
      if (!game.user?.isGM) return;
      let changed = false;
      const save = async (key, read) => {
        changed = await saveWorldSettingField(form, keys[key], read) || changed;
      };
      for (const key of ["enabled", "hideUiInZone", "showIndicatorValues", "cameraFollowGM", "cameraFollowPlayers",
        "cameraAvoidHiddenPlayers", "hideNpcUntilTurn", "hideUnseenUntilTurn", "skipDefeated", "turnTimerEnabled"]) {
        await save(key, input => Boolean(input.checked));
      }
      for (const [key, min, max, integer] of [
        ["savedRounds", 1, 10, true], ["portraitSize", 50, 200, false], ["currentScale", 1, 2, false],
        ["turnTimerSeconds", 0, 3600, true], ["turnTimerSize", 24, 120, false], ["turnTimerFontSize", 8, 48, false]
      ]) await save(key, input => readWorldSettingNumber(input, min, max, integer));
      for (const [key, choices] of [
        ["imageSource", ["portrait", "token"]],
        ["initiativePermissionLevel", ["NONE", "LIMITED", "OBSERVER", "OWNER"]],
        ["turnNotificationPermissionLevel", ["NONE", "LIMITED", "OBSERVER", "OWNER"]],
        ["turnNotificationAlignment", ["left", "center", "right"]]
      ]) await save(key, input => choices.includes(input.value) ? input.value : undefined);
      for (const key of ["currentBackdropColor", "participantHighlightColor", "turnTimerColor", "turnTimerFontColor"]) {
        await save(key, input => {
          const value = String(input.value ?? "").trim();
          return /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(value) ? value : undefined;
        });
      }
      for (const [key, label] of [["turnStartText", "TurnStartDefault"], ["nextTurnText", "NextTurnDefault"]]) {
        await save(key, (input, current) => {
          const value = String(input.value ?? "");
          return !current && value === localize(`DIOHUD.CombatCarousel.${label}`) ? current : value;
        });
      }
      if (!game.user?.isGM) return;
      if (changed) combatCarousel.render({ resetScroll: true });
      ui.notifications?.info(localize("DIOHUD.Settings.CombatCarouselMenu.Saved"));
    }

    async _renderHTML() {
      const element = document.createElement("div");
      element.className = "dio-token-hud-settings-content";
      element.innerHTML = `
        <p class="dio-token-hud-settings-hint">${escapeHTML(localize("DIOHUD.Settings.CombatCarouselMenu.Hint"))}</p>
        ${subsystemSettingsCheckboxMarkup(keys.enabled, "DIOHUD.Settings.CombatCarousel.Enabled.Name", "DIOHUD.Settings.CombatCarousel.Enabled.Hint", Boolean(moduleSetting(keys.enabled, combatCarousel.defaults.enabled)))}
        ${subsystemSettingsCheckboxMarkup(keys.hideUiInZone, "DIOHUD.Settings.CombatCarousel.HideUiInZone.Name", "DIOHUD.Settings.CombatCarousel.HideUiInZone.Hint", Boolean(moduleSetting(keys.hideUiInZone, combatCarousel.defaults.hideUiInZone)))}
        ${subsystemSettingsCheckboxMarkup(keys.cameraFollowGM, "DIOHUD.Settings.CombatCarousel.CameraFollowGM.Name", "DIOHUD.Settings.CombatCarousel.CameraFollowGM.Hint", Boolean(moduleSetting(keys.cameraFollowGM, combatCarousel.defaults.cameraFollowGM)))}
        ${subsystemSettingsCheckboxMarkup(keys.cameraFollowPlayers, "DIOHUD.Settings.CombatCarousel.CameraFollowPlayers.Name", "DIOHUD.Settings.CombatCarousel.CameraFollowPlayers.Hint", Boolean(moduleSetting(keys.cameraFollowPlayers, combatCarousel.defaults.cameraFollowPlayers)))}
        ${subsystemSettingsCheckboxMarkup(keys.cameraAvoidHiddenPlayers, "DIOHUD.Settings.CombatCarousel.CameraAvoidHiddenPlayers.Name", "DIOHUD.Settings.CombatCarousel.CameraAvoidHiddenPlayers.Hint", Boolean(moduleSetting(keys.cameraAvoidHiddenPlayers, combatCarousel.defaults.cameraAvoidHiddenPlayers)))}
        ${subsystemSettingsCheckboxMarkup(keys.hideNpcUntilTurn, "DIOHUD.Settings.CombatCarousel.HideNpcUntilTurn.Name", "DIOHUD.Settings.CombatCarousel.HideNpcUntilTurn.Hint", Boolean(moduleSetting(keys.hideNpcUntilTurn, combatCarousel.defaults.hideNpcUntilTurn)))}
        ${subsystemSettingsCheckboxMarkup(keys.hideUnseenUntilTurn, "DIOHUD.Settings.CombatCarousel.HideUnseenUntilTurn.Name", "DIOHUD.Settings.CombatCarousel.HideUnseenUntilTurn.Hint", Boolean(moduleSetting(keys.hideUnseenUntilTurn, combatCarousel.defaults.hideUnseenUntilTurn)))}
        ${subsystemSettingsCheckboxMarkup(keys.skipDefeated, "DIOHUD.Settings.CombatCarousel.SkipDefeated.Name", "DIOHUD.Settings.CombatCarousel.SkipDefeated.Hint", Boolean(moduleSetting(keys.skipDefeated, combatCarousel.defaults.skipDefeated)))}
        ${subsystemSettingsCheckboxMarkup(keys.showIndicatorValues, "DIOHUD.Settings.CombatCarousel.ShowIndicatorValues.Name", "DIOHUD.Settings.CombatCarousel.ShowIndicatorValues.Hint", Boolean(moduleSetting(keys.showIndicatorValues, combatCarousel.defaults.showIndicatorValues)))}
        ${subsystemSettingsSelectMarkup(keys.initiativePermissionLevel, "DIOHUD.Settings.CombatCarousel.InitiativePermissionLevel.Name", "DIOHUD.Settings.CombatCarousel.InitiativePermissionLevel.Hint", String(moduleSetting(keys.initiativePermissionLevel, combatCarousel.defaults.initiativePermissionLevel)), [
          { value: "NONE", label: "DIOHUD.Settings.CombatCarousel.InitiativePermissionLevel.None" },
          { value: "LIMITED", label: "DIOHUD.Settings.CombatCarousel.InitiativePermissionLevel.Limited" },
          { value: "OBSERVER", label: "DIOHUD.Settings.CombatCarousel.InitiativePermissionLevel.Observer" },
          { value: "OWNER", label: "DIOHUD.Settings.CombatCarousel.InitiativePermissionLevel.Owner" }
        ])}
        ${subsystemSettingsNumberMarkup(keys.savedRounds, "DIOHUD.Settings.CombatCarousel.SavedRounds.Name", "DIOHUD.Settings.CombatCarousel.SavedRounds.Hint", Number(moduleSetting(keys.savedRounds, combatCarousel.defaults.savedRounds)), 1, 10, 1)}
        ${subsystemSettingsSelectMarkup(keys.imageSource, "DIOHUD.Settings.CombatCarousel.ImageSource.Name", "DIOHUD.Settings.CombatCarousel.ImageSource.Hint", String(moduleSetting(keys.imageSource, combatCarousel.defaults.imageSource)), [
          { value: "portrait", label: "DIOHUD.Settings.CombatCarousel.ImageSource.Portrait" },
          { value: "token", label: "DIOHUD.Settings.CombatCarousel.ImageSource.Token" }
        ])}
        ${subsystemSettingsNumberMarkup(keys.portraitSize, "DIOHUD.Settings.CombatCarousel.PortraitSize.Name", "DIOHUD.Settings.CombatCarousel.PortraitSize.Hint", Number(moduleSetting(keys.portraitSize, combatCarousel.defaults.portraitSize)), 50, 200, 5)}
        ${subsystemSettingsNumberMarkup(keys.currentScale, "DIOHUD.Settings.CombatCarousel.CurrentScale.Name", "DIOHUD.Settings.CombatCarousel.CurrentScale.Hint", Number(moduleSetting(keys.currentScale, combatCarousel.defaults.currentScale)), 1, 2, 0.05)}
        ${subsystemSettingsColorMarkup(keys.currentBackdropColor, "DIOHUD.Settings.CombatCarousel.CurrentBackdropColor.Name", "DIOHUD.Settings.CombatCarousel.CurrentBackdropColor.Hint", String(moduleSetting(keys.currentBackdropColor, combatCarousel.defaults.currentBackdropColor)))}
        ${subsystemSettingsColorMarkup(keys.participantHighlightColor, "DIOHUD.Settings.CombatCarousel.ParticipantHighlightColor.Name", "DIOHUD.Settings.CombatCarousel.ParticipantHighlightColor.Hint", String(moduleSetting(keys.participantHighlightColor, combatCarousel.defaults.participantHighlightColor)))}
        <fieldset class="dio-subsystem-settings-group"><legend>${escapeHTML(localize("DIOHUD.Settings.CombatCarousel.TimerGroup"))}</legend>
          ${subsystemSettingsCheckboxMarkup(keys.turnTimerEnabled, "DIOHUD.Settings.CombatCarousel.TurnTimerEnabled.Name", "DIOHUD.Settings.CombatCarousel.TurnTimerEnabled.Hint", Boolean(moduleSetting(keys.turnTimerEnabled, combatCarousel.defaults.turnTimerEnabled)))}
          ${subsystemSettingsNumberMarkup(keys.turnTimerSeconds, "DIOHUD.Settings.CombatCarousel.TurnTimerSeconds.Name", "DIOHUD.Settings.CombatCarousel.TurnTimerSeconds.Hint", Number(moduleSetting(keys.turnTimerSeconds, combatCarousel.defaults.turnTimerSeconds)), 0, 3600, 1)}
          ${subsystemSettingsNumberMarkup(keys.turnTimerSize, "DIOHUD.Settings.CombatCarousel.TurnTimerSize.Name", "DIOHUD.Settings.CombatCarousel.TurnTimerSize.Hint", Number(moduleSetting(keys.turnTimerSize, combatCarousel.defaults.turnTimerSize)), 24, 120, 1)}
          ${subsystemSettingsColorMarkup(keys.turnTimerColor, "DIOHUD.Settings.CombatCarousel.TurnTimerColor.Name", "DIOHUD.Settings.CombatCarousel.TurnTimerColor.Hint", String(moduleSetting(keys.turnTimerColor, combatCarousel.defaults.turnTimerColor)))}
          ${subsystemSettingsColorMarkup(keys.turnTimerFontColor, "DIOHUD.Settings.CombatCarousel.TurnTimerFontColor.Name", "DIOHUD.Settings.CombatCarousel.TurnTimerFontColor.Hint", String(moduleSetting(keys.turnTimerFontColor, combatCarousel.defaults.turnTimerFontColor)))}
          ${subsystemSettingsNumberMarkup(keys.turnTimerFontSize, "DIOHUD.Settings.CombatCarousel.TurnTimerFontSize.Name", "DIOHUD.Settings.CombatCarousel.TurnTimerFontSize.Hint", Number(moduleSetting(keys.turnTimerFontSize, combatCarousel.defaults.turnTimerFontSize)), 8, 48, 1)}
          ${subsystemSettingsSelectMarkup(keys.turnNotificationPermissionLevel, "DIOHUD.Settings.CombatCarousel.TurnNotificationPermissionLevel.Name", "DIOHUD.Settings.CombatCarousel.TurnNotificationPermissionLevel.Hint", String(moduleSetting(keys.turnNotificationPermissionLevel, combatCarousel.defaults.turnNotificationPermissionLevel)), [
            { value: "NONE", label: "DIOHUD.Settings.CombatCarousel.InitiativePermissionLevel.None" },
            { value: "LIMITED", label: "DIOHUD.Settings.CombatCarousel.InitiativePermissionLevel.Limited" },
            { value: "OBSERVER", label: "DIOHUD.Settings.CombatCarousel.InitiativePermissionLevel.Observer" },
            { value: "OWNER", label: "DIOHUD.Settings.CombatCarousel.InitiativePermissionLevel.Owner" }
          ])}
          ${subsystemSettingsTextareaMarkup(keys.turnStartText, "DIOHUD.Settings.CombatCarousel.TurnStartText.Name", "DIOHUD.Settings.CombatCarousel.TurnStartText.Hint", String(moduleSetting(keys.turnStartText, "") || localize("DIOHUD.CombatCarousel.TurnStartDefault")), 4)}
          ${subsystemSettingsSelectMarkup(keys.turnNotificationAlignment, "DIOHUD.Settings.CombatCarousel.TurnNotificationAlignment.Name", "DIOHUD.Settings.CombatCarousel.TurnNotificationAlignment.Hint", String(moduleSetting(keys.turnNotificationAlignment, combatCarousel.defaults.turnNotificationAlignment)), [
            { value: "left", label: "DIOHUD.Settings.CombatCarousel.TurnNotificationAlignment.Left" },
            { value: "center", label: "DIOHUD.Settings.CombatCarousel.TurnNotificationAlignment.Center" },
            { value: "right", label: "DIOHUD.Settings.CombatCarousel.TurnNotificationAlignment.Right" }
          ])}
          ${subsystemSettingsTextareaMarkup(keys.nextTurnText, "DIOHUD.Settings.CombatCarousel.NextTurnText.Name", "DIOHUD.Settings.CombatCarousel.NextTurnText.Hint", String(moduleSetting(keys.nextTurnText, "") || localize("DIOHUD.CombatCarousel.NextTurnDefault")), 4)}
        </fieldset>
        ${subsystemSettingsFooterMarkup()}`;
      return element;
    }

    _replaceHTML(result, content) { content.replaceChildren(result); }
  };
  return CombatCarouselSettingsConfigClass;
}

let TargetingSettingsConfigClass = null;
function getTargetingSettingsConfigClass() {
  if (TargetingSettingsConfigClass) return TargetingSettingsConfigClass;
  const { ApplicationV2 } = foundry.applications.api;
  TargetingSettingsConfigClass = class DioHUDTargetingSettingsConfig extends ApplicationV2 {
    static DEFAULT_OPTIONS = {
      id: "dio-hud-targeting-settings-config",
      tag: "form",
      classes: ["dio-hud-token-hud-settings-config", "dio-hud-targeting-settings-config"],
      position: { width: 650 },
      window: { title: "DIOHUD.Settings.TargetingMenu.Name", icon: "fa-solid fa-crosshairs" },
      form: { closeOnSubmit: false, submitOnChange: false, handler: this.handleSubmit }
    };

    static async handleSubmit(_event, form, _formData) {
      if (!game.user?.isGM) return;
      let changed = false;
      for (const [key, fallback] of [
        [TARGETING_SETTINGS.indicatorImage, TARGETING_DEFAULTS.indicatorImage],
        [TARGETING_SETTINGS.indicatorColor, TARGETING_DEFAULTS.indicatorColor]
      ]) changed = await saveWorldSettingField(form, key, input => String(input.value ?? "").trim() || fallback) || changed;
      if (!game.user?.isGM) return;
      if (changed) targetingSubsystem.refreshTargetIndicators({ reloadTexture: true });
      ui.notifications?.info(localize("DIOHUD.Settings.TargetingMenu.Saved"));
    }

    async _renderHTML() {
      const element = document.createElement("div");
      element.className = "dio-token-hud-settings-content";
      element.innerHTML = `
        <p class="dio-token-hud-settings-hint">${escapeHTML(localize("DIOHUD.Settings.TargetingMenu.Hint"))}</p>
        ${subsystemSettingsFilePickerMarkup(TARGETING_SETTINGS.indicatorImage, "DIOHUD.Settings.TargetIndicatorImage.Name", "DIOHUD.Settings.TargetIndicatorImage.Hint", String(moduleSetting(TARGETING_SETTINGS.indicatorImage, TARGETING_DEFAULTS.indicatorImage)))}
        ${subsystemSettingsColorMarkup(TARGETING_SETTINGS.indicatorColor, "DIOHUD.Settings.TargetIndicatorColor.Name", "DIOHUD.Settings.TargetIndicatorColor.Hint", String(moduleSetting(TARGETING_SETTINGS.indicatorColor, TARGETING_DEFAULTS.indicatorColor)))}
        ${subsystemSettingsFooterMarkup()}`;
      return element;
    }

    _replaceHTML(result, content) { content.replaceChildren(result); }
  };
  return TargetingSettingsConfigClass;
}

let LifecycleSettingsConfigClass = null;
function getLifecycleSettingsConfigClass() {
  if (LifecycleSettingsConfigClass) return LifecycleSettingsConfigClass;
  const { ApplicationV2 } = foundry.applications.api;
  LifecycleSettingsConfigClass = class DioHUDLifecycleSettingsConfig extends ApplicationV2 {
    static DEFAULT_OPTIONS = {
      id: "dio-hud-lifecycle-settings-config",
      tag: "form",
      classes: ["dio-hud-token-hud-settings-config", "dio-hud-lifecycle-settings-config"],
      position: { width: 650 },
      window: { title: "DIOHUD.Settings.LifecycleMenu.Name", icon: "fa-solid fa-hourglass-half" },
      form: { closeOnSubmit: false, submitOnChange: false, handler: this.handleSubmit }
    };

    static async handleSubmit(_event, form, _formData) {
      if (!game.user?.isGM) return;
      for (const key of [CALENDAR_REALTIME_SYNC_SETTING, INSTANT_REGION_CLEANUP_SETTING, TIMED_REGION_CLEANUP_SETTING]) {
        await saveWorldSettingField(form, key, input => Boolean(input.checked));
      }
      await saveWorldSettingField(form, EFFECT_TIMER_MAX_UNIT_SETTING,
        input => EFFECT_TIMER_MAX_UNIT_CHOICES.includes(input.value) ? input.value : undefined);
      await saveWorldSettingField(form, TIMED_EFFECT_SHIFT_RMB_SETTING,
        input => TIMED_EFFECT_SHIFT_RMB_CHOICES.includes(input.value) ? input.value : undefined);
      if (game.user?.isGM) ui.notifications?.info(localize("DIOHUD.Settings.LifecycleMenu.Saved"));
    }

    async _renderHTML() {
      const element = document.createElement("div");
      element.className = "dio-token-hud-settings-content";
      element.innerHTML = `
        <p class="dio-token-hud-settings-hint">${escapeHTML(localize("DIOHUD.Settings.LifecycleMenu.Hint"))}</p>
        ${subsystemSettingsCheckboxMarkup(CALENDAR_REALTIME_SYNC_SETTING, "DIOHUD.Settings.CalendarRealTimeSync.Name", "DIOHUD.Settings.CalendarRealTimeSync.Hint", Boolean(moduleSetting(CALENDAR_REALTIME_SYNC_SETTING, false)))}
        ${subsystemSettingsSelectMarkup(EFFECT_TIMER_MAX_UNIT_SETTING, "DIOHUD.Settings.EffectTimerMaxUnit.Name", "DIOHUD.Settings.EffectTimerMaxUnit.Hint", normalizedEffectTimerMaxUnit(), EFFECT_TIMER_MAX_UNIT_CHOICES.map(unit => ({ value: unit, label: EFFECT_TIMER_UNITS[unit].label })))}
        ${subsystemSettingsSelectMarkup(TIMED_EFFECT_SHIFT_RMB_SETTING, "DIOHUD.Settings.TimedEffectShiftRightClick.Name", "DIOHUD.Settings.TimedEffectShiftRightClick.Hint", normalizedTimedEffectShiftRightClickMode(), TIMED_EFFECT_SHIFT_RMB_CHOICES.map(choice => ({ value: choice, label: TIMED_EFFECT_SHIFT_RMB_LABELS[choice] })))}
        ${subsystemSettingsCheckboxMarkup(INSTANT_REGION_CLEANUP_SETTING, "DIOHUD.Settings.DeleteInstantRegionsAfterDamage.Name", "DIOHUD.Settings.DeleteInstantRegionsAfterDamage.Hint", Boolean(moduleSetting(INSTANT_REGION_CLEANUP_SETTING, false)))}
        ${subsystemSettingsCheckboxMarkup(TIMED_REGION_CLEANUP_SETTING, "DIOHUD.Settings.DeleteRegionsOnSpellExpiry.Name", "DIOHUD.Settings.DeleteRegionsOnSpellExpiry.Hint", Boolean(moduleSetting(TIMED_REGION_CLEANUP_SETTING, false)))}
        ${subsystemSettingsFooterMarkup()}`;
      return element;
    }

    _replaceHTML(result, content) { content.replaceChildren(result); }
  };
  return LifecycleSettingsConfigClass;
}


function activityAreaLifecycleKey(activity) {
  return String(activity?.uuid ?? activity?.relativeUUID ?? activity?.id ?? "").trim();
}

function activityAreaDocuments(results) {
  return Array.from(results?.templates ?? []).filter(document => document?.uuid && typeof document.delete === "function");
}

function activityHasInstantDuration(activity) {
  return String(activity?.duration?.units ?? "") === "inst";
}

function activityMaintenanceDuration(activity) {
  const value = Number(activity?.duration?.value);
  const units = String(activity?.duration?.units ?? "");
  if (!Number.isFinite(value) || value <= 0) return null;
  const direct = {
    second: "seconds",
    minute: "minutes",
    hour: "hours",
    day: "days",
    month: "months",
    year: "years",
    round: "rounds",
    turn: "turns"
  };
  const normalized = direct[units];
  return normalized ? { value, units: normalized } : null;
}

function activityIsFiniteDurationSpell(activity) {
  return activity?.item?.type === "spell" && Boolean(activityMaintenanceDuration(activity));
}

function areaLifecycleDocumentUuids(documents) {
  return Array.from(new Set((documents ?? []).map(document => String(document?.uuid ?? "").trim()).filter(Boolean)));
}

async function deleteAreaLifecycleDocuments(uuids, reason = "") {
  let deleted = 0;
  for (const uuid of Array.from(new Set((uuids ?? []).map(String).filter(Boolean)))) {
    try {
      const document = await globalThis.fromUuid?.(uuid);
      if (!document || typeof document.delete !== "function") continue;
      const canDelete = game.user?.isGM || document.isOwner || document.canUserModify?.(game.user, "delete") !== false;
      if (!canDelete) continue;
      await document.delete({ dioCombatHudAreaCleanup: true, reason });
      deleted += 1;
    } catch (error) {
      console.warn(`${MODULE_ID} | Failed to delete linked area document`, uuid, error);
    }
  }
  return deleted;
}

// Identity is the actual usage card or Midi workflow, never the activity UUID alone.
function queueInstantAreaDocuments(activity, usageConfig, results, documents) {
  const key = activityAreaLifecycleKey(activity);
  const workflow = usageConfig?.workflow;
  const message = results?.message;
  const identity = workflow && typeof workflow === "object" ? workflow
    : message?.id && game.messages?.get(message.id) === message ? message : null;
  if (!key || !identity || !documents?.length) return false;
  const previous = pendingInstantAreaDocuments.get(identity);
  if (previous) return false;
  const areas = [...new Set(documents)].filter(document =>
    ["Region", "MeasuredTemplate"].includes(document?.documentName)
    && globalThis.fromUuidSync?.(document.uuid, { strict: false }) === document);
  if (!areas.length) return false;
  const record = { identity, key, areas };
  for (const document of areas) instantAreaOwners.set(document, record);
  pendingInstantAreaDocuments.set(identity, record);
  // Bounded client-local state. Eviction leaves the area intact, never guesses.
  if (pendingInstantAreaDocuments.size > 256) {
    pendingInstantAreaDocuments.delete(pendingInstantAreaDocuments.keys().next().value);
  }
  return true;
}

function captureInstantDamageRolls(rolls, config, message) {
  if (!moduleSetting(INSTANT_REGION_CLEANUP_SETTING, false) || !rolls?.length) return;
  const data = message?.data;
  const origins = new Set([
    data?.["flags.dnd5e.originatingMessage"], data?.flags?.dnd5e?.originatingMessage,
    data?.["system.origin"], data?.system?.origin,
    config?.event?.target?.closest?.("[data-message-id]")?.dataset?.messageId
  ].filter(id => typeof id === "string" && id));
  if (origins.size !== 1) return;
  const card = game.messages?.get([...origins][0]);
  const record = pendingInstantAreaDocuments.get(card);
  if (!record || record.key !== activityAreaLifecycleKey(config?.subject)) return;
  for (const roll of rolls) if (roll && typeof roll === "object") instantDamageRollOwners.set(roll, record);
}

async function cleanupInstantAreaRecord(record, activity) {
  if (!record || !moduleSetting(INSTANT_REGION_CLEANUP_SETTING, false)
    || pendingInstantAreaDocuments.get(record.identity) !== record
    || record.key !== activityAreaLifecycleKey(activity)) return false;
  pendingInstantAreaDocuments.delete(record.identity); // claim before any await
  let deleted = false;
  for (const document of record.areas) {
    if (!moduleSetting(INSTANT_REGION_CLEANUP_SETTING, false)) break;
    if (instantAreaOwners.get(document) !== record
      || globalThis.fromUuidSync?.(document.uuid, { strict: false }) !== document) continue;
    try {
      const allowed = typeof document.canUserModify === "function"
        ? document.canUserModify(game.user, "delete") === true : document.isOwner === true;
      if (!allowed) continue;
      await document.delete({ dioCombatHudAreaCleanup: true, reason: "instant-damage-roll" });
      deleted = true;
    } catch (error) {
      console.warn(`${MODULE_ID} | Failed to delete instant area`, document.uuid, error);
    }
  }
  return deleted;
}

async function cleanupInstantDamageRolls(rolls, activity) {
  if (!rolls?.length) return false;
  const record = instantDamageRollOwners.get(rolls[0]);
  if (!record || !rolls.every(roll => instantDamageRollOwners.get(roll) === record)) return false;
  // A deleted/replaced usage card is no longer evidence for a new operation.
  if (game.messages?.get(record.identity.id) !== record.identity) return false;
  return cleanupInstantAreaRecord(record, activity);
}

async function cleanupInstantWorkflow(workflow) {
  if (workflow?.aborted || !workflow?.damageRolls?.length) return false;
  return cleanupInstantAreaRecord(pendingInstantAreaDocuments.get(workflow), workflow.activity);
}

function clearInstantAreaRecords() {
  pendingInstantAreaDocuments.clear();
  instantDamageRollOwners = new WeakMap();
  instantAreaOwners = new WeakMap();
}

function regionMaintenanceFlagData(effect) {
  const data = effect?.flags?.[MODULE_ID]?.[REGION_MAINTENANCE_FLAG];
  return data && typeof data === "object" ? data : null;
}

function activityRequiresConcentration(activity) {
  if (activity?.duration?.concentration === true) return true;
  const properties = activity?.item?.system?.properties;
  return Boolean(properties?.has?.("concentration") || properties?.has?.("con"));
}

async function endConcentrationFromHud(actor, effect) {
  if (!actor || !effectIsCurrentDocument(effect) || effect.parent !== actor ||
      effect.canUserModify?.(game.user, "delete") === false || !effectIsConcentrationLifecycle(effect)) return false;
  if (typeof actor.endConcentration === "function") {
    const ended = await actor.endConcentration(effect);
    return Array.isArray(ended) ? ended.length > 0 : Boolean(ended);
  }
  await effect.delete({ dioCombatHudLifecycleEnded: "hud-concentration" });
  return true;
}

async function createActivityMaintenanceEffect(activity, documents = [], runId = "") {
  if (!activityMaintenanceDuration(activity)) return null;
  const actor = activity?.actor ?? activity?.item?.actor;
  if (!actor) return null;
  const duration = activityMaintenanceDuration(activity);
  if (!duration) return null;
  const areaUuids = areaLifecycleDocumentUuids(documents);
  const flagData = {
    activityUuid: activityAreaLifecycleKey(activity),
    itemUuid: String(activity?.item?.uuid ?? ""),
    areaUuids,
    createdAt: Date.now(),
    maintenance: true,
    runId,
    concentration: activityRequiresConcentration(activity)
  };
  const ActiveEffect = getDocumentClass("ActiveEffect");
  if (!ActiveEffect?.create) return null;
  const spellName = String(activity?.item?.name ?? activity?.name ?? "").trim()
    || localize("DIOHUD.RegionLifecycle.MaintenanceFallback");
  const description = `<p>${escapeHTML(localize("DIOHUD.RegionLifecycle.MaintenanceDescription"))}</p>`;
  return ActiveEffect.create({
    name: `${localize("DIOHUD.RegionLifecycle.MaintenancePrefix")}: ${spellName}`,
    img: String(activity?.item?.img ?? activity?.img ?? "icons/svg/aura.svg"),
    origin: String(activity?.item?.uuid ?? activity?.uuid ?? ""),
    description,
    disabled: false,
    transfer: false,
    showIcon: 1,
    statuses: [],
    duration: { ...duration, expired: false, expiry: null },
    start: nativeEffectStart(game.combat),
    flags: { [MODULE_ID]: { [REGION_MAINTENANCE_FLAG]: flagData }, dae: { expiryMode: "delete" } },
    changes: []
  }, { parent: actor, animate: false });
}

const areaLifecycle = createAreaLifecycle({
  moduleId: MODULE_ID,
  enabled: () => Boolean(moduleSetting(TIMED_REGION_CLEANUP_SETTING, false)),
  durationFor: activityMaintenanceDuration,
  requiresConcentration: activityRequiresConcentration,
  createMaintenance: createActivityMaintenanceEffect,
  isConcentration: effectIsConcentrationLifecycle,
  withinBoundary: effectTimerUnitWithinBoundary
});

function handleActivityAreaLifecycle(activity, usageConfig, results) {
  const documents = activityAreaDocuments(results);
  if (documents.length && activityHasInstantDuration(activity)) {
    if (moduleSetting(INSTANT_REGION_CLEANUP_SETTING, false)) queueInstantAreaDocuments(activity, usageConfig, results, documents);
    return;
  }
  areaLifecycle.postUse(activity, usageConfig, results);
}

function cleanupAreaDocumentsForDeletedEffect(effect) {
  areaLifecycle.onEffect(effect);
  // Older builds stored only an Effect -> area list. Check the current native
  // dependency before cleaning those records: an old cast must never delete a
  // new cast that has been linked to a different concentration effect.
  const lifecycle = regionMaintenanceFlagData(effect);
  if (!lifecycle?.areaUuids?.length || !lifecycleAuthority(effectActor(effect))) return;
  void (async () => {
    for (const uuid of lifecycle.areaUuids) {
      const document = await globalThis.fromUuid?.(uuid);
      if (!document) continue;
      const link = document.flags?.dnd5e?.dependentOn;
      const current = document.flags?.[MODULE_ID]?.areaLifecycle;
      if ((link && link !== effect.uuid) || (current?.effectUuid && current.effectUuid !== effect.uuid)) continue;
      // Run-scoped links are handled exclusively by areaLifecycle, not
      // this legacy list. Avoid competing deletion operations on one Region.
      if (lifecycle.runId || current?.runId) continue;
      await deleteAreaLifecycleDocuments([uuid], "legacy-effect-ended");
    }
  })().catch(error => console.warn(`${MODULE_ID} | Legacy area cleanup`, error));
}

async function migrateSubsystemSettingsV398() {
  if (!game.user?.isGM || moduleSetting(SUBSYSTEM_SETTINGS_MIGRATION_SETTING, false)) return false;
  const presets = clone(moduleSetting("layoutPresets", {}) ?? {});
  const active = presets[activePresetId()] ?? {};
  for (const key of ["targetDistanceIndicatorEnabled", "rulerDragDistanceIndicatorEnabled", "tokenDragDistanceIndicatorEnabled", "tokenHoverDistanceIndicatorEnabled"]) {
    if (Object.prototype.hasOwnProperty.call(active, key)) await game.settings.set(MODULE_ID, key, Boolean(active[key]));
  }
  const legacyVisuals = {
    movementRangeBorderColor: normalizeHexColor(moduleSetting("movementRangeBorderColor", MOVEMENT_RANGE_DEFAULT_BORDER_COLOR), MOVEMENT_RANGE_DEFAULT_BORDER_COLOR),
    movementRangeFillColor: normalizeHexColor(moduleSetting("movementRangeFillColor", MOVEMENT_RANGE_DEFAULT_FILL_COLOR), MOVEMENT_RANGE_DEFAULT_FILL_COLOR),
    movementRangeBorderOpacity: clampNumber(moduleSetting("movementRangeBorderOpacity", MOVEMENT_RANGE_DEFAULT_BORDER_OPACITY), 0, 100, MOVEMENT_RANGE_DEFAULT_BORDER_OPACITY),
    movementRangeFillOpacity: clampNumber(moduleSetting("movementRangeFillOpacity", MOVEMENT_RANGE_DEFAULT_FILL_OPACITY), 0, 100, MOVEMENT_RANGE_DEFAULT_FILL_OPACITY),
    movementRangeCornerSmoothing: clampNumber(moduleSetting("movementRangeCornerSmoothing", MOVEMENT_RANGE_DEFAULT_CORNER_SMOOTHING), 0, 50, MOVEMENT_RANGE_DEFAULT_CORNER_SMOOTHING),
    targetConfirmationVerticalPosition: clampNumber(moduleSetting("targetConfirmationVerticalPosition", 76), 15, 85, 76),
    ...infoCardsSubsystem.legacyPresetVisualSettings()
  };
  for (const presetId of Object.keys(presets)) presets[presetId] = { ...(presets[presetId] ?? {}), ...legacyVisuals };
  await game.settings.set(MODULE_ID, "layoutPresets", presets);
  await game.settings.set(MODULE_ID, SUBSYSTEM_SETTINGS_MIGRATION_SETTING, true);
  return true;
}

let worldActivityRequests = null;

function registerActionSettings() {
  const prefix = "DIOHUD.ActionSettings.";
  const policies = requestPolicies.map(category => [policyKey(category), ACTIVITY_POLICY_DEFAULTS[category], ["none", "warn", "gm"]]);
  const fields = [
    ["rollRevisionEnabled", true],
    ["rollConfirmation", "automatic", ["automatic", "allRolls", "conditions"]],
    ["rollAfterConfirmation", "authorGM", ["authorGM", "onlyGM"]],
    ["activityRequestsEnabled", true],
    ["activityRequestFormat", "window", ["window", "chat", "both"]],
    ...policies
  ];
  for (const [key, fallback, modes] of fields) {
    game.settings.register(MODULE_ID, key, {
      name: prefix + key + ".Name", hint: prefix + key + ".Hint",
      scope: "world", config: false, default: fallback, type: modes ? String : Boolean,
      ...(modes ? { choices: Object.fromEntries(modes.map(mode => [mode, prefix + mode])) } : {}),
      onChange: () => {
        if (key.startsWith("roll")) { refreshWorldRollCards(); scheduleRender(); }
        else worldActivityRequests?.refresh();
      }
    });
  }
  class ActionSettings extends foundry.applications.api.ApplicationV2 {
    static DEFAULT_OPTIONS = {
      id: "dio-hud-action-settings", tag: "form", classes: ["dio-hud-token-hud-settings-config"],
      position: { width: 650 }, window: { title: prefix + "Name", icon: "fa-solid fa-dice-d20" },
      form: { closeOnSubmit: false, submitOnChange: false, handler: this.handleSubmit }
    };
    static async handleSubmit(_event, form) {
      if (!game.user?.isGM) return;
      for (const [key, , modes] of fields) {
        await saveWorldSettingField(form, key, input => !modes ? Boolean(input.checked)
          : modes.includes(input.value) ? input.value : undefined);
      }
      if (game.user?.isGM) ui.notifications?.info(localize("DIOHUD.Settings.LifecycleMenu.Saved"));
    }
    async _renderHTML() {
      const element = document.createElement("div");
      element.className = "dio-token-hud-settings-content";
      element.innerHTML = fields.map(([key, fallback, modes]) => {
        const name = prefix + key + ".Name", hint = prefix + key + ".Hint", value = moduleSetting(key, fallback);
        return modes ? subsystemSettingsSelectMarkup(key, name, hint, value,
          modes.map(mode => ({value:mode, label:prefix + mode}))) : subsystemSettingsCheckboxMarkup(key, name, hint, value);
      }).join("") + subsystemSettingsFooterMarkup();
      return element;
    }
    _replaceHTML(result, content) { content.replaceChildren(result); }
  }
  game.settings.registerMenu(MODULE_ID, "actionSettingsMenu", {
    name: prefix + "Name", label: prefix + "Name", hint: prefix + "Hint",
    icon: "fa-solid fa-dice-d20", type: ActionSettings, restricted: true
  });
}

function registerSettings() {
  const rerender = () => {
    scheduleRender();
    scheduleHudTargetDistanceIndicatorRefresh();
    scheduleCustomAltTokenHudRefresh({ refreshContent: true });
    if (movementRangeSubsystem.hasCache()) scheduleMovementRangeOverlayRedraw();
    else scheduleMovementRangeOverlayRefresh();
    applyHudTargetConfirmationVerticalPosition();
    if (tokenDistanceSubsystem.hasSpellPlacementSession() && typeof requestAnimationFrame === "function") requestAnimationFrame(() => drawHudSpellPlacementRange());
  };
  const registerLegacyRange = (key, { min, max, step = 1 }) => game.settings.register(MODULE_ID, key, {
    name: `DIOHUD.Settings.Layout.${key}.Name`,
    hint: `DIOHUD.Settings.Layout.${key}.Hint`,
    scope: "world",
    config: false,
    type: Number,
    range: { min, max, step },
    default: LEGACY_LAYOUT_DEFAULTS[key],
    onChange: rerender
  });
  game.settings.register(MODULE_ID, "autoPlayer", {
    name: "DIOHUD.Settings.AutoPlayer.Name",
    hint: "DIOHUD.Settings.AutoPlayer.Hint",
    scope: "client",
    config: false,
    type: Boolean,
    default: false,
    onChange: rerender
  });
  for (const [key, label] of [["autoPlayerCombat", "AutoPlayerCombat"], ["autoGMScene", "AutoGMScene"], ["autoGMCombat", "AutoGMCombat"]]) {
    game.settings.register(MODULE_ID, key, {
      name: `DIOHUD.Settings.${label}.Name`,
      hint: `DIOHUD.Settings.${label}.Hint`,
      scope: "client", config: false, type: Boolean, default: false
    });
  }
  game.settings.register(MODULE_ID, CALENDAR_REALTIME_SYNC_SETTING, {
    name: "DIOHUD.Settings.CalendarRealTimeSync.Name",
    hint: "DIOHUD.Settings.CalendarRealTimeSync.Hint",
    scope: "world",
    config: false,
    type: Boolean,
    default: false,
    onChange: calendarSync.onSettingChanged
  });
  game.settings.register(MODULE_ID, EFFECT_TIMER_MAX_UNIT_SETTING, {
    name: "DIOHUD.Settings.EffectTimerMaxUnit.Name",
    hint: "DIOHUD.Settings.EffectTimerMaxUnit.Hint",
    scope: "world",
    config: false,
    type: String,
    choices: Object.fromEntries(EFFECT_TIMER_MAX_UNIT_CHOICES.map(unit => [unit, EFFECT_TIMER_UNITS[unit].label])),
    default: "years",
    onChange: () => {
      reconcileEffectTimerRegistry();
      scheduleRender();
    }
  });
  game.settings.register(MODULE_ID, TIMED_EFFECT_SHIFT_RMB_SETTING, {
    name: "DIOHUD.Settings.TimedEffectShiftRightClick.Name",
    hint: "DIOHUD.Settings.TimedEffectShiftRightClick.Hint",
    scope: "world",
    config: false,
    type: String,
    choices: Object.fromEntries(TIMED_EFFECT_SHIFT_RMB_CHOICES.map(choice => [choice, TIMED_EFFECT_SHIFT_RMB_LABELS[choice]])),
    default: "decrease"
  });
  game.settings.register(MODULE_ID, INSTANT_REGION_CLEANUP_SETTING, {
    name: "DIOHUD.Settings.DeleteInstantRegionsAfterDamage.Name",
    hint: "DIOHUD.Settings.DeleteInstantRegionsAfterDamage.Hint",
    scope: "world",
    config: false,
    type: Boolean,
    default: false,
    onChange: clearInstantAreaRecords
  });
  game.settings.register(MODULE_ID, TIMED_REGION_CLEANUP_SETTING, {
    name: "DIOHUD.Settings.DeleteRegionsOnSpellExpiry.Name",
    hint: "DIOHUD.Settings.DeleteRegionsOnSpellExpiry.Hint",
    scope: "world",
    config: false,
    type: Boolean,
    default: false,
    onChange: () => areaLifecycle.restore()
  });
  game.settings.register(MODULE_ID, "keepLast", {
    name: "DIOHUD.Settings.KeepLast.Name",
    hint: "DIOHUD.Settings.KeepLast.Hint",
    scope: "client",
    config: false,
    type: Boolean,
    default: false,
    onChange: rerender
  });
  game.settings.register(MODULE_ID, "doubleClickPortraitSheet", {
    name: "DIOHUD.Settings.DoubleClickPortraitSheet.Name",
    hint: "DIOHUD.Settings.DoubleClickPortraitSheet.Hint",
    scope: "client",
    config: false,
    type: Boolean,
    default: true
  });
  game.settings.register(MODULE_ID, "actorPickerRecentCount", {
    name: "DIOHUD.Settings.ActorPickerRecentCount.Name",
    hint: "DIOHUD.Settings.ActorPickerRecentCount.Hint",
    scope: "client",
    config: false,
    type: Number,
    range: { min: 1, max: 20, step: 1 },
    default: 5
  });
  game.settings.register(MODULE_ID, "actorPickerBlacklist", {
    name: "DIOHUD.Settings.ActorPickerBlacklist.Name",
    hint: "DIOHUD.Settings.ActorPickerBlacklist.Hint",
    scope: "world",
    config: false,
    type: Object,
    default: ["Group Map"]
  });

  game.settings.register(MODULE_ID, "recentGMActorIds", {
    name: "DIOHUD.Settings.ActorPickerRecentCount.Name",
    hint: "DIOHUD.Settings.ActorPickerRecentCount.Hint",
    scope: "client",
    config: false,
    type: Object,
    default: []
  });
  game.settings.register(MODULE_ID, "hideOverlap", {
    name: "DIOHUD.Settings.HideOverlap.Name",
    hint: "DIOHUD.Settings.HideOverlap.Hint",
    scope: "client",
    config: false,
    type: Boolean,
    default: true,
    onChange: rerender
  });
  game.settings.register(MODULE_ID, "allowPlayerResourcePanel", {
    name: "DIOHUD.Settings.AllowPlayerResourcePanel.Name",
    hint: "DIOHUD.Settings.AllowPlayerResourcePanel.Hint",
    scope: "world",
    config: false,
    type: Boolean,
    default: false,
    onChange: rerender
  });
  game.settings.register(MODULE_ID, "allowPlayerHpSpEdit", {
    name: "DIOHUD.Settings.AllowPlayerHpSpEdit.Name",
    hint: "DIOHUD.Settings.AllowPlayerHpSpEdit.Hint",
    scope: "world",
    config: false,
    type: Boolean,
    default: false,
    onChange: rerender
  });
  game.settings.register(MODULE_ID, "allowPlayerHpResourceEdit", {
    name: "DIOHUD.Settings.AllowPlayerHpResourceEdit.Name", hint: "DIOHUD.Settings.AllowPlayerHpResourceEdit.Hint",
    scope: "world", config: false, type: Boolean, default: true, onChange: rerender
  });
  game.settings.register(MODULE_ID, "allowPlayerSpResourceEdit", {
    name: "DIOHUD.Settings.AllowPlayerSpResourceEdit.Name", hint: "DIOHUD.Settings.AllowPlayerSpResourceEdit.Hint",
    scope: "world", config: false, type: Boolean, default: true, onChange: rerender
  });
  game.settings.register(MODULE_ID, "allowPlayerInspirationEdit", {
    name: "DIOHUD.Settings.AllowPlayerInspirationEdit.Name", hint: "DIOHUD.Settings.AllowPlayerInspirationEdit.Hint",
    scope: "world", config: false, type: Boolean, default: true, onChange: rerender
  });
  game.settings.register(MODULE_ID, "allowPlayerChargeEdit", {
    name: "DIOHUD.Settings.AllowPlayerChargeEdit.Name", hint: "DIOHUD.Settings.AllowPlayerChargeEdit.Hint",
    scope: "world", config: false, type: Boolean, default: false, onChange: rerender
  });
  game.settings.register(MODULE_ID, "allowPlayerExhaustionEdit", {
    name: "DIOHUD.Settings.AllowPlayerExhaustionEdit.Name", hint: "DIOHUD.Settings.AllowPlayerExhaustionEdit.Hint",
    scope: "world", config: false, type: Boolean, default: true, onChange: rerender
  });
  game.settings.register(MODULE_ID, "allowPlayerEffectApply", {
    name: "DIOHUD.Settings.AllowPlayerEffectApply.Name", hint: "DIOHUD.Settings.AllowPlayerEffectApply.Hint",
    scope: "world", config: false, type: Boolean, default: true, onChange: rerender
  });
  game.settings.register(MODULE_ID, "allowPlayerEffectRemove", {
    name: "DIOHUD.Settings.AllowPlayerEffectRemove.Name", hint: "DIOHUD.Settings.AllowPlayerEffectRemove.Hint",
    scope: "world", config: false, type: Boolean, default: true, onChange: rerender
  });
  game.settings.register(MODULE_ID, "allowPlayerEffectDuration", {
    name: "DIOHUD.Settings.AllowPlayerEffectDuration.Name", hint: "DIOHUD.Settings.AllowPlayerEffectDuration.Hint",
    scope: "world", config: false, type: Boolean, default: true, onChange: rerender
  });
  tokenHudSubsystem.registerSettings();
  infoCardsSubsystem.registerSettings();
  tokenDistanceSubsystem.registerSettings();
  movementRangeSubsystem.registerSettings();
  movementRulerSubsystem.registerSettings({ onChange: scheduleCustomAltTokenHudPosition });
  game.settings.register(MODULE_ID, TURN_INDICATOR_SETTINGS.currentImage, {
    name: "DIOHUD.Settings.CurrentTurnIndicatorImage.Name",
    hint: "DIOHUD.Settings.CurrentTurnIndicatorImage.Hint",
    scope: "world",
    config: false,
    type: String,
    default: TURN_INDICATOR_DEFAULTS.currentImage,
    onChange: () => turnIndicatorSubsystem.refresh({ reloadTextures: true })
  });
  game.settings.register(MODULE_ID, TURN_INDICATOR_SETTINGS.currentColor, {
    name: "DIOHUD.Settings.CurrentTurnIndicatorColor.Name",
    hint: "DIOHUD.Settings.CurrentTurnIndicatorColor.Hint",
    scope: "world",
    config: false,
    type: String,
    default: TURN_INDICATOR_DEFAULTS.currentColor,
    onChange: () => turnIndicatorSubsystem.refresh()
  });
  game.settings.register(MODULE_ID, TURN_INDICATOR_SETTINGS.nextImage, {
    name: "DIOHUD.Settings.NextTurnIndicatorImage.Name",
    hint: "DIOHUD.Settings.NextTurnIndicatorImage.Hint",
    scope: "world",
    config: false,
    type: String,
    default: TURN_INDICATOR_DEFAULTS.nextImage,
    onChange: () => turnIndicatorSubsystem.refresh({ reloadTextures: true })
  });
  game.settings.register(MODULE_ID, TURN_INDICATOR_SETTINGS.nextColor, {
    name: "DIOHUD.Settings.NextTurnIndicatorColor.Name",
    hint: "DIOHUD.Settings.NextTurnIndicatorColor.Hint",
    scope: "world",
    config: false,
    type: String,
    default: TURN_INDICATOR_DEFAULTS.nextColor,
    onChange: () => turnIndicatorSubsystem.refresh()
  });
  game.settings.register(MODULE_ID, combatCarousel.settings.enabled, {
    name: "DIOHUD.Settings.CombatCarousel.Enabled.Name",
    hint: "DIOHUD.Settings.CombatCarousel.Enabled.Hint",
    scope: "world",
    config: false,
    type: Boolean,
    default: combatCarousel.defaults.enabled,
    onChange: () => combatCarousel.render({ resetScroll: true })
  });
  game.settings.register(MODULE_ID, combatCarousel.settings.hideUiInZone, {
    name: "DIOHUD.Settings.CombatCarousel.HideUiInZone.Name",
    hint: "DIOHUD.Settings.CombatCarousel.HideUiInZone.Hint",
    scope: "world",
    config: false,
    type: Boolean,
    default: combatCarousel.defaults.hideUiInZone,
    onChange: () => combatCarousel.render()
  });
  game.settings.register(MODULE_ID, combatCarousel.settings.cameraFollowGM, {
    name: "DIOHUD.Settings.CombatCarousel.CameraFollowGM.Name",
    hint: "DIOHUD.Settings.CombatCarousel.CameraFollowGM.Hint",
    scope: "world",
    config: false,
    type: Boolean,
    default: combatCarousel.defaults.cameraFollowGM,
    onChange: () => combatCarousel.render()
  });
  game.settings.register(MODULE_ID, combatCarousel.settings.cameraFollowPlayers, {
    name: "DIOHUD.Settings.CombatCarousel.CameraFollowPlayers.Name",
    hint: "DIOHUD.Settings.CombatCarousel.CameraFollowPlayers.Hint",
    scope: "world",
    config: false,
    type: Boolean,
    default: combatCarousel.defaults.cameraFollowPlayers,
    onChange: () => combatCarousel.render()
  });
  game.settings.register(MODULE_ID, combatCarousel.settings.cameraAvoidHiddenPlayers, {
    name: "DIOHUD.Settings.CombatCarousel.CameraAvoidHiddenPlayers.Name",
    hint: "DIOHUD.Settings.CombatCarousel.CameraAvoidHiddenPlayers.Hint",
    scope: "world",
    config: false,
    type: Boolean,
    default: combatCarousel.defaults.cameraAvoidHiddenPlayers,
    onChange: () => combatCarousel.render()
  });
  // Legacy selector key is retained as a hidden setting so existing worlds can be opened without an unknown setting key.
  game.settings.register(MODULE_ID, combatCarousel.settings.legacyPlayerVisibilityMode, {
    scope: "world", config: false, type: String, default: "showAll"
  });
  game.settings.register(MODULE_ID, combatCarousel.settings.hideNpcUntilTurn, {
    name: "DIOHUD.Settings.CombatCarousel.HideNpcUntilTurn.Name",
    hint: "DIOHUD.Settings.CombatCarousel.HideNpcUntilTurn.Hint",
    scope: "world", config: false, type: Boolean,
    default: combatCarousel.defaults.hideNpcUntilTurn,
    onChange: () => combatCarousel.render({ resetScroll: true })
  });
  game.settings.register(MODULE_ID, combatCarousel.settings.hideUnseenUntilTurn, {
    name: "DIOHUD.Settings.CombatCarousel.HideUnseenUntilTurn.Name",
    hint: "DIOHUD.Settings.CombatCarousel.HideUnseenUntilTurn.Hint",
    scope: "world", config: false, type: Boolean,
    default: combatCarousel.defaults.hideUnseenUntilTurn,
    onChange: () => combatCarousel.render({ resetScroll: true })
  });
  game.settings.register(MODULE_ID, combatCarousel.settings.skipDefeated, {
    name: "DIOHUD.Settings.CombatCarousel.SkipDefeated.Name",
    hint: "DIOHUD.Settings.CombatCarousel.SkipDefeated.Hint",
    scope: "world",
    config: false,
    type: Boolean,
    default: combatCarousel.defaults.skipDefeated,
    onChange: () => combatCarousel.render()
  });
  game.settings.register(MODULE_ID, combatCarousel.settings.showIndicatorValues, {
    name: "DIOHUD.Settings.CombatCarousel.ShowIndicatorValues.Name",
    hint: "DIOHUD.Settings.CombatCarousel.ShowIndicatorValues.Hint",
    scope: "world",
    config: false,
    type: Boolean,
    default: combatCarousel.defaults.showIndicatorValues,
    onChange: () => combatCarousel.render()
  });
  game.settings.register(MODULE_ID, combatCarousel.settings.initiativePermissionLevel, {
    name: "DIOHUD.Settings.CombatCarousel.InitiativePermissionLevel.Name",
    hint: "DIOHUD.Settings.CombatCarousel.InitiativePermissionLevel.Hint",
    scope: "world",
    config: false,
    type: String,
    choices: {
      NONE: "DIOHUD.Settings.CombatCarousel.InitiativePermissionLevel.None",
      LIMITED: "DIOHUD.Settings.CombatCarousel.InitiativePermissionLevel.Limited",
      OBSERVER: "DIOHUD.Settings.CombatCarousel.InitiativePermissionLevel.Observer",
      OWNER: "DIOHUD.Settings.CombatCarousel.InitiativePermissionLevel.Owner"
    },
    default: combatCarousel.defaults.initiativePermissionLevel,
    onChange: () => combatCarousel.render()
  });
  game.settings.register(MODULE_ID, combatCarousel.settings.savedRounds, {
    name: "DIOHUD.Settings.CombatCarousel.SavedRounds.Name",
    hint: "DIOHUD.Settings.CombatCarousel.SavedRounds.Hint",
    scope: "world",
    config: false,
    type: Number,
    range: { min: 1, max: 10, step: 1 },
    default: combatCarousel.defaults.savedRounds,
    onChange: () => combatCarousel.render({ resetScroll: true })
  });
  game.settings.register(MODULE_ID, combatCarousel.settings.imageSource, {
    name: "DIOHUD.Settings.CombatCarousel.ImageSource.Name",
    hint: "DIOHUD.Settings.CombatCarousel.ImageSource.Hint",
    scope: "world",
    config: false,
    type: String,
    choices: { portrait: "DIOHUD.Settings.CombatCarousel.ImageSource.Portrait", token: "DIOHUD.Settings.CombatCarousel.ImageSource.Token" },
    default: combatCarousel.defaults.imageSource,
    onChange: () => combatCarousel.render({ resetScroll: true })
  });
  game.settings.register(MODULE_ID, combatCarousel.settings.portraitSize, {
    name: "DIOHUD.Settings.CombatCarousel.PortraitSize.Name",
    hint: "DIOHUD.Settings.CombatCarousel.PortraitSize.Hint",
    scope: "world",
    config: false,
    type: Number,
    range: { min: 50, max: 200, step: 5 },
    default: combatCarousel.defaults.portraitSize,
    onChange: () => combatCarousel.render({ resetScroll: true })
  });
  game.settings.register(MODULE_ID, combatCarousel.settings.currentScale, {
    name: "DIOHUD.Settings.CombatCarousel.CurrentScale.Name",
    hint: "DIOHUD.Settings.CombatCarousel.CurrentScale.Hint",
    scope: "world",
    config: false,
    type: Number,
    range: { min: 1, max: 2, step: 0.05 },
    default: combatCarousel.defaults.currentScale,
    onChange: () => combatCarousel.render({ resetScroll: true })
  });
  game.settings.register(MODULE_ID, combatCarousel.settings.currentBackdropColor, {
    name: "DIOHUD.Settings.CombatCarousel.CurrentBackdropColor.Name",
    hint: "DIOHUD.Settings.CombatCarousel.CurrentBackdropColor.Hint",
    scope: "world",
    config: false,
    type: String,
    default: combatCarousel.defaults.currentBackdropColor,
    onChange: () => combatCarousel.render()
  });
  game.settings.register(MODULE_ID, combatCarousel.settings.participantHighlightColor, {
    name: "DIOHUD.Settings.CombatCarousel.ParticipantHighlightColor.Name",
    hint: "DIOHUD.Settings.CombatCarousel.ParticipantHighlightColor.Hint",
    scope: "world",
    config: false,
    type: String,
    default: combatCarousel.defaults.participantHighlightColor,
    onChange: () => combatCarousel.render()
  });
  game.settings.register(MODULE_ID, combatCarousel.settings.turnTimerEnabled, {
    name: "DIOHUD.Settings.CombatCarousel.TurnTimerEnabled.Name",
    hint: "DIOHUD.Settings.CombatCarousel.TurnTimerEnabled.Hint",
    scope: "world", config: false, type: Boolean,
    default: combatCarousel.defaults.turnTimerEnabled,
    onChange: () => combatCarousel.render()
  });
  game.settings.register(MODULE_ID, combatCarousel.settings.turnTimerSeconds, {
    name: "DIOHUD.Settings.CombatCarousel.TurnTimerSeconds.Name",
    hint: "DIOHUD.Settings.CombatCarousel.TurnTimerSeconds.Hint",
    scope: "world", config: false, type: Number,
    range: { min: 0, max: 3600, step: 1 },
    default: combatCarousel.defaults.turnTimerSeconds,
    onChange: () => combatCarousel.render()
  });
  game.settings.register(MODULE_ID, combatCarousel.settings.turnTimerSize, {
    name: "DIOHUD.Settings.CombatCarousel.TurnTimerSize.Name",
    hint: "DIOHUD.Settings.CombatCarousel.TurnTimerSize.Hint",
    scope: "world", config: false, type: Number,
    range: { min: 24, max: 120, step: 1 },
    default: combatCarousel.defaults.turnTimerSize,
    onChange: () => combatCarousel.render({ resetScroll: true })
  });
  game.settings.register(MODULE_ID, combatCarousel.settings.turnTimerColor, {
    name: "DIOHUD.Settings.CombatCarousel.TurnTimerColor.Name",
    hint: "DIOHUD.Settings.CombatCarousel.TurnTimerColor.Hint",
    scope: "world", config: false, type: String,
    default: combatCarousel.defaults.turnTimerColor,
    onChange: () => combatCarousel.render()
  });
  game.settings.register(MODULE_ID, combatCarousel.settings.turnTimerFontColor, {
    name: "DIOHUD.Settings.CombatCarousel.TurnTimerFontColor.Name",
    hint: "DIOHUD.Settings.CombatCarousel.TurnTimerFontColor.Hint",
    scope: "world", config: false, type: String,
    default: combatCarousel.defaults.turnTimerFontColor,
    onChange: () => combatCarousel.render()
  });
  game.settings.register(MODULE_ID, combatCarousel.settings.turnTimerFontSize, {
    name: "DIOHUD.Settings.CombatCarousel.TurnTimerFontSize.Name",
    hint: "DIOHUD.Settings.CombatCarousel.TurnTimerFontSize.Hint",
    scope: "world", config: false, type: Number,
    range: { min: 8, max: 48, step: 1 },
    default: combatCarousel.defaults.turnTimerFontSize,
    onChange: () => combatCarousel.render()
  });
  game.settings.register(MODULE_ID, combatCarousel.settings.turnStartText, {
    name: "DIOHUD.Settings.CombatCarousel.TurnStartText.Name",
    hint: "DIOHUD.Settings.CombatCarousel.TurnStartText.Hint",
    scope: "world", config: false, type: String,
    default: combatCarousel.defaults.turnStartText
  });
  game.settings.register(MODULE_ID, combatCarousel.settings.turnNotificationAlignment, {
    name: "DIOHUD.Settings.CombatCarousel.TurnNotificationAlignment.Name",
    hint: "DIOHUD.Settings.CombatCarousel.TurnNotificationAlignment.Hint",
    scope: "world", config: false, type: String,
    choices: {
      left: "DIOHUD.Settings.CombatCarousel.TurnNotificationAlignment.Left",
      center: "DIOHUD.Settings.CombatCarousel.TurnNotificationAlignment.Center",
      right: "DIOHUD.Settings.CombatCarousel.TurnNotificationAlignment.Right"
    },
    default: combatCarousel.defaults.turnNotificationAlignment
  });
  game.settings.register(MODULE_ID, combatCarousel.settings.turnNotificationPermissionLevel, {
    name: "DIOHUD.Settings.CombatCarousel.TurnNotificationPermissionLevel.Name",
    hint: "DIOHUD.Settings.CombatCarousel.TurnNotificationPermissionLevel.Hint",
    scope: "world", config: false, type: String,
    choices: {
      NONE: "DIOHUD.Settings.CombatCarousel.InitiativePermissionLevel.None",
      LIMITED: "DIOHUD.Settings.CombatCarousel.InitiativePermissionLevel.Limited",
      OBSERVER: "DIOHUD.Settings.CombatCarousel.InitiativePermissionLevel.Observer",
      OWNER: "DIOHUD.Settings.CombatCarousel.InitiativePermissionLevel.Owner"
    },
    default: combatCarousel.defaults.turnNotificationPermissionLevel,
    onChange: () => combatCarousel.render()
  });
  game.settings.register(MODULE_ID, combatCarousel.settings.nextTurnText, {
    name: "DIOHUD.Settings.CombatCarousel.NextTurnText.Name",
    hint: "DIOHUD.Settings.CombatCarousel.NextTurnText.Hint",
    scope: "world", config: false, type: String,
    default: combatCarousel.defaults.nextTurnText
  });
  game.settings.register(MODULE_ID, TARGETING_SETTINGS.indicatorImage, {
    name: "DIOHUD.Settings.TargetIndicatorImage.Name",
    hint: "DIOHUD.Settings.TargetIndicatorImage.Hint",
    scope: "world",
    config: false,
    type: String,
    default: TARGETING_DEFAULTS.indicatorImage,
    onChange: () => targetingSubsystem.refreshTargetIndicators({ reloadTexture: true })
  });
  game.settings.register(MODULE_ID, TARGETING_SETTINGS.indicatorColor, {
    name: "DIOHUD.Settings.TargetIndicatorColor.Name",
    hint: "DIOHUD.Settings.TargetIndicatorColor.Hint",
    scope: "world",
    config: false,
    type: String,
    default: TARGETING_DEFAULTS.indicatorColor,
    onChange: () => targetingSubsystem.refreshTargetIndicators()
  });
  game.settings.register(MODULE_ID, "targetConfirmationVerticalPosition", {
    name: "DIOHUD.Settings.TargetConfirmationHeight.Name",
    hint: "DIOHUD.Settings.TargetConfirmationHeight.Hint",
    scope: "world",
    config: false,
    type: Number,
    range: { min: 15, max: 85, step: 1 },
    default: 76,
    onChange: () => applyHudTargetConfirmationVerticalPosition()
  });
  game.settings.register(MODULE_ID, SUBSYSTEM_SETTINGS_MIGRATION_SETTING, {
    name: "Subsystem settings migration",
    scope: "world",
    config: false,
    type: Boolean,
    default: false
  });
  game.settings.registerMenu(MODULE_ID, "mainHudMenu", {
    name: "DIOHUD.Settings.MainHudMenu.Name",
    label: "DIOHUD.Settings.MainHudMenu.Label",
    hint: "DIOHUD.Settings.MainHudMenu.Hint",
    icon: "fa-solid fa-dice-d20",
    type: getMainHudSettingsConfigClass(),
    restricted: false
  });
  tokenHudSubsystem.registerMenu();
  infoCardsSubsystem.registerMenu();
  game.settings.registerMenu(MODULE_ID, "sceneOverlayMenu", {
    name: "DIOHUD.Settings.SceneOverlayMenu.Name",
    label: "DIOHUD.Settings.SceneOverlayMenu.Label",
    hint: "DIOHUD.Settings.SceneOverlayMenu.Hint",
    icon: "fa-solid fa-layer-group",
    type: getSceneOverlaySettingsConfigClass(),
    restricted: true
  });
  game.settings.registerMenu(MODULE_ID, "combatCarouselMenu", {
    name: "DIOHUD.Settings.CombatCarouselMenu.Name",
    label: "DIOHUD.Settings.CombatCarouselMenu.Label",
    hint: "DIOHUD.Settings.CombatCarouselMenu.Hint",
    icon: "fa-solid fa-images",
    type: getCombatCarouselSettingsConfigClass(),
    restricted: true
  });
  game.settings.registerMenu(MODULE_ID, "targetingMenu", {
    name: "DIOHUD.Settings.TargetingMenu.Name",
    label: "DIOHUD.Settings.TargetingMenu.Label",
    hint: "DIOHUD.Settings.TargetingMenu.Hint",
    icon: "fa-solid fa-crosshairs",
    type: getTargetingSettingsConfigClass(),
    restricted: true
  });
  game.settings.registerMenu(MODULE_ID, "lifecycleMenu", {
    name: "DIOHUD.Settings.LifecycleMenu.Name",
    label: "DIOHUD.Settings.LifecycleMenu.Label",
    hint: "DIOHUD.Settings.LifecycleMenu.Hint",
    icon: "fa-solid fa-hourglass-half",
    type: getLifecycleSettingsConfigClass(),
    restricted: true
  });
  game.settings.register(MODULE_ID, "scale", {
    name: "DIOHUD.Settings.Scale.Name",
    hint: "DIOHUD.Settings.Scale.Hint",
    scope: "client",
    config: false,
    type: Number,
    range: { min: 70, max: 130, step: 5 },
    default: 100,
    onChange: rerender
  });

  // Keep the former individual world settings registered but hidden so an
  // existing 0.2.x layout can be migrated into Preset 1 on first launch.
  for (const [key, fallback] of Object.entries(LEGACY_LAYOUT_DEFAULTS)) {
    const range = LAYOUT_RANGES[key] ?? { min: -9999, max: 9999, step: 1 };
    registerLegacyRange(key, range);
  }

  game.settings.register(MODULE_ID, "layoutPresets", {
    name: "DIOHUD.Settings.Presets.Name",
    hint: "DIOHUD.Settings.Presets.Hint",
    scope: "world",
    config: false,
    type: Object,
    default: {},
    onChange: rerender
  });
  game.settings.register(MODULE_ID, "activePreset", {
    name: "DIOHUD.Settings.Presets.Selected",
    hint: "DIOHUD.Settings.Presets.Hint",
    scope: "world",
    config: false,
    type: String,
    default: "preset1",
    onChange: rerender
  });
  game.settings.registerMenu(MODULE_ID, "presets", {
    name: "DIOHUD.Settings.Presets.Name",
    label: "DIOHUD.Settings.Presets.Label",
    hint: "DIOHUD.Settings.Presets.Hint",
    icon: "fa-solid fa-sliders",
    type: getLayoutPresetsConfigClass(),
    restricted: true
  });
}


Hooks.once("socketlib.ready", () => {
  remoteRollSocketlibReady = true;
  registerRemoteRollSocketlib();
});

// Configure the Token ruler class before Canvas construction. The traveled-path
// movement-ruler subsystem changes only its public visibility accessor; movement calculation
// and the standalone measurement Ruler remain native.
Hooks.on("canvasConfig", () => movementRulerSubsystem.installCoreRulerSuppression());

Hooks.once("init", () => {
  combatCarousel = createCombatCarouselSubsystem({
    moduleId: MODULE_ID,
    coreUIScale,
    rollInitiative,
    activeRemoteRollOwner,
    requestRemoteOwnerRoll,
    resourceStyle: () => layoutSettings(),
    onExplicitTokenSelection: (token, controlled) => {
      if (uiState.startupIgnoreControlledTokens) onHudTokenControl(token, controlled, true);
    }
  });
  registerSettings();
  registerActionSettings();
  // Foundry v14 owns effect countdown; expiry policy is configured by Core/DAE.
  // Core/DAE retain their configured global expiry policy.
  registerAmbidextrousCharacterFlag();
  game.modules.get(MODULE_ID).api = {
    render: scheduleRender,
    close: removeHUD,
    installRollRevisionAcceptance,
    infoCards: Object.freeze({ inspectAvailability: id => infoCardsSubsystem.inspectAvailability(id) }),
    get actor() { return uiState.actor; },
    get layout() { return uiState.actor ? actorLayout(uiState.actor) : null; },
    targeting: {
      begin: options => targetingSubsystem.begin(options),
      end: options => targetingSubsystem.end(options),
      clear: () => targetingSubsystem.clearTargets(),
      markRollStarted: () => targetingSubsystem.markRollStarted(),
      get active() { return targetingSubsystem.active(); },
      get phase() { return targetingSubsystem.phaseInfo(); },
      targetRegion: region => targetingSubsystem.targetRegion(region),
      targetMeasuredTemplate: template => targetingSubsystem.targetMeasuredTemplate(template)
    }
  };
});

Hooks.once("ready", async () => {
  transitionCompatibility.ready();
  installDnd5eSummonImportCompatibility();
  dnd5eAreaCompatibility.install();
  // Do not override third-party or world expiry preferences.
  // Core/DAE retain their configured global expiry policy.
  // game.socket is guaranteed to be available at this stage. Every connected
  // client, including players, therefore installs the fallback listener.
  registerRemoteRollNativeSocket();
  // A soft dependency has no package load-order guarantee. Normally the custom
  // socketlib.ready hook already registered us, but if that hook was emitted
  // before this module observed it, Foundry ready is also safely later than
  // SocketLib initialization and can recover the registration here.
  if (!remoteRollSocketlibReady && game.modules?.get?.("socketlib")?.active && remoteRollSocketlibApi()?.registerModule) {
    remoteRollSocketlibReady = true;
    registerRemoteRollSocketlib();
  }
  if (!remoteRollModuleSocketEnabled() && game.user?.isGM) {
    console.error(`${MODULE_ID} | module.socket is not enabled in the running world. Remote owner-roll requests require returning to Setup/restarting the world once after installing a build that declares socket=true.`);
  }
  if (game.system.id !== "dnd5e") {
    ui.notifications?.error("Dio Combat HUD requires the dnd5e system.");
    return;
  }
  installChatContrast();
  startWorldRollRevision();
  combatCarousel.ready();
  timedCastCompatibility.install();
  installDioActivityTargetBridge();
  try {
    worldActivityRequests = installWorldActivityRequests(globalThis, {setting:moduleSetting, carousel:combatCarousel});
  } catch (error) { console.warn(MODULE_ID + " | Activity requests unavailable", error); }
  if (game.user?.isGM) {
    await ensureLayoutPresets();
    await migrateSubsystemSettingsV398();
    await migrateStatusBackplateDefaultColor();
  }
  await migrateLegacyV34EffectTimers();
  await migrateItemSourceTimers();
  reconcileEffectTimerRegistry();
  areaLifecycle.restore();
  calendarSync.start();
  registerRemoteRollSocketlib();
  document.addEventListener("click", closeStatEditorOnOutsideClick);
  document.addEventListener("click", closeSelectionMenusOnOutsideClick);
  document.addEventListener("click", closePinnedPreviewOnOutsideClick);
  document.addEventListener("mousedown", closePinnedPreviewOnGlobalMiddleClick);
  document.addEventListener("click", closePlayerActorPickerOnOutsideClick);
  document.addEventListener("keyup", onPlayerActorPickerKeyUp, true);
  document.addEventListener("keyup", onPortraitSceneSelectionKeyUp, true);
  document.addEventListener("keydown", onHudUseEscape, true);
  document.addEventListener("keyup", event => targetingSubsystem.handleKeyUp(event), true);
  document.addEventListener("pointerdown", event => {
    if (preventOutOfRangeSpellPlacementClick(event)) return;
    mainHudSubsystem.onStartupPointerDown(event, sceneControlName() === "tokens" && sceneToolName() === "select" && !targetingSubsystem.active());
    targetingSubsystem.onPointerDown(event);
  }, true);
  document.addEventListener("pointermove", event => {
    onHudSpellPlacementPointerMove(event);
    targetingSubsystem.onPointerMove(event);
  }, true);
  document.addEventListener("pointerup", event => {
    mainHudSubsystem.onCanvasPointerUp(event, token => {
      if (sceneControlName() === "tokens" && sceneToolName() === "select" && !targetingSubsystem.active()) onHudTokenControl(token, true);
    });
    if (preventOutOfRangeSpellPlacementClick(event)) return;
    targetingSubsystem.onPointerUp(event);
  }, true);
  document.addEventListener("click", preventOutOfRangeSpellPlacementClick, true);
  document.addEventListener("pointercancel", event => {
    mainHudSubsystem.clearCanvasSelectionIntent();
    targetingSubsystem.onPointerCancel(event);
  }, true);
  window.addEventListener("blur", mainHudSubsystem.clearCanvasSelectionIntent);
  document.addEventListener("contextmenu", event => targetingSubsystem.onContextMenu(event), true);
  document.addEventListener("keydown", onHudDistanceIndicatorAltKey, true);
  document.addEventListener("keyup", onHudDistanceIndicatorAltKey, true);
  window.addEventListener("blur", onHudDistanceIndicatorWindowBlur);
  window.addEventListener("pointermove", onHudDistanceIndicatorPointerActivity, { passive: true });
  window.addEventListener("pointerup", event => {
    onHudDistanceIndicatorPointerActivity(event);
    movementRulerSubsystem.clearLiveDrag();
  }, { passive: true });
  window.addEventListener("pointercancel", event => {
    onHudDistanceIndicatorPointerActivity(event);
    movementRulerSubsystem.clearLiveDrag();
  }, { passive: true });
  window.addEventListener("resize", closePlayerActorPicker);
  if (ui.players?.element) decoratePlayersList(ui.players, ui.players.element);
  mainHudSubsystem.initializeAutoPlayerOnReady();
  scheduleRender();
});

// Keep the two internal unarmed-strike Items out of the normal actor sheet.
// They remain real embedded Items so dnd5e/Midi-QOL automation sees the normal
// Item + AttackActivity pipeline when an empty HUD hand is used.
Hooks.on("dnd5e.filterItem", (...args) => {
  const item = args.find(candidate => candidate?.documentName === "Item")
    ?? args.find(candidate => candidate?.type && candidate?.system && candidate?.getFlag);
  if (isVirtualUnarmedItem(item)) return false;
});

Hooks.on("dnd5e.preUseActivity", (_activity, usageConfig) => {
  areaLifecycle.begin(_activity, usageConfig);
  if (uiState.hudUseSession && usageConfig?.workflow && typeof usageConfig.workflow === "object") {
    hudWorkflowTargetCycles.set(usageConfig.workflow, hudTargetCycle);
  }
  if (usageConfig?.[TIMED_CAST_STAGE]?.phase !== "release") return;
  // A use with all consumption unchecked would otherwise skip the dialog for
  // non-scaling Activities. Zero preserves their actual scaling.
  if (usageConfig.scaling === false) usageConfig.scaling = 0;
});

Hooks.on("renderApplicationV2", app => {
  lockTimedCastDialogControls(app);
  if (typeof decorateWalletContainerItemSheet === "function") decorateWalletContainerItemSheet(app);
});

Hooks.on("dnd5e.preActivityConsumption", (activity, usageConfig) => {
  const stage = usageConfig?.[TIMED_CAST_STAGE];
  if (stage?.phase === "start") {
    timedCastStartChoices.set(stage.key, { spellSlot: usageConfig.spell?.slot });
    usageConfig.create = false;
    usageConfig.subsequentActions = false;
    usageConfig.concentration ??= {};
    usageConfig.concentration.begin = true;
  } else if (stage?.phase === "release") {
    // A dialog extension may re-enable a checkbox during submission. Native
    // and linked DnD5e consumption must still be categorically suppressed.
    usageConfig.consume = false;
    if (usageConfig.cause) usageConfig.cause.resources = false;
  }
  if (!uiState.hudUseSession) return;
  if (stage?.phase === "start") return;
  if (activity?.target?.template?.type && usageConfig?.create?.measuredTemplate === true
    && !uiState.hudUseSession.areaTimerHold) {
    uiState.hudUseSession.areaTimerHold = combatCarousel.beginInteractionHold(
      "area", activity, uiState.hudUseSession.id);
  }
  if (activity?.target?.template?.type && usageConfig?.create?.measuredTemplate === true) {
    hudAreaPreviewContext = { activity, session: uiState.hudUseSession };
    areaPreviewTargeting.installRegionPlacement();
  }
  if (beginHudSpellPlacementRange(activity, usageConfig)) installHudSpellPlacementPreviewGuards();
});

Hooks.on("dnd5e.postActivityConsumption", (_activity, usageConfig, messageConfig) => {
  const stage = usageConfig?.[TIMED_CAST_STAGE];
  if (stage?.phase !== "start") return;
  const choice = timedCastStartChoices.get(stage.key);
  if (choice) choice.deltas = messageConfig?.data?.system?.deltas;
});

Hooks.on("dnd5e.preRollAttack", (config, dialog) => {
  if (uiState.hudUseSession && targetingSubsystem.active()) targetingSubsystem.markRollStarted();
  prepareHudAttackKind(config, dialog);
});

Hooks.on("dnd5e.preRollDamage", config => {
  if (uiState.hudUseSession && targetingSubsystem.active()) targetingSubsystem.markRollStarted();
  applyAmbidextrousOffhandDamage(config);
});

// DnD5e 5.x exposes the resulting roll and its ChatMessage parent here. Record
// only visibility metadata, never the roll total. The actual banked value stays
// authoritative in Stealthy; this flag only prevents a secret result from being
// leaked back through our Token HUD indicator.
Hooks.on("dnd5e.rollSkill", (rolls, context) => {
  void captureTokenHudStealthyRollPrivacy(rolls, context);
});
Hooks.on("createChatMessage", message => {
  void captureTokenHudStealthyPrivacyFromMessage(message);
});

Hooks.on("dnd5e.buildAttackRollConfig", (app, config, formData) => attackKindSelector.onBuild(app, config, formData));
// Both supported DnD5e versions call this after the form (or fast-forward)
// has configured the roll, before evaluation. Veto a grip whose other hand
// became occupied while the native dialog was open.
Hooks.on("dnd5e.postAttackRollConfiguration", (rolls, config) => {
  if (!attackKindSelector.validate(rolls, config)) {
    ui.notifications?.warn(localize("DIOHUD.AttackKind.GripBlocked"));
    return false;
  }
});
Hooks.on("renderApplicationV2", app => attackKindSelector.onRender(app));
Hooks.on("closeApplicationV2", app => attackKindSelector.onClose(app));

Hooks.on("renderApplicationV2", onHudTargetConfirmationApplicationRendered);
Hooks.on("closeApplicationV2", onHudTargetConfirmationApplicationClosed);
Hooks.on("targetToken", (user, token, targeted) => targetingSubsystem.onTargetToken(user, token, targeted));
Hooks.on("createRegion", (region, options, userId) => targetingSubsystem.onCreateRegion(region, options, userId));
Hooks.on("updateRegion", (region, changes, options, userId) => targetingSubsystem.onUpdateRegion(region, changes, options, userId));
Hooks.on("deleteRegion", (region, options, userId) => targetingSubsystem.onDeleteRegion(region, options, userId));
Hooks.on("closeApplicationV2", onHudUseApplicationClosed);
Hooks.on("preMoveToken", (tokenDocument, movement, operation) => movementRulerSubsystem.onPreMoveToken(tokenDocument, movement, operation));
Hooks.on("moveToken", onTokenMoved);
Hooks.on("moveToken", (tokenDocument, movement, operation, user) => movementRulerSubsystem.onTokenMoved(tokenDocument, movement, operation, user));
function onHudTokenControl(token, controlledState, explicit = false) {
  const updateHUD = mainHudSubsystem.onStartupTokenControl(token, controlledState, explicit);
  if (updateHUD) {
    uiState.movementMenu = false;
    uiState.equipmentMenu = false;
    uiState.equipmentMenuAnchor = null;
    if (uiState.portraitSceneSelectionMutating) {
      scheduleRender();
      return;
    }
    // Any normal Canvas selection outside the portrait Shift workflow returns HUD
    // grouping to the regular controlToken-driven behavior.
    if (uiState.portraitSceneSelectionContext) clearPortraitSceneSelectionContext();
    const controlled = controlledActorTokens();
    if (controlledState) {
      uiState.autoHudTokenId = null;
      uiState.autoHudCombatContext = null;
      uiState.manualActorId = null;
      uiState.manualGroupActorIds = [];
      if (game.user?.isGM && token?.actor) void recordRecentGMActor(token.actor);
    }
    if (controlled.length) uiState.stickyCanvasGroupIds = controlled.map(entry => String(entry?.id ?? entry?.document?.id ?? "")).filter(Boolean);
    else if (!game.settings.get(MODULE_ID, "keepLast")) uiState.stickyCanvasGroupIds = [];
    const groupEntries = activeHudGroupEntries();
    if (groupEntries.length <= 1 || !activeMultiFocusToken(groupEntries)) uiState.multiFocusTokenId = null;
    scheduleRender();
  }
  combatCarousel?.syncSelection?.();
  scheduleMovementRangeOverlayRefresh();
  scheduleHudTargetDistanceIndicatorRefresh();
}
Hooks.on("controlToken", onHudTokenControl);
Hooks.on("controlToken", onCustomAltTokenHudControl);
Hooks.on("renderTokenHUD", decorateCoreTokenHud);
Hooks.on("renderTokenHUD", onCustomAltTokenHudRenderHud);
Hooks.on("highlightObjects", onCustomAltTokenHudHighlight);
Hooks.on("closeTokenHUD", app => {
  onCustomAltTokenHudCloseHud(app);
  const root = tokenHudRootElement(app, app?.element);
  teardownCoreTokenHudRadial(root, app);
});
Hooks.on("canvasPan", () => relayoutRenderedCoreTokenHud());
Hooks.on("canvasPan", () => {
  infoCardsSubsystem.onCanvasPan();
  tokenDistanceSubsystem.onCanvasPan();
  movementRulerSubsystem.refresh();
});
Hooks.on("renderPlayers", (app, element) => {
  closePlayerActorPicker();
  decoratePlayersList(app, element);
  requestAnimationFrame(applyInterfaceCollision);
});
Hooks.on("canvasReady", () => {
  areaPreviewTargeting.installRegionPlacement();
  targetingSubsystem.onCanvasReady();
  combatCarousel.render({ resetScroll: true });
  // Preserve the pre-extraction hook order exactly: card/highlight reset first,
  // ordinary HUD/resource work next, then the remaining canvas subsystems.
  infoCardsSubsystem.onCanvasReady();
  tokenHighlightingSubsystem.onCanvasReady();
  mainHudSubsystem.onCanvasReady();
  scheduleRender();
  for (const token of canvas.tokens?.placeables ?? []) scheduleTokenResourceBarLayout(token);
  movementRangeClear();
  tokenDistanceSubsystem.onCanvasReady();
  turnIndicatorSubsystem.onCanvasReady();
  movementRulerSubsystem.onCanvasReady();
});
Hooks.on("canvasTearDown", () => { mainHudSubsystem.onCanvasTearDown(); areaPreviewTargeting.onCanvasTearDown(); targetingSubsystem.onCanvasTearDown(); combatCarousel.remove({ keepTimer: true }); infoCardsSubsystem.onCanvasTearDown(); tokenHighlightingSubsystem.onCanvasTearDown(); movementRangeSubsystem.clear(); tokenDistanceSubsystem.onCanvasTearDown(); turnIndicatorSubsystem.onCanvasTearDown(); movementRulerSubsystem.onCanvasTearDown(); });
Hooks.on("drawToken", token => targetingSubsystem.onTokenDrawOrRefresh(token));
Hooks.on("refreshToken", token => targetingSubsystem.onTokenDrawOrRefresh(token));
Hooks.on("drawToken", token => scheduleTokenResourceBarLayout(token));
Hooks.on("refreshToken", token => scheduleTokenResourceBarLayout(token));
Hooks.on("drawToken", token => tokenDistanceSubsystem.onTokenDrawOrRefresh(token));
Hooks.on("refreshToken", token => tokenDistanceSubsystem.onTokenDrawOrRefresh(token));
Hooks.on("drawToken", token => tokenHighlightingSubsystem.onTokenDrawOrRefresh(token));
Hooks.on("refreshToken", token => tokenHighlightingSubsystem.onTokenDrawOrRefresh(token));
Hooks.on("drawToken", token => turnIndicatorSubsystem.onTokenDrawOrRefresh(token));
Hooks.on("refreshToken", token => turnIndicatorSubsystem.onTokenDrawOrRefresh(token));
Hooks.on("drawToken", () => scheduleCustomAltTokenHudRefresh({ refreshContent: true }));
Hooks.on("refreshToken", () => scheduleCustomAltTokenHudRefresh({ refreshContent: false }));
Hooks.on("deleteToken", token => {
  movementTurnStates.delete(token);
  movementTurnStateWrites.delete(token);
  movementUndoSuppression.delete(token);
  // A deleted displayed Token must not remain as a stale HUD address.
  if (token?.parent?.id === canvas?.scene?.id) scheduleRender();
  areaPreviewTargeting.onTokensChanged(token);
  targetingSubsystem.onDeleteToken(token);
  if (hudTargetConfirmationState.app && token?.parent === hudTargetConfirmationState.scene
    && token.parent === canvas?.scene) {
    hudTargetCachedTokens();
    scheduleHudTargetConfirmationRender();
  }
  infoCardsSubsystem.onTokenDeleted(token);
  tokenHighlightingSubsystem.onTokenDeleted(token);
  tokenDistanceSubsystem.onTokenDeleted(token);
  turnIndicatorSubsystem.onTokenDeleted(token);
  movementRulerSubsystem.onTokenDeleted(token);
  movementRangeSubsystem.onTokenDeleted(token);
});
Hooks.on("hoverToken", (token, hovered) => { if (hovered) scheduleTokenResourceBarLayout(token); });
Hooks.on("hoverToken", onHudDistanceIndicatorHoverToken);
Hooks.on("hoverToken", (token, hovered) => movementRulerSubsystem.onHoverToken(token, hovered));
Hooks.on("hoverToken", onCustomAltTokenHudHover);
// A Group card can reference Actors with no scene Token of their own.
Hooks.on("deleteActor", () => {
  scheduleCustomAltTokenHudRefresh({ refreshContent: true });
  scheduleRender();
});
Hooks.on("updateActor", (actor, changes) => {
  const walletFlagChanged = foundry.utils.hasProperty(changes ?? {}, `flags.${MODULE_ID}.${WALLET_CONTAINER_FLAG}`)
    || foundry.utils.hasProperty(changes ?? {}, `flags.${MODULE_ID}.-=${WALLET_CONTAINER_FLAG}`);
  if (walletFlagChanged) syncWalletContainerSheetButtons(actor);
  const changedActorKeys = Object.keys(changes ?? {});
  const legendaryResourceChanged = ["system.resources.legact", "system.resources.legres"].some(prefix =>
    foundry.utils.hasProperty(changes ?? {}, prefix)
    || changedActorKeys.some(key => key === "system.resources" || key === prefix || key.startsWith(`${prefix}.`)));
  if (Object.prototype.hasOwnProperty.call(changes ?? {}, "img")
    || Object.prototype.hasOwnProperty.call(changes ?? {}, "name")
    || foundry.utils.hasProperty(changes ?? {}, "prototypeToken.texture.src")
    || foundry.utils.hasProperty(changes ?? {}, "system.attributes.hp")
    || foundry.utils.hasProperty(changes ?? {}, "system.attributes.hp.value")
    || foundry.utils.hasProperty(changes ?? {}, "system.attributes.hp.max")
    || foundry.utils.hasProperty(changes ?? {}, "system.attributes.hp.temp")
    || foundry.utils.hasProperty(changes ?? {}, "system.attributes.ac")
    || legendaryResourceChanged) combatCarousel.render();
  scheduleCustomAltTokenHudRefresh({ refreshContent: true });
  if (isHudSelectionActorId(actor.id)) scheduleRender();
  const hudActorId = canvas?.hud?.token?.object?.actor?.id ?? canvas?.hud?.token?.object?.document?.actor?.id;
  if (String(hudActorId ?? "") === String(actor.id ?? "")) syncRenderedCoreTokenHudStealthyState();
  if (changes?.system?.resources) redrawTokenResourceBarsForActor(actor);

  // A real movement-speed change alters the reachable budget even though the
  // Token itself did not move. Recalculate only for the single currently
  // controlled Token that belongs to this Actor; the shared spent counter is
  // intentionally preserved.
  const movementSpeedChanged = foundry.utils.hasProperty(changes ?? {}, "system.attributes.movement")
    || changedActorKeys.some(key => key === "system.attributes" || key === "system.attributes.movement" || key.startsWith("system.attributes.movement."));
  if (movementSpeedChanged) {
    const selectedId = movementRangeSelectedTokenId();
    const selectedToken = selectedId ? (canvas?.tokens?.controlled ?? []).find(token => String(token?.id ?? token?.document?.id ?? "") === selectedId) ?? null : null;
    if (selectedToken && sameHudActor(selectedToken.actor, actor)) {
      scheduleMovementRangeOverlayRefresh();
    }
    if (String(hudActorId ?? "") === String(actor.id ?? "")) rerenderCoreTokenHud();
  }
});
Hooks.on("updateToken", (token, changes, operation = {}, userId) => {
  if (["x", "y", "elevation", "width", "height", "depth", "rotation", "shape", "hidden"]
    .some(key => Object.prototype.hasOwnProperty.call(changes ?? {}, key))) areaPreviewTargeting.onTokensChanged(token);
  targetingSubsystem.onUpdateToken(token, changes, operation);
  if (Object.prototype.hasOwnProperty.call(changes ?? {}, "name")
    || foundry.utils.hasProperty(changes ?? {}, "texture.src")) combatCarousel.render();
  scheduleCustomAltTokenHudRefresh({ refreshContent: true });
  scheduleHudTargetDistanceIndicatorRefresh();
  const positionChanged = ["x", "y", "elevation"].some(key => Object.prototype.hasOwnProperty.call(changes ?? {}, key));
  const movementActionChanged = Object.prototype.hasOwnProperty.call(changes ?? {}, "movementAction");
  const hasMovementWorkflow = Boolean(operation?._movement?.[token?.id]);
  tokenDistanceSubsystem.onTokenUpdated(token, changes);
  if (token?.parent === canvas?.scene && Object.prototype.hasOwnProperty.call(changes ?? {}, "hidden")) movementRulerSubsystem.onVisibilityRefresh();
  if (positionChanged && !hasMovementWorkflow) {
    movementRangeQueueAfterMovement(token);
  }
  if (token?.parent === canvas?.scene && ["width", "height", "depth", "rotation", "shape", "level", "hidden"].some(key => Object.prototype.hasOwnProperty.call(changes ?? {}, key))) {
    movementRangeSubsystem.onVisibilityRefresh();
  }
  if (movementActionChanged) {
    const tokenId = String(token?.id ?? "");
    if (token?.parent === canvas?.scene && tokenId && movementRangeSelectedTokenId() === tokenId) scheduleMovementRangeOverlayRefresh();
    const hudTokenId = canvas?.hud?.token?.object?.id ?? canvas?.hud?.token?.object?.document?.id;
    if (String(hudTokenId ?? "") === tokenId) rerenderCoreTokenHud();
  }
  customAltTokenHudRefreshOutline(token);
  const movementFlagChanged = Object.prototype.hasOwnProperty.call(changes?.flags?.[MODULE_ID] ?? {}, MOVEMENT_TURN_STATE_FLAG);
  if (movementFlagChanged) {
    refreshMovementTurnStateFromFlag(token, userId);
    if (token?.parent === canvas?.scene && movementRangeSelectedTokenId() === token.id) scheduleMovementRangeOverlayRefresh();
    if (isHudSelectionActorId(token.actorId)) scheduleRender();
  } else if (isHudSelectionActorId(token.actorId)) scheduleRender();
  const hudTokenId = canvas?.hud?.token?.object?.id ?? canvas?.hud?.token?.object?.document?.id;
  if (String(hudTokenId ?? "") === String(token.id ?? "")) syncRenderedCoreTokenHudStealthyState();
});
Hooks.on("createItem", (item, operation = {}, userId) => {
  scheduleCustomAltTokenHudRefresh({ refreshContent: true });
  const actor = item.parent;
  refreshCombatCarouselForActor(actor);
  if (String(userId ?? "") === String(game.user?.id ?? "") && item?.system?.equipped && (item.type === "weapon" || isShieldEquipment(item))) {
    void queueActorHandEquipmentReconcile(actor, { itemId: item.id, itemDocument: item, equipped: true });
  }
  if (isHudSelectionActorId(actor?.id)) scheduleRender();
});
Hooks.on("updateItem", (item, changes, operation = {}, userId) => {
  scheduleCustomAltTokenHudRefresh({ refreshContent: true });
  const actor = item.parent;
  refreshCombatCarouselForActor(actor);
  const equipped = itemEquippedChangeValue(changes);
  if (!operation?.[HAND_EQUIPMENT_SYNC_OPTION]
    && String(userId ?? "") === String(game.user?.id ?? "")
    && equipped !== undefined
    && (item.type === "weapon" || isShieldEquipment(item))) {
    void queueActorHandEquipmentReconcile(actor, { itemId: item.id, itemDocument: item, equipped });
  }
  if (isHudSelectionActorId(actor?.id)) scheduleRender();
});
Hooks.on("deleteItem", (item, operation = {}, userId) => {
  scheduleCustomAltTokenHudRefresh({ refreshContent: true });
  const actor = item.parent;
  if (actor?.isOwner && item?.type === "container" && String(userId ?? "") === String(game.user?.id ?? "")) {
    void queueActorLayoutOperation(actor, async () => {
      if (!actor.items?.has?.(item.id) && String(actor.getFlag?.(MODULE_ID, WALLET_CONTAINER_FLAG) ?? "") === String(item.id ?? "")) {
        await actor.unsetFlag(MODULE_ID, WALLET_CONTAINER_FLAG);
      }
    }).catch(error => console.warn(`${MODULE_ID} | Failed to clear deleted wallet binding`, error));
  }
  refreshCombatCarouselForActor(actor);
  if (String(userId ?? "") === String(game.user?.id ?? "")) {
    if (actor) handEquipmentBootstrappedActors.delete(actor);
    void queueActorHandEquipmentReconcile(actor, { bootstrap: true });
  }
  if (isHudSelectionActorId(actor?.id)) scheduleRender();
});
Hooks.on("preDeleteActiveEffect", (effect, operation = {}) => protectExpiredItemEffectFromDeletion(effect, operation));
Hooks.on("createActiveEffect", effect => {
  syncEffectTimerRegistryMembership(effect);
  refreshEffectMovement(effect);
  scheduleCustomAltTokenHudRefresh({ refreshContent: true });
  const actor = effectActor(effect) ?? effect.parent;
  refreshCombatCarouselForActor(actor);
  if (isHudSelectionActorId(actor?.id)) scheduleRender();
  const hudActorId = canvas?.hud?.token?.object?.actor?.id ?? canvas?.hud?.token?.object?.document?.actor?.id;
  if (String(hudActorId ?? "") === String(actor?.id ?? "")) syncRenderedCoreTokenHudStealthyState();
  redrawTokenResourceBarsForActor(actor);
});
Hooks.on("updateActiveEffect", (effect, changes = {}, operation = {}, userId) => {
  syncEffectTimerRegistryMembership(effect);
  areaLifecycle.onEffect(effect);
  refreshEffectMovement(effect);
  if (effect?.flags?.[MODULE_ID]?.[TIMED_CAST_FLAG] && changes?.duration?.expired === true) {
    // Deletion is the sole release boundary. Native expiry or this guarded
    // cleanup removes concentration before the release dialog is opened.
    queueDeleteEndedLifecycleEffect(effect, "timed-cast-expiry");
  }
  if (effect.flags?.[MODULE_ID]?.temporaryItemSource && changes?.duration?.expired) {
    queueDeleteEndedLifecycleEffect(effect, "temporary-item-expiry");
  }
  if (changes?.disabled === true && effectMustBeDeletedWhenEnded(effect)) {
    queueDeleteEndedLifecycleEffect(effect, "disabled");
  }
  if (!operation?.[EFFECT_EXPIRY_DISABLE_OPTION] && isPersistentItemEffect(effect)) {
    if (changes?.disabled === false && effect.flags?.[MODULE_ID]?.temporaryHudCopy && lifecycleAuthority(effectActor(effect))) {
      void removeTemporaryItemCopy(effect).catch(error => console.warn(`${MODULE_ID} | Temporary effect cleanup`, error));
    }
  }
  scheduleCustomAltTokenHudRefresh({ refreshContent: true });
  const actor = effectActor(effect) ?? effect.parent;
  refreshCombatCarouselForActor(actor);
  if (isHudSelectionActorId(actor?.id)) scheduleRender();
  const hudActorId = canvas?.hud?.token?.object?.actor?.id ?? canvas?.hud?.token?.object?.document?.actor?.id;
  if (String(hudActorId ?? "") === String(actor?.id ?? "")) syncRenderedCoreTokenHudStealthyState();
  redrawTokenResourceBarsForActor(actor);
  refreshVisibleEffectDurationTooltip();
});
Hooks.on("deleteActiveEffect", (effect, operation, userId) => {
  if (effect?.flags?.[MODULE_ID]?.[TIMED_CAST_FLAG]) void completeTimedCastEffect(effect, userId, operation);
  cleanupAreaDocumentsForDeletedEffect(effect);
  refreshEffectMovement(effect);
  const actor = effectActor(effect) ?? effect.parent;
  refreshCombatCarouselForActor(actor);
  void finishTemporaryItemEffect(effect);
  scheduleCustomAltTokenHudRefresh({ refreshContent: true });
  if (isHudSelectionActorId(actor?.id)) scheduleRender();
  const hudActorId = canvas?.hud?.token?.object?.actor?.id ?? canvas?.hud?.token?.object?.document?.actor?.id;
  if (String(hudActorId ?? "") === String(actor?.id ?? "")) syncRenderedCoreTokenHudStealthyState();
  redrawTokenResourceBarsForActor(actor);
  refreshVisibleEffectDurationTooltip();
});
Hooks.on("dae.suppressionChanged", effect => {
  refreshEffectMovement(effect);
  scheduleHudTargetDistanceIndicatorRefresh();
  scheduleRender();
});
Hooks.on("combatTurnChange", (combat, prior, current) => {
  if (prior?.round > current?.round || (prior?.round === current?.round && prior?.turn >= current?.turn)) return;
  areaLifecycle.onTime("turnEnd", { combat, round: current.round, turn: current.turn });
  areaLifecycle.onTime("turnStart", { combat, round: current.round, turn: current.turn });
  if (prior?.round !== current?.round) {
    areaLifecycle.onTime("roundEnd", { combat, round: current.round, turn: current.turn });
    areaLifecycle.onTime("roundStart", { combat, round: current.round, turn: current.turn });
  }
});
Hooks.on("createCombat", () => {
  combatCarousel.render({ resetScroll: true });
  turnIndicatorSubsystem.refresh();
  movementRulerSubsystem.onCombatantChanged();
});
Hooks.on("createCombatant", () => { combatCarousel.render(); turnIndicatorSubsystem.refresh(); movementRulerSubsystem.onCombatantChanged(); });
Hooks.on("updateCombatant", () => { if (uiState.autoHudCombatContext) scheduleRender(); combatCarousel.render(); turnIndicatorSubsystem.refresh(); movementRulerSubsystem.onCombatantChanged(); });
Hooks.on("deleteCombatant", () => { if (uiState.autoHudCombatContext) scheduleRender(); combatCarousel.render(); turnIndicatorSubsystem.refresh(); movementRulerSubsystem.onCombatantChanged(); });
Hooks.on("createCombat", combat => mainHudSubsystem.rememberCombat(combat));
Hooks.on("deleteCombat", combat => { mainHudSubsystem.forgetCombat(combat); if (uiState.autoHudCombatContext?.combat === combat) scheduleRender(); });
Hooks.on("updateCombat", (combat, changes = {}) => {
  mainHudSubsystem.onCombatUpdated(combat, changes);
  calendarSync.resetAnchor();
  areaLifecycle.onTime("updateCombat", { combat, changes });
  scheduleRender();
  combatCarousel?.onUpdateCombat?.(combat, changes);
  combatCarousel.render();
  const combatTurnChanged = ["round", "turn", "active", "scene"]
    .some(key => Object.prototype.hasOwnProperty.call(changes ?? {}, key));
  if (combatTurnChanged) turnIndicatorSubsystem.refresh();
  movementRulerSubsystem.onUpdateCombat(combat, changes);
  targetingSubsystem.onUpdateCombat(combat, changes);

  // The reachable-movement field depends on the active Combat turn, not on
  // unrelated Combat flags (for example the carousel turn-timer state). A
  // blanket invalidation here used to erase the field immediately after Core
  // selected the new turn Token: controlToken scheduled the correct redraw,
  // then a subsequent timer flag update cleared it again. Only invalidate for
  // Combat state changes that can actually change the active movement turn.
  const movementTurnChanged = ["round", "turn", "active", "scene"]
    .some(key => Object.prototype.hasOwnProperty.call(changes ?? {}, key));
  if (movementTurnChanged) {
    movementRangeInvalidate({ clearCache: true, clearLayer: true });
    // Token.control() is the public Core selection path and fires controlToken,
    // which already schedules the movement overlay. This post-update request is
    // an idempotent fallback for hook ordering: if Core selected the turn Token
    // before updateCombat, recalculate after our invalidation; if selection
    // happens afterward, controlToken will issue the same request itself.
    scheduleMovementRangeOverlayRefresh();
  }
  refreshVisibleEffectDurationTooltip();
});
Hooks.on("updateWorldTime", (_worldTime, _delta, options = {}) => {
  areaLifecycle.onTime("updateWorldTime", { worldTime: _worldTime, delta: _delta });
  if (!options?.[CALENDAR_REALTIME_SYNC_OPTION]) calendarSync.resetAnchor();
  // World-time ticks can occur every real second while calendar synchronization
  // is enabled. Do not rebuild the HUD for those ticks: a full render replaces
  // panel/menu DOM and would close transient popups, reset hover state, and
  // visibly flicker the interface. Time-dependent presentation is patched in
  // place instead; structural effect changes still render through the normal
  // create/update/delete ActiveEffect hooks when they actually occur.
  refreshVisibleEffectDurationTooltip();
});
Hooks.on("pauseGame", paused => {
  calendarSync.resetAnchor();
  void combatCarousel?.syncPause?.(Boolean(paused));
});
Hooks.on("userConnected", user => {
  if (user?.isGM) calendarSync.resetAnchor();
  combatCarousel?.render();
});
Hooks.on("updateUser", (_user, changes = {}) => {
  if ("role" in changes) calendarSync.resetAnchor();
  combatCarousel?.render();
});
Hooks.on("deleteUser", user => {
  if (user?.isGM) calendarSync.resetAnchor();
  combatCarousel?.render();
});
Hooks.on("dnd5e.postUseActivity", (activity, usageConfig, results) => {
  combatCarousel?.onActivityUsed?.(activity, usageConfig, results);
  return handleActivityAreaLifecycle(activity, usageConfig, results);
});
Hooks.on("dnd5e.endConcentration", (_actor, effect) => areaLifecycle.onEffect(effect));
Hooks.on("midi-qol.postPreambleComplete", workflow => areaLifecycle.settled(workflow, { preamble: true }));
Hooks.on("midi-qol.preAbort", workflow => {
  pendingInstantAreaDocuments.delete(workflow);
  areaLifecycle.abort(workflow);
});
Hooks.on("midi-qol.preCleanup", workflow => {
  if (workflow?.aborted) {
    pendingInstantAreaDocuments.delete(workflow);
    areaLifecycle.abort(workflow);
  }
});
Hooks.on("midi-qol.RollComplete", workflow => {
  areaLifecycle.settled(workflow);
  clearHudWorkflowTargets(workflow);
});
Hooks.on("midi-qol.postDamageRollComplete", workflow => {
  void cleanupInstantWorkflow(workflow);
  // The chosen dice result is now committed. Release User targets only;
  // workflow.targets remains available for saves, damage and effects.
  clearHudWorkflowTargets(workflow);
});
Hooks.on("midi-qol.preAoETargetConfirmation", workflow => {
  // Midi 14.6 has completed its own Region auto-targeting here. Restore the
  // exact confirmed preview once, before confirmation (including no-dialog
  // workflows), then let the player edit the resulting set normally.
  const cycle = workflow && hudWorkflowTargetCycles.get(workflow);
  if (cycle != null && cycle !== hudTargetCycle) return;
  if (areaPreviewTargeting.restoreConfirmedTargets(workflow?.activity)) {
    workflow?.setTargets?.(new Set(game.user?.targets ?? []));
    queueHudWorkflowTargetCleanupForActivity(workflow?.activity, hudTargetSelectedTokens(), workflow);
  }
});
Hooks.on("dnd5e.postDamageRollConfiguration", (rolls, config, _dialog, message) => {
  captureInstantDamageRolls(rolls, config, message);
});
Hooks.on("dnd5e.rollDamage", (rolls, data = {}) => {
  if (!data?.subject) return;
  void cleanupInstantDamageRolls(rolls, data.subject);
});
Hooks.on("deleteChatMessage", message => pendingInstantAreaDocuments.delete(message));
for (const hookName of ["createRegion", "updateRegion", "createMeasuredTemplate", "updateMeasuredTemplate"]) {
  Hooks.on(hookName, document => areaLifecycle.register(document));
}
for (const hookName of ["deleteRegion", "deleteMeasuredTemplate"]) {
  Hooks.on(hookName, document => areaLifecycle.forget(document));
}
for (const hookName of ["createWall", "updateWall", "deleteWall", "createRegion", "updateRegion", "deleteRegion"]) {
  Hooks.on(hookName, document => {
    if (document?.parent !== canvas?.scene) return;
    movementRangeInvalidate({ clearCache: true, clearLayer: true });
    scheduleMovementRangeOverlayRefresh();
    areaPreviewTargeting.onVisibilityChanged();
  });
}
Hooks.on("createToken", token => {
  if (token?.parent === canvas?.scene) movementRangeSubsystem.onVisibilityRefresh();
});
Hooks.on("updateScene", scene => {
  if (scene !== canvas?.scene) return;
  movementRangeInvalidate({ clearCache: true, clearLayer: true });
  scheduleMovementRangeOverlayRefresh();
});
for (const hookName of ["sightRefresh", "visibilityRefresh"]) {
  Hooks.on(hookName, () => {
    movementRangeSubsystem.onVisibilityRefresh();
    movementRulerSubsystem.onVisibilityRefresh();
    areaPreviewTargeting.onVisibilityChanged();
    targetingSubsystem.onVisibilityChanged();
    if (hudTargetConfirmationState.app) {
      const before = hudTargetConfirmationState.cachedTargetIds.size;
      hudTargetCachedTokens();
      if (before !== hudTargetConfirmationState.cachedTargetIds.size) syncHudTargetSelectionFromCache({ resumeNative: false });
    }
    tokenDistanceSubsystem.onMeasurementChanged();
    combatCarousel.render();
    turnIndicatorSubsystem.refresh();
    scheduleCustomAltTokenHudRefresh({ refreshContent: false });
  });
}
Hooks.on("deleteCombat", combat => {
  targetingSubsystem.onDeleteCombat(combat);
  combatCarousel.onDeleteCombat(combat);
  turnIndicatorSubsystem.clear();
  movementRulerSubsystem.onDeleteCombat(combat);
  calendarSync.resetAnchor();
  movementTurnStates.clear();
  movementTurnStateWrites.clear();
  scheduleRender();
  movementRangeInvalidate({ clearCache: true, clearLayer: true });
  refreshVisibleEffectDurationTooltip();
});
Hooks.on("updateSetting", setting => {
  tokenDistanceSubsystem.onMeasurementChanged();
  if (setting.key === "core.uiConfig" || setting.key === "dnd5e.rulesVersion") scheduleRender();
  if (setting.key === "core.combatTrackerConfig") turnIndicatorSubsystem.refresh();
  if (setting.key === "core.uiConfig"
    || String(setting.key ?? "").startsWith(`${MODULE_ID}.combatCarousel`)
    || setting.key === `${MODULE_ID}.layoutPresets`
    || setting.key === `${MODULE_ID}.activePreset`) combatCarousel.render();
});
// Midi/Core distances may depend on walls, scene rules or actor/effect data in
// addition to Token geometry. Never reuse presentation distances across these
// document changes. The range-validation API itself is deliberately uncached.
for (const hookName of ["createToken", "createWall", "updateWall", "deleteWall",
  "createRegion", "updateRegion", "deleteRegion", "updateScene",
  "createActor", "updateActor", "deleteActor", "createActiveEffect", "updateActiveEffect", "deleteActiveEffect"]) {
  Hooks.on(hookName, () => tokenDistanceSubsystem.onMeasurementChanged());
}
Hooks.on("updateScene", scene => {
  if (scene !== canvas?.scene) return;
  areaPreviewTargeting.onTokensChanged();
  movementRangeInvalidate({ clearCache: true, clearLayer: true });
  scheduleMovementRangeOverlayRefresh();
});
Hooks.on("createToken", token => areaPreviewTargeting.onTokensChanged(token));
Hooks.on("renderHotbar", () => requestAnimationFrame(applyInterfaceCollision));
window.addEventListener("resize", () => requestAnimationFrame(() => {
  combatCarousel.render();
  const root = document.getElementById(ROOT_ID);
  if (root) {
    syncEffectGeometry(root);
    syncRollPopoverGeometry(root);
    syncStatusMenuGeometry(root);
  }
  applyInterfaceCollision();
  infoCardsSubsystem.onWindowResize();
  tokenDistanceSubsystem.scheduleDistanceRefresh();
}));

Hooks.on("dnd5e.createActivityTemplate", (activity, templates) => {
  areaPreviewTargeting.prepareAbilityTemplates(activity, templates);
});

Hooks.on("dnd5e.createMeasuredTemplate", (activity, regionData) => {
  dnd5eAreaCompatibility.createRegions(activity, regionData);
  if (!game.modules?.get?.("midi-qol")?.active && uiState.hudUseSession) {
    queueHudWorkflowTargetCleanupForActivity(activity);
  }
});
