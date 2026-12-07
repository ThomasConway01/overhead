// Written by Thomas Conway
// The heart of Overhead: turns raw weather plus local astronomy into the Story object
// that every slide is drawn from. Pure and deterministic: same data in, same story out.

import starData from '../data/stars.json';
import { SHOWERS, nameFullMoons, showerActiveOn } from '../data/calendar';
import {
  fullMoonsOf,
  goldenHourStart,
  localSolarEclipsesOf,
  lunarEclipsesOf,
  moonAltAz,
  moonPhase,
  planetPositions,
  starAltAz,
  sunAltitude,
  sunDay,
  type Site,
} from './astro';
import {
  BASELINE_YEARS,
  CLEAR_NIGHT_CLOUD,
  DARK_SUN_ALTITUDE,
  DAYS_IN_YEAR,
  GOLDEN_OPACITY,
  HAZY_OPACITY,
  MIN_DARK_HOURS,
  MOON_GLIMPSED_OPACITY,
  MOON_MIN_ALTITUDE,
  MOON_SEEN_OPACITY,
  ORDINARY_SKY_FACTOR,
  WET_DAY_MM,
  YEAR,
} from './config';
import { describePersonality } from './personality';
import { buildHourGrid, hourIndex, hourRange, sunHoursBetween, type HourGrid } from './sky';
import { DAY_MS, HOUR_MS, addDays, localMidnightUtc, monthOf } from './time';
import type {
  BaselineMetric,
  BestNight,
  DatedValue,
  DayInfo,
  FullMoon,
  GoldenVerdict,
  LadderRow,
  NightInfo,
  RawBaseline,
  ShowerResult,
  ShowerVerdict,
  SkyData,
  SolarEclipse,
  Story,
  Streak,
} from './types';

// ---- Small helpers ----

const MJ_TO_KWH = 1 / 3.6;
const num = (value: number | null | undefined, fallback = 0): number => (value == null ? fallback : value);
const sinDeg = (degrees: number) => Math.sin((degrees * Math.PI) / 180);

/** Longest run of consecutive days for which `test` is true. */
export function longestStreak(dates: string[], test: (index: number) => boolean): Streak {
  let best: Streak = { start: dates[0] ?? '', end: dates[0] ?? '', days: 0 };
  let runStart = -1;
  for (let i = 0; i <= dates.length; i++) {
    const inRun = i < dates.length && test(i);
    if (inRun && runStart < 0) runStart = i;
    if (!inRun && runStart >= 0) {
      const days = i - runStart;
      if (days > best.days) best = { start: dates[runStart], end: dates[i - 1], days };
      runStart = -1;
    }
  }
  return best;
}

/** The day with the highest (or lowest) value of some measure. */
function extreme(days: DayInfo[], measure: (day: DayInfo) => number, pick: 'max' | 'min'): DatedValue {
  let best = days[0];
  for (const day of days) {
    const better = pick === 'max' ? measure(day) > measure(best) : measure(day) < measure(best);
    if (better) best = day;
  }
  return { date: best.date, value: measure(best) };
}

// ---- Days: astronomy for all 365, weather for the ones that have happened ----

