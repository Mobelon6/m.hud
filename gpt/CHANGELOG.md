# 0.2.518 — постепенное добавление ячеек контейнеров

- Вместимость задаёт только предел; показываются закреплённые предметы и максимум
  одна свободная ячейка, пока позволяет прежнее правило 10 lb на ячейку.
- Устранено выделение массива/DOM по полному лимиту и огромное значение ширины CSS.
- Выбор, очистка и перетаскивание используют тот же компактный порядок, что рендер;
  сохранённые действительные закрепления сверх уменьшенного лимита не стираются.
- Нет миграции или записи документов при рендере; layout v5, предметы и права сохранены.
- 54/54 suites; новый сценарий безопасно воспроизводит исходную eager allocation
  99 999 999 элементов и проверяет новые действия. Live Foundry не запускался.
- Подробнее: CONTAINER-SLOTS-0.2.518.md.

# 0.2.517 — угол карточки и публичная шкала HP без чисел

- Линии привязаны к ближайшему углу тела карточки; внешние legendary badges
  учитываются в границах/коллизиях, но не подменяют угол тела карточки.
- При свободном месте предпочтительны диагональные линии; упорядоченные
  Alt-поля 516 сохранены. Одиночные поля используют локальные позиции.
- Разрешённое native policy здоровье всегда представлено обычной шкалой.
- Current/max HP выводятся только GM или Actor Owner; Observer получает
  остальные сведения по прежним правам, но не числа HP в карточке.
- Отдельный showHealthValues snapshot обновляет содержимое при Owner↔Observer.
- Удалены настройки/рендер/стили текстовых оценок, RU/EN меню обновлены.
  Исторические сохранённые настройки мира не читаются и не переписываются.
- Подробнее и ограничения: INFO-CARDS-0.2.517.md; live Foundry не запускался.

# 0.2.516 — упорядоченные сноски и состав Group Actor

- Alt: общие выровненные стороны вокруг близких Token, стабильный порядок
  внутри рядов/колонок; конфликтующие поля объединяются.
- Линия приходит к ближайшей точке края карточки, вместо обязательного угла.
- Group Actor: имена и мини-портреты участников вместо обычных характеристик.
- Устранён путь к −100: Stealthy возвращает его при отсутствии passive Perception,
  а GroupData не содержит навыков. Group больше не вызывает этот адаптер.
- Список доступен GM/Observer группы; каждый участник требует минимум Limited
  на собственного Actor. Приватные/удалённые/повторные участники не выводятся.
- Сохранены native name/bar policy 515, hover proximity и offscreen transparency.
- Проверки и ограничения: INFO-CARDS-0.2.516.md; live Foundry не запускался.

# 0.2.515 — настройки токена и Observer вместо дублирующих разрешений

- Имя/выбранные ресурсы следуют native displayName/displayBars конкретного Token.
- Прочие сведения — GM либо Observer на Actor; Observer не обходит native modes.
- Удалён раздел non-owner visibility, его регистрация/чтение/submit; старые
  сохранённые значения мира не изменяются и не используются.
- Точные HP разрешены Observer+ только при разрешённых шкалах; ниже — оценка.
- Нет невыбранного tertiary; корректное назначение двух выбранных шкал по слотам.
- Control/permission changes инвалидируют закэшированное содержимое.
- Размещение 514 сохранено; 53/53 suites, включая 576 сочетаний прав/режимов.
- Подробнее: INFO-CARDS-0.2.515.md; live Foundry не запускался.

# 0.2.514 — близкие карточки и явный доступ non-owner

- Hover располагается у своего Token и может накладываться на соседние.
- Alt использует локальные позиции, clockwise порядок и избегание карточек/Token.
- Жёсткое ограничение viewport, учёт sidebar и внешних legendary badges.
- Семантически видимый Token за экраном: карточка у края с opacity .5 и линия.
- Non-owner категории Dio больше не блокируются native OWNER/OWNER_HOVER.
- Точные HP остаются только у GM/owners; скрытые и unseen Token не раскрываются.
- Чистый layout.js, RAF/ResizeObserver cleanup, обновление при смене видимости.
- Проверки: 53/53 regression suites; live Foundry не запускался.
- Подробнее: INFO-CARDS-0.2.514.md.

# 0.2.513 — откат адаптера состояний 0.2.512

- Полностью удалены адаптер, импорт, ready-вызов и его изолированный тест.
- Runtime и тестовый runner побайтно возвращены к 0.2.511.
- Пользователь подтвердил: в 0.2.511 ручное удаление источника удаляло статус;
  в 0.2.512 появляется ошибка отсутствующего ActiveEffect.
- Ошибка автоматического истечения остаётся открытой; исправление не заявлено.
- Диагностический макрос только читает состояние и экспортирует JSON.

# 0.2.512 — связь добавленных состояний с источниками

- Отдельный адаптер для D&D5e 6.0.5, точные UUID и несколько источников.
- Очистка новых управляемых states при окончании источника, включая DAE autoCreated.
- Event-only регистрация и explicit DAE delete; глобальная политика сохранена.
- Старые непомеченные состояния не изменены. 53/53; live Foundry не проверен.

# 0.2.511 — выбор функций во всех панелях

- Общие кнопки предметов используют Item.use вместо первой preview Activity.
- Исправлены заклинания, действия, расходники и содержимое сумок.
- Явные Activity и связанные ресурсы сохраняют прямое использование.
- Event сохраняется; неоднозначный fallback без Item.use не запускает первую функцию.
- 52/52 наборов прошли; живой Foundry не запускался.

# 0.2.510 — ошибка start.time при загрузке

- Шесть сбросов начала Item-effect используют start:null вместо start.time:null.
- Определения Item, duration и changes сохранены.
- 52/52 наборов прошли; живой мир после исправления не запускался.

# 0.2.509 — приватные запросы ведущим

- Общий createGmRequest применяет ChatMessage.applyMode(data, "gm") для всех запросов.
- Получатели whisper — ведущие; blind:false сохраняет доступ автора и continuation.
- Исходные карточки использования/бросков и старые запросы не меняются.
- Превращение уже было whisper ведущим; для него явно задан тот же режим.

# 0.2.508 — положение обратного превращения

- В Token HUD кнопка обратного превращения классифицируется как отдельный
  фиксированный элемент кольца непосредственно после config на левой дуге.
- Видимость/ownership, обработчик обратного превращения и передача ГМ сохранены.
- Runtime-правка ограничена scripts/token-hud/index.js; main.js не изменён.

## 0.2.507 — общий запрос выполнения мастеру в transition.js

- `transformation.js` переименован в `transition.js`; в main.js изменены только имена существующих подключений.
- Общий механизм GM-карточки с ожиданием/ответом используется для призыва, зачарования чужого Item, стандартных эффектов/урона/лечения и областей заклинаний при нехватке прав. Выбор целей/места игрока сохранён.
- Результаты и локальные системные события возвращаются исходному вызову, без повторного Activity.use/consume. Учтены удалённые после последнего использования предметы через штатный снимок карточки.
- Проверяются серверный автор, владение источником, неизменность Activity и точные UUID целей; повторное подтверждение и повтор после частичного сбоя блокируются. Запрос можно отменить; прерывание Midi отменяет ожидающий шаг данного workflow.
- Прежние превращения и Token HUD сохранены; стандартная кнопка native превращения тоже создаёт GM-запрос. Штатные GM/socket операции Midi не оборачиваются.
- 52 набора проверок пройдены; живой мир Foundry не запускался. [Описание и ограничения](TRANSITION-0.2.507.md).

## 0.2.506 — подтверждение превращения и обратная форма в Token HUD

- Публичное превращение Midi создаёт GM-карточку с целями, выбранной формой и настройками; подтверждение выполняется без выделения токена и без второго использования/расхода.
- Сохраняется штатный workflow, а автоматический возврат учитывает конкретную концентрацию/длительность и настройку Midi autoUndoTransformations.
- В круговой Token HUD добавлена кнопка возврата для мастера и владельца. Запрос игрока проверяется GM по серверному автору сообщения и правам OWNER.
- Точный реестр форм защищает соседние unlinked NPC и новое превращение от старого контроллера. Системное требование текущей сцены для linked токенов проверяется до изменения документов.
- 51 набор проверок пройден; живой мир Foundry не запускался. [Описание и ограничения](TRANSFORMATION-0.2.506.md).

## 0.2.505 — начальное окно долгого сотворения

- Штатный раздел создания виден, но размещение призыва, области и связанные настройки недоступны на старте. Добавлено пояснение о выполнении после завершения сотворения.
- Первоначальный выбор уровня и расходования ресурсов сохранён; создание в завершающей фазе доступно.
- Учитываются `dnd5e-checkbox` и отложенное добавление контролов расширениями; подсказка не дублируется.
- Уточнено визуальное снятие штатных флажков расхода в завершающем окне. Логика таймера и завершения через концентрацию сохранена по запросу пользователя.
- 50 наборов проверок пройдены; живой мир Foundry не запускался. [Описание и ограничения](TIMED-CAST-DIALOG-0.2.505.md).

## 0.2.504 — жизненный цикл эффектов и совместимость DnD5e 6 / Midi 14.6 / DAE 14.6

- Области связаны с конкретным применением; отложенная концентрация не получает преждевременное «Поддержание». Старый workflow не удаляет новые области.
- Реальный управляющий эффект предпочтительнее резервного таймера; проверки остаточных областей выполняются по событиям через индекс связанных эффектов.
- Назначенная HUD длительность Item-эффекта работает на временной Actor-копии. Обычное включение пассивного определения не запускает таймер; исходное определение сохраняется.
- Убрано принудительное изменение глобальной политики истечения Core/DAE.
- Расстояния используют Midi.getDistance, записанные координаты и однократный учёт высоты. Превью учитывает base/top/eye и сохраняет ручной сдвиг высоты.
- Разделены расходование ресурсов/отсчёт длительного сотворения и последующий workflow Midi. Отмена после расходования возвращает дельты.
- Обновление области движения учитывает события изменения/подавления эффектов.
- 49 наборов проверок пройдены; живой мир Foundry не запускался. Подробности: [COMPATIBILITY-0.2.504.md](COMPATIBILITY-0.2.504.md).

## 0.2.503 — HUD opening and legacy Spell Points flag scope

- Fix the user-confirmed render exception: getFlag rejects the inactive historical dnd5espellpoints namespace. Read retained flag data directly while preserving Advanced Magic API and Item identifier lookup.
- Shared adapter now reaches itemless/slot/legacy-resource fallbacks without aborting HUD rendering. Covers solo PCs/NPCs, Group sources, member focus and multi-token focus. No actor/resource migration.
- Add actual separate ES-module rendering tests with strict Core flag-scope validation, reproducing the same stack on 0.2.502. Strengthen existing shared SP read/write tests.
- 47 suites pass. The user supplied a live 0.2.500 stack; validation uses Core/DOM models, not a running Foundry world.

## 0.2.502

- Resolve explicit portrait focus from the displayed HUD composition before the live scene control subset. A portrait retained by Shift-selection stays focusable after its Token is released, including when zero or one Tokens remain controlled.
- Route focused commands and resources to that same displayed member; keep unfocused multi-token commands tied to live scene selection.
- Return the pinned composition to its first surviving entry when focus is cleared or its Token disappears. Preserve manual actor groups, Group Actor member routing, ordinary scene selection and autoPlayer=false startup suppression.
- Add a modeled behavioral suite using actual click listeners, Shift-selection, rendering and command-target functions. It reproduces the identity mismatch on 0.2.501. Browser hit-testing and a live Foundry world were not executed.

## 0.2.501 — Manual target ownership and canonical Spell Points

- Reconcile native target events with the confirmation phase snapshot. Reject stale phase/revision notifications and old pointer completions. Stop automatic Region rescans during manual confirmation/selection; retain explicit area selection and live preview.
- Treat bulk clear as one history transaction, preserve one-step Undo and clear disabled cards even without active targets.
- Replace cleanup records with the final selected set. Bind Midi records to workflow/use-cycle identity; release User targets at postDamageRollComplete with RollComplete fallback and retire owned prior-cycle targets before a new use. Leave workflow.targets intact; reject late old identical-Activity completion.
- Replace tertiary-only SP lookup with Advanced Magic's public Item lookup, actor flag and identifier fallback. Write coherent Item uses.value/spent through public Item.update without rewriting max or actor mirrors. Share edits across solo, multi-token and Group members; retain legacy-resource/slot-display fallbacks.
- 45 model/static suites pass, including real HUD handlers with Core-hook/Midi-rerender models, baseline deselection reproduction, cleanup ownership and shared SP edits. Source review: Advanced Magic 3.3.15, Midi-QOL 14.6.0. No live world/browser/network validation. See FIXES-0.2.501.md.

## 0.2.500 — DnD5e 6 Region placement compatibility

- Add a feature-detected adapter around public TemplatePlacement.fromActivity. Capture confirmed placement bands through public Region callbacks and restore them in dnd5e.createMeasuredTemplate. Retain semantic area metadata and match new activity/item flags alongside legacy origin flags; resolve existing DnD5e 6 areas through their public Activity UUID.
- Preserve different-height placements as separate Regions. With Midi-QOL active, also preserve separate equal-height placements because Midi 14.6 counts Region documents against template.count. Match attached emanation bases after native Token expansion; retain caller flags, restrictions and attachment data.
- Restore confirmed preview targets once at midi-qol.preAoETargetConfirmation, before user selection and for workflows without a confirmation window. Supply placement context to spells used outside the HUD as well.
- Honor native ActiveEffect.isConcealed in HUD effect lists. Preserve existing editable attack-kind defaults, damage handedness, Х/Н colors, layout and cell-coverage optimization.
- Update manifest target to DnD5e 6.0.5 while retaining legacy 5.3.3 detection. 43 consolidated model/static suites pass. Additional isolated executions of actual DnD5e 6.0.5 placement, concealment and attack/damage methods pass with substituted Core services. Live Foundry/Midi/DAE gameplay and frame timing remain unverified; see DND5E-6-0.2.500.md.

## 0.2.499 — Slot defaults remain editable

- Correct the 0.2.498 interpretation: main HUD slot initially selects Action, second slot initially selects Bonus Action. The slot determines only the default in the native attack dialog; either choice can be changed before rolling. Preserve unrestricted choices for natural NPC weapon attacks and other eligible weapons, including without Light.
- Do not reintroduce the former Activity.use/Midi workflow offhand injection or mode locking. The resulting native roll mode carries the user's final choice to damage. Fast-forward uses the slot's default because it omits the dialog.
- 42 consolidated suites pass, including initial values for both slots and natural NPC attacks, switching second-slot Bonus to Action with normal modifier handling, and final result metadata superseding the default. Previous geometry, colors and workflows are preserved. Live Foundry/Midi-QOL remains unverified; see ATTACK-KIND-0.2.499.md.

## 0.2.498 — Equal weapon shortcuts and explicit attack kind

- Remove automatic offhand injection into Activity.use and Midi workflow options from the second HUD slot. Both slots now start eligible attacks as Action, including when a previous native last mode was offhand. Keep scoped picker/cancellation context solely to identify the current shortcut use; it no longer stores which hand determines damage.
- Include natural weapon attacks such as NPC claws/bite. Remove Light/native-offhand availability restrictions on the explicit Bonus Action choice. Add known native offhand modes only to copied per-dialog options, preserving original options/separators and never modifying Item properties or character flags. Spell-classified, unarmed and non-attack activities keep their native behavior.
- Preserve native mode transfer to attack result/chat/Midi damage, thrown/offhand pairs, normal attack modifiers, negative offhand modifiers, custom dioAmbidextrous handling and all previous colors/area/UI changes. This selector controls damage handedness, not Activity activation or action-economy consumption.
- 42 consolidated regression suites pass. Add equal-slot and NPC natural-weapon scenarios, stale offhand defaults, explicit unrestricted Bonus/Action switching, positive/negative modifier models and original option-array preservation. Live Foundry/Midi-QOL behavior remains unverified. See ATTACK-KIND-0.2.498.md.

## 0.2.497 — Native attack kind selector and reference Х/Н colors

- Add Action / Bonus Action beneath Roll Mode in the native DnD5e weapon attack dialog using public roll/render hooks and the native form-group structure. Bonus Action means native offhand or thrown-offhand in this feature, not every attack with bonus-action activation. Unavailable native modes disable the corresponding choice; spell attacks and natural weapons are excluded.
- Preserve the complete native attack-mode options. HUD hand slots set an initial value rather than lock the mode. Synchronize both fields before native form processing; carry the resulting native attackMode through the attack roll, chat message and Midi-QOL damage path. Preserve ammunition, mastery, advantage and other native fields. No Activity activation/resource/action-economy writes or custom replacement damage formula.
- Keep selection scoped to each configuration/dialog, clean listeners on close/root replacement, and retain the hand default for fast-forward rolls. The custom dioAmbidextrous exception now follows the selected offhand mode, independently of the weapon's assigned HUD slot.
- Correct the 0.2.496 color interpretation: retain dark d20 glyphs #392919 and use bright orange letters #ee9b3a, matching the supplied reference. Keep both fixed across themes and interaction states.
- Preserve all previous area geometry, targeting and UI changes. 42 consolidated model/static regression suites pass. Native source paths were reviewed for DnD5e 5.3.3 and Midi-QOL v14.0.13; live Foundry/Midi-QOL behavior and browser rendering remain unverified. See ATTACK-KIND-0.2.497.md.

## 0.2.496 — Restore default Х/Н contrast

- Correct the 0.2.493 palette mistake: use the default light d20 color #f3ead8 instead of the light-theme body-text fallback #392919. Restore the original Core warm letter accent instead of the darker fallback #8a5726. Hover/focus/active retain the light d20; glow uses the original accent. HUD theme variables do not recolor these glyphs.
- Preserve all 0.2.495 geometry and previous workflow/UI changes. 41 consolidated suites pass; update the existing style invariants to the corrected colors. Live browser rendering remains unverified.

## 0.2.495 — Cell coverage at conditional token mid-height

- Replace native footprint-corner/body-span membership with token-relative grid-sized cells at elevation + token width × grid distance / 2. Ignore Core depth for this convention. One qualifying cell is sufficient for a large token.
- Use exact >=50% intersection for simple native convex quadrilaterals, including rotated rectangles. Axis-aligned rectangles use direct overlap arithmetic. Preserve native holes, constraints and compound/curved contours with 3 × 3 interior samples and a five-of-nine threshold; this is an approximation, not exact area or volume measurement.
- Cache cell bounds and lazily created sample coordinates. Limit retained cells per token, visit only cells overlapping the area bounds, use early five-hit/five-miss termination and reject disjoint sphere sections before native containment. Fully covered unmodified legacy circles can be accepted analytically.
- Retain the shared preview/confirmation geometry, one-frame coalescing, one-shot confirmed target restoration, cancellation and visibility policy. UI, weapons and workflow integrations are unchanged.
- 41 consolidated automated suites pass. Add exact threshold, rotated contour, fractional/off-grid token, midpoint, native-hole, sample reuse and huge-token pruning checks. Live Foundry/Midi-QOL rendering and performance remain unverified; see AREA-COVERAGE-0.2.495.md.

## 0.2.494 — Height-aware area preview and shared volume targeting

- Add analytic sphere and standard cone containment over native Token footprint points; use Token elevation and depth for vertical intersections. Cube, cylinder, line, wall and ring use their native horizontal footprint and finite height when defined. Flat circle/square/radius areas retain declared Region elevation bounds.
- Interpret scalar legacy elevation as sphere/cone centre or prism base; retain semantic template metadata across V14 conversion. Native finite Region bands remain authoritative clipping bounds. First Shift-wheel movement gives an unbounded known volume finite vertical bounds; existing finite bands keep their thickness.
- Share geometry with committed-area scans during HUD confirmation. Restore the confirmed preview target snapshot once, before the initial dialog snapshot, scoped to the placement context and activity; preserve subsequent manual selection.
- Cache native containment points and token bounds by position, dimensions, depth and grid scale. Reject distant/vertically disjoint tokens before detailed containment; coalesce placement, token and visibility changes into one animation frame. No idle preview polling or unchanged target broadcasts.
- Preserve the live Region placeable when preConfirm omits preview; clear state on cancellation/scene teardown. Limit repeated containment-error logging to once per token per placement.
- 40 automated suites pass, including numeric volume, public placement lifecycle, confirmation rescans and operation-count models. Live Foundry/Midi-QOL frame timing is unverified; see AREA-VOLUME-0.2.494.md.

## 0.2.492 — Native Menu/Mute and Players beside HUD

## 0.2.493 — Status menu, area elevation, target confirmation and weapon activities

- Raise the status picker and its isolated portrait stacking context above resource/action controls while open. Closing the menu restores normal stacking without inline style changes.
- Fix Х/Н icon and letter colors to the light palette, including hover/focus/active states, independently of the HUD theme.
- Add Shift + wheel during AbilityTemplate/V14 Region workflow placement: one scene grid distance per gesture, up increases and down decreases elevation. Finite Region ranges retain thickness; unbounded ranges establish a lower boundary on first adjustment. Show the current elevation near the cursor; remove input/label on completion, cancellation or scene teardown. No database writes per wheel event or native handler replacement.
- Before Midi-QOL constructs a workflow, explicitly request targetConfirmation=always for an area with Choose Targets or activity-level Always. Preserve all other workflow options and client settings. Ordinary areas, self targets, summons, forwards, casts and enchants retain native policy. No extra pre-placement picker or second Activity.use.
- Hand slots call native Item.use so all available weapon activities can be selected. Scope offhand metadata to the selected weapon attack, preserve the native damage calculation/custom ambidextrous exception, and clear cancelled/non-attack hand context.
- 39 consolidated automated suites pass. Behavioral coverage includes GM/player configuration models, native activity selection, offhand metadata, height input, scene cleanup and prior overlay optimizations. Live Foundry/Midi-QOL and browser rendering have not been tested; see FIXES-0.2.493.md.

- Replace the detached button dock with coordinated geometry for the native Hotbar and Players roots. Buttons remain in their original Hotbar ancestors; Core CSS, icons, hover/focus/mute state and delegated action dispatch remain in place. No copied appearance or manual action forwarding.
- While the HUD is open, arrange HUD → vertical native Menu/Mute controls → Players. Reserve the measured control width; align both native blocks to the lowest visible HUD panel edge. Macro/page branches are hidden independently and restored on HUD close.
- Probe actual left/bottom coordinate displacement instead of assuming viewport coordinates match a scaled Core parent. This accounts for UI scale, transformed/zoomed ancestors, fractional pixels and root scaling. Gaps follow Core UI scale.
- Exclude adapter-owned coordinates from CSS transitions (including `transition: all`) while retaining native height/state transitions. Restore geometry before reenabling the original transition configuration on close.
- Reconcile native rerenders, size changes and Players transitions; hide pending zero-size elements until valid geometry exists. Restore only owned inline geometry/display properties, including their original priorities; preserve native DOM and unrelated style updates.
- Preserve 0.2.491 targeting/distance/movement optimizations. Foundry 14.368 / DnD5e 5.3.3 remain the target versions.
- 38 consolidated suites pass. New behavior coverage uses five viewport/scale models and checks bottom alignment, native DOM/style preservation, delegated listener retention, rerender, resizing, transitions, zero-size recovery and exact cleanup. Live Foundry and real browser rendering have not been verified; see NATIVE-INTERFACE-0.2.492.md.

## 0.2.491 — Reduce area-targeting presentation work

- Check target marker membership directly in Foundry's target Set, including after asynchronous texture loading; eliminate repeated full target-list scans per marker.
- Reuse distance label DOM nodes and presentation measurements. A stationary area pointer no longer triggers a full distance-label refresh. Ruler/Token drag and Alt transitions remain live, including cleanup on drag/ruler completion.
- Reconcile range-outline filters incrementally instead of destroying and recreating every filter. Preserve other modules' filters and handle replacement Token meshes.
- On vision refresh, clear the movement overlay immediately, verify visible blocker occupancy and movement inputs, then reuse reachability only when they match. Changed blockers, budget, source geometry, walls/regions and scene data still require recomputation; current sight clipping is always rerun. Full refresh cancels a redundant queued redraw.
- Invalidate presentation distance caches on Token, wall, Region, scene, actor, effect, setting and vision changes. Public distance/range validation remains uncached, and the existing Midi-QOL/Core horizontal and elevation rules are unchanged.
- Preserve the 0.2.490 area placement/confirmation/cancellation implementation. Players/Hotbar positioning is unchanged. Foundry 14.368 / DnD5e 5.3.3 remain the target versions.
- 37 consolidated suites pass, including a new behavioral suite for reuse, invalidation, async markers, ambient distance modes and blocker privacy. Identical counted mocks demonstrate reduced operations; see PERFORMANCE-0.2.491.md. Live Foundry frame time and Midi-QOL integration are not verified.

## 0.2.490 — Preserve confirmed area targets

- Fix final targeting after Core destroys an area preview before the placement promise resolves. Keep cloned legacy geometry and last valid Region containment instead of recomputing an empty footprint from a destroyed placeable.
- Restore the confirmed target snapshot at the placement return boundary. Cancellation continues restoring prior targets.
- Extend regression coverage with preview teardown before confirmation completes for legacy templates and V14 Regions, including creation-time clearing of native targets. 36 suites pass; live Foundry integration is not verified.

## 0.2.489 — Live area preview targeting

- During DnD5e AbilityTemplate and Foundry V14 Region placement, update actual user targets from the live footprint before confirmation. Leaving tokens are untargeted; entering tokens are targeted.
- Preserve native placement, snapping and rotation callbacks; coalesce geometry changes to one target update per animation frame and avoid broadcasts for unchanged targets.
- On cancellation/error restore prior targets; multiple ability templates retain the union of confirmed areas. Hidden/invisible tokens are omitted for players.
- Model-based coverage added for movement, rotation, final confirmation, cancellation, callback composition, visibility and multiple templates. Live Foundry integration remains unverified.

## 0.2.488
- Таймер хода приостанавливается на время окна выбора целей и предпросмотра размещения шаблона/региона. Параллельные фазы удерживают паузу до закрытия последней; отмена и смена хода не влияют на следующий таймер.
- Фазы игрока передаются активному GM через существующий канал команд и проверяются по правам, актёру и ключу хода. Команды сериализованы; ручная пауза и пауза игры не снимаются закрытием окна. Мастер может вручную возобновить таймер после обрыва клиентской сессии.
- Размещение области, запущенное из листа персонажа или карточки, также проходит через сессию Dio для корректного учёта паузы.

## 0.2.487
- Убрана предварительная фаза выбора токенов для активностей с шаблоном области: сначала штатные параметры заклинания и размещение области, затем обычная обработка целей системой/Midi-QOL.
- Для атаки без типа цели, но с заданной дистанцией добавлена резервная фаза выбора одной или нескольких целей в пределах дистанции, даже если подтверждение Midi-QOL включено; явный тип `none` сохраняет прежнее поведение.
- Карусель не скрывает `#sidebar` и содержащие его элементы интерфейса Foundry при расчёте пересечений; ошибка рендера восстанавливает временно скрытые элементы.

## 0.2.482

- Полностью убраны внешние d20-кнопки из штатного списка `Players`. ЛКМ по самой нативной строке пользователя теперь открывает тот же Actor picker; клики по реальным встроенным Core controls внутри строки не перехватываются. Picker привязан к rect строки и продолжает следовать за нативной expand/collapse анимацией Foundry.
- Переработано размещение `Mute` / `Main Menu`: используются ровно те же реальные DOM-кнопки Core Hotbar, но на время открытого Dio HUD они временно reparent-ятся в один `document.body` fixed dock, расположенный вертикально слева от фактического rect `Players`. Поэтому их координаты больше не зависят от transform/scale/containing-block самого Hotbar.
- Macro slots и page controls исчезают через скрытие исходного Hotbar, а реальные `Mute` / `Main Menu` остаются видимыми в dock. Для выполнения используется публичная ApplicationV2 actions-конфигурация Hotbar; во время action callback тот же нативный control временно возвращается к своему исходному anchor, чтобы Core мог штатно обновить toggle state, затем снова помещается в dock. Никаких proxy/clone кнопок и отдельной реализации mute/menu нет.
- Позиция dock рассчитывается исключительно в итоговых viewport CSS pixels от `Players.getBoundingClientRect()`, поэтому 6px отступ и вертикальное центрирование не зависят от разрешения, Foundry UI Scale или transform Hotbar. При закрытии HUD исходный DOM и inline styles восстанавливаются.
- Обновлены spatial/native-layout regression contracts; все 30 consolidated suites продолжают проходить.

## 0.2.481

- Исправлено исчезновение штатных кнопок Hotbar `Mute` и `Main Menu` рядом со списком пользователей. Кнопки больше не перемещаются в созданный Dio DOM-контейнер: остаются в своей исходной структуре Foundry и только визуально позиционируются слева от `Players`.
- Остальная часть Hotbar скрывается через наследуемую `visibility`, а сами нативные кнопки переопределяют её на `visible`; их `data-action`, классы, tooltip, состояние и делегированные обработчики Foundry сохраняются.
- Позиционирование двух кнопок рассчитывается в экранных координатах с измеренной фактической CSS/UI scale и единичной коррекцией, а также сопровождает штатную анимацию `Players` без изменения её DOM или transition.
- Для пути от кнопок до Hotbar временно открывается `overflow`, чтобы вынесенные влево элементы не обрезались; исходные inline-значения полностью восстанавливаются при закрытии HUD.

## 0.2.480

- Полностью переделана интеграция основного HUD со штатными Foundry V14 `Players` и `Hotbar` после аудита регрессий 0.2.474–0.2.479. `Players` больше не получает от Dio собственных transition/transform/translate/overflow-правил и не перерисовывается: модуль меняет только `margin-left`, привязывая левую границу штатного приложения к фактической правой границе видимых панелей HUD + 8 экранных px.
- Убрана зависимость позиционирования от предположения `screen delta / core.uiScale`. Текущий визуальный scale вычисляется из `getBoundingClientRect()` относительно layout-размеров самого элемента, затем выполняется измеряемая sub-pixel коррекция. Это покрывает разные разрешения, fractional UI Scale и дополнительные theme transforms.
- D20 actor-picker кнопки больше не вставляются в строки `Players` и не требуют `overflow: visible`. Они живут в отдельном fixed overlay, позиционируются по реальным rect строк, масштабируются вместе со штатным UI и следуют за нативной expand/collapse анимацией через ResizeObserver/transition tracking. При collapsed inactive-list кнопки скрытых строк не показываются.
- Удалены presentation-proxy кнопки Hotbar. Используются реальные штатные Foundry `data-action="mute"` и `data-action="menu"` controls: на время открытого HUD они временно переносятся в вертикальный dock внутри того же `#hotbar`, сохраняя нативные handlers/state/tooltips. Остальные macro/page/slot элементы Hotbar скрываются. При закрытии HUD реальные controls возвращаются точно в исходные DOM-позиции через comment anchors.
- При исчезновении HUD layout теперь принудительно восстанавливаются и Players position, и Hotbar dock. Добавлен `players-hotbar-native-layout-regression.cjs`; consolidated regression count увеличен до 30.

## 0.2.479

