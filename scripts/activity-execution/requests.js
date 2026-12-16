// Explicit assembly of isolated components. No main.js registration, hooks,
// setting defaults, or production inspection/continuation are supplied here.
import {createActivityRequestLifecycle} from "./request-lifecycle.js";
import {createActivityRequestInbox,createActivityRequestQueryHandler,ACTIVITY_REQUEST_QUERY} from "./request-inbox.js";
import {createActivityRequestChannel} from "./request-channel.js";
import {createActivityRequestTransport} from "./request-transport.js";
import {createActivityRequestPresentation,activityRequestPresentation} from "./request-presentation.js";
import {createActivityRequestChat,normalizeRequestFormat} from "./request-chat.js";

export function createActivityRequests({
  currentUser,activeGM,lookupUser,resolveUuid,inspect,queries,sessionId,
  queryName=ACTIVITY_REQUEST_QUERY,waitMs,timeoutMs,schedule,unschedule,document,localize,createMessage,refreshMessage,
  beginHold,endHold,format=()=>"window",onError=()=>{}
}={}) {
  if(typeof format!=="function")throw new TypeError("Expected format adapter");
  let channel,windowUI,chat,disposed=false,registered=false,refreshing=false,again=false;
  const report=e=>{try{onError(e);}catch{}};
  const lifecycle=createActivityRequestLifecycle({activeGM,lookupUser,sessionId,onError});
  const inbox=createActivityRequestInbox({currentUser,activeGM,lookupUser,resolveUuid,inspect,beginHold,endHold,onError,
    waitMs,schedule,unschedule,
    onChange:refresh,sendDecision:(u,d)=>channel.query(u,d),sendTerminal:(u,d)=>channel.query(u,d)});
  channel=createActivityRequestChannel({queries,queryName,currentUser,activeGM,lookupUser,
    handler:createActivityRequestQueryHandler({inbox,lifecycle}),timeoutMs});
  const transport=createActivityRequestTransport({lifecycle,lookupUser,query:channel.query,waitMs,schedule,unschedule,onError});
  const mode=()=>normalizeRequestFormat(format());
  chat=createActivityRequestChat({inbox,currentUser,activeGM,lookupUser,document,localize,createMessage,refreshMessage,onError,onChange:refresh});
  windowUI=createActivityRequestPresentation({document,localize,inbox,onError,
    showGMRow:row=>mode()!=="chat"||chat.needsWindow(row.id)});
  const shown=new WeakSet();
  function refresh(){
    if(disposed||!registered)return;
    if(refreshing){again=true;return;}
    refreshing=true;
    try{
      do{again=false;chat.sync(mode());windowUI.refreshGM();}while(again&&!disposed);
    }catch(e){report(e);}finally{refreshing=false;}
  }
  function register(){
    if(disposed)return false;
    registered=channel.register();
    if(registered)refresh();
    return registered;
  }
  function start(operation,{options,selection,actorName,activityName,approvals}={}){
    if(disposed||!registered||currentUser()?.isGM!==false)throw Error("Request service not registered for player");
    const model=activityRequestPresentation({actorName,activityName,approvals});
    if(!model)throw Error("Request requires confirmed visible reasons");
    const handle=transport.start(operation,options,selection);
    if(!shown.has(handle)){shown.add(handle);try{windowUI.showPlayer(handle,model);}catch(e){report(e);}}
    return handle;
  }
  function reconcile(){
    if(disposed)return;
    lifecycle.reconcileAuthority();inbox.reconcileAuthority();refresh();
  }
  function renderChat(message,html){return !disposed&&registered&&chat.render(message,html);}
  function deleteChat(message){if(!disposed&&registered)chat.deleted(message);}
  function dispose(){
    if(disposed)return;
    disposed=true;
    // Do not interrupt an executing native continuation.
    lifecycle.cancelPending();inbox.cancelPending();
    windowUI.dispose();chat.dispose();
    // Allow cancellation microtasks to dispatch before unregistering the handler.
    Promise.resolve().then(()=>Promise.resolve()).then(()=>{channel.dispose();registered=false;});
  }
  return Object.freeze({register,start,cancel:lifecycle.cancel,reconcile,refresh,renderChat,deleteChat,dispose});
}
