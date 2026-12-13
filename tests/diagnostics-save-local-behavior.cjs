'use strict';
const assert=require('node:assert/strict');
(async()=>{
  const {saveLocalZip}=await import('../scripts/diagnostics/save-local.js');
  const bytes=new Uint8Array([0x50,0x4b,0,255]);let written,closed=0,aborted=0,opened=0,allowed=true;
  const stream={async write(data){written=data},async close(){closed++},async abort(){aborted++}};
  const host={navigator:{userAgent:'Electron/40'},URL:{createObjectURL(){throw Error('must not call blob in desktop')}},
    async showSaveFilePicker(opts){opened++;assert.equal(opts.suggestedName,'test.zip');return {async createWritable(){return stream}}}};
  assert.equal(await saveLocalZip(host,bytes,'test.zip',()=>allowed),'saved');
  assert.equal(written,bytes);assert.equal(closed,1);
  host.showSaveFilePicker=async()=>{throw Object.assign(Error('cancel'),{name:'AbortError'})};
  assert.equal(await saveLocalZip(host,bytes,'test.zip',()=>true),'cancelled');
  host.showSaveFilePicker=async()=>{throw Error('unsupported')};
  await assert.rejects(saveLocalZip(host,bytes,'test.zip',()=>true),/unsupported/);
  host.showSaveFilePicker=async()=>{allowed=false;return {async createWritable(){throw Error('must not write')}}};
  assert.equal(await saveLocalZip(host,bytes,'test.zip',()=>allowed),'denied');
  allowed=true;
  host.showSaveFilePicker=async()=>({async createWritable(){return {...stream,async write(){throw Error('write failed')}}}});
  await assert.rejects(saveLocalZip(host,bytes,'test.zip',()=>true),/write failed/);
  assert.equal(aborted,1);
  delete host.showSaveFilePicker;
  assert.equal(await saveLocalZip(host,bytes,'test.zip',()=>true),'unavailable');
  assert.equal(await saveLocalZip(host,bytes,'test.zip',()=>false),'denied');
  assert.equal(opened,1);
  console.log('PASS: diagnostics export native picker, cancellation, failure, GM revocation and desktop blob avoidance');
})().catch(error=>{console.error(error);process.exitCode=1;});
