'use strict';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');

const root = path.resolve(__dirname, '..');
const carouselPath = path.join(root, 'scripts', 'combat-carousel', 'index.js');
const carousel = fs.readFileSync(carouselPath, 'utf8');
const main = fs.readFileSync(path.join(root, 'scripts', 'main.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'styles', 'hud.css'), 'utf8');
const ru = JSON.parse(fs.readFileSync(path.join(root, 'lang', 'ru.json'), 'utf8'));

// Standard action economy is owned by the carousel and synchronized through Combatant flags.
assert.match(carousel, /const ACTION_ECONOMY_FLAG = "combatCarouselActionEconomy";/);
assert.match(carousel, /const ACTION_ECONOMY_SOCKET_TYPE = "dio-combat-carousel-action-economy-command";/);
assert.match(carousel, /function actionEconomyKindForActivity\(activity\)[\s\S]*?raw === "action"[\s\S]*?raw === "bonus"[\s\S]*?raw === "reaction"/);
assert.match(carousel, /combatant\.update\(\{ \[`flags\.\$\{moduleId\}\.\$\{ACTION_ECONOMY_FLAG\}`\]: next \}/);
assert.match(carousel, /function resetCurrentActionEconomy\(combat\)[\s\S]*?actionEconomyDefault\(key, state\)/);
assert.match(carousel, /function onUpdateCombat\(combat, changes = \{\}\)[\s\S]*?\["round", "turn", "active", "scene", "started"\]/);
assert.match(main, /combatCarousel\?\.onUpdateCombat\?\.\(combat, changes\)/);
assert.match(main, /Hooks\.on\("dnd5e\.postUseActivity", \(activity, usageConfig, results\) => \{[\s\S]*?combatCarousel\?\.onActivityUsed\?\.\(activity, usageConfig, results\)[\s\S]*?handleActivityAreaLifecycle/);

// The three resources render in a centered row over every live combatant portrait.
assert.match(carousel, /function actionEconomyMarkup\(combatant, combat\)/);
assert.match(carousel, /dio-combat-carousel-action-economy/);
assert.match(carousel, /snapshotMarkup[\s\S]*?actionEconomyMarkup\(liveCombatant, combat\)[\s\S]*?legendaryResourcesMarkup\(liveCombatant\)/, 'historical portrait copies must keep the same live resource ornaments as their existing HP\/AC overlay');
assert.match(carousel, /fa-solid fa-dice-d20/);
assert.match(carousel, /class="dio-combat-carousel-economy-svg" viewBox="0 0 100 100"/);
assert.match(css, /\.dio-combat-carousel-action-economy \{[\s\S]*?left: 50%;[\s\S]*?top: 0;[\s\S]*?translate\(-50%, calc\(-100% - 4px\)\)/);
assert.match(css, /\.dio-combat-carousel-economy-icon\.is-action \{ color: #BB8140; \}/);
assert.match(css, /\.dio-combat-carousel-economy-icon\.is-bonus \{ color: #6CB063; \}/);
assert.match(css, /\.dio-combat-carousel-economy-icon\.is-reaction \{ color: #7982F0; \}/);
assert.match(css, /\.dio-combat-carousel-economy-icon\.is-spent \{[\s\S]*?color: #8b8b8b;[\s\S]*?opacity: \.38/);
assert.match(css, /\.dio-combat-carousel-economy-svg path \{[\s\S]*?fill: currentColor/);

// Legendary action/resistance resources reuse the established actor resource model and flank the card vertically.
assert.match(carousel, /function legendaryResourceData\(actor\)[\s\S]*?key: "legact"[\s\S]*?icon: "fa-dragon"[\s\S]*?key: "legres"[\s\S]*?icon: "fa-shield-halved"/);
assert.match(carousel, /Number\(resource\?\.value\)[\s\S]*?max - Number\(resource\?\.spent/);
assert.match(css, /\.dio-combat-carousel-legendary-rail\.is-actions \{[\s\S]*?left: 0;[\s\S]*?translate\(-50%, -50%\)/);
assert.match(css, /\.dio-combat-carousel-legendary-rail\.is-resistances \{[\s\S]*?right: 0;[\s\S]*?translate\(50%, -50%\)/);
assert.match(main, /const legendaryResourceChanged = \["system\.resources\.legact", "system\.resources\.legres"\]/);
assert.match(main, /changedActorKeys\.some\(key => key === "system\.resources" \|\| key === prefix \|\| key\.startsWith\(`\$\{prefix\}\.`\)\)/, 'flattened Foundry resource updates must refresh the carousel too');

assert.strictEqual(ru.DIOHUD.CombatCarousel.ActionEconomy.Action, 'Действие');
assert.strictEqual(ru.DIOHUD.CombatCarousel.ActionEconomy.Bonus, 'Бонусное действие');
assert.strictEqual(ru.DIOHUD.CombatCarousel.ActionEconomy.Reaction, 'Реакция');

(async () => {
  // Behavior smoke-test: a successful DnD5e activity use spends the corresponding
  // Combatant flag and a new own turn restores all three resources.
  const gm = { id: 'gm', isGM: true, isActiveGM: true, active: true };
  const users = new Map([[gm.id, gm]]);
  users.activeGM = gm;
  const actor = {
    id: 'actor-1',
    system: { attributes: { hp: { value: 10, max: 10, temp: 0 }, ac: { value: 12 } }, resources: {} },
    testUserPermission: () => true
  };
  const combatant = {
    id: 'combatant-1', actor, actorId: actor.id, tokenId: 'token-1', flags: {},
    getFlag(moduleId, key) { return this.flags?.[moduleId]?.[key]; },
    async update(changes) {
      await new Promise(resolve => setTimeout(resolve, 5));
      for (const [key, value] of Object.entries(changes)) {
        const match = key.match(/^flags\.([^.]+)\.([^.]+)$/);
        if (!match) continue;
        this.flags[match[1]] ??= {};
        this.flags[match[1]][match[2]] = JSON.parse(JSON.stringify(value));
      }
    }
  };
  const combatants = new Map([[combatant.id, combatant]]);
  const combat = {
    id: 'combat-1', started: true, round: 1, turn: 0, combatant,
    combatants, turns: [combatant], scene: { id: 'scene-1', tokens: new Map() }
  };
  const combats = new Map([[combat.id, combat]]);
  global.game = {
    user: gm, users, combat, combats,
    i18n: { localize: key => key, format: key => key },
    settings: { get: () => undefined },
    socket: { emit() {}, on() {} },
    time: { serverTime: Date.now() }
  };
  global.canvas = { scene: { id: 'scene-1' }, tokens: { controlled: [] } };
  global.CONST = { DOCUMENT_OWNERSHIP_LEVELS: { LIMITED: 1, OWNER: 3 } };
  let id = 0;
  global.foundry = { utils: { randomID: () => String(++id).padStart(16, '0') } };

  const moduleUrl = `${pathToFileURL(carouselPath).href}?resource-test=${Date.now()}`;
  const { createCombatCarouselSubsystem } = await import(moduleUrl);
  const subsystem = createCombatCarouselSubsystem({ moduleId: 'dio-combat-hud', coreUIScale: () => 1, resourceStyle: () => ({}) });
  const settle = (ms = 25) => new Promise(resolve => setTimeout(resolve, ms));

  const firstUsage = {}, firstResult = {};
  assert.equal(subsystem.onActivityUsed({ activation: { type: 'action' }, actor }, firstUsage, firstResult), true);
  assert.equal(subsystem.onActivityUsed({ activation: { type: 'action' }, actor }, firstUsage, firstResult), false);
  await settle();
  assert.equal(combatant.flags['dio-combat-hud'].combatCarouselActionEconomy.action, true);
  assert.equal(combatant.flags['dio-combat-hud'].combatCarouselActionEconomy.bonus, false);

  // Deliberately issue two updates without waiting. The subsystem serializes
  // Combatant flag writes so one spent resource cannot overwrite the other.
  assert.equal(subsystem.onActivityUsed({ activation: { type: 'bonus' }, actor }), true);
  assert.equal(subsystem.onActivityUsed({ activation: { type: 'reaction' }, actor }), true);
  await settle(40);
  const spent = combatant.flags['dio-combat-hud'].combatCarouselActionEconomy;
  assert.equal(spent.action, true);
  assert.equal(spent.bonus, true);
  assert.equal(spent.reaction, true);

  combat.round = 2;
  subsystem.onUpdateCombat(combat, { round: 2 });
  await settle();
  const reset = combatant.flags['dio-combat-hud'].combatCarouselActionEconomy;
  assert.equal(reset.action, false);
  assert.equal(reset.bonus, false);
  assert.equal(reset.reaction, false);
  assert.equal(reset.resetKey, 'combat-1:2:0:combatant-1');

  console.log('PASS: combat carousel action/bonus/reaction + legendary resource regression checks.');
})().catch(error => { console.error(error); process.exitCode = 1; });
