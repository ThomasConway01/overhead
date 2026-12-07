// Written by Thomas Conway
// Unit tests for the logic that lives beside the UI but needs no browser: the running
// order of slides, the head-to-head comparison, the share card's numbers and file name,
// the eclipse geometry, the timing of slides and the error messages.

import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import famousJson from '../../src/data/famous.json';
import { ApiError } from '../../src/lib/api';
import { buildStory, type FamousData } from '../../src/lib/story';
import type { SkyData, Story } from '../../src/lib/types';
import { cardFileName, cardStats } from '../../src/ui/card';
import { plain } from '../../src/ui/dom';
import { explainCompareError, explainError } from '../../src/ui/errors';
import { slideDuration } from '../../src/ui/player';
import { announce, buildSlides } from '../../src/ui/slides';
import { buildDuel, writeVersus } from '../../src/ui/versus';
import { separationFor } from '../../src/ui/viz/eclipse';
import { featuredShower } from '../../src/ui/viz/showers';

const famous = famousJson as FamousData;
const load = (path: string): SkyData => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8')) as SkyData;

let whitby: Story;
let tromso: Story;
let sydney: Story;

beforeAll(() => {
  whitby = buildStory(load('../../src/data/demo.json'), { famous });
  tromso = buildStory(load('../fixtures/tromso.json'), { famous });
  sydney = buildStory(load('../fixtures/sydney.json'), { famous });
});

// ---- Running order ----

describe('slides', () => {
  it('runs all fourteen beats in order for a place that has everything', () => {
    expect(buildSlides(whitby).map((slide) => slide.id)).toEqual([
      'cover', 'hours', 'daylight', 'ladder', 'light', 'rain', 'golden',
      'sunrise', 'moons', 'night', 'eclipse', 'showers', 'baseline', 'personality',
    ]);
  });

  it('drops the beats that do not apply, keeping the rest in order', () => {
    const ids = buildSlides(sydney).map((slide) => slide.id);
    expect(ids).not.toContain('eclipse');
    expect(ids).not.toContain('baseline');
    expect(ids[0]).toBe('cover');
    expect(ids[ids.length - 1]).toBe('personality');
  });

  it('uses only the three themes, opening and closing at night', () => {
    const slides = buildSlides(whitby);
    for (const slide of slides) expect(['night', 'day', 'dusk']).toContain(slide.theme);
    expect(slides[0].theme).toBe('night');
    expect(slides[slides.length - 1].theme).toBe('night');
  });

  it('announces each slide to screen readers without markup', () => {
    const slides = buildSlides(whitby);
    expect(announce(slides[0], 0, 15)).toMatch(/^Slide 1 of 15\. The sky over Whitby, wrapped\. 340 days of it so far/);
    expect(announce(slides[8], 8, 15)).not.toContain('*');
  });

  it('gives longer slides longer on screen, within sensible limits', () => {
    const durations = buildSlides(whitby).map(slideDuration);
    for (const duration of durations) {
      expect(duration).toBeGreaterThanOrEqual(9_000);
      expect(duration).toBeLessThanOrEqual(17_000);
    }
    const byId = Object.fromEntries(buildSlides(whitby).map((slide) => [slide.id, slideDuration(slide)]));
    expect(byId.moons).toBeGreaterThan(byId.personality);
  });
});

describe('plain', () => {
  it('strips emphasis and figure markers', () => {
    expect(plain('The **Perseids** peaked, and your sky was *clear*.')).toBe('The Perseids peaked, and your sky was clear.');
    expect(plain('No markup here.')).toBe('No markup here.');
  });
});

// ---- Head to head ----

