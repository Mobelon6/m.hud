# Проверки
После импорта воспроизвести baseline: manifest, список файлов, SHA исходного ZIP, Node и команды существующих тестов (gpt/TESTS.md), проверка syntax/imports/localization, фактический вывод. Не переносить утверждение старого чата о 54 тестах как текущий факт без запуска.
Автотесты: чистые функции, геометрия, состояние, разрешения, адресаты, маршрутизация хуков, lifecycle, идемпотентность, миграции, ветви без зависимостей. Интеграционные тесты на моделях Foundry, не считать эквивалентом живой игры. Браузерные/DOM тесты: прокрутка, события, компоновка, переполнение, открытие/закрытие/scene change, повторный mount. Визуальные сцены Info Cards: одиночный, цепочка, плотная группа, группы, край/вне экрана, десятки токенов, изменение zoom и камеры; измерять пересечения карточек/линий, длину и время расчёта, стабильность. Никаких искусственных успехов тестов только по наличию строки.
Игровые проверки: текущая сборка GM+игроки, нужные версии/модули, реальные ошибки из specs, скрытие данных, транспорт диагностики, запись/экспорт, разрешения и расход, броски и MIDI workflow, multi-scene, death saves, AoE, уровни, Stealthy, эффекты и время, переходы сцен, перезагрузка, старые настройки. Сценарии с GM отсутствующим и несколькими GM. Зафиксировать точные условия и результат. Полный цикл по связным этапам, а не после каждой малой правки; финальный регрессионный аудит. Журнал: commit, среда, команды, результат, что не проверено. Игровые тесты проводит пользователь с промежуточным ZIP, если среда модели не располагает лицензированным Foundry.

## Воспроизводимые команды
Python 3.10+ и Node.js 22. `python tools/project.py check`: JSON/manifest paths/синтаксис JS+CJS и существующий run-all. `python tools/project.py package`: тот же контроль + ZIP runtime-файлов (module.json, LICENSE, assets/, scripts/, lang/, styles/) с CRC и побайтной проверкой. При добавлении новых runtime-директорий обновить явный allowlist и проверить пути. Сборка не публикует релиз и не меняет версию. `verify-baseline` используется только для исходной 0.2.519 до runtime-правок; не превращать SHA неизменного архива в постоянный запрет развития. `import-baseline <ZIP>` — аварийное точное восстановление в пустую рабочую копию; изменённые файлы не перезаписывает. `node tools/settings-inventory.cjs` — снимок регистраций init для ревизии (с моделью Foundry, не реальные меню). 
GitHub Actions Project checks: workflow_dispatch и изменения tools/project.py / workflow, не полная CI после каждой мелочи. Параметр package формирует проверенный артефакт; verify_baseline только до изменения исходников. При наличии результатов CI сохранять их ссылки в журнале. Локальная исходная проверка записана в docs/audit/BASELINE.md.

