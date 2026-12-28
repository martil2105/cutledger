import type {
  BodyFatMilestone,
  ComputedDayMetrics,
  CutIntelligence,
  CutPhase,
  CutSummary,
  DayEntry,
  DayStatus,
  HungerLagInsight,
  PlannedBurndownPoint,
  RecalibrationAdvice,
  UserConfig,
  WeeklyPaceInsight,
  WhatIfSimulation,
  YesterdayRescueStatus,
} from '../types';
import { addDays, daysBetween, getTodayIso } from '../utils/dates';
import {
  KCAL_PER_KG_FAT,
  calculateSuggestedStartingDebt,
  computeActivityKcal,
  computeMinBaseBurnKcal,
  computeStepAdjKcal,
  getPhaseForCutDay,
  getPlannedDeficitForPhase,
} from './defaults';

const EWMA_ALPHA = 0.15;
const LIVE_TDEE_UNLOCK_DAY = 15;
const LIVE_TDEE_MIN_SPAN_DAYS = 7;
const LIVE_TDEE_MIN_CLOSED_DAYS = 10;
const RECALIBRATION_THRESHOLD_KCAL = 150;
const RECALIBRATION_MAX_STEP_KCAL = 100;
const DIET_FATIGUE_MIN_OBSERVATIONS = 3;
const MAX_PROJECTED_FINISH_DAYS = 365;
const CUT_INTELLIGENCE_MIN_CLOSED_DAYS = 7;
const HIGH_OUTPUT_DEFICIT_THRESHOLD_KCAL = 1300;
const HUNGER_LAG_THRESHOLD = 0.4;

