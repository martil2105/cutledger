import type { FormEvent, JSX } from 'react';
import { motion } from 'framer-motion';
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
import { useMotionPresets } from '../ui/motion';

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
  targetEntry: DayEntry | undefined;
  targetMetrics: ComputedDayMetrics | undefined;
  currentPhase: CutPhase;
  draft: EveningDraft;
  liveBudget: LiveDayBudget;
  isEditing: boolean;
  showLateNightSwitch: boolean;
  loggingTarget: 'yesterday' | 'today';
  yesterdayDateLabel?: string;
  onChangeLoggingTarget: (target: 'yesterday' | 'today') => void;
  onChangeDraft: (updater: (prev: EveningDraft) => EveningDraft) => void;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onSaveEvening: (
    evening: Omit<EveningLog, 'closedAt' | 'baseBurnSnapshot' | 'phase'> & { phase?: CutPhase }
  ) => void;
}

const MAX_INTAKE_KCAL = 15000;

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
    activeClass: 'bg-[#3F6A58]/[0.14] border-[#2F5445]/40 text-[#2F5445] shadow-sm',
    badgeClass: 'bg-[#3F6A58]/[0.10] border-[#3F6A58]/25 text-[#2F5445]',
  },
  {
    score: 2,
    label: 'Mild',
    activeClass: 'bg-[#3F6A58]/[0.10] border-[#3F6A58]/35 text-[#2F5445] shadow-sm',
    badgeClass: 'bg-[#3F6A58]/[0.10] border-[#3F6A58]/25 text-[#2F5445]',
  },
  {
    score: 3,
    label: 'Moderate',
    activeClass: 'bg-[#4A6B82]/[0.12] border-[#4A6B82]/35 text-[#3B596E] shadow-sm',
    badgeClass: 'bg-[#4A6B82]/[0.10] border-[#4A6B82]/25 text-[#3B596E]',
  },
  {
    score: 4,
    label: 'Strong',
    activeClass: 'bg-[#B07D48]/[0.13] border-[#B07D48]/35 text-[#8F6334] shadow-sm',
    badgeClass: 'bg-[#B07D48]/[0.12] border-[#B07D48]/25 text-[#8F6334]',
  },
  {
    score: 5,
    label: 'Ravenous',
    activeClass: 'bg-[#A85549]/[0.12] border-[#A85549]/35 text-[#96463B] shadow-sm',
    badgeClass: 'bg-[#A85549]/[0.10] border-[#A85549]/25 text-[#96463B]',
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
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > MAX_INTAKE_KCAL) return null;
  return parsed;
}

