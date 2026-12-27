import { describe, expect, it } from 'vitest';
import type { ActivitySelection, DayEntry, UserConfig } from '../types';
import { addDays, daysBetween, formatMediumDate, formatShortDate, getTodayIso } from '../utils/dates';
import {
  DEFAULT_ACTIVITIES,
  KCAL_PER_KG_FAT,
  calculateLiveDayBudget,
  calculateSuggestedStartingDebt,
  computeActivityKcal,
  computeStepAdjKcal,
  createDefaultConfig,
  getPhaseForCutDay,
  getPlannedDeficitForPhase,
} from './defaults';
import { computeCutSummary, computeWaterDropKg } from './metrics';
import { generate21DayDemoData } from './demoData';
import {
  createFreshAppData,
  exportAppDataJson,
  importAppDataJson,
} from '../storage/repository';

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
  it('performs DST-safe calendar arithmetic and formatting', () => {
    expect(addDays('2026-12-27', -20)).toBe('2026-12-07');
    expect(addDays('2026-12-27', 5)).toBe('2027-01-01');
    expect(daysBetween('2026-12-07', '2026-12-27')).toBe(20);
    expect(daysBetween('2026-03-07', '2026-03-09')).toBe(2); // across spring DST
    expect(formatShortDate('2026-12-27')).toBe('Dec 27');
    expect(formatMediumDate('2026-12-27')).toBe('Sun, Dec 27');
    expect(getTodayIso()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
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

  it('computes activity, step, phase, and live OMAD dinner budget accurately', () => {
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
    // targetDinner = round((3025 - 1300) / 0.88) = round(1960.227) = 1960
    expect(budget.nonTefBurnKcal).toBe(3025);
    expect(budget.tefRate).toBe(0.12);
    expect(budget.targetDinnerKcal).toBe(1960);
    expect(budget.estBurnAtTargetKcal).toBe(Math.round(3025 + 1960 * 0.12));
    expect(budget.estBurnAtIntakeKcal).toBe(Math.round(3025 + 1800 * 0.12));
    expect(budget.projectedDeficitKcal).toBe(Math.round(3025 + 1800 * 0.12) - 1800);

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

describe('core metrics formulas (A-J)', () => {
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
    // EWMA updates on open day: 0.15 * 71.0 + 0.85 * 72.0 = 71.85
    expect(openDay.ewmaWeightKg).toBeCloseTo(71.85, 6);
    // Rolling 7d deficit ignores open day (does NOT average in 0)
    expect(summary.rolling7dDeficitKcal).toBeCloseTo(1190, 5);
  });

  it('handles surplus days adding back to Calorie Debt and respects baseBurnSnapshot immutability', () => {
    const cfg = createDefaultConfig('2026-12-25');
    const entries: Record<string, DayEntry> = {
      '2026-12-25': makeClosedEntry('2026-12-25', {
        weightKg: 72.0,
        intakeKcal: 3000,
        hitProtein: false, // TEF 10% = 300; estBurn = 2070 + 300 = 2370; deficit = -630 (surplus)
        baseBurnSnapshot: 2070,
      }),
    };

    // Change config.baseBurnKcal after day closed (recalibration!)
    const updatedCfg: UserConfig = { ...cfg, baseBurnKcal: 1970 };
    const summary = computeCutSummary(updatedCfg, entries, '2026-12-25');

    expect(summary.days[0].baseBurnUsed).toBe(2070);
    expect(summary.days[0].estBurnKcal).toBeCloseTo(2370, 5);
    expect(summary.days[0].deficitKcal).toBeCloseTo(-630, 5);
    expect(summary.remainingDebtKcal).toBeCloseTo(36190 + 630, 5);
    expect(summary.debtProgressPct).toBe(0);
    expect(summary.projectedFinishDate).toBeNull(); // negative rolling deficit => no projected finish
  });

  it('enforces 14-day Phase-Switch Lock (Days 1-14 locked, Day 15+ unlocked) and ±100 kcal recalibration cap', () => {
    const start = '2026-12-01';
    const cfg = createDefaultConfig(start);
    const entries: Record<string, DayEntry> = {};

    // Create 15 days where weight barely moves despite ~1190 kcal/day formula deficit => large negative Live TDEE delta
    for (let i = 0; i < 15; i++) {
      const date = addDays(start, i);
      entries[date] = makeClosedEntry(date, {
        weightKg: 72.0, // flat weight => back-calculated Live TDEE = avgIntake (1000) vs estBurn (2190) => delta = -1190
        biofeedback: 4,
        intakeKcal: 1000,
        hitProtein: true,
        baseBurnSnapshot: 2070,
        phase: i < 14 ? 'sprint' : 'refeed',
      });
    }

    const summaryDay14 = computeCutSummary(cfg, entries, addDays(start, 13));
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
    expect(summaryDay15.recalibration.suggestedAdjustmentKcal).toBe(-100); // capped at -100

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
  });

  it('triggers Diet Fatigue Radar on both combined threshold and 3 consecutive high-hunger days', () => {
    const start = '2026-12-01';
    const cfg = createDefaultConfig(start);

    // Case 1: consecutiveHighHungerDays >= 3 even with great biofeedback (5)
    const entriesHungerOnly: Record<string, DayEntry> = {};
    for (let i = 0; i < 4; i++) {
      const date = addDays(start, i);
      entriesHungerOnly[date] = makeClosedEntry(date, {
        weightKg: 72.0 - i * 0.1,
        biofeedback: 5,
        preMealHunger: 4,
      });
    }
    const s1 = computeCutSummary(cfg, entriesHungerOnly, addDays(start, 3));
    expect(s1.days[0].consecutiveHighHungerDays).toBe(1);
    expect(s1.days[1].consecutiveHighHungerDays).toBe(2);
    expect(s1.days[1].refeedAdvisory).toBe(false);
    expect(s1.days[2].consecutiveHighHungerDays).toBe(3);
    expect(s1.days[2].refeedAdvisory).toBe(true);

    // Case 2: combined threshold (rolling7dHunger >= 3.6 && rolling7dBiofeedback <= 2.6)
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
    // Day 5: mean hunger = 19/5 = 3.8 (>= 3.6, < 4.0), mean bio = 12/5 = 2.4 (<= 2.6)
    expect(s2.days[4].consecutiveHighHungerDays).toBe(0);
    expect(s2.days[4].rolling7dHunger).toBeCloseTo(3.8, 5);
    expect(s2.days[4].rolling7dBiofeedback).toBeCloseTo(2.4, 5);
    expect(s2.days[4].refeedAdvisory).toBe(true);
  });

  it('computes exact predicted weight, milestones, projected finish date, and guards Live TDEE on sparse data', () => {
    const start = '2026-12-01';
    const cfg = createDefaultConfig(start);

    // Exact milestones for default config (72kg, 17.1% start BF, 1.2kg water drop, 36190 debt)
    // startFatMass = 12.312, estLeanMass = 58.488
    // 15% BF => targetFat = 58.488 * 0.15 / 0.85 = 10.32141 => lost = 1.99059 => deficit = 15327.5 => rem = 20862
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

    // Check predicted weight formula D on Day 15 (5 closed days * 1190 = 5950 kcal, waterDrop = 1.2)
    const day15 = sparseSummary.days[14];
    expect(day15.cutDay).toBe(15);
    expect(day15.waterDropKg).toBe(1.2);
    expect(day15.predictedWeightKg).toBeCloseTo(72.0 - 1.2 - 5950 / KCAL_PER_KG_FAT, 6);

    // Projected finish date formula F: remaining = 36190 - 5950 = 30240, rolling7dDeficit = 1190
    // daysRemaining = ceil(30240 / 1190) = 26
    expect(sparseSummary.daysRemainingAtPace).toBe(Math.ceil((36190 - 5950) / 1190));
    expect(sparseSummary.projectedFinishDate).toBe(
      addDays(addDays(start, 14), Math.ceil((36190 - 5950) / 1190)),
    );
  });
});

describe('21-day demo dataset', () => {
  it('meets every narrative and mathematical requirement', () => {
    const today = '2026-12-27';
    const demo = generate21DayDemoData(today);
    expect(demo.isDemoData).toBe(true);
    expect(demo.config.startDate).toBe('2026-12-07');
    expect(Object.keys(demo.entries)).toHaveLength(21);

    // Day 21 (Today) is seeded open with morning logged and evening undefined
    const day21Entry = demo.entries[today];
    expect(day21Entry.status).toBe('open');
    expect(day21Entry.morning).toBeDefined();
    expect(day21Entry.evening).toBeUndefined();

    const summary = computeCutSummary(demo.config, demo.entries, today);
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

    // Days 8-11 water-retention stall (~69.7-69.9 kg) + Day 12 whoosh drop (~68.8 kg)
    for (let i = 7; i <= 10; i++) {
      expect(summary.days[i].morningWeightKg!).toBeGreaterThanOrEqual(69.7);
      expect(summary.days[i].morningWeightKg!).toBeLessThanOrEqual(69.9);
      // Predicted weight keeps dropping monotonically during stall
      expect(summary.days[i].predictedWeightKg).toBeLessThan(
        summary.days[i - 1].predictedWeightKg,
      );
    }
    expect(summary.days[11].morningWeightKg!).toBeLessThanOrEqual(68.9);
    expect(summary.days[10].morningWeightKg! - summary.days[11].morningWeightKg!).toBeGreaterThanOrEqual(
      1.0,
    );

    // Days 13-14 Diet Fatigue Radar triggers refeedAdvisory right before Day 15
    expect(summary.days[12].refeedAdvisory).toBe(true);
    expect(summary.days[13].refeedAdvisory).toBe(true);

    // Days 15-17 Refeed near maintenance & biofeedback rebound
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

    // Days 1-14 Phase-Switch Lock active, Day 15+ unlocked
    expect(summary.days[13].liveTdeeUnlocked).toBe(false);
    expect(summary.days[13].liveTdeeKcal).toBeNull();
    expect(summary.days[14].liveTdeeUnlocked).toBe(true);
    expect(summary.days[14].liveTdeeKcal).not.toBeNull();

    // Day 21 Recalibration prompt fires with -100 kcal cap
    expect(summary.recalibration.unlocked).toBe(true);
    expect(summary.recalibration.shouldPrompt).toBe(true);
    expect(Math.abs(summary.recalibration.rawDeltaKcal!)).toBeGreaterThanOrEqual(150);
    expect(summary.recalibration.suggestedAdjustmentKcal).toBe(-100);

    // Open Day 21 does NOT subtract from debt
    expect(summary.days[20].status).toBe('open');
    expect(summary.days[20].cumDeficitKcal).toBe(summary.days[19].cumDeficitKcal);
    expect(summary.days[20].remainingDebtKcal).toBe(summary.days[19].remainingDebtKcal);

    // Protein streak & hit rate
    expect(summary.proteinStreakDays).toBe(9);
    expect(summary.proteinHitRatePct).toBeCloseTo(90, 5);
  });
});

describe('storage repository JSON export/import roundtrip', () => {
  it('roundtrips demo data cleanly and rejects invalid JSON payloads', () => {
    const demo = generate21DayDemoData('2026-12-27');
    const serialized = exportAppDataJson(demo);
    const restored = importAppDataJson(serialized);
    expect(restored).toEqual(demo);

    const fresh = createFreshAppData('2026-12-27');
    expect(fresh.entries).toEqual({});
    expect(fresh.isDemoData).toBe(false);
    expect(fresh.config.startDate).toBe('2026-12-27');

    const preserved = createFreshAppData('2026-12-28', { ...demo.config, baseBurnKcal: 1970 });
    expect(preserved.config.baseBurnKcal).toBe(1970);
    expect(preserved.config.startDate).toBe('2026-12-28');
    expect(preserved.entries).toEqual({});

    expect(() => importAppDataJson('{not valid json')).toThrow(/Invalid JSON/);
    expect(() => importAppDataJson('{}')).toThrow(/config/);
    expect(() =>
      importAppDataJson(JSON.stringify({ config: demo.config, entries: 'bad' })),
    ).toThrow(/entries/);
    expect(() =>
      importAppDataJson(
        JSON.stringify({
          config: demo.config,
          entries: { '2026-12-27': { date: '2026-12-27', status: 'closed' } },
        }),
      ),
    ).toThrow(/missing evening/);
  });
});
