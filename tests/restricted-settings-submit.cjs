'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
async function run(main, token, assert) {
  const extract = (source, marker) => {
    const pos = source.indexOf(marker);
    const start = source.indexOf("static async handleSubmit(",pos);
    const end = source.indexOf("async _renderHTML()",start);
    assert.ok(pos >= 0 && start > pos && end > start);
    return source.slice(start,end);
  };
  const helper = main.slice(main.indexOf("async function saveWorldSettingField("),main.indexOf("let SceneOverlaySettingsConfigClass"));
  const writes = [], values = new Map(), fields = new Map();
  let changed = 0, demote = null;
  const game = {user:{isGM:true},settings:{async set(_id,key,value){writes.push([key,value]);values.set(key,value);if(key===demote)game.user.isGM=false;}}};
  const moduleSetting = (key,fallback)=>values.has(key)?values.get(key):fallback;
  const ui={notifications:{info(){}}};
  const localize = k=>k;
  const render=()=>changed++;
  const keys = new Proxy({}, {get:(_target,key)=>key});
  const globals={game,moduleSetting,ui,localize,keys,combatCarousel:{render},
    TURN_INDICATOR_SETTINGS:{currentImage:"currentImage",nextImage:"nextImage",currentColor:"currentColor",nextColor:"nextColor"},
    TURN_INDICATOR_DEFAULTS:{currentImage:"default.png",nextImage:"next.png",currentColor:"#000",nextColor:"#fff"},
    MOVEMENT_RULER_SETTINGS:{nodeSize:"nodeSize"},movementRulerSubsystem:{refresh:render},
    turnIndicatorSubsystem:{refresh:render},movementRangeSubsystem:{hasCache:()=>false},
    scheduleMovementRangeOverlayRedraw:render,scheduleMovementRangeOverlayRefresh:render,scheduleHudTargetDistanceIndicatorRefresh:render,
    TARGETING_SETTINGS:{indicatorImage:"indicatorImage",indicatorColor:"indicatorColor"},
    TARGETING_DEFAULTS:{indicatorImage:"target.png",indicatorColor:"#fff"},
    targetingSubsystem:{refreshTargetIndicators:render},
    CALENDAR_REALTIME_SYNC_SETTING:"clock",INSTANT_REGION_CLEANUP_SETTING:"instant",TIMED_REGION_CLEANUP_SETTING:"timed",
    EFFECT_TIMER_MAX_UNIT_SETTING:"maxUnit",TIMED_EFFECT_SHIFT_RMB_SETTING:"shift",
    EFFECT_TIMER_MAX_UNIT_CHOICES:["seconds","years"],TIMED_EFFECT_SHIFT_RMB_CHOICES:["none","decrease","delete"],
    rerenderCoreTokenHud:render};
  const get = (source,marker) => new Function(...Object.keys(globals),
    'const MODULE_ID="test";'+helper+';return class { '+extract(source,marker)+' };')(...Object.values(globals));
  const scene=get(main,"function getSceneOverlaySettingsConfigClass()");
  const carousel=get(main,"function getCombatCarouselSettingsConfigClass()");
  const targeting=get(main,"function getTargetingSettingsConfigClass()");
  const lifecycle=get(main,"function getLifecycleSettingsConfigClass()");
  const tokenHud=get(token,"function getTokenHudSettingsConfigClass()");
  const form={querySelector:s=>fields.get(s.slice(7,-2))};
  const submit=cfg=>cfg.handleSubmit(null,form,null);
  const reset=()=>{fields.clear();writes.length=0;changed=0;};
  for(const cfg of [scene,carousel,targeting,lifecycle,tokenHud]){reset();await submit(cfg);assert.deepEqual(writes,[]);assert.equal(changed,0);}
  values.set("clock",true); values.set("instant",true); values.set("maxUnit","years");values.set("shift","decrease");
  fields.set("clock",{checked:true});fields.set("instant",{checked:true});fields.set("maxUnit",{value:"invalid"});fields.set("shift",{value:"delete"});
  await submit(lifecycle);assert.deepEqual(writes,[["shift","delete"]]);
  reset();fields.set("nodeSize",{value:""});fields.set("currentImage",{value:""});fields.set("movementRangeOverlay",{checked:false,disabled:true});
  await submit(scene);assert.deepEqual(writes,[["currentImage","default.png"]]);assert.equal(changed,4);
  reset();fields.set("turnTimerSeconds",{value:"nonsense"});fields.set("savedRounds",{value:"14"});fields.set("currentScale",{value:"1.25"});
  fields.set("initiativePermissionLevel",{value:"bad"});fields.set("turnStartText",{value:"DIOHUD.CombatCarousel.TurnStartDefault"});
  values.set("turnStartText","");fields.set("nextTurnText",{value:"custom"});fields.set("turnTimerColor",{value:"#AABBCC"});
  await submit(carousel);assert.deepEqual(writes,[["savedRounds",10],["currentScale",1.25],["turnTimerColor","#AABBCC"],["nextTurnText","custom"]]);
  assert.equal(changed,1);
  reset();fields.set("indicatorImage",{value:""});fields.set("indicatorColor",{value:"#123456",disabled:true});
  await submit(targeting);assert.deepEqual(writes,[["indicatorImage","target.png"]]);
  reset();fields.set("replaceTokenHud",{checked:true});fields.set("hideStandardTokenHudStatus",{checked:true});demote="replaceTokenHud";
  await submit(tokenHud);assert.deepEqual(writes,[["replaceTokenHud",true]]);assert.equal(changed,0);
  reset();fields.set("clock",{checked:false});await submit(lifecycle);assert.deepEqual(writes,[]);
  game.user.isGM=true;demote="clock";fields.set("timed",{checked:true});await submit(lifecycle);assert.deepEqual(writes,[["clock",false]]);
}

const root=path.resolve(__dirname,'..');
run(fs.readFileSync(path.join(root,'scripts/main.js'),'utf8'),fs.readFileSync(path.join(root,'scripts/token-hud/index.js'),'utf8'),assert).then(()=>console.log('PASS: restricted settings submit')).catch(e=>{console.error(e);process.exitCode=1;});
