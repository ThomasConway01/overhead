// Written by Thomas Conway
// The closing beat: sums a year of sky up as one of ten characters.
// Each character has a score built from plain measurements; the highest score wins.

import type { Personality, Story } from './types';

// ---- Measurements the characters are judged on ----

export interface SkyTraits {
  /** Share of daylight that was sunny, 0 to 1. */
  sunShare: number;
  /** Share of days with 1 mm of rain or more. */
  wetShare: number;
  /** Millimetres of rain per wet day. */
  intensity: number;
  /** Share of nights that were clear. */
  clearNightShare: number;
  /** Average day-to-day swing in sunniness, 0 (steady) to about 0.45 (chaos). */
  swing: number;
  /** Hours between the year's longest and shortest day. */
  dayRange: number;
  dryStreak: number;
  wettest: number;
  /** Share of evenings with a golden hour. */
  goldenShare: number;
}

export function measureTraits(story: Story): SkyTraits {
  const observed = story.days.filter((day) => day.observed);
  let swingSum = 0;
  for (let i = 1; i < observed.length; i++) {
    swingSum += Math.abs(observed[i].sunFraction - observed[i - 1].sunFraction);
  }
  const lengths = story.days.map((day) => day.dayLengthH);
  return {
    sunShare: story.daylight.sunShare,
    wetShare: story.rain.wetDays / Math.max(1, observed.length),
    intensity: story.rain.total / Math.max(1, story.rain.wetDays),
    clearNightShare: story.nights.clearCount / Math.max(1, story.nights.list.length),
    swing: swingSum / Math.max(1, observed.length - 1),
    dayRange: Math.max(...lengths) - Math.min(...lengths),
    dryStreak: story.rain.dryStreak.days,
    wettest: story.rain.wettest.value,
    goldenShare: story.golden.count / Math.max(1, story.golden.evenings),
  };
}

// ---- The cast ----

/** 0 below `low`, 1 above `high`, a straight line in between. */
const ramp = (value: number, low: number, high: number): number =>
  Math.min(1, Math.max(0, (value - low) / (high - low)));

interface Character {
  key: string;
  name: string;
  blurb: string;
  score: (traits: SkyTraits) => number;
}

export const CHARACTERS: Character[] = [
  {
    key: 'show-off',
    name: 'The Show-Off',
    blurb: 'Blue by default, golden on request. Your sky has never once apologised for anything.',
    score: (t) => ramp(t.sunShare, 0.45, 0.68) * (1 - ramp(t.wetShare, 0.2, 0.42)),
  },
  {
    key: 'grey-area',
    name: 'The Grey Area',
    blurb: 'Committed to overcast and comfortable with it. When the sun does turn up, people text each other.',
    score: (t) => (1 - ramp(t.sunShare, 0.27, 0.42)) * (1 - ramp(t.swing, 0.2, 0.3)) * 0.9,
  },
  {
    key: 'dramatist',
    name: 'The Dramatist',
    blurb: 'Four moods before lunch and a finale most evenings. Never boring, rarely convenient.',
    score: (t) => ramp(t.swing, 0.18, 0.3) * (0.6 + 0.4 * ramp(t.wettest, 20, 50)),
  },
  {
    key: 'night-owl',
    name: 'The Night Owl',
    blurb: 'Keeps a low profile by day, then clears up the moment everyone has gone to bed.',
    score: (t) => ramp(t.clearNightShare, 0.4, 0.65) * (1 - ramp(t.sunShare, 0.5, 0.7)),
  },
  {
    key: 'drizzler',
    name: 'The Drizzler',
    blurb: 'Rains little and often, like a tap nobody has got round to fixing. Rarely heavy, never far away.',
    score: (t) => ramp(t.wetShare, 0.38, 0.55) * (1 - ramp(t.intensity, 5, 10)),
  },
  {
    key: 'all-or-nothing',
    name: 'The All-or-Nothing',
    blurb: 'Weeks of nothing, then everything at once. Your sky does not believe in pacing itself.',
    score: (t) => ramp(t.dryStreak, 30, 75) * ramp(t.wettest, 25, 60),
  },
  {
    key: 'long-game',
    name: 'The Long Game',
    blurb: 'Hoards its daylight all winter, then spends the lot at midsummer. Patience is very much required.',
    score: (t) => ramp(t.dayRange, 9, 16) * 0.95,
  },
  {
    key: 'metronome',
    name: 'The Metronome',
    blurb: 'Twelve hours on, twelve hours off, all year round. The clouds do the improvising.',
    score: (t) => (1 - ramp(t.dayRange, 1, 3)) * 0.9,
  },
  {
    key: 'golden-child',
    name: 'The Golden Child',
    blurb: 'Middling by midday, magnificent by evening. Saves its best work for the last hour.',
    // Evenings that are reliably better than the days they end.
    score: (t) => ramp(t.goldenShare - t.sunShare, 0.06, 0.2) * 0.8,
  },
  {
    key: 'all-rounder',
    name: 'The All-Rounder',
    blurb: 'A bit of sun, a bit of rain, a few good nights. Nothing to excess, and nothing to complain about either.',
    score: () => 0.35,
  },
];

/** Picks the character with the highest score for a set of traits. */
export function pickCharacter(traits: SkyTraits): Character {
  return CHARACTERS.reduce((best, candidate) => (candidate.score(traits) > best.score(traits) ? candidate : best));
}

// ---- The personality shown on the slide and the share card ----

export function describePersonality(story: Story): Personality {
  const traits = measureTraits(story);
  const character = pickCharacter(traits);
  return {
    key: character.key,
    name: character.name,
    blurb: character.blurb,
    // Four dials, each 0 to 100, scaled so that real places spread across the range.
    traits: [
      { label: 'Brightness', value: Math.round(ramp(traits.sunShare, 0.15, 0.8) * 100) },
      { label: 'Dampness', value: Math.round(ramp(traits.wetShare, 0, 0.6) * 100) },
      { label: 'Drama', value: Math.round(ramp(traits.swing, 0.08, 0.34) * 100) },
      { label: 'Night life', value: Math.round(ramp(traits.clearNightShare, 0, 0.8) * 100) },
    ],
  };
}