- Restored reliable Mute/Main Menu controls beside the shifted Players list by using fixed presentation proxies that forward clicks to Foundry's current native Hotbar controls; native Hotbar DOM is no longer re-parented.
- Prevented the Players actor-picker d20 controls from being clipped in the steady state while preserving Foundry's own clipping during its native offline-player expand/collapse transition.

## 0.2.478

- Reverted the Players relocation to a non-invasive layout offset. Dio no longer writes the Players application's `translate`, `transform`, `transition`, expanded state or animation-related styles; it only applies a scale-corrected `margin-left` offset so Foundry V14 retains its native Players styling and built-in inactive-user expand/collapse animation.
- The native Foundry `Mute` and `Main Menu` controls are no longer reparented inside the Players application. They are moved into a separate fixed presentation dock outside Players, while the rest of the Hotbar remains hidden. The dock follows the actual Players screen rect through `ResizeObserver` and during native CSS transitions without changing Players DOM/layout.
- Preserved the `autoPlayer=false` startup suppression from 0.2.477 unchanged.

## 0.2.477

- Исправлена анимация docking списка Players: промежуточные baseline/correction измерения теперь выполняются с отключённым transition и не становятся отдельными анимируемыми целями. Повторные collision-pass с той же правой границей HUD больше не перезапускают движение.
- Нативные кнопки Foundry `Mute` и `Main Menu` теперь физически временно перемещаются в вертикальный dock внутри Players, поэтому двигаются вместе со списком одним transform/transition вместо независимого пересчёта координат на каждом кадре. При закрытии HUD кнопки возвращаются точно на прежние DOM-позиции и получают исходные inline-стили.
- Исправлена стартовая семантика `autoPlayer=false`. Foundry может восстановить/установить control Token во время загрузки Canvas; раньше обычный `resolveCurrentActor()` видел этот Token и открывал HUD, обходя уже исправленную настройку `autoPlayer`. Теперь такие стартовые controlled/sticky Token временно исключаются из actor resolution. Ограничение снимается только после реального ЛКМ пользователя по Canvas; дальнейший обычный выбор Token снова открывает HUD. При `autoPlayer=true` назначенный `game.user.character` по-прежнему открывается один раз на `ready`.

## 0.2.476

- Исправлена привязка списка пользователей и сохранённых кнопок Hotbar к основному HUD при Foundry UI Scale, отличном от 100%. Экранные координаты `getBoundingClientRect()` теперь переводятся обратно в локальные координаты core UI перед назначением CSS `translate`; после перемещения выполняется измеряемая корректировка.
- Вертикальная колонка штатных кнопок `Mute` / `Main Menu` использует тот же scale-aware пересчёт по X и Y, поэтому сохраняет одинаковый визуальный отступ от Players на клиентах с разным разрешением и UI Scale.

## 0.2.475

- Changed the two native Foundry Hotbar controls retained beside the shifted Players list (`mute` and `menu`) from a horizontal row to a vertically stacked column. The column remains attached immediately to the left of Players, is vertically centered against the Players application, and keeps the original native controls/handlers while reducing horizontal overlap with the Dio HUD.
- Updated spatial UI regression coverage for the vertical docking geometry.

## 0.2.474

- Corrected main-HUD interface docking. The Players application is now pinned by its left edge to the actual right-most visible Dio panel plus an 8px gap. The correction is signed and re-measured, so opening/closing Actions, Spells or Items can move Players both right and left without accumulating offsets or leaving stale space.
- While the main Dio HUD is open, the Foundry macro Hotbar no longer leaves its macro slots/page controls visible behind the shifted Players list. The Hotbar presentation is hidden, while its native `mute` and `menu` action controls remain the real Foundry controls and are translated to sit immediately left of Players; their native handlers/state are preserved.
- Closing Dio (or losing the HUD layout) restores the exact previous Players translate, Hotbar visibility and inline styles of the two retained controls. Updated spatial UI regression coverage accordingly.

## 0.2.473

- Added a HUD Wallet control immediately to the left of the existing currency consolidation/bank control. It toggles the money panel between the Actor's normal `system.currency` and the `system.currency` of one assigned embedded DnD5e Container. The active wallet state is visually highlighted; if no wallet is assigned the button is disabled and the normal Actor wallet remains authoritative.
- Added a wallet state toggle to editable DnD5e Container ItemSheetV2 headers beside the native Identified/Equipped controls. One container per Actor is bound through the Actor flag `dio-combat-hud.walletContainerId`; activating another container replaces the binding, and activating the current one again unbinds it. The integration uses the public `renderApplicationV2` hook and DOM decoration rather than patching DnD5e's ItemSheet class.
- Currency add/subtract and denomination consolidation now operate on whichever wallet source is currently displayed, so editing the purse never mutates the Actor's general funds and vice versa. Deleting the assigned container clears the stale binding. Switching the HUD to another Actor resets the display to that Actor's general funds.
- Added Russian/English wallet labels, HUD styling, and `wallet-container-regression.cjs`.

## 0.2.472

- Corrected the Group Actor portrait framing in the grouped main HUD. The Group source image remains centered on the area centroid of its own polygonal sector, but now uses SVG `xMidYMid slice` cover behavior instead of `meet`, so the entire sector is filled without letterboxed/empty edges while preserving the image aspect ratio and clipping excess content to the existing sector mask. Member-sector portraits and group geometry are unchanged.

## 0.2.471

- Added action-economy ornaments to every live Combat Carousel portrait: Action (d20), Bonus Action (custom faceted d6) and Reaction (custom faceted d4) are centered above the portrait. Successful DnD5e 5.3.3 `postUseActivity` calls mark the matching resource as spent; the active GM serializes and stores the state on the matching Combatant, and all three resources reset at the beginning of that combatant's next turn. Player-originated updates are routed through the module socket and OWNER-validated by the active GM.
- Added legendary-action and legendary-resistance indicators to the carousel portrait edges, using the same `system.resources.legact` / `legres` value-or-spent normalization and Font Awesome dragon/shield icons as the info-card presentation. Legendary actions are vertically centered on the left edge and legendary resistances on the right; Foundry/DnD5e remains authoritative for spending/recovery. Both nested and flattened Actor resource updates refresh the carousel.
- Spent Action/Bonus/Reaction dice become semi-transparent gray. The supplied brown/reaction color strings were five-digit hex values, so their semantically matching six-digit forms are used (`#BB8140` and `#7982F0`). The supplied bonus value was also invalid and did not describe a green color, so the bonus die uses `#6CB063` as the green fallback pending an exact six-digit replacement. The d6/d4 are built from separated filled faces so their facet grid is genuinely transparent.
- Enlarged the carousel's top clearance to account for the new dice, including current-turn portrait scaling. Added serialized action-economy writes to prevent rapid Activity uses from overwriting each other's Combatant flag state, plus regression/behavior coverage for spend, concurrent writes, turn reset, resource rendering and localization.

## 0.2.470

- Corrected the legacy `autoPlayer` setting to its intended startup-only behavior. For non-GM users, enabling it now opens the HUD for `game.user.character` once during Foundry `ready`; disabling it leaves the HUD closed on entry.
- Removed `autoPlayer` from normal actor resolution. Closing the HUD or clearing Token control no longer causes the assigned profile character to reappear merely because the startup option is enabled. The setting remains client-scoped and defaults to disabled.
- Updated the setting hint and regression coverage to describe and enforce the startup-only contract.

## 0.2.469

- Moved the current-combatant End turn button farther outward along the lower-right diagonal. Its center is now offset by an additional 28% of the button diameter beyond the portrait corner (`translate(78%, 78%)` instead of `50%, 50%`), while preserving the existing under-portrait stacking/masking and click behavior.

## 0.2.468

- The turn-timer number now drops to 50% opacity whenever the timer is actually paused, while the pause glyph retains its existing paused-state emphasis.
- Added a circular “End turn” control to the lower-right corner of the current combatant portrait. The circle is centered exactly on the portrait corner and sits behind the portrait, so the portrait masks the overlapping quadrant while the remaining button surface stays clickable.
- The End turn control is available to the GM and to an OWNER of the current combatant Actor. Player activation is routed to the active GM over the existing module socket channel and revalidated there against the current combat key and ownership before advancing through the public Combat turn-navigation workflow. Stale or unauthorized requests are ignored, and timer-expiry/manual advancement share the same advance guard to avoid double progression.

## 0.2.467

- Movement-ruler tracking now records movement for every Token that is a participant in the active Combat, not only the currently active combatant. Each combatant keeps an independent in-progress route for the current round; when that combatant becomes active, any route already recorded earlier in the same round is promoted into the active-turn route and continues seamlessly.
- Off-turn movement after a combatant has already acted in the round appends to that combatant's existing same-round route instead of replacing it. At a round boundary, remaining participant routes are finalized into the normal per-Token route cache.
- Preserved route privacy for players: a non-GM client does not record movement for hidden or semantically invisible Tokens. If an intermediate movement was not observed, the next visible movement starts a fresh contiguous route rather than drawing a synthetic segment across the unseen displacement.
- Core TokenRuler post-move presentation is suppressed for every tracked combat participant, while Dio continues to use Foundry's public movement data and existing live drag replacement. Added regression coverage for multi-participant route ownership, round rollover, privacy and discontinuity handling.

## 0.2.466

- Extended progressive movement-route fading to stop nodes and their readouts. Each node, movement-action icon and distance label now uses the same fade factor as the route ray which arrives at that stop: newest 100%, then 80%, 60%, 40%, 20% with the existing 20% floor.
- Fixed a pointer-hit regression introduced when ruler presentation moved into `OverlayCanvasGroup` in 0.2.465. The Dio ruler is pure presentation, but its overlay container could still contribute measured bounds above Tokens after a completed drag. The dedicated ruler container now has no interactive subtree and a zero public PIXI `boundsArea`, so it cannot create an overlay hit footprint which diverts a later Token pointerdown into the canvas selection rectangle.
- Explicitly applies PIXI v8 `eventMode = "none"` after the legacy `interactive = false` alias, because the alias selects passive event mode. This guarantees both live drag and traveled-path ruler containers are omitted from hit testing while remaining rendered above Tokens.
- Extended movement-ruler visual regression coverage for synchronized stop fading and pointer-transparent overlay presentation.

## 0.2.465

- Reworked movement-ruler readout outlines. Distance text now uses PIXI v8 real glyph strokes, and image-based movement icons use equal-size radial silhouette copies instead of an enlarged black sprite underlay, producing a uniform contour rather than a thick top/bottom pseudo-background.
- Moved Dio traveled/live ruler presentation from the token-masked InterfaceCanvasGroup to the public OverlayCanvasGroup, projecting Scene coordinates into overlay coordinates on each render. Route geometry, line widths, stop circles, labels and movement icons still scale with Scene zoom as requested in 0.2.464, but now render above Token artwork instead of being occluded by it.
- Added progressive route-ray fading: the newest ray keeps the existing emphasis and each preceding ray adds 20 percentage points of transparency, with a 20% opacity floor. Both the black edge and colored core fade together; stop nodes/readouts remain fully legible.
- Added regression coverage for overlay rendering, Scene projection, true text/icon outlines and progressive ray opacity.

## 0.2.464

- Reverted only the 0.2.462 ruler-label zoom behavior requested in item 1: movement stop distance text and movement-action icons are scene-space again and scale naturally with Scene zoom, matching the pre-0.2.462 behavior. The live Token-drag replacement ruler, Token HUD spacing fix, visibility protections, online-player relocation, and macro-hotbar collision handling remain unchanged.
- Restored route-avoidance label bounds to derive their client size from the actual scene transform, so info-card collision geometry continues to match the now scene-scaled labels.

## 0.2.463

- Fixed the Foundry macro hotbar collision case introduced by the online-player-list relocation. In V14 the hotbar is an Application, so the generic Dio overlap pass correctly skipped it together with normal applications/windows. Dio now handles the macro hotbar explicitly: when the shifted online-player list actually intersects the hotbar, the hotbar is temporarily hidden and its previous inline visibility is restored when the overlap ends or the main HUD closes. The hotbar's own page/collapse/slot state is not changed.
- Extended the spatial UI regression guard so this dedicated shifted-players-to-hotbar rule cannot be lost behind the generic Application exclusion again.

## 0.2.462

- Movement-ruler stop labels and movement-action icons now keep a constant screen-space size while the Scene is zoomed; canvas pan/zoom explicitly rebuilds the overlay at the new counter-scale.
- Added a Dio live Token-drag ruler while the Core TokenRuler presentation remains suppressed. Dio consumes Foundry V14 public `TokenRulerData.plannedMovement[userId].foundPath`, keeps the Core planner/pathfinding/cost calculation, and renders the planned route with Dio path/stop styling until drop/cancel.
- Decoupled radial Token HUD button size/radius/spacing from Token scene footprint. The same controls now have the same screen-space layout for small and large Tokens; only control count/intrinsic control size can expand the ring.
- Fixed visibility leaks using Foundry semantic `Token.isVisible` for non-GM users. Current/next turn indicators, movement-range blockers, Dio token highlighting, callout cards and distance overlays no longer infer player visibility from PIXI `visible`; sight/visibility refreshes invalidate and recompute movement-range geometry so an unseen hostile/neutral Token cannot leave a revealing hole in the reachable field. Turn-indicator visibility is rechecked after async texture loading, and the native current-turn marker is explicitly suppressed when the current combatant is unseen.
- When the main Dio HUD is open, the Foundry online-player list is shifted to the right of the visible HUD footprint. Its shifted rectangle participates in the existing `hideOverlap` collision policy, so overlapping external quick-action/action HUDs are hidden exactly like those overlapped by the main Dio HUD. The player list returns to its native position when Dio closes.
- Added `spatial-ui-regression.cjs` covering ruler screen scaling/live drag, Token HUD footprint independence, semantic token visibility and player-list collision integration.

## 0.2.461

- Fixed a startup regression introduced in 0.2.460: `createTurnIndicatorOverlay` is now imported by `scripts/main.js`. The missing ESM binding caused the entry module to throw before Foundry `init`, so no Dio settings or runtime hooks were registered.
- Added an entry-module runtime smoke test to catch unresolved top-level bindings after subsystem refactors.

## 0.2.460

- Split five Token/canvas responsibilities into independent subsystems without intentionally changing gameplay or saved data: `token-hud`, `token-distance`, `movement-ruler`, `movement-range`, and `token-highlighting`. Foundry hook routing remains centralized in `main.js` so hook order is preserved.
- `token-hud/index.js` now owns its ApplicationV2 settings menu and the three Token HUD settings in addition to the existing radial HUD runtime, Stealthy adapter, elevation control and token resource bars.
- Moved target/placement/ruler-drag/token-drag/hover distance state into `scripts/token-distance/index.js`; reachable movement geometry into `scripts/movement-range/index.js`; traveled-route/Undo/TokenRuler suppression into `scripts/movement-ruler/index.js`; and hover/control/TokenHUD/Alt silhouette plus native border/nameplate/bar suppression into `scripts/token-highlighting/index.js`.
- `info-cards/index.js` no longer owns or calls silhouette/native-decoration code. Cards retain only their own presentation/content/privacy/settings/placement state and consume the movement-ruler subsystem through the narrow read-only `screenAvoidanceZones()` callback. Token-distance receives only the highlighting filter factory.
- Kept the previous `scripts/scene-overlay/{token-overlay,distance-overlay,movement-range,traveled-path}.js` paths as thin compatibility re-exports; `scene-overlay/index.js` is now explicitly a legacy composition bridge rather than the runtime owner.
- Preserved existing setting IDs, scopes/defaults, hook routing order, target/distance behavior, movement-range behavior, traveled-path formats and Token HUD third-party DOM nodes. Added a dedicated subsystem-boundary regression suite; all 22 consolidated suites and the target-preflight behavior test pass.

## 0.2.459

- Extracted the complete token callout-card domain into `scripts/info-cards/index.js`. The subsystem now owns callout/silhouette presentation state, Token visibility and ownership policy, resource/health/Stealthy/identity models, card HTML, leader-line placement and collision solving, health-estimate normalization, the dedicated settings ApplicationV2 menu, setting registration, resource visual controls, and the legacy callout-visual migration adapter.
- `main.js` now keeps only Foundry hook routing plus the historical compatibility facade used by existing call sites. The former `scene-overlay/token-overlay.js` is a three-line compatibility re-export and contains no callout-card behavior. Scene overlays expose the new subsystem as `sceneOverlay.infoCards`; `sceneOverlay.token` remains an internal compatibility alias for the distance overlay boundary.
- Preserved all existing setting IDs, scopes, defaults, saved health-estimate format, active-preset resource visuals, Token `displayName`/`displayBars` behavior, non-owner privacy gates, Stealthy masking, outline reasons, hover/Alt lifecycle and route-avoidance placement behavior. No user-facing behavior or migration format was intentionally changed by this refactor.
- Added a dedicated info-card behavior test for plain Russian defaults, legacy 0.2.457 localization-key migration, threshold sorting/deduplication and color normalization. All 21 consolidated regression suites plus the target-preflight behavior test pass.

## 0.2.458

- Health-estimate defaults are now plain editable text values stored by Dio rather than localization keys. Existing `0.2.457` values that contain `DIOHUD.Settings.InfoCards.HealthEstimate.Defaults.*` are normalized to the corresponding visible phrase when the settings UI reads them and are persisted as plain text on the next save.
- Added a dedicated “display to non-owners” section to the callout-card settings. Token name, identity, primary/secondary/tertiary resources, AC, Stealth, Perception, movement, Legendary Actions and Legendary Resistances can be enabled or disabled independently for players who do not own the Token/Actor.
- Name and resource categories remain bounded by Foundry Token `displayName` / `displayBars`; health still uses the textual estimate instead of exact HP for non-owners; Stealth/Perception continue to respect Stealthy player-HUD privacy and masking. Actor-detail categories are disabled for non-owners by default so upgrading does not silently publish extra NPC data. GMs and owners are not affected by the new visibility switches.
- Added regression coverage for plain health-estimate values and all non-owner callout visibility categories.

## 0.2.457

- Moved all token callout-card controls into a dedicated settings menu. Resource names plus the active preset's callout resource icons/colours are configured there instead of being split between Scene Overlay and Presets.
- Added configurable health estimates for non-owner players. DnD5e HP (`attributes.hp`) can be represented by threshold phrases with an independent colour per stage; the default stages are critical / severe / wounded / scratched / unharmed.
- Exact HP value/max and its fill bar are now restricted to GMs and users who own the Token or Actor. Non-owners see the configured estimate when enabled, or no HP row when estimates are disabled. Token `displayBars` visibility rules remain authoritative.
- Added regression coverage for the dedicated callout-card menu, HP-resource detection, ownership gating and estimate rendering.

## 0.2.456

- Timed casts now open the normal DnD5e usage dialog before starting. The selected spell slot, Spell Points extension option, or other configured resources are consumed at this stage; canceling the dialog does not create a cast. DnD5e creates the native concentration effect, then Dio converts it to the cast countdown without placing templates, summoning creatures, or executing subsequent actions.
- When the countdown expires, the original Activity opens its full usage dialog with the original spell level. Consumption controls are cleared and disabled, including checkboxes injected into the consumption section by other modules; DnD5e consumption is also disabled in the usage pipeline. Target and area placement happen at completion.
- Interrupted casts retain their initial resource cost. Added behavior coverage for canceled dialogs, original slot selection, Spell Points charged once, concentration, and disabled release controls.

## 0.2.455

- Minute/hour/day casting times now create a timed native DnD5e concentration effect labeled “Cast: [name]” instead of executing the Activity immediately. The Foundry V14 ActiveEffect registry tracks its timer in world/combat time. Existing “Maintenance” effects still track the duration after a spell takes effect.
- Ending concentration before the timer expires cancels the pending cast. Natural expiry executes the original Activity once through the existing DnD5e/Midi and HUD target-selection flow; targets and resource spending happen at completion.
- Native character-sheet Activity calls and direct HUD actions share this behavior. The effect records the originating actor, item, Activity and user IDs so pending casts survive page refresh. An online initiator handles the completion dialog; if they are offline, the client expiring the effect takes over.
- Added behavior checks for delayed execution, early cancellation, duplicate expiry notifications, inherited activation time, direct character-sheet use and owner-side completion after GM expiry.

## 0.2.454

- Prepared spells with a casting time in minutes, hours or days now appear on the spell panel. Other usable activation types, including legendary, lair, crew and module-defined types, appear in the special actions panel; passive `none` Activities remain excluded.
- Activities inherit the item's activation when their own activation is blank. Spell buttons carry their selected Activity ID so clicking a spell invokes the same Activity shown by the panel.
- Resource buttons for Activity-specific uses invoke the chosen Activity through the HUD's existing targeting workflow. Item-level resources retain their original `Item.use()` behavior.
- Card previews display the configured activation label and time count for minute/hour/day Activities. Added behavioral coverage for spells, action categories, passive features, resource execution and Item-level fallback.

## 0.2.453

- Initiative: when the GM creates a Combatant for a Token or an actor-only Group member, leave the optional custom Combatant image unset. Foundry resolves its own Token/Actor artwork, so a Token texture which is not a valid Combatant image file no longer rejects combatant creation. Renaming an existing Combatant no longer overrides its chosen image.
- Added behavior checks for Token-backed and actor-only combatants, existing image overrides, and permission gating.

## 0.2.452

- Moved the real-time world calendar clock into a dedicated lifecycle module. Existing settings, the single-GM authority rule, pause/combat suspension, server-time anchoring and hook order are preserved.
- Corrected the Foundry V14 `updateWorldTime(worldTime, dt, options, userId)` handler: the module's own world-time advances no longer reset its clock anchor.
- Added behavior tests for clock ownership and elapsed-time boundaries, plus an architecture map of subsystem responsibilities and safe refactoring order.
- Removed an empty temporary test file and the invalid example download URL from the distribution manifest. No automatic update URL is supplied.

## 0.2.451

- Double right-clicking an empty part of the canvas now clears the current user's native token targets even when Dio targeting is inactive or combat has not started.
- A single right-click, right-clicks over Tokens, and a double right-click with no selected targets outside targeting keep their native Foundry behavior. Context-menu suppression is limited to the canvas gesture.

## 0.2.450

- Corrected the Midi-QOL `TargetConfirmation` setting check: its client value may be a configuration object with an `enabled` property.
- Added an asynchronous bridge around registered DnD5e Activity `use()` methods so direct targeting also works when actions originate in the native character sheet or an Activity chat card. The existing HUD session remains the same when the use originates in Dio.
- Direct creature/object selections require at least one token; fixed target-count maxima are respected. Template areas allow an empty pre-use confirmation and are then placed by DnD5e. Summoning, item enchantment, forwarded/cast activities and self targets keep their native workflow.
- A superseded preflight now resolves as canceled. Added behavioral regression coverage for the classification and native Activity bridge.

## 0.2.449

- Targeting: HUD-triggered DnD5e Activities no longer require the player's Midi-QOL `Target Confirmation` client setting to be enabled. When Midi target confirmation is disabled or unavailable, Dio starts its own pre-use targeting phase before calling `Activity.use()`.
- Direct single/multiple targets and area/template Activities are recognized from the DnD5e Activity target model; self-target Activities still bypass manual targeting.
- The fallback preflight requires at least one chosen target and respects the Activity target-count maximum when present, while retaining the existing token-click, rectangle, filter, range-highlight, undo and cancel behavior.
- When Midi-QOL Target Confirmation is enabled, the existing Midi-driven integration remains authoritative and unchanged. A duplicate Midi dialog that appears after a Dio fallback preflight is auto-confirmed so the user is never asked to confirm the same target set twice.
- The fallback is scoped only to actions initiated by Dio Combat HUD and does not globally intercept native DnD5e character-sheet `Activity.use()` calls.

## 0.2.448

- Fixed player-client TargetConfirmationDialog recognition. The targeting integration no longer depends on Midi-QOL exporting the dialog class through the same global API shape as the GM client.
- HUD use sessions now remain alive while targeting is active and allow late asynchronous target dialogs to render outside combat instead of forcing the Scene tool back to Select.
- A confirmed target dialog is no longer interpreted as an aborted HUD action when closeApplicationV2 fires.
- Hand-slot attacks and action/spell panel cells invoke their concrete public DnD5e Activity first, with Item.use retained as a fallback.
- Masked player Perception/Stealth now displays `?` in the original input instead of a separate overlay grid cell, preserving the normal radial indicator geometry.

## 0.2.447

- Token HUD: the speed value beside Foundry's movement-action selector now follows the actually selected movement action instead of falling back to the actor's first available speed.
- Dedicated Walk/Fly/Swim/Climb/Burrow speeds use the actor's real prepared value. Missing Climb or Swim speed falls back to half Walk speed, matching DnD5e 5.3.3 walk-fallback movement cost; Crawl also displays half Walk speed. Other movement actions without a real speed display 0 rather than incorrectly showing Walk speed.

## 0.2.446

- Traveled Path: integrated the main HUD movement Undo button with the route cache. Undo now restores the route checkpoint from before the reverted movement instead of recording the reverse move as a new/teleport segment.
- Traveled Path: remote clients recognize Foundry V14 `revertRecordedMovement()` by its exact reverse `displace` movement and roll back the same last route operation.

## 0.2.445

- Scene Overlay / traveled path: fully suppress Foundry V14 Token Drag Ruler presentation, including the live ruler shown while dragging a token, by configuring a TokenRuler subclass whose public `isVisible` accessor is always false.
- Keeps Core movement calculation, snapping, waypoints, elevation/action data, movement history, and the standalone Measure Distance ruler intact.
- Retains `movement.showRuler = false` for post-drop movement-animation ruler suppression.

## 0.2.444

- Route movement icons: replaced the eight-copy Font Awesome outline with a true PIXI v8 round text stroke so the black contour is uniform horizontally and vertically.
- Added a dense 24-sample circular glyph fallback if a renderer/font combination rejects the native text stroke.

## 0.2.443

- Traveled path: replaced unreliable PIXI Font Awesome text stroke with an explicit black outline layer built from surrounding glyph copies, so movement-type icons have a visible black contour.
- Image-based movement icons now receive an enlarged black silhouette behind the white foreground for the same outline treatment.

## 0.2.442

- Scene Overlay / traveled path: increased the black outline thickness of route-node distance text and Font Awesome movement icons by 50% for stronger separation from map backgrounds.
- Combat Carousel: narrowed pointer hit-testing to actual interactive carousel elements. The transparent panel/viewport/strip no longer captures scene clicks; portrait cards, controls, the needed scrollbar, context menus and editors remain interactive.

## 0.2.441

- Scene Overlay / traveled path: movement type names in stop labels were replaced with the movement action icon/image configured by Foundry V14 (`CONFIG.Token.movement.actions`). Multiple movement types at one stop remain stacked vertically.
- Scene Overlay / traveled path: route line and stop-node colors now follow the profile color of the token Actor's player owner. A User whose assigned Character matches the Actor is preferred, then other player Owners deterministically; tokens without a player owner use the active GM profile color, with the existing gold only as a final fallback.
- Route distance values remain white with the existing thin black outline.

## 0.2.440

- Scene Overlay / traveled path: the active combatant now uses the same Dio hover-route renderer during its current turn as completed previous-turn routes. Core's post-drop TokenRuler animation is suppressed through the public `preMoveToken` `showRuler` switch and the public ruler presentation API; Foundry movement history itself is left intact.
- Route stop labels now show per-movement deltas in signed `+N` / `-N` form and include the localized Foundry movement-action type. Consecutive movement operations which end at the same XY point (for example walking to a point and then flying vertically there) share one node and stack their action/delta rows vertically.
- Route geometry now distinguishes revisited trajectories: a later collinear segment is offset into a nearby lane inside the same grid area instead of being drawn directly on top of the earlier segment. At interior crossings, the later segment receives a small gap so the earlier path passes through visibly, matching the requested invisible-boundary/bridge effect.

## 0.2.439

- Scene Overlay / traveled path: fixed Foundry V14 PIXI.Text construction that rendered route distance labels as `[object Object]`.
- Route stop labels now render as plain white distance text with a thin black outline and no background panel.
- Monk's Combat Details starting-location shadow is unaffected.

## 0.2.438

- Scene Overlay: traveled paths now mark each discrete movement stop with a circular node and a cumulative distance label measured along the actual route from the turn's starting position. Labels use white text with a restrained black outline for contrast.
- Scene Overlay: added the world setting “Route node size” / “Размер узлов маршрута” (8–32) to control both stop-node scale and distance-label font size.
- Scene Overlay: hover/Alt token infocards now treat the currently visible traveled route, stop nodes, and distance labels as placement obstacles and prefer positions/leader lines that do not cover or cross them.

## 0.2.437

- Scene Overlay: added a per-token traveled-path cache for Combat. Movement is recorded from Foundry V14 `moveToken` data using the public `movement.passed.waypoints` path. When a Token ends its turn, that completed route becomes its hover-visible previous-turn route. The cached route remains available throughout the Token's next turn and is replaced (or cleared if it did not move) when that next turn ends. Routes are local scene-overlay cache data and are cleared with the Combat/canvas lifecycle.
- Scene Overlay: hovering a Token with a cached previous-turn route now draws the traveled route on the canvas; leaving the Token removes the route overlay.

## 0.2.436

- Scene Overlay: current and next turn indicators now pulse smoothly in scale around their token-centered anchors. The current-turn indicator uses a slightly stronger/faster pulse than the next-turn indicator. The animation is disabled automatically when the client requests reduced motion.

## 0.2.435

- Scene Overlay: turn indicators now use Foundry V14 PrimaryCanvasObjectMixin and render in PrimaryCanvasGroup at the same elevation as their Token but one sort layer below the TOKENS layer. This lets Token meshes occlude the indicators without modifying TokenLayer ordering or Foundry UI z-index. A Token-local fallback remains if the public Primary Canvas API is unavailable.

## 0.2.434

- Scene Overlay: reverted the unsafe 0.2.433 turn-indicator parent-layer z-index experiment. Current/next turn indicators are again isolated as children of their own Token and no longer modify TokenLayer child ordering or call sortChildren on the shared layer. This intentionally restores the stable 0.2.432 rendering behavior while keeping the turn-indicator settings and assets.

## 0.2.432

- Scene Overlay: added independent current-turn and next-turn token indicators. The overlay reads the active Combat directly rather than depending on Combat Carousel state, respects Foundry's Skip Defeated setting when resolving the next combatant, and does not reveal explicitly hidden combatants to players.
- Scene Overlay: added world settings for current-turn indicator image/color and next-turn indicator image/color, exposed through the Scene Overlay settings menu with Foundry FilePickers. Default tintable SVG assets are stored in `assets/turn/current.svg` and `assets/turn/next.svg`.
- Scene Overlay: the custom current-turn indicator temporarily suppresses the Core token turn marker while it is active and restores the Core marker when the custom indicator is removed, avoiding duplicate current-turn markers without replacing protected Token methods.

## 0.2.431

