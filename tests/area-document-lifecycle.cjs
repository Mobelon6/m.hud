'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {sanitizeModuleSource}=require('./load-runtime-source.cjs');
const root=path.resolve(__dirname,'..');
const read=p=>sanitizeModuleSource(fs.readFileSync(path.join(root,p),'utf8'));
function run(source, compatibility, assert) {
  const frames=[], micro=[];
  const scene={id:'a',regions:[],tokens:new Map()}, remote={id:'b',regions:[]};
  const user={id:'u',isGM:false,targets:new Set()};
  const makeToken=id=>{const doc={id,parent:scene,hidden:false,testInsideRegion:r=>r.members.has(id)};
    const t={id,document:doc,isVisible:true};doc.object=t;scene.tokens.set(id,doc);return t;};
  const a=makeToken('a'),b=makeToken('b');
  const canvas={scene,tokens:{placeables:[a,b],activate(){},setTargets(ids){user.targets=new Set(this.placeables.filter(t=>ids.has(t.id)));}}};
  const activity={uuid:'Activity.a',target:{template:{type:'circle'}}};
  const region=(parent,members)=>({id:'r',parent,documentName:'Region',flags:{dnd5e:{activity:activity.uuid}},members:new Set(members)});
  const first=region(scene,['a']), foreign=region(remote,['b']);scene.regions=[first];remote.regions=[foreign];
  const api=new Function('canvas','game','ui','requestAnimationFrame','queueMicrotask',compatibility+'\n'+source+'\nreturn createTargetingSubsystem();')
    (canvas,{user},{controls:{}},fn=>{frames.push(fn);return frames.length;},fn=>micro.push(fn));
  let n=0;const eq=(a,b)=>{assert.equal(a,b);n++;};const selected=()=>[...user.targets].map(t=>t.id).sort().join(',');
  const tick=()=>{while(frames.length)frames.shift()();while(micro.length)micro.shift()();};
  api.begin({id:'one',activity});tick();eq(selected(),'a');
  api.onUpdateRegion(foreign);api.onDeleteRegion(foreign);api.onCreateRegion(foreign,{},user.id);tick();eq(selected(),'a');
  eq(api.targetRegion(foreign),false);
  eq(api.targetRegion({...first,parent:null}),false);
  eq(api.targetRegion({...first}),false);
  api.onDeleteToken({id:'a',parent:remote});eq([...api.snapshotTargetIds()].join(','),'a');
  first.members=new Set(['b']);api.onUpdateRegion(first);
  scene.regions=[];api.onDeleteRegion(first);eq(selected(),'');
  const replacement=region(scene,['a']);scene.regions=[replacement];api.onCreateRegion(replacement,{},user.id);
  // A stale callback for deleted first must not consume the replacement job.
  tick();eq(selected(),'a');
  api.onDeleteRegion(first);tick();eq(selected(),'a');
  replacement.members=new Set(['b']);api.onUpdateRegion(replacement);
  canvas.scene=remote;tick();eq(selected(),'a');
  eq(api.targetRegion(foreign),false);canvas.scene=scene;
  replacement.members=new Set(['a','b']);api.onUpdateRegion(replacement);tick();eq(selected(),'a,b');
  api.onDeleteToken(a.document);canvas.tokens.placeables=[b];scene.tokens.delete('a');
  replacement.members=new Set();api.onUpdateRegion(replacement);tick();eq(selected(),'');
  replacement.members=new Set(['b']);api.onUpdateRegion(replacement);tick();eq(selected(),'b');
  return n;
}
console.log('PASS area document lifecycle: '+run(read('scripts/targeting/index.js'),read('scripts/compat/dnd5e-area.js'),assert)+' assertions');
