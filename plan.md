# План работ: «Тайга Драйв» (Beta)

## Фаза 0 — Гигиена и база проекта
- [x] 1. Создать файлы памяти `spec.md`, `plan.md`, `progress.md`.
- [x] 2. Очистка веса: удалить `public/assets/aistudio/` (15 МБ) и лишние зависимости в `package.json` (`@google/genai`, `dotenv`, `express`, `@types/express`, `tsx`), проверить размер проекта и сборку (`compile_applet`, `lint_applet`).

## Фаза 1 — Фундамент беты, диагностика и управление (до переделки физики и мира)
- [x] 3. Дочистка реально мёртвых legacy-полей (`damage`/`fuel`/`jerrycans`/`dents`/`money`/`completedDeliveries`/`DELIVERY_ORDERS`/`REPAIR_PRICES`/`applyDent` в `src/game/types.ts`, `src/game/storage.ts`, `src/game/constants.ts`, `src/game/carBuilder.ts`, `src/game/snowSystem.ts`, `src/game/physics.ts`, `src/game/engine.ts`). *(`CARGO_TEMPLATES` сохранён для прицепа `Y`.)*
- [ ] 4. Встроенная админ-дебаг-панель (`src/components/DebugPanel.tsx`, `src/game/engine.ts`, `src/game/types.ts`): сбор метрик только при открытой панели (FPS/frametime/Long Tasks, JS Heap при наличии, `renderer.info`, коллизии/объекты, состояние авто, лог ошибок) + инструменты беты (переключение между всеми 6 машинами, телепорт/сброс). *(Согласовать клавишу открытия и режим в релизе.)*
- [ ] 5. Флаг беты `BETA_ONLY_ZHIGULI` (`src/game/constants.ts`, `src/components/BaseModal.tsx`, `src/game/storage.ts`): в UI гаража и по умолчанию на старте — только Жигули 2105; остальные 5 машин остаются рабочими и переключаются через дебаг-панель.
- [ ] 6. Починка мультитача на телефоне (`src/components/HudOverlay.tsx`, `src/game/engine.ts`): `pointerId`, `setPointerCapture`/`releasePointerCapture`, `touch-none`, раздельный учёт `leftHeld`/`rightHeld`, защита от конфликта с pinch-zoom.
- [ ] 7. Кнопка «На весь экран» (`src/components/TitleScreen.tsx`, `src/components/SettingsModal.tsx`): Fullscreen API + fallback-подсказка для iOS Safari.

## Фаза 2 — Физика и поведение (фокус на Жигули 2105)
- [ ] 8. Слой режимов езды (`src/game/constants.ts`, `src/game/physics.ts`, `src/components/SettingsModal.tsx`): «Аркада», «Реализм», «Ультра-реализм», шуточные режимы через единый набор коэффициентов физики.
- [ ] 9. Калибровка Жигули 2105 (разгон, торможение, развесовка, подвеска, поведение на асфальте/снегу/льду, камера и эффекты скорости) с проверкой телеметрии в дебаг-панели.

## Фаза 3 — Архитектура огромного мира и новая локация
- [ ] 10. Проектирование стриминга чанков (`spec.md` ADR + схема данных): переход от единого `2400×2400` heightfield к чанкам, единый слой данных дорог/биомов/POI для физики, рендера, карты и миссий.
- [ ] 11. Реализация прототипа новой базовой локации (рельеф, дороги, ориентиры, LOD/дальность/синхронные коллизии) + замер нагрузки в дебаг-панели.

## Фаза 4 — Навигация поверх новой локации
- [ ] 12. Детализированная миникарта и полноэкранная карта (`src/components/HudOverlay.tsx`, слой данных из шага 10–11): дороги, ориентиры/POI, зум, легенда. *(Строго после шага 11.)*

## Фаза 5 — Сюжет, миссии и возврат автопарка
- [ ] 13. Каркас миссий/чекпоинтов/событий поверх новой локации и данных POI.
- [ ] 14. Калибровка остальных 5 машин под финальную физику и снятие ограничения `BETA_ONLY_ZHIGULI` в гараже.

## Фаза 6 — Мультиплеер (отдельный сервер)
- [ ] 15. Проектирование и прототип realtime-сервера (WebSockets вне Render Static Site), синхронизация состояния машин, базовая защита от рассинхронов.

