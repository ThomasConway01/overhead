// Written by Thomas Conway
// Regenerates src/lib/tz-country.ts from the system tz database
// (/usr/share/zoneinfo/zone1970.tab, zone.tab and tzdata.zi). Run it only if the tz data changes.
//
//   npx tsx scripts/build-tz-countries.ts

import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const dir = '/usr/share/zoneinfo';
const zoneCountry = new Map<string, string>();
for (const file of ['zone1970.tab', 'zone.tab']) {
  const path = `${dir}/${file}`;
  if (!existsSync(path)) continue;
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    if (!line || line.startsWith('#')) continue;
    const [countries, , zone] = line.split('\t');
    if (zone && !zoneCountry.has(zone)) zoneCountry.set(zone, countries.split(',')[0]);
  }
}
const links = new Map<string, string>();
for (const line of readFileSync(`${dir}/tzdata.zi`, 'utf8').split('\n')) {
  if (line.startsWith('L ')) {
    const [, target, alias] = line.trim().split(/\s+/);
    links.set(alias, target);
  }
}
for (const [alias, target] of links) {
  let current = target;
  const seen = new Set<string>();
  while (links.has(current) && !seen.has(current)) {
    seen.add(current);
    current = links.get(current)!;
  }
  if (!zoneCountry.has(alias) && zoneCountry.has(current)) zoneCountry.set(alias, zoneCountry.get(current)!);
}
const header = readFileSync('src/lib/tz-country.ts', 'utf8').split('export const')[0];
const body = [...zoneCountry.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([z, c]) => `  '${z}': '${c}',`).join('\n');
writeFileSync('src/lib/tz-country.ts', `${header}export const TZ_COUNTRY: Readonly<Record<string, string>> = {\n${body}\n};\n`);
console.log(`Wrote ${zoneCountry.size} time zones.`);