function buildDays(data: SkyData, grid: HourGrid, site: Site): DayInfo[] {
  const { daily, place } = data;
  const observedCount = Math.min(daily.time.length, DAYS_IN_YEAR);
  const days: DayInfo[] = [];

  for (let i = 0; i < DAYS_IN_YEAR; i++) {
    const date = addDays(`${YEAR}-01-01`, i);
    const startMs = localMidnightUtc(date, place.tz);
    const sun = sunDay(startMs, site);
    const observed = i < observedCount;
    const day: DayInfo = {
      date,
      startMs,
      sunrise: sun.sunrise,
      sunset: sun.sunset,
      dayLengthH: sun.dayLengthH,
      observed,
      sunHours: 0,
      sunFraction: 0,
      precip: 0,
      snow: 0,
      light: 0,
      tMax: NaN,
      tMin: NaN,
      tMean: NaN,
      golden: 'none',
    };

    if (observed) {
      // Sunshine: hours the Sun was properly up, weighted by how much got through the cloud.
      const { sun: sunHours, possible } = sunHoursBetween(grid, startMs, startMs + DAY_MS);
      day.sunHours = sunHours;
      day.sunFraction = possible > 0 ? sunHours / possible : 0;

      // Daily totals straight from the archive.
      day.precip = num(daily.precipitation_sum[i]);
      day.snow = num(daily.snowfall_sum[i]);
      day.light = num(daily.shortwave_radiation_sum[i]) * MJ_TO_KWH;
      day.tMax = num(daily.temperature_2m_max[i], NaN);
      day.tMin = num(daily.temperature_2m_min[i], NaN);
      day.tMean = num(daily.temperature_2m_mean[i], NaN);

      // Golden hour: how blocked the Sun was midway between 6 degrees up and sunset.
      day.golden = goldenVerdict(grid, goldenHourStart(startMs, site), sun.sunset);
    }
    days.push(day);
  }
  return days;
}

function goldenVerdict(grid: HourGrid, goldenStart: number | null, sunset: number | null): GoldenVerdict {
  if (goldenStart === null || sunset === null || sunset < goldenStart) return 'none';
  const index = hourIndex(grid, (goldenStart + sunset) / 2);
  if (index < 0 || Number.isNaN(grid.opacity[index])) return 'none';
  const opacity = grid.opacity[index];
  return opacity <= GOLDEN_OPACITY ? 'golden' : opacity <= HAZY_OPACITY ? 'hazy' : 'clouded';
}

// ---- Nights: each one runs from the evening of its date to the next morning ----

/** Indices of the dark hours between local noon on `date` and local noon the next day. */
function darkHoursOf(grid: HourGrid, dayStartMs: number): number[] {
  const [from, to] = hourRange(grid, dayStartMs + DAY_MS / 2, dayStartMs + DAY_MS * 1.5);
  const hours: number[] = [];
  for (let i = from; i < to; i++) if (grid.sunAlt[i] < DARK_SUN_ALTITUDE) hours.push(i);
  return hours;
}

function buildNights(days: DayInfo[], grid: HourGrid, site: Site, observedDays: number): NightInfo[] {
  const nights: NightInfo[] = [];
  // The final evening is left out: its night runs into a morning that is not in the data yet.
  for (let d = 0; d < observedDays - 1; d++) {
    const dark = darkHoursOf(grid, days[d].startMs).filter((i) => !Number.isNaN(grid.cloud[i]));
    if (dark.length === 0) continue; // Midnight sun: no night to speak of.

    let cloudSum = 0;
    let moonUp = 0;
    for (const i of dark) {
      cloudSum += grid.cloud[i];
      if (moonAltAz(grid.startMs + i * HOUR_MS, site).altitude > 0) moonUp++;
    }
    const midMs = grid.startMs + dark[Math.floor(dark.length / 2)] * HOUR_MS;
    const meanCloud = cloudSum / dark.length;
    const moonIllum = moonPhase(midMs).illum;
    const moonUpShare = moonUp / dark.length;

    // Score: clear matters most, then a dark (moonless) sky, then having enough night to enjoy it.
    const darkness = 1 - moonIllum * moonUpShare;
    const length = Math.sqrt(Math.min(1, dark.length / 8));
    const score = Math.pow(1 - meanCloud, 1.5) * (0.45 + 0.55 * darkness) * length;

    nights.push({
      date: days[d].date,
      darkHours: dark.length,
      meanCloud,
      moonIllum,
      moonUpShare,
      score,
      clear: meanCloud <= CLEAR_NIGHT_CLOUD,
      midMs,
    });
  }
  return nights;
}

// ---- What was up on the best night ----

const NAMED = starData.named as unknown as Record<string, [number, number]>;

