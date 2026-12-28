import { useEffect, useMemo, useState } from 'react';
import type { JSX } from 'react';
import { motion } from 'framer-motion';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, AlertTriangle, CheckCircle2, Lock, RefreshCw } from 'lucide-react';
import type { CutSummary, UserConfig } from '../../types';
import { formatShortDate } from '../../utils/dates';
import { AnimatedNumber } from '../../ui/AnimatedNumber';
import { CARD_REVEAL_VIEWPORT, useMotionPresets } from '../../ui/motion';

export interface LiveTdeeChartProps {
  config: UserConfig;
  summary: CutSummary;
  onApplyRecalibration: () => void;
}

interface TdeeChartPoint {
  cutDay: number;
  date: string;
  liveTdeeKcal: number | null;
  estBurnKcal: number | null;
  deltaKcal: number | null;
}

interface TooltipPayloadItem {
  payload?: TdeeChartPoint;
}

function buildDayTicks(minDay: number, maxDay: number): number[] {
  const span = maxDay - minDay;
  if (span <= 0) return [minDay];
  let step = 1;
  if (span <= 7) step = 1;
  else if (span <= 14) step = 2;
  else if (span <= 28) step = 5;
  else step = Math.ceil(span / 5);

  const ticks: number[] = [minDay];
  for (let d = minDay + step; d < maxDay; d += step) {
    ticks.push(d);
  }
  const last = ticks[ticks.length - 1];
  if (maxDay - last < step * 0.5 && ticks.length > 1) {
    ticks[ticks.length - 1] = maxDay;
  } else if (last !== maxDay) {
    ticks.push(maxDay);
  }
  return ticks;
}

function TdeeTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: ReadonlyArray<TooltipPayloadItem>;
}): JSX.Element | null {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0]?.payload;
  if (!pt) return null;

  const deltaColor =
    pt.deltaKcal === null
      ? 'text-[#78716C]'
      : Math.abs(pt.deltaKcal) >= 150
        ? 'text-[#8F6334]'
        : 'text-[#2F5445]';

  return (
    <div className="revolut-tooltip px-3 py-2.5 text-xs min-w-[144px] max-w-[220px]">
      <div className="font-semibold text-[#1C1917] tabular-nums mb-1.5 pb-1 border-b border-[#1C1917]/[0.08] whitespace-nowrap">
        Day {pt.cutDay} · {formatShortDate(pt.date)}
      </div>
      <div className="space-y-1 tabular-nums">
        {pt.liveTdeeKcal !== null && (
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-1.5 text-[#57534E]">
              <span className="w-2.5 h-0.5 rounded-full bg-[#4A6B82]" />
              Live TDEE (14d)
            </span>
            <span className="font-semibold text-[#3B596E]">
              {Math.round(pt.liveTdeeKcal).toLocaleString()} kcal
            </span>
          </div>
        )}
        {pt.estBurnKcal !== null && (
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-1.5 text-[#78716C]">
              <span className="w-2.5 border-t border-dashed border-[#3F6A58]" />
              Formula Burn
            </span>
            <span className="text-[#2F5445] font-medium">
              {Math.round(pt.estBurnKcal).toLocaleString()} kcal
            </span>
          </div>
        )}
        {pt.deltaKcal !== null && (
          <div className="flex items-center justify-between gap-3 pt-1 mt-1 border-t border-[#1C1917]/[0.08]">
            <span className="text-[#78716C]">Divergence</span>
            <span className={`font-semibold ${deltaColor}`}>
              {pt.deltaKcal > 0 ? '+' : ''}
              {Math.round(pt.deltaKcal)} kcal
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

export function LiveTdeeChart({
  config,
  summary,
  onApplyRecalibration,
}: LiveTdeeChartProps): JSX.Element {
  const { snappy, smooth, tap, cardInitial, cardWhileInView } = useMotionPresets();
  const { recalibration } = summary;
  const [hasAppliedRecalibration, setHasAppliedRecalibration] = useState(false);

  useEffect(() => {
    setHasAppliedRecalibration(false);
  }, [recalibration.unlocked, summary.days.length, summary.todayDate]);

  const { data, minDay, maxDay, xTicks, yDomain } = useMemo(() => {
    const unlockedDays = summary.days
      .filter(
        (d) =>
          (d.liveTdeeUnlocked || d.cutDay >= recalibration.unlockDay) &&
          (d.liveTdeeKcal !== null || d.rolling14dAvgEstBurnKcal !== null)
      )
      .sort((a, b) => a.cutDay - b.cutDay);

    const pts: TdeeChartPoint[] = unlockedDays.map((d) => ({
      cutDay: d.cutDay,
      date: d.date,
      liveTdeeKcal: d.liveTdeeKcal,
      estBurnKcal: d.rolling14dAvgEstBurnKcal,
      deltaKcal: d.liveTdeeDeltaKcal,
    }));

    const vals: number[] = [];
    for (const p of pts) {
      if (p.liveTdeeKcal !== null) vals.push(p.liveTdeeKcal);
      if (p.estBurnKcal !== null) vals.push(p.estBurnKcal);
    }

    const rawMin = vals.length > 0 ? Math.min(...vals) : 1800;
    const rawMax = vals.length > 0 ? Math.max(...vals) : 2800;
    const yMin = Math.max(0, Math.floor((rawMin - 150) / 100) * 100);
    const yMax = Math.ceil((rawMax + 150) / 100) * 100;

    const firstDay = pts.length > 0 ? pts[0].cutDay : recalibration.unlockDay;
    const lastDay = pts.length > 0 ? pts[pts.length - 1].cutDay : recalibration.unlockDay;

    return {
      data: pts,
      minDay: firstDay,
      maxDay: lastDay,
      xTicks: buildDayTicks(firstDay, lastDay),
      yDomain: [yMin, yMax] as [number, number],
    };
  }, [recalibration.unlockDay, summary.days]);

  const lockTarget = Math.max(1, recalibration.unlockDay - 1);
  const clampedDay = Math.max(0, Math.min(recalibration.currentCutDay, lockTarget));
  const daysUntilUnlock = Math.max(0, recalibration.unlockDay - recalibration.currentCutDay);
  const lockProgressPct = Math.round((clampedDay / Math.max(1, recalibration.unlockDay)) * 100);

  const handleRecalibrateClick = () => {
    onApplyRecalibration();
    setHasAppliedRecalibration(true);
  };

  const takeaway = useMemo(() => {
    if (!recalibration.unlocked) {
      return <>Phase-Switch Lock active · Adaptive TDEE unlocks Day {recalibration.unlockDay}</>;
    }
    if (
      recalibration.liveTdeeKcal !== null &&
      recalibration.avgEstBurnKcal !== null &&
      recalibration.rawDeltaKcal !== null
    ) {
      const sign = recalibration.rawDeltaKcal >= 0 ? '+' : '';
      return (
        <>
          vs.{' '}
          <span className="text-[#2F5445] font-medium tabular-nums">
            {Math.round(recalibration.avgEstBurnKcal).toLocaleString()}
          </span>{' '}
          formula ({sign}
          {Math.round(recalibration.rawDeltaKcal)} kcal)
        </>
      );
    }
    return `Unlocked on Day ${recalibration.unlockDay} · Needs ≥10 closed days & 7d weigh-in span`;
  }, [recalibration]);

  const domainX: [number, number] =
    minDay === maxDay ? [minDay - 0.5, maxDay + 0.5] : [minDay, maxDay];

  const suggestedAdj = recalibration.suggestedAdjustmentKcal;
  const rawDelta = recalibration.rawDeltaKcal;
  const showRecalibrateCta =
    recalibration.shouldPrompt &&
    suggestedAdj !== null &&
    rawDelta !== null &&
    !hasAppliedRecalibration;

  return (
    <motion.section
      initial={cardInitial}
      whileInView={cardWhileInView}
      viewport={CARD_REVEAL_VIEWPORT}
      transition={smooth}
      aria-label="Back-Calculated Live TDEE Curve"
      className="revolut-card p-4 min-[360px]:p-5"
    >
      {/* Headline KPI Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Activity className="w-3.5 h-3.5 text-[#4A6B82] shrink-0" />
          <h2 className="text-[13px] font-medium text-[#57534E] truncate">Live TDEE Curve</h2>
        </div>

        {!recalibration.unlocked ? (
          <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-[#1C1917]/[0.05] border border-[#1C1917]/[0.09] px-2.5 py-0.5 text-[11px] font-semibold text-[#57534E] tabular-nums whitespace-nowrap">
            <Lock className="w-3 h-3 text-[#B07D48] shrink-0" />
            Locked
          </span>
        ) : (
          <span className="shrink-0 rounded-full bg-[#4A6B82]/[0.10] border border-[#4A6B82]/25 px-2.5 py-0.5 text-[11px] font-semibold text-[#3B596E] tabular-nums whitespace-nowrap">
            Base {config.baseBurnKcal.toLocaleString()}
          </span>
        )}
      </div>

      <div className="mt-1.5 flex items-baseline gap-1.5 flex-wrap tabular-nums">
        {!recalibration.unlocked ? (
          <>
            <span className="text-[24px] leading-tight font-bold tracking-[-0.02em] text-[#1C1917]">
              Day {clampedDay} / {lockTarget}
            </span>
            <span className="text-xs font-medium text-[#78716C]">phase lock</span>
          </>
        ) : recalibration.liveTdeeKcal !== null ? (
          <>
            <span className="text-[24px] leading-tight font-bold tracking-[-0.02em] text-[#1C1917]">
              <AnimatedNumber value={Math.round(recalibration.liveTdeeKcal)} />
            </span>
            <span className="text-xs font-medium text-[#78716C]">kcal Live TDEE</span>
          </>
        ) : (
          <span className="text-[24px] leading-tight font-bold tracking-[-0.02em] text-[#78716C]">
            Pending
          </span>
        )}
      </div>
      <p className="text-[12.5px] leading-snug text-[#57534E] mt-1">{takeaway}</p>

      {!recalibration.unlocked ? (
        <div className="mt-3.5 revolut-tile p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-[#B07D48]/[0.14] border border-[#B07D48]/25 flex items-center justify-center shrink-0">
                <Lock className="w-4 h-4 text-[#8F6334]" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#1C1917]">
                  Phase-Switch Lock Active (Unlocks Day {recalibration.unlockDay})
                </div>
                <div className="text-[11px] text-[#57534E] tabular-nums">
                  Progress: Day {clampedDay} / {lockTarget} ·{' '}
                  {daysUntilUnlock === 1 ? 'Unlocks tomorrow' : `${daysUntilUnlock}d until unlock`}
                </div>
              </div>
            </div>
          </div>

          <div
            className="mt-3 h-2 w-full rounded-full bg-[#E5E1D8] overflow-hidden"
            role="progressbar"
            aria-valuenow={lockProgressPct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Days until Live TDEE unlocks"
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#3F6A58] to-[#4A6B82] transition-all duration-300"
              style={{ width: `${Math.max(6, lockProgressPct)}%` }}
            />
          </div>

          <p className="mt-3 text-xs leading-relaxed text-[#57534E]">
            Adaptive TDEE recalibration is intentionally paused during Days 1–{lockTarget} while
            initial glycogen depletion and water-weight shifts settle, protecting your{' '}
            <span className="text-[#1C1917] font-medium tabular-nums">
              {config.baseBurnKcal.toLocaleString()} kcal
            </span>{' '}
            Base Burn from false drift.
          </p>
        </div>
      ) : (
        <>
          {/* Inline Legend */}
          <div className="flex flex-wrap items-center justify-between gap-2 mt-3.5 mb-2 text-[11px] text-[#78716C]">
            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3.5 h-0.5 rounded-full bg-[#4A6B82]" />
                Live TDEE (14d)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3.5 border-t-[1.5px] border-dashed border-[#3F6A58]" />
                Formula Est. Burn
              </span>
            </div>
            <span className="text-[10px] text-[#78716C] tabular-nums">D1–D14 locked</span>
          </div>

          {data.length === 0 ? (
            <div className="h-[155px] revolut-tile flex items-center justify-center px-5 text-center">
              <p className="text-xs text-[#57534E] max-w-[260px] leading-relaxed">
                Phase-Switch Lock cleared. Log at least 10 closed days and a 7-day morning weigh-in
                span within the trailing 14 days to back-calculate Live TDEE.
              </p>
            </div>
          ) : (
            <div className="w-full h-[205px]">
              <ResponsiveContainer width="100%" height={205} minWidth={0}>
                <ComposedChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 2 }}>
                  <defs>
                    <linearGradient id="tdeeAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#4A6B82" stopOpacity={0.22} />
                      <stop offset="100%" stopColor="#4A6B82" stopOpacity={0.01} />
                    </linearGradient>
                  </defs>

                  <CartesianGrid
                    stroke="rgba(28, 25, 23, 0.07)"
                    strokeDasharray="3 3"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="cutDay"
                    type="number"
                    domain={domainX}
                    ticks={xTicks}
                    tickFormatter={(v: number) => `D${v}`}
                    tick={{ fill: '#78716C', fontSize: 10 }}
                    axisLine={{ stroke: 'rgba(28, 25, 23, 0.12)' }}
                    tickLine={false}
                    minTickGap={28}
                    padding={{ left: 10, right: 10 }}
                  />
                  <YAxis
                    domain={yDomain}
                    width={44}
                    tickFormatter={(v: number) => Math.round(v).toLocaleString()}
                    tick={{ fill: '#78716C', fontSize: 10 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    wrapperStyle={{ zIndex: 30, pointerEvents: 'none' }}
                    content={(props) => (
                      <TdeeTooltip
                        active={props.active}
                        payload={props.payload as ReadonlyArray<TooltipPayloadItem>}
                      />
                    )}
                    cursor={{ stroke: 'rgba(28, 25, 23, 0.2)', strokeDasharray: '3 3' }}
                  />

                  <Area
                    type="monotone"
                    dataKey="liveTdeeKcal"
                    name="Live TDEE"
                    baseValue={yDomain[0]}
                    fill="url(#tdeeAreaGrad)"
                    stroke="#4A6B82"
                    strokeWidth={2.5}
                    dot={{ r: 3, fill: '#4A6B82', stroke: '#FAF9F6', strokeWidth: 1.5 }}
                    activeDot={{ r: 4.5, fill: '#4A6B82', stroke: '#FAF9F6', strokeWidth: 1.5 }}
                    connectNulls
                    isAnimationActive={false}
                  />

                  <Line
                    type="monotone"
                    dataKey="estBurnKcal"
                    name="Formula Est. Burn"
                    stroke="#3F6A58"
                    strokeWidth={2}
                    strokeDasharray="4 4"
                    dot={
                      data.length <= 2
                        ? { r: 3, fill: '#3F6A58', stroke: '#FAF9F6', strokeWidth: 1.5 }
                        : false
                    }
                    activeDot={{ r: 4, fill: '#3F6A58', stroke: '#FAF9F6', strokeWidth: 1.5 }}
                    connectNulls
                    isAnimationActive={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* 1-Tap Recalibration Banner, Physiological BMR Floor Guardrail, or Confirmation */}
          {showRecalibrateCta ? (
            <div className="mt-3.5 rounded-[22px] bg-[#4A6B82]/[0.09] border border-[#4A6B82]/25 p-3.5">
              <div className="flex items-start justify-between gap-2">
                <div className="text-xs leading-snug text-[#1C1917]">
                  <span className="font-semibold">Recalibration Ready:</span> Live TDEE is{' '}
                  <span className="font-semibold text-[#3B596E] tabular-nums">
                    {Math.abs(Math.round(rawDelta))} kcal {rawDelta < 0 ? 'below' : 'above'}
                  </span>{' '}
                  your formula estimate.
                </div>
                <span className="shrink-0 rounded-full bg-[#4A6B82]/[0.14] px-2 py-0.5 text-[11px] font-semibold text-[#3B596E] tabular-nums">
                  {suggestedAdj > 0 ? '+' : ''}
                  {suggestedAdj} kcal
                </span>
              </div>
              <p className="mt-1 text-[11px] text-[#57534E] tabular-nums">
                {recalibration.atPhysiologicalFloor ? (
                  <>
                    Adjusts Base Burn {config.baseBurnKcal.toLocaleString()} →{' '}
                    {(config.baseBurnKcal + suggestedAdj).toLocaleString()} kcal. Capped at your{' '}
                    {recalibration.minBaseBurnKcal.toLocaleString()} kcal Katch-McArdle BMR floor
                    (past days stay locked).
                  </>
                ) : (
                  <>
                    Adjusts Base Burn {config.baseBurnKcal.toLocaleString()} →{' '}
                    {(config.baseBurnKcal + suggestedAdj).toLocaleString()} kcal (capped ±100
                    kcal/tap · past days stay locked).
                  </>
                )}
              </p>
              <motion.button
                type="button"
                onClick={handleRecalibrateClick}
                whileTap={tap}
                transition={snappy}
                className="mt-3 w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-full bg-[#1C1917] hover:bg-[#292524] px-4 py-2.5 text-sm font-semibold text-[#FAF9F6] shadow-sm tabular-nums"
              >
                <RefreshCw className="w-4 h-4" />
                Recalibrate Base Burn ({suggestedAdj > 0 ? '+' : ''}
                {suggestedAdj} kcal)
              </motion.button>
            </div>
          ) : (
            <>
              {hasAppliedRecalibration && (
                <div className="mt-3.5 rounded-2xl bg-[#3F6A58]/[0.10] border border-[#3F6A58]/25 p-3 flex items-start gap-2.5 text-xs text-[#2F5445] tabular-nums">
                  <CheckCircle2 className="w-4 h-4 text-[#3F6A58] shrink-0 mt-0.5" />
                  <div className="leading-snug">
                    <span className="font-semibold text-[#1C1917]">Recalibration Applied:</span>{' '}
                    Base Burn updated to {config.baseBurnKcal.toLocaleString()} kcal/d from today
                    forward. Past days stay locked and TDEE re-evaluates as new days close.
                  </div>
                </div>
              )}

              {!recalibration.shouldPrompt && recalibration.atPhysiologicalFloor ? (
                <div className="mt-3.5 rounded-[20px] border border-[#B07D48]/25 bg-[#B07D48]/[0.11] p-3.5 flex items-start gap-2.5 text-xs text-[#8F6334] tabular-nums">
                  <AlertTriangle className="w-4 h-4 text-[#B07D48] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="font-semibold text-[#1C1917] leading-snug">
                      Physiological BMR Floor Reached (
                      {recalibration.minBaseBurnKcal.toLocaleString()} kcal)
                    </div>
                    <p className="mt-1 text-[11.5px] leading-snug text-[#8F6334]">
                      Live TDEE is {Math.abs(Math.round(rawDelta ?? 0)).toLocaleString()} kcal
                      lower, but Base Burn will not drop below your Katch-McArdle lean-mass BMR.
                      Check water retention or food logging accuracy instead of cutting burn
                      further.
                    </p>
                  </div>
                </div>
              ) : (
                !hasAppliedRecalibration &&
                !recalibration.shouldPrompt &&
                rawDelta !== null && (
                  <div className="mt-3.5 rounded-2xl bg-[#3F6A58]/[0.10] border border-[#3F6A58]/25 px-3 py-2 flex items-center gap-2 text-xs text-[#2F5445] tabular-nums">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Formula aligned within {Math.abs(Math.round(rawDelta))} kcal of Live TDEE
                      (&lt;150 kcal threshold)
                    </span>
                  </div>
                )
              )}
            </>
          )}
        </>
      )}
    </motion.section>
  );
}
