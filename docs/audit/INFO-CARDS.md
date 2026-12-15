# Info Cards — аудит

## 9A.1 — независимые права

9A.1 — HEAD e540557: stage 8B.3b [CI](https://github.com/Mobelon6/m.hud/actions/runs/49583789377) success. Existing Info Cards uses native Token displayName/displayBars, Observer for all details, Owner for exact HP; no independent disclosure policy. Added 12 world category settings in existing GM menu (name, HP bar, HP numbers, resources, identity, AC, movement, stealth, perception, legendary actions/resistances, group), seven modes native/visible/Limited+/Observer+/Owner+GM/GM/none; native defaults preserve old behavior; existing settings/preset visuals unchanged. Canonical scene TokenDocument/object and semantic visibility required; HP fill and exact value independent, missing AC not fabricated, existing Stealthy masking and Group member access retained. Explicit grants apply only to already available local data, no Actor permission change, no network transport. V8 actual policy 227/227 assertions PASS, syntax compiled by Function, permanent matrix + existing model updated with local rendering tests (not executed here), full CI/live open. Next 9A.2: inspect actual client data availability and authenticated visibility evidence before transport; never broadcast restricted fields. Then layout prototypes/visual checks.

## Открытые проверки

- Игрок без Actor ownership: доступность данных в реальном Foundry, видимость при стенах, скрытых токенах, смене сцены; GM transport только при доказуемой авторизации получателя.
- 9B: сравнить прототипы на согласованных плотных и разреженных сценах, сохранить hover/Alt и краевые карточки.
