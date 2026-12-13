'use strict';
const assert = require('node:assert/strict');
function exercise(createLocalReportTools) {
  let checks=0;
  const eq=(a,b)=>{if(!Object.is(a,b))throw Error(JSON.stringify(a)+" != "+JSON.stringify(b));checks++};
  const tools=createLocalReportTools();
  const review=tools.createReview();
  const row=(id,count,lastObservedAt="2026-12-13T00:00:00.000Z")=>({recordId:id,count,lastObservedAt,error:{message:"<script>test</script>"}});
  const snap={schemaVersion:1,sessionId:"session",clientId:"client",identity:{userId:"gm"},environment:{partial:true,packages:[]},
    errors:[row("a",2),row("b",1,"2026-12-13T01:00:00.000Z")],events:[],performance:[],stats:{evictedOccurrences:1}};
  eq(review.rows(snap)[0].record.recordId,"b");
  eq(review.acknowledge(snap,"b",1),true);
  eq(review.rows(snap)[0].record.recordId,"a");
  eq(review.rows(snap)[1].unread,false);
  eq(review.acknowledge(snap,"a",3),false);
  eq(review.acknowledge(snap,"unknown",1),false);
  eq(review.acknowledge(snap,"a",1),true);
  eq(review.rows(snap)[0].unread,true);
  eq(review.acknowledge(snap,"a",2),true);
  eq(review.rows(snap).every(r=>!r.unread),true);
  snap.errors[0].count++;
  eq(review.rows(snap)[0].unread,true);
  eq(snap.errors.length,2);
  eq(review.rows({...snap,errors:[]}).length,0);
  eq(review.rows(snap).every(r=>r.unread),true);
  const files=tools.reportFiles(snap,"2026-12-13T02:00:00.000Z");
  const manifest=JSON.parse(files["manifest.json"]);
  eq(manifest.coverage,"local-client-only");eq(manifest.otherClientsIncluded,false);eq(manifest.serverReportsIncluded,false);
  eq(manifest.completeHistory,false);eq(manifest.stats.evictedOccurrences,1);
  eq(JSON.parse(files["errors.json"])[0].count,3);
  eq(Object.keys(files).length,5);
  // ASCII only for this check; Node suite below separately uses TextEncoder.
  const encoder=s=>Uint8Array.from(s,c=>c.charCodeAt(0));
  const result=tools.zip({"test.json":"123456789"},encoder);
  const v=new DataView(result.buffer);
  eq(v.getUint32(0,true),0x04034b50);
  eq(v.getUint32(14,true),0xcbf43926);
  eq(v.getUint32(18,true),9);
  const e=result.length-22;
  eq(v.getUint32(e,true),0x06054b50);eq(v.getUint16(e+10,true),1);
  const c=v.getUint32(e+16,true);
  eq(v.getUint32(c,true),0x02014b50);eq(v.getUint32(c+16,true),0xcbf43926);eq(v.getUint32(c+42,true),0);
  let failed=false;try{tools.zip({"../bad.json":"x"},encoder)}catch{failed=true}eq(failed,true);
  failed=false;try{tools.reportFiles(null)}catch{failed=true}eq(failed,true);
  return checks;
}
(async()=>{ const {createLocalReportTools}=await import('../scripts/diagnostics/local-report.js'); const count=exercise(createLocalReportTools); const zip=createLocalReportTools().zip({'text.json':'Кириллица 🎲'},s=>new TextEncoder().encode(s)); const view=new DataView(zip.buffer); const start=30+view.getUint16(26,true); assert.equal(new TextDecoder().decode(zip.slice(start,start+view.getUint32(18,true))),'Кириллица 🎲'); console.log('PASS: diagnostics local report, '+(count+1)+' assertions'); })().catch(error=>{console.error(error);process.exitCode=1;});
