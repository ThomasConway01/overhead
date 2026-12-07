// Written by Thomas Conway
// Builds src/data/famous.json: this year's daily sunshine hours for nine famous places, worked
// out from real archive data with the same sunshine model the app uses for your own town.
// Baking them in keeps a story to a handful of API calls. Run with `npm run data:famous`.

import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { getJson, lastCompleteDay } from '../src/lib/api';
import { ARCHIVE_URL, YEAR } from '../src/lib/config';
import { buildHourGrid, sunHoursBetween } from '../src/lib/sky';
import { DAY_MS, addDays, daysBetween, localMidnightUtc } from '../src/lib/time';
import type { RawHourly } from '../src/lib/types';

const OUTPUT = fileURLToPath(new URL('../src/data/famous.json', import.meta.url));

// ---- The line-up, chosen to span the gloomy-to-glorious range ----
const PLACES = [
  { name: 'Reykjavík', lat: 64.1466, lon: -21.9426, tz: 'Atlantic/Reykjavik' },
  { name: 'Seattle', lat: 47.6062, lon: -122.3321, tz: 'America/Los_Angeles' },
  { name: 'London', lat: 51.5072, lon: -0.1276, tz: 'Europe/London' },
  { name: 'Paris', lat: 48.8566, lon: 2.3522, tz: 'Europe/Paris' },
  { name: 'New York', lat: 40.7128, lon: -74.006, tz: 'America/New_York' },
  { name: 'Tokyo', lat: 35.6762, lon: 139.6503, tz: 'Asia/Tokyo' },
  { name: 'Sydney', lat: -33.8688, lon: 151.2093, tz: 'Australia/Sydney' },
  { name: 'Los Angeles', lat: 34.0522, lon: -118.2437, tz: 'America/Los_Angeles' },
  { name: 'Cairo', lat: 30.0444, lon: 31.2357, tz: 'Africa/Cairo' },
];

async function main() {
  // ---- Use the last day that is complete everywhere on the list ----
  const now = Date.now();
  const ends = PLACES.map((place) => lastCompleteDay(now, place.tz)).filter((end): end is string => end !== null);
  if (ends.length !== PLACES.length) throw new Error(`${YEAR} has not started everywhere yet.`);
  const end = ends.sort()[0];
  const dayCount = daysBetween(`${YEAR}-01-01`, end) + 1;

  // ---- One request for all nine places: hourly cloud layers in UTC ----
  const query = new URLSearchParams({
    latitude: PLACES.map((place) => place.lat).join(','),
    longitude: PLACES.map((place) => place.lon).join(','),
    start_date: `${YEAR - 1}-12-31`,
    end_date: [addDays(end, 1), new Date(now).toISOString().slice(0, 10)].sort()[0],
    hourly: 'cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high',
    timezone: 'GMT',
  });
  const responses = await getJson<{ hourly: RawHourly }[]>(`${ARCHIVE_URL}?${query.toString()}`);
  if (responses.length !== PLACES.length) throw new Error('The archive returned the wrong number of places.');

  // ---- Sunshine hours for every local day, place by place ----
  const places = PLACES.map((place, index) => {
    const grid = buildHourGrid(responses[index].hourly, place);
    const sun: number[] = [];
    for (let day = 0; day < dayCount; day++) {
      const startMs = localMidnightUtc(addDays(`${YEAR}-01-01`, day), place.tz);
      sun.push(Number(sunHoursBetween(grid, startMs, startMs + DAY_MS).sun.toFixed(2)));
    }
    const total = sun.reduce((a, b) => a + b, 0);
    console.log(`${place.name.padEnd(12)} ${total.toFixed(0)} h`);
    return { name: place.name, lat: place.lat, lon: place.lon, sun };
  });

  // ---- Write ----
  writeFileSync(OUTPUT, JSON.stringify({ end, places }));
  console.log(`Wrote ${dayCount} days (to ${end}) for ${places.length} places to ${OUTPUT}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
