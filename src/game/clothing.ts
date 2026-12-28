import type { CharacterAccessoryKind, CharacterHatKind } from './types';

export type ClothingCategory = 'jacket' | 'pants' | 'hat' | 'boots' | 'accessory';

export interface ClothingItem {
  id: string;
  category: ClothingCategory;
  name: string;
  description: string;
  priceRub: number;
  starter?: boolean;
  colorHex?: string;
  hatKind?: CharacterHatKind;
  accessoryKind?: CharacterAccessoryKind;
}

export interface OutfitBundle {
  id: string;
  name: string;
  description: string;
  itemIds: string[];
  discountPct: number;
}

export const CLOTHING_CATEGORY_LABELS: Record<ClothingCategory, string> = {
  jacket: 'Куртки',
  pants: 'Штаны',
  hat: 'Шапки',
  boots: 'Обувь',
  accessory: 'Аксессуары',
};

export const CLOTHING_CATALOG: readonly ClothingItem[] = [
  // Куртки
  {
    id: 'jacket_basic',
    category: 'jacket',
    name: 'Ветровка рабочая',
    description: 'Базовая синяя ветровка водителя.',
    priceRub: 0,
    starter: true,
    colorHex: '#2f5d8a',
  },
  {
    id: 'jacket_burgundy',
    category: 'jacket',
    name: 'Анорак бордовый',
    description: 'Плотная городская куртка с высоким воротником.',
    priceRub: 1_200,
    colorHex: '#7f2a2a',
  },
  {
    id: 'jacket_pine',
    category: 'jacket',
    name: 'Парка хвойная',
    description: 'Утеплённая зимняя парка для трассы и леса.',
    priceRub: 2_400,
    colorHex: '#2c4a3e',
  },
  {
    id: 'jacket_ochre',
    category: 'jacket',
    name: 'Бушлат охра',
    description: 'Непродуваемая экспедиционная куртка.',
    priceRub: 3_200,
    colorHex: '#6b4f35',
  },
  {
    id: 'jacket_hivis',
    category: 'jacket',
    name: 'Спецовка сигнальная',
    description: 'Яркая оранжевая куртка для дорожных работ и доставки.',
    priceRub: 4_200,
    colorHex: '#ea580c',
  },
  {
    id: 'jacket_graphite',
    category: 'jacket',
    name: 'Пуховик графит',
    description: 'Строгая тёмная зимняя куртка.',
    priceRub: 4_800,
    colorHex: '#3b3f46',
  },
  {
    id: 'jacket_mustard',
    category: 'jacket',
    name: 'Куртка дальнобойщика',
    description: 'Узнаваемый горчичный верх для долгих рейсов.',
    priceRub: 5_600,
    colorHex: '#9c6626',
  },
  {
    id: 'jacket_plum',
    category: 'jacket',
    name: 'Куртка «Тайга»',
    description: 'Редкий сливовый окрас премиальной серии.',
    priceRub: 6_800,
    colorHex: '#4b3a5e',
  },

  // Штаны
  {
    id: 'pants_basic',
    category: 'pants',
    name: 'Брюки базовые',
    description: 'Простые тёмно-синие брюки.',
    priceRub: 0,
    starter: true,
    colorHex: '#242c38',
  },
  {
    id: 'pants_black',
    category: 'pants',
    name: 'Утеплённые чёрные',
    description: 'Тёмные брюки с защитой от ветра.',
    priceRub: 1_100,
    colorHex: '#1e2228',
  },
  {
    id: 'pants_khaki',
    category: 'pants',
    name: 'Карго хаки',
    description: 'Практичные брюки с глубокими карманами.',
    priceRub: 1_900,
    colorHex: '#3c3a32',
  },
  {
    id: 'pants_brown',
    category: 'pants',
    name: 'Вельвет коричневый',
    description: 'Тёплый классический низ под любую куртку.',
    priceRub: 2_200,
    colorHex: '#4a3b2c',
  },
  {
    id: 'pants_jeans',
    category: 'pants',
    name: 'Джинсы синие',
    description: 'Плотный деним для повседневных поездок.',
    priceRub: 2_600,
    colorHex: '#394658',
  },
  {
    id: 'pants_grey',
    category: 'pants',
    name: 'Спецбрюки серые',
    description: 'Усиленные брюки для сервиса и погрузок.',
    priceRub: 3_100,
    colorHex: '#474b52',
  },

  // Головные уборы
  {
    id: 'hat_none',
    category: 'hat',
    name: 'Без шапки',
    description: 'Свободная причёска без головного убора.',
    priceRub: 0,
    starter: true,
    hatKind: 'none',
  },
  {
    id: 'hat_beanie',
    category: 'hat',
    name: 'Вязаная шапка',
    description: 'Стартовая зимняя бини в тон куртки.',
    priceRub: 0,
    starter: true,
    hatKind: 'beanie',
  },
  {
    id: 'hat_cap',
    category: 'hat',
    name: 'Кепка водителя',
    description: 'Классическая кепка с жёстким козырьком.',
    priceRub: 950,
    hatKind: 'cap',
  },
  {
    id: 'hat_ushanka',
    category: 'hat',
    name: 'Меховая ушанка',
    description: 'Сибирская шапка-ушанка с тёплой опушкой.',
    priceRub: 3_800,
    hatKind: 'ushanka',
  },

  // Обувь
  {
    id: 'boots_basic',
    category: 'boots',
    name: 'Ботинки чёрные',
    description: 'Стандартные водительские ботинки.',
    priceRub: 0,
    starter: true,
    colorHex: '#181b20',
  },
  {
    id: 'boots_brown',
    category: 'boots',
    name: 'Берцы коричневые',
    description: 'Прочные высокие ботинки для трассы и гравия.',
    priceRub: 2_100,
    colorHex: '#4a3220',
  },
  {
    id: 'boots_grey',
    category: 'boots',
    name: 'Валенки серые',
    description: 'Тёплая зимняя классика для суровых морозов.',
    priceRub: 2_900,
    colorHex: '#6e737a',
  },
  {
    id: 'boots_olive',
    category: 'boots',
    name: 'Сапоги таёжные',
    description: 'Непромокаемые оливковые сапоги для бездорожья.',
    priceRub: 3_600,
    colorHex: '#334232',
  },

  // Аксессуары
  {
    id: 'acc_none',
    category: 'accessory',
    name: 'Без аксессуара',
    description: 'Пустой слот аксессуара.',
    priceRub: 0,
    starter: true,
    accessoryKind: 'none',
  },
  {
    id: 'acc_scarf',
    category: 'accessory',
    name: 'Тёплый шарф',
    description: 'Бордовый шерстяной шарф вокруг шеи.',
    priceRub: 1_400,
    accessoryKind: 'scarf',
    colorHex: '#991b1b',
  },
  {
    id: 'acc_sunglasses',
    category: 'accessory',
    name: 'Очки-авиаторы',
    description: 'Тёмные водительские очки от бликов солнца и снега.',
    priceRub: 2_800,
    accessoryKind: 'sunglasses',
    colorHex: '#111827',
  },
  {
    id: 'acc_backpack',
    category: 'accessory',
    name: 'Рюкзак курьера',
    description: 'Компактный терморюкзак за спиной персонажа.',
    priceRub: 6_500,
    accessoryKind: 'backpack',
    colorHex: '#b45309',
  },
];

