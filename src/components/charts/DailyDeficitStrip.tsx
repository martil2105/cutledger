import { useEffect, useMemo, useState } from 'react';
import type { JSX } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { BarShapeProps } from 'recharts';
import { BarChart3, Play } from 'lucide-react';
import type { CutPhase, CutSummary } from '../../types';
import { formatShortDate } from '../../utils/dates';

export interface DailyDeficitStripProps {
  summary: CutSummary;
  onLoadDemo?: () => void;
}

interface DailyBarPoint {
  cutDay: number;
  date: string;
  label: string;
  phase: CutPhase;
  deficitKcal: number;
  estBurnKcal: number | null;
  intakeKcal: number | null;
  biofeedback: number | null;
  preMealHunger: number | null;
  hitProtein: boolean | null;
  barColor: string;
  category: 'deficit' | 'refeed' | 'surplus';
}

interface TooltipPayloadItem {
  payload?: DailyBarPoint;
}

const DEFAULT_WINDOW_DAYS = 30;
const SCROLL_COL_WIDTH_PX = 14;

function classifyDeficit(
  deficitKcal: number,
  phase: CutPhase
): { color: string; category: 'deficit' | 'refeed' | 'surplus' } {
  if (deficitKcal < -100 || (deficitKcal < 0 && phase !== 'refeed')) {
    return { color: '#F43F5E', category: 'surplus' };
  }
  if (phase === 'refeed' || deficitKcal < 150) {
    return { color: '#F59E0B', category: 'refeed' };
  }
  return { color: '#14B8A6', category: 'deficit' };
}

function getBioDotColor(score: number | null): string {
  switch (score) {
    case 5:
      return '#10B981';
    case 4:
      return '#14B8A6';
    case 3:
      return '#71717A';
    case 2:
      return '#F59E0B';
    case 1:
      return '#F43F5E';
    default:
      return '#27272A';
  }
}

function getHungerDotColor(score: number | null): string {
  switch (score) {
    case 1:
      return '#10B981';
    case 2:
      return '#14B8A6';
    case 3:
      return '#71717A';
    case 4:
      return '#F59E0B';
    case 5:
      return '#F43F5E';
    default:
      return '#27272A';
  }
}

function formatKcalTick(v: number): string {
  if (v === 0) return '0';
  const sign = v < 0 ? '-' : '';
  const abs = Math.abs(v);
  if (abs >= 1000) {
    const k = abs / 1000;
    return `${sign}${Number.isInteger(k) ? k : k.toFixed(1)}k`;
  }
  return `${sign}${Math.round(abs)}`;
}

/**
 * Formats a deficit/surplus value using unified debt-impact sign:
 * Deficit (>0) -> "-1,300 kcal", Surplus (<0) -> "+1,010 kcal", Zero -> "0 kcal".
 */
function formatDebtImpactKcal(deficitKcal: number): string {
  const rounded = Math.round(deficitKcal);
  if (rounded > 0) return `-${rounded.toLocaleString()} kcal`;
  if (rounded < 0) return `+${Math.abs(rounded).toLocaleString()} kcal`;
  return '0 kcal';
}

function renderDeficitBar(props: BarShapeProps): JSX.Element {
  const rawX = Number(props.x ?? 0);
  const rawY = Number(props.y ?? 0);
  const rawW = Number(props.width ?? 0);
  const rawH = Number(props.height ?? 0);
  const payload = props.payload as DailyBarPoint | undefined;
  const fill = payload?.barColor ?? '#14B8A6';

  const rectW = Math.max(2, Math.abs(rawW));
  const absH = Math.abs(rawH);
  const rx = Math.min(3, rectW / 2);

  // Near-zero maintenance/refeed bar: render a crisp 3px pill centered on zero line
  if (absH < 3) {
    return (
      <rect
        x={rawX}
        y={rawY - 1.5}
        width={rectW}
        height={3}
        rx={1.5}
        fill={fill}
        fillOpacity={0.95}
      />
    );
  }

  const rectY = rawH < 0 ? rawY + rawH : rawY;
  return (
    <rect
      x={rawX}
      y={rectY}
      width={rectW}
      height={absH}
      rx={rx}
      fill={fill}
      fillOpacity={0.92}
    />
  );
}

function DeficitTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: ReadonlyArray<TooltipPayloadItem>;
}): JSX.Element | null {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0]?.payload;
  if (!pt) return null;

  const isSurplus = pt.category === 'surplus';
  const isRefeed = pt.category === 'refeed';

  const balanceColor = isSurplus
    ? 'text-rose-300'
    : isRefeed
      ? 'text-amber-300'
      : 'text-teal-300';

  const balanceLabel = isSurplus
    ? 'Surplus'
    : isRefeed
      ? pt.phase === 'refeed'
        ? 'Refeed'
        : 'Maintenance'
      : 'Deficit';

  const balanceValue = isSurplus
    ? `+${Math.abs(pt.deficitKcal).toLocaleString()} kcal surplus`
    : isRefeed
      ? pt.deficitKcal === 0
        ? '0 kcal'
        : `${formatDebtImpactKcal(pt.deficitKcal)}`
      : `-${pt.deficitKcal.toLocaleString()} kcal deficit`;

  const phaseText =
    pt.phase === 'sprint' ? 'Sprint' : pt.phase === 'refeed' ? 'Refeed' : 'Moderate';

  return (
    <div className="rounded-xl bg-[#0D0D12]/95 border border-[#2A2A35] px-3 py-2.5 shadow-2xl backdrop-blur-md text-xs min-w-[144px] max-w-[220px]">
      <div className="flex items-center justify-between gap-2 mb-1.5 pb-1 border-b border-[#23232B]">
        <span className="font-semibold text-zinc-100 tabular-nums whitespace-nowrap">
          Day {pt.cutDay} · {formatShortDate(pt.date)}
        </span>
        <span className="text-[10px] uppercase tracking-wider text-zinc-400">{phaseText}</span>
      </div>
      <div className="space-y-1 tabular-nums">
        <div className="flex items-center justify-between gap-3">
          <span className="text-zinc-400">{balanceLabel}</span>
          <span className={`font-semibold whitespace-nowrap ${balanceColor}`}>{balanceValue}</span>
        </div>
        {pt.estBurnKcal !== null && pt.intakeKcal !== null && (
          <div className="flex items-center justify-between gap-3 text-[11px] text-zinc-400">
            <span>Burn / Intake</span>
            <span className="text-zinc-300">
              {Math.round(pt.estBurnKcal).toLocaleString()} /{' '}
              {Math.round(pt.intakeKcal).toLocaleString()}
            </span>
          </div>
        )}
        <div className="flex items-center justify-between gap-3 pt-1 mt-1 border-t border-[#23232B]">
          <span className="flex items-center gap-1.5 text-zinc-300">
            <span
              className="w-2 h-2 rounded-full"
              style={{ backgroundColor: getBioDotColor(pt.biofeedback) }}
            />
            Biofeedback
          </span>
          <span className="text-zinc-200">{pt.biofeedback ?? '—'} / 5</span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-zinc-300">
            <span
              className="w-2 h-2 rounded-full"
              style={{ backgroundColor: getHungerDotColor(pt.preMealHunger) }}
            />
            Pre-Meal Hunger
          </span>
          <span className="text-zinc-200">{pt.preMealHunger ?? '—'} / 5</span>
        </div>
      </div>
    </div>
  );
}

