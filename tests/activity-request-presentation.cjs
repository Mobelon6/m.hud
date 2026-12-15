'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{const api=await import('data:text/javascript;base64,'+Buffer.from(fs.readFileSync(path.join(__dirname,'../scripts/activity-execution/request-presentation.js'),'utf8')).toString('base64'));
const {activityRequestPresentation:model,createActivityRequestPresentation:create}=api;
class Node {
 constructor(tag){this.tag=tag;this.children=[];this.listeners={};this.textContent="";this.parent=null;this.disabled=false;}
 append(...nodes){for(const node of nodes){node.parent=this;this.children.push(node);}}
 remove(){if(this.parent){this.parent.children=this.parent.children.filter(x=>x!==this);this.parent=null;}}
 setAttribute(k,v){this[k]=v;}
 addEventListener(k,fn){this.listeners[k]=fn;}
 click(){if(!this.disabled)this.listeners.click?.({stopPropagation(){}});}
}
const document={body:new Node("body"),createElement:tag=>new Node(tag)};
let rows=[],decisions=[],release;
const inbox={pendingRequests:()=>rows,decide:async(id,choice)=>{decisions.push({id,choice});await new Promise(r=>release=r);rows=[];return true;}};
const ui=create({document,localize:k=>k,inbox});
const m=model({actorName:"<img src=x>",activityName:"Spell",approvals:[
 {category:"charges",state:"violation",subject:"secret UUID"},{category:"charges",state:"violation"},
 {category:"range",state:"unknown"},{category:"spellSlots",state:"violation"},{category:"secret",state:"violation"}]});
assert.equal(m.reasons.join(","),"charges,spellSlots");assert.equal(JSON.stringify(m).includes("secret UUID"),false);
assert.equal(model({approvals:[{category:"charges",state:"unknown"}]}),null);
let done;const handle={id:"p",result:new Promise(r=>done=r)};
assert.equal(ui.showPlayer(handle,m),true);assert.equal(ui.showPlayer(handle,m),false);
const panel=document.body.children[0],player=panel.children[0];
assert.equal(player.children[0].textContent,"<img src=x> — Spell");
assert.equal(player.children[1].children.length,2);
assert.equal(player.children[2].textContent,"DIOHUD.ActivityRequests.Waiting");
player.children[3].click();assert.equal(document.body.children.length,0);
done({state:"completed"});await Promise.resolve();assert.equal(document.body.children.length,0);
const h={id:"p2",result:Promise.resolve({state:"denied"})};ui.showPlayer(h,m);await Promise.resolve();
assert.equal(document.body.children[0].children[0].children[2].textContent,"DIOHUD.ActivityRequests.State.denied");
rows=[{id:"g",presentation:m,spendModes:["remaining","invalid","remaining"]},{id:"bad",spendModes:["native"]}];
ui.refreshGM();ui.refreshGM();assert.equal(document.body.children[0].children.length,2);
const gm=document.body.children[0].children[1],actions=gm.children[2];
assert.equal(actions.children.length,2);
assert.equal(actions.children[0].textContent,"DIOHUD.ActivityRequests.Spend.remaining");
actions.children[0].click();actions.children[1].click();assert.equal(decisions.length,1);
assert.equal(decisions[0].choice.spend,"remaining");assert.equal(actions.children[1].disabled,true);
release();for(let j=0;j<5;j++)await Promise.resolve();assert.equal(document.body.children[0].children.length,1);
ui.dispose();assert.equal(document.body.children.length,0);assert.equal(ui.showPlayer(h,m),false);
ui.refreshGM();assert.equal(document.body.children.length,0);

console.log('PASS: request presentation safe reasons, nonmodal dismissal, terminal states and GM choices');
})().catch(error=>{console.error(error);process.exitCode=1;});
