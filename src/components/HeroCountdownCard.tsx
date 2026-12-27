import { useEffect, useState, type JSX } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Flame,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react';
import type { CutPhase, CutSummary, UserConfig } from '../types';
import { formatShortDate } from '../utils/dates';

export interface HeroCountdownCardProps {
  config: UserConfig;
  summary: CutSummary;
  onOpenWhatIf: () => void;
  onApplyRecalibration: () => void;
  onOpenAnalytics: () => void;
}

interface PhaseBadgeStyle {
  label: string;
  pillClass: string;
  dotClass: string;
}

function getPhaseBadgeStyle(config: UserConfig, summary: CutSummary): PhaseBadgeStyle {
  const cutDay = Math.max(1, summary.currentCutDay);
  const phase: CutPhase = summary.currentPhase;
  const isAuto = config.activePhaseMode === 'auto';
  const manualSuffix = isAuto ? '' : ' · Manual';

  if (phase === 'sprint') {
    const label =
      isAuto && cutDay <= config.phases.sprintDays
        ? `Sprint · Day ${cutDay}/${config.phases.sprintDays}`
        : `Sprint · Day ${cutDay}${manualSuffix}`;
    return {
      label,
      pillClass: 'bg-teal-500/12 text-teal-300 border-teal-500/25',
      dotClass: 'bg-teal-400',
    };
  }

  if (phase === 'refeed') {
    const refeedDay = cutDay - config.phases.sprintDays;
    const label =
      isAuto && refeedDay >= 1 && refeedDay <= config.phases.refeedDays
        ? `Refeed · Day ${refeedDay}/${config.phases.refeedDays}`
        : `Refeed · Day ${cutDay}${manualSuffix}`;
    return {
      label,
      pillClass: 'bg-amber-500/12 text-amber-300 border-amber-500/25',
      dotClass: 'bg-amber-400',
    };
  }

  return {
    label: `Moderate · Day ${cutDay}${manualSuffix}`,
    pillClass: 'bg-sky-500/12 text-sky-300 border-sky-500/25',
    dotClass: 'bg-sky-400',
  };
}

