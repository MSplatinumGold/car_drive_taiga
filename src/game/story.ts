import type { CharacterHatKind, CharacterAccessoryKind, EconomyState } from './types';
import type { WorldModeId } from './worldSchema';

export type StoryNpcId = 'sasha' | 'nina' | 'borya' | 'irina' | 'oleg';

export interface StoryNpcSpec {
  id: StoryNpcId;
  name: string;
  role: string;
  locationLabel: string;
  bio: string;
  accentHex: string;
  /** Мировые координаты на карте russia_corridor (проверены на сухой берег/обочину). */
  corridorX: number;
  corridorZ: number;
  corridorHeadingRad: number;
  /** Координаты на старой карте polygon_taiga. */
  polygonX: number;
  polygonZ: number;
  polygonHeadingRad: number;
  appearance: {
    jacketColor: string;
    pantsColor: string;
    bootsColor: string;
    hatKind: CharacterHatKind;
    accessoryKind: CharacterAccessoryKind;
  };
}

export type StoryObjectiveKind =
  | 'talk_npc'
  | 'jobs_and_talk'
  | 'property_or_jobs'
  | 'business_or_jobs';

export interface StoryChapterSpec {
  id: string;
  order: number;
  title: string;
  npcId: StoryNpcId;
  summary: string;
  dialogue: string[];
  objectiveKind: StoryObjectiveKind;
  targetJobs?: number;
  rewardRub: number;
}

export const STORY_NPCS: readonly StoryNpcSpec[] = [
  {
    id: 'sasha',
    name: 'Дядя Саша',
    role: 'Старший диспетчер',
    locationLabel: 'Москва · Гараж',
    bio: 'Старый водитель с 30-летним стажем. Знает каждый выезд на МКАД и всегда выручит советом.',
    accentHex: '#f59e0b',
    corridorX: 942,
    corridorZ: 136,
    corridorHeadingRad: Math.PI * 0.15,
    polygonX: 12,
    polygonZ: -10,
    polygonHeadingRad: Math.PI * 0.75,
    appearance: {
      jacketColor: '#2b4c7e',
      pantsColor: '#242a33',
      bootsColor: '#1b1d22',
      hatKind: 'ushanka',
      accessoryKind: 'scarf',
    },
  },
  {
    id: 'nina',
    name: 'Тётя Нина',
    role: 'Хозяйка кафе',
    locationLabel: 'Трасса М-7 · 3.1 км',
    bio: 'Держит придорожное кафе «У трассы». Кормит дальнобойщиков и передаёт почту на восток.',
    accentHex: '#fb7185',
    corridorX: 3160,
    corridorZ: -181,
    corridorHeadingRad: Math.PI,
    polygonX: 54,
    polygonZ: 36,
    polygonHeadingRad: -Math.PI * 0.5,
    appearance: {
      jacketColor: '#8f2d3f',
      pantsColor: '#2c2f36',
      bootsColor: '#241b16',
      hatKind: 'beanie',
      accessoryKind: 'scarf',
    },
  },
  {
    id: 'borya',
    name: 'Механик Боря',
    role: 'Автослесарь',
    locationLabel: 'Камень-на-Оби · База',
    bio: 'Собирает двигатели с закрытыми глазами. Следит за ремонтом на сибирском участке.',
    accentHex: '#4ade80',
    corridorX: 8820,
    corridorZ: -379,
    corridorHeadingRad: Math.PI * 0.2,
    polygonX: -34,
    polygonZ: 42,
    polygonHeadingRad: Math.PI * 0.35,
    appearance: {
      jacketColor: '#4a5d3f',
      pantsColor: '#262b24',
      bootsColor: '#1c1d1f',
      hatKind: 'cap',
      accessoryKind: 'backpack',
    },
  },
  {
    id: 'irina',
    name: 'Ирина',
    role: 'Логист на Оби',
    locationLabel: 'Камень-на-Оби · Гостиница «Обь»',
    bio: 'Координирует крупные партии и помогает водителям открывать собственные точки.',
    accentHex: '#38bdf8',
    corridorX: 9090,
    corridorZ: -389,
    corridorHeadingRad: -Math.PI * 0.4,
    polygonX: -58,
    polygonZ: -44,
    polygonHeadingRad: Math.PI * 0.15,
    appearance: {
      jacketColor: '#1f6f78',
      pantsColor: '#222831',
      bootsColor: '#24201f',
      hatKind: 'beanie',
      accessoryKind: 'sunglasses',
    },
  },
  {
    id: 'oleg',
    name: 'Капитан Олег',
    role: 'Старший порта',
    locationLabel: 'Владивосток · Гараж порта',
    bio: 'Встречает рейсы у Тихого океана. Даёт лучшие заказы на тяжёлую технику и контейнеры.',
    accentHex: '#a78bfa',
    corridorX: 19660,
    corridorZ: 374,
    corridorHeadingRad: Math.PI * 0.6,
    polygonX: 86,
    polygonZ: -56,
    polygonHeadingRad: -Math.PI * 0.75,
    appearance: {
      jacketColor: '#1e2f4f',
      pantsColor: '#192231',
      bootsColor: '#15181c',
      hatKind: 'cap',
      accessoryKind: 'sunglasses',
    },
  },
];

