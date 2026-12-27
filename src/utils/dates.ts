const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

const MS_PER_DAY = 86_400_000;

function parseIsoParts(isoDate: string): [number, number, number] | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  // Verify real calendar date via UTC roundtrip (rejects e.g. 2026-02-31, 2026-04-31)
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() + 1 !== month ||
    dt.getUTCDate() !== day
  ) {
    return null;
  }
  return [year, month, day];
}

/**
 * Returns true if isoDate is a valid real calendar date formatted strictly as YYYY-MM-DD.
 */
export function isValidIsoDate(isoDate: string): boolean {
  return parseIsoParts(isoDate) !== null;
}

function formatUtcIso(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Returns the local calendar date as YYYY-MM-DD (never UTC-shifted).
 */
export function getLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Returns today's local calendar date as YYYY-MM-DD (never UTC-shifted).
 */
export function getTodayIso(): string {
  return getLocalDateKey();
}

/**
 * Returns true during local late-night hours 00:00–03:59 so late OMAD dinners
 * can default to closing yesterday instead of accidentally logging to the new day.
 */
export function isLateNightWindow(date: Date = new Date()): boolean {
  const hour = date.getHours();
  return hour >= 0 && hour < 4;
}

/**
 * Adds a whole number of calendar days to an ISO YYYY-MM-DD date string.
 * Uses UTC calendar arithmetic so DST transitions never shift dates.
 */
export function addDays(isoDate: string, deltaDays: number): string {
  const parts = parseIsoParts(isoDate);
  if (!parts) return isoDate;
  const [y, m, d] = parts;
  const dt = new Date(Date.UTC(y, m - 1, d + Math.trunc(deltaDays)));
  return formatUtcIso(dt);
}

/**
 * Whole calendar days between startIso and endIso (endIso - startIso).
 */
export function daysBetween(startIso: string, endIso: string): number {
  const startParts = parseIsoParts(startIso);
  const endParts = parseIsoParts(endIso);
  if (!startParts || !endParts) return 0;
  const startMs = Date.UTC(startParts[0], startParts[1] - 1, startParts[2]);
  const endMs = Date.UTC(endParts[0], endParts[1] - 1, endParts[2]);
  return Math.round((endMs - startMs) / MS_PER_DAY);
}

/**
 * Formats YYYY-MM-DD as "Dec 27".
 */
export function formatShortDate(isoDate: string): string {
  const parts = parseIsoParts(isoDate);
  if (!parts) return isoDate;
  const [, month, day] = parts;
  return `${MONTHS_SHORT[month - 1]} ${day}`;
}

/**
 * Formats YYYY-MM-DD as "Sun, Dec 27".
 */
export function formatMediumDate(isoDate: string): string {
  const parts = parseIsoParts(isoDate);
  if (!parts) return isoDate;
  const [year, month, day] = parts;
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return `${WEEKDAYS_SHORT[weekday]}, ${MONTHS_SHORT[month - 1]} ${day}`;
}
