'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../scripts/combat-carousel/index.js'),'utf8');
function run(source){
  const actor={id:'a'}, combatant={actor}, combat={started:true};
  const canonical={id:'m'}, game={user:{isGM:true},messages:new Map([['m',canonical]])};
  let id=0, cap=2;const sent=[];
  const env={game,foundry:{utils:{randomID:()=>String(++id).padStart(16,'0')}},actionEconomyKindForActivity:()=> 'action',currentCombatForCanvas:()=>combat,combatantForActivity:()=>combatant,requesterOwnsCombatant:()=>true,actionEconomyState:()=>({counts:{action:{max:cap}}}),sendActionEconomyCommand:(c,t,k,receipt)=>{sent.push(receipt);return true;}};
  const f=new Function(...Object.keys(env),'const observedEconomyUses=new WeakSet();\n'+source+'\nreturn onActivityUsed;')(...Object.values(env));
  let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++;};
  const activity={uuid:'same'}, config={}, result={};
  eq(f(activity,config,result),true);eq(f(activity,config,result),false);
  eq(f(activity,{},result),false);eq(f(activity,config,{}),false);
  eq(f(activity,{},{}),true);
  eq(f(activity,{}, {message:canonical}),true);
  eq(f(activity,{}, {message:{id:'m'}}),false);
  eq(f(activity),false);eq(sent.length,3);eq(new Set(sent).size,3);
  cap=1;eq(f(activity),true);eq(sent.at(-1),null);
  return n;
}
const names=['economyUseObjects','onActivityUsed'];
const source=names.map(name=>{const start=src.indexOf('  function '+name+'(');assert.ok(start>=0,name);return src.slice(start,src.indexOf('\n  }',start)+4);}).join('\n');
console.log('PASS economy activation provenance: '+run(source)+' assertions');
