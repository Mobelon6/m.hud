'use strict';
async function exercisePanel(registerLocalDiagnostics,installDiagnostics,createDiagnosticsCore) {
  let checks=0;
  const eq=(x,y,label)=>{if(!Object.is(x,y))throw Error((label??"equal")+": "+JSON.stringify(x)+" != "+JSON.stringify(y));checks++};
  function fixture(isGM, storage=null) {
    let ids=0,mode={mode:"off",userIds:[]},hookId=0,timerId=0,downloads=0,sets=0,renders=0;
    const hooks=new Map(),timers=new Map(),settings=new Map(),menus=new Map();
    const user={id:"gm",role:isGM?4:1,isGM};
    class Node {
      constructor(tag){this.tagName=tag;this.children=[];this.style={};this.handlers={};this.value="";this.disabled=false;this.textContent="";}
      append(node){this.children.push(node);node.parent=this;}
      replaceChildren(...nodes){this.children=[];nodes.forEach(n=>this.append(n))}
      addEventListener(name,fn){this.handlers[name]=fn;}
      setAttribute(){} focus(){} select(){this.selected=true;}
      remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this)}
      click(){if(this.tagName==="a"){downloads++;return;}return this.handlers.click?.();}
    }
    const body=new Node("body");
    const host={
      game:{user,users:[user,{id:"p",name:"Player",isGM:false}],world:{id:"world"},version:"14.368",system:{id:"dnd5e",version:"6.0.5"},modules:new Map([["dio-combat-hud",{id:"dio-combat-hud",version:"0.2.520",active:true}]]),
        settings:{register(_m,k,v){settings.set(k,v)},registerMenu(_m,k,v){menus.set(k,v)},get(){return mode},async set(_m,k,v){sets++;mode=v;settings.get(k)?.onChange(v)}},i18n:{localize:k=>k.split(".").at(-1)}},
      Hooks:{on(name,fn){const m=hooks.get(name)??new Map();m.set(++hookId,{fn,once:false});hooks.set(name,m);return hookId},once(name,fn){const m=hooks.get(name)??new Map();m.set(++hookId,{fn,once:true});hooks.set(name,m);return hookId},off(name,id){hooks.get(name)?.delete(id)}},
      foundry:{applications:{api:{ApplicationV2:class{constructor(){this.rendered=false;this.content=new Node("content");}async render(){renders++;const r=await this._renderHTML();this._replaceHTML(r,this.content);this.rendered=true;return this}async close(){this.rendered=false;this.content.replaceChildren();}}}}},
      document:{createElement:t=>new Node(t),body},crypto:{randomUUID:()=>`id-${++ids}`},console:{error(){return 42},warn(){}},
      window:{addEventListener(){},removeEventListener(){}},
      setTimeout(fn){timers.set(++timerId,fn);return timerId},clearTimeout(id){timers.delete(id)},
      TextEncoder:class{encode(s){return Uint8Array.from(s,c=>c.charCodeAt(0)&255)}},Blob:class{constructor(parts,options){this.parts=parts;this.options=options}},
      URL:{createObjectURL(blob){if(blob.options.type!=="application/zip")throw Error("wrong MIME");return "blob:test"},revokeObjectURL(){}}
    };
    const emit=(name,...args)=>{for(const [id,v] of [...(hooks.get(name)??[])]){if(v.once)hooks.get(name).delete(id);v.fn(...args)}};
    const settle=async()=>{for(let i=0;i<20;i++)await Promise.resolve()};
    async function tick(){await settle();const current=[...timers];timers.clear();for(const [,fn] of current)fn();await settle();}
    const api=installDiagnostics(host,createDiagnosticsCore);
    const panelApi=registerLocalDiagnostics(api,host,storage);
    const Panel=menus.get("diagnosticsLocalMenu").type;
    return {host,api,panelApi,Panel,menus,timers,emit,settle,tick,downloads:()=>downloads,sets:()=>sets,renders:()=>renders,mode:()=>mode};
  }
  const gm=fixture(true);
  eq(gm.menus.get("diagnosticsLocalMenu").restricted,true);
  eq(registerLocalDiagnostics(gm.api,gm.host),gm.panelApi);
  gm.api.capture("before ready");await gm.settle();eq(gm.timers.size,0);
  gm.emit("init");gm.emit("ready");await gm.tick();
  eq(gm.renders(),0,"startup errors never open the panel");
  const panel=new gm.Panel();eq(panel.rendered,false);eq(new gm.Panel(),panel);
  await panel.render({force:true});eq(panel.rendered,true);
  const nodes=()=>{const result=[];const walk=n=>{result.push(n);n.children.forEach(walk)};walk(panel.content);return result};
  const find=(tag,label)=>nodes().find(n=>n.tagName===tag&&n.textContent===label);
  const summaries=()=>nodes().filter(n=>n.tagName==="summary");
  eq(summaries().length,1);eq(summaries()[0].textContent.includes("before ready"),true);
  const ack=find("button","Acknowledge");await ack.click();
  eq(gm.api.snapshot().errors[0].count,1);eq(summaries()[0].textContent.startsWith("Seen"),true);
  await panel.close();await gm.tick();eq(panel.rendered,false);
  const before=gm.renders();
  for(let i=0;i<109;i++)gm.host.console.error("repeated combat error");
  gm.api.capture("new group after closing");
  await gm.tick();eq(gm.timers.size,0);eq(gm.renders(),before);
  eq(panel.rendered,false);eq(gm.api.snapshot().errors.some(r=>r.count===109),true);
  await panel.render({force:true});
  const select=nodes().find(n=>n.tagName==="select");select.value="selected";select.handlers.change();
  const checkbox=nodes().find(n=>n.tagName==="input"&&n.value==="p");checkbox.checked=true;checkbox.handlers.change();
  const beforeOpen=gm.renders();
  gm.api.capture("new error");await gm.tick();eq(gm.renders(),beforeOpen);
  eq(nodes().find(n=>n.tagName==="select"),select);
  await find("button","Refresh").click();eq(nodes().find(n=>n.tagName==="select").value,"selected");
  eq(nodes().find(n=>n.tagName==="input"&&n.value==="p").checked,true);
  await find("button","Save").click();eq(gm.sets(),1);eq(gm.mode().userIds[0],"p");eq(gm.api.snapshot().extended,false);
  await find("button","Export").click();eq(gm.downloads(),1);
  gm.host.navigator={userAgent:"Foundry Electron/40"};
  await find("button","Export").click();eq(gm.downloads(),1,"no desktop blob request");
  const backup=nodes().find(n=>n.tagName==="textarea");
  eq(backup.hidden,false);eq(backup.selected,true);
  eq(JSON.parse(backup.value)["errors.json"].includes("new error"),true);
  gm.host.game.user.isGM=false;gm.host.game.user.role=1;gm.emit("updateUser",gm.host.game.user,{role:1});await gm.settle();eq(panel.rendered,false);
  gm.api.capture("demoted");await gm.tick();eq(panel.rendered,false);
  const p=fixture(false);p.emit("init");p.emit("ready");p.api.capture("player failure");await p.tick();eq(p.renders(),0);
  const forbidden=new p.Panel();await forbidden.render();eq(forbidden.content.children.length,0);
  eq(p.downloads(),0);eq(p.sets(),0);
  let loaded=0, requested=false, directory="";
  const remote={recordId:"r:remote:1",count:2,lastObservedAt:"2026-12-14T01:00:00.000Z",source:"module:test",userId:"p",clientId:"remote",error:{message:"remote failure",stack:""}};
  const storage={
    status:()=>({root:directory,target:"worlds/world/dio-diagnostics-world",status:"stored",queue:{pending:0}}),
    async saveDirectory(value){directory=value},
    async collect({refreshPeers=false}={}){loaded++;requested=refreshPeers;return {target:"worlds/world/dio-diagnostics-world",reports:[],errors:[remote],unavailable:[],failures:[]}}
  };
  const shared=fixture(true,storage);shared.emit("init");shared.emit("ready");
  const sharedPanel=new shared.Panel();await sharedPanel.render({force:true});
  const sharedNodes=()=>{const out=[];const walk=n=>{out.push(n);n.children.forEach(walk)};walk(sharedPanel.content);return out};
  const sharedButton=label=>sharedNodes().find(n=>n.tagName==="button"&&n.textContent===label);
  await sharedButton("Refresh").click();eq(loaded,1);
  eq(sharedNodes().some(n=>n.tagName==="summary"&&n.textContent.includes("remote failure")),true);
  await sharedButton("ExportAll").click();eq(requested,true);eq(shared.downloads(),1);
  const dir=sharedNodes().find(n=>n.tagName==="input"&&n.type==="text");dir.value="reports";
  await sharedButton("SaveDirectory").click();eq(directory,"reports");
  const notification=fixture(true);let updates=0;const remove=notification.api.subscribeErrors(()=>updates++);
  notification.api.capture("a");notification.api.capture("b");await notification.settle();eq(updates,1);
  remove();notification.api.capture("c");await notification.settle();eq(updates,1);
  notification.api.dispose();
  return checks;
}
(async()=>{ const {registerLocalDiagnostics}=await import('../scripts/diagnostics/local-menu.js');const {installDiagnostics}=await import('../scripts/diagnostics/client.js');const {createDiagnosticsCore}=await import('../scripts/diagnostics/core.js');console.log('PASS: diagnostics local panel, '+await exercisePanel(registerLocalDiagnostics,installDiagnostics,createDiagnosticsCore)+' assertions');})().catch(error=>{console.error(error);process.exitCode=1;});
