import { useState } from 'react';
import { BookOpen, Compass, Keyboard, RotateCcw, X } from 'lucide-react';

type HelpTab = 'start' | 'controls' | 'world';

interface HelpModalProps {
  onClose: () => void;
  onRestartTutorial?: () => void;
  isInGame?: boolean;
}

const KEY_ROWS: Array<{ keys: string; desc: string }> = [
  { keys: 'W / A / S / D или стрелки', desc: 'Газ, тормоз / задний ход и рулевое управление' },
  { keys: 'Space', desc: 'Ручной тормоз (дрифт и фиксация на склоне)' },
  { keys: 'Shift / Ctrl', desc: 'Переключение передач (при ручной КПП)' },
  { keys: 'C', desc: 'Смена камеры (сзади, из салона, свободная)' },
  { keys: 'Z', desc: 'Биржа заказов и спецмиссии' },
  { keys: 'B', desc: 'Гараж, СТО, авторынок, одежда, недвижимость и компания' },
  { keys: 'G', desc: 'Карта маршрута и быстрый переезд' },
  { keys: 'K', desc: 'Заправка на ближайшей АЗС' },
  { keys: 'Y', desc: 'Прицепить / отцепить прицеп или полуприцеп' },
  { keys: 'P', desc: 'Подобрать выпавший груз рядом с машиной' },
  { keys: 'R', desc: 'Поставить машину на колёса (переворот / застрял)' },
  { keys: 'L', desc: 'Фары (ближний / дальний)' },
  { keys: 'T', desc: 'Ретро-радио' },
  { keys: 'U / J', desc: 'Печка от инея и дворники (пресет «Высокая» и выше)' },
  { keys: 'F1', desc: 'Открыть / закрыть эту справку' },
  { keys: 'F2', desc: 'Журнал сюжета и разговор с ближайшим НПС' },
  { keys: 'F3', desc: 'Диагностическая панель (FPS, draw calls, сеть, сейв)' },
  { keys: 'Esc', desc: 'Закрыть открытое окно / пауза' },
];

