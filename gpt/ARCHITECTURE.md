# Архитектура Dio Combat HUD

Текущая база: Foundry 14.368, DnD5e 6.0.5 (legacy 5.3.3), модуль 0.2.518. Документ описывает
работающие границы и целевое разделение ответственности.

Компоновкой штатных Players/Hotbar при открытом HUD управляет отдельный
геометрический адаптер `scripts/main-hud/native-interface-dock.js`, создаваемый
подсистемой Main HUD. Порядок: HUD → вертикальные штатные кнопки Hotbar → Players;
оба нативных блока имеют общий нижний край с видимыми панелями HUD. Пространство
под кнопки выделяется по измеренному размеру до размещения списка. Корни,
родители и внутренние DOM-структуры Core сохраняются, действия кнопок обрабатывает
Foundry. Макросы и прочие ветки Hotbar временно скрыты. Отдельного контейнера
кнопок, копирования оформления и ручного вызова Core actions нет.

Адаптер меняет только геометрию корней/структурных предков Hotbar и отображение
неиспользуемых веток. Он проверяет реальное преобразование left/bottom в экранные
координаты; размеры/зазоры учитывают Core UI scale. Players сохраняет нативные
transform/translate/overflow и логику разворачивания. Из анимации исключаются
только управляемые адаптером координаты/геометрия; остальные переходы Core
сохраняются. Закрытие HUD
восстанавливает только принадлежащие адаптеру inline-свойства с их приоритетами.
ЛКМ по штатной строке пользователя продолжает открывать прежний Actor picker,
привязанный к фактическому rect строки. Подробнее: `NATIVE-INTERFACE-0.2.492.md`.

## Общий принцип

Контейнеры (0.2.518): main.js вычисляет предел floor(capacity lb / 10),
но формирует только действительные закрепления и максимум одну свободную ячейку.
Плотный порядок представления и пользовательских изменений общий; старые пустые
промежутки/недоступные ссылки пропускаются без записи во время рендера. main-hud
получает готовый список и использует его длину для CSS-геометрии. Лимит вместимости
не используется для выделения массива/DOM; формат Actor layout v5 сохранён.
Подробнее: CONTAINER-SLOTS-0.2.518.md.

`scripts/main.js` — корень композиции: создаёт подсистемы, подключает настройки
и публичные хуки Foundry, связывает события в существующем порядке. Подсистема
владеет своим состоянием, чисткой и узким набором команд/уведомлений. Доступ к
Foundry и DnD5e идёт через публичные документы, методы и хуки. Перенос логики
не должен автоматически переносить регистрацию хуков или менять их порядок.

