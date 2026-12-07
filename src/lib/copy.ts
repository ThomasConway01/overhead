// Written by Thomas Conway
// The words. Every slide's kicker, headline, body and footnote is written here from the
// Story's numbers, so the voice lives in one file and can be tested without a browser.
// Light markup: *text* is italic emphasis, **text** is a highlighted figure.

import { BASELINE_YEARS } from './config';
import {
  capitalise,
  compass,
  coordinates,
  listOf,
  oneDecimal,
  ordinal,
  percent,
  plural,
  roundToFive,
  spelled,
  whole,
} from './format';
import {
  formatDate,
  formatDateLong,
  formatDuration,
  formatRange,
  formatTime,
  localDateOf,
  monthName,
  tzOffsetMs,
} from './time';
import type { Story } from './types';

export interface SlideCopy {
  kicker: string;
  headline: string;
  body: string;
  note: string;
}

export type SlideId =
  | 'cover'
  | 'hours'
  | 'daylight'
  | 'ladder'
  | 'light'
  | 'rain'
  | 'golden'
  | 'sunrise'
  | 'moons'
  | 'night'
  | 'eclipse'
  | 'showers'
  | 'baseline'
  | 'personality'
  | 'share';

/** Joins sentences, dropping any that came out empty. */
const sentences = (...parts: (string | false | null | undefined)[]): string => parts.filter(Boolean).join(' ');

// ---- Cover ----

function cover(story: Story): SlideCopy {
  const { range, place } = story;
  return {
    kicker: `Overhead · ${story.year}`,
    headline: `The sky over *${place.name}*, wrapped.`,
    body: range.complete
      ? `All **365 days** of it: every sunrise, every cloud, every moon you did or didn't look up at.`
      : `**${whole(range.days)} days** of it so far, anyway. The year isn't finished, so this is ${formatDate(range.start)} to ${formatDate(range.end)}, with ${plural(range.remaining, 'day')} still to be written.`,
    note: sentences(
      `Real weather and astronomy for ${coordinates(place.lat, place.lon)}.`,
      story.demo && 'This is the saved demo copy.',
    ),
  };
}

// ---- Every hour ----

function hours(story: Story): SlideCopy {
  const lengths = story.days.map((day) => day.dayLengthH);
  const dayRange = Math.max(...lengths) - Math.min(...lengths);
  const polar = story.daylight.midnightSunDays > 0 || story.daylight.polarNightDays > 0;
  // Daylight saving shows up as a step in the picture, so explain it where it exists.
  const january = tzOffsetMs(Date.UTC(story.year, 0, 15), story.place.tz);
  const july = tzOffsetMs(Date.UTC(story.year, 6, 15), story.place.tz);

  const shape = polar
    ? 'The band with no night in it is the midnight sun; the one with no day is the polar night. You get both.'
    : dayRange < 2
      ? 'Barely a wobble all year: this close to the equator, the sun keeps office hours.'
      : 'That swelling band of light in the middle is your year breathing in and out.';

  return {
    kicker: 'Every hour',
    headline: `**${whole(story.range.days * 24)} hours** went over your head. Here is *every one*.`,
    body: `Each line is a day, midnight to midnight. Blue was clear sky, grey was cloud, dark was night. ${shape}`,
    note: january !== july ? 'Local clock time, hence the step when the clocks change.' : 'Local clock time.',
  };
}

// ---- Daylight ----

function daylight(story: Story): SlideCopy {
  const { daylight: d, range } = story;
  const soFar = range.complete ? '' : ' so far';
  const extremes =
    d.midnightSunDays > 0 || d.polarNightDays > 0
      ? sentences(
          d.midnightSunDays > 0 && `For ${plural(d.midnightSunDays, 'day')} the sun never set.`,
          d.polarNightDays > 0 && `For ${plural(d.polarNightDays, 'day')} it never rose.`,
        )
      : sentences(
          `Longest day${d.longestAhead ? soFar : ''}: ${formatDate(d.longest.date)}, ${formatDuration(d.longest.value)}.`,
          `Shortest${d.shortestAhead ? soFar : ''}: ${formatDate(d.shortest.date)}, ${formatDuration(d.shortest.value)}${
            d.shortestAhead ? '; the true shortest is still ahead' : ''
          }.`,
        );
  return {
    kicker: 'Daylight',
    headline: `The sun was up for **${whole(d.totalH)} hours**. It got through for **${whole(d.sunH)}**.`,
    body: `So *${percent(d.sunShare)}* of your daylight was actual sunshine, and cloud kept the rest. ${extremes}`,
    note: 'One spoke per day. Length is daylight; colour is how much of it was sunny.',
  };
}