export function DailyDeficitStrip({ summary, onLoadDemo }: DailyDeficitStripProps): JSX.Element {
  const [showAllDays, setShowAllDays] = useState(false);

  const allClosedPoints = useMemo<DailyBarPoint[]>(() => {
    const closed = summary.days
      .filter((d) => d.status === 'closed' && d.deficitKcal !== null)
      .sort((a, b) => a.cutDay - b.cutDay);

    return closed.map((d) => {
      const deficit = Math.round(d.deficitKcal ?? 0);
      const { color, category } = classifyDeficit(deficit, d.phase);
      return {
        cutDay: d.cutDay,
        date: d.date,
        label: `D${d.cutDay}`,
        phase: d.phase,
        deficitKcal: deficit,
        estBurnKcal: d.estBurnKcal,
        intakeKcal: d.intakeKcal,
        biofeedback: d.biofeedback,
        preMealHunger: d.preMealHunger,
        hitProtein: d.hitProtein,
        barColor: color,
        category,
      };
    });
  }, [summary.days]);

  const hasWindowToggle = allClosedPoints.length > DEFAULT_WINDOW_DAYS;

  useEffect(() => {
    if (!hasWindowToggle) {
      setShowAllDays(false);
    }
  }, [hasWindowToggle]);

  const { data, yDomain, avgDeficit, labelIndices, isScrollMode, scrollInnerWidthPx } =
    useMemo(() => {
      const visible =
        hasWindowToggle && !showAllDays
          ? allClosedPoints.slice(-DEFAULT_WINDOW_DAYS)
          : allClosedPoints;

      const vals = visible.map((p) => p.deficitKcal);
      const minVal = vals.length > 0 ? Math.min(0, ...vals) : 0;
      const maxVal = vals.length > 0 ? Math.max(400, ...vals) : 1400;
      const yMin = minVal < 0 ? Math.floor((minVal - 150) / 250) * 250 : 0;
      const yMax = Math.ceil((maxVal + 150) / 250) * 250;

      const mean =
        allClosedPoints.length > 0
          ? allClosedPoints.reduce((acc, p) => acc + p.deficitKcal, 0) / allClosedPoints.length
          : null;

      const scrollActive = hasWindowToggle && showAllDays;
      const innerWidth = scrollActive
        ? Math.max(300, 42 + 8 + visible.length * SCROLL_COL_WIDTH_PX)
        : 0;

      // Choose sparse non-overlapping tick indices matching exact column positions
      const n = visible.length;
      const shown = new Set<number>();
      if (n > 0) {
        const step = scrollActive
          ? 5
          : n <= 7
            ? 1
            : n <= 14
              ? 2
              : n <= 25
                ? 5
                : 6;
        shown.add(0);
        for (let i = step; i < n - 1; i += step) {
          shown.add(i);
        }
        if (n > 1) {
          const lastAdded = Math.max(...shown);
          if (n - 1 - lastAdded < Math.ceil(step * 0.55) && lastAdded > 0) {
            shown.delete(lastAdded);
          }
          shown.add(n - 1);
        }
      }

      return {
        data: visible,
        yDomain: [yMin, yMax] as [number, number],
        avgDeficit: mean,
        labelIndices: shown,
        isScrollMode: scrollActive,
        scrollInnerWidthPx: innerWidth,
      };
    }, [allClosedPoints, hasWindowToggle, showAllDays]);

  const dotSizeClass = isScrollMode
    ? 'w-2 h-2'
    : data.length <= 15
      ? 'w-2.5 h-2.5'
      : data.length <= 24
        ? 'w-2 h-2'
        : 'w-1.5 h-1.5';

  const takeaway = useMemo(() => {
    if (allClosedPoints.length === 0 || avgDeficit === null) {
      return 'Close Day 1 tonight to chart daily calorie deficits aligned with biofeedback & hunger';
    }
    const roundedAvg = Math.round(avgDeficit);
    const avgColor =
      roundedAvg < 0 ? 'text-rose-400' : roundedAvg === 0 ? 'text-amber-400' : 'text-teal-400';
    const avgFormatted =
      roundedAvg < 0
        ? `+${Math.abs(roundedAvg).toLocaleString()} kcal/d`
        : roundedAvg === 0
          ? '0 kcal/d'
          : `-${roundedAvg.toLocaleString()} kcal/d`;

    const rolling7d = summary.rolling7dDeficitKcal;
    const rollingRounded = rolling7d !== null ? Math.round(rolling7d) : null;
    const rollingFormatted =
      rollingRounded === null
        ? null
        : rollingRounded < 0
          ? `+${Math.abs(rollingRounded).toLocaleString()}`
          : rollingRounded === 0
            ? '0'
            : `-${rollingRounded.toLocaleString()}`;

    return (
      <>
        Avg <span className={`${avgColor} font-medium tabular-nums`}>{avgFormatted}</span> across{' '}
        <span className="text-zinc-100 font-medium tabular-nums">{allClosedPoints.length}</span>{' '}
        closed day{allClosedPoints.length === 1 ? '' : 's'}
        {rollingFormatted !== null && (
          <>
            {' '}
            · 7d <span className="text-zinc-200 font-medium tabular-nums">{rollingFormatted}</span>
          </>
        )}
      </>
    );
  }, [allClosedPoints.length, avgDeficit, summary.rolling7dDeficitKcal]);

  const stripBody = (
    <div
      style={
        isScrollMode ? { width: `${scrollInnerWidthPx}px`, minWidth: '100%' } : undefined
      }
    >
      <div className="w-full h-[170px]">
        <ResponsiveContainer width="100%" height={170} minWidth={0}>
          <BarChart
            data={data}
            margin={{ top: 8, right: 8, left: 0, bottom: 2 }}
            barCategoryGap="18%"
          >
            <CartesianGrid stroke="#1E1E26" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="label" hide />
            <YAxis
              domain={yDomain}
              width={42}
              tickFormatter={formatKcalTick}
              tick={{ fill: '#71717A', fontSize: 10 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              wrapperStyle={{ zIndex: 30, pointerEvents: 'none' }}
              content={(props) => (
                <DeficitTooltip
                  active={props.active}
                  payload={props.payload as ReadonlyArray<TooltipPayloadItem>}
                />
              )}
              cursor={{ fill: '#27272A', fillOpacity: 0.35 }}
            />
            <ReferenceLine y={0} stroke="#3F3F46" strokeWidth={1} />
            <Bar
              dataKey="deficitKcal"
              maxBarSize={24}
              shape={renderDeficitBar}
              isAnimationActive={false}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Aligned Biofeedback & Pre-Meal Hunger Dot Strip */}
      <div className="mt-1 pt-2 border-t border-[#23232B]/80 space-y-1.5">
        {/* Biofeedback Row */}
        <div className="flex items-center pr-[8px]">
          <span className="w-[42px] shrink-0 pr-2 text-right text-[10px] font-medium text-zinc-400 tracking-wide">
            Bio
          </span>
          <div
            className="flex-1 grid items-center"
            style={{
              gridTemplateColumns: isScrollMode
                ? `repeat(${data.length}, minmax(12px, 1fr))`
                : `repeat(${data.length}, minmax(0, 1fr))`,
            }}
          >
            {data.map((pt) => (
              <div
                key={`bio-${pt.cutDay}`}
                className="flex justify-center"
                title={`Day ${pt.cutDay} (${formatShortDate(pt.date)}): Biofeedback ${pt.biofeedback ?? '—'}/5`}
              >
                <span
                  className={`${dotSizeClass} rounded-full`}
                  style={{ backgroundColor: getBioDotColor(pt.biofeedback) }}
                />
              </div>
            ))}
          </div>
        </div>

        {/* Pre-Meal Hunger Row */}
        <div className="flex items-center pr-[8px]">
          <span className="w-[42px] shrink-0 pr-2 text-right text-[10px] font-medium text-zinc-400 tracking-wide">
            Hng
          </span>
          <div
            className="flex-1 grid items-center"
            style={{
              gridTemplateColumns: isScrollMode
                ? `repeat(${data.length}, minmax(12px, 1fr))`
                : `repeat(${data.length}, minmax(0, 1fr))`,
            }}
          >
            {data.map((pt) => (
              <div
                key={`hng-${pt.cutDay}`}
                className="flex justify-center"
                title={`Day ${pt.cutDay} (${formatShortDate(pt.date)}): Pre-Meal Hunger ${pt.preMealHunger ?? '—'}/5`}
              >
                <span
                  className={`${dotSizeClass} rounded-full`}
                  style={{ backgroundColor: getHungerDotColor(pt.preMealHunger) }}
                />
              </div>
            ))}
          </div>
        </div>

        {/* Aligned Day Ticks Row */}
        <div className="flex items-center pr-[8px] pt-0.5">
          <span className="w-[42px] shrink-0" />
          <div
            className="flex-1 grid items-center h-3.5"
            style={{
              gridTemplateColumns: isScrollMode
                ? `repeat(${data.length}, minmax(12px, 1fr))`
                : `repeat(${data.length}, minmax(0, 1fr))`,
            }}
          >
            {data.map((pt, idx) => {
              const alignClass =
                data.length <= 5
                  ? 'left-1/2 -translate-x-1/2'
                  : idx === 0
                    ? 'left-0'
                    : idx === data.length - 1
                      ? 'right-0'
                      : 'left-1/2 -translate-x-1/2';

              return (
                <div key={`tick-${pt.cutDay}`} className="relative h-full">
                  {labelIndices.has(idx) && (
                    <span
                      className={`absolute top-0 text-[10px] text-zinc-500 tabular-nums whitespace-nowrap ${alignClass}`}
                    >
                      {pt.label}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <section
      aria-label="Daily Deficit and Biofeedback Strip"
      className="rounded-2xl bg-[#121216] border border-[#23232B] p-4"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <BarChart3 className="w-4 h-4 text-teal-400 shrink-0" />
            <h2 className="text-[14px] min-[360px]:text-[15px] font-semibold tracking-tight text-zinc-100">
              Deficit &amp; Biofeedback
            </h2>
          </div>
          <p className="text-[13px] leading-snug text-zinc-400 mt-1">{takeaway}</p>
        </div>
        {summary.proteinHitRatePct !== null && (
          <span className="shrink-0 rounded-full bg-zinc-900 border border-[#23232B] px-2 py-0.5 min-[360px]:px-2.5 text-[10.5px] min-[360px]:text-[11px] font-medium text-zinc-300 tabular-nums whitespace-nowrap">
            {Math.round(summary.proteinHitRatePct)}% protein
          </span>
        )}
      </div>

      {/* Inline Legend + Optional 30d/All Window Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2 mt-3 mb-2">
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[11px] text-zinc-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#14B8A6]" />
            Deficit
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#F59E0B]" />
            Refeed / Maint
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#F43F5E]" />
            Surplus
          </span>
        </div>

        {hasWindowToggle && (
          <div
            className="inline-flex items-center rounded-xl bg-[#0D0D11] border border-[#23232B] p-0.5"
            role="group"
            aria-label="Daily deficit window"
          >
            <button
              type="button"
              onClick={() => setShowAllDays(false)}
              className={`min-h-[44px] px-2.5 rounded-lg text-[11px] font-medium tabular-nums active:scale-[0.97] transition-transform ${
                !showAllDays
                  ? 'bg-zinc-800 text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Last {DEFAULT_WINDOW_DAYS}d
            </button>
            <button
              type="button"
              onClick={() => setShowAllDays(true)}
              className={`min-h-[44px] px-2.5 rounded-lg text-[11px] font-medium tabular-nums active:scale-[0.97] transition-transform ${
                showAllDays
                  ? 'bg-zinc-800 text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              All ({allClosedPoints.length})
            </button>
          </div>
        )}
      </div>

      {data.length === 0 ? (
        <div className="h-[175px] rounded-xl bg-[#0D0D11] border border-dashed border-[#23232B] flex flex-col items-center justify-center px-4 text-center">
          <p className="text-xs text-zinc-400 max-w-[255px] leading-relaxed">
            No closed days yet. Daily deficit bars and aligned Bio/Hunger dots appear once you close
            your first evening OMAD log.
          </p>
          {onLoadDemo && (
            <button
              type="button"
              onClick={onLoadDemo}
              className="mt-3 min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-[#2A2A35] px-4 py-2 text-xs font-medium text-zinc-200 active:scale-[0.97] transition-transform"
            >
              <Play className="w-3.5 h-3.5 text-teal-400" />
              Preview 21-Day Demo
            </button>
          )}
        </div>
      ) : (
        <div>
          {isScrollMode ? (
            <div className="overflow-x-auto pb-1 -mx-1 px-1">{stripBody}</div>
          ) : (
            stripBody
          )}

          {/* Compact Score Scale Key */}
          <div className="flex items-center justify-between pt-2 text-[10px] text-zinc-500">
            <span>
              Bio 5→1 · Hng 1→5
              {isScrollMode ? ' · Swipe horizontally' : ''}
            </span>
            <span className="inline-flex items-center gap-1">
              <span>Good</span>
              <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
              <span className="w-1.5 h-1.5 rounded-full bg-[#14B8A6]" />
              <span className="w-1.5 h-1.5 rounded-full bg-[#71717A]" />
              <span className="w-1.5 h-1.5 rounded-full bg-[#F59E0B]" />
              <span className="w-1.5 h-1.5 rounded-full bg-[#F43F5E]" />
              <span>Strained</span>
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