export const STORY_CHAPTERS: readonly StoryChapterSpec[] = [
  {
    id: 'ch1_first_wheels',
    order: 1,
    title: 'Старые ключи',
    npcId: 'sasha',
    summary: 'Поговори с Дядей Сашей у московского гаража и получи стартовые подъёмные.',
    dialogue: [
      '«Ну здравствуй, водитель! Решил через всю страну пройти — от Москвы до самой бухты Золотой Рог?»',
      '«Держи ключи от старой базы и первую премию. Забирай бесплатный велосипед «Урал», если нужно сэкономить на бензине, и выходи на линию».',
    ],
    objectiveKind: 'talk_npc',
    rewardRub: 1000,
  },
  {
    id: 'ch2_first_run',
    order: 2,
    title: 'Первый рейс по столице',
    npcId: 'sasha',
    summary: 'Выполни 1 любой заказ на бирже (Z) и доложи Дяде Саше.',
    dialogue: [
      '«Первая коробка доехала целой — уже дело! Город большой, но навигация по маяку не подведёт».',
      '«Вот тебе надбавка за добросовестный старт. Теперь выезжай на трассу М-7: там у Тёти Нины горячий чай и новая работа».',
    ],
    objectiveKind: 'jobs_and_talk',
    targetJobs: 1,
    rewardRub: 1500,
  },
  {
    id: 'ch3_highway_coffee',
    order: 3,
    title: 'Запах трассы',
    npcId: 'nina',
    summary: 'Загляни в придорожное кафе «У трассы» (3.1 км) и поговори с Тётей Ниной.',
    dialogue: [
      '«О, от Саши привет! Заходи погреться, на дороге к Сибири сейчас не жарко».',
      '«Передай от меня конверт механику Боре в Камне-на-Оби. За доставку письма — держи деньги на бензин и перекус!»',
    ],
    objectiveKind: 'talk_npc',
    rewardRub: 3000,
  },
  {
    id: 'ch4_reliable_rig',
    order: 4,
    title: 'Рабочая лошадка',
    npcId: 'borya',
    summary: 'Сдай суммарно 3 заказа и встреться с Механиком Борей в Камне-на-Оби.',
    dialogue: [
      '«Спасибо за весточку от Нины! Вижу, машина у тебя уже накатала километры — не забывай чинить подвеску и следить за шинами».',
      '«Накину денег на запчасти и масло. Набережную Оби посмотри — и зайди к Ирине у гостиницы».',
    ],
    objectiveKind: 'jobs_and_talk',
    targetJobs: 3,
    rewardRub: 5500,
  },
  {
    id: 'ch5_ob_riverfront',
    order: 5,
    title: 'Письмо на набережной',
    npcId: 'irina',
    summary: 'Выполни суммарно 5 заказов и встреться с Ириной у гостиницы «Обь».',
    dialogue: [
      '«Пять выполненных рейсов — клиентская база тебе уже доверяет. У нас у элеватора и пристани всегда есть грузы на восток».',
      '«Лови премию логиста! С такими темпами пора задуматься о собственной недвижимости».',
    ],
    objectiveKind: 'jobs_and_talk',
    targetJobs: 5,
    rewardRub: 7500,
  },
  {
    id: 'ch6_own_roof',
    order: 6,
    title: 'Своя крыша и база',
    npcId: 'borya',
    summary: 'Купи любой дом/гараж в разделе «Недвижимость» (или сдай 7 заказов).',
    dialogue: [
      '«Вот это по-взрослому! Свой гараж даёт скидку на ремонт и место под крупный транспорт — пригодится для фургонов и тягачей».',
      '«Подкину на обустройство. Скоро сможешь открыть свой бизнес и нанимать людей!»',
    ],
    objectiveKind: 'property_or_jobs',
    targetJobs: 7,
    rewardRub: 8500,
  },
  {
    id: 'ch7_first_business',
    order: 7,
    title: 'Дело в гору',
    npcId: 'irina',
    summary: 'Открой свой первый бизнес в разделе «Компания» (или сдай 10 заказов).',
    dialogue: [
      '«Теперь ты не просто водитель, а владелец дела. Нанимай курьеров, механиков и водителей — доход пойдёт даже пока ты в рейсе».',
      '«Держи грант на развитие сети. Остался последний рывок через сопки до Владивостока!»',
    ],
    objectiveKind: 'business_or_jobs',
    targetJobs: 10,
    rewardRub: 10000,
  },
  {
    id: 'ch8_pacific_gate',
    order: 8,
    title: 'Тихоокеанский финал',
    npcId: 'oleg',
    summary: 'Доберись до Владивостока и доложи Капитану Олегу у порта бухты Золотой Рог.',
    dialogue: [
      '«Двадцать километров трассы, три часовых пояса и вантовый мост позади — добро пожаловать к Тихому океану!»',
      '«Держи главную премию экспедиции. Дальше дорога свободна: развивай компанию, собирай автопарк и катайся с друзьями!»',
    ],
    objectiveKind: 'talk_npc',
    rewardRub: 12000,
  },
];