// ---- Sunshine ladder ----

const FAMOUSLY_GREY = ['London', 'Seattle', 'Reykjavík'];

function ladder(story: Story): SlideCopy | null {
  if (!story.ladder) return null;
  const { rows, end } = story.ladder;
  const index = rows.findIndex((row) => row.you);
  const you = rows[index];
  const above = rows[index - 1];
  const below = rows[index + 1];
  const top = rows[0];

  let headline: string;
  let body: string;
  if (!above) {
    headline = `Sunnier than *all ${spelled(rows.length - 1)}* of them. Yes, including ${below.name}.`;
    body = `**${whole(you.sunHours)} hours** of sunshine, ${whole(you.sunHours - below.sunHours)} clear of second place. You may be the place people move to.`;
  } else if (!below) {
    headline = `Less sun than *${above.name}*. That takes real commitment.`;
    body = `You: **${whole(you.sunHours)} hours**. ${top.name}: ${whole(top.sunHours)}. Think of it as character-building.`;
  } else {
    const sting = FAMOUSLY_GREY.includes(above.name) ? ', which stings' : '';
    headline = `More sun than *${below.name}*. Less than *${above.name}*${sting}.`;
    body = `You: **${whole(you.sunHours)} hours**. ${top.name}: ${whole(top.sunHours)}. Nobody is suggesting you move, but the numbers are there.`;
  }
  return {
    kicker: 'Against the famous',
    headline,
    body,
    note: `Same method for every place, ${formatRange(story.range.start, end)}.`,
  };
}

// ---- Brightest and darkest ----

function light(story: Story): SlideCopy {
  const { brightest, darkest, ratio } = story.light;
  const headline = !Number.isFinite(ratio)
    ? `Your darkest day got *no sunlight at all*.`
    : ratio < 3
      ? `Your brightest day got just **${oneDecimal(ratio)} times** the light of your darkest. Steady.`
      : `Your brightest day got **${whole(ratio)} times** the light of your darkest.`;
  const sameAsWettest = darkest.date === story.rain.wettest.date && story.rain.wettest.value >= 5;
  return {
    kicker: 'Brightest and darkest',
    headline,
    body: sentences(
      `*${formatDate(brightest.date)}* poured ${oneDecimal(brightest.value)} kWh of sunlight onto every square metre.`,
      darkest.value < 0.05
        ? `On *${formatDate(darkest.date)}* the sun never cleared the horizon, so it managed none.`
        : darkest.value < 0.3
          ? `*${formatDate(darkest.date)}* managed ${oneDecimal(darkest.value)}, which is roughly a fridge light.`
          : `*${formatDate(darkest.date)}* managed ${oneDecimal(darkest.value)}.`,
      sameAsWettest && 'It was also your wettest day. Of course it was.',
    ),
    note: 'Solar energy reaching the ground each day.',
  };
}

// ---- Rain ----

function rain(story: Story): SlideCopy {
  const { rain: r } = story;
  if (r.wetDays === 0) {
    return {
      kicker: 'Rain',
      headline: `It did not rain. *At all.*`,
      body: `Not one day reached a millimetre in ${whole(story.range.days)} days. Somewhere, a gardener is weeping.`,
      note: 'A wet day is 1 mm of rain or more.',
    };
  }
  const days = r.dryStreak.days;
  const headline =
    days >= 60
      ? `**${whole(days)} days** without a drop.`
      : days <= 7
        ? `Your longest dry spell lasted **${whole(days)} days**. ${capitalise(spelled(days))}.`
        : `Your longest dry spell lasted **${whole(days)} days**.`;
  return {
    kicker: 'Rain',
    headline,
    body: sentences(
      `${capitalise(formatDate(r.dryStreak.start))} to ${formatDate(r.dryStreak.end)}; hope you enjoyed it.`,
      `The rest of the year delivered **${whole(r.total)} mm** across ${plural(r.wetDays, 'wet day')}, peaking at ${oneDecimal(r.wettest.value)} mm on ${formatDate(r.wettest.date)}.`,
      r.snowDays > 0 && `Snow fell on ${whole(r.snowDays)} of them.`,
    ),
    note: 'One line per day, longer for more rain. A wet day is 1 mm or more.',
  };
}

