import { useEffect, useState } from 'react';
import { BookOpenCheck, CheckCircle2, MapPin, Navigation, Users, X } from 'lucide-react';
import {
  evaluateStoryProgress,
  getClaimedStoryRewardRub,
  getNpcById,
  STORY_NPCS,
  TOTAL_STORY_REWARD_RUB,
  type StoryNpcId,
} from '../game/story';
import type { EconomyState } from '../game/types';

type StoryTab = 'chapters' | 'npcs';

interface StoryModalProps {
  economy: EconomyState;
  initialNpcId?: StoryNpcId | null;
  onClose: () => void;
  onTalkNpc: (npcId: StoryNpcId) => void;
  onClaimReward: (chapterId: string) => { ok: boolean; error?: string; rewardRub?: number };
  onTeleportNpc: (npcId: StoryNpcId) => void;
}

export function StoryModal({
  economy,
  initialNpcId,
  onClose,
  onTalkNpc,
  onClaimReward,
  onTeleportNpc,
}: StoryModalProps) {
  const [tab, setTab] = useState<StoryTab>(initialNpcId ? 'chapters' : 'chapters');
  const [feedback, setFeedback] = useState<string | null>(null);

  const progressList = evaluateStoryProgress(economy);
  const claimedIds = economy.claimedStoryIds ?? [];
  const talkedSet = new Set(economy.talkedNpcIds ?? []);
  const earnedRub = getClaimedStoryRewardRub(claimedIds);
  const earnedPct = Math.min(100, Math.round((earnedRub / Math.max(1, TOTAL_STORY_REWARD_RUB)) * 100));

  // При открытии диалога рядом с НПС сразу засчитываем встречу
  useEffect(() => {
    if (initialNpcId) {
      onTalkNpc(initialNpcId);
    }
  }, [initialNpcId, onTalkNpc]);

  const focusedChapter =
    (initialNpcId
      ? progressList.find(
          (p) => p.chapter.npcId === initialNpcId && (p.status === 'ready' || p.status === 'active')
        )
      : undefined) ??
    progressList.find((p) => p.status === 'ready') ??
    progressList.find((p) => p.status === 'active') ??
    progressList[progressList.length - 1];

  const handleClaim = (chapterId: string) => {
    const res = onClaimReward(chapterId);
    if (res.ok && res.rewardRub) {
      setFeedback(`Получено +${res.rewardRub.toLocaleString('ru-RU')} ₽`);
    } else if (!res.ok && res.error) {
      setFeedback(res.error);
    }
  };

  return (
    <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/72 p-3 sm:p-6">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-400/25 bg-[#0b1220] text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-700/80 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <BookOpenCheck className="h-5 w-5 text-amber-400" />
            <div>
              <h2 className="text-base font-bold text-white">Сюжет: Через всю страну</h2>
              <p className="text-[11px] text-slate-400 tabular-nums">
                Награды получены: {earnedRub.toLocaleString('ru-RU')} /{' '}
                {TOTAL_STORY_REWARD_RUB.toLocaleString('ru-RU')} ₽ ({earnedPct}%)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-600/60 text-slate-300 hover:border-amber-400/60 hover:text-white"
            title="Закрыть (Esc)"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Progress Bar */}
        <div className="h-1.5 w-full bg-slate-800">
          <div
            className="h-full bg-amber-400 transition-all duration-300"
            style={{ width: `${earnedPct}%` }}
          />
        </div>

        {/* Tabs */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-700/60 px-5 py-2.5">
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setTab('chapters')}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                tab === 'chapters'
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-800/70 text-slate-300 hover:bg-slate-700/70'
              }`}
            >
              <BookOpenCheck className="h-3.5 w-3.5" />
              Главы ({claimedIds.length}/{progressList.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('npcs')}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                tab === 'npcs'
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-800/70 text-slate-300 hover:bg-slate-700/70'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              Персонажи ({STORY_NPCS.length})
            </button>
          </div>
          {feedback && (
            <span className="text-[11px] font-semibold text-emerald-300">{feedback}</span>
          )}
        </div>

        {/* Content */}
        <div className="overflow-y-auto px-5 py-4 text-xs leading-relaxed text-slate-200">
          {tab === 'chapters' && (
            <div className="space-y-3.5">
              {/* Highlighted Active / Ready Chapter Card */}
              {focusedChapter && (() => {
                const npc = getNpcById(focusedChapter.chapter.npcId);
                const isReady = focusedChapter.status === 'ready';
                const isClaimed = focusedChapter.status === 'claimed';
                return (
                  <div
                    className={`rounded-xl border p-3.5 ${
                      isReady
                        ? 'border-amber-400/60 bg-amber-950/20'
                        : isClaimed
                        ? 'border-emerald-400/40 bg-emerald-950/15'
                        : 'border-sky-400/35 bg-sky-950/15'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span
                            className="inline-block h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: npc.accentHex }}
                          />
                          <span className="font-bold text-white">
                            Глава {focusedChapter.chapter.order}. {focusedChapter.chapter.title}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-400">
                          <span className="font-semibold text-slate-200">{npc.name}</span>
                          <span>· {npc.role}</span>
                          <span>· {npc.locationLabel}</span>
                        </div>
                      </div>
                      <span className="rounded-md bg-slate-900/90 px-2.5 py-1 font-mono text-xs font-bold text-emerald-300 tabular-nums">
                        +{focusedChapter.chapter.rewardRub.toLocaleString('ru-RU')} ₽
                      </span>
                    </div>

                    <div className="mt-2.5 space-y-1.5 rounded-lg border border-slate-700/60 bg-[#080d17] p-2.5 text-[11.5px] text-slate-200 italic">
                      {focusedChapter.chapter.dialogue.map((line, i) => (
                        <p key={i}>{line}</p>
                      ))}
                    </div>

                    <div className="mt-2.5">
                      <div className="mb-1 flex items-center justify-between text-[11px]">
                        <span className={isReady ? 'font-semibold text-amber-300' : 'text-slate-300'}>
                          {focusedChapter.progressText}
                        </span>
                        <span className="text-slate-400 tabular-nums">
                          {focusedChapter.progressPct}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className={`h-full ${
                            isClaimed ? 'bg-emerald-400' : isReady ? 'bg-amber-400' : 'bg-sky-400'
                          }`}
                          style={{ width: `${focusedChapter.progressPct}%` }}
                        />
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {isReady && (
                        <button
                          type="button"
                          onClick={() => handleClaim(focusedChapter.chapter.id)}
                          className="cursor-pointer rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400"
                        >
                          Забрать награду (+{focusedChapter.chapter.rewardRub.toLocaleString('ru-RU')} ₽)
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          onTeleportNpc(npc.id);
                          onClose();
                        }}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-sky-400/45 bg-slate-900/70 px-3 py-1.5 text-xs font-semibold text-sky-300 hover:bg-sky-900/40"
                      >
                        <Navigation className="h-3.5 w-3.5" />
                        К НПС ({npc.name})
                      </button>
                    </div>
                  </div>
                );
              })()}

              {/* All Chapters List */}
              <div className="space-y-1.5">
                {progressList.map((item) => {
                  const npc = getNpcById(item.chapter.npcId);
                  const isClaimed = item.status === 'claimed';
                  const isReady = item.status === 'ready';
                  const isActive = item.status === 'active';
                  return (
                    <div
                      key={item.chapter.id}
                      className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 ${
                        isReady
                          ? 'border-amber-400/55 bg-amber-950/15'
                          : isActive
                          ? 'border-sky-400/35 bg-slate-900/70'
                          : isClaimed
                          ? 'border-emerald-500/25 bg-slate-900/45 opacity-85'
                          : 'border-slate-700/50 bg-slate-900/30 opacity-65'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          {isClaimed ? (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                          ) : (
                            <span
                              className="inline-block h-2 w-2 shrink-0 rounded-full"
                              style={{ backgroundColor: npc.accentHex }}
                            />
                          )}
                          <span className="font-semibold text-white">
                            {item.chapter.order}. {item.chapter.title}
                          </span>
                          <span className="text-[11px] text-slate-400">· {npc.name}</span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-400">{item.chapter.summary}</p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <span
                          className={`font-mono text-[11px] font-bold tabular-nums ${
                            isClaimed ? 'text-emerald-400/80' : 'text-emerald-300'
                          }`}
                        >
                          +{item.chapter.rewardRub.toLocaleString('ru-RU')} ₽
                        </span>
                        {isReady ? (
                          <button
                            type="button"
                            onClick={() => handleClaim(item.chapter.id)}
                            className="cursor-pointer rounded bg-amber-500 px-2 py-1 text-[11px] font-bold text-slate-950 hover:bg-amber-400"
                          >
                            Забрать
                          </button>
                        ) : isClaimed ? (
                          <span className="text-[10px] font-semibold text-emerald-400">Готово</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              onTeleportNpc(npc.id);
                              onClose();
                            }}
                            className="cursor-pointer rounded border border-slate-600/70 px-2 py-0.5 text-[10px] font-semibold text-slate-200 hover:border-sky-400/60"
                          >
                            К НПС
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'npcs' && (
            <div className="grid gap-2.5 sm:grid-cols-2">
              {STORY_NPCS.map((npc) => {
                const met = talkedSet.has(npc.id);
                const relatedChapters = progressList.filter((p) => p.chapter.npcId === npc.id);
                const hasReady = relatedChapters.some((p) => p.status === 'ready');
                return (
                  <div
                    key={npc.id}
                    className={`flex flex-col justify-between overflow-hidden rounded-xl border bg-slate-900/60 ${
                      hasReady ? 'border-amber-400/60' : 'border-slate-700/70'
                    }`}
                  >
                    <div className="flex">
                      <div className="w-1.5 shrink-0" style={{ backgroundColor: npc.accentHex }} />
                      <div className="flex-1 p-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-bold text-white">{npc.name}</div>
                            <div className="text-[11px] text-slate-400">{npc.role}</div>
                          </div>
                          {hasReady ? (
                            <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                              Награда!
                            </span>
                          ) : met ? (
                            <span className="text-[10px] font-semibold text-emerald-400">
                              Встречен
                            </span>
                          ) : (
                            <span className="text-[10px] text-slate-500">Не встречен</span>
                          )}
                        </div>
                        <p className="mt-2 text-[11px] text-slate-300">{npc.bio}</p>
                        <div className="mt-2 flex items-center gap-1 text-[10.5px] text-sky-300">
                          <MapPin className="h-3 w-3 shrink-0" />
                          <span>{npc.locationLabel}</span>
                        </div>
                      </div>
                    </div>
                    <div className="border-t border-slate-800 px-3 py-2">
                      <button
                        type="button"
                        onClick={() => {
                          onTeleportNpc(npc.id);
                          onClose();
                        }}
                        className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-sky-400/40 bg-slate-800/70 px-3 py-1.5 text-[11px] font-semibold text-sky-300 hover:bg-sky-900/40"
                      >
                        <Navigation className="h-3.5 w-3.5" />
                        Поехать к {npc.name}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-700/80 px-5 py-2.5 text-[11px] text-slate-400">
          <span>Подъедьте к НПС в мире и нажмите F2 или откройте журнал с любой точки</span>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg bg-slate-700 px-3 py-1 text-xs font-semibold text-white hover:bg-slate-600"
          >
            Закрыть
          </button>
        </div>
      </div>
    </div>
  );
}
