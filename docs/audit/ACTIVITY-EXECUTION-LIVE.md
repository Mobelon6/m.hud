# 4E — единый живой прогон Activity Execution

**NOT RUN**. Два отдельных пустых тестовых мира Foundry 14: DnD5e 5.3.3 и 6.0.5. Включён только HUD, нет активного боя. GM + игрок в разных браузерных клиентах. Не использовать рабочие миры. Не устанавливать новый обработчик в production.

1. Пройти [RQ-01–08](GM-REQUEST-LIVE-PROBE.md) (реальный User.query, приватность, смена GM, вкладки); dispose стенда на всех клиентах.
2. GM запускает [NATIVE-01–04](NATIVE-CONSUMPTION-LIVE-PROBE.md) (реальные consume/deltas/refund/clone); проверить cleanup.
3. E2E: GM создаёт отдельного NPC с двумя предметами, право OWNER только назначенному игроку. На GM и игроке подключить один и тот же fixture, новый query namespace, временный native consume descriptor. Изменения ресурсов только у NPC; обычные Activity не наблюдаются. Стенд не активирует real timer, SP, Midi, empty-slot projection или remaining. Native Activity.use вызывается без диалога/создания chat card для изоляции первого E2E. Время ожидания тестовое 60 сек.

GM, DevTools после ready:
```js
globalThis.e2e = await import(foundry.utils.getRoute("modules/dio-combat-hud/scripts/activity-execution/execution-probe.js"));
console.log(game.users.filter(u => u.active && !u.isGM).map(u => ({id:u.id,name:u.name})));
globalThis.fixture = await e2e.createExecutionProbeFixture(globalThis,{disposableWorld:true,playerId:"PLAYER_ID"});
console.log(JSON.stringify(fixture));
globalThis.dioE2E = e2e.installExecutionProbe(globalThis,{disposableWorld:true,fixture});
```

Игрок: тот же import и install, подставить JSON fixture из GM:
```js
globalThis.e2e = await import(foundry.utils.getRoute("modules/dio-combat-hud/scripts/activity-execution/execution-probe.js"));
globalThis.fixture = {actorId:"...",nonce:"..."};
globalThis.dioE2E = e2e.installExecutionProbe(globalThis,{disposableWorld:true,fixture});
```
Запуск игрока: `dioE2E.start()` (Promise, GM нажимает кнопку в своём клиенте); статус на обоих: `dioE2E.status()`.

| ID | Сценарий | Ожидание |
|---|---|---|
| E2E-01 | start, не принимать решение | player running, observed=1, nativeCalls=0, values=[1,3], GM hold=1 |
| E2E-02 | GM approve skip-deficit | completed=true, nativeCalls=postCalls=1, values=[1,2], native delta only material -1; GM holds=releases |
| E2E-03 | игрок await dioE2E.refund() | values=[1,3], второй refund отклонён |
| E2E-04 | start, GM deny | completed=false, nativeCalls=postCalls=0, values=[1,3] |
| E2E-05 | start, player cancel или дождаться deadline | то же; GM holds=releases |
| E2E-06 | start, выйти GM; reconcile через userConnected/updateUser | no consume, no automatic retry; сверить status |
| E2E-07 | на постороннем клиенте нет fixture ownership; проба чужого sender из RQ | отказ; никаких изменений документов |
| E2E-08 | dispose на всех клиентах, GM removeFixture | hooks/descriptor/query cleanup; удаляется только тестовый NPC |

Перед очисткой сохранить JSON status (GM и игрок), реальные версии, результаты сценариев. Если observed=0 или nativeCalls>1, не повторять автоматически: проверить source descriptor, preUse/consume exact config, hook order. Если создание NPC не соответствует schema, actorId/nonce из fixture использовать только для ручной очистки тестового мира. Очистка после завершения всех операций: игрок `dioE2E.dispose()`, GM `dioE2E.dispose(); await dioE2E.removeFixture()`. Нельзя удалять fixture при executing; сначала завершить операцию. Никаких изменений реального боевого таймера. После baseline отдельно проверить full native dialog, depleted slot UI, Midi/DAE, SP и timed casts. Матрица не закрывает эти сценарии и не является разрешением на production wiring.
