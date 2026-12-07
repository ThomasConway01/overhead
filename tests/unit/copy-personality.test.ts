// Written by Thomas Conway
// Unit tests for the words and the closing personality. The copy is checked on five very
// different real places: it must never leak a broken number, and it must say the honest
// thing in each edge case (unfinished year, polar night, totality, no history).

import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import famousJson from '../../src/data/famous.json';
import { writeCopy, type SlideCopy, type SlideId } from '../../src/lib/copy';
import { CHARACTERS, describePersonality, measureTraits, pickCharacter, type SkyTraits } from '../../src/lib/personality';
import { buildStory, type FamousData } from '../../src/lib/story';
import type { SkyData, Story } from '../../src/lib/types';

const famous = famousJson as FamousData;
const load = (path: string): SkyData => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8')) as SkyData;

const stories: Record<string, Story> = {};
const copy: Record<string, Record<SlideId, SlideCopy | null>> = {};

beforeAll(() => {
  const files = {
    whitby: '../../src/data/demo.json',
    tromso: '../fixtures/tromso.json',
    coruna: '../fixtures/a-coruna.json',
    sydney: '../fixtures/sydney.json',
    singapore: '../fixtures/singapore.json',
  };
  for (const [name, file] of Object.entries(files)) {
    stories[name] = buildStory(load(file), { famous });
    copy[name] = writeCopy(stories[name]);
  }
});

// ---- Copy hygiene, for every slide of every place ----

