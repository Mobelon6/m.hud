// DnD5e 5.3.3 can import a compendium summon's Actor with the compendium ID.
// A second player summoning the same Actor then updates the first player's
// World Actor and the server rejects it. DnD5e PR #7102 fixes this by passing
// keepId: false for that one auto-import; apply the equivalent at the public
// collection boundary until the world upgrades to a system with the fix.
export function installDnd5eSummonImportCompatibility(runtime = game) {
  if (runtime?.system?.id !== "dnd5e" || runtime.system.version !== "5.3.3") return false;
  const actors = runtime.actors;
  const original = actors?.importFromCompendium;
  if (typeof original !== "function") return false;
  if (original._dioSummonImportCompatibility) return true;

  function importFromCompendium(pack, id, updateData, options) {
    const collection = typeof pack === "string" ? runtime.packs?.get?.(pack) : pack;
    const autoImported = updateData?.["flags.dnd5e.isAutoImported"] === true
      || updateData?.flags?.dnd5e?.isAutoImported === true;
    if (!autoImported || (collection?.documentName ?? collection?.metadata?.type) !== "Actor") {
      return original.call(this, pack, id, updateData, options);
    }
    return original.call(this, pack, id, updateData, { ...options, keepId: false });
  }

  importFromCompendium._dioSummonImportCompatibility = true;
  try { actors.importFromCompendium = importFromCompendium; }
  catch (error) {
    console.warn("dio-combat-hud | Could not install DnD5e summon import compatibility", error);
    return false;
  }
  return actors.importFromCompendium === importFromCompendium;
}
