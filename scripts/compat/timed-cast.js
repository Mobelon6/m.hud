// A long cast starts with native usage/consumption, not Midi's complete attack,
// targeting and effect workflow. Use the system's exported public use method;
// keep this exception isolated rather than calling private consumption helpers.
export function createTimedCastCompatibility() {
  let nativeUse = null;
  function install() {
    const activities = globalThis.dnd5e?.documents?.activity ?? game.system?.documents?.activity;
    nativeUse = activities?.UtilityActivity?.prototype?.use ?? null;
    return typeof nativeUse === "function";
  }
  async function start(activity, usage, dialog, message) {
    if (!nativeUse && !install()) throw new Error("Native Activity.use is unavailable for timed casting");
    const clean = { ...usage };
    delete clean.workflow;
    delete clean.midiOptions;
    const config = { ...message };
    delete config.workflow;
    const patched = [];
    const stage = usage?.dioTimedCastStage;
    // Midi's _createUsageMessage prepares emanations even for create:false,
    // before calling native message creation. There is no public Midi bypass
    // for that step. At the public consumption boundary replace this protected
    // method on this use's transient scaled clone only, returning the native
    // create:false data contract (including consumption deltas). No chat/area
    // preparation is needed during a countdown. Restore it in finally.
    const hook = Hooks.on("dnd5e.preActivityConsumption", (clone, useConfig) => {
      if (useConfig?.dioTimedCastStage?.phase !== "start"
        || useConfig.dioTimedCastStage.key !== stage?.key) return;
      const descriptor = Object.getOwnPropertyDescriptor(clone, "_createUsageMessage");
      const replacement = async data => data.data ?? {};
      Object.defineProperty(clone, "_createUsageMessage", { configurable: true, writable: true, value: replacement });
      patched.push({ clone, descriptor, replacement });
    });
    try { return await nativeUse.call(activity, clean, dialog, config); }
    finally {
      Hooks.off("dnd5e.preActivityConsumption", hook);
      for (const { clone, descriptor, replacement } of patched) {
        if (clone._createUsageMessage !== replacement) continue;
        if (descriptor) Object.defineProperty(clone, "_createUsageMessage", descriptor);
        else delete clone._createUsageMessage;
      }
    }
  }
  return { install, start };
}
