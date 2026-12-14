// Advanced Magic owns an Item's uses; actor resources are optional mirrors.
// Resolve on each read/write so renames, item replacement and synthetic actors
// cannot leave the HUD pointing at an old or unrelated resource.
export function createSpellPointsResourceAdapter({ localize } = {}) {
  const moduleId = "dnd5e-spellpoints";
  const warnedActors = new WeakSet();
  const finite = value => value != null && value !== "" && Number.isFinite(Number(value));
  const number = value => finite(value) ? Math.max(0, Number(value)) : 0;
  function itemFor(actor) {
    const belongs = item => item && (typeof actor?.items?.get === "function"
      ? actor.items.get(item.id) === item : Array.from(actor?.items ?? []).includes(item));
    if (["character", "npc"].includes(actor?.type) && game.modules?.get?.(moduleId)?.active
      && typeof globalThis.getSpellPointsItem === "function") {
      try {
        const item = globalThis.getSpellPointsItem(actor);
        if (belongs(item)) return item;
      } catch (error) {
        if (!warnedActors.has(actor)) {
          warnedActors.add(actor);
          console.warn("dio-combat-hud | Spell Points lookup failed; using actor item identifiers", error);
        }
      }
    }
    // This legacy data namespace differs from the installed module id. Core
    // rejects getFlag for inactive/unknown scopes, even when no flag exists.
    // Read retained legacy data directly; never register or mutate that scope.
    const id = actor?.flags?.dnd5espellpoints?.item;
    const assigned = id && actor?.items?.get?.(id);
    if (assigned) return assigned;
    const items = Array.from(actor?.items?.values?.() ?? actor?.items ?? []);
    const assignedFallback = id && items.find(item => item.id === id);
    if (assignedFallback) return assignedFallback;
    return items.find(item => ["feat", "class"].includes(item.type)
      && item.system?.identifier === "spell-points") ?? null;
  }
  function slotPools(actor) {
    return Object.entries(actor?.system?.spells ?? {}).flatMap(([key, pool]) => {
      // DnD5e's multi-level spell slots and single-level pact slots are
      // independent pools. Do not interpret arbitrary spell-prefixed resources
      // or spell points as slots, or combine a pact pool with its spell level.
      const match = /^spell([1-9])$/.exec(key);
      if (!match && key !== "pact") return [];
      if (!finite(pool?.max) || Number(pool.max) <= 0 || !finite(pool?.value)) return [];
      const max = number(pool.max);
      const level = match ? Number(match[1]) : Number(pool.level);
      return [{ key, level: Number.isInteger(level) && level >= 1 && level <= 9 ? level : null,
        value: Math.min(max, number(pool.value)), max }];
    }).sort((a, b) => (a.key === "pact") - (b.key === "pact") || a.level - b.level);
  }
  function get(actor) {
    const slots = slotPools(actor);
    const item = itemFor(actor);
    if (item) {
      const uses = item.system?.uses ?? {};
      const max = number(uses.max);
      const value = finite(uses.value) ? number(uses.value) : Math.max(0, max - number(uses.spent));
      return { show: true, value, max, label: item.name || localize("DIOHUD.SP"),
        editablePath: "system.uses.spent", document: item, source: "spell-points-item", slots };
    }
    const pools = slots;
    const tertiary = actor?.system?.resources?.tertiary ?? {};
    const label = String(tertiary.label ?? "");
    const legacy = /spell\s*points?|спелл[ -]?поинт|очки?\s+заклинан/i.test(label)
      && (number(tertiary.max) > 0 || number(tertiary.value) > 0);
    // A mirror cannot become the write target merely because the real Item
    // is missing. Its owning module must establish the canonical Item first.
    const mirror = game.modules?.get?.(moduleId)?.active === true;
    const value = legacy ? number(tertiary.value) : pools.reduce((sum, pool) => sum + number(pool.value), 0);
    const max = legacy ? number(tertiary.max) : pools.reduce((sum, pool) => sum + number(pool.max), 0);
    return { show: legacy || max > 0, value, max,
      label: legacy ? label : localize("DIOHUD.SpellSlots"),
      editablePath: legacy && !mirror ? "system.resources.tertiary.value" : null,
      document: actor, source: legacy ? "legacy-resource" : "spell-slots", slots };
  }
  async function write(resource, next) {
    if (!resource?.editablePath || typeof resource.document?.update !== "function") return false;
    if (resource.source === "spell-points-item") {
      // Keep both forms coherent through Advanced Magic's public Item update
      // hooks. Do not rewrite max/formulas or manually maintain actor mirrors.
      await resource.document.update({ "system.uses.value": next, "system.uses.spent": resource.max - next });
    } else await resource.document.update({ [resource.editablePath]: next });
    return true;
  }
  return { get, write };
}
