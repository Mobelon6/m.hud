'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '../scripts/token-hud/index.js'), 'utf8');
// Execute actual narrow controller functions against a modeled native HUD.
// Signed commands are interpreted as deltas by the model, not as absolute
// document elevation; actual V14 levels and native form submission need live acceptance.
const extract = name => {
  const start = src.indexOf('  function '+name+'(');
  assert.ok(start >= 0, name);
  const end = src.indexOf('\n  function ', start+1);
  return src.slice(start,end);
};
function run(source) {
  class Field {
    constructor(value) { this._value=value; this.events=[]; this.disabled=false; this.readOnly=false; this.numeric=false; }
    get value() { return this._value; }
    set value(v) { this._value=this.numeric && v.startsWith('+')?'':v; }
    dispatchEvent(e) { this.events.push(e.type); if(e.type==='change') this.onChange?.(this.value); }
  }
  class NativeEvent { constructor(type, options) {this.type=type; this.bubbles=options.bubbles;} }
  const ui={};
  const f = new Function('HTMLInputElement','HTMLTextAreaElement','Event','coreTokenHudElevationUiState','syncCoreTokenHudElevationControl', source+'\nreturn {stepCoreTokenHudElevationValue, readCoreTokenHudElevationValue};')(Field,Field,NativeEvent,()=>ui,()=>{});
  let checks=0;
  function eq(actual,expected){assert.deepEqual(actual,expected); checks++;}
  function fixture(display, bottom=0) {
    const input=new Field(String(display));
    const data={nativeInput:input,amountInput:{value:'20'}};
    const item={isConnected:true,_dioTokenHudElevationData:data};
    const state={root:{contains:n=>n===item},app:{object:{document:{elevation:bottom+display}}}};
    input.onChange=command=>{ const doc=state.app.object.document; doc.elevation += Number(command); };
    return {input,data,item,state,step:direction=>f.stepCoreTokenHudElevationValue(state,item,direction),read:()=>f.readCoreTokenHudElevationValue(state,item)};
  }
  let x=fixture(20); x.step(-1); eq(x.input.events,['change']); eq(x.input.value,'-20'); eq(x.state.app.object.document.elevation,0); eq(x.read(),20);
  x=fixture(0); x.step(-1); eq(x.state.app.object.document.elevation,-20); eq(x.input.value,'-20'); 
  x=fixture(-20); x.step(1); eq(x.state.app.object.document.elevation,0); eq(x.input.value,'+20'); eq(x.read(),-20);
  x=fixture(20,100); x.step(-1); eq(x.state.app.object.document.elevation,100); eq(x.read(),20);
  x.input.value='0'; eq(x.read(),0);
  x=fixture(2); x.data.amountInput.value='0.5'; x.step(-1); eq(x.input.value,'-0.5'); eq(x.state.app.object.document.elevation,1.5);
  for(const amount of ['','0','NaN','Infinity']){x=fixture(20); x.data.amountInput.value=amount; x.step(-1); eq(x.input.events,[]);}
  for(const key of ['disabled','readOnly']){x=fixture(20); x.input[key]=true; x.step(-1); eq(x.input.events,[]); eq(x.input.value,'20');}
  x=fixture(20); x.input.numeric=true; x.step(1); eq(x.input.events,[]); eq(x.input.value,'20');
  x=fixture(20); x.item.isConnected=false; x.step(-1); eq(x.input.events,[]);
  x=fixture(20); x.step(0); eq(x.input.events,[]);
  return checks;
}
const names=['readCoreTokenHudElevationValue','dispatchCoreTokenHudElevationInput','stepCoreTokenHudElevationValue'];
console.log('PASS token HUD elevation model: '+run(names.map(extract).join('\n'))+' assertions');
