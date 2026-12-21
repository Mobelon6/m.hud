import {createGifts} from "./gifts.js";
import {createRollRevisionService} from "./service.js";
import {createRevisionAnimation} from "./animation.js";
import {createNativeD20Revision} from "./native-roll.js";
import {createDamageCards,rememberDamage} from "./damage.js";
import {createConfirmation} from "./confirmation.js";
import {installMidiGate} from "./midi.js";

export function createWorldRollRevision(host,{queueActor,readCounter,canWriteActor,enabled}){
  const {game,foundry,CONFIG,document,ui}=host;
  const {Roll,terms}=foundry.dice;
  const {RollTerm,NumericTerm,OperatorTerm,Die}=terms;
  const {D20Roll,D20Die,DamageRoll}=CONFIG.Dice;
  const classes={Roll,RollTerm,NumericTerm,OperatorTerm,Die,D20Roll,D20Die,DamageRoll};
  const moduleId="dio-combat-hud";
  const currentUser=()=>game.user;
  const lookupMessage=id=>game.messages.get(id);
  const localize=key=>game.i18n.localize(key);
  const tr=k=>localize("DIOHUD.RollRevision."+k);
  const mode=()=>game.settings?.get(moduleId,"rollConfirmation")??"automatic";
  const report=(error,key)=>{
    host.console.warn(moduleId+" | Roll revision",error);
    if(key)ui.notifications?.warn(tr(key));
  };
  const supported=()=>enabled()&&Number(game.release?.generation)===14&&game.system.id==="dnd5e";
  function allowed(message,stage){
    if(!supported()||!message?.id||lookupMessage(message.id)!==message||!message.isContentVisible||
       !message.canUserModify?.(game.user,"update")||!Array.isArray(message.rolls))return false;
    if(game.user.isGM)return true;
    if(!message.isAuthor)return false;
    const origin=lookupMessage(message.rolls[0]?.options?.originatingMessage??message.system?.origin?.id);
    const confirmed=message.flags?.[moduleId]?.confirmed?.[stage]||stage==="save"&&origin?.flags?.[moduleId]?.confirmed?.save;
    return !confirmed||game.settings.get(moduleId,"rollAfterConfirmation")!=="onlyGM";
  }
  const animate=createRevisionAnimation({currentUser,lookupMessage,dice3d:()=>game.dice3d,
    verifyAudience:({message,api})=>game.modules.get("dice-so-nice")?.active===true&&
      (message.whisper.length===0?message.blind===false:
        typeof api.showForRoll==="function"&&message.whisper.every(id=>typeof id==="string"&&id.length>0)&&
        (!message.blind||message.whisper.includes(game.user.id))),
    onError:report});
  const service=createRollRevisionService({
    classes,currentUser,lookupMessage,listMessages:()=>game.messages.values(),systemVersion:()=>game.system.version,
    verifyContext:({category,message})=>["check","skill","tool","attack","save"].includes(category)&&allowed(message,category)
      ?category+(game.modules.get("midi-qol")?.active?":midi":":native"):null,
    queueActor,canWriteActor,readCounter:actor=>canWriteActor(actor)?readCounter(actor):null,
    drawDie:()=>new Roll("1d20").evaluate({allowInteractive:false}),
    onRepeat:repeatFlash,animate,localize,document,onError:({stage,error})=>report({stage,error}),
    onOutcome:state=>{
      if(state!=="completed")ui.notifications?.warn(tr(["uncertain","blocked"].includes(state)?"Uncertain":"Unavailable"));
    }
  });
  const revision=createNativeD20Revision(classes);
  const damage=createDamageCards({classes,document,allowed,report,tr});
  const confirmation=createConfirmation({host,mode,enabled:supported,tr,report,revision,revise:service.revise});
  host.Hooks?.on("dnd5e.postDamageRollConfiguration",(rolls,config)=>{
    if(supported())try{rememberDamage(rolls,config);}catch(error){report(error);}
  });
  const flash=createResultFlash(host);
  // An already active mode has no document change. Send a visual cue only,
  // with no result, no chat write and no instruction to roll.
  const cue=moduleId+".repeatD20";
  if(CONFIG.queries)CONFIG.queries[cue]=({id}={},context)=>{
    const sender=context?.user;
    const message=typeof id==="string"&&lookupMessage(id);
    if(sender?.active&&message?.isContentVisible&&
       (sender.isGM||message.author?.id===sender.id))flash.start(message);
    return true;
  };
  function repeatFlash(message){
    flash.start(message);
    if(!CONFIG.queries?.[cue]||!Array.isArray(message.whisper))return;
    for(const user of game.users){
      if(!user.active||user.id===game.user.id||typeof user.query!=="function")continue;
      if((message.blind||message.whisper.length)&&!message.whisper.includes(user.id)&&
          (message.blind||user.id!==message.author?.id))continue;
      void user.query(cue,{id:message.id},{timeout:3000}).catch(error=>report(error));
    }
  }
  host.Hooks?.on("updateChatMessage",(message,change,options)=>{
    const index=options?.dioFlashD20;
    if(Number.isSafeInteger(index)&&index>=0&&change?.rolls&&message.rolls?.[index]?.options?.dioRevisionPool===true)
      flash.start(message);
    if(!change.flags?.[moduleId]?.confirmed?.save||game.user.isGM)return;
    for(const save of message.getAssociatedRolls?.("save")??[])service.refresh(save);
  });
  const midi=game.modules.get("midi-qol");
  if(midi?.active){
    try{
      const installed=installMidiGate({api:midi.api??host.MidiQOL,version:midi.version,enabled:supported,mode,
        lookup:lookupMessage,ask:confirmation.ask,revision,report:error=>report(error,"Interrupted")});
      if(!installed)report("Unsupported Midi-QOL Workflow "+midi.version,game.user.isGM&&supported()?"Skipped":null);
    }catch(error){report(error,"Skipped");}
  }
  const gifts=createGifts(host,{service,revision,readCounter,canWriteActor,supported,tr,report});
  const picker=createInspirationPicker(host,gifts,localize);
  return {...service,inspire:gifts.inspire,pickCard:picker.choose,cancelPick:picker.cancel,renderChat(message,root){
    if(!root?.querySelector)return;
    // Older Midi stores static HTML alongside the rolls. Reflect edits in
    // already-visible numeric totals without exposing hidden results.
    if(midi?.version==="14.0.17"&&supported()&&message?.isContentVisible){
      for(const [type,selector] of [["attack",".midi-attack-roll"],["defaultDamage",".midi-damage-roll"]]){
        const rolls=message.rolls.filter(r=>r.options?.["midi-qol"]?.rollType===type);
        root.querySelectorAll(selector+" .dice-total").forEach((el,i)=>{
          const roll=rolls[i],text=el.firstChild;
          if((roll?.options.dioRevisionPool||roll?.options.dioDamageAlternate)&&text?.nodeType===3&&
             /^\s*-?\d+\s*$/.test(text.textContent))text.textContent=String(roll.total);
        });
      }
    }
    flash.render(message,root);
    service.renderChat(message,root);
    damage(message,root);
    confirmation.render(message,root);
    gifts.render(message,root);
  },forget(message){gifts.forget(message);service.forget(message);confirmation.forget(message);}};
}

