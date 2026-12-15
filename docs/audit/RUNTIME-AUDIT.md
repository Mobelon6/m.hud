# 11A — комплексный аудит runtime

Исходный контроль: c575e77, [CI 49666768645](https://github.com/Mobelon6/m.hud/actions/runs/49666768645): 133/133 suites, 66 JS + 135 CJS syntax, 120 settings / 9 menus / 777 keys, diagnostic ZIP PASS, package 79 files, SHA-256 `832beaed13b2b5d34b85bab2dafd82012ace15c127a511ba5f44edd44a8619f7`. [Промежуточный артефакт](https://github.com/Mobelon6/m.hud/actions/runs/49666768645/artifacts/16940345525). Не финальный релиз.

## Порядок прохода

- 11A.1 — idle work/lifecycle: инвентаризация timers/RAF в main, carousel, diagnostics/storage, info-cards, movement-range/ruler, token-hud; проверка active/closed scope, dedup, отмена/смена scene и отключение модуля.
- 11A.2 — межподсистемные операции и права: hook routing, actual document identity, async stale callbacks, native side effects/duplicate writes, diagnostics privacy.
- 11A.3 — целостность runtime и упаковки: reachable imports/assets, локализация, миграции, исключение dev/test/report data, сверка manifest; полный check/package.
- 11B — браузерные проверки layout/input/mount/cleanup и сценарии нагрузки на моделях; реальные эталоны и Foundry отдельно.
- 11C — игровые проверки и цикл исправлений по QUALITY/TESTING и INTEGRATION-ACCEPTANCE. При отсутствии Foundry не закрывать live gate. Финальный ZIP только после применимых критериев.

## 11A.1a — Players actor picker

Наблюдатели Players планировали RAF даже при закрытом picker, transitionrun/start запускали 700 ms цикл без активного overlay. Закрытие не отменяло уже запланированную геометрию, а потеря anchor/overlay оставляла stale picker state. Исправлено: closed scope no RAF, coalescing geometry/follow, cancel on close, close on detached/out-of-root anchor or detached overlay. Нативные transitions, row click, positions, CSS и доступность не изменены. Модель фактического извлечённого runtime: 23/23 assertions; 100 idle observer/transition events → 0 frames/0 geometry reads, 100 open observer events → 1 frame, transition subsumes queued frame, cancellation/expiry/disconnect verified. Это счётчики операций, не измерение FPS. CI нового блока и реальный браузер не выполнены. Далее 11A.1b — carousel timer and remaining event/RAF paths, then 11A.2.

## 11A.1b.1 — carousel timer

11A.1b.1 — [CI b7d133d](https://github.com/Mobelon6/m.hud/actions/runs/49667291303) success. Combat carousel timer retains 100 ms expiry/permission cadence and existing authoritative mutation queue, but reads only eight relevant settings (shared with full renderer), one timer flag and one next-combatant lookup per tick; checks notice permissions once per combatant, writes text/classes only when changed. No idle ticker at ready before active encounter render. On disabled/ended encounter stop ticker and clear stale notice timeout; existing keepTimer scene behavior retained. Extracted source model 33/33 assertions PASS, 100 stationary ticks: 800 setting reads, 100 flag reads, 100 next lookups, 200 notice permission checks, zero text/class writes; boundary/permission revocation and cleanup modeled. No real FPS measurement or live test. New suite registered; CI new commit pending. Next 11A.1b.2 audit remaining RAF/observer/timer paths before 11A.2.

## 11A.1b.2a — native dock geometry

11A.1b.2a — [CI 43d6cf7](https://github.com/Mobelon6/m.hud/actions/runs/49668062858) 134/135 FAIL: carousel regression expected immediate return after stopTimerTicker; updated static assertion to require syncTurnNotices cleanup before return, no runtime behavior change to carousel. Audited native Players/Hotbar dock: repeated layout previously moved both elements through 0/100px coordinate probes even if already aligned, repeated visibility writes, and ResizeObserver/transition RAF could overlap. Now check actual rect first, no cached scale assumption, retain probe fallback on changed geometry, skip identical visibility writes, coalesce RAF and reject late observer delivery after clear/rebind. Complete existing deterministic dock suite with new assertions executed in V8 (1631/1631 PASS); five viewport/scale fixtures, 20 stable updates each with zero coordinate/visibility writes, 100 resize signals during transition coalesce to one RAF, zero-size recovery and restoration verified. Not Node CI or real browser/Foundry timing. Reviewed Info Cards frame gating/teardown and movement range generation guards; remaining movement completion and token-HUD deferred callbacks to inspect in 11A.1b.2b before 11A.2.
