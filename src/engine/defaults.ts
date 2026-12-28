import type {
  ActivityPresets,
  ActivitySelection,
  CutPhase,
  StepTier,
  StepTierPresets,
  UserConfig,
} from '../types';
import { getTodayIso } from '../utils/dates';

export const KCAL_PER_KG_FAT = 7700;

export const DEFAULT_ACTIVITIES: ActivitySelection = {
  lifted: false,
  climbed: 'off',
  padel: 'off',
};

export function createDefaultConfig(startDate: string = getTodayIso()): UserConfig {
  return {
    startDate,
    startWeightKg: 72.0,
    startBodyFatPct: 17.1,
    targetBodyFatPct: 11.5,
    startingCalorieDebtKcal: 36190,
    waterDropCapKg: 1.2,
    baseBurnKcal: 2070,
    activePhaseMode: 'auto',
    phases: {
      sprintDays: 14,
      sprintDeficitKcal: 1300,
      refeedDays: 3,
      refeedDeficitKcal: 0,
      moderateDeficitKcal: 600,
    },
    activities: {
      liftedKcal: 225,
      climbedLightKcal: 250,
      climbedHardKcal: 375,
      padel15hKcal: 600,
      padel2hKcal: 800,
      padel3hKcal: 1150,
    },
    stepTiers: {
      desk: -125,
      normal: 0,
      active: 130,
      huge: 230,
    },
    proteinTargetGrams: 170,
  };
}

export function computeActivityKcal(
  selection: ActivitySelection,
  presets: ActivityPresets,
): number {
  let total = 0;
  if (selection.lifted) {
    total += presets.liftedKcal;
  }
  if (selection.climbed === 'light') {
    total += presets.climbedLightKcal;
  } else if (selection.climbed === 'hard') {
    total += presets.climbedHardKcal;
  }
  if (selection.padel === '1.5h') {
    total += presets.padel15hKcal;
  } else if (selection.padel === '2h') {
    total += presets.padel2hKcal;
  } else if (selection.padel === '3h') {
    total += presets.padel3hKcal;
  }
  return total;
}

export function computeStepAdjKcal(tier: StepTier, presets: StepTierPresets): number {
  return presets[tier];
}

export function getPhaseForCutDay(
  cutDay: number,
  config: UserConfig,
  respectOverride = false,
): CutPhase {
  if (respectOverride && config.activePhaseMode !== 'auto') {
    return config.activePhaseMode;
  }
  const day = Math.max(1, cutDay);
  const sprintEnd = Math.floor(Math.max(0, config.phases.sprintDays));
  const refeedEnd = sprintEnd + Math.floor(Math.max(0, config.phases.refeedDays));
  if (day <= sprintEnd) {
    return 'sprint';
  }
  if (day <= refeedEnd) {
    return 'refeed';
  }
  return 'moderate';
}

export function getPlannedDeficitForPhase(phase: CutPhase, config: UserConfig): number {
  switch (phase) {
    case 'sprint':
      return config.phases.sprintDeficitKcal;
    case 'refeed':
      return config.phases.refeedDeficitKcal;
    case 'moderate':
      return config.phases.moderateDeficitKcal;
  }
}

export interface LiveDayBudgetParams {
  baseBurnKcal: number;
  plannedDeficitKcal: number;
  activities: ActivitySelection;
  stepTier: StepTier;
  hitProtein: boolean;
  intakeKcal: number | null;
  config: UserConfig;
}

export interface LiveDayBudgetResult {
  nonTefBurnKcal: number;
  tefRate: number;
  targetDinnerKcal: number;
  estBurnAtTargetKcal: number;
  estBurnAtIntakeKcal: number;
  projectedDeficitKcal: number | null;
  activityKcal: number;
  stepAdjKcal: number;
}

export function calculateLiveDayBudget(params: LiveDayBudgetParams): LiveDayBudgetResult {
  const {
    baseBurnKcal,
    plannedDeficitKcal,
    activities,
    stepTier,
    hitProtein,
    intakeKcal,
    config,
  } = params;

  const activityKcal = computeActivityKcal(activities, config.activities);
  const stepAdjKcal = computeStepAdjKcal(stepTier, config.stepTiers);
  const tefRate = hitProtein ? 0.12 : 0.10;
  const nonTefBurnKcal = baseBurnKcal + activityKcal + stepAdjKcal;

  const targetDinnerKcal = Math.max(
    0,
    Math.round((nonTefBurnKcal - plannedDeficitKcal) / (1 - tefRate)),
  );
  const estBurnAtTargetKcal = Math.round(nonTefBurnKcal + targetDinnerKcal * tefRate);

  const hasIntake = intakeKcal !== null && Number.isFinite(intakeKcal);
  const safeIntake = hasIntake ? Math.max(0, intakeKcal) : null;
  const estBurnAtIntakeKcal =
    safeIntake !== null
      ? Math.round(nonTefBurnKcal + safeIntake * tefRate)
      : estBurnAtTargetKcal;
  const projectedDeficitKcal =
    safeIntake !== null ? Math.round(estBurnAtIntakeKcal - safeIntake) : null;

  return {
    nonTefBurnKcal,
    tefRate,
    targetDinnerKcal,
    estBurnAtTargetKcal,
    estBurnAtIntakeKcal,
    projectedDeficitKcal,
    activityKcal,
    stepAdjKcal,
  };
}

export function calculateSuggestedStartingDebt(
  startWeightKg: number,
  startBodyFatPct: number,
  targetBodyFatPct: number,
  waterDropCapKg: number,
): {
  impliedTargetWeightKg: number;
  fatToLoseKg: number;
  startingDebtKcal: number;
} {
  const safeWeight = Math.max(0, startWeightKg);
  const safeStartBf = Math.min(0.8, Math.max(0, startBodyFatPct / 100));
  const safeTargetBf = Math.min(0.8, Math.max(0.01, targetBodyFatPct / 100));
  const safeWaterDrop = Math.max(0, waterDropCapKg);

  const startFatMassKg = safeWeight * safeStartBf;
  const estLeanMassKg = Math.max(0, safeWeight - startFatMassKg - safeWaterDrop);
  const targetFatMassKg = (estLeanMassKg * safeTargetBf) / (1 - safeTargetBf);
  const impliedTargetWeightKg = estLeanMassKg + targetFatMassKg;
  const fatToLoseKg = Math.max(0, startFatMassKg - targetFatMassKg);
  const startingDebtKcal = Math.round(fatToLoseKg * KCAL_PER_KG_FAT);

  return {
    impliedTargetWeightKg,
    fatToLoseKg,
    startingDebtKcal,
  };
}

/**
 * Dynamic Katch-McArdle lean-mass BMR physiological safety floor.
 * Prevents Base Burn / Live TDEE recalibration from dropping below dry lean-mass BMR.
 * Defaults (72.0 kg, 17.1% BF, 1.2 kg water drop) => 58.488 kg lean => 1,633 kcal/day.
 */
export function computeMinBaseBurnKcal(
  config: Pick<UserConfig, 'startWeightKg' | 'startBodyFatPct' | 'waterDropCapKg'>,
): number {
  const startFatMassKg = config.startWeightKg * (config.startBodyFatPct / 100);
  const estLeanMassKg = Math.max(
    20,
    config.startWeightKg - startFatMassKg - config.waterDropCapKg,
  );
  const rawBmr = 370 + 21.6 * estLeanMassKg;
  return Math.max(1000, Math.min(3500, Math.round(rawBmr)));
}
