'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../scripts/token-hud/index.js'),'utf8');
async function run(source){
  const game={user:{id:'p',isGM:false}};
  const spec={kind:'stealth',flagMethod:'getStealthFlag'}, perception={kind:'perception',flagMethod:'getPerceptionFlag'};
  const runtime={api:{stealthToActor:false,perceptionToActor:true},engine:{getStealthFlag:t=>t.bank,getPerceptionFlag:t=>t.perception}};
  function doc(){
    const flags={}, writes=[];
    return {flags,writes,getFlag(){return flags;},async update(changes){writes.push(changes);for(const [k,v] of Object.entries(changes)){const leaf=k.split('.').pop();if(leaf.startsWith('-='))delete flags[leaf.slice(2)];else flags[leaf]=v;}}};
  }
  const actor=doc(), other=doc(), a={actor,document:doc()}, b={actor,document:doc()};
  const env={game,TOKEN_HUD_STEALTHY_FIELDS:[spec,perception],MODULE_ID:'test',TOKEN_HUD_STEALTHY_PRIVACY_FLAG:'stealthyRollPrivacy',tokenHudStealthyRuntime:()=>runtime,tokenHudSameActor:(x,y)=>x===y};
  const f=new Function(...Object.keys(env),source+'\nreturn {tokenHudStealthyPrivacyDocument,tokenHudStealthyRollPrivacy,tokenHudStealthyValueMasked,setTokenHudStealthyRollPrivacy,clearTokenHudStealthyRollPrivacy};')(...Object.values(env));
  let n=0;const eq=(x,y)=>{assert.deepEqual(x,y);n++;};
  const secret={restricted:true,visibleUserIds:['gm'],messageId:'m'}, pub={restricted:false,messageId:'p'};
  eq(f.tokenHudStealthyPrivacyDocument(actor,'stealth',a)===a.document,true);
  eq(f.tokenHudStealthyPrivacyDocument(actor,'perception',a)===actor,true);
  eq(f.tokenHudStealthyPrivacyDocument(other,'stealth',a)===other,true);
  a.bank={effect:{}};eq(f.tokenHudStealthyPrivacyDocument(actor,'stealth',a)===actor,true);a.bank=null;
  await f.setTokenHudStealthyRollPrivacy(actor,'stealth',secret,a);
  eq(f.tokenHudStealthyValueMasked(actor,'stealth',false,a),true);eq(f.tokenHudStealthyValueMasked(actor,'stealth',false,b),false);
  eq(f.tokenHudStealthyValueMasked(actor,'stealth',true,a),false);
  await f.setTokenHudStealthyRollPrivacy(actor,'stealth',pub,b);
  eq(f.tokenHudStealthyRollPrivacy(actor,'stealth',a).messageId,'m');
  eq(f.tokenHudStealthyRollPrivacy(actor,'stealth',b).messageId,'p');
  await f.setTokenHudStealthyRollPrivacy(actor,'perception',secret,a);
  eq(f.tokenHudStealthyValueMasked(actor,'perception',false,b),true);
  const old=JSON.parse(JSON.stringify(a.document.flags.stealth));
  await f.setTokenHudStealthyRollPrivacy(actor,'stealth',{...secret,messageId:'new'},a);
  await f.clearTokenHudStealthyRollPrivacy(actor,'stealth',a,{doc:a.document,marker:old});
  eq(a.document.flags.stealth.messageId,'new');
  await f.setTokenHudStealthyRollPrivacy(actor,'stealth',pub);
  eq(actor.flags.stealth,undefined);
  await f.setTokenHudStealthyRollPrivacy(actor,'stealth',secret);
  eq(f.tokenHudStealthyValueMasked(actor,'stealth',false,b),true);
  await f.clearTokenHudStealthyRollPrivacy(actor,'stealth',a);
  eq(a.document.flags.stealth,undefined);eq(actor.flags.perception.messageId,'m');eq(b.document.flags.stealth.messageId,'p');
  eq(Object.keys(a.document.writes.at(-1)),['flags.test.stealthyRollPrivacy.-=stealth']);
  game.user.isGM=true;eq(f.tokenHudStealthyValueMasked(actor,'perception',false,b),false);
  return n;
}
const names=['tokenHudStealthyPrivacyDocument','tokenHudStealthyPrivacyOnDocument','tokenHudStealthyRollPrivacy','tokenHudStealthyValueMasked','setTokenHudStealthyRollPrivacy','clearTokenHudStealthyRollPrivacy'];
const source=names.map(name=>{const start=src.search(new RegExp('  (?:async )?function '+name+'\\('));assert.ok(start>=0,name);return src.slice(start,src.indexOf('\n  }',start)+4);}).join('\n');
run(source).then(n=>console.log('PASS Stealthy privacy scope model: '+n+' assertions')).catch(e=>{console.error(e);process.exitCode=1;});
