import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ActivitySelection, AppData, CutPhase, DayEntry, StepTier, UserConfig } from '../types';
import {
  addDays,
  daysBetween,
  formatMediumDate,
  formatShortDate,
  getLocalDateKey,
  getTodayIso,
  isLateNightWindow,
  isValidIsoDate,
} from '../utils/dates';
import {
  DEFAULT_ACTIVITIES,
  KCAL_PER_KG_FAT,
  calculateLiveDayBudget,
  calculateSuggestedStartingDebt,
  computeActivityKcal,
  computeMinBaseBurnKcal,
  computeStepAdjKcal,
  createDefaultConfig,
  getPhaseForCutDay,
  getPlannedDeficitForPhase,
} from './defaults';
import { computeCutSummary, computeWaterDropKg, simulateWhatIf } from './metrics';
import {
  createFreshAppData,
  exportAppDataJson,
  importAppDataJson,
  isBackupOverdue,
  loadAppData,
  saveAppData,
} from '../storage/repository';

interface CutFixtureDay {
  dayOffset: number;
  weightKg: number;
  biofeedback: 1 | 2 | 3 | 4 | 5;
  closed: boolean;
  phase?: CutPhase;
  preMealHunger?: 1 | 2 | 3 | 4 | 5;
  lateCravings?: boolean;
  intakeKcal?: number;
  activities?: ActivitySelection;
  stepTier?: StepTier;
  hitProtein?: boolean;
}

const CUT_21D_FIXTURE_DAYS: readonly CutFixtureDay[] = [
  { dayOffset: 0, weightKg: 72.0, biofeedback: 4, closed: true, phase: 'sprint', preMealHunger: 2, lateCravings: false, intakeKcal: 1280, activities: { lifted: true, climbed: 'off', padel: 'off' }, stepTier: 'normal', hitProtein: true },
  { dayOffset: 1, weightKg: 70.3, biofeedback: 4, closed: true, phase: 'sprint', preMealHunger: 2, lateCravings: false, intakeKcal: 1680, activities: { lifted: false, climbed: 'off', padel: '1.5h' }, stepTier: 'normal', hitProtein: true },
  { dayOffset: 2, weightKg: 69.7, biofeedback: 4, closed: true, phase: 'sprint', preMealHunger: 3, lateCravings: false, intakeKcal: 1460, activities: { lifted: false, climbed: 'light', padel: 'off' }, stepTier: 'active', hitProtein: true },
  { dayOffset: 3, weightKg: 69.4, biofeedback: 4, closed: true, phase: 'sprint', preMealHunger: 2, lateCravings: false, intakeKcal: 920, activities: { lifted: false, climbed: 'off', padel: 'off' }, stepTier: 'desk', hitProtein: true },
  { dayOffset: 4, weightKg: 69.2, biofeedback: 3, closed: true, phase: 'sprint', preMealHunger: 3, lateCravings: false, intakeKcal: 2100, activities: { lifted: true, climbed: 'off', padel: '2h' }, stepTier: 'normal', hitProtein: false },
  { dayOffset: 5, weightKg: 69.1, biofeedback: 4, closed: true, phase: 'sprint', preMealHunger: 3, lateCravings: false, intakeKcal: 1420, activities: { lifted: false, climbed: 'hard', padel: 'off' }, stepTier: 'normal', hitProtein: true },
  { dayOffset: 6, weightKg: 69.1, biofeedback: 3, closed: true, phase: 'sprint', preMealHunger: 3, lateCravings: false, intakeKcal: 2280, activities: { lifted: false, climbed: 'off', padel: '3h' }, stepTier: 'huge', hitProtein: true },
  { dayOffset: 7, weightKg: 69.7, biofeedback: 3, closed: true, phase: 'sprint', preMealHunger: 4, lateCravings: false, intakeKcal: 1080, activities: { lifted: true, climbed: 'off', padel: 'off' }, stepTier: 'normal', hitProtein: true },
  { dayOffset: 8, weightKg: 69.8, biofeedback: 3, closed: true, phase: 'sprint', preMealHunger: 4, lateCravings: false, intakeKcal: 1350, activities: { lifted: false, climbed: 'hard', padel: 'off' }, stepTier: 'active', hitProtein: true },
  { dayOffset: 9, weightKg: 69.7, biofeedback: 3, closed: true, phase: 'sprint', preMealHunger: 4, lateCravings: true, intakeKcal: 1650, activities: { lifted: false, climbed: 'off', padel: '2h' }, stepTier: 'normal', hitProtein: true },
  { dayOffset: 10, weightKg: 69.8, biofeedback: 2, closed: true, phase: 'sprint', preMealHunger: 4, lateCravings: true, intakeKcal: 820, activities: { lifted: false, climbed: 'off', padel: 'off' }, stepTier: 'desk', hitProtein: false },
  { dayOffset: 11, weightKg: 68.5, biofeedback: 2, closed: true, phase: 'sprint', preMealHunger: 4, lateCravings: true, intakeKcal: 1320, activities: { lifted: true, climbed: 'light', padel: 'off' }, stepTier: 'normal', hitProtein: true },
  { dayOffset: 12, weightKg: 68.4, biofeedback: 2, closed: true, phase: 'sprint', preMealHunger: 5, lateCravings: true, intakeKcal: 1580, activities: { lifted: false, climbed: 'off', padel: '1.5h' }, stepTier: 'active', hitProtein: true },
  { dayOffset: 13, weightKg: 68.3, biofeedback: 2, closed: true, phase: 'sprint', preMealHunger: 5, lateCravings: true, intakeKcal: 1050, activities: { lifted: true, climbed: 'off', padel: 'off' }, stepTier: 'normal', hitProtein: true },
  { dayOffset: 14, weightKg: 69.0, biofeedback: 4, closed: true, phase: 'refeed', preMealHunger: 2, lateCravings: false, intakeKcal: 2600, activities: { lifted: true, climbed: 'off', padel: 'off' }, stepTier: 'normal', hitProtein: true },
  { dayOffset: 15, weightKg: 69.2, biofeedback: 5, closed: true, phase: 'refeed', preMealHunger: 1, lateCravings: false, intakeKcal: 2520, activities: { lifted: false, climbed: 'light', padel: 'off' }, stepTier: 'desk', hitProtein: true },
  { dayOffset: 16, weightKg: 69.1, biofeedback: 5, closed: true, phase: 'refeed', preMealHunger: 1, lateCravings: false, intakeKcal: 2500, activities: { lifted: false, climbed: 'off', padel: 'off' }, stepTier: 'active', hitProtein: true },
  { dayOffset: 17, weightKg: 68.9, biofeedback: 4, closed: true, phase: 'moderate', preMealHunger: 2, lateCravings: false, intakeKcal: 1900, activities: { lifted: true, climbed: 'off', padel: 'off' }, stepTier: 'normal', hitProtein: true },
  { dayOffset: 18, weightKg: 68.8, biofeedback: 4, closed: true, phase: 'moderate', preMealHunger: 2, lateCravings: false, intakeKcal: 2530, activities: { lifted: false, climbed: 'off', padel: '2h' }, stepTier: 'normal', hitProtein: true },
  { dayOffset: 19, weightKg: 68.7, biofeedback: 4, closed: true, phase: 'moderate', preMealHunger: 3, lateCravings: false, intakeKcal: 2250, activities: { lifted: false, climbed: 'hard', padel: 'off' }, stepTier: 'active', hitProtein: true },
  { dayOffset: 20, weightKg: 68.6, biofeedback: 4, closed: false },
];

function build21DayCutFixture(todayDate: string): AppData {
  const startDate = addDays(todayDate, -20);
  const config = createDefaultConfig(startDate);
  const entries: Record<string, DayEntry> = {};

  for (const row of CUT_21D_FIXTURE_DAYS) {
    const date = addDays(startDate, row.dayOffset);
    const morning = {
      weightKg: row.weightKg,
      biofeedback: row.biofeedback,
      loggedAt: `${date}T07:30:00.000Z`,
    };
    entries[date] = row.closed
      ? {
          date,
          status: 'closed',
          morning,
          evening: {
            preMealHunger: row.preMealHunger!,
            lateCravings: row.lateCravings!,
            intakeKcal: row.intakeKcal!,
            activities: { ...row.activities! },
            stepTier: row.stepTier!,
            hitProtein: row.hitProtein!,
            baseBurnSnapshot: config.baseBurnKcal,
            phase: row.phase!,
            closedAt: `${date}T20:15:00.000Z`,
          },
        }
      : { date, status: 'open', morning };
  }

  return { version: 1, config, entries };
}

