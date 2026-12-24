# План работ: «Тайга Драйв» (Beta)

## Фаза 0 — Гигиена и база проекта
- [x] 1. Создать файлы памяти `spec.md`, `plan.md`, `progress.md`.
- [x] 2. Очистка веса: удалить `public/assets/aistudio/` (15 МБ) и лишние зависимости в `package.json` (`@google/genai`, `dotenv`, `express`, `@types/express`, `tsx`), проверить размер проекта и сборку (`compile_applet`, `lint_applet`).

## Фаза 1 — Фундамент беты, диагностика и управление (до переделки физики и мира)
- [x] 3. Дочистка реально мёртвых legacy-полей (`damage`/`fuel`/`jerrycans`/`dents`/`money`/`completedDeliveries`/`DELIVERY_ORDERS`/`REPAIR_PRICES`/`applyDent` в `src/game/types.ts`, `src/game/storage.ts`, `src/game/constants.ts`, `src/game/carBuilder.ts`, `src/game/snowSystem.ts`, `src/game/physics.ts`, `src/game/engine.ts`). *(`CARGO_TEMPLATES` сохранён для прицепа `Y`.)*
- [x] 4. Встроенная админ-дебаг-панель (`src/components/DebugPanel.tsx`, `src/game/engine.ts`, `src/game/types.ts`, `src/components/SettingsModal.tsx`, `src/App.tsx`): `F3` + кнопка «Диагностика (F3)», сбор метрик только при открытой панели (FPS/frametime/Long Tasks, JS Heap при наличии, `renderer.info`, коллизии/объекты, состояние авто/колёс, лог ошибок) + инструменты беты (все 6 машин, телепорт по координатам, сброс на базу).
- [x] 5. Флаг беты `BETA_ONLY_ZHIGULI` (`src/game/constants.ts`, `src/components/BaseModal.tsx`, `src/components/TitleScreen.tsx`, `src/game/storage.ts`): в UI гаража и по умолчанию на старте — Жигули 2105; остальные 5 машин остаются рабочими и переключаются через дебаг-панель.
- [x] 6. Починка мультитача на телефоне (`src/components/HudOverlay.tsx`, `src/game/engine.ts`): `pointerId`, `setPointerCapture`/`releasePointerCapture`, `onLostPointerCapture`, `touch-none`, раздельный учёт `left`/`right`, сброс на `blur`/unmount, изоляция `dragPointerId` камеры от кнопок.
- [x] 7. Кнопка «На весь экран» (`src/game/fullscreen.ts`, `src/components/TitleScreen.tsx`, `src/components/SettingsModal.tsx`): Fullscreen API с webkit-префиксами + fallback-подсказка для iOS Safari.

## Фаза 2 — Физика и поведение (фокус на Жигули 2105)
- [ ] 8. *(Отложено по запросу пользователя)* Слой режимов езды (`src/game/constants.ts`, `src/game/physics.ts`, `src/components/SettingsModal.tsx`): «Аркада», «Реализм», «Ультра-реализм», шуточные режимы через единый набор коэффициентов физики.
- [x] 9. Калибровка Жигули 2105 под реальные ТТХ ВАЗ-2105 1.3 л и переработка физики (`src/game/constants.ts`, `src/game/physics.ts`, `src/game/engine.ts`): инерция колёс, кривая пробуксовки Pacejka, честный RPM, подвеска, рулевая рейка, реальный перенос веса и перевороты с возвратом на колёса (`R`).

## Фаза 3 — Архитектура огромного мира и новая локация (ETS2-коридор)
- [x] 10. Проектирование стриминга чанков (`spec.md` ADR + `src/game/worldSchema.ts`): схема чанков `256×256 м`, `floating origin`, бюджеты под настройки графики, граф дорог с `lanes[]`, региональные биомы, манифест `RUSSIA_CORRIDOR_MANIFEST` (`Москва` — `Камень-на-Оби` — `Владивосток` + отели/АЗС/кафе/гаражи/мосты), сохранение `polygon_taiga`.
- [x] 11a. Ядро чанк-стримера и `floating origin` (`src/game/chunkStreamer.ts`, `src/game/corridorWorld.ts`): детерминированный рельеф, загрузка/выгрузка чанков с `dispose()`, единые семплеры высоты/поверхности/коллизий для физики и переключатель карты `polygon_taiga` / `russia_corridor`.
- [x] 11b. Трасса, развязки, мосты и придорожная инфраструктура (асфальт с разметкой, обочины, отбойники, ЛЭП, фонари, километровые столбы, поля/лес по биомам, парковки, отели/мотели, АЗС, кафе).
- [x] 11c. Процедурные города: **Москва** (крупнейший: кольцевая, проспекты, панельные многоэтажки, башни, промзона/гараж), **Камень-на-Оби** (частный сектор, малоэтажные дома, мост через Обь), **Владивосток** (сопки, порт с кранами/контейнерами, вантовый мост).
- [x] 11d. Телепорт по городам в `F3` / меню + профилирование draw calls, FPS и памяти при стриминге (ПК и телефон).

## Фаза 4 — Навигация поверх новой локации
- [ ] 12. Детализированная миникарта и полноэкранная карта (`src/components/HudOverlay.tsx`, слой данных из шага 10–11): дороги, ориентиры/POI, зум, легенда. *(Строго после шага 11.)*

## Фаза 5 — Сюжет, миссии и возврат автопарка
- [ ] 13. Каркас миссий/чекпоинтов/событий поверх новой локации и данных POI.
- [ ] 14. Калибровка остальных 5 машин под финальную физику и снятие ограничения `BETA_ONLY_ZHIGULI` в гараже.

## Фаза 6 — Мультиплеер (Express + WebSocket, порт 3000)
- [x] 15. Realtime-сервер (`server.ts`, `ws`, лимит 10 игроков, комнаты, `/api/mp/info` с LAN-адресами), общий протокол и двухсферные столкновения (`src/shared/multiplayerProtocol.ts`), клиент с интерполяцией и RTT (`src/game/multiplayerClient.ts`), рендер удалённых машин с тюнингом/прицепом/никами (`src/game/remoteCars.ts`), UI (`src/components/MultiplayerModal.tsx`, `TitleScreen`, `HudOverlay`, метрики сети в `F3`). *(Выполнен вне исходного порядка по прямому запросу пользователя; деплой на Render требует типа Web Service.)*

