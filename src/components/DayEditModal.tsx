import { Check, Flame, Minus, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  DEFAULT_ACTIVITIES,
  computeActivityKcal,
  computeStepAdjKcal,
  getPhaseForCutDay,
} from '../engine/defaults';
import type {
  ActivitySelection,
  ClimbLevel,
  ComputedDayMetrics,
  CutPhase,
  DayEntry,
  PadelLevel,
  StepTier,
  UserConfig,
} from '../types';
import { formatMediumDate } from '../utils/dates';

export interface DayEditModalProps {
  date: string;
  cutDay: number;
  entry: DayEntry | undefined;
  dayMetrics: ComputedDayMetrics | undefined;
  defaultWeightKg: number;
  config: UserConfig;
  onSave: (updatedEntry: DayEntry) => void;
  onDelete: (date: string) => void;
  onClose: () => void;
}

const BIOFEEDBACK_LABELS: Record<1 | 2 | 3 | 4 | 5, string> = {
  1: 'Wrecked',
  2: 'Low',
  3: 'Normal',
  4: 'Good',
  5: 'Dialed',
};

const HUNGER_LABELS: Record<1 | 2 | 3 | 4 | 5, string> = {
  1: 'Effortless',
  2: 'Mild',
  3: 'Moderate',
  4: 'Strong',
  5: 'Ravenous',
};

const CLIMB_ORDER: ClimbLevel[] = ['off', 'light', 'hard'];
const PADEL_ORDER: PadelLevel[] = ['off', '1.5h', '2h', '3h'];
const STEP_TIERS: Array<{ id: StepTier; label: string; hint: string }> = [
  { id: 'desk', label: 'Desk', hint: '~4k' },
  { id: 'normal', label: 'Normal', hint: '~8k' },
  { id: 'active', label: 'Active', hint: '~12k' },
  { id: 'huge', label: 'Huge', hint: '15k+' },
];

const PHASES: Array<{ id: CutPhase; label: string }> = [
  { id: 'sprint', label: 'Sprint' },
  { id: 'refeed', label: 'Refeed' },
  { id: 'moderate', label: 'Moderate' },
];

const WEIGHT_MIN = 25;
const WEIGHT_MAX = 300;
const INTAKE_MAX = 15000;

function cycleNext<T>(items: readonly T[], current: T): T {
  const idx = items.indexOf(current);
  return items[(idx + 1) % items.length];
}

function parseStrictWeight(raw: string): number | null {
  const normalized = raw.trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(normalized)) return null;
  const n = Number(normalized);
  if (!Number.isFinite(n) || n < WEIGHT_MIN || n > WEIGHT_MAX) return null;
  return n;
}

function parseStrictIntake(raw: string): number | null {
  const cleaned = raw.trim().replace(/[,\s]/g, '');
  if (!/^\d+$/.test(cleaned)) return null;
  const n = Number(cleaned);
  if (!Number.isSafeInteger(n) || n < 0 || n > INTAKE_MAX) return null;
  return n;
}

