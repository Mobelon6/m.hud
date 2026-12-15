'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
async function run(main, assert) {
  const names=['movementDocumentKey','movementPosition','normalizedMovementTurnState','movementTurnFlagState','movementTurnState','serializeMovementTurnState','queueMovementTurnStateWrite','refreshMovementTurnStateFromFlag'];
  const source=names.map(name=>{const start=main.indexOf('function '+name+'('),end=main.indexOf('\n}',start);assert.ok(start>=0&&end>start,name);return main.slice(start,end+2);}).join('\n');
  const game={user:{id:'local'}},combat={},combatant={},turn={key:'turn',combat,combatant};
  let active, liveTurn=turn, releases=[], writes=[];
  const doc=()=>({uuid:'Scene.s.Token.t',isOwner:true,flag:null,getFlag(){return this.flag;},async setFlag(_m,_k,payload){writes.push(payload.spent);await new Promise(r=>releases.push(r));this.flag=payload;api.refreshMovementTurnStateFromFlag(this,'local');}});
  const env={game,MODULE_ID:'m',MOVEMENT_TURN_STATE_FLAG:'state',movementTurnStates:new Map(),movementTurnStateWrites:new Map(),activeMovementTurn:d=>d===active?liveTurn:null,console:{error(){}}};
  const api=new Function(...Object.keys(env),source+'\nreturn {'+names.join(',')+'};')(...Object.values(env));
  const flush=async()=>{for(let i=0;i<12;i++)await Promise.resolve();};
  const first=doc();active=first;
  const s=api.movementTurnState(first,true);s.spent=5;
  const p1=api.queueMovementTurnStateWrite(first,s);await flush();
  assert.equal(writes.length,1);s.spent=10;
  const p2=api.queueMovementTurnStateWrite(first,s);releases.shift()();await p1;await flush();
  assert.equal(api.movementTurnState(first).spent,10);
  assert.equal(writes[1],10);
  const same=api.movementTurnState(first);same.spent=15;
  const p3=api.queueMovementTurnStateWrite(first,same);releases.shift()();await p2;await flush();
  assert.equal(writes[2],15);releases.shift()();await p3;
  assert.equal(api.movementTurnState(first).spent,15);
  first.flag={turnKey:'turn',spent:20,history:[]};api.refreshMovementTurnStateFromFlag(first,'remote');
  assert.equal(api.movementTurnState(first).spent,20);
  const replacement=doc();active=replacement;
  assert.equal(api.movementTurnState(replacement,true).spent,0);
  assert.ok(api.movementDocumentKey(first)!==api.movementDocumentKey(replacement));
  const rs=api.movementTurnState(replacement);rs.spent=1;
  const p4=api.queueMovementTurnStateWrite(replacement,rs);await flush();
  rs.spent=2;const p5=api.queueMovementTurnStateWrite(replacement,rs);
  liveTurn={...turn,combatant:{}};releases.shift()();await p4;
  assert.equal(await p5,false);assert.equal(writes.length,4);
  replacement.isOwner=false;assert.equal(await api.queueMovementTurnStateWrite(replacement,rs),false);
  assert.equal(writes.length,4);
}

run(fs.readFileSync(path.join(__dirname,'../scripts/main.js'),'utf8'),assert).then(()=>console.log('PASS: movement flag write identity and local echo')).catch(e=>{console.error(e);process.exitCode=1;});
