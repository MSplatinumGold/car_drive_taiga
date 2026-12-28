import { useState } from 'react';
import { Check, ShoppingBag, Sparkles, X } from 'lucide-react';
import {
  calcOutfitBundlePrice,
  CLOTHING_CATEGORY_LABELS,
  getClothingByCategory,
  getClothingItem,
  isClothingOwned,
  OUTFIT_BUNDLES,
  type ClothingCategory,
  type ClothingItem,
} from '../game/clothing';
import type { CharacterAppearance } from '../game/types';

type ShopTab = 'bundles' | ClothingCategory;

const SHOP_TABS: ReadonlyArray<{ id: ShopTab; label: string }> = [
  { id: 'bundles', label: 'Комплекты' },
  { id: 'jacket', label: CLOTHING_CATEGORY_LABELS.jacket },
  { id: 'pants', label: CLOTHING_CATEGORY_LABELS.pants },
  { id: 'hat', label: CLOTHING_CATEGORY_LABELS.hat },
  { id: 'boots', label: CLOTHING_CATEGORY_LABELS.boots },
  { id: 'accessory', label: CLOTHING_CATEGORY_LABELS.accessory },
];

interface ShopModalProps {
  moneyRub: number;
  character: CharacterAppearance;
  onClose: () => void;
  onBuyItem: (itemId: string) => void;
  onEquipItem: (itemId: string) => void;
  onBuyBundle: (bundleId: string) => void;
}

function isItemEquipped(item: ClothingItem, ch: CharacterAppearance): boolean {
  if (item.category === 'jacket') {
    return item.colorHex?.toLowerCase() === ch.jacketColor.toLowerCase();
  }
  if (item.category === 'pants') {
    return item.colorHex?.toLowerCase() === ch.pantsColor.toLowerCase();
  }
  if (item.category === 'boots') {
    return item.colorHex?.toLowerCase() === (ch.bootsColor ?? '#181b20').toLowerCase();
  }
  if (item.category === 'hat') {
    return item.hatKind === ch.hatKind;
  }
  return item.accessoryKind === (ch.accessoryKind ?? 'none');
}

