// Written by Thomas Conway
// Every tunable number in Overhead lives here, so the story's definitions are easy to audit.

// ---- The year being wrapped ----
export const YEAR = 2026;

// ---- "Compared with usual" baseline: the five previous years ----
// Five years keeps one story to roughly 180 weighted Open-Meteo calls, well inside the free limits.
export const BASELINE_YEARS = [2021, 2022, 2023, 2024, 2025];

// ---- Public, keyless endpoints ----
export const GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1';
export const ARCHIVE_URL = 'https://archive-api.open-meteo.com/v1/archive';
export const POSTCODES_URL = 'https://api.postcodes.io';

// ---- Request behaviour ----
export const REQUEST_TIMEOUT_MS = 25_000;

// ---- Weather definitions ----
/** A day counts as wet at 1 mm or more, the usual climatological threshold. */
export const WET_DAY_MM = 1;
/** The sun has to be this many degrees up before an hour can count as sunshine. */
export const SUNSHINE_MIN_ALTITUDE = 3;
/** How much full high cloud dims the sun. Thin cirrus lets most of it through. */
export const HIGH_CLOUD_DIMMING = 0.3;

// ---- Night definitions ----
/** An hour is "dark" once the sun is below the end of civil twilight. */
export const DARK_SUN_ALTITUDE = -6;
/** A night is "clear" when its dark hours average this much cloud or less. */
export const CLEAR_NIGHT_CLOUD = 0.25;
/** A night needs this many dark hours to be in the running for best night. */
export const MIN_DARK_HOURS = 3;

// ---- Meteor showers ----
/** Published rates assume a perfect rural sky. An ordinary one shows roughly half as many. */
export const ORDINARY_SKY_FACTOR = 0.5;

// ---- Full moon verdicts, from the clearest hour the Moon was up ----
export const MOON_SEEN_OPACITY = 0.3;
export const MOON_GLIMPSED_OPACITY = 0.65;
export const MOON_MIN_ALTITUDE = 5;

// ---- Golden hour verdicts, from the cloud in the last hour before sunset ----
export const GOLDEN_OPACITY = 0.35;
export const HAZY_OPACITY = 0.7;

// ---- The year's story is honest about being unfinished until this many days are in ----
export const DAYS_IN_YEAR = 365;
