'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const vm = require('node:vm');
const { loadRuntimeSource } = require('./load-runtime-source.cjs');

const main = loadRuntimeSource(path.resolve(__dirname, '..'));
const calls = [];
const context = vm.createContext({
  console, structuredClone,
  CONFIG: { DND5E: {
    activityActivationTypes: Object.fromEntries(['action', 'bonus', 'reaction', 'special', 'minute', 'hour', 'day', 'legendary', 'mythic', 'lair', 'crew', 'custom'].map(type => [type, { label: type }])),
    abilityActivationTypes: { none: 'None', minute: 'Minute' }
  } },
  Hooks: { once() {}, on() {} },
  window: { addEventListener() {} },
  ui: { notifications: { warn() {} } },
  game: { i18n: { lang: 'en', localize: key => key }, settings: { get() {} }, user: { id: 'u1' }, actors: new Map() }
});
vm.runInContext(`${main}\nrunHudUse = async (kind, callback, options) => { globalThis.activityCalls.push({ kind, activity: options?.activity }); await globalThis.beforeActivityCallback?.(); return callback(); };\nglobalThis.testActivity = { executableCandidates, resolvedActionSlots, spellEntries, resourceCandidates, pinnedEntry, renderImageButton, executeEntry, useResourceItem, useEquipmentItem, activationTypeLabel };`, context);
context.activityCalls = calls;
const hud = context.testActivity;

function item(id, type, activation, activities, extra = {}) {
  return {
    id, type, name: id, img: `${id}.webp`, isOwner: true,
    system: { activation: { type: activation }, ...extra },
    activities: new Map(activities.map(activity => [activity.id, activity]))
  };
}
function activity(id, type, extra = {}) {
  return { id, activation: type === null ? {} : { type },
    async use() { calls.push({ used: id }); }, ...extra };
}
const minuteSpell = item('minute-spell', 'spell', 'minute', [activity('cast-minute', 'minute')], { level: 2, preparation: { mode: 'prepared', prepared: true } });
const inheritedSpell = item('inherited-spell', 'spell', 'hour', [activity('cast-inherited', '')], { level: 3, preparation: { mode: 'prepared', prepared: true } });
const multiSpell = item('multi-spell', 'spell', 'action', [activity('cast-action', 'action'), activity('cast-hour', 'hour')], { level: 2, preparation: { mode: 'prepared', prepared: true } });
const minuteFeat = item('minute-feat', 'feat', 'minute', [activity('feat-minute', 'minute')]);
const legendaryFeat = item('legendary-feat', 'feat', 'legendary', [activity('feat-legendary', 'legendary')]);
const customFeat = item('custom-feat', 'feat', 'custom', [activity('feat-custom', 'custom')]);
const passiveFeat = item('passive-feat', 'feat', 'none', [activity('passive', 'none')]);
const bonusFeat = item('bonus-feat', 'feat', 'bonus', [activity('feat-bonus', 'bonus')]);
const reactionFeat = item('reaction-feat', 'feat', 'reaction', [activity('feat-reaction', 'reaction')]);
const resourceFeat = item('resource-feat', 'feat', 'hour', [activity('wrong', 'action'), activity('charge', 'hour', { uses: { max: 3, spent: 1, recovery: [{ period: 'lr' }] } })]);
const itemResource = item('item-resource', 'feat', 'day', [activity('other', 'day')], { uses: { max: 2, spent: 0, recovery: [{ period: 'sr' }] } });
itemResource.use = async () => { calls.push({ used: 'item-resource' }); };
const actor = { id: 'actor', isOwner: true, items: new Map([minuteSpell, inheritedSpell, multiSpell, minuteFeat, legendaryFeat, customFeat, passiveFeat, bonusFeat, reactionFeat, resourceFeat, itemResource].map(entry => [entry.id, entry])) };

