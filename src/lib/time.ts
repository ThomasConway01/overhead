// Written by Thomas Conway
// Date and time helpers. Calendar dates are ISO strings (YYYY-MM-DD) in the place's own time zone;
// instants are UTC milliseconds. Keeping the two apart is what makes daylight saving painless.

export const HOUR_MS = 3_600_000;
export const DAY_MS = 86_400_000;

// ---- ISO calendar-date arithmetic (time-zone free) ----

/** Builds an ISO date from numeric parts. Month is 1 to 12. */
export function isoDate(year: number, month: number, day: number): string {
  return new Date(Date.UTC(year, month - 1, day)).toISOString().slice(0, 10);
}

/** UTC milliseconds at 00:00 UTC on an ISO date. Used for date arithmetic only. */
export function isoToUtcMs(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

/** Adds (or subtracts) whole days to an ISO date. */
export function addDays(iso: string, days: number): string {
  return new Date(isoToUtcMs(iso) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Whole days from one ISO date to another. Positive when `to` is later. */
export function daysBetween(from: string, to: string): number {
  return Math.round((isoToUtcMs(to) - isoToUtcMs(from)) / DAY_MS);
}

/** Month number (1 to 12) of an ISO date. */
export function monthOf(iso: string): number {
  return Number(iso.slice(5, 7));
}

// ---- Time-zone offsets, via the browser's own tz database ----

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(tz: string): Intl.DateTimeFormat {
  let formatter = formatterCache.get(tz);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatterCache.set(tz, formatter);
  }
  return formatter;
}

/** Offset of a time zone at a given instant, in milliseconds. Local time = UTC + offset. */
export function tzOffsetMs(utcMs: number, tz: string): number {
  const parts: Record<string, number> = {};
  for (const part of partsFormatter(tz).formatToParts(new Date(utcMs))) {
    if (part.type !== 'literal') parts[part.type] = Number(part.value);
  }
  const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
  return asUtc - Math.floor(utcMs / 1000) * 1000;
}

/** The instant (UTC ms) at which a local calendar date begins in a time zone. */
export function localMidnightUtc(iso: string, tz: string): number {
  const naive = isoToUtcMs(iso);
  // Two passes settle the answer even when midnight falls next to a clock change.
  let guess = naive - tzOffsetMs(naive, tz);
  guess = naive - tzOffsetMs(guess, tz);
  return guess;
}

/** The local calendar date (ISO) of an instant in a time zone. */
export function localDateOf(utcMs: number, tz: string): string {
  return new Date(utcMs + tzOffsetMs(utcMs, tz)).toISOString().slice(0, 10);
}

/** Local clock time as fractional hours (0 to 24) of an instant in a time zone. */
export function localHourOf(utcMs: number, tz: string): number {
  const local = utcMs + tzOffsetMs(utcMs, tz);
  return (((local % DAY_MS) + DAY_MS) % DAY_MS) / HOUR_MS;
}

/** Checks a time-zone name is one this browser knows, falling back to UTC if not. */
export function safeTimeZone(tz: string | undefined): string {
  if (!tz) return 'UTC';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return tz;
  } catch {
    return 'UTC';
  }
}

// ---- Display formatting (day-month order, 24-hour clock) ----

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** Full month name for a month number (1 to 12). */
export function monthName(month: number): string {
  return MONTHS[month - 1];
}

/** "14 February" */
export function formatDate(iso: string): string {
  return `${Number(iso.slice(8, 10))} ${MONTHS[monthOf(iso) - 1]}`;
}

/** "14 Feb" */
export function formatDateShort(iso: string): string {
  return `${Number(iso.slice(8, 10))} ${MONTHS[monthOf(iso) - 1].slice(0, 3)}`;
}

/** "Saturday 14 February" */
export function formatDateLong(iso: string): string {
  return `${WEEKDAYS[new Date(isoToUtcMs(iso)).getUTCDay()]} ${formatDate(iso)}`;
}

/** "07:31", on the place's own clock. */
export function formatTime(utcMs: number, tz: string): string {
  // Round to the nearest minute first so 07:30:59 reads as 07:31.
  const hours = localHourOf(Math.round(utcMs / 60_000) * 60_000, tz);
  const h = Math.floor(hours);
  const m = Math.round((hours - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** "17h 04m" from fractional hours. */
export function formatDuration(hours: number): string {
  const totalMinutes = Math.round(hours * 60);
  return `${Math.floor(totalMinutes / 60)}h ${String(totalMinutes % 60).padStart(2, '0')}m`;
}

/** "1 Jan to 6 Dec" style range label. */
export function formatRange(start: string, end: string): string {
  return `${formatDateShort(start)} to ${formatDateShort(end)}`;
}
