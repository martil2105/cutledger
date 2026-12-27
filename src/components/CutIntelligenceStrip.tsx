import type { JSX } from 'react';
import { Brain, Clock, Gauge } from 'lucide-react';
import type { CutIntelligence, PaceSafetyStatus, WeeklyPaceInsight } from '../types';

export interface CutIntelligenceStripProps {
  intelligence: CutIntelligence;
  isFreshEmpty?: boolean;
}

function getPaceStyles(status: PaceSafetyStatus): {
  badge: string;
  marker: string;
  value: string;
} {
  switch (status) {
    case 'optimal':
      return {
        badge: 'bg-emerald-500/12 border-emerald-500/30 text-emerald-300',
        marker: 'bg-emerald-400',
        value: 'text-emerald-300',
      };
    case 'warning':
      return {
        badge: 'bg-amber-500/12 border-amber-500/30 text-amber-300',
        marker: 'bg-amber-400',
        value: 'text-amber-300',
      };
    case 'below':
      return {
        badge: 'bg-sky-500/10 border-sky-500/25 text-sky-300',
        marker: 'bg-sky-400',
        value: 'text-sky-300',
      };
    case 'neutral':
    default:
      return {
        badge: 'bg-zinc-800/80 border-zinc-700/60 text-zinc-300',
        marker: 'bg-zinc-300',
        value: 'text-zinc-200',
      };
  }
}

function getTargetZoneBand(phase: WeeklyPaceInsight['phase']): {
  leftPct: number;
  widthPct: number;
  label: string;
  barClass: string;
} {
  // Gauge scale spans 0.0% to 2.0% BW/wk
  if (phase === 'sprint') {
    return {
      leftPct: (1.1 / 2.0) * 100,
      widthPct: ((1.7 - 1.1) / 2.0) * 100,
      label: '1.1–1.7%',
      barClass: 'bg-emerald-500/30 border-x border-emerald-400/50',
    };
  }
  if (phase === 'moderate') {
    return {
      leftPct: (0.5 / 2.0) * 100,
      widthPct: ((1.0 - 0.5) / 2.0) * 100,
      label: '0.5–1.0%',
      barClass: 'bg-emerald-500/30 border-x border-emerald-400/50',
    };
  }
  return {
    leftPct: 0,
    widthPct: 12,
    label: 'Maint',
    barClass: 'bg-zinc-500/35 border-r border-zinc-400/40',
  };
}

