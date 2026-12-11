'use strict';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const root = path.resolve(__dirname, '..');
const carousel = fs.readFileSync(path.join(root, 'scripts', 'combat-carousel', 'index.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'styles', 'hud.css'), 'utf8');
const ru = JSON.parse(fs.readFileSync(path.join(root, 'lang', 'ru.json'), 'utf8'));
const en = JSON.parse(fs.readFileSync(path.join(root, 'lang', 'en.json'), 'utf8'));

// A genuinely paused timer dims the numeric value while the pause glyph remains a separate overlay.
assert.match(css, /\.dio-combat-carousel-turn-timer\.is-paused \.dio-combat-carousel-turn-timer-value \{[\s\S]*?opacity: \.50;/);
assert.match(css, /\.dio-combat-carousel-turn-timer\.is-paused \.dio-combat-carousel-turn-timer-pause \{[\s\S]*?opacity: \.70;/);

// The end-turn button is rendered only for the current combatant and uses an explicit localized action.
assert.match(carousel, /function endTurnButtonMarkup\(combat, current\)[\s\S]*?if \(!current \|\| !userMayEndCurrentTurn\(combat\)\) return "";/);
assert.match(carousel, /data-carousel-action="end-current-turn"/);
assert.strictEqual(ru.DIOHUD.CombatCarousel.EndTurn, 'Закончить ход');
assert.strictEqual(en.DIOHUD.CombatCarousel.EndTurn, 'End turn');

// Geometry: the circle center is exactly on the lower-right portrait corner and the portrait paints above it.
assert.match(css, /\.dio-combat-carousel-end-turn \{[\s\S]*?right: 0;[\s\S]*?bottom: 0;[\s\S]*?transform: translate\(78%, 78%\);[\s\S]*?z-index: 2;/);
assert.match(css, /\.dio-combat-carousel-portrait \{[\s\S]*?position: relative;[\s\S]*?z-index: 4;/);

// Players may request their own current turn to end, but the active GM revalidates ownership and the exact current-turn key.
assert.match(carousel, /function userMayEndCurrentTurn\(combat, user = game\.user\)[\s\S]*?actor\.testUserPermission\?\.\(user, owner\)/);
assert.match(carousel, /const END_TURN_SOCKET_TYPE = "dio-combat-carousel-end-turn-command";/);
assert.match(carousel, /async function applyEndTurnCommand\(message = \{\}\)[\s\S]*?game\.user\?\.isActiveGM[\s\S]*?message\.key[\s\S]*?userMayEndCurrentTurn\(combat, requester\)[\s\S]*?timerAdvancePending = true[\s\S]*?stepCombatTurn\(combat, 1, carouselSettings\(\)\)/);
assert.match(carousel, /if \(action === "end-current-turn"\)[\s\S]*?String\(combat\?\.combatant\?\.id[\s\S]*?sendEndTurnCommand\(combat\)/);

console.log('PASS: combat carousel paused timer + end-turn control regression checks.');
