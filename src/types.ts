export type CutPhase = 'sprint' | 'refeed' | 'moderate';
export type ActivePhaseMode = 'auto' | CutPhase;

export type ClimbLevel = 'off' | 'light' | 'hard';
export type PadelLevel = 'off' | '1.5h' | '2h' | '3h';
export type StepTier = 'desk' | 'normal' | 'active' | 'huge';

export type DayStatus = 'unlogged' | 'open' | 'closed';

export interface ActivitySelection {
  lifted: boolean;
  climbed: ClimbLevel;
  padel: PadelLevel;
}

export interface ActivityPresets {
  liftedKcal: number;
  climbedLightKcal: number;
  climbedHardKcal: number;
  padel15hKcal: number;
  padel2hKcal: number;
  padel3hKcal: number;
}

export interface StepTierPresets {
  desk: number;
  normal: number;
  active: number;
  huge: number;
}

export interface PhaseSchedule {
  sprintDays: number;
  sprintDeficitKcal: number;
  refeedDays: number;
  refeedDeficitKcal: number;
  moderateDeficitKcal: number;
}

export interface UserConfig {
  startDate: string; // YYYY-MM-DD local date of Day 1
  startWeightKg: number;
  startBodyFatPct: number;
  targetBodyFatPct: number;
  startingCalorieDebtKcal: number;
  waterDropCapKg: number;
  baseBurnKcal: number;
  activePhaseMode: ActivePhaseMode;
  phases: PhaseSchedule;
  activities: ActivityPresets;
  stepTiers: StepTierPresets;
  proteinTargetGrams: number;
}

export interface MorningLog {
  weightKg: number;
  biofeedback: 1 | 2 | 3 | 4 | 5;
  loggedAt: string;
}

export interface EveningLog {
  preMealHunger: 1 | 2 | 3 | 4 | 5;
  lateCravings: boolean;
  intakeKcal: number;
  activities: ActivitySelection;
  stepTier: StepTier;
  hitProtein: boolean;
  baseBurnSnapshot: number;
  phase: CutPhase;
  closedAt: string;
}

export interface DayEntry {
  date: string; // YYYY-MM-DD
  status: Exclude<DayStatus, 'unlogged'>;
  morning?: MorningLog;
  evening?: EveningLog;
}

export interface AppData {
  version: number;
  config: UserConfig;
  entries: Record<string, DayEntry>; // keyed by YYYY-MM-DD
  lastBackupAt?: string;
}

export interface ComputedDayMetrics {
  date: string;
  cutDay: number; // 1-indexed relative to config.startDate
  status: DayStatus;
  phase: CutPhase;
  plannedDeficitKcal: number;

  // Raw inputs
  morningWeightKg: number | null;
  biofeedback: number | null;
  preMealHunger: number | null;
  lateCravings: boolean;
  intakeKcal: number | null;
  hitProtein: boolean | null;
  activities: ActivitySelection | null;
  stepTier: StepTier | null;

  // Closed-day energy calculations (null if open/unlogged)
  baseBurnUsed: number | null;
  tefRate: number | null;
  tefKcal: number | null;
  activityKcal: number | null;
  stepAdjKcal: number | null;
  estBurnKcal: number | null;
  deficitKcal: number | null;

  // Cumulative & body comp (carry forward on open days; open days never subtract from debt)
  cumDeficitKcal: number;
  remainingDebtKcal: number;
  pureFatLostKg: number;
  estFatMassKg: number;
  estBodyFatPct: number;

  // Weight analytics
  ewmaWeightKg: number | null;
  waterDropKg: number;
  predictedWeightKg: number;
  weightVsPredictedKg: number | null; // ewma - predicted

  // Rolling 7d Diet Fatigue Radar
  rolling7dHunger: number | null;
  rolling7dBiofeedback: number | null;
  consecutiveHighHungerDays: number;
  refeedAdvisory: boolean;

