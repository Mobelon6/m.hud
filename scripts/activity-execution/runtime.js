import {createActivityExecution} from "./execution.js";
import {nativeEmptySlotOptions} from "./native-invocation.js";
import {ACTIVITY_POLICY_DEFAULTS} from "./policy.js";

export const requestPolicies = ["spellSlots","charges","materials","preparation","actionEconomy"];
export const policyKey = key => "activityPolicy" + key[0].toUpperCase() + key.slice(1);

// Attach to the invocation clone supplied by DnD5e, never to the embedded
// Activity, its class prototype or a global use/consume implementation.
export function installWorldActivityRequests(host, {setting, carousel}) {
  const {game, CONFIG, Hooks, document, ui} = host;
  const enabled = () => setting("activityRequestsEnabled", true) === true;
  const operations = new WeakMap();
  const localize = key => game.i18n.localize(key);
  const tr = key => localize("DIOHUD.ActivityRequests." + key);
  const report = error => host.console.warn("dio-combat-hud | Activity request", error);
  const policies = () => Object.fromEntries(requestPolicies.map(key =>
    [key, setting(policyKey(key), ACTIVITY_POLICY_DEFAULTS[key])]));
  function environment(activity) {
    const midi = game.modules.get("midi-qol");
    return {systemId:game.system.id, systemVersion:game.system.version,
      foundryGeneration:Number(game.release.generation), midiActive:Boolean(midi?.active), midiVersion:midi?.version,
      // Advanced Magic hooks only own spells. Non-spell item costs stay native.
      spellPointsActive:activity?.item?.type === "spell" && Boolean(
        game.modules.get("dnd5e-spellpoints")?.active || game.modules.get("spellpoints")?.active)};
  }
  function supported({activity}) {
    return enabled() && activity?.canUse !== false && activity?.item?.isEmbedded !== false &&
      activity?.actor?.isOwner === true && activity?.item?.isOwner === true;
  }
  function verifyMidi({activity,workflow}) {
    return supported({activity}) && !workflow.aborted && !workflow.readOnly && !workflow.itemUseComplete &&
      workflow.actor === activity.actor && workflow.activity?.uuid === activity.uuid;
  }
  // Accept only local world documents. No arbitrary compendium loads from query data.
  function resolveUuid(uuid) {
    if (!/^(?:Actor\.\w+|Scene\.\w+\.Token\.\w+\.Actor\.\w+)(?:\.Item\.\w+\.Activity\.\w+)?$/.test(uuid)) return null;
    const [actorUuid, path] = uuid.split(".Item.");
    const actor = host.fromUuidSync(actorUuid);
    if (!actor || actor.uuid !== actorUuid) return null;
    if (!path) return actor;
    const [itemId, activityId] = path.split(".Activity.");
    return actor.items.get(itemId)?.system?.activities?.get(activityId);
  }
  const service = createActivityExecution({
    environment, verifyNative:supported, verifyMidi, verifyGMPath:supported,
    verifyRemaining:({activity}) => supported({activity}) && !environment(activity).midiActive,
    readPolicies:policies, readActivationTypes:() => CONFIG.DND5E.activityActivationTypes,
    currentUser:() => game.user, activeGM:() => game.users.activeGM, lookupUser:id => game.users.get(id),
    resolveUuid, queries:CONFIG.queries, sessionId:host.crypto?.randomUUID?.() ?? host.foundry.utils.randomID(),
    waitMs:120000, timeoutMs:15000, schedule:(fn,ms) => host.setTimeout(fn,ms), unschedule:id => host.clearTimeout(id),
    document, localize, format:() => setting("activityRequestFormat","window"),
    createMessage:data => CONFIG.ChatMessage.documentClass.create(data),
    refreshMessage:(message,options) => ui.chat.updateMessage(message,options),
    beginHold:record => carousel.beginRequestHold(record), endHold:handle => carousel.endRequestHold(handle),
    onError:report,
    notify:({kind,facts}) => {
      const reasons = [...new Set((facts ?? []).map(f => tr("Reason." + f.category)))];
      if (kind === "unavailable") reasons.push(tr("State.unavailable"));
      if (kind === "unsupported") reasons.push(tr("Unsupported"));
      ui.notifications?.warn(reasons.join(". "));
    }
  });
  if (!service.register()) { service.dispose(); throw Error("Activity request channel unavailable"); }
  const registered = [];
  function on(event,fn) { registered.push([event,Hooks.on(event,fn)]); }
  on("dnd5e.preUseActivity", (activity, config, _dialog, message) => {
    if (!enabled() || !activity || typeof activity.consume !== "function" ||
        !Object.isExtensible(activity) || Object.hasOwn(activity,"consume") ||
        (!activity.isSpell && !activity.consumption?.targets?.length && !config?.consume?.action)) return;
    try {
      if (!service.observe(activity,config,message)) return;
      const original = activity.consume;
      const consume = function(usage, data, ...rest) {
        if (this !== activity || usage !== config) return original.call(this,usage,data,...rest);
        return service.consume(activity,usage,data,function(c,m){ return original.call(this,c,m,...rest); });
      };
      Object.defineProperty(activity,"consume",{configurable:true,writable:true,value:consume});
      operations.set(config,{activity,consume});
    } catch (error) { report(error); }
  });
  on("renderActivityUsageDialog", (app,html) => {
    const entry = operations.get(app.config);
    if (!entry || entry.activity !== app.activity || app.activity.consume !== entry.consume ||
        game.user.isGM || !game.users.activeGM || !enabled()) return;
    const select = html.querySelector('select[name="spell.slot"]');
    if (!select) return;
    const options = [...select.options];
    const projected = nativeEmptySlotOptions({activity:app.activity, config:app.config, verified:true,
      policy:policies().spellSlots, spellcasting:CONFIG.DND5E.spellcasting, options});
    if (!projected) return;
    const previous = select.selectedIndex;
    projected.forEach((value,i) => {
      if (!value.requiresGM) return;
      options[i].disabled = false;
      options[i].textContent += " · " + tr("AskGM");
    });
    select.selectedIndex = previous;
  });
  for (const event of ["userConnected","updateUser","deleteUser"]) on(event,() => service.reconcile());
  on("renderChatMessageHTML",(message,html) => { service.renderChat(message,html); });
  on("deleteChatMessage",message => service.deleteChat(message));
  return {refresh:service.refresh,dispose(){
    for (const [event,id] of registered) Hooks.off(event,id);
    service.dispose();
  }};
}
