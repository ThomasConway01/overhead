// Written by Thomas Conway
// Unit tests for the story maths, run on real data: the bundled Whitby demo plus four
// captured fixtures chosen to break assumptions (Tromsø for polar day and night,
// A Coruña for a total eclipse, Sydney for the southern hemisphere, Singapore for the
// equator). They check the numbers hang together and the edge cases behave.

import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import famousJson from '../../src/data/famous.json';
import { buildBaseline, buildLadder, buildStory, distanceKm, longestStreak, type FamousData } from '../../src/lib/story';
import { addDays } from '../../src/lib/time';
import type { DayInfo, RawBaseline, SkyData, Story } from '../../src/lib/types';

const famous = famousJson as FamousData;
const load = (path: string): SkyData => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8')) as SkyData;

let whitby: Story;
let tromso: Story;
let coruna: Story;
let sydney: Story;
let singapore: Story;

beforeAll(() => {
  whitby = buildStory(load('../../src/data/demo.json'), { famous });
  tromso = buildStory(load('../fixtures/tromso.json'), { famous });
  coruna = buildStory(load('../fixtures/a-coruna.json'), { famous });
  sydney = buildStory(load('../fixtures/sydney.json'), { famous });
  singapore = buildStory(load('../fixtures/singapore.json'), { famous });
});

const all = () => [whitby, tromso, coruna, sydney, singapore];

// ---- Pure helpers ----

describe('longestStreak', () => {
  const dates = Array.from({ length: 10 }, (_, i) => addDays('2026-01-01', i));

  it('finds the longest run and its dates', () => {
    const dry = [true, true, false, true, true, true, false, false, true, true];
    expect(longestStreak(dates, (i) => dry[i])).toEqual({ start: '2026-01-04', end: '2026-01-06', days: 3 });
  });

  it('keeps the first of two equal runs, and handles a run that reaches the end', () => {
    expect(longestStreak(dates, (i) => i < 2 || i > 7)).toEqual({ start: '2026-01-01', end: '2026-01-02', days: 2 });
    expect(longestStreak(dates, (i) => i > 5)).toEqual({ start: '2026-01-07', end: '2026-01-10', days: 4 });
  });

  it('reports zero days when nothing qualifies', () => {
    expect(longestStreak(dates, () => false).days).toBe(0);
    expect(longestStreak([], () => true).days).toBe(0);
  });
});

describe('distanceKm', () => {
  it('measures great-circle distances', () => {
    expect(distanceKm(51.5074, -0.1278, 48.8566, 2.3522)).toBeGreaterThan(335);
    expect(distanceKm(51.5074, -0.1278, 48.8566, 2.3522)).toBeLessThan(350);
    expect(distanceKm(10, 20, 10, 20)).toBe(0);
  });
});

// ---- The shape of every story ----

describe('every story', () => {
  it('covers all 365 days, observed up to the end of the data and astronomy-only after', () => {
    for (const story of all()) {
      expect(story.days).toHaveLength(365);
      expect(story.days[0].date).toBe('2026-01-01');
      expect(story.days[364].date).toBe('2026-12-31');
      const observed = story.days.filter((day) => day.observed);
      expect(observed).toHaveLength(story.range.days);
      expect(observed[observed.length - 1].date).toBe(story.range.end);
      // Observed days are a prefix: no gaps, nothing observed after the range ends.
      expect(story.days.findIndex((day) => !day.observed)).toBe(story.range.days);
    }
  });

  it('is honest about a year that is not finished', () => {
    expect(whitby.range).toEqual({ start: '2026-01-01', end: '2026-12-06', days: 340, complete: false, remaining: 25 });
    // East of Greenwich the same instant is a day later, so Sydney has one more day.
    expect(sydney.range.end).toBe('2026-12-07');
    expect(sydney.range.days + sydney.range.remaining).toBe(365);
  });

  it('keeps every figure finite and in range', () => {
    for (const story of all()) {
      const name = story.place.name;
      expect(story.daylight.sunH, name).toBeGreaterThan(0);
      expect(story.daylight.sunH, name).toBeLessThan(story.daylight.totalH);
      expect(story.daylight.sunShare, name).toBeGreaterThan(0.1);
      expect(story.daylight.sunShare, name).toBeLessThan(0.9);
      for (const day of story.days) {
        expect(day.dayLengthH).toBeGreaterThanOrEqual(0);
        expect(day.dayLengthH).toBeLessThanOrEqual(24);
        if (!day.observed) continue;
        expect(day.sunFraction).toBeGreaterThanOrEqual(0);
        expect(day.sunFraction).toBeLessThanOrEqual(1);
        expect(day.sunHours).toBeLessThanOrEqual(day.dayLengthH + 1);
        expect(Number.isFinite(day.precip) && day.precip >= 0).toBe(true);
        expect(Number.isFinite(day.light) && day.light >= 0).toBe(true);
      }
      expect(story.rain.wetDays, name).toBeLessThanOrEqual(story.range.days);
      expect(story.golden.count + story.golden.hazy, name).toBeLessThanOrEqual(story.golden.evenings);
      expect(story.nights.clearCount, name).toBeLessThanOrEqual(story.nights.list.length);
      for (const trait of story.personality.traits) {
        expect(trait.value).toBeGreaterThanOrEqual(0);
        expect(trait.value).toBeLessThanOrEqual(100);
      }
    }
  });

  it('adds the daily sunshine up to the yearly total', () => {
    for (const story of all()) {
      const sum = story.days.reduce((total, day) => total + (day.observed ? day.sunHours : 0), 0);
      expect(sum).toBeCloseTo(story.daylight.sunH, 3);
    }
  });
});

