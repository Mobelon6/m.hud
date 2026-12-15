'use strict';
const fs=require('node:fs'), path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const {loadTargetingSource}=require('./load-runtime-source.cjs');
const root=process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(__dirname,'..');
const main=fs.readFileSync(path.join(root,'scripts/main.js'),'utf8');
const method=name=>{const match=main.match(new RegExp('(?:async )?function '+name+'\\([^]*?\\n\\}'));assert.ok(match,name);return match[0];};
const micro=[],frames=[],timers=[],hooks=new Map();let hookId=0;
const Hooks={on(name,callback){const id=++hookId;hooks.set(id,{name,callback});return id;},off(_name,id){hooks.delete(id);},
 callAll(name,...args){for(const h of [...hooks.values()])if(h.name===name)h.callback(...args);}};
const user={id:'u',isGM:false,targets:new Set()};
const tokens=['a','b','c'].map((id,i)=>({id,actor:{id:'actor'+id},isVisible:true,
 document:{id,hidden:false,testInsideRegion:()=>id!=='c'},
 bounds:{contains:(x,y)=>Math.abs(x-(20+i*100))<25&&y===20},center:{x:20+i*100,y:20},
 setTarget(value){const old=user.targets.has(this);if(value)user.targets.add(this);else user.targets.delete(this);
  if(old!==value)Hooks.callAll('targetToken',user,this,value);}}));
const region={id:'r',documentName:'Region',flags:{dnd5e:{activity:'Activity.slow'}},parent:null};
const canvas={scene:{id:'scene',regions:[region],tokens:new Map()},canvasCoordinatesFromClient:p=>p,
 tokens:{controlled:[],placeables:tokens,get:id=>tokens.find(t=>t.id===id),activate(){},setTargets(ids){
  for(const token of tokens)token.setTarget(ids.has(token.id));}}};region.parent=canvas.scene;
for(const token of tokens){Object.assign(token.document,{parent:canvas.scene,object:token});canvas.scene.tokens.set(token.id,token.document);}
const state={app:null,scene:null,root:null,context:null,cachedTargetIds:new Set(),manuallyDisabledTargetIds:new Set(),
 suppressedTargetEvents:new Map(),cachedTargetPresentation:new Map(),history:[],targetHookId:null,tokenUpdateHookId:null,
 relationFilter:'all',includeUnconscious:true,wrapsCorners:true};
const context=vm.createContext({console,Hooks,canvas,game:{user},performance:{now:()=>1},
 queueMicrotask:fn=>micro.push(fn),requestAnimationFrame:fn=>{frames.push(fn);return 1;},setTimeout:fn=>timers.push(fn),clearTimeout(){},
 hudTargetConfirmationState:state,uiState:{hudUseSession:{id:'session'},token:tokens[0]},hudTargetTimerHolds:new WeakMap(),
 combatCarousel:{beginInteractionHold:()=>null},areaPreviewTargeting:{restoreConfirmedTargets:()=>false},
 ui:{controls:{control:{name:'tokens'},tool:{name:'target'}}},
 scheduleHudTargetConfirmationRender(){},scheduleHudTargetRangeHighlightRefresh(){},scheduleHudTargetDistanceIndicatorRefresh(){},
 hudTargetPassesUiFilters:()=>true,hudTargetContextPresentation(){},cacheHudTargetConfirmationPresentations(){},
 hudTargetRangeSourceToken:()=>tokens[0],cancelHudTargetConfirmation(){},
 hudTargetTokenId:token=>token?.id,hudTargetSelectedTokens:()=>[...user.targets],MODULE_ID:'dio-combat-hud'});
vm.runInContext(loadTargetingSource(root),context);
const settled=main.match(/onTargetsSettled: (\(\{ method, targetIds \} = \{\}\) => \{[^]*?\n  \})\n\}\);/)[1];
if(main.includes('function prepareHudTargetClear('))vm.runInContext(method('prepareHudTargetClear'),context);
else context.prepareHudTargetClear=()=>{};
vm.runInContext('globalThis.targetingSubsystem=createTargetingSubsystem({onBeforeClearTargets:prepareHudTargetClear,onTargetsSettled:'+settled+'});',context);
for(const name of ['hudTargetTokenById','hudTargetCachedTokens','hudTargetConfirmationSnapshot','sameHudTargetConfirmationSnapshot',
 'pushHudTargetConfirmationHistory','suppressHudTargetEvent','setHudTargetState','syncHudTargetSelectionFromCache',
 'restoreHudTargetConfirmationSnapshot','toggleHudTargetConfirmationCachedTarget','clearHudTargetConfirmationTargets',
 'undoHudTargetConfirmationTarget','beginHudTargetConfirmation'])vm.runInContext(method(name),context);
