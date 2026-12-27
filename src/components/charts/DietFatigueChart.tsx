import { useMemo } from 'react';
import type { JSX } from 'react';
import {
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, CheckCircle2, Flame, Play } from 'lucide-react';
import type { CutSummary } from '../../types';
import { formatShortDate } from '../../utils/dates';

export interface DietFatigueChartProps {
  summary: CutSummary;
  onLoadDemo?: () => void;
}

interface FatigueChartPoint {
  cutDay: number;
  date: string;
  rolling7dHunger: number | null;
  rolling7dBiofeedback: number | null;
  rawHunger: number | null;
  rawBiofeedback: number | null;
  refeedAdvisory: boolean;
}

interface DayBand {
  startDay: number;
  endDay: number;
}

interface TooltipPayloadItem {
  payload?: FatigueChartPoint;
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

function extractContiguousBands(days: number[]): DayBand[] {
  if (days.length === 0) return [];
  const sorted = [...days].sort((a, b) => a - b);
  const bands: DayBand[] = [];
  let start = sorted[0];
  let end = sorted[0];

  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] <= end + 1) {
      end = sorted[i];
    } else {
      bands.push({ startDay: start, endDay: end });
      start = sorted[i];
      end = sorted[i];
    }
  }
  bands.push({ startDay: start, endDay: end });
  return bands;
}

function formatBand(band: DayBand): string {
  return band.startDay === band.endDay
    ? `D${band.startDay}`
    : `D${band.startDay}–D${band.endDay}`;
}

function FatigueTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: ReadonlyArray<TooltipPayloadItem>;
}): JSX.Element | null {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0]?.payload;
  if (!pt) return null;

  return (
    <div className="rounded-xl bg-[#0D0D12]/95 border border-[#2A2A35] px-3 py-2.5 shadow-2xl backdrop-blur-md text-xs min-w-[144px] max-w-[220px]">
      <div className="flex items-center justify-between gap-2 mb-1.5 pb-1 border-b border-[#23232B]">
        <span className="font-semibold text-zinc-100 tabular-nums whitespace-nowrap">
          Day {pt.cutDay} · {formatShortDate(pt.date)}
        </span>
        {pt.refeedAdvisory && (
          <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-rose-300">
            Advisory
          </span>
        )}
      </div>
      <div className="space-y-1 tabular-nums">
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-zinc-300">
            <span className="w-2.5 h-0.5 rounded-full bg-[#F59E0B]" />
            7d Hunger
          </span>
          <span className="font-medium text-amber-300">
            {pt.rolling7dHunger !== null ? `${pt.rolling7dHunger.toFixed(2)} / 5` : '—'}
          </span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-zinc-300">
            <span className="w-2.5 h-0.5 rounded-full bg-[#10B981]" />
            7d Biofeedback
          </span>
          <span className="font-medium text-emerald-300">
            {pt.rolling7dBiofeedback !== null ? `${pt.rolling7dBiofeedback.toFixed(2)} / 5` : '—'}
          </span>
        </div>
        {(pt.rawHunger !== null || pt.rawBiofeedback !== null) && (
          <div className="pt-1 mt-1 border-t border-[#23232B] flex items-center justify-between text-[11px] text-zinc-400">
            <span>Day raw</span>
            <span>
              Hng {pt.rawHunger ?? '—'} · Bio {pt.rawBiofeedback ?? '—'}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

export function DietFatigueChart({ summary, onLoadDemo }: DietFatigueChartProps): JSX.Element {
  const {
    data,
    hasData,
    hungerPointCount,
    bioPointCount,
    minDay,
    maxDay,
    xTicks,
    advisoryBands,
    highHungerBands,
  } = useMemo(() => {
    const sorted = [...summary.days].sort((a, b) => a.cutDay - b.cutDay);
    const pts: FatigueChartPoint[] = sorted.map((d) => ({
      cutDay: d.cutDay,
      date: d.date,
      rolling7dHunger: d.rolling7dHunger,
      rolling7dBiofeedback: d.rolling7dBiofeedback,
      rawHunger: d.preMealHunger,
      rawBiofeedback: d.biofeedback,
      refeedAdvisory: d.refeedAdvisory,
    }));

    const hCount = pts.filter((p) => p.rolling7dHunger !== null).length;
    const bCount = pts.filter((p) => p.rolling7dBiofeedback !== null).length;
    const populated = hCount > 0 || bCount > 0;

    const advisoryDays = pts.filter((p) => p.refeedAdvisory).map((p) => p.cutDay);
    const highHungerOnlyDays = pts
      .filter((p) => !p.refeedAdvisory && p.rolling7dHunger !== null && p.rolling7dHunger >= 3.6)
      .map((p) => p.cutDay);

    const firstDay = pts.length > 0 ? pts[0].cutDay : 1;
    const lastDay = pts.length > 0 ? pts[pts.length - 1].cutDay : 1;

    return {
      data: pts,
      hasData: populated,
      hungerPointCount: hCount,
      bioPointCount: bCount,
      minDay: firstDay,
      maxDay: lastDay,
      xTicks: buildDayTicks(firstDay, lastDay),
      advisoryBands: extractContiguousBands(advisoryDays),
      highHungerBands: extractContiguousBands(highHungerOnlyDays),
    };
  }, [summary.days]);

  const latestAdvisoryBand =
    advisoryBands.length > 0 ? advisoryBands[advisoryBands.length - 1] : null;

  const hungerText =
    summary.latestRolling7dHunger !== null ? summary.latestRolling7dHunger.toFixed(1) : '—';
  const bioText =
    summary.latestRolling7dBiofeedback !== null
      ? summary.latestRolling7dBiofeedback.toFixed(1)
      : '—';

  const takeaway = useMemo(() => {
    if (!hasData) {
      return 'Tracks 7-day rolling pre-meal hunger vs. waking biofeedback to time refeeds objectively';
    }
    if (summary.refeedAdvisoryActive) {
      return (
        <>
          <span className="text-rose-400 font-medium">Refeed Advisory active</span> · 7d Hunger{' '}
          <span className="text-amber-300 font-medium tabular-nums">{hungerText}</span> vs. Bio{' '}
          <span className="text-emerald-300 font-medium tabular-nums">{bioText}</span>
        </>
      );
    }
    if (latestAdvisoryBand) {
      return (
        <>
          7d Hunger <span className="text-amber-300 font-medium tabular-nums">{hungerText}</span> ·
          Bio <span className="text-emerald-300 font-medium tabular-nums">{bioText}</span> ·
          Refeed Advisory fired {formatBand(latestAdvisoryBand)}
        </>
      );
    }
    return (
      <>
        7d Hunger <span className="text-amber-300 font-medium tabular-nums">{hungerText}</span> vs.
        Biofeedback <span className="text-emerald-300 font-medium tabular-nums">{bioText}</span> ·
        Fatigue well-controlled
      </>
    );
  }, [bioText, hasData, hungerText, latestAdvisoryBand, summary.refeedAdvisoryActive]);

  const domainX: [number, number] =
    minDay === maxDay ? [minDay - 0.5, maxDay + 0.5] : [minDay, maxDay];

  return (
    <section
      aria-label="Diet Fatigue Radar Chart"
      className="rounded-2xl bg-[#121216] border border-[#23232B] p-4"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <Flame className="w-4 h-4 text-amber-400 shrink-0" />
            <h2 className="text-[14px] min-[360px]:text-[15px] font-semibold tracking-tight text-zinc-100">
              Diet Fatigue Radar
            </h2>
          </div>
          <p className="text-[13px] leading-snug text-zinc-400 mt-1">{takeaway}</p>
        </div>

        {summary.refeedAdvisoryActive ? (
          <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-rose-500/15 border border-rose-500/35 px-2 py-0.5 min-[360px]:px-2.5 text-[10.5px] min-[360px]:text-[11px] font-semibold text-rose-300 whitespace-nowrap">
            <AlertTriangle className="w-3 h-3 shrink-0" />
            Refeed Advisory
          </span>
        ) : latestAdvisoryBand ? (
          <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 min-[360px]:px-2.5 text-[10.5px] min-[360px]:text-[11px] font-medium text-amber-300 tabular-nums whitespace-nowrap">
            <AlertTriangle className="w-3 h-3 shrink-0" />
            Refeed {formatBand(latestAdvisoryBand)}
          </span>
        ) : null}
      </div>

      {/* Refeed Advisory / Status Banner */}
      {summary.refeedAdvisoryActive ? (
        <div className="mt-3 rounded-xl bg-rose-500/10 border border-rose-500/30 px-3 py-2.5 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <div className="text-xs leading-snug text-rose-200">
            <span className="font-semibold text-rose-100">Refeed Advisory Active:</span> 7d hunger
            crossed ≥3.6 with low recovery (≤2.6) or sustained ≥4.0 hunger. Consider 2–3 days at
            maintenance to restore training output.
          </div>
        </div>
      ) : latestAdvisoryBand ? (
        <div className="mt-3 rounded-xl bg-amber-500/10 border border-amber-500/25 px-3 py-2.5 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs leading-snug text-amber-200/95">
            <span className="font-semibold text-amber-100">
              Refeed Advisory ({formatBand(latestAdvisoryBand)}):
            </span>{' '}
            Fatigue peaked during {formatBand(latestAdvisoryBand)} and has since recovered (7d
            Hunger <span className="tabular-nums font-medium">{hungerText}</span> · Bio{' '}
            <span className="tabular-nums font-medium">{bioText}</span>).
          </div>
        </div>
      ) : hasData ? (
        <div className="mt-3 rounded-xl bg-emerald-500/8 border border-emerald-500/20 px-3 py-2 flex items-center gap-2 text-xs text-emerald-300">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>Recovery nominal — no refeed advisory triggered yet</span>
        </div>
      ) : null}

      {/* Inline Legend */}
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 mt-3 mb-2 text-[11px] text-zinc-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 h-0.5 rounded-full bg-[#F59E0B]" />
          7d Hunger (1–5)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 h-0.5 rounded-full bg-[#10B981]" />
          7d Biofeedback (1–5)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-rose-500/30 border border-rose-500/45" />
          Refeed Zone
        </span>
      </div>

      {!hasData ? (
        <div className="h-[175px] rounded-xl bg-[#0D0D11] border border-dashed border-[#23232B] flex flex-col items-center justify-center px-4 text-center">
          <p className="text-xs text-zinc-400 max-w-[255px] leading-relaxed">
            Log AM biofeedback and PM pre-meal hunger to chart rolling diet fatigue and automated
            refeed advisories.
          </p>
          {onLoadDemo && (
            <button
              type="button"
              onClick={onLoadDemo}
              className="mt-3 min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-[#2A2A35] px-4 py-2 text-xs font-medium text-zinc-200 active:scale-[0.97] transition-transform"
            >
              <Play className="w-3.5 h-3.5 text-amber-400" />
              Preview 21-Day Demo
            </button>
          )}
        </div>
      ) : (
        <div className="w-full h-[210px]">
          <ResponsiveContainer width="100%" height={210} minWidth={0}>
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
                domain={[1, 5]}
                ticks={[1, 2, 3, 4, 5]}
                width={26}
                tick={{ fill: '#71717A', fontSize: 10 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                wrapperStyle={{ zIndex: 30, pointerEvents: 'none' }}
                content={(props) => (
                  <FatigueTooltip
                    active={props.active}
                    payload={props.payload as ReadonlyArray<TooltipPayloadItem>}
                  />
                )}
                cursor={{ stroke: '#3F3F46', strokeDasharray: '3 3' }}
              />

              {/* High-hunger warning bands (>= 3.6) */}
              {highHungerBands.map((band) => (
                <ReferenceArea
                  key={`hng-${band.startDay}-${band.endDay}`}
                  x1={Math.max(domainX[0], band.startDay - 0.45)}
                  x2={Math.min(domainX[1], band.endDay + 0.45)}
                  y1={1}
                  y2={5}
                  fill="#F59E0B"
                  fillOpacity={0.08}
                  strokeOpacity={0}
                />
              ))}

              {/* Refeed Advisory vertical danger bands */}
              {advisoryBands.map((band) => (
                <ReferenceArea
                  key={`adv-${band.startDay}-${band.endDay}`}
                  x1={Math.max(domainX[0], band.startDay - 0.45)}
                  x2={Math.min(domainX[1], band.endDay + 0.45)}
                  y1={1}
                  y2={5}
                  fill="#F43F5E"
                  fillOpacity={0.16}
                  stroke="#F43F5E"
                  strokeOpacity={0.28}
                />
              ))}

              {/* Threshold labels placed outside the [2.6, 3.6] corridor */}
              <ReferenceLine
                y={3.6}
                stroke="#F59E0B"
                strokeOpacity={0.42}
                strokeDasharray="3 3"
                label={{
                  value: '3.6 Hunger',
                  position: 'insideBottomRight',
                  fill: '#F59E0B',
                  fontSize: 9,
                  offset: 4,
                }}
              />
              <ReferenceLine
                y={2.6}
                stroke="#10B981"
                strokeOpacity={0.42}
                strokeDasharray="3 3"
                label={{
                  value: '2.6 Recovery',
                  position: 'insideTopRight',
                  fill: '#10B981',
                  fontSize: 9,
                  offset: 4,
                }}
              />

              <Line
                type="monotone"
                dataKey="rolling7dHunger"
                name="7d Hunger"
                stroke="#F59E0B"
                strokeWidth={2.5}
                dot={
                  hungerPointCount <= 2
                    ? { r: 3.5, fill: '#F59E0B', stroke: '#09090B', strokeWidth: 1.5 }
                    : false
                }
                activeDot={{ r: 4.5, fill: '#F59E0B', stroke: '#09090B', strokeWidth: 1.5 }}
                connectNulls
                isAnimationActive={false}
              />

              <Line
                type="monotone"
                dataKey="rolling7dBiofeedback"
                name="7d Biofeedback"
                stroke="#10B981"
                strokeWidth={2.5}
                dot={
                  bioPointCount <= 2
                    ? { r: 3.5, fill: '#10B981', stroke: '#09090B', strokeWidth: 1.5 }
                    : false
                }
                activeDot={{ r: 4.5, fill: '#10B981', stroke: '#09090B', strokeWidth: 1.5 }}
                connectNulls
                isAnimationActive={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
