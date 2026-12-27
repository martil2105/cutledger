import type {
  BodyFatMilestone,
  ComputedDayMetrics,
  CutSummary,
  DayEntry,
  DayStatus,
  PlannedBurndownPoint,
  RecalibrationAdvice,
  UserConfig,
} from '../types';
import { addDays, daysBetween, getTodayIso } from '../utils/dates';
import {
  KCAL_PER_KG_FAT,
  calculateSuggestedStartingDebt,
  computeActivityKcal,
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
      config.phases.sprintDays + config.phases.refeedDays + 14,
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

      const isClosed = entry !== undefined && entry.status === 'closed' && entry.evening !== undefined;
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

      // EWMA across EVERY day with morningWeightKg != null (both open and closed)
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

      // Push partial metrics first, or compute rolling 7d & 14d including today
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
      const consecutiveHighHungerDays =
        rolling7dHunger !== null && rolling7dHunger >= 4.0
          ? prevConsecutiveHighHungerDays + 1
          : 0;
      prevConsecutiveHighHungerDays = consecutiveHighHungerDays;

      const refeedAdvisory =
        (rolling7dHunger !== null &&
          rolling7dBiofeedback !== null &&
          rolling7dHunger >= 3.6 &&
          rolling7dBiofeedback <= 2.6) ||
        consecutiveHighHungerDays >= 3;

      currentDayMetric.rolling7dHunger = rolling7dHunger;
      currentDayMetric.rolling7dBiofeedback = rolling7dBiofeedback;
      currentDayMetric.consecutiveHighHungerDays = consecutiveHighHungerDays;
      currentDayMetric.refeedAdvisory = refeedAdvisory;

      // E. Rolling 14-day Back-Calculated Live TDEE (unlocked Day 15+)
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
                d.estBurnKcal !== null,
            );

            if (closedInWindow.length >= LIVE_TDEE_MIN_CLOSED_DAYS) {
              const avgIntake = mean(closedInWindow.map((d) => d.intakeKcal!));
              const avgEstBurn = mean(closedInWindow.map((d) => d.estBurnKcal!));
              const liveTdee =
                avgIntake + ((t0.ewmaWeightKg! - tEnd.ewmaWeightKg!) * KCAL_PER_KG_FAT) / deltaDays;

              currentDayMetric.rolling14dAvgIntakeKcal = avgIntake;
              currentDayMetric.rolling14dAvgEstBurnKcal = avgEstBurn;
              currentDayMetric.liveTdeeKcal = liveTdee;
              currentDayMetric.liveTdeeDeltaKcal = liveTdee - avgEstBurn;
            }
          }
        }
      }
    }
  }

  // Summary aggregations
  const closedDays = days.filter((d) => d.status === 'closed' && d.deficitKcal !== null);
  const closedDaysCount = closedDays.length;

  const summaryRemainingDebtKcal = Math.max(0, config.startingCalorieDebtKcal - cumDeficitKcal);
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
  const pureFatLostKg = cumDeficitKcal / KCAL_PER_KG_FAT;
  const estFatMassKg = Math.max(0, startFatMassKg - pureFatLostKg);
  const estBodyFatPct =
    estLeanMassKg + estFatMassKg > 0
      ? (estFatMassKg / (estLeanMassKg + estFatMassKg)) * 100
      : 0;

  let latestWeightKg: number | null = null;
  let latestEwmaWeightKg: number | null = null;
  for (let i = days.length - 1; i >= 0; i--) {
    if (latestWeightKg === null && days[i].morningWeightKg !== null) {
      latestWeightKg = days[i].morningWeightKg;
    }
    if (latestEwmaWeightKg === null && days[i].ewmaWeightKg !== null) {
      latestEwmaWeightKg = days[i].ewmaWeightKg;
    }
    if (latestWeightKg !== null && latestEwmaWeightKg !== null) break;
  }

  // Reference day for latest summary metrics: todayDate if present, otherwise last day up to todayDate (or last day overall)
  const latestDay =
    [...days].reverse().find((d) => d.date <= todayDate) ?? days[days.length - 1] ?? null;

  const latestPredictedWeightKg = latestDay ? latestDay.predictedWeightKg : config.startWeightKg;
  const latestWeightVsPredictedKg =
    latestDay?.weightVsPredictedKg ??
    (latestEwmaWeightKg !== null ? latestEwmaWeightKg - latestPredictedWeightKg : null);

  // F. Projected Finish Date from rolling 7d mean deficit (up to last 7 closed days)
  const last7Closed = closedDays.slice(-7);
  const rolling7dDeficitKcal =
    last7Closed.length > 0 ? mean(last7Closed.map((d) => d.deficitKcal!)) : null;

  let daysRemainingAtPace: number | null = null;
  let projectedFinishDate: string | null = null;
  if (summaryRemainingDebtKcal <= 0 && closedDaysCount > 0) {
    daysRemainingAtPace = 0;
    projectedFinishDate = todayDate;
  } else if (rolling7dDeficitKcal !== null && rolling7dDeficitKcal > 0) {
    daysRemainingAtPace = Math.ceil(summaryRemainingDebtKcal / rolling7dDeficitKcal);
    projectedFinishDate = addDays(todayDate, daysRemainingAtPace);
  }

  // J. Protein streak & hit rate across closed days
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

  // E. Recalibration advice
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
  };

  if (
    unlocked &&
    latestDay !== null &&
    latestDay.liveTdeeKcal !== null &&
    latestDay.rolling14dAvgEstBurnKcal !== null
  ) {
    const rawDelta = latestDay.liveTdeeKcal - latestDay.rolling14dAvgEstBurnKcal;
    const shouldPrompt = Math.abs(rawDelta) >= RECALIBRATION_THRESHOLD_KCAL;
    recalibration = {
      unlocked: true,
      unlockDay: LIVE_TDEE_UNLOCK_DAY,
      currentCutDay,
      liveTdeeKcal: latestDay.liveTdeeKcal,
      avgEstBurnKcal: latestDay.rolling14dAvgEstBurnKcal,
      rawDeltaKcal: rawDelta,
      suggestedAdjustmentKcal: shouldPrompt
        ? clamp(Math.round(rawDelta), -RECALIBRATION_MAX_STEP_KCAL, RECALIBRATION_MAX_STEP_KCAL)
        : null,
      shouldPrompt,
    };
  }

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

    cumDeficitKcal,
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
  };
}
