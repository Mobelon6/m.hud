// Explicit live probe: synthetic rolls only, disposable world, no other modules.
// No hooks, existing messages, actors, counters, or production registration.
import {createNativeD20Revision} from "./native-roll.js";
const namespace="dio-combat-hud",flag="rollRevisionProbe";
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export async function runNativeRollRevisionProbe(host=globalThis,{disposableWorld=false}={}){
  const game=host.game,version=game?.system?.version,user=game?.user;
  if(disposableWorld!==true||game?.ready!==true||user?.isGM!==true||
     Number(game.release?.generation)!==14||game.system?.id!=="dnd5e"||
     !["5.3.3","6.0.5"].includes(version)||!game.modules||
     [...game.modules.values()].some(m=>m.active&&m.id!==namespace)||
     game.combats?.some(c=>c.started))throw Error("Use a disposable Foundry 14 DnD5e 5.3.3/6.0.5 world as GM, only HUD active");
  const dice=host.foundry.dice,types=dice.terms,config=host.CONFIG.Dice;
  const adapter=createNativeD20Revision({Roll:dice.Roll,RollTerm:types.RollTerm,D20Roll:config.D20Roll,
    D20Die:config.D20Die,NumericTerm:types.NumericTerm,OperatorTerm:types.OperatorTerm,Die:types.Die});
  const nonce=host.foundry.utils.randomID(),label="DIO synthetic roll revision "+nonce;
  const report={foundry:game.version,system:version,messageId:null,cases:[],cleanup:"not-created"};
  let message;
  const check=(v,label)=>{if(!v)throw Error(label);};
  const owned=m=>m&&game.messages.get(m.id)===m&&m.getFlag(namespace,flag)===nonce&&m.isAuthor===true;
  const privateMessage=m=>owned(m)&&m.isContentVisible===true&&m.blind!==true&&same([...m.whisper],[user.id]);
  const makeData=async roll=>{
    const data={flavor:label,whisper:[user.id],blind:false,flags:{[namespace]:{[flag]:nonce}}};
    if(version==="5.3.3")data.flags.dnd5e={messageType:"roll",roll:{type:"check",abilityId:"str"}};
    else{data.type="check";data.system={ability:"str"};}
    const prepared=await config.D20Roll.toMessage([roll],data,{create:false,rollMode:"selfroll"});
    check(same(prepared.whisper,[user.id])&&prepared.blind!==true,"prepared message is not self-only");
    check(Array.isArray(prepared.rolls)&&prepared.rolls.length===1,"native message serialization");
    return prepared;
  };
  try{
    // These are the only random evaluations: initial synthetic roll and two new d20s.
    const original=await new config.D20Roll("1d20 + 4 + 1d4 - 2",{},{
      advantageMode:0,criticalSuccess:19,criticalFailure:1}).evaluate({allowInteractive:false});
    const initial=adapter.read(original);
    check(initial&&initial.pool.values.length===1,"native initial serialization");
    const prepared=await makeData(original);
    message=await host.CONFIG.ChatMessage.documentClass.create(prepared);
    report.messageId=message?.id??null;
    check(privateMessage(message),"created message is not private");
    const originalTerms=JSON.parse(initial.snapshot).terms.slice(1);
    const cases=[
      {kind:"mode",mode:"advantage",draw:true},
      {kind:"mode",mode:"disadvantage"},
      {kind:"inspiration",draw:true},
      {kind:"mode",mode:"normal"},
      {kind:"select",index:0},
      {kind:"mode",mode:"advantage"}
    ];
    let draws=0,expected=initial.pool.values;
    for(const {draw,...command} of cases){
      check(privateMessage(message)&&game.user===user,"message identity or audience changed");
      const old=message.rolls[0],before=adapter.read(old);
      check(before&&same(before.pool.values,expected),"persisted pool before revision");
      let value;
      if(draw){
        const extra=await new dice.Roll("1d20").evaluate({allowInteractive:false});
        value=extra.total;draws++;expected=[...expected,value];
      }
      const next=adapter.reconstruct(old,command,value);
      check(next&&same(next.pool.values,expected),"native reconstruction failed");
      check(adapter.read(old)?.snapshot===before.snapshot,"original roll mutated");
      const serialized=await makeData(next.roll);
      check(privateMessage(message)&&adapter.read(message.rolls[0])?.snapshot===before.snapshot,"message changed during preparation");
      await message.update({rolls:serialized.rolls,flavor:serialized.flavor});
      check(privateMessage(message),"updated audience changed");
      const persisted=message.rolls[0],actual=adapter.read(persisted);
      check(actual&&same(actual.pool,next.pool)&&persisted.total===next.roll.total,"persisted reconstruction mismatch");
      check(same(JSON.parse(actual.snapshot).terms.slice(1),originalTerms),"bonus/penalty dice changed");
      check(persisted.isCritical===(actual.pool.values[actual.pool.selected]>=19)&&
        persisted.isFumble===(actual.pool.values[actual.pool.selected]===1),"native critical/fumble mismatch");
      const html=await message.renderHTML();
      const totals=[...html.querySelectorAll(".dice-total")].map(e=>e.textContent.trim());
      const shown=totals.includes(String(persisted.total));
      report.cases.push({command,added:value??null,pool:actual.pool,total:persisted.total,shown});
      check(shown,"rendered native card total mismatch");
    }
    check(draws===2&&adapter.read(original)?.snapshot===initial.snapshot,"draw count or original changed");
    report.status="passed";
  }catch(e){report.status="failed";report.error=String(e?.message??e);}
  finally{
    if(message){
      try{if(owned(message)){await message.delete();report.cleanup="deleted";}
        else report.cleanup="identity-changed-manual";}
      catch(e){report.cleanup="failed-manual";report.cleanupError=String(e?.message??e);}
    }
  }
  return report;
}
