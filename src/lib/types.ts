// Written by Thomas Conway
// Shared data shapes: what comes back from the APIs, and the Story that the slides are drawn from.

// ---- A place on Earth ----
export interface Place {
  /** Stable id used in share links: "om:<geonames id>", "pc:<postcode>" or "demo". */
  id: string;
  name: string;
  /** Region or county, when known. */
  admin?: string;
  country?: string;
  countryCode?: string;
  lat: number;
  lon: number;
  /** IANA time zone, e.g. "Europe/London". */
  tz: string;
  elevation?: number;
  /** Population, when the geocoder knows it. Used only to choose a default match. */
  population?: number;
  /** GeoNames feature code, e.g. "PPL" for a town or "MT" for a mountain. */
  featureCode?: string;
}

// ---- Raw weather, as returned by Open-Meteo (nulls mark gaps) ----
export interface RawDaily {
  time: string[];
  temperature_2m_max: (number | null)[];
  temperature_2m_min: (number | null)[];
  temperature_2m_mean: (number | null)[];
  precipitation_sum: (number | null)[];
  snowfall_sum: (number | null)[];
  shortwave_radiation_sum: (number | null)[];
}

export interface RawHourly {
  /** UTC timestamps, "YYYY-MM-DDTHH:00". */
  time: string[];
  cloud_cover: (number | null)[];
  cloud_cover_low: (number | null)[];
  cloud_cover_mid: (number | null)[];
  cloud_cover_high: (number | null)[];
}

export interface RawBaseline {
  time: string[];
  temperature_2m_mean: (number | null)[];
  precipitation_sum: (number | null)[];
  shortwave_radiation_sum: (number | null)[];
}

/** Everything fetched for one place. This is also the shape of the bundled demo file. */
export interface SkyData {
  place: Place;
  daily: RawDaily;
  hourly: RawHourly;
  /** Missing when the history request failed; the story simply skips that beat. */
  baseline?: RawBaseline;
  /** True for the bundled copy, so the UI can say so. */
  demo?: boolean;
}

// ---- The computed story ----

export type GoldenVerdict = 'golden' | 'hazy' | 'clouded' | 'none';

export interface DayInfo {
  date: string;
  /** Instant the local day starts. */
  startMs: number;
  sunrise: number | null;
  sunset: number | null;
  dayLengthH: number;
  /** False for days of the year that have not happened yet. */
  observed: boolean;
  // Weather fields exist only on observed days.
  sunHours: number;
  /** Share of the day's usable daylight that was sunny, 0 to 1. */
  sunFraction: number;
  precip: number;
  snow: number;
  /** Solar energy reaching the ground, kWh per square metre. */
  light: number;
  tMax: number;
  tMin: number;
  tMean: number;
  golden: GoldenVerdict;
}

export interface NightInfo {
  /** Local date of the evening the night began. */
  date: string;
  darkHours: number;
  /** Mean total cloud over the dark hours, 0 to 1. */
  meanCloud: number;
  /** Lit fraction of the Moon at the middle of the night. */
  moonIllum: number;
  /** Share of the dark hours with the Moon above the horizon. */
  moonUpShare: number;
  /** Stargazing score, 0 to 1: clear, dark and long wins. */
  score: number;
  clear: boolean;
  /** Middle of the dark window. */
  midMs: number;
}

export type MoonVerdict = 'seen' | 'glimpsed' | 'clouded' | 'below' | 'upcoming';

export interface FullMoon {
  ms: number;
  /** Local date of the night the Moon was at its fullest. */
  nightDate: string;
  name: string;
  verdict: MoonVerdict;
  /** Clearest hour while the Moon was up, as cloud opacity 0 to 1. */
  bestOpacity: number | null;
  /** A lunar eclipse on this full moon that happened above this horizon. */
  eclipse: { kind: 'partial' | 'total'; obscuration: number; peakMs: number; cloud: number | null } | null;
}

