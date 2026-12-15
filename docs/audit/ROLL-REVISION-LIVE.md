# 5B — native Roll/ChatMessage acceptance

**NOT RUN** на Foundry. Два отдельных пустых тестовых мира Foundry 14 + DnD5e 5.3.3 и 6.0.5, GM, только HUD, нет начатого боя. Не запускать в рабочем мире. Стенд не использует существующие сообщения, Actor, Item, inspiration counters или сокеты; создаёт одно self-only синтетическое сообщение с nonce, изменяет только его и удаляет в finally. 

```js
const {runNativeRollRevisionProbe} = await import(foundry.utils.getRoute("modules/dio-combat-hud/scripts/roll-revision/native-probe.js"));
console.log(JSON.stringify(await runNativeRollRevisionProbe(globalThis,{disposableWorld:true}),null,2));
```

| ID | Проверка |
|---|---|
| ROLL-01 | Реальный D20Roll 1d20 + 4 + 1d4 - 2, native serialize/hydrate, message source и audience |
| ROLL-02 | Advantage добавляет ровно один d20, disadvantage использует тот же pool; остальные terms сохраняются |
| ROLL-03 | Inspiration добавляет один d20, normal сохраняет pool, manual выбирает первый; повторное advantage без нового куба |
| ROLL-04 | После каждого update native Roll total, critical/fumble и rendered .dice-total согласованы |
| ROLL-05 | Неизменные self-only whisper/author, исходный roll не мутирован, cleanup только созданного сообщения |

В отчёт сохранить JSON (только синтетические данные). При ошибке schema/serialization/render не трактовать её как завершённую live проверку. Если cleanup не состоялся, удалить только synthetic message по messageId в тестовом мире. Дополнительно визуально проверить tooltip: исходные/исключённые кубы, normal Nd20 formula с manual selection, advantage/disadvantage flavor. Нынешний автоматический стенд проверяет native rendered total, но не полный tooltip/DSN/приватность сырого трафика или несколько клиентов. Midi, Retroactive, особые modifiers и реальные counters не включены; для них отдельные сценарии. 

## 5D/5E — HUD acceptance, native checks + Custom D&D5e (NOT RUN)

Отдельный disposable world на каждой версии, только HUD и Custom D&D5e active, нет начатого боя. Создать тестового персонажа с Inspiration 3, дать OWNER назначенному игроку. На клиенте игрока после ready:

```js
const a = game.actors.get("ACTOR_ID");
globalThis.dioRollAcceptance = game.modules.get("dio-combat-hud").api.installRollRevisionAcceptance(a,{disposableWorld:true});
```

Сделать новый штатный ability/skill/tool check (не attack/save/initiative/death). Карточка должна показать normal/advantage/disadvantage; нажать существующую кнопку вдохновения HUD, проверить +1 d20, 3→2, manual choice в normal, mode switch без нового die, повторное вдохновение 2→1. +/- вручную остаются по прежним правам. Проверить отсутствие подходящего броска/утрату доступа, смену карточки перед click, закрытие/открытие HUD, два браузерных клиента/вкладки и потерю ответа записи (не повторять при uncertain). Снять логи, версии, фактические flags/roll snapshots, не использовать реальные данные. Завершение: `dioRollAcceptance.dispose()` после окончания операций; false означает in-flight или уже снятый стенд. Удалить тестовые документы вручную. Этот API не production, не запускается автоматически; после dispose возвращается прежнее поведение HUD. Никаких проверок Midi/DSN/Retroactive этим стендом не закрывается. Не считать CI доказательством реального Foundry.

5E additional case: open same roll in chat and popout; native card rerender during pending debit must show disabled controls; after completion both views show updated pool. Verify stale/detached click does not start a second operation. Modeled checks PASS; real chat popout NOT RUN.