export function EveningOmadCard({
  config,
  targetEntry,
  targetMetrics,
  currentPhase,
  draft,
  liveBudget,
  isEditing,
  showLateNightSwitch,
  loggingTarget,
  yesterdayDateLabel,
  onChangeLoggingTarget,
  onChangeDraft,
  onStartEdit,
  onCancelEdit,
  onSaveEvening,
}: EveningOmadCardProps): JSX.Element {
  const { snappy, tap } = useMotionPresets();
  const isTargetingYesterday = showLateNightSwitch && loggingTarget === 'yesterday';
  const isClosed = targetEntry?.status === 'closed' && Boolean(targetEntry.evening);

  const lateNightToggleBar = showLateNightSwitch ? (
    <div className="rounded-2xl bg-[#B07D48]/[0.10] border border-[#B07D48]/25 p-1.5 flex items-center justify-between gap-2">
      <span className="text-[11px] font-medium text-[#8F6334] pl-2 whitespace-nowrap shrink-0">
        Logging for:
      </span>
      <div
        className="grid grid-cols-2 gap-1 flex-1 max-w-[196px] min-w-0"
        role="radiogroup"
        aria-label="Late-night OMAD logging date"
      >
        <motion.button
          type="button"
          role="radio"
          aria-checked={loggingTarget === 'yesterday'}
          whileTap={tap}
          transition={snappy}
          onClick={() => onChangeLoggingTarget('yesterday')}
          className={`min-h-[44px] px-2 rounded-xl text-[11px] min-[360px]:text-xs font-semibold truncate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/50 transition-colors ${
            loggingTarget === 'yesterday'
              ? 'bg-white border border-[#B07D48]/35 text-[#8F6334] shadow-sm'
              : 'text-[#57534E] hover:text-[#1C1917] border border-transparent'
          }`}
        >
          Yesterday
        </motion.button>
        <motion.button
          type="button"
          role="radio"
          aria-checked={loggingTarget === 'today'}
          whileTap={tap}
          transition={snappy}
          onClick={() => onChangeLoggingTarget('today')}
          className={`min-h-[44px] px-2 rounded-xl text-[11px] min-[360px]:text-xs font-semibold truncate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/50 transition-colors ${
            loggingTarget === 'today'
              ? 'bg-white border border-[#3F6A58]/35 text-[#2F5445] shadow-sm'
              : 'text-[#57534E] hover:text-[#1C1917] border border-transparent'
          }`}
        >
          Today
        </motion.button>
      </div>
    </div>
  ) : null;

  // Closed-day receipt summary card
  if (isClosed && !isEditing && targetEntry?.evening) {
    const evening = targetEntry.evening;
    const estBurn = Math.round(
      targetMetrics?.estBurnKcal ?? liveBudget.estBurnAtIntakeKcal
    );
    const deficit = Math.round(
      targetMetrics?.deficitKcal ?? estBurn - evening.intakeKcal
    );
    const tefPct = Math.round(
      (targetMetrics?.tefRate ?? (evening.hitProtein ? 0.12 : 0.1)) * 100
    );
    const activityKcal =
      targetMetrics?.activityKcal ?? computeActivityKcal(evening.activities, config.activities);
    const stepAdj =
      targetMetrics?.stepAdjKcal ?? computeStepAdjKcal(evening.stepTier, config.stepTiers);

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

    const deficitTitle = isSurplus
      ? 'Final Surplus'
      : isRefeedOrMaint
        ? evening.phase === 'refeed'
          ? 'Refeed'
          : 'Maintenance'
        : 'Final Deficit';

    const deficitColorClass = isSurplus
      ? 'text-[#96463B]'
      : isRefeedOrMaint
        ? 'text-[#8F6334]'
        : 'text-[#2F5445]';

    const deficitLabel = isSurplus
      ? `+${Math.abs(deficit).toLocaleString()}`
      : deficit === 0
        ? '0'
        : `-${deficit.toLocaleString()}`;

    const deficitSubLabel = isSurplus
      ? 'Added to debt'
      : deficit === 0
        ? 'No debt change'
        : 'Deducted from debt';

    return (
      <section className="revolut-card p-4 min-[360px]:p-5 space-y-4">
        {lateNightToggleBar}

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-[#3F6A58]/[0.10] border border-[#3F6A58]/25 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4 text-[#2F5445]" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#2F5445]">
                Day Closed
              </div>
              <h2 className="text-sm font-semibold text-[#1C1917] leading-tight truncate">
                Evening OMAD Ledger
              </h2>
            </div>
          </div>

          <motion.button
            type="button"
            whileTap={tap}
            transition={snappy}
            onClick={onStartEdit}
            className="min-h-[44px] px-3.5 rounded-full revolut-pill-well text-[#1C1917] text-xs font-medium inline-flex items-center gap-1.5 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/50 shrink-0"
          >
            <Pencil className="w-3.5 h-3.5 text-[#78716C]" />
            <span>Edit Evening</span>
          </motion.button>
        </div>

        {/* Receipt 3-Column Pebble Tiles */}
        <div className="grid grid-cols-3 gap-2">
          <div className="revolut-tile px-2.5 py-2.5 min-w-0">
            <div className="text-[10px] font-medium uppercase tracking-[0.06em] text-[#78716C] truncate">
              Dinner
            </div>
            <div className="text-[14px] min-[360px]:text-[15px] font-semibold text-[#1C1917] tabular-nums mt-0.5 truncate">
              {evening.intakeKcal.toLocaleString()}
            </div>
            <div className="text-[10px] text-[#78716C] mt-0.5 truncate">kcal intake</div>
          </div>

          <div className="revolut-tile px-2.5 py-2.5 min-w-0">
            <div className="text-[10px] font-medium uppercase tracking-[0.06em] text-[#78716C] truncate">
              Est. Burn
            </div>
            <div className="text-[14px] min-[360px]:text-[15px] font-semibold text-[#1C1917] tabular-nums mt-0.5 truncate">
              {estBurn.toLocaleString()}
            </div>
            <div className="text-[10px] text-[#78716C] tabular-nums mt-0.5 truncate">
              TEF {tefPct}%
            </div>
          </div>

          <div className="revolut-tile px-2.5 py-2.5 min-w-0">
            <div className="text-[10px] font-medium uppercase tracking-[0.06em] text-[#78716C] truncate">
              {deficitTitle}
            </div>
            <div
              className={`text-[14px] min-[360px]:text-[15px] font-semibold tabular-nums mt-0.5 truncate ${deficitColorClass}`}
            >
              {deficitLabel}
            </div>
            <div className="text-[10px] text-[#78716C] mt-0.5 truncate">{deficitSubLabel}</div>
          </div>
        </div>

        {/* Logged Badges Summary */}
        <div className="flex flex-wrap gap-1.5">
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-medium tabular-nums ${
              evening.hitProtein
                ? 'bg-[#3F6A58]/[0.10] border-[#3F6A58]/25 text-[#2F5445]'
                : 'bg-[#EDEAE3]/80 border-[#1C1917]/[0.07] text-[#57534E]'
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
                className="inline-flex items-center px-2.5 py-1 rounded-full border bg-[#3F6A58]/[0.10] border-[#3F6A58]/25 text-[#2F5445] text-[11px] font-medium tabular-nums"
              >
                {badge}
              </span>
            ))
          ) : (
            <span className="inline-flex items-center px-2.5 py-1 rounded-full border bg-[#EDEAE3]/80 border-[#1C1917]/[0.07] text-[#57534E] text-[11px] font-medium tabular-nums">
              Rest Day (+{activityKcal})
            </span>
          )}

          <span className="inline-flex items-center px-2.5 py-1 rounded-full border bg-[#EDEAE3]/80 border-[#1C1917]/[0.07] text-[#57534E] text-[11px] font-medium tabular-nums">
            {stepMeta.label} {stepMeta.approx} ({formatSignedKcal(stepAdj)})
          </span>

          <span
            className={`inline-flex items-center px-2.5 py-1 rounded-full border text-[11px] font-medium tabular-nums ${hungerOption.badgeClass}`}
          >
            Hunger {evening.preMealHunger}/5 · {hungerOption.label}
          </span>

          {evening.lateCravings && (
            <span className="inline-flex items-center px-2.5 py-1 rounded-full border bg-[#B07D48]/[0.12] border-[#B07D48]/25 text-[#8F6334] text-[11px] font-medium">
              Late cravings
            </span>
          )}
        </div>
      </section>
    );
  }

  // Open / Editing Evening OMAD Close-Out Form
  const parsedIntake = parseIntakeKcal(draft.intakeInput);
  const hasRawInput = draft.intakeInput.trim() !== '';
  const isIntakeOutOfRange = hasRawInput && parsedIntake === null;

  const estBurnLive =
    parsedIntake !== null ? liveBudget.estBurnAtIntakeKcal : liveBudget.estBurnAtTargetKcal;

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
      const rawVal = Number.parseInt(prev.intakeInput.replace(/\D/g, ''), 10);
      const current = Number.isFinite(rawVal) ? rawVal : 0;
      const next = Math.min(MAX_INTAKE_KCAL, current + delta);
      return { ...prev, intakeInput: String(next) };
    });
  };

  const handleFillTarget = (): void => {
    onChangeDraft((prev) => ({
      ...prev,
      intakeInput: String(Math.min(MAX_INTAKE_KCAL, Math.max(0, liveBudget.targetDinnerKcal))),
    }));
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

  // Close Day / Close Yesterday CTA styling + live deficit preview (unified debt-impact sign)
  const projectedDeficit = liveBudget.projectedDeficitKcal;
  const canSubmit = parsedIntake !== null;

  let ctaLabel = isIntakeOutOfRange
    ? `Dinner calories must be 0–${MAX_INTAKE_KCAL.toLocaleString()} kcal`
    : isTargetingYesterday
      ? 'Enter Dinner Calories to Close Yesterday'
      : 'Enter Dinner Calories to Close Day';
  let ctaClass =
    'bg-[#E7E3DA] border border-[#1C1917]/[0.06] text-[#A8A29E] cursor-not-allowed';

  if (canSubmit && projectedDeficit !== null) {
    const verb =
      isClosed && isEditing
        ? 'Update Day'
        : isTargetingYesterday
          ? 'Close Yesterday'
          : 'Close Day';
    if (projectedDeficit < 0) {
      ctaLabel = `${verb} · +${Math.abs(projectedDeficit).toLocaleString()} kcal surplus`;
      ctaClass = 'bg-[#A85549] hover:bg-[#96463B] text-[#FAF9F6] shadow-sm';
    } else if (
      projectedDeficit === 0 ||
      (currentPhase === 'refeed' && projectedDeficit <= 200)
    ) {
      ctaLabel =
        projectedDeficit === 0
          ? `${verb} · 0 kcal maintenance`
          : `${verb} · -${projectedDeficit.toLocaleString()} kcal refeed`;
      ctaClass = 'bg-[#8F6334] hover:bg-[#7A532B] text-[#FAF9F6] shadow-sm';
    } else {
      ctaLabel = `${verb} · -${projectedDeficit.toLocaleString()} kcal deficit`;
      ctaClass = 'bg-[#2F5445] hover:bg-[#264639] text-[#FAF9F6] shadow-sm';
    }
  }

  return (
    <section className="revolut-card p-4 min-[360px]:p-5">
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Late-Night Target Switcher (00:00-03:59 when yesterday is open) */}
        {lateNightToggleBar}

        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-[#3F6A58]/[0.10] border border-[#3F6A58]/25 flex items-center justify-center shrink-0">
              <Moon className="w-4 h-4 text-[#2F5445]" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#78716C]">
                Step 2 · PM
              </div>
              <h2 className="text-[13px] min-[360px]:text-sm font-semibold text-[#1C1917] leading-tight truncate">
                Evening OMAD<span className="hidden min-[360px]:inline"> Close-Out</span>
              </h2>
            </div>
          </div>

          {isClosed && isEditing ? (
            <motion.button
              type="button"
              whileTap={tap}
              transition={snappy}
              onClick={onCancelEdit}
              className="min-h-[44px] px-3 rounded-full text-xs font-medium text-[#78716C] hover:text-[#1C1917] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/50"
            >
              Cancel
            </motion.button>
          ) : (
            <span
              className={`px-2.5 py-1 rounded-full text-[11px] font-medium tabular-nums shrink-0 border ${
                isTargetingYesterday
                  ? 'bg-[#B07D48]/[0.12] border-[#B07D48]/25 text-[#8F6334]'
                  : targetEntry?.status === 'open'
                    ? 'bg-[#4A6B82]/[0.10] border-[#4A6B82]/25 text-[#3B596E]'
                    : 'bg-[#EDEAE3]/80 border-[#1C1917]/[0.07] text-[#57534E]'
              }`}
            >
              {isTargetingYesterday
                ? yesterdayDateLabel
                  ? `${yesterdayDateLabel} · Open`
                  : 'Yesterday'
                : targetEntry?.status === 'open'
                  ? 'Open day'
                  : 'Draft'}
            </span>
          )}
        </div>

        {/* 1. Pre-Meal Hunger (1–5) + Late Cravings Toggle */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#57534E]">Pre-Meal Hunger</span>
            <motion.button
              type="button"
              aria-pressed={draft.lateCravings}
              whileTap={tap}
              transition={snappy}
              onClick={() =>
                onChangeDraft((prev) => ({ ...prev, lateCravings: !prev.lateCravings }))
              }
              className={`min-h-[44px] px-3 rounded-full border text-xs font-medium inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/50 shrink-0 transition-colors ${
                draft.lateCravings
                  ? 'bg-[#B07D48]/[0.13] border-[#B07D48]/35 text-[#8F6334]'
                  : 'bg-white/75 border-[#1C1917]/[0.09] text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  draft.lateCravings ? 'bg-[#B07D48]' : 'bg-[#1C1917]/20'
                }`}
              />
              <span className="whitespace-nowrap">Late cravings?</span>
            </motion.button>
          </div>

          <div
            className="grid grid-cols-5 gap-1 min-[360px]:gap-1.5"
            role="radiogroup"
            aria-label="Pre-Meal Hunger"
          >
            {HUNGER_OPTIONS.map((opt) => {
              const isSelected = draft.preMealHunger === opt.score;
              return (
                <motion.button
                  key={opt.score}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  whileTap={tap}
                  transition={snappy}
                  onClick={() =>
                    onChangeDraft((prev) => ({ ...prev, preMealHunger: opt.score }))
                  }
                  className={`min-h-[52px] min-w-0 px-0.5 py-1.5 rounded-2xl border flex flex-col items-center justify-center gap-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/50 transition-colors ${
                    isSelected
                      ? opt.activeClass
                      : 'bg-white/75 border-[#1C1917]/[0.08] text-[#57534E] hover:bg-white hover:text-[#1C1917]'
                  }`}
                >
                  <span className="text-[15px] font-semibold leading-none tabular-nums">
                    {opt.score}
                  </span>
                  <span className="text-[8.5px] min-[360px]:text-[9.5px] leading-tight tracking-tight truncate max-w-full">
                    {opt.label}
                  </span>
                </motion.button>
              );
            })}
          </div>
        </div>

        {/* 2. Live In-Form Budget Echo + Dinner Calories (kcal) + Target & Quick-Add Chips */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="dinner-calories-input"
              className="text-xs font-medium text-[#57534E]"
            >
              Dinner Calories (kcal)
            </label>
            <motion.button
              type="button"
              whileTap={draft.intakeInput !== '' ? tap : undefined}
              transition={snappy}
              onClick={() => onChangeDraft((prev) => ({ ...prev, intakeInput: '' }))}
              disabled={draft.intakeInput === ''}
              className={`min-h-[44px] px-2.5 -my-2 rounded-full text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/50 transition-colors ${
                draft.intakeInput !== ''
                  ? 'text-[#57534E] hover:text-[#1C1917]'
                  : 'text-[#A8A29E] cursor-default'
              }`}
            >
              Clear
            </motion.button>
          </div>

          {/* Compact live 1-row budget echo so Activity Chip taps stay visible without scrolling up */}
          <div className="revolut-tile rounded-2xl px-3 py-2 flex items-center justify-between gap-2 text-[10.5px] min-[360px]:text-[11px] tabular-nums">
            <div className="flex items-center gap-1 min-[360px]:gap-1.5 min-w-0 truncate">
              <span className="text-[#2F5445] font-semibold whitespace-nowrap">
                Target {liveBudget.targetDinnerKcal.toLocaleString()}
              </span>
              <span className="text-[#1C1917]/25 shrink-0">·</span>
              <span className="text-[#57534E] font-medium whitespace-nowrap">
                Burn {estBurnLive.toLocaleString()} kcal
              </span>
            </div>

            {parsedIntake !== null && projectedDeficit !== null ? (
              <span
                className={`font-semibold whitespace-nowrap shrink-0 ${
                  projectedDeficit < 0
                    ? 'text-[#96463B]'
                    : projectedDeficit === 0 ||
                        (currentPhase === 'refeed' && projectedDeficit <= 200)
                      ? 'text-[#8F6334]'
                      : 'text-[#2F5445]'
                }`}
              >
                {projectedDeficit < 0
                  ? `+${Math.abs(projectedDeficit).toLocaleString()}`
                  : projectedDeficit === 0
                    ? '0 kcal'
                    : `-${projectedDeficit.toLocaleString()}`}
              </span>
            ) : (
              <span className="text-[#78716C] font-medium whitespace-nowrap shrink-0">
                TEF {Math.round(liveBudget.tefRate * 100)}%
              </span>
            )}
          </div>

          <div
            className={`h-[52px] rounded-2xl bg-white/80 border px-3.5 flex items-center justify-between gap-2 transition-colors ${
              isIntakeOutOfRange
                ? 'border-[#A85549] focus-within:border-[#96463B]'
                : 'border-[#1C1917]/[0.10] focus-within:border-[#3F6A58]/55'
            }`}
          >
            <input
              id="dinner-calories-input"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete="off"
              aria-invalid={isIntakeOutOfRange}
              aria-describedby={isIntakeOutOfRange ? 'dinner-calories-error' : undefined}
              value={draft.intakeInput}
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
                onChangeDraft((prev) => ({ ...prev, intakeInput: digits }));
              }}
              placeholder={String(liveBudget.targetDinnerKcal)}
              className="w-full min-w-0 bg-transparent text-2xl font-semibold tabular-nums text-[#1C1917] placeholder:text-[#A8A29E] outline-none"
            />
            <span className="text-xs font-medium text-[#78716C] shrink-0">kcal</span>
          </div>

          {isIntakeOutOfRange && (
            <p
              id="dinner-calories-error"
              role="alert"
              className="text-[11px] font-medium text-[#96463B] tabular-nums"
            >
              Dinner calories must be between 0 and {MAX_INTAKE_KCAL.toLocaleString()} kcal.
            </p>
          )}

          {/* 1-tap Target quick-fill + +100 / +250 / +500 chips */}
          <div className="grid grid-cols-[1.65fr_1fr_1fr_1fr] gap-1 min-[360px]:gap-1.5">
            <motion.button
              type="button"
              whileTap={tap}
              transition={snappy}
              onClick={handleFillTarget}
              aria-label={`Fill target dinner calories: ${liveBudget.targetDinnerKcal} kcal`}
              className="min-h-[44px] min-w-0 px-1 min-[360px]:px-1.5 rounded-full bg-[#3F6A58]/[0.10] border border-[#3F6A58]/25 text-[#2F5445] text-[10.5px] min-[360px]:text-[11px] sm:text-xs font-semibold tabular-nums whitespace-nowrap truncate hover:bg-[#3F6A58]/[0.16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/50 transition-colors"
            >
              Target ({liveBudget.targetDinnerKcal.toLocaleString()})
            </motion.button>
            {QUICK_ADD_AMOUNTS.map((amount) => (
              <motion.button
                key={amount}
                type="button"
                whileTap={tap}
                transition={snappy}
                onClick={() => handleQuickAdd(amount)}
                className="min-h-[44px] min-w-0 rounded-full bg-white/75 border border-[#1C1917]/[0.09] text-[#1C1917] text-[11px] min-[360px]:text-xs font-semibold tabular-nums hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/50 transition-colors"
              >
                +{amount}
              </motion.button>
            ))}
          </div>
        </div>

        {/* 3. Activity Chips */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#57534E]">Activity Chips</span>
            <span
              className={`text-xs font-medium tabular-nums ${
                liveBudget.activityKcal > 0 ? 'text-[#2F5445]' : 'text-[#78716C]'
              }`}
            >
              {liveBudget.activityKcal > 0
                ? `+${liveBudget.activityKcal.toLocaleString()} kcal`
                : 'Rest · +0 kcal'}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-1.5 min-[360px]:gap-2">
            {/* Lifted Toggle */}
            <motion.button
              type="button"
              aria-pressed={draft.activities.lifted}
              whileTap={tap}
              transition={snappy}
              onClick={() =>
                onChangeDraft((prev) => ({
                  ...prev,
                  activities: { ...prev.activities, lifted: !prev.activities.lifted },
                }))
              }
              className={`min-h-[60px] min-w-0 px-1 min-[360px]:px-2 py-2 rounded-[18px] border flex flex-col items-center justify-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/50 transition-colors ${
                draft.activities.lifted
                  ? 'bg-[#3F6A58]/[0.12] border-[#3F6A58]/35 text-[#2F5445] shadow-sm'
                  : 'bg-white/75 border-[#1C1917]/[0.08] text-[#57534E] hover:bg-white hover:text-[#1C1917]'
              }`}
            >
              <div className="flex items-center gap-1">
                <Dumbbell className="w-3.5 h-3.5 shrink-0" />
                <span className="text-[11.5px] min-[360px]:text-xs font-semibold">Lifted</span>
              </div>
              <span className="text-[10px] min-[360px]:text-[11px] font-medium tabular-nums leading-none">
                {draft.activities.lifted ? `+${config.activities.liftedKcal}` : 'Off'}
              </span>
            </motion.button>

            {/* Climbed Cycle */}
            <motion.button
              type="button"
              aria-label={`Climbed: ${climbSubLabel}. Tap to cycle Off, Light, Hard`}
              whileTap={tap}
              transition={snappy}
              onClick={handleCycleClimb}
              className={`min-h-[60px] min-w-0 px-1 min-[360px]:px-2 py-2 rounded-[18px] border flex flex-col items-center justify-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/50 transition-colors ${
                draft.activities.climbed !== 'off'
                  ? 'bg-[#3F6A58]/[0.12] border-[#3F6A58]/35 text-[#2F5445] shadow-sm'
                  : 'bg-white/75 border-[#1C1917]/[0.08] text-[#57534E] hover:bg-white hover:text-[#1C1917]'
              }`}
            >
              <div className="flex items-center gap-1">
                <Mountain className="w-3.5 h-3.5 shrink-0" />
                <span className="text-[11.5px] min-[360px]:text-xs font-semibold">Climbed</span>
              </div>
              <span className="text-[9.5px] min-[360px]:text-[10.5px] font-medium tabular-nums leading-none whitespace-nowrap truncate max-w-full">
                {climbSubLabel}
              </span>
              <div className="flex items-center gap-1 mt-0.5" aria-hidden="true">
                {[1, 2].map((pip) => (
                  <span
                    key={pip}
                    className={`w-1.5 h-1 rounded-full ${
                      climbStage >= pip ? 'bg-[#3F6A58]' : 'bg-[#1C1917]/15'
                    }`}
                  />
                ))}
              </div>
            </motion.button>

            {/* Padel Cycle */}
            <motion.button
              type="button"
              aria-label={`Padel: ${padelSubLabel}. Tap to cycle Off, 1.5h, 2h, 3h`}
              whileTap={tap}
              transition={snappy}
              onClick={handleCyclePadel}
              className={`min-h-[60px] min-w-0 px-1 min-[360px]:px-2 py-2 rounded-[18px] border flex flex-col items-center justify-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/50 transition-colors ${
                draft.activities.padel !== 'off'
                  ? 'bg-[#3F6A58]/[0.12] border-[#3F6A58]/35 text-[#2F5445] shadow-sm'
                  : 'bg-white/75 border-[#1C1917]/[0.08] text-[#57534E] hover:bg-white hover:text-[#1C1917]'
              }`}
            >
              <div className="flex items-center gap-1">
                <Zap className="w-3.5 h-3.5 shrink-0" />
                <span className="text-[11.5px] min-[360px]:text-xs font-semibold">Padel</span>
              </div>
              <span className="text-[9.5px] min-[360px]:text-[10.5px] font-medium tabular-nums leading-none whitespace-nowrap truncate max-w-full">
                {padelSubLabel}
              </span>
              <div className="flex items-center gap-1 mt-0.5" aria-hidden="true">
                {[1, 2, 3].map((pip) => (
                  <span
                    key={pip}
                    className={`w-1.5 h-1 rounded-full ${
                      padelStage >= pip ? 'bg-[#3F6A58]' : 'bg-[#1C1917]/15'
                    }`}
                  />
                ))}
              </div>
            </motion.button>
          </div>
        </div>

        {/* 4. Non-Court Step Tier (Ceramic White Sliding Pill over Recessed Pebble Tray) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#57534E] inline-flex items-center gap-1.5">
              <Footprints className="w-3.5 h-3.5 text-[#78716C]" />
              <span>Non-Court Steps</span>
            </span>
            <span
              className={`text-xs font-medium tabular-nums ${
                liveBudget.stepAdjKcal > 0
                  ? 'text-[#2F5445]'
                  : liveBudget.stepAdjKcal < 0
                    ? 'text-[#8F6334]'
                    : 'text-[#78716C]'
              }`}
            >
              {formatSignedKcal(liveBudget.stepAdjKcal)} kcal
            </span>
          </div>

          <div
            className="rounded-2xl bg-[#E8E4DC]/85 border border-[#1C1917]/[0.06] p-1 grid grid-cols-4 gap-1"
            role="radiogroup"
            aria-label="Non-Court Step Tier"
          >
            {STEP_TIERS.map((tier) => {
              const isSelected = draft.stepTier === tier.id;
              const adj = config.stepTiers[tier.id];
              return (
                <motion.button
                  key={tier.id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  whileTap={tap}
                  transition={snappy}
                  onClick={() => onChangeDraft((prev) => ({ ...prev, stepTier: tier.id }))}
                  className={`relative min-h-[54px] min-w-0 px-0.5 min-[360px]:px-1 py-1.5 rounded-[14px] flex flex-col items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/50 transition-colors ${
                    isSelected ? 'text-[#1C1917]' : 'text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  {isSelected && (
                    <motion.span
                      layoutId="todayStepTierPill"
                      transition={snappy}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-[14px] bg-white shadow-sm border border-[#1C1917]/[0.08]"
                    />
                  )}
                  <span className="relative z-10 flex flex-col items-center justify-center gap-0.5 max-w-full">
                    <span className="text-[10.5px] min-[360px]:text-[11px] font-semibold leading-tight truncate max-w-full">
                      {tier.label}
                    </span>
                    <span className="text-[9.5px] min-[360px]:text-[10px] leading-tight text-[#78716C] tabular-nums">
                      {tier.approx}
                    </span>
                    <span
                      className={`text-[9.5px] min-[360px]:text-[10px] font-medium leading-tight tabular-nums ${
                        isSelected
                          ? adj > 0
                            ? 'text-[#2F5445]'
                            : adj < 0
                              ? 'text-[#8F6334]'
                              : 'text-[#3B596E]'
                          : 'text-[#78716C]'
                      }`}
                    >
                      {formatSignedKcal(adj)}
                    </span>
                  </span>
                </motion.button>
              );
            })}
          </div>
        </div>

        {/* 5. Protein Target & TEF Toggle */}
        <motion.button
          type="button"
          role="switch"
          aria-checked={draft.hitProtein}
          whileTap={tap}
          transition={snappy}
          onClick={() => onChangeDraft((prev) => ({ ...prev, hitProtein: !prev.hitProtein }))}
          className={`w-full min-h-[54px] px-3.5 py-2.5 rounded-[20px] border flex items-center justify-between gap-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/50 transition-colors ${
            draft.hitProtein
              ? 'bg-[#3F6A58]/[0.10] border-[#3F6A58]/30 text-[#1C1917]'
              : 'bg-white/75 border-[#1C1917]/[0.08] text-[#57534E] hover:bg-white'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                draft.hitProtein
                  ? 'bg-[#2F5445] text-[#FAF9F6]'
                  : 'bg-[#EDEAE3] border border-[#1C1917]/15 text-transparent'
              }`}
            >
              <Check className="w-3.5 h-3.5 stroke-[2.5]" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold leading-tight text-[#1C1917] truncate">
                Hit {config.proteinTargetGrams}g+ Protein?
              </div>
              <div className="text-[11px] tabular-nums text-[#78716C] leading-tight mt-0.5">
                TEF{' '}
                <span className={!draft.hitProtein ? 'text-[#1C1917] font-medium' : ''}>
                  10%
                </span>
                {' → '}
                <span className={draft.hitProtein ? 'text-[#2F5445] font-semibold' : ''}>
                  12%
                </span>
              </div>
            </div>
          </div>

          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold tabular-nums shrink-0 ${
              draft.hitProtein
                ? 'bg-[#3F6A58]/[0.14] text-[#2F5445]'
                : 'bg-[#EDEAE3] text-[#57534E]'
            }`}
          >
            {draft.hitProtein ? '12% TEF' : '10% TEF'}
          </span>
        </motion.button>

        {/* 6. Close Day / Close Yesterday Primary Pill CTA */}
        <motion.button
          type="submit"
          disabled={!canSubmit}
          whileTap={canSubmit ? tap : undefined}
          transition={snappy}
          className={`w-full min-h-[52px] px-4 rounded-full text-sm font-semibold tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/50 transition-colors ${ctaClass}`}
        >
          {ctaLabel}
        </motion.button>
      </form>
    </section>
  );
}
