import { useEffect, useMemo, useRef, useState, type JSX } from 'react';
import { Flame, RotateCcw, Sparkles } from 'lucide-react';
import type {
  CutPhase,
  CutSummary,
  DayEntry,
  EveningLog,
  MorningLog,
  UserConfig,
} from '../types';
import { calculateLiveDayBudget, DEFAULT_ACTIVITIES } from '../engine/defaults';
import { formatMediumDate } from '../utils/dates';
import { HeroCountdownCard } from './HeroCountdownCard';
import { MorningCheckInCard } from './MorningCheckInCard';
import {
  EveningOmadCard,
  parseIntakeKcal,
  type EveningDraft,
} from './EveningOmadCard';

export interface TodayTabProps {
  config: UserConfig;
  summary: CutSummary;
  todayEntry: DayEntry | undefined;
  isDemoData: boolean;
  onSaveMorning: (morning: Omit<MorningLog, 'loggedAt'>) => void;
  onSaveEvening: (
    evening: Omit<EveningLog, 'closedAt' | 'baseBurnSnapshot' | 'phase'> & { phase?: CutPhase }
  ) => void;
  onApplyRecalibration: () => void;
  onLoadDemo: () => void;
  onResetFresh: () => void;
  onOpenAnalytics: () => void;
}

function buildEveningDraft(entry: DayEntry | undefined): EveningDraft {
  const evening = entry?.evening;
  if (evening) {
    return {
      preMealHunger: evening.preMealHunger,
      lateCravings: evening.lateCravings,
      intakeInput: String(evening.intakeKcal),
      activities: { ...evening.activities },
      stepTier: evening.stepTier,
      hitProtein: evening.hitProtein,
    };
  }
  return {
    preMealHunger: 3,
    lateCravings: false,
    intakeInput: '',
    activities: { ...DEFAULT_ACTIVITIES },
    stepTier: 'normal',
    hitProtein: true,
  };
}