- Targeting: direct LMB Token targeting is now owned end-to-end by the Dio targeting gesture, just like the custom marquee gesture. Core no longer gets the initial normal-target pointerdown, so adding/toggling one Token cannot briefly replace and visually clear the existing target pool before Dio restores it. Shift+LMB still delegates to Foundry Select.
- Targeting: added a dedicated Targeting settings menu with a Foundry image FilePicker and target-indicator color setting. The default white tintable reticle is stored at `assets/target/target.svg` and resolves as `modules/dio-combat-hud/assets/target/target.svg`.
- Targeting: the current user's documented `Token.targetArrows` presentation is suppressed while targeted and replaced with the configured PIXI image/tint. Other users' `targetPips` are left untouched. Draw/refresh/target hooks re-assert the custom presentation without overriding Foundry's protected `_refreshTarget`.

## 0.2.430

- Targeting: replaced the native Foundry Target-tool marquee gesture during DIO targeting with a DIO-owned rectangle gesture. Foundry's native marquee clears `game.user.targets` on pointerdown before rebuilding the selection on pointerup, which caused existing target markers to disappear visually while LMB was held. Existing targets now remain untouched throughout the drag; the rectangle is rendered by DIO and targets whose centers fall inside it are merged into the retained target set on pointerup. Shift-select remains delegated to Foundry unchanged.

## 0.2.429

- Targeting: separated DnD5e `target.affects.type = self` from `range.units = self`. A self-target Activity no longer starts Dio target selection and its target-confirmation prompt is auto-confirmed, while range-self Activities that target creatures/objects still use the normal Dio targeting window.
- Targeting: grace-period targets are now stored as a logical per-workflow snapshot instead of being continuously forced into Foundry's single `game.user.targets` pool. On the first turn transition the pending workflow detaches from the native pool so start-of-turn/self-target workflows can temporarily use it without overwriting the retained targets.
- Targeting: external `targetToken` events no longer mutate a detached workflow snapshot or its custom confirmation cache. When the user explicitly resumes the old targeting phase or starts its roll, the retained snapshot is restored into the native target pool immediately before continuing.
- Targeting: expiring a detached grace-period workflow no longer clears another workflow's current native targets. Passive Token updates also no longer reclaim the native target pool while the old targeting phase is detached.
- Targeting: unrelated target-confirmation applications opened while an older HUD targeting workflow remains pending are no longer hijacked by that old HUD session.

## 0.2.428

- Targeting: choosing one or more targets no longer disables the end-of-next-turn grace deadline. Only beginning the roll/action retires that automatic cancellation window.
- Targeting: active targeting now retains the local user's selected targets across the first Combat turn transition, including timer-driven automatic advancement. The remembered target set is restored after the turn swap instead of being lost to Core/system turn-change target resets.
- Targeting: explicit target changes made through the HUD confirmation UI are mirrored into the retained target set, while automatic Core untarget events during turn advancement are not allowed to erase that remembered selection.

## 0.2.427

- Targeting: refined the combat grace period. A targeting phase started during a combat turn survives the automatic timer advance and remains usable throughout the next combatant's turn. At the end of that next turn it is auto-cancelled only if the initiating client never selected a target and never began a roll.
- Targeting: target-selection progress is sticky for the lifetime of the phase (including targets already selected when the phase opens), and starting the HUD target-confirmation roll or a DnD5e attack/damage roll marks the phase as progressed. Once progressed, the combat grace deadline is retired and normal workflow completion/cancellation controls the phase.

## 0.2.426

- Targeting: ordinary LMB no longer temporarily switches to Select when pressed on a movable Token. During an active targeting phase, normal LMB remains a target-toggle gesture and therefore does not control/select the Token.
- Targeting: holding Shift now temporarily activates Foundry's native Select tool for the whole gesture, allowing normal Token selection, marquee selection, and Token dragging while targeting remains active. Releasing Shift restores the Target tool after any in-progress Select gesture finishes.
- Targeting: a phase started during an active Combat now has a turn lifetime. It survives the remainder of the starting combatant's turn and the entire next combatant's turn, then cancels through the originating workflow when that next turn ends. Deleting/ending that Combat also cancels the phase.

## 0.2.425

- Added a dedicated `targeting` subsystem as the owner of active targeting-phase state and input semantics, while keeping Foundry hook registration centralized in `main.js` for the existing subsystem architecture. Existing target-confirmation presentation/filter code remains in place for later migration.
- Targeting phases now distinguish direct single, direct multiple, and area targeting, and record which selection methods (`token`, `rectangle`, `template`, `region`) are valid for the phase.
- During an active targeting phase, LMB on a Token toggles that target without requiring Shift; LMB-drag on empty canvas keeps Foundry's native target rectangle but merges the resulting targets with the existing target set instead of silently replacing it. Direct target-count limits are enforced for single/multiple targeting; area targeting always includes the full geometric footprint.
- Owned/controllable Token dragging remains native: pressing LMB over a movable Token temporarily returns to the Select tool so drag movement is not converted into a targeting gesture, then restores the Target tool after the gesture. A simple target click restores the prior controlled-token selection.
- ESC and double-RMB on blank Scene space implement a two-stage cancel: if targets exist they are cleared first; if no targets exist the targeting phase is cancelled through the originating workflow callback. RMB on a Token is deliberately left native; an available Token is additionally controlled through public `Token.control()` so the main HUD follows it while Foundry remains responsible for opening/closing TokenHUD and Token configuration.
- Area targeting uses Foundry V14 Region containment (`TokenDocument.testInsideRegion`). DnD5e 5.3.3 activity-template Regions are identified from their `flags.dnd5e.origin`; generic Regions can be acquired while the phase is active or explicitly through the targeting API. Region movement/update, Token containment changes, Region deletion, and Token deletion keep automatic area targets synchronized.
- Exposed an initial `game.modules.get("dio-combat-hud").api.targeting` API (`begin`, `end`, `clear`, phase state, `targetRegion`, and legacy/template-target adapter) for later migration of the module's existing targeting functions.

## 0.2.424

- Built directly from the accepted 0.2.420 baseline; the discarded 0.2.421-0.2.423 round-divider experiments are not included.
- Movement Range / Combat Carousel: fixed turn-start selection integration. The movement overlay is now invalidated only when the Combat round/turn/active scene state changes, rather than on every Combat document update. Carousel timer flag writes therefore no longer erase a correctly drawn movement field.
- Movement Range: after a real Combat turn-state change, the module requests one post-update movement-range recalculation in addition to the existing public `controlToken` path. This makes the field appear whether Foundry controls the new turn Token just before or just after `updateCombat`, while normal manual Token selection continues to use the existing `Token.control()`/`controlToken` workflow.

## 0.2.420

- Combat Carousel: participants added after combat has already started now show the initiative-roll button while their initiative is unset. Once an initiative value exists, the button disappears during the running combat.
- Combat Carousel: the in-combat initiative button now uses the existing started-combat initiative roll path instead of being blocked by the pre-combat guard; future-round preview duplicates do not expose a second roll button.

## 0.2.419

- Combat Carousel: corrected the current-turn portrait lift distribution. Only one quarter of the *protruding* extra height now rises above the normal row, while the remaining three quarters extend below it, matching the intended slight top overhang and larger bottom overhang.
- Combat Carousel: re-anchored the turn timer to the actual lower edge of the scaled current-turn card, so timer placement and reserved clearance now follow the current portrait scale and bottom overhang.

## 0.2.418

- Combat Carousel: vertically re-aligned round dividers so the divider lines and round labels sit on the central horizontal axis of the carousel backing instead of being pulled by the current-turn timer clearance.
- Combat Carousel: raised the current-turn portrait so its top overhang is targeted at one fifth of the current card height while the remaining extra height stays below the portrait; initiative/footer spacing now follows only the remaining bottom overhang.
- Combat Carousel: combatants at 0 HP are now semi-transparent in the carousel in addition to the existing diagonal defeated mark, making defeated participants easier to distinguish at a glance.

## 0.2.417

- Combat Carousel: the turn timer now starts automatically when the current combatant has no active non-GM Actor owner. If at least one owning player is online, the timer remains in the waiting state and starts only after the owner confirms the current-turn notice; existing GM timer controls remain available as an override.
- Combat Carousel: owner connection changes are tracked through Foundry's public `userConnected` hook, so an owner disconnecting while the timer is still waiting immediately switches that turn to automatic timing.
- Combat Carousel: Foundry game pause now pauses a running turn timer while preserving its exact remaining time. Removing the game pause resumes only timers that were paused by the game pause; a timer paused manually by the GM stays paused. Confirming a waiting timer while the game is paused arms it to resume when the game is unpaused instead of counting down during the pause.
- Combat Carousel: automatically started turns still show current-turn notifications to locally eligible players, without granting them timer-control authority; the next-turn notice waits until that current-turn notice is acknowledged on the same client.

## 0.2.416

- Combat Carousel: added a world-level `Enable turn timer` checkbox. Disabling it removes the timer UI, stops/clears authoritative timer state, rejects timer commands, and prevents time-based automatic turn advancement while leaving turn notifications available.
- Combat Carousel: added a configurable Actor ownership threshold for current/next-turn notifications. Player clients always qualify for the character assigned to their Foundry user profile; other Actors qualify at the selected None/Limited/Observer/Owner level. GM clients are excluded from ownership-threshold matching, while an explicitly profile-assigned character still qualifies.
- Combat Carousel: notification eligibility is now evaluated independently on each player client rather than routing the notice to a single stored owner. The existing timer controller remains separate, so broader notification visibility does not grant timer-control authority.
- Combat Carousel: when the timer is disabled, current-turn notices remain confirmable as informational dialogs and next-turn notices are emitted from the turn transition itself.

## 0.2.415

- Combat Carousel: added a synchronized real-time turn timer below the active portrait with configurable duration, diameter, ring color, font color, and font size. The outer ring is thin and the inner ring is exactly twice as thick.
- Combat Carousel: the active Actor owner receives a centered turn-start prompt using the target-confirmation backdrop; multiline text and left/center/right alignment are configurable. The confirmation check starts the timer. The next Actor owner receives a brief configurable next-turn notice when the current timer starts.
- Combat Carousel: turn-timer state is stored sparsely on the Combat document and counted locally from synchronized server time; only the active GM advances the combat when the timer reaches zero.
- Combat Carousel: GM hover shows translucent pause bars over the timer; LMB pauses/resumes without resetting. RMB pauses and opens an inline seconds editor; clicking outside commits the new value and resumes.

## 0.2.414

- Combat Carousel: HP/TempHP/AC numeric indicator values now share the renamed player-visibility setting `Показывать значения индикаторов` and the existing minimum Actor permission threshold.
- Combat Carousel: NPC-until-turn and unseen-until-turn filtering are now independent checkboxes and can be enabled together.
- Combat Carousel: resource rings/values render above the current-turn glow, receive sufficient scroll-viewport clearance, and TempHP is positioned below current HP on the same vertical axis.

## 0.2.413

- Combat Carousel: reserved fixed horizontal clearance around every round divider based on the configured current-turn scale, preventing an enlarged current portrait from covering the vertical round marker without changing slot geometry between turns.
- Combat Carousel: pre-combat initiative buttons become more transparent once that combatant already has an initiative value while remaining interactive for rerolls.
- Combat Carousel: added independent GM/player camera-follow settings plus a player safety option that suppresses camera movement to combatants whose Tokens are not visible to that player, using Foundry V14 public Token visibility.
- Combat Carousel: added player visibility modes: hide NPCs until their first initiative turn, hide combatants the player cannot currently see until their first initiative turn, or show all otherwise-visible combatants. Core-hidden Combatants remain hidden from players in every mode.
- Combat Carousel: added a translucent diagonal defeated cross for combatants at 0 HP or lower.
- Combat Carousel: added `Skip defeated (0 HP)` for carousel navigation. Turn changes skip 0-HP combatants on the active GM client, including carousel turn/round controls, while leaving Foundry's Combatant defeated flag untouched.

## 0.2.412

- Combat Carousel: removed the 90 ms mouse-wheel lock; every wheel event now advances exactly one portrait cell with no time-based throttle.
- Combat Carousel: appended a full live preview of the next round after the current round (`Round N+1` plus the same initiative-order combatants), so the tape continues through real cells instead of scrolling into empty space.
- Combat Carousel: replaced symmetric centering padding with left-only centering clearance and a minimal right edge; the next-round cells now provide the continuation needed to keep late current-round turns centerable.

## 0.2.411

- Combat Carousel: removed maximum-HP/heart display.
- Combat Carousel: damage overlay now uses the exact multi-token opacity curve and occupies only the portrait area below the current-HP marker.
- Combat Carousel: unchanged combat structure is patched in place; turn-start Actor/ActiveEffect updates no longer rebuild the whole carousel.
- Combat Carousel: turn changes, wheel steps, and scrollbar snapping now use discrete one-card `scrollLeft` movement with no smooth scrolling.

## 0.2.410
- Corrected Combat Carousel HP-marker geometry: the center of the double current-HP ring now reaches the portrait top edge at full HP and the bottom edge at 0 HP instead of being artificially clamped inside the card.
- Temp HP is now rendered only when its value is positive; zero Temp HP no longer appears on hover/selection for the GM.
- Rebuilt the maximum-HP badge as an unclipped red heart with a readable outlined value and reduced the top spacing to the minimum clearance required by that badge.
- Raised the portrait row and vertically centered the left/right carousel control stacks against the normal 9:16 portrait height, independent of the enlarged current-turn portrait.
- Kept the shared carousel backing tied to normal portrait height while the current-turn portrait continues to scale from the top edge and protrude below it.
- Replaced Combat Carousel UI-zone clip-path masking with the same collision-hiding model used by the main HUD: overlapping Foundry/interface HUD elements are temporarily hidden with `visibility: hidden` and restored when the carousel disappears or the option is disabled.

## 0.2.409
- Reworked Combat Carousel turn movement so same-round turn changes preserve the existing carousel DOM and smoothly shift the viewport to the next fixed-position initiative card instead of rebuilding the whole strip. The live order remains stable, so already-acted combatants stay to the left.
- Decoupled the shared carousel backing from the enlarged active portrait. Cards remain top-aligned at the normal 9:16 size; the current portrait is now a visual scale transform anchored to its top edge and protrudes downward beyond the base-height backing.
- Rebuilt carousel HP/TempHP geometry to match the multi-token resource model more closely: the current-HP double ring is outside the portrait clipping boundary, Temp HP uses a separate circular blue backdrop and sits vertically above current HP on the same axis, and the red damage overlay has a circular cutout so it never fills the inside of the HP ring.
- Added maximum HP above each portrait on a heart underlay, with enough top clearance for the moving current-HP marker.

## 0.2.408
- Added Combat Carousel initiative values beneath portraits after initiative is rolled. A new world setting controls whether players may see initiative values, with a configurable minimum Actor ownership level; the default is LIMITED. GM initiative visibility is unrestricted and initiative is no longer leaked through portrait title tooltips when a player lacks permission.
- Added per-portrait combat resource overlay using the existing multi-token HUD visual language: the same HP-dependent red opacity curve, double brown current-HP ring, blue Temp HP orbit badge, and hover-only shield/AC presentation. The rectangular carousel geometry maps missing HP from the top edge downward while keeping the same resource styling.
- GM current HP, Temp HP, and initiative numbers are directly editable from the carousel through inline numeric editors. Actor HP/AC updates now refresh the carousel immediately.
- Added an RMB combatant menu beneath the portrait with Remove from combat (GM) and Reroll initiative (GM or owning player). Reroll uses the existing DnD5e initiative dialog path.
- Added Shift+LMB live multi-selection. Carousel portraits now toggle the actual Canvas Token controlled state without releasing the other selected Tokens, so the existing multi-token HUD updates immediately; Shift+LMB on an already selected portrait releases it again. Plain LMB collapses selection to that Token, while double-LMB still pans the camera.

## 0.2.407
- Fixed Combat Carousel turn flow: the live round now keeps Foundry's initiative order stable instead of rotating the data list around the active combatant. Combatants who already acted stay to the left, the active combatant is centered, and upcoming combatants remain to the right.
- Turn changes now preserve the previous viewport position and smoothly scroll the strip to the next active portrait, so advancing combat visibly moves the carousel left by approximately one portrait instead of rebuilding the active combatant as the first logical item.
- Retained previous rounds remain to the left of the current round and continue to participate in the same progressive carousel flow.

## 0.2.406
- Changed the Combat Carousel 🚫 control from initiative reset to encounter termination. It is always available to the GM while the carousel exists and deletes the active Combat encounter both before and after combat starts, clearing all combatants.
- Reworked current-turn presentation from a colored backdrop shared by all cards into an outline/glow applied only to the active combatant. Renamed the setting label to “Current combatant highlight” while preserving the existing setting key/value for migration safety.
- Added a separate “Combatant highlight color” setting. Hovered carousel portraits use this color, and LMB selects the corresponding scene Token and keeps the portrait highlighted while that Token remains controlled.
- Added portrait double-click camera focus using the existing Canvas pan API.
- Added centering space and centered card scroll targets so the current-turn portrait can occupy the visual center by default, including when it is the first item in the circular live segment.

## 0.2.405
- Added Combat Carousel settings to enable/disable the subsystem and to hide Foundry UI only inside the live carousel screen area. UI clipping is restored immediately when the carousel is removed, disabled, or no longer has an active encounter to display.
- Added a configurable retained-round count (1–10, default 1). During a running encounter the carousel keeps client-side snapshots of the most recent rounds, including the current round, and renders older retained rounds before the live circular round segment.
- Moved the custom horizontal carousel scrollbar above the portrait strip.
- Forced the pre-combat initiative control to an explicit square size with a fully circular backing so Foundry button-height rules cannot distort it into a rounded rectangle.

## 0.2.404
- Added the independent Combat Carousel HUD at the top of the screen whenever the active encounter contains combatants. Combatant images use fixed 9:16 cards with cover-cropping, a target-menu-style adaptive backing, per-card soft backdrops, and a stronger configurable backdrop/scale for the current turn.
- Added the “Combat Carousel” settings submenu with portrait/token image source, portrait size, current-turn scale coefficient, and current-turn backdrop color. Configured sizes are multiplied by each client’s Foundry UI scale.
- Added pre-combat initiative d20 controls. LMB opens the existing DnD5e initiative configuration dialog; GM Shift+LMB delegates the same dialog to an active OWNER player through the module’s existing remote-roll transport when available.
- Added circular round presentation: the current/upcoming combatants are followed by a vertical next-round divider and then already-acted combatants. Large encounters expose a custom horizontal scrollbar and mouse-wheel navigation in one-portrait steps.
- Added GM-only carousel controls for previous/next turn, previous/current round-start navigation, next round, initiative reset, and combat start. Round/turn navigation uses Foundry’s public Combat methods so Core remains responsible for world-time bookkeeping.
- Added a dedicated Combat Carousel regression suite and integrated it into the consolidated test runner.

## 0.2.403
- Consolidated the regression-test folder from 71 standalone test scripts plus one helper into 15 subsystem suites, one runner, and one runtime-source helper.
- Removed 35 functional-test assertions that pinned the module release number; release identity is no longer coupled to unrelated behavior tests.
- Removed historical guards whose only purpose was to forbid names/classes deleted by old refactors, while retaining current architecture and behavior contracts.
- Added `tests/run-all.cjs` and `gpt/TESTS.md` so the suite can be run as one command and its static-vs-runtime scope is explicit.
- No runtime JavaScript, CSS, localization, assets, settings, or HUD behavior changed in this release.

## 0.2.402
- Added a world setting in “Time, Effects, and Regions”: “Shift+RMB on an effect with duration” with `Do nothing`, `Decrease duration`, and `Delete effect` modes.
- Default mode is `Decrease duration`: regular RMB removes/ends a timed effect, while Shift+RMB decreases its remaining duration by one native unit.
- In `Delete effect` mode the controls are inverted: regular RMB decreases duration and Shift+RMB removes/ends the effect. In `Do nothing` mode Shift+RMB is ignored while regular RMB removes/ends the effect.
- Removing a concentration effect through either configured gesture still uses native DnD5e `Actor5e.endConcentration()`; non-timed passive-effect RMB behavior is unchanged.

## 0.2.401
- Right-clicking the native DnD5e concentration effect in the portrait HUD now ends that exact concentration through `Actor5e.endConcentration()` instead of decrementing its timer or treating it as a generic passive effect.
- Timed concentration spells now reuse the native DnD5e concentration ActiveEffect as the Dio lifecycle owner. Linked region/template UUIDs are stored on concentration itself, so deleting or expiring concentration performs the same region cleanup without creating a second `Maintenance/Поддержание` effect or a second timer.
- Non-concentration finite-duration spells keep the existing visible `Maintenance/Поддержание` ActiveEffect behavior. If a third-party workflow marks an activity as concentration but fails to create the native concentration effect, Dio falls back to the previous maintenance effect rather than losing lifecycle cleanup.
- Legacy maintenance effects created by older builds remain compatible and are still removed when their matching concentration ends.

## 0.2.399
- Updated Foundry VTT compatibility metadata from verified 14.364 to verified 14.368 after auditing Stable 7–10 core API changes; no Foundry runtime rewrite was required.
- Pinned the compatibility branch to DnD5e 5.3.3 and corrected HUD item-card reads to its canonical `system.type.value`, `CONFIG.DND5E.itemProperties`, and Activity `description.chatFlavor` fields.
- Added a Time/Effects/Regions setting for the maximum ActiveEffect timer unit (seconds, rounds, minutes, hours, days, months, years). Foundry V14 ActiveEffectRegistry membership is reconciled so the selected unit and smaller durations auto-count down/expire while larger durations remain unregistered.
- Added recognition of native round-based ActiveEffect durations for timer-boundary processing while preserving the existing HUD duration editor behavior.
- Removed the obsolete “Automatically show HUD for the GM” setting and its startup behavior; GM HUD opening remains selection-driven/multi-token aware.
- Audited D&D5e 5.3.3 suppressed spell effects and Stealthy 14 integration. No HUD override of system suppression/status semantics was added: spell source effects should be applied through Activity Applied Effects, while Stealthy’s native visible D&D5e status source is `hiding` (“Спрятаться”).

## 0.2.398
- Reorganized module configuration into dedicated Main HUD, Token HUD, Scene Overlay, and Time/Effects/Regions submenus while preserving the existing setting keys and scopes.
- Kept Presets exclusively for visual/spatial presentation. Movement-range styling, target-confirmation vertical position, and Alt infocard resource icons/colors now belong to visual presets.
- Moved distance-indicator enable/mode switches out of visual presets into Scene Overlay functional settings.
- Added a one-time world migration that preserves the active preset's former distance-mode switches and copies the former global overlay visuals into every existing preset.

## 0.2.397
- Extracted the main Combat HUD rendered surface into `scripts/main-hud/` without changing Foundry hook routing: shared UI state, portrait/panels, money/equipment/chooser popovers, root interaction listeners, tooltips, render scheduling and HUD-local cleanup now live behind a compatibility facade in `main.js`.

## 0.2.396
- Extracted the Foundry TokenHUD runtime into `scripts/token-hud/index.js` without changing hook routing or DOM ownership.
- Moved radial layout/state, elevation controls, Stealthy compatibility, third-party TokenHUD panel/control adaptation, and token resource-bar runtime behind a stable facade in `main.js`.
- Kept TokenHUD settings UI in `main.js` because it also configures scene-overlay and target-confirmation features.

## 0.2.395
- Extracted all scene-overlay presentation/state from the 0.2.394 (0.2.393-derived) baseline into `scripts/scene-overlay/`: token silhouette + hover/Alt infocards, target/placement distance overlays, and reachable movement range.
- Kept Foundry hook registration and event cadence in `main.js`; the refactor delegates existing callbacks instead of introducing update-routing optimizations.
- Scene-overlay modules receive HUD/domain helpers as injected dependencies and never call the full combat-HUD render pipeline.
- Added dedicated overlay lifecycle methods for canvas ready/teardown/pan/resize and token draw/refresh/delete while preserving existing behavior.

## 0.2.394
- Continued from the 0.2.393 baseline (not the discarded architecture-render-routing branch).
- Replaced the circular/radial token-distance backdrop with a direct dark text outline.
- Removed per-label DOM width measurement used only to size the former circular backdrop.

## 0.2.393
- Calendar/world-time ticks no longer trigger a full combat HUD render. Real-time calendar synchronization now updates visible effect-duration text in place, preserving open menus, hover cards, editors and panel state; structural ActiveEffect create/delete events still rerender normally.

## 0.2.392
- Concentration and spell maintenance Active Effects are now lifecycle documents that are always deleted when ended or expired, never retained as disabled effects.
- Direct concentration-effect deletion now also terminates matching maintenance effects so linked regions are cleaned up even when concentration ends outside Actor.endConcentration().

## 0.2.391
- Replaced concentration-owned area lifecycle with a dedicated visible “Maintenance: [spell]” Actor ActiveEffect for every finite-duration spell when timed-region cleanup is enabled.
- Maintenance effects use Foundry V14 native duration units, retain linked area UUIDs, and delete those areas when the effect expires or is removed.
- Concentration spells now get both the native concentration effect and a separate maintenance effect; ending concentration also ends the matching maintenance effect.

## 0.2.390
- Clear HUD-confirmed targets only after the matching Midi-QOL workflow reaches `midi-qol.RollComplete`, preserving them through hit/save request creation.
- Bind concentration-area lifetime only to the exact native D&D5e concentration ActiveEffect for the same activity/item, including concentration spells with no damage or other effects.

## 0.2.389
- Stabilized target-confirmation portraits by caching each target presentation for the full dialog session, preventing target toggles from alternating actor portraits and token textures.
- Added module settings for instant-area cleanup after damage and timed-area cleanup on spell expiry. Timed areas reuse D&D5e concentration effects when available or create a native-duration Actor effect named `Maintenance/Поддержание: <spell>` and store linked area UUIDs in module flags.

## 0.2.388
- Portrait LMB/RMB in target confirmation now toggles a cached target on/off instead of removing it from the cached target pool.
- Manual target enable/disable state participates in the existing undo snapshots and composes with relation/unconscious/corner filters.

## 0.2.387
- Target confirmation now keeps a temporary cached target pool for the whole confirmation session. Filters and option toggles only deactivate incompatible scene targets while keeping their portraits available as dimmed cached entries; returning the filter restores compatible cached targets.
- Undo now restores the complete previous target-confirmation snapshot: cached targets, relation filter, unconscious-target option, and corner-wrapping option.
- Fixed target portraits being compressed by global button styles by removing button geometry from portrait entries and enforcing a 62×62 circular portrait box.
- Compacted spacing inside the relation-filter and option groups.

## 0.2.386
- Reworked custom target confirmation overlay: portrait hover highlighting, click/right-click untargeting, relation filters, unconscious/corner toggles, and adaptive 8-per-row portrait layout with left-side filter column.

## 0.2.385
- Added the world setting “Synchronize calendar clock with real time”. When enabled, unpaused out-of-combat world time advances 1:1 with real elapsed time; active combat remains on Foundry/D&D5e combat time.
- Removed direct wall-clock expiration from Active Effects. Timed effects now always use Foundry world/combat time; with calendar synchronization disabled they advance only when world time or combat advances.

## 0.2.384

- Replaced the movement reachability Dijkstra/path-measurement loop with a lightweight breadth-first grid flood fill for the campaign house rule where every adjacent step, including diagonals, costs one grid distance.
- Movement reachability still checks scene bounds, token occupancy, blocked diagonal corners, and Foundry token wall collisions, but no longer rebuilds and re-measures a full terrain path for every candidate cell.
- Added wall-clock expiry for ActiveEffect durations expressed in seconds, minutes, or hours. These effects now expire when either Foundry world/calendar time or real elapsed time reaches zero, whichever happens first.
- Real-time expiry is persisted as an absolute deadline in the effect flags and is processed by a single deterministic active GM (or one active owner when no GM is online) to avoid duplicate document mutations.
- Actor-owned effects are still deleted on expiry; Item-owned source effects are still preserved and disabled. Re-enabling a finite Item source starts both its native and real-time clocks again.
- Days, months, years, and turn-based durations remain governed by Foundry's native time/combat model.

## 0.2.383

- Hardened timed ActiveEffect expiry while keeping Foundry V14 native duration/countdown handling.
- Expired Actor-owned effects continue to use Core `CONFIG.ActiveEffect.expiryAction = "delete"` and are removed normally.
- Expired effects whose actual parent is an Item are intercepted before Core can delete the source definition; the source effect is disabled instead and marked for HUD reinjection.
- Item-source expiry preserves the configured duration value, units, and expiry event rather than erasing the effect definition.
- Re-enabling a disabled finite Item effect re-anchors its native start time and clears the expired state so its configured duration starts fresh.
- The same duration restart is applied when an expired/disabled finite Item effect is re-enabled from its Item sheet or another module, preventing it from immediately expiring again from a stale start anchor.

## 0.2.382
- Distance indicators between tokens now include Token elevation as true 3D distance: `sqrt(horizontal² + elevationDelta²)`.
- Preserved Midi-QOL/Foundry horizontal measurement rules while preventing Midi-QOL height from being counted twice when its own `distanceIncludesHeight` option is enabled.
- The same elevation-aware distance is used by hover/Alt, token drag, target-selection indicators, and in-range target checks.

## 0.2.381
- Restored every distance-indicator backdrop to a true circle while sizing its diameter from the rendered `N ft` label width plus horizontal breathing room.
- Kept the `#1F1F1F` radial transparency fade on the backdrop only; the distance text remains fully opaque above it.

## 0.2.380
- Changed every distance-indicator backdrop to size itself from the rendered `N ft` label width, with horizontal breathing room instead of a fixed font-sized circle.
- Preserved the translucent `#1F1F1F` backdrop while changing its edge fade to an elliptical radial gradient that follows the label width.

## 0.2.379
- Changed every distance-indicator backdrop to a font-sized circular glow (`1em` diameter).
- Replaced the hard #1F1F1F badge edge with a radial fade to full transparency while keeping the indicator text centered.

## 0.2.378
- Fixed the preset "Token Drag" distance mode on Foundry VTT v14 by detecting the original token through the public `Token.isDragged` accessor and reading the live position from its drag-preview clone in `canvas.tokens.preview`.
- Moved every distance indicator, including target-selection and area-placement indicators, to the center of its token.
- Added a circular translucent `#1F1F1F` backplate to all distance indicators; the circle scales together with the preset indicator-size setting.

## 0.2.377
- Added preset toggles for ruler-drag, token-drag, and token-hover distance indicators, with Russian labels and explanatory text.
- Token hover distances use the selected token as the reference: hover shows one token, while holding Alt shows all visible tokens except the selected source; no source selection means no hover/Alt distances.
- Ruler drag uses the public Foundry v14 ruler destination as its reference point, and token drag follows the currently dragged token preview.

## 0.2.376
- Added preset-configurable spell/region placement reachability area color.
- Added optional target-distance labels above reachable tokens during target confirmation and Region/Measured Template placement, with configurable color and size.
- Distance labels use the same Midi-QOL/Foundry distance measurement as reach checks, display in feet, and are implemented as a non-interactive HTML overlay outside the PIXI canvas hierarchy.

## 0.2.375
- Changed target-in-range outlines during HUD target confirmation to light blue.
- Added a separate light-blue circular placement-range guide for HUD-triggered D&D5e area/template activities. It uses the existing Canvas grid highlight-layer mechanism and is shown only while D&D5e is actually placing the Region/Measured Template.
- The placement guide is cleared on completion, cancellation, canvas teardown, or session replacement and never inserts arbitrary PIXI containers into the Canvas hierarchy.

