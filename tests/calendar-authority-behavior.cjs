'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
async function run(source, assert) {
  let count=0; const eq=(a,b)=>{assert.equal(a,b);count++;};
  let setting=true, timer=null, nextId=0, pending=null, requests=[], warnings=0;
  const gm={id:'gm',active:true,isGM:true}, other={id:'assistant',active:true,isGM:true};
  const game={user:gm,users:{activeGM:gm},paused:false,combat:null,combats:[],time:{serverTime:100000,advance(seconds,options){
    requests.push({seconds,options});return new Promise((resolve,reject)=>{pending={resolve,reject};});
  }}};
  const clock=new Function("game","console","setInterval","clearInterval",source.replace(/^export /m,"")+"\nreturn createCalendarSync;")(game,{warn(){warnings++;}},fn=>{timer=fn;return ++nextId;},()=>{timer=null;})({moduleId:'dio',setting:'sync',option:'own',moduleSetting:()=>setting,collectionContents:c=>c??[]});
  const drain=async()=>{for(let i=0;i<5;i++)await Promise.resolve();};
  const step=async t=>{game.time.serverTime=t;timer?.();await drain();};
  const settle=async (reject=false)=>{const p=pending;pending=null;if(reject)p.reject(Error('ambiguous'));else p.resolve();await drain();};
  clock.start();await step(101000);eq(requests.length,1);eq(requests[0].seconds,1);
  setting=false;clock.onSettingChanged(false);eq(timer,null);
  setting=true;clock.onSettingChanged(true);await step(102000);eq(requests.length,1);
  await settle();await step(103000);eq(requests.length,2);eq(requests[1].seconds,2);
  // Pause/reset while a request is unresolved; rejection must not restore old debt.
  game.paused=true;clock.resetAnchor();await step(109000);
  game.paused=false;clock.resetAnchor();await settle(true);eq(warnings,1);
  await step(110000);eq(requests.length,3);eq(requests[2].seconds,1);await settle();
  // Core election is authoritative; viewed inactive combat does not bypass a world encounter.
  game.users.activeGM=other;await step(115000);eq(requests.length,3);
  game.users.activeGM=gm;await step(120000);eq(requests.length,3);
  await step(121000);eq(requests.length,4);eq(requests[3].seconds,1);await settle();
  game.combat={active:false,started:true};game.combats=[{active:true,started:true}];
  await step(130000);eq(requests.length,4);
  game.combats=[];await step(135000);eq(requests.length,4);
  await step(136000);eq(requests.length,5);eq(requests[4].seconds,1);await settle();
  // Backward correction must discard fractional debt.
  await step(136600);await step(135500);await step(136000);eq(requests.length,5);
  await step(136500);eq(requests.length,6);eq(requests[5].seconds,1);await settle();
  // An external world-time update invalidates an accumulated fraction.
  await step(137200);clock.resetAnchor();await step(137600);eq(requests.length,6);
  await step(138200);eq(requests.length,7);eq(requests[6].seconds,1);await settle();
  game.users.activeGM=null;await step(145000);eq(requests.length,7);
  game.users.activeGM=gm;clock.resetAnchor();await step(146000);eq(requests.length,8);await settle();
  setting=false;clock.onSettingChanged(false);eq(timer,null);
  eq(requests.every(r=>r.options.own===true),true);
  return count;
}
run(fs.readFileSync(path.join(__dirname,'../scripts/time/calendar-sync.js'),'utf8'),assert).then(n=>console.log('PASS calendar authority and pending writes: '+n+' assertions')).catch(e=>{console.error(e);process.exitCode=1;});
