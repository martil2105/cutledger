import { useEffect, useMemo, useRef, useState, type JSX } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';
import { Clock, Flame, X } from 'lucide-react';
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
import { AmbientGlow } from '../ui/AmbientGlow';
import { AnimatedNumber } from '../ui/AnimatedNumber';
import { useMotionPresets } from '../ui/motion';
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
  onOpenSetup: () => void;
  onApplyRecalibration: () => void;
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
  isLateNight,
  onSaveMorning,
  onSaveEvening,
  onSaveEveningForDate,
  onEditDate,
  onOpenWhatIf,
  onOpenSetup,
  onApplyRecalibration,
  onOpenAnalytics,
}: TodayTabProps): JSX.Element {
  const { reduced, snappy, tap } = useMotionPresets();
  const { scrollY } = useScroll();

  // GPU-only scroll-linked transforms for Atmospheric Wash, Hero collapse & Collapsed Balance Pill
  const glowY = useTransform(scrollY, [0, 130], [0, -36]);
  const glowOpacity = useTransform(scrollY, [0, 130], [1, 0.45]);
  const heroScale = useTransform(scrollY, [0, 130], [1, 0.86]);
  const heroOpacity = useTransform(scrollY, [0, 130], [1, 0.15]);
  const heroY = useTransform(scrollY, [0, 130], [0, -22]);
  const brandOpacity = useTransform(scrollY, [0, 95], [1, 0]);
  const brandY = useTransform(scrollY, [0, 95], [0, -6]);
  const pillOpacity = useTransform(scrollY, [45, 130], [0, 1]);
  const pillY = useTransform(scrollY, [45, 130], [-8, 0]);
  const headerFrostOpacity = useTransform(scrollY, [0, 100], [0, 1]);

  const morningSectionRef = useRef<HTMLDivElement | null>(null);
  const eveningSectionRef = useRef<HTMLDivElement | null>(null);
  const [morningEditCount, setMorningEditCount] = useState(0);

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
  }, [summary.todayDate]);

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
    eveningFingerprint: string;
    hadEntry: boolean;
  }>({
    activeDate: activeEveningDate,
    eveningFingerprint,
    hadEntry: Boolean(activeEveningEntry),
  });

  // Resync draft cleanly on date/target changes, saved evening updates, or reset to Day 1,
  // while preserving an in-progress PM draft if the user saves AM check-in first.
  useEffect(() => {
    const prev = prevSyncRef.current;
    const hasEntry = Boolean(activeEveningEntry);
    const shouldResync =
      prev.activeDate !== activeEveningDate ||
      prev.eveningFingerprint !== eveningFingerprint ||
      (prev.hadEntry && !hasEntry);

    prevSyncRef.current = {
      activeDate: activeEveningDate,
      eveningFingerprint,
      hadEntry: hasEntry,
    };

    if (shouldResync) {
      setEveningDraft(buildEveningDraft(activeEveningEntry));
      setIsEditingEvening(false);
    }
  }, [activeEveningDate, eveningFingerprint, activeEveningEntry]);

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

  let deficitBadgeClass = 'bg-[#3F6A58]/[0.10] border-[#3F6A58]/25 text-[#2F5445]';
  let deficitDotClass = 'bg-[#3F6A58]';
  let deficitPrefix = isClosedView ? 'Final Deficit' : 'Projected Deficit';
  let deficitSignPrefix = '-';

  if (projectedDeficit !== null) {
    if (projectedDeficit < 0) {
      deficitBadgeClass = 'bg-[#A85549]/[0.10] border-[#A85549]/25 text-[#96463B]';
      deficitDotClass = 'bg-[#A85549]';
      deficitPrefix = isClosedView ? 'Final Surplus' : 'Projected Surplus';
      deficitSignPrefix = '+';
    } else if (
      projectedDeficit === 0 ||
      (effectivePhase === 'refeed' && projectedDeficit <= 200)
    ) {
      deficitBadgeClass = 'bg-[#B07D48]/[0.12] border-[#B07D48]/25 text-[#8F6334]';
      deficitDotClass = 'bg-[#B07D48]';
      deficitPrefix = effectivePhase === 'refeed' ? 'Refeed' : 'Maintenance';
      deficitSignPrefix = projectedDeficit === 0 ? '' : '-';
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

  const handleQuickWeighIn = (): void => {
    setMorningEditCount((c) => c + 1);
    window.setTimeout(() => {
      morningSectionRef.current?.scrollIntoView({
        behavior: reduced ? 'auto' : 'smooth',
        block: 'center',
      });
      const input = document.getElementById('morning-weight-input') as HTMLInputElement | null;
      input?.focus({ preventScroll: true });
    }, 90);
  };

  const handleQuickLogOmad = (): void => {
    if (isClosedDay && !isEditingEvening) {
      setEveningDraft(buildEveningDraft(activeEveningEntry));
      setIsEditingEvening(true);
    }
    window.setTimeout(() => {
      eveningSectionRef.current?.scrollIntoView({
        behavior: reduced ? 'auto' : 'smooth',
        block: 'start',
      });
      const input = document.getElementById('dinner-calories-input') as HTMLInputElement | null;
      input?.focus({ preventScroll: true });
    }, 90);
  };

  const rescue = summary.yesterdayRescue;
  const showRescueBanner =
    rescue !== null && dismissedRescueDate !== rescue.yesterdayDate;

  const yesterdayDateLabel = yesterdayEntry
    ? formatShortDate(yesterdayEntry.date)
    : undefined;

  const remainingDebtRounded = Math.max(0, Math.round(summary.remainingDebtKcal));
  const cumDeficitRounded = Math.round(summary.cumDeficitKcal);
  const isNetSurplus = summary.cumDeficitKcal < 0 && cumDeficitRounded < 0;

  const phaseDotClass =
    summary.currentPhase === 'sprint'
      ? 'bg-[#4A6B82]'
      : summary.currentPhase === 'refeed'
        ? 'bg-[#B07D48]'
        : 'bg-[#3F6A58]';

  return (
    <div className="relative w-full">
      {/* Phase-reactive daylight Nordic mineral wash behind Hero */}
      <AmbientGlow
        phase={summary.currentPhase}
        y={reduced ? undefined : glowY}
        opacity={reduced ? undefined : glowOpacity}
      />

      <div className="relative z-10 w-full pb-4 space-y-4">
        {/* 1. Sticky Frosted Alabaster Top Header with Scroll-Linked Collapsed Balance Pill */}
        <header className="sticky top-0 z-30 -mx-4 px-4 py-2.5 flex items-center justify-between gap-2 min-h-[54px]">
          <motion.div
            aria-hidden="true"
            style={reduced ? undefined : { opacity: headerFrostOpacity }}
            className="pointer-events-none absolute inset-0 backdrop-blur-xl bg-[#F6F5F1]/82 border-b border-[#1C1917]/[0.07]"
          />

          {/* Morphing Left Region: Brand Title -> Collapsed Balance Pill */}
          <div className="relative z-10 flex-1 min-w-0 h-10 flex items-center">
            <motion.div
              style={reduced ? undefined : { opacity: brandOpacity, y: brandY }}
              className="flex items-center gap-2.5 min-w-0"
            >
              <div className="w-8 h-8 rounded-full revolut-pill-well flex items-center justify-center shrink-0">
                <Flame className="w-4 h-4 text-[#2F5445]" />
              </div>
              <div className="min-w-0">
                <h1 className="text-[15px] font-semibold tracking-tight text-[#1C1917] leading-none truncate">
                  CutLedger
                </h1>
                <p className="text-xs text-[#78716C] leading-tight mt-0.5 truncate">
                  {formatMediumDate(summary.todayDate)}
                </p>
              </div>
            </motion.div>

            {!reduced && (
              <motion.div
                style={{ opacity: pillOpacity, y: pillY }}
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 flex items-center max-w-full"
              >
                <div className="rounded-full revolut-pill-well px-3 py-1.5 flex items-center gap-1.5 text-[11px] min-[360px]:text-xs font-semibold text-[#1C1917] tabular-nums max-w-full">
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      isNetSurplus ? 'bg-[#A85549]' : phaseDotClass
                    }`}
                  />
                  <span className="truncate">
                    {isNetSurplus
                      ? `+${Math.abs(cumDeficitRounded).toLocaleString()} surplus · ${summary.estBodyFatPct.toFixed(1)}%`
                      : `${remainingDebtRounded.toLocaleString()} kcal left · ${summary.estBodyFatPct.toFixed(1)}% BF`}
                  </span>
                </div>
              </motion.div>
            )}
          </div>

          {/* Right Calm Day Pill */}
          <div className="relative z-10 shrink-0">
            <div className="px-3 py-1.5 rounded-full revolut-pill-well text-xs font-medium text-[#57534E] tabular-nums whitespace-nowrap">
              Day {Math.max(1, summary.currentCutDay)}
            </div>
          </div>
        </header>

        {/* 1b. "Unclosed Yesterday" Ceramic Rescue Banner */}
        {showRescueBanner && rescue && (
          <div
            role="region"
            aria-label="Yesterday check-in reminder"
            className={`rounded-[22px] backdrop-blur-xl border pl-3.5 pr-1.5 py-1.5 flex items-center justify-between gap-2 ${
              rescue.reason === 'open'
                ? 'bg-[#B07D48]/[0.12] border-[#B07D48]/25 text-[#8F6334]'
                : 'bg-[#4A6B82]/[0.10] border-[#4A6B82]/25 text-[#3B596E]'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <Clock
                className={`w-4 h-4 shrink-0 ${
                  rescue.reason === 'open' ? 'text-[#8F6334]' : 'text-[#3B596E]'
                }`}
              />
              <span className="text-xs leading-snug text-[#1C1917] min-w-0 truncate">
                {rescue.reason === 'open'
                  ? "Yesterday's OMAD isn't closed"
                  : "Yesterday wasn't logged"}
              </span>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <motion.button
                type="button"
                whileTap={tap}
                transition={snappy}
                onClick={() => onEditDate(rescue.yesterdayDate)}
                className={`min-h-[44px] px-3 rounded-full text-xs font-semibold whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/50 transition-colors ${
                  rescue.reason === 'open'
                    ? 'bg-white/85 border border-[#B07D48]/35 text-[#8F6334] hover:bg-white'
                    : 'bg-white/85 border border-[#4A6B82]/35 text-[#3B596E] hover:bg-white'
                }`}
              >
                Log Yesterday
              </motion.button>

              <motion.button
                type="button"
                whileTap={tap}
                transition={snappy}
                onClick={() => setDismissedRescueDate(rescue.yesterdayDate)}
                aria-label="Dismiss yesterday reminder"
                className="w-11 h-11 min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center text-[#57534E] hover:text-[#1C1917] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6A58]/50 shrink-0"
              >
                <X className="w-4 h-4" />
              </motion.button>
            </div>
          </div>
        )}

        {/* 2. Spatial Hero Balance + 4 Circular Ceramic Quick Actions */}
        <HeroCountdownCard
          config={config}
          summary={summary}
          heroScale={heroScale}
          heroOpacity={heroOpacity}
          heroY={heroY}
          onQuickWeighIn={handleQuickWeighIn}
          onQuickLogOmad={handleQuickLogOmad}
          onOpenWhatIf={onOpenWhatIf}
          onOpenSetup={onOpenSetup}
          onApplyRecalibration={onApplyRecalibration}
          onOpenAnalytics={onOpenAnalytics}
        />

        {/* 3. Live OMAD Budget Ceramic Card */}
        <section
          aria-label="Live OMAD Budget"
          className="revolut-card p-4 min-[360px]:p-5 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  isClosedView
                    ? 'bg-[#3F6A58]'
                    : isTargetingYesterday
                      ? 'bg-[#B07D48] animate-pulse'
                      : 'bg-[#3F6A58] animate-pulse'
                }`}
              />
              <span className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#57534E] truncate">
                {isTargetingYesterday
                  ? 'Live OMAD Budget · Yesterday'
                  : isClosedView
                    ? "Today's OMAD Budget"
                    : 'Live OMAD Budget'}
              </span>
            </div>

            <span className="text-[11px] font-medium text-[#78716C] tabular-nums whitespace-nowrap shrink-0">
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
            <div className="revolut-tile px-3 min-[360px]:px-3.5 py-3 min-w-0">
              <div className="text-[10px] font-medium uppercase tracking-[0.06em] text-[#78716C] truncate">
                {isTargetingYesterday ? 'Est. Burn (Yest.)' : 'Est. Burn Today'}
              </div>
              <div className="text-lg font-bold text-[#1C1917] tabular-nums leading-tight mt-1 truncate">
                <AnimatedNumber value={estBurnDisplay} />{' '}
                <span className="text-xs font-medium text-[#78716C]">kcal</span>
              </div>
              <div className="text-[10px] text-[#78716C] tabular-nums mt-1 truncate">
                Base {baseBurnForBudget.toLocaleString()}
                {liveBudget.activityKcal + liveBudget.stepAdjKcal !== 0
                  ? ` ${liveBudget.activityKcal + liveBudget.stepAdjKcal > 0 ? '+' : ''}${(
                      liveBudget.activityKcal + liveBudget.stepAdjKcal
                    ).toLocaleString()} move`
                  : ' · rest'}
              </div>
            </div>

            <div className="revolut-tile border-[#3F6A58]/20 px-3 min-[360px]:px-3.5 py-3 min-w-0">
              <div className="text-[10px] font-medium uppercase tracking-[0.06em] text-[#2F5445] truncate">
                Target Dinner
              </div>
              <div className="text-lg font-bold text-[#2F5445] tabular-nums leading-tight mt-1 truncate">
                <AnimatedNumber value={liveBudget.targetDinnerKcal} />{' '}
                <span className="text-xs font-medium text-[#3F6A58]">kcal</span>
              </div>
              <div className="text-[10px] text-[#78716C] tabular-nums mt-1 truncate">
                {effectivePlannedDeficit > 0
                  ? `For -${effectivePlannedDeficit.toLocaleString()} deficit`
                  : 'Refeed · maintenance'}
              </div>
            </div>
          </div>

          {/* Live Projected Deficit Badge once dinner calories are entered (including 0 kcal water fast) */}
          {hasIntake && projectedDeficit !== null && (
            <div
              className={`rounded-2xl border px-3.5 py-2.5 flex items-center justify-between gap-2 ${deficitBadgeClass}`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className={`w-2 h-2 rounded-full shrink-0 ${deficitDotClass}`} />
                <span className="text-xs font-medium truncate">{deficitPrefix}</span>
              </div>
              <span className="text-sm font-semibold tabular-nums whitespace-nowrap">
                {deficitSignPrefix}
                <AnimatedNumber value={Math.abs(projectedDeficit)} /> kcal
              </span>
            </div>
          )}
        </section>

        {/* 4. Step 1: Morning Check-In Card */}
        <div ref={morningSectionRef} className="scroll-mt-20">
          <MorningCheckInCard
            todayEntry={todayEntry}
            defaultWeightKg={defaultWeightKg}
            editRequestCount={morningEditCount}
            onSaveMorning={onSaveMorning}
          />
        </div>

        {/* 5. Step 2: Evening OMAD Close-Out Card */}
        <div ref={eveningSectionRef} className="scroll-mt-20">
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
      </div>
    </div>
  );
}
