// Written by Thomas Conway
// The moon calendar: every full moon of the year as a disc, drawn by what the sky did
// with it. Bright if it was seen, banded with cloud if only glimpsed, dark if hidden,
// an outline if it never met a dark sky, and dashed if it is still to come.

import { formatDateShort, localDateOf } from '../../lib/time';
import type { FullMoon, Story } from '../../lib/types';
import { svg } from '../dom';
import { staticVisual, type Visual } from './visual';

const VERDICT_WORD: Record<FullMoon['verdict'], string> = {
  seen: 'seen',
  glimpsed: 'glimpsed',
  clouded: 'clouded out',
  below: 'no dark sky',
  upcoming: 'to come',
};

/** Rows of 4, 5 and 4 for thirteen moons; rows of 4 for twelve. */
function layout(count: number): { x: number; y: number }[] {
  const rows = count === 13 ? [4, 5, 4] : count === 12 ? [4, 4, 4] : [Math.ceil(count / 3), Math.ceil(count / 3), count - 2 * Math.ceil(count / 3)];
  const positions: { x: number; y: number }[] = [];
  rows.forEach((columns, row) => {
    const gap = 400 / (columns + 0.5);
    for (let column = 0; column < columns; column++) {
      positions.push({ x: 200 + (column - (columns - 1) / 2) * gap, y: 52 + row * 126 });
    }
  });
  return positions.slice(0, count);
}

/** One moon disc plus its caption. */
function moonMark(moon: FullMoon, x: number, y: number, index: number, tz: string): SVGGElement {
  const r = 27;
  // The outer group holds the position; the inner one animates. Keeping them apart stops
  // the CSS scale animation from overriding the position.
  const anchor = svg('g', { transform: `translate(${x} ${y})` });
  const group = svg('g', { class: `moon moon--${moon.verdict} a-pop`, style: `--i:${index}` });
  anchor.append(group);

  if (moon.verdict === 'seen' || moon.verdict === 'glimpsed') {
    // A soft halo, the disc, and a few maria so it reads as the Moon and not a button.
    group.append(
      svg('circle', { r: r + 7, class: 'moon__halo' }),
      svg('circle', { r, class: 'moon__face' }),
      svg('ellipse', { cx: -8, cy: -7, rx: 8, ry: 6, class: 'moon__mare' }),
      svg('ellipse', { cx: 7, cy: 2, rx: 6, ry: 8, class: 'moon__mare' }),
      svg('ellipse', { cx: -5, cy: 11, rx: 5, ry: 3.5, class: 'moon__mare' }),
    );
  } else {
    group.append(svg('circle', { r, class: 'moon__face' }));
  }

  // Cloud bands across the disc for glimpsed and hidden moons.
  if (moon.verdict === 'glimpsed' || moon.verdict === 'clouded') {
    const bands = moon.verdict === 'glimpsed' ? [-9, 8] : [-14, -2, 10];
    for (const offset of bands) {
      group.append(svg('rect', { x: -r - 6, y: offset, width: 2 * r + 12, height: 6.5, rx: 3.25, class: 'moon__cloud' }));
    }
  }

  // A moon that never met a dark sky sits behind a horizon line.
  if (moon.verdict === 'below') {
    group.append(svg('line', { x1: -r - 8, x2: r + 8, y1: 6, y2: 6, class: 'moon__horizon' }));
  }

  // An eclipse earns a small red ring.
  if (moon.eclipse) {
    group.append(svg('circle', { r: r + 4, class: 'moon__eclipse' }));
  }

  // Caption on three short lines (name, date, verdict) so neighbours never collide.
  const date = formatDateShort(localDateOf(moon.ms, tz));
  const name = svg('text', { y: r + 20, class: 'moon__name' });
  name.textContent = moon.name;
  const when = svg('text', { y: r + 33, class: 'moon__date' });
  when.textContent = date.toUpperCase();
  const verdict = svg('text', { y: r + 44, class: 'moon__date moon__verdict' });
  verdict.textContent = (moon.eclipse ? `${VERDICT_WORD[moon.verdict]}, eclipse` : VERDICT_WORD[moon.verdict]).toUpperCase();
  group.append(name, when, verdict);
  return anchor;
}

export function moonsVisual(story: Story, label: string): Visual {
  const root = svg('svg', { viewBox: '0 0 400 380', class: 'viz__svg moons', 'aria-hidden': 'true' });
  const positions = layout(story.moons.list.length);
  story.moons.list.forEach((moon, index) => {
    root.append(moonMark(moon, positions[index].x, positions[index].y, index, story.place.tz));
  });
  return staticVisual(root, label);
}
