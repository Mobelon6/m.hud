# Целевая архитектура (проект)
Основной принцип: игровой документ Foundry/DnD5e — источник истины; HUD хранит только принадлежащие ему раскладки, настройки, состояние UI и реально необходимые дополнительные данные. Слой интеграций адаптирует разные версии и сторонние API; не требует обёртки над каждым вызовом. main.js постепенно превращается в точку инициализации/связи подсистем; переносить функции с сохранением семантики и порядка событий.
## Границы ответственности
- Diagnostics: ранняя регистрация ошибок, контекст, транспорт, хранение и GM UI. Не зависит от успешного запуска HUD.
- Actor Context: состав HUD, выделение сцены, фокус, права/возможности Actor. Команды фиксируют адресата при запуске. Не путать токен и Actor, включая синтетические и связанные токены.
- Inventory & Equipment: штатные Item/Actor, назначения рук, хват, закрепления, контейнеры, кошелёк. Рендер не изменяет игровые данные.
- Activity Execution: контекст и стадии вызова штатной Activity, выбор цели, параметры, результат; единая согласованная механика для HUD и других поддерживаемых точек запуска; никаких двойных списаний.
- GM Requests: единый транспорт и жизненный цикл, различные типы передачи полномочий и разрешений исключений; не менять существующую автоматическую передачу на ручную.
- Roll Revision: изменение фактического броска и его представления; совместимость workflow исследовать отдельно.
- Main HUD, Token HUD, Carousel, Info Cards: представление, локальное состояние UI, взаимодействие с функциональными подсистемами. Не дублировать данные, не связывать рендер с изменением Actor.
- Combat: история, текущий участник, экономика, таймер, межсценовый контекст; не привязывать активный бой к canvas.
- Movement: ruler, range, distance сохраняют отдельные обязанности. Targeting: выбор, геометрия, preview, подтверждение, lifecycle области.
- Effects/Time: штатные таймеры и эффекты; управление и визуализация, привязка областей к эффектам, внебоевая синхронизация времени.
- Visibility: отдельные политики представления, единые проверки полномочий и разрешённой информации; транспорт не должен раскрывать лишние данные.
## Метод проектирования
После импорта провести аудит зависимостей, хуков, состояния, API, жизненного цикла, DOM/PIXI и сетевых путей. Документировать реальный код и целевые границы, затем переносить связными этапами. Не дробить ради размера файлов, не создавать лишние менеджеры, шины и резервные системы. Принцип замены нативных механизмов — гибридный: качество и удобство, с согласованием существенных компромиссов.

## Первый реализуемый блок
Диагностика не зависит от Actor Context, HUD или успешного ready основного entry. Независимое ядро → ранний bootstrap → адаптеры транспорта/хранилища → GM UI. Технический план: docs/specs/DIAGNOSTICS-IMPLEMENTATION.md. Существующие GM Requests и Remote Owner Rolls остаются неизменными до их этапа; не копировать доверие к client-supplied requesterId в новую подсистему.

0.2.524: Diagnostics storage.js владеет очередью/штатным query/FilePicker, local-menu.js — ручным GM UI и экспортом, local-report.js — формированием локального/общего архива, client.js/core.js — сбором. Не связывать транспорт с игровыми запросами и HUD.

0.2.525: storage.js агрегирует принятые пакеты в один JSON schemaVersion 2 за GM-сеанс; пять разделов, per-client provenance и absolute counts, выбранная папка используется без суффиксов. Протокол очереди v1 не меняется. Старые файлы не очищаются.

Этап 3A: единый источник адресатов команд selectedTokenTargets() — activeHudGroupEntries(), индивидуальный focus или отображаемая группа, Group source не участвует как creature. Document-level dedup отдельно от token-level действий. Не вводить параллельный менеджер состояния. Реальные владельцы/риски и последовательность этапа: [audit/ACTOR-CONTEXT.md](audit/ACTOR-CONTEXT.md).

3B: жизненный цикл остаётся в scripts/main-hud/index.js, состояние в state.js, хуки в main.js. Граница автоматического открытия — события scene/combat и явный native selection; отдельный auto token context, без постоянного profile fallback, polling или изменения Core selection. Carousel сообщает о явном выборе через необязательный callback; независимые обновления карусели/движения сохраняются даже при подавлении Main HUD. Детали и пределы проверки — audit/ACTOR-CONTEXT.md.


4C: scripts/activity-execution/request-lifecycle.js владеет только одноразовым локальным continuation ожидающего разрешения. Транспорт, GM authority validation и UI отдельно; ChatMessage flags не являются подтверждением разрешения. См. [audit/GM-REQUESTS.md](audit/GM-REQUESTS.md). Не подключать до проверки transport и provider paths; существующие transition flows пока сохранены.


4C: request-inbox.js — изолированный GM-side inbox, валидация UUID/OWNER и вызов отдельного authority inspect, строгий query routing с context.user. Scope связывает решение с проверенным контекстом, не выдаёт полномочия; production transport/inspect ещё не подключены. Не хранить разрешения в chat flags.

