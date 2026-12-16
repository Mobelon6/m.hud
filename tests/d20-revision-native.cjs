'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{const dir=path.join(__dirname,'../scripts/roll-revision');const load=file=>'data:text/javascript;base64,'+Buffer.from(fs.readFileSync(path.join(dir,file),'utf8').replace(/from "\.\/(.*?)"/g,(_m,dep)=>'from "'+load(dep)+'"')).toString('base64');const api=await import(load('native-roll.js'));
const {createNativeD20Revision:create}=api;
const clone=x=>JSON.parse(JSON.stringify(x));
class RollTerm{
  static fromData(d){const C={D20Die,NumericTerm,OperatorTerm,Die}[d.class];return new C(d);}
  constructor(d){Object.assign(this,clone(d));}
  toJSON(){return clone({...this,class:this.constructor.name});}
}
class Die extends RollTerm{get total(){return this.results.filter(r=>r.active).reduce((s,r)=>s+r.result,0);}}
class D20Die extends Die{}
class NumericTerm extends RollTerm{get total(){return this.number;}}
class OperatorTerm extends RollTerm{}
let hydrations=0,corrupt=false;
class Roll{
 static getFormula(terms){return terms.map(t=>t instanceof Die?t.number+"d"+t.faces+t.modifiers.join(""):t.operator??t.number).join(" ");}
 static fromData(d){hydrations++;const r=new D20Roll(d);if(corrupt)r.terms[2].number++;return r;}
}
class D20Roll extends Roll{
 constructor(d){super();this.terms=d.terms.map(t=>RollTerm.fromData(t));this.total=d.total;this.options=clone(d.options);this.formula=d.formula;}
 toJSON(){return {class:"D20Roll",evaluated:true,formula:this.formula,total:this.total,terms:this.terms.map(t=>t.toJSON()),options:clone(this.options)};}
 evaluate(){throw Error("must not evaluate old dice");}
 get isCritical(){return this.terms[0].total>=this.terms[0].options.criticalSuccess;}
}
const adapter=create({Roll,RollTerm,D20Roll,D20Die,NumericTerm,OperatorTerm,Die});
const make=()=>new D20Roll({formula:"1d20 + 4 + 1d4 - 2",total:12,options:{configured:true,advantageMode:0,custom:"preserve"},terms:[
 {class:"D20Die",number:1,faces:20,results:[{result:7,active:true}],modifiers:[],options:{advantageMode:0,criticalSuccess:19}},
 {class:"OperatorTerm",operator:"+"},{class:"NumericTerm",number:4},
 {class:"OperatorTerm",operator:"+"},{class:"Die",number:1,faces:4,results:[{result:3,active:true}],modifiers:[],options:{flavor:"Bless"}},
 {class:"OperatorTerm",operator:"-"},{class:"NumericTerm",number:2}]});
const r=make(),before=JSON.stringify(r.toJSON()),adv={kind:"mode",mode:"advantage"},dis={kind:"mode",mode:"disadvantage"};
assert.equal(adapter.read(r).modifier,5);
const a=adapter.reconstruct(r,adv,19);assert.ok(a);assert.equal(a.roll.total,24);assert.equal(a.roll.isCritical,true);
assert.equal(a.roll.formula,"2d20kh + 4 + 1d4 - 2");assert.equal(a.roll.options.custom,"preserve");
assert.equal(JSON.stringify(a.roll.toJSON().terms.slice(1)),JSON.stringify(r.toJSON().terms.slice(1)));
assert.equal(JSON.stringify(r.toJSON()),before);assert.equal(hydrations,1);
const b=adapter.reconstruct(a.roll,dis);assert.equal(b.roll.total,12);assert.equal(b.roll.isCritical,false);
assert.equal(b.roll.terms[0].results.length,2);
const c=adapter.reconstruct(b.roll,{kind:"inspiration"},1);assert.equal(c.roll.total,6);assert.equal(c.roll.terms[0].results.length,3);
const d=adapter.reconstruct(c.roll,{kind:"mode",mode:"normal"});assert.equal(d.needsChoice,true);
const e=adapter.reconstruct(d.roll,{kind:"select",index:1});assert.equal(e.roll.total,24);assert.equal(e.roll.terms[0].results[1].active,true);
assert.equal(adapter.read(e.roll).pool.values.join(","),"7,19,1");assert.equal(adapter.reconstruct(e.roll,adv).roll.total,24);
const bad=make();bad.options.reliableTalent=true;assert.equal(adapter.read(bad),null);
const bad2=make();bad2.terms[0].modifiers=["r1=1"];assert.equal(adapter.read(bad2),null);
const bad3=make();bad3.terms[1].operator="*";assert.equal(adapter.read(bad3),null);
const bad4=make();bad4.terms[0].results[0].rerolled=true;assert.equal(adapter.read(bad4),null);
const bad5=make();bad5.total=99;assert.equal(adapter.read(bad5),null);
const bad6=make();bad6.terms[4].faces=20;assert.equal(adapter.read(bad6),null);
// Native Elven Accuracy already evaluated: preserve all three original dice.
const elvenData=make().toJSON();
elvenData.options.elvenAccuracy=true;
elvenData.options.advantageMode=1;
Object.assign(elvenData.terms[0].options,{elvenAccuracy:true,advantageMode:1});
Object.assign(elvenData.terms[0],{number:3,modifiers:["adv2"],results:[
 {result:7,active:false,discarded:true},{result:19,active:true},{result:4,active:false,discarded:true}]});
