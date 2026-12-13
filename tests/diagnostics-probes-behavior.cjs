'use strict';
async function probeTests(createProbeService) {
  let checks = 0;
  function eq(a,b) { if (!Object.is(a,b)) throw Error(JSON.stringify(a)+" != "+JSON.stringify(b)); checks++; }
  const id = "11111111-1111-4111-8111-111111111111";
  const gm = { id: "gm", isGM: true, active: true };
  const player = { id: "p", isGM: false, active: true };
  const other = { id: "b", isGM: false, active: true };
  const users = new Map([["gm",gm],["p",player],["b",other]]); users.activeGM = gm;
  const files = new Map();
  let writes = 0, reads = 0, deny = false, hidden = false;
  function fixture(user) {
    const host = {game:{user,users,world:{id:"world"}},crypto:{randomUUID:()=>id},
      location:{href:"https://test.example/game",origin:"https://test.example"},
      URL: class {constructor(route){this.origin="https://test.example";this.protocol="https:";this.href=this.origin+route;}},
      File: class {constructor(parts,name){this.parts=parts;this.name=name}},
      AbortController: class {abort(){}}, setTimeout(){return 1},clearTimeout(){},
      TextDecoder:class {decode(v){return v===undefined?"":v.text}},
      foundry:{utils:{getRoute:p=>"/"+p},applications:{apps:{FilePicker:{
        async createDirectory(source,target){eq(source,"data");eq(target,"worlds/world/dio-diagnostics-probe-"+id)},
        async upload(source,target,file){writes++;files.set(target+"/"+file.name,file.parts[0]);return {path:target+"/"+file.name}},
        async browse(source,target){return {files:hidden && !user.isGM?[]:[...files.keys()].filter(p=>p.startsWith(target+"/"))}}
      }}}},
      async fetch(url,options){
        reads++;eq(options.redirect,"error");
        if(deny && !user.isGM)return {status:403,ok:false};
        const body=files.get(url.replace("https://test.example/",""));
        if(!body)return {status:404,ok:false};
        let done=false;
        return {ok:true,status:200,body:{getReader:()=>({async read(){if(done)return {done:true};done=true;return {done:false,value:{text:body,byteLength:body.length}}},async cancel(){}})}};
      }
    };
    return {host,service:createProbeService(host)};
  }
  const g=fixture(gm), p=fixture(player), b=fixture(other);
  player.query=(name,data)=>{eq(name,g.service.queryName);return p.service.handle(data,{user:gm})};
  other.query=(name,data)=>b.service.handle(data,{user:gm});
  gm.query=(name,data)=>g.service.handle(data,{user:player});
  eq((await g.service.handle({kind:"push",id},{user:player})).status,"rejected");
  eq((await p.service.handle({kind:"roundtrip",id},{user:other})).status,"rejected");
  eq((await p.service.handle({kind:"read",id,path:"secret"},{user:gm})).status,"rejected");
  eq((await p.service.handle({kind:"read",id:"../private"},{user:gm})).status,"rejected");
  eq((await p.service.handle({kind:"read",id},{})).status,"rejected");
  eq(reads,0);
  const network=await g.service.network("p");eq(network.returned,true);eq(network.receivedFromSelectedUser,true);eq(network.privacy,"not-verified");
  let refused=false;try{await p.service.createFile()}catch{refused=true}eq(refused,true);eq(writes,0);
  const saved=await g.service.createFile();eq(saved.direct,"marker-readable");eq(saved.listed,true);eq(writes,1);eq(saved.durable,"not-verified");
  const visible=await g.service.checkAsPlayer("b",id);eq(visible.disclosure,"observed");eq(visible.player.direct,"marker-readable");
  hidden=true;const hiddenOnly=await g.service.checkAsPlayer("b",id);eq(hiddenOnly.player.listed,false);eq(hiddenOnly.disclosure,"observed");
  deny=true;const denied=await g.service.checkAsPlayer("b",id);eq(denied.player.direct,"denied");eq(denied.disclosure,"not-proven-private");
  users.activeGM=other;refused=false;try{await g.service.createFile()}catch{refused=true}eq(refused,true);eq(writes,1);
  return checks;
}
(async()=>{ const {createProbeService}=await import('../scripts/diagnostics/probes.js'); console.log('PASS: diagnostics synthetic probes, '+await probeTests(createProbeService)+' assertions'); })().catch(error=>{console.error(error);process.exitCode=1;});
