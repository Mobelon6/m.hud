import { createProbeService } from "./probes.js";

const MODULE = "dio-combat-hud";
export function registerDiagnosticProbes(host = globalThis) {
  const service = createProbeService(host);
  const localize = key => host.game.i18n.localize("DIOHUD.Diagnostics.Probe." + key);
  // A narrowly scoped synthetic endpoint on every client, not a report channel.
  // Never replace a query belonging to another registration.
  if (!host.CONFIG?.queries || Object.hasOwn(host.CONFIG.queries, service.queryName)) return false;
  host.CONFIG.queries[service.queryName] = (data, context) => service.handle(data, context);
  const Base = host.foundry?.applications?.api?.ApplicationV2;
  if (!Base) return false;
  class DiagnosticProbeMenu extends Base {
    static DEFAULT_OPTIONS = {
      id: "dio-diagnostic-probes", tag: "div", position: { width: 580 },
      window: { title: "DIOHUD.Diagnostics.Probe.Name" }
    };
    async _renderHTML() {
      const root = host.document.createElement("div");
      if (!host.game.user?.isGM) return root;
      const add = (tag, text, parent = root) => {
        const node = host.document.createElement(tag);
        node.textContent = text; parent.append(node); return node;
      };
      add("p", localize("Hint"));
      add("label", localize("Player"));
      const select = add("select", "");
      add("option", "—", select).value = "";
      for (const user of host.game.users) {
        if (user.active && user.isGM === false) add("option", user.name, select).value = user.id;
      }
      add("label", localize("Marker"));
      const marker = add("input", ""); marker.type = "text"; marker.placeholder = "UUID";
      const result = host.document.createElement("pre");
      result.style.whiteSpace = "pre-wrap";
      result.style.overflowWrap = "anywhere";
      const buttons = [];
      const run = (key, operation) => {
        const button = add("button", localize(key)); button.type = "button"; buttons.push(button);
        button.addEventListener("click", async () => {
          if (!host.game.user?.isGM) return;
          buttons.forEach(b => b.disabled = true);
          result.textContent = localize("Running");
          try {
            const report = await operation();
            if (report.marker) marker.value = report.marker;
            result.textContent = JSON.stringify(report, null, 2);
          } catch (error) {
            result.textContent = localize("Failed") + ": " + String(error?.message ?? error);
          } finally { buttons.forEach(b => b.disabled = false); }
        });
      };
      run("Network", () => service.network(select.value));
      run("Write", () => service.createFile());
      run("Read", () => service.checkAsPlayer(select.value, marker.value.trim()));
      add("p", localize("Cleanup"));
      root.append(result);
      return root;
    }
    _replaceHTML(result, content) { content.replaceChildren(result); }
  }
  host.game.settings.registerMenu(MODULE, "diagnosticsProbeMenu", {
    name: "DIOHUD.Diagnostics.Probe.Name", label: "DIOHUD.Diagnostics.Probe.Name",
    hint: "DIOHUD.Diagnostics.Probe.Hint", icon: "fa-solid fa-flask",
    type: DiagnosticProbeMenu, restricted: true
  });
  return true;
}