export function HeroCountdownCard({
  config,
  summary,
  onOpenWhatIf,
  onApplyRecalibration,
  onOpenAnalytics,
}: HeroCountdownCardProps): JSX.Element {
  const [appliedBaseBurn, setAppliedBaseBurn] = useState<number | null>(null);

  const showRecalibration =
    summary.recalibration.shouldPrompt &&
    summary.recalibration.rawDeltaKcal !== null &&
    summary.recalibration.suggestedAdjustmentKcal !== null;

  useEffect(() => {
    if (showRecalibration || summary.closedDaysCount === 0) {
      setAppliedBaseBurn(null);
    }
  }, [showRecalibration, summary.closedDaysCount, summary.todayDate]);

  const phaseBadge = getPhaseBadgeStyle(config, summary);

  const rawPct = Number.isFinite(summary.debtProgressPct) ? summary.debtProgressPct : 0;
  const clampedPct = Math.max(0, Math.min(100, rawPct));

  const radius = 77;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clampedPct / 100);

  const remainingDebtRounded = Math.max(0, Math.round(summary.remainingDebtKcal));
  const cumDeficitRounded = Math.round(summary.cumDeficitKcal);
  const isNetSurplus = summary.cumDeficitKcal < 0 && cumDeficitRounded < 0;

  let finishValue: string;
  let finishSubtext: string;
  let finishValueClass: string;

  if (remainingDebtRounded <= 0) {
    finishValue = 'Cleared';
    finishSubtext = 'Goal reached';
    finishValueClass = 'text-emerald-400';
  } else if (summary.projectedFinishDate) {
    finishValue = formatShortDate(summary.projectedFinishDate);
    finishSubtext =
      summary.daysRemainingAtPace != null
        ? `${summary.daysRemainingAtPace}d · 7d pace`
        : '7d pace';
    finishValueClass = 'text-sky-300';
  } else if (summary.closedDaysCount === 0) {
    finishValue = 'Log Day 1';
    finishSubtext = 'No pace yet';
    finishValueClass = 'text-zinc-300';
  } else if (summary.rolling7dDeficitKcal !== null && summary.rolling7dDeficitKcal > 0) {
    finishValue = 'Paused';
    finishSubtext = '> 1 yr pace';
    finishValueClass = 'text-amber-300';
  } else {
    finishValue = 'Paused';
    finishSubtext = '7d pace ≤ 0';
    finishValueClass =
      summary.rolling7dDeficitKcal !== null && summary.rolling7dDeficitKcal < 0
        ? 'text-rose-400'
        : 'text-amber-300';
  }

  const rawDelta = summary.recalibration.rawDeltaKcal ?? 0;
  const suggestedAdj = summary.recalibration.suggestedAdjustmentKcal ?? 0;

  const handleApplyClick = (): void => {
    const nextBase = Math.max(800, Math.round(config.baseBurnKcal + suggestedAdj));
    onApplyRecalibration();
    setAppliedBaseBurn(nextBase);
  };

  return (
    <section className="card-surface rounded-2xl p-3.5 space-y-2.5 relative overflow-hidden">
      {/* Subtle OLED ambient glow behind progress ring */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -top-12 left-1/2 -translate-x-1/2 w-52 h-52 rounded-full blur-3xl ${
          isNetSurplus ? 'bg-rose-500/[0.06]' : 'bg-teal-500/[0.06]'
        }`}
      />

      {/* Top Pills Row: Phase Badge + Protein Streak */}
      <div className="relative flex flex-wrap items-center justify-between gap-1.5">
        <div
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-medium tabular-nums max-w-full ${phaseBadge.pillClass}`}
        >
          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${phaseBadge.dotClass}`} />
          <span className="truncate">{phaseBadge.label}</span>
        </div>

        <div
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-medium tabular-nums ${
            summary.proteinStreakDays > 0
              ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25'
              : 'bg-zinc-900/90 text-zinc-400 border-zinc-800'
          }`}
        >
          <Flame
            className={`w-3 h-3 shrink-0 ${
              summary.proteinStreakDays > 0 ? 'text-emerald-400' : 'text-zinc-500'
            }`}
          />
          <span className="whitespace-nowrap">
            {config.proteinTargetGrams}g+ · {summary.proteinStreakDays}d streak
          </span>
        </div>
      </div>

      {/* Compact Circular SVG Progress Ring + Remaining Calorie Debt */}
      <div className="relative flex items-center justify-center">
        <div className="relative w-[148px] h-[148px] flex items-center justify-center">
          <svg
            viewBox="0 0 180 180"
            className="w-full h-full"
            role="img"
            aria-label={
              isNetSurplus
                ? `Calorie debt status: +${Math.abs(cumDeficitRounded).toLocaleString()} kcal net surplus, ${remainingDebtRounded.toLocaleString()} kcal left`
                : `Calorie debt progress: ${clampedPct.toFixed(1)}% cleared, ${remainingDebtRounded.toLocaleString()} kcal left`
            }
          >
            <defs>
              <linearGradient id="cutledger-debt-ring" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#2DD4BF" />
                <stop offset="100%" stopColor="#10B981" />
              </linearGradient>
            </defs>

            {/* Track Ring */}
            <circle
              cx="90"
              cy="90"
              r={radius}
              fill="none"
              stroke={isNetSurplus ? '#2B181E' : '#1C1C24'}
              strokeWidth="9"
            />

            {/* Subtle Inner Hairline */}
            <circle
              cx="90"
              cy="90"
              r={radius - 9}
              fill="none"
              stroke={isNetSurplus ? '#F43F5E' : '#23232B'}
              strokeWidth="0.75"
              strokeOpacity={isNetSurplus ? '0.35' : '0.65'}
            />

            {/* Active Progress Arc */}
            {!isNetSurplus && clampedPct > 0.05 && (
              <circle
                cx="90"
                cy="90"
                r={radius}
                fill="none"
                stroke="url(#cutledger-debt-ring)"
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                transform="rotate(-90 90 90)"
                className="transition-[stroke-dashoffset] duration-500 ease-out"
              />
            )}
          </svg>

          {/* Center Readout */}
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3.5">
            {isNetSurplus ? (
              <span className="text-[10px] font-semibold uppercase tracking-[0.05em] text-rose-400 tabular-nums leading-tight">
                +{Math.abs(cumDeficitRounded).toLocaleString()} surplus
              </span>
            ) : (
              <span className="text-[10px] font-semibold uppercase tracking-[0.06em] text-teal-400 tabular-nums leading-tight">
                {clampedPct.toFixed(1)}% cleared
              </span>
            )}
            <span className="text-[27px] leading-none font-semibold tracking-tight text-zinc-50 tabular-nums mt-1">
              {remainingDebtRounded.toLocaleString()}
            </span>
            <span className="text-[11px] font-medium text-zinc-400 mt-0.5">kcal left</span>
            {cumDeficitRounded > 0 && (
              <span className="text-[9.5px] font-medium text-zinc-500 tabular-nums mt-0.5">
                -{cumDeficitRounded.toLocaleString()} banked
              </span>
            )}
          </div>
        </div>
      </div>

      {/* 3 Compact KPI Cells */}
      <div className="relative grid grid-cols-3 gap-1.5 min-[360px]:gap-2">
        <div className="rounded-xl bg-[#0D0D11] border border-[#202028] px-2 min-[360px]:px-2.5 py-2 min-w-0">
          <div className="text-[10px] font-medium uppercase tracking-[0.06em] text-zinc-500 truncate">
            Fat Left
          </div>
          <div className="text-[13.5px] min-[360px]:text-[15px] font-semibold text-zinc-100 tabular-nums mt-0.5 truncate">
            {summary.fatRemainingKg.toFixed(2)} kg
          </div>
          <div
            className={`text-[9.5px] min-[360px]:text-[10px] tabular-nums mt-0.5 truncate ${
              summary.pureFatLostKg < 0
                ? 'text-rose-400'
                : summary.pureFatLostKg >= 0.005
                  ? 'text-teal-400/90'
                  : 'text-zinc-500'
            }`}
          >
            {summary.pureFatLostKg < 0
              ? `+${Math.abs(summary.pureFatLostKg).toFixed(2)} kg gained`
              : summary.pureFatLostKg >= 0.005
                ? `-${summary.pureFatLostKg.toFixed(2)} kg lost`
                : '0.00 kg lost'}
          </div>
        </div>

        <div
          className="rounded-xl bg-[#0D0D11] border border-[#202028] px-2 min-[360px]:px-2.5 py-2 min-w-0"
          title="Estimated body fat % on glycogen-depleted dry lean mass"
        >
          <div className="text-[10px] font-medium uppercase tracking-[0.06em] text-zinc-500 truncate">
            Dry BF%
          </div>
          <div className="text-[13.5px] min-[360px]:text-[15px] font-semibold text-zinc-100 tabular-nums mt-0.5 truncate">
            {summary.estBodyFatPct.toFixed(1)}%
          </div>
          <div className="text-[9.5px] min-[360px]:text-[10px] text-zinc-500 tabular-nums mt-0.5 truncate">
            Goal {config.targetBodyFatPct.toFixed(1)}%
          </div>
        </div>

        <div className="rounded-xl bg-[#0D0D11] border border-[#202028] px-2 min-[360px]:px-2.5 py-2 min-w-0">
          <div className="text-[10px] font-medium uppercase tracking-[0.06em] text-zinc-500 truncate">
            Finish
          </div>
          <div
            className={`text-[13.5px] min-[360px]:text-[15px] font-semibold tabular-nums mt-0.5 truncate ${finishValueClass}`}
          >
            {finishValue}
          </div>
          <div className="text-[9.5px] min-[360px]:text-[10px] text-zinc-500 tabular-nums mt-0.5 truncate">
            {remainingDebtRounded > 0 &&
            summary.projectedFinishDate &&
            summary.daysRemainingAtPace != null ? (
              <>
                {summary.daysRemainingAtPace}d
                <span className="hidden min-[360px]:inline"> · 7d</span> pace
              </>
            ) : (
              finishSubtext
            )}
          </div>
        </div>
      </div>

      {/* Subtle What-If Simulator Trigger Pill (44px touch target, 320px-safe) */}
      <button
        type="button"
        onClick={onOpenWhatIf}
        className="relative w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0D0D11] border border-[#23232B] hover:border-teal-500/35 text-zinc-200 flex items-center justify-between gap-2 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/70 transition-transform"
      >
        <span className="inline-flex items-center gap-2 min-w-0">
          <SlidersHorizontal className="w-3.5 h-3.5 text-teal-400 shrink-0" />
          <span className="text-xs font-semibold text-zinc-200 whitespace-nowrap">What-If</span>
          <span className="text-[11px] text-zinc-500 truncate hidden min-[360px]:inline">
            · Social dinner or extra Padel
          </span>
        </span>
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-300/90 whitespace-nowrap shrink-0">
          <span>Simulate</span>
          <ChevronRight className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
        </span>
      </button>

      {/* Optional Refeed Advisory Link to Analytics */}
      {summary.refeedAdvisoryActive && (
        <button
          type="button"
          onClick={onOpenAnalytics}
          className="relative w-full min-h-[44px] px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 flex items-center justify-between gap-2 text-left hover:bg-amber-500/15 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/70 transition-transform"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-amber-200 truncate">
                Refeed Advisory
              </div>
              <div className="text-[11px] text-amber-300/75 truncate">
                7-day fatigue signal elevated · Inspect Radar
              </div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-amber-400 shrink-0" />
        </button>
      )}

      {/* Optional 1-Tap Live TDEE Recalibration Banner */}
      {showRecalibration && (
        <div className="relative rounded-xl bg-sky-500/[0.08] border border-sky-500/25 px-3 py-2 flex items-center justify-between gap-2.5">
          <div className="flex items-start gap-2 min-w-0">
            <RefreshCw className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="text-xs font-medium text-sky-100 tabular-nums leading-snug">
                Live TDEE differs by {rawDelta > 0 ? '+' : ''}
                {Math.round(rawDelta)} kcal
              </div>
              <div className="text-[11px] text-sky-300/80 tabular-nums leading-snug mt-0.5">
                Recalibrate {suggestedAdj > 0 ? '+' : ''}
                {suggestedAdj} kcal (base {config.baseBurnKcal} →{' '}
                {config.baseBurnKcal + suggestedAdj})
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleApplyClick}
            className="min-h-[44px] px-3.5 rounded-xl bg-sky-500 hover:bg-sky-400 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/70 text-zinc-950 font-semibold text-xs whitespace-nowrap shrink-0 transition-transform"
          >
            Apply
          </button>
        </div>
      )}

      {/* Clean Post-Recalibration Confirmation (once prompt dismisses) */}
      {!showRecalibration && appliedBaseBurn !== null && appliedBaseBurn === config.baseBurnKcal && (
        <div
          role="status"
          className="relative rounded-xl bg-emerald-500/10 border border-emerald-500/25 px-3 py-2 flex items-center gap-2 text-xs text-emerald-200 tabular-nums"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="truncate">
            Base burn recalibrated to {config.baseBurnKcal.toLocaleString()} kcal
          </span>
        </div>
      )}
    </section>
  );
}
