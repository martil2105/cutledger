import { useEffect, useMemo, useRef, useState, type JSX } from 'react';
import { Clock, Flame, RotateCcw, Sparkles, X } from 'lucide-react';
import type {
  CutPhase,
  CutSummary,
  DayEntry,
  EveningLog,
  MorningLog,
  UserConfig,
} from '../types';
import { calculateLiveDayBudget, DEFAULT_ACTIVITIES } from '../engine/defaults';
import { formatMediumDate, formatShortDate } from '../utils/dates';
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
  yesterdayEntry: DayEntry | undefined;
  isDemoData: boolean;
  isLateNight: boolean;
  onSaveMorning: (morning: Omit<MorningLog, 'loggedAt'>) => void;
  onSaveEvening: (
    evening: Omit<EveningLog, 'closedAt' | 'baseBurnSnapshot' | 'phase'> & { phase?: CutPhase }
  ) => void;
  onSaveEveningForDate: (
    date: string,
    evening: Omit<EveningLog, 'closedAt' | 'baseBurnSnapshot' | 'phase'> & { phase?: CutPhase }
  ) => void;
  onEditDate: (date: string) => void;
  onOpenWhatIf: () => void;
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
  yesterdayEntry,
  isDemoData,
  isLateNight,
  onSaveMorning,
  onSaveEvening,
  onSaveEveningForDate,
  onEditDate,
  onOpenWhatIf,
  onApplyRecalibration,
  onLoadDemo,
  onResetFresh,
  onOpenAnalytics,
}: TodayTabProps): JSX.Element {
  const showLateNightSwitch = isLateNight && yesterdayEntry?.status === 'open';
  const [loggingTarget, setLoggingTarget] = useState<'yesterday' | 'today'>(() =>
    showLateNightSwitch ? 'yesterday' : 'today'
  );
  const prevLateNightRef = useRef<boolean>(showLateNightSwitch);

  useEffect(() => {
    const prev = prevLateNightRef.current;
    prevLateNightRef.current = showLateNightSwitch;
    if (showLateNightSwitch && !prev) {
      setLoggingTarget('yesterday');
    } else if (!showLateNightSwitch) {
      setLoggingTarget('today');
    }
  }, [showLateNightSwitch]);

  const [dismissedRescueDate, setDismissedRescueDate] = useState<string | null>(null);
  useEffect(() => {
    setDismissedRescueDate(null);
  }, [summary.todayDate, isDemoData]);

  const isTargetingYesterday =
    showLateNightSwitch && loggingTarget === 'yesterday' && Boolean(yesterdayEntry);

  const activeEveningEntry = isTargetingYesterday ? yesterdayEntry : todayEntry;
  const activeEveningDate =
    isTargetingYesterday && yesterdayEntry ? yesterdayEntry.date : summary.todayDate;

  const [eveningDraft, setEveningDraft] = useState<EveningDraft>(() =>
    buildEveningDraft(activeEveningEntry)
  );
  const [isEditingEvening, setIsEditingEvening] = useState(false);

  const eveningFingerprint = activeEveningEntry?.evening
    ? JSON.stringify(activeEveningEntry.evening)
    : 'no-evening';

  const prevSyncRef = useRef<{
    activeDate: string;
    isDemoData: boolean;
    eveningFingerprint: string;
    hadEntry: boolean;
  }>({
    activeDate: activeEveningDate,
    isDemoData,
    eveningFingerprint,
    hadEntry: Boolean(activeEveningEntry),
  });

  // Resync draft cleanly when switching Demo <-> Fresh Day 1, date/target changes, or saved evening
  // changes, while preserving an in-progress PM draft if the user simply saves AM check-in first.
  useEffect(() => {
    const prev = prevSyncRef.current;
    const hasEntry = Boolean(activeEveningEntry);
    const shouldResync =
      prev.activeDate !== activeEveningDate ||
      prev.isDemoData !== isDemoData ||
      prev.eveningFingerprint !== eveningFingerprint ||
      (prev.hadEntry && !hasEntry);

    prevSyncRef.current = {
      activeDate: activeEveningDate,
      isDemoData,
      eveningFingerprint,
      hadEntry: hasEntry,
    };

    if (shouldResync) {
      setEveningDraft(buildEveningDraft(activeEveningEntry));
      setIsEditingEvening(false);
    }
  }, [activeEveningDate, isDemoData, eveningFingerprint, activeEveningEntry]);

  const targetMetrics = useMemo(
    () => summary.days.find((day) => day.date === activeEveningDate),
    [summary.days, activeEveningDate]
  );

  const parsedIntakeKcal = parseIntakeKcal(eveningDraft.intakeInput);
  const isClosedDay =
    activeEveningEntry?.status === 'closed' && Boolean(activeEveningEntry.evening);

  const effectivePhase: CutPhase =
    isClosedDay && activeEveningEntry?.evening
      ? activeEveningEntry.evening.phase
      : targetMetrics?.phase ?? summary.currentPhase;

  const effectivePlannedDeficit = targetMetrics
    ? targetMetrics.plannedDeficitKcal
    : summary.plannedDeficitTodayKcal;

  const baseBurnForBudget =
    activeEveningEntry?.evening?.baseBurnSnapshot ?? config.baseBurnKcal;

  const liveBudget = useMemo(
    () =>
      calculateLiveDayBudget({
        baseBurnKcal: baseBurnForBudget,
        plannedDeficitKcal: effectivePlannedDeficit,
        activities: eveningDraft.activities,
        stepTier: eveningDraft.stepTier,
        hitProtein: eveningDraft.hitProtein,
        intakeKcal: parsedIntakeKcal,
        config,
      }),
    [
      baseBurnForBudget,
      effectivePlannedDeficit,
      eveningDraft.activities,
      eveningDraft.stepTier,
      eveningDraft.hitProtein,
      parsedIntakeKcal,
      config,
    ]
  );

  const defaultWeightKg =
    todayEntry?.morning?.weightKg ?? summary.latestWeightKg ?? config.startWeightKg;

  const isClosedView = isClosedDay && !isEditingEvening;

  const hasIntake = parsedIntakeKcal !== null;
  const estBurnDisplay = hasIntake
    ? liveBudget.estBurnAtIntakeKcal
    : liveBudget.estBurnAtTargetKcal;

  const projectedDeficit = liveBudget.projectedDeficitKcal;

  let deficitBadgeClass = 'bg-teal-500/12 border-teal-500/30 text-teal-300';
  let deficitDotClass = 'bg-teal-400';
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
      (effectivePhase === 'refeed' && projectedDeficit <= 200)
    ) {
      deficitBadgeClass = 'bg-amber-500/12 border-amber-500/30 text-amber-300';
      deficitDotClass = 'bg-amber-400';
      deficitPrefix = effectivePhase === 'refeed' ? 'Refeed' : 'Maintenance';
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
    if (isTargetingYesterday && yesterdayEntry) {
      onSaveEveningForDate(yesterdayEntry.date, evening);
    } else {
      onSaveEvening(evening);
    }
    setIsEditingEvening(false);
  };

  const rescue = summary.yesterdayRescue;
  const showRescueBanner =
    rescue !== null && dismissedRescueDate !== rescue.yesterdayDate;

  const yesterdayDateLabel = yesterdayEntry
    ? formatShortDate(yesterdayEntry.date)
    : undefined;

  return (
    <div className="w-full pb-4 space-y-3">
      {/* 1. Frosted-Glass Sticky Top Header Bar */}
      <header className="sticky top-0 z-20 -mx-4 px-4 py-2.5 backdrop-blur-md bg-[#09090B]/80 border-b border-[#23232B]/60 flex items-center justify-between gap-2 min-h-[44px]">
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
              className="min-h-[44px] px-2.5 min-[360px]:px-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-300 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-amber-500/18 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/70 transition-transform whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span>Demo · Reset</span>
            </button>
          ) : summary.days.length === 0 ? (
            <button
              type="button"
              onClick={onLoadDemo}
              className="min-h-[44px] px-2.5 min-[360px]:px-3 rounded-xl bg-teal-500/12 border border-teal-500/30 text-teal-300 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-teal-500/20 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/70 transition-transform whitespace-nowrap"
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

      {/* 1b. "Unclosed Yesterday" Rescue Banner */}
      {showRescueBanner && rescue && (
        <div
          role="region"
          aria-label="Yesterday check-in reminder"
          className={`rounded-2xl border pl-3 pr-1.5 py-1 flex items-center justify-between gap-1.5 ${
            rescue.reason === 'open'
              ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
              : 'bg-sky-500/10 border-sky-500/30 text-sky-200'
          }`}
        >
          <button
            type="button"
            onClick={() => onEditDate(rescue.yesterdayDate)}
            className="flex-1 min-w-0 min-h-[44px] py-1.5 flex items-center gap-2 text-left active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/70 rounded-xl transition-transform"
          >
            <Clock
              className={`w-4 h-4 shrink-0 ${
                rescue.reason === 'open' ? 'text-amber-400' : 'text-sky-400'
              }`}
            />
            <span className="text-xs leading-snug min-w-0">
              <span className="text-zinc-200">
                {rescue.reason === 'open'
                  ? "Yesterday's OMAD isn't closed"
                  : "Yesterday wasn't logged"}
              </span>
              {' — '}
              <span
                className={`font-semibold underline underline-offset-2 whitespace-nowrap ${
                  rescue.reason === 'open' ? 'text-amber-300' : 'text-sky-300'
                }`}
              >
                Log Yesterday
              </span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => setDismissedRescueDate(rescue.yesterdayDate)}
            aria-label="Dismiss yesterday reminder"
            className="w-11 h-11 min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-zinc-400 hover:text-zinc-100 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/70 transition-transform shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 2. Hero Countdown Card */}
      <HeroCountdownCard
        config={config}
        summary={summary}
        onOpenWhatIf={onOpenWhatIf}
        onApplyRecalibration={onApplyRecalibration}
        onOpenAnalytics={onOpenAnalytics}
      />

      {/* 3. Live OMAD Budget Strip (Reacts in real time to Evening draft) */}
      <section
        aria-label="Live OMAD Budget"
        className="card-elevated rounded-2xl p-3 space-y-2"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                isClosedView
                  ? 'bg-emerald-400'
                  : isTargetingYesterday
                    ? 'bg-amber-400 animate-pulse'
                    : 'bg-teal-400 animate-pulse'
              }`}
            />
            <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-400 truncate">
              {isTargetingYesterday
                ? 'Live OMAD Budget · Yesterday'
                : isClosedView
                  ? "Today's OMAD Budget"
                  : 'Live OMAD Budget'}
            </span>
          </div>

          <span className="text-[11px] font-medium text-zinc-500 tabular-nums whitespace-nowrap shrink-0">
            TEF {Math.round(liveBudget.tefRate * 100)}%
            {liveBudget.activityKcal > 0
              ? ` · +${liveBudget.activityKcal.toLocaleString()} act`
              : ''}
            {liveBudget.stepAdjKcal !== 0
              ? ` · ${liveBudget.stepAdjKcal > 0 ? '+' : ''}${liveBudget.stepAdjKcal} step`
              : ''}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-[#0D0D11] border border-[#22222C] px-2.5 min-[360px]:px-3 py-2 min-w-0">
            <div className="text-[10px] font-medium uppercase tracking-[0.06em] text-zinc-500 truncate">
              {isTargetingYesterday ? 'Est. Burn (Yest.)' : 'Est. Burn Today'}
            </div>
            <div className="text-base min-[360px]:text-lg font-semibold text-zinc-100 tabular-nums leading-tight mt-0.5 truncate">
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

          <div className="rounded-xl bg-[#0D0D11] border border-teal-500/25 px-2.5 min-[360px]:px-3 py-2 min-w-0">
            <div className="text-[10px] font-medium uppercase tracking-[0.06em] text-teal-400/90 truncate">
              Target Dinner
            </div>
            <div className="text-base min-[360px]:text-lg font-semibold text-teal-300 tabular-nums leading-tight mt-0.5 truncate">
              {liveBudget.targetDinnerKcal.toLocaleString()}{' '}
              <span className="text-xs font-medium text-teal-400/70">kcal</span>
            </div>
            <div className="text-[10px] text-zinc-500 tabular-nums mt-0.5 truncate">
              {effectivePlannedDeficit > 0
                ? `For -${effectivePlannedDeficit.toLocaleString()} deficit`
                : 'Refeed · maintenance'}
            </div>
          </div>
        </div>

        {/* Live Projected Deficit Badge once dinner calories are entered (including 0 kcal water fast) */}
        {hasIntake && projectedDeficit !== null && (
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
        targetEntry={activeEveningEntry}
        targetMetrics={targetMetrics}
        currentPhase={effectivePhase}
        draft={eveningDraft}
        liveBudget={liveBudget}
        isEditing={isEditingEvening}
        showLateNightSwitch={showLateNightSwitch}
        loggingTarget={loggingTarget}
        yesterdayDateLabel={yesterdayDateLabel}
        onChangeLoggingTarget={(nextTarget) => {
          setLoggingTarget(nextTarget);
          setIsEditingEvening(false);
        }}
        onChangeDraft={setEveningDraft}
        onStartEdit={() => {
          setEveningDraft(buildEveningDraft(activeEveningEntry));
          setIsEditingEvening(true);
        }}
        onCancelEdit={() => {
          setEveningDraft(buildEveningDraft(activeEveningEntry));
          setIsEditingEvening(false);
        }}
        onSaveEvening={handleSaveEveningWrapped}
      />
    </div>
  );
}
