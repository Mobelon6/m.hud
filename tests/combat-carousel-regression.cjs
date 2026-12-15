'use strict';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const root = path.resolve(__dirname, '..');
const main = fs.readFileSync(path.join(root, 'scripts', 'main.js'), 'utf8');
const carousel = fs.readFileSync(path.join(root, 'scripts', 'combat-carousel', 'index.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'styles', 'hud.css'), 'utf8');
const ru = JSON.parse(fs.readFileSync(path.join(root, 'lang', 'ru.json'), 'utf8'));

// Dedicated subsystem and settings.
assert.match(main, /createCombatCarouselSubsystem/);
for (const key of [
  'combatCarouselEnabled',
  'combatCarouselHideUiInZone',
  'combatCarouselSavedRounds',
  'combatCarouselImageSource',
  'combatCarouselPortraitSize',
  'combatCarouselCurrentTurnScale',
  'combatCarouselCurrentTurnBackdropColor',
  'combatCarouselParticipantHighlightColor',
  'combatCarouselShowInitiativeToPlayers',
  'combatCarouselInitiativePermissionLevel',
  'combatCarouselCameraFollowGM',
  'combatCarouselCameraFollowPlayers',
  'combatCarouselCameraAvoidHiddenPlayers',
  'combatCarouselPlayerVisibilityMode',
  'combatCarouselHideNpcUntilTurn',
  'combatCarouselHideUnseenUntilTurn',
  'combatCarouselSkipDefeated',
  'combatCarouselTurnTimerEnabled',
  'combatCarouselTurnTimerSeconds',
  'combatCarouselTurnTimerSize',
  'combatCarouselTurnTimerColor',
  'combatCarouselTurnTimerFontColor',
  'combatCarouselTurnTimerFontSize',
  'combatCarouselTurnStartNotificationText',
  'combatCarouselTurnNotificationAlignment',
  'combatCarouselTurnNotificationPermissionLevel',
  'combatCarouselNextTurnNotificationText'
]) assert.ok(carousel.includes(key), `${key} must remain owned by Combat Carousel`);
assert.match(main, /game\.settings\.registerMenu\(MODULE_ID, "combatCarouselMenu"/);
assert.strictEqual(ru.DIOHUD.Settings.CombatCarousel.ImageSource.Portrait, 'Портрет');
assert.strictEqual(ru.DIOHUD.Settings.CombatCarousel.ImageSource.Token, 'Токен');


// Carousel can be disabled, can temporarily hide Foundry UI elements intersecting its own screen area, and restores UI on removal.
assert.match(carousel, /enabled: Boolean\(setting\(ENABLED_SETTING/);
assert.match(carousel, /hideUiInZone: Boolean\(setting\(HIDE_UI_SETTING/);
assert.match(carousel, /function applyUiZone\(root, enabled\)/);
assert.match(carousel, /function restoreUiZone\(\)/);
assert.match(carousel, /element\.style\.visibility = "hidden"/);
assert.match(carousel, /function carouselCollisionRect\(root\)/);
assert.match(carousel, /function uiCollisionTargets\(\)/);
assert.match(carousel, /function remove\(\{ clearHistory = false, keepTimer = false \} = \{\}\)[\s\S]*?restoreUiZone\(\)/);

// The requested number of recent rounds is retained as runtime carousel history, including snapshots of prior rounds.
assert.match(carousel, /savedRounds: Math\.round\(clampNumber\(setting\(SAVED_ROUNDS_SETTING/);
assert.match(carousel, /const roundHistory = new Map\(\)/);
assert.match(carousel, /function rememberRound\(combat, turns, savedRounds, settings\)/);
assert.match(carousel, /function historicalRoundEntries\(combat, turns, savedRounds, settings\)/);
assert.match(main, /range: \{ min: 1, max: 10, step: 1 \}[\s\S]*?default: combatCarousel\.defaults\.savedRounds/);

// 9:16 image cards use cover rather than stretching.
assert.match(carousel, /const baseHeight = baseWidth \* \(16 \/ 9\)/);
assert.match(css, /#dio-combat-carousel-root \.dio-combat-carousel-portrait img[\s\S]*?object-fit: cover/);

// Per-user Foundry UI scale is applied after the configured portrait percentage.
assert.match(carousel, /coreUIScale\?\.\(\)/);
assert.match(carousel, /72 \* \(settings\.portraitSize \/ 100\) \* uiScale/);

// Current turn has independent scale and a highlight applied only to the active card; hover/scene selection use a separate color.
assert.match(carousel, /currentWidth = baseWidth \* settings\.currentScale/);
assert.match(css, /\.dio-combat-carousel-card\.is-current \.dio-combat-carousel-portrait-stage::after[\s\S]*?--dio-combat-carousel-current-highlight-color/);
assert.match(css, /\.dio-combat-carousel-card:hover \.dio-combat-carousel-portrait[\s\S]*?--dio-combat-carousel-participant-highlight-color/);
assert.match(css, /\.dio-combat-carousel-card\.is-scene-selected \.dio-combat-carousel-portrait/);
assert.doesNotMatch(carousel, /dio-combat-carousel-card-backdrop/, 'current-turn color must not create colored backdrops for every portrait');
assert.strictEqual(ru.DIOHUD.Settings.CombatCarousel.CurrentBackdropColor.Name, 'Выделение текущего участника');
assert.strictEqual(ru.DIOHUD.Settings.CombatCarousel.ParticipantHighlightColor.Name, 'Цвет выделения участников');
assert.match(css, /\.dio-combat-carousel-strip \{[\s\S]*?align-items: flex-start/, 'portrait row must align at the top edge');
assert.match(css, /\.dio-combat-carousel-card\.is-current \.dio-combat-carousel-portrait-stage[\s\S]*?transform: scale\(var\(--dio-combat-carousel-current-scale/, 'current portrait scale must be visual rather than changing row layout');
assert.match(carousel, /const currentLift = currentExtraHeight \* 0\.25/, 'current turn portrait should send only one quarter of the protruding height above the row');
assert.match(css, /\.dio-combat-carousel-card\.is-current \.dio-combat-carousel-portrait-stage[\s\S]*?top: calc\(var\(--dio-combat-carousel-current-lift/, 'current portrait should be lifted upward independently from its scale');
assert.match(css, /\.dio-combat-carousel-card\.is-current > \.dio-combat-carousel-initiative-value-slot[\s\S]*?current-bottom-overhang/, 'footer values must follow only the remaining bottom overhang');
assert.match(css, /\.dio-combat-carousel-turn-timer \{[\s\S]*?top: calc\(var\(--dio-combat-carousel-card-height, 128px\) \+ var\(--dio-combat-carousel-footer-height, 18px\) \+ var\(--dio-combat-carousel-current-bottom-overhang, 0px\) \+ 6px\)/, 'turn timer must be anchored to the lower edge of the current card including its bottom overhang');
assert.match(css, /\.dio-combat-carousel-panel::after[\s\S]*?height: calc\(var\(--dio-combat-carousel-card-height/, 'shared carousel backing must use normal portrait height rather than current-turn height');
assert.match(css, /#dio-combat-carousel-root \.dio-combat-carousel-panel \{[\s\S]*?pointer-events:\s*none/, 'transparent carousel panel must not capture scene clicks');
assert.match(css, /#dio-combat-carousel-root \.dio-combat-carousel-viewport \{[\s\S]*?pointer-events:\s*none/, 'transparent carousel viewport must not capture scene clicks');
assert.match(css, /#dio-combat-carousel-root \.dio-combat-carousel-strip \{[\s\S]*?pointer-events:\s*none/, 'transparent carousel strip must not capture scene clicks');
assert.match(css, /#dio-combat-carousel-root \.dio-combat-carousel-card \{[\s\S]*?pointer-events:\s*auto/, 'visible carousel cards must remain interactive');

// Pre-combat initiative button uses DnD5e's dialog callback and supports GM Shift delegation.
assert.match(carousel, /data-carousel-action="initiative"/);
assert.match(carousel, /const canRoll = combatantCanRollInitiative\(combatant\) && \(!combat\?\.started \|\| \(!future && !hasInitiative\)\)/, 'running combat must show the initiative button only on live participants whose initiative is unset');
assert.match(carousel, /if \(combat\?\.started && hasInitiative\) return;[\s\S]*?rollCombatantInitiative\(combatant, combat, event, \{ allowStarted: true \}\)/, 'the normal initiative action must work for missing initiative during an already-started combat without rerolling set initiative');
assert.match(carousel, /game\.user\?\.isGM && event\?\.shiftKey/);
assert.match(carousel, /requestRemoteOwnerRoll\?\.\(owner, target, \{ kind: "initiative", combatId: combat\.id, combatantId: combatant\.id \}\)/);
assert.match(main, /case "initiative":[\s\S]*?rollInitiative\(actor, token, null, \{ target: \{ actor, token, tokenDocument \} \}\)/);

// Running combat keeps Core initiative order stable so already-acted cards remain left of the current turn,
// and appends one full preview of the next round instead of ending in empty center-padding space.
assert.match(carousel, /function roundCombatEntries\(combat, turns, settings\)/);
assert.match(carousel, /return \[\{ type: "round", round \}, \.\.\.visibleEntries\];/);
assert.match(carousel, /function futureRoundEntries\(combat, turns, settings\)[\s\S]*?Number\(combat\?\.round\)[\s\S]*?\+ 1/);
assert.match(carousel, /\.\.\.entries,[\s\S]*?\.\.\.futureRoundEntries\(combat, turns, settings\)/);
assert.match(carousel, /futureCombatant/);
assert.doesNotMatch(carousel, /currentAndUpcoming|wrapped/, 'live order must not rotate around the active combatant');
assert.match(carousel, /const preserved = Math\.min\(scrollLeft, maxScrollLeft\)/);
assert.doesNotMatch(carousel, /behavior:\s*["']smooth["']/, 'carousel scrolling must be discrete rather than smoothly animated');
assert.match(carousel, /viewport\.scrollLeft = target;/);
for (const call of ['nextTurn', 'previousTurn', 'nextRound', 'previousRound', 'startCombat']) {
  assert.match(carousel, new RegExp(`combat\\.${call}\\(\\)`));
}
assert.match(carousel, /data-carousel-action=\"end-combat\"/);
assert.match(carousel, /case \"end-combat\":[\s\S]*?await combat\.delete\(\)/, 'end control must delete the encounter both before and after start');
assert.doesNotMatch(carousel, /combat\.resetAll\(\{ updateTurn: true \}\)/, 'carousel end control must no longer merely reset initiative');
assert.match(carousel, /function rewindToRoundStart\(combat\)[\s\S]*?combat\.previousTurn\(\)/);
assert.doesNotMatch(carousel, /combat\.update\(\{\s*turn:/, 'round navigation must use public Combat navigation so Core time bookkeeping is preserved');

// Initiative underlay has an explicit square size so Foundry button height rules cannot turn it into a rounded rectangle.
assert.match(css, /\.dio-combat-carousel-initiative[\s\S]*?width: 54%;[\s\S]*?height: calc\(var\(--dio-combat-carousel-card-width, 72px\) \* \.54\)[\s\S]*?border-radius: 999px/);
assert.match(css, /\.dio-combat-carousel-initiative\.has-initiative[\s\S]*?opacity: \.34/, 'rolled initiative must make the pre-combat roll button more transparent');

// The custom scrollbar is rendered before the viewport, therefore visually above the portrait row.
assert.match(carousel, /<div class="dio-combat-carousel-scrollbar"[\s\S]*?<div class="dio-combat-carousel-viewport">/);
assert.match(css, /\.dio-combat-carousel-scrollbar \{[\s\S]*?height: var\(--dio-combat-carousel-scrollbar-height[\s\S]*?margin: 0 6px var\(--dio-combat-carousel-scrollbar-gap/);

// Large encounters scroll by portrait positions and expose a custom draggable scrollbar.
assert.match(carousel, /function cardScrollTargets\(/);
assert.match(carousel, /function scrollOnePortrait\(/);
assert.match(carousel, /root\.addEventListener\("wheel"[\s\S]*?scrollOnePortrait\(viewport, direction\)/);
assert.doesNotMatch(carousel, /wheelLocked|setTimeout\(\(\) => \{ wheelLocked/, 'wheel navigation must have no time-based throttle between cell steps');
assert.match(carousel, /dio-combat-carousel-scrollbar-thumb/);
assert.match(css, /\.dio-combat-carousel-scrollbar\.is-needed/);
assert.match(carousel, /existingRoot && lastRenderSignature === renderSignature[\s\S]*?card\.replaceChildren[\s\S]*?viewport\.scrollLeft = target;/, 'unchanged carousel structure must patch fixed card slots in place and move by a discrete cell step');
assert.match(carousel, /document\.getElementById\(ROOT_ID\)\?\.remove\(\);[\s\S]*?document\.createElement\("div"\)/, 'structural renders still replace the listener root');
assert.match(carousel, /actionPending/, 'carousel actions must be serialized against double activation');

// Portrait interaction mirrors scene selection: LMB controls the Token, double-LMB pans the camera, and controlToken rerenders the highlight.
assert.match(carousel, /for \(const other of canvas\?\.tokens\?\.controlled \?\? \[\]\)[\s\S]*?other\.release\?\.\(\{ renderSidebar: false \}\)/);
assert.match(carousel, /token\.control\?\.\(\{ releaseOthers: false, pan: false, renderSidebar: true \}\)/);
assert.match(carousel, /root\.addEventListener\(\"dblclick\"[\s\S]*?panToCombatantToken/);
assert.match(carousel, /canvas\.animatePan\(\{ x: center\.x, y: center\.y, duration: 220 \}\)/);
assert.match(main, /function onHudTokenControl\([\s\S]*?combatCarousel\?\.syncSelection\?\.\(\)/);
assert.match(main, /Hooks\.on\("controlToken", onHudTokenControl\)/);
assert.match(carousel, /onExplicitTokenSelection\?\.\(token, true\)/);
assert.match(carousel, /syncSelection: syncSceneSelection/);

// Only the left edge keeps centering clearance. The right edge is minimal because the next-round preview
// provides real carousel cells after the current round rather than an empty padding tail.
assert.match(carousel, /const centerPadLeft = combat\.started/);
assert.match(carousel, /const centerPadRight = 4 \* uiScale/);
assert.match(css, /--dio-combat-carousel-center-pad-left/);
assert.match(css, /--dio-combat-carousel-center-pad-right/);
assert.match(carousel, /card\.offsetLeft - Math\.max\(0, \(viewport\.clientWidth - card\.offsetWidth\) \/ 2\)/);
assert.match(carousel, /const contentSpan = first && last/);

// Player privacy/permissions: hidden combatants are filtered and non-owners cannot roll other actors.
assert.match(carousel, /combatant\.visible === false/);
assert.match(carousel, /combatant\.hidden !== true/);
assert.match(carousel, /return Boolean\(actor\.isOwner\)/);
assert.match(carousel, /function combatantVisibleInCarousel\(combatant, combat, turns, settings\)/);
assert.match(carousel, /settings\?\.hideNpcUntilTurn[\s\S]*?combatant\?\.isNPC === true/);
assert.match(carousel, /settings\?\.hideUnseenUntilTurn[\s\S]*?!combatantSeenByPlayer/);
assert.match(carousel, /token\.isVisible !== false/);
assert.strictEqual(ru.DIOHUD.Settings.CombatCarousel.HideNpcUntilTurn.Name, 'Скрывать NPC до их инициативы');
assert.strictEqual(ru.DIOHUD.Settings.CombatCarousel.HideUnseenUntilTurn.Name, 'Скрывать невидимых игроку участников до их инициативы');
assert.doesNotMatch(main, /subsystemSettingsSelectMarkup\(keys\.playerVisibilityMode/, 'legacy visibility mode must no longer be rendered as a dropdown');
assert.match(main, /subsystemSettingsCheckboxMarkup\(keys\.hideNpcUntilTurn/);
assert.match(main, /subsystemSettingsCheckboxMarkup\(keys\.hideUnseenUntilTurn/);

// Numeric indicator values are shown only when allowed by the carousel setting and Actor ownership.
assert.match(carousel, /function canViewIndicatorValues\(combatant, settings\)/);
assert.match(carousel, /actorUserPermissionLevel\(actor\) >= ownershipLevelValue/);
assert.match(carousel, /dio-combat-carousel-initiative-value-slot/);
assert.match(carousel, /const canViewValues = canViewIndicatorValues\(combatant, settings\)/);
assert.match(carousel, /resourceShieldMarkup\(data\.ac, shieldColor, canViewValues\)/);
assert.strictEqual(ru.DIOHUD.Settings.CombatCarousel.ShowIndicatorValues.Name, 'Показывать значения индикаторов');
assert.strictEqual(ru.DIOHUD.Settings.CombatCarousel.InitiativePermissionLevel.Limited, 'Ограниченно');

// Every portrait reuses the multi-token resource visual language: damage fill, double HP ring, Temp HP orbit, and hover AC shield.
assert.match(carousel, /function resourceDamageColor\(ratio\)/);
assert.match(carousel, /dio-combat-carousel-resource-damage/);
assert.match(carousel, /dio-combat-carousel-resource-hp-ring/);
assert.match(carousel, /dio-combat-carousel-resource-temp-value/);
assert.match(carousel, /dio-combat-carousel-resource-shield-inner/);
assert.match(css, /\.dio-combat-carousel-resource-hp-ring::after[\s\S]*?border: 1\.8px solid #6D4B27/);
assert.match(carousel, /dio-combat-carousel-resource-temp-backdrop/);
assert.match(css, /\.dio-combat-carousel-resource-temp-backdrop[\s\S]*?background: #556DA5/);
assert.match(css, /\.dio-combat-carousel-resource-overlay \{[\s\S]*?z-index: 30/, 'resource overlay must render above the current-turn highlight');
assert.match(carousel, /const economyClearance = currentLift \+ \(\(economyIconSize \+ \(5 \* uiScale\)\) \* settings\.currentScale\);[\s\S]*?const topClearance = Math\.max\(8 \* uiScale, baseWidth \* 0\.28 \* settings\.currentScale, currentLift \+ \(6 \* uiScale\), economyClearance\)/, 'scroll viewport must reserve enough top space for the scaled HP ring, action-economy dice, and the lifted current portrait');
assert.match(carousel, /const timerClearance = combat\.started[\s\S]*?currentBottomOverhang \+ timerSizePx \+ \(10 \* uiScale\)[\s\S]*?const bottomClearance = Math\.max\(6 \* uiScale, baseWidth \* 0\.22 \* settings\.currentScale, timerClearance\)/, 'scroll viewport must reserve enough bottom space for TempHP, the current bottom overhang, and the turn timer');
assert.match(css, /\.dio-combat-carousel-card\.is-current \.dio-combat-carousel-portrait-stage::after \{[\s\S]*?z-index: 12/, 'current-turn highlight must remain below resource values');

assert.match(css, /\.dio-combat-carousel-resource-temp-backdrop[\s\S]*?width: var\(--dio-carousel-temp-size\);[\s\S]*?height: var\(--dio-carousel-temp-size\)/, 'Temp HP backdrop must remain circular');
assert.match(css, /\.dio-combat-carousel-resource-temp-value[\s\S]*?transform: translate\(-50%, calc\(-50% \+ var\(--dio-carousel-hp-ring-mid-radius\)\)\)/, 'Temp HP must sit vertically below current HP on the same axis');
assert.match(css, /\.dio-combat-carousel-resource-damage[\s\S]*?mask-image: radial-gradient[\s\S]*?--dio-carousel-hp-ring-radius/, 'damage overlay must cut out the interior of the current-HP double ring');
assert.doesNotMatch(carousel, /dio-combat-carousel-resource-max-hp|fa-solid fa-heart/, 'carousel must not render maximum HP or a heart underlay');
assert.match(css, /\.dio-combat-carousel-card:hover \.dio-combat-carousel-resource-ac/);

// Resource geometry reaches the portrait edges at full/empty HP; TempHP exists only when positive; damage uses the canonical multi-token opacity and occupies only the area below the HP line.
assert.match(carousel, /const markerPercent = damagePercent;/, 'HP marker center must reach exactly 0% and 100% at max/min HP');
assert.match(carousel, /const showTemp = data\.temp > 0;/, 'Temp HP UI must exist only when Temp HP is positive');
assert.match(carousel, /if \(clamped >= 1\) return "rgba\(244, 26, 26, 0\)";[\s\S]*?const alpha = 0\.30 \+ \(0\.50 \* progress\);/, 'damage opacity must match the multi-token sector formula');
assert.match(css, /\.dio-combat-carousel-resource-damage \{[\s\S]*?top: var\(--dio-carousel-hp-y,[\s\S]*?bottom: 0;[\s\S]*?background: var\(--dio-carousel-damage-color/, 'damage overlay must begin at the HP line and fill below it');
assert.match(css, /\.dio-combat-carousel-controls \{[\s\S]*?margin-top: var\(--dio-combat-carousel-controls-top/,
  'side controls must be vertically centered against the normal portrait row');
assert.match(css, /\.dio-combat-carousel-strip \{[\s\S]*?padding: var\(--dio-combat-carousel-top-clearance/,
  'portrait row top spacing must be limited to the resource ring clearance');

// GM can edit current HP, Temp HP, and initiative directly from the carousel.
assert.match(carousel, /data-carousel-edit="hp"/);
assert.match(carousel, /data-carousel-edit="temp"/);
assert.match(carousel, /data-carousel-edit="initiative"/);
assert.match(carousel, /system\.attributes\.hp\.value/);
assert.match(carousel, /system\.attributes\.hp\.temp/);
assert.match(carousel, /combatant\.update\(\{ initiative: value \}\)/);

// RMB opens the portrait menu; Shift+LMB toggles the real canvas Token selection used by multi-token HUD.
assert.match(carousel, /root\.addEventListener\("contextmenu"/);
assert.match(carousel, /data-carousel-action="remove-combatant"/);
assert.match(carousel, /data-carousel-action="reroll-initiative"/);
assert.match(carousel, /event\.shiftKey \? toggleCombatantTokenSelection : selectCombatantToken/);
assert.match(carousel, /token\.release\?\.\(\{ renderSidebar: true \}\)/);
assert.match(carousel, /releaseOthers: false, pan: false, renderSidebar: true/);

// Round dividers reserve enough fixed horizontal clearance that the visually scaled current portrait cannot cover them.
assert.match(carousel, /const dividerClearance = currentOverhangX \+ \(4 \* uiScale\)/);
assert.match(css, /\.dio-combat-carousel-round-divider \{[\s\S]*?margin-inline: var\(--dio-combat-carousel-divider-clearance/);
assert.match(carousel, /const dividerOffsetY = \(\(panelTopPadding \+ scrollbarSlot \+ \(4 \* uiScale\)\) - topClearance\) \/ 2/);
assert.match(css, /\.dio-combat-carousel-round-divider \{[\s\S]*?align-self: flex-start[\s\S]*?height: calc\(var\(--dio-combat-carousel-card-height, 128px\) \+ var\(--dio-combat-carousel-footer-height, 18px\)\)[\s\S]*?transform: translateY\(var\(--dio-combat-carousel-divider-offset-y/, 'round dividers must align to the shared backing axis instead of stretching with timer clearance');

// Optional turn-camera following uses the public Token visibility state to avoid revealing unseen combatants when requested.
assert.match(carousel, /function followCurrentTurnCamera\(combat, settings\)/);
assert.match(carousel, /settings\.cameraFollowGM/);
assert.match(carousel, /settings\.cameraFollowPlayers/);
assert.match(carousel, /settings\.cameraAvoidHiddenPlayers/);
assert.match(carousel, /token\.isVisible === false/);
assert.match(carousel, /canvas\.animatePan/);

// 0-HP combatants receive a diagonal defeated mark, and carousel navigation can skip them without mutating their Combatant defeated flag.
assert.match(carousel, /function combatantDefeatedByHp\(combatant\)/);
assert.match(carousel, /dio-combat-carousel-defeated-mark/);
assert.match(css, /\.dio-combat-carousel-defeated-mark[\s\S]*?linear-gradient\(to bottom right[\s\S]*?linear-gradient\(to top right/);
assert.match(css, /\.dio-combat-carousel-card\.is-defeated \.dio-combat-carousel-portrait,[\s\S]*?opacity: \.52/, '0-HP combatants must be semi-transparent in addition to the defeated mark');
assert.match(carousel, /function ensureNonDefeatedTurn\(combat, direction, settings\)/);
assert.match(carousel, /settings\?\.skipDefeated/);
assert.doesNotMatch(carousel, /combatant\.update\(\{\s*defeated:/, '0-HP skip must not mutate Foundry defeated state');
assert.strictEqual(ru.DIOHUD.Settings.CombatCarousel.SkipDefeated.Name, 'Пропускать побеждённых (при 0 HP)');

// Turn notifications are player-local: assigned profile characters always qualify, otherwise the configured Actor ownership threshold applies; GMs do not qualify by ownership.
assert.match(carousel, /turnTimerEnabled: Boolean\(setting\(TURN_TIMER_ENABLED_SETTING/);
assert.match(carousel, /function combatantMatchesAssignedCharacter\(combatant, user = game\.user\)/);
assert.match(carousel, /sameCarouselActor\(user\?\.character, combatantActor\(combatant\)\)/);
assert.match(carousel, /function userMayReceiveTurnNotification\(combatant, settings, user = game\.user\)/);
assert.match(carousel, /if \(!combatant \|\| !user\) return false/);
assert.match(carousel, /combatantMatchesAssignedCharacter\(combatant, user\)\) return true/);
assert.match(carousel, /if \(user\.isGM\) return false/);
assert.match(carousel, /settings\?\.turnNotificationPermissionLevel/);
assert.match(carousel, /actor\.testUserPermission\?\.\(user, required\)/);
assert.match(main, /subsystemSettingsCheckboxMarkup\(keys\.turnTimerEnabled/);
assert.match(main, /subsystemSettingsSelectMarkup\(keys\.turnNotificationPermissionLevel/);
assert.strictEqual(ru.DIOHUD.Settings.CombatCarousel.TurnTimerEnabled.Name, 'Включить таймер');
assert.strictEqual(ru.DIOHUD.Settings.CombatCarousel.TurnNotificationPermissionLevel.Name, 'Уровень прав уведомлений о следующем/текущем ходе');

// Turn timer: one authoritative active-GM clock is stored as sparse Combat flag state rather than document writes every second.
assert.match(carousel, /const TURN_TIMER_FLAG = "combatCarouselTurnTimer"/);
assert.match(carousel, /function turnTimerEnabled\(settings\)/);
assert.match(carousel, /if \(!current \|\| !combat\?\.started \|\| !turnTimerEnabled\(settings\)\) return ""/);
assert.match(carousel, /if \(!combat\?\.started \|\| !settings\.enabled \|\| !turnTimerEnabled\(settings\)\) \{\s*stopTimerTicker\(\);\s*syncTurnNotices\(combat, settings\);\s*return;/);
assert.match(carousel, /function expireTurnTimer\(combat, settings, state\)[\s\S]*?const latest = carouselSettings\(\)[\s\S]*?!latest\.enabled \|\| !turnTimerEnabled\(latest\)/);
assert.match(carousel, /function timerRemainingMs\(state/);
assert.match(carousel, /game\.time\?\.serverTime/);
assert.match(carousel, /setInterval\(timerTick, 100\)/);
assert.match(carousel, /game\.user\?\.isActiveGM/);
assert.match(carousel, /flags\.\$\{moduleId\}\.\$\{TURN_TIMER_FLAG\}/);
assert.match(carousel, /TURN_TIMER_SOCKET_TYPE/);
assert.match(carousel, /sendTimerCommand\("start"/);
assert.match(carousel, /function activePlayerOwnerForCombatant\(combatant\)/);
assert.match(carousel, /const autoStart = !activePlayerOwner && !game\.paused/);
assert.match(carousel, /status: autoStart \? "running" : "waiting"/);
assert.match(carousel, /const shouldAutoStart = !activePlayerOwner && !game\.paused/);
assert.match(carousel, /function syncTurnTimerGamePause\(paused\)/);
assert.match(carousel, /remainingMs: timerRemainingMs\(state, now\)[\s\S]*?status: "paused"[\s\S]*?pausedByGame: true/);
assert.match(carousel, /state\.status === "paused" && state\.pausedByGame[\s\S]*?status: interactionHoldIds\(state\)\.length \? "paused" : "running"/);
assert.match(main, /Hooks\.on\("pauseGame", paused => \{[\s\S]*?combatCarousel\?\.syncPause\?\.\(Boolean\(paused\)\)/);
assert.match(main, /Hooks\.on\("userConnected", user => \{[\s\S]*?calendarSync\.resetAnchor\(\);[\s\S]*?combatCarousel\?\.render\(\);\s*\}\)/);
assert.match(carousel, /function expireTurnTimer\(combat, settings, state\)[\s\S]*?await stepCombatTurn\(combat, 1, latest\)/, 'timer expiry must advance through the same public turn-navigation path using fresh settings');
assert.match(carousel, /dio-combat-carousel-turn-timer/);
assert.match(css, /\.dio-combat-carousel-turn-timer::before[\s\S]*?border: calc\(var\(--dio-carousel-timer-outer\) \* 2\)/, 'inner timer ring must be twice the outer ring thickness');
assert.match(css, /\.dio-combat-carousel-turn-timer\.is-gm:hover[\s\S]*?opacity: \.30/);
assert.match(css, /\.dio-combat-carousel-turn-timer\.is-paused[\s\S]*?opacity: \.70/);
assert.match(carousel, /openTurnTimerEditor/);
assert.match(carousel, /sendTimerCommand\("begin-edit"/);
assert.match(carousel, /sendTimerCommand\("set-resume"/);
assert.match(main, /subsystemSettingsTextareaMarkup\(keys\.turnStartText/);
assert.match(main, /subsystemSettingsTextareaMarkup\(keys\.nextTurnText/);
assert.match(main, /TurnNotificationAlignment\.Left/);
assert.match(css, /\.dio-combat-carousel-turn-notice-panel::before[\s\S]*?radial-gradient\(ellipse at center/);
assert.match(css, /\.dio-combat-carousel-turn-notice-confirm/);
assert.strictEqual(ru.DIOHUD.Settings.CombatCarousel.TurnTimerSeconds.Name, 'Значение таймера хода');
assert.strictEqual(ru.DIOHUD.Settings.CombatCarousel.TurnStartText.Name, 'Текст уведомления о начале хода');
assert.strictEqual(ru.DIOHUD.Settings.CombatCarousel.NextTurnText.Name, 'Текст уведомления следующего хода');

// HP/AC changes cause a live carousel refresh rather than waiting for combat navigation.
assert.match(main, /system\.attributes\.hp[\s\S]*?combatCarousel\.render\(\)/);
assert.match(main, /system\.attributes\.ac[\s\S]*?combatCarousel\.render\(\)/);

console.log('PASS: combat-carousel-regression.cjs');
