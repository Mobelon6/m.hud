// Manual synthetic Foundry V14 probe; never imported by the manifest/main.js.
import {createActivityRequests} from "./requests.js";
export const ACTIVITY_PROBE_QUERY="dio-combat-hud.activityRequestProbe";
const actorUuid="DioSynthetic.Actor",activityUuid="DioSynthetic.Activity",scope="dio-synthetic-probe-v1";
export function installActivityRequestProbe(host=globalThis,{waitMs=60000,timeoutMs=10000}={}){
  const game=host.game;
  if(!game?.ready||!game.user||!host.CONFIG?.queries||!host.Hooks?.on||!host.Hooks?.off)
    throw Error("Run the synthetic probe after Foundry ready");
  const sessionId=host.crypto?.randomUUID?.();
  if(!sessionId)throw Error("Secure random UUID unavailable");
  let format="window",disposed=false,last=null,executions=0,holds=0,releases=0,errors=0;
  const lookupUser=id=>game.users.get(id);
  const owner=user=>user?.active===true&&user.isGM===false&&lookupUser(user.id)===user;
  // Plain local fixtures: NEVER resolve or mutate a real game document.
  const actor={uuid:actorUuid,name:"DIO TEST Actor",items:new Map(),testUserPermission:owner};
  const item={id:"synthetic",actor,system:{activities:new Map()},testUserPermission:owner};
  const activity={id:"synthetic",uuid:activityUuid,name:"DIO TEST Activity",actor,item};
  actor.items.set(item.id,item);item.system.activities.set(activity.id,activity);
  const approvals=[Object.freeze({category:"charges",code:"insufficient",subject:"synthetic",state:"violation"})];
  const selection=()=>({actorUuid,activityUuid,selection:{slot:null,scaling:0,action:false,spellSlot:false,resources:[]}});
  const report=error=>{errors++;host.console?.warn?.("DIO synthetic request probe",error);};
  const service=createActivityRequests({queryName:ACTIVITY_PROBE_QUERY,queries:host.CONFIG.queries,
    currentUser:()=>game.user,activeGM:()=>game.users.activeGM,lookupUser,sessionId,
    resolveUuid:async uuid=>uuid===actorUuid?actor:uuid===activityUuid?activity:null,
    inspect:async({request})=>{
      const s=request.selection;
      return s.slot===null&&s.scaling===0&&!s.action&&!s.spellSlot&&!s.resources.length
        ?{scope,spendModes:["native"],approvals}:null;
    },
    waitMs,timeoutMs,schedule:(fn,ms)=>host.setTimeout(fn,ms),unschedule:id=>host.clearTimeout(id),
    document:host.document,localize:key=>game.i18n.localize(key),format:()=>format,
    createMessage:data=>host.ChatMessage.create({...data,content:"<p>DIO synthetic request probe — no game data</p>"}),
    refreshMessage:(message,options)=>host.ui.chat.updateMessage(message,options),
    beginHold:()=>{holds++;return {};},endHold:()=>{releases++;},onError:report});
  if(!service.register()){service.dispose();throw Error("Probe already registered in this client");}
  const hooks=[];
  function on(name,callback){hooks.push([name,host.Hooks.on(name,callback)]);}
  function dispose(){
    if(disposed)return;disposed=true;
    for(const [name,id] of hooks)host.Hooks.off(name,id);
    service.dispose();
  }
  try{
    on("renderChatMessageHTML",(message,html)=>{service.renderChat(message,html);});
    on("deleteChatMessage",message=>service.deleteChat(message));
    on("userConnected",()=>{Promise.resolve().then(()=>service.reconcile());});
    on("updateUser",()=>{Promise.resolve().then(()=>service.reconcile());});
  }catch(e){dispose();throw e;}
  function start(){
    if(disposed||game.user.isGM!==false||last?.state==="pending")throw Error("Use an idle player probe");
    const operation={},record={operation,state:"pending",valid:true,id:null};
    const handle=service.start(operation,{options:{scope,validate:async()=>record.valid&&owner(game.user),
      execute:async()=>{executions++;return true;}},selection:selection(),actorName:actor.name,activityName:activity.name,approvals});
    record.id=handle.id;last=record;
    handle.result.then(({state})=>{record.state=state;});
    return handle;
  }
  function setFormat(value){
    if(disposed||game.user!==game.users.activeGM||!["window","chat","both"].includes(value))throw Error("Select probe format as active GM");
    format=value;service.refresh();
  }
  function status(){return {sessionId,format,disposed,last:last?{id:last.id,state:last.state}:null,executions,holds,releases,errors};}
  return Object.freeze({start,setFormat,status,reconcile:service.reconcile,
    invalidate:()=>{if(last)last.valid=false;},cancel:()=>last?service.cancel(last.operation):false,dispose});
}
