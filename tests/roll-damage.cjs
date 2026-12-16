"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
(async()=>{
  const load=f=>"data:text/javascript;base64,"+Buffer.from(fs.readFileSync(path.join(__dirname,"../scripts/roll-revision",f),"utf8")
    .replace(/from "\.\/(.*?)"/g,(_,name)=>'from "'+load(name)+'"')).toString("base64");
  const {toggleDamage,primaryDamage,rememberDamage}=await import(load("damage.js"));
  let draws=[];
  class RollTerm{
    constructor(d){Object.assign(this,{options:{}},d);}
    static fromData(d){return new ({Die,NumericTerm,OperatorTerm}[d.class])(d);}
    toJSON(){return {...this,class:this.constructor.name};}
  }
  class NumericTerm extends RollTerm{}
  class OperatorTerm extends RollTerm{}
  class Die extends RollTerm{
    constructor(d){super({number:1,faces:8,results:[],modifiers:[],...d});}
    get total(){return this.results.reduce((n,r)=>n+r.result,0);}
    async evaluate(){
      assert.equal(this.results.length,0);
      for(let i=0;i<this.number;i++){
        assert.ok(draws.length,"unexpected reroll");
        this.results.push({result:draws.shift(),active:true});
      }
    }
    alter(m,n){this.number=this.number*m+n;}
    get formula(){return this.number+"d"+this.faces;}
  }
  class Roll{
    constructor(formula,data,options={}){
      this.options=options;this.data=data;
      this.terms=formula.split(" ").map(t=>t==="+"?new OperatorTerm({operator:t}):t.includes("d")?
        new Die({number:+t.split("d")[0],faces:+t.split("d")[1]}):new NumericTerm({number:+t}));
      this.resetFormula();
    }
    resetFormula(){this.formula=this.terms.map(t=>t.formula??t.operator??t.number).join(" ");}
    static fromData(d){const r=new DamageRoll(d.formula,{},d.options);r.terms=d.terms.map(RollTerm.fromData);r.total=d.total;return r;}
    toJSON(){return {formula:this.formula,options:this.options,total:this.total,terms:this.terms.map(t=>t.toJSON())};}
    static fromConfig(c){return new this(c.parts.join(" + "),{},c.options);}
  }
  let DamageRoll=class DamageRoll extends Roll{
    constructor(formula,data,o){
      super(formula,data,o);
      if(!o.configured&&o.isCritical){
        if(o.critical.powerfulCritical)this.terms.push(new OperatorTerm({operator:"+"}),new NumericTerm({number:8}));
        else this.terms[0].alter(o.critical.multiplier??2,o.critical.bonusDice??0);
        if(o.critical.bonusDamage)this.terms.push(new OperatorTerm({operator:"+"}),new Die({faces:6}));
      }
      o.configured=true;this.resetFormula();
    }
  };
  // Optional comparison with an independently checked-out DnD5e DamageRoll implementation.
  if(process.argv[2]){
    const source=fs.readFileSync(process.argv[2],"utf8").replace(/^import .*$/gm,"").replace("export default class","return class");
    const foundry={dice:{terms:{StringTerm:class{},ParentheticalTerm:class{},FunctionTerm:class{},DiceTerm:Die,NumericTerm,OperatorTerm,RollTerm}},utils:{mergeObject:(a,b)=>({...a,...b})}};
    DamageRoll=Function("Roll","BasicRoll","foundry","DamageRollConfigurationDialog","_loc",source)(Roll,Roll,foundry,{},x=>x);
  }
  const toggle=r=>toggleDamage(r,{Roll,RollTerm,NumericTerm,OperatorTerm});
  const base=(critical={})=>{
    const r=new DamageRoll("1d8",{},{isCritical:false,critical,type:"fire"});
    r.terms[0].results=[{result:6,active:true}];r.total=6;
    return r;
  };
  const initial=base();
  draws=[5];
  const crit=await toggle(initial);
  assert.equal(crit.total,11);assert.equal(initial.total,6);
  assert.deepEqual(crit.terms[0].results.map(r=>r.result),[6,5]);
  const normal=await toggle(Roll.fromData(JSON.parse(JSON.stringify(crit))));
  assert.equal(normal.total,6);assert.equal(normal.terms[0].results.length,1);
  assert.equal(normal.options.dioDamageAlternate.terms[0].results[1].result,5);
  assert.equal((await toggle(normal)).total,11);assert.equal(draws.length,0);
  draws=[5,4,3];
  const bonus=await toggle(base({bonusDice:1,bonusDamage:"1d6"}));
  assert.equal(bonus.total,18);assert.equal(draws.length,0);
  assert.equal((await toggle(bonus)).total,6);
  delete crit.options.dioDamageAlternate;
  rememberDamage([crit],{rolls:[{parts:["1d8"],options:{critical:{}}}]});
  assert.equal((await toggle(crit)).total,6);
  const heal=base();heal.options.type="healing";
  assert.deepEqual(primaryDamage({rolls:[initial,heal]},DamageRoll),[initial]);
  if(!process.argv[2])assert.equal((await toggle(base({powerfulCritical:true}))).total,14);
  console.log("PASS: damage 6/11/6/11, bonus dice and damage, native critical reversal");
})().catch(e=>{console.error(e.message,e.stack.split("\n")[1]?.slice(0,160));process.exitCode=1;});
