'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
function run(source, assert) {
  function extract(name) {
    const start=source.indexOf('function '+name+'(');
    const end=source.indexOf('\n}',start);
    assert.ok(start>=0&&end>start,name);
    return source.slice(start,end+2);
  }
  const names=['closePlayerActorPicker','stopPlayersActorButtonsFollow','queuePlayersActorButtonsGeometry',
    'followPlayersActorButtonsDuringNativeTransition','syncPlayersActorButtonsGeometry'];
  let id=0,now=0,reads=0,positions=0,removed=0;
  const frames=new Map();
  class HTMLElement {
    constructor(){this.isConnected=true;this.classList={remove(){}};}
    getBoundingClientRect(){reads++;return {top:10,bottom:100,height:20,width:30};}
    removeAttribute(){}
    contains(element){return element===anchor&&this.isConnected;}
  }
  const root=new HTMLElement(), anchor=new HTMLElement();
  const state={root,geometryRaf:0,followRaf:0,followUntil:0};
  const picker={element:null,anchor:null,selectedActorIds:new Set(),shiftSelecting:false};
  const deps={HTMLElement,playersActorButtonsState:state,playerActorPickerState:picker,
    performance:{now:()=>now},requestAnimationFrame:fn=>{frames.set(++id,fn);return id;},
    cancelAnimationFrame:i=>frames.delete(i),getComputedStyle:()=>({display:'block',visibility:'visible',opacity:'1'}),
    positionPlayerActorTiles:()=>positions++};
  const api=new Function(...Object.keys(deps),names.map(extract).join('\n')+'\nreturn {'+names.join(',')+'};')(...Object.values(deps));
  const open=()=>{picker.anchor=anchor;picker.element={isConnected:true,remove(){removed++;this.isConnected=false;}};};
  const tick=(ms=16)=>{now+=ms;const batch=[...frames.values()];frames.clear();batch.forEach(fn=>fn());};
  for(let i=0;i<100;i++){api.queuePlayersActorButtonsGeometry();api.followPlayersActorButtonsDuringNativeTransition();}
  assert.equal(frames.size,0,'closed picker schedules zero frames');assert.equal(reads,0);
  open();
  for(let i=0;i<100;i++)api.queuePlayersActorButtonsGeometry();
  assert.equal(frames.size,1,'observer burst coalesced');
  api.followPlayersActorButtonsDuringNativeTransition();
  assert.equal(frames.size,1,'transition subsumes pending observer work');
  tick();assert.equal(positions,1);assert.equal(frames.size,1);
  api.queuePlayersActorButtonsGeometry();assert.equal(frames.size,1);
  api.closePlayerActorPicker();assert.equal(frames.size,0);assert.equal(state.followUntil,0);assert.equal(removed,1);
  open();api.followPlayersActorButtonsDuringNativeTransition(20);tick(10);tick(10);
  assert.equal(positions,3);assert.equal(frames.size,0);assert.equal(state.followUntil,0);
  api.queuePlayersActorButtonsGeometry();anchor.isConnected=false;tick();
  assert.equal(picker.element,null,'detached anchor closes stale picker');assert.equal(frames.size,0);
  anchor.isConnected=true;open();picker.element.isConnected=false;api.syncPlayersActorButtonsGeometry();
  assert.equal(picker.element,null,'detached overlay releases state');
  assert.equal(removed,3);
  assert.equal(reads,6,'only open and connected frames measure geometry');
}

run(fs.readFileSync(path.join(__dirname,'../scripts/main.js'),'utf8'),assert);
console.log('PASS: actor picker geometry lifecycle');
