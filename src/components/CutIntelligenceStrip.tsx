import type { JSX } from 'react';
import { motion } from 'framer-motion';
import { Brain, Clock, Gauge } from 'lucide-react';
import type { CutIntelligence, PaceSafetyStatus, WeeklyPaceInsight } from '../types';
import { AnimatedNumber } from '../ui/AnimatedNumber';
import { CARD_REVEAL_VIEWPORT, useMotionPresets } from '../ui/motion';

export interface CutIntelligenceStripProps {
  intelligence: CutIntelligence;
  isFreshEmpty?: boolean;
}

const formatPctBw = (v: number): string => `${v.toFixed(2)}%`;

function getPaceStyles(status: PaceSafetyStatus): {
  badge: string;
  marker: string;
  value: string;
} {
  switch (status) {
    case 'optimal':
      return {
        badge: 'bg-[#3F6A58]/[0.10] border-[#3F6A58]/25 text-[#2F5445]',
        marker: 'bg-[#3F6A58]',
        value: 'text-[#2F5445]',
      };
    case 'warning':
      return {
        badge: 'bg-[#B07D48]/[0.12] border-[#B07D48]/25 text-[#8F6334]',
        marker: 'bg-[#B07D48]',
        value: 'text-[#8F6334]',
      };
    case 'below':
      return {
        badge: 'bg-[#4A6B82]/[0.10] border-[#4A6B82]/25 text-[#3B596E]',
        marker: 'bg-[#4A6B82]',
        value: 'text-[#3B596E]',
      };
    case 'neutral':
    default:
      return {
        badge: 'bg-[#1C1917]/[0.05] border-[#1C1917]/[0.09] text-[#57534E]',
        marker: 'bg-[#57534E]',
        value: 'text-[#1C1917]',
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
      barClass: 'bg-[#3F6A58]/25 border-x border-[#3F6A58]/55',
    };
  }
  if (phase === 'moderate') {
    return {
      leftPct: (0.5 / 2.0) * 100,
      widthPct: ((1.0 - 0.5) / 2.0) * 100,
      label: '0.5–1.0%',
      barClass: 'bg-[#3F6A58]/25 border-x border-[#3F6A58]/55',
    };
  }
  return {
    leftPct: 0,
    widthPct: 12,
    label: 'Maint',
    barClass: 'bg-[#78716C]/25 border-r border-[#78716C]/45',
  };
}

