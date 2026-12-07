// Written by Thomas Conway
// Astronomy, computed locally with astronomy-engine: where the Sun, Moon, planets and stars
// were for a given place and instant, plus the year's full moons and eclipses.
// Nothing here touches the network.

import {
  Body,
  Equator,
  Horizon,
  Illumination,
  MoonPhase,
  NextLocalSolarEclipse,
  NextLunarEclipse,
  NextMoonQuarter,
  Observer,
  SearchAltitude,
  SearchLocalSolarEclipse,
  SearchLunarEclipse,
  SearchMoonQuarter,
  SearchRiseSet,
} from 'astronomy-engine';
import { DAY_MS } from './time';

// ---- Observers ----

export interface Site {
  lat: number;
  lon: number;
  elevation?: number;
}

function observerFor(site: Site): Observer {
  return new Observer(site.lat, site.lon, Math.max(0, site.elevation ?? 0));
}

export interface AltAz {
  altitude: number;
  azimuth: number;
}

// ---- Positions ----

function bodyAltAz(body: Body, ms: number, site: Site): AltAz {
  const date = new Date(ms);
  const observer = observerFor(site);
  const equatorial = Equator(body, date, observer, true, true);
  const horizontal = Horizon(date, observer, equatorial.ra, equatorial.dec, 'normal');
  return { altitude: horizontal.altitude, azimuth: horizontal.azimuth };
}

/** Altitude of the Sun in degrees, with atmospheric refraction. */
export function sunAltitude(ms: number, site: Site): number {
  return bodyAltAz(Body.Sun, ms, site).altitude;
}

/** Where the Moon is in the sky. */
export function moonAltAz(ms: number, site: Site): AltAz {
  return bodyAltAz(Body.Moon, ms, site);
}

/** Lit fraction of the Moon (0 new, 1 full) and whether it is growing. */
export function moonPhase(ms: number): { illum: number; waxing: boolean } {
  const date = new Date(ms);
  return {
    illum: Illumination(Body.Moon, date).phase_fraction,
    waxing: MoonPhase(date) < 180,
  };
}

const PLANETS: { name: string; body: Body }[] = [
  { name: 'Venus', body: Body.Venus },
  { name: 'Mars', body: Body.Mars },
  { name: 'Jupiter', body: Body.Jupiter },
  { name: 'Saturn', body: Body.Saturn },
];

/** The naked-eye planets and where each one is. */
export function planetPositions(ms: number, site: Site): ({ name: string } & AltAz)[] {
  return PLANETS.map(({ name, body }) => ({ name, ...bodyAltAz(body, ms, site) }));
}

/** Where a fixed star (right ascension and declination in degrees) is in the sky. */
export function starAltAz(raDeg: number, decDeg: number, ms: number, site: Site): AltAz {
  const horizontal = Horizon(new Date(ms), observerFor(site), (((raDeg % 360) + 360) % 360) / 15, decDeg, 'normal');
  return { altitude: horizontal.altitude, azimuth: horizontal.azimuth };
}

// ---- The Sun's day ----

export interface SunDay {
  sunrise: number | null;
  sunset: number | null;
  /** Hours the Sun is above the horizon during this local day. */
  dayLengthH: number;
}

/** Sunrise, sunset and day length for the 24 hours starting at `dayStartMs`. */
export function sunDay(dayStartMs: number, site: Site): SunDay {
  const observer = observerFor(site);
  const start = new Date(dayStartMs);
  const sunrise = SearchRiseSet(Body.Sun, observer, +1, start, 1)?.date.getTime() ?? null;
  const sunset = SearchRiseSet(Body.Sun, observer, -1, start, 1)?.date.getTime() ?? null;

  let dayLengthH: number;
  if (sunrise !== null && sunset !== null) {
    // Normal day: sunset follows sunrise. Near the poles the order can flip around midnight.
    dayLengthH = sunset > sunrise ? (sunset - sunrise) / 3_600_000 : 24 - (sunrise - sunset) / 3_600_000;
  } else if (sunrise === null && sunset === null) {
    // No crossing at all: midnight sun or polar night, decided by where the Sun is at midday.
    dayLengthH = sunAltitude(dayStartMs + DAY_MS / 2, site) > 0 ? 24 : 0;
  } else if (sunrise !== null) {
    dayLengthH = (dayStartMs + DAY_MS - sunrise) / 3_600_000;
  } else {
    dayLengthH = (sunset! - dayStartMs) / 3_600_000;
  }
  return { sunrise, sunset, dayLengthH };
}

