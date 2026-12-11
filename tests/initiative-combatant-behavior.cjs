'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'scripts/main.js'), 'utf8');
const start = source.indexOf('async function ensureInitiativeCombatantContext(target)');
const end = source.indexOf('function initiativeEligibleTarget(target)', start);
assert.ok(start >= 0 && end > start);

const created = [];
const updates = [];
const combat = {
  scene: { id: 'scene-1' },
  getCombatantsByToken() { return []; },
  getCombatantsByActor() { return []; },
  async createEmbeddedDocuments(type, entries) {
    assert.equal(type, 'Combatant');
    assert.equal(entries.length, 1);
    const [data] = entries;
    // Reproduce Foundry rejecting a supplied, invalid Combatant image.
    if (Object.hasOwn(data, 'img')) throw new Error('img: does not have a valid file extension');
    created.push(data);
    return [{ name: 'Previously set name', img: 'icons/custom/portrait.webp',
      async update(changes) {
        updates.push(changes);
        if (Object.hasOwn(changes, 'img')) throw new Error('Existing custom artwork replaced');
      } }];
  }
};
const game = { user: { isGM: true }, combat };
const context = vm.createContext({
  game, canvas: { scene: { id: 'scene-1' } },
  tokenDocumentForRemoteRoll: token => token?.document ?? null,
  MODULE_ID: 'dio-combat-hud', console
});
vm.runInContext(`${source.slice(start, end)}\nglobalThis.ensureCombatant = ensureInitiativeCombatantContext;`, context);

(async () => {
  const actor = { id: 'actor-1', name: 'Hero', img: 'portrait-without-extension' };
  const token = { document: {
    id: 'token-1', name: 'Token', parent: { id: 'scene-1' },
    texture: { src: 'tokens/animated-hero.webm' }
  } };
  const tokenCombatant = await context.ensureCombatant({ actor, token });
  assert.ok(tokenCombatant);
  assert.equal(created[0].actorId, 'actor-1');
  assert.equal(created[0].tokenId, 'token-1');
  assert.equal(created[0].sceneId, 'scene-1');
  assert.equal(created[0].name, 'Hero');
  assert.deepEqual(JSON.parse(JSON.stringify(updates[0])), { name: 'Hero' });

  const actorOnly = await context.ensureCombatant({ actor, token: null });
  assert.ok(actorOnly);
  assert.equal(created[1].actorId, 'actor-1');
  assert.equal(created[1].name, 'Hero');
  assert.equal(Object.hasOwn(created[1], 'tokenId'), false);
  assert.deepEqual(JSON.parse(JSON.stringify(updates[1])), { name: 'Hero' });

  game.user.isGM = false;
  assert.equal(await context.ensureCombatant({ actor, token }), null);
  assert.equal(created.length, 2, 'a player must not create a Combatant through this GM path');
  console.log('PASS: initiative-combatant-behavior.cjs');
})().catch(error => { console.error(error); process.exitCode = 1; });
