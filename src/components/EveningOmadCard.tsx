import type { FormEvent, JSX } from 'react';
import {
  Check,
  CheckCircle2,
  Dumbbell,
  Flame,
  Footprints,
  Moon,
  Mountain,
  Pencil,
  Zap,
} from 'lucide-react';
import type {
  ActivitySelection,
  ClimbLevel,
  ComputedDayMetrics,
  CutPhase,
  DayEntry,
  EveningLog,
  PadelLevel,
  StepTier,
  UserConfig,
} from '../types';
import { computeActivityKcal, computeStepAdjKcal } from '../engine/defaults';

export interface EveningDraft {
  preMealHunger: 1 | 2 | 3 | 4 | 5;
  lateCravings: boolean;
  intakeInput: string;
  activities: ActivitySelection;
  stepTier: StepTier;
  hitProtein: boolean;
}

export interface LiveDayBudget {
  nonTefBurnKcal: number;
  tefRate: number;
  targetDinnerKcal: number;
  estBurnAtTargetKcal: number;
  estBurnAtIntakeKcal: number;
  projectedDeficitKcal: number | null;
  activityKcal: number;
  stepAdjKcal: number;
}

export interface EveningOmadCardProps {
  config: UserConfig;
  todayEntry: DayEntry | undefined;
  todayMetrics: ComputedDayMetrics | undefined;
  currentPhase: CutPhase;
  draft: EveningDraft;
  liveBudget: LiveDayBudget;
  isEditing: boolean;
  onChangeDraft: (updater: (prev: EveningDraft) => EveningDraft) => void;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onSaveEvening: (
    evening: Omit<EveningLog, 'closedAt' | 'baseBurnSnapshot' | 'phase'> & { phase?: CutPhase }
  ) => void;
}

interface HungerOption {
  score: 1 | 2 | 3 | 4 | 5;
  label: string;
  activeClass: string;
  badgeClass: string;
}

const HUNGER_OPTIONS: HungerOption[] = [
  {
    score: 1,
    label: 'Effortless',
    activeClass:
      'bg-emerald-500/18 border-emerald-500/60 text-emerald-200 ring-1 ring-emerald-500/30',
    badgeClass: 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300',
  },
  {
    score: 2,
    label: 'Mild',
    activeClass: 'bg-teal-500/18 border-teal-500/60 text-teal-200 ring-1 ring-teal-500/30',
    badgeClass: 'bg-teal-500/10 border-teal-500/25 text-teal-300',
  },
  {
    score: 3,
    label: 'Noticeable',
    activeClass: 'bg-sky-500/18 border-sky-500/60 text-sky-200 ring-1 ring-sky-500/30',
    badgeClass: 'bg-sky-500/10 border-sky-500/25 text-sky-300',
  },
  {
    score: 4,
    label: 'Strong',
    activeClass: 'bg-amber-500/18 border-amber-500/60 text-amber-200 ring-1 ring-amber-500/30',
    badgeClass: 'bg-amber-500/10 border-amber-500/25 text-amber-300',
  },
  {
    score: 5,
    label: 'Ravenous',
    activeClass: 'bg-rose-500/18 border-rose-500/60 text-rose-200 ring-1 ring-rose-500/30',
    badgeClass: 'bg-rose-500/10 border-rose-500/25 text-rose-300',
  },
];

const CLIMB_CYCLE: ClimbLevel[] = ['off', 'light', 'hard'];
const PADEL_CYCLE: PadelLevel[] = ['off', '1.5h', '2h', '3h'];

const STEP_TIERS: Array<{ id: StepTier; label: string; approx: string }> = [
  { id: 'desk', label: 'Desk', approx: '~4k' },
  { id: 'normal', label: 'Normal', approx: '~8k' },
  { id: 'active', label: 'Active', approx: '~12k' },
  { id: 'huge', label: 'Huge', approx: '15k+' },
];

const QUICK_ADD_AMOUNTS = [100, 250, 500] as const;

