import type { TutorialStageId } from './types';

export interface TutorialStepSpec {
  id: TutorialStageId;
  stepNumber: number;
  totalSteps: number;
  speaker: string;
  title: string;
  body: string;
  tip?: string;
  ctaLabel: string;
  ctaAction: 'next' | 'claim_bike' | 'open_jobs' | 'open_base' | 'complete' | 'none';
}

export const TUTORIAL_FIRST_JOB_BONUS_RUB = 300;

export const TUTORIAL_STEPS: Record<
  Exclude<TutorialStageId, 'completed'>,
  TutorialStepSpec
> = {
  welcome: {
    id: 'welcome',
    stepNumber: 1,
    totalSteps: 7,
    speaker: 'Дядя Саша · Диспетчер',
    title: 'Добро пожаловать в дорогу',
    body: 'В кармане у тебя 500 ₽ — стартовый капитал. Впереди трасса через всю страну: Москва, сибирский Камень-на-Оби и портовый Владивосток на сопках. Помогу освоиться шаг за шагом.',
    tip: 'WASD — движение, Space — ручник, F1 — полная справка по клавишам и миру.',
    ctaLabel: 'Поехали, дальше',
    ctaAction: 'next',
  },
  receive_bike: {
    id: 'receive_bike',
    stepNumber: 2,
    totalSteps: 7,
    speaker: 'Дядя Саша · Гараж',
    title: 'Подарочный велосипед «Урал»',
    body: 'Забирай велосипед бесплатно — без аренды и расходов на бензин. На заднем багажнике помещаются 2 коробки до 30 кг: отличный вариант, чтобы заработать первые деньги в городе.',
    tip: 'Переключиться обратно на машину всегда можно в гараже (B).',
    ctaLabel: 'Забрать велосипед',
    ctaAction: 'claim_bike',
  },
  take_first_job: {
    id: 'take_first_job',
    stepNumber: 3,
    totalSteps: 7,
    speaker: 'Дядя Саша · Заказы',
    title: 'Возьми первый заказ',
    body: 'Открой биржу заказов клавишей Z и выбери короткий рейс с коробками рядом. Обращай внимание на вес и объём груза — так сразу видно, подойдёт ли твой транспорт.',
    tip: 'На вкладке «Спецмиссии» есть хрупкий экспресс, такси и задания с прицепом.',
    ctaLabel: 'Открыть заказы (Z)',
    ctaAction: 'open_jobs',
  },
  deliver_first_job: {
    id: 'deliver_first_job',
    stepNumber: 4,
    totalSteps: 7,
    speaker: 'Дядя Саша · В пути',
    title: 'Доставь груз до маяка',
    body: 'Держи курс по верхнему компас-радару и светящемуся 3D-маяку. Не бей машину на кочках, чтобы сохранить бонус за целостность. За первый рейс сверху доплачу +300 ₽.',
    tip: 'Если коробка выпала — подъедь ближе и подбери её клавишей P. Перевернулся — R.',
    ctaLabel: '',
    ctaAction: 'none',
  },
  refuel_and_care: {
    id: 'refuel_and_care',
    stepNumber: 5,
    totalSteps: 7,
    speaker: 'Дядя Саша · СТО и АЗС',
    title: 'Заправка, износ и выручка',
    body: 'Отличная работа! Теперь помни про уход за техникой: топливо заканчивается — заправляйся на АЗС (K), а мотор, подвеску, шины и тормоза чини в гараже (B) в разделе «АЗС и СТО».',
    tip: 'Если встал в поле без бензина или со сломанным мотором — в гараже есть эвакуатор.',
    ctaLabel: 'Открыть гараж (B)',
    ctaAction: 'open_base',
  },
  markets_and_style: {
    id: 'markets_and_style',
    stepNumber: 6,
    totalSteps: 7,
    speaker: 'Дядя Саша · Развитие',
    title: 'Прокачка, рынки и стиль',
    body: 'Каждая машина копит свой опыт (XP) и открывает бонусы мастерства. В гараже работают б/у авторынок со скидками, рынок редких деталей и магазин одежды для твоего водителя.',
    tip: 'Крупный автопарк — от легковых и фургонов до тягачей 8×8 с полуприцепом — ждёт в гараже.',
    ctaLabel: 'Дальше',
    ctaAction: 'next',
  },
  build_empire: {
    id: 'build_empire',
    stepNumber: 7,
    totalSteps: 7,
    speaker: 'Дядя Саша · В большой рейс',
    title: 'Недвижимость, компания и Восток',
    body: 'Когда накопишь капитал, покупай гаражи и дома (скидка на ремонт и быстрый переезд), открывай бизнесы и нанимай сотрудников. На карте (G) — Москва, Камень-на-Оби и Владивосток!',
    tip: 'Свободный заезд открыт: можно играть в одиночку или с друзьями в мультиплеере до 10 игроков.',
    ctaLabel: 'Готово, в путь!',
    ctaAction: 'complete',
  },
};

export function getTutorialStepSpec(
  stage: TutorialStageId
): TutorialStepSpec | null {
  if (stage === 'completed') return null;
  return TUTORIAL_STEPS[stage];
}

export function getNextTutorialStage(
  current: TutorialStageId,
  event: 'next' | 'claim_bike' | 'job_accepted' | 'job_delivered' | 'skip' | 'complete'
): TutorialStageId {
  if (event === 'skip' || event === 'complete') return 'completed';
  if (event === 'job_delivered') {
    if (
      current === 'welcome' ||
      current === 'receive_bike' ||
      current === 'take_first_job' ||
      current === 'deliver_first_job'
    ) {
      return 'refuel_and_care';
    }
    return current;
  }
  if (
    event === 'job_accepted' &&
    (current === 'welcome' || current === 'receive_bike' || current === 'take_first_job')
  ) {
    return 'deliver_first_job';
  }
  switch (current) {
    case 'welcome':
      return event === 'next' ? 'receive_bike' : current;
    case 'receive_bike':
      return event === 'claim_bike' || event === 'next' ? 'take_first_job' : current;
    case 'take_first_job':
      return event === 'next' ? 'deliver_first_job' : current;
    case 'deliver_first_job':
      return current;
    case 'refuel_and_care':
      return event === 'next' ? 'markets_and_style' : current;
    case 'markets_and_style':
      return event === 'next' ? 'build_empire' : current;
    case 'build_empire':
      return event === 'next' ? 'completed' : current;
    case 'completed':
      return 'completed';
  }
}