export function CutIntelligenceStrip({
  intelligence,
  isFreshEmpty = false,
}: CutIntelligenceStripProps): JSX.Element | null {
  if (!intelligence.unlocked) {
    if (isFreshEmpty) {
      return null;
    }
    return (
      <div
        aria-label="Cut Intelligence Lock Status"
        className="rounded-xl bg-[#121216] border border-[#23232B] px-3 py-2.5 flex items-center justify-between gap-2 text-xs text-zinc-400"
      >
        <span className="inline-flex items-center gap-1.5 min-w-0">
          <Brain className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
          <span className="truncate">
            Cut Intelligence unlocks after {intelligence.minClosedDaysRequired} closed days
          </span>
        </span>
        <span className="shrink-0 tabular-nums font-medium text-zinc-300">
          {intelligence.closedDaysCount}/{intelligence.minClosedDaysRequired}
        </span>
      </div>
    );
  }

  const { weeklyPace, hungerLag } = intelligence;
  const paceStyles = weeklyPace ? getPaceStyles(weeklyPace.status) : getPaceStyles('neutral');
  const zoneBand = weeklyPace ? getTargetZoneBand(weeklyPace.phase) : null;
  const markerLeftPct =
    weeklyPace !== null
      ? Math.max(2, Math.min(98, (weeklyPace.weeklyPacePctBw / 2.0) * 100))
      : 0;

  return (
    <section aria-label="Cut Intelligence" className="space-y-2">
      <div className="flex items-center justify-between gap-2 px-0.5">
        <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-zinc-400">
          <Brain className="w-3.5 h-3.5 text-teal-400 shrink-0" />
          <span>Cut Intelligence</span>
        </div>
        <span className="text-[10px] font-medium text-zinc-500 tabular-nums">
          {intelligence.closedDaysCount}d dataset
        </span>
      </div>

      <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-2.5">
        {/* Card 1: Weekly Pace & Muscle-Safety Gauge */}
        <article className="rounded-2xl bg-[#121216] border border-[#23232B] p-3.5 flex flex-col justify-between min-w-0">
          <div>
            <div className="flex items-center gap-1.5 min-w-0">
              <Gauge className="w-3.5 h-3.5 text-teal-400 shrink-0" />
              <h3 className="text-xs font-semibold text-zinc-200 whitespace-nowrap">
                Weekly Pace
              </h3>
            </div>

            {weeklyPace ? (
              <>
                <div className="mt-2 flex items-baseline gap-1.5 flex-wrap tabular-nums">
                  <span
                    className={`text-xl font-bold tracking-tight leading-none ${
                      weeklyPace.weeklyPacePctBw < 0 && weeklyPace.phase !== 'refeed'
                        ? 'text-rose-400'
                        : paceStyles.value
                    }`}
                  >
                    {weeklyPace.weeklyPacePctBw.toFixed(2)}%
                    <span className="text-[11px] font-medium text-zinc-400 ml-0.5">/wk</span>
                  </span>
                  <span className="text-[11px] text-zinc-400">
                    {weeklyPace.weeklyFatLossKg >= 0
                      ? `-${weeklyPace.weeklyFatLossKg.toFixed(2)}`
                      : `+${Math.abs(weeklyPace.weeklyFatLossKg).toFixed(2)}`}{' '}
                    kg/wk
                  </span>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-1">
                  <span
                    className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium leading-tight ${paceStyles.badge}`}
                  >
                    {weeklyPace.badgeLabel}
                  </span>
                  <span className="text-[9.5px] uppercase tracking-wide text-zinc-500">
                    {weeklyPace.phase}
                  </span>
                </div>

                {/* Horizontal Safe-Zone Gauge */}
                {zoneBand && (
                  <div className="mt-3">
                    <div className="relative h-2 w-full rounded-full bg-zinc-800/90">
                      <div
                        className={`absolute top-0 bottom-0 rounded-sm ${zoneBand.barClass}`}
                        style={{
                          left: `${zoneBand.leftPct}%`,
                          width: `${zoneBand.widthPct}%`,
                        }}
                      />
                      <span
                        className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full border-2 border-[#121216] shadow ${paceStyles.marker}`}
                        style={{ left: `${markerLeftPct}%` }}
                      />
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[9.5px] text-zinc-500 tabular-nums">
                      <span>0%</span>
                      <span className="text-zinc-400">{zoneBand.label}</span>
                      <span>2.0%</span>
                    </div>
                  </div>
                )}

                <p className="mt-2 text-[11px] leading-snug text-zinc-400">
                  {weeklyPace.detailLine}
                </p>
              </>
            ) : (
              <p className="mt-2 text-xs text-zinc-400 leading-snug">
                Close more days to compute 7-day fat-loss pace as % of body weight.
              </p>
            )}
          </div>
        </article>

        {/* Card 2: 24-Hour Hunger Lag Detector */}
        <article className="rounded-2xl bg-[#121216] border border-[#23232B] p-3.5 flex flex-col justify-between min-w-0">
          <div>
            <div className="flex items-center justify-between gap-1.5">
              <div className="inline-flex items-center gap-1.5 min-w-0">
                <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <h3 className="text-xs font-semibold text-zinc-200 whitespace-nowrap">
                  24h Hunger Lag
                </h3>
              </div>
            </div>

            {hungerLag.hasEnoughData &&
            hungerLag.avgNextDayHungerHighOutput !== null &&
            hungerLag.avgNextDayHungerStandard !== null ? (
              <>
                <div className="mt-2 flex items-baseline gap-1 flex-wrap tabular-nums">
                  <span
                    className={`text-xl font-bold tracking-tight leading-none ${
                      hungerLag.lagDetected ? 'text-amber-300' : 'text-zinc-100'
                    }`}
                  >
                    {hungerLag.avgNextDayHungerHighOutput.toFixed(1)}
                  </span>
                  <span className="text-[11px] text-zinc-500">vs</span>
                  <span className="text-base font-semibold text-zinc-300 leading-none">
                    {hungerLag.avgNextDayHungerStandard.toFixed(1)}
                  </span>
                  <span className="text-[11px] text-zinc-500">/5</span>
                </div>

                <div className="mt-2">
                  {hungerLag.lagDetected && hungerLag.hungerDelta !== null ? (
                    <span className="inline-flex items-center rounded-full bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-[10px] font-semibold text-amber-300 tabular-nums leading-tight">
                      +{hungerLag.hungerDelta.toFixed(1)}{' '}
                      {hungerLag.drivenByPadel ? 'post-Padel' : 'next-day'}
                    </span>
                  ) : (
                    <span className="inline-flex items-center rounded-full bg-emerald-500/12 border border-emerald-500/25 px-2 py-0.5 text-[10px] font-medium text-emerald-300 leading-tight">
                      No lag detected
                    </span>
                  )}
                </div>

                <div className="mt-2 text-[10px] text-zinc-500 tabular-nums">
                  {hungerLag.drivenByPadel ? 'Post-Padel' : 'High-output'} (n=
                  {hungerLag.highOutputSampleCount}) vs Std (n={hungerLag.standardSampleCount})
                </div>

                <p
                  className={`mt-2 text-[11px] leading-snug ${
                    hungerLag.lagDetected ? 'text-amber-200/90' : 'text-zinc-400'
                  }`}
                >
                  {hungerLag.observation}
                </p>
              </>
            ) : (
              <>
                <div className="mt-2 text-lg font-semibold text-zinc-500 tabular-nums leading-none">
                  —
                </div>
                <div className="mt-2">
                  <span className="inline-flex items-center rounded-full bg-zinc-800/80 border border-zinc-700/60 px-2 py-0.5 text-[10px] font-medium text-zinc-400 leading-tight">
                    Sampling pairs
                  </span>
                </div>
                <p className="mt-2 text-[11px] leading-snug text-zinc-400">
                  {hungerLag.observation ||
                    'Needs ≥2 high-output and ≥2 standard consecutive day pairs.'}
                </p>
              </>
            )}
          </div>
        </article>
      </div>
    </section>
  );
}
