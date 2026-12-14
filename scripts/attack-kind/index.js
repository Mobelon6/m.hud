// Extend the native DnD5e attack form through its public roll/render hooks.
// The native attackMode, rather than a replacement damage formula, carries
// handedness through the attack message and Midi-QOL workflow to damage.
export function createAttackKindSelector({ localize } = {}) {
  const fieldName = "dioCombatHudAttackKind";
  const processes = new WeakMap();
  const controls = new WeakMap();
  const bonusMode = value => ["offhand", "thrown-offhand"].includes(value);
  const list = value => Array.from(value?.values?.() ?? value ?? []).filter(option => option?.value && !option.rule);
  const t = key => localize?.(key) ?? game.i18n.localize(key);

  function eligible(process) {
    const activity = process?.subject ?? process?.activity;
    const item = activity?.item ?? process?.item;
    return activity?.type === "attack" && item?.type === "weapon"
      && !["spell", "unarmed"].includes(activity?.attack?.type?.classification);
  }

  function resolve(state, value, kind) {
    const normal = state.modes.filter(option => !bonusMode(option.value));
    const bonus = state.modes.filter(option => bonusMode(option.value));
    if (kind === "bonus" && bonus.length) {
      if (bonus.some(option => option.value === value)) return value;
      if (value === "thrown" && bonus.some(option => option.value === "thrown-offhand")) return "thrown-offhand";
      return bonus.find(option => option.value === "offhand")?.value ?? bonus[0].value;
    }
    if (!bonusMode(value) && normal.some(option => option.value === value)) return value;
    const paired = value === "thrown-offhand" ? "thrown" : "oneHanded";
    return normal.find(option => option.value === paired)?.value ?? normal[0]?.value ?? value;
  }

  function apply(process, state, value, kind) {
    const mode = resolve(state, value, kind);
    state.kind = bonusMode(mode) ? "bonus" : "action";
    state.mode = mode;
    process.attackMode = mode;
    return mode;
  }

  function prepare(process, dialog, { defaultKind = null, canUseTwoHanded = null } = {}) {
    if (!eligible(process)) return false;
    const item = (process.subject ?? process.activity)?.item ?? process.item;
    // This is an explicit per-roll choice, not an eligibility check for the
    // tabletop two-weapon rule. Extend only this dialog's copied options;
    // never change the Item, its properties or character flags.
    const supplied = dialog?.options?.attackModeOptions ?? item.system?.attackModes ?? [];
    const gripBlocked = typeof canUseTwoHanded === "function" && !canUseTwoHanded();
    const options = Array.from(supplied.values?.() ?? supplied)
      .filter(option => !gripBlocked || option?.value !== "twoHanded")
      .map(option => ({ ...option }));
    const modes = list(options);
    const add = (option, first = false) => {
      if (first) { modes.unshift(option); options.unshift(option); }
      else { modes.push(option); options.push(option); }
    };
    if (!modes.some(option => !bonusMode(option.value))) {
      const normal = list(item.system?.attackModes).find(option => !bonusMode(option.value) &&
        (!gripBlocked || option.value !== "twoHanded"));
      add(normal ? { ...normal } : { value: "oneHanded", label: t("DND5E.ATTACK.Mode.OneHanded") }, true);
    }
    if (!modes.some(option => option.value === "offhand")) {
      add({ value: "offhand", label: t("DND5E.ATTACK.Mode.Offhand") });
    }
    if (modes.some(option => option.value === "thrown") && !modes.some(option => option.value === "thrown-offhand")) {
      add({ value: "thrown-offhand", label: t("DND5E.ATTACK.Mode.ThrownOffhand") });
    }
    if (dialog) {
      dialog.options ??= {};
      dialog.options.attackModeOptions = options;
    }
    const state = { modes, mode: process.attackMode, kind: defaultKind ?? (bonusMode(process.attackMode) ? "bonus" : "action"),
      canUseTwoHanded, gripBlocked };
    const mode = apply(process, state, process.attackMode, state.kind);
    processes.set(process, state);
    // Also cover native/Midi fast-forward, which skips the form build hook.
    for (const roll of process.rolls ?? []) {
      roll.options ??= {};
      roll.options.attackMode = mode;
    }
    return true;
  }

  function validate(rolls, process) {
    const state = process && processes.get(process);
    if (!state?.canUseTwoHanded) return true;
    return !(rolls ?? []).some(roll => roll?.options?.attackMode === "twoHanded") ||
      (!state.gripBlocked && state.canUseTwoHanded());
  }

  function onBuild(app, roll, formData) {
    const process = app?.config;
    const state = process && processes.get(process);
    if (!state) return;
    const kind = formData?.get(fieldName) ?? state.kind;
    const value = formData?.get("attackMode") ?? state.mode;
    const mode = apply(process, state, value, kind);
    // Native buildConfig reads this FormData after the documented build hook.
    // set() updates both FormData and its parsed object in Foundry V14.
    if (formData && formData.get("attackMode") !== mode) formData.set("attackMode", mode);
    roll.options ??= {};
    roll.options.attackMode = mode;
  }

  function sync(app, record, state) {
    record.select.value = state.kind;
    const attackMode = app.element?.querySelector('select[name="attackMode"]');
    if (attackMode && Array.from(attackMode.options).some(option => option.value === state.mode)) attackMode.value = state.mode;
    if (attackMode && state.gripBlocked) attackMode.title = t("DIOHUD.AttackKind.GripBlocked");
  }

  function onRender(app) {
    const Native = game.system?.applications?.dice?.AttackRollConfigurationDialog;
    if (typeof Native !== "function" || !(app instanceof Native)) return false;
    const state = app.config && processes.get(app.config);
    const root = app.element;
    if (!state || !root?.querySelector) return false;
    const rollMode = root.querySelector('select[name="rollMode"]');
    const anchor = rollMode?.closest(".form-group");
    if (!anchor?.parentElement) return false;
    const previous = controls.get(app);
    if (previous?.root === root && root.contains(previous.group)) {
      sync(app, previous, state);
      return true;
    }
    if (previous) {
      previous.root.removeEventListener("change", previous.change, true);
      previous.group.remove();
    }

    // Reuse the actual native form-group structure/classes; no duplicate
    // roll window, custom CSS or replacement native buttons are required.
    const group = anchor.cloneNode(true);
    const select = group.querySelector('select[name="rollMode"]');
    const label = group.querySelector("label");
    if (!select || !label) return false;
    group.dataset.dioAttackKind = "";
    select.name = fieldName;
    select.id = `${app.id}-${fieldName}`;
    select.title = t("DIOHUD.AttackKind.Hint");
    if (state.gripBlocked) select.title += " " + t("DIOHUD.AttackKind.GripBlocked");
    label.textContent = t("DIOHUD.AttackKind.Label");
    label.htmlFor = select.id;
    const doc = root.ownerDocument;
    const options = ["action", "bonus"].map(value => {
      const option = doc.createElement("option");
      option.value = value;
      option.textContent = t(value === "action" ? "DIOHUD.AttackKind.Action" : "DIOHUD.AttackKind.Bonus");
      return option;
    });
    select.replaceChildren(...options);
    anchor.after(group);
    const record = { root, group, select, change: null };
    record.change = event => {
      const target = event.target;
      if (target !== select && target?.name !== "attackMode") return;
      const nativeMode = root.querySelector('select[name="attackMode"]');
      const value = nativeMode?.value ?? state.mode;
      const kind = target === select ? select.value : bonusMode(value) ? "bonus" : "action";
      apply(app.config, state, value, kind);
      sync(app, record, state);
      // Core's delegated form-change handler runs after this capture listener,
      // rebuilds the roll and retains situational/ammo/mastery/roll-mode fields.
    };
    root.addEventListener("change", record.change, true);
    controls.set(app, record);
    sync(app, record, state);
    app.setPosition?.({ height: "auto" });
    return true;
  }

  function onClose(app) {
    const record = controls.get(app);
    if (record) {
      record.root.removeEventListener("change", record.change, true);
      record.group.remove();
      controls.delete(app);
    }
    // Native configure() closes its application before the post-configuration
    // hook validates the rolls. Keep the weak process entry until that process
    // becomes unreachable, so closing the dialog cannot bypass validation.
  }

  return { eligible, prepare, validate, onBuild, onRender, onClose };
}
