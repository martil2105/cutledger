import type { JSX } from 'react';
import { motion } from 'framer-motion';
import { Calendar, SlidersHorizontal } from 'lucide-react';
import type { CutSummary, UserConfig } from '../types';
import { formatShortDate } from '../utils/dates';
import { AmbientGlow } from '../ui/AmbientGlow';
import { AnimatedNumber } from '../ui/AnimatedNumber';
import { CARD_REVEAL_VIEWPORT, useMotionPresets } from '../ui/motion';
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
  onOpenWhatIf: () => void;
}

function formatPhaseName(phase: CutSummary['currentPhase']): string {
  if (phase === 'sprint') return 'Sprint';
  if (phase === 'refeed') return 'Refeed';
  return 'Moderate';
}

const formatSignedDeficitKcal = (v: number): string => {
  const rounded = Math.round(v);
  if (rounded < 0) return `+${Math.abs(rounded).toLocaleString()} kcal`;
  if (rounded === 0) return '0 kcal';
  return `-${rounded.toLocaleString()} kcal`;
};

const formatSignedWeightKg = (v: number): string => {
  const rounded = Math.round(v * 10) / 10;
  if (Object.is(rounded, -0) || rounded === 0) return '0.0 kg';
  return `${rounded > 0 ? '+' : ''}${rounded.toFixed(1)} kg`;
};

const formatTdeeKcal = (v: number): string => `${Math.round(v).toLocaleString()} kcal`;

