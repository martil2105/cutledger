import { useMemo } from 'react';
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
import { Scale } from 'lucide-react';
import type { CutSummary, UserConfig } from '../../types';
import { formatShortDate } from '../../utils/dates';
import { AnimatedNumber } from '../../ui/AnimatedNumber';
import { CARD_REVEAL_VIEWPORT, useMotionPresets } from '../../ui/motion';

export interface WeightWhooshChartProps {
  config: UserConfig;
  summary: CutSummary;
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

const formatKgOneDecimal = (v: number): string => v.toFixed(1);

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
      ? 'text-[#78716C]'
      : pt.deltaKg > 0.25
        ? 'text-[#8F6334]'
        : pt.deltaKg < -0.25
          ? 'text-[#2F5445]'
          : 'text-[#3B596E]';

  return (
    <div className="revolut-tooltip px-3 py-2.5 text-xs min-w-[144px] max-w-[220px]">
      <div className="font-semibold text-[#1C1917] tabular-nums mb-1.5 pb-1 border-b border-[#1C1917]/[0.08] whitespace-nowrap">
        Day {pt.cutDay} · {formatShortDate(pt.date)}
      </div>
      <div className="space-y-1 tabular-nums">
        {pt.morningWeightKg !== null && (
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-1.5 text-[#57534E]">
              <span className="w-2 h-2 rounded-full bg-[#78716C]" />
              Morning Scale
            </span>
            <span className="font-semibold text-[#1C1917]">{pt.morningWeightKg.toFixed(1)} kg</span>
          </div>
        )}
        {pt.ewmaWeightKg !== null && (
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-1.5 text-[#57534E]">
              <span className="w-2.5 h-0.5 rounded-full bg-[#4A6B82]" />
              EWMA Trend
            </span>
            <span className="font-semibold text-[#3B596E]">{pt.ewmaWeightKg.toFixed(2)} kg</span>
          </div>
        )}
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-[#78716C]">
            <span className="w-2.5 border-t border-dashed border-[#1C1917]/70" />
            Predicted
          </span>
          <span className="text-[#57534E]">{pt.predictedWeightKg.toFixed(2)} kg</span>
        </div>
        {pt.deltaKg !== null && (
          <div className="flex items-center justify-between gap-3 pt-1 mt-1 border-t border-[#1C1917]/[0.08]">
            <span className="text-[#78716C]">EWMA vs Pred</span>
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

export function WeightWhooshChart({ config, summary }: WeightWhooshChartProps): JSX.Element {
  const { smooth, cardInitial, cardWhileInView } = useMotionPresets();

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

  const { statusCallout, deltaBadge } = useMemo(() => {
    const delta = summary.latestWeightVsPredictedKg;
    if (delta === null || weighInCount === 0) {
      return {
        statusCallout: {
          tone: 'bg-[#EDEAE3]/65 border-[#1C1917]/[0.06] text-[#57534E]',
          dot: 'bg-[#A8A29E]',
          text: 'Log morning weigh-ins to compare EWMA trend against predicted fat loss',
        },
        deltaBadge: {
          cls: 'bg-[#1C1917]/[0.05] border-[#1C1917]/[0.09] text-[#57534E]',
          text: 'Whoosh',
        },
      };
    }
    if (delta > 0.25) {
      return {
        statusCallout: {
          tone: 'bg-[#B07D48]/[0.11] border-[#B07D48]/25 text-[#8F6334]',
          dot: 'bg-[#B07D48]',
          text: `+${delta.toFixed(1)} kg above predicted — likely water retention`,
        },
        deltaBadge: {
          cls: 'bg-[#B07D48]/[0.12] border-[#B07D48]/25 text-[#8F6334]',
          text: `+${delta.toFixed(1)} kg`,
        },
      };
    }
    if (delta < -0.25) {
      return {
        statusCallout: {
          tone: 'bg-[#3F6A58]/[0.10] border-[#3F6A58]/25 text-[#2F5445]',
          dot: 'bg-[#3F6A58]',
          text: `${delta.toFixed(1)} kg below predicted — whoosh ahead of curve`,
        },
        deltaBadge: {
          cls: 'bg-[#3F6A58]/[0.10] border-[#3F6A58]/25 text-[#2F5445]',
          text: `${delta.toFixed(1)} kg`,
        },
      };
    }
    return {
      statusCallout: {
        tone: 'bg-[#4A6B82]/[0.10] border-[#4A6B82]/25 text-[#3B596E]',
        dot: 'bg-[#4A6B82]',
        text: `Aligned within ${Math.max(0.1, Math.abs(delta)).toFixed(1)} kg of fat-loss curve`,
      },
      deltaBadge: {
        cls: 'bg-[#4A6B82]/[0.10] border-[#4A6B82]/25 text-[#3B596E]',
        text: 'Aligned',
      },
    };
  }, [summary.latestWeightVsPredictedKg, weighInCount]);

  const takeaway = useMemo(() => {
    if (weighInCount === 0 || summary.latestEwmaWeightKg === null) {
      return 'Log Day 1 morning weight to detect stalls & water whooshes';
    }
    return (
      <>
        vs.{' '}
        <span className="text-[#1C1917] font-medium tabular-nums">
          {summary.latestPredictedWeightKg.toFixed(1)} kg
        </span>{' '}
        predicted across{' '}
        <span className="text-[#1C1917] tabular-nums">{weighInCount}</span> weigh-in
        {weighInCount === 1 ? '' : 's'}
      </>
    );
  }, [summary.latestEwmaWeightKg, summary.latestPredictedWeightKg, weighInCount]);

  const domainX: [number, number] =
    minDay === maxDay ? [minDay - 0.5, maxDay + 0.5] : [minDay, maxDay];

  return (
    <motion.section
      initial={cardInitial}
      whileInView={cardWhileInView}
      viewport={CARD_REVEAL_VIEWPORT}
      transition={smooth}
      aria-label="Weight vs Predicted Whoosh Detector"
      className="revolut-card p-4 min-[360px]:p-5"
    >
      {/* Headline KPI Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Scale className="w-3.5 h-3.5 text-[#4A6B82] shrink-0" />
          <h2 className="text-[13px] font-medium text-[#57534E] truncate">Weight vs. Predicted</h2>
        </div>

        <span
          className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tabular-nums whitespace-nowrap ${deltaBadge.cls}`}
        >
          {deltaBadge.text}
        </span>
      </div>

      <div className="mt-1.5 flex items-baseline gap-1.5 tabular-nums">
        <span className="text-[24px] leading-tight font-bold tracking-[-0.02em] text-[#1C1917]">
          {summary.latestEwmaWeightKg !== null ? (
            <AnimatedNumber value={summary.latestEwmaWeightKg} format={formatKgOneDecimal} />
          ) : (
            config.startWeightKg.toFixed(1)
          )}
        </span>
        <span className="text-xs font-medium text-[#78716C]">
          kg {summary.latestEwmaWeightKg !== null ? 'EWMA' : 'start'}
        </span>
      </div>
      <p className="text-[12.5px] leading-snug text-[#57534E] mt-1">{takeaway}</p>

      {/* Status callout strip */}
      <div
        className={`mt-3 rounded-2xl border px-3 py-2 text-xs font-medium flex items-center gap-2 tabular-nums ${statusCallout.tone}`}
      >
        <span className={`w-2 h-2 rounded-full shrink-0 ${statusCallout.dot}`} />
        <span className="leading-snug">{statusCallout.text}</span>
      </div>

      {/* Inline Legend */}
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 mt-3 mb-2 text-[11px] text-[#78716C]">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-[#78716C] border border-[#FAF9F6]" />
          Scale
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 h-0.5 rounded-full bg-[#4A6B82]" />
          EWMA Trend
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 border-t-[1.5px] border-dashed border-[#1C1917]/70" />
          Predicted
        </span>
      </div>

      {weighInCount === 0 ? (
        <div className="h-[155px] revolut-tile flex items-center justify-center px-5 text-center">
          <p className="text-xs text-[#57534E] max-w-[250px] leading-relaxed">
            No morning weigh-ins logged yet. Your EWMA trend and water-retention gap appear after
            your first morning check-in.
          </p>
        </div>
      ) : (
        <div className="w-full h-[215px]">
          <ResponsiveContainer width="100%" height={215} minWidth={0}>
            <ComposedChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 2 }}>
              <defs>
                <linearGradient id="ewmaAreaGrad" x1="0" y1="0" x2="0" y2="1">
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
                padding={{ left: 6, right: 6 }}
              />
              <YAxis
                domain={yDomain}
                width={44}
                tickFormatter={(v: number) => v.toFixed(1)}
                tick={{ fill: '#78716C', fontSize: 10 }}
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
                cursor={{ stroke: 'rgba(28, 25, 23, 0.2)', strokeDasharray: '3 3' }}
              />

              <Area
                type="monotone"
                dataKey="ewmaWeightKg"
                name="EWMA Trend"
                baseValue={yDomain[0]}
                fill="url(#ewmaAreaGrad)"
                stroke="#4A6B82"
                strokeWidth={2.5}
                dot={
                  weighInCount <= 2
                    ? { r: 3.5, fill: '#4A6B82', stroke: '#FAF9F6', strokeWidth: 1.5 }
                    : false
                }
                activeDot={{ r: 4.5, fill: '#4A6B82', stroke: '#FAF9F6', strokeWidth: 1.5 }}
                connectNulls
                isAnimationActive={false}
              />

              <Line
                type="monotone"
                dataKey="predictedWeightKg"
                name="Predicted"
                stroke="#1C1917"
                strokeOpacity={0.72}
                strokeWidth={1.75}
                strokeDasharray="4 4"
                dot={
                  data.length <= 1
                    ? { r: 3.5, fill: '#1C1917', stroke: '#FAF9F6', strokeWidth: 1.5 }
                    : false
                }
                activeDot={{ r: 3.5, fill: '#1C1917', stroke: '#FAF9F6', strokeWidth: 1.5 }}
                connectNulls
                isAnimationActive={false}
              />

              <Line
                type="monotone"
                dataKey="morningWeightKg"
                name="Morning Scale"
                stroke="none"
                strokeWidth={0}
                dot={{ r: 3.5, fill: '#78716C', stroke: '#FAF9F6', strokeWidth: 1.5 }}
                activeDot={{ r: 5, fill: '#1C1917', stroke: '#FAF9F6', strokeWidth: 1.5 }}
                connectNulls={false}
                isAnimationActive={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
    </motion.section>
  );
}
