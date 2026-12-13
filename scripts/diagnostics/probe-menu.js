import { createProbeService } from "./probes.js";

const MODULE = "dio-combat-hud";
const menus = new WeakMap();
export async function openDiagnosticProbes(host = globalThis) {
  if (!host.game?.user?.isGM || !menus.has(host)) return false;
  await menus.get(host)();
  return true;
}
export function registerDiagnosticProbes(host = globalThis) {
  if (menus.has(host)) return true;
  const service = createProbeService(host);
  const localize = key => host.game.i18n.localize("DIOHUD.Diagnostics.Probe." + key);
  // A narrowly scoped synthetic endpoint on every client, not a report channel.
  // Never replace a query belonging to another registration.
  const handler = (data, context) => service.handle(data, context);
  let queryReady = false;
  function tryQuery() {
    try {
      const queries = host.CONFIG?.queries;
      if (!queries) return;
      if (!Object.hasOwn(queries, service.queryName)) queries[service.queryName] = handler;
      queryReady = queries[service.queryName] === handler;
    } catch { queryReady = false; }
  }
  tryQuery();
  if (!queryReady) host.Hooks?.once("ready", tryQuery);
  const Base = host.foundry?.applications?.api?.ApplicationV2;
  if (!Base) return false;
  let panel;
  class DiagnosticProbeMenu extends Base {
    constructor(...args) {
      super(...args);
      if (panel) return panel;
      panel = this;
    }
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
      if (!queryReady) add("p", localize("NetworkUnavailable"));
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
      const run = (key, operation, needsQuery = false) => {
        const button = add("button", localize(key)); button.type = "button"; buttons.push({button, needsQuery});
        button.disabled = needsQuery && !queryReady;
        button.addEventListener("click", async () => {
          if (!host.game.user?.isGM || button.disabled || (needsQuery && !queryReady)) return;
          buttons.forEach(({button}) => button.disabled = true);
          result.textContent = localize("Running");
          try {
            const report = await operation();
            if (report.marker) marker.value = report.marker;
            result.textContent = JSON.stringify(report, null, 2);
          } catch (error) {
            result.textContent = localize("Failed") + ": " + String(error?.message ?? error);
          } finally { buttons.forEach(({button, needsQuery}) => button.disabled = needsQuery && !queryReady); }
        });
      };
      run("Network", () => service.network(select.value), true);
      run("Write", () => service.createFile());
      run("Read", () => service.checkAsPlayer(select.value, marker.value.trim()), true);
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
  menus.set(host, () => {
    if (!panel) panel = new DiagnosticProbeMenu();
    return panel.render({force: true});
  });
  return true;
}
