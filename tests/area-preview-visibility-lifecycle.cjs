'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {sanitizeModuleSource}=require('./load-runtime-source.cjs');
const source=sanitizeModuleSource(fs.readFileSync(path.join(__dirname,'../scripts/targeting/area-preview.js'),'utf8'));
async function run(source, assert) {
  const frames=new Map();let frame=0, callbacks, finish, commits=0, confirms=0, invalidations=0;
  const scene={tokens:new Map()}, remote={tokens:new Map()};
  const make=(id,parent=scene)=>{const doc={id,parent,hidden:false},t={id,document:doc,isVisible:true};doc.object=t;parent.tokens.set(id,doc);return t;};
  const a=make('a'),b=make('b'),unknown=make('unknown'),foreign=make('remote',remote),stale=make('stale');
  delete unknown.isVisible;scene.tokens.delete('stale');
  const user={isGM:false,targets:new Set([b])};
  const canvas={scene,tokens:{placeables:[a,b,unknown,foreign,stale],setTargets(ids){user.targets=new Set(this.placeables.filter(t=>ids.has(t.id)));}},
    regions:{placeRegions(_data,opts){callbacks=opts;return new Promise(resolve=>{finish=resolve;});}}};
  const activity={uuid:'Activity.a',target:{template:{type:'circle'}}};let ctx={activity,dioNativePlacement:true};
  const env={canvas,game:{user},getContext:()=>ctx,onConfirmArea:()=>confirms++,geometry:{
    prepare(doc){return {contains:t=>doc.members.has(t.id)};},invalidate(){invalidations++;}},
    requestAnimationFrame:fn=>{frames.set(++frame,fn);return frame;},cancelAnimationFrame:id=>frames.delete(id),globalThis:{}};
  const api=new Function(...Object.keys(env),source+'\nreturn createAreaPreviewTargeting({getContext,onConfirmArea,geometry});')(...Object.values(env));
  let count=0;const eq=(a,b)=>{assert.equal(a,b);count++;};
  const selected=()=>[...user.targets].map(t=>t.id).sort().join(',');
  const tick=()=>{const f=[...frames.values()];frames.clear();for(const fn of f)fn();};
  const doc={documentName:'Region',members:new Set(['a','unknown','remote','stale'])};
  const args={document:doc,preview:{document:doc}};
  api.installRegionPlacement();
  let pending=canvas.regions.placeRegions([], {preCommit(){commits++;}});
  callbacks.onMove(args);tick();eq(selected(),'a');
  Object.defineProperty(a,'isVisible',{configurable:true,get(){throw Error('vision');}});
  api.onVisibilityChanged();tick();eq(selected(),'');
  Object.defineProperty(a,'isVisible',{configurable:true,writable:true,value:true});
  api.onVisibilityChanged();tick();eq(selected(),'a');
  callbacks.preConfirm(args);eq(confirms,1);
  a.isVisible=false;args.preview.destroyed=true;
  await callbacks.preCommit([doc]);eq(selected(),'');eq(commits,1);
  finish([doc]);await pending;eq(selected(),'');
  a.isVisible=true;args.preview.destroyed=false;
  pending=canvas.regions.placeRegions([],{});callbacks.onMove(args);tick();eq(selected(),'a');
  finish([doc]);await pending;ctx=null;
  a.isVisible=false;user.targets=new Set([a,b]);
  eq(api.restoreConfirmedTargets(activity),true);eq(selected(),'');
  eq(api.restoreConfirmedTargets(activity),false);
  a.isVisible=true;ctx={activity};user.targets=new Set([b]);
  pending=canvas.regions.placeRegions([],{});callbacks.onMove(args);tick();eq(selected(),'a');
  b.isVisible=false;finish(null);await pending;eq(selected(),'');
  b.isVisible=true;user.targets=new Set([b]);
  pending=canvas.regions.placeRegions([], {preCommit(){commits++;}});
  callbacks.onMove(args);tick();eq(selected(),'a');
  const before=invalidations;api.onTokensChanged(foreign.document);eq(invalidations,before);
  api.onCanvasTearDown();user.targets=new Set([b]);
  callbacks.preConfirm(args);await callbacks.preCommit([doc]);eq(confirms,1);eq(commits,2);eq(selected(),'b');
  finish([doc]);await pending;eq(selected(),'b');
  return count;
}
run(source,assert).then(n=>console.log('PASS area preview visibility and stale publication: '+n+' assertions')).catch(error=>{console.error(error);process.exitCode=1;});
