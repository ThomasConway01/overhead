// Written by Thomas Conway
// Captures the bundled demo town: real archive data for Whitby, North Yorkshire, saved to
// src/data/demo.json so the demo works with no network at all. It goes through exactly the
// same fetch code as the live app. Run with `npm run data:demo` to refresh it.

import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { fetchSkyData } from '../src/lib/api';
import type { Place } from '../src/lib/types';

const OUTPUT = fileURLToPath(new URL('../src/data/demo.json', import.meta.url));

// ---- The demo town ----
const WHITBY: Place = {
  id: 'demo',
  name: 'Whitby',
  admin: 'North Yorkshire',
  country: 'United Kingdom',
  countryCode: 'GB',
  lat: 54.48774,
  lon: -0.61498,
  tz: 'Europe/London',
  elevation: 14,
};

async function main() {
  // ---- Fetch through the app's own code path ----
  const data = await fetchSkyData(WHITBY);
  if (!data.baseline) throw new Error('The history request failed; not saving a demo without it.');

  // ---- Save, flagged as the bundled copy ----
  writeFileSync(OUTPUT, JSON.stringify({ ...data, demo: true }));
  const last = data.daily.time[data.daily.time.length - 1];
  console.log(`Saved ${data.daily.time.length} days (to ${last}) and ${data.hourly.time.length} hours to ${OUTPUT}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
