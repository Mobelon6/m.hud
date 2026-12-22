import { createLocalReportTools } from "./local-report.js";
import { saveLocalZip } from "./save-local.js";

const MODULE = "dio-combat-hud";
const MODE = "diagnosticsExtended";
const registered = new WeakMap();

export function registerLocalDiagnostics(diagnostics, host = globalThis, storage = null) {
  if (registered.has(host)) return registered.get(host);
  const Base = host.foundry?.applications?.api?.ApplicationV2;
  if (!Base) return null;
  const tools = createLocalReportTools(), review = tools.createReview();
  const isGM = () => host.game?.user?.isGM === true;
  const t = key => host.game.i18n.localize("DIOHUD.Diagnostics.Local." + key);
  // Collect errors without opening, focusing or rebuilding a window during play.
  let panel = null, selectedMode = null, collected = null;
  const reviewSnapshot=()=>{
    const snapshot=diagnostics.snapshot();
    if (!snapshot || !collected) return snapshot;
    const records=new Map(collected.errors.map(r=>[r.recordId,r]));
    for (const r of snapshot.errors) if ((records.get(r.recordId)?.count??0)<=r.count) records.set(r.recordId,r);
    return {...snapshot,errors:[...records.values()]};
  };
  class LocalDiagnosticsPanel extends Base {
    constructor(...args) {
      // Keep one window instance.
      super(...args);
      if (panel) return panel;
      panel = this;
    }
    static DEFAULT_OPTIONS = {
      id: "dio-local-diagnostics", tag: "div", position: { width: 650, height: 620 },
      window: { title: "DIOHUD.Diagnostics.Local.Name", resizable: true }
    };
    async _renderHTML() {
      const root = host.document.createElement("section");
      if (!isGM()) return root;
      root.style.display = "flex"; root.style.flexDirection = "column"; root.style.gap = "8px";
      const add = (tag, content, parent = root) => {
        const node = host.document.createElement(tag); node.textContent = content;
        parent.append(node); return node;
      };
      add("p", t("Scope"));
      add("p", t("ManualHint"));
      const modeGroup = add("fieldset", "");
      add("legend", t("Mode"), modeGroup);
      add("p", t("ModeHint"), modeGroup);
      const current = host.game.settings.get(MODULE, MODE) ?? {mode:"off",userIds:[]};
      const mode = add("select", "", modeGroup);
      for (const [value,label] of [["off","Standard"],["all","All"],["selected","Selected"]]) add("option", t(label), mode).value = value;
      // Preserve unfinished edits when refreshing.
      const chosenMode = selectedMode?.mode ?? current.mode;
      mode.value = ["off","all","selected"].includes(chosenMode) ? chosenMode : "off";
      const userList = add("div", "", modeGroup), inputs = [];
      const chosenIds = selectedMode?.userIds ?? current.userIds;
      const chosen = new Set(Array.isArray(chosenIds) ? chosenIds : []);
      for (const user of host.game.users ?? []) {
        const label = add("label", "", userList);
        const box = add("input", "", label); box.type = "checkbox"; box.value = user.id;
        box.checked = chosen.has(user.id); inputs.push(box);
        add("span", user.name, label);
      }
      const consoleLabel = add("label", "", modeGroup);
      const details = add("input", "", consoleLabel);
      details.type = "checkbox";
      details.checked = (selectedMode ?? current).consoleDetails === true;
      details.disabled = mode.value === "off";
      add("span", t("ConsoleDetails"), consoleLabel);
      const remember = () => {
        details.disabled = mode.value === "off";
        selectedMode = {mode:mode.value, consoleDetails:details.checked && !details.disabled, userIds:inputs.filter(x=>x.checked).map(x=>x.value)};
        userList.hidden = mode.value !== "selected";
      };
      details.addEventListener("change", remember);
      mode.addEventListener("change", remember);
      inputs.forEach(box=>box.addEventListener("change", remember));
      userList.hidden = mode.value !== "selected";
      const result = add("p", "");
      const button = (parent, key, handler) => {
        const b=add("button",t(key),parent); b.type="button";
        b.addEventListener("click", async () => {
          if (!isGM() || b.disabled) return;
          b.disabled = true;
          try { await handler(); }
          catch { result.textContent = t("Failed"); }
          finally { b.disabled = false; }
        });
        return b;
      };
      button(modeGroup,"Save",async()=>{
        remember();
        const value = selectedMode;
        if (!["off","all","selected"].includes(value.mode)) throw Error("Invalid mode");
        await host.game.settings.set(MODULE,MODE,value);
        if (selectedMode === value) selectedMode = null;
        result.textContent=t("Saved");
      });
      if (storage) {
        const group=add("fieldset","");
        add("legend",t("Directory"),group);
        add("p",t("PublicHint"),group);
        let state;
        try { state=storage.status(); } catch { state={root:"",target:null,status:"failed"}; }
        const field=add("input","",group); field.type="text"; field.value=state.root;
        field.placeholder=t("DefaultDirectory");
        field.setAttribute("aria-label",t("Directory"));
        add("p",t("ActualPath")+": "+(state.target??"—"),group);
        add("p",t("StorageStatus")+": "+t("State_"+state.status)+(state.queue?.pending?" · "+t("Pending")+": "+state.queue.pending:""),group);
        if (state.lastPath) add("p",t("LastSaved")+": "+state.lastPath,group);
        if (state.queue?.rejected) add("p",t("RejectedPackets")+": "+state.queue.rejected,group);
        button(group,"ChooseDirectory",async()=>{
          const Picker=host.foundry?.applications?.apps?.FilePicker;
          if (!Picker) throw Error("FilePicker unavailable");
          const picker=new Picker({type:"folder",activeSource:"data",current:field.value,callback:(target)=>{
            if (!isGM()) return;
            if (picker.activeSource!=="data") { result.textContent=t("DataOnly"); return; }
            field.value=target;
          }});
          await picker.render({force:true});
        });
        button(group,"SaveDirectory",async()=>{
          await storage.saveDirectory(field.value);
          collected=null;
          await this.render({force:true});
        });
      }
      const actions=add("div","");
      const backup=add("textarea","");
      backup.readOnly=true; backup.hidden=true; backup.rows=8;
      backup.setAttribute("aria-label",t("TextBackup"));
      const showBackup = (files = null) => {
        if (!isGM()) return;
        const snapshot=diagnostics.snapshot();
        if (!snapshot) throw Error("No snapshot");
        // Preserve the same data as the five ZIP entries without requiring
        // downloads, clipboard permission, a server path or a new session.
        backup.value=JSON.stringify(files??tools.reportFiles(snapshot),null,2);
        backup.hidden=false;
        backup.focus(); backup.select();
      };
      button(actions,"TextBackup",()=>{
        showBackup();
        result.textContent=t("TextHint");
      });
      button(actions,"Export",async()=>{
        const snapshot=diagnostics.snapshot();
        if (!snapshot) throw Error("No snapshot");
        const encoder=new host.TextEncoder();
        const archive=tools.zip(tools.reportFiles(snapshot),s=>encoder.encode(s));
        const filename="dio-diagnostics-local-"+new Date().toISOString().replace(/[:.]/g,"-")+".zip";
        try {
          const status=await saveLocalZip(host,archive,filename,isGM);
          if (!isGM()) return;
          if (status==="saved") result.textContent=t("SavedFile");
          else if (status==="requested") result.textContent=t("Exported");
          else if (status==="cancelled") result.textContent=t("Cancelled");
          else { showBackup(); result.textContent=t("TextHint"); }
        } catch (error) {
          if (!isGM()) return;
          showBackup();
          result.textContent=t("SaveFailed")+" "+t("TextHint");
        }
      });
      if (storage) button(actions,"ExportAll",async()=>{
        let prepared;
        const prepare=()=>prepared??=(async()=>{
          collected=await storage.collect({refreshPeers:true});
          if (!isGM()) throw Error("GM only");
          return tools.combinedReportFiles(diagnostics.snapshot(),collected);
        })();
        result.textContent=t("Collecting");
        const filename="dio-diagnostics-world-"+new Date().toISOString().replace(/[:.]/g,"-")+".zip";
        const encode=s=>new host.TextEncoder().encode(s);
        try {
          // Open native save dialog before asynchronous network/disk reads.
          const status=await saveLocalZip(host,async()=>tools.zip(await prepare(),encode),filename,isGM);
          if (!isGM()) return;
          if (status==="saved") result.textContent=t("SavedFile");
          else if (status==="requested") result.textContent=t("Exported");
          else if (status==="cancelled") result.textContent=t("Cancelled");
          else if (status==="unavailable") { showBackup(await prepare()); result.textContent=t("TextHint"); }
        } catch {
          if (!isGM()) return;
          try { showBackup(await prepare()); result.textContent=t("SaveFailed")+" "+t("TextHint"); }
          catch { result.textContent=t("Failed"); }
        }
      });
      button(actions,"Refresh",async()=>{
        if (storage) {
          result.textContent=t("Collecting");
          collected=await storage.collect();
        }
        await this.render({force:true});
      });
      if (collected) add("p",t("Coverage")+": "+collected.reports.length+" · "+t("UnavailableClients")+": "+collected.unavailable.length+" · "+t("FailedFiles")+": "+collected.failures.length);
      const snapshot=reviewSnapshot();
      if (!snapshot) { add("p",t("Unavailable")); return root; }
      const rows=review.rows(snapshot);
      add("h3",t("Errors")+" ("+rows.filter(r=>r.unread).length+"/"+rows.length+")");
      const list=add("div","");
      list.style.overflowY="auto"; list.style.minHeight="120px"; list.style.flex="1";
      if (!rows.length) add("p",t("Empty"),list);
      for (const {record,unread} of rows) {
        const item=add("details","",list);
        const summary=add("summary",(unread?t("New"):t("Seen"))+" · "+(record.operation?.startsWith("console.") ? record.operation+" · " : "")+record.source+" · ×"+record.count+" · "+record.error.message.slice(0,120),item);
        summary.style.fontWeight=unread?"bold":"normal";
        add("p",record.lastObservedAt+" · "+(record.userId??snapshot.identity?.userId??"unknown")+" / "+record.clientId,item);
        if (record.location) add("p",record.location,item);
        add("p",record.error.message,item).style.overflowWrap="anywhere";
        add("pre",record.error.stack,item).style.whiteSpace="pre-wrap";
        if(unread)button(item,"Acknowledge",()=>{
          if(review.acknowledge(reviewSnapshot(),record.recordId,record.count)) return this.render({force:true});
        });
      }
      const losses=(snapshot.stats?.evictedOccurrences??0)+(snapshot.stats?.droppedErrors??0);
      if(losses) add("p",t("Losses")+": "+losses);
      return root;
    }
    _replaceHTML(result,content) {
      if (!isGM()) { content.replaceChildren(); return; }
      content.replaceChildren(result);
    }
  }
  host.game.settings.registerMenu(MODULE,"diagnosticsLocalMenu",{
    name:"DIOHUD.Diagnostics.Local.Name",label:"DIOHUD.Diagnostics.Local.Name",hint:"DIOHUD.Diagnostics.Local.Scope",
    icon:"fa-solid fa-stethoscope",type:LocalDiagnosticsPanel,restricted:true
  });
  host.Hooks.on("updateUser",(user,changes)=>{
    if(user?.id!==host.game?.user?.id || !changes || !("role" in changes))return;
    if(!isGM()) { if(panel?.rendered) void panel.close(); selectedMode=null; collected=null; }
  });
  const api=Object.freeze({});
  registered.set(host,api);
  return api;
}
