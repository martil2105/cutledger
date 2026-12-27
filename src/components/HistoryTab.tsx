import {
  CalendarDays,
  ChevronRight,
  Flame,
  Sparkles,
} from 'lucide-react';
import type {
  ComputedDayMetrics,
  CutPhase,
  CutSummary,
  DayEntry,
  StepTier,
  UserConfig,
} from '../types';
import { formatShortDate } from '../utils/dates';

export interface HistoryTabProps {
  config: UserConfig;
  summary: CutSummary;
  entries: Record<string, DayEntry>;
  onSelectDay: (date: string) => void;
  onLoadDemo: () => void;
}

const PHASE_STYLES: Record<CutPhase, { label: string; className: string }> = {
  sprint: {
    label: 'Sprint',
    className: 'bg-teal-500/12 text-teal-300 border-teal-500/25',
  },
  refeed: {
    label: 'Refeed',
    className: 'bg-amber-500/12 text-amber-300 border-amber-500/25',
  },
  moderate: {
    label: 'Moderate',
    className: 'bg-sky-500/12 text-sky-300 border-sky-500/25',
  },
};

const STEP_TIER_BADGE: Record<Exclude<StepTier, 'normal'>, string> = {
  desk: 'Desk Steps',
  active: 'Active Steps',
  huge: 'Huge Steps',
};

function getBiofeedbackDotClass(score: number): string {
  if (score >= 4) return 'bg-emerald-400';
  if (score === 3) return 'bg-zinc-400';
  if (score === 2) return 'bg-amber-400';
  return 'bg-rose-400';
}

function getHungerDotClass(score: number): string {
  if (score <= 2) return 'bg-emerald-400';
  if (score === 3) return 'bg-zinc-400';
  if (score === 4) return 'bg-amber-400';
  return 'bg-rose-400';
}

