# 0.2.509 — приватные запросы ведущим

База: 0.2.508. Цель: Foundry 14.368 / D&D5e 6.0.5.

Новые карточки actionRequest, transformRequest и revertRequest создаются общим
createGmRequest через ChatMessage.applyMode(data, "gm"). whisper содержит IDs
ведущих, blind:false. Автор сохраняется, поэтому штатный режим позволяет автору
видеть свой запрос и получать обновления для продолжения действия. Другие игроки
не являются получателями. Режим не зависит от выбранной пользователем видимости
обычного чата. Старые сообщения и исходные карточки использования не меняются.

Карточка превращения уже использовала whisper ведущим. Скриншот со строкой
«Кому: Mobelung» подтверждает адресата, но не доказывает прежнюю публичность.
Общие actionRequest ранее явно включали автора в whisper; теперь получатели
унифицированы. main.js, выполнение и расход ресурсов не изменены.

Проверки: 52/52 node tests/run-all.cjs; отдельные transition-behavior и
transformation-behavior; синтаксис JS и разбор JSON. Это модели API/DOM,
живой многоклиентский Foundry не запускался.

Источники API целевой сборки:
- https://foundryvtt.com/api/v14/classes/foundry.documents.ChatMessage.html
- https://foundryvtt.com/api/v14/interfaces/foundry.documents.types.ChatMessageData.html
