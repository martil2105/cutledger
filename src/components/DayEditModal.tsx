import { motion } from 'framer-motion';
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
import { GlassBottomSheet } from '../ui/GlassBottomSheet';
import { useMotionPresets } from '../ui/motion';
import { formatMediumDate } from '../utils/dates';

export interface DayEditModalProps {
  isOpen: boolean;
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
  isOpen,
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
  const { snappy, tap } = useMotionPresets();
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

  // Sync fresh draft state whenever the sheet opens for a day
  useEffect(() => {
    if (!isOpen) return;
    const freshNew = !entry;
    const resolvedPhase =
      entry?.evening?.phase ??
      dayMetrics?.phase ??
      getPhaseForCutDay(Math.max(1, cutDay), config, true);

    setHasMorning(freshNew ? true : Boolean(entry.morning));
    setWeightStr(
      (entry?.morning?.weightKg ?? dayMetrics?.morningWeightKg ?? fallbackWeight).toFixed(1)
    );
    setBiofeedback(entry?.morning?.biofeedback ?? 3);
    setIsClosed(freshNew ? true : entry.status === 'closed' && Boolean(entry.evening));
    setPhase(resolvedPhase);
    setPreMealHunger(entry?.evening?.preMealHunger ?? 3);
    setLateCravings(entry?.evening?.lateCravings ?? false);
    setIntakeStr(entry?.evening ? String(Math.round(entry.evening.intakeKcal)) : '');
    setActivities(
      entry?.evening?.activities
        ? { ...entry.evening.activities }
        : { ...DEFAULT_ACTIVITIES }
    );
    setStepTier(entry?.evening?.stepTier ?? 'normal');
    setHitProtein(entry?.evening?.hitProtein ?? true);
    setConfirmDelete(false);
  }, [isOpen, date, entry, dayMetrics, cutDay, config, fallbackWeight]);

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
  const sheetTitle = `${dayTitlePrefix} · ${formatMediumDate(date)}`;

  const sheetHeader = (
    <div className="flex items-center justify-between gap-3 px-4 pb-3 pt-1 border-b border-[#1C1917]/[0.07]">
      <div className="min-w-0">
        <h2
          id="day-edit-modal-title"
          className="text-base font-bold tracking-tight text-[#1C1917] truncate"
        >
          {sheetTitle}
        </h2>
        <p className="text-[11px] text-[#78716C] mt-0.5 truncate">
          {isNewEntry
            ? 'Backfill a past day — recalculates all metrics'
            : 'Edits recalculate all downstream debt & trends'}
        </p>
      </div>
      <motion.button
        type="button"
        whileTap={tap}
        transition={snappy}
        onClick={onClose}
        aria-label="Close day editor"
        className="shrink-0 w-11 h-11 rounded-full revolut-pill-well flex items-center justify-center text-[#57534E] hover:text-[#1C1917] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/45"
      >
        <X className="w-5 h-5" />
      </motion.button>
    </div>
  );

  const sheetFooter = (
    <div className="px-4 pt-3 pb-2 border-t border-[#1C1917]/[0.07] bg-[rgba(246,245,241,0.85)] grid grid-cols-2 gap-2.5">
      <motion.button
        type="button"
        whileTap={tap}
        transition={snappy}
        onClick={onClose}
        className="min-h-[48px] rounded-full revolut-pill-well text-sm font-semibold text-[#57534E] hover:text-[#1C1917] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/45"
      >
        Cancel
      </motion.button>
      <motion.button
        type="button"
        whileTap={canSave ? tap : undefined}
        transition={snappy}
        disabled={!canSave}
        onClick={handleSave}
        className="min-h-[48px] rounded-full bg-[#2F5445] text-[#FAF9F6] text-sm font-semibold disabled:bg-[#E7E3DA] disabled:text-[#A8A29E] disabled:cursor-not-allowed hover:bg-[#254438] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/45"
      >
        {isNewEntry ? 'Save Day' : 'Save Changes'}
      </motion.button>
    </div>
  );

