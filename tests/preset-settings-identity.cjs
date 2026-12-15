'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
async function run(main, info, assert) {
  const hStart=main.indexOf("let presetWriteTail"),hEnd=main.indexOf("let LayoutPresetsConfigClass",hStart);
  const cStart=main.indexOf("    async saveCurrentPreset("),cEnd=main.indexOf("    async _renderHTML(",cStart);
  const iStart=info.indexOf("      static async handleSubmit("),iEnd=info.indexOf("      async _renderHTML()",iStart);
  assert.ok(hStart>=0&&hEnd>hStart&&cStart>=0&&cEnd>cStart&&iStart>=0&&iEnd>iStart);
  const clone=v=>JSON.parse(JSON.stringify(v));
  let stored={preset1:{a:1,b:2,legacy:99,altTokenHudPrimaryResourceColor:"#111111"},preset2:{a:9,b:8}};
  const defaults={a:0,b:0,altTokenHudPrimaryResourceColor:"#000000",altTokenHudPrimaryResourceIcon:""};
  const writes=[], world=new Map(); let resolveWrite, wait=false;
  const game={user:{isGM:true},settings:{async set(_id,key,value){
    if(wait){wait=false;await new Promise(r=>resolveWrite=r);}
    if(key==="layoutPresets")stored=clone(value);else world.set(key,value);
    writes.push(key);
  }}};
  const globals={game,clone,WORLD_LAYOUT_DEFAULTS:defaults,
    moduleSetting:(key,fallback)=>key==="layoutPresets"?stored:world.get(key)??fallback,
    normalizeLayoutSettings:s=>({...defaults,...s}),
    scheduleRender:()=>{},collectPresetForm:(form,base)=>({...base,...form.values}),
    clearTimeout:()=>{},setTimeout:()=>1};
  const runtime=new Function(...Object.keys(globals),'const MODULE_ID="test";'+main.slice(hStart,hEnd)+';return {updatePresetFields,presetFormStates,Config:class {'+main.slice(cStart,cEnd)+'}};')(...Object.values(globals));
  const {updatePresetFields,presetFormStates,Config}=runtime;
  const form1={values:{a:3}},form2={values:{a:12}};
  presetFormStates.set(form1,{id:"preset1",baseline:{...defaults,a:1,b:2,altTokenHudPrimaryResourceColor:"#111111"}});
  presetFormStates.set(form2,{id:"preset2",baseline:{...defaults,a:9,b:8}});
  const cfg=new Config(); cfg._saving=Promise.resolve();
  wait=true;const p=cfg.saveCurrentPreset(form1);
  while(!resolveWrite)await Promise.resolve();
  const q=updatePresetFields("preset1",{b:7});
  resolveWrite();await Promise.all([p,q]);
  assert.equal(stored.preset1.a,3);assert.equal(stored.preset1.b,7);assert.equal(stored.preset1.legacy,99);assert.equal(stored.preset2.a,9);
  form1.values.a=4;await Promise.all([cfg.saveCurrentPreset(form1),cfg.saveCurrentPreset(form2)]);
  assert.equal(stored.preset1.a,4);assert.equal(stored.preset1.b,7);assert.equal(stored.preset2.a,12);
  const before=writes.length;await cfg.saveCurrentPreset(form1);assert.equal(writes.length,before);
  const infoSettingsForms=new WeakMap(),fields=new Map();
  const scope={querySelector:s=>fields.get(s)};
  infoSettingsForms.set(scope,{id:"preset1",world:{customAltTokenHud:false,altTokenHudPrimaryResourceName:"",infoCardPermissionName:"native"},visual:{...defaults,altTokenHudPrimaryResourceColor:"#111111"}});
  const deps={game,moduleSetting:globals.moduleSetting,updatePresetFields,infoSettingsForms,
    INFO_CARD_PERMISSION_FIELDS:["Name"],INFO_CARD_PERMISSION_MODES:["native","gm"],
    ALT_TOKEN_HUD_RESOURCE_ICON_CHOICES:[{value:""},{value:"fa-heart"}],
    normalizeHexColor:v=>v.toLowerCase(),syncCustomAltTokenHudSetting:()=>{},scheduleCustomAltTokenHudRefresh:()=>{},scheduleCustomAltTokenHudPosition:()=>{},ui:{notifications:{info(){}}},localize:k=>k};
  const Info=new Function(...Object.keys(deps),'const MODULE_ID="test";return class {'+info.slice(iStart,iEnd)+'};')(...Object.values(deps));
  fields.set('[name="altTokenHudPrimaryResourceColor"]',{value:"#ABCDEF"});fields.set('[name="altTokenHudPrimaryResourceIcon"]:checked',{value:"fa-heart"});
  fields.set('[name="infoCardPermissionName"]',{value:"native"});world.set("infoCardPermissionName","gm");
  await Info.handleSubmit(null,scope,null);
  assert.equal(stored.preset1.altTokenHudPrimaryResourceColor,"#abcdef");assert.equal(stored.preset1.altTokenHudPrimaryResourceIcon,"fa-heart");
  assert.equal(stored.preset2.altTokenHudPrimaryResourceColor,undefined);assert.equal(world.get("infoCardPermissionName"),"gm");
  const count=writes.length;await Info.handleSubmit(null,scope,null);assert.equal(writes.length,count);
  game.user.isGM=false;form2.values.a=99;await cfg.saveCurrentPreset(form2);await Info.handleSubmit(null,scope,null);assert.equal(writes.length,count);assert.equal(stored.preset2.a,12);
}

const root=path.resolve(__dirname,'..');
run(fs.readFileSync(path.join(root,'scripts/main.js'),'utf8'),fs.readFileSync(path.join(root,'scripts/info-cards/index.js'),'utf8'),assert).then(()=>console.log('PASS: preset settings identity')).catch(e=>{console.error(e);process.exitCode=1;});
