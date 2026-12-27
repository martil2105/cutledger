import type { JSX } from 'react';
import { Calendar, SlidersHorizontal, Sparkles } from 'lucide-react';
import type { CutSummary, UserConfig } from '../types';
import { formatShortDate } from '../utils/dates';
import { CutIntelligenceStrip } from './CutIntelligenceStrip';
import { CalorieDebtChart } from './charts/CalorieDebtChart';
import { WeightWhooshChart } from './charts/WeightWhooshChart';
import { DietFatigueChart } from './charts/DietFatigueChart';
import { LiveTdeeChart } from './charts/LiveTdeeChart';
import { DailyDeficitStrip } from './charts/DailyDeficitStrip';

export interface AnalyticsTabProps {
  config: UserConfig;
  summary: CutSummary;
  onApplyRecalibration: () => void;
  onLoadDemo: () => void;
  onOpenWhatIf: () => void;
}

function formatPhaseName(phase: CutSummary['currentPhase']): string {
  if (phase === 'sprint') return 'Sprint';
  if (phase === 'refeed') return 'Refeed';
  return 'Moderate';
}

export function AnalyticsTab({
  config,
  summary,
  onApplyRecalibration,
  onLoadDemo,
  onOpenWhatIf,
}: AnalyticsTabProps): JSX.Element {
  const isFreshEmpty = summary.days.length === 0 && summary.closedDaysCount === 0;
  const safeLoadDemo = isFreshEmpty ? onLoadDemo : undefined;

  const rolling7d = summary.rolling7dDeficitKcal;
  const rounded7d = rolling7d !== null ? Math.round(rolling7d) : null;

  const sevenDayLabel =
    rounded7d !== null && rounded7d < 0
      ? '7d Surplus'
      : rounded7d === 0
        ? '7d Balance'
        : '7d Deficit';

  const sevenDayDisplay =
    rounded7d === null
      ? '—'
      : rounded7d < 0
        ? `+${Math.abs(rounded7d).toLocaleString()} kcal`
        : rounded7d === 0
          ? '0 kcal'
          : `-${rounded7d.toLocaleString()} kcal`;

  const sevenDayColor =
    rounded7d === null
      ? 'text-zinc-400'
      : rounded7d < 0
        ? 'text-rose-400'
        : rounded7d === 0
          ? 'text-amber-400'
          : 'text-teal-400';

  const weightGapDisplay =
    summary.latestWeightVsPredictedKg !== null
      ? `${summary.latestWeightVsPredictedKg > 0 ? '+' : ''}${summary.latestWeightVsPredictedKg.toFixed(1)} kg`
      : '—';

  const weightGapColor =
    summary.latestWeightVsPredictedKg === null
      ? 'text-zinc-400'
      : summary.latestWeightVsPredictedKg > 0.25
        ? 'text-amber-400'
        : summary.latestWeightVsPredictedKg < -0.25
          ? 'text-teal-400'
          : 'text-sky-400';

  const liveTdeeDisplay = !summary.recalibration.unlocked
    ? `Day ${Math.max(0, Math.min(summary.recalibration.currentCutDay, 14))}/14`
    : summary.recalibration.liveTdeeKcal !== null
      ? `${Math.round(summary.recalibration.liveTdeeKcal).toLocaleString()} kcal`
      : 'Pending';

  return (
    <div className="space-y-4 pb-4">
      {/* Frosted-Glass Sticky Top Header */}
      <header className="sticky top-0 z-20 -mx-4 px-4 py-2.5 backdrop-blur-md bg-[#09090B]/80 border-b border-[#23232B]/60 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-lg font-semibold tracking-tight text-zinc-100 leading-tight truncate">
            Analytics
          </h1>
          <p className="text-[11px] text-zinc-400 mt-0.5 tabular-nums truncate">
            Day {Math.max(1, summary.currentCutDay)} · {formatPhaseName(summary.currentPhase)} ·{' '}
            {summary.closedDaysCount} closed
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!isFreshEmpty && summary.projectedFinishDate && (
            <div className="hidden min-[370px]:inline-flex items-center gap-1 rounded-full bg-[#121216] border border-[#23232B] px-2.5 py-1.5 text-[11px] font-medium text-zinc-300 tabular-nums whitespace-nowrap">
              <Calendar className="w-3 h-3 text-sky-400 shrink-0" />
              <span>{formatShortDate(summary.projectedFinishDate)}</span>
            </div>
          )}

          <button
            type="button"
            onClick={onOpenWhatIf}
            aria-label="Open What-If Simulator"
            className="min-h-[44px] px-3 rounded-xl bg-sky-500/12 hover:bg-sky-500/20 border border-sky-500/30 text-sky-300 text-xs font-semibold inline-flex items-center gap-1.5 active:scale-[0.97] transition-transform whitespace-nowrap"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
            <span>What-If</span>
          </button>
        </div>
      </header>

      {/* Fresh Day 1 Empty State Callout OR Compact Telemetry Strip */}
      {isFreshEmpty ? (
        <div className="rounded-2xl bg-[#121216] border border-[#23232B] p-4 flex flex-col min-[360px]:flex-row min-[360px]:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-100">
              <Sparkles className="w-3.5 h-3.5 text-teal-400 shrink-0" />
              <span>Day 1 Baseline Ready</span>
            </div>
            <p className="text-xs text-zinc-400 mt-1 leading-snug">
              Your planned burndown curve is live below. Log Day 1 or load the 21-day demo to
              inspect all 5 telemetry charts.
            </p>
          </div>
          <button
            type="button"
            onClick={onLoadDemo}
            className="shrink-0 min-h-[44px] rounded-xl bg-teal-500/15 hover:bg-teal-500/25 border border-teal-500/30 px-3.5 py-2 text-xs font-semibold text-teal-300 active:scale-[0.97] transition-transform whitespace-nowrap"
          >
            Preview Demo
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-1.5 min-[360px]:gap-2">
          <div className="rounded-xl bg-[#121216] border border-[#23232B] px-2 py-2 min-[360px]:px-2.5 min-[360px]:py-2.5 min-w-0">
            <div className="text-[9.5px] min-[360px]:text-[10px] uppercase tracking-wider text-zinc-500 font-medium truncate">
              {sevenDayLabel}
            </div>
            <div
              className={`text-[12px] min-[360px]:text-[13px] font-semibold tabular-nums mt-0.5 truncate ${sevenDayColor}`}
            >
              {sevenDayDisplay}
            </div>
          </div>

          <div className="rounded-xl bg-[#121216] border border-[#23232B] px-2 py-2 min-[360px]:px-2.5 min-[360px]:py-2.5 min-w-0">
            <div className="text-[9.5px] min-[360px]:text-[10px] uppercase tracking-wider text-zinc-500 font-medium truncate">
              vs Curve
            </div>
            <div
              className={`text-[12px] min-[360px]:text-[13px] font-semibold tabular-nums mt-0.5 truncate ${weightGapColor}`}
            >
              {weightGapDisplay}
            </div>
          </div>

          <div className="rounded-xl bg-[#121216] border border-[#23232B] px-2 py-2 min-[360px]:px-2.5 min-[360px]:py-2.5 min-w-0">
            <div className="text-[9.5px] min-[360px]:text-[10px] uppercase tracking-wider text-zinc-500 font-medium truncate">
              Live TDEE
            </div>
            <div className="text-[12px] min-[360px]:text-[13px] font-semibold text-sky-400 tabular-nums mt-0.5 truncate">
              {liveTdeeDisplay}
            </div>
          </div>
        </div>
      )}

      {/* Cut Intelligence Insight Strip (Weekly Pace Gauge + 24h Hunger Lag Detector) */}
      <CutIntelligenceStrip intelligence={summary.cutIntelligence} isFreshEmpty={isFreshEmpty} />

      {/* 5 Vertically Stacked Telemetry Chart Cards */}
      <CalorieDebtChart config={config} summary={summary} />
      <WeightWhooshChart config={config} summary={summary} onLoadDemo={safeLoadDemo} />
      <DietFatigueChart summary={summary} onLoadDemo={safeLoadDemo} />
      <LiveTdeeChart
        config={config}
        summary={summary}
        onApplyRecalibration={onApplyRecalibration}
      />
      <DailyDeficitStrip summary={summary} onLoadDemo={safeLoadDemo} />
    </div>
  );
}
