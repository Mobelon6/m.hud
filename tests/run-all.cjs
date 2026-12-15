'use strict';

const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const suites = [
  'transformation-behavior.cjs',
  'transition-behavior.cjs',
  'transition-connection-behavior.cjs',
  'diagnostics-core-behavior.cjs',
  'diagnostics-client-behavior.cjs',
  'diagnostics-delivery-behavior.cjs',
  'diagnostics-storage-behavior.cjs',
  'diagnostics-probes-behavior.cjs',
  'diagnostics-local-report-behavior.cjs',
  'diagnostics-local-panel-behavior.cjs',
  'diagnostics-save-local-behavior.cjs',
  'compatibility-504-behavior.cjs',
  'effect-source-lifecycle.cjs',
  'hud-opening-behavior.cjs',
  'multitoken-focus-behavior.cjs',
  'actor-context-validity.cjs',
  'combat-context-behavior.cjs',
  'target-selection-lifecycle.cjs',
  'spell-points-resource.cjs',
  'hp-resource-context.cjs',
  'inspiration-exhaustion-context.cjs',
  'd20-revision-pool.cjs',
  'd20-revision-native.cjs',
  'd20-revision-candidates.cjs',
  'd20-revision-probe.cjs',
  'd20-revision-animation.cjs',
  'd20-revision-lifecycle.cjs',
  'd20-revision-writers.cjs',
  'd20-revision-service.cjs',
  'charge-edit-context.cjs',
  'effect-hud-permissions.cjs',
  'status-target-context.cjs',
  'dnd5e-area-compatibility.cjs',
  'area-preview-targeting.cjs',
  'area-volume-behavior.cjs',
  'area-cell-coverage.cjs',
  'overlay-performance-behavior.cjs',
  'entry-module-load-behavior.cjs',
  'dnd5e-summon-import-behavior.cjs',
  'compatibility-regression.cjs',
  'settings-regression.cjs',
  'combat-carousel-regression.cjs',
  'carousel-sidebar-visibility.cjs',
  'combat-carousel-turn-control-regression.cjs',
  'turn-timer-interactions.cjs',
  'combat-carousel-resources-regression.cjs',
  'architecture-regression.cjs',
  'subsystem-boundaries-regression.cjs',
  'main-hud-regression.cjs',
  'group-multitoken-regression.cjs',
  'initiative-combatant-behavior.cjs',
  'initiative-dialog-context.cjs',
  'inventory-equipment-regression.cjs',
  'hand-equipment-context.cjs',
  'wallet-container-regression.cjs',
  'wallet-unarmed-context.cjs',
  'panels-regression.cjs',
  'container-progressive-slots.cjs',
  'activity-candidates-behavior.cjs',
  'activity-policy-behavior.cjs',
  'native-consumption-facts.cjs',
  'native-exception.cjs',
  'native-binding.cjs',
  'native-remaining.cjs',
  'native-consumption-probe.cjs',
  'native-invocation.cjs',
  'activity-execution-composition.cjs',
  'native-consumption-bridge.cjs',
  'activity-execution-probe.cjs',
  'activity-request-lifecycle.cjs',
  'activity-request-inbox.cjs',
  'activity-request-transport.cjs',
  'activity-request-presentation.cjs',
  'activity-request-channel.cjs',
  'activity-request-chat.cjs',
  'activity-requests-composition.cjs',
  'activity-request-probe.cjs',
  'hand-area-use-behavior.cjs',
  'versatile-hand-context.cjs',
  'attack-kind-behavior.cjs',
  'timed-cast-behavior.cjs',
  'timed-cast-dialog-controls.cjs',
  'effects-regression.cjs',
  'time-regions-regression.cjs',
  'calendar-sync-behavior.cjs',
  'movement-regression.cjs',
  'movement-ruler-participants-regression.cjs',
  'movement-ruler-visual-regression.cjs',
  'spatial-ui-regression.cjs',
  'players-hotbar-native-layout-regression.cjs',
  'native-interface-dock-behavior.cjs',
  'targeting-regression.cjs',
  'target-preflight-behavior.cjs',
  'spell-range-enforcement.cjs',
  'token-hud-regression.cjs',
  'token-hud-elevation-behavior.cjs',
  'token-hud-lifecycle-behavior.cjs',
  'token-resource-bars-behavior.cjs',
  'alt-token-hud-regression.cjs',
  'info-cards-behavior.cjs',
  'info-card-layout-behavior.cjs',
  'stealthy-regression.cjs',
  'stealthy-context-behavior.cjs',
  'stealthy-edit-behavior.cjs',
  'actor-picker-regression.cjs'
];

const failed = [];
for (const suite of suites) {
  try {
    execFileSync(process.execPath, [path.join(__dirname, suite)], { cwd: root, stdio: 'inherit' });
  } catch (error) {
    failed.push(suite);
    console.error(`FAIL: ${suite} (exit ${error.status ?? 'unknown'})`);
  }
}
if (failed.length) {
  console.error(`FAIL: ${failed.length}/${suites.length} suites: ${failed.join(', ')}; ${suites.length - failed.length}/${suites.length} passed.`);
  process.exitCode = 1;
} else {
  console.log(`PASS: ${suites.length} consolidated regression suites.`);
}