context.game.actors.set(actor.id, actor);
(async () => {
  const spells = hud.spellEntries(actor);
  assert.equal(spells.find(entry => entry.itemId === 'minute-spell')?.prepared, true, 'prepared one-minute casting spell appears');
  assert.equal(spells.find(entry => entry.itemId === 'inherited-spell')?.activityId, 'cast-inherited', 'spell activity inherits item casting time');
  assert.equal(spells.find(entry => entry.itemId === 'multi-spell')?.activityId, 'cast-action', 'existing quick activity remains preferred');

  const specials = hud.executableCandidates(actor, { kind: 'special', spells: false });
  assert.ok(specials.some(entry => entry.itemId === 'minute-feat'), 'time-based feat appears in special actions');
  assert.ok(specials.some(entry => entry.itemId === 'legendary-feat'), 'other system activation types appear in special actions');
  assert.ok(specials.some(entry => entry.itemId === 'custom-feat'), 'module-defined activation types remain usable');
  assert.ok(!specials.some(entry => entry.itemId === 'passive-feat'), 'passive feature stays off action panel');
  assert.equal(hud.executableCandidates(actor, { kind: 'bonus', spells: false }).find(entry => entry.itemId === 'bonus-feat')?.activityId, 'feat-bonus');
  assert.equal(hud.executableCandidates(actor, { kind: 'reaction', spells: false }).find(entry => entry.itemId === 'reaction-feat')?.activityId, 'feat-reaction');
  assert.ok(hud.resolvedActionSlots(actor, { actions: { special: [] }, actionExcluded: {}, resources: [] }, 'special').some(entry => entry?.itemId === 'minute-feat'));
  assert.equal(hud.activationTypeLabel('minute', 'special', 1), '1 minute', 'preview preserves the casting time');

  const resources = hud.resourceCandidates(actor);
  const charge = resources.find(resource => resource.itemId === 'resource-feat');
  assert.equal(charge?.activityId, 'charge', 'resource stays available regardless of its activation type');
  assert.equal(hud.pinnedEntry(actor, 'resource-feat:charge', 'special').activityId, 'charge');
  const spellButton = hud.renderImageButton({ entry: spells.find(entry => entry.itemId === 'minute-spell'), type: 'spell', index: 0 });
  assert.match(spellButton, /data-key="minute-spell"/);
  assert.match(spellButton, /data-preview-key="minute-spell:cast-minute"/);
  assert.equal(hud.pinnedEntry(actor, 'multi-spell:cast-hour', 'special').activityId, 'cast-hour', 'explicit Activity identity wins over the first Item activity');
  await hud.executeEntry(actor, 'minute-spell:cast-minute', 'special');
  assert.equal(calls.at(-1).used, 'cast-minute');

  // A stale exact Activity key is not permission to choose a different use.
  const staleItem = item('stale-activity', 'feat', 'action', [activity('other-action', 'action')]);
  staleItem.use = async () => { calls.push({ used: 'unexpected-chooser' }); };
  actor.items.set(staleItem.id, staleItem);
  const usesBefore = () => calls.filter(call => call.used).length;
  let previousUses = usesBefore();
  await hud.executeEntry(actor, 'stale-activity:removed', 'action');
  assert.equal(usesBefore(), previousUses);
  const oldActivity = staleItem.activities.get('other-action');
  context.beforeActivityCallback = () => staleItem.activities.set('other-action', activity('other-action', 'action'));
  await hud.executeEntry(actor, 'stale-activity:other-action', 'action');
  assert.equal(usesBefore(), previousUses, 'replaced Activity during preflight must not execute');
  staleItem.activities.set('other-action', oldActivity);
  context.beforeActivityCallback = () => { actor.isOwner = false; };
  await hud.executeEntry(actor, 'stale-activity', 'action');
  actor.isOwner = true;
  assert.equal(usesBefore(), previousUses, 'lost permission during preflight blocks callback');
  context.beforeActivityCallback = () => { actor.items.delete(staleItem.id); };
  await hud.executeEntry(actor, 'stale-activity', 'action');
  assert.equal(usesBefore(), previousUses, 'deleted Item during preflight blocks callback');
  delete context.beforeActivityCallback;
  await hud.useResourceItem(actor, charge);
  assert.equal(calls.at(-1).used, 'charge', 'resource click runs the selected activity');
  assert.equal(calls.at(-2).activity.id, 'charge', 'resource targeting receives that activity');
  const itemLevel = resources.find(resource => resource.itemId === 'item-resource');
  assert.equal(itemLevel?.activityId, null);
  await hud.useResourceItem(actor, itemLevel);
  assert.equal(calls.at(-1).used, 'item-resource', 'item-level resources keep their Item.use flow');
  const beforeDenied = calls.length;
  actor.isOwner = false;
  await hud.useResourceItem(actor, charge);
  actor.isOwner = true; resourceFeat.isOwner = false;
  await hud.useResourceItem(actor, charge);
  resourceFeat.isOwner = true;
  context.game.actors.delete(actor.id);
  await hud.useResourceItem(actor, charge);
  context.game.actors.set(actor.id, actor);
  assert.equal(calls.length, beforeDenied, 'resource use rejects revoked Actor/Item ownership and deleted Actor');
  previousUses = usesBefore();
  const oldCharge = resourceFeat.activities.get('charge');
  context.beforeActivityCallback = () => resourceFeat.activities.set('charge', activity('charge', 'hour'));
  await hud.useResourceItem(actor, charge);
  assert.equal(usesBefore(), previousUses, 'resource Activity replacement blocks delayed callback');
  resourceFeat.activities.set('charge', oldCharge);
  context.beforeActivityCallback = () => { actor.isOwner = false; };
  await hud.useResourceItem(actor, itemLevel);
  actor.isOwner = true;
  assert.equal(usesBefore(), previousUses, 'resource Item use rechecks ownership');
  delete context.beforeActivityCallback;
  // Follow the key emitted by the real panel renderer, rather than invoking
  // executeEntry with an artificially explicit Activity ID.
  const event = { shiftKey: false };
  for (const [type, panel] of [['spell', 'spell'], ['feat', 'action'], ['consumable', 'items'], ['equipment', 'items']]) {
    const first = activity(`${type}-first`, 'action');
    const second = activity(`${type}-second`, 'bonus');
    const subject = item(`${type}-chooser`, type, 'action', [first, second]);
    let selected = second;
    subject.use = async (config, dialog) => {
      calls.push({ chooser: subject.id, config, dialog });
      return selected?.use(config, dialog);
    };
    actor.items.set(subject.id, subject);
    const entry = hud.pinnedEntry(actor, subject.id, panel === 'items' ? null : 'action');
    const button = hud.renderImageButton({ entry, type: panel, index: 0 });
    const key = button.match(/data-key="([^"]+)"/)[1];
    assert.equal(key, subject.id);
    await hud.executeEntry(actor, key, panel === 'items' ? null : 'action', event);
    assert.equal(calls.at(-1).used, second.id, `${type} panel must allow a later Activity with another activation type`);
    assert.equal(calls.at(-2).chooser, subject.id);
    assert.equal(calls.at(-2).config.event, event);
    assert.equal(calls.at(-2).config.legacy, false);
    assert.equal(calls.at(-3).activity, undefined, 'preview Activity must not drive target preflight');
    selected = undefined;
    const before = calls.filter(call => call.used).length;
    await hud.executeEntry(actor, key, 'action', event);
    assert.equal(calls.filter(call => call.used).length, before, 'cancelling choice must not execute the first Activity');
    if (type === 'equipment') {
      subject.actor = actor;
      selected = second;
      await hud.useEquipmentItem(subject, event);
      assert.equal(calls.at(-1).used, second.id);
    }
    await hud.executeEntry(actor, `${subject.id}:${first.id}`, 'action', event);
    assert.equal(calls.at(-1).used, first.id, 'explicit Activity invocation stays direct');
    delete subject.use;
    const beforeAmbiguous = calls.filter(call => call.used).length;
    await hud.executeEntry(actor, key, null, event);
    assert.equal(calls.filter(call => call.used).length, beforeAmbiguous, 'missing Item API must not guess among multiple Activities');
    subject.activities.delete(first.id);
    await hud.executeEntry(actor, key, null, event);
    assert.equal(calls.at(-1).used, second.id, 'single usable Activity fallback remains available');
  }
  // A cell invokes the native Item chooser; preview charges cannot hide a free
  // alternative. Only a known, equal native consumption count is shown.
  const chargeTarget = (type = 'activityUses', value = '1', extra = {}) => ({ type, value, ...extra });
  const charged = (id, value, targets = [chargeTarget()]) => activity(id, 'action', {
    uses: { max: 6, spent: 6 - value }, consumption: { targets }
  });
  const chargedItem = item('charged', 'feat', 'action', [charged('a', 4, [chargeTarget('activityUses', '2')])]);
  const badge = (subject, panel = 'action:action') => {
    actor.items.set(subject.id, subject);
    subject.actor = actor;
    return hud.renderImageButton({ entry: hud.pinnedEntry(actor, subject.id), type: panel, index: 0 });
  };
  assert.match(badge(chargedItem), /dio-hud-action-uses">2<\/b>/);
  chargedItem.activities.get('a').uses.spent = 5;
  assert.match(badge(chargedItem), /is-exhausted/);
  assert.match(badge(chargedItem), /dio-hud-action-uses">0<\/b>/);
  assert.match(badge(chargedItem), /data-command="execute"/);
  assert.doesNotMatch(badge(chargedItem), /\bdisabled(?:=|\s|>)/);
  await hud.executeEntry(actor, 'charged:a', 'action');
  assert.equal(calls.at(-1).used, 'a', 'exhaustion indicator does not suppress native Activity flow');
  chargedItem.activities.set('free', activity('free', 'bonus'));
  assert.doesNotMatch(badge(chargedItem), /dio-hud-action-uses|is-exhausted/);
  chargedItem.activities.set('free', charged('free', 0));
  assert.match(badge(chargedItem), /is-exhausted/);
  chargedItem.activities.set('free', charged('free', 3));
  assert.doesNotMatch(badge(chargedItem), /dio-hud-action-uses|is-exhausted/);
  const external = item('pool', 'feat', 'action', [], { uses: { max: 5, value: 3 } });
  actor.items.set(external.id, external);
  const externalSpell = item('pool-spell', 'spell', 'action', [charged('s', 0, [chargeTarget('itemUses', '1', { target: 'pool' })])]);
  assert.match(badge(externalSpell, 'spell'), /dio-hud-action-uses">3<\/b>/);
  actor.items.delete('pool');
  assert.doesNotMatch(badge(externalSpell, 'spell'), /dio-hud-action-uses|is-exhausted/);
  const ownPool = item('own', 'feat', 'action', [charged('own-a', 0, [chargeTarget('itemUses', '1')])], { uses: { max: 2, spent: 1 } });
  assert.match(badge(ownPool), /dio-hud-action-uses">1<\/b>/);
  ownPool.system.uses.autoDestroy = true;
  assert.doesNotMatch(badge(ownPool), /dio-hud-action-uses|is-exhausted/);
  for (const targets of [
    [chargeTarget('activityUses', '@abilities.int.mod')],
    [chargeTarget('activityUses', '0')],
    [chargeTarget('activityUses', '1', { scaling: { mode: 'amount' } })],
    [chargeTarget('activityUses', '1', { combatOnly: true })],
    [chargeTarget(), chargeTarget('attribute', '1')],
    [chargeTarget('attribute', '1')]
  ]) {
    const uncertain = item('uncertain', 'feat', 'action', [charged('u', 0, targets)]);
    assert.doesNotMatch(badge(uncertain), /dio-hud-action-uses|is-exhausted/);
  }
  const combatOnly = item('combat-charge', 'feat', 'action', [charged('c', 2, [chargeTarget('activityUses', '1', { combatOnly: true })])]);
  actor.inCombat = true;
  assert.match(badge(combatOnly), /dio-hud-action-uses">2<\/b>/);
  delete actor.inCombat;
  assert.doesNotMatch(badge(combatOnly, 'items'), /dio-hud-action-uses|is-exhausted/);
  console.log('PASS: activity-candidates-behavior.cjs');
})().catch(error => { console.error(error); process.exitCode = 1; });
