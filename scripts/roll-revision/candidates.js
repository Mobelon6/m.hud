// Local candidate selection and stale-context guard. No rolls, writes,
// socket payloads or counter changes. The host must verify provider state.
const legacyTypes=new Set(["check","skill","tool","save","attack","death","initiative"]);
const modernTypes=new Set(["check","save","attack","initiative"]);
export function nativeRollCategory(message,version){
  if(message.rolls?.some(r=>r?.options?.["midi-qol"]?.rollType==="attack"))return "attack";
  if(/^5\.3\.\d+$/.test(version)){
    const type=message.getFlag?.("dnd5e","roll.type");
    return legacyTypes.has(type)?type:null;
  }
  if(/^6\.0\.\d+$/.test(version)||version==="6.1.2"){
    if(!modernTypes.has(message.type)){
      const type=message.rolls?.[0]?.options?.rollType;
      return ["check","attack","skill","tool","save"].includes(type)?type:null;
    }
    if(message.type==="save"&&message.system?.type==="death")return "death";
    return message.type;
  }
  return null;
}
export function createRollRevisionCandidates({currentUser,lookupMessage,listMessages,systemVersion,readRoll,verifyContext}={}){
  if([currentUser,lookupMessage,listMessages,systemVersion,readRoll,verifyContext].some(fn=>typeof fn!=="function"))
    throw TypeError("Missing roll candidate adapters");
  const captures=new WeakMap();
  const speakerOf=message=>message.getAssociatedActor?.()??message.speakerActor;
  function visible(message,user,actor,ownOnly){
    // Never access a hidden roll's data, speaker, or provider metadata.
    if(!user?.id||!message?.id||lookupMessage(message.id)!==message||
       message.isContentVisible!==true||(ownOnly||user.isGM!==true)&&message.isAuthor!==true||
       message.canUserModify?.(user,"update")!==true||!Array.isArray(message.rolls)||!message.rolls.length)return false;
    return !actor||speakerOf(message)===actor;
  }
  function inspect(message,user,actor,ownOnly){
    if(!visible(message,user,actor,ownOnly))return null;
    const version=systemVersion(),category=nativeRollCategory(message,version);
    if(!category)return null;
    const speaker=speakerOf(message);
    if(!speaker?.uuid||actor&&speaker!==actor||
       ownOnly&&speaker.testUserPermission?.(user,"OWNER")!==true)return null;
    // Midi marks its combined cards isRoll=false to suppress duplicate DSN.
    const attacks=message.rolls.filter(r=>r?.options?.["midi-qol"]?.rollType==="attack");
    const roll=attacks.length===1?attacks[0]:message.rolls.length===1?message.rolls[0]:null;
    if(!roll)return null;
    const model=readRoll(roll);
    if(!model||typeof model.snapshot!=="string")return null;
    const context=verifyContext({message,roll,actor:speaker,user,category});
    if(typeof context!=="string"||!context)return null;
    const source=JSON.stringify(message.toObject());
    if(typeof source!=="string")return null;
    return {message,user,actor:speaker,version,category,context,source,model,roll};
  }
  function newest(user,actor){
    if(!actor||actor.testUserPermission?.(user,"OWNER")!==true)return null;
    let found=null,timestamp=-Infinity,ambiguous=false;
    for(const message of listMessages()){
      if(!visible(message,user,actor,true)||!nativeRollCategory(message,systemVersion()))continue;
      if(!Number.isFinite(message.timestamp))continue;
      if(message.timestamp>timestamp){found=message;timestamp=message.timestamp;ambiguous=false;}
      else if(message.timestamp===timestamp&&message!==found)ambiguous=true;
    }
    // A newer relevant but unsupported roll must not silently spend a charge
    // on an older roll. Equal timestamps are ambiguous until explicitly chosen.
    return ambiguous?null:found;
  }
  function capture(message,user,actor,ownOnly,latest){
    const r=inspect(message,user,actor,ownOnly);
    if(!r)return null;
    const handle=Object.freeze({messageId:message.id,actorUuid:r.actor.uuid,category:r.category,pool:r.model.pool});
    captures.set(handle,{...r,ownOnly,latest});return handle;
  }
  function select(messageId){
    const user=currentUser();
    return capture(lookupMessage(messageId),user,null,false,false);
  }
  function pick(actor,messageId){
    if(!actor||!messageId)return null;
    return capture(lookupMessage(messageId),currentUser(),actor,true,false);
  }
  function latest(actor){
    const user=currentUser();
    return capture(newest(user,actor),user,actor,true,true);
  }
  function recheck(handle){
    const old=captures.get(handle),user=currentUser();
    if(!old||old.user!==user||old.latest&&newest(user,old.actor)!==old.message)return null;
    const r=inspect(lookupMessage(old.message.id),user,old.actor,old.ownOnly);
    if(!r||r.message!==old.message||r.version!==old.version||r.category!==old.category||
       r.context!==old.context||r.source!==old.source||r.model.snapshot!==old.model.snapshot)return null;
    return Object.freeze({message:r.message,actor:r.actor,roll:r.roll,pool:r.model.pool,user:r.user,providerContext:r.context,picked:old.ownOnly&&!old.latest});
  }
  return Object.freeze({select,latest,recheck,pick});
}
