'use strict';
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
(async () => {
  const source = fs.readFileSync(path.join(__dirname,'../scripts/activity-execution/policy.js'),'utf8');
  const api = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
const { ACTIVITY_POLICY_DEFAULTS: defaults, ACTIVITY_POLICY_MODES: modes, normalizeActivityPolicies: normalize, evaluateActivityPolicies: evaluate } = api;
const fact = (category, state = 'violation', subject = 'actor.a', code = 'restriction') =>
  ({ category, code, subject, state });
const check = (facts, options = {}) => evaluate({ facts, gmAvailable: true, ...options });
assert.deepEqual(defaults, { actionEconomy:'none', spellSlots:'gm', spellPoints:'gm', charges:'gm', materials:'gm', preparation:'warn', conditions:'warn', range:'warn' });
assert.deepEqual(normalize(), defaults);
assert.deepEqual(normalize(null), defaults);
assert.deepEqual(modes, ['none','warn','gm']);
assert.equal(Object.isFrozen(defaults), true);
assert.equal(Object.isFrozen(modes), true);
assert.equal(normalize({charges:'unsupported'}).charges,'gm');
assert.equal(normalize({charges:false}).charges,'gm');
assert.equal(normalize(Object.create({charges:'none'})).charges,'gm');
assert.equal(Object.hasOwn(normalize(JSON.parse('{"__proto__":{"charges":"none"},"other":"gm"}')),'other'),false);
for (const category of Object.keys(defaults)) {
  for (const mode of modes) {
    const policies = { [category]:mode };
    const f = fact(category);
    const player = check([f],{policies});
    assert.equal(player.decision, mode==='gm'?'request':mode);
    assert.deepEqual(player.approvals, mode==='gm'?[f]:[]);
    assert.deepEqual(player.warnings, mode==='warn'?[f]:[]);
    const gm = check([f],{policies,isGM:true,gmAvailable:false});
    assert.equal(gm.decision,mode==='none'?'none':'warn');
    assert.deepEqual(gm.approvals,[]);
    const offline = check([f],{policies,gmAvailable:false});
    assert.equal(offline.decision,mode==='gm'?'unavailable':mode);
    for(const state of ['clear','unknown']) {
      const row = check([fact(category,state)],{policies});
      assert.equal(row.decision,'none');
      assert.equal(row.unknown.length,state==='unknown'&&mode!=='none'?1:0);
    }
  }
}
const ch=fact('charges','violation','item.a'), ch2=fact('charges','violation','item.b');
const range=fact('range','violation','token.z');
const slots=fact('spellSlots','violation','spell3');
const points=fact('spellPoints','violation','item.sp');
const input=Object.freeze([Object.freeze(ch),ch,ch2,range,slots,points,fact('conditions','unknown'),fact('preparation','clear')]);
const mixed=check(input);
assert.equal(mixed.decision,'request');
assert.deepEqual(mixed.approvals,[ch,ch2,slots,points]);
assert.deepEqual(mixed.warnings,[range]);
assert.equal(mixed.unknown.length,1);
assert.deepEqual(check(input,{gmAvailable:false}).approvals,mixed.approvals);
assert.equal(check(input,{gmAvailable:'true'}).decision,'unavailable');
assert.equal(check(input,{isGM:'true'}).decision,'request');
assert.equal(check(input,{isGM:true}).warnings.length,5);
assert.equal(check(input,{policies:{spellSlots:'none',spellPoints:'warn'}}).approvals.length,2);
assert.equal(check([ch,{...ch,state:'clear'},ch]).decision,'none');
assert.equal(check([ch,{...ch,state:'unknown'}]).unknown[0].state,'unknown');
assert.equal(check([{...ch,state:'unknown'},ch]).decision,'none');
assert.equal(check([{...ch,state:'clear'},ch,ch]).unknown.length,1);
assert.equal(ch.state,'violation');
assert.equal(check([{...ch,detail:'untrusted extra'}]).approvals[0].detail,undefined);
assert.equal(check([null,{},fact('constructor'),fact('toString'),fact('charges','maybe'),fact('charges','violation',''),{...ch,code:''}]).decision,'none');
assert.deepEqual(evaluate(),{decision:'none',warnings:[],approvals:[],unknown:[]});
assert.equal(check({}).decision,'none');
assert.equal(check([ch],{policies:{charges:'none'}}).unknown.length,0);

  console.log('PASS: independent activity policies, all categories/modes, GM/offline, confirmed facts and grouped reasons');
})().catch(error => { console.error(error); process.exitCode = 1; });