## 0.2.374
- Reworked target-range highlights to remove direct PIXI children from `canvas.interface`.
- Range highlighting now attaches the module's existing token outline filter only to eligible token meshes and removes only those filters on teardown, preventing the highlighting feature from affecting the Scene canvas hierarchy.

## 0.2.373
- Added temporary in-range target highlighting while the custom Midi-QOL target confirmation workflow is open for a HUD-triggered use.
- Range is resolved from the prepared D&D5e Activity; MidiQOL.computeDistance is preferred when available, with Foundry grid measurement as a fallback.
- Highlights are drawn on a separate non-interactive canvas overlay and are removed when target confirmation closes.

## 0.2.372
- Added a bank button to the left of the money panel that consolidates the actor wallet into the largest possible D&D5e denominations while preserving exact value and remainders.

## 0.2.371
- Added a circular reset control to the left of the money editor +/− column. It clears all money modifier inputs to zero without changing actor currency.

## 0.2.370
- Moved both currency modifier buttons to the left side of the dropdown editor in one vertical column, with `+` above `−`.

## 0.2.369
- Changed currency subtraction change-making to cascade through the nearest lower denominations instead of leaving all change in the requested denomination.
- Ordinary pp/gp/sp/cp change continues not to introduce electrum automatically; electrum is used when it is explicitly involved.
- Example: 1 gp - 1 cp now becomes 9 sp + 9 cp.

## 0.2.368
- Added an Items preset control for item quantity-indicator size.
- Reduced main currency icons again, removed hover/open glow from currency numeric values, and added green/red value flash feedback after successful add/subtract operations.
- Anchored the currency modifier editor directly below the Money panel at exactly the same width, overriding the generic popover geometry.
- Forced the plus/minus modifier controls to use circular 28×28 backplates.

## 0.2.367
- Compacted the Money panel from 76px to 60px while preserving its visual center relative to the Actions panel at every Money scale setting.
- Reduced main currency icons from 28px to 24px and increased currency value text from 13px to 14px.

## 0.2.366
- Added a currency panel anchored to the lower-left corner of the Actions panel, with preset X/Y/size controls and dynamic width matching Actions at 100% money scale.
- Added five D&D5e currency displays using system currency icons/configuration and a click-to-open modifier editor with external round minus/plus controls.
- Currency subtraction now makes change only as needed: it spends the requested denomination first, breaks higher denominations when required, and never introduces intermediate denominations unnecessarily.

## 0.2.365
- Added left/right edge fade masks for the Items panel scroll viewport; masks enable per-side based on scroll position so clipped content fades smoothly at the container edge.
- Removed translucency from container item group backplates and restored fully opaque container group regions.

## 0.2.364 — Items scrollbar moved inside the panel

- Replaced the native bottom horizontal scrollbar with a custom synchronized top scrollbar inside an enlarged internal top gutter.
- Kept the Items panel anchor and item-cell coordinates unchanged: the visual backplates grow upward instead of moving the panel.
- The scrollbar is shown only when `scrollWidth > clientWidth`; it remains absent when all item/container cells fit.
- Added draggable scrollbar-thumb and track-click navigation while preserving one-slot mouse-wheel stepping.
- Kept quantity/uses badges and the lower panel edge unclipped.

## 0.2.364 — Preserve Items lower overflow with horizontal scrolling

- Fixed the Items horizontal scroll viewport clipping the lower edge of the panel and the circular quantity/uses indicators that intentionally extend below item cells.
- Kept the panel itself at the same 76px geometry and the container-marker clearance at the same top coordinate; only the scroll viewport clipping box is extended downward.
- Moved the native horizontal scrollbar below the protruding quantity indicators so it no longer consumes or masks the lower part of the panel.
- Updated the container-slot regression check to require the expanded downward scroll viewport.

## 0.2.362 — Restore Items geometry and DnD5e 5.3.3 container capacity

- Fixed container capacity detection for the actual DnD5e 5.3.3 schema, where weight capacity is stored in `system.capacity.weight.value/units`; the older flat capacity shape remains only as a compatibility fallback.
- Restored the Items panel's pre-container left-centre anchor and exact 76px base height so adding the scroll viewport no longer shifts the configured panel position.
- Restored the original manual-slot width calculation; equipped container groups extend only the internal horizontal strip and never change the panel's configured footprint.
- Rebuilt the horizontal viewport as an absolutely positioned layer that extends upward for container markers while keeping the slots at their original coordinates and the scrollbar below them.
- Added regression coverage for the real 5.3.3 `capacity.weight` shape, rendered container groups, fixed panel width, scrollbar state, and the absence of the negative-margin layout hack.

## 0.2.361 — Restore HUD rendering after container-slot update

- Fixed a `ReferenceError` in the shared HUD image-button renderer introduced in 0.2.360. The missing drag-type parameter could abort the entire HUD render as soon as a normal rendered slot passed through the function.
- Kept container slots distinct from ordinary Items slots by resolving both `data-slot-type` and `data-drag-type` explicitly, while ordinary actions/items continue to default to their original slot type.
- Added an executable regression check that renders both a normal Items button and a container-bound Items button, so an undefined renderer parameter cannot silently pass source-pattern tests again.

## 0.2.360 — Capacity-bound container slots in the Items panel

- Equipped DnD5e `container` Items with weight capacity now add one dedicated HUD Items slot for every complete 10 lb of capacity. Capacity units are converted through `CONFIG.DND5E.weightUnits` when available, with compatibility fallbacks for common units.
- Container slots do not auto-populate. They use their own Actor-owned layout storage and can only be assigned filtered `consumable` Items whose `system.container` points directly to that container.
- Each equipped container is rendered as a separate group after the normal Items slots, with the container icon centered above its cells and vertical separators marking the group boundaries.
- Container-group backplates are translucent while the normal Items group keeps the standard opaque panel backing.
- The Items viewport keeps its existing five-slot width. Additional manual slots and container groups overflow horizontally and are scrolled one slot at a time with the mouse wheel, matching the stepped spell-panel behavior. Scroll position is preserved across HUD rerenders.
- Unequipping a container hides its generated slot group without deleting the saved assignments; re-equipping it restores the group. Reducing capacity hides out-of-range saved positions without destroying them.

## 0.2.359 — Sheet-to-HUD hand equipment synchronization

- Added reverse synchronization from DnD5e `system.equipped` changes into the HUD hand layout, including changes made directly from the Actor sheet or the equipment quick menu.
- Equipping a shield automatically assigns it to the HUD off hand. If a two-handed weapon is active, the shield replaces it and the two-handed weapon is unequipped.
- Equipping a two-handed weapon automatically assigns it to the HUD main hand, clears the off hand, and unequips an active shield. The same conflict rule applies in the opposite direction when the shield is equipped later.
- Equipping a second one-handed weapon automatically places the newly equipped weapon in the HUD off hand, replacing and unequipping the previous off-hand weapon or shield.
- Added a non-destructive first-open reconciliation so weapons/shields which were already equipped before this build can populate empty HUD hand slots.
- Marked module-originated `system.equipped` updates so the reverse-sync hook does not recurse, and serialized per-Actor reconciliation to avoid races during rapid sheet changes.

## 0.2.358 — Shields in the off-hand picker

- Added DnD5e shield equipment (`equipment` Items with `system.type.value = "shield"`) to the available Items shown when choosing the HUD off-hand slot.
- Kept the main-hand picker weapon-only; other equipment types remain excluded from both hand pickers.
- Extended hand-slot `system.equipped` synchronization to shields, so assigning a shield to the off hand equips it and clearing/replacing the slot unequips it.
- Retained a legacy `system.armor.type` fallback when recognizing shields, without broadening the filter to other equipment.

## 0.2.357 — Inventory role separation and hand equipment synchronization

- Restricted the equipment quick menu to Items whose DnD5e document type is exactly `equipment`; weapons and consumables no longer appear there.
- Restricted the Items strip and its chooser to `consumable` Items only. Weapons and equipment are excluded from that panel.
- Equipment rows with one or more DnD5e activities now expose the item name as a pointer-cursor LMB action and route use through Dio's existing HUD-use/Midi target-confirmation flow. Passive equipment without activities keeps a non-clickable name.
- Weapon assignment to either HUD hand now sets DnD5e `system.equipped=true`. Removing/replacing a weapon from the hand layout sets `system.equipped=false` unless the same weapon remains assigned to the other hand.
- Moving a weapon between main/off hand keeps it equipped, and two-handed conflict resolution also unequips the weapon displaced from the cleared hand.

## 0.2.356 — Equipment menu scroll retention, control order, and anchor

- Equipment/attunement clicks now preserve the equipment list's current scroll position instead of jumping back to the top after the HUD rerenders.
- Attunement/configuration is rendered to the left of the equip/unequip control.
- Re-anchored the equipment menu so its bottom-left corner is attached to the equipment trigger's top-right corner.

## 0.2.355 — Equipment quick menu and weapon-only hand pickers

- Added a dedicated equipment button immediately outside the portrait's lower-left vertex, with the same warm/yellow hover and active outline treatment as the HUD controls.
- Added a vertically stacked equipment menu whose bottom-left corner is anchored to the trigger's top-left corner and whose stacking order stays above the other Dio HUD elements.
- The equipment list is driven by the DnD5e equippable schema (`system.equipped`) instead of hard-coding item subtypes. Each row can equip/unequip the Item, and Items with DnD5e attunement expose an attune/unattune button.
- Repeated trigger clicks and left-clicks outside the menu close it; item-state clicks keep it open for rapid equipment changes.
- Hand assignment candidate menus now include only Items whose document type is exactly `weapon`; equipment Items no longer appear in either hand picker.

## 0.2.354 — Movement elevation readout visibility and size

- Increased the relative elevation readout from 8px to 11px.
- The elevation readout is now rendered only when the token is above or below the current Level floor; zero elevation leaves no reserved vertical label space.

## 0.2.353 — Movement widget speed/elevation readout and native movement-action sync

- Changed the portrait-edge movement readout from the old `remaining (alternate max)` format to `remaining / full speed` for the currently selected movement action.
- Added a compact `(elevation)` line above the movement speed, measured relative to the current Foundry v14 Scene Level floor/base instead of absolute world elevation.
- Kept Dio's shared per-turn spent-distance counter authoritative: switching movement actions does not reset spent distance, and vertical Token movement continues to consume the same movement budget through Foundry's measured movement cost.
- Movement-action changes made through Foundry's native Token HUD now trigger the same reachable-area recalculation as changes made through Dio's movement selector.
- Actor movement-speed updates also recalculate the reachable area for the currently controlled Token without resetting its spent-distance state.

## 0.2.352 — Movement range recalculates only at rest

- Stopped the movement-range pathfinder from recalculating during generic Token updates, combat refreshes, vision refreshes, wall/region edits, or while a Token is in motion.
- A full reachability search now runs when a Token is selected and after Token movement has actually finished.
- The movement overlay is hidden while the selected Token is moving, then rebuilt after Foundry's movement animation promise resolves.
- Moving other Tokens also refreshes the selected Token's reachable area after their movement completes, so occupied-cell obstacles remain accurate without doing work during animation.
- Sight/visibility changes now redraw only the cached reachable cells through the fog/vision filter instead of rerunning pathfinding.
- Wall/Region and combat-structure changes invalidate the cached field rather than immediately launching an expensive search.
- Explicit movement-type changes and enabling the feature can still request a deliberate recalculation because they change the movement rules themselves.

## 0.2.351 — Scrollable Token HUD settings window

- Bounded the Token HUD settings ApplicationV2 window to the current viewport height.
- Added an internal vertical scrollbar to the settings content so the growing Token HUD / Alt HUD / movement overlay options remain accessible on smaller displays and UI scales.
- The scroll is isolated to the settings window and reserves stable scrollbar space to avoid horizontal layout shifts.

## 0.2.350 — Configurable movement range appearance

- Added world settings for movement-range outline color, fill color, outline opacity, fill opacity, and corner smoothing.
- The default appearance preserves the 0.2.349 light-gray field, 50% fill alpha, white 30% outline alpha, and a mild rounded contour.
- On square grids the reachable cells are now traced into boundary loops and rendered as a rounded union, so smoothing changes the actual fill/outline geometry rather than only the line-join style.
- Corner smoothing ranges from 0% (hard grid corners) to 50% of a grid cell. Hex/custom grids keep exact cell geometry while still honoring configurable colors and opacity.

## 0.2.349 — Unified fog-aware movement range field

- Replaced per-cell green grid highlights with a single light-gray movement field: 50% fill, no internal Dio cell strokes, and a 30% white outer contour.
- The contour is derived by cancelling shared edges between reachable cells, so only the actual exterior boundary and genuine obstacle holes are outlined. Round line joins/caps soften grid corners without changing reachable geometry.
- Movement cells are now conservatively clipped to the current user's live Foundry vision using `CanvasVisibility#testVisibility`; the overlay does not render into current fog-of-war or closed line-of-sight areas.
- Added refreshes on `sightRefresh` and `visibilityRefresh` so the field follows changes in Token vision, walls, lighting, and fog immediately.

## 0.2.348 — Reachable movement range overlay

- Added an optional movement-range grid overlay for a single controlled Token. It uses the currently selected Dio movement type and the module's remaining-per-turn movement tracking, falling back to the full speed outside the active turn.
- Reachability is calculated as a local Dijkstra search over Foundry v14 grid adjacency rather than as a simple radius, so the highlighted field can flow around obstructions.
- Movement edges use Foundry's public Token collision API for walls/surfaces and the Token movement action's configured wall type.
- Other visible Tokens on the same elevation/Level are treated as occupied grid spaces; hidden/invisible Tokens are not used on player clients so the overlay cannot reveal secret creatures. Diagonal corner-cutting through occupied square-grid cells is prevented.
- Path costs use Foundry v14 terrain-aware movement APIs (`createTerrainMovementPath` + `measureMovementPath`) so Region movement costs and the system's grid-distance rules can contribute to reachability.
- The overlay renders on its own named `canvas.interface.grid` highlight layer and refreshes on Token movement/control, combat-turn changes, movement-type changes, walls, Regions, and relevant Token updates. Gridless scenes are intentionally skipped in this first cell-based implementation.
- Added a world checkbox `Подсветка доступной дистанции движения` to the existing Token HUD settings window.

## 0.2.347 — Target confirmation vertical-position setting

- Corrected the meaning of `Высота окна выбора цели`: the setting now moves the entire target-confirmation overlay vertically instead of changing its physical height.
- The slider now controls the HUD center from 15% to 85% of the viewport height; the panel itself remains a stable 230px tall.
- Added a new world setting key for vertical position so the obsolete pixel-height value from 0.2.345/0.2.346 cannot be misinterpreted as a screen position after updating.
- Default target-confirmation placement is 76% down the viewport, leaving more of the central canvas unobstructed for selecting targets.

## 0.2.346 — Target confirmation button order

- Reordered the custom target confirmation controls to: Confirm → Undo last target → Clear all targets → Cancel.

## 0.2.345 — Target confirmation control order and vertical position

- Swapped the Undo and Clear controls in the custom target confirmation HUD. The order is now Confirm → Cancel → Undo last target → Clear all targets.
- Added the world setting `Высота окна выбора цели` to Token Menu Settings. It controls the physical height of the target confirmation overlay from 220px to 520px, with 230px as the default.
- The active target confirmation overlay updates immediately when this setting changes.

## 0.2.344 — Dio target-confirmation overlay

- Replaced the visible Midi-QOL Target Confirmation window for uses initiated from Dio Combat HUD with a dedicated screen-space target HUD while leaving Midi-QOL's target validation and workflow callback authoritative.
- The custom overlay uses a softly blurred, edge-faded dark backing and displays the currently selected target portraits with compact names and Midi-provided range/cover/disposition details in their tooltips.
- Added four circular controls: confirm/roll, cancel, clear all targets, and undo the most recently selected remaining target. Target selection order is tracked while the dialog is active so undo works in reverse order.
- The native Midi-QOL ApplicationV2 window is made hidden/inert during Dio-triggered uses, preventing duplicate target-confirmation UI while its own target hooks continue to validate and refresh the selection.
- Escape now cancels the active Dio target-confirmation overlay cleanly. Non-Dio Midi-QOL uses continue to show Midi-QOL's normal confirmation window.

## 0.2.343 — Restore instant stable radial Token HUD

- Removed the circular Token HUD entry zoom and all per-button geometry transitions introduced in 0.2.337-0.2.342. The visible menu is again always a complete, stable circle with controls already at their final angle and radius.
- Kept the later hidden topology-collection phase: Foundry and third-party TokenHUD controls are collected while the HUD is invisible, then the finished radial layout is revealed instantly. Late third-party controls remain hidden until assigned a radial slot, so the temporary vertical column does not return.
- Kept the short settled update path for Stealthy active/passive replacement and similar multi-microtask topology changes, but the final state now switches directly instead of animating through geometry.
- Preserved the 0.2.342 non-visual performance improvements for TokenHUD observer filtering and event-driven Alt/hover infocard placement.

## 0.2.342 — Token HUD performance and animation pass

- Removed synchronous `offsetWidth` transition commits from the circular Token HUD. Initial whole-ring zoom and late-control entry now use frame boundaries only, avoiding forced style/layout work in the interaction turn.
- Shortened the radial animation and topology-settle timings while retaining the hidden first-layout stabilization for late third-party controls.
- Added radial geometry snapshots so value-only refreshes no longer rewrite every button position/size CSS variable when the actual circle geometry did not change.
- Filtered the TokenHUD MutationObserver to geometry-relevant control/palette/resource topology changes. Text/counter churn no longer restarts radial settle work.
- Reduced ResizeObserver feedback to the TokenHUD root only. Dio-sized child controls are no longer observed and cannot trigger redundant relayouts from Dio's own CSS writes.
- Replaced the Alt/hover infocard's permanent PIXI-ticker collision solving with event-driven, requestAnimationFrame-coalesced updates from Token refresh, canvas pan, hover/Alt and document changes.
- Coalesced repeated infocard refresh requests into one frame, with content-refresh requests promoted rather than duplicated. Cached card dimensions are reused until card content or viewport size changes.

## 0.2.341 — Restore elevation control after third-party stabilization

- Fixed the radial Token HUD elevation button disappearing after the 0.2.340 third-party-control stabilization change. The MutationObserver was incorrectly classifying Dio's own elevation indicator and +/- popover buttons as late third-party ring controls and leaving them hidden.
- The native elevation wrapper and every descendant of it are now explicitly excluded from the late-control pending state.
- Added defensive cleanup of stale pending-layout markers whenever the elevation control is created or resynchronized after a TokenHUD rerender.

## 0.2.340 — Stable first-frame radial topology

- Added an initial hidden collection phase for the replacement Token HUD. The native HUD is suppressed immediately, then Dio waits for a short quiet window so controls injected by other modules can join the first visible radial geometry.
- Third-party controls appended after the ring is already visible are marked hidden by the TokenHUD MutationObserver before the browser can paint their original column/list position. They are revealed only after Dio assigns their final radial slot and entry scale.
- Added a bounded maximum wait so a continuously mutating module cannot keep the Token HUD hidden indefinitely; later controls still enter through the normal live radial update path.
- The opening zoom now starts only after the collected control topology is stable, preventing late module buttons from appearing as a vertical tail before the circle is shown.

## 0.2.339 — True whole-ring zoom entry

- Reworked the circular Token HUD opening sequence so the complete final ring is assembled while hidden, with every control already at its final angle and radius before the first visible frame.
- Added a preparation phase that disables all root and child transitions while the final geometry is written. The visible animation now changes only one shared root scale, so the ring remains circular throughout the zoom-in instead of building a tail or spiral.
- MutationObserver and ResizeObserver relayouts are deferred until the opening zoom completes, preventing late compatibility refreshes from interrupting the shared animation and re-enabling individual button motion mid-entry.
- Removed the entry fade: the opening presentation is now a pure size zoom from the target Token centre, while normal live geometry changes retain their smooth Cartesian transitions.

## 0.2.338 — Whole-ring zoom animation and flash-free native hover replacement

- Reworked the replacement Token HUD opening animation into a true whole-composition zoom. The final circular geometry is calculated before reveal, then the complete ring scales outward from the target Token centre; individual buttons no longer travel through an expanding radial path.
- Live radial relayouts now use Cartesian x/y offsets for controls. Radius and slot changes move by the shortest screen-space path instead of interpolating rotate/translate transforms that could look like a spiral.
- Kept the settled Stealthy active/passive topology update and in-place refresh behavior from 0.2.337, while newly introduced controls still fade/scale into their final slot.
- Removed the one-frame delay from custom hover and Alt infocard activation. Token displayName/displayBars permissions are resolved directly from the Token display modes.
- Native Foundry nameplates and resource bars are now suppressed with `renderable = false` for the entire custom hover/Alt presentation, not only `visible = false`, preventing core refreshes from flashing the default Token HUD between rapid hover or Alt state changes.

## 0.2.337 — Smooth radial Token HUD transitions

- Added a circular reveal animation when the replacement Token HUD opens: controls start on a compact inner radius and smoothly expand to the final adaptive ring while fading/scaling into place.
- Radial geometry changes now interpolate continuously when the calculated radius or control angles change, including elevation updates, dynamic third-party controls and Stealthy field state changes.
- Added a short topology-settle window for MutationObserver/ResizeObserver updates so active-to-passive Stealthy replacement is measured after its DOM changes finish instead of visibly collapsing through a temporary smaller ring.
- RMB reset of Stealth/Perception now refreshes the existing Token HUD in place instead of immediately rebinding the whole Foundry TokenHUD, removing the double-layout flash while preserving the passive fallback.
- Newly introduced controls during a live HUD update fade and scale into their final radial slot. `prefers-reduced-motion` is respected.

## 0.2.336 — Legendary indicators above the infocard header

- Moved Legendary Actions and Legendary Resistances out of the Alt-HUD card body and onto the upper outside edge of the infocard. Legendary Actions sit on the left and Legendary Resistances on the right.
- External legendary indicators use compact badge groups so they remain visually attached to the card without consuming an internal row.

## 0.2.335 — Full native-border replacement and cluster-local infocard placement

- The custom Token highlight now fully replaces Foundry's rectangular Token border while the feature is enabled. The core border Graphics is kept non-renderable so it cannot flash for a frame during hover, control, right-click Token HUD, or Alt transitions.
- Added explicit silhouette-outline states for controlled Tokens and the open Token HUD, in addition to hover and Alt. Releasing one state no longer removes an outline still required by another.
- Reworked Alt infocard placement around local proximity clusters instead of one global greedy field. Nearby Tokens form connected local groups, while separated groups are optimized independently.
- Added structured rows/columns around each local Token cluster plus a local free-placement field. Cards prefer the closest valid position to their own Token, align with cards from the same cluster, and may move farther out when density requires it.
- Added a soft cluster-territory constraint and penalties for entering or routing a leader through another Token group's area, preventing cards and leaders from being attracted to unrelated groups across the scene.
- Added a deterministic local-improvement pass after the greedy seed so an early card can move to a neighboring slot when that yields a cleaner layout for the whole local group.

## 0.2.334 — Hover infocard replacement

- Ordinary Token hover now uses the same Dio screen-space infocard as Alt/highlight instead of leaving Foundry's native nameplate/resource bars visible.
- Only the hovered Token receives a card outside Alt mode; Alt still expands the presentation to all visible eligible Tokens. `Alt + hover` reuses the existing card and does not create duplicates.
- Native Token nameplate and bars are hidden only while a replacement card with permitted content is present, then restored when hover ends. Existing Token `displayName` / `displayBars` rules remain authoritative for the corresponding card sections.
- Hover and Alt lifecycles are tracked independently so releasing Alt while the pointer is still over a Token keeps that Token's infocard and disposition-coloured alpha outline visible.

## 0.2.333 — Alt HUD free placement field and stacked legendary rows

- Legendary Actions and Legendary Resistances now render as two separate right-aligned rows, one beneath the other, instead of sharing one horizontal line.
- Replaced the single-orbit callout constraint with a broader collision-aware placement field. Each infocard keeps the radial Token HUD as its minimum clearance but may move substantially farther away when a crowded token cluster needs more space.
- Placement now scores card overlap, visible Token overlap, leader-line crossings through cards or Tokens, leader-line intersections, viewport overflow, and distance from the Token. Distance is a soft preference rather than a hard orbit.
- Added mild row/column alignment preference so nearby cards can form cleaner visual groups when that does not create collisions.
- Added layout hysteresis so cards are less likely to jump between equally good positions while panning or zooming.

## 0.2.332 — Full-height Alt HUD resource fills

- Expanded the coloured Alt-HUD resource fills from a thin strip into a full-row background behind the resource icon, custom label, and numeric value.
- Increased each resource row to 18px and kept its text/icons above the fill with a subtle text shadow for readability.
- Preserved the thin white current-value edge at the bottom of the filled portion.
- Extended the resource colour fade across the full row height with additional gradient stops, producing a deeper and smoother transition to transparency toward the top.

## 0.2.331 — Alt HUD resource icons, names, and coloured gradient bars

- Added an icon picker to the left of each primary, secondary, and tertiary Alt-HUD resource-name field. Each semantic slot has an independent Font Awesome choice plus an explicit no-icon option.
- Empty resource-name fields now intentionally render no textual resource name. They no longer fall back to automatic Token/system labels; the numeric value and optional icon remain visible.
- Added an independent world colour picker for each of the three Alt-HUD resource slots. Defaults are HP red for primary, green for secondary, and SP blue for tertiary.
- Resource bars now keep a thin white current-value edge and add a slot-coloured fill fading upward to transparency, matching the visual language of the lower HP/SP fills on the portrait HUD.
- Icon, custom name, and colour remain bound to the semantic primary/secondary/tertiary slot, including when a Foundry native bar points to a different semantic resource or an adjacent slot is absent.

## 0.2.330 — Alt HUD hover, orbit layout, resource names, legendary indicators

- The alpha-silhouette highlight is now also used on ordinary Token hover, not only while Alt/highlight is active. Neutral tokens use white; friendly, hostile, and secret tokens use Foundry's disposition colour resolver. The native square Token border is suppressed while the custom silhouette is active.
- Alt callout leader lines are now a single straight segment from the Token centre directly to the nearest corner of the information card. Removed the horizontal shoulder/elbow segment.
- Replaced left/right vertical stacking with collision-aware orbital placement. Each card's nearest corner sits just outside an estimated current radial Token HUD circumference; candidate angles around the Token are scored against viewport overflow and other callout cards, with small radius expansion only when the base orbit is crowded.
- Fixed semantic resource-slot mapping when a native Foundry bar points at `resources.tertiary`: a configured tertiary resource is no longer mislabeled/reclassified as the secondary slot merely because it occupies `bar2`.
- Added world Token Menu fields for custom names of the primary, secondary, and tertiary Alt-HUD resource slots. Empty fields keep automatic Token/system labels; custom labels remain bound to their semantic slot even when another slot is absent.
- Added right-aligned Legendary Action and Legendary Resistance indicators below the resource bars when the current user may inspect the Actor and the corresponding DnD5e NPC resource has a maximum above zero. Available uses are bright and spent uses are dimmed.

## 0.2.329 — Custom Alt Token HUD test build

- Added the world setting `Включить свой Alt Token HUD` to the existing Token Menu Settings window.
- Uses Foundry v14's public `highlightObjects(active)` hook instead of intercepting the Alt key. The replacement is active only while the Token layer is the highlighted canvas layer.
- Replaces the native highlighted token border/nameplate/resource bars with a screen-space callout HUD whose typography and card geometry remain constant while the canvas zoom changes.
- Added a soft white alpha-silhouette outline as a temporary filter on the live Token mesh. It follows transparent PNG/WebP artwork and the current alpha frames of animated video token textures without creating a second video element. Video without an alpha channel still has only its rectangular frame available as a silhouette.
- The callout dynamically omits unavailable sections and respects Token `displayName` / `displayBars`, ownership/Observer permission, Stealthy's player-HUD permission, and Dio's existing blind Stealth/Perception masking.
- Initial card contents: Token name + class/level or CR, primary/secondary/tertiary tracked resources, AC, current Stealth and Perception, and available movement speeds.
- Primary and secondary use the Token's configured Foundry bar attributes; tertiary reuses the module's DnD5e tertiary-resource resolver and is omitted when already assigned to one of the two native bars.
- Callouts automatically choose a side of the token, stay inside the browser viewport, and separate nearby cards vertically while retaining a leader line to the token centre.

## 0.2.328 — Core radial Token HUD slot order

- Reordered the fixed core controls around the elevation indicator without changing the adaptive third-party layout.
- Clockwise/right of elevation is now: Show/Hide (visibility) -> Movement speed. Target and combat follow farther around the same side.
- Counter-clockwise/left of elevation is now: Change elevation level -> Forward/Backward (sort) -> Lock/Unlock.
- Added `sort` to the reserved semantic slots so re-renders and third-party DOM insertion cannot move these requested controls out of sequence.

## 0.2.327 — Stable Stealthy radial field positions

- Fixed Perception and Stealth radial pills swapping places when one field transitions between the passive fallback and Stealthy's native active input.
- The circular Token HUD no longer relies on transient DOM insertion order for the two Stealthy controls. Their semantic order is kept stable as Perception -> Stealth inside the same adaptive ring slots.
- Replacing a passive fallback with a banked native field no longer moves that skill across the other Stealthy control or changes the established visual layout.

## 0.2.326 — Stealthy v14 RMB reset compatibility

- Fixed RMB reset of radial Perception/Stealth values against the distributed Stealthy 14.0.0 build. Its token-backed `clearPerception` / `clearStealth` path sends an invalid Foundry v14 deletion update with the `-=` key set to `true`, which Foundry rejects.
- Dio Combat HUD now clears the authoritative Stealthy storage directly: actor-backed banks remove the actual Stealthy ActiveEffect, while token-backed banks remove `flags.stealthy.perception` / `flags.stealthy.stealth` using Foundry v14's required `-=` + `null` deletion form.
- The reset path resolves the current live Scene Token, clears Dio's blind-roll visibility metadata, refreshes Stealthy perception, and immediately resynchronizes the open radial Token HUD.
- Passive values remain display fallbacks only and are never written into Stealthy during reset.

## 0.2.325 — Stealthy active-bank display synchronization

- Fixed an open radial Token HUD remaining on the grey passive Perception/Stealth value after Stealthy successfully receives a new active bank.
- The compatibility control now refreshes directly from Stealthy's authoritative state after a radial skill roll and after matching Token/Actor/ActiveEffect updates instead of relying on geometry relayout alone.
- Stealthy banking now resolves the current live Scene Token before writing and re-resolves it after the awaited write before verification, avoiding stale TokenHUD document reads.
- Perception still respects Stealthy's `Bank perception rolls` toggle and passive-floor behavior: a roll below passive may bank the passive floor, while a roll above passive must display the higher active value.
- Kept Stealthy's already-banked Perception pair authoritative when its normal value already matches the final Midi/DnD5e result, avoiding an unnecessary second disadvantage die.

## 0.2.324 — Stealthy blind-roll banking repair