export function HelpModal({ onClose, onRestartTutorial, isInGame }: HelpModalProps) {
  const [tab, setTab] = useState<HelpTab>('start');

  return (
    <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-3 sm:p-6">
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-400/25 bg-[#0b1220] text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-700/80 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-5 w-5 text-amber-400" />
            <div>
              <h2 className="text-base font-bold text-white">Справка по игре «Тайга Драйв»</h2>
              <p className="text-[11px] text-slate-400">
                Краткое руководство новичка, клавиши и маршрут Москва — Владивосток
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-600/60 text-slate-300 hover:border-amber-400/60 hover:text-white"
            title="Закрыть (Esc)"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-1.5 border-b border-slate-700/60 px-5 py-2.5">
          <button
            onClick={() => setTab('start')}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
              tab === 'start'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-800/70 text-slate-300 hover:bg-slate-700/70'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            Старт и советы
          </button>
          <button
            onClick={() => setTab('controls')}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
              tab === 'controls'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-800/70 text-slate-300 hover:bg-slate-700/70'
            }`}
          >
            <Keyboard className="h-3.5 w-3.5" />
            Управление
          </button>
          <button
            onClick={() => setTab('world')}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
              tab === 'world'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-800/70 text-slate-300 hover:bg-slate-700/70'
            }`}
          >
            <Compass className="h-3.5 w-3.5" />
            Города и мир
          </button>
        </div>

        {/* Content */}
        <div className="overflow-y-auto px-5 py-4 text-xs leading-relaxed text-slate-200">
          {tab === 'start' && (
            <div className="space-y-3">
              <div className="rounded-xl border border-amber-400/25 bg-amber-950/20 p-3">
                <div className="font-bold text-amber-300">Как быстро подняться на старте</div>
                <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-slate-200">
                  <li>
                    <span className="font-semibold text-white">Забери бесплатный велосипед «Урал»</span>{' '}
                    в подсказке «Дядя Саша» — он не тратит топливо и везёт 2 коробки на багажнике.
                  </li>
                  <li>
                    <span className="font-semibold text-white">Открой биржу заказов (Z)</span> и выполни
                    первый лёгкий рейс к 3D-маяку — сверху придёт бонус <span className="text-emerald-300">+300 ₽</span>.
                  </li>
                  <li>
                    <span className="font-semibold text-white">Следи за баком и износом:</span>{' '}
                    заправляйся на АЗС (<span className="text-amber-300">K</span>) и чини мотор,
                    подвеску, шины и тормоза в гараже (<span className="text-amber-300">B</span>).
                  </li>
                  <li>
                    <span className="font-semibold text-white">Копи XP и переходи к более крупной технике:</span>{' '}
                    от Жигули и Нивы к фургонам, грузовикам 6×6 и тягачам с 3-осным полуприцепом.
                  </li>
                  <li>
                    <span className="font-semibold text-white">Построй свою компанию:</span>{' '}
                    покупай дома и гаражи (скидка на ремонт до −15% и быстрый переезд), открывай
                    кафе/АЗС/СТО и нанимай сотрудников.
                  </li>
                </ol>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                <div className="rounded-lg border border-slate-700/80 bg-slate-900/60 p-3">
                  <div className="font-semibold text-sky-300">Если застрял или нет денег</div>
                  <p className="mt-1 text-[11px] text-slate-300">
                    Во время обучения эвакуатор в гараже бесплатный. Также всегда можно пересесть на
                    велосипед — он не ломается от пустого бака.
                  </p>
                </div>
                <div className="rounded-lg border border-slate-700/80 bg-slate-900/60 p-3">
                  <div className="font-semibold text-emerald-300">Сохранение и мультиплеер</div>
                  <p className="mt-1 text-[11px] text-slate-300">
                    Прогресс хранится локально в браузере (экспорт/импорт JSON доступен во вкладке{' '}
                    <span className="text-white">F3 → Сейв</span>). С друзьями можно кататься по
                    одной комнате (до 10 игроков).
                  </p>
                </div>
              </div>
            </div>
          )}

          {tab === 'controls' && (
            <div className="space-y-2">
              <div className="overflow-hidden rounded-xl border border-slate-700/80">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-800/80 text-[11px] text-slate-300">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Клавиша</th>
                      <th className="px-3 py-2 font-semibold">Действие</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80">
                    {KEY_ROWS.map((row) => (
                      <tr key={row.keys} className="hover:bg-slate-800/40">
                        <td className="px-3 py-1.5 font-mono text-[11px] whitespace-nowrap text-amber-300">
                          {row.keys}
                        </td>
                        <td className="px-3 py-1.5 text-slate-200">{row.desc}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-[11px] text-slate-400">
                На телефоне и планшете доступны сенсорные кнопки газа/тормоза/руля и свободный обзор
                камеры свайпом по экрану.
              </p>
            </div>
          )}

          {tab === 'world' && (
            <div className="space-y-2.5">
              <div className="rounded-lg border border-slate-700/80 bg-slate-900/60 p-3">
                <div className="font-bold text-white">Москва (0 км · Центральная Россия)</div>
                <p className="mt-1 text-[11px] text-slate-300">
                  Крупнейший город коридора: эллиптическая МКАД, ТТК, Садовое кольцо и 8 вылетных
                  проспектов, Москва-река с 8 мостами, Кремль и храм Василия Блаженного, «Москва-Сити»,
                  Останкинская башня, МГУ, сталинские высотки, Лужники и Поклонная гора.
                </p>
              </div>
              <div className="rounded-lg border border-slate-700/80 bg-slate-900/60 p-3">
                <div className="font-bold text-white">Камень-на-Оби (9 км · Сибирь)</div>
                <p className="mt-1 text-[11px] text-slate-300">
                  Компактный сибирский город, вытянутый вдоль широкой Оби: набережная и пристань
                  с баржей, зерновой элеватор, железная дорога с вокзалом и водонапорной башней,
                  Дом Культуры с обелиском Славы и частный сектор.
                </p>
              </div>
              <div className="rounded-lg border border-slate-700/80 bg-slate-900/60 p-3">
                <div className="font-bold text-white">Владивосток (20 км · Дальний Восток)</div>
                <p className="mt-1 text-[11px] text-slate-300">
                  Портовый город на сопках вокруг бухты Золотой Рог: серпантины, террасные кварталы,
                  телевышка и видовая площадка «Орлиное Гнездо», 3 портальных крана, сухогрузы, маяк
                  и высокий вантовый мост.
                </p>
              </div>
              <div className="rounded-lg border border-sky-400/20 bg-sky-950/30 p-3 text-[11px] text-sky-200">
                Отдельная карта <span className="font-semibold text-white">«Полигон (Тайга)»</span>{' '}
                доступна на стартовом экране — подходит для тестов проходимости, зимнего дрифта и
                езды по колее.
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-700/80 px-5 py-3">
          {onRestartTutorial ? (
            <button
              onClick={() => {
                onRestartTutorial();
                onClose();
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-amber-400/45 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/15"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {isInGame ? 'Показать обучение заново' : 'Сбросить обучение на старт'}
            </button>
          ) : (
            <span className="text-[11px] text-slate-500">Нажмите F1 в любой момент игры</span>
          )}
          <button
            onClick={onClose}
            className="cursor-pointer rounded-lg bg-amber-500 px-4 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400"
          >
            Понятно
          </button>
        </div>
      </div>
    </div>
  );
}
