// Written by Thomas Conway
// Unit tests for the network layer: which days are asked for, the request URLs, error
// mapping, response validation, and how typed queries become places. fetch is stubbed,
// so nothing here touches the network.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, baselineUrl, dailyUrl, fetchSkyData, getJson, hourlyUrl, lastCompleteDay, trimDaily } from '../../src/lib/api';
import { getPlaceById, looksLikeUkPostcode, parseQuery, pickDefaultPlace, placeContext, rankByHints, searchPlaces, visitorCountry, type Visitor } from '../../src/lib/geo';
import type { Place, RawDaily } from '../../src/lib/types';

const WHITBY: Place = { id: 'om:2634032', name: 'Whitby', lat: 54.48774, lon: -0.61498, tz: 'Europe/London' };

/** Replaces fetch with a function of the URL. */
function stubFetch(handler: (url: string) => { status?: number; body: unknown } | Error): string[] {
  const calls: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string) => {
      calls.push(input);
      const result = handler(input);
      if (result instanceof Error) throw result;
      return new Response(JSON.stringify(result.body), { status: result.status ?? 200 });
    }),
  );
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

// ---- Which days to ask for ----

describe('lastCompleteDay', () => {
  it('is yesterday in the place’s own time zone', () => {
    // 20:00 UTC on 7 December is still the 7th in London, already the 8th in Sydney.
    const now = Date.UTC(2026, 11, 7, 20);
    expect(lastCompleteDay(now, 'Europe/London')).toBe('2026-12-06');
    expect(lastCompleteDay(now, 'Australia/Sydney')).toBe('2026-12-07');
  });

  it('stops at 31 December once the year is over', () => {
    expect(lastCompleteDay(Date.UTC(2027, 2, 1), 'Europe/London')).toBe('2026-12-31');
  });

  it('is null before the year has had a full day', () => {
    expect(lastCompleteDay(Date.UTC(2026, 0, 1, 12), 'Europe/London')).toBeNull();
    expect(lastCompleteDay(Date.UTC(2026, 0, 2, 12), 'Europe/London')).toBe('2026-01-01');
  });
});

// ---- Request URLs ----

describe('archive request URLs', () => {
  it('asks for daily totals on the place’s own calendar, with no key', () => {
    const url = new URL(dailyUrl(WHITBY, '2026-12-06'));
    expect(url.origin + url.pathname).toBe('https://archive-api.open-meteo.com/v1/archive');
    expect(url.searchParams.get('start_date')).toBe('2026-01-01');
    expect(url.searchParams.get('end_date')).toBe('2026-12-06');
    expect(url.searchParams.get('timezone')).toBe('Europe/London');
    expect(url.searchParams.get('daily')).toContain('precipitation_sum');
    expect([...url.searchParams.keys()]).not.toContain('apikey');
  });

  it('asks for hourly cloud in UTC with a day of padding at each end', () => {
    const url = new URL(hourlyUrl(WHITBY, '2026-12-06', '2026-12-08'));
    expect(url.searchParams.get('start_date')).toBe('2025-12-31');
    expect(url.searchParams.get('end_date')).toBe('2026-12-07');
    expect(url.searchParams.get('timezone')).toBe('GMT');
    expect(url.searchParams.get('hourly')).toBe('cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high');
  });

  it('never asks the archive for a date after today', () => {
    // East of Greenwich "yesterday + 1" can be tomorrow in UTC, which the archive rejects.
    const url = new URL(hourlyUrl(WHITBY, '2026-12-07', '2026-12-07'));
    expect(url.searchParams.get('end_date')).toBe('2026-12-07');
  });

  it('asks for five whole years of history', () => {
    const url = new URL(baselineUrl(WHITBY));
    expect(url.searchParams.get('start_date')).toBe('2021-01-01');
    expect(url.searchParams.get('end_date')).toBe('2025-12-31');
  });
});

// ---- Error mapping ----

describe('getJson', () => {
  it('returns parsed JSON on success', async () => {
    stubFetch(() => ({ body: { ok: true } }));
    await expect(getJson('https://example.test')).resolves.toEqual({ ok: true });
  });

  it('maps a network failure to "offline"', async () => {
    stubFetch(() => new TypeError('Failed to fetch'));
    await expect(getJson('https://example.test')).rejects.toMatchObject({ kind: 'offline' });
  });

  it('maps 429 to "rate-limit" and other failures to "server", keeping the reason', async () => {
    stubFetch(() => ({ status: 429, body: {} }));
    await expect(getJson('https://example.test')).rejects.toMatchObject({ kind: 'rate-limit' });
    stubFetch(() => ({ status: 400, body: { error: true, reason: 'end_date is out of allowed range' } }));
    await expect(getJson('https://example.test')).rejects.toMatchObject({ kind: 'server', message: 'end_date is out of allowed range' });
  });
});

