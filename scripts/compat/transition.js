// Permission-bound Activity operations are handed to a GM through chat.
// Operations resume their caller; Activity.use and resource consumption are never replayed.
export function createTransitionCompatibility({ moduleId, refreshHud = () => {} }) {
  const REQUEST = "transformRequest";
  const LINK = "transformation";
  const COMMAND = "revertRequest";
  const installed = new WeakSet();
  const uses = new Map();
  const bindings = new Map();
  const busyReverts = new Set();
  let queue = Promise.resolve();
  const list = c => Array.from(c?.contents ?? c ?? []);
  const flag = (d, key) => {
    const value = d?.getFlag?.(moduleId, key) ?? d?.flags?.[moduleId]?.[key];
    // getFlag returns live document data. Never mutate it before update's diff.
    return value && typeof value === "object" ? JSON.parse(JSON.stringify(value)) : value;
  };
  const text = key => game.i18n.localize(`DIOHUD.Transform.${key}`);
  const escape = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const gmIds = () => list(game.users).filter(u => u.isGM).map(u => u.id);
  const createGmRequest = data => ChatMessage.create(ChatMessage.applyMode({
    ...data, whisper: gmIds(), blind: false
  }, "gm"));
  const activeGM = () => game.users?.activeGM ?? list(game.users).filter(u => u.isGM && u.active).sort((a, b) => String(a.id).localeCompare(String(b.id)))[0];
  const responsible = () => Boolean(game.user?.isGM && activeGM()?.id === game.user.id);
  const serial = fn => {
    const task = queue.then(fn);
    queue = task.catch(error => console.error(`${moduleId} | Transition`, error));
    return task;
  };
  const notify = error => ui.notifications?.warn(error?.message ?? String(error));
  const resolve = async uuid => uuid ? fromUuid(uuid) : null;
  const tokenDocument = value => value?.document?.documentName === "Token" ? value.document
    : value?.documentName === "Token" ? value : null;
  const effectEnded = effect => !effect || effect.disabled === true || effect.duration?.expired === true;

  const ACTION = "actionRequest";
  const waiting = new Map();
  const pendingActions = new Map();
  const methods = new WeakMap();
  const originals = new WeakMap();
  const usageMessages = new WeakMap();
  const areaOrigins = new WeakMap();
  // Per-tab identity survives reload but does not cancel another open client's
  // paused workflow merely because both clients have the same Foundry User.
  const clientId = (() => {
    const key = `${moduleId}.transitionClient`;
    const fresh = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
    try {
      const id = globalThis.sessionStorage?.getItem(key) ?? fresh();
      globalThis.sessionStorage?.setItem(key, id);
      return id;
    } catch { return fresh(); }
  })();
  const actionText = key => game.i18n.localize(`DIOHUD.Transition.${key}`);
  const copy = value => JSON.parse(JSON.stringify(value, (_key, entry) => entry instanceof Set
    ? { dioTransitionSet: [...entry] } : entry));
  const unpack = value => JSON.parse(JSON.stringify(value), (_key, entry) => entry && typeof entry === "object"
    && Object.keys(entry).length === 1 && Array.isArray(entry.dioTransitionSet) ? new Set(entry.dioTransitionSet) : entry);
  const owns = (doc, user = game.user) => Boolean(user?.isGM || doc?.testUserPermission?.(user, "OWNER"));
  const actionTargets = component => list(component.targetList?.targets
    ?? component.closest?.("[data-message-id]")?.querySelector?.("recorded-targets")?.targets
    ?? canvas.tokens?.controlled?.map(t => t.document.uuid));
  const actorOf = doc => doc?.documentName === "Actor" ? doc : doc?.actor;

  function actionMarkup(data) {
    const payload = unpack(data.payload);
    const targets = data.targets.map((t, i) => {
      const options = data.kind === "damage" ? payload.options[i] : null;
      const adjustments = options ? `${actionText("Multiplier")}: × ${options.multiplier ?? 1}${options.ignore ? `; ${actionText("Ignore")}: ${Object.entries(options.ignore).map(([key, value]) => `${key} (${value === true ? "all" : value instanceof Set ? [...value].join(", ") : value})`).join("; ")}` : ""}${options.downgrade ? `; ${actionText("Downgrade")}: ${[...options.downgrade].join(", ")}` : ""}` : "";
      return `<li>${escape(t.name)}${t.sceneName ? ` — ${escape(t.sceneName)}` : ""}${t.position ? ` (${escape(t.position)})` : ""}${adjustments ? ` · ${escape(adjustments)}` : ""}</li>`;
    }).join("");
    const details = data.kind === "damage" ? data.payload.damages.map(d => `${d.value} ${d.type}`).join(", ")
      : data.kind === "effects" ? data.payload.effectNames.join(", ")
        : data.kind === "summon" ? `${data.payload.sourceName} × ${data.payload.placements.length}`
          : data.kind === "area" ? `${data.payload.documentName} × ${data.payload.data.length}` : "";
    return `<section class="dio-transition-card"><strong>${escape(actionText("Title"))}: ${escape(actionText(data.kind))}</strong><p>${escape(data.casterName)} · ${escape(data.itemName)}</p>${details ? `<p>${escape(details)}</p>` : ""}<ul>${targets}</ul><p>${escape(actionText(data.state))}</p>${data.error ? `<p>${escape(data.error)}</p>` : ""}${data.state === "pending" ? `<button type="button" data-dio-transition="apply">${escape(actionText("Apply"))}</button><button type="button" data-dio-transition="cancel">${escape(actionText("Cancel"))}</button>` : ""}</section>`;
  }

  async function saveAction(card, data) {
    await card.update({ [`flags.${moduleId}.${ACTION}`]: data, content: actionMarkup(data) });
    resumeAction(card); // also works when this client is both requester and GM
  }

  function resumeAction(card) {
    const waiter = waiting.get(card.uuid);
    const data = flag(card, ACTION);
    if (!waiter || !data || !["applied", "failed", "cancelled"].includes(data.state)) return;
    waiting.delete(card.uuid);
    if (data.state === "applied") waiter.resolve(data.result ?? []);
    else waiter.reject(new Error(data.state === "cancelled" ? actionText("cancelled") : data.error ?? actionText(data.state)));
  }

  async function requestAction(kind, activity, message, targets, payload) {
    if (!targets.length || !["summon", "enchant", "effects", "damage", "area"].includes(kind)) throw new Error(actionText("Unsupported"));
    if (!owns(activity?.actor)) throw new Error(actionText("SourcePermission"));
    const snapshot = activity.toObject();
    // Last-use consumables can already be deleted. DnD5e's public chat
    // association reconstructs them from its recorded consumption snapshot.
    const definition = (await resolve(activity.uuid) ?? message?.getAssociatedActivity?.())?.toObject();
    if (!definition) throw new Error(actionText("SourceChanged"));
    const key = JSON.stringify(copy({ kind, activity: activity.uuid, message: message?.uuid, targets, payload }));
    if (pendingActions.has(key)) return pendingActions.get(key);
    const task = (async () => {
      const data = { version: 1, kind, clientId, state: "pending", activityUuid: activity.uuid,
        activityData: copy(snapshot), definition: copy(definition), messageUuid: message?.uuid ?? null,
        casterUuid: activity.actor.uuid, casterName: activity.actor.name, itemName: activity.item.name,
        targets: copy(targets), payload: copy(payload), result: null };
      const card = await createGmRequest({ content: actionMarkup(data),
        speaker: ChatMessage.getSpeaker({ actor: activity.actor }), flags: { [moduleId]: { [ACTION]: data } } });
      const result = new Promise((resolve, reject) => waiting.set(card.uuid, { resolve, reject }));
      resumeAction(card);
      if (!activeGM()) ui.notifications?.warn(actionText("NoGM"));
      return result;
    })();
    pendingActions.set(key, task);
    try { return await task; }
    finally { pendingActions.delete(key); }
  }

  async function sourceForAction(card, data) {
    const author = card.author;
    const message = await resolve(data.messageUuid);
    const source = await resolve(data.activityUuid) ?? message?.getAssociatedActivity?.();
    if (!author || author.active === false || !source || !owns(source.actor, author)
      || source.uuid !== data.activityUuid || source.actor.uuid !== data.casterUuid || source.id !== data.activityData._id
      || source.type !== data.activityData.type) throw new Error(actionText("SourcePermission"));
    if (source.actor.name !== data.casterName || source.item.name !== data.itemName
      || JSON.stringify(copy(source.toObject())) !== JSON.stringify(data.definition)) throw new Error(actionText("SourceChanged"));
    if (data.messageUuid && (!message || message.getAssociatedActor?.()?.uuid !== source.actor.uuid
      || message.getAssociatedActivity?.()?.uuid !== source.uuid)) throw new Error(actionText("SourceChanged"));
    const activity = new source.constructor(unpack(data.activityData), { parent: source.item });
    const concentrationId = message?.system?.concentration;
    const concentration = concentrationId ? source.actor.effects?.get(concentrationId) : null;
    if (concentrationId && data.kind !== "damage" && effectEnded(concentration)) throw new Error(actionText("ConcentrationEnded"));
    const targets = [];
    for (const row of data.targets) {
      const doc = await resolve(row.uuid);
      if (!doc || doc.name !== row.name || (actorOf(doc) && actorOf(doc).uuid !== row.actorUuid)) throw new Error(actionText("TargetChanged"));
      targets.push(doc);
    }
    return { activity, message, concentration, targets };
  }

  // Preflight resolves every target before a single document is changed. Once
  // processing starts, a failure is terminal: a partial operation is never retried.
  async function applyAction(card) {
    if (!responsible()) return;
    const data = flag(card, ACTION);
    if (!data || data.version !== 1 || data.state !== "pending") return;
    let run;
    try {
      const context = await sourceForAction(card, data);
      run = await prepareAction(data, context);
    } catch (error) {
      data.error = error.message;
      await saveAction(card, data); // scene/target preflight can be corrected before retry
      throw error;
    }
    data.state = "processing"; delete data.error;
    await saveAction(card, data);
    try {
      const result = await run();
      data.result = list(result).filter(Boolean).map(d => d.uuid);
      data.state = "applied";
    } catch (error) { data.state = "failed"; data.error = error.message; }
    await saveAction(card, data);
  }

  async function prepareAction(data, { activity, message, concentration, targets }) {
    const payload = unpack(data.payload);
    if (data.kind === "summon") {
      const profile = activity.profiles?.find(p => p._id === payload.options.profile);
      const source = await resolve(payload.sourceUuid);
      if (!profile || !source || source.name !== payload.sourceName
        || (activity.summon.mode !== "cr" && profile.uuid !== source.uuid)
        || !Array.isArray(payload.placements) || !payload.placements.length) throw new Error(actionText("SourceChanged"));
      if (!canvas.ready || canvas.scene?.uuid !== payload.sceneUuid) throw new Error(actionText("SceneRequired"));
      // The transient scaled Activity is local to this invocation. GM placement
      // and selection cannot replace the player's saved scene coordinates.
      activity.queryActor = async () => source.uuid;
      activity.getPlacement = async () => copy(payload.placements);
      return () => nativeMethod(activity, "placeSummons").call(activity, payload.options);
    }
    if (data.kind === "enchant") {
      const item = targets[0];
      if (payload.concentrationUuid) {
        concentration = await resolve(payload.concentrationUuid);
        if (effectEnded(concentration) || concentration.parent?.uuid !== activity.actor.uuid) throw new Error(actionText("ConcentrationEnded"));
      }
      if (targets.length !== 1 || item.documentName !== "Item" || !activity.effects?.some(p => p._id === payload.profileId)) {
        throw new Error(actionText("SourceChanged"));
      }
      return async () => [await nativeMethod(activity, "applyEnchantment").call(activity, payload.profileId, item,
        { chatMessage: message, concentration, strict: true })];
    }
    if (data.kind === "effects") {
      if (!message) throw new Error(actionText("SourceChanged"));
      const component = document.createElement("effect-application");
      if (typeof component._prepareEffectData !== "function") throw new Error(actionText("Unsupported"));
      component.chatMessage = message;
      const allowed = await message.system.getEffects();
      const effects = payload.effectUuids.map(uuid => allowed.find(e => e.uuid === uuid));
      if (!effects.length || new Set(payload.effectUuids).size !== effects.length
        || effects.some((e, i) => !e || e.name !== payload.effectNames[i])) throw new Error(actionText("SourceChanged"));
      const operations = [];
      const seen = new Set();
      for (const target of targets) {
        const actor = actorOf(target);
        if (!actor) throw new Error(actionText("TargetChanged"));
        if (seen.has(actor.uuid)) continue;
        seen.add(actor.uuid);
        for (const effect of effects) {
          const { action, data: effectData } = await component._prepareEffectData(effect, actor);
          operations.push({ action, documentName: "ActiveEffect", parent: actor,
            [action === "create" ? "data" : "updates"]: [effectData] });
        }
      }
      return async () => (await foundry.documents.modifyBatch(operations)).flat();
    }
    if (data.kind === "damage") {
      if (!message || !payload.damages?.length || targets.some(t => !actorOf(t))) throw new Error(actionText("SourceChanged"));
      // Amounts are recomputed from the source rolls, never trusted as free-form
      // Actor updates. Options still retain each target's saved multiplier/Sets.
      // DnD5e exposes the damage aggregation utility; no DOM lifecycle needed.
      const aggregate = globalThis.dnd5e?.dice?.aggregateDamageRolls;
      const RollClass = CONFIG.Dice?.DamageRoll;
      if (payload.options?.length !== targets.length || payload.options.some(o => ![-1, 0, .25, .5, 1, 2].includes(o.multiplier)
        || Object.keys(o).some(k => !["multiplier", "ignore", "downgrade"].includes(k)))) throw new Error(actionText("SourceChanged"));
      if (!aggregate || !RollClass) throw new Error(actionText("Unsupported"));
      const damages = aggregate(message.rolls.filter(r => r instanceof RollClass), { respectProperties: true })
        .map(r => ({ properties: new Set(r.options.properties ?? []), type: r.options.type, value: Math.max(0, r.total) }));
      if (JSON.stringify(copy(damages)) !== JSON.stringify(copy(payload.damages))) throw new Error(actionText("SourceChanged"));
      return async () => {
        const results = [], seen = new Set();
        for (let i = 0; i < targets.length; i++) {
          const actor = actorOf(targets[i]);
          if (seen.has(actor.uuid)) continue;
          seen.add(actor.uuid);
          await actor.applyDamage(damages, { ...payload.options[i], isDelta: true, origin: message, originatingMessage: message });
          results.push(actor);
        }
        return results;
      };
    }
    if (data.kind === "area") {
      const scene = targets[0];
      const cls = CONFIG[payload.documentName]?.documentClass;
      if (targets.length !== 1 || scene.documentName !== "Scene" || !["Region", "MeasuredTemplate"].includes(payload.documentName)
        || !cls || !payload.data?.length || payload.data.some(d => d.flags?.dnd5e?.activity !== activity.uuid)) {
        throw new Error(actionText("SourceChanged"));
      }
      const allowedKeys = payload.documentName === "Region"
        ? ["name", "color", "shapes", "levels", "restriction", "attachment", "visibility", "highlightMode", "flags", "elevation"]
        : ["t", "type", "user", "x", "y", "direction", "distance", "angle", "width", "fillColor", "borderColor", "texture", "flags", "elevation"];
      if (payload.data.some(row => Object.keys(row).some(k => !allowedKeys.includes(k)))) throw new Error(actionText("Unsupported"));
      return () => scene.createEmbeddedDocuments(payload.documentName, payload.data, payload.options);
    }
    throw new Error(actionText("Unsupported"));
  }

  function wrapMethod(prototype, key, wrapper) {
    if (!prototype || typeof prototype[key] !== "function") return;
    if (!methods.has(prototype)) methods.set(prototype, new Set());
    if (methods.get(prototype).has(key)) return;
    const original = prototype[key];
    if (!originals.has(prototype)) originals.set(prototype, new Map());
    originals.get(prototype).set(key, original);
    prototype[key] = wrapper(original);
    methods.get(prototype).add(key);
  }

  function nativeMethod(activity, key) {
    for (let proto = Object.getPrototypeOf(activity); proto; proto = Object.getPrototypeOf(proto)) {
      const method = originals.get(proto)?.get(key);
      if (method) return method;
    }
    throw new Error(actionText("Unsupported"));
  }

  async function rowsFor(uuids) {
    const rows = [];
    for (const uuid of [...new Set(uuids)]) {
      const doc = await resolve(uuid);
      if (!doc) throw new Error(actionText("TargetChanged"));
      rows.push({ uuid, actorUuid: actorOf(doc)?.uuid ?? null, name: doc.name ?? actorOf(doc)?.name ?? uuid,
        sceneName: doc.parent?.documentName === "Scene" ? doc.parent.name : null,
        position: doc.documentName === "Token" ? `${doc.x ?? "?"}, ${doc.y ?? "?"}; ${doc.elevation ?? 0}` : null });
    }
    return rows;
  }

  function summonNeedsGM(activity, source) {
    if (!game.user.can("TOKEN_CREATE") || !game.settings.get("dnd5e", "allowSummoning")) return true;
    const originMatches = actor => actor.getFlag?.("dnd5e", "summon.origin") === activity.item.uuid;
    if (!source.pack && (!source.prototypeToken.actorLink || originMatches(source))) return !source.isOwner;
    const imported = list(game.actors).find(actor => actor.isOwner
      && (actor.getFlag?.("dnd5e", "isAutoImported") || actor.getFlag?.("dnd5e", "summonedCopy"))
      && (actor._stats?.compendiumSource === source.uuid || actor._stats?.duplicateSource === source.uuid)
      && (!actor.prototypeToken.actorLink || originMatches(actor)));
    return !imported && !game.user.can("ACTOR_CREATE");
  }

  function installActions() {
    for (const entry of Object.values(CONFIG?.DND5E?.activityTypes ?? {})) {
      const proto = entry?.documentClass?.prototype;
      wrapMethod(proto, "applyEnchantment", original => async function(profileId, item, options = {}) {
        if (game.user.isGM || item.isOwner || item.inCompendium) return original.call(this, profileId, item, options);
        const uuids = await requestAction("enchant", this, options.chatMessage, await rowsFor([item.uuid]), { profileId, concentrationUuid: options.concentration?.uuid ?? null });
        const effect = await resolve(uuids[0]);
        if (effect) Hooks.callAll("dnd5e.applyEnchantment", effect.parent, effect, { activity: this, chatMessage: options.chatMessage });
        return effect;
      });
      wrapMethod(proto, "placeSummons", original => async function(options = {}) {
        if (game.user.isGM) return original.call(this, options);
        const profile = this.profiles.find(p => p._id === options.profile);
        if (!profile || !canvas.scene) return original.call(this, options);
        const sourceUuid = this.summon.mode === "cr" ? await this.queryActor(profile) : profile.uuid;
        if (!sourceUuid) return;
        const source = await resolve(sourceUuid);
        if (!source) throw new Error(actionText("SourceChanged"));
        if (!summonNeedsGM(this, source)) {
          if (this.summon.mode !== "cr") return original.call(this, options);
          const descriptor = Object.getOwnPropertyDescriptor(this, "queryActor");
          this.queryActor = async () => sourceUuid;
          try { return await original.call(this, options); }
          finally {
            if (descriptor) Object.defineProperty(this, "queryActor", descriptor);
            else delete this.queryActor;
          }
        }
        const placements = await this.getPlacement(source.prototypeToken, profile, options);
        if (!placements?.length) return [];
        const plain = placements.map(({ prototypeToken, ...placement }) => placement);
        const uuids = await requestAction("summon", this, usageMessages.get(this), await rowsFor([canvas.scene.uuid]), {
          options, sourceUuid, sourceName: source.name, placements: plain, sceneUuid: canvas.scene.uuid
        });
        const tokens = (await Promise.all(uuids.map(resolve))).filter(Boolean);
        Hooks.callAll("dnd5e.postSummon", this, profile, tokens, options);
        return tokens;
      });
      wrapMethod(proto, "_finalizeUsage", original => async function(config, results) {
        usageMessages.set(this, results?.message);
        try { return await original.call(this, config, results); }
        finally { usageMessages.delete(this); }
      });
      wrapMethod(proto, "shouldHideChatButton", original => function(button, message) {
        if (button.action === "placeTemplate" && !game.user.isGM && owns(this.actor) && gmIds().length && canvas.scene) return false;
        return original.call(this, button, message);
      });
      if (proto && typeof proto.placeSummons === "function" && !methods.get(proto)?.has("canSummon")) {
        let owner = proto, descriptor;
        while (owner && !(descriptor = Object.getOwnPropertyDescriptor(owner, "canSummon"))) owner = Object.getPrototypeOf(owner);
        if (descriptor?.get) {
          Object.defineProperty(proto, "canSummon", { configurable: true, get() {
            return descriptor.get.call(this) || (!game.user.isGM && gmIds().length > 0 && owns(this.actor));
          } });
          methods.get(proto).add("canSummon");
        }
      }
    }
    const transformProto = CONFIG?.DND5E?.activityTypes?.transform?.documentClass?.prototype;
    if (transformProto && !methods.get(transformProto)?.has("canTransform")) {
      let owner = transformProto, descriptor;
      while (owner && !(descriptor = Object.getOwnPropertyDescriptor(owner, "canTransform"))) owner = Object.getPrototypeOf(owner);
      if (descriptor?.get) {
        Object.defineProperty(transformProto, "canTransform", { configurable: true, get() {
          return descriptor.get.call(this) || (this.transform.mode !== "form" && !game.user.isGM && owns(this.actor) && gmIds().length > 0);
        } });
        if (!methods.has(transformProto)) methods.set(transformProto, new Set());
        methods.get(transformProto).add("canTransform");
      }
    }
    const sceneProto = CONFIG?.Scene?.documentClass?.prototype;
    wrapMethod(sceneProto, "createEmbeddedDocuments", original => async function(name, data, options = {}) {
      if (game.user.isGM || !["Region", "MeasuredTemplate"].includes(name) || options.pack || !data.length) {
        return original.call(this, name, data, options);
      }
      const cls = CONFIG[name]?.documentClass;
      if (!cls || data.every(row => new cls(row, { parent: this }).canUserModify(game.user, "create"))) {
        return original.call(this, name, data, options);
      }
      const uuid = data[0].flags?.dnd5e?.activity;
      if (!uuid || data.some(row => row.flags?.dnd5e?.activity !== uuid)) return original.call(this, name, data, options);
      const activity = areaOrigins.get(data) ?? await resolve(uuid);
      if (!activity || !owns(activity.actor)) return original.call(this, name, data, options);
      const uuids = await requestAction("area", activity, usageMessages.get(activity), await rowsFor([this.uuid]), {
        documentName: name, data, options: { keepId: Boolean(options.keepId), dnd5e: copy(options.dnd5e ?? {}) }
      });
      return (await Promise.all(uuids.map(resolve))).filter(Boolean);
    });
  }

  function renderActions(message, root) {
    const request = flag(message, ACTION);
    for (const button of root.querySelectorAll("[data-dio-transition]")) {
      const cancel = button.dataset.dioTransition === "cancel";
      button.disabled = cancel ? !(responsible() || message.author?.id === game.user.id) : !responsible();
      button.addEventListener("click", event => {
        event.preventDefault(); event.stopPropagation();
        if (button.disabled) return;
        button.disabled = true;
        void serial(async () => {
          if (!cancel) await applyAction(message);
          else {
            const data = flag(message, ACTION);
            if (data?.state === "pending" && (responsible() || message.author?.id === game.user.id)) {
              data.state = "cancelled"; await saveAction(message, data);
            }
          }
        }).catch(error => { button.disabled = false; notify(error); });
      });
    }
    if (request || game.user.isGM) return;
    const source = message.getAssociatedActivity?.({ scaled: true });
    // The native tray is hidden when all recorded targets are foreign. Mount the
    // same system component for the author so it can prepare an approval request.
    if (owns(source?.actor) && message.author?.id === game.user.id && !message.flags?.["midi-qol"] && !message.system?.midi
      && !root.querySelector("effect-application") && typeof message.system?.getEffects === "function") {
      void message.system.getEffects().then(effects => {
        if (!effects.length || root.isConnected === false || root.querySelector("effect-application")) return;
        const component = document.createElement("effect-application");
        if (typeof component._prepareEffectData !== "function") return;
        component.effects = effects;
        (root.querySelector(".message-content") ?? root).appendChild(component);
      }).catch(notify);
    }
    root.addEventListener("click", event => {
      const areaButton = event.target?.closest?.('[data-action="placeTemplate"]');
      const placement = globalThis.dnd5e?.canvas?.TemplatePlacement ?? game.system?.canvas?.TemplatePlacement;
      if (areaButton && source && owns(source.actor) && !game.user.can("REGION_CREATE") && placement?.fromActivity) {
        event.preventDefault(); event.stopImmediatePropagation();
        if (areaButton.disabled) return;
        areaButton.disabled = true;
        usageMessages.set(source, message);
        void placement.fromActivity(source).catch(notify).finally(() => {
          usageMessages.delete(source); areaButton.disabled = false;
        });
        return;
      }
      const transformButton = event.target?.closest?.('[data-action="transformActor"]');
      if (transformButton && source?.transform?.mode !== "form" && owns(source?.actor) && !flag(message, "transformRequestUuid")) {
        event.preventDefault(); event.stopImmediatePropagation();
        const targets = typeof source.transformActor === "function" && game.user.targets?.size
          ? [...game.user.targets] : globalThis.dnd5e?.utils?.getSceneTargets?.() ?? [];
        if (!targets.length && game.user.character) targets.push(game.user.character);
        void defer(source, { midiOptions: { targetsToUse: targets } }, message).catch(notify);
        return;
      }
      const button = event.target?.closest?.('[data-action="apply"], [data-action="applyDamage"]');
      const component = button?.closest?.("effect-application, damage-application");
      const activity = message.getAssociatedActivity?.({ scaled: true });
      if (!component || !activity || !owns(activity.actor)) return;
      const kind = component.tagName?.toLowerCase() === "damage-application" ? "damage" : "effects";
      const uuids = actionTargets(component);
      if (!uuids.length || uuids.every(uuid => {
        const doc = globalThis.fromUuidSync?.(uuid);
        return doc?.isOwner && actorOf(doc)?.isOwner;
      })) return;
      event.preventDefault(); event.stopImmediatePropagation();
      if (button.disabled) return;
      button.disabled = true;
      void (async () => {
        const payload = kind === "damage" ? { damages: copy(component.damages), options: uuids.map(uuid => {
          const { multiplier, ignore, downgrade } = component.getMergedOptions(uuid);
          return copy({ multiplier, ignore, downgrade });
        }) }
          : { effectUuids: component.effects.filter(e => component.effectChecked(e.uuid)).map(e => e.uuid),
            effectNames: component.effects.filter(e => component.effectChecked(e.uuid)).map(e => e.name) };
        if (kind === "effects" && !payload.effectUuids.length) return;
        await requestAction(kind, activity, message, await rowsFor(uuids), payload);
        if (game.settings.get("dnd5e", "autoCollapseChatTrays") !== "manual") component.open = false;
      })().catch(notify).finally(() => { button.disabled = false; });
    }, true);
  }

  function markup(data) {
    const status = text(data.state === "preparing" ? "Preparing" : data.state === "pending" ? "Pending"
      : data.state === "processing" ? "Processing" : data.state === "applied" ? "Applied"
        : data.state === "cancelled" ? "Cancelled" : "Failed");
    const rows = data.targets.map(row => `<li><strong>${escape(row.name)}</strong>${row.sceneName ? ` — ${escape(row.sceneName)}` : ""}${row.state === "applied" ? ` · ${escape(text("Applied"))}` : ""}${row.error ? ` · ${escape(row.error)}` : ""}</li>`).join("");
    return `<section class="dio-transform-card"><strong>${escape(text("Title"))}</strong><p>${escape(data.casterName)} · ${escape(data.itemName)}</p><p>${escape(text("Form"))}: <strong>${escape(data.formName)}</strong></p><ul>${rows}</ul><p>${escape(status)}</p>${data.error ? `<p>${escape(data.error)}</p>` : ""}${data.state === "pending" ? `<button type="button" data-dio-transform="apply"><i class="fa-solid fa-frog"></i> ${escape(text("Apply"))}</button>` : ""}${["pending", "preparing"].includes(data.state) ? `<button type="button" data-dio-transform="cancel">${escape(text("Cancel"))}</button>` : ""}</section>`;
  }

  async function save(message, data) {
    await message.update({ [`flags.${moduleId}.${REQUEST}`]: data, content: markup(data) });
  }

  async function defer(activity, config, message) {
    if (!message?.uuid || typeof message.getFlag !== "function") throw new Error(text("NoMessage"));
    const previous = flag(message, "transformRequestUuid");
    if (previous) return; // the same use must never create a second approval
    const input = config.midiOptions?.targetsToUse ?? config.workflow?.targets ?? game.user?.targets;
    const targets = [];
    const seen = new Set();
    for (const value of list(input)) {
      const token = tokenDocument(value);
      const actor = token?.actor ?? value?.actor ?? (value?.documentName === "Actor" ? value : null);
      const uuid = token?.uuid ?? actor?.uuid;
      if (!actor || !uuid || seen.has(uuid)) continue;
      seen.add(uuid);
      targets.push({ uuid, actorUuid: actor.uuid, name: token?.name ?? actor.name,
        sceneName: token?.parent?.name ?? "", polymorphed: Boolean(actor.isPolymorphed),
        originalActor: actor.getFlag?.("dnd5e", "originalActor") ?? null, state: "pending" });
    }
    if (!targets.length) { ui.notifications?.warn(text("NoTargets")); return; }
    const profileId = message.getFlag("dnd5e", "transform.profile");
    const profile = activity.profiles?.find(p => p._id === profileId) ?? activity.profiles?.[0];
    const sourceUuid = message.getFlag("dnd5e", "transform.uuid") ?? (profile && await activity.queryActor(profile));
    const source = await resolve(sourceUuid);
    if (!source) { ui.notifications?.warn(text("NoForm")); return; }
    const workflow = config.workflow;
    const data = { version: 1, state: workflow ? "preparing" : "pending", originMessageUuid: message.uuid,
      activityUuid: activity.uuid, casterUuid: activity.actor.uuid, casterName: activity.actor.name,
      itemName: activity.item.name, formName: source.name, sourceUuid, targets,
      settings: activity.settings.toObject(), requiresConcentration: Boolean(activity.requiresConcentration),
      autoUndo: Boolean(globalThis.MidiQOL?.configSettings?.()?.autoUndoTransformations),
      duration: activity.duration?.toObject?.() ?? { value: activity.duration?.value, units: activity.duration?.units },
      startTime: Number(game.time?.worldTime ?? 0), controllerUuid: null };
    const card = await createGmRequest({ content: markup(data),
      speaker: ChatMessage.getSpeaker({ actor: activity.actor }), flags: { [moduleId]: { [REQUEST]: data } } });
    await message.setFlag(moduleId, "transformRequestUuid", card.uuid);
    if (workflow) {
      if (!uses.has(workflow)) uses.set(workflow, new Set());
      uses.get(workflow).add(card.uuid);
      // Native Midi expiry searches all forms of an original Actor. The adapter
      // records exact post-transform documents instead, on the GM after approval.
      // Do not populate Midi's transformedActorUuids / transformedActors here.
    } else {
      const effectId = message.system?.concentration;
      const effect = effectId && activity.actor.effects?.get?.(effectId);
      data.controllerUuid = effect?.uuid ?? null;
      await save(card, data);
    }
    if (!activeGM()) ui.notifications?.warn(text("NoGM"));
  }

  function install() {
    installActions();
    const types = globalThis.CONFIG?.DND5E?.activityTypes ?? {};
    let count = 0;
    for (const entry of Object.values(types)) {
      const prototype = entry?.documentClass?.prototype;
      if (!prototype || installed.has(prototype) || typeof prototype.transformActor !== "function") continue;
      const original = prototype.transformActor;
      prototype.transformActor = async function(config, message) {
        // DnD5e effect-based form changes use a different contract.
        if (this.transform?.mode === "form") return original.call(this, config, message);
        return defer(this, config, message);
      };
      installed.add(prototype);
      count++;
    }
    return count;
  }

  async function settled(workflow, aborted = false) {
    const ids = uses.get(workflow);
    if (!ids) return;
    uses.delete(workflow);
    const origin = workflow.chatCard ?? await resolve(workflow.itemCardUuid);
    const id = origin?.system?.concentration;
    const effect = id ? workflow.actor?.effects?.get?.(id) : null;
    for (const uuid of ids) {
      const card = await resolve(uuid);
      const data = flag(card, REQUEST);
      if (!data || data.state !== "preparing") continue;
      data.controllerUuid = effect?.uuid ?? null;
      data.state = aborted || workflow.aborted ? "cancelled" : "pending";
      if (data.state === "pending" && data.requiresConcentration && !effect) {
        data.state = "failed";
        data.error = text("NoConcentration");
      }
      await save(card, data);
    }
  }

  // DnD5e 6 linked transforms/reverts use canvas.scene internally. Keep the
  // dependency here, check before mutation, and never swap the global canvas.
  // Limit getActiveTokens to this use's saved targets so other linked copies
  // on the same scene cannot be transformed merely by sharing an Actor.
  async function nativeOperation(actor, tokens, operation) {
    if (actor.isToken || !tokens.length) return operation();
    if (!globalThis.canvas?.ready || tokens.some(t => t.parent?.id !== canvas.scene?.id)) {
      throw new Error(text("SceneRequired"));
    }
    const descriptor = Object.getOwnPropertyDescriptor(actor, "getActiveTokens");
    const replacement = () => tokens.map(t => t.object ?? ({ id: t.id, document: t, actor: t.actor }));
    Object.defineProperty(actor, "getActiveTokens", { configurable: true, value: replacement });
    try { return await operation(); }
    finally {
      if (actor.getActiveTokens === replacement) {
        if (descriptor) Object.defineProperty(actor, "getActiveTokens", descriptor);
        else delete actor.getActiveTokens;
      }
    }
  }

  function indexActor(actor) {
    const link = flag(actor, LINK);
    if (!actor?.isPolymorphed || !link?.controllerUuid || !link.autoUndo) return;
    for (const controller of [link.controllerUuid, ...(link.controllerAliases ?? [])]) {
      if (!bindings.has(controller)) bindings.set(controller, new Map());
      bindings.get(controller).set(actor.uuid, { ...link, actorUuid: actor.uuid });
    }
  }

  function forgetActor(uuid) {
    for (const [key, entries] of bindings) {
      entries.delete(uuid);
      if (!entries.size) bindings.delete(key);
    }
  }

  function linkedTokens(actor) {
    const tokens = [];
    for (const scene of list(game.scenes)) for (const token of list(scene.tokens)) {
      if (token.actorId === actor.id) tokens.push(token);
    }
    return tokens;
  }

  async function timer(data, caster, card) {
    if (!data.autoUndo || data.controllerUuid) return;
    const units = { second: 1, seconds: 1, round: 6, rounds: 6, minute: 60, minutes: 60,
      hour: 3600, hours: 3600, day: 86400, days: 86400 };
    const seconds = Number(data.duration?.value) * (units[data.duration?.units] ?? 0);
    if (!Number.isFinite(seconds) || seconds <= 0) return;
    const remaining = seconds - (Number(game.time?.worldTime ?? 0) - data.startTime);
    if (remaining <= 0) throw new Error(text("Expired"));
    const [effect] = await caster.createEmbeddedDocuments("ActiveEffect", [{
      name: `${text("Timer")}: ${data.itemName}`, img: "systems/dnd5e/icons/svg/activity/transform.svg",
      disabled: false, duration: { value: remaining, units: "seconds" },
      start: { time: Number(game.time?.worldTime ?? 0) },
      flags: { [moduleId]: { transformTimer: card.uuid } }
    }]);
    if (!effect) throw new Error(text("NoConcentration"));
    data.controllerUuid = effect.uuid;
    await save(card, data);
  }

  async function apply(card) {
    if (!responsible()) throw new Error(text("OtherGM"));
    const data = flag(card, REQUEST);
    if (!data || data.state !== "pending") return;
    const source = await resolve(data.sourceUuid);
    const origin = await resolve(data.originMessageUuid);
    const activity = await resolve(data.activityUuid) ?? origin?.getAssociatedActivity?.();
    const caster = await resolve(data.casterUuid);
    if (!source || !activity?.settings || !caster || !owns(caster, card.author)) throw new Error(text("MissingDocument"));
    if (data.requiresConcentration && effectEnded(await resolve(data.controllerUuid))) {
      data.state = "cancelled"; data.error = text("Expired"); await save(card, data); return;
    }
    const settings = new activity.settings.constructor(data.settings);
    // Resolve every target and check scene before creating any transformed Actor.
    const groups = new Map();
    for (const row of data.targets) {
      if (row.state !== "pending") continue;
      const document = await resolve(row.uuid);
      const token = tokenDocument(document);
      const actor = token?.actor ?? (document?.documentName === "Actor" ? document : null);
      if (!actor || actor.uuid !== row.actorUuid || Boolean(actor.isPolymorphed) !== row.polymorphed
        || (actor.getFlag?.("dnd5e", "originalActor") ?? null) !== row.originalActor) {
        throw new Error(`${row.name}: ${text("TargetChanged")}`);
      }
      if (!actor.isToken && settings.transformTokens && (!token || !canvas?.ready || token.parent?.id !== canvas.scene?.id)) {
        throw new Error(text("SceneRequired"));
      }
      if (!groups.has(actor.uuid)) groups.set(actor.uuid, { actor, rows: [], tokens: [] });
      const group = groups.get(actor.uuid); group.rows.push(row); if (token) group.tokens.push(token);
    }
    for (const group of groups.values()) {
      // Native linked reversion deletes the transformed Actor. Reverting only
      // selected copies would strand any unselected copy of that same form.
      if (!group.actor.isToken && group.actor.isPolymorphed) {
        const selected = new Set(group.tokens.map(t => t.uuid));
        if (linkedTokens(group.actor).some(t => !selected.has(t.uuid))) throw new Error(text("SharedForm"));
      }
    }
    data.state = "processing";
    await save(card, data); // durable guard before the first mutation
    try {
      await timer(data, caster, card);
      for (const group of groups.values()) {
        let actor = group.actor;
        let tokens = group.tokens;
        try {
          if (actor.isPolymorphed) {
            const oldUuid = actor.uuid;
            const reverted = await nativeOperation(actor, tokens, () => actor.revertOriginalForm({ renderSheet: false }));
            actor = tokenDocument(reverted)?.actor ?? reverted;
            if (actor?.documentName !== "Actor") throw new Error(text("RevertFailed"));
            forgetActor(oldUuid);
            if (tokenDocument(reverted)) tokens = [reverted];
          }
          // Capture the created linked Actor through a documented hook too:
          // transformTokens:false returns no Token/Actor from transformInto.
          let createdActor = null;
          const createHook = Hooks.on("createActor", (created, options) => {
            if (options?.dioTransformationRequest === card.uuid) createdActor = created;
          });
          let result;
          try {
            result = await nativeOperation(actor, tokens, () => actor.transformInto(source, settings,
              { renderSheet: false, dioTransformationRequest: card.uuid }));
          } finally { Hooks.off("createActor", createHook); }
          const changed = Array.isArray(result) ? result : result ? [result] : [];
          const poly = changed[0]?.actor ?? createdActor ?? (actor.isToken ? actor.token?.actor : null);
          if (!poly?.isPolymorphed) throw new Error(text("TransformFailed"));
          const link = { requestUuid: card.uuid, targetUuids: tokens.map(t => t.uuid),
            controllerUuid: data.controllerUuid, autoUndo: data.autoUndo };
          if (group.actor.uuid === data.casterUuid && data.controllerUuid) {
            const id = data.controllerUuid.split(".").at(-1);
            const copy = poly.effects?.get?.(id);
            if (copy && copy.uuid !== data.controllerUuid) link.controllerAliases = [copy.uuid];
          }
          await poly.setFlag(moduleId, LINK, link);
          indexActor(poly);
          for (let i = 0; i < group.rows.length; i++) {
            Object.assign(group.rows[i], { state: "applied", resultActorUuid: poly.uuid,
              resultTokenUuid: changed[i]?.uuid ?? tokens[i]?.uuid ?? null });
          }
        } catch (error) {
          for (const row of group.rows) { row.state = "failed"; row.error = error.message; }
        }
        await save(card, data);
      }
      data.state = data.targets.every(t => t.state === "applied") ? "applied" : "failed";
    } catch (error) { data.state = "failed"; data.error = error.message; }
    await save(card, data);
    refreshHud();
  }

  async function revert(actor, expectedRequest = null) {
    if (!actor?.isPolymorphed) return;
    const link = flag(actor, LINK);
    if (expectedRequest && link?.requestUuid !== expectedRequest) return; // old use cannot undo a new one
    const uuid = actor.uuid;
    if (busyReverts.has(uuid)) return;
    busyReverts.add(uuid);
    try {
      let tokens = [];
      if (!actor.isToken) tokens = linkedTokens(actor);
      const reverted = await nativeOperation(actor, tokens, () => actor.revertOriginalForm({ renderSheet: false }));
      if (!reverted) throw new Error(text("RevertFailed"));
      // Native unlinked revert replaces the Token; resolve old uuid only for
      // a diagnostic, never use an original Actor id to revert sibling NPCs.
      forgetActor(uuid);
      refreshHud();
      return true;
    } finally { busyReverts.delete(uuid); }
  }

  async function command(message) {
    if (!responsible()) return;
    const data = flag(message, COMMAND);
    if (!data || data.state !== "pending") return;
    const token = tokenDocument(await resolve(data.tokenUuid));
    const actor = token?.actor;
    const author = message.author;
    const allowed = author?.isGM || (actor?.testUserPermission?.(author, "OWNER") && token?.testUserPermission?.(author, "OWNER"));
    if (!actor || actor.uuid !== data.actorUuid || !allowed) {
      await message.setFlag(moduleId, COMMAND, { ...data, state: "failed" }); return;
    }
    await message.setFlag(moduleId, COMMAND, { ...data, state: "processing" });
    try {
      await revert(actor);
      await message.update({ content: escape(text("Reverted")), [`flags.${moduleId}.${COMMAND}`]: { ...data, state: "done" } });
    } catch (error) {
      await message.update({ content: escape(error.message), [`flags.${moduleId}.${COMMAND}`]: { ...data, state: "failed" } });
      notify(error);
    }
  }

  async function requestRevert(token) {
    const actor = token?.actor;
    if (!actor?.isPolymorphed || !(game.user.isGM || (actor.isOwner && token.isOwner))) return;
    if (responsible()) return serial(() => revert(actor));
    if (!activeGM()) throw new Error(text("NoGM"));
    const message = await createGmRequest({ content: escape(`${text("Revert")}: ${token.name}`),
      flags: { [moduleId]: { [COMMAND]: { tokenUuid: token.uuid, actorUuid: actor.uuid, state: "pending" } } } });
    if (responsible()) await serial(() => command(message));
  }

  function decorateHud(app, root) {
    const token = tokenDocument(app?.object);
    const show = Boolean(token?.actor?.isPolymorphed && (game.user?.isGM || (token.actor.isOwner && token.isOwner)));
    const previous = root.querySelector(".dio-token-hud-revert");
    if (!show) { previous?.remove(); return; }
    if (previous) return;
    const button = document.createElement("button");
    button.type = "button"; button.className = "control-icon dio-token-hud-revert";
    button.title = text("Revert"); button.setAttribute("aria-label", text("Revert"));
    button.innerHTML = '<i class="fa-solid fa-rotate-left"></i>';
    button.addEventListener("pointerdown", event => event.stopPropagation());
    button.addEventListener("click", async event => {
      event.preventDefault(); event.stopPropagation();
      if (button.disabled) return;
      button.disabled = true;
      try { await requestRevert(token); }
      catch (error) { notify(error); }
      finally { button.disabled = false; }
    });
    (root.querySelector(".col.right") ?? root).appendChild(button);
  }

  function renderChat(message, element) {
    const root = element?.[0] ?? element;
    if (!root?.querySelectorAll) return;
    renderActions(message, root);
    // Keep the original card, replacing only its unsafe scene-selection button.
    if (flag(message, "transformRequestUuid")) {
      root.querySelectorAll('[data-action="transformActor"]').forEach(button => { button.hidden = true; button.disabled = true; });
      root.addEventListener("click", event => {
        if (!event.target?.closest?.('[data-action="transformActor"]')) return;
        event.preventDefault(); event.stopImmediatePropagation();
      }, true);
    }
    for (const button of root.querySelectorAll("[data-dio-transform]")) {
      button.disabled = !responsible();
      if (!responsible()) button.title = text("OtherGM");
      button.addEventListener("click", event => {
        event.preventDefault(); event.stopPropagation();
        if (!responsible()) return;
        button.disabled = true;
        void serial(async () => {
          if (button.dataset.dioTransform === "apply") await apply(message);
          else {
            const data = flag(message, REQUEST);
            if (data && ["pending", "preparing"].includes(data.state)) { data.state = "cancelled"; await save(message, data); }
          }
        }).catch(error => { button.disabled = false; notify(error); });
      });
    }
  }

  async function cleanup(effect) {
    if (!responsible() || !effectEnded(effect)) return;
    const entries = bindings.get(effect.uuid);
    if (!entries) return;
    for (const link of [...entries.values()]) {
      const actor = await resolve(link.actorUuid);
      if (!actor?.isPolymorphed || flag(actor, LINK)?.requestUuid !== link.requestUuid) {
        forgetActor(link.actorUuid); continue;
      }
      try {
        const reverted = await revert(actor, link.requestUuid);
        // A self-transform keeps the original Actor's concentration while
        // copying it to the playable form. A break on that copy must also end
        // the original concentration, after restoring the character.
        if (reverted && effect.uuid !== link.controllerUuid) {
          const originalController = await resolve(link.controllerUuid);
          if (originalController && !effectEnded(originalController)) await originalController.delete();
        }
      }
      catch (error) { console.warn(`${moduleId} | Deferred transformation cleanup`, error); }
    }
  }

  function effectChanged(effect, deleted = false) {
    if (!responsible() || (!deleted && !effectEnded(effect)) || !bindings.has(effect.uuid)) return;
    // Let the event's native handlers finish; enqueue only the linked records.
    void serial(() => cleanup(deleted ? { uuid: effect.uuid, disabled: true } : effect));
  }

  async function restore() {
    if (!responsible()) return;
    bindings.clear();
    list(game.actors).forEach(indexActor);
    for (const scene of list(game.scenes)) for (const token of list(scene.tokens)) indexActor(token.actor);
    for (const uuid of [...bindings.keys()]) {
      const effect = await resolve(uuid);
      if (effectEnded(effect)) await cleanup(effect ?? { uuid, disabled: true });
    }
    for (const message of list(game.messages)) if (flag(message, COMMAND)?.state === "pending") await command(message);
  }

  async function cancelActions(workflow) {
    const originUuid = workflow?.itemCardUuid ?? workflow?.chatCard?.uuid;
    if (!originUuid) return;
    for (const uuid of waiting.keys()) {
      const card = await resolve(uuid), data = flag(card, ACTION);
      if (card?.author?.id === game.user.id && data?.messageUuid === originUuid && data.state === "pending") {
        data.state = "cancelled"; await saveAction(card, data);
      }
    }
  }

  function ready() {
    install();
    Hooks.on("midi-qol.RollComplete", workflow => { void settled(workflow).catch(notify); });
    Hooks.on("midi-qol.preAbort", workflow => {
      void settled(workflow, true).catch(notify);
      void cancelActions(workflow).catch(notify);
    });
    Hooks.on("midi-qol.preCleanup", workflow => { if (workflow?.aborted) void settled(workflow, true).catch(notify); });
    Hooks.on("renderChatMessageHTML", renderChat);
    Hooks.on("updateChatMessage", resumeAction);
    Hooks.on("dnd5e.createMeasuredTemplate", (activity, data) => {
      if (Array.isArray(data)) areaOrigins.set(data, activity);
    });
    Hooks.on("deleteChatMessage", card => {
      const waiter = waiting.get(card.uuid);
      if (waiter) { waiting.delete(card.uuid); waiter.reject(new Error(actionText("cancelled"))); }
    });
    // A reload loses the awaiting Activity continuation. Cancel only this
    // client's old pending requests; never replay them as a fresh Activity.use.
    for (const card of list(game.messages)) {
      const data = flag(card, ACTION);
      if (card.author?.id === game.user.id && data?.state === "pending" && data.clientId === clientId && !waiting.has(card.uuid)) {
        data.state = "cancelled"; void saveAction(card, data).catch(notify);
      }
    }
    Hooks.on("createChatMessage", message => { if (flag(message, COMMAND)) void serial(() => command(message)); });
    Hooks.on("deleteActiveEffect", effect => effectChanged(effect, true));
    Hooks.on("updateActiveEffect", effect => effectChanged(effect));
    Hooks.on("updateActor", actor => { forgetActor(actor.uuid); indexActor(actor); });
    Hooks.on("deleteActor", actor => forgetActor(actor.uuid));
    Hooks.on("canvasReady", () => { void serial(restore); });
    // Connection changes only affect restoration when the designated GM changes.
    // Normal player joins/leaves must not materialize Actors on every scene or
    // scan chat history. Actor/effect hooks and canvasReady still handle changes.
    let lastActiveGMId = activeGM()?.id ?? null;
    Hooks.on("userConnected", () => {
      const nextActiveGMId = activeGM()?.id ?? null;
      if (nextActiveGMId === lastActiveGMId) return;
      lastActiveGMId = nextActiveGMId;
      if (!game.user?.isGM) return;
      if (responsible()) void serial(restore);
      // Only a GM handover changes the approval permissions of existing cards.
      for (const card of list(game.messages)) {
        if (flag(card, ACTION)?.state === "pending" || flag(card, REQUEST)?.state === "pending") void ui.chat?.updateMessage?.(card);
      }
    });
    void serial(restore);
  }

  return { ready, install, decorateHud, renderChat, settled, apply, requestRevert, restore, effectChanged, requestAction, applyAction, resumeAction, cancelActions };
}
