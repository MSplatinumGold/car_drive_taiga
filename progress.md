# Журнал прогресса: «Тайга Драйв» (Beta)

## Текущий статус
Выполнены и проверены шаги 1–3 из `plan.md` (Фаза 0 закрыта, шаг 3 Фазы 1 закрыт). Следующий шаг — шаг 4 (встроенная админ-дебаг-панель).

## Фактически сделано
- **2026-12-23 (шаг 3 — дочистка мёртвых legacy-полей)**:
  - `src/game/types.ts`: удалены `DamageState`, `DentRecord`, `DeliveryOrder`, `ActiveOrderState`, `DroppedCargoSnapshot` и мёртвые поля (`damage`, `fuel`, `jerrycans`, `dents`, `money`, `completedDeliveries`, `stalled`, `engineTempC`, `fuelL`, `fuelCapacityL`, `activeOrder`, `orderElapsedSec`, `nearbyDroppedCargo`).
  - `src/game/constants.ts`: удалены импорт `DeliveryOrder`, `DELIVERY_ORDERS`, `REPAIR_PRICES`, `FUEL_PRICE_PER_LITER`, `JERRYCAN_PRICE`, `TOW_COST` и мёртвые поля в `createDefaultSave`. `CARGO_TEMPLATES` сохранён для прицепа (`Y`).
  - `src/game/storage.ts`: удалена обработка `damage`, `fuel`, `jerrycans`, `dents`, `money`, `completedDeliveries` (старые сохранения в `localStorage` остаются совместимыми — лишние ключи игнорируются).
  - `src/game/carBuilder.ts`: удалены `deformableMeshes`, `applyDent`, `resetDents`, `engineSmokeLocal`, `DentRecord`; `addDeformableBox` заменён на `addBodyBox` (простой `BoxGeometry(w, h, d)` без избыточных сегментов и копий вершин в RAM).
  - `src/game/snowSystem.ts`: удалена мёртвая ветка дыма от повреждённого двигателя (`smokeTimer`, `engineSmokeWorld`, `engineDamage`).
  - `src/game/physics.ts`: удалены `stalled`, `stallTimer`, `engineTempC`, `getFuelCapacity()`.
  - `src/game/engine.ts`: убраны удалённые поля из `HudSnapshot` и аргументы дыма двигателя при вызове `snow.update()`.
- **2026-12-23 (планирование и согласование архитектуры)**:
  - В `spec.md` зафиксированы решения: 5 машин скрываются флагом беты с доступом через дебаг-панель; встроенная админ-дебаг-панель реализуется в Фазе 1; миникарта отложена до готовности новой локации.
  - В `plan.md` сформирован полный поэтапный план (Фазы 0–6, шаги 1–15).
  - Проверены ссылки в коде: `CARGO_TEMPLATES` используется в `carBuilder.ts` и `physics.ts` (прицеп `Y`), `renderer.info` и `currentFps` доступны в `engine.ts`, `WORLD_SIZE = 2400` зашит в единый heightfield `worldData.ts`.
- **2026-12-23 (сессия очистки веса и фиксации памяти)**:
  - Удалена `public/assets/aistudio/` (13 неиспользуемых PNG-скриншотов, 15 МБ) и пустая `public/assets/`.
  - В `package.json` удалены неиспользуемые зависимости: `@google/genai`, `dotenv`, `express`, `tsx`, `@types/express`; зависимости переустановлены (`install_applet_dependencies`).
  - Созданы `spec.md`, `plan.md`, `progress.md`.
- **Ранее (уже в коде на диске)**:
  - Вычищены поломки/топливо/заглохание/старые заказы из `physics.ts`, `engine.ts`, `BaseModal.tsx`, `HudOverlay.tsx`.
  - Повышены разгон и максимальная скорость, исправлено переключение АКПП в заносе и `rollingResist`.
  - Иней, печка (`U`) и дворники (`J`) ограничены пресетами `high`/`ultra`.
  - Внедорожные переключатели перенесены из нижней панели HUD в `SettingsModal.tsx`.
  - Исправлено дёрганье/двоение машины (интерполяция физики + слежение камеры), добавлен зум камеры, синхронизированы коллизии скрытых на низких настройках деревьев/камней.

## Что проверено / не проверено
- **Проверено**:
  - `compile_applet`: успешно (`Build succeeded`) после шага 3.
  - `lint_applet` (`tsc --noEmit`): успешно, ошибок нет.
  - `grep` подтвердил отсутствие ссылок на `public/assets/aistudio`, `@google/genai`, `express`, `dotenv` в `src/`, `index.html`, `vite.config.ts`.
  - `install_applet_dependencies`: успешно.
  - Фактические размеры после Фазы 0: `src/` — 458 КБ, `public/` — 0 Б, `bun.lock` — 38 КБ, конфиги и `spec.md`/`plan.md`/`progress.md` — ~20 КБ; `dist/` (неминифицированный вывод `compile_applet`) — 2.4 МБ; `node_modules/` — 192 МБ.
- **Не проверено**:
  - Ручной прогон в браузере (загрузка старого `localStorage`, визуальная целостность кузова после замены `addDeformableBox` на `addBodyBox` — геометрия габаритно та же, изменилась только лишняя сегментация).
  - Минифицированный `vite build` на Render.
  - Размер истории `.git/` на GitHub (в текущем контейнере папки `.git/` нет).

## Найденные риски и долг
- **Мультитач на телефоне**: в `src/components/HudOverlay.tsx` отсутствуют `setPointerCapture`, учёт `pointerId`, класс `touch-none` и раздельное отслеживание `◀`/`▶` — причина залипаний и пропусков нажатий (шаг 6).
- **Остаток в `types.ts`/`constants.ts`**: поле `VehicleSpec.fuelCapacityL` и параметр `fuelFrac: 1` в `carBuilder.ts` (для стрелки на 3D-приборке) оставлены намеренно, чтобы не ломать приборную панель в салоне.
- **История Git**: если репозиторий на GitHub весит ~33 МБ из-за прошлых PNG-коммитов, потребуется отдельная чистка истории git (только по явному согласованию).

## Следующее конкретное действие
Подтвердить способ открытия и релизный режим админ-дебаг-панели (по умолчанию предлагается `F3` на ПК + кнопка «Диагностика» в `SettingsModal`, активна в бете на Render) и перейти к шагу 4 (`plan.md`).