elvenData.total=24;
const elven=new D20Roll(elvenData),elvenBefore=JSON.stringify(elven.toJSON());
assert.equal(adapter.read(elven).pool.values.join(","),"7,19,4");
assert.equal(adapter.needsDie(elven,dis),false);
const elvenDis=adapter.reconstruct(elven,dis);
assert.equal(elvenDis.roll.total,9);
assert.equal(elvenDis.roll.options.elvenAccuracy,true);
assert.equal(elvenDis.roll.terms[0].options.elvenAccuracy,true);
assert.equal(adapter.reconstruct(elvenDis.roll,adv).roll.total,24);
const elvenMore=adapter.reconstruct(elven,{kind:"inspiration"},20);
assert.equal(elvenMore.roll.total,25);
assert.equal(elvenMore.pool.values.length,4);
const elvenNormal=adapter.reconstruct(elvenMore.roll,{kind:"mode",mode:"normal"});
assert.equal(elvenNormal.needsChoice,true);
assert.equal(adapter.reconstruct(elvenNormal.roll,{kind:"select",index:2}).roll.total,9);
assert.equal(JSON.stringify(elven.toJSON()),elvenBefore);
const lone=make();lone.options.elvenAccuracy=true;lone.terms[0].options.elvenAccuracy=true;
assert.ok(adapter.read(lone));
assert.equal(adapter.needsDie(lone,adv),true);
const retro=adapter.reconstruct(lone,adv,20);
assert.deepEqual(retro.pool.values,[7,20]);
assert.equal(retro.roll.total,25);
assert.equal(retro.roll.options.elvenAccuracy,true);
assert.equal(adapter.reconstruct(retro.roll,dis).roll.total,12);
assert.equal(adapter.needsDie(lone,{kind:"inspiration"}),true);
const two=adapter.reconstruct(lone,{kind:"inspiration"},16);
assert.equal(adapter.needsDie(two.roll,adv),false);
assert.equal(adapter.reconstruct(two.roll,adv).roll.total,21);
const three=adapter.reconstruct(two.roll,{kind:"inspiration"},12);
assert.equal(adapter.needsDie(three.roll,adv),false);
assert.equal(adapter.reconstruct(three.roll,adv).roll.total,21);
const invalidEA=new D20Roll(elvenData);invalidEA.options.elvenAccuracy=false;
assert.equal(adapter.read(invalidEA),null);
const wrongCount=new D20Roll(elvenData);wrongCount.terms[0].number=2;wrongCount.terms[0].results.pop();
assert.equal(adapter.read(wrongCount),null);
assert.equal(adapter.needsDie(r,{kind:"unknown"}),null);
assert.equal(adapter.needsDie(r,adv),true);
assert.equal(adapter.needsDie(a.roll,dis),false);
corrupt=true;assert.equal(adapter.reconstruct(r,adv,20),null);assert.equal(JSON.stringify(r.toJSON()),before);

console.log('PASS: additive D20Roll reconstruction preserves evaluated terms');
})().catch(error=>{console.error(error);process.exitCode=1;});