describe('comparison', () => {
  it('scores six rounds, where fewer wet days wins', () => {
    const duel = buildDuel(whitby, tromso);
    expect(duel.rounds).toHaveLength(6);
    expect(duel.homeWins + duel.awayWins).toBeLessThanOrEqual(6);

    const sunshine = duel.rounds.find((round) => round.label === 'Hours of sunshine')!;
    expect(sunshine.home).toBe(whitby.daylight.sunH);
    expect(sunshine.winner).toBe(-1);

    const wet = duel.rounds.find((round) => round.label === 'Wet days')!;
    expect(wet.home).toBe(154);
    expect(wet.away).toBe(194);
    expect(wet.winner).toBe(-1);
  });

  it('is symmetrical: swapping the towns swaps the score', () => {
    const forward = buildDuel(whitby, sydney);
    const reverse = buildDuel(sydney, whitby);
    expect(forward.homeWins).toBe(reverse.awayWins);
    expect(forward.awayWins).toBe(reverse.homeWins);
  });

  it('calls a town against itself a draw, with no round won', () => {
    const duel = buildDuel(whitby, whitby);
    expect(duel.homeWins).toBe(0);
    expect(duel.awayWins).toBe(0);
    expect(writeVersus(whitby, whitby, duel).headline).toContain('a draw, **0–0**');
  });

  it('names the winner and what each town won on', () => {
    const duel = buildDuel(whitby, sydney);
    const copy = writeVersus(whitby, sydney, duel);
    expect(duel.awayWins).toBeGreaterThan(duel.homeWins);
    expect(copy.headline).toMatch(/^\*Sydney\* takes it, \*\*\d–\d\*\*\./);
    expect(copy.body).toContain('Sydney wins on sunshine');
    // Same character on both sides is said once. Repeating the name reads like a mistake.
    expect(copy.body).toContain('both skies are *The Dramatist*');
    expect(copy.body).not.toContain('Sydney is *The Dramatist*');
    // The two stories end a day apart (time zones), and the note says so.
    expect(copy.note).toContain('Whitby runs to 6 Dec, Sydney to 7 Dec');
  });

  it('names both characters when the two skies differ', () => {
    const copy = writeVersus(whitby, tromso, buildDuel(whitby, tromso));
    expect(copy.body).toContain('Whitby is *The Dramatist* and Tromsø is *The Long Game*');
  });
});

// ---- Share card ----

describe('share card', () => {
  it('shows four numbers straight from the story', () => {
    expect(cardStats(whitby)).toEqual([
      { value: '1,765', label: 'HOURS OF SUN' },
      { value: '62', label: 'CLEAR NIGHTS' },
      { value: '6/12', label: 'FULL MOONS SEEN' },
      { value: '14', label: 'DAYS, LONGEST DRY SPELL' },
    ]);
  });

  it('names the file after the place, safely', () => {
    expect(cardFileName(whitby)).toBe('overhead-whitby-2026.png');
    expect(cardFileName(tromso)).toBe('overhead-tromso-2026.png');
    const odd = (name: string) => cardFileName({ ...whitby, place: { ...whitby.place, name } });
    expect(odd('A Coruña')).toBe('overhead-a-coruna-2026.png');
    expect(odd('St. John\'s / "Quoted"')).toBe('overhead-st-john-s-quoted-2026.png');
    expect(odd('東京')).toBe('overhead-sky-2026.png');
  });
});

// ---- Visual geometry ----

describe('eclipse geometry', () => {
  /** Share of a unit disc covered by an equal disc whose centre is `d` radii away. */
  const covered = (d: number) => (2 * Math.acos(d / 2) - (d / 2) * Math.sqrt(4 - d * d)) / Math.PI;

  it('places the Moon so that it covers exactly the stated share of the Sun', () => {
    for (const share of [0.1, 0.5, 0.83, 0.9, 0.99]) {
      expect(covered(separationFor(share))).toBeCloseTo(share, 3);
    }
  });

  it('moves the discs together as the eclipse deepens', () => {
    expect(separationFor(0.9)).toBeLessThan(separationFor(0.5));
    expect(separationFor(0.5)).toBeLessThan(separationFor(0.1));
    expect(separationFor(0.001)).toBeLessThanOrEqual(2);
  });
});

describe('featured meteor shower', () => {
  it('leads with a shower that was worth watching', () => {
    expect(featuredShower(whitby)?.name).toBe('Perseids');
  });

  it('falls back to the next one due when the year has been a washout', () => {
    expect(featuredShower(tromso)?.name).toBe('Geminids');
    expect(featuredShower(tromso)?.verdict).toBe('upcoming');
  });
});

// ---- Error messages ----

describe('error messages', () => {
  it('explains each kind of failure in plain words and always offers the demo', () => {
    const kinds = ['offline', 'timeout', 'rate-limit', 'server', 'bad-data', 'too-early'] as const;
    const messages = kinds.map((kind) => explainError(new ApiError(kind, 'internal detail')));
    expect(new Set(messages).size).toBeGreaterThanOrEqual(5);
    for (const message of messages) {
      expect(message).toContain('demo town');
      expect(message).not.toContain('internal detail');
      expect(message).not.toMatch(/error|failed|invalid/i);
    }
    expect(explainError(new ApiError('server', 'x'), 'Whitby')).toContain('for Whitby');
    expect(explainError(new Error('boom'))).toContain('on our side');
  });

  it('has shorter versions for the compare form', () => {
    expect(explainCompareError(new ApiError('offline', 'x'))).toContain('no comparison for now');
    expect(explainCompareError(new ApiError('rate-limit', 'x'))).toContain('slow down');
    expect(explainCompareError(new TypeError('boom'))).toBe('Something went wrong on our side. Try again.');
  });
});
