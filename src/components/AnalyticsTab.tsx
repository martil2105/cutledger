import type { JSX } from 'react';
import { Calendar, Play, Sparkles } from 'lucide-react';
import type { CutSummary, UserConfig } from '../types';
import { formatShortDate } from '../utils/dates';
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
}: AnalyticsTabProps): JSX.Element {
  const isFreshEmpty = summary.days.length === 0 && summary.closedDaysCount === 0;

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
    <div className="space-y-4">
      {/* Header Bar */}
      <header className="flex items-start justify-between gap-3 pt-1">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-zinc-100">Analytics</h1>
          <p className="text-xs text-zinc-400 mt-0.5 tabular-nums">
            Day {Math.max(1, summary.currentCutDay)} · {formatPhaseName(summary.currentPhase)} ·{' '}
            {summary.closedDaysCount} closed day{summary.closedDaysCount === 1 ? '' : 's'}
          </p>
        </div>

        {isFreshEmpty ? (
          <button
            type="button"
            onClick={onLoadDemo}
            className="shrink-0 min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-teal-500/15 hover:bg-teal-500/25 border border-teal-500/30 px-3.5 py-2 text-xs font-semibold text-teal-300 transition active:scale-[0.98]"
          >
            <Play className="w-3.5 h-3.5" />
            21d Demo
          </button>
        ) : summary.projectedFinishDate ? (
          <div className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-[#121216] border border-[#23232B] px-3 py-1.5 text-[11px] font-medium text-zinc-300 tabular-nums">
            <Calendar className="w-3.5 h-3.5 text-sky-400" />
            <span>Est. {formatShortDate(summary.projectedFinishDate)}</span>
          </div>
        ) : null}
      </header>

      {/* Fresh Day 1 Empty State Callout OR Compact Telemetry Strip */}
      {isFreshEmpty ? (
        <div className="rounded-2xl bg-[#121216] border border-[#23232B] p-4 flex items-center justify-between gap-3">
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
            className="shrink-0 min-h-[44px] rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-[#2A2A35] px-3 py-2 text-xs font-medium text-zinc-100 transition active:scale-[0.98] whitespace-nowrap"
          >
            Preview Demo
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-xl bg-[#121216] border border-[#23232B] px-2.5 py-2.5 min-w-0">
            <div className="text-[10px] uppercase tracking-wider text-zinc-500 font-medium">
              7d Deficit
            </div>
            <div className="text-[13px] font-semibold text-teal-400 tabular-nums mt-0.5 truncate">
              {summary.rolling7dDeficitKcal !== null
                ? `${Math.round(summary.rolling7dDeficitKcal).toLocaleString()} kcal`
                : '—'}
            </div>
          </div>

          <div className="rounded-xl bg-[#121216] border border-[#23232B] px-2.5 py-2.5 min-w-0">
            <div className="text-[10px] uppercase tracking-wider text-zinc-500 font-medium">
              vs Curve
            </div>
            <div
              className={`text-[13px] font-semibold tabular-nums mt-0.5 truncate ${weightGapColor}`}
            >
              {weightGapDisplay}
            </div>
          </div>

          <div className="rounded-xl bg-[#121216] border border-[#23232B] px-2.5 py-2.5 min-w-0">
            <div className="text-[10px] uppercase tracking-wider text-zinc-500 font-medium">
              Live TDEE
            </div>
            <div className="text-[13px] font-semibold text-sky-400 tabular-nums mt-0.5 truncate">
              {liveTdeeDisplay}
            </div>
          </div>
        </div>
      )}

      {/* 5 Vertically Stacked Telemetry Chart Cards */}
      <CalorieDebtChart config={config} summary={summary} />
      <WeightWhooshChart config={config} summary={summary} onLoadDemo={onLoadDemo} />
      <DietFatigueChart summary={summary} onLoadDemo={onLoadDemo} />
      <LiveTdeeChart
        config={config}
        summary={summary}
        onApplyRecalibration={onApplyRecalibration}
      />
      <DailyDeficitStrip summary={summary} onLoadDemo={onLoadDemo} />
    </div>
  );
}
