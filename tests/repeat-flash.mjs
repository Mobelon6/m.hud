import assert from "node:assert/strict";
import {createWorldRollRevision} from "../scripts/roll-revision/runtime.js";
class Roll {static fromData(){} static getFormula(){}}
const message={id:"m",author:{id:"p",active:true},isContentVisible:true,rolls:[{options:{dioRevisionPool:true}}]};
const hooks={},queries={};
let flashes=0;
const anchor={isConnected:true,getClientRects:()=>[1],animate(){flashes++;return {cancel(){}}}};
const root={dataset:{messageId:"m"},querySelector:s=>s===".midi-attack-roll"?null:anchor};
const host={game:{modules:new Map(),messages:new Map([["m",message]]),users:[]},
 Hooks:{on:(k,f)=>{(hooks[k]??=[]).push(f)}},requestAnimationFrame:fn=>fn(),
 foundry:{dice:{Roll,terms:{RollTerm:Roll,NumericTerm:Roll,OperatorTerm:Roll,Die:Roll}}},
 CONFIG:{queries,Dice:{D20Roll:Roll,D20Die:Roll}},document:{querySelectorAll:()=>[root]}};
createWorldRollRevision(host,{queueActor(){},readCounter(){},canWriteActor(){},enabled:()=>true});
const cue=queries["dio-combat-hud.repeatD20"];
cue({id:"m"},{user:{active:true,id:"other"}});
assert.equal(flashes,0);
cue({id:"m"},{user:message.author});
assert.equal(flashes,1);
const update=()=>hooks.updateChatMessage.forEach(fn=>fn(message,{rolls:message.rolls},{dioFlashD20:0}));
update();assert.equal(flashes,2);
message.isContentVisible=false;
update();cue({id:"m"},{user:message.author});
assert.equal(flashes,2);
console.log("PASS mode update, repeat, sender and visibility");