// Transient update option, never a persisted flag. Core may replace the card
// after updateChatMessage, or show both the sidebar and a notification.
export function createResultFlash({document,requestAnimationFrame}) {
  const active=new WeakMap();
  function render(message,root){
    const live=active.get(message);
    if(!live||!message.isContentVisible||message.visible===false||performance.now()>=live.until)return;
    const attack=root.querySelector(".midi-attack-roll");
    const target=attack?.querySelector(".dice-total, button.dice-roll")??
      (!attack&&message.rolls.length===1&&root.querySelector("button.dice-roll, .dice-total"));
    if(!target?.animate||live.seen.has(target)||!target.isConnected||!target.getClientRects().length)return;
    live.seen.add(target);
    const effect=target.animate([
      {boxShadow:"inset 0 0 0 transparent",offset:0},
      {boxShadow:"inset 0 0 16px #ffc44aaa, 0 0 7px #ffbd46bb",outline:"1px solid #ffdb86",offset:0.21},
      {boxShadow:"inset 0 0 0 transparent",outline:"1px solid transparent",offset:1}
    ],{duration:760,easing:"ease-out"});
    live.playing.get(target)?.cancel();
    live.playing.set(target,effect);
  }
  function start(message){
    if(!message.isContentVisible||message.visible===false)return;
    const live={until:performance.now()+900,seen:new WeakSet(),playing:active.get(message)?.playing??new WeakMap()};
    active.set(message,live);
    requestAnimationFrame(()=>{
      if(active.get(message)!==live)return;
      for(const root of document.querySelectorAll("[data-message-id]"))
        if(root.dataset.messageId===message.id)render(message,root);
    });
  }
  return {start,render(message,root){
    if(active.has(message))requestAnimationFrame(()=>render(message,root));
  }};
}

