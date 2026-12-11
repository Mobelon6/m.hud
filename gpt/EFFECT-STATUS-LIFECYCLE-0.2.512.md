> ОТМЕНЕНО В 0.2.513: пользователь подтвердил регрессию ручного удаления.
> Описанный ниже адаптер полностью удалён; прежняя гипотеза не подтверждена.

# 0.2.512 — жизненный цикл добавленных состояний

База 0.2.511; адаптер включается только на D&D5e 6.0.5.

Подтверждено в экспорте Wolf 1: отдельный charmed condition с ID dnd5echarmed0000,
без duration.value/expiry/origin/dependentOn; source effect также ещё присутствует,
expired:false, expiry:sourceStart. Экспорт — снимок, не доказательство того, что
sourceStart был достигнут. Пользователь наблюдает сохранение состояния для обоих
способов задания, работу удаления через концентрацию и сбои отдельного истечения.
Предыдущие ответы необоснованно сводили весь случай к настройке rider.

В исходнике D&D5e 6.0.5 collectRiders возвращает самостоятельные статические
conditions без связи с parent. Новый scripts/compat/effect-status-lifecycle.js
оборачивает только base.collectRiders после ready и добавляет карту точных UUID
источников в flags.dio-combat-hud.statusSources. Повторные источники обновляют
отдельные ключи, не перезаписывая общий список. Сохраняются родные ID, данные,
права и возвращаемые batch entries. Непомеченное ручное/старое состояние не
присваивается адаптером. DAE-generated states помеченные dae.autoCreated
связываются с активными effects.statuses (Details); уже управляемые состояния
учитывают следующие источники. Очистку выполняет только active GM, очередь на Actor.
При удалении/отключении/истечении последнего активного источника удаляется
только состояние с собственной меткой адаптера. Концентрация не заменена.

Event-only Actor effects (duration.value:null + expiry) добавляются в нативный
registry. При duration.expired:true и явном dae.expiryMode:delete удаляется
Actor effect; глобальная политика и Item definitions не меняются. Это поддержка
двух конкретных путей, не доказательство устранения исходной причины отсутствия
sourceStart в мире пользователя. Core остаётся владельцем отсчёта и событий.

Ограничения: старые непомеченные зависшие состояния не мигрируются/не удаляются.
Для проверки нового применения нужен чистый тестовый токен. Перед новым тестом
старые тестовые effects следует снять штатно, например снятием концентрации,
которое пользователь уже подтвердил как работающий путь. Без активного GM
очистка ждёт дальнейших событий/ready. Изменения только в Actor effects;
Item transfer effects и enchantments за рамками адаптера. Иные версии D&D5e
не патчатся. Повторное ручное включение отдельного родителя после окончания
не создаёт заново его rider автоматически (это не новый use).

Проверки: 53/53 tests/run-all.cjs. Новый effect-status-lifecycle тест покрывает
создание связи, ручное состояние, два источника, истечение/удаление последнего,
DAE Details autoCreated, event-only регистрацию, untrackable, explicit delete,
однократную установку. Синтаксис/imports/JSON/ZIP проверены. Живой Foundry не
запускался. Проверки используют изолированные модели; настоящие Core/DAE hooks
и многоклиентские гонки требуют теста в мире.

Источники: локальный официальный dnd5e-6.0.5 (system.json version 6.0.5),
module/data/abstract/active-effect-data-model.mjs collectRiders,
module/documents/active-effect.mjs _onCreateOperation/isExpiryEvent,
DAE сохранённые upstream dae6-core.ts reconcileActorStatuses и specialDurations.
Публичная документация Core registry:
https://foundryvtt.com/api/classes/foundry.helpers.ActiveEffectRegistry.html
