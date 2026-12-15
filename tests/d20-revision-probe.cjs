'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{const dir=path.join(__dirname,'../scripts/roll-revision');const load=file=>'data:text/javascript;base64,'+Buffer.from(fs.readFileSync(path.join(dir,file),'utf8').replace(/from "\.\/(.*?)"/g,(_m,dep)=>'from "'+load(dep)+'"')).toString('base64');const api=await import(load('native-probe.js'));
const {runNativeRollRevisionProbe:run}=api;
let created=0,deleted=0,draws=0,broken=false;
const clone=x=>JSON.parse(JSON.stringify(x));
class RollTerm{
 static fromData(d){return new ({D20Die,NumericTerm,OperatorTerm,Die}[d.class])(d);}
 constructor(d){Object.assign(this,clone(d));}
 toJSON(){return clone({...this,class:this.constructor.name});}
}
class Die extends RollTerm{get total(){return this.results.filter(r=>r.active).reduce((s,r)=>s+r.result,0);}}
class D20Die extends Die{}
class NumericTerm extends RollTerm{get total(){return this.number;}}
class OperatorTerm extends RollTerm{}
class Roll{
 constructor(formula){this.formula=formula;}
 async evaluate(){draws++;this.total=draws%2?19:3;return this;}
 static getFormula(terms){return terms.map(t=>t instanceof Die?t.number+"d"+t.faces+t.modifiers.join(""):t.operator??t.number).join(" ");}
 static fromData(d){return new D20Roll(d);}
}
class D20Roll extends Roll{
 constructor(d){super(d.formula??d);this.options=clone(d.options??{configured:true,advantageMode:0});this.total=d.total;this.terms=(d.terms??[]).map(t=>RollTerm.fromData(t));}
 async evaluate(){this.terms=[
 new D20Die({number:1,faces:20,results:[{result:7,active:true}],modifiers:[],options:{advantageMode:0,criticalSuccess:19,criticalFailure:1}}),
 new OperatorTerm({operator:"+"}),new NumericTerm({number:4}),new OperatorTerm({operator:"+"}),
 new Die({number:1,faces:4,results:[{result:3,active:true}],modifiers:[],options:{}}),new OperatorTerm({operator:"-"}),new NumericTerm({number:2})];
 this.total=12;return this;}
 toJSON(){return {class:"D20Roll",evaluated:true,formula:this.formula,total:this.total,terms:this.terms.map(t=>t.toJSON()),options:clone(this.options)};}
 get isCritical(){return this.terms[0].total>=19;}
 get isFumble(){return this.terms[0].total===1;}
 static async toMessage(rolls,data){return {...data,rolls:rolls.map(r=>r.toJSON())};}
}
const user={id:"g",isGM:true},messages=new Map(),game={ready:true,user,release:{generation:14},system:{id:"dnd5e",version:"6.0.5"},version:"14.test",modules:new Map(),combats:[],messages};
const host={game,foundry:{dice:{Roll,terms:{RollTerm,NumericTerm,OperatorTerm,Die}},utils:{randomID:()=>"probe"}},
 CONFIG:{Dice:{D20Roll,D20Die},ChatMessage:{documentClass:{create:async src=>{
  created++;
  const m={id:"msg",isAuthor:true,isContentVisible:true,whisper:src.whisper,blind:src.blind,rolls:src.rolls.map(Roll.fromData),
   getFlag:(ns,key)=>src.flags[ns][key],update:async data=>{m.rolls=data.rolls.map(Roll.fromData);},
   renderHTML:async()=>({querySelectorAll:()=>[{textContent:broken?"0":String(m.rolls[0].total)}]}),
   delete:async()=>{deleted++;messages.delete(m.id);}};
  messages.set(m.id,m);return m;
 }}}}};
let rejected=false;try{await run(host);}catch{rejected=true;}assert.equal(rejected,true);assert.equal(created,0);
game.modules.set("other",{active:true,id:"other"});rejected=false;try{await run(host,{disposableWorld:true});}catch{rejected=true;}assert.equal(rejected,true);game.modules.clear();
const pass=await run(host,{disposableWorld:true});assert.equal(pass.status,"passed",pass.error);assert.equal(pass.cases.length,6);assert.equal(pass.cleanup,"deleted");assert.equal(draws,2);assert.equal(pass.cases[2].pool.values.length,3);assert.equal(pass.cases[4].total,12);assert.equal(messages.size,0);
broken=true;const fail=await run(host,{disposableWorld:true});assert.equal(fail.status,"failed");assert.equal(fail.error,"rendered native card total mismatch");assert.equal(fail.cleanup,"deleted");assert.equal(deleted,2);assert.equal(messages.size,0);

console.log('PASS: native revision probe modeled roundtrip and cleanup');
})().catch(error=>{console.error(error);process.exitCode=1;});