export function AnalyticsTab({
  config,
  summary,
  onApplyRecalibration,
  onOpenWhatIf,
}: AnalyticsTabProps): JSX.Element {
  const { snappy, smooth, tap, cardInitial, cardWhileInView } = useMotionPresets();
  const isFreshEmpty = summary.days.length === 0 && summary.closedDaysCount === 0;

  const rolling7d = summary.rolling7dDeficitKcal;
  const rounded7d = rolling7d !== null ? Math.round(rolling7d) : null;

  const sevenDayLabel =
    rounded7d !== null && rounded7d < 0
      ? '7d Surplus'
      : rounded7d === 0
        ? '7d Balance'
        : '7d Deficit';

  const sevenDayColor =
    rounded7d === null
      ? 'text-[#78716C]'
      : rounded7d < 0
        ? 'text-[#96463B]'
        : rounded7d === 0
          ? 'text-[#8F6334]'
          : 'text-[#2F5445]';

  const weightGapColor =
    summary.latestWeightVsPredictedKg === null
      ? 'text-[#78716C]'
      : summary.latestWeightVsPredictedKg > 0.25
        ? 'text-[#8F6334]'
        : summary.latestWeightVsPredictedKg < -0.25
          ? 'text-[#2F5445]'
          : 'text-[#3B596E]';

  const liveTdeeValue =
    summary.recalibration.unlocked && summary.recalibration.liveTdeeKcal !== null
      ? summary.recalibration.liveTdeeKcal
      : null;

  const liveTdeeFallback = !summary.recalibration.unlocked
    ? `Day ${Math.max(0, Math.min(summary.recalibration.currentCutDay, 14))}/14`
    : 'Pending';

  return (
    <div className="relative">
      <AmbientGlow phase={summary.currentPhase} />

      <div className="relative z-10 space-y-4 pb-4">
        {/* Frosted-Glass Nordic Sticky Top Header */}
        <header className="sticky top-0 z-20 -mx-4 px-4 py-2.5 backdrop-blur-xl bg-[#F6F5F1]/82 border-b border-[#1C1917]/[0.07] flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="text-lg font-semibold tracking-tight text-[#1C1917] leading-tight truncate">
              Analytics
            </h1>
            <p className="text-[11px] text-[#78716C] mt-0.5 tabular-nums truncate">
              Day {Math.max(1, summary.currentCutDay)} · {formatPhaseName(summary.currentPhase)} ·{' '}
              {summary.closedDaysCount} closed
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!isFreshEmpty && summary.projectedFinishDate && (
              <div className="hidden min-[370px]:inline-flex items-center gap-1 rounded-full revolut-pill-well px-2.5 py-1.5 text-[11px] font-medium text-[#57534E] tabular-nums whitespace-nowrap">
                <Calendar className="w-3 h-3 text-[#4A6B82] shrink-0" />
                <span>{formatShortDate(summary.projectedFinishDate)}</span>
              </div>
            )}

            <motion.button
              type="button"
              onClick={onOpenWhatIf}
              whileTap={tap}
              transition={snappy}
              aria-label="Open What-If Simulator"
              className="min-h-[44px] px-3.5 rounded-full revolut-pill-well text-[#1C1917] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-white whitespace-nowrap"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#4A6B82] shrink-0" />
              <span>What-If</span>
            </motion.button>
          </div>
        </header>

        {/* Quiet Minimal Empty Note OR Compact Nordic KPI Strip */}
        {isFreshEmpty ? (
          <motion.div
            initial={cardInitial}
            whileInView={cardWhileInView}
            viewport={CARD_REVEAL_VIEWPORT}
            transition={smooth}
            className="revolut-tile px-4 py-3 text-xs text-[#57534E] leading-relaxed"
          >
            Log Day 1 on Today to populate your physiological telemetry. Your planned phase curve
            is previewed below.
          </motion.div>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            <div className="revolut-tile px-2.5 py-2.5 min-[360px]:px-3 min-[360px]:py-3 min-w-0">
              <div className="text-[9.5px] min-[360px]:text-[10px] uppercase tracking-wider text-[#78716C] font-medium truncate">
                {sevenDayLabel}
              </div>
              <div
                className={`text-[12.5px] min-[360px]:text-[13.5px] font-semibold tabular-nums mt-1 truncate ${sevenDayColor}`}
              >
                {rolling7d !== null ? (
                  <AnimatedNumber value={rolling7d} format={formatSignedDeficitKcal} />
                ) : (
                  '—'
                )}
              </div>
            </div>

            <div className="revolut-tile px-2.5 py-2.5 min-[360px]:px-3 min-[360px]:py-3 min-w-0">
              <div className="text-[9.5px] min-[360px]:text-[10px] uppercase tracking-wider text-[#78716C] font-medium truncate">
                vs Curve
              </div>
              <div
                className={`text-[12.5px] min-[360px]:text-[13.5px] font-semibold tabular-nums mt-1 truncate ${weightGapColor}`}
              >
                {summary.latestWeightVsPredictedKg !== null ? (
                  <AnimatedNumber
                    value={summary.latestWeightVsPredictedKg}
                    format={formatSignedWeightKg}
                  />
                ) : (
                  '—'
                )}
              </div>
            </div>

            <div className="revolut-tile px-2.5 py-2.5 min-[360px]:px-3 min-[360px]:py-3 min-w-0">
              <div className="text-[9.5px] min-[360px]:text-[10px] uppercase tracking-wider text-[#78716C] font-medium truncate">
                Live TDEE
              </div>
              <div className="text-[12.5px] min-[360px]:text-[13.5px] font-semibold text-[#3B596E] tabular-nums mt-1 truncate">
                {liveTdeeValue !== null ? (
                  <AnimatedNumber value={liveTdeeValue} format={formatTdeeKcal} />
                ) : (
                  liveTdeeFallback
                )}
              </div>
            </div>
          </div>
        )}

        {/* Cut Intelligence Insight Strip (Weekly Pace Gauge + 24h Hunger Lag Detector) */}
        <CutIntelligenceStrip intelligence={summary.cutIntelligence} isFreshEmpty={isFreshEmpty} />

        {/* 5 Vertically Stacked Scandinavian Light Telemetry Charts */}
        <CalorieDebtChart config={config} summary={summary} />
        <WeightWhooshChart config={config} summary={summary} />
        <DietFatigueChart summary={summary} />
        <LiveTdeeChart
          config={config}
          summary={summary}
          onApplyRecalibration={onApplyRecalibration}
        />
        <DailyDeficitStrip summary={summary} />
      </div>
    </div>
  );
}
