import type { TutorialStageId } from './types';

export interface TutorialStepSpec {
  id: TutorialStageId;
  stepNumber: number;
  totalSteps: number;
  speaker: string;
  title: string;
  body: string;
  ctaLabel: string;
  ctaAction: 'next' | 'claim_bike' | 'open_jobs' | 'none';
}

export const TUTORIAL_FIRST_JOB_BONUS_RUB = 300;

export const TUTORIAL_STEPS: Record<
  Exclude<TutorialStageId, 'completed'>,
  TutorialStepSpec
> = {
  welcome: {
    id: 'welcome',
    stepNumber: 1,
    totalSteps: 4,
    speaker: 'Дядя Саша · Диспетчер',
    title: 'Добро пожаловать на трассу',
    body: 'В кармане у тебя 500 ₽ — стартовый капитал. Работаем без аренды: сначала получишь первый транспорт, потом возьмёшь лёгкий заказ и заработаешь первые деньги.',
    ctaLabel: 'Понял, дальше',
    ctaAction: 'next',
  },
  receive_bike: {
    id: 'receive_bike',
    stepNumber: 2,
    totalSteps: 4,
    speaker: 'Дядя Саша · Гараж',
    title: 'Подарочный велосипед',
    body: 'Стартовый велосипед записан за тобой бесплатно (без аренды). В текущей бете выезжаем на Жигули 2105 — когда модель велосипеда добавится в гараж, он сразу станет доступен.',
    ctaLabel: 'Забрать подарок',
    ctaAction: 'claim_bike',
  },
  take_first_job: {
    id: 'take_first_job',
    stepNumber: 3,
    totalSteps: 4,
    speaker: 'Дядя Саша · Заказы',
    title: 'Возьми первый заказ',
    body: 'Открой биржу заказов клавишей Z (или кнопкой ниже) и выбери лёгкий рейс с коробками рядом. Если нужно подзаправиться — заезжай на АЗС (K).',
    ctaLabel: 'Открыть заказы (Z)',
    ctaAction: 'open_jobs',
  },
  deliver_first_job: {
    id: 'deliver_first_job',
    stepNumber: 4,
    totalSteps: 4,
    speaker: 'Дядя Саша · В пути',
    title: 'Доставь груз до маяка',
    body: 'Держи курс по верхнему компас-радару и светящемуся 3D-маяку. Коробки лежат в салоне/на крыше — не гоняй на кочках, чтобы сохранить бонус. За первый рейс сверху доплачу 300 ₽.',
    ctaLabel: '',
    ctaAction: 'none',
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
  event: 'next' | 'claim_bike' | 'job_accepted' | 'job_delivered' | 'skip'
): TutorialStageId {
  if (event === 'skip') return 'completed';
  if (event === 'job_delivered' && current !== 'completed') return 'completed';
  if (event === 'job_accepted' && (current === 'welcome' || current === 'receive_bike' || current === 'take_first_job')) {
    return 'deliver_first_job';
  }
  switch (current) {
    case 'welcome':
      return event === 'next' ? 'receive_bike' : current;
    case 'receive_bike':
      return event === 'claim_bike' || event === 'next' ? 'take_first_job' : current;
    case 'take_first_job':
      return current;
    case 'deliver_first_job':
      return current;
    case 'completed':
      return 'completed';
  }
}
