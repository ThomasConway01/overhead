// Written by Thomas Conway
// Unit tests for the astronomy wrappers and the sky model. The astronomy is checked
// against facts that can be looked up in any almanac for 2026.

import { describe, expect, it } from 'vitest';
import { nameFullMoons, SHOWERS, showerActiveOn } from '../../src/data/calendar';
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
} from '../../src/lib/astro';
import { buildHourGrid, dayColour, hourIndex, skyColour, sunHoursBetween, transmission } from '../../src/lib/sky';
import { formatTime, localDateOf, localMidnightUtc } from '../../src/lib/time';
import type { RawHourly } from '../../src/lib/types';

const WHITBY = { lat: 54.48774, lon: -0.61498 };
const TROMSO = { lat: 69.6496, lon: 18.956 };
const A_CORUNA = { lat: 43.3713, lon: -8.396 };
const SYDNEY = { lat: -33.8678, lon: 151.2073 };
const HOUR = 3_600_000;

// ---- The Sun ----

describe('the Sun', () => {
  it('rises and sets at the right times on midsummer day in Whitby', () => {
    const day = sunDay(localMidnightUtc('2026-06-21', 'Europe/London'), WHITBY);
    // Almanac: sunrise about 04:27 BST, sunset about 21:42 BST, a little over 17 hours.
    expect(formatTime(day.sunrise!, 'Europe/London')).toMatch(/^04:2\d$/);
    expect(formatTime(day.sunset!, 'Europe/London')).toMatch(/^21:4\d$/);
    expect(day.dayLengthH).toBeGreaterThan(17.1);
    expect(day.dayLengthH).toBeLessThan(17.4);
  });

  it('gives 24 hours of daylight under the midnight sun and none in the polar night', () => {
    const summer = sunDay(localMidnightUtc('2026-06-21', 'Europe/Oslo'), TROMSO);
    expect(summer.dayLengthH).toBe(24);
    expect(summer.sunrise).toBeNull();
    const winter = sunDay(localMidnightUtc('2026-12-21', 'Europe/Oslo'), TROMSO);
    expect(winter.dayLengthH).toBe(0);
    expect(winter.sunset).toBeNull();
  });

  it('is high at local noon in summer and below the horizon at midnight', () => {
    const noon = Date.UTC(2026, 5, 21, 12);
    expect(sunAltitude(noon, WHITBY)).toBeGreaterThan(58);
    expect(sunAltitude(noon, WHITBY)).toBeLessThan(60);
    expect(sunAltitude(Date.UTC(2026, 5, 21, 0), WHITBY)).toBeLessThan(0);
    // The southern hemisphere has its seasons the other way round.
    expect(sunAltitude(Date.UTC(2026, 5, 21, 2), SYDNEY)).toBeLessThan(sunAltitude(Date.UTC(2026, 11, 21, 2), SYDNEY));
  });

  it('starts golden hour before sunset, and has none when the Sun never gets that low', () => {
    const start = localMidnightUtc('2026-03-20', 'Europe/London');
    const golden = goldenHourStart(start, WHITBY)!;
    const sunset = sunDay(start, WHITBY).sunset!;
    expect(sunset - golden).toBeGreaterThan(30 * 60_000);
    expect(sunset - golden).toBeLessThan(90 * 60_000);
    expect(goldenHourStart(localMidnightUtc('2026-12-21', 'Europe/Oslo'), TROMSO)).toBeNull();
  });
});

// ---- The Moon ----