export interface PlanetSighting {
  name: string;
  altitude: number;
  azimuth: number;
}

export interface BestNight extends NightInfo {
  planets: PlanetSighting[];
  moon: { altitude: number; azimuth: number; illum: number; waxing: boolean };
  /** Familiar star patterns well above the horizon at the middle of the night. */
  patterns: string[];
  /** Meteor showers active that night. */
  showers: string[];
}

export type ShowerVerdict = 'clear' | 'moonlit' | 'clouded' | 'unseen' | 'upcoming';

export interface ShowerResult {
  name: string;
  /** Local date of the evening of the peak night. */
  date: string;
  zhr: number;
  verdict: ShowerVerdict;
  /** Estimated meteors per hour in the best hour, after cloud, Moon and radiant height. */
  rate: number;
  /** Mean total cloud in the dark hours, when observed. */
  cloud: number | null;
  moonIllum: number;
  /** Whether the Moon is up for most of the dark hours. */
  moonUp: boolean;
  radiantAltitude: number;
}

export interface SolarEclipse {
  peakMs: number;
  kind: 'partial' | 'annular' | 'total';
  obscuration: number;
  sunAltitude: number;
  sunAzimuth: number;
  /** Seconds of totality or annularity, when there was any. */
  centralSeconds: number;
  /** Total cloud at the peak, 0 to 1, or null if it is still to come. */
  cloud: number | null;
  upcoming: boolean;
}

export interface BaselineMetric {
  /** One value per baseline year, in BASELINE_YEARS order. */
  values: number[];
  mean: number;
  now: number;
  /** Percent difference from the mean (or degrees, for temperature). */
  delta: number;
  /** 1 = highest of all years including this one. */
  rank: number;
}

export interface LadderRow {
  name: string;
  sunHours: number;
  you: boolean;
}

export interface Personality {
  key: string;
  name: string;
  blurb: string;
  traits: { label: string; value: number }[];
}

export interface DatedValue {
  date: string;
  value: number;
}

export interface Streak {
  start: string;
  end: string;
  days: number;
}

export interface Story {
  place: Place;
  year: number;
  demo: boolean;
  range: { start: string; end: string; days: number; complete: boolean; remaining: number };
  /** All 365 days of the year. Days after range.end have astronomy only. */
  days: DayInfo[];
  /** Hour-by-hour sky for the tapestry, starting at the first local midnight of the year. */
  hours: { startMs: number; sunAlt: Float32Array; opacity: Float32Array; cloud: Float32Array };
  daylight: {
    totalH: number;
    sunH: number;
    sunShare: number;
    longest: DatedValue;
    shortest: DatedValue;
    /** True when the year's real extreme is still ahead of the data. */
    longestAhead: boolean;
    shortestAhead: boolean;
    /** Days the Sun never set, and days it never rose (both zero outside the polar circles). */
    midnightSunDays: number;
    polarNightDays: number;
  };
  ladder: { rows: LadderRow[]; end: string } | null;
  light: { brightest: DatedValue; darkest: DatedValue; ratio: number };
  rain: {
    total: number;
    wetDays: number;
    snowDays: number;
    dryStreak: Streak;
    wetStreak: Streak;
    wettest: DatedValue;
  };
  temps: { hottest: DatedValue; coldest: DatedValue };
  golden: {
    count: number;
    hazy: number;
    evenings: number;
    bestMonth: { month: number; count: number };
    bestRun: Streak;
  };
  sunrise: { date: string; ms: number; low: number; mid: number; high: number } | null;
  moons: { list: FullMoon[]; seen: number; glimpsed: number; clouded: number; upcoming: number };
  nights: { list: NightInfo[]; clearCount: number; best: BestNight | null };
  solarEclipse: SolarEclipse | null;
  showers: { list: ShowerResult[]; best: ShowerResult | null; next: ShowerResult | null };
  baseline: { years: number[]; light: BaselineMetric; rain: BaselineMetric; temp: BaselineMetric } | null;
  personality: Personality;
}
