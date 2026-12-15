'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
async function run(main, assert) {
  const start=main.indexOf('async function runHudUse('),end=main.indexOf('\n}',start);
  assert.ok(start>=0&&end>start);
  let current=true, target=false, timed=false, calls=0, casts=0, cleanups=0, cancelled=[], restore=null, preflight=null;
  const uiState={hudUseSession:null}, activity={canUse:true};
  const env={uiState,hudTargetConfirmationState:{app:null},
    cancelHudTargetConfirmation:async()=>{},clearHudSpellPlacementRange:()=>{},
    clearTimeout:()=>{},restoreHudTargetingMode:async()=>{if(restore)await restore();},
    isHudUseSessionActive:s=>uiState.hudUseSession===s,
    timedCastDuration:()=>timed,timedCastActivityKey:()=> 'a',releasingTimedCastActivities:new Set(),
    beginTimedCast:()=>++casts,
    beginHudUseSession:()=>uiState.hudUseSession={},
    hudActivityNeedsTargetPreflight:()=>target,hudMidiTargetConfirmationEnabled:()=>false,
    hudActivityNeedsTargetFallback:()=>true,runHudTargetPreflight:async()=>preflight?preflight():true,
    cancelHudUseSession:async(reason,session)=>{cancelled.push(reason);if(uiState.hudUseSession===session)uiState.hudUseSession=null;},
    hudActivityWorkflowIdentity:()=>({}),queueHudWorkflowTargetCleanupForActivity:()=>cleanups++,
    scheduleHudUseTargetCleanup:()=>{}};
  const use=new Function(...Object.keys(env),main.slice(start,end+2)+'\nreturn runHudUse;')(...Object.values(env));
  const invoke=()=>use('spell',()=>++calls,{activity,validate:()=>current});
  current=false;assert.equal(await invoke(),null);assert.equal(calls,0);
  current=true;timed=true;uiState.hudUseSession={};restore=()=>{current=false;};
  assert.equal(await invoke(),null);assert.equal(casts,0);
  current=true;restore=null;assert.equal(await invoke(),1);assert.equal(casts,1);assert.equal(calls,0);
  timed=false;target=true;preflight=()=>{current=false;return true;};
  assert.equal(await invoke(),null);assert.equal(calls,0);assert.equal(cleanups,0);assert.equal(cancelled.at(-1),'target-preflight-cancel');
  current=true;preflight=()=>true;
  assert.equal(await invoke(),1);assert.equal(calls,1);assert.equal(cleanups,1);
  assert.equal(await use('native',()=>++calls,{activity:null}),2);
}

run(fs.readFileSync(path.join(__dirname,'../scripts/main.js'),'utf8'),assert).then(()=>console.log('PASS: HUD use authority before timed cast and after target preflight')).catch(e=>{console.error(e);process.exitCode=1;});
