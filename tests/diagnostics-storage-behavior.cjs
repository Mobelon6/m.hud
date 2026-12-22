'use strict';
async function exerciseStorage(createDiagnosticStorage, createDiagnosticsCore, createDeliveryProtocol, createLocalReportTools) {
  let checks=0;
  const eq=(x,y,label)=>{if(!Object.is(x,y))throw Error((label??"equal")+": "+JSON.stringify(x)+" != "+JSON.stringify(y));checks++};
  const ok=(v,label)=>{if(!v)throw Error(label??"expected truthy");checks++};
  const disk=new Map(), directories=new Set(["modules/dio-combat-hud","modules/dio-combat-hud/reports","reports"]), reservations=new Map();
  let active="gm", root="", ids=0, uploads=0, deny=false, dropAck=false, lastPacket;
  const services=new Map(), users=[{id:"gm",isGM:true,active:true},{id:"p",isGM:false,active:true}];
  function fixture(userId, reload=false) {
    const user=users.find(u=>u.id===userId), callbacks=new Map(), timers=new Map();
    const core=createDiagnosticsCore({sessionId:"session-"+(++ids),clientId:"client-"+(++ids)});
    core.setIdentity({worldId:"world",userId,role:user.isGM?4:1,sceneId:"hiddenScene"});
    core.setEnvironment({partial:false,moduleVersion:"0.2.524",foundryVersion:"14.368",systemId:"dnd5e",systemVersion:"6.0.5",packages:[]});
    const listeners=new Set();
    const diagnostics={snapshot:()=>core.snapshot(),subscribeErrors(fn){listeners.add(fn);return ()=>listeners.delete(fn)}};
    function error(msg){core.capture(msg,{context:{actorUuid:"Actor.secret"}});for(const fn of listeners)fn();}
    const peers=users.map(u=>({...u,async query(name,data){
      eq(name,"dio-combat-hud.diagnosticReport");
      if(data.kind==="report")lastPacket=data.raw;
      const reply=await services.get(u.id).handle(data,{user});
      if(dropAck && data.kind==="report"){dropAck=false;throw Error("lost ACK");}
      return reply;
    }}));
    Object.defineProperty(peers,"activeGM",{get(){return peers.find(u=>u.id===active)}});
    const reserve=reservations.get(userId)??new Map();reservations.set(userId,reserve);
    const host={
      game:{user,users:peers,world:{id:"world"},ready:true,settings:{register(){},get(){return root},async set(_m,_k,v){root=v}}},
      CONFIG:{queries:{}},crypto:{randomUUID:()=>"queue-"+(++ids)},performance:{getEntriesByType:()=>[{type:reload?"reload":"navigate"}]},
      Hooks:{on(n,fn){callbacks.set(n,fn);return n},once(n,fn){callbacks.set(n,fn);return n},off(n){callbacks.delete(n)}},
      sessionStorage:{getItem:k=>reserve.get(k),setItem:(k,v)=>reserve.set(k,v),removeItem:k=>reserve.delete(k)},
      setTimeout(fn){const id=++ids;timers.set(id,fn);return id},clearTimeout:id=>timers.delete(id),
      location:{href:"https://test/game",origin:"https://test"},
      URL:class{constructor(path){this.origin="https://test";this.protocol="https:";this.href=this.origin+path}},
      AbortController:class{abort(){}},TextDecoder:class{decode(v){return v?.text??""}},
      File:class{constructor(parts,name){this.parts=parts;this.name=name}},
      foundry:{utils:{getRoute:p=>"/"+p},applications:{apps:{FilePicker:{
        async browse(source,target){eq(source,"data");if(!directories.has(target))throw Error("missing");return {target,files:[...disk.keys()].filter(k=>k.startsWith(target+"/"))}},
        async createDirectory(_s,target){if(directories.has(target))throw Error("exists");directories.add(target)},
        async upload(_s,target,file){if(deny)throw Error("disk full");uploads++;const path=target+"/"+file.name;disk.set(path,file.parts[0]);return {path}}
      }}}},
      async fetch(url){const path=url.slice("https://test/".length);if(!disk.has(path))return {status:404,ok:false};
        const raw=disk.get(path);let done=false;return {status:200,ok:true,body:{getReader:()=>({async read(){if(done)return {done:true};done=true;return {done:false,value:{text:raw,byteLength:raw.length}}},async cancel(){}})}}}
    };
    const service=createDiagnosticStorage(host,diagnostics,createDeliveryProtocol());services.set(userId,service);service.register();
    return {host,service,core,error,callbacks,reserve,timers};
  }
  const gm=fixture("gm"), p=fixture("p");
  eq(typeof gm.host.CONFIG.queries[gm.service.queryName],"function");
  p.error("player failure");p.error("player failure");
  eq(p.timers.size,1,"burst is batched");
  await p.service.flush();eq(p.service.status().queue.pending,0);eq(uploads,1);
  const storedPath=[...disk.keys()][0], parsed=JSON.parse(disk.get(storedPath));
  const raw=lastPacket;
  eq(parsed.errors[0].count,2);eq(parsed.errors[0].userId,"p");
  eq(disk.size,1);ok(storedPath.startsWith("modules/dio-combat-hud/reports/dio-report-world_"));
  eq("sceneId" in parsed.errors[0],false);eq("actorUuid" in parsed.errors[0].context,false);
  eq((await gm.service.handle({kind:"report",raw},{user:users[0]})).status,"rejected");
  eq((await gm.service.handle({kind:"report",raw},{user:users[1]})).status,"ack");eq(uploads,1,"identical replay does not upload");
  eq(disk.size,1);eq((await p.service.handle({kind:"flush"},{user:users[1]})).status,"rejected");
  p.error("player failure");dropAck=true;await p.service.flush();eq(p.service.status().queue.pending,1);eq(uploads,2);
  p.callbacks.get("userConnected")();await p.service.flush();eq(p.service.status().queue.pending,0);eq(uploads,2);eq(disk.size,1);
  active=null;p.error("offline");await p.service.flush();eq(p.service.status().queue.pending,1);eq(p.service.status().status,"waiting-gm");ok(p.reserve.size);
  p.service.dispose();
  const restored=fixture("p");eq(restored.service.status().queue.pending,1);
  active="gm";restored.callbacks.get("userConnected")();await restored.service.flush();eq(restored.service.status().queue.pending,0);
  gm.error("gm failure");await gm.service.flush();
  eq(disk.size,1,"all clients use one report");
  const all=await gm.service.collect({refreshPeers:true});
  eq(all.failures.length,0);eq(all.unavailable.length,0);
  eq(all.errors.find(r=>r.error.message==="player failure").count,3,"cumulative reports merged");
  ok(all.errors.some(r=>r.error.message==="offline"));ok(all.errors.some(r=>r.error.message==="gm failure"));
  const files=createLocalReportTools().combinedReportFiles(gm.core.snapshot(),all);
  const manifest=JSON.parse(files["manifest.json"]);eq(manifest.otherClientsIncluded,true);eq(manifest.serverReportsIncluded,true);
  eq(manifest.completeHistory,false);eq(JSON.parse(files["errors.json"]).find(r=>r.error.message==="player failure").count,3);
  let denied=false;try{await restored.service.saveDirectory("reports")}catch{denied=true}eq(denied,true);
  denied=false;try{await gm.service.saveDirectory("../secret")}catch{denied=true}eq(denied,true);
  await gm.service.saveDirectory("reports");gm.error("new folder");await gm.service.flush();
  ok([...disk.keys()].some(k=>k.startsWith("reports/dio-report-world_")));
  ok(disk.has(storedPath),"old report retained");
  deny=true;restored.error("write failure");await restored.service.flush();eq(restored.service.status().queue.pending,1);
  deny=false;restored.callbacks.get("userConnected")();await restored.service.flush();eq(restored.service.status().queue.pending,0);
  eq(gm.service.status().lastPath.startsWith("reports/dio-report-world_"),true);
  eq(disk.size,2,"only one report per chosen directory");
  gm.service.dispose();
  const reloadedGM=fixture("gm",true);reloadedGM.error("after GM reload");await reloadedGM.service.flush();
  eq(disk.size,2,"same-tab GM reload reuses report");
  ok((await reloadedGM.service.collect()).errors.some(r=>r.error.message==="new folder"));
  const moved=(await reloadedGM.service.collect()).errors;
  ok(moved.some(r=>r.error.message==="player failure"),"moving folder keeps current session records");
  reloadedGM.service.dispose();
  const nextGM=fixture("gm");nextGM.error("next session");await nextGM.service.flush();
  eq(disk.size,3,"fresh navigation creates one new session file");
  const nextReport=await nextGM.service.collect();
  ok(nextReport.errors.some(r=>r.error.message==="next session"));eq(nextReport.errors.some(r=>r.error.message==="new folder"),false);
  const nextPath=nextGM.service.status().lastPath, beforeBroken=disk.get(nextPath);
  disk.set(nextPath,"malformed");nextGM.error("after corruption");await nextGM.service.flush();
  eq(disk.get(nextPath),"malformed","invalid existing report not overwritten");eq(nextGM.service.status().queue.pending,1);
  disk.set(nextPath,beforeBroken);nextGM.callbacks.get("userConnected")();await nextGM.service.flush();eq(nextGM.service.status().queue.pending,0);
  nextGM.core.setExtended(true);
  nextGM.core.recordEvent("console.info",{consoleText:"loading JournalEntry.sample"});
  nextGM.core.capture("missing RollTable.sample",{origin:"console",severity:"warning",
    location:"gm-screen-demo-cell-4",context:{documentUuid:"RollTable.sample"}});
  nextGM.callbacks.get("userConnected")();
  await nextGM.service.flush();
  const savedText=disk.get(nextPath);
  ok(savedText.includes("gm-screen-cell-4") && savedText.includes("consoleText"));
  ok(!savedText.includes("RollTable.sample") && !savedText.includes("JournalEntry.sample"));
  ok(JSON.stringify(nextGM.core.snapshot()).includes("RollTable.sample"));
  nextGM.service.dispose();
  gm.service.dispose();restored.service.dispose();
  return checks;
}
(async()=>{ const {createDiagnosticStorage}=await import('../scripts/diagnostics/storage.js'); const {createDiagnosticsCore}=await import('../scripts/diagnostics/core.js'); const {createDeliveryProtocol}=await import('../scripts/diagnostics/delivery.js'); const {createLocalReportTools}=await import('../scripts/diagnostics/local-report.js'); console.log('PASS: diagnostic storage, '+await exerciseStorage(createDiagnosticStorage,createDiagnosticsCore,createDeliveryProtocol,createLocalReportTools)+' assertions'); })().catch(error=>{console.error(error);process.exitCode=1;});