// ---- Response handling ----

describe('trimDaily', () => {
  const daily = (precipitation: (number | null)[], light: (number | null)[]): RawDaily => ({
    time: precipitation.map((_, i) => `2026-01-0${i + 1}`),
    temperature_2m_max: precipitation.map(() => 5),
    temperature_2m_min: precipitation.map(() => 1),
    temperature_2m_mean: precipitation.map(() => 3),
    precipitation_sum: precipitation,
    snowfall_sum: precipitation.map(() => 0),
    shortwave_radiation_sum: light,
  });

  it('drops trailing days the archive has not filled in yet', () => {
    const trimmed = trimDaily(daily([1, 0, 2, null, null], [3, 4, 5, 6, null]));
    expect(trimmed.time).toEqual(['2026-01-01', '2026-01-02', '2026-01-03']);
    expect(trimmed.temperature_2m_max).toHaveLength(3);
  });

  it('keeps gaps in the middle and leaves complete data untouched', () => {
    const complete = daily([1, null, 2], [3, 4, 5]);
    expect(trimDaily(complete)).toBe(complete);
  });
});

describe('fetchSkyData', () => {
  const now = Date.UTC(2026, 0, 4, 12);
  const days = ['2026-01-01', '2026-01-02', '2026-01-03'];
  const dailyBody = {
    daily: {
      time: days,
      temperature_2m_max: [5, 6, 7],
      temperature_2m_min: [1, 2, 3],
      temperature_2m_mean: [3, 4, 5],
      precipitation_sum: [0, 1, 2],
      snowfall_sum: [0, 0, 0],
      shortwave_radiation_sum: [1, 2, 3],
    },
  };
  const hourlyBody = { hourly: { time: ['2025-12-31T00:00'], cloud_cover: [50], cloud_cover_low: [10], cloud_cover_mid: [20], cloud_cover_high: [30] } };
  const historyBody = { daily: { time: ['2021-01-01'], temperature_2m_mean: [3], precipitation_sum: [1], shortwave_radiation_sum: [2] } };
  const answer = (url: string) => (url.includes('hourly=') ? hourlyBody : url.includes('start_date=2021') ? historyBody : dailyBody);

  it('makes three requests and reports each step', async () => {
    const calls = stubFetch((url) => ({ body: answer(url) }));
    const steps: string[] = [];
    const data = await fetchSkyData(WHITBY, { nowMs: now, onStep: (step) => steps.push(step) });
    expect(calls).toHaveLength(3);
    expect(steps.sort()).toEqual(['baseline', 'daily', 'hourly']);
    expect(data.daily.time).toEqual(days);
    expect(data.baseline?.time).toEqual(['2021-01-01']);
  });

  it('carries on without history if only that request fails', async () => {
    stubFetch((url) => (url.includes('start_date=2021') ? { status: 500, body: {} } : { body: answer(url) }));
    const data = await fetchSkyData(WHITBY, { nowMs: now });
    expect(data.baseline).toBeUndefined();
    expect(data.daily.time).toHaveLength(3);
  });

  it('skips the history request for a comparison town', async () => {
    const calls = stubFetch((url) => ({ body: answer(url) }));
    await fetchSkyData(WHITBY, { nowMs: now, skipBaseline: true });
    expect(calls).toHaveLength(2);
  });

  it('rejects a response with missing or ragged series', async () => {
    stubFetch((url) => ({ body: url.includes('hourly=') ? { hourly: { time: ['a', 'b'], cloud_cover: [1] } } : answer(url) }));
    await expect(fetchSkyData(WHITBY, { nowMs: now })).rejects.toMatchObject({ kind: 'bad-data' });
  });

  it('refuses politely before the year has a full day', async () => {
    stubFetch((url) => ({ body: answer(url) }));
    await expect(fetchSkyData(WHITBY, { nowMs: Date.UTC(2026, 0, 1, 3) })).rejects.toBeInstanceOf(ApiError);
    await expect(fetchSkyData(WHITBY, { nowMs: Date.UTC(2026, 0, 1, 3) })).rejects.toMatchObject({ kind: 'too-early' });
  });
});

// ---- Geocoding ----