Документация публичных контрактов Foundry V14: [hooks](https://foundryvtt.com/api/modules/hookEvents.html),
[TokenLayer.setTargets](https://foundryvtt.com/api/classes/foundry.canvas.layers.TokenLayer.html#setTargets),
[updateWorldTime](https://foundryvtt.com/api/functions/hookEvents.updateWorldTime.html).

```mermaid
flowchart TD
  E["Foundry, DnD5e, Midi-QOL"] --> M["main.js"]
  M --> A["Актёры и жизненные циклы"]
  M --> T["Activity и цели"]
  M --> P["HUD, Token HUD, сцена и карусель"]
```

Схема — логическое распределение, не требование к именам импортов. На стороне
представления допустимы узкие обратные вызовы в корень композиции; соседние
подсистемы не должны брать друг у друга изменяемое состояние напрямую.

## Владение данными и границы

| Область | Сейчас | Целевая граница / контракт |
| --- | --- | --- |
| Вход приложения | `main.js` регистрирует хуки, настройки, API модуля и связывает подсистемы | Сохранить единый порядок регистрации; постепенно сократить файл до маршрутизации, конфигурации и создания подсистем. |
| Выбор актёра и группы | `main.js` плюс `main-hud/index.js` | Отдельный домен выбора контекста: один токен, несколько токенов, Group Actor, ручной выбор, fallback игрока. HUD получает снимок выбранного контекста; выбор не должен возникать из рендера. |
| Старт HUD игрока | `main-hud/index.js` владеет one-shot `autoPlayer` policy и startup guard restored Token-control | При `autoPlayer=false` control/sticky Token, восстановленные Foundry во время загрузки, не являются пользовательским запросом открыть HUD. Они игнорируются до первого реального primary pointerdown пользователя по Canvas. При `autoPlayer=true` `game.user.character` открывается один раз на `ready`. |
| Действия, предметы и руки | `main.js` хранит нормализацию layout v5, кандидатов и синхронизацию `system.equipped`; `main-hud` рисует кнопки | Выделить модель раскладки/инвентаря и команду использования Activity. Сохранить actor flag `dio-combat-hud.layout`, layout v5, порядок операций и проверку `isOwner`. Один Item в руках не дублируется. |
| Кошель и валюта | Actor flag `dio-combat-hud.walletContainerId` связывает один embedded DnD5e Container с HUD; `main-hud` только переключает источник `system.currency` между Actor и этим Item | Не копировать валюту между документами. Actor и Container остаются самостоятельными источниками DnD5e `system.currency`; редактирование/конвертация применяется к текущему выбранному источнику через его публичный `update()`. |
| Применение Activity | `runHudUse`, обёртка публичного `Activity.use()`, Midi-диалоги и очистка workflow — в `main.js` | Отдельный координатор с явным session ID и identity Activity/Item/Actor. Классификацию цели отделить от DOM диалога и от события завершения броска. Не заменить публичный `Item.use()` для выбора Activity. |
| Цели | `targeting/index.js` владеет фазой и жестами; `main.js` владеет окном подтверждения и кэшем | Сохранить два разных источника: логический `retainedTargetIds` и нативный `game.user.targets`. Разделить выбор, окно и интеграцию Midi, но передавать только снимки и явные команды. |
| Основной HUD | `main-hud/index.js` содержит разметку, меню, валюту, слушатели и много внедрённых функций | Делить по визуальным областям и действиям только после фиксации поведения. Общий `uiState` оставлять у владельца HUD, передавать в рендер готовые модели; не собирать бизнес-данные внутри обработчиков DOM. |
| Token HUD | `token-hud/index.js` владеет радиальной раскладкой, нативными/сторонними контролами, высотой, ресурсами, Stealthy, своим ApplicationV2-меню и регистрацией Token HUD settings; геометрия кнопок является screen-space UI и не зависит от footprint/размера Token | Сохранять исходные DOM-узлы сторонних кнопок и их нативные обработчики. Foundry hooks остаются в `main.js`; настройки переносить вместе с владельцем домена без смены ID/scope/default. Не возвращать зависимость интервала/радиуса меню от размера Token. |
| Карточки-сноски | `info-cards/index.js` и чистый solver `info-cards/layout.js` владеют только карточками: hover/Alt presentation, политикой видимости/прав, моделями содержимого, HP bars/value privacy, HTML/leader lines, placement/collision и отдельным меню | Не возвращать data/privacy/settings/placement-логику в `main.js` и не смешивать её с подсветкой токена. Для обхода маршрута карточки получают только read-only `screenAvoidanceZones()`. |
| Подсветка токенов | `token-highlighting/index.js` владеет alpha-silhouette outline для hover/control/TokenHUD/Alt и подавлением/восстановлением нативных border/nameplate/bars | Не хранить состояние карточек и не вычислять их содержимое. `main.js` сохраняет порядок маршрутизации: подсветка/подавление выполняются перед обновлением карточки в том же hook turn. |
| Расстояния до токенов | `token-distance/index.js` владеет target range, spell-placement reach, target/ruler-drag/token-drag/hover distance labels и соответствующими settings; player-facing Token-кандидаты фильтруются через semantic `Token.isVisible` | Не зависеть от карточек. Для target-range silhouette получать только injected factory фильтра подсветки. Никогда не выдавать невидимый текущему пользователю Token через distance UI. |
| Область движения | `movement-range/index.js` владеет reachable-cell cache, геометрией/рисованием доступной области и своими settings; для игрока невидимые `Token.isVisible === false` не становятся blocker-hole в поле | Не хранить маршрут хода и не управлять Core TokenRuler. Инвалидация остаётся маршрутизирована через hooks в `main.js`; sight/visibility change обязан сбрасывать cache, а не только перерисовывать старую геометрию. |
| Линейка / пройденный маршрут | `movement-ruler/index.js` владеет маршрутами всех участников активного Combat (отдельный маршрут на участника/раунд), текущим active-turn маршрутом, stop nodes, Undo checkpoints, labels, overlap/crossing geometry, подавлением Core TokenRuler и Dio replacement-ruler при drag; drag path берётся из публичного `TokenRulerData.plannedMovement`. Геометрия остаётся scene-space, но presentation проецируется в `canvas.overlay`, чтобы Token reverse-mask интерфейсной группы не перекрывал линейку; размеры линий/узлов/labels/icons масштабируются вместе со сценой. Overlay-контейнер линейки является строго presentation-only: `eventMode="none"`, без interactive children и с нулевым `boundsArea`, чтобы не создавать hit-footprint поверх Token. Лучи и соответствующие им stop nodes/readouts используют один progressive fade. | Не вычислять reachable area и не дублировать Core pathfinding/cost planner. Для non-GM не записывать перемещение Token, который семантически невидим текущему пользователю, чтобы история маршрута не раскрывала скрытое перемещение после появления Token. Экспортировать карточкам только screen-space avoidance geometry. Не возвращать ruler presentation в token-masked `canvas.interface`; не counter-scale значения/иконки относительно zoom; не допускать участия ruler overlay в pointer hit testing. |
| Индикаторы хода | `scene-overlay/turn-indicators.js` остаётся отдельным владельцем индикаторов текущего/следующего хода; для не-GM показ возможен только для semantic-visible Token, включая повторную проверку после async texture load; старые `scene-overlay/*` пути для distance/movement/ruler/token сохранены как compatibility bridges | `scene-overlay/index.js` не должен становиться общим владельцем состояния обратно; это только legacy composition bridge. Custom и native current/next markers не должны раскрывать unseen Token. |
| Карусель боя | `combat-carousel/index.js` совмещает UI, уведомления, сетевой таймер и отображение ресурсов боя. Action/Bonus/Reaction — собственное синхронизированное состояние Combatant flag `combatCarouselActionEconomy`, которое меняется по успешному DnD5e Activity use и сбрасывается в начале собственного хода; `legact/legres` только читаются из штатных ресурсов Actor | При необходимости выделить таймер или action-economy store отдельным выпуском, сохранив active-GM authority, OWNER validation и текущий flag-format. Не дублировать расход/восстановление легендарных ресурсов DnD5e и не менять GM/player видимость или порядок ходов одновременно с переносом. |
| Время, эффекты, регионы | Календарные часы в `time/calendar-sync.js`; эффекты и жизненный цикл регионов в `main.js` | Часы владеют только своим интервалом. Отдельно выделять duration/ActiveEffect и lifecycle регионов, сохраняя нативное истечение эффекта, концентрацию и существующие flags. |
| Настройки | Карточки регистрируют свои settings/menu в `info-cards`; Token HUD — в `token-hud`; distance/movement-range/movement-ruler регистрируют свои runtime settings; составное меню «Оверлей сцены», пресеты и общие миграции остаются в `main.js` | Переносить настройку только вместе с владельцем домена. Не менять идентификаторы, scope `world`/`client`, defaults и формат сохранённых данных. |

## Контракты, которые нельзя схлопывать

1. `target.affects.type = self` означает отсутствие ручного выбора; `range.units = self`
   говорит только об источнике дальности. Конкретные `creature/object` требуют выбора;
   шаблон допускает пустую предварительную стадию; summon/enchant/forward/cast
   сохраняют системный путь. Прямой лимит целей не ограничивает геометрию области.
2. У Foundry один нативный набор `game.user.targets`, но фаза Dio держит
   собственный снимок. При смене хода он может быть отсоединён; чужой workflow
   не должен перезаписать его. Возврат к броску прикрепляет нужный снимок.
3. При включённом Midi confirmation использовать его workflow; при выключённом
   перед `Activity.use()` запускать свой асинхронный preflight. Закрытие
   подтверждённого диалога не является отменой. Очищать только цели
   соответствующего завершённого workflow.
4. Двойной ПКМ очищает цели лишь на пустом canvas при наличии выбранных целей
   либо активной фазе; обычный ПКМ и ПКМ по токену остаются Foundry.
5. `Actor` layout v5, `Token.movementTurnState`, флаги концентрации/регионов,
   Combatant flag `combatCarouselActionEconomy`, настройки и данные карусели —
   сохранённые форматы. Их перенос требует чтения старых данных и отдельной
   миграции только при реальном изменении формата.
6. Групповые действия сохраняют последовательные операции по снимку выбранных
   актёров/токенов; Token HUD и плагины сохраняют нативные DOM-кнопки. Время
   календаря продвигает только один активный GM, вне паузы и боя.
7. Долгое применение (`minute/hour/day`) создаёт нативную концентрацию с меткой
   `timedCast` и именем «Каст». Она отсчитывает время подготовки через штатный
   ActiveEffect; только естественное истечение вызывает исходную Activity.
   Преждевременное снятие концентрации отменяет применение. После применения
   длительность результата ведёт отдельное «Поддержание» или штатная концентрация
   самого заклинания. Ресурсы выбираются и расходуются при начале «Каста», а
   цели и размещение области — при завершении. Повторное окно применения
   показывает состав действия при заблокированном повторном расходе.
8. Карточка следует native displayName/displayBars конкретного Token. Прочие
   сведения требуют GM либо Actor.testUserPermission(user, "OBSERVER"). Observer
   не обходит native ограничения имени/ресурсов. Точные HP разрешены GM/Observer/
   Owner после проверки displayBars; ниже Observer — только разрешённая оценка
   либо отсутствие строки. Нет дублирующих altTokenHudNonOwnerShow* настроек и
   автоматического ресурса, не выбранного в native bar1/bar2.

## Последовательность дальнейшей переработки

1. **Наблюдаемость и проверки.** Оставить текущие 21 набор, но дополнять
   сценариями, которые проверяют результат, а не точное имя/расположение функции.
   Перенесённые тесты не должны проходить только потому, что сохранилась строка
   исходного кода. Зафиксировать ручные проверки GM и игрока в Foundry.
2. **Пассивные модели.** Отделять чистые вычисления раскладки, инвентаря и
   классификации Activity от записи в документы. Переносить по одному домену;
   сохранять прежние сигнатуры в адаптере лишь пока ими реально пользуются.
3. **Workflow целей.** Сначала закрепить поведенческими тестами прямую цель,
   несколько целей, область без целей, призыв, self, обе настройки Midi,
   поздний диалог игрока и смену хода. Затем отделить Activity-policy и
   координатор сессии от UI подтверждения и жестов.
4. **UI подсистемы.** Разделять Token HUD и Main HUD по реальным владельцам
   состояния, заменяя громадный набор зависимостей небольшими предметными
   интерфейсами. Сохранять порядок действий и обработчиков при каждом шаге.
5. **Настройки, эффекты, карусель.** Переносить отдельными выпусками; удалять
   только доказанно неиспользуемую совместимость после проверки сохранённых
   миров и API зависимых модулей.

После каждого шага сравнивать поведение с текущей проверенной базой, проходить
`node tests/run-all.cjs` и `node tests/target-preflight-behavior.cjs`, проверять
импорты и содержимое ZIP. Статические тесты не доказывают отсутствие
регрессий в работающем клиенте: для финального утверждения требуются прогоны
Foundry с игроком и GM, в бою и вне боя, с Midi confirmation в обоих состояниях.
## Token callout-card visibility

- Core semantic Token.isVisible gates all callouts, including offscreen edge cards.
- Placed Token displayName/displayBars and configured bar1/bar2 govern name/resources.
- Other Actor details require GM or Actor.testUserPermission(user, "OBSERVER");
  identity is independent of displayName. Native modes and Observer are separate gates.
- Permitted HP is always a native-style fill bar. Only Actor Owner or GM gets
  current/max HP text; Observer does not grant numeric HP. The separate
  showHealthValues snapshot invalidates content on Owner/Observer transitions.
- Textual health estimates and their settings/menu/CSS were removed in 517.
  Historical stored values remain untouched and unused.
- Duplicate non-owner publication switches were removed in 515; stored old values
  remain untouched and unused. Appearance settings do not grant access.
- Stealthy player-HUD permission/masking is preserved.
- Group cards use the existing injected Group/member resolvers from main.js.
  The roster requires Group Observer and member Limited (GM bypass); no creature
  adapters or Stealthy calls for GroupData. Portraits are bounded inline images.
- Geometry in info-cards/layout.js uses aligned four-side fields for nearby sources,
  monotone lane packing and merging of conflicting fields. If no bounded field
  fits, the finite local solver is used. Single-source fields use local positions.
  Leaders use the nearest body corner, with diagonal preference below collision
  priorities. Measurement passes body offsets/size separately from painted bounds,
  so external badges and viewport scaling do not move the line onto a badge.
  Hover and offscreen edge rules remain.

## Превращения Midi (0.2.506)

`scripts/compat/transition.js` владеет публичным адаптером Midi transformActor,
GM-карточками, проверкой серверного автора обратного запроса, последовательными
системными операциями и точным реестром управляющих эффектов. Token HUD получает
только callback декорации; его геометрия и обработка остальных контролов сохранены.
Состояние применения хранится в ChatMessage, связь формы — в Actor flags.
Зависимость linked преобразований от текущей сцены DnD5e изолирована в
`nativeOperation`; временный публичный getActiveTokens снимается в finally.
Системные canvas, Activity.use и настройки мира не подменяются.
Подробнее: [TRANSFORMATION-0.2.506.md](TRANSFORMATION-0.2.506.md).


## Передача выполнения мастеру (0.2.507)

`transition.js` расширяет прежний адаптер; `main.js` содержит только переименованные
импорт/фабрику и прежние вызовы ready/decorateHud. Новые hooks принадлежат адаптеру.
Общий actionRequest сохраняет точные UUID, параметры и снимок Activity в ChatMessage;
ожидающий Promise завершается по updateChatMessage после GM подтверждения. Права
пользователей не выдаются и настройки разрешений мира не меняются.

Dispatcher принимает только summon/enchant/effects/damage/area. Проверки источника,
серверного автора, OWNER исходного Actor, конфигурации и всех целей выполняются до
изменения документов. После начала processing ошибочная операция не повторяется.
Публичные placeSummons/applyEnchantment и Scene.createEmbeddedDocuments возвращают
исходному вызову документы; postSummon/applyEnchantment воспроизводятся на клиенте
отправителя, чтобы его Midi workflow получил результат. Применение урона использует
родной Actor.applyDamage и повторно агрегирует сохранённые броски через dnd5e.dice.

Две ограниченные protected зависимости DnD5e 6.0.5: `_finalizeUsage` используется
только для привязки текущей Activity к её results.message в WeakMap; `_prepareEffectData`
родного effect-application готовит штатные эффекты на GM (масштабирование, длительность,
концентрация и обновление существующего эффекта). Private методы системы не заменяются.
Область привязывается к Activity через публичный dnd5e.createMeasuredTemplate и WeakMap
исходного массива данных. Глобальных async-контекстов/переключения canvas нет.

Это список адаптеров конкретных операций, а не перехват всех Document writes или
permission exception. Новый адаптер добавляется здесь, без увеличения main.js.
Подробнее: [TRANSITION-0.2.507.md](TRANSITION-0.2.507.md).