// ---- Daylight ----

describe('daylight', () => {
  it('finds Whitby’s longest day at the June solstice and knows the shortest is still to come', () => {
    expect(whitby.daylight.longest.date).toBe('2026-06-21');
    expect(whitby.daylight.longest.value).toBeCloseTo(17.25, 1);
    expect(whitby.daylight.longestAhead).toBe(false);
    expect(whitby.daylight.shortestAhead).toBe(true);
  });

  it('turns the seasons round in the southern hemisphere', () => {
    expect(sydney.daylight.shortest.date).toBe('2026-06-21');
    expect(sydney.daylight.longestAhead).toBe(true);
  });

  it('counts midnight-sun days and polar-night days in Tromsø, and none elsewhere', () => {
    expect(tromso.daylight.midnightSunDays).toBeGreaterThan(55);
    expect(tromso.daylight.midnightSunDays).toBeLessThan(75);
    expect(tromso.daylight.polarNightDays).toBeGreaterThan(15);
    expect(tromso.daylight.longest.value).toBe(24);
    expect(whitby.daylight.midnightSunDays).toBe(0);
    expect(whitby.daylight.polarNightDays).toBe(0);
  });

  it('barely changes day length at the equator', () => {
    expect(singapore.daylight.longest.value - singapore.daylight.shortest.value).toBeLessThan(0.3);
  });

  it('lands near the published sunshine normals', () => {
    // Whitby's long-term average is roughly 1,500 to 1,650 hours a year; Sydney's about 2,600.
    // Scaled to the part of the year covered, the estimates should be in the right country.
    expect(whitby.daylight.sunH).toBeGreaterThan(1300);
    expect(whitby.daylight.sunH).toBeLessThan(1900);
    expect(sydney.daylight.sunH).toBeGreaterThan(2000);
    expect(sydney.daylight.sunH).toBeLessThan(2800);
    expect(tromso.daylight.sunH).toBeLessThan(whitby.daylight.sunH);
  });
});

// ---- Light and rain ----

describe('light and rain', () => {
  it('picks the brightest and darkest days from the observed ones', () => {
    for (const story of all()) {
      const observed = story.days.filter((day) => day.observed);
      const lights = observed.map((day) => day.light);
      expect(story.light.brightest.value).toBe(Math.max(...lights));
      expect(story.light.darkest.value).toBe(Math.min(...lights));
    }
    expect(whitby.light.brightest.date.slice(5, 7)).toBe('06');
    expect(whitby.light.ratio).toBeGreaterThan(20);
  });

  it('reports no light at all, rather than a nonsense ratio, for a polar-night day', () => {
    expect(tromso.light.darkest.value).toBe(0);
    expect(Number.isFinite(tromso.light.ratio)).toBe(false);
  });

  it('counts rain consistently', () => {
    for (const story of all()) {
      const observed = story.days.filter((day) => day.observed);
      expect(story.rain.total).toBeCloseTo(observed.reduce((total, day) => total + day.precip, 0), 6);
      expect(story.rain.wetDays).toBe(observed.filter((day) => day.precip >= 1).length);
      expect(story.rain.wettest.value).toBe(Math.max(...observed.map((day) => day.precip)));
    }
  });

  it('finds a dry spell that really was dry, with wet days either side', () => {
    for (const story of all()) {
      const { start, end, days } = story.rain.dryStreak;
      const byDate = new Map(story.days.map((day) => [day.date, day]));
      for (let date = start; date <= end; date = addDays(date, 1)) expect(byDate.get(date)!.precip).toBeLessThan(1);
      expect(addDays(start, days - 1)).toBe(end);
      const before = byDate.get(addDays(start, -1));
      const after = byDate.get(addDays(end, 1));
      if (before?.observed) expect(before.precip).toBeGreaterThanOrEqual(1);
      if (after?.observed) expect(after.precip).toBeGreaterThanOrEqual(1);
    }
    expect(whitby.rain.dryStreak).toEqual({ start: '2026-04-18', end: '2026-05-01', days: 14 });
  });

  it('never sees snow in Singapore', () => {
    expect(singapore.rain.snowDays).toBe(0);
    expect(tromso.rain.snowDays).toBeGreaterThan(20);
  });
});

