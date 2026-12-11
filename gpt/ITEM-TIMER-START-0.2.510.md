# 0.2.510 — исправление Item-effect start

База 0.2.509, цель Foundry 14.368 / D&D5e 6.0.5.

Стек пользователя: logger.js:96 → Core preUpdateDocumentArray/update →
migrateItemSourceTimers main.js:4987 → ready main.js:10146.
Logger лишь перехватывает вывод console. Миграция отправляла start.time:null,
start.round:null, start.turn:null; при валидации: time may not be undefined.

В scripts/main.js шесть мест сброса используют start:null целиком:
queueExpiredItemEffectDisable, finishTemporaryItemEffect, temporaryItemEffect,
migrateItemSourceTimers, expireEffectFromHud, togglePassiveEffectFromHud.
Определения Item, duration и changes сохраняются; Actor runtime-copy получает
штатный start при запуске. Устаревшая привязка start к Combat также очищается.
Активный таймер мигрируется с оставшимся временем. Приватность карточек 0.2.509
сохранена. Ошибки 404 медиа не затронуты.

Проверки: строгий модельный guard отклоняет прежний nested-null reset;
effect-source-lifecycle воспроизводит сбой на прежнем main.js и проходит
на исправленном. Проверены inactive/suppressed/expired/elapsed/live,
сохранение определения, оставшееся время, повторная миграция без дубликата,
queued expiry и rollback. run-all — 52/52 PASS. JS синтаксис, JSON, imports,
целостность ZIP проверены. Модели не заменяют live Core: исчезновение ошибки
после установки ещё требует подтверждения пользователя.

API целевой сборки:
https://foundryvtt.com/api/v14/interfaces/foundry.documents.types.EffectStartData.html
https://foundryvtt.com/api/v14/classes/foundry.documents.BaseActiveEffect.html