function formatSignedKcal(value: number): string {
  if (value > 0) return `+${value.toLocaleString()}`;
  if (value < 0) return value.toLocaleString();
  return '±0';
}

export function parseIntakeKcal(raw: string): number | null {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return null;
  const parsed = Number.parseInt(digits, 10);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 15000) return null;
  return parsed;
}

export function EveningOmadCard({
  config,
  todayEntry,
  todayMetrics,
  currentPhase,
  draft,
  liveBudget,
  isEditing,
  onChangeDraft,
  onStartEdit,
  onCancelEdit,
  onSaveEvening,
}: EveningOmadCardProps): JSX.Element {
  const isClosed = todayEntry?.status === 'closed' && Boolean(todayEntry.evening);

  // Closed-day receipt summary card
  if (isClosed && !isEditing && todayEntry?.evening) {
    const evening = todayEntry.evening;
    const estBurn = Math.round(
      todayMetrics?.estBurnKcal ?? liveBudget.estBurnAtIntakeKcal
    );
    const deficit = Math.round(
      todayMetrics?.deficitKcal ?? estBurn - evening.intakeKcal
    );
    const tefPct = Math.round((todayMetrics?.tefRate ?? (evening.hitProtein ? 0.12 : 0.1)) * 100);
    const activityKcal =
      todayMetrics?.activityKcal ?? computeActivityKcal(evening.activities, config.activities);
    const stepAdj =
      todayMetrics?.stepAdjKcal ?? computeStepAdjKcal(evening.stepTier, config.stepTiers);

    const hungerOption =
      HUNGER_OPTIONS.find((opt) => opt.score === evening.preMealHunger) ?? HUNGER_OPTIONS[2];

    const stepMeta = STEP_TIERS.find((t) => t.id === evening.stepTier) ?? STEP_TIERS[1];

    const activityBadges: string[] = [];
    if (evening.activities.lifted) {
      activityBadges.push(`Lifted +${config.activities.liftedKcal}`);
    }
    if (evening.activities.climbed === 'light') {
      activityBadges.push(`Climbed Light +${config.activities.climbedLightKcal}`);
    } else if (evening.activities.climbed === 'hard') {
      activityBadges.push(`Climbed Hard +${config.activities.climbedHardKcal}`);
    }
    if (evening.activities.padel === '1.5h') {
      activityBadges.push(`Padel 1.5h +${config.activities.padel15hKcal}`);
    } else if (evening.activities.padel === '2h') {
      activityBadges.push(`Padel 2h +${config.activities.padel2hKcal}`);
    } else if (evening.activities.padel === '3h') {
      activityBadges.push(`Padel 3h +${config.activities.padel3hKcal.toLocaleString()}`);
    }

    const isSurplus = deficit < 0;
    const isRefeedOrMaint =
      !isSurplus && (deficit === 0 || (evening.phase === 'refeed' && deficit <= 200));

    const deficitColorClass = isSurplus
      ? 'text-rose-400'
      : isRefeedOrMaint
        ? 'text-amber-300'
        : 'text-emerald-400';

    const deficitLabel = isSurplus
      ? `+${Math.abs(deficit).toLocaleString()}`
      : deficit === 0
        ? '0'
        : `-${deficit.toLocaleString()}`;

    const deficitSubLabel = isSurplus
      ? 'Added to debt'
      : deficit === 0
        ? 'Maintenance'
        : 'Deducted from debt';

    return (
      <section className="card-surface rounded-2xl p-4 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-emerald-500/12 border border-emerald-500/25 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-semibold uppercase tracking-[0.08em] text-emerald-400">
                Day Closed
              </div>
              <h2 className="text-sm font-semibold text-zinc-100 leading-tight truncate">
                Evening OMAD Ledger
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onStartEdit}
            className="min-h-[44px] px-3 rounded-xl bg-[#18181F] border border-[#282834] text-zinc-200 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[#20202A] active:scale-[0.97] transition shrink-0"
          >
            <Pencil className="w-3.5 h-3.5 text-zinc-400" />
            <span>Edit Evening</span>
          </button>
        </div>

        {/* Receipt 3-Column Metrics */}
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-xl bg-[#0D0D11] border border-[#202028] px-2.5 py-2.5 min-w-0">
            <div className="text-[10px] font-medium uppercase tracking-[0.06em] text-zinc-500 truncate">
              Dinner
            </div>
            <div className="text-[15px] font-semibold text-zinc-100 tabular-nums mt-0.5 truncate">
              {evening.intakeKcal.toLocaleString()}
            </div>
            <div className="text-[10px] text-zinc-500 mt-0.5 truncate">kcal intake</div>
          </div>

          <div className="rounded-xl bg-[#0D0D11] border border-[#202028] px-2.5 py-2.5 min-w-0">
            <div className="text-[10px] font-medium uppercase tracking-[0.06em] text-zinc-500 truncate">
              Est. Burn
            </div>
            <div className="text-[15px] font-semibold text-zinc-100 tabular-nums mt-0.5 truncate">
              {estBurn.toLocaleString()}
            </div>
            <div className="text-[10px] text-zinc-500 tabular-nums mt-0.5 truncate">
              TEF {tefPct}%
            </div>
          </div>

          <div className="rounded-xl bg-[#0D0D11] border border-[#202028] px-2.5 py-2.5 min-w-0">
            <div className="text-[10px] font-medium uppercase tracking-[0.06em] text-zinc-500 truncate">
              Final Deficit
            </div>
            <div className={`text-[15px] font-semibold tabular-nums mt-0.5 truncate ${deficitColorClass}`}>
              {deficitLabel}
            </div>
            <div className="text-[10px] text-zinc-500 mt-0.5 truncate">{deficitSubLabel}</div>
          </div>
        </div>

        {/* Logged Badges Summary */}
        <div className="flex flex-wrap gap-1.5">
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-medium tabular-nums ${
              evening.hitProtein
                ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
                : 'bg-zinc-900 border-zinc-800 text-zinc-400'
            }`}
          >
            <Flame className="w-3 h-3 shrink-0" />
            {evening.hitProtein
              ? `${config.proteinTargetGrams}g+ Protein · 12%`
              : `<${config.proteinTargetGrams}g Protein · 10%`}
          </span>

          {activityBadges.length > 0 ? (
            activityBadges.map((badge) => (
              <span
                key={badge}
                className="inline-flex items-center px-2.5 py-1 rounded-lg border bg-teal-500/10 border-teal-500/25 text-teal-300 text-[11px] font-medium tabular-nums"
              >
                {badge}
              </span>
            ))
          ) : (
            <span className="inline-flex items-center px-2.5 py-1 rounded-lg border bg-zinc-900 border-zinc-800 text-zinc-400 text-[11px] font-medium tabular-nums">
              Rest Day (+{activityKcal})
            </span>
          )}

          <span className="inline-flex items-center px-2.5 py-1 rounded-lg border bg-zinc-900 border-zinc-800 text-zinc-300 text-[11px] font-medium tabular-nums">
            {stepMeta.label} {stepMeta.approx} ({formatSignedKcal(stepAdj)})
          </span>

          <span
            className={`inline-flex items-center px-2.5 py-1 rounded-lg border text-[11px] font-medium tabular-nums ${hungerOption.badgeClass}`}
          >
            Hunger {evening.preMealHunger}/5 · {hungerOption.label}
          </span>

          {evening.lateCravings && (
            <span className="inline-flex items-center px-2.5 py-1 rounded-lg border bg-amber-500/10 border-amber-500/30 text-amber-300 text-[11px] font-medium">
              Late cravings
            </span>
          )}
        </div>
      </section>
    );
  }

  // Open / Editing Evening OMAD Close-Out Form
  const parsedIntake = parseIntakeKcal(draft.intakeInput);

  const handleCycleClimb = (): void => {
    onChangeDraft((prev) => {
      const idx = CLIMB_CYCLE.indexOf(prev.activities.climbed);
      const next = CLIMB_CYCLE[(idx + 1) % CLIMB_CYCLE.length];
      return {
        ...prev,
        activities: { ...prev.activities, climbed: next },
      };
    });
  };

  const handleCyclePadel = (): void => {
    onChangeDraft((prev) => {
      const idx = PADEL_CYCLE.indexOf(prev.activities.padel);
      const next = PADEL_CYCLE[(idx + 1) % PADEL_CYCLE.length];
      return {
        ...prev,
        activities: { ...prev.activities, padel: next },
      };
    });
  };

  const handleQuickAdd = (delta: number): void => {
    onChangeDraft((prev) => {
      const current = parseIntakeKcal(prev.intakeInput) ?? 0;
      const next = Math.min(15000, current + delta);
      return { ...prev, intakeInput: String(next) };
    });
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (parsedIntake === null) return;
    onSaveEvening({
      preMealHunger: draft.preMealHunger,
      lateCravings: draft.lateCravings,
      intakeKcal: parsedIntake,
      activities: { ...draft.activities },
      stepTier: draft.stepTier,
      hitProtein: draft.hitProtein,
    });
  };

  const climbSubLabel =
    draft.activities.climbed === 'off'
      ? 'Off'
      : draft.activities.climbed === 'light'
        ? `Light +${config.activities.climbedLightKcal}`
        : `Hard +${config.activities.climbedHardKcal}`;

  const padelSubLabel =
    draft.activities.padel === 'off'
      ? 'Off'
      : draft.activities.padel === '1.5h'
        ? `1.5h +${config.activities.padel15hKcal}`
        : draft.activities.padel === '2h'
          ? `2h +${config.activities.padel2hKcal}`
          : `3h +${config.activities.padel3hKcal.toLocaleString()}`;

  const climbStage = CLIMB_CYCLE.indexOf(draft.activities.climbed);
  const padelStage = PADEL_CYCLE.indexOf(draft.activities.padel);

  // Close Day button styling + live deficit preview
  const projectedDeficit = liveBudget.projectedDeficitKcal;
  const canSubmit = parsedIntake !== null;

  let ctaLabel = 'Enter Dinner Calories to Close Day';
  let ctaClass = 'bg-zinc-800/80 border border-zinc-700/50 text-zinc-500 cursor-not-allowed';

  if (canSubmit && projectedDeficit !== null) {
    const verb = isClosed && isEditing ? 'Update Day' : 'Close Day';
    if (projectedDeficit < 0) {
      ctaLabel = `${verb} · +${Math.abs(projectedDeficit).toLocaleString()} kcal surplus`;
      ctaClass = 'bg-rose-500 hover:bg-rose-400 active:scale-[0.99] text-white';
    } else if (
      projectedDeficit === 0 ||
      (currentPhase === 'refeed' && projectedDeficit <= 200)
    ) {
      ctaLabel =
        projectedDeficit === 0
          ? `${verb} · Maintenance (0 kcal)`
          : `${verb} · ${projectedDeficit.toLocaleString()} kcal refeed`;
      ctaClass = 'bg-amber-400 hover:bg-amber-300 active:scale-[0.99] text-zinc-950';
    } else {
      ctaLabel = `${verb} · ${projectedDeficit.toLocaleString()} kcal deficit`;
      ctaClass = 'bg-teal-500 hover:bg-teal-400 active:scale-[0.99] text-zinc-950';
    }
  }

  return (
    <section className="card-surface rounded-2xl p-4">
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-teal-500/12 border border-teal-500/25 flex items-center justify-center shrink-0">
              <Moon className="w-3.5 h-3.5 text-teal-300" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-500">
                Step 2 · PM
              </div>
              <h2 className="text-sm font-semibold text-zinc-100 leading-tight">
                Evening OMAD Close-Out
              </h2>
            </div>
          </div>

          {isClosed && isEditing ? (
            <button
              type="button"
              onClick={onCancelEdit}
              className="min-h-[44px] px-3 rounded-xl text-xs font-medium text-zinc-400 hover:text-zinc-200 transition"
            >
              Cancel
            </button>
          ) : (
            <span className="text-[11px] font-medium text-zinc-500 tabular-nums shrink-0">
              {todayEntry?.status === 'open' ? 'Open day' : 'Draft'}
            </span>
          )}
        </div>

        {/* 1. Pre-Meal Hunger (1–5) + Late Cravings Toggle */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-zinc-400">Pre-Meal Hunger</span>
            <button
              type="button"
              aria-pressed={draft.lateCravings}
              onClick={() =>
                onChangeDraft((prev) => ({ ...prev, lateCravings: !prev.lateCravings }))
              }
              className={`min-h-[44px] px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition active:scale-[0.97] ${
                draft.lateCravings
                  ? 'bg-amber-500/15 border-amber-500/50 text-amber-200'
                  : 'bg-[#16161C] border-[#262632] text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  draft.lateCravings ? 'bg-amber-400' : 'bg-zinc-600'
                }`}
              />
              <span>Late cravings?</span>
            </button>
          </div>

          <div className="grid grid-cols-5 gap-1.5" role="radiogroup" aria-label="Pre-Meal Hunger">
            {HUNGER_OPTIONS.map((opt) => {
              const isSelected = draft.preMealHunger === opt.score;
              return (
                <button
                  key={opt.score}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() =>
                    onChangeDraft((prev) => ({ ...prev, preMealHunger: opt.score }))
                  }
                  className={`min-h-[52px] px-0.5 py-1.5 rounded-xl border flex flex-col items-center justify-center gap-0.5 transition active:scale-[0.97] ${
                    isSelected
                      ? opt.activeClass
                      : 'bg-[#16161C] border-[#252530] text-zinc-400 hover:bg-[#1C1C24] hover:text-zinc-200'
                  }`}
                >
                  <span className="text-[15px] font-semibold leading-none tabular-nums">
                    {opt.score}
                  </span>
                  <span className="text-[9.5px] leading-tight tracking-tight truncate max-w-full">
                    {opt.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Dinner Calories (kcal) + Quick-Add Chips + Clear */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="dinner-calories-input"
              className="text-xs font-medium text-zinc-400"
            >
              Dinner Calories (kcal)
            </label>
            <button
              type="button"
              onClick={() => onChangeDraft((prev) => ({ ...prev, intakeInput: '' }))}
              disabled={draft.intakeInput === ''}
              className={`min-h-[44px] px-2.5 -my-2 rounded-lg text-xs font-medium transition ${
                draft.intakeInput !== ''
                  ? 'text-zinc-400 hover:text-zinc-100'
                  : 'text-zinc-600 cursor-default'
              }`}
            >
              Clear
            </button>
          </div>

          <div className="h-[52px] rounded-xl bg-[#0D0D11] border border-[#272732] focus-within:border-teal-500/60 px-3.5 flex items-center justify-between gap-2 transition">
            <input
              id="dinner-calories-input"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete="off"
              value={draft.intakeInput}
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, '').slice(0, 5);
                onChangeDraft((prev) => ({ ...prev, intakeInput: digits }));
              }}
              placeholder={String(liveBudget.targetDinnerKcal)}
              className="w-full min-w-0 bg-transparent text-2xl font-semibold tabular-nums text-zinc-50 placeholder:text-zinc-600 outline-none"
            />
            <span className="text-xs font-medium text-zinc-500 shrink-0">kcal</span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {QUICK_ADD_AMOUNTS.map((amount) => (
              <button
                key={amount}
                type="button"
                onClick={() => handleQuickAdd(amount)}
                className="min-h-[44px] rounded-xl bg-[#18181F] border border-[#282834] text-zinc-200 text-xs font-semibold tabular-nums hover:bg-[#20202A] active:scale-[0.97] transition"
              >
                +{amount}
              </button>
            ))}
          </div>
        </div>

        {/* 3. Activity Chips */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-zinc-400">Activity Chips</span>
            <span
              className={`text-xs font-medium tabular-nums ${
                liveBudget.activityKcal > 0 ? 'text-teal-300' : 'text-zinc-500'
              }`}
            >
              {liveBudget.activityKcal > 0
                ? `+${liveBudget.activityKcal.toLocaleString()} kcal`
                : 'Rest · +0 kcal'}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {/* Lifted Toggle */}
            <button
              type="button"
              aria-pressed={draft.activities.lifted}
              onClick={() =>
                onChangeDraft((prev) => ({
                  ...prev,
                  activities: { ...prev.activities, lifted: !prev.activities.lifted },
                }))
              }
              className={`min-h-[60px] px-2 py-2 rounded-xl border flex flex-col items-center justify-center gap-1 transition active:scale-[0.97] ${
                draft.activities.lifted
                  ? 'bg-teal-500/14 border-teal-500/50 text-teal-200'
                  : 'bg-[#16161C] border-[#252530] text-zinc-400 hover:bg-[#1C1C24] hover:text-zinc-200'
              }`}
            >
              <div className="flex items-center gap-1">
                <Dumbbell className="w-3.5 h-3.5 shrink-0" />
                <span className="text-xs font-semibold">Lifted</span>
              </div>
              <span className="text-[11px] font-medium tabular-nums leading-none">
                {draft.activities.lifted ? `+${config.activities.liftedKcal}` : 'Off'}
              </span>
            </button>

            {/* Climbed Cycle */}
            <button
              type="button"
              onClick={handleCycleClimb}
              className={`min-h-[60px] px-2 py-2 rounded-xl border flex flex-col items-center justify-center gap-1 transition active:scale-[0.97] ${
                draft.activities.climbed !== 'off'
                  ? 'bg-teal-500/14 border-teal-500/50 text-teal-200'
                  : 'bg-[#16161C] border-[#252530] text-zinc-400 hover:bg-[#1C1C24] hover:text-zinc-200'
              }`}
            >
              <div className="flex items-center gap-1">
                <Mountain className="w-3.5 h-3.5 shrink-0" />
                <span className="text-xs font-semibold">Climbed</span>
              </div>
              <span className="text-[10.5px] font-medium tabular-nums leading-none whitespace-nowrap">
                {climbSubLabel}
              </span>
              <div className="flex items-center gap-1 mt-0.5" aria-hidden="true">
                {[1, 2].map((pip) => (
                  <span
                    key={pip}
                    className={`w-1.5 h-1 rounded-full ${
                      climbStage >= pip ? 'bg-teal-400' : 'bg-zinc-700'
                    }`}
                  />
                ))}
              </div>
            </button>

            {/* Padel Cycle */}
            <button
              type="button"
              onClick={handleCyclePadel}
              className={`min-h-[60px] px-2 py-2 rounded-xl border flex flex-col items-center justify-center gap-1 transition active:scale-[0.97] ${
                draft.activities.padel !== 'off'
                  ? 'bg-teal-500/14 border-teal-500/50 text-teal-200'
                  : 'bg-[#16161C] border-[#252530] text-zinc-400 hover:bg-[#1C1C24] hover:text-zinc-200'
              }`}
            >
              <div className="flex items-center gap-1">
                <Zap className="w-3.5 h-3.5 shrink-0" />
                <span className="text-xs font-semibold">Padel</span>
              </div>
              <span className="text-[10.5px] font-medium tabular-nums leading-none whitespace-nowrap">
                {padelSubLabel}
              </span>
              <div className="flex items-center gap-1 mt-0.5" aria-hidden="true">
                {[1, 2, 3].map((pip) => (
                  <span
                    key={pip}
                    className={`w-1.5 h-1 rounded-full ${
                      padelStage >= pip ? 'bg-teal-400' : 'bg-zinc-700'
                    }`}
                  />
                ))}
              </div>
            </button>
          </div>
        </div>

        {/* 4. Non-Court Step Tier */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-zinc-400 inline-flex items-center gap-1.5">
              <Footprints className="w-3.5 h-3.5 text-zinc-500" />
              <span>Non-Court Steps</span>
            </span>
            <span
              className={`text-xs font-medium tabular-nums ${
                liveBudget.stepAdjKcal > 0
                  ? 'text-teal-300'
                  : liveBudget.stepAdjKcal < 0
                    ? 'text-amber-300'
                    : 'text-zinc-500'
              }`}
            >
              {formatSignedKcal(liveBudget.stepAdjKcal)} kcal
            </span>
          </div>

          <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label="Non-Court Step Tier">
            {STEP_TIERS.map((tier) => {
              const isSelected = draft.stepTier === tier.id;
              const adj = config.stepTiers[tier.id];
              return (
                <button
                  key={tier.id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => onChangeDraft((prev) => ({ ...prev, stepTier: tier.id }))}
                  className={`min-h-[54px] px-1 py-1.5 rounded-xl border flex flex-col items-center justify-center gap-0.5 transition active:scale-[0.97] ${
                    isSelected
                      ? 'bg-sky-500/14 border-sky-500/50 text-sky-200'
                      : 'bg-[#16161C] border-[#252530] text-zinc-400 hover:bg-[#1C1C24] hover:text-zinc-200'
                  }`}
                >
                  <span className="text-[11px] font-semibold leading-tight">{tier.label}</span>
                  <span className="text-[10px] leading-tight text-zinc-500 tabular-nums">
                    {tier.approx}
                  </span>
                  <span
                    className={`text-[10px] font-medium leading-tight tabular-nums ${
                      isSelected
                        ? 'text-sky-300'
                        : adj > 0
                          ? 'text-zinc-300'
                          : 'text-zinc-500'
                    }`}
                  >
                    {formatSignedKcal(adj)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 5. Protein Target & TEF Toggle */}
        <button
          type="button"
          role="switch"
          aria-checked={draft.hitProtein}
          onClick={() => onChangeDraft((prev) => ({ ...prev, hitProtein: !prev.hitProtein }))}
          className={`w-full min-h-[52px] px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-2.5 text-left transition active:scale-[0.99] ${
            draft.hitProtein
              ? 'bg-emerald-500/12 border-emerald-500/45 text-emerald-100'
              : 'bg-[#16161C] border-[#252530] text-zinc-300 hover:bg-[#1C1C24]'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 transition ${
                draft.hitProtein
                  ? 'bg-emerald-500 text-zinc-950'
                  : 'bg-[#0D0D11] border border-[#2C2C38] text-transparent'
              }`}
            >
              <Check className="w-3.5 h-3.5 stroke-[2.5]" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold leading-tight">
                Hit {config.proteinTargetGrams}g+ Protein?
              </div>
              <div className="text-[11px] tabular-nums text-zinc-400 leading-tight mt-0.5">
                TEF{' '}
                <span className={!draft.hitProtein ? 'text-zinc-200 font-medium' : ''}>
                  10%
                </span>
                {' → '}
                <span className={draft.hitProtein ? 'text-emerald-300 font-semibold' : ''}>
                  12%
                </span>
              </div>
            </div>
          </div>

          <span
            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold tabular-nums shrink-0 ${
              draft.hitProtein
                ? 'bg-emerald-500/20 text-emerald-300'
                : 'bg-zinc-800/80 text-zinc-400'
            }`}
          >
            {draft.hitProtein ? '12% TEF' : '10% TEF'}
          </span>
        </button>

        {/* 6. Close Day Primary CTA */}
        <button
          type="submit"
          disabled={!canSubmit}
          className={`w-full min-h-[50px] px-4 rounded-xl text-sm font-semibold tabular-nums transition ${ctaClass}`}
        >
          {ctaLabel}
        </button>
      </form>
    </section>
  );
}
