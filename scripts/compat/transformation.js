// Midi's public transformActor boundary is deferred to a GM chat approval.
// No player-side update of a foreign Actor/Token, and no second Activity.use.
export function createTransformationCompatibility({ moduleId, refreshHud = () => {} }) {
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
  const activeGM = () => game.users?.activeGM ?? list(game.users).filter(u => u.isGM && u.active).sort((a, b) => String(a.id).localeCompare(String(b.id)))[0];
  const responsible = () => Boolean(game.user?.isGM && activeGM()?.id === game.user.id);
  const serial = fn => {
    const task = queue.then(fn);
    queue = task.catch(error => console.error(`${moduleId} | Transformation`, error));
    return task;
  };
  const notify = error => ui.notifications?.warn(error?.message ?? String(error));
  const resolve = async uuid => uuid ? fromUuid(uuid) : null;
  const tokenDocument = value => value?.document?.documentName === "Token" ? value.document
    : value?.documentName === "Token" ? value : null;
  const effectEnded = effect => !effect || effect.disabled === true || effect.duration?.expired === true;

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
    const card = await ChatMessage.create({ content: markup(data), whisper: gmIds(),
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
    const activity = await resolve(data.activityUuid);
    const caster = await resolve(data.casterUuid);
    if (!source || !activity?.settings || !caster) throw new Error(text("MissingDocument"));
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
    const message = await ChatMessage.create({ content: escape(`${text("Revert")}: ${token.name}`), whisper: gmIds(),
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

  function ready() {
    install();
    Hooks.on("midi-qol.RollComplete", workflow => { void settled(workflow).catch(notify); });
    Hooks.on("midi-qol.preAbort", workflow => { void settled(workflow, true).catch(notify); });
    Hooks.on("midi-qol.preCleanup", workflow => { if (workflow?.aborted) void settled(workflow, true).catch(notify); });
    Hooks.on("renderChatMessageHTML", renderChat);
    Hooks.on("createChatMessage", message => { if (flag(message, COMMAND)) void serial(() => command(message)); });
    Hooks.on("deleteActiveEffect", effect => effectChanged(effect, true));
    Hooks.on("updateActiveEffect", effect => effectChanged(effect));
    Hooks.on("updateActor", actor => { forgetActor(actor.uuid); indexActor(actor); });
    Hooks.on("deleteActor", actor => forgetActor(actor.uuid));
    Hooks.on("canvasReady", () => { void serial(restore); });
    Hooks.on("userConnected", () => { void serial(restore); });
    void serial(restore);
  }

  return { ready, install, decorateHud, renderChat, settled, apply, requestRevert, restore, effectChanged };
}
