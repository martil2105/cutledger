import { AnimatePresence, motion } from 'framer-motion';
import {
  CalendarDays,
  CalendarPlus,
  ChevronRight,
  Flame,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type {
  ComputedDayMetrics,
  CutPhase,
  CutSummary,
  DayEntry,
  StepTier,
  UserConfig,
} from '../types';
import { CARD_REVEAL_VIEWPORT, useMotionPresets } from '../ui/motion';
import { addDays, formatShortDate } from '../utils/dates';

export interface HistoryTabProps {
  config: UserConfig;
  summary: CutSummary;
  entries: Record<string, DayEntry>;
  onSelectDay: (date: string) => void;
}

const PHASE_STYLES: Record<CutPhase, { label: string; className: string }> = {
  sprint: {
    label: 'Sprint',
    className: 'bg-[#4A6B82]/[0.10] text-[#3B596E] border-[#4A6B82]/25',
  },
  refeed: {
    label: 'Refeed',
    className: 'bg-[#B07D48]/[0.12] text-[#8F6334] border-[#B07D48]/25',
  },
  moderate: {
    label: 'Moderate',
    className: 'bg-[#3F6A58]/[0.10] text-[#2F5445] border-[#3F6A58]/25',
  },
};

const STEP_TIER_BADGE: Record<Exclude<StepTier, 'normal'>, string> = {
  desk: 'Desk Steps',
  active: 'Active Steps',
  huge: 'Huge Steps',
};

function getBiofeedbackDotClass(score: number): string {
  if (score >= 5) return 'bg-[#3F6A58]';
  if (score === 4) return 'bg-[#7E9F8F]';
  if (score === 3) return 'bg-[#A8A29E]';
  if (score === 2) return 'bg-[#C08A52]';
  return 'bg-[#A85549]';
}

function getHungerDotClass(score: number): string {
  if (score <= 1) return 'bg-[#3F6A58]';
  if (score === 2) return 'bg-[#7E9F8F]';
  if (score === 3) return 'bg-[#A8A29E]';
  if (score === 4) return 'bg-[#C08A52]';
  return 'bg-[#A85549]';
}

function formatDeficitDisplay(day: ComputedDayMetrics): {
  text: string;
  subtext?: string;
  className: string;
} {
  if (day.status !== 'closed' || day.deficitKcal === null) {
    return {
      text: 'Pending',
      className: 'text-[#78716C]',
    };
  }

  const rounded = Math.round(day.deficitKcal);

  if (day.phase === 'refeed' && Math.abs(rounded) <= 200) {
    const signed =
      rounded === 0
        ? '0 kcal'
        : rounded > 0
          ? `-${rounded.toLocaleString()} kcal`
          : `+${Math.abs(rounded).toLocaleString()} kcal`;
    return {
      text: 'Refeed',
      subtext: signed,
      className: 'text-[#8F6334]',
    };
  }

  if (rounded > 0) {
    return {
      text: `-${rounded.toLocaleString()} kcal`,
      className: 'text-[#2F5445]',
    };
  }

  if (rounded < 0) {
    return {
      text: `+${Math.abs(rounded).toLocaleString()} kcal`,
      className: 'text-[#96463B]',
    };
  }

  return {
    text: '0 kcal',
    className: 'text-[#8F6334]',
  };
}

function buildBadges(day: ComputedDayMetrics, proteinTargetGrams: number): Array<{
  key: string;
  label: string;
  tone: 'neutral' | 'protein';
}> {
  const badges: Array<{ key: string; label: string; tone: 'neutral' | 'protein' }> = [];

  if (day.activities?.lifted) {
    badges.push({ key: 'lifted', label: 'Lifted', tone: 'neutral' });
  }
  if (day.activities?.climbed === 'light') {
    badges.push({ key: 'climb-light', label: 'Climbed Light', tone: 'neutral' });
  } else if (day.activities?.climbed === 'hard') {
    badges.push({ key: 'climb-hard', label: 'Climbed Hard', tone: 'neutral' });
  }
  if (day.activities?.padel && day.activities.padel !== 'off') {
    badges.push({
      key: `padel-${day.activities.padel}`,
      label: `Padel ${day.activities.padel}`,
      tone: 'neutral',
    });
  }
  if (day.stepTier && day.stepTier !== 'normal') {
    badges.push({
      key: `steps-${day.stepTier}`,
      label: STEP_TIER_BADGE[day.stepTier],
      tone: 'neutral',
    });
  }
  if (day.hitProtein === true) {
    badges.push({
      key: 'protein',
      label: `${proteinTargetGrams}g+`,
      tone: 'protein',
    });
  }

  return badges;
}

export function HistoryTab({
  config,
  summary,
  entries,
  onSelectDay,
}: HistoryTabProps) {
  const { snappy, smooth, tap, cardInitial, cardWhileInView } = useMotionPresets();
  const yesterdayIso = addDays(summary.todayDate, -1);
  const [showBackfill, setShowBackfill] = useState(false);
  const [backfillDate, setBackfillDate] = useState<string>(yesterdayIso);

  const loggedDays = summary.days
    .filter((day) => Boolean(entries[day.date]))
    .slice()
    .reverse();

  const closedDays = loggedDays.filter(
    (day) => day.status === 'closed' && day.deficitKcal !== null
  );

  const avgDeficitKcal =
    closedDays.length > 0
      ? Math.round(
          closedDays.reduce((acc, d) => acc + (d.deficitKcal ?? 0), 0) /
            closedDays.length
        )
      : null;

  const proteinHits = closedDays.filter((d) => d.hitProtein === true).length;

  const backfillAlreadyLogged = Boolean(entries[backfillDate]);
  const backfillValid =
    /^\d{4}-\d{2}-\d{2}$/.test(backfillDate) && backfillDate <= yesterdayIso;

  const handleOpenBackfill = () => {
    if (!backfillValid) return;
    setShowBackfill(false);
    onSelectDay(backfillDate);
  };

  return (
    <div className="w-full pb-4 space-y-4">
      {/* Frosted-glass sticky top header */}
      <header className="sticky top-0 z-20 -mx-4 px-4 py-2.5 backdrop-blur-xl bg-[#F6F5F1]/82 border-b border-[#1C1917]/[0.07] flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight text-[#1C1917] leading-tight">
            History
          </h1>
          <p className="text-xs text-[#78716C] mt-0.5 truncate">
            Tap any day to edit AM &amp; PM
          </p>
        </div>
        <motion.button
          type="button"
          whileTap={tap}
          transition={snappy}
          onClick={() => {
            setBackfillDate(yesterdayIso);
            setShowBackfill((prev) => !prev);
          }}
          className={`shrink-0 inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/45 ${
            showBackfill
              ? 'bg-[#3F6A58]/[0.12] border border-[#3F6A58]/30 text-[#2F5445]'
              : 'revolut-pill-well text-[#1C1917]'
          }`}
        >
          {showBackfill ? (
            <>
              <X className="w-3.5 h-3.5" />
              Close
            </>
          ) : (
            <>
              <CalendarPlus className="w-3.5 h-3.5 text-[#3F6A58]" />
              Log Past Day
            </>
          )}
        </motion.button>
      </header>

      {/* Inline Past-Day Backfill Picker */}
      <AnimatePresence initial={false}>
        {showBackfill && (
          <motion.section
            aria-label="Log a past day"
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={smooth}
            className="revolut-card p-4 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="history-backfill-date"
                className="text-xs font-semibold text-[#1C1917]"
              >
                Select Past Date (up to {formatShortDate(yesterdayIso)})
              </label>
            </div>
            <div className="grid grid-cols-[1fr_auto] gap-2 items-center">
              <input
                id="history-backfill-date"
                type="date"
                max={yesterdayIso}
                value={backfillDate}
                onChange={(e) => setBackfillDate(e.target.value)}
                className="h-11 w-full min-w-0 appearance-none rounded-[16px] bg-white/80 border border-[#1C1917]/[0.10] px-3 text-base font-semibold text-[#1C1917] tabular-nums focus:outline-none focus:border-[#3F6A58] focus:ring-2 focus:ring-[#3F6A58]/20"
              />
              <motion.button
                type="button"
                whileTap={tap}
                transition={snappy}
                disabled={!backfillValid}
                onClick={handleOpenBackfill}
                className="min-h-[44px] px-4 rounded-full bg-[#1C1917] text-[#FAF9F6] text-xs font-semibold disabled:bg-[#E7E3DA] disabled:text-[#A8A29E] disabled:cursor-not-allowed hover:bg-[#292524] transition-colors whitespace-nowrap"
              >
                {backfillAlreadyLogged ? 'Edit Day' : 'Log Day'}
              </motion.button>
            </div>
            <p className="text-[11px] text-[#78716C]">
              {!backfillValid
                ? 'Choose a date before today.'
                : backfillAlreadyLogged
                  ? `${formatShortDate(backfillDate)} already has a log — opens in editor.`
                  : `Creates a new ledger entry for ${formatShortDate(backfillDate)}.`}
            </p>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Top summary KPI block */}
      <motion.section
        aria-label="History summary metrics"
        initial={cardInitial}
        whileInView={cardWhileInView}
        viewport={CARD_REVEAL_VIEWPORT}
        transition={smooth}
        className="revolut-card p-3.5 min-[360px]:p-4 grid grid-cols-3 gap-2"
      >
        <div className="revolut-tile p-2.5 min-w-0">
          <div className="text-[10px] min-[360px]:text-[11px] font-medium text-[#78716C] truncate">
            Closed Days
          </div>
          <div className="mt-1 text-base min-[360px]:text-lg font-bold tracking-tight text-[#1C1917] tabular-nums">
            {summary.closedDaysCount}
          </div>
          <div className="text-[10px] text-[#78716C] tabular-nums truncate">
            {loggedDays.length === 0
              ? 'No entries'
              : loggedDays.length > summary.closedDaysCount
                ? `+${loggedDays.length - summary.closedDaysCount} open`
                : 'All closed'}
          </div>
        </div>

        <div className="revolut-tile p-2.5 min-w-0">
          <div className="text-[10px] min-[360px]:text-[11px] font-medium text-[#78716C] truncate">
            {avgDeficitKcal !== null && avgDeficitKcal < 0
              ? 'Avg Surplus'
              : 'Avg Deficit'}
          </div>
          <div
            className={`mt-1 text-base min-[360px]:text-lg font-bold tracking-tight tabular-nums ${
              avgDeficitKcal === null
                ? 'text-[#A8A29E]'
                : avgDeficitKcal > 0
                  ? 'text-[#2F5445]'
                  : avgDeficitKcal < 0
                    ? 'text-[#96463B]'
                    : 'text-[#8F6334]'
            }`}
          >
            {avgDeficitKcal === null
              ? '—'
              : avgDeficitKcal > 0
                ? `-${avgDeficitKcal.toLocaleString()}`
                : avgDeficitKcal < 0
                  ? `+${Math.abs(avgDeficitKcal).toLocaleString()}`
                  : '0'}
          </div>
          <div className="text-[10px] text-[#78716C] tabular-nums truncate">
            kcal / day
          </div>
        </div>

        <div className="revolut-tile p-2.5 min-w-0">
          <div className="text-[10px] min-[360px]:text-[11px] font-medium text-[#78716C] truncate">
            Protein {config.proteinTargetGrams}g+
          </div>
          <div className="mt-1 text-base min-[360px]:text-lg font-bold tracking-tight text-[#2F5445] tabular-nums">
            {summary.proteinHitRatePct !== null
              ? `${Math.round(summary.proteinHitRatePct)}%`
              : '—'}
          </div>
          <div className="text-[10px] text-[#78716C] tabular-nums truncate">
            {closedDays.length > 0
              ? `${proteinHits}/${closedDays.length} days`
              : 'No closed days'}
          </div>
        </div>
      </motion.section>

      {/* Calm Scandinavian empty state OR Reverse-chronological day list */}
      {loggedDays.length === 0 ? (
        <motion.section
          initial={cardInitial}
          whileInView={cardWhileInView}
          viewport={CARD_REVEAL_VIEWPORT}
          transition={smooth}
          className="revolut-card p-6 text-center space-y-3"
        >
          <div className="mx-auto w-12 h-12 rounded-full revolut-pill-well flex items-center justify-center text-[#78716C]">
            <CalendarDays className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-[#1C1917]">
              No logged days yet
            </h2>
            <p className="text-xs leading-relaxed text-[#57534E] max-w-[260px] mx-auto">
              Start with your morning weigh-in on Today, or tap Log Past Day above.
            </p>
          </div>
        </motion.section>
      ) : (
        <section aria-label="Logged days" className="space-y-3">
          {loggedDays.map((day) => {
            const phaseStyle = PHASE_STYLES[day.phase];
            const isOpen = day.status === 'open';
            const deficitInfo = formatDeficitDisplay(day);
            const badges = buildBadges(day, config.proteinTargetGrams);

            return (
              <motion.button
                key={day.date}
                type="button"
                initial={cardInitial}
                whileInView={cardWhileInView}
                viewport={CARD_REVEAL_VIEWPORT}
                transition={smooth}
                whileTap={tap}
                onClick={() => onSelectDay(day.date)}
                className="w-full text-left revolut-card !rounded-[24px] p-3.5 min-[360px]:p-4 min-h-[44px] space-y-3 hover:border-[#1C1917]/[0.14] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/45"
              >
                {/* Top Row: Date + Cut Day + Pills */}
                <div className="flex items-center justify-between gap-1.5 min-[360px]:gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-sm font-semibold text-[#1C1917] tabular-nums shrink-0">
                      {day.cutDay > 0 ? `Day ${day.cutDay}` : 'Pre-cut'}
                    </span>
                    <span className="text-[#1C1917]/25" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-xs font-medium text-[#57534E] truncate">
                      {formatShortDate(day.date)}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 min-[360px]:gap-1.5 shrink-0">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${phaseStyle.className}`}
                    >
                      {phaseStyle.label}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                        isOpen
                          ? 'bg-[#4A6B82]/[0.10] text-[#3B596E] border-[#4A6B82]/25'
                          : 'bg-[#1C1917]/[0.05] text-[#57534E] border-[#1C1917]/[0.08]'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`w-1.5 h-1.5 rounded-full ${
                          isOpen ? 'bg-[#4A6B82]' : 'bg-[#3F6A58]'
                        }`}
                      />
                      {isOpen ? 'Open' : 'Closed'}
                    </span>
                    <ChevronRight className="w-4 h-4 text-[#A8A29E] -mr-1" />
                  </div>
                </div>

                {/* Middle Row: Weight / Dinner / Final Balance */}
                <div className="grid grid-cols-3 gap-1.5 min-[360px]:gap-2 pt-0.5">
                  <div className="min-w-0">
                    <div className="text-[10px] uppercase tracking-wider text-[#78716C]">
                      Weight
                    </div>
                    <div className="mt-0.5 text-[13px] min-[360px]:text-sm font-semibold text-[#1C1917] tabular-nums">
                      {day.morningWeightKg !== null
                        ? `${day.morningWeightKg.toFixed(1)} kg`
                        : '—'}
                    </div>
                  </div>

                  <div className="min-w-0">
                    <div className="text-[10px] uppercase tracking-wider text-[#78716C]">
                      Dinner
                    </div>
                    <div
                      className={`mt-0.5 font-semibold tabular-nums truncate ${
                        day.intakeKcal !== null
                          ? 'text-[13px] min-[360px]:text-sm text-[#1C1917]'
                          : 'text-[#4A6B82] text-[11px] min-[360px]:text-xs font-medium leading-5'
                      }`}
                    >
                      {day.intakeKcal !== null
                        ? `${Math.round(day.intakeKcal).toLocaleString()} kcal`
                        : 'Awaiting dinner'}
                    </div>
                  </div>

                  <div className="min-w-0 text-right">
                    <div className="text-[10px] uppercase tracking-wider text-[#78716C]">
                      Balance
                    </div>
                    <div
                      className={`mt-0.5 text-[13px] min-[360px]:text-sm font-semibold tabular-nums ${deficitInfo.className}`}
                    >
                      {deficitInfo.text}
                    </div>
                    {deficitInfo.subtext && (
                      <div className="text-[10px] text-[#78716C] tabular-nums leading-tight">
                        {deficitInfo.subtext}
                      </div>
                    )}
                  </div>
                </div>

                {/* Bottom Row: Biofeedback / Hunger / Cravings / Activity Badges */}
                {(day.biofeedback !== null ||
                  day.preMealHunger !== null ||
                  day.lateCravings ||
                  badges.length > 0) && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-[#1C1917]/[0.07]">
                    {day.biofeedback !== null && (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#EDEAE3]/80 border border-[#1C1917]/[0.06] text-[11px] font-medium text-[#57534E] tabular-nums">
                        <span
                          aria-hidden="true"
                          className={`w-1.5 h-1.5 rounded-full ${getBiofeedbackDotClass(day.biofeedback)}`}
                        />
                        B {day.biofeedback}/5
                      </span>
                    )}

                    {day.preMealHunger !== null && (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#EDEAE3]/80 border border-[#1C1917]/[0.06] text-[11px] font-medium text-[#57534E] tabular-nums">
                        <span
                          aria-hidden="true"
                          className={`w-1.5 h-1.5 rounded-full ${getHungerDotClass(day.preMealHunger)}`}
                        />
                        H {day.preMealHunger}/5
                      </span>
                    )}

                    {day.lateCravings && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#A85549]/[0.10] border border-[#A85549]/25 text-[11px] font-medium text-[#96463B]">
                        <Flame className="w-3 h-3" />
                        Cravings
                      </span>
                    )}

                    {badges.map((badge) => (
                      <span
                        key={badge.key}
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${
                          badge.tone === 'protein'
                            ? 'bg-[#3F6A58]/[0.10] border-[#3F6A58]/25 text-[#2F5445] tabular-nums'
                            : 'bg-[#EDEAE3]/70 border-[#1C1917]/[0.06] text-[#57534E]'
                        }`}
                      >
                        {badge.label}
                      </span>
                    ))}
                  </div>
                )}
              </motion.button>
            );
          })}
        </section>
      )}
    </div>
  );
}