export const OUTFIT_BUNDLES: readonly OutfitBundle[] = [
  {
    id: 'outfit_driver',
    name: 'Комплект «Дальнобойщик»',
    description: 'Горчичная куртка, джинсы, кепка, берцы и очки-авиаторы.',
    itemIds: ['jacket_mustard', 'pants_jeans', 'hat_cap', 'boots_brown', 'acc_sunglasses'],
    discountPct: 20,
  },
  {
    id: 'outfit_taiga',
    name: 'Комплект «Зимний таёжник»',
    description: 'Парка хвойная, карго хаки, ушанка, сапоги и шарф.',
    itemIds: ['jacket_pine', 'pants_khaki', 'hat_ushanka', 'boots_olive', 'acc_scarf'],
    discountPct: 20,
  },
  {
    id: 'outfit_courier',
    name: 'Комплект «Городской курьер»',
    description: 'Сигнальная спецовка, чёрные брюки, бини и рюкзак курьера.',
    itemIds: ['jacket_hivis', 'pants_black', 'hat_beanie', 'boots_basic', 'acc_backpack'],
    discountPct: 20,
  },
];

export const STARTER_CLOTHING_IDS: readonly string[] = CLOTHING_CATALOG.filter(
  (item) => item.starter
).map((item) => item.id);

export function getClothingItem(id: string): ClothingItem | undefined {
  return CLOTHING_CATALOG.find((item) => item.id === id);
}

export function isClothingOwned(id: string, ownedIds: readonly string[]): boolean {
  const item = getClothingItem(id);
  if (!item) return false;
  if (item.starter) return true;
  return ownedIds.includes(id);
}

export function getClothingByCategory(category: ClothingCategory): ClothingItem[] {
  return CLOTHING_CATALOG.filter((item) => item.category === category);
}

export function calcOutfitBundlePrice(
  bundle: OutfitBundle,
  ownedIds: readonly string[]
): { fullPrice: number; finalPrice: number; missingIds: string[] } {
  let fullPrice = 0;
  const missingIds: string[] = [];
  for (const id of bundle.itemIds) {
    if (isClothingOwned(id, ownedIds)) continue;
    const item = getClothingItem(id);
    if (!item) continue;
    fullPrice += item.priceRub;
    missingIds.push(id);
  }
  const finalPrice =
    missingIds.length === 0
      ? 0
      : Math.max(0, Math.round((fullPrice * (100 - bundle.discountPct)) / 100));
  return { fullPrice, finalPrice, missingIds };
}

export function isJacketColorOwned(hex: string, ownedIds: readonly string[]): boolean {
  const lower = hex.toLowerCase();
  return CLOTHING_CATALOG.some(
    (item) =>
      item.category === 'jacket' &&
      item.colorHex?.toLowerCase() === lower &&
      isClothingOwned(item.id, ownedIds)
  );
}

export function isPantsColorOwned(hex: string, ownedIds: readonly string[]): boolean {
  const lower = hex.toLowerCase();
  return CLOTHING_CATALOG.some(
    (item) =>
      item.category === 'pants' &&
      item.colorHex?.toLowerCase() === lower &&
      isClothingOwned(item.id, ownedIds)
  );
}

export function isBootsColorOwned(hex: string, ownedIds: readonly string[]): boolean {
  const lower = hex.toLowerCase();
  return CLOTHING_CATALOG.some(
    (item) =>
      item.category === 'boots' &&
      item.colorHex?.toLowerCase() === lower &&
      isClothingOwned(item.id, ownedIds)
  );
}

export function isHatKindOwned(hatKind: CharacterHatKind, ownedIds: readonly string[]): boolean {
  return CLOTHING_CATALOG.some(
    (item) =>
      item.category === 'hat' &&
      item.hatKind === hatKind &&
      isClothingOwned(item.id, ownedIds)
  );
}