// Selection is local. Capture the precise document on hover and let the
// existing transaction recheck it before drawing, writing and debiting.
export function createInspirationPicker(host,service,localize){
  let pending=null;
  function cancel(keepActor){
    if(pending&&pending.actor!==keepActor)pending.finish(null);
  }
  function choose(actor,event){
    if(pending){cancel();return null;}
    const doc=host.document;
    const cursor=doc.createElement("div");
    cursor.className="dio-inspiration-cursor";
    cursor.setAttribute("role","status");
    const icon=doc.createElement("i");
    icon.className="fa-solid fa-dice-d20";
    cursor.append(icon,localize("DIOHUD.InspirationCounter.Pick"));
    doc.body.append(cursor);
    const controller=new AbortController();
    const options={capture:true,signal:controller.signal};
    return new Promise(resolve=>{
      let target,handle,card,x=0,y=0,frame=0;
      function clear(){
        target?.classList.remove("dio-inspiration-target");
        target=handle=card=null;
      }
      function finish(value){
        controller.abort();
        if(frame)host.cancelAnimationFrame(frame);
        clear();cursor.remove();pending=null;resolve(value);
      }
      pending={actor,finish};
      function hover(el){
        const row=el?.closest?.("[data-message-id]");
        if(!row||el.closest(".dio-roll-revision-controls, .dio-confirm-box, .message-header, a, input, button:not(.dice-roll)")){
          clear();return;
        }
        const attack=row.querySelector(".midi-attack-roll");
        if(attack&&!attack.contains(el)){clear();return;}
        const anchor=(attack??row).querySelector("button.dice-roll, .dice-total");
        if(!anchor||!anchor.getClientRects().length){clear();return;}
        if(card===row&&anchor===target&&handle?.messageId===row.dataset.messageId)return;
        clear();
        const picked=service.pick(actor,row.dataset.messageId);
        if(!picked)return;
        target=anchor;card=row;handle=picked;
        target.classList.add("dio-inspiration-target");
      }
      function move(e){
        x=e.clientX;y=e.clientY;
        cursor.style.left=(x+16)+"px";
        cursor.style.top=(y+(y>host.innerHeight-54?-43:16))+"px";
        cursor.classList.toggle("to-left",x>host.innerWidth-310);
        hover(e.target);
      }
      function stop(e){e.preventDefault();e.stopImmediatePropagation();}
      host.addEventListener("pointermove",move,options);
      host.addEventListener("scroll",()=>{
        if(!frame)frame=host.requestAnimationFrame(()=>{frame=0;hover(doc.elementFromPoint(x,y));});
      },options);
      host.addEventListener("click",e=>{
        if(e.button!==0||!e.target.closest?.("[data-message-id]"))return;
        stop(e);
        hover(e.target);
        if(handle)finish(handle);
      },options);
      host.addEventListener("keydown",e=>{
        if(e.key==="Escape"){stop(e);finish(null);}
      },options);
      host.addEventListener("contextmenu",e=>{stop(e);finish(null);},options);
      host.addEventListener("blur",()=>finish(null),{signal:controller.signal});
      if(event)move(event);
    });
  }
  return {choose,cancel};
}