context.teardownHudTargetConfirmation=()=>{context.targetingSubsystem.end();state.app=null;};
const activity={uuid:'Activity.slow',target:{template:{type:'cube'},affects:{type:'creature',count:6}}};
const app={id:'prompt',data:{activity,maxTargets:6}};
// Midi renders the same application when Core target hooks fire. Execute the
// real Dio render-entry function again; no browser or full Midi is simulated.
Hooks.on('targetToken',()=>micro.push(()=>{if(state.app===app)context.beginHudTargetConfirmation(app);}));
const flushMicro=()=>{let n=0;while(micro.length){if(++n>1000)throw Error('recursive target updates');micro.shift()();}};
const flush=()=>{for(const f of frames.splice(0))f();for(const f of timers.splice(0))f();flushMicro();};
const ids=()=>[...user.targets].map(t=>t.id).sort();
const pointer=(button,x,y,time)=>({target:{id:'board'},button,clientX:x,clientY:y,timeStamp:time,
 preventDefault(){},stopPropagation(){},stopImmediatePropagation(){}});
canvas.tokens.setTargets(new Set(['a','b']));context.beginHudTargetConfirmation(app);
// Leave resume/area notifications queued, then clear before selecting anew.
context.targetingSubsystem.attachSnapshotToNativeTargets('resume-pointer');
context.targetingSubsystem.onPointerDown(pointer(2,900,900,100));
context.targetingSubsystem.onPointerDown(pointer(2,900,900,200));
assert.deepEqual(ids(),[]);
context.targetingSubsystem.onPointerDown(pointer(0,20,20,300));
context.targetingSubsystem.onPointerUp(pointer(0,20,20,310));flush();
assert.deepEqual(ids(),['a'],'double RMB then first target must not restore the original area set');
assert.deepEqual([...context.targetingSubsystem.snapshotTargetIds()],['a']);
// Card deselection, rerender and roll-resume share the same selected snapshot.
context.toggleHudTargetConfirmationCachedTarget('a');flush();context.targetingSubsystem.markRollStarted();flushMicro();
assert.deepEqual(ids(),[],'disabled card must remain disabled on confirmation');
context.clearHudTargetConfirmationTargets();flush();
assert.equal(state.cachedTargetIds.size,0,'Clear removes disabled cards even when no target is currently active');
context.undoHudTargetConfirmationTarget();flush();
context.toggleHudTargetConfirmationCachedTarget('a');flush();assert.deepEqual(ids(),['a']);
context.clearHudTargetConfirmationTargets();flush();tokens[1].setTarget(true);flush();
context.targetingSubsystem.markRollStarted();flushMicro();assert.deepEqual(ids(),['b'],'native/Midi target changes update the phase snapshot');
// Geometry/visibility updates do not override manual confirmation choices.
context.targetingSubsystem.onUpdateRegion(region);context.targetingSubsystem.onUpdateToken(tokens[0].document,{x:50});flush();
assert.deepEqual(ids(),['b']);
context.clearHudTargetConfirmationTargets();flush();context.undoHudTargetConfirmationTarget();flush();
assert.deepEqual(ids(),['b'],'Undo deliberately restores the last selection');
// Privacy: a visible cached target that becomes hidden must not keep its
// portrait, restore through Undo, or be acquired by a late native event.
state.cachedTargetPresentation.set('b',{name:'secret'});
tokens[1].isVisible=false;context.syncHudTargetSelectionFromCache({resumeNative:false});flush();
assert.deepEqual(ids(),[]);assert.equal(state.cachedTargetIds.has('b'),false);
assert.equal(state.cachedTargetPresentation.has('b'),false);
assert.equal(state.manuallyDisabledTargetIds.has('b'),false);
assert.equal(context.restoreHudTargetConfirmationSnapshot({cachedTargetIds:['b']}),true);flush();
assert.deepEqual(ids(),[]);assert.equal(state.cachedTargetIds.has('b'),false);
tokens[1].setTarget(true);flush();assert.deepEqual(ids(),[],'late invisible target is rejected');
tokens[1].isVisible=true;tokens[1].setTarget(true);flush();assert.deepEqual(ids(),['b'],'explicit visible selection still works');
const originalScene=canvas.scene;
canvas.scene={id:'remote',tokens:new Map([['b',tokens[1].document]])};
assert.equal(context.hudTargetTokenById('b'),null);
assert.equal(context.beginHudTargetConfirmation(app),false,'same application must not migrate across scenes');
canvas.scene=originalScene;
// An old pointer completion cannot undo a later clear or act in a new phase.
context.targetingSubsystem.onPointerDown(pointer(0,20,20,600));
context.targetingSubsystem.onPointerUp(pointer(0,20,20,610));context.clearHudTargetConfirmationTargets();flush();
assert.deepEqual(ids(),[]);
context.targetingSubsystem.attachSnapshotToNativeTargets('queued-old');context.targetingSubsystem.end();
state.cachedTargetIds.clear();context.targetingSubsystem.begin({id:'next',activity,autoAcquireAreas:false});flush();
assert.deepEqual(ids(),[]);assert.equal(state.cachedTargetIds.size,0,'old notifications cannot populate the next phase');
console.log('PASS: real HUD/targeting handlers with Core-hook and Midi-rerender models: double RMB, card toggle, clear/reselect, Undo, manual area ownership and stale callbacks');

