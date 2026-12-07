// Written by Thomas Conway
// Number and word formatting for the story's copy.

// ---- Numbers ----

const grouped = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 });

/** "1,765" */
export function whole(value: number): string {
  return grouped.format(Math.round(value));
}

/** "20.7" (one decimal, with thousands separators). */
export function oneDecimal(value: number): string {
  return new Intl.NumberFormat('en-GB', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value);
}

/** "41%" from a 0 to 1 share. */
export function percent(share: number): string {
  return `${Math.round(share * 100)}%`;
}

/** Rounds to the nearest 5, for estimates that should not look more exact than they are. */
export function roundToFive(value: number): number {
  return Math.max(5, Math.round(value / 5) * 5);
}

// ---- Words ----

const SMALL_NUMBERS = [
  'zero', 'one', 'two', 'three', 'four', 'five', 'six',
  'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen',
];

/** "three" for small counts, digits otherwise. */
export function spelled(count: number): string {
  return SMALL_NUMBERS[count] ?? String(count);
}

/** Capitalises the first letter. */
export function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "1 night" / "2 nights" */
export function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return `${whole(count)} ${count === 1 ? singular : pluralForm}`;
}

/** "2nd", "3rd", "11th" */
export function ordinal(value: number): string {
  const tens = value % 100;
  if (tens >= 11 && tens <= 13) return `${value}th`;
  return `${value}${['th', 'st', 'nd', 'rd'][value % 10] ?? 'th'}`;
}

/** "Jupiter, Saturn and the Plough" */
export function listOf(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

// ---- Coordinates ----

/** "54.49°N 0.61°W" */
export function coordinates(lat: number, lon: number): string {
  const northSouth = `${Math.abs(lat).toFixed(2)}°${lat >= 0 ? 'N' : 'S'}`;
  const eastWest = `${Math.abs(lon).toFixed(2)}°${lon >= 0 ? 'E' : 'W'}`;
  return `${northSouth} ${eastWest}`;
}

/** Sixteen-point compass word for an azimuth in degrees ("south-west"). */
export function compass(azimuth: number): string {
  const points = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
  return points[Math.round((((azimuth % 360) + 360) % 360) / 45) % 8];
}
