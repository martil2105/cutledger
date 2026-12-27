import { useEffect, useMemo, useState } from 'react';
import type { JSX } from 'react';
import {
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, CheckCircle2, Lock, RefreshCw } from 'lucide-react';
import type { CutSummary, UserConfig } from '../../types';
import { formatShortDate } from '../../utils/dates';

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
      ? 'text-zinc-400'
      : Math.abs(pt.deltaKcal) >= 150
        ? 'text-amber-300'
        : 'text-teal-300';

  return (
    <div className="rounded-xl bg-[#0D0D12]/95 border border-[#2A2A35] px-3 py-2.5 shadow-2xl backdrop-blur-md text-xs min-w-[144px] max-w-[220px]">
      <div className="font-semibold text-zinc-100 tabular-nums mb-1.5 pb-1 border-b border-[#23232B] whitespace-nowrap">
        Day {pt.cutDay} · {formatShortDate(pt.date)}
      </div>
      <div className="space-y-1 tabular-nums">
        {pt.liveTdeeKcal !== null && (
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-1.5 text-zinc-300">
              <span className="w-2.5 h-0.5 rounded-full bg-[#38BDF8]" />
              Live TDEE (14d)
            </span>
            <span className="font-medium text-sky-300">
              {Math.round(pt.liveTdeeKcal).toLocaleString()} kcal
            </span>
          </div>
        )}
        {pt.estBurnKcal !== null && (
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-1.5 text-zinc-400">
              <span className="w-2.5 border-t border-dashed border-[#14B8A6]" />
              Formula Burn
            </span>
            <span className="text-teal-300">
              {Math.round(pt.estBurnKcal).toLocaleString()} kcal
            </span>
          </div>
        )}
        {pt.deltaKcal !== null && (
          <div className="flex items-center justify-between gap-3 pt-1 mt-1 border-t border-[#23232B]">
            <span className="text-zinc-400">Divergence</span>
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
      return (
        <>
          Phase-Switch Lock active (
          <span className="text-zinc-100 font-medium tabular-nums">
            Day {clampedDay} / {lockTarget}
          </span>
          ) · Adaptive TDEE unlocks Day {recalibration.unlockDay}
        </>
      );
    }
    if (
      recalibration.liveTdeeKcal !== null &&
      recalibration.avgEstBurnKcal !== null &&
      recalibration.rawDeltaKcal !== null
    ) {
      const sign = recalibration.rawDeltaKcal >= 0 ? '+' : '';
      return (
        <>
          Live TDEE{' '}
          <span className="text-sky-400 font-medium tabular-nums">
            {Math.round(recalibration.liveTdeeKcal).toLocaleString()} kcal
          </span>{' '}
          vs.{' '}
          <span className="text-teal-400 font-medium tabular-nums">
            {Math.round(recalibration.avgEstBurnKcal).toLocaleString()}
          </span>{' '}
          formula ({sign}
          {Math.round(recalibration.rawDeltaKcal)} kcal)
        </>
      );
    }
    return `Unlocked on Day ${recalibration.unlockDay} · Needs ≥10 closed days & 7d weigh-in span to compute`;
  }, [clampedDay, lockTarget, recalibration]);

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
    <section
      aria-label="Back-Calculated Live TDEE Curve"
      className="rounded-2xl bg-[#121216] border border-[#23232B] p-4"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <Activity className="w-4 h-4 text-sky-400 shrink-0" />
            <h2 className="text-[14px] min-[360px]:text-[15px] font-semibold tracking-tight text-zinc-100">
              Live TDEE Curve
            </h2>
          </div>
          <p className="text-[13px] leading-snug text-zinc-400 mt-1">{takeaway}</p>
        </div>

        {!recalibration.unlocked ? (
          <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-zinc-900 border border-[#2A2A35] px-2 py-0.5 min-[360px]:px-2.5 text-[10.5px] min-[360px]:text-[11px] font-medium text-zinc-300 tabular-nums whitespace-nowrap">
            <Lock className="w-3 h-3 text-amber-400 shrink-0" />
            Day {clampedDay}/{lockTarget}
          </span>
        ) : (
          <span className="shrink-0 rounded-full bg-sky-500/10 border border-sky-500/20 px-2 py-0.5 min-[360px]:px-2.5 text-[10.5px] min-[360px]:text-[11px] font-medium text-sky-300 tabular-nums whitespace-nowrap">
            Base {config.baseBurnKcal.toLocaleString()}
          </span>
        )}
      </div>

      {!recalibration.unlocked ? (
        <div className="mt-3.5 rounded-xl bg-[#0D0D11] border border-[#23232B] p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-amber-500/10 border border-amber-500/25 flex items-center justify-center shrink-0">
                <Lock className="w-4 h-4 text-amber-400" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-zinc-100">
                  Phase-Switch Lock Active (Unlocks Day {recalibration.unlockDay})
                </div>
                <div className="text-[11px] text-zinc-400 tabular-nums">
                  Progress: Day {clampedDay} / {lockTarget} ·{' '}
                  {daysUntilUnlock === 1 ? 'Unlocks tomorrow' : `${daysUntilUnlock}d until unlock`}
                </div>
              </div>
            </div>
          </div>

          <div
            className="mt-3 h-2 w-full rounded-full bg-zinc-800/90 overflow-hidden"
            role="progressbar"
            aria-valuenow={lockProgressPct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Days until Live TDEE unlocks"
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-teal-500 to-sky-400 transition-all duration-300"
              style={{ width: `${Math.max(6, lockProgressPct)}%` }}
            />
          </div>

          <p className="mt-3 text-xs leading-relaxed text-zinc-400">
            Adaptive TDEE recalibration is intentionally paused during Days 1–{lockTarget} while
            initial glycogen depletion and water-weight shifts settle, protecting your{' '}
            <span className="text-zinc-200 font-medium tabular-nums">
              {config.baseBurnKcal.toLocaleString()} kcal
            </span>{' '}
            Base Burn from false drift.
          </p>
        </div>
      ) : (
        <>
          {/* Inline Legend */}
          <div className="flex flex-wrap items-center justify-between gap-2 mt-3 mb-2 text-[11px] text-zinc-400">
            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3.5 h-0.5 rounded-full bg-[#38BDF8]" />
                Live TDEE (14d)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3.5 border-t-[1.5px] border-dashed border-[#14B8A6]" />
                Formula Est. Burn
              </span>
            </div>
            <span className="text-[10px] text-zinc-500 tabular-nums">D1–D14 locked</span>
          </div>

          {data.length === 0 ? (
            <div className="h-[165px] rounded-xl bg-[#0D0D11] border border-dashed border-[#23232B] flex items-center justify-center px-4 text-center">
              <p className="text-xs text-zinc-400 max-w-[260px] leading-relaxed">
                Phase-Switch Lock cleared. Log at least 10 closed days and a 7-day morning weigh-in
                span within the trailing 14 days to back-calculate Live TDEE.
              </p>
            </div>
          ) : (
            <div className="w-full h-[205px]">
              <ResponsiveContainer width="100%" height={205} minWidth={0}>
                <ComposedChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 2 }}>
                  <CartesianGrid stroke="#1E1E26" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="cutDay"
                    type="number"
                    domain={domainX}
                    ticks={xTicks}
                    tickFormatter={(v: number) => `D${v}`}
                    tick={{ fill: '#71717A', fontSize: 10 }}
                    axisLine={{ stroke: '#23232B' }}
                    tickLine={false}
                    minTickGap={28}
                    padding={{ left: 10, right: 10 }}
                  />
                  <YAxis
                    domain={yDomain}
                    width={44}
                    tickFormatter={(v: number) => Math.round(v).toLocaleString()}
                    tick={{ fill: '#71717A', fontSize: 10 }}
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
                    cursor={{ stroke: '#3F3F46', strokeDasharray: '3 3' }}
                  />

                  <Line
                    type="monotone"
                    dataKey="estBurnKcal"
                    name="Formula Est. Burn"
                    stroke="#14B8A6"
                    strokeWidth={2}
                    strokeDasharray="4 4"
                    dot={
                      data.length <= 2
                        ? { r: 3, fill: '#14B8A6', stroke: '#09090B', strokeWidth: 1.5 }
                        : false
                    }
                    activeDot={{ r: 4, fill: '#14B8A6', stroke: '#09090B', strokeWidth: 1.5 }}
                    connectNulls
                    isAnimationActive={false}
                  />

                  <Line
                    type="monotone"
                    dataKey="liveTdeeKcal"
                    name="Live TDEE"
                    stroke="#38BDF8"
                    strokeWidth={2.5}
                    dot={{ r: 3, fill: '#38BDF8', stroke: '#09090B', strokeWidth: 1 }}
                    activeDot={{ r: 4.5, fill: '#38BDF8', stroke: '#09090B', strokeWidth: 1.5 }}
                    connectNulls
                    isAnimationActive={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* 1-Tap Recalibration Banner OR Clean Post-Apply Confirmation */}
          {showRecalibrateCta ? (
            <div className="mt-3 rounded-xl bg-sky-500/10 border border-sky-500/30 p-3.5">
              <div className="flex items-start justify-between gap-2">
                <div className="text-xs leading-snug text-sky-100">
                  <span className="font-semibold">Recalibration Ready:</span> Live TDEE is{' '}
                  <span className="font-semibold tabular-nums">
                    {Math.abs(Math.round(rawDelta))} kcal {rawDelta < 0 ? 'below' : 'above'}
                  </span>{' '}
                  your formula estimate.
                </div>
                <span className="shrink-0 rounded-md bg-sky-500/20 px-2 py-0.5 text-[11px] font-semibold text-sky-200 tabular-nums">
                  {suggestedAdj > 0 ? '+' : ''}
                  {suggestedAdj} kcal
                </span>
              </div>
              <p className="mt-1 text-[11px] text-sky-200/80 tabular-nums">
                Adjusts Base Burn {config.baseBurnKcal.toLocaleString()} →{' '}
                {(config.baseBurnKcal + suggestedAdj).toLocaleString()} kcal (capped ±100 kcal/tap
                · past days stay locked).
              </p>
              <button
                type="button"
                onClick={handleRecalibrateClick}
                className="mt-3 w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-sky-500 hover:bg-sky-400 active:scale-[0.97] transition-transform px-4 py-2.5 text-sm font-semibold text-zinc-950 tabular-nums"
              >
                <RefreshCw className="w-4 h-4" />
                Recalibrate Base Burn ({suggestedAdj > 0 ? '+' : ''}
                {suggestedAdj} kcal)
              </button>
            </div>
          ) : hasAppliedRecalibration ? (
            <div className="mt-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-3 flex items-start gap-2.5 text-xs text-emerald-200 tabular-nums">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <div className="leading-snug">
                <span className="font-semibold text-emerald-100">Recalibration Applied:</span> Base
                Burn updated to {config.baseBurnKcal.toLocaleString()} kcal/d from today forward.
                Past days stay locked and TDEE re-evaluates as new days close.
              </div>
            </div>
          ) : (
            !recalibration.shouldPrompt &&
            rawDelta !== null && (
              <div className="mt-3 rounded-xl bg-teal-500/8 border border-teal-500/20 px-3 py-2 flex items-center gap-2 text-xs text-teal-300 tabular-nums">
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
    </section>
  );
}