4C: request-presentation.js — локальная модель и немодальные карточки, GM-side inspect передаёт подтверждённые категории причин, onChange inbox обновляет представление. Не источник полномочий, не хранение запросов в чате; production wiring отсутствует.

4C: request-channel.js — изолированный адаптер публичного User.query с адресной role/authority проверкой и явной регистрацией; не подключён в main.js. Тестовая модель нескольких клиентов не заменяет проверку реального транспорта.

4C: request-chat.js — изолированное приватное представление запросов GM; сохранённое сообщение не содержит grant/контекста операции, локальная привязка ChatMessage и текущий inbox определяют кнопки. Window/chat/both пока не зарегистрированы как настройки.

4C: requests.js — явная композиция lifecycle, inbox, query channel, transport, presentation/chat, callback carousel hold. Форматы и fallback управляются одним владельцем, сетевой handler регистрируется явно; production inspect/continuation и main.js integration не подключены.

4C: request-probe.js — ручная синтетическая проверка в Foundry, отдельный namespace, фиктивные документы и счётчики, не manifest entry; см. audit/GM-REQUEST-LIVE-PROBE.md.

4D: native-exception.js — ограниченный read-only plan и once-only callback для fixed native skip-deficit; native-facts.js отдаёт local evidence; оригинальный consume сохраняет владение расходом. Не подключён к hooks/main.

4D: native-binding.js связывает ограниченный план с original consume и независимым GM inspect; verifyPath/readPolicies/readActivationTypes обязательные адаптеры, без автоматической регистрации.

4D: native-remaining.js — экспериментальный opt-in adapter для фиксированных делимых расходов, temporary clone DataModel.updateSource и штатный consume; отключён до live проверки source isolation и deltas. Не вводит manual document updates.

4D: native-invocation.js — изолированный tracker exact working config/message/clone/workflow, snapshot initial selection; pure base-level depleted native slot option projection. Никакой регистрации, native/Midi path verification остаётся внешним контрактом.

4D: execution.js объединяет tracker, policy, binding, request service; возвращает native consume result или false, не вызывает use повторно. Explicit registration/adapters; production entry не подключён.

4E: native-bridge.js — explicit candidate adapter single verified consume descriptor + synchronous preUse observation, no additional Activity.use wrapper; no production registration. Timed start/release excluded from candidate until integration acceptance.

5A: scripts/roll-revision/pool.js — чистая модель выбора d20, не источник игровых Roll или ресурсов. Native reconstruction/permissions/workflow остаются отдельным адаптером. См. audit/ROLL-REVISION.md.

5B: scripts/roll-revision/native-roll.js — isolated reconstruction candidate for evaluated additive D20Roll; public serialization/hydration, no native evaluate or document writes. Live shape/render/provider verification outstanding.

5B: scripts/roll-revision/candidates.js — local visible editable candidate and opaque stale-context guard; exact speaker/author, inspiration owner, provider verification required. No source of server authority or write transaction.

5C: scripts/roll-revision/animation.js — isolated post-commit extra-die presentation, verified audience and no duplicate native update animation contract required; no roll creation or mutation. Late Midi reconciliation not implemented.

5D: scripts/roll-revision/lifecycle.js — local orchestration uses injected existing exact Actor queue and candidate snapshot; roll-first verified receipt, one debit, conditional restore only proven not-applied, unknown blocks local actor/message revisions; no server transaction, production writers/UI remain unconnected.

5D: native-writers.js uses native transient toMessage and ChatMessage.update(rolls,flavor), Custom D&D counter setFlag, local readback and opaque receipt; conditional restore only confirmed no-debit with exact current source. No server CAS or production registration.

5D: service.js composes Roll Revision components and local chat controls with rendered snapshot; main explicit disposable acceptance API uses existing HUD counter/queue only for designated Actor, no automatic initialization. Provider integration and production activation remain gated.

## Подключение в 0.2.526
Ниже приведено актуальное состояние этапов 4 и 5 взамен исторических пометок об изолированных компонентах выше.

- В ready модуль activity-execution/runtime.js регистрирует канал User.query и подменяет consume только на рабочей копии Activity конкретного применения в preUseActivity. Прототип и документ не меняются. Запрос приостанавливает исходный вызов. Перед продолжением обе стороны проверяют права, выбор и текущую стоимость. Источником решения остаётся GM, показ в чате не выдаёт прав. GM самостоятельно снимает удержание таймера по истечении двух минут при потере отмены.
- roll-revision/runtime.js связывает чат, Custom D&D5e, очередь конкретного Actor и добровольную интеграцию Dice So Nice. Запись проходит через ChatMessage.update и последующую сверку. Списание производится только после подтверждения изменения карточки. Нет общей серверной транзакции. При неоднозначной записи повтор блокируется до сверки. Ручной стенд остаётся отдельно.