// ---- The Moon ----

describe('full moons', () => {
  it('lists all thirteen, named, with the December one still to come', () => {
    for (const story of all()) {
      expect(story.moons.list).toHaveLength(13);
      expect(story.moons.list.map((moon) => moon.name)).toContain('Blue');
      expect(story.moons.list[12].verdict).toBe('upcoming');
      const { seen, glimpsed, clouded, upcoming, list } = story.moons;
      const below = list.filter((moon) => moon.verdict === 'below').length;
      expect(seen + glimpsed + clouded + upcoming + below).toBe(13);
      expect(upcoming).toBe(1);
    }
  });

  it('agrees with the cloud: a seen moon had a clear hour, a clouded one did not', () => {
    for (const story of all()) {
      for (const moon of story.moons.list) {
        if (moon.verdict === 'seen') expect(moon.bestOpacity!).toBeLessThanOrEqual(0.3);
        if (moon.verdict === 'clouded') expect(moon.bestOpacity!).toBeGreaterThan(0.65);
      }
    }
  });

  it('knows Tromsø’s summer full moons never meet a dark sky', () => {
    const below = tromso.moons.list.filter((moon) => moon.verdict === 'below').map((moon) => moon.name);
    expect(below).toEqual(['Flower', 'Blue', 'Strawberry', 'Buck']);
    expect(whitby.moons.list.some((moon) => moon.verdict === 'below')).toBe(false);
  });

  it('attaches each lunar eclipse only where it happened above the horizon', () => {
    // 28 August, around 05:13 BST: visible from western Europe before moonset.
    const sturgeon = whitby.moons.list.find((moon) => moon.name === 'Sturgeon')!;
    expect(sturgeon.eclipse?.kind).toBe('partial');
    expect(sturgeon.eclipse!.obscuration).toBeGreaterThan(0.9);
    // 3 March: total, visible from the Pacific side of the world, not from Europe.
    expect(sydney.moons.list.find((moon) => moon.name === 'Worm')!.eclipse?.kind).toBe('total');
    expect(whitby.moons.list.find((moon) => moon.name === 'Worm')!.eclipse).toBeNull();
  });
});

// ---- Nights, eclipses, showers ----

describe('nights', () => {
  it('picks a best night that is clear, dark and scored highest', () => {
    for (const story of all()) {
      const best = story.nights.best!;
      expect(best.meanCloud).toBeLessThan(0.1);
      expect(best.darkHours).toBeGreaterThanOrEqual(3);
      expect(best.score).toBe(Math.max(...story.nights.list.map((night) => night.score)));
      for (const planet of best.planets) expect(planet.altitude).toBeGreaterThan(0);
    }
    expect(whitby.nights.best!.date).toBe('2026-04-13');
    expect(whitby.nights.best!.patterns).toContain('the Plough');
  });

  it('has no dark nights to count around Tromsø’s midsummer', () => {
    expect(tromso.nights.list.length).toBeLessThan(whitby.nights.list.length - 60);
    expect(tromso.nights.list.some((night) => night.date === '2026-06-21')).toBe(false);
  });
});

describe('solar eclipse', () => {
  it('reports totality over A Coruña with the cloud at that moment', () => {
    const eclipse = coruna.solarEclipse!;
    expect(eclipse.kind).toBe('total');
    expect(eclipse.centralSeconds).toBeGreaterThan(60);
    expect(eclipse.upcoming).toBe(false);
    expect(eclipse.cloud).toBeGreaterThanOrEqual(0);
    expect(eclipse.cloud).toBeLessThanOrEqual(1);
  });

  it('reports a 90% partial over Whitby and nothing over Sydney', () => {
    expect(whitby.solarEclipse!.kind).toBe('partial');
    expect(Math.round(whitby.solarEclipse!.obscuration * 100)).toBe(90);
    expect(sydney.solarEclipse).toBeNull();
    expect(singapore.solarEclipse).toBeNull();
  });
});

