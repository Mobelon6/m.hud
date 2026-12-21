import {nativeRollCategory} from "./candidates.js";

const query="dio-combat-hud.giftD20";
const timeout=300000;
const speaker=m=>m.getAssociatedActor?.()??m.speakerActor;
const stamp=m=>m._stats?.modifiedTime??m.timestamp;
const unavailable="Unavailable";

// The sender supplies document identities only. The active GM owns the
// pending die, checks the sender's rights and performs the two writes.
export function createGifts(host,{service,revision,readCounter,canWriteActor,supported,tr,report}){
  const {game,document,CONFIG,Hooks,ui}=host;
  const offers=new Map(), selections=new WeakMap(), occupied=new Set();
  const lookup=id=>game.messages.get(id);
  const resolve=uuid=>/^Actor\.\w+$|^Scene\.\w+\.Token\.\w+\.Actor\.\w+$/.test(uuid)
    ?host.fromUuidSync(uuid):null;
  function eligible(m,donor,user){
    if(!supported()||!user?.active||!donor||!m?.id||!m.isContentVisible||m.visible===false||
        lookup(m.id)!==m||!Array.isArray(m.whisper)||m.blind||
        (m.whisper.length&&!m.whisper.includes(user.id)&&m.author?.id!==user.id)||
        !donor.testUserPermission(user,"OWNER")||!Array.isArray(m.rolls))return false;
    const target=speaker(m);
    if(!target?.uuid||target.uuid===donor.uuid)return false;
    const category=nativeRollCategory(m,game.system.version);
    if(!["check","skill","tool","attack","save"].includes(category))return false;
    const attacks=m.rolls.filter(r=>r.options?.["midi-qol"]?.rollType==="attack");
    const roll=attacks.length===1?attacks[0]:m.rolls.length===1?m.rolls[0]:null;
    return !!roll&&revision.needsDie(roll,{kind:"inspiration"})===true;
  }
  function pick(actor,id){
    const own=service.pick(actor,id);
    if(own)return own;
    const m=lookup(id);
    if(!eligible(m,actor,game.user))return null;
    const handle=Object.freeze({messageId:id});
    selections.set(handle,{m,actor,stamp:stamp(m)});
    return handle;
  }
  async function inspire(actor,handle){
    const selected=selections.get(handle);
    if(!selected)return service.inspire(actor,handle);
    selections.delete(handle);
    const gm=game.users.activeGM;
    const data={id:handle.messageId,donor:actor.uuid,stamp:selected.stamp};
    let status=unavailable;
    try{
      if(!gm)status="GiftNoGM";
      else if(actor===selected.actor&&stamp(selected.m)===selected.stamp&&eligible(selected.m,actor,game.user)){
        if(gm!==game.user)ui.notifications?.info(tr("GiftSent"));
        status=gm===game.user?await receive(data,game.user):await gm.query(query,data,{timeout:timeout+30000});
      }
    }catch(error){report(error);status="Uncertain";}
    if(status!=="completed"){
      const key=["GiftNoGM","GiftDeclined","GiftBusy","Uncertain"].includes(status)?status:unavailable;
      ui.notifications?.warn(tr(key));
    }else if(gm!==game.user)ui.notifications?.info(tr("GiftApproved"));
    return {state:status};
  }
  function roots(m){
    return [...document.querySelectorAll("[data-message-id]")].filter(r=>r.dataset.messageId===m.id);
  }
  function render(m,root){
    if(!game.user.isGM)return;
    const pending=offers.get(m.id);
    root.querySelectorAll?.(".dio-inspiration-offer").forEach(n=>n.remove());
    if(!pending||!pending.roll||!m.isContentVisible||pending.m!==m)return;
    const {donor,roll}=pending;
    const line=document.createElement("div");
    line.className="dio-inspiration-offer";
    function part(tag,text){
      const el=document.createElement(tag);
      if(text!=null)el.textContent=text;
      line.append(el);return el;
    }
    const portrait=part("img");portrait.src=donor.img;portrait.alt="";
    const name=part("span",donor.name);name.title=donor.name;
    part("b","+");
    const die=part("strong",String(roll.total));die.title="d20";
    for(const [ok,label] of [[true,"GiftAccept"],[false,"GiftReject"]]){
      const button=part("button",ok?"✓":"✕");
      button.type="button";button.title=tr(label);button.setAttribute("aria-label",button.title);
      button.disabled=pending.busy;
      button.addEventListener("click",event=>{
        event.preventDefault();event.stopPropagation();void pending.decide(ok);
      });
    }
    (root.querySelector(".message-content")??root).append(line);
  }
  function redraw(m){for(const root of roots(m))render(m,root);}
  async function receive(data,sender){
    if(!game.user.isGM||game.users.activeGM!==game.user||!sender?.active||
       game.users.get(sender.id)!==sender||typeof data?.id!=="string"||typeof data.donor!=="string")return unavailable;
    const m=lookup(data.id),donor=resolve(data.donor);
    if(!m||!donor||donor.uuid!==data.donor||stamp(m)!==data.stamp||!eligible(m,donor,sender))return unavailable;
    if(offers.has(m.id)||occupied.has(donor.uuid))return "GiftBusy";
    const snapshot=service.prepareGift(m.id),counter=readCounter(donor,sender);
    if(!snapshot||!counter?.canSpend||!Number.isInteger(counter.value)||counter.value<1)return unavailable;
    const valid=()=>{
      if(game.users.activeGM!==game.user||!game.user.isGM||!sender.active||game.users.get(sender.id)!==sender||
         !supported()||resolve(data.donor)!==donor||!donor.testUserPermission(sender,"OWNER")||
         !canWriteActor(donor)||lookup(data.id)!==m||speaker(m)!==snapshot.target)return false;
      const c=readCounter(donor,sender);
      return c?.canSpend&&c.property===counter.property&&c.value===counter.value;
    };
    if(!valid())return unavailable;
    const entry={m,donor,sender,busy:false};
    offers.set(m.id,entry);occupied.add(donor.uuid);
    let timer;
    try{
      entry.roll=await new host.foundry.dice.Roll("1d20").evaluate({allowInteractive:false});
      if(!valid()||!snapshot.current())return unavailable;
      return await new Promise(resolveStatus=>{
        entry.decide=async ok=>{
          if(entry.busy||offers.get(m.id)!==entry)return;
          entry.busy=true;
          clearTimeout(timer);
          if(!ok)return resolveStatus("GiftDeclined");
          try{
            if(!valid()||!snapshot.current())return resolveStatus(unavailable);
            redraw(m);
            const outcome=await snapshot.approve({donor,roll:entry.roll,valid});
            resolveStatus(outcome.state==="completed"?"completed":outcome.state==="uncertain"?"Uncertain":unavailable);
          }catch(error){report(error);resolveStatus("Uncertain");}
        };
        timer=setTimeout(()=>entry.decide(false),timeout);
        redraw(m);
        ui.notifications?.info(donor.name+" · "+tr("GiftPending")+" · "+snapshot.target.name);
      });
    }finally{
      clearTimeout(timer);offers.delete(m.id);occupied.delete(donor.uuid);redraw(m);
    }
  }
  if(CONFIG.queries)CONFIG.queries[query]=(data,context)=>receive(data,context?.user);
  function forget(m){offers.get(m.id)?.decide?.(false);}
  Hooks?.on("userConnected",(user,connected)=>{
    if(!connected)for(const e of offers.values())if(e.sender===user)e.decide?.(false);
  });
  Hooks?.on("updateChatMessage",m=>{if(offers.has(m.id))forget(m);});
  return {render,forget,pick,inspire};
}
