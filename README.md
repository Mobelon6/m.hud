# Dio Combat HUD

Модуль Foundry VTT, ID `dio-combat-hud`. Точная исходная версия 0.2.519 импортирована из предоставленного архива; игровая логика ещё не изменялась. Совместимость, указанная в манифесте: Foundry 14 (verified 14.368), DnD5e 5.3.3–6.0.5. Это не результат живого тестирования.

## Разработка
Начинать с [AGENTS.md](AGENTS.md), [плана](docs/PLAN.md), [журнала](docs/PROGRESS.md) и [требований](docs/REQUIREMENTS.md). [Исходный аудит](docs/audit/BASELINE.md) описывает реальный код и известные риски; [реестр настроек](docs/audit/SETTINGS-0.2.519.json) фиксирует baseline. Старые документы в gpt/ — история, не действующие требования.

## Проверки и сборка
Python 3.10+ и Node.js 22, без установки npm-зависимостей.
```sh
python tools/project.py check
python tools/project.py package
```
Установочный архив (только runtime-файлы) в dist/. Для неизменённой 0.2.519: `python tools/project.py verify-baseline`. Подробности в [TESTING.md](docs/TESTING.md). CI Project checks — по запросу и при изменении инфраструктуры, не на каждую правку.

Оригинальная документация модуля: [gpt/BASELINE-README.md](gpt/BASELINE-README.md). Диагностические отчёты и оригинальные скриншоты игровых миров не публиковать.
