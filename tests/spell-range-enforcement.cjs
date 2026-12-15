'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const main = fs.readFileSync(path.join(root, 'scripts/main.js'), 'utf8');
const distanceSource = fs.readFileSync(path.join(root, 'scripts/token-distance/index.js'), 'utf8');
const targetingSource = fs.readFileSync(path.join(root, 'scripts/targeting/index.js'), 'utf8');
const section = (source, first, last) => {
  const start = source.indexOf(first);
  const end = source.indexOf(last, start);
  assert.ok(start >= 0 && end > start, `source section: ${first}`);
  return source.slice(start, end);
};

const scene = {id:'scene',grid:{units:'ft',distance:5},tokens:new Map()};
const caster = {id:'caster',isVisible:true,center:{x:100,y:100},document:{id:'caster',parent:scene,elevation:0}};
caster.document.object=caster;
scene.tokens.set(caster.id,caster.document);
const session = {id:'hud-session'};
const activity = {uuid:'Actor.caster.Item.spell.Activity.cast',type:'summon',
  item:{uuid:'Actor.caster.Item.spell'},range:{value:30,units:'ft'}};
const rangeContext = vm.createContext({
  CONFIG:{DND5E:{movementUnits:{ft:{conversion:1}}}},
  game:{user:{isGM:false}},
  canvas:{ready:true,scene,
    dimensions:{size:100,distance:5,uiScale:1},grid:{size:100},
    interface:{grid:{getHighlightLayer:()=>({clear(){},beginFill(){},lineStyle(){},drawCircle(){},endFill(){}})}}},
  uiState:{hudUseSession:session},
  hudSpellPlacementRangeState:{sessionId:null,activity:null,tokenId:null,blocked:false},
  SPELL_PLACEMENT_RANGE_HIGHLIGHT_ID:'range-test',
  SPELL_PLACEMENT_RANGE_DEFAULT_COLOR:'#f4eabc',
  normalizeHexColor:()=> '#f4eabc',layoutSettings:()=>({}),
  hudTargetRangeSourceToken:()=>caster,
  scheduleHudTargetDistanceIndicatorRefresh(){},
  console
});
vm.runInContext(section(distanceSource, 'function distanceTokenIsCurrent(', 'function hudTargetDistanceFeet(')
  + section(distanceSource, 'function hudTargetRangeSceneUnits(', 'function hudTargetTokenCenterRect(')
  + '\nglobalThis.api={beginHudSpellPlacementRange,hudSpellPlacementPointAllowed,clearHudSpellPlacementRange};',rangeContext);
const range = rangeContext.api;
assert.equal(range.beginHudSpellPlacementRange(activity,{}),true,'summon starts a placement range');
assert.equal(range.hudSpellPlacementPointAllowed({x:700,y:100},activity),true,'point on 30 ft boundary');
assert.equal(range.hudSpellPlacementPointAllowed({x:701,y:100},activity),false,'point past boundary');
caster.isVisible=false;
assert.equal(range.hudSpellPlacementPointAllowed({x:701,y:100},activity),null,'invisible caster has no range authority');
caster.isVisible=true;
scene.tokens.delete(caster.id);
assert.equal(range.hudSpellPlacementPointAllowed({x:701,y:100},activity),null,'deleted caster has no range authority');
scene.tokens.set(caster.id,caster.document);
assert.equal(range.hudSpellPlacementPointAllowed({x:700,y:100,elevation:5},activity),false,'vertical distance counts');
assert.equal(range.hudSpellPlacementPointAllowed({x:701,y:100},{...activity,uuid:'other'}),null,'unrelated spell unaffected');
range.clearHudSpellPlacementRange();
assert.equal(range.hudSpellPlacementPointAllowed({x:701,y:100},activity),null,'after use no restriction');

const spell = {...activity,type:'save',target:{template:{type:'circle'}}};
assert.equal(range.beginHudSpellPlacementRange(spell,{create:{measuredTemplate:false}}),false,'no template requested');
assert.equal(range.beginHudSpellPlacementRange(spell,{create:{measuredTemplate:true}}),true,'template placement tracked');

let currentActivity=spell;
const feedback=[];
const rendered=[];
const previewNode=()=>({style:{},remove(){},textContent:''});
const canvas=rangeContext.canvas;
canvas.stage={toLocal:point=>point};
canvas.canvasCoordinatesFromClient=point=>point;
canvas.regions={placeRegion(_data,options){this.options=options;return Promise.resolve(null)},
  placeRegions(_data,options){this.options=options;return Promise.resolve([])}};
canvas.tokens={placeTokens(_data,options){this.options=options;return Promise.resolve([])}};
const mainContext=vm.createContext({
  tokenDistanceSubsystem:{spellPlacementActivity:()=>currentActivity,
    spellPlacementPointAllowed:range.hudSpellPlacementPointAllowed,
    setSpellPlacementBlocked:blocked=>rendered.push(blocked)},
  hudSpellPlacementPointAllowed:range.hudSpellPlacementPointAllowed,
  canvas,uiState:rangeContext.uiState,
  document:{createElement:previewNode,body:{append(node){feedback.push(node)}}},
  window:{innerWidth:1200,innerHeight:800},localize:()=> 'Choose a point inside the circle'
});
vm.runInContext(section(main,'function hudSpellPlacementTokenPoint(', 'function movementRangeStyleSettings('),mainContext);
const blockClick=vm.runInContext('preventOutOfRangeSpellPlacementClick',mainContext);
let stopped=0;
const clickEvent={button:0,target:{id:'board'},clientX:701,clientY:100,
  preventDefault(){stopped++},stopPropagation(){stopped++},stopImmediatePropagation(){stopped++}};
