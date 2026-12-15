// Read-only reconstruction experiment for ordinary additive DnD5e d20 rolls.
// Requires real host class identities. No document update or evaluate of old dice.
import {readD20Pool,reviseD20Pool,d20RevisionNeedsDie} from "./pool.js";
const copy=v=>JSON.parse(JSON.stringify(v));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const modes={normal:0,advantage:1,disadvantage:-1};
const marker="dioRevisionPool";
const special=o=>Boolean(o?.halflingLucky||o?.reliableTalent||
  o?.minimum!=null||o?.maximum!=null||o?.marginSuccess||o?.marginFailure||
  Object.keys(o?.pending??{}).length);
export function createNativeD20Revision({Roll,RollTerm,D20Roll,D20Die,NumericTerm,OperatorTerm,Die}={}){
  if([Roll,RollTerm,D20Roll,D20Die,NumericTerm,OperatorTerm,Die].some(c=>typeof c!=="function")||
     typeof Roll.fromData!=="function"||typeof Roll.getFormula!=="function"||typeof RollTerm.fromData!=="function")
    throw TypeError("Missing native Roll adapters");
  function inspect(roll){
    if(roll?.constructor!==D20Roll||!Number.isFinite(roll.total)||!Array.isArray(roll.terms)||
       roll.terms.length%2!==1||roll.terms[0]?.constructor!==D20Die)return null;
    const die=roll.terms[0],o=roll.options??{},d=die.options??{};
    if(die.faces!==20||special(o)||special(d)||!Array.isArray(die.results)||!Array.isArray(die.modifiers)||
       die.results.length!==die.number||die.results.length>999||
       die.modifiers.length>1||die.modifiers.some(m=>!["adv","adv2","dis","kh","kh1","kl","kl1"].includes(m)))return null;
    const mode=Object.keys(modes).find(k=>modes[k]===o.advantageMode);
    if(!mode||d.advantageMode!==o.advantageMode)return null;
    const mod=die.modifiers[0],elven=o.elvenAccuracy===true;
    if(elven!==(d.elvenAccuracy===true))return null;
    // The native adv2 modifier is a three-result selection, not a second
    // independent roll. After revision kh/kl preserve the existing pool.
    // Do not turn an ordinary 1/2-die Elven Accuracy pool into a weakened
    // advantage roll: the agreed single-die operation cannot supply 3 at once.
    if(mod==="adv2"&&(!elven||die.results.length!==3)||
       elven&&mode==="advantage"&&die.results.length<3)return null;
    if(mode==="advantage"&&!["adv","adv2","kh","kh1"].includes(mod)||
       mode==="disadvantage"&&!["dis","kl","kl1"].includes(mod)||
       mode==="normal"&&(mod||die.results.length>1&&o[marker]!==true))return null;
    if(die.results.some(r=>!r||typeof r.active!=="boolean"||
       r.active&&r.discarded||!r.active&&r.discarded!==true||
       r.rerolled||r.exploded||r.count!=null||r.success!=null||r.failure!=null))return null;
    const active=die.results.map((r,i)=>r.active?i:-1).filter(i=>i>=0);
    if(active.length!==1)return null;
    const pool=readD20Pool({values:die.results.map(r=>r.result),mode,selected:active[0]});
    if(!pool||die.total!==pool.values[pool.selected])return null;
    let modifier=0;
    for(let i=1;i<roll.terms.length;i+=2){
      const op=roll.terms[i],term=roll.terms[i+1];
      if(op?.constructor!==OperatorTerm||!["+","-"].includes(op.operator)||
         !(term?.constructor===NumericTerm||term instanceof Die&&term.faces!==20)||
         !Number.isFinite(term.total))return null;
      modifier+=(op.operator==="+"?1:-1)*term.total;
    }
    if(roll.total!==die.total+modifier)return null;
    const data=copy(roll.toJSON());
    if(data.evaluated!==true||data.total!==roll.total||!Array.isArray(data.terms)||
       data.terms.length!==roll.terms.length||!same(data.terms[0].results,die.results))return null;
    return {pool,modifier,data,elven};
  }
  function read(roll){
    const r=inspect(roll);
    return r?Object.freeze({pool:r.pool,modifier:r.modifier,snapshot:JSON.stringify(r.data)}):null;
  }
  function requiredDie(original,command){
    if(!original)return null;
    const needs=d20RevisionNeedsDie(original.pool,command);
    if(needs===null)return null;
    const nextMode=command.kind==="mode"?command.mode:original.pool.mode;
    const size=original.pool.values.length+Number(needs);
    if(size>999||original.elven&&nextMode==="advantage"&&size<3)return null;
    return needs;
  }
  function needsDie(roll,command){return requiredDie(inspect(roll),command);}
  function reconstruct(roll,command,newDie){
    const original=inspect(roll);
    if(requiredDie(original,command)===null)return null;
    const revision=reviseD20Pool(original.pool,command,newDie);
    if(!revision||revision.pool.values.length>999)return null;
    const data=copy(original.data),primary=data.terms[0],p=revision.pool;
    primary.results=p.values.map((result,i)=>({...primary.results[i],result,active:i===p.selected,discarded:i!==p.selected}));
    primary.number=p.values.length;
    primary.modifiers=p.mode==="advantage"?["kh"]:p.mode==="disadvantage"?["kl"]:[];
    primary.options={...primary.options,advantageMode:modes[p.mode]};
    data.options={...data.options,configured:true,advantageMode:modes[p.mode],
      advantage:p.mode==="advantage",disadvantage:p.mode==="disadvantage",[marker]:true};
    data.total=original.modifier+p.values[p.selected];
    // Compile from hydrated terms, not string substitution in the original formula.
    const terms=data.terms.map(t=>RollTerm.fromData(copy(t)));
    if(terms[0]?.constructor!==D20Die||terms[0].total!==p.values[p.selected])return null;
    data.formula=Roll.getFormula(terms);
    const candidate=Roll.fromData(data),verified=inspect(candidate);
    if(!verified||candidate===roll||candidate.total!==data.total||
       !same(verified.pool,p)||!same(verified.data.terms.slice(1),original.data.terms.slice(1))||
       !same(verified.data.terms[0].results,primary.results)||
       !same(copy(roll.toJSON()),original.data))return null;
    return Object.freeze({roll:candidate,pool:p,added:revision.added,needsChoice:revision.needsChoice});
  }
  return Object.freeze({read,needsDie,reconstruct});
}
