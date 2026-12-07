// Written by Thomas Conway
// The running order. Takes a Story and returns the list of slides to show: each one
// pairs its copy with a theme and a function that builds its visual. Beats that do not
// apply to a place (no eclipse there, no history available) are simply left out.

import { writeCopy, type SlideCopy, type SlideId } from '../lib/copy';
import { percent, whole } from '../lib/format';
import { formatDate } from '../lib/time';
import type { Story } from '../lib/types';
import { el, plain } from './dom';
import { PALETTES, type ThemeName } from './palette';
import { baselineVisual, ladderVisual, traitsList } from './viz/charts';
import { domeVisual } from './viz/dome';
import { eclipseVisual } from './viz/eclipse';
import { goldenVisual } from './viz/golden';
import { lightVisual } from './viz/light';
import { moonsVisual } from './viz/moons';
import { rainVisual } from './viz/rain';
import { ringVisual } from './viz/ring';
import { showersVisual } from './viz/showers';
import { stripesVisual } from './viz/stripes';
import { sunriseVisual } from './viz/sunrise';
import { tapestryVisual } from './viz/tapestry';
import type { Visual } from './viz/visual';

export interface Slide {
  id: string;
  /** Short name for the progress bar and screen-reader announcements. */
  title: string;
  theme: ThemeName;
  copy: SlideCopy;
  /** "banner" stacks text over a full-width visual at every screen size. */
  layout: 'split' | 'banner';
  visual(): Visual;
  /** Extra controls under the copy (the share slide's buttons). */
  actions?: () => HTMLElement;
}

// ---- The personality slide's visual: the year-ring as an emblem, with the four dials ----

function personaVisual(story: Story, label: string): Visual {
  const ring = ringVisual(story, PALETTES.night, { centre: true }, label);
  ring.el.removeAttribute('role');
  ring.el.removeAttribute('aria-label');
  const wrapper = el('div', { className: 'viz persona', role: 'img', 'aria-label': label }, ring.el, traitsList(story));
  return { el: wrapper, play: (reduced) => ring.play(reduced), destroy: () => ring.destroy() };
}

// ---- Theme, layout, title, accessible description and visual for each beat ----

type Recipe = {
  title: string;
  theme: ThemeName;
  layout?: 'banner';
  label(story: Story): string;
  visual(story: Story, label: string): Visual;
};

