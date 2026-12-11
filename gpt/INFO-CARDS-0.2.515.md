# 0.2.515 — штатные настройки токена и Observer

Дата: 2026-10-17. База: 0.2.514. Цель: Foundry 14.368 / D&D5e 6.0.5.
Пользователь уточнил и согласовал единую политику доступа без дублирования в Dio.

## Правила

- Core Token.isVisible проверяется до показа любой карточки, в том числе вне экрана.
- Имя следует displayName конкретного TokenDocument, ресурсы — displayBars и
  двум выбранным атрибутам bar1/bar2. Из prototypeToken не подмешиваются defaults
  поверх уже размещённого Token. HOVER/OWNER_HOVER доступны в явных режимах hover/Alt;
  OWNER/OWNER_HOVER требуют владельца, CONTROL — реального control, NONE скрывает
  поле даже у GM. ALWAYS разрешает поле в уже активной карточке. Постоянный показ
  карточек без hover/Alt этой правкой не вводится.
- Прочие сведения Actor (идентификация/КД/скорости/легендарные ресурсы/Stealthy)
  требуют GM либо actor.testUserPermission(game.user, "OBSERVER"). Это проверка
  настоящего Actor данного Token, включая synthetic Actor; простой доступ к данным
  в JS или флаг владельца Token не заменяют Observer. При ошибке проверки отказ.
- Observer не обходит displayName/displayBars. Identity отдельно от имени:
  наблюдатель может видеть класс/уровень при скрытом имени. При меньшем доступе
  карточка может состоять только из разрешённого имени/ресурса. Если элементов
  нет, карточка и линия скрываются. Token без Actor может иметь карточку имени.
- Точные HP доступны GM/Observer/Owner, только когда displayBars разрешает ресурс.
  При меньшем доступе разрешённый HP отображается существующей текстовой оценкой;
  отключение оценки скрывает строку, не выдаёт точные HP. Способ представления
  HP не предоставляет право на ресурс. Иные выбранные ресурсы сохраняют числовое
  представление по native bar policy. Stealthy playerHud и маскирование сохранены.
- Нет автоматического третьего ресурса: tertiary может быть показан, если он выбран
  в одной из двух native шкал. Семантическое назначение ресурсов не должно терять
  вторую выбранную шкалу при конфликте slot (например bar1=resources.secondary,
  bar2=attributes.hp).

## Удаление дублирования

Удалены NON_OWNER_VISIBILITY_SETTINGS и helpers, регистрация/чтение/submit
одиннадцати altTokenHudNonOwnerShow* ключей, соответствующий раздел формы, RU/EN
подписи и CSS. Старые сохранённые значения в мире не удаляются и не переписываются;
текущий runtime их не читает. Оставлены включение карточек, имена/иконки/цвета
ресурсов, оценки здоровья. Существующие ключи этих настроек сохранены.

Изменения 514, разрешавшие non-owner обход native displayName/displayBars,
отменены. Геометрический solver layout.js и экранные/внеэкранные позиции из 514
сохранены побайтно. Main.js только перестал передавать неиспользуемый resource
fallback и маршрутизирует controlToken в существующий refresh для режима CONTROL.

При camera/geometry-only обновлении сравнивается policy snapshot: смена Observer,
control или native display режима инвалидирует HTML. При полном отсутствии доступа
содержимое заново собирается без Actor details, а не просто меняется оформление.
Actor summary не собирается ниже Observer.

## Проверки

- node tests/run-all.cjs: 53/53 набора после обновления тестов изменённого поведения.
- 576 сочетаний: None/Limited/Observer/Owner × 6 displayName × 6 displayBars ×
  controlled/uncontrolled × hover/Alt. Проверяются независимость имени/шкал,
  Observer details, exact HP/estimate и пустая карточка.
- Дополнительно: GM, ошибки permission, synthetic/context-specific Actor,
  получение/отзыв Observer без потери semantic visibility, устаревшие переключатели
  не читаются, prototype не переопределяет Token, два выбранных ресурса, конфликт
  slot, выбранный tertiary/отсутствие невыбранных ресурсов, Token без Actor,
  Stealthy masking, cached policy refresh.
- Реальные settings register/render/submit проверены с моделями DOM/Core:
  удалённые controls отсутствуют и не регистрируются/не сохраняются; оценки и
  визуальный preset продолжают сохраняться.
- Прежние геометрия/Alt/hover/edge/privacy/cleanup tests проходят; чистый solver
  побайтно равен 514. Синтаксис, JSON, imports, manifest и ZIP проверены при сборке.
- Живой Foundry/реальные клиенты не запускались; проверить в мире пользователя.

Источники API целевой 14.368:
https://foundryvtt.com/api/v14/classes/foundry.documents.Actor.html#testUserPermission
https://foundryvtt.com/api/v14/variables/CONST.DOCUMENT_OWNERSHIP_LEVELS.html
https://foundryvtt.com/api/v14/variables/CONST.TOKEN_DISPLAY_MODES.html