- Radial Stealth/Perception LMB rolls now verify that the final DnD5e/Midi-QOL result is actually banked in Stealthy instead of treating privacy metadata as an active value.
- Uses Stealthy's public `bankStealth` / `bankPerception` API against the specific Token, avoiding Stealthy's token-backed `canvas.tokens.controlled` lookup failure when a TokenHUD roll is made without that Token being controlled.
- Perception recovery respects Stealthy's `Bank perception rolls`, passive-floor, lighting-disadvantage pair, and Midi-QOL skill-disadvantage semantics.
- Midi-QOL's final skill ChatMessage can now be identified through DnD5e `system.skill`; GM-side recovery banks missing blind results from the authoritative message without persisting the secret total in Dio Combat HUD flags.
- A restricted-roll marker no longer fabricates an active `?` state when no Stealthy bank exists. Failed/missing banks remain passive, and stale privacy state is cleared after failed recovery.
- RMB still clears Stealthy's bank regardless of the manual-edit permission and also clears the privacy marker.
- Tightened the `?` mask to the numeric half of the radial pill so it cannot change layout or overflow its backing.

## 0.2.323 — Midi force-blind Stealthy privacy and edit semantics

- RMB reset on radial Stealth/Perception controls now depends only on ownership, not on the player manual-edit setting.
- The player edit setting now governs only direct numeric entry.
- Player-owned native Stealthy inputs are enabled inside the radial HUD and use Dio Combat HUD's authoritative Stealthy setter when manual editing is allowed.
- Passive fallback values can also be manually replaced with a banked value by GM, or by an owning player when the world setting allows it.
- Midi-QOL `rollSkillsBlind` is detected explicitly, including v14 message modes; forced-blind skill results are GM-visible and shown as `?` to players.
- GM-side ChatMessage capture handles Midi's Hidden blind-roll display even when the rolling player's client receives no result card.
- Added a delayed GM recovery path for missing Stealthy banks from blind skill rolls, without overwriting an already banked value.
- ActiveEffect changes now relayout the radial Token HUD so newly banked actor-backed Perception appears immediately.

## 0.2.322 — Segment focus frame fix

- Removed the browser/Foundry rectangular focus frame from interactive SVG portrait segments in multi-token and Group Actor HUD modes.
- Kept keyboard accessibility: `:focus-visible` now highlights the polygon segment itself using the existing hover styling instead of drawing a rectangular bounding-box outline.

## 0.2.321 — Secret Stealth/Perception indicators and edit permissions

- Records only the audience metadata of DnD5e Stealth/Perception roll chat messages, never the roll result.
- Active Stealth/Perception values from restricted/blind rolls display as `?` to users who were not allowed to see the originating roll; GMs always see the true banked value.
- Stealth/Perception radial values are GM-editable by default.
- Added a world Token HUD setting to allow owners to edit active Stealth/Perception values; secret values remain masked/read-only regardless.
- RMB reset respects the same edit permission and clears the stale privacy marker when returning to passive.

## 0.2.320 — RMB reset for Stealthy radial controls

- Right-clicking the radial Stealth or Perception roll icon clears Stealthy's active banked state.
- Uses Stealthy's own `clearStealth` / `clearPerception` methods, so actor-backed Hidden/Spot effects and token-backed flags are removed according to Stealthy settings.
- After clearing, the displayed number falls back to the DnD5e passive Stealth/Perception score without writing that passive score into Stealthy state.
- Refreshes Stealthy visibility and rebinds Token HUD so the passive state appears immediately.

## 0.2.319 — Synchronized movement allowance

- Movement spent/remaining state is now persisted to the Token document as a module flag for the active combat turn.
- All clients still update immediately from the public moveToken hook, while only the user who initiated the movement writes the shared flag to avoid concurrent write races.
- Opening/re-rendering the HUD or joining after movement has already occurred now restores the same movement remainder from the Token flag.
- Undo persists the restored shared movement state and marks its reverse Token update so other clients do not count the undo as fresh movement.

## 0.2.318 — Token HUD settings are world-scoped

- Changed the circular Token HUD replacement setting from client scope to world scope.
- Changed the standard Token HUD status-button visibility setting from client scope to world scope.
- Restricted the Token HUD settings submenu to the GM because it now writes world settings.
- All connected clients now read the same Token HUD configuration, so players receive the circular Token HUD when the GM enables it.

## 0.2.317 — Multi/group portrait segment name tooltips

- Added hover/focus name tooltips to portrait segments in full multi-token HUD mode.
- Added the same name tooltips to Group Actor source/member portrait segments.
- Uses the current Scene Token name when a Token exists, with Actor name as fallback for actor-only Group members.
- Portrait-segment tooltips are centered above the hovered segment and render through the existing high-z-index control tooltip layer.

## 0.2.316 — Shift portrait selection on Scene

- Shift+LMB on a solo portrait or multi/group portrait segment toggles the corresponding current-Scene Token selection.
- Additive selection preserves other controlled Tokens; Shift+LMB on an already controlled Token releases it.
- Selecting a Token pans the camera to it immediately.
- Releasing Shift recentres and fits the camera around all currently controlled Tokens using their average centre and a bounded zoom.
- Multi-token and Group Actor portrait surfaces now highlight every portrait whose live Scene Token is controlled.
- Group Actor composition remains pinned while member Tokens are selected, and ordinary multi-token composition remains visible while individual Tokens are toggled.

## 0.2.315 — Actual on-hover token bar stacking

- Reworked the resource-bar feature to target the actual canvas Token.bars container shown by Foundry displayBars/hover logic.
- Removed the early CONFIG.Token.objectClass drawBars wrapper that could miss the final DnD5e Token class/runtime redraw.
- Uses public drawToken, refreshToken, hoverToken, and canvasReady hooks to apply layout after core/system rendering.
- Native bar1 (primary) and bar2 (secondary) are now compacted into consecutive top-to-bottom rows instead of opposite top/bottom token edges.
- When DnD5e tertiary resource data exists, a third row is drawn using the existing system _drawBar renderer.
- If the secondary native row is absent, tertiary closes the gap and sits directly beneath the primary row.
- Foundry displayBars visibility is untouched, so bars still appear only on hover/owner/control according to the token setting.

## 0.2.314 — Token resource stack runtime fix

- Reworked token resource stacking to identify native bar1/bar2 resources directly from TokenDocument instead of relying on intercepted _drawBar metadata.
- The configured DnD5e primary resource bar is now the anchor; secondary and tertiary are placed immediately below it.
- Missing DnD5e secondary/tertiary bars are synthesized with the existing Token5e _drawBar renderer.
- Empty intermediate resources collapse, so tertiary moves directly below primary when secondary is absent.
- Unrelated native bars such as HP remain in their normal system position.

## 0.2.313 — Compact primary/secondary/tertiary token resource stack

- Added Dio Combat HUD ownership of DnD5e character resource-bar layout on canvas Tokens.
- Existing primary/secondary/tertiary resource bars keep their renderer and primary anchor position.
- Secondary and tertiary bars are stacked directly below the primary bar.
- Empty intermediate resource slots no longer reserve vertical space: tertiary moves up directly beneath primary when secondary is absent.
- If Foundry/another renderer does not create a configured tertiary bar, Dio Combat HUD synthesizes the missing bar inside the native Token bars container using the existing DnD5e/Core bar renderer.
- Uses libWrapper when available, with a transparent local wrapper fallback so libWrapper remains optional.

## 0.2.312 — HUD closed by default for players

- Changed the client-side `autoPlayer` setting default from enabled to disabled.
- A player entering the world with default settings now starts with the Dio Combat HUD closed instead of automatically opening their assigned character.
- The existing setting remains available, so users who explicitly want automatic opening can still enable it.

## 0.2.311 — Unified outside-click dismissal

- Added LMB outside-click dismissal for pinned HUD preview cards. Clicks inside the pinned card keep it open.
- Unified outside-click dismissal for chooser popovers, roll-selection panels, movement menus, and status menus.
- Opening triggers are excluded so a menu is not immediately closed by the same click that opened it.

## 0.2.310 — Character-name summary tooltip

- Made the solo-HUD character name a hover/focus target.
- Added a fixed tooltip centred above the portrait hexagon.
- The tooltip shows alignment, height and weight when present, plus carrying capacity with push/drag capacity, standing/running long jump, and standing/running high jump.
- Carrying capacity uses DnD5e's derived encumbrance maximum so size and system modifiers are respected.
- Length and weight values use the DnD5e system unit settings when available.

## 0.2.309 — Exhaustion arc nudged upward

- Raised the exhaustion arc upward by half of the current font height (~7 px).
- Kept the existing even distribution with 3 and 4 straddling the centre of the arc.

## 0.2.308 — Exhaustion arc vertical alignment and centering

- Lowered the exhaustion arc by roughly one and a half font heights so the digits sit on the shield arc more precisely.
- Rebalanced the arc positions so levels 3 and 4 straddle the arc centre symmetrically.
- Redistributed the remaining levels evenly outward along the same arc.

## 0.2.307 — Tighter exhaustion arc + level 6 skull

- Tightened spacing of the exhaustion arc and reduced glyph size so the markers sit on the shield arc instead of floating above it.
- Added a sixth exhaustion step rendered as a skull icon to match the DnD5e character sheet's 6 exhaustion levels.
- Kept the same interaction model: LMB sets the exact exhaustion level; RMB reduces to the level below the clicked step; hover highlights all steps up to the hovered one.

## 0.2.306 — Exhaustion arc controls

- Replaced the single large exhaustion numeral with five interactive numerals laid out along the lower AC/shield arc.
- Numerals 1–5 are positioned on the double-circle arc around the lower corner; 3 and 4 sit in the centre of the arc, with the others distributed to the sides.
- Left-click on a numeral sets that exhaustion level on the actor.
- Right-click on a numeral reduces exhaustion to the level below the clicked numeral (for example, RMB on 3 sets level 2).
- Hover/focus outlines all numerals from 1 through the hovered numeral in yellow.
- Default numeral tint uses #6EBB58 at 70% transparency.

## 0.2.305 — Feathered side edges for status backplates

- Moved most of the status-zone softness from the painted polygon to the SVG mask itself.
- Added a Gaussian-blurred mask filter per status backplate so the side borders dissolve more deeply and hide uneven polygon edges.
- Reduced the direct blur on the rendered polygon to keep the body of each backplate denser while the lateral edges stay soft.

## 0.2.304 — Softer status-zone side feather

- Increased the status group backplate edge feather from 3.2 px to 7 px.
- Kept the existing #6D4B27 fill, opacity settings, polygon geometry, dynamic row expansion and longitudinal depth fade unchanged.

## 0.2.303 — Fixed status backplate color and transparent status icons

- Status-group backplates now always render with #6D4B27 regardless of Foundry light/dark theme.
- Existing backplate opacity/gradient behavior remains unchanged.
- Status/effect icon button interiors are fully transparent in every theme.
- DnD5e status-icon wrapper backgrounds are explicitly forced transparent as well.

## 0.2.302 — Additional side status icon uplift

- Moved the left and right status icon groups upward by the same amount again.
- The total upward shift for the two side groups is now one full icon radius.
- Applied the same offset in syncEffectGeometry() so the shift persists after geometry recomputation.

## 0.2.301

- Fixed the initiative dialog subtitle for HUD-triggered initiative rolls by explicitly supplying the concrete Actor name to DnD5e `rollInitiativeDialog`, preventing a literal `undefined` subtitle in solo, multi-token, and group modes.
- Shifted only the left and right status-icon groups upward by half of one icon radius (`effectSize / 4`). Status-zone backplate geometry, gradients, pyramid growth, and row expansion remain unchanged.

## 0.2.300

- HP/SP adjustment popups now render above all hex HUD elements and neighbouring HUD panels while open.
- No geometry or adjustment behavior changed.

## 0.2.299 — Group Token lower resource controls

- Group Token full multi mode now shows the lower HP and SP resource bars instead of suppressing them.
- The lower HP/SP hit areas stay interactive and route through the existing multi/group stat-adjustment logic for the group members.
- The three lower solid corner cones added for multi-token mode are explicitly retained for Group Token full mode as well.
- Focused single-member group mode remains a normal solo HUD and is unchanged.

## 0.2.298 — Lower solid corner cones in multi-token HUD

- Added the same solid/gradient corner-cone treatment used by solo HUD to the three lower vertices of the full multi-token hexagon.
- Multi-token cones reuse the existing per-corner colors and cone gradient settings.
- Upper three vertices remain unchanged and no hand-item images are rendered in these multi-token cones.

## 0.2.297 — Multi-token resource bar colors match solo HUD

- Multi-token HP bar now uses the same red fill as the solo HP bar.
- Multi-token SP bar now uses the same blue fill as the solo SP bar.
- Geometry and multi-token resource-bar behavior are unchanged.

## 0.2.296 — Full-edge status backplates and five-icon outer rows

- Rebuilt the three portrait status-zone backplates from the actual hex edges: each outer side now spans corner-to-corner and both lateral boundaries follow rays from those corners toward the portrait centre.
- Preserved the existing content-driven inward growth, fade mask, row stepping, and pyramid layout.
- Increased the outer/first status row capacity from 4 to 5 icons for all three status groups.
- Changed the default status-zone colour to `#6D4B27`; existing presets still using the old untouched black default are migrated to the new colour while custom colours are preserved.

## 0.2.295 — Direct editing of current HP and SP

- Current HP and editable SP values in solo HUD mode are now direct numeric inputs while preserving the existing visual placement and styling.
- GM users can always edit these values directly.
- Added the world setting `Allow players to edit HP and SP`; when enabled, a player may directly edit current HP/SP only for an Actor they own.
- Maximum HP/SP values remain read-only.
- Direct edits are clamped to the resource range and update the Actor through its normal Foundry document path.
- Group/multi-token overview mode remains non-editable; focused solo-member mode uses the normal solo editing rules.

## 0.2.294 — Non-blocking delegated group rolls and local initiative

- Shift+LMB delegation for abilities, saving throws, skills, tools, and death saves now starts every selected target immediately instead of awaiting each remote player's completed dialog before moving to the next target.
- Online owners receive their roll prompts independently; targets without an active owner open locally for the GM immediately. If a remote owner later cancels or becomes unavailable, only that target falls back to the GM.
- Initiative is no longer delegated by Shift+LMB. The HUD initiative control remains a local/GM flow; player-side initiative can be handled by Combat Carousel.
- Replaced the custom initiative D20Roll dialog construction with DnD5e's native `Actor#rollInitiativeDialog` entry point after combatant preparation, removing the incomplete custom dialog metadata that produced a literal `undefined` subject line.
- Sequential processing remains unchanged for non-roll multi-token mutations and for ordinary non-delegated roll actions.

## 0.2.293 — Remote-roll runtime socket guard and initiative combatant fix

- Detects whether the currently running Foundry world actually loaded `socket: true` for Dio Combat HUD. If not, remote owner rolls fail back immediately instead of waiting for the native-socket timeout; a console diagnostic explains that the world must be reloaded/restarted after the manifest change.
- SocketLib registration now explicitly refuses to start until the runtime module manifest exposes socket support.
- Fixed group-member initiative when a member has a scene Token but no Combatant yet: the HUD now creates the missing token Combatant instead of returning `null`.
- Initiative roll messages now carry an explicit Actor/Token speaker and title, and the final DnD5e initiative call reuses the combatant already established by the HUD rather than trying to create a second context.

## 0.2.292 — Remote owner-roll transport lifecycle fix

- Fixed SocketLib registration timing: Dio Combat HUD now registers its remote-roll handler only from `socketlib.ready`, as required by SocketLib, instead of attempting registration during Foundry `init`.
- Moved the native `module.dio-combat-hud` fallback listener to Foundry `ready`, ensuring `game.socket` exists on every player client before the listener is installed.
- Reduced the fallback acknowledgement timeout from 5 seconds to 2 seconds; a healthy online-client path should acknowledge immediately.
- Initiative dialogs are now built through the standard DnD5e 5.3.x `D20Roll.build` pipeline with the concrete participant Actor set as the roll subject, avoiding third-party wrappers deriving an undefined subject from the custom HUD button or a missing scene Token.
- Added console diagnostics indicating when each remote-roll transport becomes ready on a client.

## 0.2.291 — Reliable owner roll RPC and Group initiative context

- Reworked Shift+LMB delegated roll requests to use SocketLib `executeAsUser` when SocketLib is available, retaining the module socket protocol as a fallback.
- Remote targets now include stable Actor id plus Scene/Token ids and resolve through Foundry collections before falling back to UUID resolution.
- Shift detection now also checks Foundry KeyboardManager state instead of relying only on the click event modifier bit.
- Group members without scene Tokens receive actor-only Combatants before initiative is requested, with explicit Actor name/image, preventing undefined initiative participant names.
- Initiative dialogs no longer forward a custom HUD click target into the DnD5e roll API; the dialog receives an explicit Actor-based title instead.
- Socket listeners are registered from `init`, while SocketLib registration is idempotently attempted on `socketlib.ready`, `init`, and `ready`.

## 0.2.290 — Shift-click owner roll requests

- Shift+LMB on central HUD ability checks, saving throws, skills, tools, initiative, and death saves now delegates the normal DnD5e roll dialog to an active non-GM owner of each selected Actor.
- Multi-token and Group Actor requests preserve the module's sequential per-target execution model.
- If no owning player is currently active, the normal roll dialog opens locally for the requesting GM immediately.
- If the owning player closes the requested roll dialog without rolling, loses permission, encounters an error, or disconnects while the dialog is open, the same roll is returned to the requesting GM and opened locally.
- Shared Actors prefer the active user who has the Actor assigned as their Character; otherwise a deterministic active Owner is selected.
- Added the Foundry module socket namespace declaration required for cross-client requests.

## 0.2.289 — Group-token central roll controls use group members

- Fixed empty Abilities/Saving Throws and Skills/Tools roll popovers when the full HUD is showing a DnD5e Group Actor.
- Roll-popover rows now use the first actual selected multi-token participant as their presentation actor instead of reading creature statistics from the Group Actor document.
- Roll commands remain routed through the existing selected-token dispatcher, so ability checks, saves, skills, tools, and initiative act on all current group members (or only the focused member in focused mode).
- Initiative dialogs for Actor-only group members now receive an explicit title containing the participant Actor name, avoiding `undefined` labels when no individual scene Token exists.

## 0.2.288 — Elevation editor overlays movement speed cleanly

- While the elevation editor is open, the movement-speed pill background and numeric speed value fade to 50% opacity; the movement-type icon remains fully visible.
- Raised the open elevation ring control and its popover above the movement-speed indicator so the elevation editor always renders on top.
- Split the movement-speed pill background into its own pseudo-element so it can fade independently from the movement icon.

## 0.2.287 — Circular elevation step buttons

- Forced the elevation popover `+` and `−` controls to remain true 32×32 px circles.
- Added explicit min/max dimensions, fixed flex basis, square aspect ratio, and `border-radius: 50%` so Foundry button sizing cannot stretch them into pills.

## 0.2.286 — Side-panel toggle outward offset

- Moved the side-panel toggle outward from the portrait hex by roughly one button radius along the lower-right radial direction.

## 0.2.285 — Side-panel toggle geometry refinement

- Reduced the right-side panel toggle button by 30%.
- Forced the toggle to remain perfectly circular.
- Re-anchored the toggle so the upper-left corner of its container sits on the lower-right corner of the main hex portrait.

## 0.2.284 — Toggle for the right-side panel stack

- Added a circular show/hide handle outside the lower-right corner of the main hex portrait.
- The handle hides or reveals the right-side Actions, Spells, Items, and resource-slot stack as one group.
- The handle uses the active Actions-dot accent color while panels are shown and a semi-transparent grey state while hidden.
- Added a yellow hover/focus outline to the handle.
- Hiding the side stack closes the slot/resource chooser and other dependent side-panel popovers.

## 0.2.283 — Radial pill icons anchored to the HUD ring

- Stealthy pill controls and the movement-speed pill are now anchored so the center of their inner icon lies on the circular HUD ring, instead of centering the whole elongated capsule on the ring.
- The capsule body extends outward from the ring while preserving the existing radial orientation and upright readable content.
- Added dedicated anchor-shift variables for Stealthy and movement radial pills and clear them on layout reset.

## 0.2.282 — Radial movement-speed indicator

- Extended the native Foundry movement-action control with a numeric speed indicator on its outward side.
- The control uses the same radial pill geometry as the Stealthy Perception/Stealth indicators: movement icon inward, speed value outward, while both remain upright.
- The displayed value follows the currently selected Foundry movement action (walk, fly, swim, climb, or burrow) and reads the corresponding DnD5e actor movement speed.
- The movement pill consumes only its short side for tangential ring packing, while token clearance accounts for the full radial length.
- Native movement palettes remain attached to the original Foundry control; radial palette anchoring now understands rotated pill controls and opens beyond the pill's outward corner.
- Actor movement-speed changes and Token movement-action updates trigger a radial Token HUD relayout while the HUD is open.

## 0.2.281 — Geometrically aligned radial Stealthy pills

- Fixed the uneven Stealthy pill layout introduced in 0.2.280: the entire pill now rotates onto the radial axis instead of rotating only a background pseudo-element beneath horizontally laid-out content.
- The icon and numeric value keep their centers on the pill's radial axis while each child is counter-rotated so its glyph/text remains upright.
- The icon is always on the inward side and the value on the outward side in the pill's local coordinates, independent of screen quadrant.
- Ring packing now uses the pill's short side as its tangential footprint because the long side points radially, avoiding unnecessary angular spacing around these controls.

## 0.2.280 — Radially rotated Stealthy pill background

- Stealthy compatibility controls now rotate their oval background so the pill points radially outward from the HUD center.
- The icon and numeric value remain upright and readable; only the background layer rotates.
- The background rotation is recalculated from each control's ring angle on every radial layout pass.

## 0.2.279 — Stealthy text field points outward

- Stealthy compatibility pills now place their numeric text field on the side opposite the HUD center, so the value sits outward and the skill icon stays inward.
- The outward side is recalculated from each control's ring angle on every radial layout pass.
- Left-half controls therefore render value-left/icon-right, while right-half controls render icon-left/value-right.

## 0.2.278 — Passive Stealth/Perception baseline and skill-roll buttons

- Stealthy compatibility controls now always expose both Stealth and Perception when the current DnD5e Actor provides those skills.
- When Stealthy has no active banked value, the control displays DnD5e's prepared passive skill score (`actor.system.skills.ste.passive` / `prc.passive`) without writing that fallback into Stealthy's flags.
- Passive fallback values are shown in grey; active/banked Stealthy values use the normal HUD text colour.
- The icon in each Stealth/Perception control is now a real button. Left-click opens the normal DnD5e skill-roll workflow for `ste` or `prc` through the module's existing `actor.rollSkill({ skill, event })` compatibility path.
- The roll button stops pointer propagation so opening the skill roll does not click through to the Canvas or close the Token HUD.
- Native Stealthy inputs remain authoritative when active banked values exist, and existing Stealthy storage/change handlers are preserved.

## 0.2.277 — Stealthy perception/attention fallback block

- Fixed the remaining missing Perception/attention control in the circular Token HUD.
- Stealthy intentionally omits its native Perception input when the current perception flag is passive; the compatibility layer now reads that value through Stealthy's own engine and renders a radial Perception block anyway.
- Passive Perception is display-only, matching Stealthy's decision not to expose an editable native input for passive values.
- If an active banked Perception value exists but Stealthy's native input arrives later, a temporary engine-backed control is replaced automatically by the original Stealthy input as soon as it appears.
- Native Stealthy inputs remain authoritative whenever present; their original handlers and persistence behavior are preserved.

## 0.2.276 — Stealthy field alignment and Perception reliability

- Fixed Stealthy compatibility controls so the icon and numeric input are horizontally centered as one compact pill instead of being stacked/misaligned by the generic ring-item grid.
- Perception and Stealth wrappers are now moved to the TokenHUD root while radial mode is active, avoiding the collapsed native left/right columns and preventing either field from being hidden behind ring controls.
- Expanded Stealthy input discovery to support both its canonical IDs (`ste_prc_inp_box`, `ste_ste_inp_box`) and canonical input names (`prc_inp_box`, `ste_inp_box`).
- The original Stealthy input/icon nodes and their listeners are still preserved and restored to their exact native positions when radial mode is disabled.
- The Perception control uses Stealthy's binoculars icon; the Stealth control keeps the eye-slash fallback icon.

## 0.2.275 — Stealthy Token HUD field compatibility

- Added a compatibility adapter for Stealthy v14 banked Perception (`#ste_prc_inp_box`) and Stealth (`#ste_ste_inp_box`) Token HUD fields.
- Stealthy inputs are no longer left inside the collapsed native Token HUD columns where radial controls can cover them.
- The original Stealthy input DOM nodes are preserved and wrapped as compact radial controls, so Stealthy's own change listeners and token/actor banking logic remain authoritative.
- The Perception field reuses Stealthy's binoculars icon; the Stealth field receives a compact eye-slash identifier inside the radial wrapper.
- Both fields participate in ring measurement and spacing as wide controls, preventing overlap with ordinary circular buttons.
- Disabling the circular Token HUD restores the original Stealthy DOM placement instead of permanently altering the native HUD.
- Added regression guards for Stealthy field discovery and radial styling.

## 0.2.274 — Correct local anchoring for nested Token HUD flyouts

- Fixed Token HUD Wildcard flyouts appearing far away from their radial trigger button.
- Distinguished root-positioned palettes from flyouts nested inside their own trigger control.
- Nested flyouts now use the trigger control's local coordinate system, preventing the ring radius/position from being applied a second time.
- Preserved the same outward quadrant and exact corner-to-corner anchoring rule used by native Token HUD palettes.
- Added overflow protection for nested radial flyouts so their content can extend outside the circular trigger control.

## 0.2.273 — Token HUD Wildcard radial flyout compatibility

- Added a declarative compatibility adapter for Token HUD Wildcard 4.x.
- The `thwildcard-selector` Token HUD control is now associated with its custom `.thwildcard-selector-wrap` flyout even though the module does not expose Foundry palette semantics or `aria-controls`.
- The Wildcard image selector now uses the same outward radial corner-to-corner anchoring as native Token HUD palettes instead of its own fixed right-side placement.
- Descendant image-choice buttons inside the Wildcard flyout are excluded from ring-control discovery, so they remain menu contents rather than being mistaken for additional radial HUD buttons.
- Native/semantic panel discovery remains the preferred generic path; the compatibility adapter only handles the module-specific non-semantic relationship and does not modify Token HUD Wildcard itself.

## 0.2.272 — Visibility fixed immediately left of elevation

- Moved the standard Show/Hide (`visibility`) Token HUD control to the fixed slot immediately counter-clockwise/left of the elevation indicator.
- Shifted Change Level one slot farther left while retaining the remaining fixed left-side controls and the outward palette anchoring introduced in 0.2.271.

## 0.2.271 — Level slot and outward corner-anchored Token HUD palettes

- Added Foundry v14's standard Change Level control as a fixed semantic Token HUD slot, detected by `data-action="level"` or its linked level palette.
- The fixed controls immediately to the left of the 12 o'clock elevation indicator are now, moving outward/counter-clockwise: Change Level, Hide/Show, Lock/Unlock, Token Config.
- Movement Action, Target, and Toggle Combat retain their fixed clockwise/right-side ordering; Sort and third-party controls remain adaptive in the unreserved arc.
- Reworked every linked Token HUD palette/menu except the custom elevation popover to open radially away from the ring centre.
- Palette placement is now corner-to-corner: the parent's outward corner is the exact anchor for the palette's inward corner, selected from the control's radial quadrant.
- Palette transform-origin follows that anchored corner so native open/close presentation stays spatially attached to its trigger.

## 0.2.270 — Fixed semantic positions for standard Token HUD controls

- Anchored the circular elevation indicator at 12 o'clock and reserved stable neighboring positions for Foundry's standard Token HUD controls.
- Immediately left of elevation: Sort (forward/back), then Token Config, then Lock/Unlock.
- Immediately right of elevation: Hide/Show, then Movement Action, then Target, then Toggle Combat.
- Standard controls are identified by Foundry's semantic `data-action` values rather than icon glyphs or native DOM order.
- The movement selector also supports Foundry v14's palette-trigger form by detecting the linked palette containing `movementAction` controls.
- Additional core controls and third-party module buttons remain dynamic and are packed into the unreserved remainder of the ring between Combat and Lock.
- Missing standard controls are simply skipped without breaking the relative order of the remaining reserved controls.

## 0.2.269 — Keep elevation editor open across TokenHUD updates

- The custom elevation popover no longer collapses when `+` or `−` submits a new token elevation.
- Elevation editor open/closed state and the entered adjustment amount are now stored on the live TokenHUD application instead of only on the current rendered DOM nodes.
- If Foundry re-renders the TokenHUD after an elevation update, the replacement elevation control restores the open popover and the same adjustment amount automatically.
- Switching the HUD to a different token resets this transient editor state, and explicitly closing the popover still closes it normally.

## 0.2.268 — Elevation adjustment amount

- Changed the center field in the elevation popover from a direct current-elevation editor into an adjustment-amount field.
- The circular parent indicator remains the source of truth for the token's current elevation.
- `+` now increases the current elevation by the amount entered in the center field; `−` decreases it by the same amount.
- The adjustment amount defaults to `1` when a Token HUD is created and is kept while that HUD remains open.
- The original Foundry elevation input is retained internally and receives the resulting value through its native `input`/`change` event path.

## 0.2.267 — Elevation indicator pointer-event fix

- Fixed the circular elevation indicator click falling through the native Placeable HUD to the Canvas and closing Token HUD.
- The elevation ring item, indicator trigger, popover, and popover controls now explicitly opt into pointer events.
- The indicator stops its left-button pointerdown at the custom HUD boundary before Foundry can treat it as a Canvas interaction; normal input focus inside the elevation popover remains intact.

## 0.2.266 — Circular elevation indicator with anchored popover

- Replaced the radial Token HUD elevation pill/editor with a circular numeric elevation indicator.
- The elevation indicator is now always the fixed top control of the circular Token HUD.
- Left-clicking the indicator opens an anchored popover above it with a centered numeric input, a decrement button on the left, and an increment button on the right.
- The popover reuses the native elevation input node, so standard Foundry elevation updates continue to flow through the original HUD control logic.
- Added outside-click / Escape closing behaviour and kept the displayed numeric value synchronized with input/change updates.
- Elevation now occupies a circular control footprint in ring-layout calculations instead of the previous wide pill footprint.

## 0.2.265 — Group Actor HUD is intrinsically group-mode

- DnD5e Actors of type `group` can no longer fall back to the ordinary solo-character HUD. Their canonical HUD is always the dedicated group composition.
- Group composition is now Actor-backed from `actor.system.members`; a scene Token is optional Canvas context rather than the condition that enables group mode.
- Switching scenes no longer removes member portraits merely because the previous scene-specific Group Token id is no longer resolvable.
- Group source/member focus ids are Actor-based and therefore stable across scene changes.
- Manually resolved Group Actors use the same group composition and can still focus an individual member and return to the group view.
- Multi-target status/stat/action routing in group mode continues to target group members rather than the Group Actor document itself.
- Added regression coverage for Actor-backed group mode and scene-local Token loss.

## 0.2.264 — Token HUD ring ignores token texture scale

