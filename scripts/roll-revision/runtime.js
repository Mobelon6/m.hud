import {createRollRevisionService} from "./service.js";
import {createRevisionAnimation} from "./animation.js";

// A revision only edits the existing message. Never replay Activity.use,
// damage, saves, initiative, death counters or third-party workflows.
export function createWorldRollRevision(host, {queueActor, readCounter, canWriteActor, enabled}) {
  const {game, foundry, CONFIG, document, ui} = host;
  const {Roll, terms} = foundry.dice;
  const {RollTerm, NumericTerm, OperatorTerm, Die} = terms;
  const {D20Roll, D20Die} = CONFIG.Dice;
  const currentUser = () => game.user;
  const lookupMessage = id => game.messages.get(id);
  const localize = key => game.i18n.localize(key);
  const report = error => host.console.warn("dio-combat-hud | Roll revision", error);
  const animate = createRevisionAnimation({currentUser, lookupMessage, dice3d: () => game.dice3d,
    verifyAudience: ({message}) => message.blind === false && message.whisper.length === 0 &&
      message.isContentVisible === true && message.isAuthor === true && game.modules.get("dice-so-nice")?.active === true,
    onError: report});
  return createRollRevisionService({
    classes: {Roll, RollTerm, NumericTerm, OperatorTerm, Die, D20Roll, D20Die},
    currentUser, lookupMessage, listMessages: () => game.messages.values(),
    systemVersion: () => game.system.version,
    verifyContext: ({category}) => {
      if (!enabled() || Number(game.release?.generation) !== 14 || game.system.id !== "dnd5e" ||
          !["check","skill","tool","attack","save"].includes(category)) return null;
      return category + (game.modules.get("midi-qol")?.active ? ":midi" : ":native");
    },
    queueActor, canWriteActor, readCounter: actor => canWriteActor(actor) ? readCounter(actor) : null,
    drawDie: () => new Roll("1d20").evaluate({allowInteractive:false}),
    animate, localize, document,
    onError: ({stage,error}) => report({stage,error}),
    onOutcome: (state, outcome) => {
      if (state === "completed") {
        if (game.modules.get("midi-qol")?.active && outcome?.message && !outcome.message.blind)
          ui.notifications?.info(localize("DIOHUD.RollRevision.Automation"));
        return;
      }
      ui.notifications?.warn(localize(["uncertain","blocked"].includes(state)
        ? "DIOHUD.RollRevision.Uncertain" : "DIOHUD.RollRevision.Unavailable"));
    }
  });
}
