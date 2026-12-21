'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
if (typeof vm.SourceTextModule !== 'function') {
 const result = require('node:child_process').spawnSync(process.execPath,
  ['--experimental-vm-modules', '--no-warnings', __filename, ...process.argv.slice(2)], {stdio:'inherit'});
 if(result.error)throw result.error;
 process.exit(result.status ?? 1);
}
const root = path.resolve(process.argv[2] || path.join(__dirname,'..'));

// Expose the real private resolver for assertions; no production API changes.

const listeners = new Map();
let mounted = false, timerId = 0, controls = 0, releases = 0, doubleClick = false;
const hudSettings = new Map();
const timers = new Map();
const rootNode = {
  id: 'dio-combat-hud-root', dataset: {}, style: { setProperty() {} },
  querySelector: () => null, querySelectorAll: () => [], contains: () => false,
  remove() { mounted = false; },
  addEventListener(type, fn) { if (!listeners.has(type)) listeners.set(type, []); listeners.get(type).push(fn); },
  classList: { contains: () => false, add() {}, remove() {} },
  getBoundingClientRect: () => ({ width: 1180, height: 560, left: 0, top: 0 })
};
const context = vm.createContext({
  console, structuredClone,
  requestAnimationFrame: () => 1,
  setTimeout(fn) { const id = ++timerId; timers.set(id, fn); return id; },
  clearTimeout: id => timers.delete(id),
  Hooks: { once() {}, on() {} },
  window: { innerWidth: 1920, innerHeight: 1080, addEventListener() {} },
  document: {
    body: { classList: { contains: () => false }, append: () => { mounted = true; } },
    documentElement: { classList: { contains: () => false } },
    getElementById: id => mounted && id === rootNode.id ? rootNode : null,
    createElement: () => rootNode, querySelector: () => null
  },
  game: {
    user: { id: 'gm', isGM: true, role: 4 }, actors: new Map(), modules: new Map(), system: { id: 'dnd5e' }, users:[],
    i18n: { lang: 'ru', localize: key => key, format: key => key },
    settings: { get: (_module, key) => key === 'doubleClickPortraitSheet' ? doubleClick : hudSettings.get(key) }
  },
  CONST: {}, ui: {notifications:{}}, MutationObserver: class {observe() {} disconnect() {}}, ResizeObserver: class {observe() {} disconnect() {}}, CONFIG: { DND5E: {}, statusEffects: [] },
  canvas: { ready: false, tokens: { controlled: [], placeables: [] } },
  foundry: { applications: { api: {ApplicationV2: class {}} }, utils: { deepClone: structuredClone, getProperty: (obj, key) => key.split('.').reduce((v, k) => v?.[k], obj) } }
});
const cache = new Map();
async function load(file) {
 if(cache.has(file)) return cache.get(file);
 let code=fs.readFileSync(file,'utf8');
 if(file===path.join(root,'scripts/main.js')) code+='\nexport {uiState,mainHudSubsystem,selectMultiPortraitToken,selectedTokenTargets,activeHudGroupEntries};';
 const mod=new vm.SourceTextModule(code,{context,identifier:file}); cache.set(file,mod);
 await mod.link((specifier,ref)=>load(path.resolve(path.dirname(ref.identifier),specifier)));
 return mod;
}
(async()=>{
 const mod=await load(path.join(root,'scripts/main.js')); await mod.evaluate(); context.api=mod.namespace;
const api = context.api, state = api.uiState, canvas = context.canvas;

function actor(type, i) {return {id:'a'+i,type,name:'Actor '+i,img:'test.png',isOwner:true,items:[],effects:[],flags:{},getFlag(scope,key){if(scope==='dnd5espellpoints')throw new Error('Flag scope "dnd5espellpoints" is not valid or not currently active');return this.flags?.[scope]?.[key];},system:{attributes:{hp:{value:15,max:20},ac:{value:14},movement:{walk:30,units:'ft'}},details:{},traits:{},spells:{},currency:{}}};}
const actors=[actor('character',0),actor('npc',1),actor('group',2)];
actors[2].system={members:actors.slice(0,2).map(actor=>({actor})),isGroup:true,attributes:{travel:{}},details:{xp:{value:0}},currency:{}};
function renderActor(a) {
 const token={id:'t'+a.id,actor:a,document:{id:'t'+a.id,name:a.name,texture:{src:'test.png'}}};
 context.game.actors.set(a.id,a);canvas.tokens.controlled=[token];canvas.tokens.placeables=[token];state.manualActorId=null;state.multiFocusTokenId=null;
 api.mainHudSubsystem.renderHUD(); assert.equal(state.actor,a); assert.ok(mounted); assert.ok(rootNode.innerHTML.includes(a.name));
}
state.startupIgnoreControlledTokens=false;
// Execute actual separate ES modules: no concatenated globals can hide a
// missing dependency. Core getFlag rejects the inactive legacy namespace.
for(const isGM of [true,false]) {
 context.game.user.isGM=isGM;
 for(const a of actors) renderActor(a);
 for(const count of [0,1,2,4]) {
  const group=actors[2];
  group.system.members=Array.from({length:count},(_,i)=>actor(i%2?'npc':'character',10+i)).map(actor=>({actor}));
  for (const {actor:member} of group.system.members) context.game.actors.set(member.id,member);
  renderActor(group);
  assert.ok(rootNode.innerHTML.includes('dio-hud-group-token-portrait-surface'));
  assert.ok(rootNode.innerHTML.includes('is-multi-token'));
  for(const {actor:member} of group.system.members) {
   api.selectMultiPortraitToken('group-member:'+group.id+':'+member.id);
   api.mainHudSubsystem.renderHUD();
   assert.equal(state.actor,member);assert.ok(rootNode.innerHTML.includes('is-group-solo'));
   assert.ok(rootNode.innerHTML.includes('>'+member.name+'</strong>'));
   assert.equal(api.selectedTokenTargets()[0].actor,member);
  }
 }
}
const c=actors[0];
const pointItem={id:'mana',name:'Mana',type:'feat',system:{identifier:'spell-points',uses:{value:7,max:12}}};
context.game.modules.set('dnd5e-spellpoints',{active:true});
context.getSpellPointsItem=owner=>owner===c?pointItem:null;
c.items=new Map([[pointItem.id,pointItem]]);
renderActor(c);assert.ok(rootNode.innerHTML.includes('Mana: 7'));
// API miss reaches identifier fallback; legacy pointer may select a renamed Item.
context.getSpellPointsItem=()=>null;
renderActor(c);assert.ok(rootNode.innerHTML.includes('Mana: 7'));
pointItem.system.identifier='renamed';c.flags.dnd5espellpoints={item:pointItem.id};
renderActor(c);assert.ok(rootNode.innerHTML.includes('Mana: 7'));
context.game.modules.set('dnd5e-spellpoints',{active:false});
renderActor(c);assert.ok(rootNode.innerHTML.includes('Mana: 7'));
// Mixed multi-token focus on actors with and without Spell Points.
const pair=actors.slice(0,2).map(a=>({id:'multi-'+a.id,actor:a,document:{id:'multi-'+a.id,texture:{src:'test.png'}}}));
canvas.tokens.controlled=pair;canvas.tokens.placeables=pair;state.multiFocusTokenId=null;
api.mainHudSubsystem.renderHUD();
for(const token of pair) {
 api.selectMultiPortraitToken(token.id);api.mainHudSubsystem.renderHUD();
 assert.equal(state.actor,token.actor);assert.ok(rootNode.innerHTML.includes('>'+token.actor.name+'</strong>'));
 assert.equal(api.selectedTokenTargets()[0].actor,token.actor);
}
// Objects/vehicles and an Actor without any optional resource data also open.
for(const type of ['vehicle','object'])renderActor(actor(type,20));
const empty=actor('npc',21);empty.system={};renderActor(empty);
// Lifecycle on real separate modules. Use an owned character and an NPC.
const char=actors[0], npc=actors[1];
char.isOwner=true;
const token={id:'owned',actor:char,isOwner:true,document:{id:'owned',uuid:'Scene.one.Token.owned',parent:{id:'one'},texture:{src:'test.png'}},controlled:true};
const other={id:'npc',actor:npc,isOwner:true,document:{id:'npc',texture:{src:'test.png'}}};
context.game.user.isGM=false; context.game.user.character=char;
canvas.ready=true; canvas.scene={id:'one'}; canvas.tokens.placeables=[token,other];canvas.tokens.controlled=[token];
api.mainHudSubsystem.removeHUD();
api.mainHudSubsystem.initializeAutoPlayerOnReady();api.mainHudSubsystem.renderHUD();
assert.equal(state.actor,null,'restored selection does not open');
assert.equal(api.mainHudSubsystem.onStartupTokenControl(token,true),false);
api.mainHudSubsystem.onStartupPointerDown({button:0,target:{id:'board'}});
api.mainHudSubsystem.renderHUD();assert.equal(state.actor,null,'pointer alone does not open');
assert.equal(api.mainHudSubsystem.onStartupTokenControl(token,true),true);
api.mainHudSubsystem.renderHUD();assert.equal(state.actor,char);
canvas.tokens.controlled=[];token.controlled=false;api.mainHudSubsystem.renderHUD();assert.equal(state.actor,null,'keepLast false closes');
hudSettings.set('keepLast',true);
api.mainHudSubsystem.onStartupPointerDown({button:0,target:{id:'board'}});
assert.equal(api.mainHudSubsystem.onStartupTokenControl(token,true),true);
canvas.tokens.controlled=[token];api.mainHudSubsystem.renderHUD();
canvas.tokens.controlled=[];api.mainHudSubsystem.renderHUD();assert.equal(state.actor,char,'keepLast true retains live scene token');
api.mainHudSubsystem.removeHUD();api.mainHudSubsystem.renderHUD();assert.equal(state.actor,null,'manual close overrides keepLast');
canvas.tokens.controlled=[token];token.controlled=true;canvas.tokens.hover=token;
api.mainHudSubsystem.onStartupTokenControl(token,true);
api.mainHudSubsystem.onStartupPointerDown({button:0,target:{id:'board'},clientX:10,clientY:20},true);
api.mainHudSubsystem.onCanvasPointerUp({button:0,clientX:10,clientY:20},t=>api.mainHudSubsystem.onStartupTokenControl(t,true));
for (const [id,fn] of [...timers]) {timers.delete(id);fn();}
api.mainHudSubsystem.renderHUD();assert.equal(state.actor,char,'clicking an already controlled token reopens explicitly');
api.mainHudSubsystem.removeHUD();canvas.tokens.controlled=[];token.controlled=false;canvas.tokens.hover=null;
api.mainHudSubsystem.onStartupPointerDown({button:0,target:{id:'board'}});
api.mainHudSubsystem.onCanvasPointerUp();
for (const [id,fn] of [...timers]) {timers.delete(id);fn();}
assert.equal(api.mainHudSubsystem.onStartupTokenControl(token,true),false,'expired pointer intent cannot open');
api.mainHudSubsystem.renderHUD();assert.equal(state.actor,null);
hudSettings.set('autoPlayer',true);
api.mainHudSubsystem.onCanvasReady();api.mainHudSubsystem.renderHUD();assert.equal(state.actor,null,'same scene ready does not reopen');
api.mainHudSubsystem.onCanvasTearDown();canvas.scene={id:'two'};
api.mainHudSubsystem.onCanvasReady();api.mainHudSubsystem.renderHUD();assert.equal(state.actor,char,'new scene opens assigned owned character');
assert.equal(api.selectedTokenTargets()[0].token,token);
api.mainHudSubsystem.onCanvasTearDown();assert.equal(api.selectedTokenTargets().length,0);
api.mainHudSubsystem.onCanvasReady();api.mainHudSubsystem.renderHUD();assert.equal(state.actor,char,'same-scene redraw preserves an open HUD');
api.mainHudSubsystem.removeHUD();hudSettings.set('autoPlayerCombat',true);
const encounter={id:'combat',round:0,started:false,combatants:[{tokenId:'owned',sceneId:'two'}]};
api.mainHudSubsystem.rememberCombat(encounter);encounter.round=1;encounter.started=true;
api.mainHudSubsystem.onCombatUpdated(encounter,{round:1});api.mainHudSubsystem.renderHUD();assert.equal(state.actor,char,'combat starts for player');
api.mainHudSubsystem.removeHUD();encounter.round=2;
api.mainHudSubsystem.onCombatUpdated(encounter,{round:2});api.mainHudSubsystem.renderHUD();assert.equal(state.actor,null,'later round does not reopen');
context.game.user.isGM=true;context.game.user.character=null;
api.mainHudSubsystem.onCanvasTearDown();canvas.scene={id:'three'};api.mainHudSubsystem.onCanvasReady();api.mainHudSubsystem.renderHUD();assert.equal(state.actor,null,'GM uses separate settings');
hudSettings.set('autoGMScene',true);api.mainHudSubsystem.onCanvasTearDown();canvas.scene={id:'four'};api.mainHudSubsystem.onCanvasReady();api.mainHudSubsystem.renderHUD();assert.equal(state.actor,char,'GM scene option selects sole character');
api.mainHudSubsystem.removeHUD();api.mainHudSubsystem.onCanvasTearDown();canvas.scene={id:'five'};
const char2={...char,id:'second'};canvas.tokens.placeables=[token,{id:'second',actor:char2,isOwner:true,document:{id:'second'}}];
api.mainHudSubsystem.onCanvasReady();api.mainHudSubsystem.renderHUD();assert.equal(state.actor,null,'ambiguous characters do not open');
hudSettings.set('autoGMCombat',true);
const gmEncounter={id:'gm-combat',round:0,started:false,combatants:[{tokenId:'second',sceneId:'five'}]};
api.mainHudSubsystem.rememberCombat(gmEncounter);gmEncounter.round=1;gmEncounter.started=true;
api.mainHudSubsystem.onCombatUpdated(gmEncounter,{round:1});api.mainHudSubsystem.renderHUD();
assert.equal(state.actor,char2,'GM combat setting selects only an eligible participant');
api.mainHudSubsystem.removeHUD();context.game.user.isGM=false;context.game.user.character=char;
api.mainHudSubsystem.onCanvasTearDown();canvas.scene={id:'six'};token.document.hidden=true;char2.isOwner=false;
api.mainHudSubsystem.onCanvasReady();api.mainHudSubsystem.renderHUD();assert.equal(state.actor,null,'hidden or unowned characters are not auto-opened');
// Combat-start can open the captured Actor without any scene placeable.
api.mainHudSubsystem.removeHUD();
token.document.hidden=false; char2.isOwner=true;
const remoteScene={id:'remote',tokens:new Map()};
const synthetic={...char,isToken:true,uuid:'Scene.remote.Token.owned.Actor.a0',isOwner:true};
const remoteDoc={id:'owned',uuid:'Scene.remote.Token.owned',actorId:char.id,actor:synthetic,parent:remoteScene,isOwner:true};
remoteScene.tokens.set(remoteDoc.id,remoteDoc);
context.game.scenes=new Map([[remoteScene.id,remoteScene]]);
context.game.combats=new Map();
const begin=(id,combatants)=>{
 const combat={id,round:0,started:false,combatants};
 context.game.combats.set(id,combat);
 api.mainHudSubsystem.rememberCombat(combat);combat.round=1;combat.started=true;
 api.mainHudSubsystem.onCombatUpdated(combat,{round:1});api.mainHudSubsystem.renderHUD();return combat;
};
const remoteCombatant={id:'remote-c',actor:synthetic,tokenId:remoteDoc.id,sceneId:remoteScene.id};
begin('remote-combat',[remoteCombatant]);
assert.equal(state.actor,synthetic,'remote synthetic uses its exact Actor');
assert.equal(state.token,null,'no placeable borrowed from viewed Scene');
assert.equal(api.selectedTokenTargets()[0].tokenDocument,remoteDoc);
assert.equal(api.selectedTokenTargets()[0].combatant,remoteCombatant);
remoteDoc.hidden=true;api.mainHudSubsystem.renderHUD();assert.equal(state.actor,null,'remote permission loss closes HUD');
remoteDoc.hidden=false;const actorOnly={id:'actor-only',actor:char,tokenId:null};
const battle2=begin('actor-combat',[actorOnly]);
assert.equal(state.actor,char);assert.equal(state.token,null);
assert.equal(api.selectedTokenTargets()[0].combatant,actorOnly);
battle2.combatants=[];api.mainHudSubsystem.renderHUD();assert.equal(state.actor,null,'removed combatant closes HUD');
begin('ambiguous-combat',[remoteCombatant,actorOnly]);assert.equal(state.actor,null,'ambiguous assigned representations are not guessed');
console.log('PASS: HUD opening with strict flag scopes, solo/Group/member/multi focus, GM/player, API/identifier/legacy lookup and itemless actors (real ES modules, modeled Core/DOM).');
})().catch(e=>{console.error(e);process.exitCode=1;});