/** Star patterns people actually recognise, each with the stars that must be well up. */
function visiblePatterns(ms: number, site: Site, countryCode?: string): string[] {
  const up = (name: string, minAltitude: number) =>
    starAltAz(NAMED[name][0], NAMED[name][1], ms, site).altitude >= minAltitude;
  const plough = countryCode === 'GB' || countryCode === 'IE' ? 'the Plough' : 'the Big Dipper';
  const patterns: [string, boolean][] = [
    ['Orion', up('Alnilam', 20)],
    ['the Southern Cross', up('Acrux', 20)],
    [plough, up('Dubhe', 25) && up('Alkaid', 25)],
    ['the Summer Triangle', up('Vega', 15) && up('Deneb', 15) && up('Altair', 15)],
    ['the Pleiades', up('Alcyone', 25)],
    ['Scorpius', up('Antares', 20)],
    ['Sirius', up('Sirius', 15)],
    ['Cassiopeia', up('Shedar', 30)],
  ];
  return patterns.filter(([, visible]) => visible).map(([name]) => name);
}

function describeBestNight(night: NightInfo, site: Site, countryCode?: string): BestNight {
  const moonPosition = moonAltAz(night.midMs, site);
  const phase = moonPhase(night.midMs);
  return {
    ...night,
    planets: planetPositions(night.midMs, site)
      .filter((planet) => planet.altitude >= 8)
      .sort((a, b) => b.altitude - a.altitude),
    moon: { ...moonPosition, illum: phase.illum, waxing: phase.waxing },
    patterns: visiblePatterns(night.midMs, site, countryCode),
    showers: SHOWERS.filter((shower) => showerActiveOn(shower, night.date)).map((shower) => shower.name),
  };
}

// ---- Matching an instant to the night it belongs to ----

/**
 * Index of the day whose night (evening into next morning) is nearest an instant.
 * The middle of a night is roughly the local midnight that ends its date.
 */
function nearestNightIndex(days: DayInfo[], ms: number): number {
  let best = 0;
  let bestGap = Infinity;
  for (let d = 0; d < days.length; d++) {
    const gap = Math.abs(days[d].startMs + DAY_MS - ms);
    if (gap < bestGap) {
      bestGap = gap;
      best = d;
    }
  }
  return best;
}

// ---- Full moons ----

function buildMoons(days: DayInfo[], grid: HourGrid, site: Site): FullMoon[] {
  const instants = fullMoonsOf(YEAR);
  const names = nameFullMoons(instants);
  const eclipses = lunarEclipsesOf(YEAR);
  const lastDataMs = grid.startMs + (grid.length - 1) * HOUR_MS;

  return instants.map((ms, index) => {
    const night = days[nearestNightIndex(days, ms)];
    const dark = darkHoursOf(grid, night.startMs);
    // Still to come if the night's hours are not all in the archive yet.
    const upcoming = !night.observed || night.startMs + DAY_MS * 1.5 > lastDataMs;

    let verdict: FullMoon['verdict'] = 'upcoming';
    let bestOpacity: number | null = null;
    if (!upcoming) {
      // The clearest hour during which the Moon was properly above the horizon.
      for (const i of dark) {
        if (Number.isNaN(grid.opacity[i])) continue;
        if (moonAltAz(grid.startMs + i * HOUR_MS, site).altitude < MOON_MIN_ALTITUDE) continue;
        if (bestOpacity === null || grid.opacity[i] < bestOpacity) bestOpacity = grid.opacity[i];
      }
      verdict =
        bestOpacity === null
          ? 'below'
          : bestOpacity <= MOON_SEEN_OPACITY
            ? 'seen'
            : bestOpacity <= MOON_GLIMPSED_OPACITY
              ? 'glimpsed'
              : 'clouded';
    }

    // A lunar eclipse belongs to this moon if it peaks within half a day of full,
    // and only counts here if the Moon was above this horizon in a dark sky at the time.
    let eclipse: FullMoon['eclipse'] = null;
    const match = eclipses.find((candidate) => Math.abs(candidate.peakMs - ms) < DAY_MS / 2);
    if (match && moonAltAz(match.peakMs, site).altitude > 2) {
      const index = hourIndex(grid, match.peakMs);
      const sunDown = index >= 0 ? grid.sunAlt[index] < 0 : true;
      if (sunDown) {
        const cloud = index >= 0 && !Number.isNaN(grid.opacity[index]) && match.peakMs <= lastDataMs ? grid.opacity[index] : null;
        eclipse = { kind: match.kind, obscuration: match.obscuration, peakMs: match.peakMs, cloud };
      }
    }

    return { ms, nightDate: night.date, name: names[index], verdict, bestOpacity, eclipse };
  });
}

