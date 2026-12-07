// Written by Thomas Conway
// Stand-ins for the three public APIs, so the browser tests never touch the network.
// Every request the app makes to Open-Meteo or postcodes.io is answered from a fixture
// (the bundled demo data by default), and the test can ask for failures on demand.

import { readFileSync } from 'node:fs';
import type { Page, Route } from '@playwright/test';
import type { SkyData } from '../../src/lib/types';

/** The bundled Whitby data, used as the "live" answer for whichever town the test searches. */
export function demoData(): SkyData {
  return JSON.parse(readFileSync(new URL('../../src/data/demo.json', import.meta.url), 'utf8')) as SkyData;
}

export interface MockOptions {
  /** What the geocoder should find. Defaults to one town built from the fixture. */
  results?: { id: number; name: string; admin1?: string; country?: string; latitude?: number }[];
  /** Fail every weather request with this HTTP status. */
  archiveStatus?: number;
  /** Fail only the five-year history request (the app should carry on without it). */
  failBaseline?: boolean;
  /** Drop the connection on weather requests, as if offline. */
  offline?: boolean;
}

export interface MockLog {
  geocoding: string[];
  archive: string[];
}

const json = (route: Route, body: unknown, status = 200) =>
  route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });

/** Installs the mocks on a page and returns a log of the requests they answered. */
export async function mockApis(page: Page, data: SkyData = demoData(), options: MockOptions = {}): Promise<MockLog> {
  const log: MockLog = { geocoding: [], archive: [] };
  const results = options.results ?? [{ id: 2634032, name: data.place.name, admin1: 'England', country: data.place.country ?? 'United Kingdom' }];
  const geo = (result: (typeof results)[number]) => ({
    id: result.id,
    name: result.name,
    latitude: result.latitude ?? data.place.lat,
    longitude: data.place.lon,
    elevation: 20,
    timezone: data.place.tz,
    country: result.country,
    country_code: data.place.countryCode ?? 'GB',
    admin1: result.admin1,
  });

  // ---- Geocoder: search by name, and look up by id for shared links ----
  await page.route('https://geocoding-api.open-meteo.com/**', (route) => {
    const url = new URL(route.request().url());
    log.geocoding.push(url.pathname + url.search);
    if (url.pathname.endsWith('/search')) {
      const name = (url.searchParams.get('name') ?? '').toLowerCase();
      // "Nowhereville" finds nothing, so the not-found message can be tested.
      if (name.startsWith('nowhere')) return json(route, {});
      // Towns whose names start with what was typed come first, as the real geocoder would rank them.
      const matching = results.filter((result) => result.name.toLowerCase().startsWith(name));
      return json(route, { results: (matching.length > 0 ? matching : results).map(geo) });
    }
    const id = Number(url.searchParams.get('id'));
    const match = results.find((result) => result.id === id);
    return match ? json(route, geo(match)) : json(route, { error: true, reason: 'Not found' }, 404);
  });

  // ---- Weather archive: daily, hourly and five-year history, told apart by their parameters ----
  await page.route('https://archive-api.open-meteo.com/**', (route) => {
    const url = new URL(route.request().url());
    log.archive.push(url.search);
    if (options.offline) return route.abort('internetdisconnected');
    if (options.archiveStatus) return json(route, { error: true, reason: 'Mocked failure' }, options.archiveStatus);
    if (url.searchParams.has('hourly')) return json(route, { hourly: data.hourly });
    const isHistory = (url.searchParams.get('start_date') ?? '') < '2026-01-01';
    if (isHistory) {
      if (options.failBaseline || !data.baseline) return json(route, { error: true, reason: 'Mocked failure' }, 500);
      return json(route, { daily: data.baseline });
    }
    return json(route, { daily: data.daily });
  });

  // ---- UK postcodes: one known outward code, everything else unknown ----
  await page.route('https://api.postcodes.io/**', (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/outcodes/YO21') {
      return json(route, { status: 200, result: { outcode: 'YO21', latitude: data.place.lat, longitude: data.place.lon, admin_district: ['North Yorkshire'], country: ['England'] } });
    }
    return json(route, { status: 404, error: 'Invalid postcode' }, 404);
  });

  return log;
}