assert.equal(blockClick(clickEvent),true,'out-of-range click is stopped before placement');
assert.equal(stopped,3);
assert.equal(blockClick({...clickEvent,clientX:700}),false,'boundary click proceeds normally');
assert.equal(feedback.length,1,'invalid location displays a hint without cancelling the session');
assert.equal(rangeContext.uiState.hudUseSession,session,'click outside keeps the same casting session');
vm.runInContext('installHudSpellPlacementPreviewGuards()',mainContext);
canvas.regions.placeRegion([],{});
const regionConfirm=canvas.regions.options.preConfirm;
assert.equal(regionConfirm({shape:{type:'circle',x:701,y:100},event:{global:{x:701,y:100}}}),false,
  'invalid snapped region origin stays in the preview');
assert.equal(regionConfirm({shape:{type:'circle',x:700,y:100},event:{global:{x:700,y:100}}}),undefined,
  'valid region origin confirms');
assert.equal(regionConfirm({shape:{type:'polygon'},event:{global:{x:701,y:100}}}),false,
  'non-centred polygon uses its click position');
assert.ok(rendered.includes(true) && rendered.includes(false),'guide changes state when pointer returns inside');

range.clearHudSpellPlacementRange();
range.beginHudSpellPlacementRange(activity,{});
currentActivity=activity;
let priorConfirmCalls=0;
canvas.tokens.placeTokens([], {preConfirm:()=>{priorConfirmCalls++;return false}});
const tokenConfirm=canvas.tokens.options.preConfirm;
assert.equal(tokenConfirm({document:{x:601,y:0,width:2,height:2},event:{global:{x:701,y:100}}}),false,
  'snapped centre beyond radius rejects without invoking downstream confirmation');
assert.equal(priorConfirmCalls,0);
assert.equal(tokenConfirm({document:{x:600,y:0,width:2,height:2},event:{global:{x:700,y:100}}}),false,
  'valid token is passed to the previous confirmation callback');
assert.equal(priorConfirmCalls,1);
assert.equal(rangeContext.uiState.hudUseSession,session,'invalid confirmation leaves spell use active');

range.clearHudSpellPlacementRange();
const teleport={...activity,type:'teleport'};
assert.equal(range.beginHudSpellPlacementRange(teleport,{create:false}),true,'teleport without Token creation still has a range');
currentActivity=teleport;
canvas.tokens.placeTokens([],{});
assert.equal(canvas.tokens.options.preConfirm({document:{x:651,y:50,width:1,height:1}}),false,
  'teleport token previews are limited by the same boundary');
range.clearHudSpellPlacementRange();
assert.equal(canvas.tokens.options.preConfirm({document:{x:651,y:50,width:1,height:1}}),undefined,
  'stale confirmation callback does not affect a later use');
assert.doesNotMatch(main,/Hooks\.on\("(?:preCreateRegion|preCreateMeasuredTemplate|preCreateToken|preUpdateToken|dnd5e\.preSummonToken)"/,
  'no late document veto can terminate placement');

const directContext=vm.createContext({
  hudTargetConfirmationActivity:()=>({range:{units:'ft',value:30},target:{affects:{type:'creature'}}}),
  hudTargetRangeSourceToken:()=>caster,
  hudTargetRangeLimit:()=>30,hudTargetTokenDistance:(_source,target)=>target.distance,
  hudTargetMatchesRelationFilter:()=>true,hudTargetIsUnconscious:()=>false,
  hudTargetPassesCornerRule:()=>true,hudTargetConfirmationState:{includeUnconscious:true}
});
vm.runInContext(section(main,'function hudTargetPassesUiFilters(', 'function applyHudTargetConfirmationUiFilters(')
  + '\nglobalThis.allowed=hudTargetWithinActivityRange;',directContext);
assert.equal(directContext.allowed({document:{},distance:30},{range:{value:30,units:'ft'}},caster),true);
assert.equal(directContext.allowed({document:{},distance:31},{range:{value:30,units:'ft'}},caster),false);
assert.equal(directContext.allowed({document:{},distance:100},{range:{value:30,units:'ft'},target:{template:{type:'circle'}}},caster),true,
  'an area may affect tokens beyond the placement point');

const farToken={id:'far'};
const nearToken={id:'near'};
const selected=[];
const state={phase:{selectionMethods:new Set(['token']),targetType:{mode:'multiple'},activity:{}}};
const targetContext=vm.createContext({state,canvas:{tokens:{placeables:[farToken,nearToken]}},
  tokenId:token=>token.id,canSelectToken:token=>token.id==='near',
  limitedTargetSet:ids=>ids,rememberTargets:ids=>ids,replaceTargets:ids=>selected.push([...ids]),
  notifyTargetsSettled(){}});
vm.runInContext(section(targetingSource,'function applyTokenClick(', 'function onPointerMove(')
  + '\nglobalThis.click=applyTokenClick;',targetContext);
targetContext.click(new Set(),'far');
assert.equal(selected.length,0,'click on out-of-range target is ignored');
targetContext.click(new Set(),'near');
assert.deepEqual(selected[0],['near']);

console.log('PASS: invalid region and token previews keep the spell session active');