// Cleanup uses a per-use cycle and a workflow identity. A late old completion
// (including reuse of the exact same Activity) must not clear new targets.
state.app=null;context.targetingSubsystem.end();
context.pendingHudWorkflowTargetCleanups=[];context.hudTargetCycle=1;context.hudWorkflowTargetCycles=new WeakMap();
context.collectionContents=value=>Array.from(value??[]);context.sceneControlName=()=> 'tokens';context.sceneToolName=()=> 'target';
for(const name of ['hudActivityWorkflowIdentity','queueHudWorkflowTargetCleanupForActivity','hudWorkflowIdentity',
 'hudWorkflowTargetCleanupMatches','clearHudWorkflowTargets','beginHudUseSession'])vm.runInContext(method(name),context);
activity.item={uuid:'Actor.C.Item.S',id:'S',actor:{uuid:'Actor.C',id:'C'}};
const wf1={activity},wf2={activity};
canvas.tokens.setTargets(new Set(['a','b']));
context.queueHudWorkflowTargetCleanupForActivity(activity,[...user.targets],wf1);
context.queueHudWorkflowTargetCleanupForActivity(activity,[tokens[1]]);
assert.equal(context.pendingHudWorkflowTargetCleanups.length,1,'final confirmation replaces the pre-AoE record');
assert.deepEqual([...context.pendingHudWorkflowTargetCleanups[0].targetIds],['b']);
assert.equal(context.clearHudWorkflowTargets(wf1),true);assert.deepEqual(ids(),['a'],'damage cleanup releases owned targets only');
assert.equal(context.clearHudWorkflowTargets(wf1),false,'RollComplete does not repeat earlier damage cleanup');
context.queueHudWorkflowTargetCleanupForActivity(activity,[tokens[0]],wf1);
context.beginHudUseSession('next');assert.deepEqual(ids(),[],'new use retires the previous cycle before acquiring targets');
canvas.tokens.setTargets(new Set(['a','c']));context.queueHudWorkflowTargetCleanupForActivity(activity,[tokens[0]],wf2);
assert.equal(context.clearHudWorkflowTargets(wf1),false,'old identical-Activity workflow cannot clear a newer cycle');
assert.deepEqual(ids(),['a','c']);
assert.equal(context.clearHudWorkflowTargets(wf2),true);assert.deepEqual(ids(),['c']);
console.log('PASS: target cleanup after damage/complete, before new use, final-set replacement, unrelated targets and late identical-Activity workflows');