function makeClosedEntry(
  date: string,
  overrides: {
    weightKg?: number;
    biofeedback?: 1 | 2 | 3 | 4 | 5;
    preMealHunger?: 1 | 2 | 3 | 4 | 5;
    lateCravings?: boolean;
    intakeKcal?: number;
    activities?: ActivitySelection;
    stepTier?: 'desk' | 'normal' | 'active' | 'huge';
    hitProtein?: boolean;
    baseBurnSnapshot?: number;
    phase?: 'sprint' | 'refeed' | 'moderate';
  } = {},
): DayEntry {
  return {
    date,
    status: 'closed',
    morning:
      overrides.weightKg !== undefined || overrides.biofeedback !== undefined
        ? {
            weightKg: overrides.weightKg ?? 72.0,
            biofeedback: overrides.biofeedback ?? 4,
            loggedAt: `${date}T07:30:00.000Z`,
          }
        : undefined,
    evening: {
      preMealHunger: overrides.preMealHunger ?? 2,
      lateCravings: overrides.lateCravings ?? false,
      intakeKcal: overrides.intakeKcal ?? 1000,
      activities: overrides.activities ?? { ...DEFAULT_ACTIVITIES },
      stepTier: overrides.stepTier ?? 'normal',
      hitProtein: overrides.hitProtein ?? true,
      baseBurnSnapshot: overrides.baseBurnSnapshot ?? 2070,
      phase: overrides.phase ?? 'sprint',
      closedAt: `${date}T20:00:00.000Z`,
    },
  };
}

describe('dates utilities', () => {
  it('performs DST-safe calendar arithmetic, formatting, and real calendar date validation', () => {
    expect(addDays('2026-12-27', -20)).toBe('2026-12-07');
    expect(addDays('2026-12-27', 5)).toBe('2027-01-01');
    expect(daysBetween('2026-12-07', '2026-12-27')).toBe(20);
    expect(daysBetween('2026-03-07', '2026-03-09')).toBe(2); // across spring DST
    expect(formatShortDate('2026-12-27')).toBe('Dec 27');
    expect(formatMediumDate('2026-12-27')).toBe('Sun, Dec 27');
    expect(getTodayIso()).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    // Real calendar roundtrip validation
    expect(isValidIsoDate('2026-02-28')).toBe(true);
    expect(isValidIsoDate('2024-02-29')).toBe(true); // leap year
    expect(isValidIsoDate('2026-02-29')).toBe(false); // non-leap year
    expect(isValidIsoDate('2026-02-31')).toBe(false);
    expect(isValidIsoDate('2026-04-31')).toBe(false);
    expect(isValidIsoDate('2026-13-45')).toBe(false);
    expect(isValidIsoDate('2026-00-00')).toBe(false);
  });

  it('computes timezone-safe local date keys and late-night window boundaries (00:00–03:59)', () => {
    expect(getLocalDateKey(new Date(2026, 11, 27, 0, 5, 0))).toBe('2026-12-27');
    expect(getLocalDateKey(new Date(2026, 11, 27, 23, 55, 0))).toBe('2026-12-27');
    expect(getLocalDateKey(new Date(2026, 0, 1, 0, 0, 1))).toBe('2026-01-01');

    expect(isLateNightWindow(new Date(2026, 11, 26, 23, 59, 59))).toBe(false);
    expect(isLateNightWindow(new Date(2026, 11, 27, 0, 0, 0))).toBe(true);
    expect(isLateNightWindow(new Date(2026, 11, 27, 2, 30, 0))).toBe(true);
    expect(isLateNightWindow(new Date(2026, 11, 27, 3, 59, 59))).toBe(true);
    expect(isLateNightWindow(new Date(2026, 11, 27, 4, 0, 0))).toBe(false);
  });
});

describe('defaults & live OMAD budget calculations', () => {
  it('provides exact default configuration values', () => {
    const cfg = createDefaultConfig('2026-12-27');
    expect(cfg.startWeightKg).toBe(72.0);
    expect(cfg.startBodyFatPct).toBe(17.1);
    expect(cfg.targetBodyFatPct).toBe(11.5);
    expect(cfg.startingCalorieDebtKcal).toBe(36190);
    expect(cfg.waterDropCapKg).toBe(1.2);
    expect(cfg.baseBurnKcal).toBe(2070);
    expect(cfg.activePhaseMode).toBe('auto');
    expect(cfg.phases).toEqual({
      sprintDays: 14,
      sprintDeficitKcal: 1300,
      refeedDays: 3,
      refeedDeficitKcal: 0,
      moderateDeficitKcal: 600,
    });
    expect(cfg.activities).toEqual({
      liftedKcal: 225,
      climbedLightKcal: 250,
      climbedHardKcal: 375,
      padel15hKcal: 600,
      padel2hKcal: 800,
      padel3hKcal: 1150,
    });
    expect(cfg.stepTiers).toEqual({
      desk: -125,
      normal: 0,
      active: 130,
      huge: 230,
    });
    expect(cfg.proteinTargetGrams).toBe(170);
  });

  it('computes activity, step, phase, and live OMAD dinner budget accurately with guards', () => {
    const cfg = createDefaultConfig('2026-12-07');
    expect(
      computeActivityKcal({ lifted: true, climbed: 'hard', padel: '2h' }, cfg.activities),
    ).toBe(225 + 375 + 800);
    expect(computeStepAdjKcal('desk', cfg.stepTiers)).toBe(-125);
    expect(computeStepAdjKcal('huge', cfg.stepTiers)).toBe(230);

    expect(getPhaseForCutDay(1, cfg)).toBe('sprint');
    expect(getPhaseForCutDay(14, cfg)).toBe('sprint');
    expect(getPhaseForCutDay(15, cfg)).toBe('refeed');
    expect(getPhaseForCutDay(17, cfg)).toBe('refeed');
    expect(getPhaseForCutDay(18, cfg)).toBe('moderate');

    // Fractional sprintDays/refeedDays are floored safely
    const fracCfg: UserConfig = {
      ...cfg,
      phases: { ...cfg.phases, sprintDays: 3.9, refeedDays: 2.7 },
    };
    expect(getPhaseForCutDay(3, fracCfg)).toBe('sprint');
    expect(getPhaseForCutDay(4, fracCfg)).toBe('refeed');
    expect(getPhaseForCutDay(5, fracCfg)).toBe('refeed');
    expect(getPhaseForCutDay(6, fracCfg)).toBe('moderate');

    const overridden: UserConfig = { ...cfg, activePhaseMode: 'refeed' };
    expect(getPhaseForCutDay(3, overridden, false)).toBe('sprint');
    expect(getPhaseForCutDay(3, overridden, true)).toBe('refeed');
    expect(getPlannedDeficitForPhase('sprint', cfg)).toBe(1300);
    expect(getPlannedDeficitForPhase('refeed', cfg)).toBe(0);
    expect(getPlannedDeficitForPhase('moderate', cfg)).toBe(600);

    const budget = calculateLiveDayBudget({
      baseBurnKcal: 2070,
      plannedDeficitKcal: 1300,
      activities: { lifted: true, climbed: 'off', padel: '1.5h' },
      stepTier: 'active',
      hitProtein: true,
      intakeKcal: 1800,
      config: cfg,
    });
    // nonTef = 2070 + 225 + 600 + 130 = 3025, tef = 0.12
    expect(budget.nonTefBurnKcal).toBe(3025);
    expect(budget.tefRate).toBe(0.12);
    expect(budget.targetDinnerKcal).toBe(1960);
    expect(budget.estBurnAtTargetKcal).toBe(Math.round(3025 + 1960 * 0.12));
    expect(budget.estBurnAtIntakeKcal).toBe(Math.round(3025 + 1800 * 0.12));
    expect(budget.projectedDeficitKcal).toBe(Math.round(3025 + 1800 * 0.12) - 1800);

    // Negative programmatic intake clamps to 0 (no negative TEF)
    const budgetNegIntake = calculateLiveDayBudget({
      baseBurnKcal: 2070,
      plannedDeficitKcal: 1300,
      activities: DEFAULT_ACTIVITIES,
      stepTier: 'normal',
      hitProtein: true,
      intakeKcal: -500,
      config: cfg,
    });
    expect(budgetNegIntake.estBurnAtIntakeKcal).toBe(2070);
    expect(budgetNegIntake.projectedDeficitKcal).toBe(2070);

    const budgetNoIntake = calculateLiveDayBudget({
      baseBurnKcal: 2070,
      plannedDeficitKcal: 600,
      activities: DEFAULT_ACTIVITIES,
      stepTier: 'normal',
      hitProtein: false,
      intakeKcal: null,
      config: cfg,
    });
    expect(budgetNoIntake.tefRate).toBe(0.10);
    expect(budgetNoIntake.projectedDeficitKcal).toBeNull();
    expect(budgetNoIntake.targetDinnerKcal).toBe(Math.round((2070 - 600) / 0.9));
  });

  it('computes suggested starting debt and ~66.1 kg implied target weight', () => {
    const res = calculateSuggestedStartingDebt(72.0, 17.1, 11.5, 1.2);
    expect(res.impliedTargetWeightKg).toBeCloseTo(66.09, 2);
    expect(res.fatToLoseKg).toBeCloseTo(4.712, 2);
    expect(res.startingDebtKcal).toBe(Math.round(res.fatToLoseKg * KCAL_PER_KG_FAT));
  });

  it('computes dynamic Katch-McArdle lean-mass BMR floor and scales across body stats', () => {
    const defaults = createDefaultConfig('2026-12-27');
    // 72.0 kg, 17.1% BF, 1.2 kg water => 58.488 kg lean => 370 + 21.6 * 58.488 = 1633.34 => 1633
    expect(computeMinBaseBurnKcal(defaults)).toBe(1633);

    // Larger athlete: 90 kg, 15% BF, 1.5 kg water => 75.0 kg lean => 370 + 21.6 * 75 = 1990
    expect(
      computeMinBaseBurnKcal({
        startWeightKg: 90,
        startBodyFatPct: 15,
        waterDropCapKg: 1.5,
      }),
    ).toBe(1990);

    // Smaller athlete: 55 kg, 22% BF, 0.8 kg water => 42.1 kg lean => 370 + 21.6 * 42.1 = 1279.36 => 1279
    expect(
      computeMinBaseBurnKcal({
        startWeightKg: 55,
        startBodyFatPct: 22,
        waterDropCapKg: 0.8,
      }),
    ).toBe(1279);

    // Extreme low lean mass clamps at 1000 kcal floor
    expect(
      computeMinBaseBurnKcal({
        startWeightKg: 35,
        startBodyFatPct: 45,
        waterDropCapKg: 2,
      }),
    ).toBe(1000);
  });
});

