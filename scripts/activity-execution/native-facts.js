// Read-only facts from a configured native DnD5e consumption invocation.
// The caller must establish the actual native path, version, current operation
// and permission context. Never use these observations as a consumption plan.
const whole = value => typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
const literal = value => {
  if (typeof value !== "number" && (typeof value !== "string" || !/^\d+$/.test(value.trim()))) return null;
  const n = Number(value);
  return whole(n) ? n : null;
};
const collection = value => Array.isArray(value) ? value : null;
const poolValue = uses => whole(uses?.value) && whole(uses?.max) && whole(uses?.spent) &&
  uses.value <= uses.max && uses.spent === uses.max - uses.value ? uses.value : null;
const slotKey = key => typeof key === "string" && /^(spell[1-9]|pact)$/.test(key);

export function nativeConsumptionFacts(activity, config, { nativePath = false } = {}) {
  const facts = [], unresolved = [];
  const result = () => ({ facts, unresolved });
  if (nativePath !== true) { unresolved.push("path"); return result(); }
  const actor = activity?.actor, item = activity?.item;
  // A scaled clone has the same document UUID but is not the embedded Item.
  // Read only from the actual invocation and verify live identity by its UUID.
  const liveItem = actor?.items?.get?.(item?.id);
  const liveActivity = liveItem?.system?.activities?.get?.(activity?.id);
  if (!actor?.isOwner || !item?.isOwner || !liveItem?.isOwner ||
      !actor.uuid || !item.uuid || liveItem.uuid !== item.uuid ||
      !activity?.id || !activity.uuid || liveActivity?.uuid !== activity.uuid) {
    unresolved.push("context"); return result();
  }
  if (config?.cause) { unresolved.push("linked"); return result(); }
  const consume = config?.consume;
  if (consume === false) return result();
  if (consume !== true && (!consume || typeof consume !== "object" || Array.isArray(consume))) {
    unresolved.push("configuration"); return result();
  }
  if (consume.spellPoints || consume.canUseSpellpoints) {
    // Even an apparent native slot choice may be modified by the provider.
    unresolved.push("spellPointsProvider"); return result();
  }
  const rows = new Map();
  const add = (category, subject, required, available) => {
    const state = required === null || available === null ? "unknown"
      : required > available ? "violation" : "clear";
    const key = JSON.stringify([category, subject]);
    const old = rows.get(key);
    // Multiple targets can share an update path. Native merging and cost
    // semantics are not equivalent to adding or independently charging them.
    if (old) old.state = "unknown";
    else rows.set(key, { category, code: "insufficient", subject, state });
  };
  if ((consume === true || consume.spellSlot === true) &&
      activity.requiresSpellSlot === true && activity.consumption?.spellSlot === true) {
    const key = config.spell?.slot;
    const pool = slotKey(key) ? actor.system?.spells?.[key] : null;
    const value = whole(pool?.value) && whole(pool?.max) && pool.value <= pool.max &&
      pool.max > 0 && whole(pool.level) && pool.level > 0 &&
      (key === "pact" || pool.level === Number(key.slice(5))) ? pool.value : null;
    add("spellSlots", slotKey(key) ? actor.uuid + ".slot." + key : activity.uuid + ".slot", 1, value);
  }
  if (consume === true || consume.action === true) unresolved.push("actionEconomy");
  const targets = collection(activity.consumption?.targets);
  const selection = consume === true ? true : consume.resources;
  if (selection === true || Array.isArray(selection)) {
    if (!targets) { unresolved.push("targets"); }
    else {
      const indexes = selection === true ? targets.map((_, i) => i) : selection;
      for (const index of indexes) {
        const target = whole(index) ? targets[index] : null;
        if (!target) { unresolved.push("targetIndex"); continue; }
        if (target.combatOnly && !actor.inCombat) {
          unresolved.push("combatOnlyTarget"); continue;
        }
        // Only a fixed nonnegative integer is known without evaluating a
        // native formula or rolling a die. The selected scaled clone owns cost.
        const cost = target.scaling?.mode ? null : literal(target.value);
        const subject = activity.uuid + ".target." + index;
        if (target.type === "activityUses") {
          const value = poolValue(activity.uses);
          const live = poolValue(liveActivity.uses);
          add("charges", activity.uuid + ".uses", cost, live === value ? value : null);
        } else if (target.type === "itemUses" || target.type === "material") {
          const own = target.type === "itemUses" && !target.target;
          const source = own ? item : actor.items.get(target.target);
          const liveSource = own ? liveItem : source;
          const category = target.type === "material" ? "materials" : "charges";
          if (!source?.isOwner || !liveSource?.isOwner || !source.uuid) {
            add(category, subject, cost, null);
            continue;
          }
          if (target.type === "material") {
            add(category, source.uuid + ".quantity", cost,
              whole(source.system?.quantity) && !source.system?.uses?.autoDestroy ? source.system.quantity : null);
          } else {
            const uses = source.system?.uses;
            const value = poolValue(uses);
            add(category, source.uuid + ".uses", cost,
              !uses?.autoDestroy && !liveSource.system?.uses?.autoDestroy &&
              poolValue(liveSource.system?.uses) === value ? value : null);
          }
        } else if (target.type === "spellSlots") {
          // Explicit resource-target slots use resolveLevel/scaling, not
          // necessarily the selected casting slot. Do not equate the two.
          add("spellSlots", subject, null, null);
        } else {
          unresolved.push("targetType");
        }
      }
    }
  } else if (selection != null && selection !== false) unresolved.push("selection");
  facts.push(...rows.values());
  return { facts, unresolved: [...new Set(unresolved)] };
}