describe('query parsing', () => {
  it('recognises UK postcodes and outward codes, and nothing else', () => {
    for (const query of ['YO21 1DH', 'yo211dh', 'YO21', 'SW1A 1AA', 'M1', 'EC1A']) expect(looksLikeUkPostcode(query), query).toBe(true);
    for (const query of ['Whitby', 'Paris', '90210', 'New York', 'York']) expect(looksLikeUkPostcode(query), query).toBe(false);
  });

  it('splits a typed place into a name and hints', () => {
    expect(parseQuery('Whitby, North Yorkshire')).toEqual({ name: 'Whitby', hints: ['north yorkshire'] });
    expect(parseQuery('  Springfield ,  IL , USA ')).toEqual({ name: 'Springfield', hints: ['il', 'usa'] });
    expect(parseQuery('Paris')).toEqual({ name: 'Paris', hints: [] });
  });

  it('moves results that match the hints to the front, keeping the rest in order', () => {
    const results = [
      { id: 1, name: 'Whitby', latitude: 43.9, longitude: -78.9, country: 'Canada', admin1: 'Ontario' },
      { id: 2, name: 'Whitby', latitude: 54.5, longitude: -0.6, country: 'United Kingdom', admin1: 'England', admin2: 'North Yorkshire' },
      { id: 3, name: 'Whitby', latitude: -41.1, longitude: 174.9, country: 'New Zealand', admin1: 'Wellington' },
    ];
    expect(rankByHints(results, ['north yorkshire']).map((result) => result.id)).toEqual([2, 1, 3]);
    expect(rankByHints(results, []).map((result) => result.id)).toEqual([1, 2, 3]);
    expect(rankByHints(results, ['atlantis']).map((result) => result.id)).toEqual([1, 2, 3]);
  });
});

describe('searchPlaces', () => {
  const geoResult = { id: 2634032, name: 'Whitby', latitude: 54.48774, longitude: -0.61498, timezone: 'Europe/London', country: 'United Kingdom', country_code: 'GB', admin1: 'England', admin2: 'North Yorkshire' };

  it('searches the geocoder by name only and builds places from the answers', async () => {
    const calls = stubFetch(() => ({ body: { results: [geoResult] } }));
    const places = await searchPlaces('Whitby, North Yorkshire');
    expect(new URL(calls[0]).searchParams.get('name')).toBe('Whitby');
    expect(places).toEqual([
      { id: 'om:2634032', name: 'Whitby', admin: 'North Yorkshire', country: 'United Kingdom', countryCode: 'GB', lat: 54.48774, lon: -0.61498, tz: 'Europe/London', elevation: undefined },
    ]);
    expect(placeContext(places[0])).toBe('North Yorkshire, United Kingdom');
  });

  it('returns nothing for an empty answer or a one-letter query, without failing', async () => {
    const calls = stubFetch(() => ({ body: {} }));
    expect(await searchPlaces('Xyzzyville')).toEqual([]);
    expect(await searchPlaces('a')).toEqual([]);
    expect(calls).toHaveLength(1);
  });

  it('sends UK postcodes to postcodes.io', async () => {
    const calls = stubFetch(() => ({ body: { result: { postcode: 'YO21 1DH', latitude: 54.48, longitude: -0.62, parish: 'Whitby', admin_district: 'North Yorkshire' } } }));
    const places = await searchPlaces('yo21 1dh');
    expect(calls[0]).toBe('https://api.postcodes.io/postcodes/YO211DH');
    expect(places[0]).toMatchObject({ id: 'pc:YO211DH', name: 'Whitby', admin: 'YO21 1DH', tz: 'Europe/London' });
  });

  it('falls back to the town search when a postcode-shaped query is not a postcode', async () => {
    const calls = stubFetch((url) => (url.includes('postcodes.io') ? { status: 404, body: {} } : { body: { results: [geoResult] } }));
    const places = await searchPlaces('M1');
    expect(calls).toHaveLength(2);
    expect(places[0].id).toBe('om:2634032');
  });
});

describe('getPlaceById', () => {
  it('resolves geocoder ids and rejects anything malformed without a request', async () => {
    const calls = stubFetch(() => ({ body: { id: 2634032, name: 'Whitby', latitude: 54.5, longitude: -0.6, timezone: 'Europe/London' } }));
    expect((await getPlaceById('om:2634032'))?.name).toBe('Whitby');
    expect(await getPlaceById('om:not-a-number')).toBeNull();
    expect(await getPlaceById('javascript:alert(1)')).toBeNull();
    expect(calls).toHaveLength(1);
  });

  it('treats an unknown id as "not found" rather than an error', async () => {
    stubFetch(() => ({ status: 404, body: { error: true, reason: 'Not found' } }));
    expect(await getPlaceById('om:1')).toBeNull();
  });
});