  return (
    <GlassBottomSheet
      isOpen={isOpen}
      onClose={onClose}
      ariaLabel={`Edit ${sheetTitle}`}
      maxHeightClass="max-h-[92dvh]"
      header={sheetHeader}
      footer={sheetFooter}
    >
      <div className="px-4 py-4 space-y-5">
        {/* SECTION 1: MORNING CHECK-IN */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#4A6B82]" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#57534E]">
                Morning Check-In (AM)
              </h3>
            </div>
            {isClosed && (
              <motion.button
                type="button"
                whileTap={tap}
                transition={snappy}
                onClick={() =>
                  hasMorning ? setHasMorning(false) : handleEnableMorning()
                }
                className="text-xs font-medium text-[#78716C] hover:text-[#1C1917] min-h-[44px] px-2.5 -my-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/45 rounded-full"
              >
                {hasMorning ? 'Remove AM' : '+ Add AM'}
              </motion.button>
            )}
          </div>

          {!hasMorning ? (
            <div className="revolut-tile border-dashed p-4 text-center space-y-2.5">
              {!isClosed && (
                <p className="text-xs text-[#8F6334] leading-snug">
                  An open day needs a morning weigh-in. Add AM check-in below or
                  keep the day Closed.
                </p>
              )}
              <motion.button
                type="button"
                whileTap={tap}
                transition={snappy}
                onClick={handleEnableMorning}
                className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-full bg-[#4A6B82]/[0.10] border border-[#4A6B82]/25 text-[#3B596E] text-xs font-semibold hover:bg-[#4A6B82]/[0.16] transition-colors"
              >
                + Add Morning Weight &amp; Biofeedback
              </motion.button>
            </div>
          ) : (
            <div className="revolut-tile p-3.5 space-y-4">
              {/* Weight stepper */}
              <div className="space-y-1.5">
                <label
                  htmlFor="edit-morning-weight"
                  className="block text-xs font-medium text-[#57534E]"
                >
                  Morning Weight (kg)
                </label>
                <div className="grid grid-cols-[44px_1fr_44px] gap-2 items-center">
                  <motion.button
                    type="button"
                    whileTap={tap}
                    transition={snappy}
                    onClick={() => adjustWeight(-0.1)}
                    aria-label="Decrease weight by 0.1 kg"
                    className="h-11 rounded-full revolut-pill-well flex items-center justify-center text-[#1C1917] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/45"
                  >
                    <Minus className="w-4 h-4" />
                  </motion.button>
                  <input
                    id="edit-morning-weight"
                    type="text"
                    inputMode="decimal"
                    value={weightStr}
                    onChange={(e) => setWeightStr(e.target.value)}
                    className={`h-11 w-full min-w-0 scroll-mb-24 rounded-[16px] bg-white/80 border px-3 text-center text-base font-semibold text-[#1C1917] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#3F6A58]/25 ${
                      weightValid ? 'border-[#1C1917]/[0.10]' : 'border-[#A85549]'
                    }`}
                  />
                  <motion.button
                    type="button"
                    whileTap={tap}
                    transition={snappy}
                    onClick={() => adjustWeight(0.1)}
                    aria-label="Increase weight by 0.1 kg"
                    className="h-11 rounded-full revolut-pill-well flex items-center justify-center text-[#1C1917] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/45"
                  >
                    <Plus className="w-4 h-4" />
                  </motion.button>
                </div>
                {!weightValid && (
                  <p className="text-[11px] text-[#96463B]">
                    Enter a valid weight between {WEIGHT_MIN} and {WEIGHT_MAX} kg.
                  </p>
                )}
              </div>

              {/* Waking Biofeedback 1-5 */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#57534E]">
                    Waking Biofeedback
                  </span>
                  <span className="text-[#1C1917] font-medium tabular-nums">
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
                      <motion.button
                        key={score}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        whileTap={tap}
                        transition={snappy}
                        onClick={() => setBiofeedback(score)}
                        className={`min-h-[48px] rounded-[16px] border flex flex-col items-center justify-center gap-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/45 ${
                          active
                            ? 'bg-[#3F6A58]/[0.12] border-[#3F6A58]/45 text-[#2F5445] shadow-xs'
                            : 'bg-white/75 border-[#1C1917]/[0.08] text-[#57534E] hover:border-[#1C1917]/15'
                        }`}
                      >
                        <span className="text-sm font-semibold tabular-nums leading-none">
                          {score}
                        </span>
                        <span className="text-[8.5px] min-[360px]:text-[9px] leading-none opacity-85 truncate max-w-full px-0.5">
                          {BIOFEEDBACK_LABELS[score]}
                        </span>
                      </motion.button>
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
              <span className="w-2 h-2 rounded-full bg-[#3F6A58] shrink-0" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#57534E] truncate">
                Evening OMAD (PM)
              </h3>
            </div>

            {/* Open / Closed Day Status Toggle */}
            <div
              role="radiogroup"
              aria-label="Day status"
              className="shrink-0 inline-flex rounded-full bg-[#E8E4DC]/80 border border-[#1C1917]/[0.06] p-0.5"
            >
              <motion.button
                type="button"
                role="radio"
                aria-checked={!isClosed}
                whileTap={tap}
                transition={snappy}
                onClick={() => setIsClosed(false)}
                className={`min-h-[44px] px-3.5 rounded-full text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/45 ${
                  !isClosed
                    ? 'bg-white text-[#3B596E] border border-[#1C1917]/[0.08] shadow-xs'
                    : 'text-[#78716C] hover:text-[#1C1917]'
                }`}
              >
                Open
              </motion.button>
              <motion.button
                type="button"
                role="radio"
                aria-checked={isClosed}
                whileTap={tap}
                transition={snappy}
                onClick={() => setIsClosed(true)}
                className={`min-h-[44px] px-3.5 rounded-full text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/45 ${
                  isClosed
                    ? 'bg-white text-[#2F5445] border border-[#1C1917]/[0.08] shadow-xs'
                    : 'text-[#78716C] hover:text-[#1C1917]'
                }`}
              >
                Closed
              </motion.button>
            </div>
          </div>

          {!isClosed ? (
            <div className="revolut-tile border-dashed p-4 text-center space-y-2.5">
              <p className="text-xs text-[#57534E] leading-relaxed">
                Day is <span className="text-[#3B596E] font-semibold">Open</span> (AM
                logged only). Open days preserve your morning weight trend without
                deducting from Calorie Debt.
              </p>
              <motion.button
                type="button"
                whileTap={tap}
                transition={snappy}
                onClick={() => setIsClosed(true)}
                className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-full bg-[#3F6A58]/[0.12] border border-[#3F6A58]/30 text-[#2F5445] text-xs font-semibold hover:bg-[#3F6A58]/[0.18] transition-colors"
              >
                Add Evening OMAD &amp; Close Day
              </motion.button>
            </div>
          ) : (
            <div className="revolut-tile p-3.5 space-y-4">
              {/* Phase selector */}
              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-[#57534E]">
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
                        ? 'bg-[#4A6B82]/[0.12] border-[#4A6B82]/40 text-[#3B596E]'
                        : p.id === 'refeed'
                          ? 'bg-[#B07D48]/[0.14] border-[#B07D48]/40 text-[#8F6334]'
                          : 'bg-[#3F6A58]/[0.12] border-[#3F6A58]/40 text-[#2F5445]';
                    return (
                      <motion.button
                        key={p.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        whileTap={tap}
                        transition={snappy}
                        onClick={() => setPhase(p.id)}
                        className={`min-h-[44px] rounded-full border text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/45 ${
                          active
                            ? activeColor
                            : 'bg-white/75 border-[#1C1917]/[0.08] text-[#57534E] hover:border-[#1C1917]/15'
                        }`}
                      >
                        {p.label}
                      </motion.button>
                    );
                  })}
                </div>
              </div>

              {/* Pre-Meal Hunger 1-5 + Late Cravings */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#57534E]">
                    Pre-Meal Hunger
                  </span>
                  <span className="text-[#1C1917] font-medium tabular-nums">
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
                      <motion.button
                        key={score}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        whileTap={tap}
                        transition={snappy}
                        onClick={() => setPreMealHunger(score)}
                        className={`min-h-[48px] rounded-[16px] border flex flex-col items-center justify-center gap-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/45 ${
                          active
                            ? score === 5
                              ? 'bg-[#A85549]/[0.12] border-[#A85549]/40 text-[#96463B]'
                              : score === 4
                                ? 'bg-[#B07D48]/[0.14] border-[#B07D48]/40 text-[#8F6334]'
                                : 'bg-[#3F6A58]/[0.12] border-[#3F6A58]/45 text-[#2F5445]'
                            : 'bg-white/75 border-[#1C1917]/[0.08] text-[#57534E] hover:border-[#1C1917]/15'
                        }`}
                      >
                        <span className="text-sm font-semibold tabular-nums leading-none">
                          {score}
                        </span>
                        <span className="text-[8.5px] min-[360px]:text-[9px] leading-none opacity-85 truncate max-w-full px-0.5">
                          {HUNGER_LABELS[score]}
                        </span>
                      </motion.button>
                    );
                  })}
                </div>

                <motion.button
                  type="button"
                  role="switch"
                  aria-checked={lateCravings}
                  whileTap={tap}
                  transition={snappy}
                  onClick={() => setLateCravings((prev) => !prev)}
                  className={`w-full min-h-[44px] px-3.5 rounded-[16px] border flex items-center justify-between text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/45 ${
                    lateCravings
                      ? 'bg-[#A85549]/[0.10] border-[#A85549]/35 text-[#96463B]'
                      : 'bg-white/75 border-[#1C1917]/[0.08] text-[#57534E] hover:border-[#1C1917]/15'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    <Flame className="w-4 h-4" />
                    Late cravings?
                  </span>
                  <span className="font-semibold">
                    {lateCravings ? 'Yes' : 'No'}
                  </span>
                </motion.button>
              </div>

              {/* Dinner Calories + Quick-add chips */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="edit-dinner-kcal"
                    className="text-xs font-medium text-[#57534E]"
                  >
                    Dinner Calories (kcal)
                  </label>
                  {intakeStr !== '' && (
                    <motion.button
                      type="button"
                      whileTap={tap}
                      transition={snappy}
                      onClick={() => setIntakeStr('')}
                      className="text-xs font-medium text-[#78716C] hover:text-[#1C1917] min-h-[44px] px-2 -my-2.5"
                    >
                      Clear
                    </motion.button>
                  )}
                </div>
                <input
                  id="edit-dinner-kcal"
                  type="text"
                  inputMode="numeric"
                  placeholder="e.g. 1850"
                  value={intakeStr}
                  onChange={(e) => setIntakeStr(e.target.value)}
                  className={`h-11 w-full scroll-mb-24 rounded-[16px] bg-white/80 border px-3.5 text-base font-semibold text-[#1C1917] tabular-nums placeholder:text-[#A8A29E] focus:outline-none focus:ring-2 focus:ring-[#3F6A58]/25 ${
                    intakeValid ? 'border-[#1C1917]/[0.10]' : 'border-[#A85549]'
                  }`}
                />
                {!intakeValid && (
                  <p className="text-[11px] text-[#96463B]">
                    Enter whole-number dinner calories between 0 and{' '}
                    {INTAKE_MAX.toLocaleString()} kcal.
                  </p>
                )}
                <div className="grid grid-cols-3 gap-1.5">
                  {[100, 250, 500].map((delta) => (
                    <motion.button
                      key={delta}
                      type="button"
                      whileTap={tap}
                      transition={snappy}
                      onClick={() => addIntake(delta)}
                      className="min-h-[44px] rounded-full revolut-pill-well text-xs font-semibold text-[#1C1917] tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/45"
                    >
                      +{delta}
                    </motion.button>
                  ))}
                </div>
              </div>

              {/* Activity Chips */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#57534E]">Activities</span>
                  <span className="text-[#2F5445] font-semibold tabular-nums">
                    +{activityKcal.toLocaleString()} kcal
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <motion.button
                    type="button"
                    aria-pressed={activities.lifted}
                    whileTap={tap}
                    transition={snappy}
                    onClick={() =>
                      setActivities((prev) => ({ ...prev, lifted: !prev.lifted }))
                    }
                    className={`min-h-[48px] px-1.5 min-[360px]:px-2 py-1.5 rounded-[16px] border flex flex-col items-center justify-center gap-0.5 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/45 ${
                      activities.lifted
                        ? 'bg-[#3F6A58]/[0.12] border-[#3F6A58]/45 text-[#2F5445] shadow-xs'
                        : 'bg-white/75 border-[#1C1917]/[0.08] text-[#57534E] hover:border-[#1C1917]/15'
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
                  </motion.button>

                  <motion.button
                    type="button"
                    aria-pressed={activities.climbed !== 'off'}
                    aria-label={`Climbed activity: ${climbLabel}. Tap to cycle.`}
                    whileTap={tap}
                    transition={snappy}
                    onClick={() =>
                      setActivities((prev) => ({
                        ...prev,
                        climbed: cycleNext(CLIMB_ORDER, prev.climbed),
                      }))
                    }
                    className={`min-h-[48px] px-1.5 min-[360px]:px-2 py-1.5 rounded-[16px] border flex flex-col items-center justify-center gap-0.5 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/45 ${
                      activities.climbed !== 'off'
                        ? 'bg-[#3F6A58]/[0.12] border-[#3F6A58]/45 text-[#2F5445] shadow-xs'
                        : 'bg-white/75 border-[#1C1917]/[0.08] text-[#57534E] hover:border-[#1C1917]/15'
                    }`}
                  >
                    <span className="text-xs font-semibold leading-tight">
                      Climbed
                    </span>
                    <span className="text-[10px] tabular-nums opacity-85 truncate max-w-full">
                      {climbLabel}
                    </span>
                  </motion.button>

                  <motion.button
                    type="button"
                    aria-pressed={activities.padel !== 'off'}
                    aria-label={`Padel activity: ${padelLabel}. Tap to cycle.`}
                    whileTap={tap}
                    transition={snappy}
                    onClick={() =>
                      setActivities((prev) => ({
                        ...prev,
                        padel: cycleNext(PADEL_ORDER, prev.padel),
                      }))
                    }
                    className={`min-h-[48px] px-1.5 min-[360px]:px-2 py-1.5 rounded-[16px] border flex flex-col items-center justify-center gap-0.5 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/45 ${
                      activities.padel !== 'off'
                        ? 'bg-[#3F6A58]/[0.12] border-[#3F6A58]/45 text-[#2F5445] shadow-xs'
                        : 'bg-white/75 border-[#1C1917]/[0.08] text-[#57534E] hover:border-[#1C1917]/15'
                    }`}
                  >
                    <span className="text-xs font-semibold leading-tight">
                      Padel
                    </span>
                    <span className="text-[10px] tabular-nums opacity-85 truncate max-w-full">
                      {padelLabel}
                    </span>
                  </motion.button>
                </div>
              </div>

              {/* Non-Court Step Tier with sliding white ceramic pill over warm pebble tray */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#57534E]">
                    Non-Court Steps
                  </span>
                  <span className="text-[#1C1917] font-medium tabular-nums">
                    {stepAdjKcal >= 0 ? `+${stepAdjKcal}` : stepAdjKcal} kcal
                  </span>
                </div>
                <div
                  role="radiogroup"
                  aria-label="Non-Court Steps"
                  className="grid grid-cols-4 gap-1 rounded-[18px] bg-[#E8E4DC]/80 border border-[#1C1917]/[0.06] p-1"
                >
                  {STEP_TIERS.map((tier) => {
                    const active = stepTier === tier.id;
                    const adj = config.stepTiers[tier.id];
                    return (
                      <motion.button
                        key={tier.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        whileTap={tap}
                        transition={snappy}
                        onClick={() => setStepTier(tier.id)}
                        className={`relative min-h-[46px] px-1 py-1.5 rounded-[14px] flex flex-col items-center justify-center gap-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/45 ${
                          active
                            ? 'text-[#1C1917]'
                            : 'text-[#78716C] hover:text-[#1C1917]'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="modalStepTierPill"
                            transition={snappy}
                            aria-hidden="true"
                            className="absolute inset-0 rounded-[14px] bg-white shadow-sm border border-[#1C1917]/[0.08]"
                          />
                        )}
                        <span className="relative z-10 text-[11px] font-semibold leading-tight">
                          {tier.label}
                        </span>
                        <span className="relative z-10 text-[10px] tabular-nums opacity-80">
                          {adj >= 0 ? `+${adj}` : adj}
                        </span>
                      </motion.button>
                    );
                  })}
                </div>
              </div>

              {/* Hit Protein Toggle */}
              <motion.button
                type="button"
                role="switch"
                aria-checked={hitProtein}
                whileTap={tap}
                transition={snappy}
                onClick={() => setHitProtein((prev) => !prev)}
                className={`w-full min-h-[48px] px-3.5 rounded-[16px] border flex items-center justify-between transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/45 ${
                  hitProtein
                    ? 'bg-[#3F6A58]/[0.10] border-[#3F6A58]/35 text-[#2F5445]'
                    : 'bg-white/75 border-[#1C1917]/[0.08] text-[#57534E] hover:border-[#1C1917]/15'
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
                      ? 'bg-[#2F5445] border-[#2F5445] text-[#FAF9F6]'
                      : 'border-[#1C1917]/20 text-transparent'
                  }`}
                >
                  <Check className="w-3.5 h-3.5" strokeWidth={3} />
                </span>
              </motion.button>

              {/* Live Recalculated Summary Strip */}
              <div className="rounded-[16px] bg-white/75 border border-[#1C1917]/[0.07] p-3 space-y-2">
                <div className="flex items-center justify-between gap-2 text-[11px] text-[#57534E]">
                  <span className="truncate">
                    Base Burn{' '}
                    {isPreservingSnapshot ? '(preserved snapshot)' : '(current)'}
                  </span>
                  <span className="font-medium text-[#1C1917] tabular-nums shrink-0">
                    {baseBurnSnapshot.toLocaleString()} kcal
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-[11px] text-[#57534E]">
                  <span className="truncate">
                    Est. Total Burn
                    {previewTefKcal !== null ? ` (incl. ${previewTefKcal} TEF)` : ''}
                  </span>
                  <span className="font-medium text-[#1C1917] tabular-nums shrink-0">
                    {previewEstBurn !== null
                      ? `${previewEstBurn.toLocaleString()} kcal`
                      : '—'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#1C1917]/[0.07] text-xs font-semibold">
                  <span className="text-[#57534E]">Updated Day Balance</span>
                  <span
                    className={`tabular-nums text-right ${
                      previewDeficit === null
                        ? 'text-[#78716C]'
                        : phase === 'refeed' && Math.abs(previewDeficit) <= 200
                          ? 'text-[#8F6334]'
                          : previewDeficit > 0
                            ? 'text-[#2F5445]'
                            : previewDeficit < 0
                              ? 'text-[#96463B]'
                              : 'text-[#8F6334]'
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
              <motion.button
                type="button"
                whileTap={tap}
                transition={snappy}
                onClick={() => setConfirmDelete(true)}
                className="w-full min-h-[44px] rounded-full border border-[#A85549]/30 bg-[#A85549]/[0.08] text-[#96463B] text-xs font-semibold flex items-center justify-center gap-2 hover:bg-[#A85549]/[0.14] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A85549]/40"
              >
                <Trash2 className="w-4 h-4" />
                Delete Day Entry
              </motion.button>
            ) : (
              <div className="rounded-[20px] border border-[#A85549]/30 bg-[#A85549]/[0.09] p-3.5 space-y-2.5">
                <p className="text-xs text-[#96463B] text-center font-medium">
                  Permanently remove {dayTitlePrefix} ({formatMediumDate(date)}) from
                  your ledger?
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <motion.button
                    type="button"
                    whileTap={tap}
                    transition={snappy}
                    onClick={() => setConfirmDelete(false)}
                    className="min-h-[44px] rounded-full revolut-pill-well text-xs font-semibold text-[#57534E]"
                  >
                    Keep Day
                  </motion.button>
                  <motion.button
                    type="button"
                    whileTap={tap}
                    transition={snappy}
                    onClick={() => onDelete(date)}
                    className="min-h-[44px] rounded-full bg-[#A85549] text-[#FAF9F6] text-xs font-semibold hover:bg-[#96463B] transition-colors"
                  >
                    Confirm Delete
                  </motion.button>
                </div>
              </div>
            )}
          </section>
        )}
      </div>
    </GlassBottomSheet>
  );
}
