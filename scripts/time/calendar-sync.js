// Owns the client-local clock used to advance Foundry world time outside combat.
// The entry module routes hooks and settings changes into this lifecycle.
export function createCalendarSync({ moduleId, setting, option, moduleSetting, collectionContents }) {
  let timer = null;
  let lastMs = 0;
  let remainder = 0;
  let busy = false;

  function enabled() {
    return Boolean(moduleSetting(setting, false));
  }

  function authority() {
    const current = game?.user;
    if (!current?.active || !current?.isGM) return false;
    const activeGms = collectionContents(game?.users)
      .filter(user => user?.active && user?.isGM)
      .sort((a, b) => String(a?.id ?? "").localeCompare(String(b?.id ?? "")));
    return Boolean(activeGms.length && String(activeGms[0]?.id ?? "") === String(current.id ?? ""));
  }

  function nowMs() {
    const serverTime = Number(game?.time?.serverTime);
    return Number.isFinite(serverTime) && serverTime > 0 ? serverTime : Date.now();
  }

  function resetAnchor() {
    lastMs = nowMs();
    remainder = 0;
  }

  async function tick() {
    const now = nowMs();
    if (!enabled() || !authority() || game?.paused || game?.combat?.started) {
      lastMs = now;
      remainder = 0;
      return;
    }
    if (!lastMs) {
      lastMs = now;
      return;
    }
    if (busy) return;
    const elapsed = Math.max(0, (now - lastMs) / 1000);
    lastMs = now;
    remainder += elapsed;
    const wholeSeconds = Math.floor(remainder);
    if (wholeSeconds < 1) return;
    remainder -= wholeSeconds;
    busy = true;
    try {
      await game.time.advance(wholeSeconds, { [option]: true });
    } catch (error) {
      remainder += wholeSeconds;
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
    busy = false;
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
