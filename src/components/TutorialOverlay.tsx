import { useState } from 'react';
import {
  Bike,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  HelpCircle,
  Package,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import { getTutorialStepSpec } from '../game/tutorial';
import type { TutorialStageId } from '../game/types';

interface TutorialOverlayProps {
  stage: TutorialStageId;
  hasActiveJob: boolean;
  onAdvance: () => void;
  onClaimBike: () => void;
  onOpenJobs: () => void;
  onOpenBase: () => void;
  onOpenHelp: () => void;
  onSkip: () => void;
}

export function TutorialOverlay({
  stage,
  hasActiveJob,
  onAdvance,
  onClaimBike,
  onOpenJobs,
  onOpenBase,
  onOpenHelp,
  onSkip,
}: TutorialOverlayProps) {
  const [minimized, setMinimized] = useState(false);
  const step = getTutorialStepSpec(stage);
  if (!step) return null;

  const handleCta = () => {
    if (step.ctaAction === 'next' || step.ctaAction === 'complete') {
      onAdvance();
    } else if (step.ctaAction === 'claim_bike') {
      onClaimBike();
    } else if (step.ctaAction === 'open_jobs') {
      onOpenJobs();
    } else if (step.ctaAction === 'open_base') {
      onOpenBase();
      onAdvance();
    }
  };

  const Icon =
    step.id === 'receive_bike'
      ? Bike
      : step.id === 'take_first_job' || step.id === 'deliver_first_job'
      ? Package
      : step.id === 'refuel_and_care'
      ? Wrench
      : step.id === 'markets_and_style'
      ? Sparkles
      : step.id === 'build_empire'
      ? Building2
      : CheckCircle2;

  if (minimized) {
    return (
      <button
        onClick={() => setMinimized(false)}
        className="pointer-events-auto fixed bottom-24 left-3 z-20 flex cursor-pointer items-center gap-2 rounded-lg border border-amber-400/50 bg-[#0e1626]/95 px-3 py-2 text-xs font-semibold text-amber-200 shadow-lg hover:bg-[#16223a] sm:bottom-auto sm:top-44"
        title="Развернуть подсказку"
      >
        <Icon className="h-3.5 w-3.5 text-amber-400" />
        <span>
          Дядя Саша · {step.stepNumber}/{step.totalSteps}
        </span>
        <ChevronDown className="h-3.5 w-3.5" />
      </button>
    );
  }

  return (
    <div className="pointer-events-auto fixed bottom-24 left-3 z-20 w-[min(336px,calc(100vw-24px))] rounded-xl border border-amber-400/45 bg-[#0e1626]/95 p-3.5 text-slate-100 shadow-xl sm:bottom-auto sm:top-44">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-500/20 text-amber-300">
            <Icon className="h-4 w-4" />
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-300">
              {step.speaker} · {step.stepNumber}/{step.totalSteps}
            </div>
            <div className="text-sm leading-tight font-bold text-white">{step.title}</div>
          </div>
        </div>
        <div className="flex items-center gap-0.5">
          <button
            onClick={() => setMinimized(true)}
            title="Свернуть"
            className="cursor-pointer rounded p-1 text-slate-400 hover:bg-slate-700/60 hover:text-white"
          >
            <ChevronUp className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={onSkip}
            title="Скрыть обучение"
            className="cursor-pointer rounded p-1 text-slate-400 hover:bg-slate-700/60 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <p className="mt-2 text-xs leading-relaxed text-slate-200">{step.body}</p>

      {step.tip && (
        <div className="mt-2 rounded-md border border-sky-400/20 bg-sky-950/35 px-2.5 py-1.5 text-[11px] leading-snug text-sky-200">
          {step.tip}
        </div>
      )}

      {/* Progress bar */}
      <div className="mt-2.5 flex gap-1">
        {Array.from({ length: step.totalSteps }).map((_, i) => (
          <div
            key={i}
            className={`h-1 flex-1 rounded-full ${
              i < step.stepNumber ? 'bg-amber-400' : 'bg-slate-700'
            }`}
          />
        ))}
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <button
            onClick={onSkip}
            className="cursor-pointer text-[11px] text-slate-400 hover:text-slate-200"
          >
            Пропустить
          </button>
          <button
            onClick={onOpenHelp}
            className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-sky-300 hover:text-sky-200"
            title="Открыть справку (F1)"
          >
            <HelpCircle className="h-3 w-3" />
            Справка
          </button>
        </div>

        {step.ctaAction !== 'none' ? (
          <button
            onClick={handleCta}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400"
          >
            {step.ctaLabel}
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        ) : (
          <span className="text-[11px] font-semibold text-emerald-300">
            {hasActiveJob ? 'Следуйте к маяку' : 'Откройте заказы (Z)'}
          </span>
        )}
      </div>
    </div>
  );
}