describe('meteor showers', () => {
  it('judges all nine, with December’s still to come', () => {
    for (const story of all()) {
      expect(story.showers.list).toHaveLength(9);
      const geminids = story.showers.list.find((shower) => shower.name === 'Geminids')!;
      expect(geminids.verdict).toBe('upcoming');
      expect(geminids.cloud).toBeNull();
      expect(story.showers.next?.name).toBe('Geminids');
      for (const shower of story.showers.list) {
        expect(shower.rate).toBeGreaterThanOrEqual(0);
        // Nobody in an ordinary garden sees more than half the textbook rate.
        expect(shower.rate).toBeLessThanOrEqual(shower.zhr * 0.5 + 1e-9);
      }
    }
  });

  it('gives Whitby the Perseids on a clear night', () => {
    expect(whitby.showers.best?.name).toBe('Perseids');
    expect(whitby.showers.best?.verdict).toBe('clear');
    expect(whitby.showers.best!.rate).toBeGreaterThan(25);
  });

  it('rules out showers that cannot be seen from a place', () => {
    const verdict = (story: Story, name: string) => story.showers.list.find((shower) => shower.name === name)!.verdict;
    // Northern radiants never rise over Sydney; Tromsø has no darkness in August.
    expect(verdict(sydney, 'Quadrantids')).toBe('unseen');
    expect(verdict(sydney, 'Ursids')).toBe('unseen');
    expect(verdict(tromso, 'Perseids')).toBe('unseen');
    // The Eta Aquariids' radiant barely clears Whitby's horizon before dawn.
    expect(verdict(whitby, 'Eta Aquariids')).toBe('unseen');
  });

  it('only calls a shower "best" if it could actually be watched', () => {
    for (const story of all()) {
      if (story.showers.best) expect(['clear', 'moonlit']).toContain(story.showers.best.verdict);
    }
    expect(tromso.showers.best).toBeNull();
  });
});

// ---- Golden hour and sunrise ----

describe('golden hour and sunrise', () => {
  it('counts each observed evening exactly once', () => {
    for (const story of all()) {
      const observed = story.days.filter((day) => day.observed);
      expect(story.golden.count).toBe(observed.filter((day) => day.golden === 'golden').length);
      expect(story.golden.hazy).toBe(observed.filter((day) => day.golden === 'hazy').length);
      expect(story.golden.bestRun.days).toBeLessThanOrEqual(story.golden.count);
    }
  });

  it('has no golden hour on days the Sun never sets or never rises', () => {
    expect(tromso.golden.evenings).toBeLessThan(tromso.range.days - 80);
    expect(tromso.days.find((day) => day.date === '2026-06-21')!.golden).toBe('none');
  });

  it('chooses a sunrise with a clear horizon and high cloud to catch the light', () => {
    for (const story of all()) {
      const sunrise = story.sunrise!;
      expect(sunrise.low).toBeLessThan(0.2);
      expect(sunrise.high).toBeGreaterThan(0.2);
      expect(story.days.find((day) => day.date === sunrise.date)!.sunrise).toBe(sunrise.ms);
    }
  });
});

// ---- Compared with usual ----

describe('baseline', () => {
  it('compares the same dates in each of the five years before', () => {
    const baseline = whitby.baseline!;
    expect(baseline.years).toEqual([2021, 2022, 2023, 2024, 2025]);
    for (const metric of [baseline.light, baseline.rain, baseline.temp]) {
      expect(metric.values).toHaveLength(5);
      expect(metric.mean).toBeCloseTo(metric.values.reduce((a, b) => a + b, 0) / 5, 9);
      expect(metric.rank).toBeGreaterThanOrEqual(1);
      expect(metric.rank).toBeLessThanOrEqual(6);
    }
    expect(baseline.rain.now).toBeCloseTo(whitby.rain.total, 6);
    expect(baseline.light.delta).toBeCloseTo(((baseline.light.now - baseline.light.mean) / baseline.light.mean) * 100, 9);
    // Temperature differences are in degrees, not percent.
    expect(baseline.temp.delta).toBeCloseTo(baseline.temp.now - baseline.temp.mean, 9);
  });

  it('ranks this year among the others', () => {
    const baseline = whitby.baseline!;
    const warmer = baseline.temp.values.filter((value) => value > baseline.temp.now).length;
    expect(baseline.temp.rank).toBe(warmer + 1);
  });

  it('is simply absent when the history could not be fetched', () => {
    expect(tromso.baseline).toBeNull();
    expect(buildBaseline(undefined, whitby.days.filter((day) => day.observed))).toBeNull();
  });

  it('skips 29 February so leap years line up', () => {
    // A synthetic history where every day is identical except a monstrous 29 February.
    const observed = whitby.days.filter((day) => day.observed);
    const history: RawBaseline = { time: [], temperature_2m_mean: [], precipitation_sum: [], shortwave_radiation_sum: [] };
    for (let date = '2021-01-01'; date <= '2025-12-31'; date = addDays(date, 1)) {
      const leapDay = date.endsWith('-02-29');
      history.time.push(date);
      history.temperature_2m_mean.push(10);
      history.precipitation_sum.push(leapDay ? 1000 : 1);
      history.shortwave_radiation_sum.push(3.6);
    }
    const baseline = buildBaseline(history, observed)!;
    expect(baseline.rain.values).toEqual([340, 340, 340, 340, 340]);
    expect(baseline.light.values.every((value) => Math.abs(value - 340) < 1e-6)).toBe(true);
    expect(baseline.temp.mean).toBeCloseTo(10, 9);
  });
});

