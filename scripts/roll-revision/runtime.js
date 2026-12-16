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
    verifyAudience:({message})=>message.blind===false&&message.whisper.length===0&&
      message.isContentVisible===true&&message.isAuthor===true&&game.modules.get("dice-so-nice")?.active===true,
    onError:report});
  const service=createRollRevisionService({
    classes,currentUser,lookupMessage,listMessages:()=>game.messages.values(),systemVersion:()=>game.system.version,
    verifyContext:({category,message})=>["check","skill","tool","attack","save"].includes(category)&&allowed(message,category)
      ?category+(game.modules.get("midi-qol")?.active?":midi":":native"):null,
    queueActor,canWriteActor,readCounter:actor=>canWriteActor(actor)?readCounter(actor):null,
    drawDie:()=>new Roll("1d20").evaluate({allowInteractive:false}),
    animate,localize,document,onError:({stage,error})=>report({stage,error}),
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
  host.Hooks?.on("updateChatMessage",(message,change)=>{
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
  return {...service,renderChat(message,root){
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
    service.renderChat(message,root);
    damage(message,root);
    confirmation.render(message,root);
  },forget(message){service.forget(message);confirmation.forget(message);}};
}
