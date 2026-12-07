// Written by Thomas Conway
// One-off data build: writes src/data/stars.json, the compact star catalogue behind the
// "clearest night" sky chart. Source: the d3-celestial data files (BSD-3-Clause, Olaf Frohn),
// which are derived from the Hipparcos catalogue. Run with `npm run data:stars`.

import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const SOURCE = 'https://cdn.jsdelivr.net/npm/d3-celestial@0.7.35/data';
const OUTPUT = fileURLToPath(new URL('../src/data/stars.json', import.meta.url));

/** Faintest star to keep. 4.6 is roughly what a suburban sky shows on a good night. */
const MAGNITUDE_LIMIT = 4.6;

/** Stars the story refers to by name, to label on the chart or to recognise star patterns. */
const NAMED = [
  'Sirius', 'Canopus', 'Arcturus', 'Vega', 'Capella', 'Rigel', 'Procyon', 'Betelgeuse', 'Achernar',
  'Altair', 'Aldebaran', 'Antares', 'Spica', 'Pollux', 'Fomalhaut', 'Deneb', 'Regulus', 'Polaris',
  'Acrux', 'Rigil Kentaurus', 'Dubhe', 'Alkaid', 'Alnilam', 'Shedar', 'Alcyone',
];

interface StarFeature {
  id: number;
  properties: { mag: number };
  geometry: { coordinates: [number, number] };
}
interface LineFeature {
  id: string;
  geometry: { coordinates: [number, number][][] };
}

async function load<T>(file: string): Promise<T> {
  const response = await fetch(`${SOURCE}/${file}`);
  if (!response.ok) throw new Error(`${file}: HTTP ${response.status}`);
  return (await response.json()) as T;
}

const round = (value: number, places: number) => Number(value.toFixed(places));
/** The source stores right ascension as a longitude from -180 to 180; make it 0 to 360. */
const ra = (longitude: number) => round((longitude + 360) % 360, 2);

async function main() {
  // ---- Fetch the three source files ----
  const [stars, names, lines] = await Promise.all([
    load<{ features: StarFeature[] }>('stars.6.json'),
    load<Record<string, { name: string }>>('starnames.json'),
    load<{ features: LineFeature[] }>('constellations.lines.json'),
  ]);

  // ---- Stars: flat [ra, dec, magnitude] triples, brightest first ----
  const kept = stars.features
    .filter((star) => star.properties.mag <= MAGNITUDE_LIMIT)
    .sort((a, b) => a.properties.mag - b.properties.mag);
  const flatStars: number[] = [];
  for (const star of kept) {
    const [longitude, latitude] = star.geometry.coordinates;
    flatStars.push(ra(longitude), round(latitude, 2), round(star.properties.mag, 1));
  }

  // ---- Named stars: name to [ra, dec] ----
  const named: Record<string, [number, number]> = {};
  for (const star of stars.features) {
    const name = names[String(star.id)]?.name;
    if (name && NAMED.includes(name) && !named[name]) {
      named[name] = [ra(star.geometry.coordinates[0]), round(star.geometry.coordinates[1], 2)];
    }
  }
  const missing = NAMED.filter((name) => !named[name]);
  if (missing.length) throw new Error(`Named stars not found: ${missing.join(', ')}`);

  // ---- Constellation stick figures: each line is a flat [ra, dec, ra, dec, ...] run ----
  const flatLines: number[][] = [];
  for (const constellation of lines.features) {
    for (const line of constellation.geometry.coordinates) {
      flatLines.push(line.flatMap(([longitude, latitude]) => [ra(longitude), round(latitude, 2)]));
    }
  }

  // ---- Write ----
  writeFileSync(OUTPUT, JSON.stringify({ stars: flatStars, named, lines: flatLines }));
  console.log(`Wrote ${kept.length} stars, ${flatLines.length} lines, ${Object.keys(named).length} names to ${OUTPUT}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