describe('copy for every place', () => {
  it('never leaks a broken value or unbalanced markup', () => {
    for (const [place, slides] of Object.entries(copy)) {
      for (const [id, slide] of Object.entries(slides)) {
        if (!slide) continue;
        for (const [field, text] of Object.entries(slide)) {
          const where = `${place} / ${id} / ${field}: ${text}`;
          expect(text.length, where).toBeGreaterThan(0);
          expect(text, where).not.toMatch(/NaN|undefined|null|Infinity|\[object/);
          expect(text, where).not.toMatch(/\s{2,}|\s[.,;]/);
          // Markup is only *emphasis* and **figures**, and every marker is closed.
          const stripped = text.replace(/\*\*(.+?)\*\*/g, '$1').replace(/\*(.+?)\*/g, '$1');
          expect(stripped, where).not.toContain('*');
        }
        // Kickers and notes are plain; only headlines and bodies carry emphasis.
        expect(slide.kicker, `${place} / ${id}`).not.toContain('*');
        expect(slide.note, `${place} / ${id}`).not.toContain('*');
      }
    }
  });

  it('always has a cover, an ending, and at least three slides (the hackathon minimum)', () => {
    for (const slides of Object.values(copy)) {
      expect(slides.cover).not.toBeNull();
      expect(slides.personality).not.toBeNull();
      expect(slides.share).not.toBeNull();
      expect(Object.values(slides).filter(Boolean).length).toBeGreaterThanOrEqual(11);
    }
  });

  it('keeps headlines short enough to read at a glance', () => {
    for (const [place, slides] of Object.entries(copy)) {
      for (const [id, slide] of Object.entries(slides)) {
        if (slide) expect(slide.headline.length, `${place} / ${id}: ${slide.headline}`).toBeLessThanOrEqual(110);
      }
    }
  });

  it('has no exclamation marks or emoji: wry, not shouty', () => {
    for (const slides of Object.values(copy)) {
      for (const slide of Object.values(slides)) {
        if (!slide) continue;
        const text = Object.values(slide).join(' ');
        expect(text).not.toContain('!');
        expect(text).not.toMatch(/\p{Extended_Pictographic}/u);
      }
    }
  });
});

// ---- Saying the honest thing ----

describe('honesty about the data', () => {
  it('says the year is unfinished, with the exact dates', () => {
    const { cover, share } = copy.whitby;
    expect(cover!.headline).toBe('The sky over *Whitby*, wrapped.');
    expect(cover!.body).toContain('**340 days** of it so far');
    expect(cover!.body).toContain('1 January to 6 December');
    expect(cover!.body).toContain('25 days still to be written');
    expect(cover!.note).toContain('saved demo copy');
    expect(share!.note).toContain('1 Jan to 6 Dec 2026');
  });

  it('says so when the whole year is in', () => {
    const complete: Story = { ...stories.whitby, demo: false, range: { start: '2026-01-01', end: '2026-12-31', days: 365, complete: true, remaining: 0 } };
    const slides = writeCopy(complete);
    expect(slides.cover!.body).toContain('All **365 days** of it');
    expect(slides.cover!.note).not.toContain('demo');
    expect(slides.share!.note).toBe('2026, all of it.');
  });

  it('flags extremes that are still ahead rather than claiming them', () => {
    expect(copy.whitby.daylight!.body).toContain('Shortest so far: 1 January');
    expect(copy.whitby.daylight!.body).toContain('the true shortest is still ahead');
    expect(copy.whitby.moons!.headline).toContain('**6** of the 12 so far');
    expect(copy.whitby.moons!.body).toContain('The Cold Moon on 24 December is still to come.');
  });

  it('leaves out the beats it has no data for', () => {
    expect(copy.whitby.baseline).not.toBeNull();
    expect(copy.tromso.baseline).toBeNull();
    expect(copy.sydney.eclipse).toBeNull();
    expect(copy.whitby.eclipse).not.toBeNull();
  });

  it('calls its meteor rates estimates', () => {
    expect(copy.whitby.showers!.note).toMatch(/estimates/);
    expect(copy.whitby.showers!.headline).toContain('**Perseids**');
  });
});

// ---- Edge cases get their own words ----

describe('edge cases', () => {
  it('describes polar day and night in Tromsø', () => {
    expect(copy.tromso.hours!.body).toContain('midnight sun');
    expect(copy.tromso.daylight!.body).toMatch(/For \d+ days the sun never set\. For \d+ days it never rose\./);
    expect(copy.tromso.light!.headline).toBe('Your darkest day got *no sunlight at all*.');
    expect(copy.tromso.moons!.body).toContain('Four never met a dark sky');
    expect(copy.tromso.showers!.headline).toBe('Not a vintage year for shooting stars. *So far.*');
  });

  it('describes totality over A Coruña and a partial eclipse over Whitby', () => {
    expect(copy.coruna.eclipse!.headline).toBe('For **80 seconds**, the Moon switched your Sun off.');
    expect(copy.coruna.eclipse!.body).toContain('Totality, right over your roof.');
    expect(copy.whitby.eclipse!.headline).toBe('The Moon ate **90%** of your Sun, then gave it back.');
    expect(copy.whitby.eclipse!.kicker).toBe('12 August, 19:08');
    expect(copy.whitby.eclipse!.body).toContain('up in the west');
  });

  it('describes the equator’s steady days', () => {
    expect(copy.singapore.hours!.body).toContain('the sun keeps office hours');
    expect(copy.singapore.hours!.note).toBe('Local clock time.');
    expect(copy.whitby.hours!.note).toContain('when the clocks change');
  });

  it('places you correctly on the sunshine ladder', () => {
    expect(copy.whitby.ladder!.headline).toBe('More sun than *Reykjavík*. Less than *London*, which stings.');
    expect(copy.tromso.ladder!.headline).toBe('Less sun than *Reykjavík*. That takes real commitment.');
    // Top of the ladder: a made-up place sunnier than Cairo.
    const sunny: Story = {
      ...stories.whitby,
      ladder: { end: '2026-12-06', rows: [{ name: 'Whitby', sunHours: 4000, you: true }, ...stories.whitby.ladder!.rows.filter((row) => !row.you)] },
    };
    expect(writeCopy(sunny).ladder!.headline).toBe('Sunnier than *all nine* of them. Yes, including Cairo.');
  });

  it('handles a place where it never rained', () => {
    const desert: Story = {
      ...stories.whitby,
      rain: { ...stories.whitby.rain, total: 0, wetDays: 0, snowDays: 0, wettest: { date: '2026-01-01', value: 0 } },
    };
    expect(writeCopy(desert).rain!.headline).toBe('It did not rain. *At all.*');
  });

  it('mentions a lunar eclipse only where it could be seen', () => {
    expect(copy.whitby.moons!.body).toContain('On 28 August at 05:13 Earth\'s shadow covered 97% of it');
    expect(copy.sydney.moons!.body).toContain('the Moon slid *fully into Earth\'s shadow*');
    expect(copy.tromso.moons!.body).not.toContain('shadow');
  });
});

// ---- Personality ----

describe('personality', () => {
  const traits = (overrides: Partial<SkyTraits>): SkyTraits => ({
    sunShare: 0.45,
    wetShare: 0.35,
    intensity: 5,
    clearNightShare: 0.2,
    swing: 0.2,
    dayRange: 8,
    dryStreak: 12,
    wettest: 25,
    goldenShare: 0.45,
    ...overrides,
  });

  it('has ten distinct characters, each with a name and a line', () => {
    expect(CHARACTERS).toHaveLength(10);
    expect(new Set(CHARACTERS.map((character) => character.key)).size).toBe(10);
    for (const character of CHARACTERS) {
      expect(character.name).toMatch(/^The /);
      expect(character.blurb.length).toBeGreaterThan(30);
      expect(character.blurb).not.toContain('!');
    }
  });

  it('keeps every score between 0 and 1 whatever the weather', () => {
    const extremes = [
      traits({}),
      traits({ sunShare: 0, wetShare: 1, clearNightShare: 0, swing: 0, dayRange: 0, dryStreak: 0, wettest: 0, goldenShare: 0, intensity: 0 }),
      traits({ sunShare: 1, wetShare: 0, clearNightShare: 1, swing: 0.5, dayRange: 24, dryStreak: 365, wettest: 300, goldenShare: 1, intensity: 60 }),
    ];
    for (const sample of extremes) {
      for (const character of CHARACTERS) {
        const score = character.score(sample);
        expect(score, character.key).toBeGreaterThanOrEqual(0);
        expect(score, character.key).toBeLessThanOrEqual(1);
      }
    }
  });

  it('casts recognisable skies in the right roles', () => {
    expect(pickCharacter(traits({ sunShare: 0.78, wetShare: 0.06, clearNightShare: 0.7, swing: 0.08, dryStreak: 120 })).key).toBe('show-off');
    expect(pickCharacter(traits({ sunShare: 0.2, wetShare: 0.5, swing: 0.12, clearNightShare: 0.05, dayRange: 9, goldenShare: 0.2 })).key).toBe('grey-area');
    expect(pickCharacter(traits({ dayRange: 24, sunShare: 0.3, wetShare: 0.45, clearNightShare: 0.04 })).key).toBe('long-game');
    // Little and often beats everything else, even a polar year.
    expect(pickCharacter(traits({ dayRange: 24, sunShare: 0.3, wetShare: 0.57, intensity: 4 })).key).toBe('drizzler');
    expect(pickCharacter(traits({ dayRange: 0.15, swing: 0.12, wetShare: 0.76, intensity: 9, sunShare: 0.48, clearNightShare: 0.05 })).key).toBe('metronome');
  });

  it('casts the five real places', () => {
    expect(stories.whitby.personality.key).toBe('dramatist');
    expect(stories.tromso.personality.key).toBe('long-game');
    expect(stories.singapore.personality.key).toBe('metronome');
    for (const story of Object.values(stories)) {
      expect(CHARACTERS.map((character) => character.key)).toContain(story.personality.key);
      expect(describePersonality(story)).toEqual(story.personality);
    }
  });

  it('measures traits from the story', () => {
    const measured = measureTraits(stories.whitby);
    expect(measured.sunShare).toBe(stories.whitby.daylight.sunShare);
    expect(measured.wetShare).toBeCloseTo(154 / 340, 9);
    expect(measured.dryStreak).toBe(14);
    expect(measured.dayRange).toBeGreaterThan(9.5);
    expect(measured.swing).toBeGreaterThan(0.1);
    expect(measured.swing).toBeLessThan(0.45);
  });

  it('shows four dials from 0 to 100 and names the result on the slide', () => {
    expect(stories.whitby.personality.traits.map((trait) => trait.label)).toEqual(['Brightness', 'Dampness', 'Drama', 'Night life']);
    expect(copy.whitby.personality!.headline).toBe('Your sky is **The Dramatist**.');
    expect(copy.whitby.personality!.body).toBe(stories.whitby.personality.blurb);
  });
});