Диагностика: отдельная матрица [D-01–D-19](audit/DIAGNOSTICS-TEST-MATRIX.md), включая сырой сетевой payload, прямое чтение файлов, смену GM, отказы и производительность. Проверка приватности только синтетическими маркерами в тестовом окружении. [Первый CI](https://github.com/Mobelon6/m.hud/actions/runs/48831842989) на cfe0bdd — check success, verify-baseline/package skipped.

Регрессия входа/выхода: tests/transition-connection-behavior.cjs входит в run-all; проверяет отсутствие полных обходов мира и чата при неизменном ответственном GM и восстановление при передаче ответственности. Живой сценарий сравнения 0.2.519/0.2.520 см. PROGRESS.md; счётчики операций не равны измерению времени фриза.

D1: `node tests/diagnostics-core-behavior.cjs` — независимое ядро, 94 утверждения и burst 2000 ошибок/2000 событий; входит в run-all. Фактические результаты и незакрытые части — docs/audit/DIAGNOSTICS-TEST-MATRIX.md. Синтетическая redaction не доказывает приватность транспорта и хранения. Не считать отсутствие runtime-подключения игровой проверкой.

D2: `node tests/diagnostics-client-behavior.cjs` (73 mock assertions), `node tests/entry-module-load-behavior.cjs` (оба manifest entry), D1 и существующие settings/architecture regression — PASS. Новое world setting и bootstrap добавлены в манифест и соответствующие тесты; исторический снимок 95 регистраций 0.2.519 не переписывается. Живая проверка D2 и gate D3 обязательны; см. матрицу.

D3a: `node tests/diagnostics-delivery-behavior.cjs` зарегистрирован в run-all. 57 утверждений независимого протокола выполнены напрямую в V8, PASS; CJS/Node wrapper и дополнительное интеграционное утверждение на snapshot D1 пока NOT RUN. Не считать mock writeOnce доказательством безопасности или атомарной записи Foundry. Реальные probes и результаты — в матрице D-08–D-14.

D3b: tests/diagnostics-probes-behavior.cjs (33 V8 mock assertions на сервисе) добавлен в run-all; CJS/Node wrapper, actual Foundry/GUI и D3a integration ещё не выполнены. Живой сценарий с GM и двумя игроками: docs/audit/DIAGNOSTICS-PROBES.md. Не использовать реальные отчёты в пробах.

D4a: tests/diagnostics-local-report-behavior.cjs и tests/diagnostics-local-panel-behavior.cjs входят в run-all (61 suite). Прямой V8: 31 + 30 assertions, actual D1 snapshot→D3a encode PASS; CJS/Node wrapper и UTF-8/реальный ZIP decoder ещё не запускались. UI проверялся моделью DOM/Foundry, не настоящим браузером. Следующий D5a — полный runner, проверки/исправления, тестовая сборка; D3/D4b не закрывать.

D5a: package теперь вызывается при push изменений module.json/tools/project.py/check.yml, workflow_dispatch остаётся. check дополнительно декодирует диагностический ZIP через Python zipfile (CRC/UTF-8/5 JSON и содержимое), entry mock проверяет два меню и synthetic query handler. Результат CI фиксируется после фактического завершения.

D5a: [CI №2](https://github.com/Mobelon6/m.hud/actions/runs/49046545295) на e4d6049 PASS (61/61 suite; syntax 38 JS/63 CJS; независимый Python ZIP decoder, UTF-8/CRC PASS). [Артефакт](https://github.com/Mobelon6/m.hud/actions/runs/49046545295/artifacts/16647526319) 51 runtime files; SHA-256 установочного ZIP c9a0d22522537da5c6809a88663d4674b481bb911f87fdb13d4676052337ac7b. Скачан, повторно сверены CRC/SHA и версия. Не путать успешный CI с живой Foundry проверкой; следующий блок — DIAGNOSTICS-PROBES.md.

0.2.522: tests/diagnostics-save-local-behavior.cjs и расширенный panel mock проверяют локальную запись, отмену, отказ, Electron без blob, резерв текста. Реальный picker/desktop и download браузера проверить отдельно; успешный click не подтверждает файл.

0.2.522: [CI №3](https://github.com/Mobelon6/m.hud/actions/runs/49104611938) PASS 62/62, 39 JS/64 CJS, независимый ZIP decoder и упаковка 52 файла PASS. [Артефакт](https://github.com/Mobelon6/m.hud/actions/runs/49104611938/artifacts/16672660263), SHA-256 588ee9a422b94d9bfa4d60e3f8e3e2b5d78660ac603153bd14a7e4294ace037a. Native picker/desktop живьём ещё не проверены.

Первый живой отчёт 0.2.522 получен 13.12.2026: Python zipfile подтвердил CRC, пять ожидаемых JSON, корректный разбор и версию. Локальный экспорт успешен на одном клиенте; конкретная ветка сохранения (picker/download), отмена и текстовый резерв отдельно не проверены. Отсутствие записей ошибки при подключении не подтверждает отсутствие фриза. Далее synthetic probes; исходные отчёты не коммитить.

0.2.523: panel mock проверяет отсутствие автооткрытия/перерисовки даже при 109 повторениях, прямой переход и доступность файловой пробы без query; entry mock проверяет отсутствие CONFIG.queries в init и отложенную регистрацию на ready. Live: ручное окно, кнопка «Проверка среды», состояние сетевых кнопок и file test. CI предстоит.

0.2.523: [CI №4](https://github.com/Mobelon6/m.hud/actions/runs/49139879126) PASS 62/62, panel 42 assertions; [пакет](https://github.com/Mobelon6/m.hud/actions/runs/49139879126/artifacts/16686833418) проверен после скачивания, SHA-256 de8e75a1bd92fcf487b51e67b52f4797b1b6b87d01814e088374b26d7920f8d1. Live повтор обязателен.

0.2.524: diagnostics-storage-behavior.cjs — 54 V8 assertions, обновлённый panel — 41 V8 assertions. run-all 63 suites; независимый Python decoder теперь проверяет локальный и общий ZIP, native picker test — порядок picker/collection/write. Полная CI предстоит. Дополнительные synthetic privacy probes сняты решением от 14.12.2026; обычная проверка фактической доставки, записи, повтора, общего ZIP и производительности остаётся.

0.2.524: [CI №5](https://github.com/Mobelon6/m.hud/actions/runs/49177198345) PASS 63/63, локальный и общий ZIP независимо декодированы Python; [пакет](https://github.com/Mobelon6/m.hud/actions/runs/49177198345/artifacts/16702212279) проверен после скачивания, 53 файла, SHA-256 c720e248def7b050e440002dc142cfa115f3d1e7b5f7dc77d3b26f27b021888d. Live production ещё предстоит.

0.2.525: обновлён diagnostics-storage-behavior.cjs, 67 V8 assertions PASS; Node runner и CI на этой версии предстоят. Live проверить один JSON за сеанс, прямую директорию, запись и повторную запись, reload GM, данные игрока и ZIP.

0.2.525: [CI №6](https://github.com/Mobelon6/m.hud/actions/runs/49288123857) PASS 63/63, 67 storage assertions, локальный и общий ZIP независимо декодированы Python; [пакет](https://github.com/Mobelon6/m.hud/actions/runs/49288123857/artifacts/16751294911) проверен после скачивания, 53 файла, SHA-256 5bdfe21c4210fd343380eac4587af062e0fb46b1ca4ffed7951988319c231b85. Реальное сохранение в выбранной папке и обновление одного JSON предстоят.

0.2.525, 14.12.2026: живой общий JSON проверен Python: валидный документ, пять разделов, согласованные идентификаторы групп, 2 пользователя / 3 сеанса, 3 ошибки / 16 событий, нулевые счётчики потерь. Основная доставка и объединение подтверждены. Наблюдение не заменяет проверку точной директории, количества файлов, overwrite, смены GM, общего ZIP и производительности. Оставшиеся проверки выполняются при следующих обычных игровых сессиях и финальном аудите; отдельная повторная проба той же доставки не требуется.

3A, 14.12.2026: Node 22.16.0, runtime 0.2.525 + изменённые blobs (SHA сверены): multitoken-focus-behavior, group-multitoken-regression, hud-opening-behavior, main-hud-regression, subsystem-boundaries-regression, initiative-combatant-behavior, actor-picker-regression, spell-points-resource, targeting-regression, architecture-regression — 10/10 PASS; syntax main.js PASS. Дополнительно прямой V8 13 assertions. Изменённый behavior suite проверяет реальные click/Shift, focus toggle, zero/one selected при четырёх отображаемых, Group/manual, linked dedup; старое неверное ожидание заменено согласованным. Live и полный runner NOT RUN на этих изменениях; собрать на связной границе этапа. Следующая проверка — lifecycle/auto-open по docs/audit/ACTOR-CONTEXT.md.

3B: прямой V8 на точных runtime blobs — 61 assertions PASS; 10 JS/CJS syntax + 2 locale JSON PASS. Изменены hud-opening-behavior, multitoken-focus-behavior, settings/architecture/combat-carousel/movement regression. Полный Node suite/CI и live NOT RUN, см. ACTOR-CONTEXT audit. Live сценарии: четыре настройки, ready/canvasReady, новый бой vs очередной ход, ручное закрытие, повторный клик уже выделенного, обычное выделение/Shift, picker/Group, переход/redraw сцены, keepLast, права и keyboard-only выбор; не смешивать с результатом прямого mock.

3C (часть 1): прямой V8 на изменённых функциях sameHudActor/actorSceneToken/portraitSceneTokenForEntry/selectedTokenTargets — 12 assertions PASS. Дополнен multitoken-focus-behavior.cjs: world/linked и два synthetic с совпадающим actor.id, несовпадение Token контекста, Actor-only fallback. Node suite/CI/live NOT RUN; полный 3C остаётся открытым.

3C (часть 2): прямой V8 на точных изменённых функциях — 17 assertions PASS; новый tests/actor-context-validity.cjs включён в run-all (64 suites). Проверки: snapshot и смена объекта, потеря ownership, удаление, GM, OBSERVER без команд, synthetic/linked mismatch, hidden/invisible, удалённый Token и заменённый placeable. Изменены mock fixtures двух HUD suites. Полный Node runner/CI/live NOT RUN; связная проверка после остатка 3C.

3C (часть 3): V8 на постоянных изолированных assertions через CJS/VM адаптер — actor-context-validity 30, initiative-combatant-behavior 28 PASS. В multitoken-focus добавлен stale focus сценарий (NOT RUN). Настоящий Node runner, CI и live NOT RUN. DNS блокирует прямой git; исходное дерево локально отсутствует. Обязательные live: несколько linked в одной/разных сценах, Actor-only, offscene, смена боя/удаление участника во время await, диалог/интеграции.

3C: runner агрегирует падения всех 64 suite без подавления ненулевого exit. Python check запускает независимый ZIP decoder после выполнения runner; package не продолжает после ошибки. Связный CI запрошен через штатный push trigger tools/project.py; результат фиксировать отдельно после завершения.

3C: [CI №7](https://github.com/Mobelon6/m.hud/actions/runs/49349846033) на 3da8077: 56/64 PASS; 8 FAIL (см. PROGRESS). Синтаксис 40 JS + 66 CJS, JSON, независимый ZIP PASS. Исправлен конфликт shared Group resolver/Main HUD/Info Cards, актуализированы фикстуры и регрессионные шаблоны. Повторный CI ещё не завершён.

3C: CI №8 25388a2 — 64/64 PASS, syntax 40 JS + 66 CJS, diagnostic ZIP и package PASS. Расширены hud-opening-behavior и новый combat-context-behavior (65 suite в runner); проверка нового блока пока не получена, live NOT RUN.

3C: CI №9 031d931 — 65/65 PASS, syntax 40 JS + 67 CJS, diagnostic ZIP и package PASS. Добавлен initiative-dialog-context.cjs (66 suite) и уточнены прежние статические контракты; CI нового блока запрошен, live NOT RUN.

3C: CI №10 79e42c0 — 64/66 PASS; initiative-dialog-context PASS, два устаревших статических шаблона FAIL, исправлены. Syntax и diagnostic ZIP PASS, package не создан. Дополнена проверка inherited provider restore и non-extensible Combatant. Повторный CI ещё не получен.

3C: CI №11 74f27f7 — 66/66 PASS, syntax 40 JS + 68 CJS, diagnostic ZIP и package PASS. 3D: новый hand-equipment-context.cjs (67 suite), проверяет очередь по Actor, stale state, pin без equip, two-handed, legacy bootstrap, права; новый CI запрошен, live NOT RUN.

3D: CI №12 97020c6 — 66/67 PASS, hand-equipment-context PASS; hand-area-use-behavior fixture FAIL исправлен. Syntax/JSON/diagnostic ZIP PASS, package не создан. Расширены attack-kind-behavior и hand-area-use; новый versatile-hand-context (68 suite), CI нового блока запрошен. Live grip/fast-forward/Midi NOT RUN.

3D: CI №13 19eafc8 — 67/68 PASS, все новые grip/hand-context suites PASS; hand-area-use-behavior natural fixture без equipped (исправлено, добавлены проверки фактического вызова и stale unequip). Syntax/JSON/diagnostic ZIP PASS; повторный CI с fixture fix в следующем связном блоке, не объявлять 68/68.

3D: wallet-unarmed-context.cjs добавлен (69 suite): synthetic wallet, stale/deleted/replaced source, binding, local unarmed duplicate creation, live Actor/ownership. Связный CI запрошен, live NOT RUN. Nonpersistent unarmed не реализован: DnD5e 6.0.5 мигрирует snapshot в deltas.deleted, refund может создать Item; см. PROGRESS/DECISIONS.

3D: CI №14 45cd371 — 68/69 PASS (hand-area-use теперь PASS), syntax/JSON/diagnostic ZIP PASS. Новый wallet-unarmed-context FAIL из-за отсутствующего browser requestAnimationFrame в fixture; исправлен, итоговый повторный CI ещё не получен.

3E: hp-resource-context.cjs (70 suite) — temp-first damage, effectiveMax, отдельные права, отсутствие HP, удаление Actor, linked dedup и локальная сериализация. SP fixture адаптирована к проверке Item/Actor и очереди. CI нового блока включает wallet-unarmed-context fixture fix; live NOT RUN.


3E: [CI №15](https://github.com/Mobelon6/m.hud/actions/runs/49406680557). CI №15 (4ff3f2f): 70/70 suite PASS, независимый diagnostic ZIP и package PASS (53 runtime files, SHA-256 a25d6b2a59a972b29e2ad23a48c857e074e85a49253ee8c37a4a96e57f573909). Расширен activity-candidates-behavior: cost 2, zero/доступность кнопки, альтернативные Activity, внешний и собственный pool, удаление, autoDestroy, неопределённые расходы и combatOnly. Новый блок ещё не прошёл CI, live NOT RUN.

Прямой изолированный V8 на функциях из коммита 3e24b03: 20 assertions PASS (native pools, zero, неоднозначность, внешний источник, отсутствие источника, autoDestroy, combatOnly, cost/scaling и HTML без disabled; escapeHTML — mock). Не эквивалент полного Node runner, браузерной или игровой проверке. Новый CI не запускался; включить в следующую связную проверку 3E.


3E — штатные ячейки: по DnD5e release-5.3.3/6.0.5 spellcasting-model.mjs/config.mjs подтверждены независимые spell1–9/pact, native value/max и pact.level. Агрегат берёт только реальные штатные pools, не spellPoints/произвольные префиксы; не смешивает pact с обычным уровнем. Canonical SP Item остаётся отдельным источником. Добавлен компактный переключатель в заголовке панели заклинаний: разбивка заменяет содержимое того же viewport, не меняет его размер/позиции, read-only, закрывается при выборе уровня/смене Actor/групповом HUD/закрытии. Обычные и pact slots показаны раздельно, включая исчерпанные. Не распределять суммарный SP edit по слотам, не менять native расход. UI — прототип для визуальной проверки 3F, не подтверждённый эталон. Расширен spell-points-resource.cjs; новый полный CI/live пока NOT RUN. Далее 3E — отдельные разрешения ручного редактирования зарядов/вдохновения, истощение и связная проверка.

Целевая проверка 3E slots: 7/7 прямых V8 assertions на изменённом адаптере (сумма, отдельные pact/обычные, нулевой pool, исключение неслотов, сохранение canonical SP); синтаксический parse adapter/HUD/test и JSON en/ru PASS. Полный Node runner/CI и визуальный/живой Foundry не запускались. Не считать UI-прототип принятым.
