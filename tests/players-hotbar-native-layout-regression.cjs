'use strict';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const read = (...parts) => fs.readFileSync(path.join(root, ...parts), 'utf8');
const main = read('scripts', 'main.js');
const mainHud = read('scripts', 'main-hud', 'index.js');
const dock = read('scripts', 'main-hud', 'native-interface-dock.js');
const css = read('styles', 'hud.css');

// Keep Core roots, transitions, buttons, action dispatch and CSS ancestry.
assert.match(mainHud, /createNativeInterfaceDock\(/);
assert.match(dock, /appElement\("players"\)/);
assert.doesNotMatch(dock, /set\([^\n]*"(?:transform|translate|transition|overflow|background|border|color|font)"/);
assert.doesNotMatch(css, /#players[^\n{]*\{[^}]*overflow\s*:/s);

// The former external d20 buttons are gone. A left click on a native Foundry
// user row opens the same actor picker directly from that row.
assert.doesNotMatch(main, /dio-hud-player-actor-button|dio-hud-players-controls-layer|fa-dice-d20[^\n]*player/);
assert.doesNotMatch(css, /dio-hud-player-actor-button|dio-hud-players-controls-layer/);
assert.match(main, /root\.addEventListener\("click", playersActorButtonsState\.clickHandler, true\)/);
assert.match(main, /const marker = target\.closest\?\.\("\[data-user-id\], \[data-user\]"\)/);
assert.match(main, /openPlayerActorPicker\(row, userId\)/);
assert.match(main, /playerActorPickerState\.anchor = anchor/);
assert.match(main, /positionPlayerActorTiles\(overlay, anchor\)/);

// No detached controls, clones or intercepted native click actions.
assert.match(dock, /hotbar\.querySelector\(/);
assert.doesNotMatch(dock, /cloneNode\(|createElement\(|addEventListener\("click"|handler\.call\(/);
assert.match(dock, /set\(child, "display", "none"\)/);
assert.match(dock, /nextLeft = hotbarRect\.right \+ controlsGap/);
assert.match(dock, /positionAt\(state\.players, nextLeft, bottom\)/);
assert.match(dock, /restoreVisibility\(state\.hotbar\)/);
assert.match(dock, /new ResizeObserver\(\(\) => \{\s*if \(state\.observer === observer\) queue\(\);/);
assert.match(dock, /for \(const element of \[\.\.\.state\.styles\.keys\(\)\]\) restore\(element\)/);
assert.doesNotMatch(css, /dio-hud-native-hotbar-dock/);

// The bottom hex row follows the clicked row even for multi-row actor grids.
const positionTilesSource = main.match(/function positionPlayerActorTiles\(overlay, button\) \{[\s\S]*?\n\}/)?.[0];
assert.ok(positionTilesSource);
const positionTiles = vm.runInNewContext(`(${positionTilesSource})`, { Math });
const tiles = Array.from({ length: 9 }, (_, index) => ({ dataset: { index }, style: {} }));
const overlay = { querySelectorAll: () => tiles, querySelector: () => null };
const row = { isConnected: true, getBoundingClientRect: () => ({ right: 420, top: 130, height: 32 }) };
positionTiles(overlay, row);
assert.equal(Number.parseInt(tiles[0].style.top, 10) + 24, 146);
assert.equal(tiles[4].style.top, '83px');
assert.equal(tiles[8].style.top, '44px');

// Near the viewport edges preserve the honeycomb spacing but shift the grid
// as one unit. Test the actual geometry function, not an independent formula.
const edgeTiles = Array.from({ length: 20 }, (_, index) => ({ dataset: { index }, style: {} }));
const edgeOverlay = {
  ownerDocument: { documentElement: { clientWidth: 1024, clientHeight: 768 } },
  querySelectorAll: () => edgeTiles, querySelector: () => null
};
for (const rect of [{ left: 820, right: 1000, top: 500, height: 32 },
                    { left: 100, right: 280, top: 12, height: 32 },
                    { left: 820, right: 1000, top: 12, height: 32 }]) {
  positionTiles(edgeOverlay, { isConnected: true, getBoundingClientRect: () => rect });
  for (const tile of edgeTiles) {
    const x = parseInt(tile.style.left, 10), y = parseInt(tile.style.top, 10);
    assert.ok(x >= 0 && x + 48 <= 1024 && y >= 0 && y + 48 <= 768);
  }
  assert.equal(parseInt(edgeTiles[0].style.top, 10) - parseInt(edgeTiles[4].style.top, 10), 39);
}

// Losing the Dio HUD restores both native applications immediately.
assert.match(mainHud, /if \(!root\) \{\s*nativeInterfaceDock\.clear\(\);/);

console.log('PASS: players-hotbar-native-layout-regression.cjs');
