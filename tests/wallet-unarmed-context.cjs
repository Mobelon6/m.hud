'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),vm=require('node:vm');
const {loadRuntimeSource}=require('./load-runtime-source.cjs');
const source=loadRuntimeSource(path.resolve(__dirname,'..')).replace('    renderCurrencyPanel,\n    renderItems','    renderCurrencyPanel, currencySourceForActor, currencyCommandSource, toggleCurrencySource,\n    renderItems');
const context=vm.createContext({console,structuredClone,Hooks:{once(){},on(){}},window:{addEventListener(){}},
  requestAnimationFrame:()=>1,
  CONFIG:{DND5E:{activityTypes:{}}},foundry:{utils:{randomID:()=>String(++ids).padStart(16,'0')}},
  ui:{notifications:{warn(){}}},game:{actors:new Map(),scenes:new Map(),i18n:{lang:'en',localize:k=>k},settings:{get(){}},user:{id:'u',isGM:false}}});
let ids=0;
vm.runInContext(source+'\n;scheduleRender=()=>{};isHudSelectionActorId=()=>false;globalThis.api={mainHudSubsystem,uiState,ensureUnarmedItem,unarmedHandAvailable,toggleWalletContainerBinding};',context);
const {mainHudSubsystem:h,uiState:s,ensureUnarmedItem,unarmedHandAvailable,toggleWalletContainerBinding}=context.api;
function make(uuid){
 let binding='wallet',created=0;
 const actor={uuid,id:'same',documentName:'Actor',isOwner:true,items:new Map(),system:{currency:{gp:2}},
  getFlag(_m,k){if(k==='walletContainerId')return binding;if(k==='layout')return {hands:{main:null,off:null}};},
  async setFlag(_m,k,val){if(k==='walletContainerId')binding=val;},async unsetFlag(){binding=null;},
  async createEmbeddedDocuments(_type,entries){created++;await Promise.resolve();return entries.map(data=>{
   const item={id:data._id,parent:actor,isOwner:true,getFlag(_m,k){return data.flags['dio-combat-hud'][k];}};actor.items.set(item.id,item);return item;
  });}};
 if(uuid.startsWith('Scene.')) {
  const scene={id:'s',tokens:new Map()}, token={id:'t',parent:scene,actor};
  actor.isToken=true;actor.token=token;scene.tokens.set(token.id,token);context.game.scenes.set(scene.id,scene);
 } else context.game.actors.set(actor.id,actor);
 const wallet={id:'wallet',type:'container',parent:actor,isOwner:true,system:{currency:{gp:7}}};
 actor.items.set(wallet.id,wallet);return{actor,wallet,created:()=>created,binding:()=>binding};
}
(async()=>{
 const A=make('Actor.same'),B=make('Scene.s.Token.t.Actor.same');
 const settings={moneySize:100,moneyOffsetX:0,moneyOffsetY:0};
 h.renderCurrencyPanel(A.actor,settings,100);
 assert.equal(h.currencyCommandSource(A.actor),A.actor);
 assert.equal(h.toggleCurrencySource(A.actor),true);
 h.renderCurrencyPanel(A.actor,settings,100);
 assert.equal(h.currencyCommandSource(A.actor),A.wallet);
 s.moneyMenu=true;
 assert.equal(h.currencyCommandSource(B.actor),null,'same base id must not carry wallet mode across actors');
 assert.equal(s.moneyWalletMode,false);assert.equal(s.moneyMenu,false);
 h.renderCurrencyPanel(B.actor,settings,100);assert.equal(h.currencyCommandSource(B.actor),B.actor);
 h.toggleCurrencySource(B.actor);h.renderCurrencyPanel(B.actor,settings,100);
 B.actor.items.delete(B.wallet.id);
 assert.equal(h.currencyCommandSource(B.actor),null,'stale wallet click must not debit Actor');
 h.renderCurrencyPanel(B.actor,settings,100);assert.equal(h.currencyCommandSource(B.actor),B.actor);
 assert.equal(await toggleWalletContainerBinding(B.wallet),false,'deleted container sheet cannot bind wallet');
 const replacement={...B.wallet};B.actor.items.set(replacement.id,replacement);
 assert.equal(await toggleWalletContainerBinding(B.wallet),false,'replaced document cannot bind wallet');
 assert.equal(await toggleWalletContainerBinding(replacement),true);
 assert.equal(B.binding(),null);assert.equal(A.binding(),'wallet');
 context.game.actors.set(A.actor.id,A.actor);
 const [first,second]=await Promise.all([ensureUnarmedItem(A.actor,'main'),ensureUnarmedItem(A.actor,'main')]);
 assert.equal(first,second);assert.equal(A.created(),1,'one fallback item despite overlapping requests');
 assert.ok(await ensureUnarmedItem(A.actor,'off'));assert.equal(A.created(),2);
 assert.equal(unarmedHandAvailable(A.actor,'main'),true);
 A.actor.isOwner=false;assert.ok(!(await ensureUnarmedItem(A.actor,'main')));
 A.actor.isOwner=true;context.game.actors.delete(A.actor.id);
 assert.ok(!(await ensureUnarmedItem(A.actor,'main')),'deleted Actor cannot create fallback item');
 console.log('PASS: wallet exact source and fallback unarmed creation context');
})().catch(error=>{console.error(error);process.exitCode=1;});
