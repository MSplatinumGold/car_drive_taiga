import { Bike, CheckCircle2, ChevronRight, Package, X } from 'lucide-react';
import { getTutorialStepSpec } from '../game/tutorial';
import type { TutorialStageId } from '../game/types';

interface TutorialOverlayProps {
  stage: TutorialStageId;
  hasActiveJob: boolean;
  onAdvance: () => void;
  onClaimBike: () => void;
  onOpenJobs: () => void;
  onSkip: () => void;
}

export function TutorialOverlay({
  stage,
  hasActiveJob,
  onAdvance,
  onClaimBike,
  onOpenJobs,
  onSkip,
}: TutorialOverlayProps) {
  const step = getTutorialStepSpec(stage);
  if (!step) return null;

  const handleCta = () => {
    if (step.ctaAction === 'next') onAdvance();
    else if (step.ctaAction === 'claim_bike') onClaimBike();
    else if (step.ctaAction === 'open_jobs') onOpenJobs();
  };

  const Icon =
    step.id === 'receive_bike'
      ? Bike
      : step.id === 'take_first_job' || step.id === 'deliver_first_job'
      ? Package
      : CheckCircle2;

  return (
    <div className="pointer-events-auto fixed bottom-24 left-3 z-20 w-[min(320px,calc(100vw-24px))] rounded-xl border border-amber-400/45 bg-[#0e1626]/95 p-3.5 text-slate-100 shadow-xl sm:bottom-auto sm:top-44">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-500/20 text-amber-300">
            <Icon className="h-4 w-4" />
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-300">
              {step.speaker} · {step.stepNumber}/{step.totalSteps}
            </div>
            <div className="text-sm font-bold text-white leading-tight">{step.title}</div>
          </div>
        </div>
        <button
          onClick={onSkip}
          title="Пропустить обучение"
          className="cursor-pointer rounded p-1 text-slate-400 hover:bg-slate-700/60 hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <p className="mt-2 text-xs leading-relaxed text-slate-300">{step.body}</p>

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
        <button
          onClick={onSkip}
          className="cursor-pointer text-[11px] text-slate-400 hover:text-slate-200"
        >
          Пропустить
        </button>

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