export function DayEditModal({
  date,
  cutDay,
  entry,
  dayMetrics,
  defaultWeightKg,
  config,
  onSave,
  onDelete,
  onClose,
}: DayEditModalProps) {
  const isNewEntry = !entry;
  const fallbackWeight = defaultWeightKg || config.startWeightKg;

  const defaultPhase =
    entry?.evening?.phase ??
    dayMetrics?.phase ??
    getPhaseForCutDay(Math.max(1, cutDay), config, true);

  // Morning state — never fabricate AM weight when an existing entry is evening-only
  const [hasMorning, setHasMorning] = useState<boolean>(
    isNewEntry ? true : Boolean(entry.morning)
  );
  const [weightStr, setWeightStr] = useState<string>(
    (entry?.morning?.weightKg ?? dayMetrics?.morningWeightKg ?? fallbackWeight).toFixed(1)
  );
  const [biofeedback, setBiofeedback] = useState<1 | 2 | 3 | 4 | 5>(
    entry?.morning?.biofeedback ?? 3
  );

  // Evening state — default Closed for new past-day backfills so AM+PM can be logged in 1 pass
  const [isClosed, setIsClosed] = useState<boolean>(
    isNewEntry ? true : entry.status === 'closed' && Boolean(entry.evening)
  );
  const [phase, setPhase] = useState<CutPhase>(defaultPhase);
  const [preMealHunger, setPreMealHunger] = useState<1 | 2 | 3 | 4 | 5>(
    entry?.evening?.preMealHunger ?? 3
  );
  const [lateCravings, setLateCravings] = useState<boolean>(
    entry?.evening?.lateCravings ?? false
  );
  const [intakeStr, setIntakeStr] = useState<string>(
    entry?.evening ? String(Math.round(entry.evening.intakeKcal)) : ''
  );
  const [activities, setActivities] = useState<ActivitySelection>(
    entry?.evening?.activities
      ? { ...entry.evening.activities }
      : { ...DEFAULT_ACTIVITIES }
  );
  const [stepTier, setStepTier] = useState<StepTier>(
    entry?.evening?.stepTier ?? 'normal'
  );
  const [hitProtein, setHitProtein] = useState<boolean>(
    entry?.evening?.hitProtein ?? true
  );

  const [confirmDelete, setConfirmDelete] = useState<boolean>(false);

  // Lock background scroll and allow Escape to close
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const parsedWeight = parseStrictWeight(weightStr);
  const weightValid = !hasMorning || parsedWeight !== null;

  const parsedIntake = parseStrictIntake(intakeStr);
  const intakeValid = !isClosed || parsedIntake !== null;

  const canSave = weightValid && intakeValid && (hasMorning || isClosed);

  // Preserve historical baseBurnSnapshot if already closed; use current config if newly closing
  const baseBurnSnapshot =
    entry?.evening?.baseBurnSnapshot ?? config.baseBurnKcal;
  const isPreservingSnapshot = entry?.evening?.baseBurnSnapshot !== undefined;

  const activityKcal = computeActivityKcal(activities, config.activities);
  const stepAdjKcal = computeStepAdjKcal(stepTier, config.stepTiers);
  const tefRate = hitProtein ? 0.12 : 0.1;

  const previewTefKcal =
    parsedIntake !== null ? Math.round(parsedIntake * tefRate) : null;
  const previewEstBurn =
    parsedIntake !== null && previewTefKcal !== null
      ? Math.round(baseBurnSnapshot + previewTefKcal + activityKcal + stepAdjKcal)
      : null;
  const previewDeficit =
    parsedIntake !== null && previewEstBurn !== null
      ? Math.round(previewEstBurn - parsedIntake)
      : null;

  const adjustWeight = (delta: number) => {
    const base = parsedWeight ?? fallbackWeight;
    const next = Math.max(
      WEIGHT_MIN,
      Math.min(WEIGHT_MAX, Math.round((base + delta) * 10) / 10)
    );
    setWeightStr(next.toFixed(1));
  };

  const addIntake = (delta: number) => {
    const base = parsedIntake ?? 0;
    const next = Math.min(INTAKE_MAX, Math.round(base + delta));
    setIntakeStr(String(next));
  };

  const handleEnableMorning = () => {
    if (!hasMorning && !entry?.morning) {
      setWeightStr(fallbackWeight.toFixed(1));
    }
    setHasMorning(true);
  };

  const handleSave = () => {
    if (!canSave) return;

    const nowIso = new Date().toISOString();
    const updatedMorning =
      hasMorning && parsedWeight !== null
        ? {
            weightKg: Math.round(parsedWeight * 10) / 10,
            biofeedback,
            loggedAt: entry?.morning?.loggedAt ?? nowIso,
          }
        : undefined;

    const updatedEvening =
      isClosed && parsedIntake !== null
        ? {
            preMealHunger,
            lateCravings,
            intakeKcal: parsedIntake,
            activities: { ...activities },
            stepTier,
            hitProtein,
            baseBurnSnapshot,
            phase,
            closedAt: entry?.evening?.closedAt ?? nowIso,
          }
        : undefined;

    const updatedEntry: DayEntry = {
      date,
      status: updatedEvening ? 'closed' : 'open',
      ...(updatedMorning ? { morning: updatedMorning } : {}),
      ...(updatedEvening ? { evening: updatedEvening } : {}),
    };

    onSave(updatedEntry);
  };

  const climbLabel =
    activities.climbed === 'off'
      ? 'Off'
      : activities.climbed === 'light'
        ? `Light (+${config.activities.climbedLightKcal.toLocaleString()})`
        : `Hard (+${config.activities.climbedHardKcal.toLocaleString()})`;

  const padelLabel =
    activities.padel === 'off'
      ? 'Off'
      : activities.padel === '1.5h'
        ? `1.5h (+${config.activities.padel15hKcal.toLocaleString()})`
        : activities.padel === '2h'
          ? `2h (+${config.activities.padel2hKcal.toLocaleString()})`
          : `3h (+${config.activities.padel3hKcal.toLocaleString()})`;

  const dayTitlePrefix = cutDay > 0 ? `Day ${cutDay}` : 'Pre-cut';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="day-edit-modal-title"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md mx-auto bg-[#121216] border-t sm:border border-[#23232B] rounded-t-3xl sm:rounded-3xl max-h-[92dvh] flex flex-col overflow-hidden shadow-2xl">
        {/* Native iOS bottom-sheet drag handle cue */}
        <div className="flex justify-center pt-2.5 pb-1 shrink-0" aria-hidden="true">
          <div className="w-10 h-1 rounded-full bg-zinc-700" />
        </div>

        {/* Sticky Sheet Header */}
        <div className="flex items-center justify-between gap-3 px-4 pb-3 pt-1 border-b border-[#23232B] shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2
                id="day-edit-modal-title"
                className="text-base font-semibold tracking-tight text-zinc-100 truncate"
              >
                {dayTitlePrefix} · {formatMediumDate(date)}
              </h2>
            </div>
            <p className="text-[11px] text-zinc-400 mt-0.5 truncate">
              {isNewEntry
                ? 'Backfill a past day — recalculates all metrics'
                : 'Edits recalculate all downstream debt & trends'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close day editor"
            className="shrink-0 w-11 h-11 rounded-xl bg-zinc-900 border border-[#23232B] flex items-center justify-center text-zinc-400 hover:text-zinc-100 active:scale-[0.97] transition-transform transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/70"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="overflow-y-auto overscroll-contain px-4 py-4 space-y-5 flex-1">
          {/* SECTION 1: MORNING CHECK-IN */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-sky-400" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
                  Morning Check-In (AM)
                </h3>
              </div>
              {isClosed && (
                <button
                  type="button"
                  onClick={() =>
                    hasMorning ? setHasMorning(false) : handleEnableMorning()
                  }
                  className="text-xs font-medium text-zinc-400 hover:text-zinc-200 min-h-[44px] px-2.5 -my-2 active:scale-[0.97] transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/70 rounded-lg"
                >
                  {hasMorning ? 'Remove AM' : '+ Add AM'}
                </button>
              )}
            </div>

            {!hasMorning ? (
              <div className="bg-[#0D0D11] border border-dashed border-[#282833] rounded-2xl p-3.5 text-center space-y-2">
                {!isClosed && (
                  <p className="text-xs text-amber-300 leading-snug">
                    An open day needs a morning weigh-in. Add AM check-in below or
                    keep the day Closed.
                  </p>
                )}
                <button
                  type="button"
                  onClick={handleEnableMorning}
                  className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-xl bg-sky-500/12 border border-sky-500/30 text-sky-300 text-xs font-semibold hover:bg-sky-500/20 active:scale-[0.97] transition-transform transition-colors"
                >
                  + Add Morning Weight &amp; Biofeedback
                </button>
              </div>
            ) : (
              <div className="bg-[#0D0D11] border border-[#23232B] rounded-2xl p-3 min-[360px]:p-3.5 space-y-4">
                {/* Weight stepper */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="edit-morning-weight"
                    className="block text-xs font-medium text-zinc-400"
                  >
                    Morning Weight (kg)
                  </label>
                  <div className="grid grid-cols-[44px_1fr_44px] gap-2 items-center">
                    <button
                      type="button"
                      onClick={() => adjustWeight(-0.1)}
                      aria-label="Decrease weight by 0.1 kg"
                      className="h-11 rounded-xl bg-[#16161C] border border-[#282833] flex items-center justify-center text-zinc-200 hover:bg-zinc-800 active:scale-[0.97] transition-transform transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/70"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <input
                      id="edit-morning-weight"
                      type="text"
                      inputMode="decimal"
                      value={weightStr}
                      onChange={(e) => setWeightStr(e.target.value)}
                      className={`h-11 w-full min-w-0 scroll-mb-24 rounded-xl bg-[#121216] border px-3 text-center text-base font-semibold text-zinc-100 tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-500/40 ${
                        weightValid ? 'border-[#282833]' : 'border-rose-500/70'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => adjustWeight(0.1)}
                      aria-label="Increase weight by 0.1 kg"
                      className="h-11 rounded-xl bg-[#16161C] border border-[#282833] flex items-center justify-center text-zinc-200 hover:bg-zinc-800 active:scale-[0.97] transition-transform transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/70"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                  {!weightValid && (
                    <p className="text-[11px] text-rose-400">
                      Enter a valid weight between {WEIGHT_MIN} and {WEIGHT_MAX} kg.
                    </p>
                  )}
                </div>

                {/* Waking Biofeedback 1-5 */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-zinc-400">
                      Waking Biofeedback
                    </span>
                    <span className="text-zinc-300 font-medium tabular-nums">
                      {biofeedback}/5 · {BIOFEEDBACK_LABELS[biofeedback]}
                    </span>
                  </div>
                  <div
                    role="radiogroup"
                    aria-label="Waking Biofeedback"
                    className="grid grid-cols-5 gap-1 min-[360px]:gap-1.5"
                  >
                    {([1, 2, 3, 4, 5] as const).map((score) => {
                      const active = biofeedback === score;
                      return (
                        <button
                          key={score}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => setBiofeedback(score)}
                          className={`min-h-[48px] rounded-xl border flex flex-col items-center justify-center gap-0.5 transition-transform transition-colors active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/70 ${
                            active
                              ? 'bg-emerald-500/15 border-emerald-400/60 text-emerald-300'
                              : 'bg-[#121216] border-[#23232B] text-zinc-400 hover:border-zinc-700'
                          }`}
                        >
                          <span className="text-sm font-semibold tabular-nums leading-none">
                            {score}
                          </span>
                          <span className="text-[8.5px] min-[360px]:text-[9px] leading-none opacity-85 truncate max-w-full px-0.5">
                            {BIOFEEDBACK_LABELS[score]}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* SECTION 2: EVENING OMAD CLOSE-OUT */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2 h-2 rounded-full bg-teal-400 shrink-0" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-300 truncate">
                  Evening OMAD (PM)
                </h3>
              </div>

              {/* Open / Closed Day Status Toggle */}
              <div
                role="radiogroup"
                aria-label="Day status"
                className="shrink-0 inline-flex rounded-xl bg-[#0D0D11] border border-[#23232B] p-0.5"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={!isClosed}
                  onClick={() => setIsClosed(false)}
                  className={`min-h-[44px] px-3 min-[360px]:px-3.5 rounded-lg text-xs font-medium transition-transform transition-colors active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/70 ${
                    !isClosed
                      ? 'bg-sky-500/18 text-sky-300 border border-sky-500/30'
                      : 'text-zinc-500 hover:text-zinc-300'
                  }`}
                >
                  Open
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={isClosed}
                  onClick={() => setIsClosed(true)}
                  className={`min-h-[44px] px-3 min-[360px]:px-3.5 rounded-lg text-xs font-medium transition-transform transition-colors active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/70 ${
                    isClosed
                      ? 'bg-teal-500/18 text-teal-300 border border-teal-500/30'
                      : 'text-zinc-500 hover:text-zinc-300'
                  }`}
                >
                  Closed
                </button>
              </div>
            </div>

            {!isClosed ? (
              <div className="bg-[#0D0D11] border border-dashed border-[#282833] rounded-2xl p-4 text-center space-y-2.5">
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Day is <span className="text-sky-300 font-medium">Open</span> (AM
                  logged only). Open days preserve your morning weight trend without
                  deducting from Calorie Debt.
                </p>
                <button
                  type="button"
                  onClick={() => setIsClosed(true)}
                  className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-xl bg-teal-500/15 border border-teal-500/30 text-teal-300 text-xs font-semibold hover:bg-teal-500/20 active:scale-[0.97] transition-transform transition-colors"
                >
                  Add Evening OMAD &amp; Close Day
                </button>
              </div>
            ) : (
              <div className="bg-[#0D0D11] border border-[#23232B] rounded-2xl p-3 min-[360px]:p-3.5 space-y-4">
                {/* Phase selector */}
                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-zinc-400">
                    Cut Phase
                  </span>
                  <div
                    role="radiogroup"
                    aria-label="Cut Phase"
                    className="grid grid-cols-3 gap-1.5"
                  >
                    {PHASES.map((p) => {
                      const active = phase === p.id;
                      const activeColor =
                        p.id === 'sprint'
                          ? 'bg-teal-500/15 border-teal-500/50 text-teal-300'
                          : p.id === 'refeed'
                            ? 'bg-amber-500/15 border-amber-500/50 text-amber-300'
                            : 'bg-sky-500/15 border-sky-500/50 text-sky-300';
                      return (
                        <button
                          key={p.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => setPhase(p.id)}
                          className={`min-h-[44px] rounded-xl border text-xs font-semibold transition-transform transition-colors active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/70 ${
                            active
                              ? activeColor
                              : 'bg-[#121216] border-[#23232B] text-zinc-400 hover:border-zinc-700'
                          }`}
                        >
                          {p.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Pre-Meal Hunger 1-5 + Late Cravings */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-zinc-400">
                      Pre-Meal Hunger
                    </span>
                    <span className="text-zinc-300 font-medium tabular-nums">
                      {preMealHunger}/5 · {HUNGER_LABELS[preMealHunger]}
                    </span>
                  </div>
                  <div
                    role="radiogroup"
                    aria-label="Pre-Meal Hunger"
                    className="grid grid-cols-5 gap-1 min-[360px]:gap-1.5"
                  >
                    {([1, 2, 3, 4, 5] as const).map((score) => {
                      const active = preMealHunger === score;
                      return (
                        <button
                          key={score}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => setPreMealHunger(score)}
                          className={`min-h-[48px] rounded-xl border flex flex-col items-center justify-center gap-0.5 transition-transform transition-colors active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/70 ${
                            active
                              ? score >= 4
                                ? 'bg-amber-500/15 border-amber-400/60 text-amber-300'
                                : 'bg-teal-500/15 border-teal-400/60 text-teal-300'
                              : 'bg-[#121216] border-[#23232B] text-zinc-400 hover:border-zinc-700'
                          }`}
                        >
                          <span className="text-sm font-semibold tabular-nums leading-none">
                            {score}
                          </span>
                          <span className="text-[8.5px] min-[360px]:text-[9px] leading-none opacity-85 truncate max-w-full px-0.5">
                            {HUNGER_LABELS[score]}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={lateCravings}
                    onClick={() => setLateCravings((prev) => !prev)}
                    className={`w-full min-h-[44px] px-3 rounded-xl border flex items-center justify-between text-xs font-medium transition-transform transition-colors active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/70 ${
                      lateCravings
                        ? 'bg-rose-500/12 border-rose-500/40 text-rose-300'
                        : 'bg-[#121216] border-[#23232B] text-zinc-400 hover:border-zinc-700'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Flame className="w-4 h-4" />
                      Late cravings?
                    </span>
                    <span className="font-semibold">
                      {lateCravings ? 'Yes' : 'No'}
                    </span>
                  </button>
                </div>

                {/* Dinner Calories + Quick-add chips */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="edit-dinner-kcal"
                      className="text-xs font-medium text-zinc-400"
                    >
                      Dinner Calories (kcal)
                    </label>
                    {intakeStr !== '' && (
                      <button
                        type="button"
                        onClick={() => setIntakeStr('')}
                        className="text-xs font-medium text-zinc-400 hover:text-zinc-200 min-h-[44px] px-2 -my-2.5 active:scale-[0.97] transition-transform"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <input
                    id="edit-dinner-kcal"
                    type="text"
                    inputMode="numeric"
                    placeholder="e.g. 1850"
                    value={intakeStr}
                    onChange={(e) => setIntakeStr(e.target.value)}
                    className={`h-11 w-full scroll-mb-24 rounded-xl bg-[#121216] border px-3.5 text-base font-semibold text-zinc-100 tabular-nums placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-teal-500/40 ${
                      intakeValid ? 'border-[#282833]' : 'border-rose-500/70'
                    }`}
                  />
                  {!intakeValid && (
                    <p className="text-[11px] text-rose-400">
                      Enter whole-number dinner calories between 0 and{' '}
                      {INTAKE_MAX.toLocaleString()} kcal.
                    </p>
                  )}
                  <div className="grid grid-cols-3 gap-1.5">
                    {[100, 250, 500].map((delta) => (
                      <button
                        key={delta}
                        type="button"
                        onClick={() => addIntake(delta)}
                        className="min-h-[44px] rounded-xl bg-[#16161C] border border-[#282833] text-xs font-semibold text-zinc-200 tabular-nums hover:bg-zinc-800 active:scale-[0.97] transition-transform transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/70"
                      >
                        +{delta}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Activity Chips */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-zinc-400">Activities</span>
                    <span className="text-teal-400 font-medium tabular-nums">
                      +{activityKcal.toLocaleString()} kcal
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      aria-pressed={activities.lifted}
                      onClick={() =>
                        setActivities((prev) => ({ ...prev, lifted: !prev.lifted }))
                      }
                      className={`min-h-[48px] px-1.5 min-[360px]:px-2 py-1.5 rounded-xl border flex flex-col items-center justify-center gap-0.5 text-center transition-transform transition-colors active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/70 ${
                        activities.lifted
                          ? 'bg-teal-500/15 border-teal-400/60 text-teal-300'
                          : 'bg-[#121216] border-[#23232B] text-zinc-400 hover:border-zinc-700'
                      }`}
                    >
                      <span className="text-xs font-semibold leading-tight">
                        Lifted
                      </span>
                      <span className="text-[10px] tabular-nums opacity-85">
                        {activities.lifted
                          ? `+${config.activities.liftedKcal.toLocaleString()}`
                          : 'Off'}
                      </span>
                    </button>

                    <button
                      type="button"
                      aria-pressed={activities.climbed !== 'off'}
                      aria-label={`Climbed activity: ${climbLabel}. Tap to cycle.`}
                      onClick={() =>
                        setActivities((prev) => ({
                          ...prev,
                          climbed: cycleNext(CLIMB_ORDER, prev.climbed),
                        }))
                      }
                      className={`min-h-[48px] px-1.5 min-[360px]:px-2 py-1.5 rounded-xl border flex flex-col items-center justify-center gap-0.5 text-center transition-transform transition-colors active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/70 ${
                        activities.climbed !== 'off'
                          ? 'bg-teal-500/15 border-teal-400/60 text-teal-300'
                          : 'bg-[#121216] border-[#23232B] text-zinc-400 hover:border-zinc-700'
                      }`}
                    >
                      <span className="text-xs font-semibold leading-tight">
                        Climbed
                      </span>
                      <span className="text-[10px] tabular-nums opacity-85 truncate max-w-full">
                        {climbLabel}
                      </span>
                    </button>

                    <button
                      type="button"
                      aria-pressed={activities.padel !== 'off'}
                      aria-label={`Padel activity: ${padelLabel}. Tap to cycle.`}
                      onClick={() =>
                        setActivities((prev) => ({
                          ...prev,
                          padel: cycleNext(PADEL_ORDER, prev.padel),
                        }))
                      }
                      className={`min-h-[48px] px-1.5 min-[360px]:px-2 py-1.5 rounded-xl border flex flex-col items-center justify-center gap-0.5 text-center transition-transform transition-colors active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/70 ${
                        activities.padel !== 'off'
                          ? 'bg-teal-500/15 border-teal-400/60 text-teal-300'
                          : 'bg-[#121216] border-[#23232B] text-zinc-400 hover:border-zinc-700'
                      }`}
                    >
                      <span className="text-xs font-semibold leading-tight">
                        Padel
                      </span>
                      <span className="text-[10px] tabular-nums opacity-85 truncate max-w-full">
                        {padelLabel}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Non-Court Step Tier */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-zinc-400">
                      Non-Court Steps
                    </span>
                    <span className="text-zinc-300 font-medium tabular-nums">
                      {stepAdjKcal >= 0 ? `+${stepAdjKcal}` : stepAdjKcal} kcal
                    </span>
                  </div>
                  <div
                    role="radiogroup"
                    aria-label="Non-Court Steps"
                    className="grid grid-cols-4 gap-1 min-[360px]:gap-1.5"
                  >
                    {STEP_TIERS.map((tier) => {
                      const active = stepTier === tier.id;
                      const adj = config.stepTiers[tier.id];
                      return (
                        <button
                          key={tier.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => setStepTier(tier.id)}
                          className={`min-h-[48px] px-1 py-1.5 rounded-xl border flex flex-col items-center justify-center gap-0.5 transition-transform transition-colors active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/70 ${
                            active
                              ? 'bg-sky-500/15 border-sky-400/60 text-sky-300'
                              : 'bg-[#121216] border-[#23232B] text-zinc-400 hover:border-zinc-700'
                          }`}
                        >
                          <span className="text-[11px] font-semibold leading-tight">
                            {tier.label}
                          </span>
                          <span className="text-[10px] tabular-nums opacity-80">
                            {adj >= 0 ? `+${adj}` : adj}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Hit Protein Toggle */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={hitProtein}
                  onClick={() => setHitProtein((prev) => !prev)}
                  className={`w-full min-h-[48px] px-3.5 rounded-xl border flex items-center justify-between transition-transform transition-colors active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/70 ${
                    hitProtein
                      ? 'bg-emerald-500/12 border-emerald-500/45 text-emerald-300'
                      : 'bg-[#121216] border-[#23232B] text-zinc-400 hover:border-zinc-700'
                  }`}
                >
                  <div className="text-left">
                    <div className="text-xs font-semibold">
                      Hit {config.proteinTargetGrams}g+ Protein?
                    </div>
                    <div className="text-[10px] opacity-80 tabular-nums">
                      TEF {hitProtein ? '12% (high protein)' : '10% (standard)'}
                    </div>
                  </div>
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center border ${
                      hitProtein
                        ? 'bg-emerald-400 border-emerald-400 text-zinc-950'
                        : 'border-zinc-600 text-transparent'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" strokeWidth={3} />
                  </span>
                </button>

                {/* Live Recalculated Summary Strip */}
                <div className="rounded-xl bg-[#14141A] border border-[#252530] p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-400">
                    <span className="truncate">
                      Base Burn{' '}
                      {isPreservingSnapshot ? '(preserved snapshot)' : '(current)'}
                    </span>
                    <span className="font-medium text-zinc-200 tabular-nums shrink-0">
                      {baseBurnSnapshot.toLocaleString()} kcal
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-400">
                    <span className="truncate">
                      Est. Total Burn
                      {previewTefKcal !== null ? ` (incl. ${previewTefKcal} TEF)` : ''}
                    </span>
                    <span className="font-medium text-zinc-200 tabular-nums shrink-0">
                      {previewEstBurn !== null
                        ? `${previewEstBurn.toLocaleString()} kcal`
                        : '—'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#23232B] text-xs font-semibold">
                    <span className="text-zinc-300">Updated Day Balance</span>
                    <span
                      className={`tabular-nums text-right ${
                        previewDeficit === null
                          ? 'text-zinc-500'
                          : phase === 'refeed' && Math.abs(previewDeficit) <= 200
                            ? 'text-amber-400'
                            : previewDeficit > 0
                              ? 'text-teal-400'
                              : previewDeficit < 0
                                ? 'text-rose-400'
                                : 'text-amber-400'
                      }`}
                    >
                      {previewDeficit === null
                        ? 'Enter valid calories'
                        : previewDeficit > 0
                          ? `-${previewDeficit.toLocaleString()} kcal deficit`
                          : previewDeficit < 0
                            ? `+${Math.abs(previewDeficit).toLocaleString()} kcal surplus`
                            : '0 kcal maintenance'}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* SECTION 3: DELETE ENTRY (2-STEP CONFIRM, EXISTING ENTRIES ONLY) */}
          {!isNewEntry && (
            <section className="pt-1">
              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="w-full min-h-[44px] rounded-xl border border-rose-500/25 bg-rose-500/8 text-rose-300 text-xs font-semibold flex items-center justify-center gap-2 hover:bg-rose-500/15 active:scale-[0.97] transition-transform transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/70"
                >
                  <Trash2 className="w-4 h-4" />
                  Delete Day Entry
                </button>
              ) : (
                <div className="rounded-2xl border border-rose-500/35 bg-rose-500/10 p-3 space-y-2.5">
                  <p className="text-xs text-rose-200 text-center">
                    Permanently remove {dayTitlePrefix} ({formatMediumDate(date)}) from
                    your ledger?
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="min-h-[44px] rounded-xl bg-zinc-900 border border-[#282833] text-xs font-semibold text-zinc-300 active:scale-[0.97] transition-transform"
                    >
                      Keep Day
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(date)}
                      className="min-h-[44px] rounded-xl bg-rose-500 text-zinc-950 text-xs font-semibold active:scale-[0.97] transition-transform"
                    >
                      Confirm Delete
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}
        </div>

        {/* Sticky Sheet Footer */}
        <div className="px-4 pt-3 safe-bottom border-t border-[#23232B] bg-[#121216] grid grid-cols-2 gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] rounded-xl bg-[#1A1A22] border border-[#282833] text-sm font-semibold text-zinc-300 hover:text-zinc-100 active:scale-[0.97] transition-transform transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/70"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!canSave}
            onClick={handleSave}
            className="min-h-[48px] rounded-xl bg-teal-400 text-zinc-950 text-sm font-semibold disabled:opacity-40 disabled:cursor-not-allowed hover:bg-teal-300 active:scale-[0.97] transition-transform transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/70"
          >
            {isNewEntry ? 'Save Day' : 'Save Changes'}
          </button>
        </div>
      </div>
    </div>
  );
}