// ---- Meteor showers ----

/** Below this many meteors an hour, even under a perfect sky, a shower counts as not visible from here. */
const MIN_SHOWER_RATE = 3;

function buildShowers(days: DayInfo[], grid: HourGrid, site: Site, observedDays: number): ShowerResult[] {
  return SHOWERS.map((shower) => {
    const peakMs = Date.parse(shower.peakUtc);
    const dayIndex = nearestNightIndex(days, peakMs);
    const night = days[dayIndex];
    const upcoming = dayIndex >= observedDays - 1;

    // Dark hours of the peak night. Future nights have no cloud data, only geometry.
    const start = night.startMs + DAY_MS / 2;
    let bestRate = 0;
    // The best the night could offer under a cloudless, moonless sky: geometry only.
    let potential = 0;
    let radiantAltitude = -90;
    let cloudSum = 0;
    let cloudCount = 0;
    let moonUp = 0;
    let darkCount = 0;
    const moonIllum = moonPhase(night.startMs + DAY_MS).illum;

    for (let ms = Math.ceil(start / HOUR_MS) * HOUR_MS; ms < start + DAY_MS; ms += HOUR_MS) {
      const index = hourIndex(grid, ms);
      const sunAlt = index >= 0 ? grid.sunAlt[index] : NaN;
      // Nights still to come lie beyond the fetched hours, so work the Sun out directly for those.
      const sunAltitudeNow = Number.isNaN(sunAlt) ? sunAltitude(ms, site) : sunAlt;
      if (sunAltitudeNow >= DARK_SUN_ALTITUDE) continue;
      darkCount++;

      const altitude = starAltAz(shower.ra, shower.dec, ms, site).altitude;
      radiantAltitude = Math.max(radiantAltitude, altitude);
      const moonIsUp = moonAltAz(ms, site).altitude > 0;
      if (moonIsUp) moonUp++;

      const cloud = !upcoming && index >= 0 && !Number.isNaN(grid.cloud[index]) ? grid.cloud[index] : null;
      if (cloud !== null) {
        cloudSum += cloud;
        cloudCount++;
      }

      // Expected rate this hour: ideal rate scaled by radiant height and twilight,
      // then by cloud and moonlight.
      const geometric =
        shower.zhr * ORDINARY_SKY_FACTOR * Math.max(0, sinDeg(altitude)) * (sunAltitudeNow < -12 ? 1 : 0.5);
      potential = Math.max(potential, geometric);
      bestRate = Math.max(bestRate, geometric * (1 - (cloud ?? 0)) * (moonIsUp ? 1 - 0.75 * moonIllum : 1));
    }

    const cloud = cloudCount > 0 ? cloudSum / cloudCount : null;
    const moonIsOut = darkCount > 0 && moonUp / darkCount >= 0.5;
    let verdict: ShowerVerdict;
    // A radiant that barely clears the horizon in the dark gives nothing worth waiting up for.
    if (darkCount === 0 || radiantAltitude < 5 || potential < MIN_SHOWER_RATE) verdict = 'unseen';
    else if (upcoming) verdict = 'upcoming';
    else if (cloud !== null && cloud >= 0.7) verdict = 'clouded';
    else if (moonIsOut && moonIllum >= 0.6) verdict = 'moonlit';
    else verdict = 'clear';

    return {
      name: shower.name,
      date: night.date,
      zhr: shower.zhr,
      verdict,
      rate: bestRate,
      cloud,
      moonIllum,
      moonUp: moonIsOut,
      radiantAltitude,
    };
  });
}

