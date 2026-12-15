# 10D.3c — матрица интеграционной приёмки

Статус до этапа 11. Manifest 0.2.525: Foundry 14/14.368, DnD5e 5.3.3–6.0.5. Все строки требуют фактической проверки установленной версии; исходники/модель не являются игровым тестом. Сторонние модули необязательны, не добавлять manifest dependency без согласования.

| Компонент / исследованная версия | Контракт и ограничение | Обязательная проверка в игре |
|---|---|---|
| Foundry V14 (14.368 target) | Core documents, permissions, User.query candidate, GameTime.advance, Users.activeGM; native socket fallback не гарантирует приватность | GM + owner + observer, смена active GM, повторное подключение, скрытые данные, диагностика D-01–19, старые настройки, scene/DOM lifecycle |
| DnD5e release-5.3.3 | Native Activity.use, consume/deltas/refund, damage origin flags, attack modes, effect duration; отдельная ветвь совместимости | Нативные атаки, grip, unarmed, slots/charges/consumption, отмена, эффекты/концентрация, области, death saves, combat transition |
| DnD5e release-6.0.5 | Native message system.origin, same activity contracts with version-specific message model; no blanket claim of compatibility | Те же сценарии отдельно на 6.0.5, chat cards/roll origins, repeated use, actor/group handling, initiative grouping |
| Midi-QOL v14.0.17 / v14.7.4 | Workflow/Activity source reviewed, exact workflow and roll hooks; old UUID matching risk; unverified native-consume gate remains disabled, selective undo not established | Повторный/параллельный use, preAbort, consume/refund, reaction/bonus/condition, AoE targeting and damage cleanup, concentration, GM handoff. Не активировать 4D gate по одной модели |
| DAE (точная установленная версия неизвестна) | Native duration/expiry contracts and suppressionChanged hook; elapsed duration ≠ completed expiry; no replacement expiry engine | Event-only expiry, suppression, enchantment, stacking, turn/round and real-time durations, concentration, combat end does not remove all effects |
| Advanced Magic — Spell Points v3.3.17 (dnd5e-spellpoints) | Separate provider consumption side-effect hook; native slots remain available; provider rollback not established | SP/slots, mixed and empty pools, actor permission, failed/canceled consume, Midi combined; keep exception gate disabled for unresolved provider |
| Stealthy (installed version unknown) | Local readable active/passive state; token visibility and masked values; no verified remote disclosure transport | GM/owner/observer, hidden rolls, visible tokens with insufficient actor access, reconnect/scene change; 9A.2b stays blocked until evidence |
| Custom D&D5e (custom-dnd5e; version unknown) | Actor counters/selected status settings, inspiration adapter; preserve provider rules, no fabricated counter fallback | Manual edit rights vs spend, repeated inspiration, advantage/disadvantage, owner and GM, provider absent, combined Midi |
| Dice So Nice (installed version unknown) | Documented animateRoll broadcast; actual audience and duplicate update unverified | Public/self/blind/GM rolls, death saves, reroll visibility and no duplicated animation |
| SocketLib (installed version unknown) | Optional remote-owner roll path, native module socket fallback; no privacy guarantee | Both transports, exact owner/GM authority, stale responses, malicious/wrong recipient, disconnect |
| Simple Calendar / compat bridge (installed versions unknown) | Read-only clockStatus, unknown/paused blocks Dio; no automatic provider setting mutation | 1:1 clock outside combat, pause/combat, one active GM, no double advance, provider absent/active/paused/unknown |
| Seasons & Stars / Simple Timekeeping / other clocks | No verified standalone adapter; use single automatic clock | Installed version and authority check before enabling combined real-time clock |
| Retroactive Advantage/Disadvantage (installed version unknown) | Exact current source unavailable in earlier audit, preserve existing module; replacement not production-ready | Existing behavior alongside Dio; disable/replace only after 5B/5C live acceptance and agreement |

## Порядок

1. Снять manifest/versions из фактической сборки пользователя; проверить чистые варианты Core + DnD5e без optional modules на обеих системных версиях.
2. Проверить приоритетные Midi-QOL/DAE отдельно и вместе, затем Spell Points, Custom D&D5e, Stealthy, DSN, clocks и SocketLib в применимых сочетаниях. Не считать каждый произвольный набор сторонних модулей проверенным.
3. Использовать связанные сценарии [TESTING](../TESTING.md), [ACTIVITY-EXECUTION-LIVE](ACTIVITY-EXECUTION-LIVE.md), [ROLL-REVISION-LIVE](ROLL-REVISION-LIVE.md), [TIME-EFFECTS](TIME-EFFECTS.md), [DIAGNOSTICS-TEST-MATRIX](DIAGNOSTICS-TEST-MATRIX.md). Записывать точный commit/ZIP, версии, роли, steps, expected/observed, report ID. Не публиковать реальные игровые данные.
4. Production gates 4D/5C/9A.2b и прочие live-ограничения сохраняются. Реальные тесты NOT RUN; при отсутствии лицензированного стенда передать промежуточный проверенный ZIP пользователю, не заявлять готовность.

Источники контракта: [COMPATIBILITY](../COMPATIBILITY.md), [ACTIVITY-CONSUMPTION](ACTIVITY-CONSUMPTION.md), [ROLL-REVISION](ROLL-REVISION.md), [TIME-EFFECTS](TIME-EFFECTS.md); версия стороннего модуля указана только при ранее проверенном точном теге. Это сводный реестр, не новый upstream-аудит.
