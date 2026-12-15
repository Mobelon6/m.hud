// Owns the client-local clock used to advance Foundry world time outside combat.
// The entry module routes hooks and settings changes into this lifecycle.
export function createCalendarSync({ moduleId, setting, option, moduleSetting, collectionContents }) {
  let timer = null;
  let lastMs = 0;
  let remainder = 0;
  let busy = false;
  let running = false;
  let externalBlock = null;

  function enabled() {
    return Boolean(moduleSetting(setting, false));
  }

  function authority() {
    const current = game?.user;
    if (!current?.active || !current?.isGM) return false;
    // Use Core's election (including its GM/assistant preference).
    return game.users?.activeGM?.id === current.id;
  }

  // Only query documented, synchronous provider status. Never start, stop
  // or configure another module's clock. A display-only calendar is fine.
  function externalClockBlock() {
    const sc = game.modules?.get?.("foundryvtt-simple-calendar")?.active;
    const bridge = game.modules?.get?.("foundryvtt-simple-calendar-compat")?.active;
    if (!sc && !bridge) return null;
    // The bridge documents a minimal {started:boolean} result; the original
    // Simple Calendar additionally exposes stopped and paused.
    try {
      const status = globalThis.SimpleCalendar?.api?.clockStatus?.();
      if (status?.started === true || status?.paused === true) return "external-active";
      if (status?.started === false && status?.paused !== true
        && (status.stopped === true || (bridge && !sc && status.stopped === undefined))) return null;
    } catch (_error) {}
    return "external-unknown";
  }

  function canRun() {
    if (!enabled() || !authority() || game?.paused) return false;
    const block = externalClockBlock();
    if (block !== externalBlock) {
      externalBlock = block;
      if (block) console.warn(`${moduleId} | Calendar real-time synchronization suspended: ${block}. Use only one automatic world-time clock.`);
    }
    if (block) return false;
    // World time is global; the tracker can be viewing another encounter.
    return !collectionContents(game?.combats).some(combat => combat?.active && combat.started)
      && !(game?.combat?.active !== false && game?.combat?.started);
  }

  function nowMs() {
    const serverTime = Number(game?.time?.serverTime);
    return Number.isFinite(serverTime) && serverTime > 0 ? serverTime : Date.now();
  }

  function resetAnchor() {
    lastMs = nowMs();
    remainder = 0;
    running = canRun();
  }

  async function tick() {
    if (timer == null) return;
    const now = nowMs();
    const eligible = canRun();
    if (!eligible || !running || !lastMs || now < lastMs) {
      // Do not charge a new GM for time before election, or catch up
      // a blocked interval after combat, pause or a clock correction.
      lastMs = now;
      remainder = 0;
      running = eligible;
      return;
    }
    if (busy) return;
    const elapsed = (now - lastMs) / 1000;
    lastMs = now;
    remainder += elapsed;
    const wholeSeconds = Math.floor(remainder);
    if (wholeSeconds < 1) return;
    remainder -= wholeSeconds;
    busy = true;
    try {
      await game.time.advance(wholeSeconds, { [option]: true });
    } catch (error) {
      // A rejected request is not proof that the server did not commit.
      // Do not replay an ambiguous write or restore pre-pause elapsed time.
      console.warn(`${moduleId} | Failed to synchronize calendar clock with real time`, error);
    } finally {
      busy = false;
    }
  }

  function stop() {
    if (timer != null) clearInterval(timer);
    timer = null;
    lastMs = 0;
    remainder = 0;
    running = false;
    externalBlock = null;
    // An in-flight native advance cannot be cancelled by stopping this clock.
    // Keep its lock until settlement, including across disable/enable.
  }

  function start() {
    stop();
    if (!enabled()) return;
    resetAnchor();
    timer = setInterval(() => { void tick(); }, 1000);
  }

  function onSettingChanged(value) {
    if (value) start();
    else stop();
  }

  return Object.freeze({ resetAnchor, start, onSettingChanged });
}
