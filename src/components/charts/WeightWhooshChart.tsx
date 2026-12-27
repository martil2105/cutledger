import { useMemo } from 'react';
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
import { Play, Scale } from 'lucide-react';
import type { CutSummary, UserConfig } from '../../types';
import { formatShortDate } from '../../utils/dates';

export interface WeightWhooshChartProps {
  config: UserConfig;
  summary: CutSummary;
  onLoadDemo?: () => void;
}

interface WeightChartPoint {
  cutDay: number;
  date: string;
  morningWeightKg: number | null;
  ewmaWeightKg: number | null;
  predictedWeightKg: number;
  deltaKg: number | null;
}

interface TooltipPayloadItem {
  payload?: WeightChartPoint;
}

function buildDayTicks(minDay: number, maxDay: number): number[] {
  const span = maxDay - minDay;
  if (span <= 0) return [minDay];
  let step = 1;
  if (span <= 7) step = 1;
  else if (span <= 14) step = 3;
  else if (span <= 28) step = 5;
  else if (span <= 50) step = 7;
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

function WeightTooltip({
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
    pt.deltaKg === null
      ? 'text-zinc-400'
      : pt.deltaKg > 0.25
        ? 'text-amber-300'
        : pt.deltaKg < -0.25
          ? 'text-teal-300'
          : 'text-sky-300';

  return (
    <div className="rounded-xl bg-[#0D0D12]/95 border border-[#2A2A35] px-3 py-2.5 shadow-2xl backdrop-blur-md text-xs min-w-[144px] max-w-[220px]">
      <div className="font-semibold text-zinc-100 tabular-nums mb-1.5 pb-1 border-b border-[#23232B] whitespace-nowrap">
        Day {pt.cutDay} · {formatShortDate(pt.date)}
      </div>
      <div className="space-y-1 tabular-nums">
        {pt.morningWeightKg !== null && (
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-1.5 text-zinc-300">
              <span className="w-2 h-2 rounded-full bg-[#94A3B8]" />
              Morning Scale
            </span>
            <span className="font-medium text-zinc-100">{pt.morningWeightKg.toFixed(1)} kg</span>
          </div>
        )}
        {pt.ewmaWeightKg !== null && (
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-1.5 text-zinc-300">
              <span className="w-2.5 h-0.5 rounded-full bg-[#38BDF8]" />
              EWMA Trend
            </span>
            <span className="font-medium text-sky-300">{pt.ewmaWeightKg.toFixed(2)} kg</span>
          </div>
        )}
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-zinc-400">
            <span className="w-2.5 border-t border-dashed border-[#E4E4E7]" />
            Predicted
          </span>
          <span className="text-zinc-200">{pt.predictedWeightKg.toFixed(2)} kg</span>
        </div>
        {pt.deltaKg !== null && (
          <div className="flex items-center justify-between gap-3 pt-1 mt-1 border-t border-[#23232B]">
            <span className="text-zinc-400">EWMA vs Pred</span>
            <span className={`font-semibold ${deltaColor}`}>
              {pt.deltaKg > 0 ? '+' : ''}
              {pt.deltaKg.toFixed(2)} kg
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

export function WeightWhooshChart({
  config,
  summary,
  onLoadDemo,
}: WeightWhooshChartProps): JSX.Element {
  const { data, weighInCount, minDay, maxDay, xTicks, yDomain } = useMemo(() => {
    const sorted = [...summary.days].sort((a, b) => a.cutDay - b.cutDay);
    const pts: WeightChartPoint[] = sorted.map((d) => ({
      cutDay: d.cutDay,
      date: d.date,
      morningWeightKg: d.morningWeightKg,
      ewmaWeightKg: d.ewmaWeightKg,
      predictedWeightKg: d.predictedWeightKg,
      deltaKg: d.weightVsPredictedKg,
    }));

    const weighIns = pts.filter((p) => p.morningWeightKg !== null).length;

    const values: number[] = [];
    for (const p of pts) {
      if (p.morningWeightKg !== null) values.push(p.morningWeightKg);
      if (p.ewmaWeightKg !== null) values.push(p.ewmaWeightKg);
      values.push(p.predictedWeightKg);
    }

    const minVal = values.length > 0 ? Math.min(...values) : config.startWeightKg - 2;
    const maxVal = values.length > 0 ? Math.max(...values) : config.startWeightKg;
    const yMin = Math.floor((minVal - 0.5) * 2) / 2;
    const yMax = Math.ceil((maxVal + 0.5) * 2) / 2;

    const firstDay = pts.length > 0 ? pts[0].cutDay : 1;
    const lastDay = pts.length > 0 ? pts[pts.length - 1].cutDay : 1;

    return {
      data: pts,
      weighInCount: weighIns,
      minDay: firstDay,
      maxDay: lastDay,
      xTicks: buildDayTicks(firstDay, lastDay),
      yDomain: [yMin, yMax] as [number, number],
    };
  }, [config.startWeightKg, summary.days]);

  const statusCallout = useMemo(() => {
    const delta = summary.latestWeightVsPredictedKg;
    if (delta === null || weighInCount === 0) {
      return {
        tone: 'bg-zinc-900/80 border-[#23232B] text-zinc-400',
        dot: 'bg-zinc-500',
        text: 'Log morning weigh-ins to compare EWMA trend against deficit-predicted fat loss',
      };
    }
    if (delta > 0.25) {
      return {
        tone: 'bg-amber-500/10 border-amber-500/25 text-amber-300',
        dot: 'bg-amber-400',
        text: `+${delta.toFixed(1)} kg above predicted — likely water retention`,
      };
    }
    if (delta < -0.25) {
      return {
        tone: 'bg-teal-500/10 border-teal-500/25 text-teal-300',
        dot: 'bg-teal-400',
        text: `${delta.toFixed(1)} kg below predicted — whoosh ahead of curve`,
      };
    }
    return {
      tone: 'bg-sky-500/10 border-sky-500/20 text-sky-300',
      dot: 'bg-sky-400',
      text: `Aligned within ${Math.max(0.1, Math.abs(delta)).toFixed(1)} kg of fat-loss curve`,
    };
  }, [summary.latestWeightVsPredictedKg, weighInCount]);

  const takeaway = useMemo(() => {
    if (weighInCount === 0 || summary.latestEwmaWeightKg === null) {
      return (
        <>
          Baseline{' '}
          <span className="text-zinc-100 font-medium tabular-nums">
            {config.startWeightKg.toFixed(1)} kg
          </span>{' '}
          · Log Day 1 morning weight to detect stalls &amp; water whooshes
        </>
      );
    }
    return (
      <>
        EWMA{' '}
        <span className="text-sky-400 font-medium tabular-nums">
          {summary.latestEwmaWeightKg.toFixed(1)} kg
        </span>{' '}
        vs.{' '}
        <span className="text-zinc-100 font-medium tabular-nums">
          {summary.latestPredictedWeightKg.toFixed(1)} kg
        </span>{' '}
        predicted across{' '}
        <span className="text-zinc-200 tabular-nums">{weighInCount}</span> weigh-in
        {weighInCount === 1 ? '' : 's'}
      </>
    );
  }, [
    config.startWeightKg,
    summary.latestEwmaWeightKg,
    summary.latestPredictedWeightKg,
    weighInCount,
  ]);

  const domainX: [number, number] =
    minDay === maxDay ? [minDay - 0.5, maxDay + 0.5] : [minDay, maxDay];

  return (
    <section
      aria-label="Weight vs Predicted Whoosh Detector"
      className="rounded-2xl bg-[#121216] border border-[#23232B] p-4"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <Scale className="w-4 h-4 text-sky-400 shrink-0" />
            <h2 className="text-[14px] min-[360px]:text-[15px] font-semibold tracking-tight text-zinc-100">
              Weight vs. Predicted
            </h2>
          </div>
          <p className="text-[13px] leading-snug text-zinc-400 mt-1">{takeaway}</p>
        </div>
        <span className="shrink-0 rounded-full bg-zinc-900 border border-[#23232B] px-2 py-0.5 min-[360px]:px-2.5 text-[10.5px] min-[360px]:text-[11px] font-medium text-zinc-300 whitespace-nowrap">
          Whoosh
        </span>
      </div>

      {/* Status callout strip */}
      <div
        className={`mt-3 rounded-xl border px-3 py-2 text-xs font-medium flex items-center gap-2 tabular-nums ${statusCallout.tone}`}
      >
        <span className={`w-2 h-2 rounded-full shrink-0 ${statusCallout.dot}`} />
        <span className="leading-snug">{statusCallout.text}</span>
      </div>

      {/* Inline Legend */}
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 mt-3 mb-2 text-[11px] text-zinc-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-[#94A3B8] border border-[#09090B]" />
          Scale
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 h-0.5 rounded-full bg-[#38BDF8]" />
          EWMA Trend
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 border-t-[1.5px] border-dashed border-[#E4E4E7]" />
          Predicted
        </span>
      </div>

      {weighInCount === 0 ? (
        <div className="h-[175px] rounded-xl bg-[#0D0D11] border border-dashed border-[#23232B] flex flex-col items-center justify-center px-4 text-center">
          <p className="text-xs text-zinc-400 max-w-[250px] leading-relaxed">
            No morning weigh-ins logged yet. Your EWMA trend and water-retention gap appear after
            your first AM check-in.
          </p>
          {onLoadDemo && (
            <button
              type="button"
              onClick={onLoadDemo}
              className="mt-3 min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-[#2A2A35] px-4 py-2 text-xs font-medium text-zinc-200 active:scale-[0.97] transition-transform"
            >
              <Play className="w-3.5 h-3.5 text-sky-400" />
              Preview 21-Day Demo
            </button>
          )}
        </div>
      ) : (
        <div className="w-full h-[215px]">
          <ResponsiveContainer width="100%" height={215} minWidth={0}>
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
                padding={{ left: 6, right: 6 }}
              />
              <YAxis
                domain={yDomain}
                width={44}
                tickFormatter={(v: number) => v.toFixed(1)}
                tick={{ fill: '#71717A', fontSize: 10 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                wrapperStyle={{ zIndex: 30, pointerEvents: 'none' }}
                content={(props) => (
                  <WeightTooltip
                    active={props.active}
                    payload={props.payload as ReadonlyArray<TooltipPayloadItem>}
                  />
                )}
                cursor={{ stroke: '#3F3F46', strokeDasharray: '3 3' }}
              />

              <Line
                type="monotone"
                dataKey="predictedWeightKg"
                name="Predicted"
                stroke="#E4E4E7"
                strokeWidth={1.75}
                strokeDasharray="4 4"
                dot={
                  data.length <= 1
                    ? { r: 3.5, fill: '#E4E4E7', stroke: '#09090B', strokeWidth: 1 }
                    : false
                }
                activeDot={{ r: 3.5, fill: '#E4E4E7', stroke: '#09090B', strokeWidth: 1.5 }}
                connectNulls
                isAnimationActive={false}
              />

              <Line
                type="monotone"
                dataKey="ewmaWeightKg"
                name="EWMA Trend"
                stroke="#38BDF8"
                strokeWidth={2.5}
                dot={
                  weighInCount <= 2
                    ? { r: 3.5, fill: '#38BDF8', stroke: '#09090B', strokeWidth: 1.5 }
                    : false
                }
                activeDot={{ r: 4.5, fill: '#38BDF8', stroke: '#09090B', strokeWidth: 1.5 }}
                connectNulls
                isAnimationActive={false}
              />

              <Line
                type="monotone"
                dataKey="morningWeightKg"
                name="Morning Scale"
                stroke="none"
                strokeWidth={0}
                dot={{ r: 3.5, fill: '#94A3B8', stroke: '#09090B', strokeWidth: 1 }}
                activeDot={{ r: 5, fill: '#F4F4F5', stroke: '#09090B', strokeWidth: 1.5 }}
                connectNulls={false}
                isAnimationActive={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