/** When the evening golden hour starts: the Sun sinking through 6 degrees. Null if it never does. */
export function goldenHourStart(dayStartMs: number, site: Site): number | null {
  // Search from local midday so the morning crossing is not picked up by mistake.
  const from = new Date(dayStartMs + DAY_MS / 2);
  return SearchAltitude(Body.Sun, observerFor(site), -1, from, 0.5, 6)?.date.getTime() ?? null;
}

// ---- The Moon's year ----

/** Every full moon whose instant falls in the given year (UTC). */
export function fullMoonsOf(year: number): number[] {
  const moons: number[] = [];
  let quarter = SearchMoonQuarter(new Date(Date.UTC(year, 0, 1)));
  while (quarter.time.date.getUTCFullYear() <= year) {
    if (quarter.quarter === 2) moons.push(quarter.time.date.getTime());
    quarter = NextMoonQuarter(quarter);
  }
  return moons;
}

export interface LunarEclipse {
  kind: 'partial' | 'total';
  obscuration: number;
  peakMs: number;
}

/** Partial and total lunar eclipses in the year. Penumbral ones are too subtle to count. */
export function lunarEclipsesOf(year: number): LunarEclipse[] {
  const eclipses: LunarEclipse[] = [];
  let eclipse = SearchLunarEclipse(new Date(Date.UTC(year, 0, 1)));
  while (eclipse.peak.date.getUTCFullYear() <= year) {
    if (eclipse.kind === 'partial' || eclipse.kind === 'total') {
      eclipses.push({ kind: eclipse.kind, obscuration: eclipse.obscuration, peakMs: eclipse.peak.date.getTime() });
    }
    eclipse = NextLunarEclipse(eclipse.peak);
  }
  return eclipses;
}

// ---- Solar eclipses seen from one spot ----

export interface LocalSolarEclipse {
  kind: 'partial' | 'annular' | 'total';
  /** Share of the Sun's disc covered at the peak, 0 to 1. */
  obscuration: number;
  peakMs: number;
  sunAltitude: number;
  /** Compass bearing of the Sun at the peak, degrees from north. */
  sunAzimuth: number;
  centralSeconds: number;
}

/** Solar eclipses in the year whose peak happens with the Sun above this horizon. */
export function localSolarEclipsesOf(year: number, site: Site): LocalSolarEclipse[] {
  const observer = observerFor(site);
  const eclipses: LocalSolarEclipse[] = [];
  let eclipse = SearchLocalSolarEclipse(new Date(Date.UTC(year, 0, 1)), observer);
  while (eclipse.peak.time.date.getUTCFullYear() <= year) {
    if (eclipse.peak.altitude > 0 && eclipse.kind !== 'penumbral') {
      const central =
        eclipse.total_begin && eclipse.total_end
          ? (eclipse.total_end.time.date.getTime() - eclipse.total_begin.time.date.getTime()) / 1000
          : 0;
      eclipses.push({
        kind: eclipse.kind as LocalSolarEclipse['kind'],
        obscuration: eclipse.obscuration,
        peakMs: eclipse.peak.time.date.getTime(),
        sunAltitude: eclipse.peak.altitude,
        sunAzimuth: bodyAltAz(Body.Sun, eclipse.peak.time.date.getTime(), site).azimuth,
        centralSeconds: central,
      });
    }
    eclipse = NextLocalSolarEclipse(eclipse.peak.time, observer);
  }
  return eclipses;
}
