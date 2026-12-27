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
  entry: DayEntry;
  dayMetrics: ComputedDayMetrics | undefined;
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
  1: 'Easy',
  2: 'Mild',
  3: 'Notice',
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

function cycleNext<T>(items: readonly T[], current: T): T {
  const idx = items.indexOf(current);
  return items[(idx + 1) % items.length];
}

export function DayEditModal({
  date,
  cutDay,
  entry,
  dayMetrics,
  config,
  onSave,
  onDelete,
  onClose,
}: DayEditModalProps) {
  const defaultPhase =
    entry.evening?.phase ??
    dayMetrics?.phase ??
    getPhaseForCutDay(Math.max(1, cutDay), config, true);

  // Morning state
  const [hasMorning, setHasMorning] = useState<boolean>(
    Boolean(entry.morning) || entry.status === 'open'
  );
  const [weightStr, setWeightStr] = useState<string>(
    (entry.morning?.weightKg ?? dayMetrics?.morningWeightKg ?? config.startWeightKg).toFixed(1)
  );
  const [biofeedback, setBiofeedback] = useState<1 | 2 | 3 | 4 | 5>(
    entry.morning?.biofeedback ?? 3
  );

  // Evening state
  const [isClosed, setIsClosed] = useState<boolean>(
    entry.status === 'closed' && Boolean(entry.evening)
  );
  const [phase, setPhase] = useState<CutPhase>(defaultPhase);
  const [preMealHunger, setPreMealHunger] = useState<1 | 2 | 3 | 4 | 5>(
    entry.evening?.preMealHunger ?? 3
  );
  const [lateCravings, setLateCravings] = useState<boolean>(
    entry.evening?.lateCravings ?? false
  );
  const [intakeStr, setIntakeStr] = useState<string>(
    entry.evening ? String(Math.round(entry.evening.intakeKcal)) : ''
  );
  const [activities, setActivities] = useState<ActivitySelection>(
    entry.evening?.activities
      ? { ...entry.evening.activities }
      : { ...DEFAULT_ACTIVITIES }
  );
  const [stepTier, setStepTier] = useState<StepTier>(
    entry.evening?.stepTier ?? 'normal'
  );
  const [hitProtein, setHitProtein] = useState<boolean>(
    entry.evening?.hitProtein ?? true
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

  const parsedWeight = Number.parseFloat(weightStr.replace(',', '.'));
  const weightValid =
    !hasMorning || (Number.isFinite(parsedWeight) && parsedWeight >= 30 && parsedWeight <= 250);

  const parsedIntake = Number.parseFloat(intakeStr.replace(',', '.'));
  const intakeValid =
    !isClosed || (Number.isFinite(parsedIntake) && parsedIntake >= 0 && parsedIntake <= 15000);

  const canSave = weightValid && intakeValid && (hasMorning || isClosed);

  // Preserve historical baseBurnSnapshot if already closed; use current config if newly closing
  const baseBurnSnapshot =
    entry.evening?.baseBurnSnapshot ?? config.baseBurnKcal;
  const isPreservingSnapshot = entry.evening?.baseBurnSnapshot !== undefined;

  const activityKcal = computeActivityKcal(activities, config.activities);
  const stepAdjKcal = computeStepAdjKcal(stepTier, config.stepTiers);
  const tefRate = hitProtein ? 0.12 : 0.1;
  const previewIntake = Number.isFinite(parsedIntake) && parsedIntake >= 0 ? parsedIntake : 0;
  const previewTefKcal = Math.round(previewIntake * tefRate);
  const previewEstBurn = Math.round(
    baseBurnSnapshot + previewTefKcal + activityKcal + stepAdjKcal
  );
  const previewDeficit = Math.round(previewEstBurn - previewIntake);

  const adjustWeight = (delta: number) => {
    const base = Number.isFinite(parsedWeight) ? parsedWeight : config.startWeightKg;
    const next = Math.max(30, Math.min(250, Math.round((base + delta) * 10) / 10));
    setWeightStr(next.toFixed(1));
  };

  const addIntake = (delta: number) => {
    const base = Number.isFinite(parsedIntake) && parsedIntake > 0 ? parsedIntake : 0;
    setIntakeStr(String(Math.round(base + delta)));
  };

  const handleSave = () => {
    if (!canSave) return;

    const nowIso = new Date().toISOString();
    const updatedMorning = hasMorning
      ? {
          weightKg: Math.round(parsedWeight * 10) / 10,
          biofeedback,
          loggedAt: entry.morning?.loggedAt ?? nowIso,
        }
      : undefined;

    const updatedEvening = isClosed
      ? {
          preMealHunger,
          lateCravings,
          intakeKcal: Math.round(parsedIntake),
          activities: { ...activities },
          stepTier,
          hitProtein,
          baseBurnSnapshot,
          phase,
          closedAt: entry.evening?.closedAt ?? nowIso,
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
        ? `Light (+${config.activities.climbedLightKcal})`
        : `Hard (+${config.activities.climbedHardKcal})`;

  const padelLabel =
    activities.padel === 'off'
      ? 'Off'
      : activities.padel === '1.5h'
        ? `1.5h (+${config.activities.padel15hKcal})`
        : activities.padel === '2h'
          ? `2h (+${config.activities.padel2hKcal})`
          : `3h (+${config.activities.padel3hKcal})`;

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
        {/* Sticky Sheet Header */}
        <div className="flex items-center justify-between gap-3 px-4 py-3.5 border-b border-[#23232B] shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2
                id="day-edit-modal-title"
                className="text-base font-semibold tracking-tight text-zinc-100 truncate"
              >
                Day {cutDay} · {formatMediumDate(date)}
              </h2>
            </div>
            <p className="text-[11px] text-zinc-400 mt-0.5">
              Edits recalculate all downstream debt &amp; trend metrics
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close day editor"
            className="shrink-0 w-11 h-11 rounded-xl bg-zinc-900 border border-[#23232B] flex items-center justify-center text-zinc-400 hover:text-zinc-100 active:scale-95 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="overflow-y-auto px-4 py-4 space-y-5 flex-1">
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
                  onClick={() => setHasMorning((prev) => !prev)}
                  className="text-xs font-medium text-zinc-400 hover:text-zinc-200 min-h-[44px] px-2.5 -my-2"
                >
                  {hasMorning ? 'Remove AM' : '+ Add AM'}
                </button>
              )}
            </div>

            {!hasMorning ? (
              <div className="bg-[#0D0D11] border border-dashed border-[#282833] rounded-2xl p-3.5 text-center">
                <button
                  type="button"
                  onClick={() => setHasMorning(true)}
                  className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-xl bg-sky-500/12 border border-sky-500/30 text-sky-300 text-xs font-semibold hover:bg-sky-500/20 active:scale-95 transition"
                >
                  + Add Morning Weight &amp; Biofeedback
                </button>
              </div>
            ) : (
              <div className="bg-[#0D0D11] border border-[#23232B] rounded-2xl p-3.5 space-y-4">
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
                      className="h-11 rounded-xl bg-[#16161C] border border-[#282833] flex items-center justify-center text-zinc-200 hover:bg-zinc-800 active:scale-95 transition"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <input
                      id="edit-morning-weight"
                      type="text"
                      inputMode="decimal"
                      value={weightStr}
                      onChange={(e) => setWeightStr(e.target.value)}
                      className={`h-11 w-full min-w-0 rounded-xl bg-[#121216] border px-3 text-center text-base font-semibold text-zinc-100 tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-500/40 ${
                        weightValid ? 'border-[#282833]' : 'border-rose-500/70'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => adjustWeight(0.1)}
                      aria-label="Increase weight by 0.1 kg"
                      className="h-11 rounded-xl bg-[#16161C] border border-[#282833] flex items-center justify-center text-zinc-200 hover:bg-zinc-800 active:scale-95 transition"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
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
                  <div className="grid grid-cols-5 gap-1.5">
                    {([1, 2, 3, 4, 5] as const).map((score) => {
                      const active = biofeedback === score;
                      return (
                        <button
                          key={score}
                          type="button"
                          onClick={() => setBiofeedback(score)}
                          className={`min-h-[48px] rounded-xl border flex flex-col items-center justify-center gap-0.5 transition active:scale-95 ${
                            active
                              ? 'bg-emerald-500/15 border-emerald-400/60 text-emerald-300'
                              : 'bg-[#121216] border-[#23232B] text-zinc-400 hover:border-zinc-700'
                          }`}
                        >
                          <span className="text-sm font-semibold tabular-nums leading-none">
                            {score}
                          </span>
                          <span className="text-[9px] leading-none opacity-85 truncate max-w-full px-0.5">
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
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-teal-400" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
                  Evening OMAD (PM)
                </h3>
              </div>

              {/* Open / Closed Day Status Toggle */}
              <div className="inline-flex rounded-xl bg-[#0D0D11] border border-[#23232B] p-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsClosed(false);
                    setHasMorning(true);
                  }}
                  className={`min-h-[44px] px-3.5 rounded-lg text-xs font-medium transition ${
                    !isClosed
                      ? 'bg-sky-500/18 text-sky-300 border border-sky-500/30'
                      : 'text-zinc-500 hover:text-zinc-300'
                  }`}
                >
                  Open
                </button>
                <button
                  type="button"
                  onClick={() => setIsClosed(true)}
                  className={`min-h-[44px] px-3.5 rounded-lg text-xs font-medium transition ${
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
                  className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-xl bg-teal-500/15 border border-teal-500/30 text-teal-300 text-xs font-semibold hover:bg-teal-500/20 active:scale-95 transition"
                >
                  Add Evening OMAD &amp; Close Day
                </button>
              </div>
            ) : (
              <div className="bg-[#0D0D11] border border-[#23232B] rounded-2xl p-3.5 space-y-4">
                {/* Phase selector */}
                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-zinc-400">
                    Cut Phase
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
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
                          onClick={() => setPhase(p.id)}
                          className={`min-h-[44px] rounded-xl border text-xs font-semibold transition active:scale-95 ${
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
                  <div className="grid grid-cols-5 gap-1.5">
                    {([1, 2, 3, 4, 5] as const).map((score) => {
                      const active = preMealHunger === score;
                      return (
                        <button
                          key={score}
                          type="button"
                          onClick={() => setPreMealHunger(score)}
                          className={`min-h-[48px] rounded-xl border flex flex-col items-center justify-center gap-0.5 transition active:scale-95 ${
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
                          <span className="text-[9px] leading-none opacity-85 truncate max-w-full px-0.5">
                            {HUNGER_LABELS[score]}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => setLateCravings((prev) => !prev)}
                    className={`w-full min-h-[44px] px-3 rounded-xl border flex items-center justify-between text-xs font-medium transition active:scale-[0.99] ${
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
                        className="text-xs font-medium text-zinc-400 hover:text-zinc-200 min-h-[44px] px-2 -my-2.5"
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
                    className={`h-11 w-full rounded-xl bg-[#121216] border px-3.5 text-base font-semibold text-zinc-100 tabular-nums placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-teal-500/40 ${
                      intakeValid ? 'border-[#282833]' : 'border-rose-500/70'
                    }`}
                  />
                  {!intakeValid && (
                    <p className="text-[11px] text-rose-400">
                      Enter dinner calories (0–15,000 kcal) to save as closed.
                    </p>
                  )}
                  <div className="grid grid-cols-3 gap-1.5">
                    {[100, 250, 500].map((delta) => (
                      <button
                        key={delta}
                        type="button"
                        onClick={() => addIntake(delta)}
                        className="min-h-[44px] rounded-xl bg-[#16161C] border border-[#282833] text-xs font-semibold text-zinc-200 tabular-nums hover:bg-zinc-800 active:scale-95 transition"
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
                      +{activityKcal} kcal
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setActivities((prev) => ({ ...prev, lifted: !prev.lifted }))
                      }
                      className={`min-h-[48px] px-2 py-1.5 rounded-xl border flex flex-col items-center justify-center gap-0.5 text-center transition active:scale-95 ${
                        activities.lifted
                          ? 'bg-teal-500/15 border-teal-400/60 text-teal-300'
                          : 'bg-[#121216] border-[#23232B] text-zinc-400 hover:border-zinc-700'
                      }`}
                    >
                      <span className="text-xs font-semibold leading-tight">Lifted</span>
                      <span className="text-[10px] tabular-nums opacity-85">
                        {activities.lifted ? `+${config.activities.liftedKcal}` : 'Off'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setActivities((prev) => ({
                          ...prev,
                          climbed: cycleNext(CLIMB_ORDER, prev.climbed),
                        }))
                      }
                      className={`min-h-[48px] px-2 py-1.5 rounded-xl border flex flex-col items-center justify-center gap-0.5 text-center transition active:scale-95 ${
                        activities.climbed !== 'off'
                          ? 'bg-teal-500/15 border-teal-400/60 text-teal-300'
                          : 'bg-[#121216] border-[#23232B] text-zinc-400 hover:border-zinc-700'
                      }`}
                    >
                      <span className="text-xs font-semibold leading-tight">Climbed</span>
                      <span className="text-[10px] tabular-nums opacity-85 truncate max-w-full">
                        {climbLabel}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setActivities((prev) => ({
                          ...prev,
                          padel: cycleNext(PADEL_ORDER, prev.padel),
                        }))
                      }
                      className={`min-h-[48px] px-2 py-1.5 rounded-xl border flex flex-col items-center justify-center gap-0.5 text-center transition active:scale-95 ${
                        activities.padel !== 'off'
                          ? 'bg-teal-500/15 border-teal-400/60 text-teal-300'
                          : 'bg-[#121216] border-[#23232B] text-zinc-400 hover:border-zinc-700'
                      }`}
                    >
                      <span className="text-xs font-semibold leading-tight">Padel</span>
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
                  <div className="grid grid-cols-4 gap-1.5">
                    {STEP_TIERS.map((tier) => {
                      const active = stepTier === tier.id;
                      const adj = config.stepTiers[tier.id];
                      return (
                        <button
                          key={tier.id}
                          type="button"
                          onClick={() => setStepTier(tier.id)}
                          className={`min-h-[48px] px-1 py-1.5 rounded-xl border flex flex-col items-center justify-center gap-0.5 transition active:scale-95 ${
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
                  onClick={() => setHitProtein((prev) => !prev)}
                  className={`w-full min-h-[48px] px-3.5 rounded-xl border flex items-center justify-between transition active:scale-[0.99] ${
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
                  <div className="flex items-center justify-between text-[11px] text-zinc-400">
                    <span>
                      Base Burn {isPreservingSnapshot ? '(preserved snapshot)' : '(current)'}
                    </span>
                    <span className="font-medium text-zinc-200 tabular-nums">
                      {baseBurnSnapshot.toLocaleString()} kcal
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-zinc-400">
                    <span>Est. Total Burn (incl. {previewTefKcal} TEF)</span>
                    <span className="font-medium text-zinc-200 tabular-nums">
                      {previewEstBurn.toLocaleString()} kcal
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-1.5 border-t border-[#23232B] text-xs font-semibold">
                    <span className="text-zinc-300">Updated Day Balance</span>
                    <span
                      className={`tabular-nums ${
                        !intakeStr
                          ? 'text-zinc-500'
                          : previewDeficit > 0
                            ? 'text-teal-400'
                            : previewDeficit < 0
                              ? 'text-rose-400'
                              : 'text-amber-400'
                      }`}
                    >
                      {!intakeStr
                        ? 'Enter kcal'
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

          {/* SECTION 3: DELETE ENTRY (2-STEP CONFIRM) */}
          <section className="pt-1">
            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="w-full min-h-[44px] rounded-xl border border-rose-500/25 bg-rose-500/8 text-rose-300 text-xs font-semibold flex items-center justify-center gap-2 hover:bg-rose-500/15 active:scale-[0.99] transition"
              >
                <Trash2 className="w-4 h-4" />
                Delete Day Entry
              </button>
            ) : (
              <div className="rounded-2xl border border-rose-500/35 bg-rose-500/10 p-3 space-y-2.5">
                <p className="text-xs text-rose-200 text-center">
                  Permanently remove Day {cutDay} ({formatMediumDate(date)}) from
                  your ledger?
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="min-h-[44px] rounded-xl bg-zinc-900 border border-[#282833] text-xs font-semibold text-zinc-300 active:scale-95 transition"
                  >
                    Keep Day
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(date)}
                    className="min-h-[44px] rounded-xl bg-rose-500 text-zinc-950 text-xs font-semibold active:scale-95 transition"
                  >
                    Confirm Delete
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Sticky Sheet Footer */}
        <div className="px-4 pt-3 safe-bottom border-t border-[#23232B] bg-[#121216] grid grid-cols-2 gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] rounded-xl bg-[#1A1A22] border border-[#282833] text-sm font-semibold text-zinc-300 hover:text-zinc-100 active:scale-[0.98] transition"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!canSave}
            onClick={handleSave}
            className="min-h-[48px] rounded-xl bg-teal-400 text-zinc-950 text-sm font-semibold disabled:opacity-40 disabled:cursor-not-allowed hover:bg-teal-300 active:scale-[0.98] transition"
          >
            Save Changes
          </button>
        </div>
      </div>
    </div>
  );
}