export function CutIntelligenceStrip({
  intelligence,
  isFreshEmpty = false,
}: CutIntelligenceStripProps): JSX.Element | null {
  const { smooth, cardInitial, cardWhileInView } = useMotionPresets();

  if (!intelligence.unlocked) {
    if (isFreshEmpty) {
      return null;
    }
    return (
      <motion.div
        initial={cardInitial}
        whileInView={cardWhileInView}
        viewport={CARD_REVEAL_VIEWPORT}
        transition={smooth}
        aria-label="Cut Intelligence Lock Status"
        className="revolut-tile px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-[#57534E]"
      >
        <span className="inline-flex items-center gap-1.5 min-w-0">
          <Brain className="w-3.5 h-3.5 text-[#78716C] shrink-0" />
          <span className="truncate">
            Cut Intelligence unlocks after {intelligence.minClosedDaysRequired} closed days
          </span>
        </span>
        <span className="shrink-0 tabular-nums font-medium text-[#1C1917]">
          {intelligence.closedDaysCount}/{intelligence.minClosedDaysRequired}
        </span>
      </motion.div>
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
    <motion.section
      initial={cardInitial}
      whileInView={cardWhileInView}
      viewport={CARD_REVEAL_VIEWPORT}
      transition={smooth}
      aria-label="Cut Intelligence"
      className="space-y-2.5"
    >
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#57534E]">
          <Brain className="w-3.5 h-3.5 text-[#3F6A58] shrink-0" />
          <span>Cut Intelligence</span>
        </div>
        <span className="text-[10px] font-medium text-[#78716C] tabular-nums">
          {intelligence.closedDaysCount}d dataset
        </span>
      </div>

      <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-3">
        {/* Card 1: Weekly Pace & Muscle-Safety Gauge */}
        <article className="revolut-card p-4 min-[360px]:p-5 flex flex-col justify-between min-w-0">
          <div>
            <div className="flex items-center gap-1.5 min-w-0">
              <Gauge className="w-3.5 h-3.5 text-[#3F6A58] shrink-0" />
              <h3 className="text-[13px] font-medium text-[#57534E] whitespace-nowrap">
                Weekly Pace
              </h3>
            </div>

            {weeklyPace ? (
              <>
                <div className="mt-2 flex items-baseline gap-1.5 flex-wrap tabular-nums">
                  <span
                    className={`text-[22px] font-bold tracking-[-0.02em] leading-none ${
                      weeklyPace.weeklyPacePctBw < 0 && weeklyPace.phase !== 'refeed'
                        ? 'text-[#96463B]'
                        : paceStyles.value
                    }`}
                  >
                    <AnimatedNumber value={weeklyPace.weeklyPacePctBw} format={formatPctBw} />
                    <span className="text-[11px] font-medium text-[#78716C] ml-0.5">/wk</span>
                  </span>
                  <span className="text-[11px] text-[#57534E]">
                    {weeklyPace.weeklyFatLossKg >= 0
                      ? `-${weeklyPace.weeklyFatLossKg.toFixed(2)}`
                      : `+${Math.abs(weeklyPace.weeklyFatLossKg).toFixed(2)}`}{' '}
                    kg/wk
                  </span>
                </div>

                <div className="mt-2.5 flex flex-wrap items-center gap-x-1.5 gap-y-1">
                  <span
                    className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium leading-tight ${paceStyles.badge}`}
                  >
                    {weeklyPace.badgeLabel}
                  </span>
                  <span className="text-[9.5px] uppercase tracking-wide text-[#78716C]">
                    {weeklyPace.phase}
                  </span>
                </div>

                {/* Horizontal Safe-Zone Gauge */}
                {zoneBand && (
                  <div className="mt-3">
                    <div className="relative h-2 w-full rounded-full bg-[#E5E1D8]">
                      <div
                        className={`absolute top-0 bottom-0 rounded-sm ${zoneBand.barClass}`}
                        style={{
                          left: `${zoneBand.leftPct}%`,
                          width: `${zoneBand.widthPct}%`,
                        }}
                      />
                      <span
                        className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full border-2 border-[#FAF9F6] shadow-sm ${paceStyles.marker}`}
                        style={{ left: `${markerLeftPct}%` }}
                      />
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[9.5px] text-[#78716C] tabular-nums">
                      <span>0%</span>
                      <span className="text-[#57534E] font-medium">{zoneBand.label}</span>
                      <span>2.0%</span>
                    </div>
                  </div>
                )}

                <p className="mt-2.5 text-[11px] leading-snug text-[#57534E]">
                  {weeklyPace.detailLine}
                </p>
              </>
            ) : (
              <p className="mt-2 text-xs text-[#57534E] leading-snug">
                Close more days to compute 7-day fat-loss pace as % of body weight.
              </p>
            )}
          </div>
        </article>

        {/* Card 2: 24-Hour Hunger Lag Detector */}
        <article className="revolut-card p-4 min-[360px]:p-5 flex flex-col justify-between min-w-0">
          <div>
            <div className="flex items-center gap-1.5 min-w-0">
              <Clock className="w-3.5 h-3.5 text-[#B07D48] shrink-0" />
              <h3 className="text-[13px] font-medium text-[#57534E] whitespace-nowrap">
                24h Hunger Lag
              </h3>
            </div>

            {hungerLag.hasEnoughData &&
            hungerLag.avgNextDayHungerHighOutput !== null &&
            hungerLag.avgNextDayHungerStandard !== null ? (
              <>
                <div className="mt-2 flex items-baseline gap-1 flex-wrap tabular-nums">
                  <span
                    className={`text-[22px] font-bold tracking-[-0.02em] leading-none ${
                      hungerLag.lagDetected ? 'text-[#8F6334]' : 'text-[#1C1917]'
                    }`}
                  >
                    {hungerLag.avgNextDayHungerHighOutput.toFixed(1)}
                  </span>
                  <span className="text-[11px] text-[#78716C]">vs</span>
                  <span className="text-base font-semibold text-[#57534E] leading-none">
                    {hungerLag.avgNextDayHungerStandard.toFixed(1)}
                  </span>
                  <span className="text-[11px] text-[#78716C]">/5</span>
                </div>

                <div className="mt-2.5">
                  {hungerLag.lagDetected && hungerLag.hungerDelta !== null ? (
                    <span className="inline-flex items-center rounded-full bg-[#B07D48]/[0.12] border border-[#B07D48]/25 px-2 py-0.5 text-[10px] font-semibold text-[#8F6334] tabular-nums leading-tight">
                      +{hungerLag.hungerDelta.toFixed(1)}{' '}
                      {hungerLag.drivenByPadel ? 'post-Padel' : 'next-day'}
                    </span>
                  ) : (
                    <span className="inline-flex items-center rounded-full bg-[#3F6A58]/[0.10] border border-[#3F6A58]/25 px-2 py-0.5 text-[10px] font-medium text-[#2F5445] leading-tight">
                      No lag detected
                    </span>
                  )}
                </div>

                <div className="mt-2 text-[10px] text-[#78716C] tabular-nums">
                  {hungerLag.drivenByPadel ? 'Post-Padel' : 'High-output'} (n=
                  {hungerLag.highOutputSampleCount}) vs Std (n={hungerLag.standardSampleCount})
                </div>

                <p
                  className={`mt-2 text-[11px] leading-snug ${
                    hungerLag.lagDetected ? 'text-[#8F6334]' : 'text-[#57534E]'
                  }`}
                >
                  {hungerLag.observation}
                </p>
              </>
            ) : (
              <>
                <div className="mt-2 text-lg font-semibold text-[#78716C] tabular-nums leading-none">
                  —
                </div>
                <div className="mt-2">
                  <span className="inline-flex items-center rounded-full bg-[#1C1917]/[0.05] border border-[#1C1917]/[0.09] px-2 py-0.5 text-[10px] font-medium text-[#78716C] leading-tight">
                    Sampling pairs
                  </span>
                </div>
                <p className="mt-2 text-[11px] leading-snug text-[#57534E]">
                  {hungerLag.observation ||
                    'Needs ≥2 high-output and ≥2 standard consecutive day pairs.'}
                </p>
              </>
            )}
          </div>
        </article>
      </div>
    </motion.section>
  );
}
