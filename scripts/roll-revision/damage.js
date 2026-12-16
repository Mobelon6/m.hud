import {mountControls} from "./card.js";

const copy=v=>JSON.parse(JSON.stringify(v));
const critical=r=>r.options.isCritical===true;
const key="dioDamageAlternate";
const parts=r=>({formula:r.formula,total:r.total,terms:copy(r.toJSON().terms)});
const dice=r=>r.terms.filter(t=>Array.isArray(t.results)&&t.faces);

// Capture resolved data while the roll still has access to the item/actor.
// Never put roll data (actor, secrets, etc.) in a message option.
export function rememberDamage(rolls,config){
  for(const [index,roll] of rolls.entries()){
    const bonus=roll.options.critical?.bonusDamage;
    if(typeof bonus==="string"&&bonus.includes("@"))
      roll.options.dioBonusFormula=roll.constructor.replaceFormulaData(bonus,roll.data);
    const base=config.rolls?.[index];
    if(critical(roll)&&base?.parts?.length){
      const normal=roll.constructor.fromConfig({...base,options:{...base.options,configured:false,isCritical:false}},config);
      roll.options.dioBaseFormula=normal.formula;
    }
  }
}

function configured(roll,formula,isCritical){
  const options=copy(roll.options);
  delete options[key];
  if(options.dioBonusFormula)options.critical.bonusDamage=options.dioBonusFormula;
  if(options.critical?.bonusDamage?.includes?.("@")&&!Object.keys(roll.data??{}).length)
    throw Error("Missing roll data for critical bonus");
  return new roll.constructor(formula,roll.data,{...options,isCritical,configured:false,preprocessed:false});
}

function hydrate(original,other,Roll){
  const data=copy(original.toJSON());
  data.options.isCritical=!critical(original);
  data.options[key]=parts(original);
  data.evaluated=true;
  data.formula=other.formula;
  data.total=other.total;
  data.terms=copy(other.terms);
  const result=Roll.fromData(data);
  if(result.total!==data.total||!Number.isFinite(result.total)||result.constructor!==original.constructor)
    throw Error("Invalid damage round trip");
  return result;
}

// DnD5e builds the critical terms, including bonus dice, bonus damage,
// maximized criticals and multiplied constants. Evaluate only the difference.
export async function toggleDamage(roll,{Roll,RollTerm,NumericTerm,OperatorTerm}){
  if(roll.options[key])return hydrate(roll,roll.options[key],Roll);
  const reverse=critical(roll);
  const formula=reverse?roll.options.dioBaseFormula:roll.formula;
  if(!formula||reverse&&configured(roll,formula,true).formula!==roll.formula)
    throw Error("Missing or modified base formula");
  const target=configured(roll,formula,!reverse);
  if(critical(target)===reverse)throw Error("Critical mode refused by system");
  const originals=dice(roll);
  const terms=[];
  let index=0,sign=1,total=0;
  for(const term of target.terms){
    const data=copy(term.toJSON());
    if(term instanceof OperatorTerm){
      if(!["+","-"].includes(term.operator))throw Error("Unsupported damage operator");
      sign=term.operator==="-"?-1:1;
    }else if(term instanceof NumericTerm)total+=sign*term.number;
    else{
      if(!Number.isSafeInteger(term.number)||!term.faces)throw Error("Unsupported damage term");
      const source=originals[index++];
      if(source&&(source.faces!==term.faces||!reverse&&source.number>term.number))
        throw Error("Critical die mismatch");
      const whole=source&&source.number===term.number;
      if(source&&!whole&&(source.modifiers.length||term.modifiers.length))
        throw Error("Cannot split a modified die");
      const results=whole?copy(source.results):copy(source?.results.slice(0,term.number)??[]);
      const missing=term.number-(source?Math.min(term.number,source.number):0);
      if(missing){
        if(reverse)throw Error("Missing primary dice");
        const extra=RollTerm.fromData({...copy(data),number:missing,results:[],evaluated:false});
        await extra.evaluate({allowInteractive:false});
        results.push(...extra.results);
      }
      data.results=results;
      data.evaluated=true;
      total+=sign*RollTerm.fromData(copy(data)).total;
    }
    data.evaluated=true;
    terms.push(data);
  }
  if(!reverse&&index<originals.length)throw Error("Missing original damage terms");
  return hydrate(roll,{formula:target.formula,terms,total},Roll);
}

export function primaryDamage(message,DamageRoll){
  if(!DamageRoll||message.type==="healing")return [];
  return message.rolls.filter(r=>{
    const type=r.options?.["midi-qol"]?.rollType;
    return r instanceof DamageRoll&&(!type||type==="defaultDamage")&&
      r.options.rollType!=="healing"&&!["healing","temphp"].includes(r.options.type);
  });
}

export function createDamageCards({classes,document,allowed,report,tr}){
  const mounted=new WeakMap(),busy=new WeakSet();
  return function render(message,root){
    mounted.get(root)?.();
    mounted.delete(root);
    const target=root.matches?.(".message-content")?root:root.querySelector(".message-content");
    if(!target||!allowed(message,"damage"))return;
    const rolls=primaryDamage(message,classes.DamageRoll);
    if(!rolls.length||rolls.some(r=>critical(r)!==critical(rolls[0])))return;
    const node=document.createElement("div");
    node.className="dio-roll-revision-controls";
    const row=mountControls(target,node,"damage");
    const inactive=document.createElement("ol");
    inactive.className="dice-rolls dio-extra-dice";
    if(!critical(rolls[0]))for(const roll of rolls){
      const base=dice(roll);
      const extras=roll.options[key]?.terms?.filter(t=>t.faces&&t.results)??[];
      extras.forEach((t,i)=>{
        for(const value of t.results.slice(base[i]?.results.length??0)){
          const die=document.createElement("li");
          die.className="roll die d"+Number(t.faces);
          die.textContent=String(value.result);
          inactive.append(die);
        }
      });
    }
    if(inactive.children.length)(row.details?.querySelector(".dice")??row.details??target).append(inactive);
    const cleanup=()=>{row.remove();inactive.remove();};
    mounted.set(root,cleanup);
    const snapshot=JSON.stringify(message.toObject());
    const valid=()=>mounted.get(root)===cleanup&&allowed(message,"damage")&&snapshot===JSON.stringify(message.toObject());
    for(const mode of [true,false]){
      const button=document.createElement("button");
      button.type="button";button.textContent=tr(mode?"Crit":"Base");
      button.title=tr(mode?"Critical":"BaseDamage");
      button.setAttribute("aria-pressed",String(mode===critical(rolls[0])));
      button.disabled=mode===critical(rolls[0])||mode&&rolls.some(r=>r.options.critical?.allow===false);
      button.addEventListener("click",async event=>{
        event.preventDefault();event.stopPropagation();
        if(button.disabled||busy.has(message)||!valid())return;
        busy.add(message);
        try{
          const values=message.rolls.slice();
          for(const roll of rolls)values[values.indexOf(roll)]=await toggleDamage(roll,classes);
          if(!valid())return;
          if(!await message.update({rolls:values.map(r=>r.toJSON())}))throw Error("Damage update rejected");
        }catch(error){report(error,"DamageError");}
        finally{busy.delete(message);}
      });
      node.append(button);
    }
  };
}
