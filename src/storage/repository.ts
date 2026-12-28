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
import { computeMinBaseBurnKcal, createDefaultConfig } from '../engine/defaults';
import { getTodayIso, isValidIsoDate } from '../utils/dates';

const STORAGE_KEY = 'cutledger_app_data_v1';
const APP_DATA_VERSION = 1;
const BACKUP_OVERDUE_MS = 7 * 86_400_000;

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

function getSafeStorage(): Storage | null {
  try {
    if (typeof window === 'undefined') {
      return null;
    }
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

function requireNumberInRange(
  value: unknown,
  field: string,
  min: number,
  max: number,
  integerOnly = false,
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`Invalid ${field}: expected finite number`);
  }
  if (integerOnly && !Number.isInteger(value)) {
    throw new Error(`Invalid ${field}: expected whole number`);
  }
  if (value < min || value > max) {
    throw new Error(`Invalid ${field}: must be between ${min} and ${max}`);
  }
  return value;
}

function requireBoolean(value: unknown, field: string): boolean {
  if (typeof value !== 'boolean') {
    throw new Error(`Invalid ${field}: expected boolean`);
  }
  return value;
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

function validateConfig(
  raw: unknown,
  options: { clampBaseBurnToFloor: boolean },
): UserConfig {
  if (!isRecord(raw)) {
    throw new Error('Missing or invalid config object');
  }

  if (typeof raw.startDate !== 'string' || !isValidIsoDate(raw.startDate)) {
    throw new Error('Invalid config.startDate: expected valid YYYY-MM-DD calendar date');
  }

  if (
    typeof raw.activePhaseMode !== 'string' ||
    !VALID_PHASE_MODES.has(raw.activePhaseMode as ActivePhaseMode)
  ) {
    throw new Error('Invalid config.activePhaseMode');
  }

  if (!isRecord(raw.phases)) {
    throw new Error('Missing or invalid config.phases object');
  }
  if (!isRecord(raw.activities)) {
    throw new Error('Missing or invalid config.activities object');
  }
  if (!isRecord(raw.stepTiers)) {
    throw new Error('Missing or invalid config.stepTiers object');
  }

  const startWeightKg = requireNumberInRange(raw.startWeightKg, 'config.startWeightKg', 25, 300);
  const startBodyFatPct = requireNumberInRange(
    raw.startBodyFatPct,
    'config.startBodyFatPct',
    3,
    65,
  );
  const waterDropCapKg = requireNumberInRange(
    raw.waterDropCapKg,
    'config.waterDropCapKg',
    0,
    10,
  );
  const minBaseBurnKcal = computeMinBaseBurnKcal({
    startWeightKg,
    startBodyFatPct,
    waterDropCapKg,
  });
  const parsedBaseBurn = requireNumberInRange(raw.baseBurnKcal, 'config.baseBurnKcal', 800, 6000);
  if (!options.clampBaseBurnToFloor && parsedBaseBurn < minBaseBurnKcal) {
    throw new Error(
      `Base Burn (${parsedBaseBurn} kcal) cannot be below your Katch-McArdle BMR floor (${minBaseBurnKcal} kcal).`,
    );
  }
  const baseBurnKcal = Math.max(minBaseBurnKcal, parsedBaseBurn);

  return {
    startDate: raw.startDate,
    startWeightKg,
    startBodyFatPct,
    targetBodyFatPct: requireNumberInRange(
      raw.targetBodyFatPct,
      'config.targetBodyFatPct',
      3,
      60,
    ),
    startingCalorieDebtKcal: requireNumberInRange(
      raw.startingCalorieDebtKcal,
      'config.startingCalorieDebtKcal',
      0,
      500000,
    ),
    waterDropCapKg,
    baseBurnKcal,
    activePhaseMode: raw.activePhaseMode as ActivePhaseMode,
    phases: {
      sprintDays: requireNumberInRange(
        raw.phases.sprintDays,
        'config.phases.sprintDays',
        0,
        365,
        true,
      ),
      sprintDeficitKcal: requireNumberInRange(
        raw.phases.sprintDeficitKcal,
        'config.phases.sprintDeficitKcal',
        0,
        4000,
      ),
      refeedDays: requireNumberInRange(
        raw.phases.refeedDays,
        'config.phases.refeedDays',
        0,
        365,
        true,
      ),
      refeedDeficitKcal: requireNumberInRange(
        raw.phases.refeedDeficitKcal,
        'config.phases.refeedDeficitKcal',
        -2000,
        2000,
      ),
      moderateDeficitKcal: requireNumberInRange(
        raw.phases.moderateDeficitKcal,
        'config.phases.moderateDeficitKcal',
        0,
        4000,
      ),
    },
    activities: {
      liftedKcal: requireNumberInRange(
        raw.activities.liftedKcal,
        'config.activities.liftedKcal',
        0,
        5000,
      ),
      climbedLightKcal: requireNumberInRange(
        raw.activities.climbedLightKcal,
        'config.activities.climbedLightKcal',
        0,
        5000,
      ),
      climbedHardKcal: requireNumberInRange(
        raw.activities.climbedHardKcal,
        'config.activities.climbedHardKcal',
        0,
        5000,
      ),
      padel15hKcal: requireNumberInRange(
        raw.activities.padel15hKcal,
        'config.activities.padel15hKcal',
        0,
        5000,
      ),
      padel2hKcal: requireNumberInRange(
        raw.activities.padel2hKcal,
        'config.activities.padel2hKcal',
        0,
        5000,
      ),
      padel3hKcal: requireNumberInRange(
        raw.activities.padel3hKcal,
        'config.activities.padel3hKcal',
        0,
        5000,
      ),
    },
    stepTiers: {
      desk: requireNumberInRange(raw.stepTiers.desk, 'config.stepTiers.desk', -1500, 2000),
      normal: requireNumberInRange(raw.stepTiers.normal, 'config.stepTiers.normal', -1500, 2000),
      active: requireNumberInRange(raw.stepTiers.active, 'config.stepTiers.active', -1500, 2000),
      huge: requireNumberInRange(raw.stepTiers.huge, 'config.stepTiers.huge', -1500, 2000),
    },
    proteinTargetGrams: requireNumberInRange(
      raw.proteinTargetGrams,
      'config.proteinTargetGrams',
      0,
      500,
    ),
  };
}

function validateActivities(raw: unknown): ActivitySelection {
  if (!isRecord(raw)) {
    throw new Error('Invalid evening.activities object');
  }
  const lifted = requireBoolean(raw.lifted, 'evening.activities.lifted');
  if (typeof raw.climbed !== 'string' || !VALID_CLIMB.has(raw.climbed as ClimbLevel)) {
    throw new Error('Invalid evening.activities.climbed');
  }
  if (typeof raw.padel !== 'string' || !VALID_PADEL.has(raw.padel as PadelLevel)) {
    throw new Error('Invalid evening.activities.padel');
  }
  return {
    lifted,
    climbed: raw.climbed as ClimbLevel,
    padel: raw.padel as PadelLevel,
  };
}

function validateMorning(raw: unknown): MorningLog {
  if (!isRecord(raw)) {
    throw new Error('Invalid morning log');
  }
  const weightKg = requireNumberInRange(raw.weightKg, 'morning.weightKg', 25, 300);
  const biofeedback = parseRating(raw.biofeedback, 'morning.biofeedback');
  const loggedAt = typeof raw.loggedAt === 'string' ? raw.loggedAt : new Date().toISOString();
  return {
    weightKg,
    biofeedback,
    loggedAt,
  };
}

function validateEvening(raw: unknown): EveningLog {
  if (!isRecord(raw)) {
    throw new Error('Invalid evening log');
  }
  const preMealHunger = parseRating(raw.preMealHunger, 'evening.preMealHunger');
  const lateCravings = requireBoolean(raw.lateCravings, 'evening.lateCravings');
  const intakeKcal = requireNumberInRange(raw.intakeKcal, 'evening.intakeKcal', 0, 15000);
  const activities = validateActivities(raw.activities);

  if (typeof raw.stepTier !== 'string' || !VALID_STEPS.has(raw.stepTier as StepTier)) {
    throw new Error('Invalid evening.stepTier');
  }
  const hitProtein = requireBoolean(raw.hitProtein, 'evening.hitProtein');
  if (
    typeof raw.baseBurnSnapshot !== 'number' ||
    !Number.isFinite(raw.baseBurnSnapshot) ||
    raw.baseBurnSnapshot <= 0 ||
    raw.baseBurnSnapshot > 10000
  ) {
    throw new Error('Invalid evening.baseBurnSnapshot: must be > 0 and <= 10000');
  }
  if (typeof raw.phase !== 'string' || !VALID_PHASES.has(raw.phase as CutPhase)) {
    throw new Error('Invalid evening.phase');
  }
  const closedAt = typeof raw.closedAt === 'string' ? raw.closedAt : new Date().toISOString();

  return {
    preMealHunger,
    lateCravings,
    intakeKcal,
    activities,
    stepTier: raw.stepTier as StepTier,
    hitProtein,
    baseBurnSnapshot: raw.baseBurnSnapshot,
    phase: raw.phase as CutPhase,
    closedAt,
  };
}

function validateEntries(raw: unknown): Record<string, DayEntry> {
  if (!isRecord(raw)) {
    throw new Error('Missing or invalid entries map');
  }
  const entries: Record<string, DayEntry> = {};

  for (const [key, value] of Object.entries(raw)) {
    if (!isValidIsoDate(key)) {
      throw new Error(`Invalid entry date key: ${key}`);
    }
    if (!isRecord(value)) {
      throw new Error(`Invalid entry payload for ${key}`);
    }
    if (value.date !== undefined && value.date !== key) {
      throw new Error(`Mismatched entry date for ${key}`);
    }

    const status = value.status;
    if (status !== 'open' && status !== 'closed') {
      throw new Error(`Invalid entry status for ${key}`);
    }

    const morning = value.morning !== undefined ? validateMorning(value.morning) : undefined;
    const evening = value.evening !== undefined ? validateEvening(value.evening) : undefined;

    if (status === 'closed' && !evening) {
      throw new Error(`Closed entry ${key} is missing evening log`);
    }
    if (status === 'open' && evening !== undefined) {
      throw new Error(`Open entry ${key} cannot include an evening log`);
    }
    if (status === 'open' && !morning) {
      throw new Error(`Open entry ${key} is missing morning log`);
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
  };
}

export function exportAppDataJson(data: AppData): string {
  const payload: AppData = {
    version: data.version ?? APP_DATA_VERSION,
    config: data.config,
    entries: data.entries,
    ...(data.lastBackupAt !== undefined ? { lastBackupAt: data.lastBackupAt } : {}),
  };
  return JSON.stringify(payload, null, 2);
}

function parseAppDataJson(
  raw: string,
  options: { clampBaseBurnToFloor: boolean; rejectLegacyDemo?: boolean },
): AppData {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('Invalid JSON syntax in backup');
  }

  if (!isRecord(parsed)) {
    throw new Error('Backup root must be a JSON object');
  }

  if (options.rejectLegacyDemo && parsed.isDemoData === true) {
    return createFreshAppData();
  }

  const config = validateConfig(parsed.config, options);
  const entries = validateEntries(parsed.entries);

  let lastBackupAt: string | undefined;
  if (parsed.lastBackupAt !== undefined) {
    if (
      typeof parsed.lastBackupAt !== 'string' ||
      !Number.isFinite(Date.parse(parsed.lastBackupAt))
    ) {
      throw new Error('Invalid lastBackupAt timestamp');
    }
    lastBackupAt = parsed.lastBackupAt;
  }

  return {
    version: APP_DATA_VERSION,
    config,
    entries,
    ...(lastBackupAt !== undefined ? { lastBackupAt } : {}),
  };
}

export function importAppDataJson(raw: string): AppData {
  return parseAppDataJson(raw, { clampBaseBurnToFloor: false });
}

/**
 * Returns true when user data (>=3 logged entries) has never been backed up
 * or lastBackupAt is older than 7 days.
 */
export function isBackupOverdue(data: AppData, now: Date = new Date()): boolean {
  if (Object.keys(data.entries).length < 3) {
    return false;
  }
  if (!data.lastBackupAt) {
    return true;
  }
  const lastBackupMs = Date.parse(data.lastBackupAt);
  if (!Number.isFinite(lastBackupMs)) {
    return true;
  }
  return now.getTime() - lastBackupMs > BACKUP_OVERDUE_MS;
}

export function loadAppData(): AppData {
  const storage = getSafeStorage();
  if (!storage) {
    return createFreshAppData();
  }
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) {
      return createFreshAppData();
    }
    return parseAppDataJson(raw, {
      clampBaseBurnToFloor: true,
      rejectLegacyDemo: true,
    });
  } catch {
    return createFreshAppData();
  }
}

export function saveAppData(data: AppData): void {
  const storage = getSafeStorage();
  if (!storage) {
    return;
  }
  try {
    storage.setItem(STORAGE_KEY, exportAppDataJson(data));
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
