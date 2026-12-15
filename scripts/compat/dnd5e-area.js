// DnD5e 6 rebuilds Region data after placement. Keep placement metadata at
// public boundaries only; never replace TemplatePlacement._place or input.
export function areaActivityMatches(document, activity) {
  const activityUuid = String(activity?.uuid ?? activity?.activityUuid ?? "");
  const itemUuid = String(activity?.item?.uuid ?? activity?.itemUuid ?? "");
  const flag = key => document?.getFlag?.("dnd5e", key) ?? document?.flags?.dnd5e?.[key];
  const uuid = source => String(source?.uuid ?? source ?? "");
  const explicitActivity = uuid(flag("activity"));
  const origin = uuid(flag("origin"));
  const item = uuid(flag("item"));
  // Specific Activity evidence wins over a shared Item UUID. Never compare
  // substring prefixes: similar UUIDs can identify different Activities.
  if (explicitActivity) return Boolean(activityUuid && explicitActivity === activityUuid);
  if (origin && (origin.startsWith("Activity.") || origin.includes(".Activity."))) {
    return Boolean(activityUuid && origin === activityUuid);
  }
  if (activityUuid && origin === activityUuid) return true;
  return Boolean(itemUuid && (item === itemUuid || origin === itemUuid));
}

export function areaTemplateMetadata(document) {
  const saved = document?.getFlag?.("dio-combat-hud", "areaVolume")
    ?? document?.flags?.["dio-combat-hud"]?.areaVolume;
  if (saved?.type) return saved;
  const uuid = document?.getFlag?.("dnd5e", "activity") ?? document?.flags?.dnd5e?.activity;
  if (!uuid || typeof globalThis.fromUuidSync !== "function") return null;
  try { return globalThis.fromUuidSync(uuid)?.target?.template ?? null; }
  catch { return null; }
}

export function createDnd5eAreaCompatibility({ geometry, onBegin = () => {} } = {}) {
  const frames = [];
  let installedClass = null;
  const finite = n => n != null && Number.isFinite(Number(n));
  const clone = value => foundry.utils.deepClone(value);
  const sameActivity = (a, b) => a === b || Boolean(a?.uuid && a.uuid === b?.uuid);
  function shapeKey(shape) {
    // Compare serialized schema data, independent of object key order.
    const normalize = value => {
      if (Array.isArray(value)) return value.map(normalize);
      if (!value || typeof value !== "object") return value;
      return Object.fromEntries(Object.keys(value).sort().filter(k => k !== "token" && value[k] !== undefined)
        .map(k => [k, normalize(value[k])]));
    };
    return JSON.stringify(normalize(shape?.toObject?.() ?? shape));
  }
  function getContext() { return frames.at(-1)?.context ?? null; }
  function capture({ document, object, shape } = {}) {
    const frame = frames.at(-1);
    if (!frame || !document) return;
    const source = document.toObject?.() ?? document;
    const shapes = Array.from(source.shapes ?? []);
    const last = shapes.at(-1);
    if (!last) return;
    // Native fromActivity fills an attached emanation's base from the Token
    // after confirmation. Match that public document data, not the temporary
    // unit-sized placement base, so its height is retained as well.
    let committedShape = last;
    const attached = source.attachment?.token;
    const token = attached && globalThis.canvas?.scene?.tokens?.get?.(attached);
    if (last.type === "emanation" && last.base && token) {
      committedShape = clone(last);
      const { x, y, width, height, shape: tokenShape } = token;
      Object.assign(committedShape.base, { x, y, width, height, shape: tokenShape });
    }
    const volume = geometry.prepare(document, frame.activity, object, shape);
    const elevation = { bottom: finite(volume.bottom) ? Number(volume.bottom) : null,
      top: finite(volume.top) ? Number(volume.top) : null,
      topInclusive: document.elevation?.topInclusive !== false };
    frame.placements.push({ key: shapeKey(committedShape), elevation });
  }
  function createRegions(activity, regionData) {
    const frame = [...frames].reverse().find(f => sameActivity(f.activity, activity));
    const template = activity?.target?.template;
    if (!template?.type || !Array.isArray(regionData)) return;
    const metadata = Object.fromEntries(["type", "size", "width", "height", "units"]
      .filter(key => template[key] !== undefined).map(key => [key, template[key]]));
    const remaining = frame ? [...frame.placements] : [];
    const output = [];
    for (const data of regionData) {
      data.flags ??= {};
      data.flags["dio-combat-hud"] = { ...data.flags["dio-combat-hud"], areaVolume: clone(metadata) };
      const pairs = Array.from(data.shapes ?? []).map(shape => {
        const index = remaining.findIndex(p => p.key === shapeKey(shape));
        const placement = index < 0 ? null : remaining.splice(index, 1)[0];
        return { shape, placement };
      });
      // Modified/foreign shapes retain their caller-provided data. Do not
      // guess a height, or split a polygon containing holes.
      if (!pairs.length || pairs.some(p => !p.placement || p.shape.hole)) {
        output.push(data);
        continue;
      }
      const groups = new Map();
      const separatePlacements = game.modules?.get?.("midi-qol")?.active === true;
      for (const [index, { shape, placement }] of pairs.entries()) {
        // Midi 14.6 counts Region documents against template.count, whereas
        // native DnD5e combines unattached shapes into one Region.
        const key = JSON.stringify(placement.elevation) + (separatePlacements ? `:${index}` : "");
        let group = groups.get(key);
        if (!group) { group = { elevation: placement.elevation, shapes: [] }; groups.set(key, group); }
        group.shapes.push(shape);
      }
      // A Region has one elevation band. Equal-height shapes remain combined;
      // different-height shapes need separate Regions, preserving all flags.
      for (const group of groups.values()) output.push({ ...clone(data), shapes: group.shapes,
        elevation: clone(group.elevation) });
    }
    regionData.splice(0, regionData.length, ...output);
  }
  function install() {
    const Native = globalThis.dnd5e?.canvas?.TemplatePlacement ?? game.system?.canvas?.TemplatePlacement;
    if (!Native || typeof Native.fromActivity !== "function") return false;
    if (installedClass === Native) return true;
    const around = async (wrapped, activity, ...args) => {
      const frame = { activity, context: { activity, dioNativePlacement: true }, placements: [] };
      frames.push(frame);
      try { onBegin(); return await wrapped(activity, ...args); }
      finally { const index = frames.indexOf(frame); if (index >= 0) frames.splice(index, 1); }
    };
    if (globalThis.libWrapper?.register && game.dnd5e?.canvas?.TemplatePlacement === Native) {
      libWrapper.register("dio-combat-hud", "game.dnd5e.canvas.TemplatePlacement.fromActivity", around, "WRAPPER");
    } else {
      const original = Native.fromActivity;
      Native.fromActivity = function (...args) { return around(original.bind(this), ...args); };
    }
    installedClass = Native;
    return true;
  }
  return { install, getContext, capture, createRegions };
}
