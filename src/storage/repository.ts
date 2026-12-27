import type {
  ActivePhaseMode,
  ActivitySelection,
  AppData,
  ClimbLevel,
  CutPhase,
  DayEntry,
  EveningLog,
  MorningLog,
  PadelLevel,
  StepTier,
  UserConfig,
} from '../types';
import { createDefaultConfig } from '../engine/defaults';
import { getTodayIso } from '../utils/dates';

const STORAGE_KEY = 'cutledger_app_data_v1';
const APP_DATA_VERSION = 1;

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const VALID_PHASES: ReadonlySet<CutPhase> = new Set(['sprint', 'refeed', 'moderate']);
const VALID_PHASE_MODES: ReadonlySet<ActivePhaseMode> = new Set([
  'auto',
  'sprint',
  'refeed',
  'moderate',
]);
const VALID_CLIMB: ReadonlySet<ClimbLevel> = new Set(['off', 'light', 'hard']);
const VALID_PADEL: ReadonlySet<PadelLevel> = new Set(['off', '1.5h', '2h', '3h']);
const VALID_STEPS: ReadonlySet<StepTier> = new Set(['desk', 'normal', 'active', 'huge']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function finiteNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function parseRating(value: unknown, field: string): 1 | 2 | 3 | 4 | 5 {
  if (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= 5
  ) {
    return value as 1 | 2 | 3 | 4 | 5;
  }
  throw new Error(`Invalid ${field}: expected integer 1–5`);
}

function sanitizeConfig(raw: unknown): UserConfig {
  if (!isRecord(raw)) {
    throw new Error('Missing or invalid config object');
  }
  const fallback = createDefaultConfig();
  const startDate =
    typeof raw.startDate === 'string' && ISO_DATE_RE.test(raw.startDate)
      ? raw.startDate
      : fallback.startDate;

  const rawPhases = isRecord(raw.phases) ? raw.phases : {};
  const rawActivities = isRecord(raw.activities) ? raw.activities : {};
  const rawStepTiers = isRecord(raw.stepTiers) ? raw.stepTiers : {};

  const activePhaseMode =
    typeof raw.activePhaseMode === 'string' &&
    VALID_PHASE_MODES.has(raw.activePhaseMode as ActivePhaseMode)
      ? (raw.activePhaseMode as ActivePhaseMode)
      : fallback.activePhaseMode;

  return {
    startDate,
    startWeightKg: finiteNumber(raw.startWeightKg, fallback.startWeightKg),
    startBodyFatPct: finiteNumber(raw.startBodyFatPct, fallback.startBodyFatPct),
    targetBodyFatPct: finiteNumber(raw.targetBodyFatPct, fallback.targetBodyFatPct),
    startingCalorieDebtKcal: finiteNumber(
      raw.startingCalorieDebtKcal,
      fallback.startingCalorieDebtKcal,
    ),
    waterDropCapKg: finiteNumber(raw.waterDropCapKg, fallback.waterDropCapKg),
    baseBurnKcal: finiteNumber(raw.baseBurnKcal, fallback.baseBurnKcal),
    activePhaseMode,
    phases: {
      sprintDays: finiteNumber(rawPhases.sprintDays, fallback.phases.sprintDays),
      sprintDeficitKcal: finiteNumber(
        rawPhases.sprintDeficitKcal,
        fallback.phases.sprintDeficitKcal,
      ),
      refeedDays: finiteNumber(rawPhases.refeedDays, fallback.phases.refeedDays),
      refeedDeficitKcal: finiteNumber(
        rawPhases.refeedDeficitKcal,
        fallback.phases.refeedDeficitKcal,
      ),
      moderateDeficitKcal: finiteNumber(
        rawPhases.moderateDeficitKcal,
        fallback.phases.moderateDeficitKcal,
      ),
    },
    activities: {
      liftedKcal: finiteNumber(rawActivities.liftedKcal, fallback.activities.liftedKcal),
      climbedLightKcal: finiteNumber(
        rawActivities.climbedLightKcal,
        fallback.activities.climbedLightKcal,
      ),
      climbedHardKcal: finiteNumber(
        rawActivities.climbedHardKcal,
        fallback.activities.climbedHardKcal,
      ),
      padel15hKcal: finiteNumber(rawActivities.padel15hKcal, fallback.activities.padel15hKcal),
      padel2hKcal: finiteNumber(rawActivities.padel2hKcal, fallback.activities.padel2hKcal),
      padel3hKcal: finiteNumber(rawActivities.padel3hKcal, fallback.activities.padel3hKcal),
    },
    stepTiers: {
      desk: finiteNumber(rawStepTiers.desk, fallback.stepTiers.desk),
      normal: finiteNumber(rawStepTiers.normal, fallback.stepTiers.normal),
      active: finiteNumber(rawStepTiers.active, fallback.stepTiers.active),
      huge: finiteNumber(rawStepTiers.huge, fallback.stepTiers.huge),
    },
    proteinTargetGrams: finiteNumber(raw.proteinTargetGrams, fallback.proteinTargetGrams),
  };
}

function sanitizeActivities(raw: unknown): ActivitySelection {
  if (!isRecord(raw)) {
    throw new Error('Invalid evening.activities object');
  }
  const climbed =
    typeof raw.climbed === 'string' && VALID_CLIMB.has(raw.climbed as ClimbLevel)
      ? (raw.climbed as ClimbLevel)
      : 'off';
  const padel =
    typeof raw.padel === 'string' && VALID_PADEL.has(raw.padel as PadelLevel)
      ? (raw.padel as PadelLevel)
      : 'off';
  return {
    lifted: Boolean(raw.lifted),
    climbed,
    padel,
  };
}

function sanitizeMorning(raw: unknown): MorningLog {
  if (!isRecord(raw)) {
    throw new Error('Invalid morning log');
  }
  if (typeof raw.weightKg !== 'number' || !Number.isFinite(raw.weightKg) || raw.weightKg <= 0) {
    throw new Error('Invalid morning.weightKg');
  }
  const biofeedback = parseRating(raw.biofeedback, 'morning.biofeedback');
  const loggedAt = typeof raw.loggedAt === 'string' ? raw.loggedAt : new Date().toISOString();
  return {
    weightKg: raw.weightKg,
    biofeedback,
    loggedAt,
  };
}

function sanitizeEvening(raw: unknown, defaultBaseBurn: number): EveningLog {
  if (!isRecord(raw)) {
    throw new Error('Invalid evening log');
  }
  const preMealHunger = parseRating(raw.preMealHunger, 'evening.preMealHunger');
  if (
    typeof raw.intakeKcal !== 'number' ||
    !Number.isFinite(raw.intakeKcal) ||
    raw.intakeKcal < 0
  ) {
    throw new Error('Invalid evening.intakeKcal');
  }
  const stepTier: StepTier =
    typeof raw.stepTier === 'string' && VALID_STEPS.has(raw.stepTier as StepTier)
      ? (raw.stepTier as StepTier)
      : 'normal';
  const phase: CutPhase =
    typeof raw.phase === 'string' && VALID_PHASES.has(raw.phase as CutPhase)
      ? (raw.phase as CutPhase)
      : 'moderate';
  const baseBurnSnapshot = finiteNumber(raw.baseBurnSnapshot, defaultBaseBurn);
  const closedAt = typeof raw.closedAt === 'string' ? raw.closedAt : new Date().toISOString();

  return {
    preMealHunger,
    lateCravings: Boolean(raw.lateCravings),
    intakeKcal: raw.intakeKcal,
    activities: sanitizeActivities(raw.activities),
    stepTier,
    hitProtein: Boolean(raw.hitProtein),
    baseBurnSnapshot,
    phase,
    closedAt,
  };
}

function sanitizeEntries(
  raw: unknown,
  defaultBaseBurn: number,
): Record<string, DayEntry> {
  if (!isRecord(raw)) {
    throw new Error('Missing or invalid entries map');
  }
  const entries: Record<string, DayEntry> = {};

  for (const [key, value] of Object.entries(raw)) {
    if (!ISO_DATE_RE.test(key)) {
      throw new Error(`Invalid entry date key: ${key}`);
    }
    if (!isRecord(value)) {
      throw new Error(`Invalid entry payload for ${key}`);
    }
    const status = value.status;
    if (status !== 'open' && status !== 'closed') {
      throw new Error(`Invalid entry status for ${key}`);
    }

    const morning = value.morning !== undefined ? sanitizeMorning(value.morning) : undefined;
    const evening =
      value.evening !== undefined
        ? sanitizeEvening(value.evening, defaultBaseBurn)
        : undefined;

    if (status === 'closed' && !evening) {
      throw new Error(`Closed entry ${key} is missing evening log`);
    }

    entries[key] = {
      date: key,
      status,
      ...(morning ? { morning } : {}),
      ...(evening ? { evening } : {}),
    };
  }

  return entries;
}

export function createFreshAppData(
  todayDate: string = getTodayIso(),
  preserveConfig?: UserConfig,
): AppData {
  const config: UserConfig = preserveConfig
    ? {
        ...preserveConfig,
        startDate: todayDate,
        phases: { ...preserveConfig.phases },
        activities: { ...preserveConfig.activities },
        stepTiers: { ...preserveConfig.stepTiers },
      }
    : createDefaultConfig(todayDate);

  return {
    version: APP_DATA_VERSION,
    config,
    entries: {},
    isDemoData: false,
  };
}

export function exportAppDataJson(data: AppData): string {
  const payload: AppData = {
    version: data.version ?? APP_DATA_VERSION,
    config: data.config,
    entries: data.entries,
    ...(data.isDemoData !== undefined ? { isDemoData: data.isDemoData } : {}),
  };
  return JSON.stringify(payload, null, 2);
}

export function importAppDataJson(raw: string): AppData {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('Invalid JSON syntax in backup');
  }

  if (!isRecord(parsed)) {
    throw new Error('Backup root must be a JSON object');
  }

  const config = sanitizeConfig(parsed.config);
  const entries = sanitizeEntries(parsed.entries, config.baseBurnKcal);

  return {
    version: APP_DATA_VERSION,
    config,
    entries,
    isDemoData: Boolean(parsed.isDemoData),
  };
}

export function loadAppData(): AppData {
  if (typeof window === 'undefined' || !window.localStorage) {
    return createFreshAppData();
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return createFreshAppData();
    }
    return importAppDataJson(raw);
  } catch {
    return createFreshAppData();
  }
}

export function saveAppData(data: AppData): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, exportAppDataJson(data));
  } catch {
    // Ignore storage quota / private browsing errors gracefully
  }
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.storage ||
    typeof navigator.storage.persist !== 'function'
  ) {
    return false;
  }
  try {
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}
