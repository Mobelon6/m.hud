// Pure pool selection for ordinary evaluated d20 rolls. No native Roll
// mutation, document permissions, chat update or inspiration debit here.
const modes=["normal","advantage","disadvantage"];
const validValue=v=>Number.isSafeInteger(v)&&v>=1&&v<=20;
const validIndex=(i,n)=>Number.isSafeInteger(i)&&i>=0&&i<n;
function choose(values,mode,previous){
  if(mode==="normal")return previous;
  const best=mode==="advantage"?Math.max(...values):Math.min(...values);
  return values[previous]===best?previous:values.indexOf(best);
}
function freeze(values,mode,selected){
  return Object.freeze({values:Object.freeze([...values]),mode,selected});
}
export function readD20Pool({values,mode,selected}={}){
  if(!Array.isArray(values)||!values.length||!values.every(validValue)||
     !modes.includes(mode)||!validIndex(selected,values.length)||
     (mode!=="normal"&&(values.length<2||choose(values,mode,selected)!==selected)))return null;
  return freeze(values,mode,selected);
}
// Every inspiration click needs exactly one new die. Advantage/disadvantage
// need one only if the existing pool contains a single eligible result.
// A normal/manual selection never draws a die. The caller supplies the one
// newly evaluated die, rather than a random number or rerolled old pool.
export function d20RevisionNeedsDie(pool,command){
  const p=readD20Pool(pool);
  if(!p||!command)return null;
  if(command.kind==="inspiration")return true;
  if(command.kind==="mode"&&modes.includes(command.mode))
    return command.mode!=="normal"&&p.values.length===1;
  if(command.kind==="select"&&validIndex(command.index,p.values.length))return false;
  return null;
}
export function reviseD20Pool(pool,command,newDie){
  const p=readD20Pool(pool),needs=d20RevisionNeedsDie(p,command);
  if(needs===null||(needs?!validValue(newDie):newDie!==undefined))return null;
  const values=needs?[...p.values,newDie]:[...p.values];
  const mode=command.kind==="mode"?command.mode:command.kind==="select"?"normal":p.mode;
  // Preserve current die on returning to normal. Manual choice is separate;
  // after inspiration the newly extended normal pool can be shown to the user.
  const selected=command.kind==="select"?command.index:choose(values,mode,p.selected);
  return Object.freeze({pool:freeze(values,mode,selected),added:needs?values.length-1:null,
    needsChoice:mode==="normal"&&values.length>1&&command.kind!=="select"});
}