describe('water drop curve', () => {
  it('clamps <= 0 to 0, follows exponential curve for 1..9, and caps at Day 10+', () => {
    expect(computeWaterDropKg(0, 1.2)).toBe(0);
    expect(computeWaterDropKg(-3, 1.2)).toBe(0);
    expect(computeWaterDropKg(1, 1.2)).toBeCloseTo(
      (1.2 * (1 - Math.exp(-1 / 3.5))) / (1 - Math.exp(-10 / 3.5)),
      6,
    );
    expect(computeWaterDropKg(5, 1.2)).toBeGreaterThan(computeWaterDropKg(1, 1.2));
    expect(computeWaterDropKg(9, 1.2)).toBeLessThan(1.2);
    expect(computeWaterDropKg(10, 1.2)).toBe(1.2);
    expect(computeWaterDropKg(25, 1.2)).toBe(1.2);
  });
});

describe('core metrics formulas (A-J) & edge-case regressions', () => {
  it('handles fresh Day 1 empty state cleanly', () => {
    const cfg = createDefaultConfig('2026-12-27');
    const summary = computeCutSummary(cfg, {}, '2026-12-27');
    expect(summary.days).toHaveLength(0);
    expect(summary.closedDaysCount).toBe(0);
    expect(summary.remainingDebtKcal).toBe(36190);
    expect(summary.fatRemainingKg).toBeCloseTo(4.7, 2);
    expect(summary.debtProgressPct).toBe(0);
    expect(summary.projectedFinishDate).toBeNull();
    expect(summary.recalibration.unlocked).toBe(false);
    expect(summary.plannedCurve.length).toBe(47);
    expect(summary.plannedCurve[summary.plannedCurve.length - 1].plannedRemainingDebtKcal).toBe(0);
    expect(summary.milestones.map((m) => m.label)).toEqual(['15% BF', '13% BF', '11.5% BF']);
  });

  it('strictly isolates open days from Calorie Debt, averages, and deficit calculations while updating EWMA', () => {
    const cfg = createDefaultConfig('2026-12-25');
    const entries: Record<string, DayEntry> = {
      '2026-12-25': makeClosedEntry('2026-12-25', {
        weightKg: 72.0,
        biofeedback: 4,
        intakeKcal: 1000,
        hitProtein: true, // TEF 12% = 120; estBurn = 2070 + 120 = 2190; deficit = 1190
      }),
      '2026-12-26': {
        date: '2026-12-26',
        status: 'open',
        morning: {
          weightKg: 71.0,
          biofeedback: 3,
          loggedAt: '2026-12-26T07:00:00.000Z',
        },
      },
    };

    const summary = computeCutSummary(cfg, entries, '2026-12-26');
    expect(summary.closedDaysCount).toBe(1);
    expect(summary.cumDeficitKcal).toBeCloseTo(1190, 5);
    expect(summary.remainingDebtKcal).toBeCloseTo(36190 - 1190, 5);

    const openDay = summary.days[1];
    expect(openDay.status).toBe('open');
    expect(openDay.intakeKcal).toBeNull();
    expect(openDay.estBurnKcal).toBeNull();
    expect(openDay.deficitKcal).toBeNull();
    expect(openDay.cumDeficitKcal).toBeCloseTo(1190, 5);
    expect(openDay.ewmaWeightKg).toBeCloseTo(71.85, 6);
    expect(summary.rolling7dDeficitKcal).toBeCloseTo(1190, 5);
  });

  it('handles Day 1 large surplus (3500 kcal) and respects baseBurnSnapshot immutability', () => {
    const cfg = createDefaultConfig('2026-12-25');
    const entries: Record<string, DayEntry> = {
      '2026-12-25': makeClosedEntry('2026-12-25', {
        weightKg: 72.0,
        intakeKcal: 3500,
        hitProtein: true, // TEF 12% = 420; estBurn = 2490; deficit = -1010 (surplus)
        baseBurnSnapshot: 2070,
      }),
    };

    // Change config.baseBurnKcal after day closed (recalibration!)
    const updatedCfg: UserConfig = { ...cfg, baseBurnKcal: 1970 };
    const summary = computeCutSummary(updatedCfg, entries, '2026-12-25');

    expect(summary.days[0].baseBurnUsed).toBe(2070);
    expect(summary.days[0].estBurnKcal).toBeCloseTo(2490, 5);
    expect(summary.days[0].deficitKcal).toBeCloseTo(-1010, 5);
    expect(summary.cumDeficitKcal).toBeCloseTo(-1010, 5);
    expect(summary.remainingDebtKcal).toBeCloseTo(36190 + 1010, 5);
    expect(summary.pureFatLostKg).toBeCloseTo(-1010 / KCAL_PER_KG_FAT, 6);
    expect(summary.debtProgressPct).toBe(0);
    expect(summary.daysRemainingAtPace).toBeNull();
    expect(summary.projectedFinishDate).toBeNull();
  });

  it('handles evening-only closed day (no morning weigh-in) cleanly', () => {
    const cfg = createDefaultConfig('2026-12-27');
    const entries: Record<string, DayEntry> = {
      '2026-12-27': makeClosedEntry('2026-12-27', {
        intakeKcal: 1200,
        hitProtein: true, // TEF = 144, burn = 2214, deficit = 1014
      }),
    };
    const summary = computeCutSummary(cfg, entries, '2026-12-27');
    expect(summary.closedDaysCount).toBe(1);
    expect(summary.remainingDebtKcal).toBeCloseTo(36190 - 1014, 5);
    expect(summary.latestWeightKg).toBeNull();
    expect(summary.latestEwmaWeightKg).toBeNull();
    expect(summary.latestWeightVsPredictedKg).toBeNull();
    expect(summary.days[0].morningWeightKg).toBeNull();
    expect(summary.days[0].ewmaWeightKg).toBeNull();
  });

  it('isolates future-dated entries (> todayDate) from all summary-level aggregates', () => {
    const start = '2026-12-01';
    const cfg = createDefaultConfig(start);
    const entries: Record<string, DayEntry> = {
      '2026-12-01': makeClosedEntry('2026-12-01', {
        weightKg: 72.0,
        intakeKcal: 1000, // deficit = 1190
        hitProtein: true,
      }),
      '2026-12-02': makeClosedEntry('2026-12-02', {
        weightKg: 71.0,
        intakeKcal: 1000, // deficit = 1190 (future relative to todayDate='2026-12-01')
        hitProtein: false,
      }),
    };

    const summary = computeCutSummary(cfg, entries, '2026-12-01');
    expect(summary.closedDaysCount).toBe(1);
    expect(summary.cumDeficitKcal).toBeCloseTo(1190, 5);
    expect(summary.remainingDebtKcal).toBeCloseTo(36190 - 1190, 5);
    expect(summary.latestWeightKg).toBe(72.0);
    expect(summary.latestEwmaWeightKg).toBeCloseTo(72.0, 5);
    expect(summary.proteinStreakDays).toBe(1);
    expect(summary.proteinHitRatePct).toBe(100);
  });

  it('enforces 14-day Phase-Switch Lock (Days 1-14 locked, Day 15+ unlocked) and ±100 kcal recalibration cap', () => {
    const start = '2026-12-01';
    const cfg = createDefaultConfig(start);
    const entries: Record<string, DayEntry> = {};

    for (let i = 0; i < 15; i++) {
      const date = addDays(start, i);
      entries[date] = makeClosedEntry(date, {
        weightKg: 72.0,
        biofeedback: 4,
        intakeKcal: 1000,
        hitProtein: true,
        baseBurnSnapshot: 2070,
        phase: i < 14 ? 'sprint' : 'refeed',
      });
    }

    const summaryDay14 = computeCutSummary(cfg, entries, addDays(start, 13));
    expect(summaryDay14.closedDaysCount).toBe(14); // future Day 15 isolated
    expect(summaryDay14.recalibration.unlocked).toBe(false);
    expect(summaryDay14.recalibration.shouldPrompt).toBe(false);
    expect(summaryDay14.days[13].liveTdeeUnlocked).toBe(false);
    expect(summaryDay14.days[13].liveTdeeKcal).toBeNull();

    const summaryDay15 = computeCutSummary(cfg, entries, addDays(start, 14));
    expect(summaryDay15.recalibration.unlocked).toBe(true);
    expect(summaryDay15.days[14].liveTdeeUnlocked).toBe(true);
    expect(summaryDay15.days[14].liveTdeeKcal).toBeCloseTo(1000, 3);
    expect(summaryDay15.days[14].rolling14dAvgEstBurnKcal).toBeCloseTo(2190, 3);
    expect(summaryDay15.recalibration.shouldPrompt).toBe(true);
    expect(summaryDay15.recalibration.rawDeltaKcal).toBeCloseTo(-1190, 3);
    expect(summaryDay15.recalibration.suggestedAdjustmentKcal).toBe(-100);

    // Positive divergence test: weight drops rapidly => positive delta capped at +100
    const entriesFastLoss: Record<string, DayEntry> = {};
    for (let i = 0; i < 15; i++) {
      const date = addDays(start, i);
      entriesFastLoss[date] = makeClosedEntry(date, {
        weightKg: 72.0 - i * 0.4,
        biofeedback: 4,
        intakeKcal: 2000,
        hitProtein: true,
        baseBurnSnapshot: 2070,
      });
    }
    const summaryPos = computeCutSummary(cfg, entriesFastLoss, addDays(start, 14));
    expect(summaryPos.recalibration.shouldPrompt).toBe(true);
    expect(summaryPos.recalibration.rawDeltaKcal!).toBeGreaterThan(150);
    expect(summaryPos.recalibration.suggestedAdjustmentKcal).toBe(100);
    expect(summaryPos.recalibration.atPhysiologicalFloor).toBe(false);
  });

  it('enforces dynamic Katch-McArdle BMR floor on downward recalibration while allowing upward steps', () => {
    const start = '2026-12-01';
    const baseCfg = createDefaultConfig(start);
    const floor = computeMinBaseBurnKcal(baseCfg); // 1633 kcal

    // Build 15 closed days with flat 72.0 kg weight and 1300 kcal intake (12% TEF => 156):
    // liveTdee = 1300, avgEstBurn (at baseBurnSnapshot = 1670) = 1826 => effectiveDelta = -526 (<= -150)
    const buildFlatEntries = (baseBurn: number) => {
      const map: Record<string, DayEntry> = {};
      for (let i = 0; i < 15; i++) {
        const d = addDays(start, i);
        map[d] = makeClosedEntry(d, {
          weightKg: 72.0,
          intakeKcal: 1300,
          hitProtein: true,
          baseBurnSnapshot: baseBurn,
        });
      }
      return map;
    };

    // 1. Partial downward step clamped cleanly at BMR floor: 1670 -> 1633 (-37 kcal)
    const partialCfg: UserConfig = { ...baseCfg, baseBurnKcal: 1670 };
    const partialSummary = computeCutSummary(partialCfg, buildFlatEntries(1670), addDays(start, 14));
    expect(partialSummary.recalibration.minBaseBurnKcal).toBe(floor);
    expect(partialSummary.recalibration.shouldPrompt).toBe(true);
    expect(partialSummary.recalibration.suggestedAdjustmentKcal).toBe(-(1670 - floor)); // -37
    expect(partialSummary.recalibration.atPhysiologicalFloor).toBe(true);

    // 2. Full downward block once already at BMR floor (1633 kcal): shouldPrompt=false, atPhysiologicalFloor=true
    const floorCfg: UserConfig = { ...baseCfg, baseBurnKcal: floor };
    const floorSummary = computeCutSummary(floorCfg, buildFlatEntries(floor), addDays(start, 14));
    expect(floorSummary.recalibration.minBaseBurnKcal).toBe(floor);
    expect(floorSummary.recalibration.shouldPrompt).toBe(false);
    expect(floorSummary.recalibration.suggestedAdjustmentKcal).toBeNull();
    expect(floorSummary.recalibration.atPhysiologicalFloor).toBe(true);
    expect(floorSummary.recalibration.rawDeltaKcal!).toBeLessThanOrEqual(-150);

    // 3. Upward recalibration still works cleanly when starting at BMR floor
    const fastLossEntries: Record<string, DayEntry> = {};
    for (let i = 0; i < 15; i++) {
      const d = addDays(start, i);
      fastLossEntries[d] = makeClosedEntry(d, {
        weightKg: 72.0 - i * 0.25,
        intakeKcal: 1600,
        hitProtein: true,
        baseBurnSnapshot: floor,
      });
    }
    const upwardSummary = computeCutSummary(floorCfg, fastLossEntries, addDays(start, 14));
    expect(upwardSummary.recalibration.shouldPrompt).toBe(true);
    expect(upwardSummary.recalibration.suggestedAdjustmentKcal).toBe(100);
    expect(upwardSummary.recalibration.atPhysiologicalFloor).toBe(false);
  });

  it('triggers Diet Fatigue Radar accurately while preventing false positives on 1-day logs & unlogged gaps', () => {
    const start = '2026-12-01';
    const cfg = createDefaultConfig(start);

    // Guard 1: Single hungry/low-bio day followed by 3 unlogged gap days must NOT fire refeedAdvisory
    const sparseHunger: Record<string, DayEntry> = {
      [start]: makeClosedEntry(start, {
        weightKg: 72.0,
        biofeedback: 2,
        preMealHunger: 5,
      }),
    };
    const sSparse = computeCutSummary(cfg, sparseHunger, addDays(start, 3));
    expect(sSparse.days[0].refeedAdvisory).toBe(false); // n = 1 < 3
    expect(sSparse.days[1].consecutiveHighHungerDays).toBe(0); // unlogged gap resets streak
    expect(sSparse.days[2].consecutiveHighHungerDays).toBe(0);
    expect(sSparse.days[3].refeedAdvisory).toBe(false);

    // Case 2: 3 consecutive logged high-hunger days fire refeedAdvisory (and open Day 4 preserves streak)
    const entriesHungerOnly: Record<string, DayEntry> = {};
    for (let i = 0; i < 3; i++) {
      const date = addDays(start, i);
      entriesHungerOnly[date] = makeClosedEntry(date, {
        weightKg: 72.0 - i * 0.1,
        biofeedback: 5,
        preMealHunger: 4,
      });
    }
    entriesHungerOnly[addDays(start, 3)] = {
      date: addDays(start, 3),
      status: 'open',
      morning: {
        weightKg: 71.7,
        biofeedback: 5,
        loggedAt: `${addDays(start, 3)}T07:30:00.000Z`,
      },
    };
    const s1 = computeCutSummary(cfg, entriesHungerOnly, addDays(start, 3));
    expect(s1.days[0].consecutiveHighHungerDays).toBe(1);
    expect(s1.days[1].consecutiveHighHungerDays).toBe(2);
    expect(s1.days[1].refeedAdvisory).toBe(false);
    expect(s1.days[2].consecutiveHighHungerDays).toBe(3);
    expect(s1.days[2].refeedAdvisory).toBe(true);
    expect(s1.days[3].consecutiveHighHungerDays).toBe(3); // preserved on open day, not inflated to 4
    expect(s1.days[3].refeedAdvisory).toBe(true);

    // Case 3: combined threshold (n >= 3, rolling7dHunger >= 3.6 && rolling7dBiofeedback <= 2.6)
    const entriesCombined: Record<string, DayEntry> = {};
    const hungers: (1 | 2 | 3 | 4 | 5)[] = [3, 4, 4, 4, 4];
    const bios: (1 | 2 | 3 | 4 | 5)[] = [3, 3, 2, 2, 2];
    for (let i = 0; i < 5; i++) {
      const date = addDays(start, i);
      entriesCombined[date] = makeClosedEntry(date, {
        weightKg: 72.0,
        biofeedback: bios[i],
        preMealHunger: hungers[i],
      });
    }
    const s2 = computeCutSummary(cfg, entriesCombined, addDays(start, 4));
    expect(s2.days[4].consecutiveHighHungerDays).toBe(0);
    expect(s2.days[4].rolling7dHunger).toBeCloseTo(3.8, 5);
    expect(s2.days[4].rolling7dBiofeedback).toBeCloseTo(2.4, 5);
    expect(s2.days[4].refeedAdvisory).toBe(true);
  });

  it('suppresses projected finish date when pace would exceed 365 days', () => {
    const start = '2026-12-01';
    const cfg = createDefaultConfig(start);
    // baseBurn 2070, hitProtein false (10% TEF): intake 2290 => estBurn = 2299 => deficit = +9 kcal/day
    // 36181 / 9 = 4021 days (> 365) => suppressed to null
    const entries: Record<string, DayEntry> = {
      [start]: makeClosedEntry(start, {
        weightKg: 72.0,
        intakeKcal: 2290,
        hitProtein: false,
      }),
    };
    const summary = computeCutSummary(cfg, entries, start);
    expect(summary.rolling7dDeficitKcal).toBeCloseTo(9, 5);
    expect(summary.daysRemainingAtPace).toBeNull();
    expect(summary.projectedFinishDate).toBeNull();
  });

  it('computes exact predicted weight, milestones, projected finish date, and guards Live TDEE on sparse data', () => {
    const start = '2026-12-01';
    const cfg = createDefaultConfig(start);

    const empty = computeCutSummary(cfg, {}, start);
    expect(empty.startFatMassKg).toBeCloseTo(12.312, 4);
    expect(empty.estLeanMassKg).toBeCloseTo(58.488, 4);
    expect(empty.milestones[0]).toEqual({
      label: '15% BF',
      bodyFatPct: 15,
      remainingDebtKcal: 20862,
    });
    expect(empty.milestones[1]).toEqual({
      label: '13% BF',
      bodyFatPct: 13,
      remainingDebtKcal: 8682,
    });
    expect(empty.milestones[2]).toEqual({
      label: '11.5% BF',
      bodyFatPct: 11.5,
      remainingDebtKcal: 0,
    });

    // Sparse Day 15 dataset: only 5 closed days in [Day 1..15] => unlocked=true, liveTdeeKcal=null (<10 closed days)
    const sparse: Record<string, DayEntry> = {};
    for (const offset of [0, 3, 6, 10, 14]) {
      const date = addDays(start, offset);
      sparse[date] = makeClosedEntry(date, {
        weightKg: 72.0 - offset * 0.1,
        intakeKcal: 1000, // deficit = 1190
        hitProtein: true,
      });
    }
    const sparseSummary = computeCutSummary(cfg, sparse, addDays(start, 14));
    expect(sparseSummary.recalibration.unlocked).toBe(true);
    expect(sparseSummary.recalibration.liveTdeeKcal).toBeNull();
    expect(sparseSummary.recalibration.shouldPrompt).toBe(false);

    const day15 = sparseSummary.days[14];
    expect(day15.cutDay).toBe(15);
    expect(day15.waterDropKg).toBe(1.2);
    expect(day15.predictedWeightKg).toBeCloseTo(72.0 - 1.2 - 5950 / KCAL_PER_KG_FAT, 6);

    expect(sparseSummary.daysRemainingAtPace).toBe(Math.ceil((36190 - 5950) / 1190));
    expect(sparseSummary.projectedFinishDate).toBe(
      addDays(addDays(start, 14), Math.ceil((36190 - 5950) / 1190)),
    );
  });
});

