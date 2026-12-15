'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
function run(source, assert) {
  const api=new Function(source.replace(/^export /gm,"")+'\nreturn {layoutInfoCards,layoutLocalFallback,layoutReadableFallback,compositionScore,overlap,segmentCrosses,segmentHits};')();
  const viewport={left:0,top:0,right:900,bottom:550};
  const item=(id,x,y,w=136,h=55,t=45)=>({id:String(id),center:{x,y},width:w,height:h,tokenRect:{left:x-t/2,right:x+t/2,top:y-t/2,bottom:y+t/2}});
  const scenes={sparse:[[140,120],[450,120],[760,120],[200,410],[700,410]],
    dense:Array.from({length:12},(_,i)=>[350+i%4*48,210+Math.floor(i/4)*48]),
    edge:Array.from({length:12},(_,i)=>[35+i%3*48,70+Math.floor(i/3)*85]),
    mixed:[[80,70],[100,130],[200,160],[410,240],[460,290],[510,240],[780,420],[960,130],[960,180],[-40,200]],
    corridor:Array.from({length:12},(_,i)=>[90+i*64,275]),
    crowded:Array.from({length:24},(_,i)=>[300+i%6*55,185+Math.floor(i/6)*55])};
  let checks=0;const eq=(a,b)=>{assert.equal(a,b);checks++;};const ok=a=>eq(Boolean(a),true);
  const rows=[];
  for(const [name,coords]of Object.entries(scenes)){
    const entries=coords.map(([x,y],i)=>item(i,x,y)),obstacles=entries.map(e=>({id:e.id,rect:e.tokenRect}));
    const options={viewport,multiple:true,obstacles};
    const ordinary=api.layoutLocalFallback(entries,options),readable=api.layoutReadableFallback(entries,options),hybrid=api.layoutInfoCards(entries,options);
    const a=api.compositionScore(ordinary,obstacles), b=api.compositionScore(readable,obstacles), h=api.compositionScore(hybrid,obstacles);
    rows.push({name,local:a,readable:b,hybrid:h});
    eq(hybrid.length,entries.length);ok(b[0]<=a[0]+.001);ok(b[1]<=a[1]+.001);
    for(const p of hybrid)ok(p.rect.left>=0&&p.rect.top>=0&&p.rect.right<=900&&p.rect.bottom<=550);
    eq(h[0],0);eq(h[1],0);
    if(name==='edge'||name==='crowded')ok(b[2]<a[2]);
    if(name==='dense'||name==='corridor')eq(h[2]+h[3],0);
    const stable=api.layoutInfoCards([...entries].reverse(),{...options,obstacles:[...obstacles].reverse()});
    const key=ps=>JSON.stringify(ps.map(p=>[p.item.id,p.rect]).sort((a,b)=>a[0].localeCompare(b[0])));
    eq(key(stable),key(hybrid));
    if(name==='mixed'){
      const onscreen=entries.filter(e=>e.center.x>=0&&e.center.x<=900);
      const only=api.layoutInfoCards(onscreen,{...options,obstacles:obstacles.filter(o=>onscreen.some(e=>e.id===o.id))});
      eq(key(hybrid.filter(p=>!p.offscreen)),key(only));
    }
  }
  return {checks,rows};
}
function runPan(source, assert) {
  const api=new Function(source.replace(/^export /gm,"")+'\nreturn {layoutInfoCards,compositionScore,snapshotInfoCardLayout,reuseInfoCardLayout};')();
  const viewport={left:0,top:0,right:900,bottom:550};
  const base=Array.from({length:24},(_,i)=>{const x=300+i%6*55,y=185+Math.floor(i/6)*55;
    return {id:String(i),center:{x,y},width:136,height:55,tokenRect:{left:x-22.5,right:x+22.5,top:y-22.5,bottom:y+22.5}};});
  const moved=(dx,dy)=>base.map(e=>({...e,center:{x:e.center.x+dx,y:e.center.y+dy},tokenRect:{left:e.tokenRect.left+dx,right:e.tokenRect.right+dx,top:e.tokenRect.top+dy,bottom:e.tokenRect.bottom+dy}}));
  const options=entries=>({viewport,multiple:true,obstacles:entries.map(e=>({id:e.id,rect:e.tokenRect})),routes:{}});
  let checks=0;const eq=(a,b)=>{assert.equal(a,b);checks++;};const ok=a=>eq(Boolean(a),true);
  const initial=api.layoutInfoCards(base,options(base));
  let prev=initial,snapshot=api.snapshotInfoCardLayout(prev,options(base));
  const geometry=JSON.stringify(api.compositionScore(prev,options(base).obstacles));
  for(let i=1;i<=4;i++){
    const entries=moved(i*2,i), opts=options(entries), next=api.reuseInfoCardLayout(snapshot,entries,opts);
    ok(next);eq(next.length,24);eq(JSON.stringify(api.compositionScore(next,opts.obstacles)),geometry);
    for(const p of next){const old=prev.find(o=>o.item.id===p.item.id);
      eq(p.rect.left-old.rect.left,2);eq(p.rect.top-old.rect.top,1);eq(p.item,entries.find(e=>e.id===p.item.id));}
    prev=next;snapshot=api.snapshotInfoCardLayout(next,opts);
  }
  const entries=moved(8,4),opts=options(entries);
  ok(api.reuseInfoCardLayout(snapshot,entries,opts));
  eq(api.reuseInfoCardLayout(snapshot,entries,{...opts,multiple:false}),null);
  eq(api.reuseInfoCardLayout(snapshot,entries,{...opts,viewport:{...viewport,right:899}}),null);
  eq(api.reuseInfoCardLayout(snapshot,entries,{...opts,routes:{rects:[{left:10,top:10,right:20,bottom:20}]}}),null);
  eq(api.reuseInfoCardLayout(snapshot,entries.slice(1),{...opts,obstacles:opts.obstacles.slice(1)}),null);
  eq(api.reuseInfoCardLayout(snapshot,entries.map((e,i)=>i===0?{...e,width:e.width+1}:e),opts),null);
  eq(api.reuseInfoCardLayout(snapshot,entries.map((e,i)=>i===0?{...e,body:{x:1}}:e),opts),null);
  eq(api.reuseInfoCardLayout(snapshot,entries,{...opts,obstacles:opts.obstacles.map((o,i)=>i===0?{...o,rect:{...o.rect,left:o.rect.left+1}}:o)}),null);
  const far=moved(100,0);eq(api.reuseInfoCardLayout(snapshot,far,options(far)),null);
  const edge=moved(-290,0);eq(api.reuseInfoCardLayout(snapshot,edge,options(edge)),null);
  eq(api.snapshotInfoCardLayout(initial,{...options(base),routes:{segments:[{}]}}),null);
  eq(api.snapshotInfoCardLayout(initial,{...options(base),multiple:false}),null);
  const foreign=entries.map(e=>({...e,entry:{actor:{secret:'private'}}}));
  const current=api.reuseInfoCardLayout(snapshot,foreign,opts);
  ok(current);ok(!JSON.stringify(api.snapshotInfoCardLayout(current,opts)).includes('private'));
  return {checks,initial,stable:prev,base,viewport};
}
function runDense(source, assert) {
  const {layoutInfoCards,compositionScore,denseGridPlan}=new Function(source.replace(/^export /gm,"")+'\nreturn {layoutInfoCards,compositionScore,denseGridPlan};')();
  const viewport={left:0,top:0,right:900,bottom:550};
  const items=Array.from({length:24},(_,i)=>{const x=300+i%6*55,y=185+Math.floor(i/6)*55;return{id:String(i),center:{x,y},width:136,height:55,tokenRect:{left:x-22.5,right:x+22.5,top:y-22.5,bottom:y+22.5}};});
  const obstacles=items.map(e=>({id:e.id,rect:e.tokenRect})),nodes=items.map(e=>({id:e.id,rect:e.tokenRect,item:e}));
  const options={viewport,multiple:true,obstacles};
  let checks=0;const eq=(a,b)=>{assert.equal(a,b);checks++;};
  const result=layoutInfoCards(items,options),score=compositionScore(result,obstacles);
  eq(result.length,24);eq(JSON.stringify(score),JSON.stringify([0,0,6,2]));
  eq(new Set(result.map(p=>p.item.id)).size,24);
  for(const p of result)eq(p.rect.left>=0&&p.rect.right<=900&&p.rect.top>=0&&p.rect.bottom<=550,true);
  eq(denseGridPlan(nodes,viewport,obstacles,{segments:[{}]}),null);
  eq(denseGridPlan(nodes,viewport,obstacles,{rects:[{}]}),null);
  eq(denseGridPlan(nodes.slice(0,12),viewport,obstacles,{}),null);
  eq(denseGridPlan(nodes,{...viewport,right:600,bottom:400},obstacles,{}),null);
  const blocking={id:'extra',rect:{left:0,top:0,right:900,bottom:150}};
  eq(denseGridPlan(nodes,viewport,[...obstacles,blocking],{}),null);
  const reversed=layoutInfoCards([...items].reverse(),{...options,obstacles:[...obstacles].reverse()});
  eq(JSON.stringify(reversed.map(p=>[p.item.id,p.rect])),JSON.stringify(result.map(p=>[p.item.id,p.rect])));
  return checks;
}
const source=fs.readFileSync(path.join(__dirname,'../scripts/info-cards/layout.js'),'utf8');
const result=run(source,assert), pan=runPan(source,assert);
console.log('PASS Info Card composition: '+result.checks+' assertions; '+JSON.stringify(result.rows));
console.log('PASS Info Card pan stability: '+pan.checks+' assertions');

console.log('PASS Info Card dense grid: '+runDense(source,assert)+' assertions');
