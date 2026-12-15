'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
function run(source, assert) {
  function extract(name) {
    const start=source.indexOf('  function '+name+'('),end=source.indexOf('\n  }',start);
    assert.ok(start>=0&&end>start,name);
    return source.slice(start,end+4);
  }
  const names=['timerPresentationSettings','carouselSettings','timerTick','patchTimerDom','syncTurnNotices','showNextTurnNotice'];
  const constants=source.slice(0,source.indexOf('function escapeHTML('));
  let settingReads=0,stateReads=0,nextReads=0,permissionReads=0,textWrites=0,classWrites=0,expiries=0,stops=0,clears=0;
  let combat={started:true,id:'c',combatant:{id:'a'}}, next={id:'b'};
  let state={key:'c:1:0:a',status:'running',seconds:60};
  let text='60';const classes=new Set();
  const value={get textContent(){return text;},set textContent(v){textWrites++;text=v;}};
  const timer={querySelector:()=>value,classList:{contains:k=>classes.has(k),toggle(k,v){classWrites++;v?classes.add(k):classes.delete(k);}}};
  const root={dataset:{combatId:'c',turnKey:'c:1:0:a'},querySelector:()=>timer};
  const nodes=new Map([['dio-combat-carousel-root',root]]);
  const deps={setting:(k,v)=>{settingReads++;return v;},
    clampNumber:(v,min,max,f)=>Number.isFinite(Number(v))?Math.min(max,Math.max(min,Number(v))):f,
    normalizeHexColor:(v,f)=>v??f,
    currentCombatForCanvas:()=>combat,turnTimerEnabled:s=>s.turnTimerEnabled&&s.turnTimerSeconds>0,
    turnTimerState:()=>{stateReads++;return state;},combatTurnKey:c=>c?.started?'c:1:0:a':'',
    timerDisplaySeconds:(s,f)=>s?.seconds??f,timerRemainingMs:s=>s.seconds*1000,
    expireTurnTimer:()=>expiries++,stopTimerTicker:()=>stops++,
    document:{getElementById:id=>nodes.get(id)},
    removeTurnNotice:id=>nodes.delete(id),nextTimerCombatant:()=>{nextReads++;return next;},
    userMayReceiveTurnNotification:()=>{permissionReads++;return false;},
    showCurrentTurnNotice:()=>{},clearTimeout:()=>clears++,localize:k=>k,escapeHTML:s=>s,noticeTextMarkup:s=>s,setTimeout:()=>1};
  const code=constants+'\n'+names.map(extract).join('\n')+'\nreturn {timerTick,carouselSettings,timerPresentationSettings,setNoticeTimer:v=>nextNoticeTimer=v,CURRENT_TURN_NOTICE_ID,NEXT_TURN_NOTICE_ID};';
  const api=new Function(...Object.keys(deps),'let nextNoticeTimer=null,lastCurrentNoticeKey="",lastNextNoticeKey="";'+code)(...Object.values(deps));
  const all=api.carouselSettings(), fullReads=settingReads;settingReads=0;
  const minimal=api.timerPresentationSettings();assert.equal(settingReads,8);assert.ok(fullReads>settingReads);
  for(const [k,v] of Object.entries(minimal))assert.equal(all[k],v);
  settingReads=0;
  for(let i=0;i<100;i++)api.timerTick();
  assert.equal(settingReads,800);assert.equal(stateReads,100);assert.equal(nextReads,100);assert.equal(permissionReads,200);
  assert.equal(textWrites,0);assert.equal(classWrites,0);
  state={...state,seconds:59};api.timerTick();assert.equal(text,'59');assert.equal(textWrites,1);
  state={...state,status:'paused'};api.timerTick();api.timerTick();assert.equal(classWrites,1);
  state={...state,status:'running',seconds:0};api.timerTick();assert.equal(expiries,1);assert.equal(text,'0');
  nodes.set(api.NEXT_TURN_NOTICE_ID,{dataset:{noticeKey:'c:1:0:a:b'}});api.setNoticeTimer(1);api.timerTick();assert.equal(nodes.has(api.NEXT_TURN_NOTICE_ID),false);assert.equal(clears,1);
  combat=null;nodes.set(api.CURRENT_TURN_NOTICE_ID,{});nodes.set(api.NEXT_TURN_NOTICE_ID,{});api.setNoticeTimer(2);api.timerTick();
  assert.equal(stops,1);assert.equal(nodes.has(api.CURRENT_TURN_NOTICE_ID),false);assert.equal(nodes.has(api.NEXT_TURN_NOTICE_ID),false);assert.equal(clears,2);
}

run(fs.readFileSync(path.join(__dirname,'../scripts/combat-carousel/index.js'),'utf8'),assert);
console.log('PASS: turn timer presentation work');