describe('21-day cut fixture & single-tap recalibration dismissal', () => {
  it('meets every narrative, visual-coherence, and mathematical requirement', () => {
    const today = '2026-12-27';
    const fixture = build21DayCutFixture(today);
    expect(fixture.config.startDate).toBe('2026-12-07');
    expect(Object.keys(fixture.entries)).toHaveLength(21);

    // Day 21 (Today) is seeded open with morning logged and evening undefined
    const day21Entry = fixture.entries[today];
    expect(day21Entry.status).toBe('open');
    expect(day21Entry.morning).toBeDefined();
    expect(day21Entry.evening).toBeUndefined();

    const summary = computeCutSummary(fixture.config, fixture.entries, today);
    expect(summary.days).toHaveLength(21);
    expect(summary.closedDaysCount).toBe(20);
    expect(summary.currentCutDay).toBe(21);
    expect(summary.currentPhase).toBe('moderate');

    // Days 1-14 Sprint deficits are between 1100 and 1450 kcal
    for (let i = 0; i < 14; i++) {
      const d = summary.days[i];
      expect(d.phase).toBe('sprint');
      expect(d.deficitKcal!).toBeGreaterThanOrEqual(1100);
      expect(d.deficitKcal!).toBeLessThanOrEqual(1450);
    }

    // Days 8-11 water-retention stall (~69.7-69.9 kg) + Day 12 whoosh drop
    for (let i = 7; i <= 10; i++) {
      expect(summary.days[i].morningWeightKg!).toBeGreaterThanOrEqual(69.7);
      expect(summary.days[i].morningWeightKg!).toBeLessThanOrEqual(69.9);
      expect(summary.days[i].predictedWeightKg).toBeLessThan(
        summary.days[i - 1].predictedWeightKg,
      );
    }
    expect(summary.days[11].morningWeightKg!).toBeLessThanOrEqual(68.6);
    expect(summary.days[10].morningWeightKg! - summary.days[11].morningWeightKg!).toBeGreaterThanOrEqual(
      1.0,
    );

    // Days 13-14 Diet Fatigue Radar triggers refeedAdvisory right before Day 15
    expect(summary.days[12].refeedAdvisory).toBe(true);
    expect(summary.days[13].refeedAdvisory).toBe(true);

    // Days 15-17 Refeed near maintenance, +0.8 kg bump, biofeedback rebound
    for (let i = 14; i <= 16; i++) {
      expect(summary.days[i].phase).toBe('refeed');
      expect(Math.abs(summary.days[i].deficitKcal!)).toBeLessThanOrEqual(50);
      expect(summary.days[i].biofeedback!).toBeGreaterThanOrEqual(4);
      expect(summary.days[i].preMealHunger!).toBeLessThanOrEqual(2);
    }
    expect(summary.days[15].morningWeightKg! - summary.days[13].morningWeightKg!).toBeGreaterThanOrEqual(
      0.8,
    );

    // Days 18-20 Moderate Cut deficits ~550-650 kcal
    for (let i = 17; i <= 19; i++) {
      expect(summary.days[i].phase).toBe('moderate');
      expect(summary.days[i].deficitKcal!).toBeGreaterThanOrEqual(550);
      expect(summary.days[i].deficitKcal!).toBeLessThanOrEqual(650);
    }

    // Day 21 vs Curve sits tightly in realistic +0.60..+0.85 kg range
    expect(summary.latestWeightVsPredictedKg!).toBeGreaterThanOrEqual(0.6);
    expect(summary.latestWeightVsPredictedKg!).toBeLessThanOrEqual(0.85);

    // Days 1-14 Phase-Switch Lock active, Day 15+ unlocked
    expect(summary.days[13].liveTdeeUnlocked).toBe(false);
    expect(summary.days[13].liveTdeeKcal).toBeNull();
    expect(summary.days[14].liveTdeeUnlocked).toBe(true);
    expect(summary.days[14].liveTdeeKcal).not.toBeNull();

    // Day 21 Recalibration prompt fires with -100 kcal cap
    expect(summary.recalibration.unlocked).toBe(true);
    expect(summary.recalibration.shouldPrompt).toBe(true);
    expect(summary.recalibration.rawDeltaKcal!).toBeLessThanOrEqual(-170);
    expect(summary.recalibration.rawDeltaKcal!).toBeGreaterThanOrEqual(-215);
    expect(summary.recalibration.suggestedAdjustmentKcal).toBe(-100);

    // Applying 1-tap -100 kcal recalibration updates config.baseBurnKcal, preserves historical debt,
    // and cleanly dismisses shouldPrompt!
    const recalibratedCfg: UserConfig = {
      ...fixture.config,
      baseBurnKcal: fixture.config.baseBurnKcal + summary.recalibration.suggestedAdjustmentKcal!,
    };
    const afterRecal = computeCutSummary(recalibratedCfg, fixture.entries, today);
    expect(recalibratedCfg.baseBurnKcal).toBe(1970);
    expect(afterRecal.remainingDebtKcal).toBe(summary.remainingDebtKcal);
    expect(afterRecal.days[19].baseBurnUsed).toBe(2070); // historical snapshot immutable
    expect(afterRecal.recalibration.shouldPrompt).toBe(false);
    expect(afterRecal.recalibration.suggestedAdjustmentKcal).toBeNull();
    expect(Math.abs(afterRecal.recalibration.rawDeltaKcal!)).toBeLessThan(150);

    // Open Day 21 does NOT subtract from debt
    expect(summary.days[20].status).toBe('open');
    expect(summary.days[20].cumDeficitKcal).toBe(summary.days[19].cumDeficitKcal);
    expect(summary.days[20].remainingDebtKcal).toBe(summary.days[19].remainingDebtKcal);

    // Protein streak & hit rate
    expect(summary.proteinStreakDays).toBe(9);
    expect(summary.proteinHitRatePct).toBeCloseTo(90, 5);

    // v2 Cut Intelligence & Yesterday Rescue on demo data
    expect(summary.yesterdayRescue).toBeNull();
    expect(summary.cutIntelligence.unlocked).toBe(true);
    expect(summary.cutIntelligence.weeklyPace).not.toBeNull();
    expect(summary.cutIntelligence.weeklyPace!.status).toBe('optimal');
    expect(summary.cutIntelligence.weeklyPace!.badgeLabel).toBe('Muscle-safe zone');
    expect(summary.cutIntelligence.weeklyPace!.weeklyPacePctBw).toBeCloseTo(0.61, 1);
    expect(summary.cutIntelligence.hungerLag.hasEnoughData).toBe(true);
    expect(summary.cutIntelligence.hungerLag.lagDetected).toBe(true);
    expect(summary.cutIntelligence.hungerLag.drivenByPadel).toBe(true);
  });
});