function formatDeficitDisplay(day: ComputedDayMetrics): {
  text: string;
  subtext?: string;
  className: string;
} {
  if (day.status !== 'closed' || day.deficitKcal === null) {
    return {
      text: 'Pending',
      className: 'text-zinc-500',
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
      className: 'text-amber-400',
    };
  }

  if (rounded > 0) {
    return {
      text: `-${rounded.toLocaleString()} kcal`,
      className: 'text-teal-400',
    };
  }

  if (rounded < 0) {
    return {
      text: `+${Math.abs(rounded).toLocaleString()} kcal`,
      className: 'text-rose-400',
    };
  }

  return {
    text: '0 kcal',
    className: 'text-amber-300',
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
  onLoadDemo,
}: HistoryTabProps) {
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

  return (
    <div className="w-full pt-1 pb-4 space-y-4">
      <header className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-zinc-100">
            History
          </h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            Tap any logged day to inspect or edit AM &amp; PM
          </p>
        </div>
        {loggedDays.length > 0 && (
          <span className="shrink-0 text-[11px] font-medium tabular-nums text-zinc-400 bg-[#121216] border border-[#23232B] rounded-full px-2.5 py-1">
            {loggedDays.length} {loggedDays.length === 1 ? 'entry' : 'entries'}
          </span>
        )}
      </header>

      {/* Top summary bar */}
      <section
        aria-label="History summary metrics"
        className="card-surface rounded-2xl p-3.5 grid grid-cols-3 divide-x divide-[#23232B]"
      >
        <div className="pr-2.5 min-w-0">
          <div className="text-[11px] font-medium text-zinc-500">Closed Days</div>
          <div className="mt-1 text-lg font-semibold tracking-tight text-zinc-100 tabular-nums">
            {summary.closedDaysCount}
          </div>
          <div className="text-[11px] text-zinc-500 tabular-nums truncate">
            {loggedDays.length > summary.closedDaysCount
              ? `+${loggedDays.length - summary.closedDaysCount} open`
              : 'All closed'}
          </div>
        </div>

        <div className="px-2.5 min-w-0">
          <div className="text-[11px] font-medium text-zinc-500">Avg Deficit</div>
          <div
            className={`mt-1 text-lg font-semibold tracking-tight tabular-nums ${
              avgDeficitKcal === null
                ? 'text-zinc-500'
                : avgDeficitKcal > 0
                  ? 'text-teal-400'
                  : avgDeficitKcal < 0
                    ? 'text-rose-400'
                    : 'text-amber-400'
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
          <div className="text-[11px] text-zinc-500 tabular-nums">kcal / day</div>
        </div>

        <div className="pl-2.5 min-w-0">
          <div className="text-[11px] font-medium text-zinc-500 truncate">
            Protein {config.proteinTargetGrams}g+
          </div>
          <div className="mt-1 text-lg font-semibold tracking-tight text-emerald-400 tabular-nums">
            {summary.proteinHitRatePct !== null
              ? `${Math.round(summary.proteinHitRatePct)}%`
              : '—'}
          </div>
          <div className="text-[11px] text-zinc-500 tabular-nums">
            {closedDays.length > 0
              ? `${proteinHits}/${closedDays.length} days`
              : 'No closed days'}
          </div>
        </div>
      </section>

      {/* Empty state or Reverse-chronological day list */}
      {loggedDays.length === 0 ? (
        <section className="card-surface rounded-2xl p-6 text-center space-y-3.5">
          <div className="mx-auto w-11 h-11 rounded-2xl bg-zinc-900 border border-[#23232B] flex items-center justify-center text-zinc-400">
            <CalendarDays className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-zinc-100">
              No days logged yet
            </h2>
            <p className="text-xs leading-relaxed text-zinc-400 max-w-[260px] mx-auto">
              Log your Morning Check-In on Today to start Day 1, or load the 21-day
              demo cut to explore the full ledger.
            </p>
          </div>
          <button
            type="button"
            onClick={onLoadDemo}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl bg-teal-500/15 border border-teal-500/30 text-teal-300 text-sm font-medium hover:bg-teal-500/20 active:scale-[0.98] transition"
          >
            <Sparkles className="w-4 h-4" />
            Load 21-Day Demo Cut
          </button>
        </section>
      ) : (
        <section aria-label="Logged days" className="space-y-2.5">
          {loggedDays.map((day) => {
            const phaseStyle = PHASE_STYLES[day.phase];
            const isOpen = day.status === 'open';
            const deficitInfo = formatDeficitDisplay(day);
            const badges = buildBadges(day, config.proteinTargetGrams);

            return (
              <button
                key={day.date}
                type="button"
                onClick={() => onSelectDay(day.date)}
                className="w-full text-left card-surface rounded-2xl p-3.5 min-h-[44px] space-y-3 hover:border-zinc-700 active:scale-[0.99] transition"
              >
                {/* Top Row: Date + Cut Day + Pills */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-sm font-semibold text-zinc-100 tabular-nums shrink-0">
                      Day {day.cutDay}
                    </span>
                    <span className="text-zinc-600" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-xs font-medium text-zinc-400 truncate">
                      {formatShortDate(day.date)}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${phaseStyle.className}`}
                    >
                      {phaseStyle.label}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                        isOpen
                          ? 'bg-sky-500/12 text-sky-300 border-sky-500/25'
                          : 'bg-zinc-800/80 text-zinc-300 border-zinc-700/70'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`w-1.5 h-1.5 rounded-full ${
                          isOpen ? 'bg-sky-400' : 'bg-emerald-400'
                        }`}
                      />
                      {isOpen ? 'Open' : 'Closed'}
                    </span>
                    <ChevronRight className="w-4 h-4 text-zinc-600 -mr-1" />
                  </div>
                </div>

                {/* Middle Row: Weight / Dinner / Final Deficit */}
                <div className="grid grid-cols-3 gap-2 pt-0.5">
                  <div className="min-w-0">
                    <div className="text-[10px] uppercase tracking-wider text-zinc-500">
                      Weight
                    </div>
                    <div className="mt-0.5 text-sm font-semibold text-zinc-100 tabular-nums">
                      {day.morningWeightKg !== null
                        ? `${day.morningWeightKg.toFixed(1)} kg`
                        : '—'}
                    </div>
                  </div>

                  <div className="min-w-0">
                    <div className="text-[10px] uppercase tracking-wider text-zinc-500">
                      Dinner
                    </div>
                    <div
                      className={`mt-0.5 text-sm font-semibold tabular-nums truncate ${
                        day.intakeKcal !== null
                          ? 'text-zinc-100'
                          : 'text-sky-400/90 text-xs font-medium leading-5'
                      }`}
                    >
                      {day.intakeKcal !== null
                        ? `${Math.round(day.intakeKcal).toLocaleString()} kcal`
                        : 'Awaiting dinner'}
                    </div>
                  </div>

                  <div className="min-w-0 text-right">
                    <div className="text-[10px] uppercase tracking-wider text-zinc-500">
                      Balance
                    </div>
                    <div
                      className={`mt-0.5 text-sm font-semibold tabular-nums ${deficitInfo.className}`}
                    >
                      {deficitInfo.text}
                    </div>
                    {deficitInfo.subtext && (
                      <div className="text-[10px] text-zinc-500 tabular-nums leading-tight">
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
                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#1D1D24]">
                    {day.biofeedback !== null && (
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#18181F] border border-[#25252F] text-[11px] font-medium text-zinc-300 tabular-nums">
                        <span
                          aria-hidden="true"
                          className={`w-1.5 h-1.5 rounded-full ${getBiofeedbackDotClass(day.biofeedback)}`}
                        />
                        B {day.biofeedback}/5
                      </span>
                    )}

                    {day.preMealHunger !== null && (
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#18181F] border border-[#25252F] text-[11px] font-medium text-zinc-300 tabular-nums">
                        <span
                          aria-hidden="true"
                          className={`w-1.5 h-1.5 rounded-full ${getHungerDotClass(day.preMealHunger)}`}
                        />
                        H {day.preMealHunger}/5
                      </span>
                    )}

                    {day.lateCravings && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-500/10 border border-rose-500/25 text-[11px] font-medium text-rose-300">
                        <Flame className="w-3 h-3" />
                        Cravings
                      </span>
                    )}

                    {badges.map((badge) => (
                      <span
                        key={badge.key}
                        className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium border ${
                          badge.tone === 'protein'
                            ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300 tabular-nums'
                            : 'bg-zinc-900 border-[#262630] text-zinc-300'
                        }`}
                      >
                        {badge.label}
                      </span>
                    ))}
                  </div>
                )}
              </button>
            );
          })}
        </section>
      )}
    </div>
  );
}