// ---- Golden hour ----

function golden(story: Story): SlideCopy {
  const { golden: g } = story;
  return {
    kicker: 'Golden hour',
    headline: `**${plural(g.count, 'evening')}** ended in a proper golden hour.`,
    body: sentences(
      'That is the low sun getting a clear run at you before it set.',
      g.hazy > 0 && `Another ${whole(g.hazy)} were hazy attempts, and cloud called off the rest.`,
      g.bestMonth.count > 0 && `Best month: *${monthName(g.bestMonth.month)}*, with ${whole(g.bestMonth.count)}.`,
      g.bestRun.days >= 3 && `Best run: ${whole(g.bestRun.days)} in a row from ${formatDate(g.bestRun.start)}.`,
    ),
    note: 'One dot per evening, a row per month. Gold means the sun got through.',
  };
}

// ---- Sunrise ----

function sunrise(story: Story): SlideCopy | null {
  const s = story.sunrise;
  if (!s) return null;
  const time = formatTime(s.ms, story.place.tz);
  const hour = Number(time.slice(0, 2)) + Number(time.slice(3)) / 60;
  const quip =
    hour < 6
      ? `At ${time} you were, statistically, asleep.`
      : hour < 7.5
        ? `At ${time} you were, at best, looking for coffee.`
        : `At ${time} you were probably looking at a phone.`;
  return {
    kicker: 'The one that got away',
    headline: `The sunrise you would want back: **${formatDateLong(s.date)}, ${time}**.`,
    body: sentences(
      `Clear down to the horizon, with ${percent(s.high)} high cloud above it for the light to set fire to. That is the recipe.`,
      quip,
    ),
    note: `Chosen from ${whole(story.range.days)} sunrises by the cloud at each height.`,
  };
}

// ---- Full moons ----

function moons(story: Story): SlideCopy {
  const { moons: m, place } = story;
  const total = m.list.length;
  const happened = total - m.upcoming;
  const below = m.list.filter((moon) => moon.verdict === 'below').length;
  const next = m.list.find((moon) => moon.verdict === 'upcoming');

  // Lunar eclipses that happened above this horizon get a sentence each.
  const eclipses = m.list
    .filter((moon) => moon.eclipse)
    .map((moon) => {
      const e = moon.eclipse!;
      const when = `${formatDate(localDateOf(e.peakMs, place.tz))} at ${formatTime(e.peakMs, place.tz)}`;
      const what =
        e.kind === 'total'
          ? `On ${when} the Moon slid *fully into Earth's shadow*`
          : `On ${when} Earth's shadow covered ${percent(e.obscuration)} of it`;
      const sky = e.cloud === null ? '' : e.cloud < 0.4 ? ', and your sky was clear enough to watch' : ', behind cloud, naturally';
      return `${what}${sky}.`;
    });

  return {
    kicker: 'Full moons',
    headline:
      m.upcoming > 0
        ? `${story.year} has **${total} full moons**. Your sky showed you **${m.seen}** of the ${happened} so far.`
        : `${story.year} had **${total} full moons**. Your sky showed you **${m.seen}**.`,
    body: sentences(
      m.glimpsed > 0 && `${capitalise(spelled(m.glimpsed))} more peeked through gaps in the cloud.`,
      m.clouded > 0 && `Cloud kept ${spelled(m.clouded)} entirely to itself.`,
      below > 0 && `${capitalise(spelled(below))} never met a dark sky: your summer nights don't get dark enough.`,
      ...eclipses,
      next && `The ${next.name} Moon on ${formatDate(localDateOf(next.ms, place.tz))} is still to come.`,
    ),
    note: 'Judged on the night each one was fullest, by the clearest hour it was up.',
  };
}

// ---- Best night ----

