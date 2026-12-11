# Regression tests

Current 0.2.518: **54 suites** in run-all.cjs. Historical counts below describe
their own releases. container-progressive-slots.cjs executes the actual container
resolver/renderer and persisted pin/clear/reorder commands with modeled Actor
flags. It guards eager Array.from allocations, so its optional source-root
argument can reproduce the 0.2.517 failure safely. Coverage includes one empty
slot, 999999999 capacity, limit/weight units, sparse old layouts, container
membership, capacity shrink/restore, retained overflow pins, stale indices,
manual-panel transfers, render without writes and OWNER checks.

The test folder is organized by subsystem rather than by individual historical fix.

- `run-all.cjs` runs every suite.
- `load-runtime-source.cjs` is a helper, not a test.
- Most suites are static regression guards over the Foundry module source. They are not a substitute for a live Foundry runtime test.
- `compatibility-regression.cjs` owns Foundry/DnD5e manifest and API compatibility assertions. Functional suites must not pin the module release number.
- Obsolete symbol-name guards from prior refactors are intentionally not retained; current architectural contracts are tested instead.

Current suites: compatibility, settings, Combat Carousel (including turn controls and action/legendary resources), architecture, main HUD, group/multi-token, initiative combatants, inventory/equipment, panels, Activity candidate and timed casting behavior, effects, time/regions, calendar behavior, movement, targeting, token HUD, alternate token HUD, Stealthy integration, and actor picker. The separate `target-preflight-behavior.cjs` checks the activity bridge and should also be run before packaging.

`area-preview-targeting.cjs`: modeled public placement APIs covering live footprint updates, callback composition, confirmation/cancellation, visibility and multi-area unions.

`overlay-performance-behavior.cjs`: executes complete targeting, token-distance
and movement-range factories with deterministic DOM/canvas models. Verifies
constant-time marker membership and async untargeting, label/filter identity,
geometry/measurement invalidation, uncached public validation, native ruler,
drag completion/cancellation, Alt transitions, foreign filters, changed meshes,
visible-blocker privacy, live sight clipping and refresh/redraw coalescing.
Its counts are operations in a model, not live Foundry timing or FPS.

`native-interface-dock-behavior.cjs`: executes the complete native interface
geometry adapter with five viewport/scale models, including different ancestor
and root scaling. Checks shared bottom edges, reserved controls width, unchanged
native DOM/button styles/listeners, rerenders, resize, Players transitions,
zero-size recovery, coalescing and exact property/priority restoration.
These are DOM models, not live Foundry or real-browser render tests.

Historical 0.2.503 release: 47 suites. Current 0.2.507: 52 suites in `run-all.cjs`.

`hand-area-use-behavior.cjs` executes hand clicks and the installed Activity.use bridge.
It models native Item selection, attack hooks, cancellation, per-client area use options
and the ambidextrous exception; CSS guards cover popup stacking and fixed colors.
`area-preview-targeting.cjs` also checks Shift-wheel elevation, unchanged ordinary
wheel/other UI scrolling, Region thickness, feedback and cleanup. These are models,
not proof of real Midi-QOL dialog rendering or native browser CSS layout.

`multitoken-focus-behavior.cjs`: executes actual portrait click/Shift-click listeners,
focus resolution, HUD HTML rendering and command/resource target selection. Covers
released portraits retained in the composition, two/one/zero controlled Tokens,
manual actor-grid groups, Group Actor members, focus removal and startup suppression.
The DOM/Foundry services are modeled; browser hit-testing is not simulated.

`hud-opening-behavior.cjs` loads the actual ES module graph with separate scopes
using vm.SourceTextModule. Core/DOM are modeled; Actor.getFlag rejects inactive
legacy scope. Covers GM/player, itemless PCs/NPCs, 0/1/2/4-member Groups, member
and mixed multi-token focus, API success/miss, identifier and retained flag data,
inactive Advanced Magic, vehicles/objects and missing optional resources. The
suite reproduces the supplied error stack on 0.2.502. No live browser/world test.

## 0.2.504 compatibility checks

`compatibility-504-behavior.cjs` adds 42 behavioral scenarios for exact use
identities, deferred concentration, native/fallback controllers, event-based
expiry, GM authority, in-flight cancellation compensation, bounded world-time
checks, committed Midi distance, initial/manual height, changing radius and
isolated timed-cast start.

`effect-source-lifecycle.cjs` exercises actual HUD functions for reusable Item
definitions and Actor runtime copies, native registry membership, repeated
edits, manual expiry, ordinary passive toggles, failure rollback and four Actor
contexts. The expiry side effect of DnD5e is modeled in this bundled suite.

49 suites are run by `node tests/run-all.cjs` from the module directory.
Selected actual upstream DnD5e/Midi methods were additionally executed during
preparation; rendering, sockets and persistence were substituted. No live-world
FPS, player-client workflow or full multi-module integration was measured.

## 0.2.505 dialog checks

`timed-cast-dialog-controls.cjs` executes the actual dialog lock function with
modeled native/custom controls. Covers start creation, unaffected consumption
and level choices, usable creation on release, ordinary use, late extension
controls, one native-style hint, observer replacement and cleanup. 50 suites
pass. Actual Core rendering and native browser layout remain untested here.

`transformation-behavior.cjs` executes the transformation compatibility ES module
with modeled documents/hooks/DOM: persisted GM-only chat approval, exact targets
and settings, repeat/abort/expiry, linked scene guards, automatic undo setting,
source timers, authenticated OWNER revert requests and HUD controls.
The actual upstream system Actor methods and live server are not executed.


`transition-behavior.cjs`: executes the real ES-module factory with modeled native
APIs. Covers request/result handoff, native permission passthrough, summoning with
saved coordinates/elevation/level and one CR selection, source-use counters, local
Midi postSummon, enchantment effect return, mixed owned/foreign targets, linked Actor
deduplication and separate unlinked Actors, damage multiplier/Set restoration and
current HP, exact Region geometry and automatic-use message provenance, cancellation,
Midi abort, pending deduplication, source/target changes, disconnected author/no GM,
last-use consumed Item snapshots, partial failure with no retry, and synchronous DOM
capture before native partial application. Together with transformation-behavior.cjs,
it checks preservation of the previous transformation/revert lifecycle.
These are models; no live Foundry/Midi/DAE multi-client world was run.
