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

// Compare configured consumption selections only if the caller captured the
// initial native configuration of this SAME invocation before the dialog.
// A disabled selection is evidence of a change, not of an illegal action.
export function omittedNativeConsumption(initial, final, targetCount) {
  const valid = value => value === true || value === false ||
    Boolean(value && typeof value === "object" && !Array.isArray(value));
  if (!valid(initial) || !valid(final) || !whole(targetCount)) return null;
  const enabled = (value, key) => value === true || (value !== false && value[key] === true);
  const indexes = value => {
    const selection = value === true ? true : value === false ? false : value.resources;
    if (selection === true) return Array.from({ length: targetCount }, (_, i) => i);
    if (selection == null || selection === false) return [];
    if (!Array.isArray(selection) || selection.some(i => !whole(i) || i >= targetCount)) return null;
    return [...new Set(selection)];
  };
  const before = indexes(initial), after = indexes(final);
  if (!before || !after) return null;
  return [
    ...["action", "spellSlot"].filter(key => enabled(initial, key) && !enabled(final, key)),
    ...before.filter(i => !after.includes(i)).map(i => "resource:" + i)
  ];
}

export function nativeConsumptionFacts(activity, config, { nativePath = false, activationTypes, initialConsume, includeCosts = false } = {}) {
  const facts = [], unresolved = [], costs = [];
  const result = () => ({ facts, unresolved: [...new Set(unresolved)], ...(includeCosts ? {costs} : {}) });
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
  // Preparation is independent of spending. Use the native derived capability
  // and numeric states, not legacy preparation getters or a canUse guess.
  if (item.type === "spell") {
    const spell = item.system, current = liveItem.system;
    if (spell?.level !== 0 || current?.level !== 0) {
      let state = "unknown";
      if (whole(spell?.level) && spell.level >= 1 && spell.level <= 9 &&
          spell.level === current?.level && spell.method === current?.method &&
          spell.canPrepare === current?.canPrepare && spell.prepared === current?.prepared &&
          typeof spell.canPrepare === "boolean") {
        if (spell.canPrepare === false) state = "clear";
        else if (spell.prepared === 0) state = "violation";
        else if ([1, 2].includes(spell.prepared)) state = "clear";
      }
      facts.push({ category: "preparation", code: "unprepared", subject: item.uuid, state });
    }
  }
  const consume = config?.consume;
  if (initialConsume !== undefined) {
    const omitted = omittedNativeConsumption(initialConsume, consume, activity.consumption?.targets?.length);
    if (omitted === null) unresolved.push("selectionContext");
    else if (omitted.length) unresolved.push("disabledConsumption");
  } else if (consume === false && (activity.consumption?.targets?.length ||
      (activity.requiresSpellSlot && activity.consumption?.spellSlot))) {
    unresolved.push("selectionContext");
  }
  if (consume === false) return result();
  if (consume !== true && (!consume || typeof consume !== "object" || Array.isArray(consume))) {
    unresolved.push("configuration"); return result();
  }
  if (consume.spellPoints || consume.canUseSpellpoints) {
    // Even an apparent native slot choice may be modified by the provider.
    unresolved.push("spellPointsProvider"); return result();
  }
  const rows = new Map();
  const add = (category, subject, required, available, selector = null) => {
    const state = required === null || available === null ? "unknown"
      : required > available ? "violation" : "clear";
    const key = JSON.stringify([category, subject]);
    const old = rows.get(key);
    // Multiple targets can share an update path. Native merging and cost
    // semantics are not equivalent to adding or independently charging them.
    if (includeCosts) costs.push({category,subject,required,available,selector});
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
    add("spellSlots", slotKey(key) ? actor.uuid + ".slot." + key : activity.uuid + ".slot", 1, value, "spellSlot");
  }
  const targets = collection(activity.consumption?.targets);
  if (consume === true || consume.action === true) {
    const type = activity.activation?.type;
    const property = activationTypes?.[type]?.consume?.property;
    // These are the two counted pools defined by both supported versions.
    // The usual action/bonus/reaction markers belong to other integrations.
    const expected = ["legendary", "mythic"].includes(type) ? "resources.legact"
      : type === "crew" ? "attributes.actions" : null;
    if (!expected || property !== expected || !targets ||
        targets.some(target => target?.type === "attribute" && target.target === property + ".value")) {
      unresolved.push("actionEconomy");
    } else {
      const current = property === "resources.legact" ? actor.system?.resources?.legact
        : actor.system?.attributes?.actions;
      const count = activity.activation?.value ?? 1;
      // Native rejects current.value < 1 even when activation.value is 0.
      add("actionEconomy", actor.uuid + "." + property, whole(count) ? Math.max(1, count) : null,
        poolValue(current), "action");
    }
  }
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
          add("charges", activity.uuid + ".uses", cost, live === value ? value : null, index);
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
              whole(source.system?.quantity) && !source.system?.uses?.autoDestroy ? source.system.quantity : null, index);
          } else {
            const uses = source.system?.uses;
            const value = poolValue(uses);
            add(category, source.uuid + ".uses", cost,
              !uses?.autoDestroy && !liveSource.system?.uses?.autoDestroy &&
              poolValue(liveSource.system?.uses) === value ? value : null, index);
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
  return result();
}
