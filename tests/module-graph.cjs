'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');

// Link with the actual JS parser, without evaluating Foundry runtime code.
// This also checks re-exports, named exports and circular imports.
async function verifyGraph(sources, entries) {
  const modules = new Map([...sources].map(([name, source]) => [name,
    new vm.SourceTextModule(source, { identifier: name })]));
  function resolve(specifier, origin) {
    assert.match(specifier, /^\.\.?\//, `Non-relative module dependency: ${origin} -> ${specifier}`);
    const name = path.posix.normalize(path.posix.join(path.posix.dirname(origin), specifier));
    assert.ok(modules.has(name), `Missing module dependency: ${origin} -> ${specifier}`);
    return name;
  }
  const edges = new Map([...modules].map(([name, module]) => [name,
    module.dependencySpecifiers.map(specifier => resolve(specifier, name))]));
  const reachable = new Set();
  function visit(name) {
    assert.ok(modules.has(name), `Missing manifest module: ${name}`);
    if (reachable.has(name)) return;
    reachable.add(name);
    for (const dependency of edges.get(name)) visit(dependency);
  }
  entries.forEach(visit);
  for (const module of modules.values()) {
    if (module.status === 'unlinked') {
      await module.link((specifier, importer) => modules.get(resolve(specifier, importer.identifier)));
    }
    assert.equal(module.status, 'linked', `Unexpected module status: ${module.identifier}`);
  }
  return { reachable, unreachable: [...modules.keys()].filter(name => !reachable.has(name)).sort(),
    edges: [...edges.values()].reduce((sum, dependencies) => sum + dependencies.length, 0) };
}

async function selfTest() {
  const sources = new Map([
    ['scripts/main.js', 'import { x } from "./a.js"; export const y = x;'],
    ['scripts/a.js', 'export { x } from "./b.js";'],
    ['scripts/b.js', 'import "./main.js"; export const x = 1;'],
    ['scripts/compat.js', 'export { x } from "./a.js";']
  ]);
  const result = await verifyGraph(sources, ['scripts/main.js']);
  assert.equal(result.reachable.size, 3);
  assert.deepEqual(result.unreachable, ['scripts/compat.js']);
  assert.equal(result.edges, 4);
  const changed = code => new Map([...sources, ['scripts/a.js', code]]);
  await assert.rejects(() => verifyGraph(changed('import "./missing.js";'), ['scripts/main.js']), /Missing module dependency/);
  await assert.rejects(() => verifyGraph(changed('export { missing as x } from "./b.js";'), ['scripts/main.js']), /does not provide an export/);
  await assert.rejects(() => verifyGraph(changed('export { x } from "./B.js";'), ['scripts/main.js']), /Missing module dependency/);
  await assert.rejects(() => verifyGraph(changed('import "node:fs";'), ['scripts/main.js']), /Non-relative module dependency/);
  await assert.rejects(() => verifyGraph(sources, ['scripts/missing.js']), /Missing manifest module/);
  console.log('PASS: module graph self-test (8 assertions)');
}

async function run() {
  await selfTest();
  const root = path.resolve(process.argv[2] ?? path.join(__dirname, '..'));
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'module.json'), 'utf8'));
  const sources = new Map();
  function scan(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) scan(file);
      else if (entry.isFile() && file.endsWith('.js')) {
        sources.set(path.relative(root, file).split(path.sep).join('/'), fs.readFileSync(file, 'utf8'));
      }
    }
  }
  scan(path.join(root, 'scripts'));
  assert.ok(sources.size, 'No runtime modules');
  const result = await verifyGraph(sources, manifest.esmodules);
  console.log(`PASS: linked ${sources.size} JS modules, ${result.edges} static dependencies, ${result.reachable.size} manifest-reachable`);
  // Compatibility adapters and gated development probes may be retained even
  // when not reachable from manifest roots. Report, do not delete or enable.
  console.log(`Not statically reachable (${result.unreachable.length}): ${result.unreachable.join(', ') || 'none'}`);
}

run().catch(error => { console.error(error); process.exitCode = 1; });
