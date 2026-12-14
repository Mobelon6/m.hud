# Dio Combat HUD

Модуль Foundry VTT, ID `dio-combat-hud`. Исходник 0.2.519 импортирован точно, 0.2.520 исправляет избыточные обходы мира при подключении. Диагностическая тестовая версия **0.2.522**: D1/D2, независимый протокол D3a, синтетические пробы D3b и локальное GM окно/ZIP D4a. [CI №3](https://github.com/Mobelon6/m.hud/actions/runs/49104611938) — 62/62 suites PASS, [установочный архив внутри артефакта](https://github.com/Mobelon6/m.hud/actions/runs/49104611938/artifacts/16672660263). Первый живой локальный ZIP получен и проверен; полная живая проверка не завершена; рабочая передача и постоянное хранение отчётов отключены. Следующий шаг — [живые пробы](docs/audit/DIAGNOSTICS-PROBES.md), затем D3/D4b. Не публичный релиз. Совместимость манифеста: Foundry 14 (verified 14.368), DnD5e 5.3.3–6.0.5.


## Разработка
Начинать с [AGENTS.md](AGENTS.md), [плана](docs/PLAN.md), [журнала](docs/PROGRESS.md) и [требований](docs/REQUIREMENTS.md). [Исходный аудит](docs/audit/BASELINE.md) описывает реальный код и известные риски; [реестр настроек](docs/audit/SETTINGS-0.2.519.json) фиксирует baseline. Старые документы в gpt/ — история, не действующие требования.

## Проверки и сборка
Python 3.10+ и Node.js 22, без установки npm-зависимостей.
```sh
python tools/project.py check
python tools/project.py package
```
Установочный архив (только runtime-файлы) в dist/. Для неизменённой 0.2.519: `python tools/project.py verify-baseline`. Подробности в [TESTING.md](docs/TESTING.md). CI Project checks — по запросу и при изменении манифеста/инфраструктуры, не на каждую правку.

Оригинальная документация модуля: [gpt/BASELINE-README.md](gpt/BASELINE-README.md). Диагностические отчёты и оригинальные скриншоты игровых миров не публиковать.


0.2.522 — исправление ошибки экспорта в настольном Foundry; native save picker и текстовый резерв. [CI №3](https://github.com/Mobelon6/m.hud/actions/runs/49104611938) 62/62 PASS; [актуальный тестовый ZIP внутри артефакта](https://github.com/Mobelon6/m.hud/actions/runs/49104611938/artifacts/16672660263). Локальный экспорт подтверждён полученным ZIP; конкретная ветка сохранения и дополнительные сценарии ещё не проверены.

0.2.523 — актуальная тестовая сборка: ручное окно диагностики и прямой доступ к проверкам среды. [CI №4](https://github.com/Mobelon6/m.hud/actions/runs/49139879126) PASS 62/62, [установочный ZIP внутри артефакта](https://github.com/Mobelon6/m.hud/actions/runs/49139879126/artifacts/16686833418). Живая проверка предстоит.

0.2.524 — актуальная тестовая сборка: штатная доставка мастеру, серверная папка User Data, общий ZIP. [CI №5](https://github.com/Mobelon6/m.hud/actions/runs/49177198345) PASS 63/63, [установочный ZIP внутри артефакта](https://github.com/Mobelon6/m.hud/actions/runs/49177198345/artifacts/16702212279). Итоговая живая проверка предстоит.

0.2.525: один общий JSON на сеанс GM, по умолчанию modules/dio-combat-hud/reports либо точная выбранная папка, без временных подпапок. Сохраняются пять разделов и общий ZIP текущего сеанса. [CI №6](https://github.com/Mobelon6/m.hud/actions/runs/49288123857) PASS 63/63, [установочный ZIP внутри артефакта](https://github.com/Mobelon6/m.hud/actions/runs/49288123857/artifacts/16751294911). Живая проверка предстоит. Обновление модуля может удалить находящиеся внутри него отчёты.
