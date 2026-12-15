# 4D — проверка штатного списания и возврата (NATIVE-01–04)

Статус **NOT RUN** для обеих версий. В отдельном пустом тестовом мире Foundry V14 + DnD5e 5.3.3 или 6.0.5, GM, включён только HUD, нет начатого боя. Не запускать в рабочем мире. Стенд явно создаёт один временный NPC с тремя синтетическими предметами, использует исходный native Activity.consume/refund, затем удаляет только созданного им NPC. Не создаёт чат-карточек, не вызывает Activity.use, не заменяет hooks модуля; временный cancel hook действует только на exact clone. Если очистка не удалась, actorId в результате для ручного удаления в тестовом мире.

После ready, DevTools:
```js
const {runNativeConsumptionProbe} = await import(foundry.utils.getRoute("modules/dio-combat-hud/scripts/activity-execution/native-consumption-probe.js"));
console.log(JSON.stringify(await runNativeConsumptionProbe(globalThis,{disposableWorld:true}),null,2));
```

| ID | Проверка | Ожидание |
|---|---|---|
| NATIVE-01 | Fixture / derived model / clone | [activity uses, item uses, deficient material, sufficient material] = [1,2,1,3]; реальные и временные target objects раздельны, costs [3,4,3,1] |
| NATIVE-02 | skip-deficit | [1,2,1,2]; только sufficient quantity -1 в native deltas; refund восстанавливает baseline |
| NATIVE-03 | remaining | [0,0,0,2]; native deltas +1 activity spent, +2 item spent, -1 каждого материала; refund baseline; исходные definitions неизменны |
| NATIVE-04 | synchronous native cancellation | false; нет deltas и списания; clone восстановлен, hook удалён |

Зафиксировать точные версии и JSON результата, включая cleanup. Ошибка проверки не означает автоматически дефект production API: отдельно различить schema fixture, clone/updateSource, hook, actual delta, refund. При сбое тестовый NPC всё равно удаляется, если identity совпадает. Никаких повторов операции после ошибки. Этот стенд проверяет native consume/refund, но не полный Activity.use/dialog, player permissions, GM transport, Midi-QOL, SP или другие модули. Для последних нужен отдельный сценарий после baseline. Ни один результат модели теста не является живой проверкой.
