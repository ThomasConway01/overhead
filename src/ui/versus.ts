// Written by Thomas Conway
// "Compare with a friend's town": the head-to-head maths, its copy, and the slide that shows it.
// The comparison itself is pure (and unit tested); only the bottom of the file touches the DOM.

import type { SlideCopy } from '../lib/copy';
import { listOf, whole } from '../lib/format';
import { formatDateShort } from '../lib/time';
import type { Story } from '../lib/types';
import { el } from './dom';
import type { Slide } from './slides';
import { staticVisual } from './viz/visual';

// ---- The six rounds ----

export interface Round {
  label: string;
  /** How the win reads in a sentence: "X wins on <phrase>". */
  phrase: string;
  home: number;
  away: number;
  /** -1 home wins, 1 away wins, 0 level. */
  winner: -1 | 0 | 1;
  format(value: number): string;
}

export interface Duel {
  rounds: Round[];
  homeWins: number;
  awayWins: number;
}

export function buildDuel(home: Story, away: Story): Duel {
  const round = (label: string, phrase: string, pick: (story: Story) => number, lowerWins = false, format: (value: number) => string = whole): Round => {
    const a = pick(home);
    const b = pick(away);
    // Compare what will actually be printed, so "12 v 12" is never called a win.
    const shownA = format(a);
    const shownB = format(b);
    const lead = shownA === shownB ? 0 : (a > b ? -1 : 1) * (lowerWins ? -1 : 1);
    return { label, phrase, home: a, away: b, winner: lead as -1 | 0 | 1, format };
  };
  const rounds = [
    round('Hours of sunshine', 'sunshine', (s) => s.daylight.sunH),
    round('Clear nights', 'clear nights', (s) => s.nights.clearCount),
    round('Full moons seen', 'full moons', (s) => s.moons.seen),
    round('Golden hours', 'golden hours', (s) => s.golden.count),
    round('Longest dry spell', 'dry spells', (s) => s.rain.dryStreak.days, false, (value) => `${whole(value)} d`),
    round('Wet days', 'staying dry', (s) => s.rain.wetDays, true),
  ];
  return {
    rounds,
    homeWins: rounds.filter((r) => r.winner === -1).length,
    awayWins: rounds.filter((r) => r.winner === 1).length,
  };
}

// ---- The words ----

export function writeVersus(home: Story, away: Story, duel: Duel): SlideCopy {
  const a = home.place.name;
  const b = away.place.name;
  const { homeWins, awayWins, rounds } = duel;
  const won = (side: -1 | 1) => rounds.filter((r) => r.winner === side).map((r) => r.phrase);

  let headline: string;
  if (homeWins === awayWins) {
    headline = `*${a}* v *${b}*: a draw, **${homeWins}–${awayWins}**. Diplomatic.`;
  } else {
    const [winner, high, low] = homeWins > awayWins ? [a, homeWins, awayWins] : [b, awayWins, homeWins];
    headline = low === 0 ? `*${winner}* takes it, **${high}–0**. Brutal.` : `*${winner}* takes it, **${high}–${low}**.`;
  }

  const homeList = won(-1);
  const awayList = won(1);
  const body = [
    homeList.length > 0 && `${a} wins on ${listOf(homeList)}.`,
    awayList.length > 0 && `${b} wins on ${listOf(awayList)}.`,
    home.personality.key === away.personality.key
      ? `For the record, both skies are *${home.personality.name}*. They would get on.`
      : `For the record, ${a} is *${home.personality.name}* and ${b} is *${away.personality.name}*.`,
  ]
    .filter(Boolean)
    .join(' ');

  // Say so if the two stories cover slightly different days (time zones, or the saved demo).
  const sameSpan = home.range.end === away.range.end;
  return {
    kicker: 'Head to head',
    headline,
    body,
    note: sameSpan
      ? 'Same year, same method. Fewer wet days counts as a win; gardeners may disagree.'
      : `${a} runs to ${formatDateShort(home.range.end)}, ${b} to ${formatDateShort(away.range.end)}. Fewer wet days counts as a win.`,
  };
}

// ---- The slide ----

export function versusSlide(home: Story, away: Story): Slide {
  const duel = buildDuel(home, away);
  const copy = writeVersus(home, away, duel);
  return {
    id: 'versus',
    title: 'Head to head',
    theme: 'night',
    layout: 'split',
    copy,
    visual() {
      const table = el(
        'div',
        { className: 'duel' },
        el(
          'div',
          { className: 'duel__head' },
          el('span', { className: 'duel__place' }, home.place.name),
          el('span', { className: 'duel__score' }, `${duel.homeWins}–${duel.awayWins}`),
          el('span', { className: 'duel__place duel__place--away' }, away.place.name),
        ),
      );
      duel.rounds.forEach((r, index) => {
        const total = r.home + r.away || 1;
        table.append(
          el(
            'div',
            { className: 'duel__row a-fade', style: `--i:${index * 22}; --share:${((r.home / total) * 100).toFixed(1)}%` },
            el('span', { className: `duel__value${r.winner === -1 ? ' is-winner' : ''}` }, r.format(r.home)),
            el('span', { className: 'duel__label' }, r.label),
            el('span', { className: `duel__value duel__value--away${r.winner === 1 ? ' is-winner' : ''}` }, r.format(r.away)),
            el('span', { className: 'duel__bar' }, el('i', {})),
          ),
        );
      });
      const label = `${home.place.name} against ${away.place.name}: ${duel.rounds
        .map((r) => `${r.label}, ${r.format(r.home)} against ${r.format(r.away)}`)
        .join('; ')}.`;
      return staticVisual(table, label, 'viz--flow');
    },
  };
}