function mean(values: number[]): number {
  return values.reduce((acc, v) => acc + v, 0) / values.length;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function formatBfLabel(pct: number): string {
  const formatted = Number.isInteger(pct) ? String(pct) : String(Number(pct.toFixed(1)));
  return `${formatted}% BF`;
}

/**
 * Exponential glycogen/water drop curve capped at Day 10.
 * d <= 0 => 0
 * 1 <= d < 10 => cap * (1 - exp(-d / 3.5)) / (1 - exp(-10 / 3.5))
 * d >= 10 => cap
 */
export function computeWaterDropKg(cutDay: number, waterDropCapKg: number): number {
  if (cutDay <= 0 || waterDropCapKg <= 0) {
    return 0;
  }
  if (cutDay >= 10) {
    return waterDropCapKg;
  }
  const denom = 1 - Math.exp(-10 / 3.5);
  return (waterDropCapKg * (1 - Math.exp(-cutDay / 3.5))) / denom;
}

function computeMilestones(
  config: UserConfig,
  startFatMassKg: number,
  estLeanMassKg: number,
): BodyFatMilestone[] {
  const rawTargets: number[] = [];
  const defaults = [15, 13];
  for (const pct of defaults) {
    if (pct < config.startBodyFatPct && pct > config.targetBodyFatPct) {
      rawTargets.push(pct);
    }
  }
  if (!rawTargets.some((pct) => Math.abs(pct - config.targetBodyFatPct) < 0.05)) {
    rawTargets.push(config.targetBodyFatPct);
  }

  rawTargets.sort((a, b) => b - a);

  return rawTargets.map((pct) => {
    const bfFrac = clamp(pct / 100, 0.01, 0.8);
    const milestoneFatMassKg = (estLeanMassKg * bfFrac) / (1 - bfFrac);
    const fatLostNeededKg = Math.max(0, startFatMassKg - milestoneFatMassKg);
    const cumDeficitNeededKcal = fatLostNeededKg * KCAL_PER_KG_FAT;
    const remainingDebtKcal = Math.max(
      0,
      Math.round(config.startingCalorieDebtKcal - cumDeficitNeededKcal),
    );
    return {
      label: formatBfLabel(pct),
      bodyFatPct: pct,
      remainingDebtKcal,
    };
  });
}

function computePlannedCurve(config: UserConfig, currentCutDay: number): PlannedBurndownPoint[] {
  const points: PlannedBurndownPoint[] = [];
  let remaining = Math.max(0, config.startingCalorieDebtKcal);

  if (remaining === 0) {
    points.push({
      cutDay: 1,
      date: config.startDate,
      phase: getPhaseForCutDay(1, config, false),
      plannedRemainingDebtKcal: 0,
    });
    return points;
  }

  const maxDays = 365;
  const nonPositiveModerateHorizon = Math.min(
    maxDays,
    Math.max(
      60,
      Math.floor(Math.max(0, config.phases.sprintDays)) +
        Math.floor(Math.max(0, config.phases.refeedDays)) +
        14,
      currentCutDay + 14,
    ),
  );

  for (let cutDay = 1; cutDay <= maxDays; cutDay++) {
    const phase = getPhaseForCutDay(cutDay, config, false);
    const plannedDeficit = getPlannedDeficitForPhase(phase, config);
    remaining = Math.max(0, remaining - plannedDeficit);
    points.push({
      cutDay,
      date: addDays(config.startDate, cutDay - 1),
      phase,
      plannedRemainingDebtKcal: Math.round(remaining),
    });

    if (remaining <= 0) {
      break;
    }

    if (
      phase === 'moderate' &&
      config.phases.moderateDeficitKcal <= 0 &&
      cutDay >= nonPositiveModerateHorizon
    ) {
      break;
    }
  }

  return points;
}

function computeWeeklyPaceInsight(
  rolling7dDeficitKcal: number | null,
  referenceWeightKg: number,
  phase: CutPhase,
): WeeklyPaceInsight | null {
  if (rolling7dDeficitKcal === null || referenceWeightKg <= 0) {
    return null;
  }

  const weeklyFatLossKg = (rolling7dDeficitKcal * 7) / KCAL_PER_KG_FAT;
  const weeklyPacePctBw = (weeklyFatLossKg / referenceWeightKg) * 100;

  if (phase === 'refeed') {
    return {
      weeklyFatLossKg,
      weeklyPacePctBw,
      referenceWeightKg,
      phase,
      status: 'neutral',
      badgeLabel: 'Maintenance / Glycogen Reset',
      detailLine: 'Deliberate refeed phase — lean-mass loss guardrails paused',
    };
  }

  if (phase === 'sprint') {
    if (weeklyPacePctBw > 1.7) {
      return {
        weeklyFatLossKg,
        weeklyPacePctBw,
        referenceWeightKg,
        phase,
        status: 'warning',
        badgeLabel: 'Aggressive — watch recovery',
        detailLine: 'Above 1.7%/wk sprint ceiling — monitor biofeedback & protein',
      };
    }
    if (weeklyPacePctBw >= 1.1) {
      return {
        weeklyFatLossKg,
        weeklyPacePctBw,
        referenceWeightKg,
        phase,
        status: 'optimal',
        badgeLabel: 'Optimal sprint',
        detailLine: 'On target inside the 1.1–1.7%/wk short-term sprint band',
      };
    }
    return {
      weeklyFatLossKg,
      weeklyPacePctBw,
      referenceWeightKg,
      phase,
      status: 'below',
      badgeLabel: 'Below sprint pace',
      detailLine: 'Under 1.1%/wk sprint target — room to tighten if recovery allows',
    };
  }

  // Moderate phase
  if (weeklyPacePctBw > 1.1) {
    return {
      weeklyFatLossKg,
      weeklyPacePctBw,
      referenceWeightKg,
      phase,
      status: 'warning',
      badgeLabel: 'Faster than moderate guardrail',
      detailLine: 'Above 1.1%/wk moderate ceiling — ease deficit to protect lean mass',
    };
  }
  if (weeklyPacePctBw > 1.0) {
    return {
      weeklyFatLossKg,
      weeklyPacePctBw,
      referenceWeightKg,
      phase,
      status: 'optimal',
      badgeLabel: 'Upper guardrail',
      detailLine: 'Near 1.0%/wk muscle-safe ceiling — keep daily protein locked in',
    };
  }
  if (weeklyPacePctBw >= 0.5) {
    return {
      weeklyFatLossKg,
      weeklyPacePctBw,
      referenceWeightKg,
      phase,
      status: 'optimal',
      badgeLabel: 'Muscle-safe zone',
      detailLine: 'Dialed into the 0.5–1.0%/wk sustainable fat-loss zone',
    };
  }
  return {
    weeklyFatLossKg,
    weeklyPacePctBw,
    referenceWeightKg,
    phase,
    status: 'below',
    badgeLabel: 'Conservative pace',
    detailLine:
      weeklyPacePctBw < 0
        ? 'Net surplus over the last 7 closed days — fat loss paused'
        : 'Below 0.5%/wk target — normal right after a refeed block',
  };
}

function computeHungerLagInsight(daysUpToToday: ComputedDayMetrics[]): HungerLagInsight {
  const highOutputNextHungers: number[] = [];
  const standardNextHungers: number[] = [];
  const padelNextHungers: number[] = [];
  const nonPadelNextHungers: number[] = [];

  for (let i = 0; i < daysUpToToday.length - 1; i++) {
    const prev = daysUpToToday[i];
    const next = daysUpToToday[i + 1];

    // Strict consecutive calendar-day pairs only (immune to multi-day gaps)
    if (daysBetween(prev.date, next.date) !== 1) continue;
    if (prev.status !== 'closed' || next.preMealHunger === null) continue;

    const isPadel = prev.activities !== null && prev.activities.padel !== 'off';
    const isHighDeficit =
      prev.deficitKcal !== null && prev.deficitKcal >= HIGH_OUTPUT_DEFICIT_THRESHOLD_KCAL;
    const isHighOutput = isPadel || isHighDeficit;

    if (isHighOutput) {
      highOutputNextHungers.push(next.preMealHunger);
    } else {
      standardNextHungers.push(next.preMealHunger);
    }

    if (isPadel) {
      padelNextHungers.push(next.preMealHunger);
    } else {
      nonPadelNextHungers.push(next.preMealHunger);
    }
  }

  const highOutputSampleCount = highOutputNextHungers.length;
  const standardSampleCount = standardNextHungers.length;
  const hasEnoughData = highOutputSampleCount >= 2 && standardSampleCount >= 2;

  const avgNextDayHungerHighOutput =
    highOutputSampleCount > 0 ? mean(highOutputNextHungers) : null;
  const avgNextDayHungerStandard =
    standardSampleCount > 0 ? mean(standardNextHungers) : null;

  if (!hasEnoughData || avgNextDayHungerHighOutput === null || avgNextDayHungerStandard === null) {
    return {
      hasEnoughData: false,
      highOutputSampleCount,
      standardSampleCount,
      avgNextDayHungerHighOutput,
      avgNextDayHungerStandard,
      hungerDelta: null,
      drivenByPadel: false,
      lagDetected: false,
      headline: 'Building hunger baseline',
      observation: 'Log at least 2 high-output and 2 standard day pairs to detect 24h hunger lag',
    };
  }

  const hungerDelta = avgNextDayHungerHighOutput - avgNextDayHungerStandard;
  const lagDetected = hungerDelta >= HUNGER_LAG_THRESHOLD;

  const padelVsStandardDelta =
    padelNextHungers.length >= 2 ? mean(padelNextHungers) - avgNextDayHungerStandard : null;
  const padelVsNonPadelDelta =
    padelNextHungers.length >= 2 && nonPadelNextHungers.length >= 2
      ? mean(padelNextHungers) - mean(nonPadelNextHungers)
      : null;

  const drivenByPadel =
    lagDetected &&
    padelVsStandardDelta !== null &&
    padelVsStandardDelta >= HUNGER_LAG_THRESHOLD &&
    (padelVsNonPadelDelta === null || padelVsNonPadelDelta >= 0.3);

  if (lagDetected) {
    const deltaStr = `+${hungerDelta.toFixed(1)}`;
    return {
      hasEnoughData: true,
      highOutputSampleCount,
      standardSampleCount,
      avgNextDayHungerHighOutput,
      avgNextDayHungerStandard,
      hungerDelta,
      drivenByPadel,
      lagDetected: true,
      headline: drivenByPadel ? 'Post-Padel hunger lag' : 'High-output hunger lag',
      observation: drivenByPadel
        ? `Hunger averages ${deltaStr} higher the day after Padel — consider +200 kcal dinner buffer`
        : `Hunger averages ${deltaStr} higher the day after high-output days — consider +200 kcal dinner buffer`,
    };
  }

  return {
    hasEnoughData: true,
    highOutputSampleCount,
    standardSampleCount,
    avgNextDayHungerHighOutput,
    avgNextDayHungerStandard,
    hungerDelta,
    drivenByPadel: false,
    lagDetected: false,
    headline: 'Next-day hunger steady',
    observation: 'No strong next-day hunger lag detected',
  };
}

/**
 * Pure, zero-mutation What-If Simulator.
 * Positive deltaKcal = extra intake/surplus (increases remaining debt).
 * Negative deltaKcal = extra activity burn/deficit (reduces remaining debt).
 */
export function simulateWhatIf(summary: CutSummary, deltaKcal: number): WhatIfSimulation {
  const safeDelta = Number.isFinite(deltaKcal) ? deltaKcal : 0;
  const baselineRemainingDebtKcal = summary.remainingDebtKcal;
  const simulatedRemainingDebtKcal = Math.max(0, baselineRemainingDebtKcal + safeDelta);

  const hasPositiveRolling =
    summary.rolling7dDeficitKcal !== null && summary.rolling7dDeficitKcal > 0;
  const paceSource: 'rolling7d' | 'plannedPhase' = hasPositiveRolling
    ? 'rolling7d'
    : 'plannedPhase';
  const paceUsedKcalPerDay = hasPositiveRolling
    ? summary.rolling7dDeficitKcal!
    : summary.plannedDeficitTodayKcal > 0
      ? summary.plannedDeficitTodayKcal
      : 600;

  const rawBaselineDays =
    baselineRemainingDebtKcal <= 0
      ? 0
      : Math.ceil(baselineRemainingDebtKcal / paceUsedKcalPerDay);
  const rawSimulatedDays =
    simulatedRemainingDebtKcal <= 0
      ? 0
      : Math.ceil(simulatedRemainingDebtKcal / paceUsedKcalPerDay);

  const baselineDaysRemaining =
    rawBaselineDays <= MAX_PROJECTED_FINISH_DAYS ? rawBaselineDays : null;
  const simulatedDaysRemaining =
    rawSimulatedDays <= MAX_PROJECTED_FINISH_DAYS ? rawSimulatedDays : null;

  const rawExactDelta =
    paceUsedKcalPerDay > 0
      ? Math.round(
          ((simulatedRemainingDebtKcal - baselineRemainingDebtKcal) / paceUsedKcalPerDay) * 10,
        ) / 10
      : null;
  const deltaDaysExact = rawExactDelta === 0 ? 0 : rawExactDelta;

  const baselineFinishDate =
    baselineDaysRemaining !== null ? addDays(summary.todayDate, baselineDaysRemaining) : null;
  const simulatedFinishDate =
    simulatedDaysRemaining !== null ? addDays(summary.todayDate, simulatedDaysRemaining) : null;

  const neutralize3DayExtraPerDayKcal = Math.round(safeDelta / 3) || 0;
  const neutralize3DayDailyDeficitKcal = Math.max(
    0,
    Math.round(paceUsedKcalPerDay + safeDelta / 3),
  );

  return {
    deltaKcal: safeDelta,
    baselineRemainingDebtKcal,
    simulatedRemainingDebtKcal,
    paceUsedKcalPerDay,
    paceSource,
    baselineDaysRemaining,
    simulatedDaysRemaining,
    deltaDaysExact,
    baselineFinishDate,
    simulatedFinishDate,
    neutralize3DayDailyDeficitKcal,
    neutralize3DayExtraPerDayKcal,
  };
}

export function computeCutSummary(
  config: UserConfig,
  entries: Record<string, DayEntry>,
  todayDate: string = getTodayIso(),
): CutSummary {
  const startFatMassKg = config.startWeightKg * (config.startBodyFatPct / 100);
  const estLeanMassKg = Math.max(
    0,
    config.startWeightKg - startFatMassKg - config.waterDropCapKg,
  );
  const { impliedTargetWeightKg } = calculateSuggestedStartingDebt(
    config.startWeightKg,
    config.startBodyFatPct,
    config.targetBodyFatPct,
    config.waterDropCapKg,
  );

  const currentCutDay = Math.max(1, daysBetween(config.startDate, todayDate) + 1);
  const currentPhase = getPhaseForCutDay(currentCutDay, config, true);
  const plannedDeficitTodayKcal = getPlannedDeficitForPhase(currentPhase, config);

  const milestones = computeMilestones(config, startFatMassKg, estLeanMassKg);
  const plannedCurve = computePlannedCurve(config, currentCutDay);

  const entryDates = Object.keys(entries).sort();
  const days: ComputedDayMetrics[] = [];
  const avgBaseBurnSnapshotByDate = new Map<string, number>();

  let cumDeficitKcal = 0;
  let lastEwma: number | null = null;
  let prevConsecutiveHighHungerDays = 0;

  if (entryDates.length > 0) {
    const earliestEntryDate = entryDates[0];
    const latestEntryDate = entryDates[entryDates.length - 1];

    // Start from config.startDate unless entries precede it or startDate is unreasonably stale (>365d before first entry)
    let firstDate = earliestEntryDate < config.startDate ? earliestEntryDate : config.startDate;
    if (daysBetween(firstDate, earliestEntryDate) > 365) {
      firstDate = earliestEntryDate;
    }

    const lastDate = latestEntryDate > todayDate ? latestEntryDate : todayDate;
    const totalSpan = Math.max(0, Math.min(3650, daysBetween(firstDate, lastDate)));

    for (let i = 0; i <= totalSpan; i++) {
      const date = addDays(firstDate, i);
      const cutDay = daysBetween(config.startDate, date) + 1;
      const entry = entries[date];

      const isClosed =
        entry !== undefined && entry.status === 'closed' && entry.evening !== undefined;
      const status: DayStatus = isClosed ? 'closed' : entry !== undefined ? 'open' : 'unlogged';

      const phase = isClosed
        ? entry.evening!.phase
        : getPhaseForCutDay(cutDay, config, date >= todayDate);
      const plannedDeficitKcal = getPlannedDeficitForPhase(phase, config);

      const morningWeightKg = entry?.morning?.weightKg ?? null;
      const biofeedback = entry?.morning?.biofeedback ?? null;

      // Closed-day energy & evening fields (open days never subtract from debt or leak 0s)
      const evening = isClosed ? entry.evening! : null;
      const preMealHunger = evening ? evening.preMealHunger : null;
      const lateCravings = evening ? evening.lateCravings : false;
      const intakeKcal = evening ? evening.intakeKcal : null;
      const hitProtein = evening ? evening.hitProtein : null;
      const activities = evening ? evening.activities : null;
      const stepTier = evening ? evening.stepTier : null;

      let baseBurnUsed: number | null = null;
      let tefRate: number | null = null;
      let tefKcal: number | null = null;
      let activityKcal: number | null = null;
      let stepAdjKcal: number | null = null;
      let estBurnKcal: number | null = null;
      let deficitKcal: number | null = null;

      if (evening) {
        baseBurnUsed = evening.baseBurnSnapshot;
        tefRate = evening.hitProtein ? 0.12 : 0.10;
        tefKcal = evening.intakeKcal * tefRate;
        activityKcal = computeActivityKcal(evening.activities, config.activities);
        stepAdjKcal = computeStepAdjKcal(evening.stepTier, config.stepTiers);
        estBurnKcal = baseBurnUsed + tefKcal + activityKcal + stepAdjKcal;
        deficitKcal = estBurnKcal - evening.intakeKcal;
        cumDeficitKcal += deficitKcal;
      }

      const remainingDebtKcal = Math.max(0, config.startingCalorieDebtKcal - cumDeficitKcal);
      const pureFatLostKg = cumDeficitKcal / KCAL_PER_KG_FAT;
      const estFatMassKg = Math.max(0, startFatMassKg - pureFatLostKg);
      const estBodyFatPct =
        estLeanMassKg + estFatMassKg > 0
          ? (estFatMassKg / (estLeanMassKg + estFatMassKg)) * 100
          : 0;

      // EWMA across EVERY day with morningWeightKg != null (both open and closed, continuous across gaps)
      let ewmaWeightKg: number | null = null;
      if (morningWeightKg !== null) {
        lastEwma =
          lastEwma === null
            ? morningWeightKg
            : EWMA_ALPHA * morningWeightKg + (1 - EWMA_ALPHA) * lastEwma;
        ewmaWeightKg = lastEwma;
      }

      const waterDropKg = computeWaterDropKg(cutDay, config.waterDropCapKg);
      const predictedWeightKg = config.startWeightKg - waterDropKg - pureFatLostKg;
      const weightVsPredictedKg =
        ewmaWeightKg !== null ? ewmaWeightKg - predictedWeightKg : null;

      const currentDayMetric: ComputedDayMetrics = {
        date,
        cutDay,
        status,
        phase,
        plannedDeficitKcal,

        morningWeightKg,
        biofeedback,
        preMealHunger,
        lateCravings,
        intakeKcal,
        hitProtein,
        activities,
        stepTier,

        baseBurnUsed,
        tefRate,
        tefKcal,
        activityKcal,
        stepAdjKcal,
        estBurnKcal,
        deficitKcal,

        cumDeficitKcal,
        remainingDebtKcal,
        pureFatLostKg,
        estFatMassKg,
        estBodyFatPct,

        ewmaWeightKg,
        waterDropKg,
        predictedWeightKg,
        weightVsPredictedKg,

        rolling7dHunger: null,
        rolling7dBiofeedback: null,
        consecutiveHighHungerDays: 0,
        refeedAdvisory: false,

        liveTdeeUnlocked: cutDay >= LIVE_TDEE_UNLOCK_DAY,
        liveTdeeKcal: null,
        rolling14dAvgEstBurnKcal: null,
        rolling14dAvgIntakeKcal: null,
        liveTdeeDeltaKcal: null,
      };

      days.push(currentDayMetric);

      // G. Rolling 7-day Diet Fatigue Radar over [t-6, t]
      const fatigueWindowStart = addDays(date, -6);
      const hungerValues: number[] = [];
      const bioValues: number[] = [];
      for (let j = days.length - 1; j >= 0; j--) {
        const d = days[j];
        if (d.date < fatigueWindowStart) break;
        if (d.preMealHunger !== null) hungerValues.push(d.preMealHunger);
        if (d.biofeedback !== null) bioValues.push(d.biofeedback);
      }

      const rolling7dHunger = hungerValues.length > 0 ? mean(hungerValues) : null;
      const rolling7dBiofeedback = bioValues.length > 0 ? mean(bioValues) : null;

      let consecutiveHighHungerDays: number;
      if (preMealHunger !== null) {
        consecutiveHighHungerDays =
          rolling7dHunger !== null && rolling7dHunger >= 4.0
            ? prevConsecutiveHighHungerDays + 1
            : 0;
      } else if (status === 'open') {
        consecutiveHighHungerDays =
          rolling7dHunger !== null && rolling7dHunger >= 4.0
            ? prevConsecutiveHighHungerDays
            : 0;
      } else {
        consecutiveHighHungerDays = 0;
      }
      prevConsecutiveHighHungerDays = consecutiveHighHungerDays;

      const hasMinHungerObs = hungerValues.length >= DIET_FATIGUE_MIN_OBSERVATIONS;
      const hasMinBioObs = bioValues.length >= DIET_FATIGUE_MIN_OBSERVATIONS;
      const refeedAdvisory =
        (hasMinHungerObs &&
          hasMinBioObs &&
          rolling7dHunger !== null &&
          rolling7dBiofeedback !== null &&
          rolling7dHunger >= 3.6 &&
          rolling7dBiofeedback <= 2.6) ||
        (hasMinHungerObs && consecutiveHighHungerDays >= 3);

      currentDayMetric.rolling7dHunger = rolling7dHunger;
      currentDayMetric.rolling7dBiofeedback = rolling7dBiofeedback;
      currentDayMetric.consecutiveHighHungerDays = consecutiveHighHungerDays;
      currentDayMetric.refeedAdvisory = refeedAdvisory;

      // E. Rolling 14-day Back-Calculated Live TDEE (unlocked Day 15+, true calendar deltaDays)
      if (currentDayMetric.liveTdeeUnlocked) {
        const tdeeWindowStart = addDays(date, -14);
        let t0: ComputedDayMetrics | null = null;
        let tEnd: ComputedDayMetrics | null = null;

        for (let j = 0; j < days.length; j++) {
          const d = days[j];
          if (d.date < tdeeWindowStart) continue;
          if (d.ewmaWeightKg !== null) {
            if (t0 === null) t0 = d;
            tEnd = d;
          }
        }

        if (t0 !== null && tEnd !== null) {
          const deltaDays = daysBetween(t0.date, tEnd.date);
          if (deltaDays >= LIVE_TDEE_MIN_SPAN_DAYS) {
            const closedInWindow = days.filter(
              (d) =>
                d.date >= t0!.date &&
                d.date <= date &&
                d.status === 'closed' &&
                d.intakeKcal !== null &&
                d.estBurnKcal !== null &&
                d.baseBurnUsed !== null,
            );

            if (closedInWindow.length >= LIVE_TDEE_MIN_CLOSED_DAYS) {
              const avgIntake = mean(closedInWindow.map((d) => d.intakeKcal!));
              const avgEstBurn = mean(closedInWindow.map((d) => d.estBurnKcal!));
              const avgBaseBurnSnapshot = mean(closedInWindow.map((d) => d.baseBurnUsed!));
              const liveTdee =
                avgIntake + ((t0.ewmaWeightKg! - tEnd.ewmaWeightKg!) * KCAL_PER_KG_FAT) / deltaDays;

              currentDayMetric.rolling14dAvgIntakeKcal = avgIntake;
              currentDayMetric.rolling14dAvgEstBurnKcal = avgEstBurn;
              currentDayMetric.liveTdeeKcal = liveTdee;
              currentDayMetric.liveTdeeDeltaKcal = liveTdee - avgEstBurn;
              avgBaseBurnSnapshotByDate.set(date, avgBaseBurnSnapshot);
            }
          }
        }
      }
    }
  }

  // Summary aggregations strictly bounded to dates <= todayDate for temporal consistency
  const daysUpToToday = days.filter((d) => d.date <= todayDate);
  const closedDays = daysUpToToday.filter((d) => d.status === 'closed' && d.deficitKcal !== null);
  const closedDaysCount = closedDays.length;

  const latestDay =
    daysUpToToday.length > 0 ? daysUpToToday[daysUpToToday.length - 1] : null;
  const summaryCumDeficitKcal = latestDay?.cumDeficitKcal ?? 0;

  const summaryRemainingDebtKcal = Math.max(
    0,
    config.startingCalorieDebtKcal - summaryCumDeficitKcal,
  );
  const debtProgressPct =
    config.startingCalorieDebtKcal > 0
      ? clamp(
          ((config.startingCalorieDebtKcal - summaryRemainingDebtKcal) /
            config.startingCalorieDebtKcal) *
            100,
          0,
          100,
        )
      : 100;
  const fatRemainingKg = summaryRemainingDebtKcal / KCAL_PER_KG_FAT;
  const pureFatLostKg = summaryCumDeficitKcal / KCAL_PER_KG_FAT;
  const estFatMassKg = Math.max(0, startFatMassKg - pureFatLostKg);
  const estBodyFatPct =
    estLeanMassKg + estFatMassKg > 0
      ? (estFatMassKg / (estLeanMassKg + estFatMassKg)) * 100
      : 0;

  let latestWeightKg: number | null = null;
  let latestEwmaWeightKg: number | null = null;
  for (let i = daysUpToToday.length - 1; i >= 0; i--) {
    if (latestWeightKg === null && daysUpToToday[i].morningWeightKg !== null) {
      latestWeightKg = daysUpToToday[i].morningWeightKg;
    }
    if (latestEwmaWeightKg === null && daysUpToToday[i].ewmaWeightKg !== null) {
      latestEwmaWeightKg = daysUpToToday[i].ewmaWeightKg;
    }
    if (latestWeightKg !== null && latestEwmaWeightKg !== null) break;
  }

  const latestPredictedWeightKg = latestDay ? latestDay.predictedWeightKg : config.startWeightKg;
  const latestWeightVsPredictedKg =
    latestDay?.weightVsPredictedKg ??
    (latestEwmaWeightKg !== null ? latestEwmaWeightKg - latestPredictedWeightKg : null);

  // F. Projected Finish Date from rolling 7d mean deficit (up to last 7 closed days <= todayDate)
  const last7Closed = closedDays.slice(-7);
  const rolling7dDeficitKcal =
    last7Closed.length > 0 ? mean(last7Closed.map((d) => d.deficitKcal!)) : null;

  let daysRemainingAtPace: number | null = null;
  let projectedFinishDate: string | null = null;
  if (summaryRemainingDebtKcal <= 0 && closedDaysCount > 0) {
    daysRemainingAtPace = 0;
    projectedFinishDate = todayDate;
  } else if (rolling7dDeficitKcal !== null && rolling7dDeficitKcal > 0) {
    const estDays = Math.ceil(summaryRemainingDebtKcal / rolling7dDeficitKcal);
    if (estDays <= MAX_PROJECTED_FINISH_DAYS) {
      daysRemainingAtPace = estDays;
      projectedFinishDate = addDays(todayDate, estDays);
    }
  }

  // J. Protein streak & hit rate across closed days <= todayDate
  let proteinStreakDays = 0;
  for (let i = closedDays.length - 1; i >= 0; i--) {
    if (closedDays[i].hitProtein === true) {
      proteinStreakDays++;
    } else {
      break;
    }
  }
  const proteinHitRatePct =
    closedDaysCount > 0
      ? (closedDays.filter((d) => d.hitProtein === true).length / closedDaysCount) * 100
      : null;

  const latestRolling7dHunger = latestDay?.rolling7dHunger ?? null;
  const latestRolling7dBiofeedback = latestDay?.rolling7dBiofeedback ?? null;
  const refeedAdvisoryActive = latestDay?.refeedAdvisory ?? false;

  // E. Recalibration advice — accounts for already-applied config.baseBurnKcal adjustments
  // and enforces dynamic Katch-McArdle lean-mass BMR safety floor on downward steps.
  const minBaseBurnKcal = computeMinBaseBurnKcal(config);
  const unlocked = currentCutDay >= LIVE_TDEE_UNLOCK_DAY;
  let recalibration: RecalibrationAdvice = {
    unlocked,
    unlockDay: LIVE_TDEE_UNLOCK_DAY,
    currentCutDay,
    liveTdeeKcal: null,
    avgEstBurnKcal: null,
    rawDeltaKcal: null,
    suggestedAdjustmentKcal: null,
    shouldPrompt: false,
    minBaseBurnKcal,
    atPhysiologicalFloor: false,
  };

  if (
    unlocked &&
    latestDay !== null &&
    latestDay.liveTdeeKcal !== null &&
    latestDay.rolling14dAvgEstBurnKcal !== null
  ) {
    const avgBaseBurnSnapshot =
      avgBaseBurnSnapshotByDate.get(latestDay.date) ?? config.baseBurnKcal;
    const effectiveAvgBurn =
      latestDay.rolling14dAvgEstBurnKcal + (config.baseBurnKcal - avgBaseBurnSnapshot);
    const effectiveDelta = latestDay.liveTdeeKcal - effectiveAvgBurn;
    const meetsThreshold = Math.abs(effectiveDelta) >= RECALIBRATION_THRESHOLD_KCAL;
    const rawStep = meetsThreshold
      ? clamp(
          Math.round(effectiveDelta),
          -RECALIBRATION_MAX_STEP_KCAL,
          RECALIBRATION_MAX_STEP_KCAL,
        )
      : 0;

    let suggestedAdjustmentKcal: number | null = null;
    let shouldPrompt = false;
    let atPhysiologicalFloor = false;

    if (rawStep < 0) {
      const maxDownwardDrop = Math.max(0, config.baseBurnKcal - minBaseBurnKcal);
      const clampedStep = -Math.min(Math.abs(rawStep), maxDownwardDrop);
      atPhysiologicalFloor = maxDownwardDrop < Math.abs(rawStep);
      suggestedAdjustmentKcal = clampedStep !== 0 ? clampedStep : null;
      shouldPrompt = clampedStep !== 0;
    } else if (rawStep > 0) {
      suggestedAdjustmentKcal = rawStep;
      shouldPrompt = true;
      atPhysiologicalFloor = false;
    }

    recalibration = {
      unlocked: true,
      unlockDay: LIVE_TDEE_UNLOCK_DAY,
      currentCutDay,
      liveTdeeKcal: latestDay.liveTdeeKcal,
      avgEstBurnKcal: effectiveAvgBurn,
      rawDeltaKcal: effectiveDelta,
      suggestedAdjustmentKcal,
      shouldPrompt,
      minBaseBurnKcal,
      atPhysiologicalFloor,
    };
  }

  // Unclosed Yesterday rescue status
  const yesterdayDate = addDays(todayDate, -1);
  const yesterdayEntry = entries[yesterdayDate];
  let yesterdayRescue: YesterdayRescueStatus | null = null;
  if (yesterdayEntry?.status === 'open') {
    yesterdayRescue = { yesterdayDate, reason: 'open' };
  } else if (!yesterdayEntry && entryDates.some((d) => d < yesterdayDate)) {
    yesterdayRescue = { yesterdayDate, reason: 'missing' };
  }

  // Cut Intelligence (Weekly Pace & Muscle-Safety Gauge + 24h Hunger Lag Detector)
  const referenceWeightKg = latestEwmaWeightKg ?? latestWeightKg ?? config.startWeightKg;
  const cutIntelligence: CutIntelligence = {
    unlocked: closedDaysCount >= CUT_INTELLIGENCE_MIN_CLOSED_DAYS,
    closedDaysCount,
    minClosedDaysRequired: CUT_INTELLIGENCE_MIN_CLOSED_DAYS,
    weeklyPace: computeWeeklyPaceInsight(rolling7dDeficitKcal, referenceWeightKg, currentPhase),
    hungerLag: computeHungerLagInsight(daysUpToToday),
  };

  return {
    todayDate,
    currentCutDay,
    currentPhase,
    plannedDeficitTodayKcal,
    days,
    closedDaysCount,

    startFatMassKg,
    estLeanMassKg,
    impliedTargetWeightKg,

    cumDeficitKcal: summaryCumDeficitKcal,
    remainingDebtKcal: summaryRemainingDebtKcal,
    debtProgressPct,
    fatRemainingKg,
    pureFatLostKg,
    estFatMassKg,
    estBodyFatPct,

    latestWeightKg,
    latestEwmaWeightKg,
    latestPredictedWeightKg,
    latestWeightVsPredictedKg,

    rolling7dDeficitKcal,
    daysRemainingAtPace,
    projectedFinishDate,

    proteinStreakDays,
    proteinHitRatePct,

    latestRolling7dHunger,
    latestRolling7dBiofeedback,
    refeedAdvisoryActive,

    recalibration,
    milestones,
    plannedCurve,

    yesterdayRescue,
    cutIntelligence,
  };
}