// ---- Solar eclipse ----

function buildSolarEclipse(grid: HourGrid, site: Site, lastObservedMs: number): SolarEclipse | null {
  const eclipses = localSolarEclipsesOf(YEAR, site).filter((eclipse) => eclipse.obscuration >= 0.03);
  if (eclipses.length === 0) return null;
  const biggest = eclipses.reduce((a, b) => (b.obscuration > a.obscuration ? b : a));
  const upcoming = biggest.peakMs > lastObservedMs;
  const index = hourIndex(grid, biggest.peakMs);
  const cloud = !upcoming && index >= 0 && !Number.isNaN(grid.cloud[index]) ? grid.cloud[index] : null;
  return { ...biggest, cloud, upcoming };
}

// ---- The sunrise worth getting up for ----

function bestSunrise(days: DayInfo[], grid: HourGrid): Story['sunrise'] {
  let best: Story['sunrise'] = null;
  let bestScore = -1;
  for (const day of days) {
    if (!day.observed || day.sunrise === null) continue;
    const index = hourIndex(grid, day.sunrise);
    if (index < 0 || Number.isNaN(grid.opacity[index])) continue;
    const low = grid.low[index];
    const mid = grid.mid[index];
    const high = grid.high[index];

    // Colour needs a canopy of high cloud to light up (about half cover is ideal)
    // and a clear horizon underneath for the light to get in.
    const canopy = Math.max(high, 0.7 * mid);
    const colour = Math.max(0, 1 - Math.abs(canopy - 0.55) / 0.55);
    const score = Math.pow(1 - low, 2) * (0.25 + 0.75 * colour) * (mid > 0.6 ? 0.7 : 1);
    if (score > bestScore) {
      bestScore = score;
      best = { date: day.date, ms: day.sunrise, low, mid, high };
    }
  }
  return best;
}

// ---- Compared with the previous years ----

function metric(values: number[], now: number, relative: boolean): BaselineMetric {
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const delta = relative ? (mean === 0 ? 0 : ((now - mean) / mean) * 100) : now - mean;
  const rank = 1 + values.filter((value) => value > now).length;
  return { values, mean, now, delta, rank };
}

export function buildBaseline(baseline: RawBaseline | undefined, observed: DayInfo[]): Story['baseline'] {
  if (!baseline || observed.length === 0) return null;
  // Compare like with like: the same slice of the calendar in every year (29 February left out).
  const endMonthDay = observed[observed.length - 1].date.slice(5);
  const totals = new Map<number, { light: number; rain: number; tempSum: number; days: number }>();
  for (let i = 0; i < baseline.time.length; i++) {
    const date = baseline.time[i];
    const monthDay = date.slice(5);
    if (monthDay > endMonthDay || monthDay === '02-29') continue;
    const year = Number(date.slice(0, 4));
    const light = baseline.shortwave_radiation_sum[i];
    const rain = baseline.precipitation_sum[i];
    const temp = baseline.temperature_2m_mean[i];
    if (light == null || rain == null || temp == null) continue;
    const total = totals.get(year) ?? { light: 0, rain: 0, tempSum: 0, days: 0 };
    total.light += light * MJ_TO_KWH;
    total.rain += rain;
    total.tempSum += temp;
    total.days++;
    totals.set(year, total);
  }

  // Only use years that cover (nearly) the whole window.
  const years = BASELINE_YEARS.filter((year) => (totals.get(year)?.days ?? 0) >= observed.length - 3);
  if (years.length < 2) return null;

  const temps = observed.filter((day) => !Number.isNaN(day.tMean));
  const nowLight = observed.reduce((sum, day) => sum + day.light, 0);
  const nowRain = observed.reduce((sum, day) => sum + day.precip, 0);
  const nowTemp = temps.reduce((sum, day) => sum + day.tMean, 0) / Math.max(1, temps.length);

  return {
    years,
    light: metric(years.map((year) => totals.get(year)!.light), nowLight, true),
    rain: metric(years.map((year) => totals.get(year)!.rain), nowRain, true),
    temp: metric(years.map((year) => totals.get(year)!.tempSum / totals.get(year)!.days), nowTemp, false),
  };
}