function night(story: Story): SlideCopy | null {
  const best = story.nights.best;
  if (!best) return null;
  const tz = story.place.tz;
  const time = formatTime(best.midMs, tz);
  const cloud = best.meanCloud < 0.02 ? 'not a cloud' : `barely any cloud (${percent(best.meanCloud)})`;
  const moon =
    best.moonUpShare < 0.2
      ? 'and the Moon safely out of the way'
      : best.moonIllum < 0.25
        ? 'and only a sliver of Moon'
        : `and a ${percent(best.moonIllum)} Moon for company`;
  const overhead = [...best.planets.map((planet) => planet.name), ...best.patterns].slice(0, 4);

  return {
    kicker: 'Best night',
    headline: `Your clearest, darkest night was **${formatDate(best.date)}**.`,
    body: sentences(
      `${capitalise(spelled(best.darkHours))} hours of darkness, ${cloud}, ${moon}.`,
      overhead.length > 0 && `Up there at ${time}: ${listOf(overhead)}.`,
      best.showers.length > 0 && `The ${listOf(best.showers)} were active, too.`,
      `In all, **${plural(story.nights.clearCount, 'night')}** of ${whole(story.nights.list.length)} were properly clear.`,
    ),
    note: `The real sky over ${story.place.name} at ${time} on ${formatDate(localDateOf(best.midMs, tz))}. North is up.`,
  };
}

// ---- Solar eclipse ----

function eclipse(story: Story): SlideCopy | null {
  const e = story.solarEclipse;
  if (!e) return null;
  const tz = story.place.tz;
  const when = `${formatDate(localDateOf(e.peakMs, tz))}, ${formatTime(e.peakMs, tz)}`;
  const central = e.centralSeconds > 0;
  const headline = central
    ? e.kind === 'annular'
      ? `For **${whole(e.centralSeconds)} seconds**, your Sun was a *ring of fire*.`
      : `For **${whole(e.centralSeconds)} seconds**, the Moon switched your Sun off.`
    : `The Moon ate **${percent(e.obscuration)}** of your Sun, then gave it back.`;
  const sky = e.upcoming
    ? 'It has not happened yet. Find some eclipse glasses.'
    : e.cloud === null
      ? ''
      : e.cloud < 0.3
        ? 'And you had clear skies for it. Some towns have all the luck.'
        : e.cloud < 0.75
          ? `Cloud cover was ${percent(e.cloud)}, so it came down to gaps and patience.`
          : `Cloud cover: ${percent(e.cloud)}. It went a bit dim and nobody could say why.`;
  return {
    kicker: when,
    headline,
    body: sentences(
      central
        ? 'Totality, right over your roof. People cross oceans for that.'
        : `A solar eclipse, seen from exactly where you are, with the Sun ${whole(e.sunAltitude)}° up in the ${compass(e.sunAzimuth)}.`,
      sky,
    ),
    note: 'Drawn to scale: how much of the Sun the Moon covered at the peak.',
  };
}

// ---- Meteor showers ----

function showers(story: Story): SlideCopy {
  const { best, next, list } = story.showers;
  const happened = list.filter((shower) => shower.verdict !== 'upcoming' && shower.verdict !== 'unseen');
  const clouded = happened.filter((shower) => shower.verdict === 'clouded').length;
  const moonlit = happened.filter((shower) => shower.verdict === 'moonlit').length;
  // Only make a headline of a shower that was genuinely worth going outside for.
  const worthIt = best && best.rate >= 10 ? best : null;

  const headline = worthIt
    ? worthIt.verdict === 'clear'
      ? `The **${worthIt.name}** peaked on ${formatDate(worthIt.date)}, and your sky was *clear*.`
      : `The **${worthIt.name}** peaked on ${formatDate(worthIt.date)}, and got through *despite the Moon*.`
    : happened.length > 0
      ? `Not a vintage year for shooting stars. *So far.*`
      : `No meteor shower has had its night yet.`;

  const losses = worthIt
    ? clouded > 0 && `Cloud took ${spelled(clouded)} of the others.`
    : clouded > 0 &&
      `Cloud took ${clouded === happened.length ? `all ${spelled(clouded)}` : `${spelled(clouded)} of the ${spelled(happened.length)}`} peaks you could have seen${
        moonlit > 0 ? `, and a bright Moon washed out ${spelled(moonlit)} more` : ''
      }.`;

  return {
    kicker: 'Shooting stars',
    headline,
    body: sentences(
      worthIt &&
        `With cloud at ${percent(worthIt.cloud ?? 0)} that was worth roughly **${roundToFive(worthIt.rate)} an hour** from an ordinary dark garden.`,
      losses,
      next &&
        `Still to come: the *${next.name}*, night of ${formatDate(next.date)}. The Moon will be ${percent(next.moonIllum)} lit${
          next.moonUp ? '' : ' and out of the way'
        }; up to ${roundToFive(next.rate)} an hour if the cloud behaves.`,
    ),
    note: 'Rates are estimates for an ordinary dark sky, not promises.',
  };
}

