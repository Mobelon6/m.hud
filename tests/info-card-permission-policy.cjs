'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
function run(source, assert) {
  const clean=source.replace(/^\s*import\s+[^;]+;\s*$/gm,"").replace(/^\s*export\s+(?=(?:async\s+)?function\s|const\s|let\s|var\s|class\s)/gm,"");
  const {infoCardPermissionAllows:allows,INFO_CARD_PERMISSION_FIELDS:fields,INFO_CARD_PERMISSION_MODES:modes}=new Function(clean+'\nreturn {infoCardPermissionAllows,INFO_CARD_PERMISSION_FIELDS,INFO_CARD_PERMISSION_MODES};')();
  let count=0;
  const eq=(a,b)=>{assert.equal(a,b);count++;};
  eq(fields.length,12);eq(modes.length,7);
  for(const visible of [false,true])for(const native of [false,true])for(const isGM of [false,true])for(const level of [0,1,2,3])for(const mode of modes){
    const thresholds={limited:1,observer:2,owner:3};
    const expected=visible&&(mode==='native'?native:mode==='visible'?true:mode==='none'?false:mode==='gm'?isGM:isGM||level>=thresholds[mode]);
    eq(allows(mode,{visible,native,isGM,permission:key=>level>=thresholds[key.toLowerCase()]}),expected);
  }
  eq(allows('invalid',{visible:true,native:false,isGM:false,permission:()=>true}),false);
  return count;
}
console.log('PASS Info Card permission policy: '+run(fs.readFileSync(path.join(__dirname,'../scripts/info-cards/index.js'),'utf8'),assert)+' assertions');
