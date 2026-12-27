import type {
  ActivitySelection,
  AppData,
  CutPhase,
  DayEntry,
  StepTier,
} from '../types';
import { addDays, getTodayIso } from '../utils/dates';
import { createDefaultConfig } from './defaults';

interface DemoDayBlueprint {
  dayOffset: number; // 0 = Day 1, 20 = Day 21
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

const DEMO_BLUEPRINT: readonly DemoDayBlueprint[] = [
  // Days 1-14: Sprint (deficits 1100-1450 kcal, rapid water drop -> Days 8-11 stall -> Day 12 whoosh)
  {
    dayOffset: 0,
    weightKg: 72.0,
    biofeedback: 4,
    closed: true,
    phase: 'sprint',
    preMealHunger: 2,
    lateCravings: false,
    intakeKcal: 1150,
    activities: { lifted: true, climbed: 'off', padel: 'off' },
    stepTier: 'normal',
    hitProtein: true,
  },
  {
    dayOffset: 1,
    weightKg: 70.9,
    biofeedback: 4,
    closed: true,
    phase: 'sprint',
    preMealHunger: 2,
    lateCravings: false,
    intakeKcal: 1520,
    activities: { lifted: false, climbed: 'off', padel: '1.5h' },
    stepTier: 'normal',
    hitProtein: true,
  },
  {
    dayOffset: 2,
    weightKg: 70.3,
    biofeedback: 4,
    closed: true,
    phase: 'sprint',
    preMealHunger: 2,
    lateCravings: false,
    intakeKcal: 1350,
    activities: { lifted: false, climbed: 'light', padel: 'off' },
    stepTier: 'active',
    hitProtein: true,
  },
  {
    dayOffset: 3,
    weightKg: 70.0,
    biofeedback: 4,
    closed: true,
    phase: 'sprint',
    preMealHunger: 3,
    lateCravings: false,
    intakeKcal: 900,
    activities: { lifted: false, climbed: 'off', padel: 'off' },
    stepTier: 'desk',
    hitProtein: true,
  },
  {
    dayOffset: 4,
    weightKg: 69.8,
    biofeedback: 3,
    closed: true,
    phase: 'sprint',
    preMealHunger: 3,
    lateCravings: false,
    intakeKcal: 1880,
    activities: { lifted: true, climbed: 'off', padel: '2h' },
    stepTier: 'normal',
    hitProtein: false,
  },
  {
    dayOffset: 5,
    weightKg: 69.7,
    biofeedback: 4,
    closed: true,
    phase: 'sprint',
    preMealHunger: 3,
    lateCravings: false,
    intakeKcal: 1300,
    activities: { lifted: false, climbed: 'hard', padel: 'off' },
    stepTier: 'normal',
    hitProtein: true,
  },
  {
    dayOffset: 6,
    weightKg: 69.7,
    biofeedback: 3,
    closed: true,
    phase: 'sprint',
    preMealHunger: 3,
    lateCravings: false,
    intakeKcal: 2280,
    activities: { lifted: false, climbed: 'off', padel: '3h' },
    stepTier: 'huge',
    hitProtein: true,
  },
  // Days 8-11: 4-day water-retention stall (~69.7-69.9 kg while predicted keeps dropping)
  {
    dayOffset: 7,
    weightKg: 69.8,
    biofeedback: 3,
    closed: true,
    phase: 'sprint',
    preMealHunger: 3,
    lateCravings: false,
    intakeKcal: 1080,
    activities: { lifted: true, climbed: 'off', padel: 'off' },
    stepTier: 'normal',
    hitProtein: true,
  },
  {
    dayOffset: 8,
    weightKg: 69.9,
    biofeedback: 3,
    closed: true,
    phase: 'sprint',
    preMealHunger: 4,
    lateCravings: false,
    intakeKcal: 1350,
    activities: { lifted: false, climbed: 'hard', padel: 'off' },
    stepTier: 'active',
    hitProtein: true,
  },
  {
    dayOffset: 9,
    weightKg: 69.8,
    biofeedback: 3,
    closed: true,
    phase: 'sprint',
    preMealHunger: 4,
    lateCravings: true,
    intakeKcal: 1650,
    activities: { lifted: false, climbed: 'off', padel: '2h' },
    stepTier: 'normal',
    hitProtein: true,
  },
  {
    dayOffset: 10,
    weightKg: 69.9,
    biofeedback: 2,
    closed: true,
    phase: 'sprint',
    preMealHunger: 4,
    lateCravings: true,
    intakeKcal: 820,
    activities: { lifted: false, climbed: 'off', padel: 'off' },
    stepTier: 'desk',
    hitProtein: false,
  },
  // Day 12: Overnight whoosh drop (-1.1 kg)
  {
    dayOffset: 11,
    weightKg: 68.8,
    biofeedback: 2,
    closed: true,
    phase: 'sprint',
    preMealHunger: 4,
    lateCravings: true,
    intakeKcal: 1320,
    activities: { lifted: true, climbed: 'light', padel: 'off' },
    stepTier: 'normal',
    hitProtein: true,
  },
  // Days 13-14: Diet Fatigue Radar triggers refeedAdvisory right before Day 15
  {
    dayOffset: 12,
    weightKg: 68.7,
    biofeedback: 2,
    closed: true,
    phase: 'sprint',
    preMealHunger: 5,
    lateCravings: true,
    intakeKcal: 1580,
    activities: { lifted: false, climbed: 'off', padel: '1.5h' },
    stepTier: 'active',
    hitProtein: true,
  },
  {
    dayOffset: 13,
    weightKg: 68.6,
    biofeedback: 2,
    closed: true,
    phase: 'sprint',
    preMealHunger: 5,
    lateCravings: true,
    intakeKcal: 1050,
    activities: { lifted: true, climbed: 'off', padel: 'off' },
    stepTier: 'normal',
    hitProtein: true,
  },
  // Days 15-17: 3-day Refeed (maintenance ~2500-2650 kcal, +0.8 kg glycogen bump, hunger/bio rebound)
  {
    dayOffset: 14,
    weightKg: 69.4,
    biofeedback: 4,
    closed: true,
    phase: 'refeed',
    preMealHunger: 2,
    lateCravings: false,
    intakeKcal: 2600,
    activities: { lifted: true, climbed: 'off', padel: 'off' },
    stepTier: 'normal',
    hitProtein: true,
  },
  {
    dayOffset: 15,
    weightKg: 69.6,
    biofeedback: 5,
    closed: true,
    phase: 'refeed',
    preMealHunger: 1,
    lateCravings: false,
    intakeKcal: 2520,
    activities: { lifted: false, climbed: 'light', padel: 'off' },
    stepTier: 'desk',
    hitProtein: true,
  },
  {
    dayOffset: 16,
    weightKg: 69.5,
    biofeedback: 5,
    closed: true,
    phase: 'refeed',
    preMealHunger: 1,
    lateCravings: false,
    intakeKcal: 2500,
    activities: { lifted: false, climbed: 'off', padel: 'off' },
    stepTier: 'active',
    hitProtein: true,
  },
  // Days 18-20: Moderate Cut (~550-650 kcal deficit, Live TDEE unlocked with ~-200 kcal divergence)
  {
    dayOffset: 17,
    weightKg: 69.4,
    biofeedback: 4,
    closed: true,
    phase: 'moderate',
    preMealHunger: 2,
    lateCravings: false,
    intakeKcal: 1900,
    activities: { lifted: true, climbed: 'off', padel: 'off' },
    stepTier: 'normal',
    hitProtein: true,
  },
  {
    dayOffset: 18,
    weightKg: 69.3,
    biofeedback: 4,
    closed: true,
    phase: 'moderate',
    preMealHunger: 2,
    lateCravings: false,
    intakeKcal: 2530,
    activities: { lifted: false, climbed: 'off', padel: '2h' },
    stepTier: 'normal',
    hitProtein: true,
  },
  {
    dayOffset: 19,
    weightKg: 69.2,
    biofeedback: 4,
    closed: true,
    phase: 'moderate',
    preMealHunger: 3,
    lateCravings: false,
    intakeKcal: 2250,
    activities: { lifted: false, climbed: 'hard', padel: 'off' },
    stepTier: 'active',
    hitProtein: true,
  },
  // Day 21 (Today): Open morning check-in, evening undefined for immediate OMAD close-out test
  {
    dayOffset: 20,
    weightKg: 69.1,
    biofeedback: 4,
    closed: false,
  },
];

/**
 * Generates a deterministic 21-day demo cut ending on todayDate (Day 1 = todayDate - 20, Day 21 = todayDate).
 */
export function generate21DayDemoData(todayDate: string = getTodayIso()): AppData {
  const startDate = addDays(todayDate, -20);
  const config = createDefaultConfig(startDate);
  const entries: Record<string, DayEntry> = {};

  for (const row of DEMO_BLUEPRINT) {
    const date = addDays(startDate, row.dayOffset);
    const morning = {
      weightKg: row.weightKg,
      biofeedback: row.biofeedback,
      loggedAt: `${date}T07:30:00.000Z`,
    };

    if (row.closed) {
      entries[date] = {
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
      };
    } else {
      entries[date] = {
        date,
        status: 'open',
        morning,
      };
    }
  }

  return {
    version: 1,
    config,
    entries,
    isDemoData: true,
  };
}