export function ShopModal({
  moneyRub,
  character,
  onClose,
  onBuyItem,
  onEquipItem,
  onBuyBundle,
}: ShopModalProps) {
  const [tab, setTab] = useState<ShopTab>('bundles');
  const ownedIds = character.ownedClothingIds;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#060a14]/88 p-2 sm:p-4">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-400/20 bg-[#0d1526] text-slate-100 shadow-2xl">
        {/* Заголовок */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-400/15 px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="h-5 w-5 text-amber-400" />
            <div>
              <h2 className="text-base font-bold sm:text-lg">Магазин одежды и гардероб</h2>
              <p className="text-xs text-slate-400">
                Покупки сохраняются и отображаются в салоне, на велосипеде и в сети
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="rounded-lg border border-emerald-400/30 bg-emerald-500/12 px-2.5 py-1 text-sm font-bold text-emerald-300">
              {moneyRub.toLocaleString('ru-RU')} ₽
            </div>
            <button
              onClick={onClose}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-400/20 bg-[#111c32] text-slate-300 transition-colors hover:border-slate-300/40 hover:text-white"
              aria-label="Закрыть магазин"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Текущий образ */}
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-400/12 bg-[#0a1120] px-4 py-2.5 text-xs sm:px-5">
          <span className="font-semibold text-slate-300">Надето:</span>
          <span className="flex items-center gap-1.5 text-slate-300">
            <span
              className="inline-block h-3.5 w-3.5 rounded border border-slate-300/30"
              style={{ backgroundColor: character.jacketColor }}
            />
            Куртка
          </span>
          <span className="flex items-center gap-1.5 text-slate-300">
            <span
              className="inline-block h-3.5 w-3.5 rounded border border-slate-300/30"
              style={{ backgroundColor: character.pantsColor }}
            />
            Штаны
          </span>
          <span className="flex items-center gap-1.5 text-slate-300">
            <span
              className="inline-block h-3.5 w-3.5 rounded border border-slate-300/30"
              style={{ backgroundColor: character.bootsColor ?? '#181b20' }}
            />
            Обувь
          </span>
          <span className="rounded border border-slate-400/20 bg-[#111c32] px-2 py-0.5 text-slate-200">
            {character.hatKind === 'none'
              ? 'Без шапки'
              : character.hatKind === 'cap'
              ? 'Кепка'
              : character.hatKind === 'ushanka'
              ? 'Ушанка'
              : 'Шапка'}
          </span>
          <span className="rounded border border-slate-400/20 bg-[#111c32] px-2 py-0.5 text-slate-200">
            {character.accessoryKind === 'scarf'
              ? 'Шарф'
              : character.accessoryKind === 'sunglasses'
              ? 'Авиаторы'
              : character.accessoryKind === 'backpack'
              ? 'Рюкзак'
              : 'Без аксессуара'}
          </span>
        </div>

        {/* Вкладки */}
        <div className="flex gap-1.5 overflow-x-auto border-b border-slate-400/15 bg-[#0a1120]/70 px-4 py-2 sm:px-5">
          {SHOP_TABS.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`shrink-0 cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                    : 'border-slate-400/20 bg-[#111c32] text-slate-300 hover:border-slate-300/40'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Контент */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {tab === 'bundles' ? (
            <div className="grid gap-3 md:grid-cols-3">
              {OUTFIT_BUNDLES.map((bundle) => {
                const { fullPrice, finalPrice, missingIds } = calcOutfitBundlePrice(bundle, ownedIds);
                const fullyOwned = missingIds.length === 0;
                const canAfford = moneyRub >= finalPrice;
                return (
                  <div
                    key={bundle.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-slate-400/20 bg-[#111c32] p-3.5"
                  >
                    <div className="flex flex-col gap-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-1.5 font-bold text-slate-100">
                          <Sparkles className="h-4 w-4 shrink-0 text-amber-400" />
                          <span className="text-sm">{bundle.name}</span>
                        </div>
                        {!fullyOwned && (
                          <span className="shrink-0 rounded border border-emerald-400/35 bg-emerald-500/12 px-1.5 py-0.5 text-[11px] font-bold text-emerald-300">
                            −{bundle.discountPct}%
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400">{bundle.description}</p>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {bundle.itemIds.map((id) => {
                          const item = getClothingItem(id);
                          if (!item) return null;
                          const owned = isClothingOwned(id, ownedIds);
                          return (
                            <span
                              key={id}
                              className={`flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] ${
                                owned
                                  ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200'
                                  : 'border-slate-400/20 bg-[#0b1220] text-slate-300'
                              }`}
                            >
                              {item.colorHex && (
                                <span
                                  className="inline-block h-2.5 w-2.5 rounded-sm border border-white/20"
                                  style={{ backgroundColor: item.colorHex }}
                                />
                              )}
                              {item.name}
                            </span>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex flex-col gap-1.5 border-t border-slate-400/12 pt-2.5">
                      {!fullyOwned && (
                        <div className="flex items-baseline justify-between text-xs">
                          <span className="text-slate-400">
                            Доплатить ({missingIds.length} шт.)
                          </span>
                          <div className="flex items-baseline gap-1.5">
                            {fullPrice !== finalPrice && (
                              <span className="text-slate-500 line-through">
                                {fullPrice.toLocaleString('ru-RU')} ₽
                              </span>
                            )}
                            <span className="font-bold text-amber-300">
                              {finalPrice.toLocaleString('ru-RU')} ₽
                            </span>
                          </div>
                        </div>
                      )}
                      <button
                        onClick={() => onBuyBundle(bundle.id)}
                        disabled={!fullyOwned && !canAfford}
                        className={`w-full cursor-pointer rounded-lg px-3 py-2 text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                          fullyOwned
                            ? 'border border-emerald-400/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                            : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                        }`}
                      >
                        {fullyOwned ? 'Надеть комплект' : `Купить и надеть (${finalPrice.toLocaleString('ru-RU')} ₽)`}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {getClothingByCategory(tab).map((item) => {
                const owned = isClothingOwned(item.id, ownedIds);
                const equipped = isItemEquipped(item, character);
                const canAfford = moneyRub >= item.priceRub;

                return (
                  <div
                    key={item.id}
                    className={`flex flex-col justify-between gap-2.5 rounded-xl border p-3.5 ${
                      equipped
                        ? 'border-amber-400/60 bg-amber-500/10'
                        : 'border-slate-400/20 bg-[#111c32]'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-300/25 bg-[#0b1220]"
                        style={item.colorHex ? { backgroundColor: item.colorHex } : undefined}
                      >
                        {!item.colorHex && (
                          <span className="text-[11px] font-bold text-slate-200">
                            {item.hatKind === 'cap'
                              ? 'КЕП'
                              : item.hatKind === 'beanie'
                              ? 'БИН'
                              : item.hatKind === 'ushanka'
                              ? 'УШК'
                              : '—'}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-1.5">
                          <div className="text-sm font-bold text-slate-100">{item.name}</div>
                          {equipped ? (
                            <span className="inline-flex shrink-0 items-center gap-0.5 rounded border border-amber-400/40 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                              <Check className="h-3 w-3" />
                              Надето
                            </span>
                          ) : owned ? (
                            <span className="shrink-0 rounded border border-emerald-400/35 bg-emerald-500/12 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                              В гардеробе
                            </span>
                          ) : (
                            <span className="shrink-0 text-xs font-bold text-amber-300">
                              {item.priceRub.toLocaleString('ru-RU')} ₽
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-slate-400">{item.description}</p>
                      </div>
                    </div>

                    {equipped ? (
                      <button
                        disabled
                        className="w-full rounded-lg border border-amber-400/30 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-200"
                      >
                        Используется
                      </button>
                    ) : owned ? (
                      <button
                        onClick={() => onEquipItem(item.id)}
                        className="w-full cursor-pointer rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-200 transition-colors hover:bg-emerald-500/25"
                      >
                        Надеть
                      </button>
                    ) : (
                      <button
                        onClick={() => onBuyItem(item.id)}
                        disabled={!canAfford}
                        className="w-full cursor-pointer rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        Купить за {item.priceRub.toLocaleString('ru-RU')} ₽
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