  // Rolling 14d Back-Calculated Live TDEE (Day 15+ unlocked)
  liveTdeeUnlocked: boolean;
  liveTdeeKcal: number | null;
  rolling14dAvgEstBurnKcal: number | null;
  rolling14dAvgIntakeKcal: number | null;
  liveTdeeDeltaKcal: number | null; // liveTdee - avgEstBurn
}

export interface RecalibrationAdvice {
  unlocked: boolean;
  unlockDay: number;
  currentCutDay: number;
  liveTdeeKcal: number | null;
  avgEstBurnKcal: number | null;
  rawDeltaKcal: number | null;
  suggestedAdjustmentKcal: number | null; // capped to [-100, +100] and clamped to BMR floor
  shouldPrompt: boolean;
  minBaseBurnKcal: number;
  atPhysiologicalFloor: boolean;
}

export interface PlannedBurndownPoint {
  cutDay: number;
  date: string;
  phase: CutPhase;
  plannedRemainingDebtKcal: number;
}

export interface BodyFatMilestone {
  label: string;
  bodyFatPct: number;
  remainingDebtKcal: number;
}

export interface YesterdayRescueStatus {
  yesterdayDate: string;
  reason: 'open' | 'missing';
}

export interface WhatIfSimulation {
  deltaKcal: number; // +kcal extra intake/surplus, -kcal extra burn/deficit
  baselineRemainingDebtKcal: number;
  simulatedRemainingDebtKcal: number;
  paceUsedKcalPerDay: number;
  paceSource: 'rolling7d' | 'plannedPhase';
  baselineDaysRemaining: number | null;
  simulatedDaysRemaining: number | null;
  deltaDaysExact: number | null; // e.g. +1.3 or -0.8
  baselineFinishDate: string | null;
  simulatedFinishDate: string | null;
  neutralize3DayDailyDeficitKcal: number;
  neutralize3DayExtraPerDayKcal: number;
}

export type PaceSafetyStatus = 'optimal' | 'warning' | 'below' | 'neutral';

export interface WeeklyPaceInsight {
  weeklyFatLossKg: number;
  weeklyPacePctBw: number;
  referenceWeightKg: number;
  phase: CutPhase;
  status: PaceSafetyStatus;
  badgeLabel: string;
  detailLine: string;
}

export interface HungerLagInsight {
  hasEnoughData: boolean;
  highOutputSampleCount: number;
  standardSampleCount: number;
  avgNextDayHungerHighOutput: number | null;
  avgNextDayHungerStandard: number | null;
  hungerDelta: number | null;
  drivenByPadel: boolean;
  lagDetected: boolean;
  headline: string;
  observation: string;
}

export interface CutIntelligence {
  unlocked: boolean; // closedDaysCount >= 7
  closedDaysCount: number;
  minClosedDaysRequired: number; // 7
  weeklyPace: WeeklyPaceInsight | null;
  hungerLag: HungerLagInsight;
}

export interface CutSummary {
  todayDate: string;
  currentCutDay: number;
  currentPhase: CutPhase;
  plannedDeficitTodayKcal: number;
  days: ComputedDayMetrics[];
  closedDaysCount: number;

  startFatMassKg: number;
  estLeanMassKg: number;
  impliedTargetWeightKg: number;

  cumDeficitKcal: number;
  remainingDebtKcal: number;
  debtProgressPct: number;
  fatRemainingKg: number;
  pureFatLostKg: number;
  estFatMassKg: number;
  estBodyFatPct: number;

  latestWeightKg: number | null;
  latestEwmaWeightKg: number | null;
  latestPredictedWeightKg: number;
  latestWeightVsPredictedKg: number | null;

  rolling7dDeficitKcal: number | null;
  daysRemainingAtPace: number | null;
  projectedFinishDate: string | null;

  proteinStreakDays: number;
  proteinHitRatePct: number | null;

  latestRolling7dHunger: number | null;
  latestRolling7dBiofeedback: number | null;
  refeedAdvisoryActive: boolean;

  recalibration: RecalibrationAdvice;
  milestones: BodyFatMilestone[];
  plannedCurve: PlannedBurndownPoint[];

  yesterdayRescue: YesterdayRescueStatus | null;
  cutIntelligence: CutIntelligence;
}