// ---- Sunshine ladder ----

describe('sunshine ladder', () => {
  it('ranks the place among the famous ones, highest first', () => {
    const rows = whitby.ladder!.rows;
    expect(rows).toHaveLength(famous.places.length + 1);
    expect(rows.filter((row) => row.you)).toHaveLength(1);
    const hours = rows.map((row) => row.sunHours);
    expect([...hours].sort((a, b) => b - a)).toEqual(hours);
    expect(rows.find((row) => row.you)!.sunHours).toBeCloseTo(whitby.daylight.sunH, 3);
    expect(rows[0].name).toBe('Cairo');
  });

  it('does not race a famous place against itself', () => {
    const rows = sydney.ladder!.rows;
    expect(rows.filter((row) => row.name === 'Sydney')).toHaveLength(1);
    expect(rows.find((row) => row.name === 'Sydney')!.you).toBe(true);
  });

  it('compares over the days both sides have', () => {
    const observed = whitby.days.filter((day) => day.observed) as DayInfo[];
    const short: FamousData = { end: '2026-01-10', places: [{ name: 'Testville', lat: 0, lon: 0, sun: Array.from({ length: 10 }, () => 5) }] };
    const ladder = buildLadder(observed, whitby.place, short)!;
    expect(ladder.end).toBe('2026-01-10');
    expect(ladder.rows.find((row) => row.name === 'Testville')!.sunHours).toBe(50);
    expect(ladder.rows.find((row) => row.you)!.sunHours).toBeCloseTo(observed.slice(0, 10).reduce((total, day) => total + day.sunHours, 0), 9);
  });

  it('is skipped without the famous data', () => {
    expect(buildLadder(whitby.days, whitby.place, undefined)).toBeNull();
    expect(buildStory(load('../../src/data/demo.json')).ladder).toBeNull();
  });
});

// ---- Short and awkward inputs ----

describe('awkward inputs', () => {
  /** The demo data cut down to its first few days, as on 4 January. */
  const earlyJanuary = (days: number): SkyData => {
    const data = load('../../src/data/demo.json');
    const daily = Object.fromEntries(Object.entries(data.daily).map(([key, series]) => [key, (series as unknown[]).slice(0, days)]));
    const hours = (days + 2) * 24;
    const hourly = Object.fromEntries(Object.entries(data.hourly).map(([key, series]) => [key, (series as unknown[]).slice(0, hours)]));
    return { ...data, daily: daily as unknown as SkyData['daily'], hourly: hourly as unknown as SkyData['hourly'] };
  };

  it('builds a story from only three days of data', () => {
    const story = buildStory(earlyJanuary(3), { famous });
    expect(story.range).toMatchObject({ days: 3, end: '2026-01-03', complete: false, remaining: 362 });
    expect(story.days).toHaveLength(365);
    expect(story.moons.list.filter((moon) => moon.verdict === 'upcoming').length).toBeGreaterThanOrEqual(12);
    expect(story.solarEclipse?.upcoming).toBe(true);
    expect(story.solarEclipse?.cloud).toBeNull();
    expect(story.personality.name.length).toBeGreaterThan(3);
  });

  it('copes with gaps in the archive', () => {
    const data = load('../../src/data/demo.json');
    data.daily.precipitation_sum[40] = null;
    data.daily.temperature_2m_mean[41] = null;
    for (let i = 2000; i < 2030; i++) data.hourly.cloud_cover_low[i] = null;
    const story = buildStory(data, { famous });
    expect(Number.isFinite(story.rain.total)).toBe(true);
    expect(Number.isFinite(story.daylight.sunH)).toBe(true);
    expect(story.days.every((day) => !day.observed || Number.isFinite(day.sunFraction))).toBe(true);
  });
});