const RECIPES: Record<Exclude<SlideId, 'share'>, Recipe> = {
  cover: {
    title: 'Cover',
    theme: 'night',
    layout: 'banner',
    label: (s) => `A strip of ${s.range.days} coloured stripes, one per day of ${s.year}: blue for sunny days, grey for dull ones, slate for rain.`,
    visual: (s, label) => stripesVisual(s, PALETTES.night, label),
  },
  hours: {
    title: 'Every hour',
    theme: 'night',
    label: (s) => `A chart of every hour of the year in ${s.place.name}, coloured by the sky: dark at night, blue when clear, grey under cloud.`,
    visual: (s, label) => tapestryVisual(s, PALETTES.night, label),
  },
  daylight: {
    title: 'Daylight',
    theme: 'day',
    label: (s) =>
      `A ring of 365 spokes, one per day. Longer spokes are longer days; brighter spokes were sunnier. ${percent(s.daylight.sunShare)} of daylight was sunshine.`,
    visual: (s, label) => ringVisual(s, PALETTES.day, { labels: true, centre: true }, label),
  },
  ladder: {
    title: 'Against the famous',
    theme: 'day',
    label: (s) =>
      `Sunshine hours ranked: ${s.ladder!.rows.map((row) => `${row.you ? s.place.name : row.name} ${whole(row.sunHours)}`).join(', ')}.`,
    visual: (s, label) => ladderVisual(s, label),
  },
  light: {
    title: 'Brightest and darkest',
    theme: 'day',
    label: (s) =>
      `Daily sunlight through the year, with the brightest day, ${formatDate(s.light.brightest.date)}, and the darkest, ${formatDate(s.light.darkest.date)}, marked.`,
    visual: (s, label) => lightVisual(s, label),
  },
  rain: {
    title: 'Rain',
    theme: 'day',
    label: (s) =>
      `Rain for each day of the year as hanging lines. The longest dry spell, ${s.rain.dryStreak.days} days from ${formatDate(s.rain.dryStreak.start)}, is bracketed.`,
    visual: (s, label) => rainVisual(s, label),
  },
  golden: {
    title: 'Golden hour',
    theme: 'dusk',
    label: (s) => `A calendar of evenings, a row per month. ${s.golden.count} are gold for a clear golden hour, ${s.golden.hazy} hazy, the rest clouded.`,
    visual: (s, label) => goldenVisual(s, label),
  },
  sunrise: {
    title: 'Sunrise',
    theme: 'dusk',
    label: (s) => `The sky at sunrise on ${formatDate(s.sunrise!.date)}: clear at the horizon with high cloud above catching the light.`,
    visual: (s, label) => sunriseVisual(s, label),
  },
  moons: {
    title: 'Full moons',
    theme: 'night',
    label: (s) =>
      `The year's ${s.moons.list.length} full moons: ${s.moons.list.map((moon) => `${moon.name} ${moon.verdict === 'below' ? 'no dark sky' : moon.verdict}`).join(', ')}.`,
    visual: (s, label) => moonsVisual(s, label),
  },
  night: {
    title: 'Best night',
    theme: 'night',
    label: (s) => `A star chart of the sky over ${s.place.name} on the night of ${formatDate(s.nights.best!.date)}, with constellations, planets and the Moon.`,
    visual: (s, label) => domeVisual(s, s.nights.best!, PALETTES.night, label),
  },
  eclipse: {
    title: 'Solar eclipse',
    theme: 'dusk',
    label: (s) => `The Sun with the Moon covering ${percent(s.solarEclipse!.obscuration)} of it.`,
    visual: (s, label) => eclipseVisual(s.solarEclipse!, label),
  },
  showers: {
    title: 'Shooting stars',
    theme: 'night',
    label: (s) => `Meteor showers of ${s.year}: ${s.showers.list.map((shower) => `${shower.name} ${shower.verdict}`).join(', ')}.`,
    visual: (s, label) => showersVisual(s, label),
  },
  baseline: {
    title: 'Compared with usual',
    theme: 'day',
    label: (s) => `Three strips comparing ${s.year} with the five years before it, for light, rain and warmth.`,
    visual: (s, label) => baselineVisual(s, label),
  },
  personality: {
    title: 'Personality',
    theme: 'night',
    label: (s) =>
      `${s.personality.name}. ${s.personality.traits.map((trait) => `${trait.label} ${trait.value} out of 100`).join(', ')}.`,
    visual: (s, label) => personaVisual(s, label),
  },
};

const ORDER: Exclude<SlideId, 'share'>[] = [
  'cover',
  'hours',
  'daylight',
  'ladder',
  'light',
  'rain',
  'golden',
  'sunrise',
  'moons',
  'night',
  'eclipse',
  'showers',
  'baseline',
  'personality',
];

/** The story's slides in order, without the closing share slide (the player adds that). */
export function buildSlides(story: Story): Slide[] {
  const copy = writeCopy(story);
  const slides: Slide[] = [];
  for (const id of ORDER) {
    const words = copy[id];
    if (!words) continue;
    const recipe = RECIPES[id];
    slides.push({
      id,
      title: recipe.title,
      theme: recipe.theme,
      layout: recipe.layout ?? 'split',
      copy: words,
      visual: () => recipe.visual(story, recipe.label(story)),
    });
  }
  return slides;
}

/** What a screen reader hears when a slide arrives. */
export function announce(slide: Slide, index: number, total: number): string {
  return `Slide ${index + 1} of ${total}. ${plain(slide.copy.headline)} ${plain(slide.copy.body)}`;
}
