// Written by Thomas Conway
// The hour-by-hour model of the sky: how much sun got through the cloud, which hours were dark,
// and what colour each hour should be painted.

import { sunAltitude, type Site } from './astro';
import { HIGH_CLOUD_DIMMING, SUNSHINE_MIN_ALTITUDE } from './config';
import { HOUR_MS } from './time';
import type { RawHourly } from './types';

// ---- Cloud to sunshine ----

/**
 * Share of direct sun that gets through three cloud layers (each 0 to 1).
 * Low and mid cloud block it outright; high cloud is thin, so it only dims.
 * Summed over daylight hours this lands within about 15% of the published
 * 1991-2020 sunshine normals for ten world cities, which the archive's own
 * sunshine figure overshoots by 20 to 80%.
 */
export function transmission(low: number, mid: number, high: number): number {
  return (1 - low) * (1 - mid) * (1 - HIGH_CLOUD_DIMMING * high);
}

// ---- The hour grid ----

export interface HourGrid {
  /** Instant of the first hourly sample. Samples are exactly one hour apart. */
  startMs: number;
  length: number;
  /** Total cloud cover, 0 to 1. NaN where the archive has a gap. */
  cloud: Float32Array;
  low: Float32Array;
  mid: Float32Array;
  high: Float32Array;
  /** 1 minus transmission: how blocked the Sun (or Moon) was. NaN in gaps. */
  opacity: Float32Array;
  /** Sun altitude in degrees at each sample. */
  sunAlt: Float32Array;
}

const fraction = (value: number | null | undefined): number => (value == null ? NaN : value / 100);

/** Converts the archive's hourly block into typed arrays and adds the Sun's altitude for every hour. */
export function buildHourGrid(hourly: RawHourly, site: Site): HourGrid {
  const length = hourly.time.length;
  const startMs = Date.parse(`${hourly.time[0]}:00Z`);
  const grid: HourGrid = {
    startMs,
    length,
    cloud: new Float32Array(length),
    low: new Float32Array(length),
    mid: new Float32Array(length),
    high: new Float32Array(length),
    opacity: new Float32Array(length),
    sunAlt: new Float32Array(length),
  };
  for (let i = 0; i < length; i++) {
    const low = fraction(hourly.cloud_cover_low[i]);
    const mid = fraction(hourly.cloud_cover_mid[i]);
    const high = fraction(hourly.cloud_cover_high[i]);
    grid.cloud[i] = fraction(hourly.cloud_cover[i]);
    grid.low[i] = low;
    grid.mid[i] = mid;
    grid.high[i] = high;
    grid.opacity[i] = 1 - transmission(low, mid, high);
    grid.sunAlt[i] = sunAltitude(startMs + i * HOUR_MS, site);
  }
  return grid;
}

/** Index of the hourly sample nearest to an instant, or -1 if it is outside the data. */
export function hourIndex(grid: HourGrid, ms: number): number {
  const index = Math.round((ms - grid.startMs) / HOUR_MS);
  return index >= 0 && index < grid.length ? index : -1;
}

/** Indices of the samples that fall in [fromMs, toMs). */
export function hourRange(grid: HourGrid, fromMs: number, toMs: number): [number, number] {
  const from = Math.max(0, Math.ceil((fromMs - grid.startMs) / HOUR_MS));
  const to = Math.min(grid.length, Math.ceil((toMs - grid.startMs) / HOUR_MS));
  return [from, Math.max(from, to)];
}

/**
 * Sunshine between two instants: `sun` is the hours the Sun got through,
 * `possible` the hours it was high enough to count at all.
 */
export function sunHoursBetween(grid: HourGrid, fromMs: number, toMs: number): { sun: number; possible: number } {
  const [from, to] = hourRange(grid, fromMs, toMs);
  let sun = 0;
  let possible = 0;
  for (let i = from; i < to; i++) {
    if (grid.sunAlt[i] <= SUNSHINE_MIN_ALTITUDE || Number.isNaN(grid.opacity[i])) continue;
    possible += 1;
    sun += 1 - grid.opacity[i];
  }
  return { sun, possible };
}

// ---- Painting the sky ----

export type Rgb = [number, number, number];

const mix = (a: Rgb, b: Rgb, t: number): Rgb => {
  const k = Math.min(1, Math.max(0, t));
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
};

// The palette of the sky: clear and clouded versions of night, twilight, low sun and full day.
const NIGHT_CLEAR: Rgb = [14, 20, 36];
const NIGHT_CLOUD: Rgb = [38, 41, 48];
const DUSK_CLEAR: Rgb = [64, 78, 122];
const DUSK_CLOUD: Rgb = [74, 78, 88];
const GLOW_CLEAR: Rgb = [226, 142, 86];
const GLOW_CLOUD: Rgb = [128, 128, 132];
const DAY_CLEAR: Rgb = [121, 168, 212];
const DAY_CLOUD: Rgb = [196, 198, 200];

/**
 * Colour of the sky for a Sun altitude (degrees) and a cloudiness (0 to 1).
 * Clear hours run from deep blue night through an ember horizon glow to day blue;
 * cloud pulls every one of them towards grey.
 */
export function skyColour(sunAlt: number, cloudiness: number): Rgb {
  const cloud = Number.isNaN(cloudiness) ? 0.5 : cloudiness;
  const night = mix(NIGHT_CLEAR, NIGHT_CLOUD, cloud);
  const dusk = mix(DUSK_CLEAR, DUSK_CLOUD, cloud);
  const glow = mix(GLOW_CLEAR, GLOW_CLOUD, cloud);
  const day = mix(DAY_CLEAR, DAY_CLOUD, cloud);

  if (sunAlt <= -12) return night;
  if (sunAlt <= -4) return mix(night, dusk, (sunAlt + 12) / 8);
  if (sunAlt <= 1) return mix(dusk, glow, (sunAlt + 4) / 5);
  if (sunAlt <= 9) return mix(glow, day, (sunAlt - 1) / 8);
  return day;
}

/**
 * Colour for one whole day on the cover stripes: blue for sunny, pale grey for dull,
 * and a darker slate the more it rained.
 */
export function dayColour(sunFraction: number, precipMm: number): Rgb {
  const dry = mix(DAY_CLOUD, DAY_CLEAR, sunFraction);
  if (precipMm < 1) return dry;
  const wet: Rgb = [72, 92, 116];
  return mix(dry, wet, 0.35 + Math.min(1, precipMm / 20) * 0.65);
}

/** CSS colour string for an Rgb triple. */
export function rgbCss([r, g, b]: Rgb, alpha = 1): string {
  const body = `${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}`;
  return alpha >= 1 ? `rgb(${body})` : `rgba(${body}, ${alpha})`;
}
