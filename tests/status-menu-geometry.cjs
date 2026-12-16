'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
function run(main, hud, assert) {
  const match = main.match(/^function syncStatusMenuGeometry\([^]*?^\}/m);
  assert.ok(match);
  const viewport = { clientWidth: 800, clientHeight: 600 };
  const rect = { left: 12, top: 34, width: 550, height: 550 };
  let x = 420, y = 115, height = 450, width = 297.5, writes = 0;
  const style = new Proxy({}, { set(target, key, value) { writes++; target[key] = value; return true; } });
  const parent = { offsetWidth: 440, offsetHeight: 440, getBoundingClientRect: () => rect };
  const menu = { offsetParent: parent, ownerDocument: { documentElement: viewport }, style,
    getBoundingClientRect: () => ({ height, width }) };
  const root = { querySelector: () => menu };
  const api = new Function('statusMenuAnchorPoint', 'getComputedStyle', match[0] + '\nreturn syncStatusMenuGeometry;')(
    () => ({x: 220, y: 18}), () => ({ getPropertyValue: key => key.endsWith('-x') ? x+'px' : y+'px' }));
  api(root);
  assert.equal(style.maxHeight, '360px');
  assert.equal(Number.parseFloat(style.left)*1.25 + rect.left, 498.5);
  assert.equal(Number.parseFloat(style.top)*1.25 + rect.top, 454);
  const firstWrites = writes;
  api(root);
  assert.equal(writes, firstWrites);
  x=100;y=250;height=100;width=238;
  api(root);
  assert.equal(Number.parseFloat(style.left)*1.25 + rect.left, 137);
  assert.equal(Number.parseFloat(style.top)*1.25 + rect.top, 346.5);
  viewport.clientHeight=400;height=392;
  api(root);
  assert.equal(style.maxHeight, '313.6px');
  assert.equal(Number.parseFloat(style.top)*1.25 + rect.top, 396);
  api({querySelector:()=>null});
  assert.equal((hud.match(/syncStatusMenuGeometry\(root\)/g) ?? []).length, 2);
  assert.match(main, /syncRollPopoverGeometry\(root\);\s*syncStatusMenuGeometry\(root\);/);
}
const root=path.resolve(__dirname,'..');
run(fs.readFileSync(path.join(root,'scripts/main.js'),'utf8'),fs.readFileSync(path.join(root,'scripts/main-hud/index.js'),'utf8'),assert);
console.log('PASS: status menu geometry and wiring');
