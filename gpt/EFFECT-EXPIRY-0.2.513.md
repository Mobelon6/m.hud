# 0.2.513 — откат 0.2.512; истечение остаётся открытым

Пользователь подтвердил: в 0.2.511 ручное удаление эффекта удаляет статус.
Индивидуальное автоматическое истечение не завершает эффект ни для 6 секунд,
ни для sourceStart. В 0.2.512 ручное удаление вызывает ошибку effect [id] does not exist.
Адаптер статусов 0.2.512 был необоснованным исправлением неверно определённой причины.
Он полностью удалён, main.js и test loader/runner восстановлены из архива 0.2.511.
Автоматическую миграцию flags.statusSources не выполнять: runtime их больше не читает,
а лишние document updates/удаления могут снова конфликтовать с нативной очисткой.
После замены модуля обязательно перезагрузить клиенты: обёртка collectRiders и hooks
живут в памяти до перезагрузки.

Проверено: runtime scripts побайтно равны 0.2.511, 52/52 regression suites,
JSON и ZIP. Макрос проверен в изолированной VM: выводит numeric/event-only duration,
registry membership, source Actor, native isExpiryEvent results; не вызывает
update/delete/createEmbeddedDocuments/registry.refresh. Это не live Foundry тест.

Основание диагностики: Core registry.refresh выполняет CONFIG.ActiveEffect.expiryAction;
update устанавливает duration.expired, delete удаляет. Текущая runtime-настройка мира
неизвестна. D&D5e 6.0.5 _onUpdate удаляет истёкшие документы вне боя только без
flags.dnd5e.dependentOn. Экспорт Wolf имел dependentOn на концентрацию.
Это объясняет, почему сохранённый документ сам по себе не доказывает отсутствие
истечения, но НЕ устанавливает причину наблюдаемого сбоя. Скриншот «6 с назад»
показывает отрицательный remaining, а не успешный вызов registry expiry.
Нельзя восстанавливать глобальный expiryAction=delete без проверки мира или снова
патчить статусы. Нужен runtime-снимок проблемного эффекта после ожидаемого истечения.

Макрос effect-expiry-diagnostic (JS или импортируемый Macro JSON) снимает read-only
состояние настроек expiry, активных версий, registry, текущего боя и Actor effects,
включая синтетические Actor. Не продвигает время и не вызывает refresh.
Источники: локальный официальный D&D5e 6.0.5 module/documents/active-effect.mjs;
https://foundryvtt.com/api/classes/foundry.helpers.ActiveEffectRegistry.html
https://foundryvtt.com/api/variables/CONFIG.ActiveEffect.html
