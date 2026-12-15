'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
async function run(source, assert) {
  const pos = source.indexOf("function getMainHudSettingsConfigClass()");
  const start = source.indexOf("    static async handleSubmit(", pos);
  const end = source.indexOf("    async _renderHTML()", start);
  assert.ok(pos >= 0 && start > pos && end > start);
  const fields = new Map(), values = new Map(), writes = [];
  let closed = 0, renders = 0, demoteOn = null;
  const game = { user: {isGM:false}, settings: { async set(_id,key,value) {
    writes.push([key,value]); values.set(key,value);
    if (key === demoteOn) game.user.isGM = false;
  }}};
  const ui = {notifications:{info(){}}};
  const config = new Function("game","moduleSetting","closePlayerActorPicker","scheduleRender","ui","localize",
    'const MODULE_ID="test"; return class {' + source.slice(start,end) + '};')(
    game,(key,fallback)=>values.has(key)?values.get(key):fallback,()=>closed++,()=>renders++,ui,k=>k);
  const form = {querySelector:selector=>fields.get(selector.slice(7,-2))};
  const checkbox=(key,checked,disabled=false)=>fields.set(key,{checked,disabled});
  const submit=()=>config.handleSubmit(null,form,null);
  values.set("autoGMScene",true); values.set("allowPlayerHpSpEdit",true);
  checkbox("autoPlayer",true); checkbox("autoGMScene",false); checkbox("allowPlayerHpSpEdit",false);
  fields.set("actorPickerRecentCount",{value:"20"}); fields.set("actorPickerBlacklist",{value:""});
  await submit();
  assert.deepEqual(writes,[["autoPlayer",true]]);
  assert.equal(values.get("autoGMScene"),true); assert.equal(values.get("allowPlayerHpSpEdit"),true);
  game.user.isGM=true; writes.length=0; fields.clear();
  checkbox("keepLast",true); checkbox("allowPlayerHpSpEdit",false,true);
  await submit(); assert.deepEqual(writes,[["keepLast",true]]);
  assert.equal(values.get("allowPlayerHpSpEdit"),true);
  writes.length=0; fields.clear();
  checkbox("autoGMCombat",true); checkbox("allowPlayerHpSpEdit",false);
  fields.set("actorPickerRecentCount",{value:"31"}); fields.set("actorPickerBlacklist",{value:" A \nA\n B "});
  await submit(); assert.deepEqual(writes,[["autoGMCombat",true],["actorPickerRecentCount",20],["allowPlayerHpSpEdit",false],["actorPickerBlacklist",["A","B"]]]);
  assert.equal(closed,1);
  writes.length=0; await submit(); assert.deepEqual(writes,[]); assert.equal(closed,1);
  fields.clear(); fields.set("actorPickerRecentCount",{value:""}); fields.set("actorPickerBlacklist",{value:"",disabled:true});
  await submit(); assert.deepEqual(writes,[]);
  fields.clear(); checkbox("allowPlayerResourcePanel",true); checkbox("allowPlayerHpSpEdit",true);
  fields.set("actorPickerBlacklist",{value:"Other"});
  demoteOn="allowPlayerResourcePanel"; await submit();
  assert.deepEqual(writes,[["allowPlayerResourcePanel",true]]);
  assert.equal(values.get("allowPlayerHpSpEdit"),false); assert.deepEqual(values.get("actorPickerBlacklist"),["A","B"]);
  assert.equal(renders,6);
}

run(fs.readFileSync(path.join(__dirname,'../scripts/main.js'),'utf8'),assert).then(()=>console.log('PASS: Main HUD settings submit')).catch(e=>{console.error(e);process.exitCode=1;});
