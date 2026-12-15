'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const main=fs.readFileSync(path.join(__dirname,'../scripts/main.js'),'utf8');
function load(env){const ctx=vm.createContext(env);for(const name of ["nativeStatusSelectionMatches","statusTargetNeedsChange","standardStatusAnchorTarget","waitForStandardStatusOutcome","runManualActorGroupStatusAction","runFocusedActorStatusAction","runConfiguredStatusAction","runStandardTokenHudStatusAction","setSelectedStatusWithDuration"])vm.runInContext(main.match(new RegExp('(?:async )?function '+name+'\\([^]*?\\n\\}'))[0],ctx);return ctx;}
const calls=[],created=[],timed=[],effects=new Map();
const make=id=>({id,actor:{id,active:false,valid:true}});
const a=make('a'),b=make('b'),c=make('c');
let targets=[a,b].map(token=>({actor:token.actor,token})),focused=false,manual=false,group=false,allowed=true,bindHook=null;
const canvas={tokens:{controlled:[a,b]},hud:{token:null}};
let clickCount=0,shieldCount=0,bindCount=0,timerHook=null;
const button={classList:{contains:()=>false},dispatchEvent(){
 clickCount++;
 for(const token of canvas.tokens.controlled)token.actor.active=true;
 return true;
}};
canvas.hud.token={object:null,rendered:false,element:{querySelector:()=>button},async bind(token){bindCount++;this.object=token;this.rendered=true;await bindHook?.();},async close(){this.rendered=false;}};
const uiState={};
const env={canvas,uiState,game:{user:{}},MODULE_ID:'test',console:{warn(){}},window:{},CSS:{escape:x=>x},
 document:{head:{appendChild(){shieldCount++;}},createElement:()=>({dataset:{},remove(){shieldCount--;}})},PointerEvent:class{},
 collectionContents:x=>Array.from(x??[]),hudTargetCanExecute:t=>Boolean(t?.actor?.valid),
 uniqueStatusTargets:()=>targets.map(t=>({...t})),focusedStatusTarget:()=>focused,
 manualActorGroupActive:()=>manual,groupTokenModeActive:()=>group,hudEffectPermission:()=>allowed,
 actorHasConfiguredStatus:a=>a.active,actorConfiguredStatusEffect:a=>{
   if (!a.active) return null;
   if (!effects.has(a)) effects.set(a,{isOwner:true,actor:a});
   return effects.get(a);
 },effectIsCurrentDocument:e=>effects.get(e.actor)===e,
 createFocusedConfiguredStatus:async(a)=>{created.push(a.id);a.active=true;return {};},
 deleteFocusedConfiguredStatus:async(a)=>{calls.push(a.id);a.active=false;return true;},
 runTargetSequence:async(ts,fn)=>{const copy=ts.map(t=>({...t}));for(const t of copy)if(t.actor.valid)await fn(t);},
 normalizedEffectTimerUnit:x=>x,setEffectTimer:async(e)=>{timed.push(e.actor.id);await timerHook?.(e);},scheduleRender(){}};
const ctx=load(env);
async function run(){
 await ctx.runConfiguredStatusAction(a.actor,'prone',true);
 assert.equal(clickCount,1);assert.equal(a.actor.active,true);assert.equal(b.actor.active,true);assert.equal(shieldCount,0);
 a.actor.active=b.actor.active=false;canvas.tokens.controlled=[a,c];
 await ctx.runConfiguredStatusAction(a.actor,'prone',true);
 assert.deepEqual(created,['a','b']);assert.equal(c.actor.active,false);assert.equal(clickCount,1);
 a.actor.active=false;b.actor.active=true;canvas.tokens.controlled=[a,b];
 await ctx.runConfiguredStatusAction(a.actor,'prone',true);
 assert.deepEqual(created,['a','b','a']);assert.equal(clickCount,1);
 a.actor.active=b.actor.active=false;
 bindHook=()=>{canvas.tokens.controlled=[c];targets=[{actor:c.actor,token:c}];};
 await ctx.runConfiguredStatusAction(a.actor,'prone',true);
 assert.deepEqual(created,['a','b','a','a','b']);assert.equal(clickCount,1);assert.equal(shieldCount,0);assert.equal(c.actor.active,false);
 bindHook=null;targets=[a,b].map(token=>({actor:token.actor,token}));canvas.tokens.controlled=[a,b];
 a.actor.active=b.actor.active=false;focused=true;targets=[{actor:a.actor,token:a}];
 await ctx.runConfiguredStatusAction(a.actor,'prone',true);assert.equal(a.actor.active,true);assert.equal(b.actor.active,false);
 focused=false;targets=[a,b].map(token=>({actor:token.actor,token}));canvas.tokens.controlled=[a,b];
 a.actor.active=b.actor.active=false;
 bindHook=()=>{b.actor.valid=false;targets=[{actor:c.actor,token:c}];};
 await ctx.setSelectedStatusWithDuration(a.actor,'prone',2,'rounds');
 assert.deepEqual(timed,['a']);assert.equal(b.actor.active,false);assert.equal(c.actor.active,false);
 assert.equal(clickCount,1);assert.equal(shieldCount,0);
 b.actor.valid=true;bindHook=null;targets=[a,b].map(token=>({actor:token.actor,token}));
 allowed=false;const old=created.length;await ctx.runConfiguredStatusAction(a.actor,'prone',true);assert.equal(created.length,old);
 allowed=true;targets=[a,b].map(token=>({actor:token.actor,token}));a.actor.active=b.actor.active=true;
 timerHook=()=>{effects.set(b.actor,{isOwner:true,actor:b.actor});};
 await ctx.setSelectedStatusWithDuration(a.actor,'prone',2,'rounds');
 assert.deepEqual(timed,['a','a']);
 timerHook=null; a.actor.active=b.actor.active=false;canvas.tokens.controlled=[a,b];
 bindHook=()=>{canvas.hud.token.object=c;};
 const priorClicks=clickCount;
 await ctx.runConfiguredStatusAction(a.actor,'prone',true);
 assert.equal(clickCount,priorClicks);assert.equal(canvas.hud.token.object,c);assert.equal(canvas.hud.token.rendered,true);assert.equal(shieldCount,0);
 const linked={id:'linked',actor:a.actor};canvas.tokens.controlled=[a,linked];
 assert.equal(ctx.nativeStatusSelectionMatches([{actor:a.actor,token:a}]),false);
 assert.equal(ctx.nativeStatusSelectionMatches([{actor:a.actor,token:linked},{actor:b.actor,token:b}]),false);
}

run().then(()=>console.log('PASS: native status selection guard, pinned targets, mixed state, late selection changes, timed effects and ownership')).catch(error=>{console.error(error);process.exitCode=1;});
