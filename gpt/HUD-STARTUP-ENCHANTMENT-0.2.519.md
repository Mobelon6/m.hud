# Dio Combat HUD 0.2.519 — падение ready() при миграции зачарования

## Симптомы и подтверждённая цепочка

Пользователь: Foundry 14.368, dnd5e 6.0.5, Dio Combat HUD 0.2.518. При загрузке сообщается «Зачарование должно быть применено к предмету, а не к актёру», затем необработанный `Temporary Item effect was not created` из `temporaryItemEffect` (`scripts/main.js:4973` прежней версии), через `writeNativeEffectDuration` → `migrateItemSourceTimers` → `Hooks.once("ready")`. HUD не появляется ни у одного актёра.

Реальная попытка создать Actor ActiveEffect возвращает пустой массив; обработчик `ready` прерывается **до** установки глобальных слушателей, `mainHudSubsystem.initializeAutoPlayerOnReady()` и `scheduleRender()`. Призыв Vecna/состав актёров не связан с этим стеком. Конкретный UUID исходного проблемного эффекта стеком не установлен. Ошибка зачарования указывает на конфликт типов при переносе, подтверждаемый правилами dnd5e 6.0.0+ (enchantments target items; base effects target actors).

## Исправление

- `isItemEnchantmentEffect` определяет Item-owned ActiveEffect типа `enchantment` (из документа либо `_source`) и применённое зачарование через `isAppliedEnchantment`. Не смешивать эти признаки: у определения зачарования флаг `isAppliedEnchantment` может быть ложным.
- Исключает такие эффекты из `isPersistentItemEffect`, HUD-редактирования длительности и миграции; не переписывает их start/disabled/flags и не создаёт Actor-копии.
- `syncEffectTimerRegistryMembership` оставляет Item enchantments под управлением системы, не добавляя и не удаляя их из core Registry. Для обычных Item definitions и Actor effects прежние правила сохраняются.
- При сбое создания обычной временной Actor-копии теперь восстанавливаются также `start` и прежний `passiveHudDisabled`, а удаление частичной копии/rollback логируется отдельно при сбое. Ранее восстанавливался только `disabled`; остаток состояния мог быть испорчен.
- Миграция каждого независимого эффекта обёрнута `try/catch` с UUID в ошибке. Неудача одного эффекта не останавливает дальнейшую миграцию и инициализацию HUD. Ошибка **не подавляется**, а выводится в консоль.
- id, settings, flags, файлы ресурсов и зависимости не переименованы, миграция/удаление данных не добавлена.

## Проверки

- В `tests/effect-source-lifecycle.cjs` добавлены сценарии определения зачарования и applied enchantment, source-only type, пропуск старта при загрузке, запрет попытки Actor.createEmbeddedDocuments, откат start/disabled/flag при отказе создания, и продолжение миграции остальных эффектов при одном сбое.
- `node tests/run-all.cjs`: 54/54 PASS; `node --check` для всех JS; manifest/JSON/paths/ZIP CRC — см. результаты сборки.
- Живой запуск Foundry на проблемном мире не выполнялся. Требуется установить 0.2.519, перезагрузить мир и убедиться, что HUD появляется и новое сообщение об ошибке не появляется. Если проблема сохранится, лог `Failed to migrate Item effect timer` с UUID позволит назвать следующий конкретный источник.
- Предыдущая версия могла уже изменить `start`/HUD flags проблемного документа до неудачи. Это исправление не делает автоматическую реконструкцию исходного состояния по неполным данным. При необходимости проверить документ отдельно из резервной копии.

## Источник для соответствия типов

- DnD5e Wiki, Enchantment, "Up to date as of 6.0.0": https://github.com/foundryvtt/dnd5e/wiki/Enchantment
- DnD5e Wiki, Active Effects, "Up to date as of 6.0.0": https://github.com/foundryvtt/dnd5e/wiki/Active-Effects
