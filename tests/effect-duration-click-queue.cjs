'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');

async function run(main, assert, baseline=false) {
  let checks=0;
  const eq=(actual,expected)=>{assert.equal(actual,expected);checks++;};
  const source=main.match(/^async function adjustEffectDuration\(effect, delta\) \{[^]*?^\}/m)[0];
  const actor={}, live=new Set(), calls=[], releases=[];
  let allowDuration=true, allowRemove=true, renders=0;
  const make=(remaining=3)=>{const e={actor,remaining,id:'same',expiry:'turnEnd'};live.add(e);return e;};
  const env={hudEffectDurationTasks:new Map(),effectActor:e=>e?.actor,
    effectIsCurrentDocument:e=>live.has(e),canHudEffectAction:(a,e,k)=>a===e.actor&&live.has(e)&&(k==='remove'?allowRemove:allowDuration),
    canHudEffectDurationChange:(a,e,d)=>a===e.actor&&live.has(e)&&allowDuration&&Number.isFinite(d)&&(e.remaining+d>0||allowRemove),
    nativeEffectDurationInfo:e=>({remaining:e.remaining,unit:'rounds',expiry:e.expiry}),
    scheduleRender:()=>{renders++;},
    expireEffectFromHud:async e=>{calls.push(['delete',e]);live.delete(e);return true;},
    writeNativeEffectDuration:async(e,value,unit,opts)=>{
      calls.push(['write',e,value,unit,opts.expiry]);
      await new Promise((resolve,reject)=>releases.push({resolve,reject}));
      e.remaining=value;return true;
    }};
  const adjust=new Function(...Object.keys(env),source+'\nreturn adjustEffectDuration;')(...Object.values(env));
  const flush=async()=>{for(let i=0;i<16;i++)await Promise.resolve();};
  const e=make();
  const p=[adjust(e,1),adjust(e,1),adjust(e,-1)];
  await flush();
  if(baseline){
    const amounts=calls.map(c=>c[2]).join(',');
    releases.splice(0).forEach(r=>r.resolve());await Promise.all(p);
    return {amounts,remaining:e.remaining};
  }
  eq(calls.length,1);eq(calls[0][2],4);eq(calls[0][3],'rounds');eq(calls[0][4],'turnEnd');
  releases.shift().resolve();await flush();eq(calls.length,2);eq(calls[1][2],5);
  releases.shift().resolve();await flush();eq(calls.length,3);eq(calls[2][2],4);
  releases.shift().resolve();eq((await Promise.all(p)).every(Boolean),true);eq(e.remaining,4);eq(renders,3);eq(env.hudEffectDurationTasks.size,0);

  const first=adjust(e,-1), denied=adjust(e,-3);
  await flush();eq(calls.at(-1)[2],3);allowRemove=false;releases.shift().resolve();
  eq(await first,true);eq(await denied,false);eq(e.remaining,3);eq(calls.some(c=>c[0]==='delete'),false);allowRemove=true;

  const stale=adjust(e,1), queued=adjust(e,1);await flush();
  live.delete(e);const replacement=make(9);releases.shift().resolve();
  eq(await stale,true);eq(await queued,false);eq(replacement.remaining,9);eq(env.hudEffectDurationTasks.size,0);

  const failed=adjust(replacement,1), retry=adjust(replacement,1);
  const observed=failed.then(()=>false,()=>true);await flush();
  releases.shift().reject(new Error('native failure'));await flush();eq(await observed,true);eq(calls.at(-1)[2],10);
  releases.shift().resolve();eq(await retry,true);eq(replacement.remaining,10);

  const other=make(1), otherWrite=adjust(other,1), revoked=adjust(other,1);
  const independent=adjust(replacement,1);await flush();eq(releases.length,2);
  eq(calls.at(-2)[1],other);eq(calls.at(-1)[1],replacement);allowDuration=false;
  releases.splice(0).forEach(r=>r.resolve());
  eq(await otherWrite,true);eq(await independent,true);eq(await revoked,false);eq(env.hudEffectDurationTasks.size,0);
  allowDuration=true;
  const ending=make(1);eq(await adjust(ending,-1),true);eq(live.has(ending),false);eq(env.hudEffectDurationTasks.size,0);
  return checks;
}

run(fs.readFileSync(path.join(__dirname,'../scripts/main.js'),'utf8'),assert).then(n=>console.log('PASS: relative HUD effect duration queue '+n+' assertions')).catch(e=>{console.error(e);process.exitCode=1;});
