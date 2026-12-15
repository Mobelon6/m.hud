'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
async function run(source, assert) {
  const begin = source.indexOf("function queueInstantAreaDocuments(");
  const end = source.indexOf("function regionMaintenanceFlagData(", begin);
  assert.ok(begin >= 0 && end > begin);
  const docs = new Map(), cards = new Map(), deleted = [];
  let enabled = true;
  const game = { user: {}, messages: cards };
  const make = new Function("game", "fromUuidSync", "moduleSetting", "activityAreaLifecycleKey", `
    const MODULE_ID = "test", INSTANT_REGION_CLEANUP_SETTING = "instant";
    const pendingInstantAreaDocuments = new Map();
    let instantDamageRollOwners = new WeakMap(), instantAreaOwners = new WeakMap();
    const globalThis = { fromUuidSync };
    ${source.slice(begin, end)}
    return { queueInstantAreaDocuments, captureInstantDamageRolls, cleanupInstantDamageRolls,
      cleanupInstantWorkflow, clearInstantAreaRecords, pendingInstantAreaDocuments };
  `);
  const api = make(game, uuid => docs.get(uuid), () => enabled, activity => activity?.uuid ?? "");
  const activity = { uuid: "Actor.A.Item.I.Activity.X" }, other = { uuid: "Actor.B.Item.I.Activity.X" };
  const card = id => { const c = {id}; cards.set(id,c); return c; };
  const area = (uuid, allowed = true) => {
    const d = { uuid, documentName: "Region", canUserModify: () => allowed,
      async delete() { deleted.push(uuid); docs.delete(uuid); } };
    docs.set(uuid, d); return d;
  };
  const queue = (c, d, workflow) => api.queueInstantAreaDocuments(activity, {workflow}, {message:c}, [d]);
  const capture = (c, data, subject = activity) => {
    const rolls = [{}]; api.captureInstantDamageRolls(rolls, {subject}, {data: data ?? {system:{origin:c.id}}}); return rolls;
  };
  const c1=card("first"), c2=card("second"), d1=area("r1"), d2=area("r2");
  assert.equal(queue(c1,d1),true); assert.equal(queue(c2,d2),true);
  assert.equal(queue(c1,d1),false);
  assert.equal(await api.cleanupInstantDamageRolls([{}],activity),false);
  const r1=capture(c1,{"flags.dnd5e.originatingMessage":c1.id});
  const r2=capture(c2);
  assert.equal(await api.cleanupInstantDamageRolls(r1,other),false);
  assert.equal(await api.cleanupInstantDamageRolls(r1,activity),true);
  assert.deepEqual(deleted,["r1"]);
  assert.equal(await api.cleanupInstantDamageRolls(r1,activity),false);
  assert.equal(await api.cleanupInstantDamageRolls(r2,activity),true);
  assert.deepEqual(deleted,["r1","r2"]);
  const c3=card("third"), d3=area("r3"); queue(c3,d3);
  assert.equal(await api.cleanupInstantDamageRolls(capture(c3,{system:{origin:c3.id},flags:{dnd5e:{originatingMessage:c2.id}}}),activity),false);
  const rr=[{}]; api.captureInstantDamageRolls(rr,{subject:activity,event:{target:{closest:()=>({dataset:{messageId:c3.id}})}}},{});
  assert.equal(await api.cleanupInstantDamageRolls([...rr,{}],activity),false);
  assert.equal(await api.cleanupInstantDamageRolls(rr,activity),true);
  const c4=card("fourth"), d4=area("r4"), w={activity,damageRolls:[{}]};
  queue(c4,d4,w);
  assert.equal(await api.cleanupInstantDamageRolls(capture(c4),activity),false);
  assert.equal(await api.cleanupInstantWorkflow({...w}),false);
  w.aborted=true; assert.equal(await api.cleanupInstantWorkflow(w),false); w.aborted=false;
  w.damageRolls=[]; assert.equal(await api.cleanupInstantWorkflow(w),false); w.damageRolls=[{}];
  assert.equal(await api.cleanupInstantWorkflow(w),true);
  assert.equal(await api.cleanupInstantWorkflow(w),false);
  const c5=card("fifth"), d5=area("r5"); queue(c5,d5);
  const r5=capture(c5); area("r5"); assert.equal(await api.cleanupInstantDamageRolls(r5,activity),false);
  const c6=card("sixth"), d6=area("r6",false); queue(c6,d6);
  assert.equal(await api.cleanupInstantDamageRolls(capture(c6),activity),false);
  const c7=card("seventh"), d7=area("r7"); queue(c7,d7);
  const r7=capture(c7); card("seventh"); assert.equal(await api.cleanupInstantDamageRolls(r7,activity),false);
  const c8=card("eighth"), d8=area("r8"); queue(c8,d8);
  const r8=capture(c8); enabled=false; api.clearInstantAreaRecords(); enabled=true;
  assert.equal(await api.cleanupInstantDamageRolls(r8,activity),false);
  const c9=card("ninth"), c10=card("tenth"), d9=area("r9"); queue(c9,d9); queue(c10,d9);
  assert.equal(await api.cleanupInstantDamageRolls(capture(c9),activity),false);
  assert.equal(await api.cleanupInstantDamageRolls(capture(c10),activity),true);
  assert.equal(queue(null,area("unbound")),false);
  assert.equal(docs.has("r5"),true); assert.equal(docs.has("r6"),true); assert.equal(docs.has("r8"),true);
  const cc=card("concurrent"), dd=area("concurrent"); queue(cc,dd);
  const cr=capture(cc); const result=await Promise.all([api.cleanupInstantDamageRolls(cr,activity),api.cleanupInstantDamageRolls(cr,activity)]);
  assert.deepEqual(result,[true,false]);
}

run(fs.readFileSync(path.join(__dirname, '../scripts/main.js'), 'utf8'), assert).then(() => console.log('PASS: instant-area identity')).catch(error => { console.error(error); process.exitCode = 1; });
