# Info Cards — аудит

## 9A.1 — независимые права

9A.1 — HEAD e540557: stage 8B.3b [CI](https://github.com/Mobelon6/m.hud/actions/runs/49583789377) success. Existing Info Cards uses native Token displayName/displayBars, Observer for all details, Owner for exact HP; no independent disclosure policy. Added 12 world category settings in existing GM menu (name, HP bar, HP numbers, resources, identity, AC, movement, stealth, perception, legendary actions/resistances, group), seven modes native/visible/Limited+/Observer+/Owner+GM/GM/none; native defaults preserve old behavior; existing settings/preset visuals unchanged. Canonical scene TokenDocument/object and semantic visibility required; HP fill and exact value independent, missing AC not fabricated, existing Stealthy masking and Group member access retained. Explicit grants apply only to already available local data, no Actor permission change, no network transport. V8 actual policy 227/227 assertions PASS, syntax compiled by Function, permanent matrix + existing model updated with local rendering tests (not executed here), full CI/live open. Next 9A.2: inspect actual client data availability and authenticated visibility evidence before transport; never broadcast restricted fields. Then layout prototypes/visual checks.

## Открытые проверки

- Игрок без Actor ownership: доступность данных в реальном Foundry, видимость при стенах, скрытых токенах, смене сцены; GM transport только при доказуемой авторизации получателя.
- 9B: сравнить прототипы на согласованных плотных и разреженных сценах, сохранить hover/Alt и краевые карточки.

## 9A.2a — локальная доступность и граница транспорта

9A.2a — [CI 229944b](https://github.com/Mobelon6/m.hud/actions/runs/49584462969) 121/122 PASS; sole settings-regression assertion checked obsolete fixed HP-permission text, corrected to new localized independent policy contract. Found actual scope bug: Info Cards called Stealthy privacy without exact Token; main wrapper also dropped token parameter. Both corrected. Missing configured bar values/legendary counters no longer converted to 0/full by this subsystem. Added local read-only infoCards.inspectAvailability(id) API, no socket, no raw values, no invisible-token records, only local actor/system presence and per-field permitted/rendered booleans. V8 actual source with injected model 11 runtime + 4 localization assertions PASS; expanded persistent DOM model, CI/live NOT RUN. Foundry V14 public docs Token.isVisible and CanvasVisibility.testVisibility refer to current user's perspective/vision (https://foundryvtt.com/api/v14/classes/foundry.canvas.placeables.Token.html and https://foundryvtt.com/api/v14/classes/foundry.canvas.groups.CanvasVisibility.html); User.query can identify sender since 14.352 (https://foundryvtt.com/releases/14.352), but does not prove sender's LOS. Do not equate requester claim or GM visibility with authenticated recipient visibility. No unsafe broadcast or privilege elevation; actual data gaps and trustworthy recipient-specific visibility need live evidence. 9A.2b open; 9B layout independent and next, per AGENTS.

### Live acceptance (NOT RUN)
В отдельном тестовом мире с двумя клиентами и фиктивными Actor/Token, проверить linked и unlinked токены, уровни None/Limited/Observer/Owner, явный visible и native для категорий. Для заранее известного тестового id на каждом клиенте:

```js
 game.modules.get('dio-combat-hud').api.infoCards.inspectAvailability('TEST_TOKEN_ID')
```

Сравнить permitted/rendered при видимом токене, затем за стеной, в другой сцене, hidden, после отзыва разрешений; не передавать ID неизвестных игроку токенов. null означает отсутствие доступного видимого текущего токена или отключённые карточки. false rendered также может означать, что категория неприменима, например legendary у обычного NPC, или нет настроенной шкалы; это не доказательство недоступности Actor data. Сверить с фактическим отображением и GM baseline; для Stealthy проверить разные linked tokens с публичным/скрытым броском. Не записывать реальные значения. Транспорт не включать до подтверждения контрактов.