export const TOTAL_STORY_REWARD_RUB = STORY_CHAPTERS.reduce((sum, c) => sum + c.rewardRub, 0);

export function getNpcById(id: StoryNpcId): StoryNpcSpec {
  return STORY_NPCS.find((n) => n.id === id) ?? STORY_NPCS[0];
}

export function getChapterById(id: string): StoryChapterSpec | undefined {
  return STORY_CHAPTERS.find((c) => c.id === id);
}

export function getNpcWorldCoords(
  npc: StoryNpcSpec,
  worldMode: WorldModeId
): { x: number; z: number; headingRad: number } {
  if (worldMode === 'russia_corridor') {
    return { x: npc.corridorX, z: npc.corridorZ, headingRad: npc.corridorHeadingRad };
  }
  return { x: npc.polygonX, z: npc.polygonZ, headingRad: npc.polygonHeadingRad };
}

export type StoryChapterStatus = 'claimed' | 'ready' | 'active' | 'locked';

export interface StoryChapterProgress {
  chapter: StoryChapterSpec;
  status: StoryChapterStatus;
  progressText: string;
  progressPct: number;
  talkedToNpc: boolean;
}

export function getActiveStoryChapterIndex(claimedIds: readonly string[]): number {
  const claimed = new Set(claimedIds);
  const idx = STORY_CHAPTERS.findIndex((c) => !claimed.has(c.id));
  return idx;
}

export function evaluateStoryProgress(economy: EconomyState): StoryChapterProgress[] {
  const claimedSet = new Set(economy.claimedStoryIds ?? []);
  const talkedSet = new Set(economy.talkedNpcIds ?? []);
  const firstUnclaimedIdx = getActiveStoryChapterIndex(economy.claimedStoryIds ?? []);

  return STORY_CHAPTERS.map((chapter, idx) => {
    const talked = talkedSet.has(chapter.npcId);
    if (claimedSet.has(chapter.id)) {
      return {
        chapter,
        status: 'claimed',
        progressText: 'Награда получена',
        progressPct: 100,
        talkedToNpc: talked,
      };
    }

    let met = false;
    let progressText = '';
    let progressPct = 0;

    if (chapter.objectiveKind === 'talk_npc') {
      met = talked || idx === 0; // Первую главу можно забрать сразу при встрече/открытии диалога
      progressText = met ? 'Готово — заберите награду' : `Встретьтесь с НПС: ${getNpcById(chapter.npcId).name}`;
      progressPct = met ? 100 : 25;
    } else if (chapter.objectiveKind === 'jobs_and_talk') {
      const target = chapter.targetJobs ?? 1;
      const done = Math.min(target, economy.completedJobs);
      met = economy.completedJobs >= target;
      progressText = met
        ? `Выполнено (${economy.completedJobs}/${target}) — заберите награду`
        : `Доставки: ${done}/${target}`;
      progressPct = Math.round((done / target) * 100);
    } else if (chapter.objectiveKind === 'property_or_jobs') {
      const target = chapter.targetJobs ?? 7;
      const hasProp = economy.ownedProperties.length >= 1;
      met = hasProp || economy.completedJobs >= target;
      progressText = hasProp
        ? 'Недвижимость куплена — заберите награду'
        : economy.completedJobs >= target
        ? `Доставки: ${economy.completedJobs}/${target} — заберите награду`
        : `Недвижимость: 0/1 или доставки: ${economy.completedJobs}/${target}`;
      progressPct = met ? 100 : Math.round((economy.completedJobs / target) * 100);
    } else {
      const target = chapter.targetJobs ?? 10;
      const hasBiz = economy.ownedBusinesses.length >= 1;
      met = hasBiz || economy.completedJobs >= target;
      progressText = hasBiz
        ? 'Бизнес открыт — заберите награду'
        : economy.completedJobs >= target
        ? `Доставки: ${economy.completedJobs}/${target} — заберите награду`
        : `Бизнес: 0/1 или доставки: ${economy.completedJobs}/${target}`;
      progressPct = met ? 100 : Math.round((economy.completedJobs / target) * 100);
    }

    const isCurrent = idx === firstUnclaimedIdx;
    const status: StoryChapterStatus = isCurrent
      ? met
        ? 'ready'
        : 'active'
      : 'locked';

    return {
      chapter,
      status,
      progressText,
      progressPct,
      talkedToNpc: talked,
    };
  });
}

export function getClaimedStoryRewardRub(claimedIds: readonly string[]): number {
  const claimed = new Set(claimedIds);
  return STORY_CHAPTERS.reduce((sum, c) => (claimed.has(c.id) ? sum + c.rewardRub : sum), 0);
}
