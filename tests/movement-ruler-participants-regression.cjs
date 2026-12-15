'use strict';

const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const ruler = fs.readFileSync(path.join(root, 'scripts', 'movement-ruler', 'index.js'), 'utf8');

assert.match(ruler, /participantRoutes: new Map\(\)/, 'movement-ruler should keep independent in-progress routes for non-active combat participants');
assert.match(ruler, /function participantTurnRef\(tokenDocument, combat = game\?\.combat\)/, 'participant movement should resolve against the active Combat rather than only combat.combatant');
assert.match(ruler, /function trackedRouteForMovement\(tokenDocument\)/, 'all combat-participant movement should resolve through a shared route selector');
assert.match(ruler, /const route = trackedRouteForMovement\(tokenDocument\)/, 'moveToken should record into the participant route selected for that Token');
assert.doesNotMatch(ruler, /if \(!active \|\| !id \|\| active\.tokenId !== id\) return;/, 'moveToken must not reject every non-current combatant');
assert.match(ruler, /const participant = state\.participantRoutes\.get\(next\.tokenId\)[\s\S]*?participant\?\.key === next\.key[\s\S]*?state\.activeTurn = participant/, 'an off-turn route from the same round should be promoted when that participant becomes active');
assert.match(ruler, /const cached = state\.routes\.get\(id\)[\s\S]*?cached\?\.key === ref\.key \? cloneRoute\(cached, \{ working: true \}\) : ref/, 'movement after a participant has acted should continue its already-recorded same-round route');
assert.match(ruler, /previousRound !== next\.round[\s\S]*?finalizeParticipantRoutes/, 'unfinished participant routes should be finalized on round rollover');
assert.match(ruler, /function canTrackTokenRoute\(tokenDocument\)[\s\S]*?currentSceneTokenDocument\(tokenDocument\)[\s\S]*?tokenDocument\.hidden[\s\S]*?object\.isVisible === true/, 'non-GM route recording must respect semantic Token visibility');
assert.match(ruler, /previousPoint && !samePosition\(previousPoint, points\[0\]\)[\s\S]*?route\.points = \[\][\s\S]*?route\.stops = \[\]/, 'unobserved displacement must not be bridged by a synthetic route segment');
assert.match(ruler, /function routeForToken\(id\)[\s\S]*?state\.participantRoutes\.get\(id\)/, 'hovered participant routes should be readable before that participant becomes active');

console.log('PASS: movement-ruler-participants-regression.cjs');
