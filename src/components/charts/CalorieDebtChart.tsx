import { useMemo } from 'react';
import type { JSX } from 'react';
import {
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { TrendingDown } from 'lucide-react';
import type { ComputedDayMetrics, CutPhase, CutSummary, PlannedBurndownPoint, UserConfig } from '../../types';
import { addDays, formatShortDate } from '../../utils/dates';

export interface CalorieDebtChartProps {
  config: UserConfig;
  summary: CutSummary;
}

interface DebtChartPoint {
  cutDay: number;
  date: string;
  label: string;
  phase: CutPhase | null;
  plannedDebt: number | null;
  actualDebt: number | null;
  projectedDebt: number | null;
  isOpenDay: boolean;
}

interface TooltipPayloadItem {
  payload?: DebtChartPoint;
}

function formatKcalTick(value: number): string {
  if (value === 0) return '0';
  if (Math.abs(value) >= 1000) {
    const k = value / 1000;
    return Number.isInteger(k) ? `${k}k` : `${k.toFixed(1)}k`;
  }
  return String(Math.round(value));
}

function phaseLabel(phase: CutPhase | null): string {
  if (phase === 'sprint') return 'Sprint';
  if (phase === 'refeed') return 'Refeed';
  if (phase === 'moderate') return 'Moderate';
  return 'Start';
}

function buildLinearTicks(maxDay: number): number[] {
  if (maxDay <= 1) return [0, 1];
  let step = 7;
  if (maxDay <= 21) step = 5;
  else if (maxDay <= 35) step = 7;
  else if (maxDay <= 60) step = 10;
  else if (maxDay <= 90) step = 15;
  else step = Math.ceil(maxDay / 5 / 5) * 5;

  const ticks: number[] = [0];
  for (let d = step; d < maxDay; d += step) {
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

function DebtTooltip({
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
    <div className="rounded-xl bg-[#0D0D12]/95 border border-[#2A2A35] px-3 py-2.5 shadow-2xl backdrop-blur-md text-xs min-w-[168px]">
      <div className="flex items-center justify-between gap-3 mb-1.5 pb-1 border-b border-[#23232B]">
        <span className="font-semibold text-zinc-100 tabular-nums">
          {pt.cutDay === 0 ? 'Start' : `Day ${pt.cutDay}`} · {formatShortDate(pt.date)}
        </span>
        <span className="text-[10px] uppercase tracking-wider text-zinc-400">
          {phaseLabel(pt.phase)}
        </span>
      </div>
      <div className="space-y-1 tabular-nums">
        {pt.actualDebt !== null && (
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-1.5 text-zinc-300">
              <span className="w-2 h-2 rounded-full bg-[#14B8A6]" />
              {pt.isOpenDay ? 'Actual (open)' : 'Actual'}
            </span>
            <span className="font-medium text-teal-300">
              {Math.round(pt.actualDebt).toLocaleString()} kcal
            </span>
          </div>
        )}
        {pt.plannedDebt !== null && (
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-1.5 text-zinc-400">
              <span className="w-2 h-0.5 bg-[#71717A]" />
              Planned
            </span>
            <span className="text-zinc-300">
              {Math.round(pt.plannedDebt).toLocaleString()} kcal
            </span>
          </div>
        )}
        {pt.projectedDebt !== null && (
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-1.5 text-zinc-300">
              <span className="w-2 h-0.5 bg-[#38BDF8]" />
              7d Pace
            </span>
            <span className="font-medium text-sky-300">
              {Math.round(pt.projectedDebt).toLocaleString()} kcal
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

export function CalorieDebtChart({ config, summary }: CalorieDebtChartProps): JSX.Element {
  const { data, maxCutDay, yMax, xTicks, plannedFinishDate, hasProjection } = useMemo(() => {
    const plannedByDay = new Map<number, PlannedBurndownPoint>();
    for (const pt of summary.plannedCurve) {
      plannedByDay.set(pt.cutDay, pt);
    }

    const dayByCutDay = new Map<number, ComputedDayMetrics>();
    let lastClosedDay: number | null = null;
    let lastLoggedDay = 0;
    for (const d of summary.days) {
      dayByCutDay.set(d.cutDay, d);
      if (d.cutDay > lastLoggedDay) lastLoggedDay = d.cutDay;
      if (d.status === 'closed' && (lastClosedDay === null || d.cutDay > lastClosedDay)) {
        lastClosedDay = d.cutDay;
      }
    }

    const plannedEndPoint =
      summary.plannedCurve.length > 0
        ? summary.plannedCurve[summary.plannedCurve.length - 1]
        : null;
    const plannedEndDay = plannedEndPoint ? plannedEndPoint.cutDay : 30;
    const finishDateFromPlan = plannedEndPoint
      ? plannedEndPoint.date
      : addDays(config.startDate, plannedEndDay - 1);

    const canProject =
      summary.closedDaysCount > 0 &&
      summary.daysRemainingAtPace !== null &&
      summary.daysRemainingAtPace > 0 &&
      summary.remainingDebtKcal > 0 &&
      summary.projectedFinishDate !== null;

    const actualEndDay =
      summary.closedDaysCount > 0
        ? Math.max(summary.currentCutDay, lastClosedDay ?? 0, lastLoggedDay)
        : lastLoggedDay;

    const projStartDay = Math.max(actualEndDay, summary.currentCutDay, 0);
    const projEndDay = canProject ? projStartDay + (summary.daysRemainingAtPace ?? 0) : 0;

    const rawMax = Math.max(plannedEndDay, actualEndDay, canProject ? projEndDay : 0, 14);
    const maxCap = Math.max(plannedEndDay + 21, projStartDay + 35, 65);
    const computedMaxCutDay = Math.min(rawMax, maxCap);

    const points: DebtChartPoint[] = [];
    let carryActual = config.startingCalorieDebtKcal;

    for (let cutDay = 0; cutDay <= computedMaxCutDay; cutDay++) {
      const plannedPt = plannedByDay.get(cutDay);
      const loggedDay = dayByCutDay.get(cutDay);
      const date =
        loggedDay?.date ??
        plannedPt?.date ??
        (cutDay === 0 ? addDays(config.startDate, -1) : addDays(config.startDate, cutDay - 1));

      const plannedDebt =
        cutDay === 0
          ? (plannedPt?.plannedRemainingDebtKcal ?? config.startingCalorieDebtKcal)
          : (plannedPt?.plannedRemainingDebtKcal ?? null);

      let actualDebt: number | null = null;
      let isOpenDay = false;

      if (summary.closedDaysCount > 0) {
        if (cutDay === 0) {
          actualDebt = config.startingCalorieDebtKcal;
        } else if (cutDay <= actualEndDay) {
          if (loggedDay) {
            if (loggedDay.status === 'closed') {
              carryActual = loggedDay.remainingDebtKcal;
            } else if (loggedDay.status === 'open') {
              isOpenDay = true;
            }
          }
          actualDebt = carryActual;
        }
      } else if (lastLoggedDay > 0) {
        // Morning logged on Day 1 (open) — debt stays completely untouched at starting value
        if (cutDay === 0) {
          actualDebt = config.startingCalorieDebtKcal;
        } else if (cutDay <= lastLoggedDay) {
          actualDebt = config.startingCalorieDebtKcal;
          isOpenDay = loggedDay?.status === 'open';
        }
      }

      let projectedDebt: number | null = null;
      if (canProject && cutDay >= projStartDay && cutDay <= projEndDay) {
        const span = summary.daysRemainingAtPace ?? 1;
        const fraction = Math.min(1, (cutDay - projStartDay) / span);
        projectedDebt = Math.max(0, Math.round(summary.remainingDebtKcal * (1 - fraction)));
      }

      points.push({
        cutDay,
        date,
        label: cutDay === 0 ? 'Start' : `D${cutDay}`,
        phase: loggedDay?.phase ?? plannedPt?.phase ?? null,
        plannedDebt,
        actualDebt,
        projectedDebt,
        isOpenDay,
      });
    }

    const peakDebt = Math.max(
      config.startingCalorieDebtKcal,
      summary.remainingDebtKcal,
      ...points.map((p) => p.actualDebt ?? 0),
      5000
    );
    const computedYMax = Math.ceil(peakDebt / 5000) * 5000;

    return {
      data: points,
      maxCutDay: computedMaxCutDay,
      yMax: computedYMax,
      xTicks: buildLinearTicks(computedMaxCutDay),
      plannedFinishDate: finishDateFromPlan,
      hasProjection: canProject,
    };
  }, [config.startDate, config.startingCalorieDebtKcal, summary]);

  const takeaway = useMemo(() => {
    if (summary.remainingDebtKcal <= 0 && summary.closedDaysCount > 0) {
      return (
        <>
          <span className="text-teal-400 font-medium">Goal reached</span> — 0 kcal remaining across{' '}
          <span className="text-zinc-100 font-medium tabular-nums">{summary.closedDaysCount}</span>{' '}
          closed days
        </>
      );
    }
    if (summary.closedDaysCount === 0) {
      const hasOpen = summary.days.some((d) => d.status === 'open');
      return (
        <>
          <span className="text-zinc-100 font-medium tabular-nums">
            {config.startingCalorieDebtKcal.toLocaleString()} kcal
          </span>{' '}
          planned (Sprint → Refeed → Moderate) ·{' '}
          {hasOpen
            ? 'Close Day 1 tonight to start burndown'
            : `Target ~${formatShortDate(plannedFinishDate)}`}
        </>
      );
    }
    if (hasProjection && summary.projectedFinishDate && summary.daysRemainingAtPace !== null) {
      return (
        <>
          <span className="text-teal-400 font-medium tabular-nums">
            {Math.round(summary.remainingDebtKcal).toLocaleString()} kcal
          </span>{' '}
          left · Projected finish{' '}
          <span className="text-sky-400 font-medium">{formatShortDate(summary.projectedFinishDate)}</span>{' '}
          <span className="tabular-nums text-zinc-500">({summary.daysRemainingAtPace}d at 7d pace)</span>
        </>
      );
    }
    return (
      <>
        <span className="text-teal-400 font-medium tabular-nums">
          {Math.round(summary.remainingDebtKcal).toLocaleString()} kcal
        </span>{' '}
        left · 7d pace paused in refeed/maintenance
      </>
    );
  }, [config.startingCalorieDebtKcal, hasProjection, plannedFinishDate, summary]);

  const visibleMilestones = useMemo(
    () =>
      summary.milestones.filter(
        (m) => m.remainingDebtKcal >= 0 && m.remainingDebtKcal <= yMax
      ),
    [summary.milestones, yMax]
  );

  return (
    <section
      aria-label="Calorie Debt Burndown Chart"
      className="rounded-2xl bg-[#121216] border border-[#23232B] p-4 overflow-hidden"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <TrendingDown className="w-4 h-4 text-teal-400 shrink-0" />
            <h2 className="text-[15px] font-semibold tracking-tight text-zinc-100 truncate">
              Calorie Debt Burndown
            </h2>
          </div>
          <p className="text-[13px] leading-snug text-zinc-400 mt-1">{takeaway}</p>
        </div>
        <span className="shrink-0 rounded-full bg-teal-500/10 border border-teal-500/20 px-2.5 py-0.5 text-[11px] font-medium text-teal-300 tabular-nums">
          {Math.round(summary.debtProgressPct)}% cleared
        </span>
      </div>

      {/* Inline Legend */}
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 mt-3 mb-2 text-[11px] text-zinc-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 h-0.5 rounded-full bg-[#14B8A6]" />
          Actual
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 border-t-[1.5px] border-dashed border-[#71717A]" />
          Planned Curve
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 border-t-[1.5px] border-dashed border-[#38BDF8]" />
          7d Pace Projection
        </span>
      </div>

      <div className="w-full h-[220px]">
        <ResponsiveContainer width="100%" height={220} minWidth={0}>
          <ComposedChart data={data} margin={{ top: 10, right: 8, left: 0, bottom: 2 }}>
            <CartesianGrid stroke="#1E1E26" strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="cutDay"
              type="number"
              domain={[0, maxCutDay]}
              ticks={xTicks}
              tickFormatter={(v: number) => (v === 0 ? 'Start' : `D${v}`)}
              tick={{ fill: '#71717A', fontSize: 10 }}
              axisLine={{ stroke: '#23232B' }}
              tickLine={false}
              minTickGap={28}
            />
            <YAxis
              domain={[0, yMax]}
              width={40}
              tickFormatter={formatKcalTick}
              tick={{ fill: '#71717A', fontSize: 10 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              content={(props) => (
                <DebtTooltip
                  active={props.active}
                  payload={props.payload as ReadonlyArray<TooltipPayloadItem>}
                />
              )}
              cursor={{ stroke: '#3F3F46', strokeDasharray: '3 3' }}
            />

            {visibleMilestones.map((m) => {
              const crossed =
                summary.closedDaysCount > 0 && summary.remainingDebtKcal <= m.remainingDebtKcal;
              const labelPosition =
                m.remainingDebtKcal > yMax * 0.9 ? 'insideTopRight' : 'insideBottomRight';
              return (
                <ReferenceLine
                  key={m.label}
                  y={m.remainingDebtKcal}
                  stroke={crossed ? '#14B8A6' : '#3F3F46'}
                  strokeOpacity={crossed ? 0.5 : 0.65}
                  strokeDasharray="2 4"
                  label={{
                    value: m.label,
                    position: labelPosition,
                    fill: crossed ? '#2DD4BF' : '#A1A1AA',
                    fontSize: 10,
                    fontWeight: 500,
                    offset: 5,
                  }}
                />
              );
            })}

            <Line
              type="monotone"
              dataKey="plannedDebt"
              name="Planned"
              stroke="#52525B"
              strokeWidth={1.75}
              strokeDasharray="4 4"
              dot={false}
              activeDot={{ r: 3.5, fill: '#A1A1AA', stroke: '#09090B', strokeWidth: 1.5 }}
              connectNulls
              isAnimationActive={false}
            />

            {hasProjection && (
              <Line
                type="linear"
                dataKey="projectedDebt"
                name="7d Pace"
                stroke="#38BDF8"
                strokeWidth={2}
                strokeDasharray="4 4"
                dot={false}
                activeDot={{ r: 4, fill: '#38BDF8', stroke: '#09090B', strokeWidth: 1.5 }}
                connectNulls
                isAnimationActive={false}
              />
            )}

            <Line
              type="monotone"
              dataKey="actualDebt"
              name="Actual"
              stroke="#14B8A6"
              strokeWidth={2.5}
              dot={
                summary.closedDaysCount <= 1
                  ? { r: 3.5, fill: '#14B8A6', stroke: '#09090B', strokeWidth: 1.5 }
                  : false
              }
              activeDot={{ r: 4.5, fill: '#14B8A6', stroke: '#09090B', strokeWidth: 1.5 }}
              connectNulls
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
