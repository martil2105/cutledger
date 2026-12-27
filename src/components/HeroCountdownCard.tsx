import type { JSX } from 'react';
import { AlertTriangle, ChevronRight, Flame, RefreshCw } from 'lucide-react';
import type { CutPhase, CutSummary, UserConfig } from '../types';
import { formatShortDate } from '../utils/dates';

export interface HeroCountdownCardProps {
  config: UserConfig;
  summary: CutSummary;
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

  if (phase === 'sprint') {
    const label =
      isAuto && cutDay <= config.phases.sprintDays
        ? `Sprint · Day ${cutDay}/${config.phases.sprintDays}`
        : `Sprint · Day ${cutDay}`;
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
        : `Refeed · Day ${cutDay}`;
    return {
      label,
      pillClass: 'bg-amber-500/12 text-amber-300 border-amber-500/25',
      dotClass: 'bg-amber-400',
    };
  }

  return {
    label: `Moderate · Day ${cutDay}`,
    pillClass: 'bg-sky-500/12 text-sky-300 border-sky-500/25',
    dotClass: 'bg-sky-400',
  };
}

export function HeroCountdownCard({
  config,
  summary,
  onApplyRecalibration,
  onOpenAnalytics,
}: HeroCountdownCardProps): JSX.Element {
  const phaseBadge = getPhaseBadgeStyle(config, summary);

  const rawPct = Number.isFinite(summary.debtProgressPct) ? summary.debtProgressPct : 0;
  const clampedPct = Math.max(0, Math.min(100, rawPct));

  const radius = 76;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clampedPct / 100);

  const remainingDebtRounded = Math.max(0, Math.round(summary.remainingDebtKcal));
  const cumDeficitRounded = Math.round(summary.cumDeficitKcal);

  const finishValue =
    remainingDebtRounded <= 0
      ? 'Cleared'
      : summary.projectedFinishDate
        ? formatShortDate(summary.projectedFinishDate)
        : 'Log Day 1';

  const finishSubtext =
    remainingDebtRounded <= 0
      ? 'Goal reached'
      : summary.projectedFinishDate
        ? summary.daysRemainingAtPace != null
          ? `${summary.daysRemainingAtPace}d · 7d pace`
          : '7d pace'
        : 'No pace yet';

  const showRecalibration =
    summary.recalibration.shouldPrompt &&
    summary.recalibration.rawDeltaKcal !== null &&
    summary.recalibration.suggestedAdjustmentKcal !== null;

  const rawDelta = summary.recalibration.rawDeltaKcal ?? 0;
  const suggestedAdj = summary.recalibration.suggestedAdjustmentKcal ?? 0;

  return (
    <section className="card-surface rounded-2xl p-4 space-y-3.5 relative overflow-hidden">
      {/* Subtle OLED ambient glow behind progress ring */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-12 left-1/2 -translate-x-1/2 w-56 h-56 rounded-full bg-teal-500/[0.06] blur-3xl"
      />

      {/* Top Pills Row: Phase Badge + Protein Streak */}
      <div className="relative flex flex-wrap items-center justify-between gap-2">
        <div
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-medium tabular-nums ${phaseBadge.pillClass}`}
        >
          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${phaseBadge.dotClass}`} />
          <span className="whitespace-nowrap">{phaseBadge.label}</span>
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

      {/* Circular SVG Progress Ring + Remaining Calorie Debt */}
      <div className="relative flex items-center justify-center py-0.5">
        <div className="relative w-[172px] h-[172px] flex items-center justify-center">
          <svg
            viewBox="0 0 180 180"
            className="w-full h-full"
            role="img"
            aria-label={`Calorie debt progress: ${clampedPct.toFixed(1)}% cleared, ${remainingDebtRounded.toLocaleString()} kcal left`}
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
              stroke="#1C1C24"
              strokeWidth="9"
            />

            {/* Subtle Inner Hairline */}
            <circle
              cx="90"
              cy="90"
              r={radius - 9}
              fill="none"
              stroke="#23232B"
              strokeWidth="0.75"
              strokeOpacity="0.65"
            />

            {/* Active Progress Arc */}
            {clampedPct > 0.05 && (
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
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4">
            <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-teal-400 tabular-nums">
              {clampedPct.toFixed(1)}% cleared
            </span>
            <span className="text-[31px] leading-none font-semibold tracking-tight text-zinc-50 tabular-nums mt-1.5">
              {remainingDebtRounded.toLocaleString()}
            </span>
            <span className="text-xs font-medium text-zinc-400 mt-1">kcal left</span>
            {cumDeficitRounded !== 0 && (
              <span className="text-[10px] font-medium text-zinc-500 tabular-nums mt-1">
                {cumDeficitRounded > 0
                  ? `${cumDeficitRounded.toLocaleString()} banked`
                  : `+${Math.abs(cumDeficitRounded).toLocaleString()} added`}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* 3 Compact KPI Cells */}
      <div className="relative grid grid-cols-3 gap-2">
        <div className="rounded-xl bg-[#0D0D11] border border-[#202028] px-2.5 py-2.5 min-w-0">
          <div className="text-[10px] font-medium uppercase tracking-[0.06em] text-zinc-500 truncate">
            Fat Left
          </div>
          <div className="text-[15px] font-semibold text-zinc-100 tabular-nums mt-0.5 truncate">
            {summary.fatRemainingKg.toFixed(2)} kg
          </div>
          <div className="text-[10px] text-zinc-500 tabular-nums mt-0.5 truncate">
            {summary.pureFatLostKg >= 0.005
              ? `-${summary.pureFatLostKg.toFixed(2)} kg lost`
              : '0.00 kg lost'}
          </div>
        </div>

        <div className="rounded-xl bg-[#0D0D11] border border-[#202028] px-2.5 py-2.5 min-w-0">
          <div className="text-[10px] font-medium uppercase tracking-[0.06em] text-zinc-500 truncate">
            Est. BF%
          </div>
          <div className="text-[15px] font-semibold text-zinc-100 tabular-nums mt-0.5 truncate">
            {summary.estBodyFatPct.toFixed(1)}%
          </div>
          <div className="text-[10px] text-zinc-500 tabular-nums mt-0.5 truncate">
            Goal {config.targetBodyFatPct.toFixed(1)}%
          </div>
        </div>

        <div className="rounded-xl bg-[#0D0D11] border border-[#202028] px-2.5 py-2.5 min-w-0">
          <div className="text-[10px] font-medium uppercase tracking-[0.06em] text-zinc-500 truncate">
            Finish
          </div>
          <div
            className={`text-[15px] font-semibold tabular-nums mt-0.5 truncate ${
              summary.projectedFinishDate || remainingDebtRounded <= 0
                ? 'text-sky-300'
                : 'text-zinc-300'
            }`}
          >
            {finishValue}
          </div>
          <div className="text-[10px] text-zinc-500 tabular-nums mt-0.5 truncate">
            {finishSubtext}
          </div>
        </div>
      </div>

      {/* Optional Refeed Advisory Link to Analytics */}
      {summary.refeedAdvisoryActive && (
        <button
          type="button"
          onClick={onOpenAnalytics}
          className="relative w-full min-h-[44px] px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 flex items-center justify-between gap-2 text-left hover:bg-amber-500/15 active:scale-[0.99] transition"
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
        <div className="relative rounded-xl bg-sky-500/[0.08] border border-sky-500/25 px-3 py-2.5 flex items-center justify-between gap-2.5">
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
            onClick={onApplyRecalibration}
            className="min-h-[44px] px-3.5 rounded-xl bg-sky-500 hover:bg-sky-400 active:scale-[0.97] text-zinc-950 font-semibold text-xs whitespace-nowrap shrink-0 transition"
          >
            Apply
          </button>
        </div>
      )}
    </section>
  );
}