- Removed `texture.scaleX` / `texture.scaleY` from circular Token HUD geometry.
- Tokens with the same scene footprint now use the same ring radius and button spacing even when their artwork texture scale differs (for example 1.0 vs 1.5).
- Scene footprint, canvas zoom, actual control sizes, control count, and dynamic third-party controls remain part of adaptive layout.

## 0.2.263 — Actually compact Token HUD radius and first-frame stabilization

- Fixed the reason 0.2.262 barely changed visible spacing: saved packing circumference was being redistributed back into every inter-control gap while the old token-clearance radius still dominated.
- Replaced conservative corner-diagonal token clearance with compact screen-span clearance based on the token's larger rendered dimension plus the actual ring-control half extent.
- Lowered the hard minimum ring radius in favour of a base-size-derived minimum, so small tokens and smaller control sets are no longer forced onto an unnecessarily large circle.
- The first circular Token HUD layout is now applied synchronously during `renderTokenHUD` while a temporary pending class prevents Foundry's native/intermediate layout from painting for one frame.
- Disabled CSS transition/animation on radial ring items so observer-driven recalculation cannot visually interpolate through an unintended intermediate position.
- Late third-party control discovery, ResizeObserver relayout, token/texture scale adaptation, palettes, and native action listeners are preserved.

## 0.2.262 — Compact adaptive Token HUD ring

- Reduced excessive spacing between circular Token HUD controls without sacrificing dynamic third-party button discovery or token-size adaptation.
- Ring packing now uses each control's tangential footprint (`max(width, height)`) instead of its full bounding-box diagonal. Square/circular controls therefore no longer reserve roughly 41% more arc than they visually need.
- Reduced the explicit inter-control gap from the previous 7–12 px range to a compact 4–7 px adaptive range.
- Token-footprint clearance, dynamic button sizing, wide-control handling, palette positioning, MutationObserver/ResizeObserver relayout, and native action listeners remain unchanged.

## 0.2.261 — Adaptive third-party Token HUD ring and grouped Token Menu Settings

- Reworked the optional circular native Token HUD replacement into a dynamic ring that discovers visible interactive controls regardless of whether they come from Foundry or another module.
- Added a MutationObserver so controls injected after the normal `renderTokenHUD` hook are automatically included and the ring is rebuilt.
- Added ResizeObserver and canvas-pan relayout handling so the ring responds to control-size changes, canvas zoom, token footprint, and enlarged token texture scale.
- Button size now adapts to displayed token size and large control counts instead of using a fixed 38 px size.
- Ring radius is calculated from both the token footprint and the circumference required by all current controls; large/wide controls receive extra arc space.
- Native and third-party controls retain their original DOM nodes and action listeners; only presentation and ring geometry are changed.
- Associated native palettes / aria-controlled panels are positioned outward from their own ring control.
- Added client setting `hideStandardTokenHudStatus` to hide only the standard Foundry status-selector trigger.
- Moved `replaceTokenHud` and the new status-button option out of the flat module settings list into a dedicated `Token Menu Settings` submenu.
- Primary, secondary, and tertiary tracked-resource editors remain hidden only while circular Token HUD replacement is enabled; elevation remains part of the ring.

## 0.2.260 — Optional circular Foundry Token HUD

- Added a client setting: **Replace Token HUD**.
- When enabled, the native Foundry Token HUD controls are arranged in a circular ring around the token while retaining their original Foundry actions.
- Hidden the editable tracked-resource fields from the middle Token HUD column (including any primary/secondary/tertiary resource inputs supplied by the system).
- Kept the elevation editor available as a radial control.
- Native status, movement and level palettes are preserved and positioned outward from their radial trigger buttons.

## 0.2.259 — Stable Shift deselection visuals in actor picker

- Shift multi-select mode now marks the picker itself as `is-shift-selecting`.
- While Shift selection is active, hover/focus no longer imitates the selected visual state.
- Only tiles actually present in `selectedActorIds` receive the selected highlight, so a second Shift+LMB click remains visibly deselected immediately.
- Removed the temporary per-tile `is-shift-deselected` workaround.

## 0.2.258 — Immediate Shift deselection feedback in actor picker

- Fixed the actor-picker hex grid so Shift+LMB deselection is reflected immediately while the cursor remains over the same portrait.
- The technical selection state was already correct; the stale visual was caused by the tile hover style being identical to the selected style.
- A transient deselection state now suppresses that hover highlight until the pointer leaves the tile.

## 0.2.257 — Outer-only Status icon contour

- Replaced the Status icon `text-stroke` with an outward CSS shadow contour.
- The visible icon keeps its original full thickness; the `#1F1F1F` contour is drawn around it without eating into the glyph.

## 0.2.256 — Legacy cleanup

- Removed unused pre-wedge multi-token HP/Temp HP/AC rendering helpers and their obsolete CSS.
- Removed unused older multi-command geometry helpers and retired heart/shield constants.
- Removed obsolete Inspiration-as-status lookup code now superseded by the Custom D&D inspiration counter.
- Removed orphaned runtime helpers and stale CSS selectors left behind by previous HUD iterations.
- Replaced the outdated monolithic regression test with a current smoke/regression guard while keeping the specialized regression tests.
- Preserved intentional legacy preset migration code because it is still executed for old worlds.

## 0.2.254 — Status icon contour backplate

- Replaced the independently scaled Status SVG backplate with an exact duplicate of the rendered `fa-person` icon.
- The duplicate is scaled to 1.1×, colored `#1F1F1F`, and placed directly behind the visible icon, producing a true contour instead of a stretched silhouette.

## 0.2.253 — Initiative / Rolls / Status solid backplates

- Added dark solid backplates (`#1F1F1F`) under the Initiative and Rolls buttons.
- Added a matching dark solid backplate under the Status button, scaled to 1.1× the icon.
- Backplates follow the control shapes and contain no transparent internal facet grid.

## 0.2.252 — Group member portrait source aligned with regular multi-token HUD

- Group-token member sectors now use the same portrait source priority as the regular multi-token HUD.
- Member portraits now prefer `actor.img`, matching how standard multi-token portraits are centered and framed in their sectors.
- This removes the previous bias toward placed-token textures for group members.

## 0.2.251 — Group-token source portrait rendering fix

- Group-token mode now prefers the Group Actor portrait image for the large source half instead of the token texture.
- The Group source half now renders the image with `meet` fitting instead of `slice`, preventing extreme zoom/cropping.
- Added a neutral light background fill behind the Group portrait segment for cleaner presentation.

## 0.2.250 — Native DnD5e Group-token multi HUD

- DnD5e `group` Actors now enter a dedicated multi-token HUD automatically when their single Group token is selected on the Canvas.
- The selected Group token occupies the fixed upper-left half of the portrait hex, separated by the lower-left → upper-right diagonal.
- The opposite half is divided evenly between the Group Actor's resolved `system.members`; member portraits prefer live/prototype token art and fall back to Actor art.
- Only member sectors receive HP wedges, current-HP rings, Temp HP, and AC hover indicators. The Group sector has no HP/Temp HP/AC indicators.
- The Group sector cannot enter focused solo mode. Double-left-clicking it always opens the Group Actor sheet.
- Member sectors retain the existing focused solo behavior; the real Canvas selection remains the Group token, and focused-mode token-level movement context stays bound to that source Group token.
- The multi command button is fixed at the geometric center in Group-token mode.

## 0.2.249 — Hexagonal X/N backplates at 1.1× icon scale

- Replaced the X and N backplates with solid regular hexagons.
- Removed all internal facet/grid lines from the backplates.
- Backplate size is 34.1px, exactly 1.1× the 31px X/N d20 icon size.
- Backplate color remains fixed at #1F1F1F.

## 0.2.248 — Opaque solo max values and solid d20 X/N backplates

- Removed transparency from solo-mode maximum HP and SP values; they now render at full opacity.
- Reworked the X and N button backplates to use a solid d20-shaped silhouette that matches the icon shape more closely, without any internal transparent facet mesh.
- Backplate color is fixed to #1F1F1F.

## 0.2.246 — Solid d20 backplates for X/N roll buttons

- Removed the circular preset-gradient backplates from the X and N radial roll buttons.
- Replaced them with solid d20/icosahedron-shaped silhouettes in #1F1F1F, with no internal facet grid.

## 0.2.245 — Backdrops under X/N roll buttons

- Added circular backdrops under the Х and Н radial roll buttons in both solo and full multi-token HUD modes.
- The new backdrops use the same multi-token center backdrop color and radial-gradient preset parameters as the central multi-token menu button.

## 0.2.244 — Round inspiration controls and unified solo Temp HP styling

- Forced the Inspiration +/- controls to render as true circular 18×18 buttons, including fixed flex sizing, circular clipping, and border radius.
- Restyled solo Temp HP to match the multi-token indicator: blue #556DA5 circular backdrop with white digits.
- Made the solo Temp HP backdrop diameter dynamic at 0.9× the estimated rendered Temp HP text width.

## 0.2.243 — Keep HP marker visible beyond outer hex edge

- Split multi-token resource clipping into background and marker layers.
- HP wedge fill and the central axis remain clipped by both the token-sector sides and the outer portrait hex.
- Current HP text, its double ring, Temp HP, and the hover AC indicator are no longer clipped by the outer hex contour, so the marker remains fully visible when its center reaches the outer edge.

## 0.2.242 — HP marker/front alignment across multi-token sector angles

- Fixed the geometry mismatch that made the current-HP marker drift away from the visible HP fill front, especially with 3-token and 4-token groups.
- The HP fill front is now constructed as a line perpendicular to the sector central axis, with its central-axis intersection equal to the exact current-HP marker position.
- Removed the independent Temp-HP-size offset from marker travel. The HP marker and fill front now share one axis distance.
- The central-button text-boundary clamp is applied to that shared distance, so when the marker reaches the central backdrop limit, the fill front stops at the same line instead of separating from it.

## 0.2.241 — HP marker floor tied to central button by text boundary

- Fixed multi-token HP marker positioning so the current HP text and its double ring stay tied to the HP fill line while being limited by the central button backdrop using the current HP text boundary, not the backdrop radius alone.
- This prevents the HP marker center from entering too far into the central button area when HP is low.

## 0.2.240 — Restored multi-token central axis with dynamic fade

- Restored the visible thin central axis inside multi-token HP sectors.
- Made its length dynamic: the axis stays visible through the HP ring intersection and then fades out beyond the double ring, reaching full transparency around half an HP-ring radius past the outer ring edge.

## 0.2.239 — Fixed red HP wedge with health-based transparency

- Multi-token HP wedges now always use #F41A1A instead of interpolating their RGB colour.
- At exactly 100% HP the wedge is fully transparent.
- Below 100% HP the wedge begins at 70% transparency (30% opacity), ramps smoothly to 20% transparency (80% opacity) at 25% HP, and remains at that minimum transparency from 25% to 0 HP.

## 0.2.238 — HP marker center limit and stronger damaged-wedge visibility

- Limited the current-HP marker center so it can move inward only as far as the outer boundary of the central multi-token button backdrop.
- Kept 100% HP fully transparent, but made the HP wedge start at 25% opacity immediately below 100% HP and ramp to the existing 70% opacity at 0 HP.

## 0.2.237 — Restore multi-token sector interaction and reduce HP ring radius

- Reduced the current-HP double-ring radius by 25% from the 0.2.236 size while preserving ring stroke widths and Temp HP attachment logic.
- Removed pointer-event capture from the AC hover overlay that was covering multi-token portrait sectors and blocking their native hover highlight and click selection.
- AC shield hover is now driven by the corresponding portrait sector itself, so the same interactive polygon controls highlight, click-to-focus, and AC preview.

## 0.2.236 — Temp HP badge sized by temp HP text width

- Corrected the multi-token Temp HP badge sizing rule: the circular badge diameter is now exactly 0.9× the rendered width of the Temp HP text, instead of being derived from the HP ring size.
- Kept the Temp HP badge and digits above the double HP ring, with the same center position as in 0.2.235.

## 0.2.235 — Temp HP badge sizing and stacking

- Set the multi-token Temp HP circular backdrop diameter to 90% of the current-HP double-ring outer diameter.
- Moved the Temp HP backdrop and digits above the current-HP double-ring in SVG paint order so they visibly overlay the ring.

## 0.2.234 — Multi-token Temp HP restoration and HP-scale ring cutout