describe('v2 gap-safe math, yesterday rescue, What-If simulator, and Cut Intelligence', () => {
  it('maintains EWMA continuity, debt carry-forward, and true calendar deltaDays for Live TDEE across multi-day gaps', () => {
    const start = '2026-12-01';
    const cfg = createDefaultConfig(start);
    const entries: Record<string, DayEntry> = {};

    // Log 15 calendar days (offsets 0..14) skipping offsets 5, 6, 7 (3-day unlogged gap) => 12 closed days (>= 10)
    const skipped = new Set([5, 6, 7]);
    for (let i = 0; i <= 14; i++) {
      if (skipped.has(i)) continue;
      const date = addDays(start, i);
      entries[date] = makeClosedEntry(date, {
        weightKg: Number((72.0 - i * 0.1).toFixed(2)),
        intakeKcal: 1200, // estBurn = 2070 + 144 = 2214, deficit = 1014
        hitProtein: true,
        baseBurnSnapshot: 2070,
      });
    }

    const summary = computeCutSummary(cfg, entries, addDays(start, 14));
    expect(summary.closedDaysCount).toBe(12);

    // Unlogged gap days have null EWMA and carry forward cumulative debt untouched
    expect(summary.days[5].status).toBe('unlogged');
    expect(summary.days[5].ewmaWeightKg).toBeNull();
    expect(summary.days[5].cumDeficitKcal).toBeCloseTo(summary.days[4].cumDeficitKcal, 5);
    expect(summary.days[7].cumDeficitKcal).toBeCloseTo(summary.days[4].cumDeficitKcal, 5);

    // EWMA resumes continuously after gap: 0.15 * W_8 + 0.85 * EWMA_4
    const expectedEwmaAfterGap = 0.15 * 71.2 + 0.85 * summary.days[4].ewmaWeightKg!;
    expect(summary.days[8].ewmaWeightKg).toBeCloseTo(expectedEwmaAfterGap, 6);

    // Live TDEE on Day 15 uses TRUE calendar deltaDays = 14 (NOT 12 array items!)
    const day15 = summary.days[14];
    expect(day15.liveTdeeUnlocked).toBe(true);
    const expectedLiveTdee =
      1200 + ((summary.days[0].ewmaWeightKg! - day15.ewmaWeightKg!) * KCAL_PER_KG_FAT) / 14;
    expect(day15.liveTdeeKcal).toBeCloseTo(expectedLiveTdee, 5);
  });

  it('detects yesterdayRescue accurately for open, missing-with-prior, fresh Day 1, and closed yesterday', () => {
    const today = '2026-12-27';
    const yesterday = '2026-12-26';
    const twoDaysAgo = '2026-12-25';
    const cfg = createDefaultConfig(twoDaysAgo);

    // Fresh Day 1 (empty) => null
    expect(computeCutSummary(cfg, {}, today).yesterdayRescue).toBeNull();

    // Only today logged (no prior entries) => null
    const onlyToday: Record<string, DayEntry> = {
      [today]: {
        date: today,
        status: 'open',
        morning: { weightKg: 72.0, biofeedback: 4, loggedAt: `${today}T07:00:00.000Z` },
      },
    };
    expect(computeCutSummary(cfg, onlyToday, today).yesterdayRescue).toBeNull();

    // Yesterday open => reason: 'open'
    const yesterdayOpen: Record<string, DayEntry> = {
      [yesterday]: {
        date: yesterday,
        status: 'open',
        morning: { weightKg: 71.8, biofeedback: 4, loggedAt: `${yesterday}T07:00:00.000Z` },
      },
    };
    expect(computeCutSummary(cfg, yesterdayOpen, today).yesterdayRescue).toEqual({
      yesterdayDate: yesterday,
      reason: 'open',
    });

    // Yesterday missing + entry exists before yesterday => reason: 'missing'
    const yesterdayMissing: Record<string, DayEntry> = {
      [twoDaysAgo]: makeClosedEntry(twoDaysAgo, { weightKg: 72.0 }),
    };
    expect(computeCutSummary(cfg, yesterdayMissing, today).yesterdayRescue).toEqual({
      yesterdayDate: yesterday,
      reason: 'missing',
    });

    // Yesterday closed => null
    const yesterdayClosed: Record<string, DayEntry> = {
      [twoDaysAgo]: makeClosedEntry(twoDaysAgo, { weightKg: 72.0 }),
      [yesterday]: makeClosedEntry(yesterday, { weightKg: 71.7 }),
    };
    expect(computeCutSummary(cfg, yesterdayClosed, today).yesterdayRescue).toBeNull();
  });

  it('simulates What-If social meals, Padel burns, 3-day neutralization, and fallback pace without mutating state', () => {
    const today = '2026-12-27';
    const fixture = build21DayCutFixture(today);
    const summary = computeCutSummary(fixture.config, fixture.entries, today);
    const beforeDebt = summary.remainingDebtKcal;

    // Positive social meal (+1000 kcal)
    const social = simulateWhatIf(summary, 1000);
    expect(social.paceSource).toBe('rolling7d');
    expect(social.simulatedRemainingDebtKcal).toBeCloseTo(beforeDebt + 1000, 5);
    expect(social.deltaDaysExact).toBe(2.2);
    expect(social.baselineFinishDate).toBe('2027-02-01');
    expect(social.simulatedFinishDate).toBe('2027-02-03');
    expect(social.neutralize3DayExtraPerDayKcal).toBe(333);
    expect(social.neutralize3DayDailyDeficitKcal).toBe(793);

    // Negative Padel burn (-600 kcal)
    const padel = simulateWhatIf(summary, -600);
    expect(padel.simulatedRemainingDebtKcal).toBeCloseTo(beforeDebt - 600, 5);
    expect(padel.deltaDaysExact).toBe(-1.3);
    expect(padel.neutralize3DayExtraPerDayKcal).toBe(-200);
    expect(padel.neutralize3DayDailyDeficitKcal).toBe(260);

    // Zero delta produces clean 0 (no -0)
    const zero = simulateWhatIf(summary, 0);
    expect(Object.is(zero.deltaDaysExact, 0)).toBe(true);
    expect(Object.is(zero.neutralize3DayExtraPerDayKcal, 0)).toBe(true);

    // Original summary completely untouched
    expect(summary.remainingDebtKcal).toBe(beforeDebt);

    // Fallback to plannedPhase when rolling7dDeficitKcal is null (Fresh Day 1 Sprint = 1300)
    const freshCfg = createDefaultConfig(today);
    const freshSummary = computeCutSummary(freshCfg, {}, today);
    const freshSim = simulateWhatIf(freshSummary, 1300);
    expect(freshSim.paceSource).toBe('plannedPhase');
    expect(freshSim.paceUsedKcalPerDay).toBe(1300);
    expect(freshSim.deltaDaysExact).toBe(1);

    // Fallback to 600 when both rolling7d and plannedDeficitTodayKcal are 0 (Refeed override)
    const refeedSummary = computeCutSummary(
      { ...freshCfg, activePhaseMode: 'refeed' },
      {},
      today,
    );
    const refeedSim = simulateWhatIf(refeedSummary, 600);
    expect(refeedSim.paceSource).toBe('plannedPhase');
    expect(refeedSim.paceUsedKcalPerDay).toBe(600);
    expect(refeedSim.deltaDaysExact).toBe(1);
  });

  it('evaluates Cut Intelligence Weekly Pace thresholds across Sprint, Moderate, and Refeed phases', () => {
    const start = '2026-12-01';
    const baseCfg = createDefaultConfig(start);

    const build7Days = (
      intakeKcal: number,
      phaseMode: 'sprint' | 'moderate' | 'refeed',
      weightKg = 70.0,
    ) => {
      const cfg: UserConfig = { ...baseCfg, startWeightKg: weightKg, activePhaseMode: phaseMode };
      const entries: Record<string, DayEntry> = {};
      for (let i = 0; i < 7; i++) {
        const d = addDays(start, i);
        entries[d] = makeClosedEntry(d, {
          weightKg,
          intakeKcal,
          hitProtein: false, // TEF 10%: deficit = 2070 - 0.9 * intake
          phase: phaseMode,
        });
      }
      return computeCutSummary(cfg, entries, addDays(start, 6));
    };

    // Sprint: 70kg => 1.0%/wk = 0.7 kg/wk = 770 kcal/day; 1.4%/wk = 1078 kcal/day; 1.9%/wk = 1463 kcal/day
    // Below sprint (< 1.1%/wk): intake 1450 => deficit = 765 (~0.99%/wk)
    const sprintBelow = build7Days(1450, 'sprint');
    expect(sprintBelow.cutIntelligence.unlocked).toBe(true);
    expect(sprintBelow.cutIntelligence.weeklyPace!.status).toBe('below');
    expect(sprintBelow.cutIntelligence.weeklyPace!.badgeLabel).toBe('Below sprint pace');

    // Optimal sprint (1.1-1.7%/wk): intake 1100 => deficit = 1080 (~1.40%/wk)
    const sprintOpt = build7Days(1100, 'sprint');
    expect(sprintOpt.cutIntelligence.weeklyPace!.status).toBe('optimal');
    expect(sprintOpt.cutIntelligence.weeklyPace!.badgeLabel).toBe('Optimal sprint');

    // Warning sprint (> 1.7%/wk): intake 650 => deficit = 1485 (~1.93%/wk)
    const sprintWarn = build7Days(650, 'sprint');
    expect(sprintWarn.cutIntelligence.weeklyPace!.status).toBe('warning');
    expect(sprintWarn.cutIntelligence.weeklyPace!.badgeLabel).toBe('Aggressive — watch recovery');

    // Moderate: < 0.5% below, 0.5-1.0% optimal, 1.0-1.1% upper guardrail, > 1.1% warning
    expect(build7Days(2000, 'moderate').cutIntelligence.weeklyPace!.status).toBe('below'); // deficit 270 (~0.35%)
    expect(build7Days(1650, 'moderate').cutIntelligence.weeklyPace!.badgeLabel).toBe('Muscle-safe zone'); // deficit 585 (~0.76%)
    expect(build7Days(1400, 'moderate').cutIntelligence.weeklyPace!.badgeLabel).toBe('Upper guardrail'); // deficit 810 (~1.05%)
    expect(build7Days(1200, 'moderate').cutIntelligence.weeklyPace!.status).toBe('warning'); // deficit 990 (~1.29%)

    // Refeed: neutral
    const refeed = build7Days(2300, 'refeed');
    expect(refeed.cutIntelligence.weeklyPace!.status).toBe('neutral');
    expect(refeed.cutIntelligence.weeklyPace!.badgeLabel).toBe('Maintenance / Glycogen Reset');

    // Locked when < 7 closed days
    const lockedEntries: Record<string, DayEntry> = {};
    for (let i = 0; i < 6; i++) {
      const d = addDays(start, i);
      lockedEntries[d] = makeClosedEntry(d, { weightKg: 70 });
    }
    const locked = computeCutSummary(baseCfg, lockedEntries, addDays(start, 5));
    expect(locked.cutIntelligence.unlocked).toBe(false);
    expect(locked.cutIntelligence.closedDaysCount).toBe(6);
  });

  it('detects 24h Hunger Lag accurately for Padel lag, non-Padel lag, flat hunger, and skips gapped pairs', () => {
    const start = '2026-12-01';
    const cfg = createDefaultConfig(start);

    // 1. Positive lag driven by non-Padel 1300+ kcal deficit days
    const nonPadelEntries: Record<string, DayEntry> = {
      [addDays(start, 0)]: makeClosedEntry(addDays(start, 0), { intakeKcal: 700, preMealHunger: 2 }), // deficit 1454 (high)
      [addDays(start, 1)]: makeClosedEntry(addDays(start, 1), { intakeKcal: 1500, preMealHunger: 4 }), // after high -> 4; std day
      [addDays(start, 2)]: makeClosedEntry(addDays(start, 2), { intakeKcal: 700, preMealHunger: 2 }), // after std -> 2; high day
      [addDays(start, 3)]: makeClosedEntry(addDays(start, 3), { intakeKcal: 1500, preMealHunger: 5 }), // after high -> 5; std day
      [addDays(start, 4)]: makeClosedEntry(addDays(start, 4), { intakeKcal: 1500, preMealHunger: 2 }), // after std -> 2
    };
    const nonPadelSummary = computeCutSummary(cfg, nonPadelEntries, addDays(start, 4));
    expect(nonPadelSummary.cutIntelligence.hungerLag.hasEnoughData).toBe(true);
    expect(nonPadelSummary.cutIntelligence.hungerLag.lagDetected).toBe(true);
    expect(nonPadelSummary.cutIntelligence.hungerLag.drivenByPadel).toBe(false);
    expect(nonPadelSummary.cutIntelligence.hungerLag.hungerDelta).toBeCloseTo(2.5, 5);
    expect(nonPadelSummary.cutIntelligence.hungerLag.observation).toContain('high-output days');

    // 2. No lag when next-day hunger is steady across high-output and standard days
    const flatEntries: Record<string, DayEntry> = {
      [addDays(start, 0)]: makeClosedEntry(addDays(start, 0), {
        activities: { lifted: false, climbed: 'off', padel: '2h' },
        intakeKcal: 2000,
        preMealHunger: 2,
      }),
      [addDays(start, 1)]: makeClosedEntry(addDays(start, 1), { intakeKcal: 1500, preMealHunger: 2 }),
      [addDays(start, 2)]: makeClosedEntry(addDays(start, 2), {
        activities: { lifted: false, climbed: 'off', padel: '2h' },
        intakeKcal: 2000,
        preMealHunger: 2,
      }),
      [addDays(start, 3)]: makeClosedEntry(addDays(start, 3), { intakeKcal: 1500, preMealHunger: 2 }),
      [addDays(start, 4)]: makeClosedEntry(addDays(start, 4), { intakeKcal: 1500, preMealHunger: 2 }),
    };
    const flatSummary = computeCutSummary(cfg, flatEntries, addDays(start, 4));
    expect(flatSummary.cutIntelligence.hungerLag.hasEnoughData).toBe(true);
    expect(flatSummary.cutIntelligence.hungerLag.lagDetected).toBe(false);
    expect(flatSummary.cutIntelligence.hungerLag.observation).toBe(
      'No strong next-day hunger lag detected',
    );

    // 3. Gap immunity: entries separated by unlogged days are never paired
    const gappedEntries: Record<string, DayEntry> = {
      [addDays(start, 0)]: makeClosedEntry(addDays(start, 0), {
        activities: { lifted: false, climbed: 'off', padel: '2h' },
        preMealHunger: 2,
      }),
      // offset 1 skipped!
      [addDays(start, 2)]: makeClosedEntry(addDays(start, 2), { preMealHunger: 5 }),
      // offset 3 skipped!
      [addDays(start, 4)]: makeClosedEntry(addDays(start, 4), { preMealHunger: 5 }),
    };
    const gappedSummary = computeCutSummary(cfg, gappedEntries, addDays(start, 4));
    expect(gappedSummary.cutIntelligence.hungerLag.highOutputSampleCount).toBe(0);
    expect(gappedSummary.cutIntelligence.hungerLag.standardSampleCount).toBe(0);
    expect(gappedSummary.cutIntelligence.hungerLag.hasEnoughData).toBe(false);
  });
});

