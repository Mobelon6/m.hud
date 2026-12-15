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
