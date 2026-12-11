'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const file = path.join(__dirname, '..', 'scripts/compat/dnd5e-summon-import.js');
const source = fs.readFileSync(file, 'utf8').replace('export function ', 'function ');
const context = vm.createContext({console});
vm.runInContext(source + '\nglobalThis.install = installDnd5eSummonImportCompatibility;', context);

const compendium = {documentName:'Actor'};
const imports = [];
const actors = {
  importFromCompendium(pack, id, updateData, options) {
    imports.push({context:this,pack,id,updateData,options});
    if (id === 'shared' && options?.keepId !== false) {
      throw new Error('User Player2 lacks permission to update Actor [shared]');
    }
    return Promise.resolve({id:options?.keepId === false ? `new-${imports.length}` : id});
  }
};
const runtime = {system:{id:'dnd5e',version:'5.3.3'},actors,
  packs:new Map([['dnd5e.summons',compendium]])};
const original = actors.importFromCompendium;
assert.throws(()=>original.call(actors,compendium,'shared',{},{}),/lacks permission/,
  'reproduction: reusing a compendium ID updates someone else\'s Actor');
assert.equal(context.install(runtime),true);
assert.equal(context.install(runtime),true,'ready hook is safe if invoked again');
assert.notEqual(actors.importFromCompendium,original);

(async()=>{
  const result = await actors.importFromCompendium(compendium,'shared',
    {'flags.dnd5e.isAutoImported':true}, {keepId:true,controlObject:false});
  assert.match(result.id,/^new-/,'summons receive unique World Actor IDs');
  assert.equal(imports.at(-1).context,actors,'original collection context preserved');
  assert.equal(imports.at(-1).options.keepId,false);
  assert.equal(imports.at(-1).options.controlObject,false,'other options preserved');

  await actors.importFromCompendium('dnd5e.summons','shared',
    {flags:{dnd5e:{isAutoImported:true}}},{});
  assert.equal(imports.at(-1).options.keepId,false,'pack key and nested flags supported');

  assert.throws(()=>actors.importFromCompendium(compendium,'shared',{},{}),/lacks permission/,
    'ordinary imports retain their normal behavior');
  assert.throws(()=>actors.importFromCompendium({documentName:'Item'},'shared',
    {'flags.dnd5e.isAutoImported':true},{}),/lacks permission/,
    'the compatibility does not alter Item imports');

  const future = {system:{id:'dnd5e',version:'6.0.0'},actors:{importFromCompendium(){}}};
  assert.equal(context.install(future),false,'a newer system uses its native fix');
  assert.equal(future.actors.importFromCompendium._dioSummonImportCompatibility,undefined);
  console.log('PASS: only DnD5e 5.3.3 summoning auto-import receives a new World Actor ID');
})().catch(error=>{console.error(error);process.exitCode=1});
