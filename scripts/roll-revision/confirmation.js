import {readD20Pool,reviseD20Pool,d20RevisionNeedsDie} from "./pool.js";
import {nativeRollCategory} from "./candidates.js";
const moduleId="dio-combat-hud",query=moduleId+".confirmRoll";
const waitMs=30*60*1000;

export function createConfirmation({host,mode,enabled,tr,report,revision,revise}){
  const {game,document,CONFIG,Hooks}=host;
  const pending=new Map();
  const lookup=id=>game.messages.get(id);
  const visible=m=>m?.isContentVisible===true&&lookup(m.id)===m;
  const gm=()=>game.user.isGM&&game.user.active!==false;
  const linked=(card,id)=>{
    const m=lookup(id);
    return visible(m)&&["save","check"].some(t=>[...card.getAssociatedRolls?.(t)??[]].includes(m))?m:null;
  };
  function redraw(card){
    for(const root of document.querySelectorAll(".chat-message[data-message-id]"))
      if(root.dataset.messageId===card.id)render(card,root);
  }
  function receive(data,sender){
    const card=lookup(data?.id);
    if(!gm()||!enabled()||!visible(card)||!sender?.active||game.users.get(sender.id)!==sender||
       sender!==game.user&&card.author!==sender||pending.has(card.id)||
       !["attack","damage","save"].includes(data.stage)||!Array.isArray(data.rows)||
       data.rows.some(row=>!row||typeof row!=="object"||row.pool&&!readD20Pool(row.pool)))return null;
    return new Promise(resolve=>{
      const entry={id:card.id,stage:data.stage,rows:data.rows,sender,edits:[],card,busy:false};
      const timeout=setTimeout(()=>entry.finish(null),waitMs-1000);
      entry.finish=value=>{
        if(pending.get(card.id)!==entry)return;
        clearTimeout(timeout);pending.delete(card.id);resolve(value);redraw(card);
      };
      pending.set(card.id,entry);redraw(card);
    });
  }
  if(CONFIG.queries&&!(query in CONFIG.queries))CONFIG.queries[query]=(data,context)=>receive(data,context?.user);
  async function ask(card,stage,rows){
    const data={id:card.id,stage,rows};
    if(gm())return receive(data,game.user);
    const recipient=game.users.activeGM;
    if(!recipient?.isGM||!recipient.active)return null;
    // The reply comes from the addressed GM. Message flags are history
    // metadata only, never authorization to resume a workflow.
    return recipient.query(query,data,{timeout:waitMs});
  }
  function addRows(box,entry){
    entry.rows.forEach((row,i)=>{
      const message=row.id&&linked(entry.card,row.id);
      const pool=message?revision.read(message.rolls[0])?.pool:readD20Pool(row.pool??{});
      const line=document.createElement("div");
      line.className="dio-roll-revision-controls";
      line.textContent=String(row.name??"")+" · "+Number(message?.rolls[0]?.total??row.total);
      box.append(line);
      if(!pool)return;
      function button(label,command,pressed){
        const b=document.createElement("button");
        b.type="button";b.textContent=label;
        b.setAttribute("aria-pressed",String(pressed));
        b.disabled=entry.busy||pressed&&(command.kind==="mode"||pool.mode==="normal");
        if(command.kind==="select")b.className="dio-revision-die";
        b.addEventListener("click",async event=>{
          event.preventDefault();event.stopPropagation();
          if(!gm()||entry.busy||pending.get(entry.id)!==entry)return;
          entry.busy=true;
          try{
            if(message)await revise(message.id,command);
            else{
              const value=d20RevisionNeedsDie(pool,command)
                ?(await new host.foundry.dice.Roll("1d20").evaluate({allowInteractive:false})).total:undefined;
              const next=reviseD20Pool(pool,command,value);
              if(!next)return;
              row.pool=next.pool;
              row.total+=next.pool.values[next.pool.selected]-pool.values[pool.selected];
              (entry.edits[i]??=[]).push({command,value});
            }
          }catch(error){report(error,"Unavailable");}
          finally{entry.busy=false;redraw(entry.card);}
        });
        line.append(b);
      }
      for(const mode of ["advantage","disadvantage"])
        button(tr(mode==="advantage"?"Adv":"Dis"),{kind:"mode",mode},mode===pool.mode);
      pool.values.forEach((v,index)=>button(String(v),{kind:"select",index},pool.selected===index));
    });
  }
  function render(card,root){
    root.querySelector(".dio-confirm-box")?.remove();
    if(!gm()||!visible(card)||!enabled()&&!pending.has(card.id))return;
    const target=root.matches?.(".message-content")?root:root.querySelector(".message-content");
    if(!target)return;
    const entry=pending.get(card.id);
    let stage=entry?.stage;
    if(!entry){
      if(mode()!=="allRolls"||!card.rolls?.length||card.system?.midi||
         card.rolls.some(r=>r.options?.["midi-qol"]?.rollType||r.options?.originatingMessage&&lookup(r.options.originatingMessage)?.system?.midi))return;
      stage=card.type==="damage"||card.getFlag?.("dnd5e","roll.type")==="damage"
        ?"damage":nativeRollCategory(card,game.system.version);
      if(!["attack","save","damage"].includes(stage)||card.flags?.[moduleId]?.confirmed?.[stage])return;
    }
    const box=document.createElement("div");
    box.className="dio-confirm-box";
    if(entry)addRows(box,entry);
    const button=document.createElement("button");
    button.className="dio-roll-confirm";button.type="button";
    button.textContent=tr("Confirm");
    button.disabled=!!entry?.busy;
    button.addEventListener("click",async event=>{
      event.preventDefault();event.stopPropagation();
      if(!gm()||!visible(card)||button.disabled||entry!==pending.get(card.id)||entry?.busy)return;
      button.disabled=true;
      if(entry)entry.busy=true;
      try{
        if(!await card.setFlag(moduleId,"confirmed."+stage,true)&&!card.flags?.[moduleId]?.confirmed?.[stage])
          throw Error("Confirmation write rejected");
        entry?.finish({confirmed:true,edits:entry.edits});
      }catch(error){report(error,"Unavailable");button.disabled=false;if(entry)entry.busy=false;}
    });
    box.append(button);target.append(box);
  }
  Hooks?.on("userConnected",(user,connected)=>{
    if(!connected)for(const e of pending.values())if(e.sender===user)e.finish(null);
  });
  Hooks?.on("updateChatMessage",m=>{
    for(const e of pending.values())if(e.rows.some(r=>r.id===m.id))redraw(e.card);
  });
  return {ask,render,forget:m=>pending.get(m.id)?.finish(null)};
}