// ---- Sunshine ladder against famous places ----

export interface FamousData {
  /** Last date covered by the baked figures. */
  end: string;
  places: { name: string; lat: number; lon: number; sun: number[] }[];
}

const toRad = (degrees: number) => (degrees * Math.PI) / 180;

/** Great-circle distance in kilometres. */
export function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const a =
    Math.sin(toRad(lat2 - lat1) / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(toRad(lon2 - lon1) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(a));
}

export function buildLadder(observed: DayInfo[], place: SkyData['place'], famous?: FamousData): Story['ladder'] {
  if (!famous || famous.places.length === 0) return null;
  // Compare over the days both sides have, so nobody gets a head start.
  const span = Math.min(observed.length, ...famous.places.map((entry) => entry.sun.length));
  if (span < 7) return null;
  const sum = (values: number[]) => values.slice(0, span).reduce((total, value) => total + value, 0);

  const rows: LadderRow[] = famous.places
    // If you live in one of the famous places, it would only be racing itself.
    .filter((entry) => distanceKm(entry.lat, entry.lon, place.lat, place.lon) > 40)
    .map((entry) => ({ name: entry.name, sunHours: sum(entry.sun), you: false }));
  rows.push({ name: place.name, sunHours: sum(observed.map((day) => day.sunHours)), you: true });
  rows.sort((a, b) => b.sunHours - a.sunHours);
  return { rows, end: observed[span - 1].date };
}

// ---- Putting the story together ----

