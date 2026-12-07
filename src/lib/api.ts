// Written by Thomas Conway
// Talks to the Open-Meteo archive: builds the request URLs, fetches with a timeout,
// turns every failure into a typed ApiError, and validates what comes back.

import { ARCHIVE_URL, BASELINE_YEARS, REQUEST_TIMEOUT_MS, YEAR } from './config';
import { addDays, localDateOf } from './time';
import type { Place, RawBaseline, RawDaily, RawHourly, SkyData } from './types';

// ---- Errors the UI knows how to explain ----

export type ApiErrorKind = 'offline' | 'timeout' | 'rate-limit' | 'server' | 'bad-data' | 'too-early';

export class ApiError extends Error {
  constructor(
    public kind: ApiErrorKind,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

// ---- One JSON GET with a timeout and error mapping ----

export async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  // Abort on whichever comes first: our timeout or the caller cancelling.
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, REQUEST_TIMEOUT_MS);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort);

  try {
    let response: Response;
    try {
      response = await fetch(url, { signal: controller.signal });
    } catch (error) {
      if (timedOut) throw new ApiError('timeout', 'The request took too long.');
      if (signal?.aborted) throw error;
      throw new ApiError('offline', 'Could not reach the server.');
    }

    if (response.status === 429) throw new ApiError('rate-limit', 'Too many requests.');
    if (!response.ok) {
      // Open-Meteo explains its 400s in a JSON body; keep the reason for the console.
      const reason = await response
        .json()
        .then((body: { reason?: string }) => body.reason)
        .catch(() => undefined);
      throw new ApiError('server', reason ?? `The server answered ${response.status}.`);
    }

    try {
      return (await response.json()) as T;
    } catch {
      throw new ApiError('bad-data', 'The server sent something unreadable.');
    }
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

// ---- Which days to ask for ----

/**
 * The last complete local day to include: yesterday in the place's time zone,
 * capped at 31 December of the story year. Returns null before the year has a full day.
 */
export function lastCompleteDay(nowMs: number, tz: string, year = YEAR): string | null {
  const yesterday = addDays(localDateOf(nowMs, tz), -1);
  if (yesterday < `${year}-01-01`) return null;
  return yesterday > `${year}-12-31` ? `${year}-12-31` : yesterday;
}

// ---- Request URLs (exported so the tests and the demo-capture script use the same ones) ----

function archiveUrl(place: Pick<Place, 'lat' | 'lon'>, params: Record<string, string>): string {
  const query = new URLSearchParams({
    latitude: place.lat.toFixed(4),
    longitude: place.lon.toFixed(4),
    ...params,
  });
  return `${ARCHIVE_URL}?${query.toString()}`;
}

export const DAILY_VARS =
  'temperature_2m_max,temperature_2m_min,temperature_2m_mean,precipitation_sum,snowfall_sum,shortwave_radiation_sum';
export const HOURLY_VARS = 'cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high';
export const BASELINE_VARS = 'temperature_2m_mean,precipitation_sum,shortwave_radiation_sum';

/** Daily totals for the story year, on the place's own calendar. */
export function dailyUrl(place: Place, end: string, year = YEAR): string {
  return archiveUrl(place, {
    start_date: `${year}-01-01`,
    end_date: end,
    daily: DAILY_VARS,
    timezone: place.tz,
  });
}

/**
 * Hourly cloud in UTC. It starts a day early and ends a day late so that every
 * local day is fully covered whichever side of Greenwich the place is on.
 * The archive refuses dates after today (UTC), so the end is capped at `latest`.
 */
export function hourlyUrl(place: Pick<Place, 'lat' | 'lon'>, end: string, latest?: string, year = YEAR): string {
  const dayAfter = addDays(end, 1);
  return archiveUrl(place, {
    start_date: `${year - 1}-12-31`,
    end_date: latest && latest < dayAfter ? latest : dayAfter,
    hourly: HOURLY_VARS,
    timezone: 'GMT',
  });
}

/** Daily totals for the baseline years, for the "compared with usual" beat. */
export function baselineUrl(place: Place): string {
  return archiveUrl(place, {
    start_date: `${BASELINE_YEARS[0]}-01-01`,
    end_date: `${BASELINE_YEARS[BASELINE_YEARS.length - 1]}-12-31`,
    daily: BASELINE_VARS,
    timezone: place.tz,
  });
}

// ---- Response validation ----

/** Checks a response block has a time axis and every expected series at the same length. */
function requireSeries<T extends { time: string[] }>(block: unknown, keys: string[], what: string): T {
  const record = block as Record<string, unknown> | undefined;
  const time = record?.time;
  if (!Array.isArray(time) || time.length === 0) {
    throw new ApiError('bad-data', `The archive returned no ${what} data.`);
  }
  for (const key of keys) {
    const series = record?.[key];
    if (!Array.isArray(series) || series.length !== time.length) {
      throw new ApiError('bad-data', `The archive's ${what} data is incomplete.`);
    }
  }
  return record as unknown as T;
}

/**
 * The newest days in the archive can still be empty. Drop trailing days that have
 * no rain or light figure yet, so the story only covers days that really exist.
 */
export function trimDaily(daily: RawDaily): RawDaily {
  let length = daily.time.length;
  while (
    length > 0 &&
    (daily.precipitation_sum[length - 1] == null || daily.shortwave_radiation_sum[length - 1] == null)
  ) {
    length--;
  }
  if (length === daily.time.length) return daily;
  const trimmed = {} as Record<string, unknown[]>;
  for (const [key, series] of Object.entries(daily)) trimmed[key] = (series as unknown[]).slice(0, length);
  return trimmed as unknown as RawDaily;
}

// ---- The whole fetch for one place ----

export interface FetchOptions {
  nowMs?: number;
  signal?: AbortSignal;
  /** Skip the five-year history (used for the friend's town in a comparison). */
  skipBaseline?: boolean;
  /** Called as each of the requests lands, for the loading screen. */
  onStep?: (step: 'daily' | 'hourly' | 'baseline') => void;
}

export async function fetchSkyData(place: Place, options: FetchOptions = {}): Promise<SkyData> {
  const nowMs = options.nowMs ?? Date.now();
  const end = lastCompleteDay(nowMs, place.tz);
  if (!end) throw new ApiError('too-early', `${YEAR} has not had a full day yet.`);
  const utcToday = new Date(nowMs).toISOString().slice(0, 10);

  // The two essential requests run together; the history request is allowed to fail quietly.
  const dailyRequest = getJson<{ daily?: unknown }>(dailyUrl(place, end), options.signal).then((json) => {
    options.onStep?.('daily');
    return trimDaily(requireSeries<RawDaily>(json.daily, DAILY_VARS.split(','), 'daily'));
  });
  const hourlyRequest = getJson<{ hourly?: unknown }>(hourlyUrl(place, end, utcToday), options.signal).then((json) => {
    options.onStep?.('hourly');
    return requireSeries<RawHourly>(json.hourly, HOURLY_VARS.split(','), 'hourly');
  });
  const baselineRequest: Promise<RawBaseline | undefined> = options.skipBaseline
    ? Promise.resolve(undefined)
    : getJson<{ daily?: unknown }>(baselineUrl(place), options.signal)
        .then((json) => requireSeries<RawBaseline>(json.daily, BASELINE_VARS.split(','), 'history'))
        .catch((error) => {
          if (options.signal?.aborted) throw error;
          return undefined;
        })
        .finally(() => options.onStep?.('baseline'));

  const [daily, hourly, baseline] = await Promise.all([dailyRequest, hourlyRequest, baselineRequest]);
  if (daily.time.length === 0) throw new ApiError('bad-data', 'The archive has no days for this place yet.');

  return { place, daily, hourly, baseline };
}