// ---- Compared with usual ----

function baseline(story: Story): SlideCopy | null {
  const b = story.baseline;
  if (!b) return null;
  const size = (value: number) => whole(Math.abs(value));
  const lightWord = b.light.delta >= 1 ? `**${size(b.light.delta)}% brighter**` : b.light.delta <= -1 ? `**${size(b.light.delta)}% dimmer**` : 'just as bright';
  const rainWord = b.rain.delta >= 1 ? `**${size(b.rain.delta)}% wetter**` : b.rain.delta <= -1 ? `**${size(b.rain.delta)}% drier**` : 'just as wet';
  const tempWord =
    b.temp.delta >= 0.1
      ? `**${oneDecimal(Math.abs(b.temp.delta))}° warmer**`
      : b.temp.delta <= -0.1
        ? `**${oneDecimal(Math.abs(b.temp.delta))}° cooler**`
        : 'no warmer';

  // One line of perspective: the most extreme ranking among the years on record.
  const count = b.years.length + 1;
  const all = spelled(count);
  const rankLine =
    b.light.rank === 1
      ? `The brightest of the ${all} years, in fact.`
      : b.light.rank === count
        ? `The dullest of the ${all} years, in fact.`
        : b.rain.rank === 1
          ? `The wettest of the ${all} years, in fact.`
          : b.rain.rank === count
            ? `The driest of the ${all} years, in fact.`
            : b.temp.rank === 1
              ? `The warmest of the ${all} years, in fact.`
              : `For light, that makes it the ${ordinal(b.light.rank)} brightest of the ${all}.`;

  return {
    kicker: 'Compared with usual',
    headline: `Against its own average, ${story.year} ran ${lightWord}, ${rainWord} and ${tempWord}.`,
    body: `That is measured against the same dates in ${BASELINE_YEARS[0]} to ${BASELINE_YEARS[BASELINE_YEARS.length - 1]}. ${rankLine}`,
    note: `Small ticks are ${b.years[0]} to ${b.years[b.years.length - 1]}; the marker is ${story.year}.`,
  };
}

// ---- Personality and share ----

function personality(story: Story): SlideCopy {
  return {
    kicker: 'All things considered',
    headline: `Your sky is **${story.personality.name}**.`,
    body: story.personality.blurb,
    note: 'Scored from sunshine, rain, swings in the weather and clear nights.',
  };
}

function share(story: Story): SlideCopy {
  return {
    kicker: 'Yours to keep',
    headline: `One year of sky, *one card*.`,
    body: `Save it, post it, or settle an argument: see how ${story.place.name} did against a friend's town.`,
    note: story.range.complete
      ? `${story.year}, all of it.`
      : `${formatRange(story.range.start, story.range.end)} ${story.year}. Come back in January for the full set.`,
  };
}

// ---- All slides, in story order. Null means the beat does not apply to this place. ----

export function writeCopy(story: Story): Record<SlideId, SlideCopy | null> {
  return {
    cover: cover(story),
    hours: hours(story),
    daylight: daylight(story),
    ladder: ladder(story),
    light: light(story),
    rain: rain(story),
    golden: golden(story),
    sunrise: sunrise(story),
    moons: moons(story),
    night: night(story),
    eclipse: eclipse(story),
    showers: showers(story),
    baseline: baseline(story),
    personality: personality(story),
    share: share(story),
  };
}