- Restored the multi-token Temp HP badge to the earlier blue backing (#556DA5) with white digits and removed the green blurred backing.
- The moving double HP ring now cuts a transparent circular hole through the dynamic HP wedge, so the wedge no longer renders underneath the current-HP marker.

## 0.2.233 — Temp HP anchored to the current-HP double ring

- Moved the full-multi Temp HP badge off the fixed outer-edge position.
- Its center now sits at the outward intersection of the sector center axis and the midpoint between the inner and outer HP rings.
- Temp HP therefore follows the moving current-HP marker as the HP wedge changes.

## 0.2.232 — Larger current-HP double ring

- Doubled the radius of the double circular outline around the current HP value in multi-token sectors.
- Kept the existing #6D4B27 color and 1:2 outer/inner stroke thickness ratio unchanged.

## 0.2.231 — Multi-sector wedge clipping, AC anchor, and HP rings

- Clipped full multi-token HP wedges not only by their sector boundaries but also by the outer portrait hex contour.
- Anchored the hover AC shield tooltip to the exact center point of the current HP label position.
- Added double thin circular HP rings around the current HP value in multi-token sectors, using #6D4B27 with a 1:2 outer/inner stroke thickness ratio.

## 0.2.230 — Restore multi-token rendering after HP-wedge rebuild

- Fixed a runtime ReferenceError in the new multi-token HP wedge colour interpolation which caused the full multi-token render to abort and leave the previous solo HUD visible.
- Made the HP wedge colour interpolation self-contained so selecting 2+ tokens can no longer depend on missing colour helper functions.
- Removed the obsolete multi-sector ray colour preset field left behind after the ray was removed by the HP-wedge redesign.
- Corrected the module package version metadata.

## 0.2.229 — Rebuilt multi-token resource sectors as HP wedges with hover AC tooltip

- Removed the split heart/shield art, inline AC digits, and central multi-sector HP/AC labels.
- Replaced each multi-token sector with a dynamic HP wedge that fills the full sector width and shrinks along the sector axis as HP decreases.
- Added dynamic HP wedge colouring from fully transparent white at 100% HP to semi-opaque red at 0% HP.
- Moved Temp HP and its circular badge to the outer hex edge opposite the sector apex.
- Made current HP values travel along the sector axis from the outer edge toward the center as HP decreases, while capping font size at the solo current-HP size and shrinking only when needed to fit.
- Added per-sector hover AC tooltips showing a standard shield icon with centered white AC value.

## 0.2.227 — Multi-sector values, temp HP lock, and central axis ray

- Moved multi-token sector HP and AC values closer to the central axis and lifted them outward by half their text height.
- Locked Temp HP and its badge directly above the HP/AC values with a gap equal to one third of the badge height.
- Added a central-axis ray over the split heart/shield art and beneath the Temp HP badge, fading out smoothly after passing the Temp HP position.
- Added a preset color control for the multi-token sector central-axis ray.

## 0.2.226 — Audited multi-sector depth and edge masks

- Corrected the split heart/shield radial placement mathematically: their inward-facing lower tips now pass the central d20 centre by about 10% of icon size instead of stopping about 10% short.
- Replaced the ineffective fill-based side fade with SVG alpha masks so the original heart/shield colours, outlines and shadows are preserved while the outside 20% dissolves softly toward each sector edge.
- Applied the requested 30% transparency to the complete heart/shield artwork group, including outline/shadow treatment, while keeping HP/AC/temp values fully opaque above it.
- Verified the central d20 remains above the overlapping split icons, and the temp HP circle remains above the icon art but below numeric values.
- Updated the multi-sector regression test to the current geometry and added checks for centre overlap, 70% art opacity and 20% side masks.

## 0.2.225 — Deeper split-icons with sector-edge fade

- Moved the multi-token split heart/shield pair deeper toward the central d20 so their inward-facing lower tips reach the button center and extend slightly past it.
- Set the split heart and shield art to 70% opacity (30% transparent).
- Added a soft sector-edge transparency fade so the outer side of each half-icon dissolves toward the sector boundary across roughly 20% of its depth.
- Adjusted temp HP offset to stay clear of the enlarged deeper icon composition.

## 0.2.224 — Larger multi-sector heart and shield split icons

- Increased the shared heart/shield icon scale inside the full multi-token central sectors so the split icons fill their half-sectors much more strongly across the available width.
- Rebalanced the icon radial offset, HP/AC value placement, and temp HP offset to match the larger split-icon composition.
- Slightly increased HP/AC font size for readability with the new larger heart/shield anchors.

## 0.2.223 — Rebuilt multi-token central sectors

- Replaced the former AC-only dynamic command wedges with a per-token composite resource unit aligned to each token-sector bisector.
- Each resource unit uses the same shared scale within a group, derived from the limiting sector diameter, and shrinks automatically as the number of token sectors increases.
- Heart and shield occupy the same rotated footprint with their lower tips facing the sector apex: only the left half of the heart and the right half of the shield are visible, split exactly on the sector axis.
- HP and AC values remain horizontal and are centered within their respective visible halves.
- Temporary HP is centered on the sector axis outward from the HP/AC pair; its circular backdrop renders above the heart/shield backplates and below all numeric text.
- The entire composite resource unit is clipped by the actual sides of its token command sector.
- Removed the old separate multi-token heart/temp indicator layer from full multi-token rendering.
- Replaced the former central wedge fill with a circular backdrop beneath the central d20 button.
- Reused the existing multi-sector preset keys for the circular center backdrop so existing saved values migrate automatically; the preset section now contains both its color and radial gradient controls and is relabeled accordingly.
- Multi-token gradient distance controls now display pixel units consistently.

## 0.2.222 — Correct DnD5e condition descriptions in status picker

- Fixed status-picker hover cards showing `Описание отсутствует` for conditions whose rules text is stored behind DnD5e's status `reference`.
- Unapplied picker statuses now build a transient `ActiveEffect.fromStatusEffect(statusId)` and use its DnD5e-generated `@Embed[...]` description, matching the description source used by actually-applied status effects.
- The transient preview effect is never created on the Actor and does not alter status state.
- Duration text is only shown for real embedded/applied effects, not transient preview documents.

## 0.2.221 — Identity, return-arrow, and Temp HP spacing polish

- Reduced the secondary portrait identity text (race/type and class-level/CR) by 1px, from 13px to 12px.
- Rebuilt the focused-group return arrow with a shorter right-hand shaft and moved it toward the group icon by the corresponding amount while keeping the icon gap.
- Increased the dynamically calculated gap between current HP and the Temp HP separator/badge cluster by 2px without removing width-aware automatic alignment.

## 0.2.220 — Softer temporary HP badge

- Increased temporary HP backing transparency from 50% to 60% (alpha reduced from 0.50 to 0.40).
- Added a soft 1.5px blur to the circular backing edge without blurring the temporary HP number itself.

## 0.2.219 — Temporary HP badge

- Added a circular `#6CB063` backing at 50% opacity behind the temporary HP value.
- Changed temporary HP text color to `#B6AFEF` while preserving the existing number position and outline treatment.

## 0.2.218 — Picker toggle polish, stronger resource labels, and status hover cards

- Shortened the focused multi-token return arrow tail and kept a clear gap between the arrow and the group icon.
- Further compacted the HP/SP adjustment popup horizontally by tightening button and input column widths.
- Hardened hex-picker sequential selection so once Shift-group selection begins, repeated LMB on the same portrait toggles that hex on or off until Shift is released.
- Added a thin black outline and stronger shadowing to HP/SP/Temp HP numeric labels for readability on busy backgrounds.
- Increased the portrait secondary identity line font size by 2px for race/class and GM type/CR readouts.
- Added full DnD5e-style description hover cards to status icons inside the status-selection submenu.

## 0.2.217 — Stable panel controls and lower resource labels

- Re-anchored the Actions kind buttons and Spell level buttons to stable lower-left panel reference geometry so horizontal panel growth no longer moves dependent controls.
- Repositioned current HP/SP values to 60% of the lower-corner backing sides (midpoint + 10%) and aligned each maximum value vertically beneath it outside the hex contour with a small gap.
- Reworked the focused multi-token return icon so the wider/thicker left arrow sits beside the group icon without overlapping it.
- Reduced horizontal spacing in the HP/SP adjustment popup while keeping the existing controls and input sizes.

## 0.2.216 — Prevent duplicate transferred effects in HUD

- Fixed duplicate Item effect entries introduced in 0.2.215 by removing unconditional enumeration of every `Item.transferredEffects` document from the actor effect list.
- Enabled transferred effects continue to come from the actor's normal `appliedEffects` pipeline.
- Item-owned passive effects disabled by HUD right-click are marked with a module flag and only those marked disabled source effects are re-injected into the HUD, allowing them to remain visible and be re-enabled without exposing unrelated Item effect definitions.
- Preserved Actor-owned passive deletion and Item-owned passive disable/re-enable behavior.

## 0.2.215 — Passive effect RMB ownership-safe handling

- Added RMB handling for effects without adjustable duration.
- Actor-owned passive effects are deleted from the Actor, while Item-owned transferred effects are never deleted from their source Item and are toggled disabled/enabled instead.
- Disabled Item-owned transferred effects remain visible in the HUD by including `Item.transferredEffects` in the effect source set.
- Disabled effect icons render grayscale at 50% opacity and can be re-enabled with RMB.
- Added effect UUIDs to HUD effect buttons so disabled Item effects are resolved against the correct embedded Item even when effect IDs collide.
- Reused the Custom D&D selected-status propagation guard when deleting Actor-owned passive effects.

## 0.2.214 — Actor-picker blacklist and Shift toggle selection

- Added `Group Map` to the actor-picker blacklist using exact full-name matching.
- Added a world-level `Blacklist` settings button with an editable one-name-per-line window for adding or removing future actor-name filters.
- Kept semantic DnD5e group/encounter filtering in addition to the editable name blacklist.
- Made Shift+LMB portrait selection an explicit toggle: first Shift+LMB selects a portrait, repeated Shift+LMB on the same portrait deselects it, while other selected portraits remain unchanged.
- Added `aria-pressed` state to picker tiles so the visual selected state and interaction state stay synchronized.

## 0.2.213 — Picker tooltip stacking, semantic Group filtering, and close placement

- Raised hovered/focused actor-picker tile wrappers above sibling tile stacking contexts so character-name tooltips render over all portraits.
- Switched Group Actor exclusion to DnD5e's own `actor.system.isGroup` semantic flag, with `group`/`encounter` document-type fallbacks.
- Moved the HUD close button to the outside of the portrait hex upper-left vertex, preserving the requested half-radius edge gap.

## 0.2.213 — Picker tooltip stacking and Group Actor filtering

- Raised the hovered/focused actor-picker tile wrapper above sibling hex stacking contexts so name tooltips always render over portraits.
- Replaced the Group Actor filter with DnD5e's semantic `actor.system.isGroup` check, retaining document-type fallbacks for `group` and `encounter`.
- Moved the HUD close button from the upper-right to the upper-left portrait vertex; the nearest button edge is approximately half its radius from the hex vertex.

## 0.2.212 — Corrected picker hex geometry, group filtering, and HUD close placement

- Corrected actor-picker tile containers to an exact 1:1 `48px × 48px` box; the pointy-top polygon now forms a true regular hexagon inside that square.
- Replaced the previous loose tile offsets with a conventional staggered honeycomb grid growing upward and to the right, with consistent 3px gaps.
- Matched picker hex outer contour thickness to the HUD portrait outer contour (`3px`) using `#6D4B27`, with `#B8B8B7` backing behind the portrait.
- Hardened DnD5e Group Actor exclusion by checking the raw Foundry Actor document type (`actor._source.type`) and applying the filter both when building candidate lists and when activating a picker group.
- Moved the HUD close button to the outside of the portrait hex upper-right vertex; its nearest edge sits approximately half a button radius away from the vertex.

## 0.2.211 — Actor-picker hex grid and sticky HUD close button

- Reworked Players-list picker tiles into a regular pointy-top hex grid with equal-side hex proportions, `#6D4B27` outer contour, and `#B8B8B7` portrait backing.
- Filtered out `group` type Actors from both player-owned and GM-recent picker candidate lists.
- Reduced the Players-list picker d20 buttons by 20%.
- Added a dedicated round HUD close button near the portrait's upper-left corner; canvas deselection no longer closes the HUD.
- Canvas-selected solo and multi-token HUDs now stay open after deselection by preserving the last canvas group as a sticky HUD source until the HUD is explicitly closed or a new source is chosen.

## 0.2.210 — Scene-independent actor-picker groups

- Extended the existing multi-token HUD with an Actor-backed group source for Shift selections made from the Players-list actor picker.
- Picker-created groups no longer require Tokens on the currently active Canvas and no longer alter the current Canvas token selection.
- Each Actor participant automatically reuses a live Token when that Actor is present on the current Scene; otherwise the HUD keeps the participant as an Actor-only group member.
- Multi portrait rendering, focused-solo switching, HP/SP edits, AC/HP indicators, ability/skill/tool rolls, status state, timed statuses and Actor-sheet double-click now resolve through the unified group participant layer.
- Full-group status application/removal for Actor-backed groups uses direct guarded ActiveEffect operations so it does not fall back to the current-Canvas TokenHUD selection or trigger Custom D&D selected-token propagation.
- Explicitly controlling a Canvas Token exits a picker-created Actor group and returns the HUD to the normal Canvas-selection source.
- Picker-created Actor groups persist across Scene changes; current-Scene Token contexts are re-resolved on each render.

## 0.2.209 — Portrait sheet shortcut and player-list actor picker

- Added a client setting that enables opening an Actor sheet by double-left-clicking its HUD portrait in both solo and multi-token portrait modes.
- Added actor-picker d20 buttons beside Foundry v14 Players-list rows.
- Player-row pickers show Actors with OWNER permission for that User; the local client is additionally restricted to Actors it can control unless it is a GM.
- The GM picker shows the configured number of most recently selected GM Actors while excluding Actors owned by any non-GM User.
- Actor picker entries render as hex portrait tiles fanning upward/right from the source button, with hover highlighting and centered name tooltips.
- Normal LMB opens a solo HUD for the chosen Actor without changing canvas token selection.
- Shift+LMB supports multi-selection; releasing Shift closes the picker and forms the existing multi-token HUD from the chosen Actors' controllable Tokens on the current Scene.
- Added the `Количество персонажей в кнопке выбора` / `Characters in actor picker` setting and a hidden per-client GM recent-Actor history.

## 0.2.208 — Custom D&D focused-status propagation bypass

- Fixed the actual source of status leakage from multi-token focused solo mode when Custom D&D's "Toggle Status Effects on Selected Tokens" option is enabled.
- Focused status creation/removal now uses direct ActiveEffect document operations scoped to the focused Actor instead of `Actor.toggleStatusEffect`.
- During the focused create/delete operation, the module uses Custom D&D's documented-in-source `flags.custom-dnd5e.ignore` compatibility guard so Custom D&D's global create/delete hooks do not mirror the change to the rest of the controlled tokens.
- The temporary guard is removed after focused status creation, preserving normal Custom D&D group behavior for later full-multi operations; deletion uses the guard only for the effect being removed.
- Updated the focused multi-token regression test so it verifies this propagation bypass and rejects a return to `Actor.toggleStatusEffect` in the focused branch.

## 0.2.207 — Focused multi-token status isolation

- Fixed status application/removal in the "solo inside group" mode.
- Root cause: the native TokenHUD status action operates on the currently controlled token selection, so proxying through TokenHUD still affected every selected token even though the HUD target list had already been narrowed to the focused portrait.
- Full multi-token mode still uses the native TokenHUD group action.
- Focused group-solo mode now uses Foundry V14's public Actor.toggleStatusEffect API directly on the focused token Actor, preserving the external multi-token selection while isolating the status change.
- The same focused routing is used when applying a status with a custom duration.

## 0.2.206 — Hand item description previews

- Main-hand and off-hand controls now reuse the existing action/spell item description card whenever an actual item is assigned to that hand.
- The normal `Основная рука` / `Вторая рука` hover label remains visible alongside the description preview.
- Middle-click on a visible hand-item preview pins the card using the existing pinned-preview behavior, allowing the cursor to leave the hand control and scroll the description.
- While any preview card is pinned, middle-click anywhere in the document now closes it; the same global close behavior also applies to action/spell previews.

## 0.2.205 — Mutually exclusive stat and inspiration submenus

- Opening the Inspiration +/- submenu now closes an open HP/SP adjustment submenu.
- Opening an HP or SP adjustment submenu now closes the Inspiration +/- submenu.
- Re-clicking the currently active trigger still closes its own submenu as before.

## 0.2.204 — Multi-focus completion audit

- Completed the interrupted multi-token focused-solo implementation audit.
- Ensured focused group portraits use the full solo visual layer while keeping the portrait itself split into selected-token sectors.
- Prevented solo Rolls / X / N interactions inside a focused group from re-opening the full multi-token command state.
- Kept the solo status selector at its normal solo position in focused-group mode.
- Made the temporary-HP badge reduction exactly 30% relative to its prior adaptive diameter.
- Added a dedicated regression check for multi-focus selection preservation, solo-panel rendering, return-to-group behavior, resource-indicator movement, and temp-HP styling.

## 0.2.203 — Multi focus completion audit

- Completed the interrupted multi-token focus-mode pass and audited all solo/group state branches.
- Group-focus portrait panels no longer inherit the full-multi CSS class, so solo hand rings, corner fills, and other solo portrait elements remain visible as required.
- The focused-mode status selector now uses true solo positioning even when three or more tokens remain selected.
- Replaced the return control group glyph with the three-silhouette `fa-users` icon and localized its tooltip.
- Added full transient-state cleanup when entering another focused portrait or returning to the full group.
- Preserved the previously requested 50% distance reduction toward the lower hex corner for solo numeric resource indicators and the 30% temp-HP badge reduction.

## 0.2.202 — Multi focus mode and resource indicator adjustments

- Moved solo-mode HP, SP, and temp-HP numeric indicators closer to the lower hex corner.
- Reduced the multi-token temporary HP badge diameter by 30%.
- Restored the solo temp-HP numeric color to the blue separator color.
- Added multi-token portrait focus mode: clicking a portrait segment keeps the token group selected but opens the full solo HUD for that chosen token inside the grouped portrait layout.
- Added a centered “return to group” button for exiting the focused solo-in-group view.
- Kept the chosen portrait segment visibly highlighted while focused.

## 0.2.201 — Inspiration click, HP styling, and solo resource positioning

- Changed LMB on the Custom D&D inspiration counter to simply spend 1 point by decreasing the counter, with no status-effect linkage.
- Refined the inspiration +/- buttons to keep their backplates perfectly circular.
- Changed HP and SP numeric colors to `#FFFFFF` in both solo and multi-token displays.
- Changed the multi-token HP heart backplate color to `#C44545`.
- Lowered the multi-token temporary-HP circular badge beneath the current HP value in the stacking order.
- Shifted the solo-mode numeric resource indicators closer to the lower hex corner.

## 0.2.200 — Inspiration and central d20 hover refinement

- Removed the obsolete CSS `::after` Inspiration tooltip so only the shared body-level tooltip remains; this eliminates the duplicate `Вдохновение` / `Inspiration` label.
- Changed Inspiration hover/focus feedback from glowing the numeric value to glowing the d20 glyph itself along its alpha contour.
- Added the same accent-color and d20 glow behavior used by the existing roll/initiative controls to the central multi-token group-menu d20, including its active/open state.

## 0.2.199 — Multi-token HP heart backplates

- Added a heart-shaped backplate behind each multi-token HP value in color `#F3EAD8`.
- The heart now scales dynamically to the displayed current and temporary HP values.
- Added a circular temp-HP backplate above the heart using the former temporary-HP color.
- Changed the temporary-HP numeric value color to `#F3EAD8`.

## 0.2.198 — Multi-token sector layering and gradient controls

- Raised the multi-token group-menu child buttons above the dynamic multi-token sector backplates with explicit z-index ordering.
- Added a dedicated set of preset gradient controls for the dynamic multi-token sectors, mirroring the existing solid-cone gradient controls.
- Added the corresponding layout fields and live preset preview for the multi-token sector gradient.
- Applied the new radial gradient settings directly to the dynamic multi-token sector SVG fill.

## 0.2.197 — Multi-token AC shield scaling and sector color preset

- Enlarged the adaptive shield under each multi-token AC value so it remains more visible beneath the number.
- Explicitly kept the multi-token AC sector SVG layer below the central group-menu button when they overlap.
- Added a new preset color parameter: `Multi-token sector color` / `Цвет сектора мультитокена`.
- Wired the dynamic multi-token AC sectors to use that preset color instead of a fixed hard-coded fill.

## 0.2.196 — Multi-AC cornered edge and shield

- Replaced the straight outward side of each multi-token AC sector with a bent edge whose corner is centered exactly on the AC value.
- Added a shield icon beneath each AC value as an underlay; the shield size now adapts to the number of selected tokens to reduce overlap risk.

## 0.2.195 — Multi-AC segment outer edge offset

- Moved the outer side of each multi-token AC segment so it is drawn behind the AC value at a distance of 1.5 value-scales from the AC center.
- The outer side remains a straight 180° line while its midpoint stays aligned to the segment bisector.

## 0.2.194 — Multi-token corner arcs

- Multi-token mode now always renders both the thin and thick corner arcs at all six vertices.
- Solid corner cone fills are suppressed in multi-token mode.
- Removed the previous special-case corner decoration that only rendered one cone/arc assembly for two tokens and a solid status backdrop for three or more.

## 0.2.193 — Multi-token command geometry and native controls

- Moved each multi-token AC value 1.5x closer to the central d20.
- Corrected the segment principal sides to follow the actual token-sector boundaries; for two tokens these are the vertical split and the matching lower hex edge.
- Changed the two-piece outer segment edge to a 180-degree straight closure.
- Replaced the provisional lettered multi-token child controls with the HUD's existing Initiative, Status, and Rolls controls, retaining their original classes, icons, colors, hover states, tooltips, and command logic while only relocating them to the approved radial positions.
- Reused the normal Rolls radial for the existing Х and Н children instead of maintaining a separate visual implementation.

## 0.2.192 — Multi-token central command group

- Replaced the old scattered multi-token command placement with a new central command group.
- Added a central `d20` command button using the same footprint as the single-token Rolls control, with a `#DEB378` main glyph and an oversized muted `#252423` backing silhouette beneath it.
- Added a dynamic AC segment backdrop: one brown `#6D4B27` segment per selected token, each anchored at the common center and displaying only that token's AC value in white.
- For two selected tokens, the shared center sits on the lower vertex of the portrait hex; for three or more, it sits at the portrait center.
- Added an upward radial submenu from the central button with `Инициатива`, `Выбор статуса`, and `Броски`.
- Preserved the existing multi-token HP / temp HP values and pushed them outward with explicit clearance from the new central group.
- Fixed the multi-token status rendering so the old standalone status trigger is suppressed while its menu still works from the new radial child button.
- Wired the shared HUD hover-tooltip system to the new multi-token radial child buttons.

## 0.2.191 — Inspiration d20 backing correction

- Removed the solid backing silhouette mistakenly added to the initiative d20 in 0.2.190.
- Added that second solid muted-black d20 silhouette beneath the Inspiration counter instead.
- The silhouette has no facet cut-outs and is slightly larger than the brown `#6D4B27` d20 so it remains visible only as a thin outer rim.

## 0.2.190

- Added a second, slightly oversized muted-black solid d20 silhouette beneath the Initiative d20.
- The lower silhouette has no facet grid and remains visible only as a thin outer rim around the normal d20 glyph.
- The death-save skull state is unchanged.

## 0.2.189

- Moved the `Х` / `Н` child-d20 hover labels into a fixed body-level tooltip so the portrait panel's filter/isolation stacking context can no longer place them behind action/spell/item panels.
- Added a `#6D4B27` d20 backing behind the Custom D&D `inspiration` counter while keeping the numeric value centered in green.
- Added a centered `Вдохновение` / `Inspiration` hover label 8px above the inspiration counter, matching the fixed label geometry used by Rolls / Status / Initiative.

## 0.2.188

- Pinned the Strength skill group to the top of the left column in the Skills / Tools submenu.
- Rebalanced all remaining ability groups by rendered group height so the two skill columns stay as even as possible.
- Actors without a Strength skill group retain the previous contiguous balancing fallback.

## 0.2.187

- Moved tool-proficiency rolls into the Skills submenu; the separate `И` d20 child control was removed.
- Renamed the `Н` hover label and combined roll-panel title to `Навыки/Инструменты` (`Skills / Tools`).
- Repositioned the two remaining child d20 controls tightly around the parent Rolls d20: `Х` on its upper-right facet and `Н` against its right facet.
- Reduced the child-control footprint from 52px to 32px so the requested close placement does not leave the child hit areas stacked over one another.

## 0.2.186

- Added optional compatibility with Custom D&D 5e numeric actor counter `inspiration` without declaring Custom D&D as a required dependency or importing/patching its code.
- Displays the resolved Inspiration counter in green on the portrait vertical axis above the actor identity.
- Hover outlines the counter text; RMB toggles side `−` / `+` controls; adjustments are limited to 0..5.
- LMB spends one counter point only when a configured `Вдохновение` / `Inspiration` status can be applied; missing/already-active status leaves the counter unchanged.
- Counter writes use the actor's existing `flags.custom-dnd5e.counters.<key>.value` flag so Custom D&D retains ownership of the data and can observe the Actor update normally.

## 0.2.185

- Re-anchored hand hover labels to the visual center of each hand control rather than the top edge of its taller 53x76px click target.
- Hand labels now use a centered virtual 30x30 control footprint, matching Status / Rolls / Initiative vertical placement while preserving the existing 8px gap.
- Hand chooser/popover geometry remains unchanged.

## 0.2.184

- Hand hover labels are now anchored to the hand buttons themselves, centered above each button with the same fixed 8 px gap used by the HUD roll-style labels.
- Hand labels no longer follow the mouse cursor.
- Hand chooser/popover anchoring was not changed.

## 0.2.183

- Repositioned main-hand/off-hand hover labels to match the status, rolls, and initiative tooltip placement: horizontally centered above the pointer with an 8px vertical gap.
- Kept the body-level tooltip layer so hand labels remain above neighbouring HUD controls.
- Preserved hand chooser anchoring and interaction geometry unchanged.

## 0.2.182

- Moved main-hand/off-hand hover labels out of the hand buttons into a fixed body-level tooltip so neighbouring HUD stacking contexts cannot cover them.
- Hand tooltips now follow the actual pointer with a 5px gap and flip at viewport edges.
- Preserved the existing chooser geometry; hand chooser bottom-left remains anchored to the triggering hand control top-right.
- Hand tooltip labels now use the existing localized `DIOHUD.MainHand` / `DIOHUD.OffHand` strings.

## 0.2.181-v35

- Replaced the v34 custom timed-effect scheduler with Foundry V14 native `ActiveEffect.duration` and `ActiveEffect.registry`.
- Shift+LMB duration input now writes native `duration.value`, `duration.units`, `duration.expiry`, and a fresh native `start` anchor.
- Core `CONFIG.ActiveEffect.expiryAction` is set to `delete`, so expired Actor effects are removed by Foundry and disappear from Tokens/HUD through the normal ActiveEffect document lifecycle.
- LMB/RMB duration adjustment now re-anchors the native remaining duration instead of converting the effect to a DIO-owned timer.
- Removed the one-second DIO expiry sweep, custom pause clock, combat re-anchoring, and timer UUID registry.
- Added one-time cleanup/migration for v34 `flags.dio-combat-hud.effectTimer` effects.
- HUD/tooltip refresh continues through Foundry ActiveEffect hooks plus combat/world-time updates.

## 0.2.181-v34

- Added Shift+LMB timed-status application with a numeric duration field and units: seconds, turns, minutes, hours, days, months, years.
- Timed effects use server-synchronized elapsed time outside combat and freeze while Foundry is paused.
- In combat, physical-time durations advance at 6 seconds per round; `turn` durations advance only on the affected actor's own turns.
- Actor-sourced timed effects are deleted on expiry; item/ability-sourced effects are disabled.
- Applied-effect tooltips show live remaining duration in the top-right corner.
- LMB/RMB on an applied timed effect adds/subtracts one configured duration unit; native finite durations are adopted into the same timer system on first adjustment.

## 0.2.181-v29

- Corrected the fixed HP/SP current-value anchor: it now uses the former zero-resource clamp point beside the bottom AC cone (`bounds.max`), rather than the opposite hand-corner clamp (`bounds.min`).
- Maximum values remain vertically aligned beneath the current values with the existing downward spacing; temporary HP and its divider continue to align to the resulting HP stack.

## v27
- Rotated HP, temporary-HP and SP numeric labels to follow the corresponding lower hex edge/resource bar.
- Left-side values use +30.299339°, right-side values use -30.299339°, preserving centered placement on or below the edge.

## v26
- Reworked HP/SP numeric labels on the slanted resource bars.
- Maximum values are fixed under each full bar at its midpoint, outside the hexagon, at 30% opacity.
- Current values follow the moving leading edge of the fill and are centered on the bar thickness.
- Current/temp HP label travel is clamped against the actual solid-cone geometry at both ends of the bar.
- Temporary HP follows its own fill edge; while temporary HP is positive, the current HP value is shown at 50% opacity.

## v25
- Reduced the centered hand-button LMB/focus circle radius by 50%: 16.25px radius / 32.5px diameter.

## v24
- Parent controls now stay highlighted while their dropdown/popover is active: status, roll launcher, roll submenu, movement, and hand chooser controls.
- Hand buttons now use a centered circular LMB/focus indicator instead of the previous rectangular outline. The circle radius is 1.3x the 25px hand-icon size (32.5px radius / 65px diameter).


## v22
- Added a per-preset cone gradient direction selector: Inward / Outward.
- Outward reverses the opacity mask so the cone is opaque at its apex and fades toward the HUD interior.
## v21 preset tuning rebuild

- Rebuilt from v17.
- Added per-corner outer/inner/solid colors, button/shield/AC colors.
- Added true radial cone opacity mask measured from each cone apex to its own radius.
- Added precise slider + numeric controls, editable HEX values, live saving, and a gradient preview.

## 0.2.180
- Changed the AC shield fill/stroke to #392919.
- Raised the entire AC shield, including its value, by one quarter of the shield height while preserving the value's internal offset.

## 0.2.179
- AC shield fill is now black.
- Raised the AC value by 6px while preserving the shield geometry.

## 0.2.179
- Removed the AC label from the bottom shield.
- Reduced the AC shield size and vertically centered the numeric value.
- Recolored the shield to the HUD line/text color and the AC value to white.

## 0.2.177
- Restored direct corner-to-corner anchoring for chooser popovers; removed the 0.2.176 parent-panel re-anchoring.
- Candidate lists now scroll internally while preserving 9px inner padding, including the bottom edge.
- Candidate rows reserve a stable 44px height.
- Item/action candidate artwork is contained inside a fixed 36x36 clipped icon box with object-fit: contain, preventing artwork from escaping rows or the chooser shell.

## 0.2.176
- Action and item chooser popovers now overlay their parent HUD panels instead of anchoring to the individual slot: their left edge follows the parent panel and their bottom edge is inset from the lower inner grid/strip.
- Item chooser artwork now centers automatically inside its icon column and uses `object-fit: contain` to preserve mixed image aspect ratios.

## 0.2.175
- Anchored all ornamental chooser popovers by exact bounding-box corner contact: chooser bottom-left = triggering control top-right.
- Roll popovers already used the same exact corner geometry; status and chooser popovers now follow one consistent anchoring rule.

## 0.2.175
- Status-menu positioning now joins the menu bottom-left bounding-box corner exactly to the status-button top-right bounding-box corner.
- Removed all hand-tuned horizontal and vertical offsets from the status-menu anchor.

## 0.2.173
- Removed the status menu's horizontal +10px cursor offset so its bottom-left anchor no longer drifts toward the HUD center.
- Raised the status menu a further 8px (24px total vertical offset from the cursor anchor) so the punched lower-left corner aligns cleanly with the circular status button.

## 0.2.173
- Raised the status popover 6px while preserving its cursor anchor so the lower-left punched corner aligns more cleanly with the circular status trigger.

## 0.2.171
- Fixed status-menu cursor anchoring by measuring coordinates in the portrait panel that actually contains the menu.
- Prevented generic popover geometry from overriding the status picker; the picker now uses the same shared ornamental popover shell and theme background as other HUD dropdowns.

## 0.2.169
- Fixed the status-menu proxy for Foundry V14 by dispatching a real bubbling click on the rendered core TokenHUD status button.
- Removed direct lookup/calling of TokenHUD DEFAULT_OPTIONS action handlers; dio-combat-hud no longer depends on the runtime class exposing that internal action object.
- Status application/removal now passes through the same ApplicationV2 DOM listener as a physical click in the standard Token HUD.

## 0.2.169
- Replaced dio-combat-hud status creation/removal logic with a proxy to Foundry VTT v14's actual TokenHUD `effect` action handler.
- Status menu clicks now bind the native TokenHUD invisibly, locate its real `[data-action="effect"][data-status-id]` button, and invoke the native handler; dio-combat-hud no longer calls `Actor.toggleStatusEffect` or manipulates ActiveEffect documents for this control.
- Status menu options now respect CONFIG.statusEffects `hud` filtering, actor-type restrictions, and status ordering.
- LMB/RMB remain explicit apply/remove semantics by choosing an appropriate native toggle state before invoking the native left-click action.

## 0.2.169
- Fixed grouped configured-status operations so each actor is re-checked immediately before its step.
- Status state is now determined by the exact configured ActiveEffect `_id` from `CONFIG.statusEffects`, not the aggregate `actor.statuses` set.
- Applying skips actors that already have the configured effect active; removing skips actors where that exact effect is already absent.
- If the exact configured effect exists but is disabled, applying re-enables it instead of attempting to create a duplicate.
- Group processing remains sequential.

## 0.2.169
- Replaced manual configured ActiveEffect creation/deletion with Foundry V14 public Actor.toggleStatusEffect(statusId, {active}), matching the standard Token HUD status operation.
- Removed direct manipulation of DnD5e static status ActiveEffect IDs from HUD actions.
- Preserved sequential per-Actor processing for multi-token status changes.

## 0.2.165
- Rebuilt configured-status application to operate directly on each selected token Actor instead of Actor.toggleStatusEffect.
- Preserve synthetic/unlinked token ActorDelta context; status operations no longer re-resolve token actors through game.actors.
- Construct status ActiveEffects from the public ActiveEffect.fromStatusEffect API and create them with keepId so DnD5e static status IDs remain intact.
- Continue sequential multi-token status processing and exact configured-effect deletion.

## 0.2.165
- Made group status application/removal idempotent against hook races: duplicate-create means already applied, missing-delete means already removed.
- Re-resolve each Actor from game.actors immediately before every status operation instead of relying only on the previously captured Actor reference.
- Other status errors still propagate normally.

## 0.2.165
- Fixed configured status identity: the HUD no longer treats aggregate `actor.statuses` or unrelated spell/item/DAE effects as the direct Token HUD condition document.
- Status removal now deletes only the concrete configured ActiveEffect embedded on that Actor; unrelated effects which contribute the same status are left untouched.
- Status application reuses/re-enables an existing configured condition document instead of recreating its stable `_id`.
- Removed the temporary token-selection isolation workaround from 0.2.161; multi-token status actions remain sequential and do not alter the current selection.

## 0.2.165
- Prevented duplicate DnD5e condition creation during grouped status actions by matching existing effects by status, system type, and the stable CONFIG.statusEffects document ID.
- Group status application now isolates each target token only while its status operation runs, preventing selected-token mirroring hooks from applying the same ActiveEffect twice; the original group selection is restored afterward.
- Suppressed transient HUD renders during status-only selection isolation.
- Kept the 0.2.160 status-menu redesign (HUD dropdown styling, opens up-right from the cursor) and the vertical top-to-bottom divider for two-token portrait mode.
- Corrected cursor-relative status-menu positioning when the HUD is scaled.

## 0.2.160
- Restyled the status selector popup to match the HUD dropdowns and open up-right from the cursor.
- Changed the two-token multi-portrait divider to run from the top vertex to the bottom vertex.

## 0.2.159
- Added a status selector sourced directly from Foundry/DnD5e `CONFIG.statusEffects`, matching the status set available to the standard Token HUD.
- The selector is a light-gray circular button on the top hex vertex in solo and 2-token modes, and moves to the portrait center for 3+ selected tokens.
- Left-clicking a status explicitly applies it; right-clicking explicitly removes it. Multi-token status operations run sequentially across the selected actors.
- Status entries show full-group and partial-group active state without toggling statuses that are already in the requested state.

## 0.2.159
- Kept multi-token actions strictly sequential (`for...of` + `await`) to avoid concurrent update spikes.
- Removed the temporary single-token selection isolation workaround from grouped operations.
- Removed the Midi-QOL-specific `midiVitalityUpdatePending` flag from temporary-HP changes.
- Grouped HP/SP/temp-HP edits now use ordinary Actor updates of only the requested data field(s), while the original token group remains selected.

## 0.2.159
- Isolated every multi-token operation to one controlled token at a time, restoring the original group selection after the sequence finishes. This prevents third-party hooks that inspect `canvas.tokens.controlled` from propagating one actor's side effects to the rest of the selected group.
- Temp-HP edits in multi-token mode now pass Midi-QOL's internal `midiVitalityUpdatePending` guard so a pure `hp.temp` edit does not invoke Midi's wounded/dead status reconciliation.
- Regular HP edits still allow normal status automation, but while only the currently processed token is controlled.
- Suppressed DIO HUD re-renders during the temporary per-token selection isolation and render once after the original group is restored.

## 0.2.159
- Isolated all multi-token operations into a sequential per-target execution queue instead of running Actor updates and rolls concurrently.
- Multi-token HP/SP updates now preserve the concrete token+Actor target context through the entire operation and expose that context in Actor update options for hook consumers.
- Initiative is now processed one eligible token at a time while still skipping tokens at 0 HP or below.
- Linked tokens that share one Actor document are de-duplicated for numeric stat mutation so a group click cannot apply the same delta twice to one shared Actor.

## 0.2.159
- Added a soft fade to the outer side edge of HP/SP resource bars.
- Rounded the outer upper corner of the resource-bar mask.
- The shared masks apply the same treatment to HP, SP, temporary HP, and the fully-filled multi-token HP/SP bars.

## 0.2.159
- Corrected the 2-token multi-portrait split line to run from the midpoint of the upper-left hex edge to the midpoint of the lower-right hex edge instead of corner-to-corner.
- Updated both the visible divider and the underlying 2-token portrait segment geometry to use the same edge-midpoint split.

## 0.2.159
- Centered each multi-token portrait image on the geometric center of its visible segment on both axes.
- Added a soft yellow hover highlight to individual multi-token portrait segments.
- Clicking a portrait segment now releases the other selected tokens, selects that token alone, and returns the HUD to solo mode.

## 0.2.159
- Multi-token initiative now excludes selected tokens whose current HP is 0 or lower.
- Tokens at 0 HP are skipped entirely by the grouped initiative action; no death saves are rolled automatically.

## 0.2.159
- Added a multi-token HUD mode for two or more controlled tokens.
- Split the portrait hex into one portrait segment per selected token: diagonal halves for two tokens and equal radial sectors for three or more.
- Multi-token mode hides actions, spells, items, resources, weapon slots, effects/statuses/backplates, movement, and identity text.
- HP/SP bars remain clickable and render as fully filled light-gray group controls, with HP darker than SP and no numeric values.
- Initiative, ability checks, saving throws, skills, tools, and HP/SP adjustment actions now fan out across all selected tokens; shared actor documents are deduplicated for stat updates.

## 0.2.159
- Replaced rectangular HP/SP adjust-button hover outlines with glyph-shaped highlights.
- Each button now renders an enlarged blurred yellow copy of its own icon contour beneath the original symbol.

## 0.2.159
- Replaced the white rectangular hover highlight on the HP/SP quick-adjust buttons with a unified yellow blurred outer outline that follows each button shape.
- Applied the new outline treatment to all buttons in both the HP and SP adjustment panels, including the temporary-HP row.

## 0.2.159
- Expanded the HP quick-adjust panel with a top temp-HP row: decrease, clear, and increase temporary HP using the same numeric input amount.
- Made the red HP zero button clear both regular HP and temporary HP in one action.

## 0.2.159
- When temporary HP is displayed, the normal HP maximum value and fraction divider now also render at 50% opacity, matching the dimmed current HP value.

## 0.2.159
- Added a temporary-HP overlay bar on top of the normal HP bar, sourced from DnD5e `system.attributes.hp.temp`.
- The temporary-HP bar and its 20px numeric value appear only while temp HP is above zero.
- Temporary HP uses a lighter SP-blue and covers only the portion of the HP bar corresponding to its value relative to max HP.
- The current HP number dims to 50% opacity while temporary HP is active.

## 0.2.159
- Replaced the old four-gradient panel background with a single pseudo-element background using concave “hole-punched” corners.
- Removed the overlapping-corner cross artifact from shared action/spell/item/popover panels while preserving the general panel style.

## 0.2.159
- Remapped the user-supplied facet SVG to the portrait inner hex rather than the HUD outer frame.
- The six source silhouette vertices now terminate exactly on the six inner portrait-frame vertices; internal source nodes were remapped from the supplied SVG geometry.
- This makes the visible facet angles meet the portrait grid boundary instead of disappearing toward the outer node-ring centers.

## 0.2.159
- Rebuilt the portrait facet-grid transfer to anchor the six outer nodes exactly to the HUD hex vertices instead of relying on simple XY scaling.
- Corrected the top-left, top-right, and other vertex joins so the grid now meets the frame geometry exactly at the outer corners.

## 0.2.159
- Added a preset-specific portrait facet-grid line-width setting.
- The internal portrait grid now reads its stroke width from the active preset.

## 0.2.159
- Replaced the portrait facet-line geometry with the pattern from the user-supplied SVG, normalized to the existing 440×440 hex coordinate space.
- Kept the rest of the portrait frame, rings, contour styling, and color logic unchanged.

## 0.2.159
- Added preset-submenu controls for effect backplate opacity/color and portrait-backing opacity/color.
- Switched the portrait backing to a mask-driven render path so its color and opacity can be configured dynamically.
- Wired both the portrait backing and effect segments to the new preset-controlled appearance settings.

## 0.2.159
- Changed both the dynamic effect segments and the main portrait backing from white to black while preserving their existing opacity and fade geometry.

## 0.2.159
- Matched the three dynamic effect backplates to the main portrait backing: white at 30.6% opacity.

## 0.2.159
- Increased the opacity of the dynamic black effect backplate segments from 55% to 72% without changing their geometry, blur, or visibility logic.

## 0.2.159
- Made the three remaining edge segments dynamic: each segment now renders only when its corresponding effect group has at least one icon.
- Changed the segment color from white to black while preserving the existing blur and opacity.

## 0.2.159
- Restored the edge-segment version with white segments and no top-left backplate.
- Softened the remaining segment side boundaries with blur so the side edges fade instead of reading as hard cuts.
- Removed the visible inner end line from the segments.

## 0.2.159
- Changed the three remaining edge backplate segments from dark gray to white.
- Removed the top-left movement backplate segment while preserving the movement control itself.

## 0.2.159
- Increased the opacity of the four edge backplate segments from 40% to 55% without changing their geometry or fade behavior.

## 0.2.159
- Fixed edge backplates becoming visually invisible after 0.2.130: the outer and inner fades no longer collapse onto the same depth.
- Kept the reduced outer protrusion while restoring a visible plateau between fades.
- Removed the alpha mask from the inner contour so the intended inner outline remains visible.

## 0.2.159
- Removed the protruding side contour strokes from edge segments, keeping only the inner contour line.
- Reduced segment fill opacity from 60% to 40%.
- Shifted all backplate segments inward by roughly half an effect-icon width, reducing the amount protruding outside the hex.

## 0.2.159
- Changed all four edge backplates to dark gray at 60% opacity (40% transparent).
- Widened the backplates so the full four-icon outer row is covered with margin.
- Moved the outer fade inward and reduced the physical protrusion beyond the main hex.

## 0.2.159
- Fixed invisible edge backplate fills: masks now extend from the shared outer section width through the occupied icon rows inside the portrait instead of ending at the hex edge.
- Segment side edges now converge toward the hex center, outer fade begins at the movement-indicator reference depth, and effect segments fade inward after their deepest occupied row.
- Edge backplates are explicitly layered above the portrait image while the hex facet/border layer remains above them.

## 0.2.159
- Rebuilt the four outer hex backplates as dynamic perspective-aligned segments driven by content occupancy.
- Unified the outer width of all four segments to the top-section width, added outward fade to transparency, and added inward fade that follows the deepest occupied effect row for each effect group.

## 0.2.159
- Widened the left and right vertical edge backplates so their visual thickness matches the top edge segments.

## 0.2.159
- Corrected all four edge backplates to use explicit trapezoid shapes instead of the prior rectangular-looking top segments.
- Made the segment fill fully opaque and narrowed the left/right vertical backplates to match the visual width of the top segments.

## 0.2.159
- Added four hex-edge segment backplates behind movement/effect regions: top-left, top-right, left vertical, and right vertical.
- Each segment uses the main hex border color language, a subtle inner contour, and protrudes slightly beyond the hex edge.

## 0.2.159
- Rebuilt the movement readout as a selectable token movement control.
- The readout shows the selected speed and, when different, the fastest available speed in parentheses.
- During the active combat turn it shows remaining movement and subtracts actual Foundry V14 movement cost from every movement mode.
- Added a movement-type dropdown tied to the token movementAction when Foundry exposes the matching action.
- Added an Undo button which restores the previous token position and refunds the matching movement cost.

## 0.2.159
- Added a unified HUD-use lifecycle for unarmed attacks, equipped weapons, actions, spells, item uses and item-backed resources.
- Cancelling a dnd5e target-selection flow with Escape, closing a target-related ApplicationV2, pressing Escape, an error, or any completed HUD use that leaves Foundry in target mode now restores the Scene Control from `target` to `tokens/select`.
- Cancellation also clears pending off-hand attack state so a cancelled weapon use cannot leak handedness into the next attack.

## 0.2.159
- Enlarged the weapon-slot focus/active ring beyond the 56 px button radius so it remains visible around the hand buttons.
- Replaced the clipped/native focus appearance with a dedicated circular pseudo-element ring.

## 0.2.159
- Fixed main/off-hand weapon slot interaction geometry: the button hit/focus box is now square 56×56 with a circular radius, so click/focus highlighting renders as a circle instead of an oval.

## 0.2.159
- Shifted the outer row/column of every effect group inward so each icon group is aligned by its outer edge just inside the matching hex edge, with a small inset.

## 0.2.159
- Audited and rebuilt the effect grouping/layout chain.
- Effect source detection now prefers the ActiveEffect parent Item, then resolved origin UUID, then actor Item lookup from the origin UUID.
- Group selection is source-first: equipment/inventory Items -> right edge; feat/class/subclass/background/race/species Items -> upper-right edge; spell and source-less/condition effects -> temporary left edge.
- Removed the obsolete fourth wrapper effect track that caused a second geometry pass across all groups.
- Fixed zero vector components being overwritten by diagonal fallbacks, which broke vertical layouts.
- Corrected inward directions: left overflow moves right into the hex; right overflow moves left into the hex.
- Vertical groups now use independent 4/3/2/1 columns on their respective edges; the upper-right group keeps the 0.2.115 diagonal geometry.
- Added regression coverage for source-priority grouping and all three layout directions.

## 0.2.159
- Reworked grouped effect geometry into three distinct edge layouts instead of one shared arrangement.
- Restored the upper-right feature/trait/ability track to the same diagonal edge layout used in the previous version.
- Left and right groups now use dedicated vertical inward pyramid tracks on their respective vertical edges.

## 0.2.159
- Split effect/status icons into three independent grouped edge tracks: temporary on the left edge, item/equipment on the right edge, and feat/trait/ability sources on the upper-right edge.
- Each group now lays out in its own 4-3-2-1 edge pyramid instead of one shared cluster.

## 0.2.159
- Moved active-effect and condition circles from the retired top-node orbit onto the upper-right edge of the portrait hex.
- Effect/status overflow now builds inward as a 4/3/2/1 pyramid, matching the spell-level button grouping; larger overflow continues inward safely.
- Removed the obsolete circular-orbit geometry and its unused top-stat anchor helper.

## 0.2.114
- Narrowed the HP/SP fraction divider so it sits slightly wider than the lower max value but narrower than the upper current value.

## 0.2.114
- Lowered the HP/SP vertical fraction blocks so the center of each current value lies on the centerline of the 14 px resource bar.
- Kept the moving filled-edge anchor, current/max text sizes, and horizontal clamping unchanged.

## 0.2.112
- Shifted the HP/SP fraction blocks 5 px downward so the bottom edge of the current value visually rests on the resource bar.
- Kept the moving filled-edge anchor, text sizes, and fraction structure unchanged.

## 0.2.111
- Reattached the HP/SP vertical fractions to the moving filled-edge anchor used by the pre-0.2.110 current values.
- The fraction rule remains centered on the 14 px bar thickness, and the anchor remains clamped between the weapon-slot circle and AC shield.

## 0.2.110
- Replaced separate current/max HP and SP labels with vertical fractions.
- Centered each fraction rule exactly on the centre of its resource bar thickness.
- Preserved the existing current-value and maximum-value font sizes.

## 0.2.109
- Resource max values are now plain white text with no halo/background and use the same 10px size as the AC label.
- Added current HP/SP values in 20px white text, matching the AC number size.
- Current values follow the moving outer edge of each filled resource bar and are clamped between the weapon-slot node and AC shield with a small safety gap.

## 0.2.108
- Reworked HP/SP maximum-value backing so the white blur is a halo around the glyph instead of a blurred duplicate covering it.
- Kept the actual maximum-value text crisp and in the same color as the AC value.

## 0.2.107
- Changed the HP/SP maximum-value text to the same dark line color used by the AC value while preserving the white blurred outline backing.

## 0.2.106
- Moved HP/SP maximum values closer to the AC shield and down to the AC-number level.
- Reduced their font size by 20% and added a soft blurred white outline/backing.

## 0.2.105
- Added maximum HP and SP values beside the AC shield below the portrait hex: HP max on the left, SP max on the right.
- SP max is only rendered when the SP resource itself is available.

## 0.2.104
- Softened the HP/SP hover highlight into a blurred band centered on the lower edge of each scale.
- Anchored the hover highlight exactly to the lower scale edges instead of the previous approximate path.

## 0.2.104
- Moved the HP/SP quick-adjustment popup so its own centre aligns with the centre anchor of the actor-name container.
- The identity/name block itself is unchanged and is used only as the positional reference.

## 0.2.102

- Полностью удалён устаревший верхний блок HP/SP/AC: удалены его SVG-ассеты, неиспользуемые переменные, CSS и старые regression-проверки.
- Сохранён быстрый редактор HP/SP (`○`, `▼`, поле значения, `▲`, `●`) и закреплён за нижними шкалами HP/SP. Клик по соответствующей нижней шкале открывает редактор; клик вне редактора закрывает его.
- Regression-тесты обновлены под текущую нижнюю компоновку и дополнительно проверяют отсутствие старого верхнего блока.

## 0.2.101

- Шкалы построены от точных нижних граней шестигранника: 1 px непрозрачного края на грани, затем 13 px плавного исчезновения строго внутрь. Устранён выступ полос наружу.

## 0.2.100

- Градиент прозрачности ХП/СП растянут на всю толщину цветной полосы: от наружного края до внутреннего (14 px).

## 0.2.99

- Шкалы ХП/СП: прозрачный градиент от центральной оси к внутреннему краю, перпендикулярно соответствующей грани. Удалён добавочный размытый слой. Области управления и расчёт заполнения сохранены.

## 0.2.98
- Changed HP/SP bar rendering: removed glow and added a soft fade/blur only on the upper side of each bar.

## 0.2.97

- Reduced the resource-bar blur slightly while keeping soft edges.
- Restored top-down depletion: remaining HP/SP fill stays anchored at the AC-shield end as values decrease.
- Added an upper overlay for the two weapon-slot circular backgrounds so both slot circles/icons and the AC shield cover the bars where they overlap.

## 0.2.91

- Rebuilt HP/SP lower-edge bars as SVG paths tied directly to the portrait hex geometry so they render reliably along the lower hex edges.
- Preserved click interaction for the resource adjustment panel.

## 0.2.90

- Replaced the old top HP/SP display with diagonal resource bars along the lower hex edges.
- HP bar runs from the main-hand side toward the AC shield; SP bar runs from the off-hand side toward the AC shield.
- Kept the click-to-open resource adjustment panel on the new bars.

## 0.2.89

- Mirrored the empty left-hand icon across the vertical axis.

## 0.2.88

- Reduced the AC shield icon by about 10% without changing the AC text size.
- Adjusted vertical position to keep the shield tip aligned with the same lower point.

## 0.2.87

- Increased the bottom AC shield icon size by about 30% while keeping the text size unchanged.
- Adjusted shield vertical position to preserve the lower-point alignment.

## 0.2.85

- Lowered the standalone AC shield by roughly 20% of its own height.

## 0.2.84

- Reduced the standalone AC shield to roughly two-thirds of its prior size (about 1.5× weapon-slot scale).
- Lowered the shield so its bottom point aligns with the portrait hex lower vertex.

- Separated AC from the AC/HP/SP group and added a standalone shield icon on the lower edge of the portrait hex. The shield is slightly raised and about 1.5× the weapon-slot size, with AC displayed in its center.

- Repositioned the portrait identity block so the vertical center of the character name aligns with the weapon-slot horizon.
- Moved race above the name and consolidated class/level into one line in the format “Class N”.

## 0.2.68

- Индикатор скорости: обычная толщина текста (400), тёмно-серые иконки (#54575b).

## 0.2.67

- Текст индикатора скорости, КД и значений ХП/СП теперь белый независимо от темы интерфейса.

## 0.2.66

- Белая подложка плавно исчезает по всем шести сторонам без жёсткого обрезания. Середина перехода находится в 10 px снаружи основного контура и совпадает с центром индикатора скорости; положение индикатора не изменено. Ширина перехода — 40 px.

## 0.2.51

- Заливка куба: ХП — тёмно-красный, КД — серый, СП — тёмно-синий. Границы заливки взяты из исходного SVG и масштабируются вместе с контуром.

# Changelog

## 0.2.81

- Raised the character identity text group so its vertical center aligns with the center line of the main-hand and off-hand weapon slots.

## 0.2.80

- Moved the item quantity indicator upward by about half of its own height.
- The indicator now shows the item's remaining inventory quantity instead of its internal uses/charges value.

## 0.2.79

- Reduced the item-use counter to about two-thirds of its previous diameter while keeping its current vertical placement.

## 0.2.78

- Doubled the item-use indicator size and moved it farther below the Items panel for better readability at reduced HUD scale.

## 0.2.77

- Restyled item-use counters as 25px circular gray badges matching the action-type selector buttons.
- Moved use counters below the Items panel and increased their text to the selector-button size.

## 0.2.76

- Items placed in the Items strip now show a small counter below the slot when the item has limited uses.
- The counter displays the item's current remaining uses and updates with item changes.

## 0.2.75

- Right-clicking an occupied resource slot now removes that resource from the strip.
- After choosing a resource for the free resource slot, the resource chooser closes automatically.

## 0.2.74

- Resource-strip features are now moved out of the Actions grid instead of being duplicated there. Remaining action cells close the vacated gap in normal grid order.
- Selected resource buttons now expose the same hover preview card system used by actions, spells, and items.
- The Actions chooser hides features currently assigned to the resource strip, preventing duplicate placement.

## 0.2.73

- Resource panel zero/full circles now follow the active resource: red for HP and blue for SP.

## 0.2.72

- Fixed the resource adjustment panel being rendered while no HP/SP resource was selected.
- Clicking the active HP/SP value now deselects it and removes the panel; the HUD starts with no resource selected and no panel visible.
- Reduced the panel's vertical height and centered all controls vertically while keeping its lowered position.

## 0.2.71

- Fixed a render-blocking error introduced in 0.2.70: the resource-panel permission flag is now declared in the portrait renderer where it is used.
- Removed the accidental misplaced declaration from the SP adjustment helper.

## 0.2.70

- HP/SP resource panel now toggles on repeated clicks and closes when clicking anywhere outside the resource panel/stat controls.
- Moved the resource panel down by approximately one panel height.
- Doubled the visual size of the empty/full circle controls.
- Replaced the rectangular HP/SP hover highlight with a yellow text-outline glow.
- Added the world setting “Allow players to use the resource panel”; when enabled, players can use the panel on actors they own.

## 0.2.69

- Added GM-only quick adjustment menus for the current HP and Spell Points values in the portrait stat plate.
- Clicking an editable HP/SP value opens controls to set the resource to zero, decrease/increase it by a typed amount, or restore it to maximum.
- Player clients keep the same read-only HUD display.

## 0.2.65

- Reduced the hex backing size and constrained it to the same hex proportions as the main portrait hex.
- Changed the backing to a white glow that begins fading just outside the hex edge instead of a large parchment field.

## 0.2.64

- Removed the experimental white text outlines from the top stat text and movement display.
- Added a parchment-style backing shape beneath the main hex portrait, scaled about 20% larger and fading softly into transparency.

## 0.2.63

- Thickened the white outline for the top-stat text and movement text.
- Added a softer layered outer fade so the outline tapers into transparency instead of ending abruptly.

## 0.2.62

- Changed the stat-plate text color to match the hex-frame contour color and added a thin white text outline.
- Added a thin white outline to the movement display text on the left side.

## 0.2.61

- Changed the top stat plate outline color to match the main hex frame line color.
- Replaced the filtered white outline rendering with a direct warm line-color SVG asset for a cleaner visual match.

## 0.2.60

- Darkened the AC, HP, and SP gradients further while keeping the same geometry and gradient structure.

## 0.2.59

- Darkened the AC, HP, and SP face gradients while preserving the same gradient structure and geometry.

## 0.2.50

- Raised the AC label and value upward so they sit more centrally within the top face of the stat plate.

## 0.2.49

- Increased the SVG stat-plate template scale by roughly 10% more for closer fit.

## 0.2.48

- Increased the scale of the SVG stat-plate template so it sits closer to the intended size over the HUD.
- Temporarily removed the colored face fills under the template to focus on shape and fit.

## 0.2.47

- Fixed a runtime ReferenceError introduced in 0.2.46 that prevented the HUD from rendering at all.
- Removed the broken SVG clip-path reference and restored the stat plate to a normal 92×92 SVG layer with the supplied reference SVG used only as the visual overlay.

## 0.2.46

- Rebased the AC / HP / SP plate on the exact user-supplied SVG reference instead of a hand-approximated redraw.
- Added the reference SVG as the overlay template so the silhouette, rounded edges and inner junctions now follow the provided shape directly.
- Kept the three colored zones underneath the reference outline, clipped to the template silhouette for a cleaner match.

## 0.2.45

- Rebuilt the AC / HP / SP face geometry from the exact supplied rounded-cube reference proportions.
- Widened the complete element and both side faces, increased their vertical depth, and preserved the narrow Y-shaped separation between the three faces.
- Smoothed the outer corners and the inner centre junctions using cubic curves rather than the previous compressed face shapes.

## 0.2.44

- Rebuilt the top AC / HP / SP plate against the exact rounded-cube-face reference.
- Simplified the plate into three clean rounded faces with smoother silhouette and central junctions.
- Replaced the previous ornate double-line treatment with a cleaner single-face outline treatment closer to the provided reference.

## 0.2.43

- Refined the rounded AC / HP / SP plate geometry for a cleaner, more deliberate hand-drawn look.
- Redesigned the three rounded faces so the joins near the centre are smoother and the double-line treatment reads more cleanly.
- Tuned the line weights and opacity of the outer and inner strokes to make the plate look more polished.

## 0.2.42

- Rounded the top AC / HP / SP plate more strongly, including the inner meeting corners near the centre.
- Switched the stat plate to face-shaped rounded paths rather than straight polygon sectors.
- Added a double-line treatment using outer and inner strokes for the plate and each face, matching the requested drawn style more closely.

## 0.2.41

- Rounded the outer corners of the top AC / HP / SP d6-like plate.
- Switched the plate to use a rounded clip path and matching rounded outline while preserving the three internal stat zones and divider rays.

## 0.2.40

- Lowered the AC text block further inside the upper face of the top stat plate.
- Reduced the AC label "КД" and AC numeric value by one font-size step for better fit.

## 0.2.39

- Lowered the AC label a bit further inside the upper face of the top stat plate.

## 0.2.38

- Lowered the AC label slightly within the top stat plate.
- Raised the HP and SP labels slightly for better visual centering in the lower faces.

## 0.2.37

- Corrected the top AC / HP / SP plate geometry so all six outer edge segments use equal length.
- Rebuilt the plate as a true regular-hex / d6-like face with a centered top vertex and equal side lengths, matching the reference logic more closely.
- Retuned the AC, HP, and SP text anchors for the equal-edge geometry.

## 0.2.36

- Corrected the top d6-like stat plate proportions to better match the reference cube face.
- Broadened the visible faces horizontally instead of pinching them, so the AC/HP/SP plate reads as a wider d6 face rather than a narrow crystal.
- Adjusted the AC, HP, and SP text anchors to sit correctly inside the widened faces.

## 0.2.34

- Removed the leftover circular top-node rings behind the AC / HP / SP display.
- Reworked the experimental top stat plate into a single clean d6-like hex plate with directly painted AC, HP, and SP faces.
- Adjusted the hex geometry to open the top and bottom faces slightly farther apart and kept the internal divider rays aligned to the three stat zones.

## 0.2.33

- Reworked the top AC / HP / SP experiment into a single unified d6-like stat plate instead of three separate chips.
- The shared stat background is now a hexagonal/cube-like shape with one top vertex centered and internal divider rays splitting it into AC, HP, and SP zones.
- Preserved the muted grey, red, and dark-blue zone colours with white text inside the unified plate.

## 0.2.32

- Reworked the top AC / HP / SP display from the circular wedge treatment into three separate d6-like stat chips.
- Added muted grey, red, and dark-blue fills for AC, HP, and SP respectively.
- Switched the text inside all three chips to white while preserving the HP/SP vertical fraction layout.

## 0.2.31

- Nudged the HP fraction slightly right and the SP fraction slightly left so both sit closer to the centre divider.
- Increased the current HP/SP value from 13px to 14px and raised its weight from 600 to 700 for clearer emphasis.

## 0.2.30

- Made pinned description cards adapt their width to content instead of using a horizontal scrollbar; vertical scrolling is retained and long content wraps within a viewport-safe maximum width.
- Localized activation types in description cards so raw system codes such as `action` and `bonus` are no longer shown.
- Reworked HP and SP readouts into vertical current/max fractions with no visible HP/SP labels; the current value is one pixel larger and semi-bold.
- Reposition pinned cards after their width changes so adaptive sizing remains inside the viewport.

## 0.2.29

- Applied the hand-slot right-click model to the Actions and Items panels: right-clicking an occupied slot clears that slot, while right-clicking an empty slot opens its chooser.
- Right-clicking the same empty Actions/Items slot again closes its chooser; right-clicking another empty slot retargets the chooser to that slot.
- Actions and Items now preserve explicit empty cells instead of collapsing every slot after a removal.
- Selecting an Item or Feature that already occupies another slot moves it to the newly targeted slot instead of duplicating it.
- Updated drag reordering to preserve sparse slot positions and upgraded the actor HUD layout flag to version 4 while retaining compatibility with existing layouts.

## 0.2.28

- Changed hand-slot right-click behavior: right-clicking an occupied main-hand or off-hand slot now clears that slot immediately.
- Right-clicking an empty hand slot opens its item chooser; right-clicking the same empty slot again closes that chooser.
- Kept left-click attack/use behavior and item transfer rules unchanged.

## 0.2.27

- Reworked the two portrait hand slots: left-click now uses the hand, while right-click opens the equipment chooser for that hand.
- Empty main hand now uses a hidden actor-owned native DnD5e unarmed Attack item with STR + proficiency to hit and `1 + @mod` bludgeoning damage; empty offhand uses a separate hidden native attack with damage fixed at `1`.
- Hidden unarmed Items are filtered out of the normal actor inventory/HUD candidate lists while still using the native Item/AttackActivity pipeline for automation hooks.
- Selecting an Item already assigned to the other hand now moves it between hands instead of duplicating it. Two-handed main weapons still clear the offhand, and selecting an offhand item clears an incompatible two-handed main slot.
- Left-clicking an occupied slot now calls the owned Item's normal `use()` workflow. Offhand weapon attacks are forced into DnD5e's native offhand attack mode when that mode is available.
- Added the `Обоерукий / Ambidextrous` DnD5e character flag to Special Traits. When enabled, positive ability modifier damage is restored for native offhand damage while preserving `attackMode=offhand` for other automation modules.

## 0.2.26

- Centered DnD5e system condition SVG glyphs inside the circular effect/status chips.
- Added an explicit `--icon-size` for the `dnd5e-icon` custom element and pinned the element to the exact centre of its chip with absolute 50%/50% positioning.
- Reset inherited margin, padding, line-height and dimensions so DnD5e's own icon sizing cannot shift the glyph toward an edge.

## 0.2.25

- Fixed DnD5e condition/status artwork rendering in the HUD.
- Standard DnD5e SVG status icons are now rendered through the system's `dnd5e-icon` component instead of a plain `<img>`, allowing their dynamic SVG fill to render correctly.
- Kept ordinary Active Effect artwork on the existing image path and preserved the circular effect mask.

## 0.2.24

- Raised hover-label stacking so Initiative, Death Save, Rolls and Х/Н/И tooltips render above neighbouring HUD buttons instead of underneath them.
- Changed middle-click preview pinning into a toggle: middle-click pins an unpinned preview, and middle-click again closes the pinned preview.
- Added the same middle-click close behaviour directly on the pinned tooltip layer, so it works after moving the cursor into the scrollable description.

## 0.2.23

- Kept the Initiative / Death Save hover labels but changed the left-side anchor so the tooltip no longer extends beyond the left edge of the screen.
- Initiative now opens the native DnD5e initiative configuration dialog via `rollInitiativeDialog()` instead of rolling immediately.
- Restored the right d20 child labels to `Х / Н / И` and added hover tooltips: `Характеристики/Спасброски`, `Навыки`, `Инструменты`; the parent d20 now shows `Броски`.
- Updated DnD5e 5.3 roll calls to the current configuration-object API for ability checks, saving throws, and skills. This avoids the Midi-QOL wrapper error caused by passing the ability/skill id as a bare string.

## 0.2.22

- Added hover labels to the initiative / death-save portrait button: “Инициатива” and “Спасбросок от смерти”.
- Split death-save markers by result: successes are green and failures are red.
- Replaced the Х / Н / И labels in the right d20 radial menu with full localized labels: Характеристики, Навыки, Инструменты.

## 0.2.21

- Changed spell-level button X positioning from centre-to-centre alignment to a left-edge anchor.
- `Кнопки заклинаний — отступ X` now positions the left edge of the entire level-button block relative to the spell-panel centre.
- Additional level-button columns grow only to the right, so switching between actors with different available spell levels no longer shifts the whole selector back over the spell grid.

## 0.2.20

- Reworked the Presets submenu colour palette for readability.
- Replaced the dark selector strip with a parchment-toned header, added clear text colours, and styled inputs/selects/buttons to match the HUD panel theme.
- Improved field, group, and footer contrast so labels remain readable in Foundry without the near-black-on-dark issue.

## 0.2.19

- Moved the Actions page buttons into the Actions panel container. Their X/Y offsets are now local to the center of the Actions panel, so they follow all panel movement automatically.
- Moved the spell-level pyramid into a shared Spells container with its own center-relative button X/Y offsets and independent button scale.
- Added permanent automatic horizontal compensation for action-panel growth: every action column beyond the base two columns shifts both the Spells and Items panels right by one rendered action-column step, even when custom preset offsets are in use.
- Moved all HUD size and position controls out of the main settings list into a dedicated **Presets** submenu, visually grouped by General, Effects, Actions, Action Buttons, Spells, Spell Buttons, and Items.
- Added five world-shared layout presets. The selected preset is saved independently, switching presets saves the current slot before loading the next one, and field changes persist back into the selected slot.
- Added one-time migration of the former hidden individual layout settings into Preset 1 so existing 0.2.x layouts are retained where possible.

## 0.2.18

- Rebuilt spell-level buttons into a right-growing pyramid of columns.
- Grouping now follows the requested structure: left column 0–3, second 4–6, third 7–8, fourth 9.
- The spell-level selector still shows only levels actually available on the actor, but preserves the same fixed column buckets and pyramid offsets.

## 0.2.17

- Reworked the Х / Н / И roll submenus to use intrinsic content sizing instead of fixed row/panel widths.
- Ability rows now share one auto-sized three-column grid, so the longest ability/check/save content defines the minimum panel width without overlap.
- Skill groups are split into two balanced visual columns; each column auto-sizes from its longest skill/value row and keeps all values aligned with a minimal 8 px name/value gap.
- Tool rows now auto-size each visual column from its longest tool/value entry, with shorter rows stretching only enough to preserve aligned values.
- The roll popover itself now uses `width: max-content` and `min-width: 0`, allowing the whole panel to shrink or grow with its actual contents.

## 0.2.16

- Added world settings `Effects — size` / `Эффекты — размер` for the diameter of effect and condition circles.
- Added world settings `Effects — spacing` / `Эффекты — расстояние` for the free edge-to-edge gap between adjacent effect circles.
- Orbit angular spacing is now calculated from the selected icon size and gap, so both controls remain visually consistent as sizes change.

## 0.2.15

- Hardened effect/status icon chip sizing so browser or Foundry button defaults cannot stretch them into ovals.
- Forced square min/max dimensions, removed native button appearance, and added explicit circular clipping for both the chip and the inner artwork.
- Kept artwork cover-cropped and centered so source-icon rectangular edges remain hidden inside the circular mask.

## 0.2.14

- Restored perfectly circular active-effect and condition chips after the smaller-icon pass.
- Made status/effect artwork fill the circular mask with centered cover-cropping, so rectangular source-icon edges are no longer visible inside the chip.

## 0.2.13

- Reduced active-effect and condition icon size by roughly 1.5× for a lighter orbit around the AC / HP / SP disc.
- Stopped effect icons from popping in and sliding into place on every HUD interaction.
- Effect icons are now rendered with their orbit coordinates immediately, so they simply remain around the stat circle instead of reappearing and travelling after each click.

## 0.2.12

- Fixed the effect/status orbit coordinate frame: icon positions are now calculated relative to the portrait panel that actually contains the effect track, eliminating the large down-left displacement into the portrait.
- Changed the orbit from count-distributed spacing to sequential clock positions. The first icon is at 12 o’clock; every following icon advances clockwise by a fixed 30° step.
- Two effects therefore appear adjacent above the AC / HP / SP circle instead of being spread around a complete circle. Additional effects continue clockwise around the same circumference; overflow beyond twelve entries starts a second outer ring.

## 0.2.11

- Changed the active-effect / condition orbit to a true circular clock layout around the AC / HP / SP disc.
- The first icon now starts at 12 o’clock and subsequent icons advance clockwise around the circle.
- Kept automatic geometry anchoring to the rendered top-stat circle, so future size and scale changes still propagate correctly.

## 0.2.10

- Rebuilt active-effect and condition icon placement around the outer circumference of the circular AC / HP / SP panel instead of the old detached right-side track.
- Added automatic effect-ring geometry based on the rendered top-stat circle, so the icon orbit follows future size or scale changes.
- Fixed condition/status icon resolution to prefer actual image assets from the Active Effect before falling back to configured status metadata or font icons, preventing blank circles for states such as Hidden and Invisible.
- Added support for font-class fallback rendering when a condition provides an icon class instead of an image path.

## 0.2.9

- Eliminated the one-frame roll-popover position flash for Х/Н/И.
- Roll popovers now remain hidden until their triggering button has been measured and the bottom-left → top-right anchor position is applied.
- Geometry is applied synchronously after render and rechecked on the following animation frame.

## 0.2.8 — Х/Н/И submenu corner anchoring

- Anchored each Х/Н/И roll submenu to its own triggering radial button instead of using one fixed popup position.
- The submenu bottom-left corner now coincides with the triggering button top-right corner.
- The anchor is calculated from the rendered button geometry, so it follows radial-position, HUD-position and HUD-scale changes automatically.

## 0.2.7 — toggle Х/Н/И roll submenus

- Made each radial roll child button toggle its own submenu instead of only opening it.
- Clicking Х, Н or И a second time now closes the currently open abilities, skills or tools panel respectively.
- Clicking a different child button switches directly to that submenu, while closing the parent d20 still closes any open child submenu.
- Added `aria-expanded` and active-state feedback to Х/Н/И without changing their radial geometry.

## 0.2.6 — fixed 3×3 spell viewport

- Fixed the spell panel viewport to exactly three columns by three visible rows instead of allowing the panel to grow vertically.
- Added vertical scrolling only when the selected spell level contains more than nine spells.
- Normalized mouse-wheel scrolling to exactly one horizontal spell row per wheel event, independent of wheel delta magnitude.
- Kept the automatic panel composition based on the fixed three-row spell height so the item strip no longer moves downward when a spell level contains many entries.

## 0.2.5 — automatic movement centering

- Replaced the hard-coded movement-readout coordinates with geometry calculated from the actual upper-left vertex-circle boundaries.
- The readout now re-centres itself on the free edge segment when either endpoint circle radius changes, while preserving a small perpendicular offset outside the portrait edge.
- The movement readout angle is derived from the two vertex centres instead of being hard-coded.

## 0.2.3 — d20 control cleanup

- Removed the decorative flourishes from all circular vertex outlines.
- Changed the two upper d20 control backings to transparent double-outline rings instead of filled circular plates.
- Pulled the Х/Н/И roll-menu buttons closer to the right d20 while preserving their upward/right diagonal arc around the parent control.
- Re-centred the three stat-divider rays on the exact centre of the top vertex circle; all three rays now start at that common centre and reach the circle edge.

## 0.2.2 — portrait geometry correction

- Rebuilt the portrait overlay as a triangular d20-like facet mesh.
- Reduced all five circular vertex cells by a factor of 1.5 and anchored their centres directly to the hexagon vertices.
- Centred the movement readout on the upper-left edge and offset it just outside the edge.
- Replaced the add-resource button fill with a transparent fading outline.
- Added a bottom-to-top transparent readability gradient behind the Actor identity block.
- Kept the change set limited to the requested portrait/resource geometry; regression checks still pass.

## 0.2.1 — corrections after Foundry screenshot

- Converted translations into nested objects and added key-resolution regression checks.
- Restored one slot per feature/spell, filtered by Activity cost, with original Item names and artwork.
- Kept at least three spell rows, including unprepared spells after prepared spells.
- Added coordinated default panel placement, avoiding the detached items strip.
- Moved effect-track slots away from the portrait launcher and removed equipment captions.
- Fixed the stat-node dividers and square image containment.
- Added `node tests/regression.cjs`. Browser/Foundry visual validation remains outstanding; this build does not claim exact template fidelity.

## 0.2.0 — exact portrait template and shared layout canvas

- Rebuilt the portrait as the specified equal-sided ornamental hexagon with five circular nodes and theme-aware line art.
- Moved initiative/death save, the roll launcher, hands, AC, HP and spell resource into their specified vertices.
- Added movement speeds, exhaustion level and rule-version-aware consequences.
- Added ordered condition and Active Effect icons along the upper-right and vertical-right edges, including a parallel overflow lane and hover descriptions.
- Added world-shared logical coordinates and sizes which respect each client's Foundry UI scale.
- Switched action entries from Item-level to Activity-level and kept automatic population, Actor-owned exclusion and ordering.
- Limited action page buttons to categories actually available on the Actor.
- Rebuilt spells as three-column, dynamic-row level pages containing prepared and unprepared spells, sorted as specified.
- Unified panels, popovers and cursor cards under the new ornamental light/dark design.

## 0.1.4 — aligned panel stack and portrait controls

- Placed the item panel directly below the spell panel and made their combined height equal the action panel.
- Recalculated action, spell and item grids from explicit square cell sizes to prevent clipping.
- Rebuilt the portrait mask and facet drawing as a six-vertex frontal d20 silhouette.
- Tightened the upward d20 control semicircle around its launcher.
- Reworked the bottom portrait controls into main hand, red HP gradient, smaller V-cut AC shield, optional blue magic-resource gradient and off hand.
- Hid the magic-resource readout when the Actor has neither spell points nor spell slots.
- Replaced death-save placeholders with only the earned glowing pips, arranged along the two adjacent d20 facets.
- Balanced skill groups into two content-flow columns without artificial equal-height gaps.
- Added middle-click pinning, scrolling and explicit closing to action description cards.

## 0.1.3 — d20 portrait and automatic actions

- Rebuilt the portrait as a d20 silhouette with a subtle faceted overlay.
- Centred HP and tertiary-resource icons on the left and right d20 vertices.
- Moved the green roll-menu d20 to the portrait apex and changed its three controls to an upward semicircle.
- Moved the graphite initiative/death-save control to the upper-right d20 edge and removed circular button backgrounds.
- Anchored the portrait 16 pixels from the bottom, matching its left offset.
- Bottom-aligned the action, spell and item panels with the portrait.
- Made action and spell panels equal height with square cells.
- Simplified spell headings to “Cantrips” or “Spells” while retaining the numeric level indicator.
- Automatically includes every matching feature in each action category; explicit exclusions and custom order remain Actor-owned.
- Added cursor cards to every selectable chooser candidate opened from a right-click panel menu.

## 0.1.2 — layout and data-filter correction build

- Anchored the entire HUD to the left edge.
- Aligned action and spell panels along their top edge and placed the item strip below the spell panel.
- Replaced action and spell arrows with direct vertical circular page controls; spell headers now show the current spell level instead of the number of entries.
- Forced action and spell artwork to remain square and removed competing slot captions.
- Rebuilt HP, AC and tertiary-resource readouts as values embedded in heart, shield and star icons.
- Made hover cards follow the cursor, choose a safe opening quadrant and prefer the full Item description without serializing objects into the UI.
- Reflowed skills into equal-height ability groups without an internal scrollbar.
- Restricted action pages to feature Activities with the matching activation cost.
- Restricted the item panel to weapons, equipment, tools and consumables.
- Restricted special resources to limited-use features that also define recovery.

## 0.1.1 — corrected testing build

- Rebuilt the distributed archive from the current Item-level implementation.
- Moved the HUD to the right-side safe area and tightened the portrait-to-panel spacing.
- Centered the shared initiative/death-save control above the portrait.
- Combined AC and both hand controls into a triangular equipment composition.
- Rebuilt actions as a fixed three-row grid that expands by columns to the right.
- Rebuilt spells as an equal-height compact grid; the side tab now changes spell level while slot colour indicates activation type.
- Replaced skill lists with grouped grid panels.
- Switched tool display and rolls to DnD5e 5.3.3 `system.tools` proficiencies.
- Corrected displayed saving-throw totals to use the DnD5e derived `save.value` field.
- Expanded hover cards with enriched descriptions, target, range, duration, attack, damage and properties.

## 0.1.0 — initial testing build

- Added the complete portrait-first HUD composition.
- Added actor-owned layout configuration editable by any Actor owner.
- Added action, spell, item, resource, hand, roll, initiative and death-save controls.
- Added Foundry light/dark theme adaptation and overlap handling.
- Added Russian and English localization.

## 0.2.4
- Rebuilt the right d20 radial menu on one exact circular radius: the center action is fixed to the 45° up-right ray and the side actions are symmetrically spaced around it.
- Enlarged the AC/HP/SP top node from 68px to 92px.
- Replaced offset CSS divider lines with a single SVG Y-divider whose three rays share the exact circle center and terminate at the circumference.
- Anchored AC, HP and SP labels/values to the geometric centroids of their 120° sectors and increased type sizes for readability.
## 0.2.483
- Keep the native Mute/Main Menu controls docked across HUD panel layout passes; preserve their native computed appearance when moved outside Hotbar.
- Align the bottom row of the player actor hex grid vertically with the clicked user row.

## 0.2.486
- Work around the DnD5e 5.3.3 summon import permission bug reported upstream as #7021. Auto-imported compendium Actors receive fresh World Actor IDs, following the system's #7102 fix; all other imports keep their original options.

## 0.2.485
- Keep region and token previews open when their proposed placement is outside spell range, using Foundry 14's preConfirm callback for snapped locations.
- Show a red placement boundary and a short cursor hint while the pointer is out of range; ignore invalid canvas confirmation clicks without ending the use.
- Remove late document and summon creation vetoes that previously cancelled the spell flow after placement.

## 0.2.484
- Reject direct spell targets beyond the activity range while preserving area targets reached by a placed shape.
- Use the existing placement circle for summon and region/template positioning; reject out-of-range placement before document creation, and block out-of-range canvas clicks during placement.
- Check origin-tagged Token creations and teleport movements while the matching HUD activity is in progress.
