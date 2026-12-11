'use strict';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const root = path.resolve(__dirname, '..');
const ruler = fs.readFileSync(path.join(root, 'scripts', 'movement-ruler', 'index.js'), 'utf8');

// Foundry's InterfaceCanvasGroup is token-masked. Dio must use the public
// overlay group and project scene coordinates into it so route lines/readouts
// render above Token artwork while retaining scene zoom semantics.
assert.match(ruler, /function rulerRenderParent\(\)[\s\S]*?canvas\?\.overlay\?\.addChild/);
assert.match(ruler, /function sceneProjection\(parent\)[\s\S]*?stage\.toGlobal[\s\S]*?parent\.toLocal/);
assert.match(ruler, /const segments = pathToGraphics\(graphics, route\.points, color, projection\)/);
assert.match(ruler, /renderStops\(container, graphics, route\.stops, color, route\.points, segments, projection\)/);

// Text uses a true PIXI v8 glyph stroke. Image icons must not fake an outline
// by scaling one black sprite larger behind the white icon.
assert.match(ruler, /stroke:\s*\{\s*color:\s*0x000000,\s*width:\s*outlineWidth \* 2,\s*join:\s*"round"\s*\}/);
assert.doesNotMatch(ruler, /silhouette\.width\s*=\s*iconSize \+ outline \* 2/);
assert.match(ruler, /const samples = 20;[\s\S]*?Math\.cos\(angle\) \* outline[\s\S]*?Math\.sin\(angle\) \* outline/);

// Newest segment is strongest and each preceding segment adds exactly 20
// percentage points of transparency, with a 20% opacity floor. The stop node
// and its icon/text group inherit the same fade as the ray which reaches it.
assert.match(ruler, /function segmentFadeFactor\(index, count\)[\s\S]*?Math\.max\(0\.2, 1 - \(distanceFromNewest \* 0\.2\)\)/);
assert.match(ruler, /function stopFadeFactor\(stop, points, segments\)[\s\S]*?return segmentFadeFactor\(segmentIndex, segments\.length\)/);
assert.match(ruler, /alpha:\s*alpha \* fade/);
assert.match(ruler, /drawStopCircle\(graphics, stop, radius, color, 2 \* sceneScale, fade\)/);
assert.match(ruler, /labelGroup\.alpha = fade/);
assert.match(ruler, /strokeRouteSegments\(graphics, segments, \{ width: 8 \* scale, color: 0x000000, alpha: 0\.52 \}\)/);
assert.match(ruler, /strokeRouteSegments\(graphics, segments, \{ width: 4 \* scale, color, alpha: 0\.92 \}\)/);

// Overlay presentation must never participate in pointer hit testing. In PIXI
// v8 setting interactive=false after eventMode=none would downgrade it back to
// passive mode, so the helper deliberately applies eventMode=none last and also
// contributes zero measured bounds to OverlayCanvasGroup.
assert.match(ruler, /function configurePassiveRulerContainer\(container, name\)[\s\S]*?container\.interactive = false;[\s\S]*?container\.eventMode = "none";[\s\S]*?container\.interactiveChildren = false/);
assert.match(ruler, /container\.boundsArea = new Rectangle\(0, 0, 0, 0\)/);
assert.match(ruler, /configurePassiveRulerContainer\(new Container\(\), "dio-live-drag-ruler"\)/);
assert.match(ruler, /configurePassiveRulerContainer\(new Container\(\), "dio-traveled-path"\)/);

console.log('PASS: movement-ruler-visual-regression.cjs');
