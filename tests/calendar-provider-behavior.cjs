'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
async function run(source, assert) {
  let count=0; const eq=(a,b)=>{assert.equal(a,b);count++;};
  let timer=null, status={started:false,stopped:true,paused:false}, reads=0, warnings=[], advances=[];
  const gm={id:'gm',active:true,isGM:true}, modules=new Map();
  const game={user:gm,users:{activeGM:gm},modules,paused:false,combat:null,combats:[],time:{serverTime:100000,async advance(seconds){advances.push(seconds);}}};
  const globals={SimpleCalendar:{api:{clockStatus(){reads++;if(status instanceof Error)throw status;return status;}}}};
  const clock=new Function("game","globalThis","console","setInterval","clearInterval",source.replace(/^export /m,"")+"\nreturn createCalendarSync;")(game,globals,{warn(s){warnings.push(s);}},fn=>{timer=fn;return 1;},()=>{timer=null;})({moduleId:'dio',setting:'sync',option:'own',moduleSetting:()=>true,collectionContents:c=>c??[]});
  const step=async t=>{game.time.serverTime=t;timer();for(let i=0;i<5;i++)await Promise.resolve();};
  clock.start();await step(101000);eq(advances.length,1);eq(reads,0);
  modules.set('foundryvtt-simple-calendar',{active:true});
  await step(102000);eq(advances.length,2);
  status={started:true,stopped:false,paused:false};
  await step(103000);await step(104000);eq(advances.length,2);eq(warnings.length,1);
  status={started:false,stopped:false,paused:true};await step(105000);eq(advances.length,2);eq(warnings.length,1);
  status={started:false,stopped:true,paused:false};await step(110000);eq(advances.length,2);
  await step(111000);eq(advances.length,3);eq(advances[2],1);
  status=new Error('unavailable');await step(112000);await step(113000);eq(advances.length,3);eq(warnings.length,2);
  status={started:false};await step(114000);eq(advances.length,3);
  modules.delete('foundryvtt-simple-calendar');modules.set('foundryvtt-simple-calendar-compat',{active:true});
  await step(115000);eq(advances.length,3);await step(116000);eq(advances.length,4);
  status={started:true};await step(117000);eq(advances.length,4);eq(warnings.length,3);
  status=null;await step(118000);eq(advances.length,4);eq(warnings.length,4);
  modules.clear();await step(120000);await step(121000);eq(advances.length,5);eq(advances[4],1);
  modules.set('foundryvtt-simple-calendar',{active:true});game.user={id:'player',active:true,isGM:false};
  const before=reads;await step(122000);eq(reads,before);eq(advances.length,5);
  game.user=gm;status={started:false,stopped:true,paused:false};clock.resetAnchor();
  await step(123000);eq(advances.length,6);
  // A manual time adjustment only resets the anchor, no disable or auto-clock assumption.
  game.time.serverTime=123700;clock.resetAnchor();await step(124100);eq(advances.length,6);
  await step(124800);eq(advances.length,7);eq(advances[6],1);
  eq(advances.every(n=>n===1),true);
  return count;
}
run(fs.readFileSync(path.join(__dirname,'../scripts/time/calendar-sync.js'),'utf8'),assert).then(n=>console.log('PASS calendar external-clock cooperation: '+n+' assertions')).catch(e=>{console.error(e);process.exitCode=1;});