export function buildStory(data: SkyData, extras: { famous?: FamousData } = {}): Story {
  const { place } = data;
  const site: Site = { lat: place.lat, lon: place.lon, elevation: place.elevation };

  // Hours first (cloud layers plus Sun altitude), then days and nights on top of them.
  const grid = buildHourGrid(data.hourly, site);
  const days = buildDays(data, grid, site);
  const observed = days.filter((day) => day.observed);
  const dates = observed.map((day) => day.date);
  const end = observed[observed.length - 1];
  const nights = buildNights(days, grid, site, observed.length);

  // ---- Daylight and sunshine ----
  const totalH = observed.reduce((sum, day) => sum + day.dayLengthH, 0);
  const sunH = observed.reduce((sum, day) => sum + day.sunHours, 0);
  const longest = extreme(observed, (day) => day.dayLengthH, 'max');
  const shortest = extreme(observed, (day) => day.dayLengthH, 'min');
  const yearLongest = extreme(days, (day) => day.dayLengthH, 'max');
  const yearShortest = extreme(days, (day) => day.dayLengthH, 'min');

  // ---- Light ----
  const brightest = extreme(observed, (day) => day.light, 'max');
  const darkest = extreme(observed, (day) => day.light, 'min');

  // ---- Rain ----
  const wetDays = observed.filter((day) => day.precip >= WET_DAY_MM).length;
  const snowDays = observed.filter((day) => day.snow >= 0.5).length;

  // ---- Golden hours ----
  const goldenByMonth = new Array(12).fill(0) as number[];
  for (const day of observed) if (day.golden === 'golden') goldenByMonth[monthOf(day.date) - 1]++;
  const bestMonthIndex = goldenByMonth.indexOf(Math.max(...goldenByMonth));

  // ---- Nights ----
  const contenders = nights.filter((night) => night.darkHours >= MIN_DARK_HOURS);
  const pool = contenders.length > 0 ? contenders : nights;
  const bestNight = pool.length > 0 ? pool.reduce((a, b) => (b.score > a.score ? b : a)) : null;

  // ---- Moons, showers, eclipse ----
  const moons = buildMoons(days, grid, site);
  const showers = buildShowers(days, grid, site, observed.length);
  const watchable = showers.filter((shower) => shower.verdict === 'clear' || shower.verdict === 'moonlit');
  const lastObservedMs = end.startMs + DAY_MS;

  // ---- Hour-by-hour arrays for the tapestry, aligned to the first local midnight ----
  const firstHour = Math.max(0, Math.round((days[0].startMs - grid.startMs) / HOUR_MS));

  const story: Story = {
    place,
    year: YEAR,
    demo: Boolean(data.demo),
    range: {
      start: `${YEAR}-01-01`,
      end: end.date,
      days: observed.length,
      complete: observed.length >= DAYS_IN_YEAR,
      remaining: DAYS_IN_YEAR - observed.length,
    },
    days,
    hours: {
      startMs: grid.startMs + firstHour * HOUR_MS,
      sunAlt: grid.sunAlt.subarray(firstHour),
      opacity: grid.opacity.subarray(firstHour),
      cloud: grid.cloud.subarray(firstHour),
    },
    daylight: {
      totalH,
      sunH,
      sunShare: totalH > 0 ? sunH / totalH : 0,
      longest,
      shortest,
      longestAhead: yearLongest.value - longest.value > 0.02,
      shortestAhead: shortest.value - yearShortest.value > 0.02,
      midnightSunDays: observed.filter((day) => day.dayLengthH >= 23.99).length,
      polarNightDays: observed.filter((day) => day.dayLengthH <= 0.01).length,
    },
    ladder: buildLadder(observed, place, extras.famous),
    light: {
      brightest,
      darkest,
      ratio: darkest.value > 0.005 ? brightest.value / darkest.value : Infinity,
    },
    rain: {
      total: observed.reduce((sum, day) => sum + day.precip, 0),
      wetDays,
      snowDays,
      dryStreak: longestStreak(dates, (i) => observed[i].precip < WET_DAY_MM),
      wetStreak: longestStreak(dates, (i) => observed[i].precip >= WET_DAY_MM),
      wettest: extreme(observed, (day) => day.precip, 'max'),
    },
    temps: {
      hottest: extreme(observed, (day) => (Number.isNaN(day.tMax) ? -Infinity : day.tMax), 'max'),
      coldest: extreme(observed, (day) => (Number.isNaN(day.tMin) ? Infinity : day.tMin), 'min'),
    },
    golden: {
      count: observed.filter((day) => day.golden === 'golden').length,
      hazy: observed.filter((day) => day.golden === 'hazy').length,
      evenings: observed.filter((day) => day.golden !== 'none').length,
      bestMonth: { month: bestMonthIndex + 1, count: goldenByMonth[bestMonthIndex] },
      bestRun: longestStreak(dates, (i) => observed[i].golden === 'golden'),
    },
    sunrise: bestSunrise(days, grid),
    moons: {
      list: moons,
      seen: moons.filter((moon) => moon.verdict === 'seen').length,
      glimpsed: moons.filter((moon) => moon.verdict === 'glimpsed').length,
      clouded: moons.filter((moon) => moon.verdict === 'clouded').length,
      upcoming: moons.filter((moon) => moon.verdict === 'upcoming').length,
    },
    nights: {
      list: nights,
      clearCount: nights.filter((night) => night.clear).length,
      best: bestNight ? describeBestNight(bestNight, site, place.countryCode) : null,
    },
    solarEclipse: buildSolarEclipse(grid, site, lastObservedMs),
    showers: {
      list: showers,
      best: watchable.length > 0 ? watchable.reduce((a, b) => (b.rate > a.rate ? b : a)) : null,
      next: showers.find((shower) => shower.verdict === 'upcoming') ?? null,
    },
    baseline: buildBaseline(data.baseline, observed),
    // Filled in just below, once the rest of the story exists to judge it by.
    personality: { key: '', name: '', blurb: '', traits: [] },
  };

  story.personality = describePersonality(story);
  return story;
}
