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
const result=run(fs.readFileSync(path.join(__dirname,'../scripts/info-cards/layout.js'),'utf8'),assert);
console.log('PASS Info Card composition: '+result.checks+' assertions; '+JSON.stringify(result.rows));