describe('storage repository JSON export/import & SecurityError hardening', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('roundtrips cut data cleanly and strictly rejects malformed/out-of-range JSON payloads', () => {
    const fixture = build21DayCutFixture('2026-12-27');
    const serialized = exportAppDataJson(fixture);
    const restored = importAppDataJson(serialized);
    expect(restored).toEqual(fixture);

    const fresh = createFreshAppData('2026-12-27');
    expect(fresh.entries).toEqual({});
    expect(fresh.config.startDate).toBe('2026-12-27');

    const preserved = createFreshAppData('2026-12-28', { ...fixture.config, baseBurnKcal: 1970 });
    expect(preserved.config.baseBurnKcal).toBe(1970);
    expect(preserved.config.startDate).toBe('2026-12-28');
    expect(preserved.entries).toEqual({});

    // Syntax & root errors
    expect(() => importAppDataJson('{not valid json')).toThrow(/Invalid JSON/);
    expect(() => importAppDataJson('{}')).toThrow(/config/);
    expect(() =>
      importAppDataJson(JSON.stringify({ config: fixture.config, entries: 'bad' })),
    ).toThrow(/entries/);

    // Impossible calendar dates rejected
    expect(() =>
      importAppDataJson(
        JSON.stringify({ config: { ...fixture.config, startDate: '2026-02-31' }, entries: {} }),
      ),
    ).toThrow(/startDate/);
    expect(() =>
      importAppDataJson(
        JSON.stringify({
          config: fixture.config,
          entries: { '2026-13-45': fixture.entries['2026-12-27'] },
        }),
      ),
    ).toThrow(/date key/);

    // Out-of-range & wrong-type config rejected
    expect(() =>
      importAppDataJson(
        JSON.stringify({
          config: { ...fixture.config, startingCalorieDebtKcal: -5000 },
          entries: {},
        }),
      ),
    ).toThrow(/startingCalorieDebtKcal/);
    expect(() =>
      importAppDataJson(
        JSON.stringify({ config: { ...fixture.config, baseBurnKcal: 0 }, entries: {} }),
      ),
    ).toThrow(/baseBurnKcal/);
    // Dynamic Katch-McArdle BMR floor (1633 kcal for default stats): reject below floor, accept at floor
    expect(() =>
      importAppDataJson(
        JSON.stringify({ config: { ...fixture.config, baseBurnKcal: 1500 }, entries: {} }),
      ),
    ).toThrow(/Katch-McArdle BMR floor \(1633 kcal\)/);
    const atFloorImport = importAppDataJson(
      JSON.stringify({ config: { ...fixture.config, baseBurnKcal: 1633 }, entries: {} }),
    );
    expect(atFloorImport.config.baseBurnKcal).toBe(1633);
    expect(() =>
      importAppDataJson(
        JSON.stringify({ config: { ...fixture.config, startWeightKg: '72' }, entries: {} }),
      ),
    ).toThrow(/startWeightKg/);
    expect(() =>
      importAppDataJson(
        JSON.stringify({ config: { ...fixture.config, activePhaseMode: 'turbo' }, entries: {} }),
      ),
    ).toThrow(/activePhaseMode/);

    // Mismatched entry status / invalid evening fields rejected
    expect(() =>
      importAppDataJson(
        JSON.stringify({
          config: fixture.config,
          entries: { '2026-12-27': { date: '2026-12-27', status: 'closed' } },
        }),
      ),
    ).toThrow(/missing evening/);
    expect(() =>
      importAppDataJson(
        JSON.stringify({
          config: fixture.config,
          entries: {
            '2026-12-27': {
              ...fixture.entries['2026-12-26'],
              date: '2026-12-27',
              status: 'open',
            },
          },
        }),
      ),
    ).toThrow(/cannot include an evening/);
    expect(() =>
      importAppDataJson(
        JSON.stringify({
          config: fixture.config,
          entries: { '2026-12-27': { date: '2026-12-27', status: 'open' } },
        }),
      ),
    ).toThrow(/missing morning/);
    expect(() =>
      importAppDataJson(
        JSON.stringify({
          config: fixture.config,
          entries: {
            '2026-12-26': {
              ...fixture.entries['2026-12-26'],
              evening: { ...fixture.entries['2026-12-26'].evening!, baseBurnSnapshot: 0 },
            },
          },
        }),
      ),
    ).toThrow(/baseBurnSnapshot/);
    expect(() =>
      importAppDataJson(
        JSON.stringify({
          config: fixture.config,
          entries: {
            '2026-12-26': {
              ...fixture.entries['2026-12-26'],
              evening: { ...fixture.entries['2026-12-26'].evening!, intakeKcal: 20000 },
            },
          },
        }),
      ),
    ).toThrow(/intakeKcal/);
    expect(() =>
      importAppDataJson(
        JSON.stringify({
          config: fixture.config,
          entries: {
            '2026-12-26': {
              ...fixture.entries['2026-12-26'],
              evening: {
                ...fixture.entries['2026-12-26'].evening!,
                activities: { lifted: false, climbed: 'extreme', padel: 'off' },
              },
            },
          },
        }),
      ),
    ).toThrow(/climbed/);
  });

  it('falls back safely when window.localStorage getter throws SecurityError', () => {
    const mockWindow = {};
    Object.defineProperty(mockWindow, 'localStorage', {
      get() {
        throw new Error('SecurityError: The operation is insecure.');
      },
      configurable: true,
    });
    vi.stubGlobal('window', mockWindow);

    const loaded = loadAppData();
    expect(loaded.entries).toEqual({});
    expect(() => saveAppData(loaded)).not.toThrow();
  });

  it('gracefully migrates legacy localStorage baseBurnKcal up to Katch-McArdle BMR floor and clears stale legacy demo data', () => {
    const fixture = build21DayCutFixture('2026-12-27');
    const legacyRaw = JSON.stringify({
      ...fixture,
      config: { ...fixture.config, baseBurnKcal: 1200 },
    });
    vi.stubGlobal('window', {
      localStorage: {
        getItem: () => legacyRaw,
        setItem: () => undefined,
      },
    });

    const migrated = loadAppData();
    expect(migrated.config.baseBurnKcal).toBe(1633);
    expect(Object.keys(migrated.entries)).toHaveLength(21);

    // Stale legacy localStorage flagged with isDemoData: true resets cleanly to fresh Day 1
    const legacyDemoRaw = JSON.stringify({ ...fixture, isDemoData: true });
    vi.stubGlobal('window', {
      localStorage: {
        getItem: () => legacyDemoRaw,
        setItem: () => undefined,
      },
    });
    const cleared = loadAppData();
    expect(cleared.entries).toEqual({});
  });

  it('validates lastBackupAt timestamps and accurately flags overdue backups', () => {
    const now = new Date('2026-12-27T12:00:00.000Z');

    // Data with < 3 entries is not overdue
    const fresh = createFreshAppData('2026-12-27');
    fresh.entries['2026-12-25'] = makeClosedEntry('2026-12-25', { weightKg: 72 });
    fresh.entries['2026-12-26'] = makeClosedEntry('2026-12-26', { weightKg: 71.8 });
    expect(isBackupOverdue(fresh, now)).toBe(false);

    // Data with >= 3 entries and no lastBackupAt IS overdue
    fresh.entries['2026-12-27'] = makeClosedEntry('2026-12-27', { weightKg: 71.5 });
    expect(isBackupOverdue(fresh, now)).toBe(true);

    // Backed up 3 days ago => not overdue
    const recentBackup = { ...fresh, lastBackupAt: '2026-12-24T12:00:00.000Z' };
    expect(isBackupOverdue(recentBackup, now)).toBe(false);

    // Backed up > 7 days ago => overdue
    const staleBackup = { ...fresh, lastBackupAt: '2026-12-19T11:59:59.000Z' };
    expect(isBackupOverdue(staleBackup, now)).toBe(true);

    // Export/import roundtrips valid lastBackupAt and rejects invalid timestamps
    const roundtripped = importAppDataJson(exportAppDataJson(recentBackup));
    expect(roundtripped.lastBackupAt).toBe('2026-12-24T12:00:00.000Z');

    expect(() =>
      importAppDataJson(
        JSON.stringify({ ...recentBackup, lastBackupAt: 'not-a-timestamp' }),
      ),
    ).toThrow(/lastBackupAt/);
  });
});