describe('the Moon', () => {
  it('has thirteen full moons in 2026, with a Blue Moon on 31 May', () => {
    const moons = fullMoonsOf(2026);
    expect(moons).toHaveLength(13);
    const dates = moons.map((ms) => new Date(ms).toISOString().slice(0, 10));
    expect(dates[0]).toBe('2026-01-03');
    expect(dates).toContain('2026-05-01');
    expect(dates).toContain('2026-05-31');
    expect(dates[12]).toBe('2026-12-24');

    const names = nameFullMoons(moons);
    expect(names).toEqual(['Wolf', 'Snow', 'Worm', 'Pink', 'Flower', 'Blue', 'Strawberry', 'Buck', 'Sturgeon', 'Harvest', "Hunter's", 'Beaver', 'Cold']);
  });

  it('is fully lit at full moon and waxing a week before', () => {
    const [first] = fullMoonsOf(2026);
    expect(moonPhase(first).illum).toBeGreaterThan(0.99);
    const weekBefore = moonPhase(first - 7 * 24 * HOUR);
    expect(weekBefore.illum).toBeGreaterThan(0.3);
    expect(weekBefore.illum).toBeLessThan(0.7);
    expect(weekBefore.waxing).toBe(true);
    expect(moonPhase(first + 7 * 24 * HOUR).waxing).toBe(false);
  });

  it('finds the year’s two lunar eclipses: total on 3 March, deep partial on 28 August', () => {
    const eclipses = lunarEclipsesOf(2026);
    expect(eclipses.map((eclipse) => [new Date(eclipse.peakMs).toISOString().slice(0, 10), eclipse.kind])).toEqual([
      ['2026-03-03', 'total'],
      ['2026-08-28', 'partial'],
    ]);
    expect(eclipses[1].obscuration).toBeGreaterThan(0.9);
  });

  it('puts a full moon opposite the Sun: up at midnight, down at noon', () => {
    const [first] = fullMoonsOf(2026);
    const midnight = localMidnightUtc(localDateOf(first, 'Europe/London'), 'Europe/London');
    expect(moonAltAz(midnight, WHITBY).altitude).toBeGreaterThan(30);
    expect(moonAltAz(midnight + 12 * HOUR, WHITBY).altitude).toBeLessThan(0);
  });
});

// ---- Eclipses of the Sun, seen from one spot ----

describe('the solar eclipse of 12 August 2026', () => {
  it('is total over A Coruña for over a minute', () => {
    const [eclipse] = localSolarEclipsesOf(2026, A_CORUNA);
    expect(new Date(eclipse.peakMs).toISOString().slice(0, 10)).toBe('2026-08-12');
    expect(eclipse.kind).toBe('total');
    expect(eclipse.obscuration).toBe(1);
    expect(eclipse.centralSeconds).toBeGreaterThan(60);
    expect(eclipse.centralSeconds).toBeLessThan(100);
  });

  it('is a deep partial over Whitby, low in the west in the evening', () => {
    const [eclipse] = localSolarEclipsesOf(2026, WHITBY);
    expect(eclipse.kind).toBe('partial');
    expect(eclipse.obscuration).toBeGreaterThan(0.87);
    expect(eclipse.obscuration).toBeLessThan(0.93);
    expect(eclipse.centralSeconds).toBe(0);
    expect(formatTime(eclipse.peakMs, 'Europe/London')).toMatch(/^19:0\d$/);
    expect(eclipse.sunAzimuth).toBeGreaterThan(260);
    expect(eclipse.sunAzimuth).toBeLessThan(300);
  });

  it('is not seen at all from Sydney', () => {
    expect(localSolarEclipsesOf(2026, SYDNEY)).toEqual([]);
  });
});

// ---- Stars and planets ----

describe('stars and planets', () => {
  it('keeps Polaris at an altitude equal to the latitude, due north', () => {
    const polaris = starAltAz(37.95, 89.26, Date.UTC(2026, 3, 14, 0), WHITBY);
    expect(polaris.altitude).toBeGreaterThan(53.5);
    expect(polaris.altitude).toBeLessThan(55.5);
    expect(Math.min(polaris.azimuth, 360 - polaris.azimuth)).toBeLessThan(2);
  });

  it('reports the four bright planets with positions in range', () => {
    const planets = planetPositions(Date.UTC(2026, 3, 14, 0), WHITBY);
    expect(planets.map((planet) => planet.name)).toEqual(['Venus', 'Mars', 'Jupiter', 'Saturn']);
    for (const planet of planets) {
      expect(planet.altitude).toBeGreaterThanOrEqual(-90);
      expect(planet.altitude).toBeLessThanOrEqual(90);
      expect(planet.azimuth).toBeGreaterThanOrEqual(0);
      expect(planet.azimuth).toBeLessThan(360);
    }
  });
});

// ---- Meteor shower calendar ----

