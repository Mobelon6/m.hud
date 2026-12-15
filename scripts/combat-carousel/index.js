const ROOT_ID = "dio-combat-carousel-root";
const ENABLED_SETTING = "combatCarouselEnabled";
const HIDE_UI_SETTING = "combatCarouselHideUiInZone";
const SAVED_ROUNDS_SETTING = "combatCarouselSavedRounds";
const IMAGE_SOURCE_SETTING = "combatCarouselImageSource";
const PORTRAIT_SIZE_SETTING = "combatCarouselPortraitSize";
const CURRENT_SCALE_SETTING = "combatCarouselCurrentTurnScale";
const CURRENT_BACKDROP_COLOR_SETTING = "combatCarouselCurrentTurnBackdropColor";
const PARTICIPANT_HIGHLIGHT_COLOR_SETTING = "combatCarouselParticipantHighlightColor";
const SHOW_INDICATOR_VALUES_SETTING = "combatCarouselShowInitiativeToPlayers"; // Preserve the existing stored world setting key.
const INITIATIVE_PERMISSION_SETTING = "combatCarouselInitiativePermissionLevel";
const CAMERA_FOLLOW_GM_SETTING = "combatCarouselCameraFollowGM";
const CAMERA_FOLLOW_PLAYERS_SETTING = "combatCarouselCameraFollowPlayers";
const CAMERA_AVOID_HIDDEN_PLAYERS_SETTING = "combatCarouselCameraAvoidHiddenPlayers";
const LEGACY_PLAYER_VISIBILITY_MODE_SETTING = "combatCarouselPlayerVisibilityMode";
const HIDE_NPC_UNTIL_TURN_SETTING = "combatCarouselHideNpcUntilTurn";
const HIDE_UNSEEN_UNTIL_TURN_SETTING = "combatCarouselHideUnseenUntilTurn";
const SKIP_DEFEATED_SETTING = "combatCarouselSkipDefeated";
const TURN_TIMER_ENABLED_SETTING = "combatCarouselTurnTimerEnabled";
const TURN_TIMER_SECONDS_SETTING = "combatCarouselTurnTimerSeconds";
const TURN_TIMER_SIZE_SETTING = "combatCarouselTurnTimerSize";
const TURN_TIMER_COLOR_SETTING = "combatCarouselTurnTimerColor";
const TURN_TIMER_FONT_COLOR_SETTING = "combatCarouselTurnTimerFontColor";
const TURN_TIMER_FONT_SIZE_SETTING = "combatCarouselTurnTimerFontSize";
const TURN_START_TEXT_SETTING = "combatCarouselTurnStartNotificationText";
const TURN_NOTIFICATION_ALIGNMENT_SETTING = "combatCarouselTurnNotificationAlignment";
const TURN_NOTIFICATION_PERMISSION_SETTING = "combatCarouselTurnNotificationPermissionLevel";
const NEXT_TURN_TEXT_SETTING = "combatCarouselNextTurnNotificationText";
const TURN_TIMER_FLAG = "combatCarouselTurnTimer";
const TURN_TIMER_SOCKET_TYPE = "dio-combat-carousel-turn-timer-command";
const END_TURN_SOCKET_TYPE = "dio-combat-carousel-end-turn-command";
const ACTION_ECONOMY_SOCKET_TYPE = "dio-combat-carousel-action-economy-command";
const ACTION_ECONOMY_FLAG = "combatCarouselActionEconomy";
const CURRENT_TURN_NOTICE_ID = "dio-combat-carousel-current-turn-notice";
const NEXT_TURN_NOTICE_ID = "dio-combat-carousel-next-turn-notice";

const DEFAULTS = Object.freeze({
  enabled: true,
  hideUiInZone: false,
  savedRounds: 1,
  imageSource: "portrait",
  portraitSize: 100,
  currentScale: 1.25,
  currentBackdropColor: "#6D4B27",
  participantHighlightColor: "#DEB378",
  showIndicatorValues: true,
  initiativePermissionLevel: "LIMITED",
  cameraFollowGM: false,
  cameraFollowPlayers: false,
  cameraAvoidHiddenPlayers: true,
  hideNpcUntilTurn: false,
  hideUnseenUntilTurn: false,
  skipDefeated: false,
  turnTimerEnabled: true,
  turnTimerSeconds: 60,
  turnTimerSize: 46,
  turnTimerColor: "#DEB378",
  turnTimerFontColor: "#F3EAD8",
  turnTimerFontSize: 16,
  turnStartText: "",
  turnNotificationAlignment: "center",
  turnNotificationPermissionLevel: "OWNER",
  nextTurnText: ""
});

function escapeHTML(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function clampNumber(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, number));
}

function normalizeHexColor(value, fallback = DEFAULTS.currentBackdropColor) {
  const text = String(value ?? "").trim();
  return /^#[0-9a-f]{6}$/i.test(text) ? text : fallback;
}

function collectionContents(collection) {
  if (!collection) return [];
  if (Array.isArray(collection)) return collection;
  if (Array.isArray(collection.contents)) return collection.contents;
  if (typeof collection.values === "function") return Array.from(collection.values());
  return Object.values(collection);
}

function combatantVisibleToUser(combatant) {
  if (!combatant) return false;
  if (game.user?.isGM) return true;
  if (combatant.visible === false) return false;
  return combatant.hidden !== true;
}

function combatantActor(combatant) {
  return combatant?.actor ?? null;
}

function combatantTokenDocument(combatant, combat) {
  if (combatant?.token?.documentName === "Token") return combatant.token;
  const tokenId = combatant?.tokenId ?? null;
  const rawScene = combatant?.sceneId ?? combat?.scene ?? combat?.sceneId ?? null;
  const scene = rawScene?.tokens ? rawScene : (rawScene ? game.scenes?.get?.(String(rawScene)) ?? null : null);
  return tokenId ? scene?.tokens?.get?.(tokenId) ?? null : null;
}

function combatantSceneId(combatant, combat) {
  const doc = combatantTokenDocument(combatant, combat);
  if (!doc && !combatant?.tokenId) return null;
  return doc?.parent?.id ?? combatant?.sceneId ?? combat?.scene?.id
    ?? (typeof combat?.scene === "string" ? combat.scene : null) ?? combat?.sceneId ?? null;
}

function combatantOnOtherScene(combatant, combat) {
  const sceneId = combatantSceneId(combatant, combat);
  return Boolean(sceneId && canvas?.scene?.id && String(sceneId) !== String(canvas.scene.id));
}

function combatantTokenObject(combatant, combat) {
  const doc = combatantTokenDocument(combatant, combat);
  if (!canvas?.ready || !doc || doc.parent !== canvas.scene) return null;
  const token = doc.object;
  return token && !token.destroyed && token.document === doc ? token : null;
}

function combatantHasReachedInitiative(combatant, combat, turns) {
  if (!combatant || !combat?.started) return false;
  const currentRound = Math.max(1, Number(combat.round) || 1);
  const joinedRound = Math.max(1, Number(combatant.roundJoined) || 1);
  if (currentRound > joinedRound) return true;
  if (currentRound < joinedRound) return false;
  const turn = Number(combat.turn);
  if (!Number.isInteger(turn) || turn < 0) return false;
  const index = turns.findIndex(entry => String(entry?.id ?? "") === String(combatant.id ?? ""));
  return index >= 0 && index <= turn;
}

function combatantSeenByPlayer(combatant, combat) {
  if (!combatantVisibleToUser(combatant)) return false;
  if (combatantOnOtherScene(combatant, combat)) return false;
  const token = combatantTokenObject(combatant, combat);
  if (!token) return !combatant?.tokenId;
  try { return token.isVisible !== false; }
  catch (_error) { return true; }
}

function combatantVisibleInCarousel(combatant, combat, turns, settings) {
  if (!combatantVisibleToUser(combatant)) return false;
  if (game.user?.isGM) return true;
  if (combatantHasReachedInitiative(combatant, combat, turns)) return true;
  if (settings?.hideNpcUntilTurn && combatant?.isNPC === true) return false;
  if (settings?.hideUnseenUntilTurn && !combatantSeenByPlayer(combatant, combat)) return false;
  return true;
}

function combatantDefeatedByHp(combatant) {
  const data = combatantResourceData(combatant);
  return data.max > 0 && data.hp <= 0;
}

function combatantImage(combatant, combat, source) {
  const actor = combatantActor(combatant);
  if (source === "token") {
    const token = combatantTokenDocument(combatant, combat);
    return token?.texture?.src
      ?? combatant?.img
      ?? actor?.prototypeToken?.texture?.src
      ?? actor?.img
      ?? "icons/svg/mystery-man.svg";
  }
  return actor?.img
    ?? combatant?.img
    ?? combatantTokenDocument(combatant, combat)?.texture?.src
    ?? "icons/svg/mystery-man.svg";
}

function combatantCanRollInitiative(combatant) {
  const actor = combatantActor(combatant);
  if (!actor) return false;
  if (game.user?.isGM) return true;
  try { return Boolean(actor.isOwner); }
  catch (_error) { return false; }
}

function ownershipLevelValue(level) {
  const levels = globalThis.CONST?.DOCUMENT_OWNERSHIP_LEVELS ?? {};
  const key = String(level ?? DEFAULTS.initiativePermissionLevel).toUpperCase();
  const fallback = Number(levels.LIMITED ?? 1);
  const value = Number(levels[key]);
  return Number.isFinite(value) ? value : fallback;
}

function actorUserPermissionLevel(actor) {
  if (!actor || !game.user) return 0;
  if (game.user.isGM) return Number(globalThis.CONST?.DOCUMENT_OWNERSHIP_LEVELS?.OWNER ?? 3);
  try {
    const value = Number(actor.getUserLevel?.(game.user));
    return Number.isFinite(value) ? value : 0;
  } catch (_error) {
    return 0;
  }
}

function combatantResourceData(combatant) {
  const actor = combatantActor(combatant);
  const hp = actor?.system?.attributes?.hp ?? {};
  const value = Number(hp.value ?? 0);
  const max = Math.max(0, Number(hp.max ?? 0));
  const temp = Math.max(0, Number(hp.temp ?? 0));
  const ratio = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  const ac = Number(actor?.system?.attributes?.ac?.value ?? actor?.system?.attributes?.ac ?? 0);
  return {
    hp: Number.isFinite(value) ? value : 0,
    max: Number.isFinite(max) ? max : 0,
    temp: Number.isFinite(temp) ? temp : 0,
    ratio,
    ac: Number.isFinite(ac) ? ac : 0
  };
}

function resourceDamageColor(ratio) {
  const clamped = Math.max(0, Math.min(1, Number(ratio) || 0));
  // Keep this identical to the multi-token sector formula: fully transparent
  // at exactly 100% HP; immediately below full HP the overlay starts at 30%
  // opacity (70% transparency), then ramps to 80% opacity at 25% HP and below.
  if (clamped >= 1) return "rgba(244, 26, 26, 0)";
  const floor = Math.max(0.25, clamped);
  const progress = (1 - floor) / 0.75;
  const alpha = 0.30 + (0.50 * progress);
  return `rgba(244, 26, 26, ${alpha.toFixed(3)})`;
}

let carouselCombatId = "";

function currentCombatForCanvas() {
  // V14 game.combat is the viewed tracker encounter, not a global active
  // encounter. Keep the chosen running combat while merely viewing scenes.
  const combats = collectionContents(game.combats);
  const running = combats.filter(combat => combat?.active === true && combat?.started);
  const retained = running.find(combat => String(combat.id) === carouselCombatId);
  const viewed = game.combat ?? null;
  const chosen = retained ?? (running.length === 1 ? running[0] : running.find(combat => combat === viewed))
    ?? (!running.length ? viewed : null);
  if (chosen) carouselCombatId = String(chosen.id ?? "");
  return chosen;
}

function combatTurnOrder(combat) {
  return Array.isArray(combat?.turns) ? combat.turns : collectionContents(combat?.combatants);
}

function roundCombatEntries(combat, turns, settings) {
  const round = Math.max(1, Number(combat?.round) || 1);
  const visibleEntries = turns
    .filter(combatant => combatantVisibleInCarousel(combatant, combat, turns, settings))
    .map(combatant => ({ type: "combatant", combatant }));
  // Keep Core's initiative order stable for the whole round. The viewport, not
  // the data order, follows the active combatant. Participants who have already
  // acted therefore remain to the left of the current turn while upcoming turns
  // remain to the right. Hidden combatants stay in Core's order without being
  // rendered, so their existence is not exposed to players.
  return [{ type: "round", round }, ...visibleEntries];
}

function futureRoundEntries(combat, turns, settings) {
  if (!combat?.started) return [];
  const round = Math.max(1, Number(combat?.round) || 1) + 1;
  const visibleEntries = turns
    .filter(combatant => combatantVisibleInCarousel(combatant, combat, turns, settings))
    .map(combatant => ({ type: "futureCombatant", combatant }));
  return [{ type: "round", round }, ...visibleEntries];
}

