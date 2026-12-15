'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../scripts/token-hud/index.js'),'utf8');
function run(source){
  const scene={},frames=[],live=new Map();
  const canvas={ready:true,scene,dimensions:{uiScale:1},tokens:{placeables:[],get:id=>live.get(id)}};
  let destroyed=0,draws=0,warnings=0,n=0;
  class Graphics{
    constructor(){this.visible=true;this.position={x:0,y:0,set(x,y){this.x=x;this.y=y;}};}
    destroy(){destroyed++;this.destroyed=true;}
    getLocalBounds(){return {height:8};}
  }
  const f=new Function('canvas','globalThis','requestAnimationFrame','console','MODULE_ID','const tokenResourceCustomBars=new WeakMap(),tokenResourceLayoutQueued=new WeakSet();\n'+source+'\nreturn {layoutTrackedTokenResourceBars,scheduleTokenResourceBarLayout,redrawTokenResourceBarsForActor};')(canvas,{PIXI:{Graphics}},cb=>frames.push(cb),{warn(){warnings++;}},'test');
  const eq=(x,y)=>{assert.deepEqual(x,y);n++;};
  function fixture(actor,{visible=[true,true],attrs=['attributes.hp','resources.secondary'],third=true,fail=false}={}){
    const bars={children:[],visible:true,addChild(b){this.children.push(b);b.parent=this;},removeChild(b){this.children.splice(this.children.indexOf(b),1);b.parent=null;}};
    for(let i=0;i<2;i++){const b=new Graphics();b.visible=visible[i];b.position.y=i*20;bars.addChild(b);}
    const doc={id:'token-'+live.size,parent:scene,bar1:{attribute:attrs[0]},bar2:{attribute:attrs[1]},getBarAttribute(name,{alternative}={}){if(alternative)return third?{value:1,max:3,attribute:alternative}:null;const a=this[name].attribute;return a?{value:1,max:3,attribute:a}:null;}};
    const token={actor,bars,document:doc,drawBars(){draws++;},_drawBar(_i,b){if(fail)throw Error('draw failed');b.position.set(0,20);}};
    live.set(doc.id,token);return token;
  }
  let t=fixture({uuid:'Actor.a'});
  f.layoutTrackedTokenResourceBars(t);eq(t.bars.children.length,3);eq(t.bars.children.map(b=>b.position.y),[0,9,18]);
  f.layoutTrackedTokenResourceBars(t);eq(t.bars.children.length,3);eq(destroyed,1);
  t.bars.children[1].visible=false;f.layoutTrackedTokenResourceBars(t);eq(t.bars.children[1].visible,false);eq(t.bars.children[2].position.y,9);
  t=fixture({}, {visible:[false,false]});f.layoutTrackedTokenResourceBars(t);eq(t.bars.children.length,2);eq(t.bars.children.every(b=>!b.visible),true);
  t=fixture({}, {visible:[true,false],attrs:['attributes.hp','resources.tertiary']});f.layoutTrackedTokenResourceBars(t);eq(t.bars.children.length,2);eq(t.bars.children[1].visible,false);
  t=fixture({}, {fail:true});let threw=false;try{f.layoutTrackedTokenResourceBars(t);}catch{threw=true;}eq(threw,true);eq(t.bars.children.length,2);eq(destroyed,3);
  f.scheduleTokenResourceBarLayout(t);f.scheduleTokenResourceBarLayout(t);eq(frames.length,1);frames.shift()();eq(warnings,1);eq(t.bars.children.length,2);
  const a={id:'a',uuid:'Actor.a'}, synthetic={id:'a',uuid:'Scene.s.Token.t.Actor.a'}, other={id:'a'}, empty={};
  canvas.tokens.placeables=[fixture(a),fixture({...a}),fixture(synthetic),fixture(other),fixture(empty)];
  f.redrawTokenResourceBarsForActor(a);eq(draws,2);eq(frames.length,2);
  f.redrawTokenResourceBarsForActor(synthetic);eq(draws,3);eq(frames.length,3);
  f.redrawTokenResourceBarsForActor({});eq(draws,3);
  f.redrawTokenResourceBarsForActor(empty);eq(draws,4);
  frames.splice(0).forEach(cb=>cb());
  t=fixture(a);f.scheduleTokenResourceBarLayout(t);t.document.parent={};frames.shift()();eq(t.bars.children.length,2);
  t.document.parent=scene;f.scheduleTokenResourceBarLayout(t);canvas.ready=false;frames.shift()();eq(t.bars.children.length,2);
  canvas.ready=true;
  t=fixture(a);f.scheduleTokenResourceBarLayout(t);
  const replacement=fixture(a);replacement.document.id=t.document.id;live.set(t.document.id,replacement);
  frames.shift()();eq(t.bars.children.length,2);eq(replacement.bars.children.length,2);
  f.scheduleTokenResourceBarLayout(replacement);frames.shift()();eq(replacement.bars.children.length,3);
  t=fixture(a);f.scheduleTokenResourceBarLayout(t);live.delete(t.document.id);frames.shift()();eq(t.bars.children.length,2);
  return n;
}
const names=['normalizedTokenBarAttribute','tokenResourceSlotFromAttribute','tokenConfiguredBarAttribute','tokenConfiguredBarData','tokenResourceBarData','removeCustomTokenResourceBars','tokenNativeBarEntries','tokenResourceBarHeight','drawCustomTokenResourceBar','layoutTrackedTokenResourceBars','tokenHudCanonicalToken','scheduleTokenResourceBarLayout','redrawTokenResourceBarsForActor'];
const source=names.map(name=>{const start=src.indexOf('  function '+name+'(');assert.ok(start>=0,name);const tail=src.indexOf('\n  }',start);return src.slice(start,tail+4);}).join('\n');
console.log('PASS token resource bars model: '+run(source)+' assertions');