describe('meteor shower calendar', () => {
  it('lists the nine major showers in date order', () => {
    expect(SHOWERS).toHaveLength(9);
    const peaks = SHOWERS.map((shower) => Date.parse(shower.peakUtc));
    expect([...peaks].sort((a, b) => a - b)).toEqual(peaks);
    expect(peaks.every((peak) => new Date(peak).getUTCFullYear() === 2026)).toBe(true);
  });

  it('knows when a shower is active, including one that straddles the new year', () => {
    const perseids = SHOWERS.find((shower) => shower.name === 'Perseids')!;
    expect(showerActiveOn(perseids, '2026-08-12')).toBe(true);
    expect(showerActiveOn(perseids, '2026-09-12')).toBe(false);
    const quadrantids = SHOWERS.find((shower) => shower.name === 'Quadrantids')!;
    expect(showerActiveOn(quadrantids, '2026-12-30')).toBe(true);
    expect(showerActiveOn(quadrantids, '2026-01-05')).toBe(true);
    expect(showerActiveOn(quadrantids, '2026-06-01')).toBe(false);
  });
});

// ---- The sky model ----

describe('sunshine estimate', () => {
  it('lets all the light through a clear sky and none through full low cloud', () => {
    expect(transmission(0, 0, 0)).toBe(1);
    expect(transmission(1, 0, 0)).toBe(0);
    expect(transmission(0, 1, 0)).toBe(0);
  });

  it('treats high cloud as a thin veil, not a lid', () => {
    expect(transmission(0, 0, 1)).toBeCloseTo(0.7, 5);
    expect(transmission(0.5, 0.5, 0)).toBeCloseTo(0.25, 5);
  });

  /** A day and a half of hourly cloud, the same in every layer. */
  const hourly = (cover: number, hours = 36): RawHourly => {
    const start = Date.UTC(2026, 5, 21, 0);
    const series = Array.from({ length: hours }, () => cover);
    return {
      time: series.map((_, i) => new Date(start + i * HOUR).toISOString().slice(0, 16)),
      cloud_cover: series,
      cloud_cover_low: series,
      cloud_cover_mid: series.map(() => 0),
      cloud_cover_high: series.map(() => 0),
    };
  };

  it('counts sun hours only while the Sun is properly up, scaled by the cloud', () => {
    const from = Date.UTC(2026, 5, 21, 0);
    const clear = sunHoursBetween(buildHourGrid(hourly(0), WHITBY), from, from + 24 * HOUR);
    // Midsummer in Whitby: about 16 usable hours of Sun above 3 degrees.
    expect(clear.possible).toBeGreaterThanOrEqual(15);
    expect(clear.possible).toBeLessThanOrEqual(17);
    expect(clear.sun).toBe(clear.possible);

    const half = sunHoursBetween(buildHourGrid(hourly(50), WHITBY), from, from + 24 * HOUR);
    expect(half.sun).toBeCloseTo(clear.possible / 2, 5);
    const overcast = sunHoursBetween(buildHourGrid(hourly(100), WHITBY), from, from + 24 * HOUR);
    expect(overcast.sun).toBe(0);
  });

  it('indexes hours by instant and reports instants outside the data as missing', () => {
    const grid = buildHourGrid(hourly(0), WHITBY);
    expect(hourIndex(grid, Date.UTC(2026, 5, 21, 0))).toBe(0);
    expect(hourIndex(grid, Date.UTC(2026, 5, 21, 5))).toBe(5);
    expect(hourIndex(grid, Date.UTC(2026, 5, 20, 23))).toBe(-1);
    expect(hourIndex(grid, Date.UTC(2026, 5, 23, 0))).toBe(-1);
  });
});

describe('sky colours', () => {
  const brightness = ([r, g, b]: number[]) => r + g + b;

  it('is dark at night, bright by day, and in between at twilight', () => {
    const night = brightness(skyColour(-30, 0));
    const twilight = brightness(skyColour(-2, 0));
    const day = brightness(skyColour(40, 0));
    expect(night).toBeLessThan(twilight);
    expect(twilight).toBeLessThan(day);
  });

  it('is blue when clear and grey when cloudy', () => {
    const [clearR, , clearB] = skyColour(40, 0);
    const [cloudR, , cloudB] = skyColour(40, 1);
    expect(clearB - clearR).toBeGreaterThan(cloudB - cloudR + 30);
  });

  it('survives a missing cloud reading', () => {
    expect(skyColour(40, NaN).every((channel) => Number.isFinite(channel))).toBe(true);
  });

  it('darkens the cover stripe as the day gets wetter', () => {
    expect(brightness(dayColour(0.2, 25))).toBeLessThan(brightness(dayColour(0.2, 2)));
    expect(brightness(dayColour(0.2, 2))).toBeLessThan(brightness(dayColour(0.2, 0)));
  });
});