// ---- The default match when Look up is pressed without choosing a suggestion ----

describe('default place for Look up', () => {
  // Open-Meteo's own order for "Heywood": Australia first, the two UK ones third and fourth.
  const HEYWOOD: Place[] = [
    { id: 'om:2163504', name: 'Heywood', admin: 'Victoria', country: 'Australia', countryCode: 'AU', lat: -38.13, lon: 141.63, tz: 'Australia/Melbourne', population: 1665, featureCode: 'PPL' },
    { id: 'om:7530174', name: 'Heywood', admin: 'Southern Province', country: 'Zambia', countryCode: 'ZM', lat: -15.9, lon: 26.4, tz: 'Africa/Lusaka', featureCode: 'PPL' },
    { id: 'om:11593300', name: 'Heywood', admin: 'Wiltshire', country: 'United Kingdom', countryCode: 'GB', lat: 51.27, lon: -2.18, tz: 'Europe/London', featureCode: 'PPL' },
    { id: 'om:6691235', name: 'Heywood', admin: 'Rochdale', country: 'United Kingdom', countryCode: 'GB', lat: 53.59, lon: -2.22, tz: 'Europe/London', population: 28024, featureCode: 'PPLX' },
    { id: 'om:3373799', name: 'Heywoods', country: 'Barbados', countryCode: 'BB', lat: 13.2, lon: -59.6, tz: 'America/Barbados', featureCode: 'PPL' },
  ];
  const UK = { timeZone: 'Europe/London', languages: ['en-GB'] };
  const picked = (places: Place[], query: string, visitor: Visitor = UK) => {
    const place = pickDefaultPlace(places, query, visitor);
    return place ? [place.name, place.admin] : undefined;
  };

  it('works out the visitor’s country from the time zone, then the language', () => {
    expect(visitorCountry({ timeZone: 'Europe/London' })).toBe('GB');
    expect(visitorCountry({ timeZone: 'GB' })).toBe('GB'); // an old tz alias
    expect(visitorCountry({ timeZone: 'Australia/Melbourne' })).toBe('AU');
    expect(visitorCountry({ timeZone: 'UTC', languages: ['en', 'en-GB'] })).toBe('GB');
    expect(visitorCountry({ timeZone: 'UTC', languages: ['en'] })).toBeUndefined();
  });

  it('picks Heywood, Rochdale for a UK visitor who just presses Look up', () => {
    expect(picked(HEYWOOD, 'Heywood')).toEqual(['Heywood', 'Rochdale']);
    expect(picked(HEYWOOD, 'Heywood', { timeZone: 'UTC', languages: ['en-GB'] })).toEqual(['Heywood', 'Rochdale']);
  });

  it('picks a match in the visitor’s own country when there is one', () => {
    expect(picked(HEYWOOD, 'Heywood', { timeZone: 'Australia/Melbourne' })).toEqual(['Heywood', 'Victoria']);
  });

  it('falls back to the most populous match when no result is in the visitor’s country', () => {
    expect(picked(HEYWOOD, 'Heywood', { timeZone: 'America/New_York', languages: ['en-US'] })).toEqual(['Heywood', 'Rochdale']);
    expect(picked(HEYWOOD, 'Heywood', {})).toEqual(['Heywood', 'Rochdale']);
  });

  it('lets a typed hint beat the visitor’s country', () => {
    expect(picked(HEYWOOD, 'Heywood, Australia')).toEqual(['Heywood', 'Victoria']);
    expect(picked(HEYWOOD, 'Heywood, Wiltshire')).toEqual(['Heywood', 'Wiltshire']);
  });

  it('keeps the geocoder’s order when nothing else separates the results, and copes with none', () => {
    const twins: Place[] = [
      { id: 'om:1', name: 'Springfield', countryCode: 'US', lat: 1, lon: 1, tz: 'America/Chicago' },
      { id: 'om:2', name: 'Springfield', countryCode: 'US', lat: 2, lon: 2, tz: 'America/Chicago' },
    ];
    expect(pickDefaultPlace(twins, 'Springfield', UK)?.id).toBe('om:1');
    expect(pickDefaultPlace([], 'Nowhereville', UK)).toBeUndefined();
  });
});