export function createCombatCarouselSubsystem({
  moduleId,
  coreUIScale,
  rollInitiative,
  activeRemoteRollOwner,
  requestRemoteOwnerRoll,
  resourceStyle,
  onExplicitTokenSelection = null
} = {}) {
  let renderQueued = false;
  let ready = false;
  let scrollLeft = 0;
  let lastTurnKey = "";
  let lastCameraTurnKey = "";
  let centerPending = false;
  let actionPending = false;
  let suppressTurnCamera = false;
  let autoSkipPending = false;
  let historyCombatId = "";
  let lastRenderSignature = "";
  const roundHistory = new Map();
  const deathSaveReminders = new Map();
  const obscuredUi = new Map();
  let timerTicker = null;
  let timerSocketRegistered = false;
  const timerEnsurePending = new Set();
  const timerExpiryPending = new Set();
  let timerAdvancePending = false;
  let timerCommandQueue = Promise.resolve();
  let lastCurrentNoticeKey = "";
  let lastNextNoticeKey = "";
  let nextNoticeTimer = null;
  const actionEconomyWriteQueues = new Map();

  function localize(key) {
    try { return game.i18n.localize(key); }
    catch (_error) { return key; }
  }

  function format(key, data) {
    try { return game.i18n.format(key, data); }
    catch (_error) { return `${localize(key)} ${data?.round ?? ""}`.trim(); }
  }

  function setting(key, fallback) {
    try {
      const value = game.settings.get(moduleId, key);
      return value ?? fallback;
    } catch (_error) {
      return fallback;
    }
  }

  // Timer ticks do not need layout, camera or portrait preferences.
  function timerPresentationSettings() {
    const alignment = String(setting(TURN_NOTIFICATION_ALIGNMENT_SETTING, DEFAULTS.turnNotificationAlignment));
    return {
      enabled: Boolean(setting(ENABLED_SETTING, DEFAULTS.enabled)),
      skipDefeated: Boolean(setting(SKIP_DEFEATED_SETTING, DEFAULTS.skipDefeated)),
      turnTimerEnabled: Boolean(setting(TURN_TIMER_ENABLED_SETTING, DEFAULTS.turnTimerEnabled)),
      turnTimerSeconds: Math.round(clampNumber(setting(TURN_TIMER_SECONDS_SETTING, DEFAULTS.turnTimerSeconds), 0, 3600, DEFAULTS.turnTimerSeconds)),
      turnStartText: String(setting(TURN_START_TEXT_SETTING, DEFAULTS.turnStartText) ?? ""),
      turnNotificationPermissionLevel: String(setting(TURN_NOTIFICATION_PERMISSION_SETTING, DEFAULTS.turnNotificationPermissionLevel) ?? DEFAULTS.turnNotificationPermissionLevel).toUpperCase(),
      turnNotificationAlignment: ["left", "center", "right"].includes(alignment) ? alignment : DEFAULTS.turnNotificationAlignment,
      nextTurnText: String(setting(NEXT_TURN_TEXT_SETTING, DEFAULTS.nextTurnText) ?? "")
    };
  }

  function carouselSettings() {
    const source = String(setting(IMAGE_SOURCE_SETTING, DEFAULTS.imageSource));
    return {
      ...timerPresentationSettings(),
      hideUiInZone: Boolean(setting(HIDE_UI_SETTING, DEFAULTS.hideUiInZone)),
      savedRounds: Math.round(clampNumber(setting(SAVED_ROUNDS_SETTING, DEFAULTS.savedRounds), 1, 10, DEFAULTS.savedRounds)),
      imageSource: source === "token" ? "token" : "portrait",
      portraitSize: clampNumber(setting(PORTRAIT_SIZE_SETTING, DEFAULTS.portraitSize), 50, 200, DEFAULTS.portraitSize),
      currentScale: clampNumber(setting(CURRENT_SCALE_SETTING, DEFAULTS.currentScale), 1, 2, DEFAULTS.currentScale),
      currentBackdropColor: normalizeHexColor(setting(CURRENT_BACKDROP_COLOR_SETTING, DEFAULTS.currentBackdropColor)),
      participantHighlightColor: normalizeHexColor(
        setting(PARTICIPANT_HIGHLIGHT_COLOR_SETTING, DEFAULTS.participantHighlightColor),
        DEFAULTS.participantHighlightColor
      ),
      showIndicatorValues: Boolean(setting(SHOW_INDICATOR_VALUES_SETTING, DEFAULTS.showIndicatorValues)),
      initiativePermissionLevel: String(setting(INITIATIVE_PERMISSION_SETTING, DEFAULTS.initiativePermissionLevel) ?? DEFAULTS.initiativePermissionLevel).toUpperCase(),
      cameraFollowGM: Boolean(setting(CAMERA_FOLLOW_GM_SETTING, DEFAULTS.cameraFollowGM)),
      cameraFollowPlayers: Boolean(setting(CAMERA_FOLLOW_PLAYERS_SETTING, DEFAULTS.cameraFollowPlayers)),
      cameraAvoidHiddenPlayers: Boolean(setting(CAMERA_AVOID_HIDDEN_PLAYERS_SETTING, DEFAULTS.cameraAvoidHiddenPlayers)),
      hideNpcUntilTurn: Boolean(setting(HIDE_NPC_UNTIL_TURN_SETTING, DEFAULTS.hideNpcUntilTurn)),
      hideUnseenUntilTurn: Boolean(setting(HIDE_UNSEEN_UNTIL_TURN_SETTING, DEFAULTS.hideUnseenUntilTurn)),
      turnTimerSize: clampNumber(setting(TURN_TIMER_SIZE_SETTING, DEFAULTS.turnTimerSize), 24, 120, DEFAULTS.turnTimerSize),
      turnTimerColor: normalizeHexColor(setting(TURN_TIMER_COLOR_SETTING, DEFAULTS.turnTimerColor), DEFAULTS.turnTimerColor),
      turnTimerFontColor: normalizeHexColor(setting(TURN_TIMER_FONT_COLOR_SETTING, DEFAULTS.turnTimerFontColor), DEFAULTS.turnTimerFontColor),
      turnTimerFontSize: clampNumber(setting(TURN_TIMER_FONT_SIZE_SETTING, DEFAULTS.turnTimerFontSize), 8, 48, DEFAULTS.turnTimerFontSize),
    };
  }

  function timerNow() {
    const serverTime = Number(game.time?.serverTime);
    return Number.isFinite(serverTime) && serverTime > 0 ? serverTime : Date.now();
  }

  function combatTurnKey(combat) {
    if (!combat?.started || !combat?.combatant) return "";
    return `${combat.id}:${combat.round ?? 0}:${combat.turn ?? -1}:${combat.combatant.id ?? ""}`;
  }

  function turnTimerState(combat) {
    if (!combat) return null;
    try {
      const state = combat.getFlag?.(moduleId, TURN_TIMER_FLAG) ?? combat.flags?.[moduleId]?.[TURN_TIMER_FLAG] ?? null;
      return state && typeof state === "object" ? state : null;
    } catch (_error) {
      return null;
    }
  }

  const economyKinds = ["action", "bonus", "reaction"];
  // Native use allocates a fresh config/result per successful activation.
  // Never deduplicate by Activity UUID: the same Activity can be used twice.
  const observedEconomyUses = new WeakSet();

  function economyUseObjects(usageConfig, results) {
    const message = results?.message;
    const canonical = message?.id ? game.messages?.get?.(message.id) : null;
    return [usageConfig, results, canonical ?? message].filter(value => value && typeof value === "object");
  }

  function economyReceiptValid(value) {
    return typeof value === "string" && /^[A-Za-z0-9]{16}$/.test(value);
  }

  function economyCapacity(value) {
    return Number.isSafeInteger(value) && value >= 1 ? value : 1;
  }

  function normalizeActionEconomy(state = {}) {
    const next = {
      resetKey: String(state?.resetKey ?? ""), counts: {},
      receipts: Array.isArray(state?.receipts) ? [...new Set(state.receipts.filter(economyReceiptValid))] : []
    };
    for (const kind of economyKinds) {
      const row = state?.counts?.[kind];
      const max = economyCapacity(row?.max);
      const used = Number.isSafeInteger(row?.used) && row.used >= 0
        ? Math.min(max, row.used) : (state?.[kind] ? max : 0);
      next.counts[kind] = { max, used };
      // Preserve the existing boolean contract for old flags/readers.
      next[kind] = used >= max;
    }
    return next;
  }

  function actionEconomyDefault(resetKey = "", previous = null) {
    const state = normalizeActionEconomy(previous);
    state.resetKey = String(resetKey ?? "");
    state.receipts = [];
    for (const kind of economyKinds) {
      state.counts[kind].used = 0;
      state[kind] = false;
    }
    return state;
  }

  function rawActionEconomyState(combatant) {
    if (!combatant) return actionEconomyDefault();
    try {
      const state = combatant.getFlag?.(moduleId, ACTION_ECONOMY_FLAG)
        ?? combatant.flags?.[moduleId]?.[ACTION_ECONOMY_FLAG] ?? null;
      return normalizeActionEconomy(state);
    } catch (_error) {
      return actionEconomyDefault();
    }
  }

  function actionEconomyState(combatant, combat) {
    const state = rawActionEconomyState(combatant);
    const key = combatTurnKey(combat);
    const current = Boolean(key && combat.combatant === combatant);
    if (current && state.resetKey !== key) return actionEconomyDefault(key, state);
    return state;
  }

  function changeActionEconomy(state, kind, operation, value) {
    if (!economyKinds.includes(kind)) return null;
    const next = normalizeActionEconomy(state);
    const row = next.counts[kind];
    if (operation === "spend") row.used = Math.min(row.max, row.used + 1);
    else if (operation === "restore") row.used = Math.max(0, row.used - 1);
    else if (operation === "capacity") {
      if (!Number.isSafeInteger(value) || value < 1) return null;
      row.max = value;
      // Preserve units already spent, not the old available count.
      row.used = Math.min(row.used, row.max);
    } else return null;
    next[kind] = row.used >= row.max;
    return next;
  }

  function actionEconomyKindForActivity(activity) {
    const activation = activity?.activation;
    const raw = String((typeof activation === "string" ? activation : activation?.type)
      ?? activity?.system?.activation?.type
      ?? activity?.item?.system?.activation?.type
      ?? "").trim().toLowerCase();
    if (!raw) return null;
    if (raw === "action" || raw === "attack") return "action";
    if (raw === "bonus" || raw === "bonusaction" || raw === "bonus-action") return "bonus";
    if (raw === "reaction" || raw.startsWith("reaction")) return "reaction";
    return null;
  }

  function activityActor(activity) {
    return activity?.actor ?? activity?.item?.actor ?? activity?.item?.parent ?? null;
  }

  function sameCarouselActor(a, b) {
    return Boolean(a && b && (a === b || (a.uuid && a.uuid === b.uuid)));
  }

  function combatantForActivity(activity, combat) {
    if (!activity || !combat) return null;
    const actor = activityActor(activity);
    if (!actor) return null;
    const matches = collectionContents(combat.combatants).filter(entry => sameCarouselActor(combatantActor(entry), actor));
    const tokenDocument = actor.token?.document ?? actor.token;
    if (tokenDocument) {
      const exact = matches.filter(entry => combatantTokenDocument(entry, combat) === tokenDocument);
      return exact.length === 1 ? exact[0] : null;
    }
    if (actor.isToken) return null;
    if (matches.length === 1) return matches[0];
    const controlled = matches.filter(entry => {
      const token = combatantTokenObject(entry, combat);
      return token && (canvas?.tokens?.controlled ?? []).includes(token);
    });
    return controlled.length === 1 ? controlled[0] : null;
  }

  function exactCarouselCombat(id) {
    return typeof id === "string" && id ? game.combats?.get?.(id) ?? null : null;
  }

  function carouselCombatIsLive(combat) {
    return Boolean(combat && exactCarouselCombat(combat.id) === combat);
  }

  async function writeActionEconomyState(combatant, state) {
    if (!combatant || !game.user?.isActiveGM) return false;
    const next = normalizeActionEconomy(state);
    await combatant.update({ [`flags.${moduleId}.${ACTION_ECONOMY_FLAG}`]: next }, { dioCombatHudActionEconomy: true });
    return true;
  }

  function queueActionEconomyMutation(combatant, task) {
    const key = String(combatant?.uuid ?? combatant?.id ?? "");
    if (!key || typeof task !== "function") return Promise.resolve(false);
    const previous = actionEconomyWriteQueues.get(key) ?? Promise.resolve();
    const next = previous.catch(() => undefined).then(task);
    actionEconomyWriteQueues.set(key, next);
    return next.finally(() => {
      if (actionEconomyWriteQueues.get(key) === next) actionEconomyWriteQueues.delete(key);
    });
  }

  async function resetCurrentActionEconomy(combat) {
    if (!game.user?.isActiveGM || !combat?.started || !combat?.combatant) return false;
    const combatant = combat.combatant;
    const key = combatTurnKey(combat);
    return queueActionEconomyMutation(combatant, async () => {
      if (!game.user?.isActiveGM || !carouselCombatIsLive(combat) || !key
        || combatTurnKey(combat) !== key || combat.combatant !== combatant) return false;
      const state = rawActionEconomyState(combatant);
      // Repeated hooks in the same turn must not restore spent resources.
      if (state.resetKey === key) return false;
      return writeActionEconomyState(combatant, actionEconomyDefault(key, state));
    });
  }

  function requesterOwnsCombatant(requester, combatant) {
    if (!requester || !combatant) return false;
    if (requester.isGM) return true;
    const actor = combatantActor(combatant);
    if (!actor) return false;
    const owner = Number(globalThis.CONST?.DOCUMENT_OWNERSHIP_LEVELS?.OWNER ?? 3);
    try { return Boolean(actor.testUserPermission?.(requester, owner)); }
    catch (_error) { return false; }
  }

  async function applyActionEconomyCommand(message = {}) {
    if (!game.user?.isActiveGM || message?.type !== ACTION_ECONOMY_SOCKET_TYPE) return false;
    const kind = String(message.kind ?? "");
    if (!["action", "bonus", "reaction"].includes(kind)) return false;
    const combat = exactCarouselCombat(message.combatId);
    if (!combat?.started) return false;
    const combatant = combatantById(combat, message.combatantId);
    if (!combatant) return false;
    const requester = game.users?.get?.(message.requesterId) ?? null;
    if (!requesterOwnsCombatant(requester, combatant)) return false;
    const actorId = String(combatantActor(combatant)?.id ?? combatant?.actorId ?? "");
    if (!actorId || String(message.actorId ?? "") !== actorId) return false;
    if (message.actorUuid && message.actorUuid !== combatantActor(combatant)?.uuid) return false;

    return queueActionEconomyMutation(combatant, async () => {
      if (!game.user?.isActiveGM || !carouselCombatIsLive(combat) || !combat.started
        || combatantById(combat, combatant.id) !== combatant
        || game.users?.get?.(message.requesterId) !== requester
        || requester?.active === false || !requesterOwnsCombatant(requester, combatant)) return false;
      const currentKey = combatTurnKey(combat);
      const isCurrent = String(combat?.combatant?.id ?? "") === String(combatant.id ?? "");
      // A delayed pre-turn reaction/action message must never re-spend a resource
      // after this combatant's new turn has already begun and reset it. Check
      // inside the serialized mutation as well as at socket receipt time so a
      // concurrent turn transition cannot reorder the write behind the reset.
      if (isCurrent && message.observedTurnKey && String(message.observedTurnKey) !== String(currentKey)) return false;
      const base = actionEconomyState(combatant, combat);
      if (message.observedResetKey != null && message.observedResetKey !== base.resetKey) return false;
      const receipt = message.receipt;
      if (!economyReceiptValid(receipt)) {
        // Old clients had binary semantics only; unidentified events must
        // never increment a multi-use counter repeatedly.
        if (base.counts[kind].max > 1 || receipt != null) return false;
        if (base[kind]) return true;
        return writeActionEconomyState(combatant, changeActionEconomy(base, kind, "spend"));
      }
      if (!message.observedTurnKey || message.observedResetKey !== base.resetKey) return false;
      if (base.receipts.includes(receipt)) return true;
      const next = changeActionEconomy(base, kind, "spend");
      // Record even a use at zero remaining so replay after manual restore
      // cannot spend the restored unit. Reset clears only this turn's receipts.
      next.receipts.push(receipt);
      return writeActionEconomyState(combatant, next);
    });
  }

  function sendActionEconomyCommand(combat, combatant, kind, receipt = null) {
    if (!combat?.started || !combatant || !["action", "bonus", "reaction"].includes(kind)) return false;
    const actor = combatantActor(combatant);
    if (!actor) return false;
    const message = {
      type: ACTION_ECONOMY_SOCKET_TYPE,
      requesterId: game.user?.id,
      combatId: combat.id,
      combatantId: combatant.id,
      actorId: actor.id,
      actorUuid: actor.uuid ?? null,
      kind,
      receipt,
      observedResetKey: actionEconomyState(combatant, combat).resetKey,
      observedTurnKey: combatTurnKey(combat)
    };
    if (game.user?.isActiveGM) void applyActionEconomyCommand(message).catch(error =>
      console.error(`${moduleId} | Combat Carousel action-economy command failed`, error));
    else {
      try { game.socket?.emit?.(`module.${moduleId}`, message); }
      catch (error) { console.error(`${moduleId} | Combat Carousel action-economy socket emit failed`, error); }
    }
    return true;
  }

  async function editActionEconomy(combat, combatant, key, kind, operation, value) {
    // Experimental manual controls are local to the active GM. Do not extend
    // the existing unauthenticated automatic-spend socket protocol.
    if (!game.user?.isActiveGM || !combat?.started || !key || !combatant) return false;
    return queueActionEconomyMutation(combatant, async () => {
      if (!game.user?.isActiveGM || !carouselCombatIsLive(combat) || currentCombatForCanvas() !== combat
        || combatTurnKey(combat) !== key || combatantById(combat, combatant.id) !== combatant) return false;
      const base = actionEconomyState(combatant, combat);
      const next = changeActionEconomy(base, kind, operation, value);
      if (!next) return false;
      const before = base.counts[kind], after = next.counts[kind];
      if (before.max === after.max && before.used === after.used) return false;
      return writeActionEconomyState(combatant, next);
    });
  }

  function onActivityUsed(activity, usageConfig, results) {
    const kind = actionEconomyKindForActivity(activity);
    if (!kind) return false;
    const combat = currentCombatForCanvas();
    if (!combat?.started) return false;
    const combatant = combatantForActivity(activity, combat);
    if (!combatant) return false;
    if (!game.user?.isGM && !requesterOwnsCombatant(game.user, combatant)) return false;
    const identities = economyUseObjects(usageConfig, results);
    if (identities.some(value => observedEconomyUses.has(value))) return false;
    // Do not infer identity from a shared Activity, item, workflow UUID,
    // target list or time window. A native use has distinct final results.
    const receipt = identities.length ? foundry.utils.randomID() : null;
    if (receipt === null && actionEconomyState(combatant, combat).counts[kind].max > 1) return false;
    const sent = sendActionEconomyCommand(combat, combatant, kind, receipt);
    if (sent) for (const identity of identities) observedEconomyUses.add(identity);
    return sent;
  }

  function onUpdateCombat(combat, changes = {}) {
    // An explicit Core activation can select a different encounter. Scene
    // browsing alone cannot overwrite the retained running combat.
    if (changes.active === true && combat?.active === true) carouselCombatId = String(combat.id ?? "");
    const turnChanged = ["round", "turn", "active", "scene", "started"]
      .some(key => Object.prototype.hasOwnProperty.call(changes ?? {}, key));
    if (!turnChanged || !game.user?.isActiveGM || !combat?.started || !combat?.combatant) return false;
    const activeCombat = currentCombatForCanvas();
    if (!activeCombat || String(activeCombat.id ?? "") !== String(combat.id ?? "")) return false;
    void resetCurrentActionEconomy(combat).catch(error => console.error(`${moduleId} | Combat Carousel action-economy reset failed`, error));
    return true;
  }

  function timerRemainingMs(state, now = timerNow()) {
    if (!state) return 0;
    const remaining = Math.max(0, Number(state.remainingMs) || 0);
    if (state.status !== "running" || state.startedAt == null || !Number.isFinite(Number(state.startedAt))) return remaining;
    return Math.max(0, remaining - Math.max(0, now - Number(state.startedAt)));
  }

  function timerDisplaySeconds(state, fallbackSeconds = 0) {
    if (!state) return Math.max(0, Math.ceil(Number(fallbackSeconds) || 0));
    return Math.max(0, Math.ceil(timerRemainingMs(state) / 1000));
  }

  function combatantMatchesAssignedCharacter(combatant, user = game.user) {
    return sameCarouselActor(user?.character, combatantActor(combatant));
  }

  function userMayReceiveTurnNotification(combatant, settings, user = game.user) {
    if (!combatant || !user) return false;
    if (!user.isGM && (combatant.visible === false || combatant.hidden === true)) return false;
    if (combatantMatchesAssignedCharacter(combatant, user)) return true;
    if (user.isGM) return false;
    const actor = combatantActor(combatant);
    if (!actor) return false;
    const required = ownershipLevelValue(settings?.turnNotificationPermissionLevel ?? DEFAULTS.turnNotificationPermissionLevel);
    try { return Boolean(actor.testUserPermission?.(user, required)); }
    catch (_error) { return false; }
  }

  function turnTimerEnabled(settings) {
    return Boolean(settings?.turnTimerEnabled) && Number(settings?.turnTimerSeconds) > 0;
  }

  function activePlayerOwnerForCombatant(combatant) {
    const actor = combatantActor(combatant);
    const owner = Number(globalThis.CONST?.DOCUMENT_OWNERSHIP_LEVELS?.OWNER ?? 3);
    const users = collectionContents(game.users).filter(user => {
      if (!user?.active || user.isGM || !actor) return false;
      try { return Boolean(actor.testUserPermission?.(user, owner)); }
      catch (_error) { return false; }
    });
    users.sort((a, b) => {
      const aCharacter = sameCarouselActor(a.character, actor) ? 0 : 1;
      const bCharacter = sameCarouselActor(b.character, actor) ? 0 : 1;
      if (aCharacter !== bCharacter) return aCharacter - bCharacter;
      const byName = String(a.name ?? "").localeCompare(String(b.name ?? ""), game.i18n?.lang);
      return byName || String(a.id ?? "").localeCompare(String(b.id ?? ""));
    });
    return users[0] ?? null;
  }

  function activeOwnerUserIdForCombatant(combatant) {
    return activePlayerOwnerForCombatant(combatant)?.id ?? game.users?.activeGM?.id ?? null;
  }

  function nextTimerCombatant(combat, settings) {
    const turns = combatTurnOrder(combat);
    if (!turns.length || !combat?.combatant) return null;
    const currentIndex = turns.findIndex(entry => String(entry?.id ?? "") === String(combat.combatant?.id ?? ""));
    for (let offset = 1; offset <= turns.length; offset++) {
      const combatant = turns[(Math.max(-1, currentIndex) + offset + turns.length) % turns.length];
      if (!combatant) continue;
      if (settings?.skipDefeated && combatantDefeatedByHp(combatant)) continue;
      return combatant;
    }
    return null;
  }

  function buildTurnTimerState(combat, settings) {
    const key = combatTurnKey(combat);
    if (!key || !turnTimerEnabled(settings)) return null;
    const nextCombatant = nextTimerCombatant(combat, settings);
    const durationMs = Math.max(0, settings.turnTimerSeconds * 1000);
    const now = timerNow();
    const activePlayerOwner = activePlayerOwnerForCombatant(combat.combatant);
    const autoStart = !activePlayerOwner && !game.paused;
    return {
      key,
      combatId: String(combat.id ?? ""),
      combatantId: String(combat.combatant?.id ?? ""),
      round: Number(combat.round ?? 0),
      turn: Number(combat.turn ?? -1),
      durationMs,
      remainingMs: durationMs,
      startedAt: autoStart ? now : null,
      status: autoStart ? "running" : "waiting",
      ownerId: activePlayerOwner?.id ?? game.users?.activeGM?.id ?? null,
      nextOwnerId: activeOwnerUserIdForCombatant(nextCombatant),
      autoStarted: autoStart,
      pausedByGame: false,
      interactionHolds: {},
      resumeAfterInteraction: false,
      updatedAt: now
    };
  }

  async function writeTurnTimerState(combat, state) {
    if (!carouselCombatIsLive(combat) || !game.user?.isActiveGM) return false;
    if (state && state.key !== combatTurnKey(combat)) return false;
    if (!state) {
      try { await combat.unsetFlag?.(moduleId, TURN_TIMER_FLAG); }
      catch (_error) { await combat.update({ [`flags.${moduleId}.-=${TURN_TIMER_FLAG}`]: null }); }
      return true;
    }
    await combat.update({ [`flags.${moduleId}.${TURN_TIMER_FLAG}`]: state }, { dioCombatHudTurnTimer: true });
    return true;
  }

  function reconcileTimerLifecycle(state, now = timerNow()) {
    // Drop abandoned local targeting/area holds only on known disconnect.
    // GM-request holds belong to the validated inbox workflow, which may
    // still execute while the requester is offline. Do not infer completion.
    const holds = Object.fromEntries(Object.entries(state.interactionHolds ?? {}).filter(([id, ownerId]) => {
      if (id.startsWith(`${ownerId}:gm-request:`)) return true;
      const user = game.users?.get?.(ownerId);
      return Boolean(user && user.active !== false);
    }));
    const removed = Object.keys(holds).length !== interactionHoldIds(state).length;
    let next = removed ? { ...state, interactionHolds: holds, updatedAt: now } : state;
    if (game.paused && next.status === "running") {
      next = { ...next, remainingMs: timerRemainingMs(next, now), startedAt: null, status: "paused", pausedByGame: true, updatedAt: now };
    } else if (!game.paused && next.status === "paused" && next.pausedByGame) {
      const held = Object.keys(holds).length > 0;
      next = { ...next, startedAt: held ? null : now, status: held ? "paused" : "running", pausedByGame: false, resumeAfterInteraction: held, updatedAt: now };
    } else if (removed && !Object.keys(holds).length && next.resumeAfterInteraction) {
      next = { ...next, resumeAfterInteraction: false, updatedAt: now };
      if (next.status === "paused") {
        if (game.paused) next.pausedByGame = true;
        else Object.assign(next, { startedAt: now, status: "running", pausedByGame: false });
      }
    }
    return next;
  }

  function ensureTurnTimerState(combat, settings) {
    if (!game.user?.isActiveGM || !combat?.started || !settings.enabled) return;
    if (timerEnsurePending.has(combat.id)) return;
    timerEnsurePending.add(combat.id);
    // Refresh from authoritative state inside the same queue as holds.
    void queueTimerMutation(async () => {
      if (!game.user?.isActiveGM || !carouselCombatIsLive(combat) || !combat.started
        || currentCombatForCanvas() !== combat) return;
      const latest = carouselSettings();
      const state = turnTimerState(combat);
      if (!latest.enabled || !turnTimerEnabled(latest)) {
        if (state) await writeTurnTimerState(combat, null);
        return;
      }
      if (latest.skipDefeated && combatantDefeatedByHp(combat.combatant)) return;
      const key = combatTurnKey(combat);
      if (!key) return;
      if (state?.key !== key) {
        await writeTurnTimerState(combat, buildTurnTimerState(combat, latest));
        return;
      }
      const reconciled = reconcileTimerLifecycle(state);
      if (reconciled !== state) {
        await writeTurnTimerState(combat, reconciled);
        return;
      }
      if (state.status !== "waiting") return;
      const durationMs = latest.turnTimerSeconds * 1000;
      const activePlayerOwner = activePlayerOwnerForCombatant(combat.combatant);
      const ownerId = activePlayerOwner?.id ?? game.users?.activeGM?.id ?? null;
      const nextOwnerId = activeOwnerUserIdForCombatant(nextTimerCombatant(combat, latest));
      const shouldAutoStart = !activePlayerOwner && !game.paused && !interactionHoldIds(state).length;
      if (Number(state.durationMs) === durationMs && Number(state.remainingMs) === durationMs
        && String(state.ownerId ?? "") === String(ownerId ?? "")
        && String(state.nextOwnerId ?? "") === String(nextOwnerId ?? "") && !shouldAutoStart) return;
      await writeTurnTimerState(combat, {
        ...state, durationMs, remainingMs: durationMs, ownerId, nextOwnerId,
        startedAt: shouldAutoStart ? timerNow() : null,
        status: shouldAutoStart ? "running" : "waiting",
        autoStarted: shouldAutoStart, pausedByGame: false, updatedAt: timerNow()
      });
    }).catch(() => {}).finally(() => timerEnsurePending.delete(combat.id));
  }

  function requesterMayStartTimer(requester, state) {
    if (!requester || !state) return false;
    if (requester.isGM) return true;
    return String(requester.id ?? "") === String(state.ownerId ?? "");
  }

  function interactionHoldIds(state) {
    return Object.keys(state?.interactionHolds ?? {});
  }

  function beginInteractionHold(phase, activity, sessionId) {
    if (!["targets", "area"].includes(phase) || !sessionId || !turnTimerEnabled(carouselSettings())) return null;
    const combat = currentCombatForCanvas();
    const state = turnTimerState(combat);
    const actor = activityActor(activity);
    if (!combat?.started || !state || state.key !== combatTurnKey(combat)
      || !actor?.id || combatantForActivity(activity, combat) !== combat.combatant
      || !userMayEndCurrentTurn(combat)) return null;
    const handle = { combatId: combat.id, key: state.key, sessionId: String(sessionId), phase };
    sendTimerCommand("interaction-begin", combat, state, { sessionId: handle.sessionId, phase, actorId: actor.id, actorUuid: actor.uuid ?? null });
    return handle;
  }

  function endInteractionHold(handle) {
    if (!handle) return false;
    const combat = exactCarouselCombat(handle.combatId);
    // Keep the original turn key: closing an old dialog cannot affect a new turn.
    if (!combat) return false;
    sendTimerCommand("interaction-end", combat, { key: handle.key }, {
      sessionId: handle.sessionId, phase: handle.phase
    });
    return true;
  }

  // Only the validated local GM inbox may call these methods.
  // Never route request holds through the unauthenticated module socket.
  function beginRequestHold({request, sender, actor} = {}) {
    if (!game.user?.isActiveGM || !turnTimerEnabled(carouselSettings()) ||
        !actor?.uuid || actor.uuid !== request?.actorUuid ||
        game.users?.get?.(sender?.id) !== sender || !sender?.active ||
        !request.id || typeof request.id !== "string" || request.id.length > 160) return null;
    const matches = collectionContents(game.combats).filter(combat =>
      combat?.started && combatantActor(combat.combatant)?.uuid === actor.uuid &&
      userMayEndCurrentTurn(combat, sender));
    if (matches.length !== 1) return null;
    const combat = matches[0], state = turnTimerState(combat);
    if (!state || state.key !== combatTurnKey(combat)) return null;
    const handle = Object.freeze({combatId: combat.id, key: state.key, requesterId: sender.id,
      sessionId: request.id, phase: "gm-request", actorUuid: actor.uuid});
    void queueTimerMutation(() => applyTimerCommand({
      ...handle, type: TURN_TIMER_SOCKET_TYPE, action: "interaction-begin"
    }, true)).catch(() => {}); // queue reports the error
    return handle;
  }

  function endRequestHold(handle) {
    if (!handle || handle.phase !== "gm-request" || !game.user?.isActiveGM) return false;
    void queueTimerMutation(() => applyTimerCommand({
      ...handle, type: TURN_TIMER_SOCKET_TYPE, action: "interaction-end"
    }, true)).catch(() => {});
    return true;
  }

  function userMayEndCurrentTurn(combat, user = game.user) {
    if (!combat?.started || !combat?.combatant || !user) return false;
    if (user.isGM) return true;
    const actor = combatantActor(combat.combatant);
    if (!actor) return false;
    const owner = Number(globalThis.CONST?.DOCUMENT_OWNERSHIP_LEVELS?.OWNER ?? 3);
    try { return Boolean(actor.testUserPermission?.(user, owner)); }
    catch (_error) { return user === game.user ? Boolean(actor.isOwner) : false; }
  }

  async function applyTimerCommand(message = {}, localRequestHold = false) {
    if (!game.user?.isActiveGM || message?.type !== TURN_TIMER_SOCKET_TYPE) return false;
    const settings = carouselSettings();
    if (settings.enabled === false || !turnTimerEnabled(settings)) return false;
    const requestPhase = message.phase === "gm-request";
    if (requestPhase !== localRequestHold) return false;
    const combat = exactCarouselCombat(message.combatId);
    if (!combat?.started || (requestPhase && !message.key)) return false;
    const state = turnTimerState(combat);
    if (!state || state.key !== combatTurnKey(combat) || message.key !== state.key) return false;
    const requester = game.users?.get?.(message.requesterId) ?? null;
    const action = String(message.action ?? "");
    const now = timerNow();
    let next = { ...state, updatedAt: now };

    if (action === "interaction-begin" || action === "interaction-end") {
      // A matching release is safe after ownership changes. Starting a new
      // hold still requires an active authorized requester.
      if (action === "interaction-begin" &&
          (!requester || requester.active === false || !userMayEndCurrentTurn(combat, requester))) return false;
      const phase = String(message.phase ?? "");
      const sessionId = String(message.sessionId ?? "");
      if (!(requestPhase || ["targets", "area"].includes(phase)) || !sessionId ||
          sessionId.length > (requestPhase ? 160 : 100)) return false;
      const requesterId = message.requesterId;
      if (typeof requesterId !== "string" || !requesterId) return false;
      const holds = { ...(state.interactionHolds ?? {}) };
      const id = `${requesterId}:${phase}:${sessionId}`;
      if (action === "interaction-begin") {
        const actorId = String(combatantActor(combat.combatant)?.id ?? "");
        if (requestPhase ? (!requester.active || !message.actorUuid ||
            combatantActor(combat.combatant)?.uuid !== message.actorUuid) :
            (!actorId || String(message.actorId ?? "") !== actorId ||
              (message.actorUuid && message.actorUuid !== combatantActor(combat.combatant)?.uuid))) return false;
        if (holds[id]) return true;
        holds[id] = requesterId;
        if (state.status === "running") {
          next.remainingMs = timerRemainingMs(state, now);
          next.startedAt = null;
          next.status = "paused";
          next.resumeAfterInteraction = true;
        } else if (state.pausedByGame) next.resumeAfterInteraction = true;
      } else {
        if (holds[id] !== requesterId) return false;
        delete holds[id];
        if (!Object.keys(holds).length && state.resumeAfterInteraction) {
          if (game.paused) next.pausedByGame = true;
          else if (state.status === "paused") {
            next.status = "running";
            next.startedAt = now;
            next.pausedByGame = false;
          }
          next.resumeAfterInteraction = false;
        }
      }
      next.interactionHolds = holds;
      await writeTurnTimerState(combat, next);
      return true;
    }

    if (action === "start") {
      if (!requesterMayStartTimer(requester, state) || !userMayEndCurrentTurn(combat, requester)) return false;
      if (state.status === "running") return true;
      if (state.status !== "waiting") return false;
      next.autoStarted = false;
      next.pausedByGame = Boolean(game.paused);
      next.status = game.paused || interactionHoldIds(state).length ? "paused" : "running";
      next.startedAt = next.status === "paused" ? null : now;
      next.resumeAfterInteraction = Boolean(interactionHoldIds(state).length);
    } else if (action === "toggle") {
      if (!requester?.isGM) return false;
      if (state.status === "running") {
        next.remainingMs = timerRemainingMs(state, now);
        next.startedAt = null;
        next.status = "paused";
        next.pausedByGame = false;
        next.resumeAfterInteraction = false;
      } else {
        // An explicit GM click can recover a hold left behind by a client
        // disconnect. Closing the old dialog later cannot pause this turn again.
        next.interactionHolds = {};
        next.startedAt = game.paused ? null : now;
        next.status = next.startedAt === null ? "paused" : "running";
        next.pausedByGame = Boolean(game.paused);
        next.resumeAfterInteraction = false;
      }
    } else if (action === "begin-edit") {
      if (!requester?.isGM) return false;
      next.remainingMs = timerRemainingMs(state, now);
      next.startedAt = null;
      next.status = "paused";
      next.pausedByGame = false;
      next.resumeAfterInteraction = false;
    } else if (action === "set-resume") {
      if (!requester?.isGM) return false;
      if (typeof message.seconds !== "number" || !Number.isFinite(message.seconds)) return false;
      const seconds = Math.max(0, Math.min(3600, message.seconds));
      next.remainingMs = seconds * 1000;
      next.startedAt = game.paused || interactionHoldIds(state).length ? null : now;
      next.status = next.startedAt === null ? "paused" : "running";
      next.pausedByGame = Boolean(game.paused);
      next.resumeAfterInteraction = Boolean(interactionHoldIds(state).length);
    } else return false;

    await writeTurnTimerState(combat, next);
    return true;
  }

  async function applyEndTurnCommand(message = {}) {
    if (!game.user?.isActiveGM || message?.type !== END_TURN_SOCKET_TYPE) return false;
    const combat = exactCarouselCombat(message.combatId);
    if (!combat?.started || !combat?.combatant) return false;
    const key = combatTurnKey(combat);
    if (!key || message.key !== key) return false;
    const requester = game.users?.get?.(message.requesterId) ?? null;
    if (!userMayEndCurrentTurn(combat, requester)) return false;
    if (timerAdvancePending) return false;

    timerAdvancePending = true;
    try {
      await stepCombatTurn(combat, 1, carouselSettings());
      return true;
    } finally {
      timerAdvancePending = false;
    }
  }

  function sendEndTurnCommand(combat) {
    if (!combat?.started || !combat?.combatant || !userMayEndCurrentTurn(combat)) return false;
    const message = {
      type: END_TURN_SOCKET_TYPE,
      requesterId: game.user?.id,
      combatId: combat.id,
      key: combatTurnKey(combat)
    };
    if (game.user?.isActiveGM) void queueTimerMutation(() => applyEndTurnCommand(message)).catch(() => {});
    else {
      try { game.socket?.emit?.(`module.${moduleId}`, message); }
      catch (error) { console.error(`${moduleId} | Combat Carousel end-turn socket emit failed`, error); }
    }
    return true;
  }

  async function applyTurnTimerGamePause(paused) {
    if (!game.user?.isActiveGM) return false;
    const settings = carouselSettings();
    if (!turnTimerEnabled(settings)) return false;
    const combat = currentCombatForCanvas();
    if (!combat?.started) return false;
    const state = turnTimerState(combat);
    if (!state || state.key !== combatTurnKey(combat)) return false;
    const now = timerNow();

    if (paused) {
      if (state.status !== "running") return false;
      await writeTurnTimerState(combat, {
        ...state,
        remainingMs: timerRemainingMs(state, now),
        startedAt: null,
        status: "paused",
        pausedByGame: true,
        updatedAt: now
      });
      return true;
    }

    if (state.status === "paused" && state.pausedByGame) {
      await writeTurnTimerState(combat, {
        ...state,
        startedAt: interactionHoldIds(state).length ? null : now,
        status: interactionHoldIds(state).length ? "paused" : "running",
        pausedByGame: false,
        resumeAfterInteraction: Boolean(interactionHoldIds(state).length),
        updatedAt: now
      });
      return true;
    }

    if (state.status === "waiting") ensureTurnTimerState(combat, settings);
    return false;
  }

  function syncTurnTimerGamePause(paused) {
    return queueTimerMutation(() => applyTurnTimerGamePause(paused));
  }

  function sendTimerCommand(action, combat, state, extra = {}) {
    if (!combat || !state) return;
    const message = {
      type: TURN_TIMER_SOCKET_TYPE,
      action,
      requesterId: game.user?.id,
      combatId: combat.id,
      key: state.key,
      ...extra
    };
    if (game.user?.isActiveGM) void queueTimerCommand(message).catch(() => {});
    else {
      try { game.socket?.emit?.(`module.${moduleId}`, message); }
      catch (error) { console.error(`${moduleId} | Combat Carousel timer socket emit failed`, error); }
    }
  }

  function queueTimerMutation(task) {
    const pending = timerCommandQueue.then(task);
    timerCommandQueue = pending.catch(error => {
      console.error(`${moduleId} | Combat Carousel timer command failed`, error);
    });
    return pending;
  }


  function queueTimerCommand(message) {
    return queueTimerMutation(() => applyTimerCommand(message));
  }

  function handleTimerSocket(message) {
    if (message?.type === TURN_TIMER_SOCKET_TYPE) {
      void queueTimerCommand(message).catch(() => {});
      return;
    }
    if (message?.type === END_TURN_SOCKET_TYPE) {
      void queueTimerMutation(() => applyEndTurnCommand(message)).catch(() => {});
      return;
    }
    if (message?.type === ACTION_ECONOMY_SOCKET_TYPE) {
      void applyActionEconomyCommand(message).catch(error => console.error(`${moduleId} | Combat Carousel action-economy command failed`, error));
    }
  }

  function registerTimerSocket() {
    if (timerSocketRegistered || !game.socket?.on) return;
    game.socket.on(`module.${moduleId}`, handleTimerSocket);
    timerSocketRegistered = true;
  }

  function removeTurnNotice(id) {
    document.getElementById(id)?.remove?.();
  }

  function noticeTextMarkup(text) {
    return escapeHTML(String(text ?? "")).replaceAll("\n", "<br>");
  }

  function showCurrentTurnNotice(combat, state, settings, qualifies) {
    const key = combatTurnKey(combat);
    const timerActive = turnTimerEnabled(settings);
    const timerAllowsNotice = !timerActive
      || state?.status === "waiting"
      || Boolean(state?.autoStarted);
    const shouldShow = Boolean(key)
      && timerAllowsNotice
      && key !== lastCurrentNoticeKey
      && qualifies;
    if (!shouldShow) {
      if (!qualifies || !timerAllowsNotice) removeTurnNotice(CURRENT_TURN_NOTICE_ID);
      return;
    }
    const canStartTimer = timerActive
      && state?.key === key
      && state.status === "waiting"
      && requesterMayStartTimer(game.user, state)
      && userMayEndCurrentTurn(combat, game.user);
    const actionMode = canStartTimer ? "start" : "close";
    const existing = document.getElementById(CURRENT_TURN_NOTICE_ID);
    if (existing?.dataset?.turnKey === key && existing.dataset?.actionMode === actionMode) return;
    removeTurnNotice(CURRENT_TURN_NOTICE_ID);
    const root = document.createElement("div");
    root.id = CURRENT_TURN_NOTICE_ID;
    root.className = "dio-combat-carousel-turn-notice is-visible";
    root.dataset.turnKey = key;
    root.dataset.actionMode = actionMode;
    const actionLabel = localize(canStartTimer ? "DIOHUD.CombatCarousel.StartTurnTimer" : "DIOHUD.Close");
    const text = settings.turnStartText.trim() || localize("DIOHUD.CombatCarousel.TurnStartDefault");
    root.innerHTML = `<section class="dio-combat-carousel-turn-notice-panel" style="--dio-turn-notice-align:${escapeHTML(settings.turnNotificationAlignment)}" role="dialog" aria-modal="false">
      <div class="dio-combat-carousel-turn-notice-text">${noticeTextMarkup(text)}</div>
      <button type="button" class="dio-combat-carousel-turn-notice-confirm" title="${escapeHTML(actionLabel)}" aria-label="${escapeHTML(actionLabel)}"><i class="fa-solid fa-check" aria-hidden="true"></i></button>
    </section>`;
    document.body.append(root);
    root.querySelector("button")?.addEventListener("click", event => {
      event.preventDefault();
      event.stopPropagation();
      if (document.getElementById(CURRENT_TURN_NOTICE_ID) !== root) return;
      const latest = carouselSettings();
      const current = turnTimerState(combat);
      if (!latest.enabled || currentCombatForCanvas() !== combat || combatTurnKey(combat) !== key
        || !userMayReceiveTurnNotification(combat.combatant, latest)) {
        removeTurnNotice(CURRENT_TURN_NOTICE_ID);
        return;
      }
      lastCurrentNoticeKey = key;
      removeTurnNotice(CURRENT_TURN_NOTICE_ID);
      if (canStartTimer && current?.key === key && current.status === "waiting"
        && requesterMayStartTimer(game.user, current) && userMayEndCurrentTurn(combat, game.user)) {
        sendTimerCommand("start", combat, current);
      }
      syncTurnNotices(combat, latest);
    });
  }

  function showNextTurnNotice(combat, state, settings, nextCombatant, currentQualifies, nextQualifies) {
    const noticeKey = `${combatTurnKey(combat)}:${nextCombatant?.id ?? ""}`;
    const timerActive = turnTimerEnabled(settings);
    const timingReady = timerActive ? state?.status === "running" : true;
    const currentNoticeReady = !currentQualifies
      || lastCurrentNoticeKey === combatTurnKey(combat)
      || (timerActive && state?.status === "running" && !state?.autoStarted);
    const shouldShow = Boolean(nextCombatant)
      && nextQualifies
      && currentNoticeReady
      && timingReady
      && noticeKey !== lastNextNoticeKey;
    if (!shouldShow) return;
    lastNextNoticeKey = noticeKey;
    removeTurnNotice(NEXT_TURN_NOTICE_ID);
    if (nextNoticeTimer) clearTimeout(nextNoticeTimer);
    const root = document.createElement("div");
    root.id = NEXT_TURN_NOTICE_ID;
    root.className = "dio-combat-carousel-turn-notice is-visible is-next";
    root.dataset.turnKey = combatTurnKey(combat);
    root.dataset.noticeKey = noticeKey;
    const text = settings.nextTurnText.trim() || localize("DIOHUD.CombatCarousel.NextTurnDefault");
    root.innerHTML = `<section class="dio-combat-carousel-turn-notice-panel" style="--dio-turn-notice-align:${escapeHTML(settings.turnNotificationAlignment)}" role="status">
      <div class="dio-combat-carousel-turn-notice-text">${noticeTextMarkup(text)}</div>
    </section>`;
    document.body.append(root);
    nextNoticeTimer = setTimeout(() => {
      if (document.getElementById(NEXT_TURN_NOTICE_ID) !== root) return;
      removeTurnNotice(NEXT_TURN_NOTICE_ID);
      nextNoticeTimer = null;
    }, 4000);
  }

  function syncTurnNotices(combat, settings, state = turnTimerState(combat)) {
    if (!combat?.started || !settings.enabled) {
      removeTurnNotice(CURRENT_TURN_NOTICE_ID);
      removeTurnNotice(NEXT_TURN_NOTICE_ID);
      if (nextNoticeTimer) clearTimeout(nextNoticeTimer);
      nextNoticeTimer = null;
      return;
    }
    const key = combatTurnKey(combat);
    const currentQualifies = userMayReceiveTurnNotification(combat.combatant, settings);
    const staleCurrent = document.getElementById(CURRENT_TURN_NOTICE_ID);
    if (staleCurrent && (staleCurrent.dataset?.turnKey !== key || !currentQualifies)) {
      removeTurnNotice(CURRENT_TURN_NOTICE_ID);
    }
    const staleNext = document.getElementById(NEXT_TURN_NOTICE_ID);
    const nextCombatant = nextTimerCombatant(combat, settings);
    const nextQualifies = userMayReceiveTurnNotification(nextCombatant, settings);
    if (staleNext && (staleNext.dataset?.noticeKey !== `${key}:${nextCombatant?.id ?? ""}`
      || !nextQualifies)) {
      removeTurnNotice(NEXT_TURN_NOTICE_ID);
      if (nextNoticeTimer) clearTimeout(nextNoticeTimer);
      nextNoticeTimer = null;
    }
    const validState = state?.key === key ? state : null;
    if (currentQualifies && lastCurrentNoticeKey !== key) {
      removeTurnNotice(NEXT_TURN_NOTICE_ID);
      if (nextNoticeTimer) clearTimeout(nextNoticeTimer);
      nextNoticeTimer = null;
    }
    showCurrentTurnNotice(combat, validState, settings, currentQualifies);
    if (turnTimerEnabled(settings) && validState?.status !== "waiting" && !validState?.autoStarted) {
      removeTurnNotice(CURRENT_TURN_NOTICE_ID);
    }
    showNextTurnNotice(combat, validState, settings, nextCombatant, currentQualifies, nextQualifies);
  }

  function patchTimerDom(combat, settings, state = turnTimerState(combat)) {
    const root = document.getElementById(ROOT_ID);
    if (!root || !combat?.started || root.dataset.combatId !== combat.id
      || root.dataset.turnKey !== combatTurnKey(combat)) return;
    const timer = root.querySelector(".dio-combat-carousel-card.is-current:not(.is-future) .dio-combat-carousel-turn-timer");
    if (!timer) return;
    const validState = state?.key === combatTurnKey(combat) ? state : null;
    const seconds = timerDisplaySeconds(validState, settings.turnTimerSeconds);
    const value = timer.querySelector(".dio-combat-carousel-turn-timer-value");
    if (value && value.textContent !== String(seconds)) value.textContent = String(seconds);
    const paused = validState?.status === "paused";
    const waiting = !validState || validState.status === "waiting";
    if (timer.classList.contains("is-paused") !== paused) timer.classList.toggle("is-paused", paused);
    if (timer.classList.contains("is-waiting") !== waiting) timer.classList.toggle("is-waiting", waiting);
  }

  function expireTurnTimer(combat, settings, state) {
    if (timerAdvancePending || game.paused || !game.user?.isActiveGM || !combat?.started || !state?.key) return;
    const key = state.key;
    if (timerExpiryPending.has(key)) return;
    timerExpiryPending.add(key);
    void queueTimerMutation(async () => {
      const latest = carouselSettings();
      if (timerAdvancePending || game.paused || !game.user?.isActiveGM || !carouselCombatIsLive(combat)
        || currentCombatForCanvas() !== combat || !latest.enabled || !turnTimerEnabled(latest)) return;
      const current = turnTimerState(combat);
      if (key !== combatTurnKey(combat) || current?.key !== key || current.status !== "running"
        || interactionHoldIds(current).length || timerRemainingMs(current) > 0) return;
      timerAdvancePending = true;
      try {
        await stepCombatTurn(combat, 1, latest);
      } finally {
        timerAdvancePending = false;
      }
    }).catch(() => {}).finally(() => timerExpiryPending.delete(key));
  }

  function timerTick() {
    const combat = currentCombatForCanvas();
    const settings = timerPresentationSettings();
    if (!combat?.started || !settings.enabled || !turnTimerEnabled(settings)) {
      stopTimerTicker();
      syncTurnNotices(combat, settings);
      return;
    }
    const state = turnTimerState(combat);
    patchTimerDom(combat, settings, state);
    syncTurnNotices(combat, settings, state);
    if (state?.key === combatTurnKey(combat) && state.status === "running" && timerRemainingMs(state) <= 0) {
      void expireTurnTimer(combat, settings, state);
    }
  }

  function ensureTimerTicker() {
    if (timerTicker) return;
    timerTicker = setInterval(timerTick, 100);
  }

  function stopTimerTicker() {
    if (timerTicker) clearInterval(timerTicker);
    timerTicker = null;
  }

  function turnTimerMarkup(combat, settings, current) {
    if (!current || !combat?.started || !turnTimerEnabled(settings)) return "";
    const state = turnTimerState(combat);
    const validState = state?.key === combatTurnKey(combat) ? state : null;
    const seconds = timerDisplaySeconds(validState, settings.turnTimerSeconds);
    const paused = validState?.status === "paused";
    const waiting = !validState || validState.status === "waiting";
    return `<span class="dio-combat-carousel-turn-timer${game.user?.isGM ? " is-gm" : ""}${paused ? " is-paused" : ""}${waiting ? " is-waiting" : ""}" data-turn-timer="true" role="timer" aria-label="${escapeHTML(localize("DIOHUD.CombatCarousel.TurnTimer"))}">
      <span class="dio-combat-carousel-turn-timer-value">${escapeHTML(seconds)}</span>
      <span class="dio-combat-carousel-turn-timer-pause" aria-hidden="true"><i></i><i></i></span>
    </span>`;
  }

  function endTurnButtonMarkup(combat, current) {
    if (!current || !userMayEndCurrentTurn(combat)) return "";
    const label = localize("DIOHUD.CombatCarousel.EndTurn");
    return `<button type="button" class="dio-combat-carousel-end-turn" data-carousel-action="end-current-turn" data-combatant-id="${escapeHTML(combat?.combatant?.id ?? "")}" title="${escapeHTML(label)}" aria-label="${escapeHTML(label)}"><i class="fa-solid fa-forward-step" aria-hidden="true"></i></button>`;
  }

  function closeTurnTimerEditor(root = document.getElementById(ROOT_ID)) {
    const editor = root?.querySelector?.(".dio-combat-carousel-turn-timer-editor");
    if (!editor) return;
    editor._dioOutsideHandler && document.removeEventListener("pointerdown", editor._dioOutsideHandler, true);
    editor.remove();
  }

  function openTurnTimerEditor(root, timer, combat, state) {
    if (!game.user?.isGM || !root || !timer || !combat || !state) return;
    closeTurnTimerEditor(root);
    sendTimerCommand("begin-edit", combat, state);
    const rootRect = root.getBoundingClientRect();
    const timerRect = timer.getBoundingClientRect();
    const input = document.createElement("input");
    input.type = "number";
    input.min = "0";
    input.max = "3600";
    input.step = "1";
    input.className = "dio-combat-carousel-turn-timer-editor";
    input.value = String(timerDisplaySeconds(state));
    input.style.left = `${timerRect.left - rootRect.left + (timerRect.width / 2)}px`;
    input.style.top = `${timerRect.top - rootRect.top + (timerRect.height / 2)}px`;
    root.append(input);
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      const currentState = turnTimerState(combat);
      const raw = input.value.trim();
      const seconds = raw && Number.isFinite(Number(raw))
        ? Math.max(0, Math.min(3600, Number(raw))) : timerDisplaySeconds(state);
      input._dioOutsideHandler && document.removeEventListener("pointerdown", input._dioOutsideHandler, true);
      input.remove();
      if (carouselCombatIsLive(combat) && currentState?.key === state.key
        && combatTurnKey(combat) === state.key && game.user?.isGM) {
        sendTimerCommand("set-resume", combat, state, { seconds });
      }
    };
    const outside = event => {
      if (event.target === input || input.contains?.(event.target)) return;
      event.preventDefault();
      event.stopPropagation();
      finish();
    };
    input._dioOutsideHandler = outside;
    setTimeout(() => {
      if (input.isConnected && !finished) document.addEventListener("pointerdown", outside, true);
    }, 0);
    input.addEventListener("keydown", event => {
      if (event.key === "Enter") { event.preventDefault(); finish(); }
      if (event.key === "Escape") { event.preventDefault(); finish(); }
    });
    input.focus();
    input.select();
  }

  function combatantNeedsDeathSave(combatant) {
    const actor = combatantActor(combatant);
    const death = actor?.system?.attributes?.death;
    const hp = actor?.system?.attributes?.hp?.value;
    if (!death || hp == null || !Number.isFinite(Number(hp)) || Number(hp) > 0) return false;
    if (typeof actor.rollDeathSave !== "function" || actor.statuses?.has?.("dead") || actor.statuses?.has?.("stable")) return false;
    return Number(death.success ?? 0) < 3 && Number(death.failure ?? 0) < 3;
  }

  function remindSkippedDeathSave(combat, combatant, round) {
    if (!game.user?.isActiveGM || !combatantNeedsDeathSave(combatant)) return false;
    const combatId = String(combat?.id ?? ""), combatantId = String(combatant?.id ?? "");
    if (!combatId || !combatantId) return false;
    let reminders = deathSaveReminders.get(combatId);
    if (!reminders) deathSaveReminders.set(combatId, reminders = new Map());
    const key = `${round}:${combatantId}`;
    if (reminders.has(key)) return false;
    reminders.set(key, round);
    for (const [oldKey, oldRound] of reminders) if (oldRound < round - 1) reminders.delete(oldKey);
    const name = combatant.name ?? combatantActor(combatant)?.name ?? "";
    ui.notifications?.warn(format("DIOHUD.CombatCarousel.SkippedDeathSave", { name, round }));
    return true;
  }

  function resetRoundHistory() {
    historyCombatId = "";
    roundHistory.clear();
  }

  function restoreUiZone() {
    for (const [element, previousVisibility] of obscuredUi) {
      if (!element?.style) continue;
      element.style.visibility = previousVisibility;
    }
    obscuredUi.clear();
  }

  function rectanglesIntersect(a, b) {
    return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  }

  function unionRects(rects) {
    const valid = rects.filter(rect => rect?.width > 0 && rect?.height > 0);
    if (!valid.length) return null;
    return {
      left: Math.min(...valid.map(rect => rect.left)),
      top: Math.min(...valid.map(rect => rect.top)),
      right: Math.max(...valid.map(rect => rect.right)),
      bottom: Math.max(...valid.map(rect => rect.bottom)),
      get width() { return this.right - this.left; },
      get height() { return this.bottom - this.top; }
    };
  }

  function carouselCollisionRect(root) {
    if (!root?.isConnected) return null;
    const visual = [
      root.querySelector(".dio-combat-carousel-panel"),
      ...root.querySelectorAll(".dio-combat-carousel-controls"),
      root.querySelector(".dio-combat-carousel-card.is-current .dio-combat-carousel-portrait-stage")
    ].filter(Boolean).map(element => element.getBoundingClientRect());
    return unionRects(visual) ?? root.getBoundingClientRect();
  }

  function uiCollisionTargets() {
    const selectors = [
      "#ui-top > *", "#ui-left > *", "#ui-right > *", "#ui-bottom > *",
      "#ui-left-column > *", "#ui-right-column > *",
      "#navigation", "#controls", "#players", "#hotbar", "#sidebar",
      "#token-action-hud", ".token-action-hud",
      "#combat-tracker-dock", ".combat-tracker-dock",
      "[data-interface-hud]"
    ];
    return [...new Set(document.querySelectorAll(selectors.join(",")))];
  }

  function applyUiZone(root, enabled) {
    restoreUiZone();
    if (!enabled || !root?.isConnected) return;
    const carouselRect = carouselCollisionRect(root);
    if (!carouselRect) return;
    for (const element of uiCollisionTargets()) {
      if (!element?.isConnected || element === root || element.contains(root) || root.contains(element)) continue;
      // Hiding a sidebar parent also hides chat and every tab, even when only
      // a single button intersects the carousel. Keep the entire sidebar and
      // its ancestors usable while limiting zone hiding to other controls.
      if (element.matches?.("#sidebar, #ui-right, #ui-right-column")
        || element.closest?.("#sidebar") || element.querySelector?.("#sidebar")) continue;
      if (element.closest?.(".window-app, dialog, .application") && !element.matches?.("#combat-tracker-dock, .combat-tracker-dock")) continue;
      const rect = element.getBoundingClientRect();
      if (!rect.width || !rect.height || !rectanglesIntersect(rect, carouselRect)) continue;
      obscuredUi.set(element, element.style.visibility);
      element.style.visibility = "hidden";
    }
  }

  function remove({ clearHistory = false, keepTimer = false } = {}) {
    closeTurnTimerEditor();
    document.getElementById(ROOT_ID)?.remove();
    removeTurnNotice(CURRENT_TURN_NOTICE_ID);
    removeTurnNotice(NEXT_TURN_NOTICE_ID);
    if (nextNoticeTimer) clearTimeout(nextNoticeTimer);
    nextNoticeTimer = null;
    if (!keepTimer) stopTimerTicker();
    lastRenderSignature = "";
    centerPending = true;
    restoreUiZone();
    if (clearHistory) {
      resetRoundHistory();
      lastTurnKey = "";
      lastCameraTurnKey = "";
      lastCurrentNoticeKey = "";
      lastNextNoticeKey = "";
    }
  }

  function onDeleteCombat(combat) {
    deathSaveReminders.delete(String(combat?.id ?? ""));
    if (String(combat?.id ?? "") === carouselCombatId) {
      carouselCombatId = "";
      remove({ clearHistory: true });
    }
    scheduleRender();
  }

  function scheduleRender({ resetScroll = false } = {}) {
    if (!ready) return;
    if (resetScroll) {
      scrollLeft = 0;
      centerPending = true;
    }
    if (renderQueued) return;
    renderQueued = true;
    requestAnimationFrame(() => {
      renderQueued = false;
      try { render(); }
      catch (error) {
        restoreUiZone();
        console.error("dio-combat-hud | Combat carousel render failed", error);
      }
    });
  }

  function combatantById(combat, combatantId) {
    if (!combatantId) return null;
    return combat?.combatants?.get?.(combatantId)
      ?? combatTurnOrder(combat).find(entry => String(entry?.id ?? "") === String(combatantId))
      ?? null;
  }

  function tokenCenter(token) {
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

  async function selectCombatantToken(combatantId, combat) {
    const combatant = combatantById(combat, combatantId);
    const token = combatantTokenObject(combatant, combat);
    if (!token || !canvas?.ready) return false;
    try {
      for (const other of canvas?.tokens?.controlled ?? []) {
        if (other === token) continue;
        other.release?.({ renderSidebar: false });
      }
      if (!token.controlled) {
        const controlled = token.control?.({ releaseOthers: false, pan: false, renderSidebar: true });
        if (controlled === false) return false;
      }
    } catch (_error) {
      return false;
    }
    if (token.controlled) onExplicitTokenSelection?.(token, true);
    return Boolean(token.controlled);
  }

  async function toggleCombatantTokenSelection(combatantId, combat) {
    const combatant = combatantById(combat, combatantId);
    const token = combatantTokenObject(combatant, combat);
    if (!token || !canvas?.ready) return false;
    try {
      if (token.controlled) token.release?.({ renderSidebar: true });
      else {
        const controlled = token.control?.({ releaseOthers: false, pan: false, renderSidebar: true });
        if (controlled === false) return false;
      }
    } catch (_error) {
      return false;
    }
    onExplicitTokenSelection?.(token, Boolean(token.controlled));
    return true;
  }

  async function panToCombatantToken(combatantId, combat) {
    const combatant = combatantById(combat, combatantId);
    const token = combatantTokenObject(combatant, combat);
    if (!token || !canvas?.ready || typeof canvas.animatePan !== "function") return false;
    const center = tokenCenter(token);
    await canvas.animatePan({ x: center.x, y: center.y, duration: 220 });
    return true;
  }

  function currentCombatantHiddenFromPlayer(combatant, combat) {
    if (!combatant || game.user?.isGM) return false;
    if (!combatantVisibleToUser(combatant)) return true;
    const token = combatantTokenObject(combatant, combat);
    if (!token) return true;
    try { return token.isVisible === false; }
    catch (_error) { return false; }
  }

  function followCurrentTurnCamera(combat, settings) {
    const combatant = combat?.combatant ?? null;
    if (!combatant || !combat?.started || !combatantTokenObject(combatant, combat)) return;
    const cameraTurnKey = `${combat.id}:${combat.round ?? 0}:${combat.turn ?? -1}:${combatant.id ?? ""}`;
    if (cameraTurnKey === lastCameraTurnKey) return;
    if (game.user?.isGM) {
      if (!settings.cameraFollowGM) return;
    } else {
      if (!settings.cameraFollowPlayers) return;
      if (settings.cameraAvoidHiddenPlayers && currentCombatantHiddenFromPlayer(combatant, combat)) return;
    }
    lastCameraTurnKey = cameraTurnKey;
    void panToCombatantToken(combatant.id, combat);
  }

  function syncSceneSelection(root = document.getElementById(ROOT_ID), combat = currentCombatForCanvas()) {
    if (!root || !combat) return;
    for (const card of root.querySelectorAll(".dio-combat-carousel-card[data-combatant-id]")) {
      const combatant = combatantById(combat, card.dataset.combatantId);
      card.classList.toggle("is-scene-selected", Boolean(combatantTokenObject(combatant, combat)?.controlled));
    }
  }

  function canViewIndicatorValues(combatant, settings) {
    if (!combatant) return false;
    if (game.user?.isGM) return true;
    if (!settings?.showIndicatorValues) return false;
    const actor = combatantActor(combatant);
    return actorUserPermissionLevel(actor) >= ownershipLevelValue(settings?.initiativePermissionLevel);
  }

  function initiativeValueMarkup(combatant, settings, { historical = false, initiativeOverride = null } = {}) {
    const visible = canViewIndicatorValues(combatant, settings);
    const raw = initiativeOverride !== null && initiativeOverride !== undefined ? initiativeOverride : combatant?.initiative;
    const hasValue = visible && raw !== null && raw !== undefined && Number.isFinite(Number(raw));
    if (!hasValue) return `<span class="dio-combat-carousel-initiative-value-slot" aria-hidden="true"></span>`;
    const value = Number(raw);
    if (game.user?.isGM && !historical) {
      return `<button type="button" class="dio-combat-carousel-initiative-value-slot dio-combat-carousel-editable" data-carousel-edit="initiative" data-combatant-id="${escapeHTML(combatant.id)}" title="${escapeHTML(localize("DIOHUD.CombatCarousel.EditInitiative"))}">${escapeHTML(value)}</button>`;
    }
    return `<span class="dio-combat-carousel-initiative-value-slot is-visible">${escapeHTML(value)}</span>`;
  }

  function resourceShieldMarkup(ac, shieldColor, showValue = true) {
    return `<span class="dio-combat-carousel-resource-ac" aria-hidden="true">
      <svg viewBox="0 0 96 110" focusable="false">
        <g style="color:${escapeHTML(shieldColor)}">
          <path class="dio-combat-carousel-resource-shield-shadow" d="M48 5 C58 11 71 15 83 17 C87 18 90 21 90 25 V47 C90 71 75 87 48 104 C21 87 6 71 6 47 V25 C6 21 9 18 13 17 C25 15 38 11 48 5 Z"></path>
          <path class="dio-combat-carousel-resource-shield" d="M48 7 C57 12 69 15 81 17 C84 18 86 20 86 24 V46 C86 67 72 82 48 98 C24 82 10 67 10 46 V24 C10 20 12 18 15 17 C27 15 39 12 48 7 Z"></path>
          <path class="dio-combat-carousel-resource-shield-inner" d="M48 13 C55 17 64 20 74 22 C76 23 78 24 78 27 V45 C78 61 67 73 48 87 C29 73 18 61 18 45 V27 C18 24 20 23 22 22 C32 20 41 17 48 13 Z"></path>
        </g>
      </svg>
      ${showValue ? `<span>${escapeHTML(ac)}</span>` : ""}
    </span>`;
  }

  function resourceOverlayMarkup(combatant, settings) {
    const actor = combatantActor(combatant);
    if (!actor) return "";
    const data = combatantResourceData(combatant);
    const damagePercent = Math.max(0, Math.min(100, (1 - data.ratio) * 100));
    const markerPercent = damagePercent;
    const shieldColor = normalizeHexColor(resourceStyle?.()?.shieldColor, "#f3ead8");
    const editable = Boolean(game.user?.isGM);
    const canViewValues = canViewIndicatorValues(combatant, settings);
    const hpText = String(data.hp);
    const hpExtra = Math.max(0, hpText.length - 2) * 4;
    const tempText = String(data.temp);
    const tempExtra = Math.max(0, tempText.length - 2) * 3;
    const hpValue = canViewValues ? (editable
      ? `<button type="button" class="dio-combat-carousel-resource-hp-value dio-combat-carousel-editable" data-carousel-edit="hp" data-combatant-id="${escapeHTML(combatant.id)}" title="${escapeHTML(localize("DIOHUD.CombatCarousel.EditHP"))}">${escapeHTML(data.hp)}</button>`
      : `<span class="dio-combat-carousel-resource-hp-value">${escapeHTML(data.hp)}</span>`) : "";
    const showTemp = data.temp > 0;
    const tempStateClass = "";
    const tempBackdrop = showTemp
      ? `<span class="dio-combat-carousel-resource-temp-backdrop${tempStateClass}" aria-hidden="true"></span>`
      : "";
    const tempValue = showTemp && canViewValues
      ? (editable
        ? `<button type="button" class="dio-combat-carousel-resource-temp-value dio-combat-carousel-editable${tempStateClass}" data-carousel-edit="temp" data-combatant-id="${escapeHTML(combatant.id)}" title="${escapeHTML(localize("DIOHUD.CombatCarousel.EditTempHP"))}">${escapeHTML(data.temp)}</button>`
        : `<span class="dio-combat-carousel-resource-temp-value">${escapeHTML(data.temp)}</span>`)
      : "";
    return `<span class="dio-combat-carousel-resource-overlay" style="--dio-carousel-hp-y:${markerPercent}%;--dio-carousel-damage-height:${damagePercent}%;--dio-carousel-damage-color:${escapeHTML(resourceDamageColor(data.ratio))};--dio-carousel-hp-extra:${hpExtra}px;--dio-carousel-temp-extra:${tempExtra}px">
      <span class="dio-combat-carousel-resource-damage-clip"><span class="dio-combat-carousel-resource-damage"></span></span>
      <span class="dio-combat-carousel-resource-axis"></span>
      <span class="dio-combat-carousel-resource-hp-ring">${hpValue}</span>
      ${tempBackdrop}
      ${tempValue}
      ${resourceShieldMarkup(data.ac, shieldColor, canViewValues)}
    </span>`;
  }

  function economyDieSvg(kind) {
    if (kind === "bonus") {
      return `<svg class="dio-combat-carousel-economy-svg" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
        <path d="M50 5 90 27 50 49 10 27Z"></path>
        <path d="M10 31 47 52 47 94 10 73Z"></path>
        <path d="M53 52 90 31 90 73 53 94Z"></path>
      </svg>`;
    }
    if (kind === "reaction") {
      return `<svg class="dio-combat-carousel-economy-svg" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
        <path d="M50 5 47 61 8 92Z"></path>
        <path d="M50 5 92 92 53 61Z"></path>
        <path d="M47 65 53 65 87 92 13 92Z"></path>
      </svg>`;
    }
    return `<i class="fa-solid fa-dice-d20" aria-hidden="true"></i>`;
  }

  function actionEconomyMarkup(combatant, combat) {
    const state = actionEconomyState(combatant, combat);
    const specs = [
      { kind: "action", label: localize("DIOHUD.CombatCarousel.ActionEconomy.Action") },
      { kind: "bonus", label: localize("DIOHUD.CombatCarousel.ActionEconomy.Bonus") },
      { kind: "reaction", label: localize("DIOHUD.CombatCarousel.ActionEconomy.Reaction") }
    ];
    const availableLabel = localize("DIOHUD.CombatCarousel.ActionEconomy.Available");
    const spentLabel = localize("DIOHUD.CombatCarousel.ActionEconomy.Spent");
    const icons = specs.map(spec => {
      const { max, used } = state.counts[spec.kind];
      const spent = used >= max;
      const remaining = max - used;
      const title = max > 1 ? `${spec.label}: ${remaining}/${max}` : `${spec.label}: ${spent ? spentLabel : availableLabel}`;
      const count = max > 1 ? `<b class="dio-combat-carousel-economy-count" aria-hidden="true">${escapeHTML(remaining > 99 ? "99+" : remaining)}</b>` : "";
      return `<span class="dio-combat-carousel-economy-icon is-${escapeHTML(spec.kind)}${spent ? " is-spent" : " is-available"}" title="${escapeHTML(title)}" aria-label="${escapeHTML(title)}">${economyDieSvg(spec.kind)}${count}</span>`;
    }).join("");
    return `<span class="dio-combat-carousel-action-economy">${icons}</span>`;
  }

  function legendaryResourceData(actor) {
    const resources = actor?.system?.resources ?? {};
    const specs = [
      { key: "legact", kind: "actions", icon: "fa-dragon", label: localize("DIOHUD.Settings.AltTokenHud.LegendaryActions") },
      { key: "legres", kind: "resistances", icon: "fa-shield-halved", label: localize("DIOHUD.Settings.AltTokenHud.LegendaryResistances") }
    ];
    return specs.map(spec => {
      const resource = resources?.[spec.key];
      const max = Number(resource?.max ?? 0);
      if (!Number.isFinite(max) || max <= 0) return null;
      let value = Number(resource?.value);
      if (!Number.isFinite(value)) value = max - Number(resource?.spent ?? 0);
      value = Math.max(0, Math.min(max, Number.isFinite(value) ? value : max));
      return { ...spec, max: Math.max(0, Math.round(max)), value: Math.max(0, Math.round(value)) };
    }).filter(Boolean);
  }

  function legendaryRailGroupMarkup(entry) {
    if (!entry || entry.max <= 0) return "";
    const title = `${entry.label}: ${entry.value} / ${entry.max}`;
    if (entry.max > 6) {
      return `<span class="dio-combat-carousel-legendary-rail is-${escapeHTML(entry.kind)}" title="${escapeHTML(title)}" aria-label="${escapeHTML(title)}"><i class="fa-solid ${escapeHTML(entry.icon)}${entry.value > 0 ? " is-available" : " is-spent"}" aria-hidden="true"></i><b>${escapeHTML(`${entry.value}/${entry.max}`)}</b></span>`;
    }
    const icons = Array.from({ length: entry.max }, (_, index) => `<i class="fa-solid ${escapeHTML(entry.icon)} ${index < entry.value ? "is-available" : "is-spent"}" aria-hidden="true"></i>`).join("");
    return `<span class="dio-combat-carousel-legendary-rail is-${escapeHTML(entry.kind)}" title="${escapeHTML(title)}" aria-label="${escapeHTML(title)}">${icons}</span>`;
  }

  function legendaryResourcesMarkup(combatant) {
    const entries = legendaryResourceData(combatantActor(combatant));
    if (!entries.length) return "";
    const actions = legendaryRailGroupMarkup(entries.find(entry => entry.kind === "actions"));
    const resistances = legendaryRailGroupMarkup(entries.find(entry => entry.kind === "resistances"));
    return `${actions}${resistances}`;
  }

  function actionEconomyEditorMarkup(combatant, combat) {
    const state = actionEconomyState(combatant, combat);
    const prefix = "DIOHUD.CombatCarousel.ActionEconomy.";
    return `<div class="dio-combat-carousel-economy-editor">${economyKinds.map(kind => {
      const label = localize(prefix + ({ action: "Action", bonus: "Bonus", reaction: "Reaction" }[kind]));
      const { max, used } = state.counts[kind];
      const spend = escapeHTML(`${label}: ${localize(prefix + "Spend")}`);
      const restore = escapeHTML(`${label}: ${localize(prefix + "Restore")}`);
      const capacity = escapeHTML(`${label}: ${localize(prefix + "Capacity")}`);
      return `<div class="dio-combat-carousel-economy-editor-row">
        <span class="dio-combat-carousel-economy-editor-label" title="${escapeHTML(label)}">${escapeHTML(label)}</span>
        <button type="button" data-economy-kind="${kind}" data-economy-operation="spend" title="${spend}" aria-label="${spend}" ${used >= max ? "disabled" : ""}>−</button>
        <span class="dio-combat-carousel-economy-editor-remaining">${max - used}/${max}</span>
        <button type="button" data-economy-kind="${kind}" data-economy-operation="restore" title="${restore}" aria-label="${restore}" ${used <= 0 ? "disabled" : ""}>+</button>
        <input type="number" min="1" step="1" value="${max}" data-economy-kind="${kind}" data-economy-capacity title="${capacity}" aria-label="${capacity}">
      </div>`;
    }).join("")}</div>`;
  }

  function closeContextMenu(root = document.getElementById(ROOT_ID)) {
    root?.querySelector?.(".dio-combat-carousel-context-menu")?.remove?.();
  }

  function openContextMenu(root, card, combatant, combat) {
    closeContextMenu(root);
    if (!root || !card || !combatant || !combat) return;
    const actor = combatantActor(combatant);
    const canReroll = Boolean(game.user?.isGM || actor?.isOwner);
    if (!game.user?.isGM && !canReroll) return;
    const menu = document.createElement("div");
    menu.className = "dio-combat-carousel-context-menu";
    menu.dataset.combatantId = String(combatant.id ?? "");
    menu.dataset.turnKey = combatTurnKey(combat);
    const economy = game.user?.isActiveGM && combat.started
      ? actionEconomyEditorMarkup(combatant, combat) : "";
    menu.innerHTML = `${game.user?.isGM ? `<button type="button" data-carousel-action="remove-combatant" data-combatant-id="${escapeHTML(combatant.id)}"><i class="fa-solid fa-user-xmark" aria-hidden="true"></i><span>${escapeHTML(localize("DIOHUD.CombatCarousel.RemoveFromCombat"))}</span></button>` : ""}
      ${canReroll ? `<button type="button" data-carousel-action="reroll-initiative" data-combatant-id="${escapeHTML(combatant.id)}"><i class="fa-solid fa-dice-d20" aria-hidden="true"></i><span>${escapeHTML(localize("DIOHUD.CombatCarousel.RerollInitiative"))}</span></button>` : ""}${economy}`;
    root.append(menu);
    const rootRect = root.getBoundingClientRect();
    const portraitRect = card.querySelector(".dio-combat-carousel-portrait-stage")?.getBoundingClientRect?.() ?? card.getBoundingClientRect();
    menu.style.left = `${portraitRect.left - rootRect.left + (portraitRect.width / 2)}px`;
    menu.style.top = `${portraitRect.bottom - rootRect.top + 5}px`;
  }

  function roundDividerMarkup(round) {
    const label = format("DIOHUD.CombatCarousel.Round", { round });
    return `<div class="dio-combat-carousel-round-divider" role="separator" aria-label="${escapeHTML(label)}">
      <span>${escapeHTML(label)}</span>
    </div>`;
  }

  function snapshotCombatant(combatant, combat) {
    const actor = combatantActor(combatant);
    const token = combatantTokenDocument(combatant, combat);
    return {
      id: String(combatant?.id ?? ""),
      name: String(combatant?.name ?? actor?.name ?? ""),
      portrait: actor?.img ?? combatant?.img ?? token?.texture?.src ?? "icons/svg/mystery-man.svg",
      token: token?.texture?.src ?? combatant?.img ?? actor?.prototypeToken?.texture?.src ?? actor?.img ?? "icons/svg/mystery-man.svg",
      sceneId: combatantSceneId(combatant, combat),
      initiative: combatant?.initiative != null && Number.isFinite(Number(combatant.initiative)) ? Number(combatant.initiative) : null
    };
  }

  function rememberRound(combat, turns, savedRounds, settings) {
    if (!combat?.started) return [];
    const combatId = String(combat.id ?? "");
    if (!combatId) return [];
    if (historyCombatId && historyCombatId !== combatId) resetRoundHistory();
    historyCombatId = combatId;
    const round = Math.max(1, Number(combat.round) || 1);
    roundHistory.set(round, turns.filter(combatant => combatantVisibleInCarousel(combatant, combat, turns, settings)).map(combatant => snapshotCombatant(combatant, combat)));
    const rounds = [...roundHistory.keys()].sort((a, b) => a - b);
    const keepFrom = Math.max(0, rounds.length - savedRounds);
    for (const oldRound of rounds.slice(0, keepFrom)) roundHistory.delete(oldRound);
    return [...roundHistory.keys()].filter(value => value < round).sort((a, b) => a - b);
  }

  function snapshotMarkup(snapshot, settings, combat) {
    const img = settings.imageSource === "token" ? snapshot.token : snapshot.portrait;
    const liveCombatant = combatantById(combat, snapshot.id);
    const initiativeVisible = liveCombatant ? canViewIndicatorValues(liveCombatant, settings) : Boolean(game.user?.isGM);
    const initiativeText = initiativeVisible && snapshot.initiative !== null ? ` · ${localize("DIOHUD.CombatCarousel.InitiativeShort")}: ${snapshot.initiative}` : "";
    const selected = Boolean(combatantTokenObject(liveCombatant, combat)?.controlled);
    const defeated = liveCombatant ? combatantDefeatedByHp(liveCombatant) : false;
    const remote = liveCombatant ? combatantOnOtherScene(liveCombatant, combat)
      : Boolean(snapshot.sceneId && canvas?.scene?.id && String(snapshot.sceneId) !== String(canvas.scene.id));
    return `<article class="dio-combat-carousel-card is-history${selected ? " is-scene-selected" : ""}${defeated ? " is-defeated" : ""}${remote ? " is-remote-scene" : ""}" data-combatant-id="${escapeHTML(snapshot.id)}" title="${escapeHTML(`${snapshot.name}${initiativeText}`)}">
      <span class="dio-combat-carousel-portrait-stage">${liveCombatant ? actionEconomyMarkup(liveCombatant, combat) : ""}${liveCombatant ? legendaryResourcesMarkup(liveCombatant) : ""}<span class="dio-combat-carousel-portrait"><img src="${escapeHTML(img)}" alt="${escapeHTML(snapshot.name)}"></span>${liveCombatant ? resourceOverlayMarkup(liveCombatant, settings) : ""}${liveCombatant ? defeatedMarkMarkup(liveCombatant) : ""}</span>
      ${liveCombatant ? initiativeValueMarkup(liveCombatant, settings, { historical: true, initiativeOverride: snapshot.initiative }) : `<span class="dio-combat-carousel-initiative-value-slot" aria-hidden="true"></span>`}
    </article>`;
  }

  function historicalRoundEntries(combat, turns, savedRounds, settings) {
    const pastRounds = rememberRound(combat, turns, savedRounds, settings);
    const entries = [];
    for (const round of pastRounds) {
      entries.push({ type: "round", round });
      for (const snapshot of roundHistory.get(round) ?? []) {
        const live = combatantById(combat, snapshot.id);
        // A stored portrait is not an entitlement to display a currently hidden
        // or no-longer-verifiable combatant to players.
        if (game.user?.isGM || (live && combatantVisibleToUser(live))) entries.push({ type: "snapshot", snapshot });
      }
    }
    return entries;
  }

  function defeatedMarkMarkup(combatant) {
    return combatantDefeatedByHp(combatant)
      ? `<span class="dio-combat-carousel-defeated-mark" aria-hidden="true"></span>`
      : "";
  }

  function combatantMarkup(combatant, combat, settings, { suppressCurrent = false, future = false } = {}) {
    const actor = combatantActor(combatant);
    const current = Boolean(!suppressCurrent && combat?.started && String(combat?.combatant?.id ?? "") === String(combatant?.id ?? ""));
    const img = combatantImage(combatant, combat, settings.imageSource);
    const name = String(combatant?.name ?? actor?.name ?? "");
    const hasInitiative = combatant?.initiative !== null && combatant?.initiative !== undefined && Number.isFinite(Number(combatant.initiative));
    const initiative = hasInitiative ? Number(combatant.initiative) : null;
    const initiativeVisible = hasInitiative && canViewIndicatorValues(combatant, settings);
    const initiativeText = initiativeVisible ? ` · ${localize("DIOHUD.CombatCarousel.InitiativeShort")}: ${initiative}` : "";
    const title = `${name}${initiativeText}`;
    const selected = Boolean(combatantTokenObject(combatant, combat)?.controlled);
    const canRoll = combatantCanRollInitiative(combatant) && (!combat?.started || (!future && !hasInitiative));
    const remoteHint = game.user?.isGM ? ` ${localize("DIOHUD.CombatCarousel.InitiativeRemoteHint")}` : "";
    const initiativeButton = canRoll
      ? `<button type="button" class="dio-combat-carousel-initiative${hasInitiative ? " has-initiative" : ""}" data-carousel-action="initiative" data-combatant-id="${escapeHTML(combatant.id)}" title="${escapeHTML(localize("DIOHUD.CombatCarousel.RollInitiative") + remoteHint)}" aria-label="${escapeHTML(localize("DIOHUD.CombatCarousel.RollInitiative"))}"><i class="fa-solid fa-dice-d20" aria-hidden="true"></i></button>`
      : "";

    const defeated = combatantDefeatedByHp(combatant);
    const remote = combatantOnOtherScene(combatant, combat);
    return `<article class="dio-combat-carousel-card${current ? " is-current" : ""}${future ? " is-future" : ""}${selected ? " is-scene-selected" : ""}${defeated ? " is-defeated" : ""}${remote ? " is-remote-scene" : ""}" data-combatant-id="${escapeHTML(combatant.id)}" title="${escapeHTML(title)}">
      <span class="dio-combat-carousel-portrait-stage">${actionEconomyMarkup(combatant, combat)}${legendaryResourcesMarkup(combatant)}${endTurnButtonMarkup(combat, current)}<span class="dio-combat-carousel-portrait"><img src="${escapeHTML(img)}" alt="${escapeHTML(name)}"></span>${resourceOverlayMarkup(combatant, settings)}${initiativeButton}${defeatedMarkMarkup(combatant)}</span>
      ${initiativeValueMarkup(combatant, settings)}
      ${turnTimerMarkup(combat, settings, current)}
    </article>`;
  }

  function gmControlsMarkup(combat) {
    if (!game.user?.isGM) return { left: "", right: "" };
    const started = Boolean(combat?.started);
    const navDisabled = started ? "" : " disabled";
    return {
      left: `<div class="dio-combat-carousel-controls is-left">
        <button type="button" data-carousel-action="end-combat" title="${escapeHTML(localize("DIOHUD.CombatCarousel.EndCombat"))}" aria-label="${escapeHTML(localize("DIOHUD.CombatCarousel.EndCombat"))}"><span aria-hidden="true">🚫</span></button>
        <button type="button" data-carousel-action="previous-round"${navDisabled} title="${escapeHTML(localize("DIOHUD.CombatCarousel.PreviousRound"))}" aria-label="${escapeHTML(localize("DIOHUD.CombatCarousel.PreviousRound"))}"><span aria-hidden="true">&lt;&lt;</span></button>
        <button type="button" data-carousel-action="previous-turn"${navDisabled} title="${escapeHTML(localize("DIOHUD.CombatCarousel.PreviousTurn"))}" aria-label="${escapeHTML(localize("DIOHUD.CombatCarousel.PreviousTurn"))}"><span aria-hidden="true">&lt;</span></button>
      </div>`,
      right: `<div class="dio-combat-carousel-controls is-right">
        <button type="button" data-carousel-action="next-turn"${navDisabled} title="${escapeHTML(localize("DIOHUD.CombatCarousel.NextTurn"))}" aria-label="${escapeHTML(localize("DIOHUD.CombatCarousel.NextTurn"))}"><span aria-hidden="true">&gt;</span></button>
        <button type="button" data-carousel-action="next-round"${navDisabled} title="${escapeHTML(localize("DIOHUD.CombatCarousel.NextRound"))}" aria-label="${escapeHTML(localize("DIOHUD.CombatCarousel.NextRound"))}"><span aria-hidden="true">&gt;&gt;</span></button>
        <button type="button" data-carousel-action="start-combat"${started ? " disabled" : ""} title="${escapeHTML(localize("DIOHUD.CombatCarousel.StartCombat"))}" aria-label="${escapeHTML(localize("DIOHUD.CombatCarousel.StartCombat"))}"><span aria-hidden="true">⚔️</span></button>
      </div>`
    };
  }

  function render() {
    const settings = carouselSettings();
    const combat = currentCombatForCanvas();
    const turns = combatTurnOrder(combat);
    if (combat?.started && settings.enabled) {
      if (turnTimerEnabled(settings)) {
        ensureTimerTicker();
        ensureTurnTimerState(combat, settings);
      } else {
        stopTimerTicker();
        if (game.user?.isActiveGM && turnTimerState(combat)) {
          ensureTurnTimerState(combat, { ...settings, enabled: true, skipDefeated: false, turnTimerEnabled: false });
        }
      }
      syncTurnNotices(combat, settings);
    } else {
      syncTurnNotices(combat, settings);
      stopTimerTicker();
      if (game.user?.isActiveGM && combat?.started && turnTimerState(combat)) {
        ensureTurnTimerState(combat, { ...settings, enabled: true, skipDefeated: false, turnTimerEnabled: false });
      }
    }
    const currentId = String(combat?.combatant?.id ?? "");
    const turnKey = combat?.started ? `${combat.id}:${combat.round ?? 0}:${combat.turn ?? -1}:${currentId}` : combat ? `${combat.id}:pre` : "";
    const previousTurnKey = lastTurnKey;
    const turnChanged = Boolean(turnKey) && turnKey !== previousTurnKey;
    if (turnChanged) {
      lastTurnKey = turnKey;
      centerPending = true;
      closeContextMenu();
      closeTurnTimerEditor();
    }
    if (!suppressTurnCamera && turnChanged && combat?.started && settings.enabled && settings.skipDefeated
      && game.user?.isActiveGM && combatantDefeatedByHp(combat.combatant)
      && turns.some(combatant => !combatantDefeatedByHp(combatant)) && !autoSkipPending) {
      autoSkipPending = true;
      suppressTurnCamera = true;
      const skipKey = combatTurnKey(combat);
      void queueTimerMutation(async () => {
        if (carouselCombatIsLive(combat) && currentCombatForCanvas() === combat
          && combatTurnKey(combat) === skipKey && game.user?.isActiveGM) {
          const latest = carouselSettings();
          if (latest.enabled) await ensureNonDefeatedTurn(combat, 1, latest);
        }
      }).catch(() => {}).finally(() => {
        autoSkipPending = false;
        suppressTurnCamera = false;
        followCurrentTurnCamera(combat, settings);
        scheduleRender();
      });
      return;
    }
    if (!suppressTurnCamera && previousTurnKey && turnChanged && combat?.started) followCurrentTurnCamera(combat, settings);

    const visibleTurns = turns.filter(combatant => combatantVisibleInCarousel(combatant, combat, turns, settings));
    if (!settings.enabled || !combat || !visibleTurns.length) {
      remove({ clearHistory: !combat && !carouselCombatId,
        keepTimer: Boolean(combat?.started && settings.enabled && turnTimerEnabled(settings)) });
      return;
    }

    if (!combat.started && historyCombatId) resetRoundHistory();

    const uiScale = clampNumber(coreUIScale?.() ?? 1, 0.5, 2.5, 1);
    const baseWidth = 72 * (settings.portraitSize / 100) * uiScale;
    const baseHeight = baseWidth * (16 / 9);
    const currentWidth = baseWidth * settings.currentScale;
    const currentHeight = baseHeight * settings.currentScale;
    const currentExtraHeight = Math.max(0, currentHeight - baseHeight);
    const currentLift = currentExtraHeight * 0.25;
    const currentBottomOverhang = Math.max(0, currentExtraHeight - currentLift);
    const footerHeight = 18 * uiScale;
    const gap = 9 * uiScale;
    const dividerWidth = 30 * uiScale;
    const currentOverhangX = Math.max(0, (currentWidth - baseWidth) / 2);
    const dividerClearance = currentOverhangX + (4 * uiScale);
    const dividerOuterWidth = dividerWidth + (dividerClearance * 2);

    let entries = roundCombatEntries(combat, turns, settings);
    if (combat.started) {
      entries = [
        ...historicalRoundEntries(combat, turns, settings.savedRounds, settings),
        ...entries,
        ...futureRoundEntries(combat, turns, settings)
      ];
    }

    const desiredWidth = entries.reduce((sum, entry) => {
      if (entry.type === "round") return sum + dividerOuterWidth;
      if (entry.type === "snapshot") return sum + baseWidth;
      return sum + baseWidth;
    }, 0) + (Math.max(0, entries.length - 1) * gap) + (16 * uiScale);
    const maxViewport = Math.max(baseWidth * 2.4, Math.min(window.innerWidth * 0.72, 980 * uiScale));
    const viewportWidth = Math.min(desiredWidth, maxViewport);
    const centerPadLeft = combat.started ? Math.max(4 * uiScale, (viewportWidth - baseWidth) / 2) : (4 * uiScale);
    const centerPadRight = 4 * uiScale;
    const controlSize = 30 * uiScale;
    const controlGap = Math.max(3 * uiScale, controlSize * 0.13);
    const economyIconSize = Math.max(15 * uiScale, baseWidth * 0.22);
    const economyGap = Math.max(2 * uiScale, baseWidth * 0.035);
    const economyClearance = currentLift + ((economyIconSize + (5 * uiScale)) * settings.currentScale);
    const topClearance = Math.max(8 * uiScale, baseWidth * 0.28 * settings.currentScale, currentLift + (6 * uiScale), economyClearance);
    const timerSizePx = settings.turnTimerSize * uiScale;
    const timerFontSizePx = settings.turnTimerFontSize * uiScale;
    const timerClearance = combat.started && turnTimerEnabled(settings) ? currentBottomOverhang + timerSizePx + (10 * uiScale) : 0;
    const bottomClearance = Math.max(6 * uiScale, baseWidth * 0.22 * settings.currentScale, timerClearance);
    const panelTopPadding = 2 * uiScale;
    const scrollbarHeight = 6 * uiScale;
    const scrollbarGap = 4 * uiScale;
    const scrollbarSlot = scrollbarHeight + scrollbarGap;
    const dividerOffsetY = ((panelTopPadding + scrollbarSlot + (4 * uiScale)) - topClearance) / 2;
    const controlStackHeight = (controlSize * 3) + (controlGap * 2);
    const portraitTop = panelTopPadding + scrollbarSlot + topClearance;
    const controlsTop = Math.max(0, portraitTop + ((baseHeight - controlStackHeight) / 2));
    const topOffset = 10 * uiScale;

    const structureKey = entries.map(entry => entry.type === "round"
      ? `r:${entry.round}`
      : entry.type === "snapshot" ? `s:${entry.snapshot?.id ?? ""}`
        : entry.type === "futureCombatant" ? `f:${entry.combatant?.id ?? ""}`
          : `c:${entry.combatant?.id ?? ""}`).join("|");
    const renderSignature = JSON.stringify({
      combatId: String(combat.id ?? ""), round: Number(combat.round ?? 0), structureKey,
      imageSource: settings.imageSource, portraitSize: settings.portraitSize, currentScale: settings.currentScale,
      currentBackdropColor: settings.currentBackdropColor, participantHighlightColor: settings.participantHighlightColor,
      showIndicatorValues: settings.showIndicatorValues, initiativePermissionLevel: settings.initiativePermissionLevel,
      cameraFollowGM: settings.cameraFollowGM, cameraFollowPlayers: settings.cameraFollowPlayers,
      cameraAvoidHiddenPlayers: settings.cameraAvoidHiddenPlayers, hideNpcUntilTurn: settings.hideNpcUntilTurn, hideUnseenUntilTurn: settings.hideUnseenUntilTurn,
      skipDefeated: settings.skipDefeated,
      turnTimerEnabled: settings.turnTimerEnabled, turnNotificationPermissionLevel: settings.turnNotificationPermissionLevel,
      turnTimerSeconds: settings.turnTimerSeconds, turnTimerSize: settings.turnTimerSize,
      turnTimerColor: settings.turnTimerColor, turnTimerFontColor: settings.turnTimerFontColor,
      turnTimerFontSize: settings.turnTimerFontSize, uiScale
    });
    const existingRoot = document.getElementById(ROOT_ID);
    if (!existingRoot) centerPending = true;
    if (existingRoot && lastRenderSignature === renderSignature) {
      existingRoot.dataset.combatId = combat.id;
      existingRoot.dataset.turnKey = combatTurnKey(combat);
      const viewport = existingRoot.querySelector(".dio-combat-carousel-viewport");
      // Keep the strip/root stable. Resource or initiative updates replace only
      // the contents of their fixed-width card slots, so turn-start Actor/
      // ActiveEffect updates cannot rebuild the whole carousel after a turn move.
      for (const card of existingRoot.querySelectorAll(".dio-combat-carousel-card:not(.is-history)[data-combatant-id]")) {
        const combatant = combatantById(combat, card.dataset.combatantId);
        if (!combatant) continue;
        const replacementHost = document.createElement("div");
        const future = card.classList.contains("is-future");
        replacementHost.innerHTML = combatantMarkup(combatant, combat, settings, { suppressCurrent: future, future }).trim();
        const replacement = replacementHost.firstElementChild;
        if (!replacement) continue;
        card.className = replacement.className;
        card.title = replacement.title;
        card.replaceChildren(...Array.from(replacement.childNodes));
      }
      const snapshots = entries.filter(entry => entry.type === "snapshot");
      const historyCards = existingRoot.querySelectorAll(".dio-combat-carousel-card.is-history");
      historyCards.forEach((card, index) => {
        if (!snapshots[index]) return;
        const host = document.createElement("div");
        host.innerHTML = snapshotMarkup(snapshots[index].snapshot, settings, combat).trim();
        const replacement = host.firstElementChild;
        if (!replacement) return;
        card.className = replacement.className;
        card.title = replacement.title;
        card.replaceChildren(...Array.from(replacement.childNodes));
      });
      syncSceneSelection(existingRoot, combat);

      if (centerPending && combat.started && viewport) {
        const currentCard = viewport.querySelector(".dio-combat-carousel-card.is-current:not(.is-history)");
        if (currentCard) {
          const maxScrollLeft = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
          const centered = currentCard.offsetLeft - Math.max(0, (viewport.clientWidth - currentCard.offsetWidth) / 2);
          const target = Math.min(maxScrollLeft, Math.max(0, centered));
          // Intentionally discrete: the item/spell panels also assign scrollLeft
          // directly. One combat turn therefore feels like one carousel-cell step,
          // without a smooth interpolation or a second full-strip render.
          viewport.scrollLeft = target;
          scrollLeft = target;
          centerPending = false;
        }
      }
      patchTimerDom(combat, settings);
      syncTurnNotices(combat, settings);
      syncScrollbar(existingRoot);
      applyUiZone(existingRoot, settings.hideUiInZone);
      return;
    }
    lastRenderSignature = renderSignature;

    // Replace only the DOM root during a structural/data render. UI clipping is restored
    // and recalculated after the new root has its final dimensions, avoiding a
    // visible one-frame flash of Foundry controls beneath the carousel.
    closeTurnTimerEditor();
    document.getElementById(ROOT_ID)?.remove();
    const root = document.createElement("div");
    root.id = ROOT_ID;
    root.dataset.combatId = combat.id;
    root.dataset.turnKey = combatTurnKey(combat);
    document.body.append(root);

    root.style.setProperty("--dio-combat-carousel-card-width", `${baseWidth}px`);
    root.style.setProperty("--dio-combat-carousel-card-height", `${baseHeight}px`);
    root.style.setProperty("--dio-combat-carousel-current-width", `${currentWidth}px`);
    root.style.setProperty("--dio-combat-carousel-current-height", `${currentHeight}px`);
    root.style.setProperty("--dio-combat-carousel-current-scale", `${settings.currentScale}`);
    root.style.setProperty("--dio-combat-carousel-current-extra-height", `${currentExtraHeight}px`);
    root.style.setProperty("--dio-combat-carousel-current-lift", `${currentLift}px`);
    root.style.setProperty("--dio-combat-carousel-current-bottom-overhang", `${currentBottomOverhang}px`);
    root.style.setProperty("--dio-combat-carousel-footer-height", `${footerHeight}px`);
    root.style.setProperty("--dio-combat-carousel-gap", `${gap}px`);
    root.style.setProperty("--dio-combat-carousel-divider-width", `${dividerWidth}px`);
    root.style.setProperty("--dio-combat-carousel-divider-clearance", `${dividerClearance}px`);
    root.style.setProperty("--dio-combat-carousel-divider-offset-y", `${dividerOffsetY}px`);
    root.style.setProperty("--dio-combat-carousel-viewport-width", `${viewportWidth}px`);
    root.style.setProperty("--dio-combat-carousel-control-size", `${controlSize}px`);
    root.style.setProperty("--dio-combat-carousel-control-gap", `${controlGap}px`);
    root.style.setProperty("--dio-combat-carousel-controls-top", `${controlsTop}px`);
    root.style.setProperty("--dio-combat-carousel-top-clearance", `${topClearance}px`);
    root.style.setProperty("--dio-combat-carousel-economy-size", `${economyIconSize}px`);
    root.style.setProperty("--dio-combat-carousel-economy-gap", `${economyGap}px`);
    root.style.setProperty("--dio-combat-carousel-bottom-clearance", `${bottomClearance}px`);
    root.style.setProperty("--dio-combat-carousel-panel-top-padding", `${panelTopPadding}px`);
    root.style.setProperty("--dio-combat-carousel-scrollbar-height", `${scrollbarHeight}px`);
    root.style.setProperty("--dio-combat-carousel-scrollbar-gap", `${scrollbarGap}px`);
    root.style.setProperty("--dio-combat-carousel-scrollbar-slot", `${scrollbarSlot}px`);
    root.style.setProperty("--dio-combat-carousel-center-pad-left", `${centerPadLeft}px`);
    root.style.setProperty("--dio-combat-carousel-center-pad-right", `${centerPadRight}px`);
    root.style.setProperty("--dio-combat-carousel-top", `${topOffset}px`);
    root.style.setProperty("--dio-combat-carousel-current-highlight-color", settings.currentBackdropColor);
    root.style.setProperty("--dio-combat-carousel-participant-highlight-color", settings.participantHighlightColor);
    root.style.setProperty("--dio-combat-carousel-turn-timer-size", `${timerSizePx}px`);
    root.style.setProperty("--dio-combat-carousel-turn-timer-color", settings.turnTimerColor);
    root.style.setProperty("--dio-combat-carousel-turn-timer-font-color", settings.turnTimerFontColor);
    root.style.setProperty("--dio-combat-carousel-turn-timer-font-size", `${timerFontSizePx}px`);

    const entriesMarkup = entries.map(entry => {
      if (entry.type === "round") return roundDividerMarkup(entry.round);
      if (entry.type === "snapshot") return snapshotMarkup(entry.snapshot, settings, combat);
      if (entry.type === "futureCombatant") return combatantMarkup(entry.combatant, combat, settings, { suppressCurrent: true, future: true });
      return combatantMarkup(entry.combatant, combat, settings);
    }).join("");
    const controls = gmControlsMarkup(combat);
    root.innerHTML = `<div class="dio-combat-carousel-frame">
      ${controls.left}
      <section class="dio-combat-carousel-panel" aria-label="${escapeHTML(localize("DIOHUD.CombatCarousel.AriaLabel"))}">
        <div class="dio-combat-carousel-scrollbar" role="scrollbar" aria-orientation="horizontal" aria-hidden="true"><div class="dio-combat-carousel-scrollbar-thumb"></div></div>
        <div class="dio-combat-carousel-viewport">
          <div class="dio-combat-carousel-strip">${entriesMarkup}</div>
        </div>
      </section>
      ${controls.right}
    </div>`;

    activateRootListeners(root, combat);
    requestAnimationFrame(() => {
      if (document.getElementById(ROOT_ID) !== root || lastTurnKey !== turnKey) return;
      const viewport = root.querySelector(".dio-combat-carousel-viewport");
      if (viewport) {
        const maxScrollLeft = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
        const preserved = Math.min(scrollLeft, maxScrollLeft);
        viewport.scrollLeft = preserved;
        if (centerPending && combat.started) {
          const currentCard = viewport.querySelector(".dio-combat-carousel-card.is-current");
          if (currentCard) {
            const centered = currentCard.offsetLeft - Math.max(0, (viewport.clientWidth - currentCard.offsetWidth) / 2);
            const target = Math.min(maxScrollLeft, Math.max(0, centered));
            viewport.scrollLeft = target;
            scrollLeft = target;
            centerPending = false;
          }
        }
      }
      patchTimerDom(combat, settings);
      syncTurnNotices(combat, settings);
      syncScrollbar(root);
      applyUiZone(root, settings.hideUiInZone);
    });
  }

  function syncScrollbar(root = document.getElementById(ROOT_ID)) {
    const viewport = root?.querySelector?.(".dio-combat-carousel-viewport");
    const scrollbar = root?.querySelector?.(".dio-combat-carousel-scrollbar");
    const thumb = scrollbar?.querySelector?.(".dio-combat-carousel-scrollbar-thumb");
    if (!viewport || !scrollbar || !thumb) return false;
    const maxScrollLeft = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
    const entries = Array.from(viewport.querySelectorAll(".dio-combat-carousel-card, .dio-combat-carousel-round-divider"));
    const first = entries[0] ?? null;
    const last = entries.at(-1) ?? null;
    const contentSpan = first && last ? Math.max(0, (last.offsetLeft + last.offsetWidth) - first.offsetLeft) : 0;
    // The strip deliberately has invisible side padding so the first/last turn
    // can be centered. Do not expose a scrollbar merely because of that padding;
    // only show it when the actual round/card content exceeds the viewport.
    const needed = contentSpan > viewport.clientWidth + 1;
    scrollbar.classList.toggle("is-needed", needed);
    scrollbar.setAttribute("aria-hidden", needed ? "false" : "true");
    if (!needed) {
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

  function cardScrollTargets(viewport) {
    const maxScrollLeft = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
    return Array.from(viewport.querySelectorAll(".dio-combat-carousel-card")).map(card => {
      const centered = card.offsetLeft - Math.max(0, (viewport.clientWidth - card.offsetWidth) / 2);
      return Math.min(maxScrollLeft, Math.max(0, centered));
    });
  }

  function scrollOnePortrait(viewport, direction) {
    const maxScrollLeft = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
    if (maxScrollLeft <= 0) return false;
    const targets = cardScrollTargets(viewport).map(value => Math.min(maxScrollLeft, value));
    const current = viewport.scrollLeft;
    let target = current;
    if (direction > 0) target = targets.find(value => value > current + 1) ?? maxScrollLeft;
    else target = [...targets].reverse().find(value => value < current - 1) ?? 0;
    target = Math.min(maxScrollLeft, Math.max(0, target));
    if (Math.abs(target - current) < 0.5) return false;
    viewport.scrollLeft = target;
    scrollLeft = target;
    return true;
  }

  function beginNumericEdit(root, element, combatant, combat, kind) {
    if (!game.user?.isGM || !root || !element || !combatant) return false;
    root.querySelector(".dio-combat-carousel-inline-editor")?.remove?.();
    closeContextMenu(root);
    const actor = combatantActor(combatant);
    const resources = combatantResourceData(combatant);
    const values = {
      hp: resources.hp,
      temp: resources.temp,
      initiative: Number.isFinite(Number(combatant.initiative)) ? Number(combatant.initiative) : 0
    };
    if (!(kind in values) || ((kind === "hp" || kind === "temp") && !actor)) return false;
    const input = document.createElement("input");
    input.className = "dio-combat-carousel-inline-editor";
    input.type = "number";
    input.step = kind === "initiative" ? "0.01" : "1";
    if (kind === "hp" || kind === "temp") input.min = "0";
    input.value = String(values[kind]);
    input.setAttribute("aria-label", localize(kind === "initiative"
      ? "DIOHUD.CombatCarousel.EditInitiative"
      : kind === "temp" ? "DIOHUD.CombatCarousel.EditTempHP" : "DIOHUD.CombatCarousel.EditHP"));
    root.append(input);
    const rootRect = root.getBoundingClientRect();
    const rect = element.getBoundingClientRect();
    input.style.left = `${rect.left - rootRect.left + (rect.width / 2)}px`;
    input.style.top = `${rect.top - rootRect.top + (rect.height / 2)}px`;
    let finished = false;
    const finish = async commit => {
      if (finished) return;
      finished = true;
      const raw = input.value.trim();
      const value = Number(raw);
      const valid = root.isConnected && document.getElementById(ROOT_ID) === root
        && carouselCombatIsLive(combat) && currentCombatForCanvas() === combat
        && combatantById(combat, combatant.id) === combatant && game.user?.isGM
        && (kind === "initiative" || combatantActor(combatant) === actor);
      input.remove();
      if (!commit || !valid || !raw || !Number.isFinite(value)) return;
      if (kind === "initiative") await combatant.update({ initiative: value });
      else if (kind === "temp") await actor.update({ "system.attributes.hp.temp": Math.max(0, value) });
      else await actor.update({ "system.attributes.hp.value": Math.max(0, value) });
      scheduleRender();
    };
    input.addEventListener("keydown", event => {
      if (event.key === "Enter") {
        event.preventDefault();
        void finish(true);
      } else if (event.key === "Escape") {
        event.preventDefault();
        void finish(false);
      }
    });
    input.addEventListener("blur", () => void finish(true), { once: true });
    input.focus();
    input.select();
    return true;
  }

  async function rollCombatantInitiative(combatant, combat, event, { allowStarted = false } = {}) {
    const actor = combatantActor(combatant);
    if (!actor || !carouselCombatIsLive(combat) || combatantById(combat, combatant.id) !== combatant
      || !combatantCanRollInitiative(combatant) || (combat?.started && !allowStarted)) return;
    const token = combatantTokenObject(combatant, combat);
    const tokenDocument = combatantTokenDocument(combatant, combat);
    if (combatant.tokenId && !tokenDocument) return;
    const target = { actor, token, tokenDocument, combat, combatant };
    if (game.user?.isGM && event?.shiftKey) {
      const owner = activeRemoteRollOwner?.(actor) ?? null;
      if (owner) {
        const response = await requestRemoteOwnerRoll?.(owner, target, { kind: "initiative", combatId: combat.id, combatantId: combatant.id });
        if (response?.status === "rolled") return;
        // A cancelled or failed remote dialog may have completed a write.
        // Fall back only if no remote execution was accepted.
        if (!["unavailable", "reload-required"].includes(response?.status)) return;
      }
    }
    await rollInitiative?.(actor, token, null, { target, combat, combatant });
  }

  async function rewindToRoundStart(combat) {
    const maxSteps = Math.max(1, collectionContents(combat?.turns).length + 1);
    for (let step = 0; step < maxSteps; step++) {
      const turn = Number(combat?.turn);
      if (!Number.isInteger(turn) || turn <= 0) return;
      await combat.previousTurn();
    }
  }

  async function previousRoundStart(combat) {
    if (!combat?.started || !game.user?.isGM) return;
    const turn = Number(combat.turn);
    if (Number.isInteger(turn) && turn > 0) {
      await rewindToRoundStart(combat);
      return;
    }
    if ((Number(combat.round) || 1) <= 1) return;
    // Foundry's public previousRound() intentionally lands on the last turn of
    // the previous round. Rewind through public previousTurn() calls so Core
    // also applies its combat/world-time bookkeeping instead of jumping the
    // document directly to turn 0.
    await combat.previousRound();
    await rewindToRoundStart(combat);
  }

  async function ensureNonDefeatedTurn(combat, direction, settings) {
    if (!combat?.started || !settings?.skipDefeated) return;
    const turns = combatTurnOrder(combat);
    if (!turns.some(combatant => !combatantDefeatedByHp(combatant))) return;
    const step = direction < 0 ? () => combat.previousTurn() : () => combat.nextTurn();
    for (let i = 0; i < turns.length; i++) {
      if (!carouselCombatIsLive(combat) || !game.user?.isGM || !combat.started) return;
      const skipped = combat.combatant;
      if (!combatantDefeatedByHp(skipped)) return;
      const key = combatTurnKey(combat);
      const round = Number(combat.round) || 1;
      await step();
      if (!carouselCombatIsLive(combat) || !combat.started || combatTurnKey(combat) === key) return;
      if (direction > 0) remindSkippedDeathSave(combat, skipped, round);
    }
  }

  async function stepCombatTurn(combat, direction, settings) {
    if (!combat?.started) return;
    suppressTurnCamera = true;
    try {
      if (direction < 0) await combat.previousTurn();
      else await combat.nextTurn();
      await ensureNonDefeatedTurn(combat, direction, settings);
    } finally {
      suppressTurnCamera = false;
      followCurrentTurnCamera(combat, settings);
    }
  }

  async function handleAction(action, combatantId, event, combat) {
    if (!carouselCombatIsLive(combat) || currentCombatForCanvas() !== combat) return;
    const settings = carouselSettings();
    if (action === "initiative") {
      const combatant = combat?.combatants?.get?.(combatantId) ?? combatTurnOrder(combat).find(entry => String(entry.id) === String(combatantId));
      if (!combatant) return;
      const initiative = combatant?.initiative;
      const hasInitiative = initiative !== null && initiative !== undefined && Number.isFinite(Number(initiative));
      if (combat?.started && hasInitiative) return;
      await rollCombatantInitiative(combatant, combat, event, { allowStarted: true });
      return;
    }
    if (action === "reroll-initiative") {
      const combatant = combatantById(combat, combatantId);
      if (!combatant || (!game.user?.isGM && !combatantActor(combatant)?.isOwner)) return;
      await rollCombatantInitiative(combatant, combat, event, { allowStarted: true });
      return;
    }
    if (action === "end-current-turn") {
      if (!combat?.started || String(combat?.combatant?.id ?? "") !== String(combatantId ?? "")) return;
      sendEndTurnCommand(combat);
      return;
    }
    if (!game.user?.isGM || !combat) return;
    switch (action) {
      case "remove-combatant": {
        const combatant = combatantById(combat, combatantId);
        if (combatant) await combatant.delete();
        break;
      }
      case "end-combat":
        resetRoundHistory();
        await combat.delete();
        break;
      case "start-combat":
        if (!combat.started) {
          suppressTurnCamera = true;
          try {
            await combat.startCombat();
            await ensureNonDefeatedTurn(combat, 1, settings);
          } finally {
            suppressTurnCamera = false;
            followCurrentTurnCamera(combat, settings);
          }
        }
        break;
      case "previous-turn":
        await stepCombatTurn(combat, -1, settings);
        break;
      case "next-turn":
        await stepCombatTurn(combat, 1, settings);
        break;
      case "previous-round":
        suppressTurnCamera = true;
        try {
          await previousRoundStart(combat);
          await ensureNonDefeatedTurn(combat, 1, settings);
        } finally {
          suppressTurnCamera = false;
          followCurrentTurnCamera(combat, settings);
        }
        break;
      case "next-round":
        if (combat.started) {
          suppressTurnCamera = true;
          try {
            await combat.nextRound();
            await ensureNonDefeatedTurn(combat, 1, settings);
          } finally {
            suppressTurnCamera = false;
            followCurrentTurnCamera(combat, settings);
          }
        }
        break;
      default:
        return;
    }
  }

  function carouselWheelDirection(event, viewport, panel) {
    if (!viewport || !panel || event.ctrlKey) return 0;
    if (event.target?.closest?.(".dio-combat-carousel-controls, .dio-combat-carousel-context-menu, .dio-combat-carousel-inline-editor, .dio-combat-carousel-turn-timer-editor")) return 0;
    const rect = panel.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) return 0;
    const delta = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
    return Number.isFinite(delta) ? Math.sign(delta) : 0;
  }

  function onCarouselGapWheel(event) {
    const root = document.getElementById(ROOT_ID);
    if (!root || root.contains(event.target) || !event.target?.closest?.("#board")) return;
    const viewport = root.querySelector(".dio-combat-carousel-viewport");
    const panel = root.querySelector(".dio-combat-carousel-panel");
    const direction = carouselWheelDirection(event, viewport, panel);
    if (!direction) return;
    event.preventDefault();
    event.stopPropagation();
    scrollOnePortrait(viewport, direction);
  }

  function activateRootListeners(root, combat) {
    const viewport = root.querySelector(".dio-combat-carousel-viewport");
    const scrollbar = root.querySelector(".dio-combat-carousel-scrollbar");
    const thumb = scrollbar?.querySelector(".dio-combat-carousel-scrollbar-thumb");

    const editEconomy = async (control, operation, value) => {
      const menu = control.closest(".dio-combat-carousel-context-menu");
      if (!menu || document.getElementById(ROOT_ID) !== root || !game.user?.isActiveGM) return;
      const combatant = combatantById(combat, menu.dataset.combatantId);
      const key = menu.dataset.turnKey;
      try {
        await editActionEconomy(combat, combatant, key, control.dataset.economyKind, operation, value);
      } catch (error) {
        console.error(`${moduleId} | Combat Carousel manual economy edit failed`, error);
      } finally {
        if (menu.isConnected && combatTurnKey(combat) === key && game.user?.isActiveGM
          && combatantById(combat, menu.dataset.combatantId) === combatant) {
          const editor = menu.querySelector(".dio-combat-carousel-economy-editor");
          if (editor) editor.outerHTML = actionEconomyEditorMarkup(combatant, combat);
        } else menu.remove();
      }
    };
    root.addEventListener("change", event => {
      const control = event.target.closest?.("[data-economy-capacity]");
      if (!control) return;
      event.stopPropagation();
      void editEconomy(control, "capacity", control.valueAsNumber);
    });
    root.addEventListener("click", event => {
      const economyControl = event.target.closest?.("[data-economy-operation]");
      if (economyControl) {
        event.preventDefault();
        event.stopPropagation();
        if (!economyControl.disabled) void editEconomy(economyControl, economyControl.dataset.economyOperation);
        return;
      }
      if (event.target.closest?.("[data-economy-capacity]")) {
        event.stopPropagation();
        return;
      }
      const turnTimer = event.target.closest?.("[data-turn-timer]");
      if (turnTimer) {
        event.preventDefault();
        event.stopPropagation();
        if (game.user?.isGM) {
          const state = turnTimerState(combat);
          if (state?.key === combatTurnKey(combat)) sendTimerCommand(state.status === "waiting" ? "start" : "toggle", combat, state);
        }
        return;
      }
      const editable = event.target.closest?.("[data-carousel-edit][data-combatant-id]");
      if (editable) {
        event.preventDefault();
        event.stopPropagation();
        const combatant = combatantById(combat, editable.dataset.combatantId);
        if (combatant) beginNumericEdit(root, editable, combatant, combat, editable.dataset.carouselEdit);
        return;
      }

      const button = event.target.closest?.("[data-carousel-action]");
      if (button) {
        if (button.disabled || actionPending) return;
        event.preventDefault();
        event.stopPropagation();
        closeContextMenu(root);
        actionPending = true;
        void handleAction(button.dataset.carouselAction, button.dataset.combatantId, event, combat)
          .catch(error => {
            console.error(`${moduleId} | Combat Carousel action failed`, button.dataset.carouselAction, error);
          })
          .finally(() => { actionPending = false; });
        return;
      }

      const card = event.target.closest?.(".dio-combat-carousel-card[data-combatant-id]");
      if (!card) {
        if (!event.target.closest?.(".dio-combat-carousel-context-menu")) closeContextMenu(root);
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      closeContextMenu(root);
      const operation = event.shiftKey ? toggleCombatantTokenSelection : selectCombatantToken;
      void operation(card.dataset.combatantId, combat).then(changed => {
        if (changed) syncSceneSelection(root, combat);
      });
    });

    root.addEventListener("contextmenu", event => {
      const turnTimer = event.target.closest?.("[data-turn-timer]");
      if (turnTimer && game.user?.isGM) {
        event.preventDefault();
        event.stopPropagation();
        const state = turnTimerState(combat);
        if (state?.key === combatTurnKey(combat)) openTurnTimerEditor(root, turnTimer, combat, state);
        return;
      }
      if (event.target.closest?.(".dio-combat-carousel-context-menu")) return;
      const card = event.target.closest?.(".dio-combat-carousel-card[data-combatant-id]");
      if (!card) {
        closeContextMenu(root);
        return;
      }
      const combatant = combatantById(combat, card.dataset.combatantId);
      if (!combatant) return;
      event.preventDefault();
      event.stopPropagation();
      openContextMenu(root, card, combatant, combat);
    });

    root.addEventListener("dblclick", event => {
      if (event.target.closest?.("[data-carousel-action], [data-carousel-edit], .dio-combat-carousel-context-menu")) return;
      const card = event.target.closest?.(".dio-combat-carousel-card[data-combatant-id]");
      if (!card) return;
      event.preventDefault();
      event.stopPropagation();
      void panToCombatantToken(card.dataset.combatantId, combat);
    });

    root.addEventListener("wheel", event => {
      const direction = carouselWheelDirection(event, viewport, root.querySelector(".dio-combat-carousel-panel"));
      if (!direction) return;
      event.preventDefault();
      event.stopPropagation();
      // No throttle; consume the event even at the edge, including a short strip.
      scrollOnePortrait(viewport, direction);
    }, { passive: false });

    viewport?.addEventListener("scroll", () => {
      if (document.getElementById(ROOT_ID) !== root) return;
      scrollLeft = Math.max(0, Number(viewport.scrollLeft) || 0);
      syncScrollbar(root);
    }, { passive: true });

    scrollbar?.addEventListener("pointerdown", event => {
      if (!scrollbar.classList.contains("is-needed") || !viewport || !thumb) return;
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
        scrollLeft = viewport.scrollLeft;
        syncScrollbar(root);
      }

      const dragStartX = event.clientX;
      const dragStartScrollLeft = viewport.scrollLeft;
      const onPointerMove = moveEvent => {
        if (document.getElementById(ROOT_ID) !== root) return;
        const delta = moveEvent.clientX - dragStartX;
        const next = Math.min(maxScrollLeft, Math.max(0, dragStartScrollLeft + (delta / maxThumbTravel) * maxScrollLeft));
        viewport.scrollLeft = next;
        scrollLeft = next;
        syncScrollbar(root);
      };
      const onPointerUp = () => {
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerup", onPointerUp);
        window.removeEventListener("pointercancel", onPointerUp);
        if (document.getElementById(ROOT_ID) !== root) return;
        const targets = cardScrollTargets(viewport);
        if (targets.length) {
          const nearest = targets.reduce((best, value) => Math.abs(value - viewport.scrollLeft) < Math.abs(best - viewport.scrollLeft) ? value : best, targets[0]);
          const max = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
          viewport.scrollLeft = Math.min(max, Math.max(0, nearest));
          scrollLeft = viewport.scrollLeft;
          syncScrollbar(root);
        }
      };
      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", onPointerUp, { once: true });
      window.addEventListener("pointercancel", onPointerUp, { once: true });
    });
  }

  function markReady() {
    if (ready) return;
    ready = true;
    // Keep pointer-events:none on transparent gaps so clicks still reach the
    // scene. Capture only wheel events whose original target is the board.
    document.addEventListener("wheel", onCarouselGapWheel, { capture: true, passive: false });
    registerTimerSocket();
    // render() starts the ticker only for a running enabled encounter.
    scheduleRender();
  }

  return {
    ROOT_ID,
    settings: Object.freeze({
      enabled: ENABLED_SETTING,
      hideUiInZone: HIDE_UI_SETTING,
      savedRounds: SAVED_ROUNDS_SETTING,
      imageSource: IMAGE_SOURCE_SETTING,
      portraitSize: PORTRAIT_SIZE_SETTING,
      currentScale: CURRENT_SCALE_SETTING,
      currentBackdropColor: CURRENT_BACKDROP_COLOR_SETTING,
      participantHighlightColor: PARTICIPANT_HIGHLIGHT_COLOR_SETTING,
      showIndicatorValues: SHOW_INDICATOR_VALUES_SETTING,
      initiativePermissionLevel: INITIATIVE_PERMISSION_SETTING,
      cameraFollowGM: CAMERA_FOLLOW_GM_SETTING,
      cameraFollowPlayers: CAMERA_FOLLOW_PLAYERS_SETTING,
      cameraAvoidHiddenPlayers: CAMERA_AVOID_HIDDEN_PLAYERS_SETTING,
      legacyPlayerVisibilityMode: LEGACY_PLAYER_VISIBILITY_MODE_SETTING,
      hideNpcUntilTurn: HIDE_NPC_UNTIL_TURN_SETTING,
      hideUnseenUntilTurn: HIDE_UNSEEN_UNTIL_TURN_SETTING,
      skipDefeated: SKIP_DEFEATED_SETTING,
      turnTimerEnabled: TURN_TIMER_ENABLED_SETTING,
      turnTimerSeconds: TURN_TIMER_SECONDS_SETTING,
      turnTimerSize: TURN_TIMER_SIZE_SETTING,
      turnTimerColor: TURN_TIMER_COLOR_SETTING,
      turnTimerFontColor: TURN_TIMER_FONT_COLOR_SETTING,
      turnTimerFontSize: TURN_TIMER_FONT_SIZE_SETTING,
      turnStartText: TURN_START_TEXT_SETTING,
      turnNotificationAlignment: TURN_NOTIFICATION_ALIGNMENT_SETTING,
      turnNotificationPermissionLevel: TURN_NOTIFICATION_PERMISSION_SETTING,
      nextTurnText: NEXT_TURN_TEXT_SETTING
    }),
    defaults: DEFAULTS,
    ready: markReady,
    render: scheduleRender,
    syncPause: syncTurnTimerGamePause,
    beginInteractionHold,
    endInteractionHold,
    beginRequestHold,
    endRequestHold,
    syncSelection: syncSceneSelection,
    onActivityUsed,
    onUpdateCombat,
    onDeleteCombat,
    refreshForActor: actor => {
      const combat = currentCombatForCanvas();
      if (!actor || !combatTurnOrder(combat).some(entry => sameCarouselActor(combatantActor(entry), actor))) return false;
      scheduleRender();
      return true;
    },
    remove
  };
}
