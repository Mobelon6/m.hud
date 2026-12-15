# 4C — ручная проверка синтетического стенда (Foundry V14)

Статус: **NOT RUN**. Не использовать реальные Actor, Activity, ресурсы, скрытые цели или боевые флаги. Стенд не входит в manifest entry; импорт вручную на тестовом мире. У каждого клиента свой локальный объект, отдельное имя User.query `dio-combat-hud.activityRequestProbe`, фиктивные UUID и scope. Исполнение — только инкремент счётчика; удержание — только счётчики, реальный таймер не изменяется. Формат chat/both создаёт только явно помеченное синтетическое whisper, сообщения удаляются вручную в тестовом мире. Время ожидания стенда 60 секунд, timeout query 10 секунд — не production policy.

После ready, в DevTools каждого тестового клиента (GM, игрок, второй GM и посторонний игрок/вкладка при наличии):
```js
globalThis.dioProbe = (await import(foundry.utils.getRoute("modules/dio-combat-hud/scripts/activity-execution/request-probe.js"))).installActivityRequestProbe();
```
Если сервер использует route prefix, проверить что импорт указывает на установленный модуль. Не вставлять команды в реальный игровой мир. Для короткого timeout можно передать `globalThis,{waitMs:10000,timeoutMs:5000}` в installActivityRequestProbe. 

| ID | Действия | Ожидается | Факт |
|---|---|---|---|
| RQ-01 | Игрок: dioProbe.start(); GM разрешает. На обоих dioProbe.status() | completed, executions=1, holds=releases | NOT RUN |
| RQ-02 | Новый запрос, GM отклоняет; ещё один с dioProbe.invalidate() перед approve | denied/stale, без прироста executions | NOT RUN |
| RQ-03 | GM dioProbe.setFormat("both"), запрос, нажать окно и чат; переключить window/chat/both; удалить тестовую карточку | Одна операция; окно доступно при недоступном чате, без нового whisper при переключении | NOT RUN |
| RQ-04 | На другом игроке и втором GM попытаться отправить decision через native query с id из status игрока (см. ниже) | rejected; никакого исполнения | NOT RUN |
| RQ-05 | Повторить decision с ответственного GM после завершения; в другой вкладке того же игрока зарегистрировать стенд без start; проверить native delivery по обеим вкладкам | Повтор не выполняется; чужая вкладка не принимает операцию, возможна потеря доставки/timeout; записать фактическое поведение | NOT RUN |
| RQ-06 | Новый запрос, сменить активного GM выходом; на оставшихся клиентах dioProbe.reconcile() при необходимости; после возврата GM повторить старое решение | Не переносится полномочие, requester unavailable/expired; отсутствие повторного исполнения | NOT RUN |
| RQ-07 | Новый запрос, закрыть уведомление, затем approve; отдельно dioProbe.cancel() или дождаться deadline | Close не отменяет; cancel/expired не исполняются | NOT RUN |
| RQ-08 | Открыть DevTools Network в постороннем клиенте, только синтетический тест; проверить WS frames по scope dio-synthetic-probe-v1 и ID запроса; сравнить с GM/player. Проверить raw ChatMessage и DOM | Зафиксировать observed/not-observed отдельно, не считать отсутствие в UI доказательством raw privacy | NOT RUN |

Для RQ-04/RQ-05 ручная отправка исключительно синтетического DTO из консоли (заменить playerId/requestId фактическими значениями теста):
```js
await game.users.get(playerId).query("dio-combat-hud.activityRequestProbe", {kind:"decision", id:requestId, decision:{kind:"approve",spend:"native",scope:"dio-synthetic-probe-v1"}}, {timeout:5000});
```
В отчёт: Foundry/DnD5e и браузер, число вкладок, роли, результаты status и факты RQ-01–08. Не сохранять прочие WS frames/секреты/реальные игровые данные. Отдельно отметить whether sender context resolves to local User object, native timeout/error и доступность сообщения после reload. Очистка: на всех клиентах `dioProbe.dispose()`, после завершения microtasks удалить global alias (`delete globalThis.dioProbe`), тестовые сообщения удалить вручную. Ни один результат стенда не подтверждает настоящие DnD5e/Midi consumption или реальную запись combat timer.
