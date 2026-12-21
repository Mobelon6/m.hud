'use strict';

// Consolidated regression suite: compatibility-regression.cjs
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { loadRuntimeSource } = require('./load-runtime-source.cjs');

// ---- foundry-14-368-dnd5e-5-3-3-regression.cjs ----
{

const root = path.resolve(__dirname, "..");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "module.json"), "utf8"));
const main = loadRuntimeSource(root);
const mainHud = fs.readFileSync(path.join(root, "scripts", "main-hud", "index.js"), "utf8");

assert.strictEqual(manifest.compatibility.minimum, "14");
assert.strictEqual(manifest.compatibility.verified, "14.368");

const dnd5e = manifest.relationships.systems.find(system => system.id === "dnd5e");
assert.ok(dnd5e, "DnD5e relationship must remain declared");
assert.strictEqual(dnd5e.compatibility.minimum, "5.3.3");
assert.strictEqual(dnd5e.compatibility.verified, "6.0.5");
assert.strictEqual(dnd5e.compatibility.maximum, "6.1.2");

// Preserve the DnD5e 5.3.3 exhaustion contract used by the 0.2.399 baseline.
assert.match(main, /await actor\.update\(\{ "system\.attributes\.exhaustion": safeLevel \}\)/);
assert.doesNotMatch(main, /toggleStatusEffect\("exhaustion", \{ levels: delta \}\)/);

// DnD5e 5.3.3 canonical item/activity fields.
assert.match(mainHud, /entry\.activity\?\.description\?\.chatFlavor/);
assert.match(mainHud, /CONFIG\.DND5E\?\.weaponTypes\?\.\[item\.system\?\.type\?\.value\]/);
assert.match(mainHud, /CONFIG\.DND5E\?\.itemProperties\?\.\[property\]/);
assert.match(mainHud, /CONFIG\.DND5E\?\.consumableTypes\?\.\[item\.system\?\.type\?\.value\]/);
assert.doesNotMatch(mainHud, /CONFIG\.DND5E\?\.weaponProperties/);
assert.doesNotMatch(mainHud, /item\.system\?\.weaponType/);
assert.doesNotMatch(mainHud, /item\.system\?\.consumableType/);

// Foundry V14 native ActiveEffectRegistry integration remains the 0.2.399 implementation.
assert.match(main, /globalThis\.ActiveEffect\?\.registry \?\? CONFIG\.ActiveEffect\?\.documentClass\?\.registry/);
assert.doesNotMatch(main, /CONFIG\.ActiveEffect\.expiryAction\s*=/);
assert.match(main, /effect\.updateDuration\?\.\(\{ combat: game\.combat \}\)/);
}

console.log('PASS: compatibility-regression.cjs');