export function TodayTab({
  config,
  summary,
  todayEntry,
  isDemoData,
  onSaveMorning,
  onSaveEvening,
  onApplyRecalibration,
  onLoadDemo,
  onResetFresh,
  onOpenAnalytics,
}: TodayTabProps): JSX.Element {
  const [eveningDraft, setEveningDraft] = useState<EveningDraft>(() =>
    buildEveningDraft(todayEntry)
  );
  const [isEditingEvening, setIsEditingEvening] = useState(false);

  const eveningFingerprint = todayEntry?.evening
    ? JSON.stringify(todayEntry.evening)
    : 'no-evening';

  const prevSyncRef = useRef<{
    todayDate: string;
    isDemoData: boolean;
    eveningFingerprint: string;
    hadEntry: boolean;
  }>({
    todayDate: summary.todayDate,
    isDemoData,
    eveningFingerprint,
    hadEntry: Boolean(todayEntry),
  });

  // Resync draft cleanly when switching Demo <-> Fresh Day 1, date changes, or saved evening changes,
  // while preserving an in-progress PM draft if the user simply saves their AM check-in first.
  useEffect(() => {
    const prev = prevSyncRef.current;
    const hasEntry = Boolean(todayEntry);
    const shouldResync =
      prev.todayDate !== summary.todayDate ||
      prev.isDemoData !== isDemoData ||
      prev.eveningFingerprint !== eveningFingerprint ||
      (prev.hadEntry && !hasEntry);

    prevSyncRef.current = {
      todayDate: summary.todayDate,
      isDemoData,
      eveningFingerprint,
      hadEntry: hasEntry,
    };

    if (shouldResync) {
      setEveningDraft(buildEveningDraft(todayEntry));
      setIsEditingEvening(false);
    }
  }, [summary.todayDate, isDemoData, eveningFingerprint, todayEntry]);

  const parsedIntakeKcal = parseIntakeKcal(eveningDraft.intakeInput);
  const baseBurnForBudget =
    todayEntry?.evening?.baseBurnSnapshot ?? config.baseBurnKcal;

  const liveBudget = useMemo(
    () =>
      calculateLiveDayBudget({
        baseBurnKcal: baseBurnForBudget,
        plannedDeficitKcal: summary.plannedDeficitTodayKcal,
        activities: eveningDraft.activities,
        stepTier: eveningDraft.stepTier,
        hitProtein: eveningDraft.hitProtein,
        intakeKcal: parsedIntakeKcal,
        config,
      }),
    [
      baseBurnForBudget,
      summary.plannedDeficitTodayKcal,
      eveningDraft.activities,
      eveningDraft.stepTier,
      eveningDraft.hitProtein,
      parsedIntakeKcal,
      config,
    ]
  );

  const todayMetrics = useMemo(
    () => summary.days.find((day) => day.date === summary.todayDate),
    [summary.days, summary.todayDate]
  );

  const defaultWeightKg =
    todayEntry?.morning?.weightKg ?? summary.latestWeightKg ?? config.startWeightKg;

  const isClosedView =
    todayEntry?.status === 'closed' && Boolean(todayEntry.evening) && !isEditingEvening;

  const hasPositiveIntake = parsedIntakeKcal !== null && parsedIntakeKcal > 0;
  const estBurnDisplay = hasPositiveIntake
    ? liveBudget.estBurnAtIntakeKcal
    : liveBudget.estBurnAtTargetKcal;

  const projectedDeficit = liveBudget.projectedDeficitKcal;

  let deficitBadgeClass = 'bg-emerald-500/12 border-emerald-500/30 text-emerald-300';
  let deficitDotClass = 'bg-emerald-400';
  let deficitPrefix = isClosedView ? 'Final Deficit' : 'Projected Deficit';
  let deficitValueText = '';

  if (projectedDeficit !== null) {
    if (projectedDeficit < 0) {
      deficitBadgeClass = 'bg-rose-500/12 border-rose-500/30 text-rose-300';
      deficitDotClass = 'bg-rose-400';
      deficitPrefix = isClosedView ? 'Final Surplus' : 'Projected Surplus';
      deficitValueText = `+${Math.abs(projectedDeficit).toLocaleString()} kcal`;
    } else if (
      projectedDeficit === 0 ||
      (summary.currentPhase === 'refeed' && projectedDeficit <= 200)
    ) {
      deficitBadgeClass = 'bg-amber-500/12 border-amber-500/30 text-amber-300';
      deficitDotClass = 'bg-amber-400';
      deficitPrefix = summary.currentPhase === 'refeed' ? 'Refeed' : 'Maintenance';
      deficitValueText =
        projectedDeficit === 0
          ? '0 kcal'
          : `-${projectedDeficit.toLocaleString()} kcal`;
    } else {
      deficitValueText = `-${projectedDeficit.toLocaleString()} kcal`;
    }
  }

  const handleSaveEveningWrapped = (
    evening: Omit<EveningLog, 'closedAt' | 'baseBurnSnapshot' | 'phase'> & { phase?: CutPhase }
  ): void => {
    onSaveEvening(evening);
    setIsEditingEvening(false);
  };

  return (
    <div className="w-full pt-1 pb-4 space-y-3.5">
      {/* 1. Top Header Bar */}
      <header className="flex items-center justify-between gap-2 min-h-[44px]">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-teal-500/14 border border-teal-500/30 flex items-center justify-center shrink-0">
            <Flame className="w-4 h-4 text-teal-400" />
          </div>
          <div className="min-w-0">
            <h1 className="text-[15px] font-semibold tracking-tight text-zinc-50 leading-none truncate">
              CutLedger
            </h1>
            <p className="text-xs text-zinc-400 leading-tight mt-0.5 truncate">
              {formatMediumDate(summary.todayDate)}
            </p>
          </div>
        </div>

        <div className="shrink-0">
          {isDemoData ? (
            <button
              type="button"
              onClick={onResetFresh}
              className="min-h-[44px] px-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-300 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-amber-500/18 active:scale-[0.97] transition whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span>Demo · Reset</span>
            </button>
          ) : summary.days.length === 0 ? (
            <button
              type="button"
              onClick={onLoadDemo}
              className="min-h-[44px] px-3 rounded-xl bg-teal-500/12 border border-teal-500/30 text-teal-300 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-teal-500/20 active:scale-[0.97] transition whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>Demo Mode</span>
            </button>
          ) : (
            <div className="px-2.5 py-1.5 rounded-xl bg-[#121216] border border-[#23232B] text-xs font-medium text-zinc-400 tabular-nums whitespace-nowrap">
              Day {Math.max(1, summary.currentCutDay)}
            </div>
          )}
        </div>
      </header>

      {/* 2. Hero Countdown Card */}
      <HeroCountdownCard
        config={config}
        summary={summary}
        onApplyRecalibration={onApplyRecalibration}
        onOpenAnalytics={onOpenAnalytics}
      />

      {/* 3. Live OMAD Budget Strip (Reacts in real time to Evening draft) */}
      <section
        aria-label="Live OMAD Budget"
        className="card-elevated rounded-2xl p-3.5 space-y-2.5"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                isClosedView ? 'bg-emerald-400' : 'bg-teal-400 animate-pulse'
              }`}
            />
            <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-400 truncate">
              {isClosedView ? "Today's OMAD Budget" : 'Live OMAD Budget'}
            </span>
          </div>

          <span className="text-[11px] font-medium text-zinc-500 tabular-nums whitespace-nowrap">
            TEF {Math.round(liveBudget.tefRate * 100)}%
            {liveBudget.activityKcal > 0
              ? ` · +${liveBudget.activityKcal.toLocaleString()} act`
              : ''}
            {liveBudget.stepAdjKcal !== 0
              ? ` · ${liveBudget.stepAdjKcal > 0 ? '+' : ''}${liveBudget.stepAdjKcal} step`
              : ''}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-xl bg-[#0D0D11] border border-[#22222C] px-3 py-2.5 min-w-0">
            <div className="text-[10px] font-medium uppercase tracking-[0.06em] text-zinc-500">
              Est. Burn Today
            </div>
            <div className="text-lg font-semibold text-zinc-100 tabular-nums leading-tight mt-0.5 truncate">
              {estBurnDisplay.toLocaleString()}{' '}
              <span className="text-xs font-medium text-zinc-500">kcal</span>
            </div>
            <div className="text-[10px] text-zinc-500 tabular-nums mt-0.5 truncate">
              Base {baseBurnForBudget.toLocaleString()}
              {liveBudget.activityKcal + liveBudget.stepAdjKcal !== 0
                ? ` ${liveBudget.activityKcal + liveBudget.stepAdjKcal > 0 ? '+' : ''}${(
                    liveBudget.activityKcal + liveBudget.stepAdjKcal
                  ).toLocaleString()} move`
                : ' · rest'}
            </div>
          </div>

          <div className="rounded-xl bg-[#0D0D11] border border-teal-500/25 px-3 py-2.5 min-w-0">
            <div className="text-[10px] font-medium uppercase tracking-[0.06em] text-teal-400/90">
              Target Dinner
            </div>
            <div className="text-lg font-semibold text-teal-300 tabular-nums leading-tight mt-0.5 truncate">
              {liveBudget.targetDinnerKcal.toLocaleString()}{' '}
              <span className="text-xs font-medium text-teal-400/70">kcal</span>
            </div>
            <div className="text-[10px] text-zinc-500 tabular-nums mt-0.5 truncate">
              {summary.plannedDeficitTodayKcal > 0
                ? `For -${summary.plannedDeficitTodayKcal.toLocaleString()} deficit`
                : 'Refeed · maintenance'}
            </div>
          </div>
        </div>

        {/* Live Projected Deficit Badge once dinner calories > 0 */}
        {hasPositiveIntake && projectedDeficit !== null && (
          <div
            className={`rounded-xl border px-3 py-2 flex items-center justify-between gap-2 ${deficitBadgeClass}`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className={`w-2 h-2 rounded-full shrink-0 ${deficitDotClass}`} />
              <span className="text-xs font-medium truncate">{deficitPrefix}</span>
            </div>
            <span className="text-sm font-semibold tabular-nums whitespace-nowrap">
              {deficitValueText}
            </span>
          </div>
        )}
      </section>

      {/* 4. Step 1: Morning Check-In Card */}
      <MorningCheckInCard
        todayEntry={todayEntry}
        defaultWeightKg={defaultWeightKg}
        onSaveMorning={onSaveMorning}
      />

      {/* 5. Step 2: Evening OMAD Close-Out Card */}
      <EveningOmadCard
        config={config}
        todayEntry={todayEntry}
        todayMetrics={todayMetrics}
        currentPhase={summary.currentPhase}
        draft={eveningDraft}
        liveBudget={liveBudget}
        isEditing={isEditingEvening}
        onChangeDraft={setEveningDraft}
        onStartEdit={() => {
          setEveningDraft(buildEveningDraft(todayEntry));
          setIsEditingEvening(true);
        }}
        onCancelEdit={() => {
          setEveningDraft(buildEveningDraft(todayEntry));
          setIsEditingEvening(false);
        }}
        onSaveEvening={handleSaveEveningWrapped}
      />
    </div>
  );
}
