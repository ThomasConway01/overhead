// Written by Thomas Conway
// Brightest versus darkest day. Two discs whose areas are in the true ratio of the light
// each day received, above a year-long strip of daily light with both days marked.

import { oneDecimal } from '../../lib/format';
import { daysBetween, formatDateShort } from '../../lib/time';
import type { Story } from '../../lib/types';
import { svg } from '../dom';
import { staticVisual, type Visual } from './visual';

export function lightVisual(story: Story, label: string): Visual {
  const root = svg('svg', { viewBox: '0 0 400 350', class: 'viz__svg light', 'aria-hidden': 'true' });
  const { brightest, darkest } = story.light;

  // ---- The two discs: equal light per unit area, so area carries the comparison ----
  const big = 74;
  const small = Math.max(2.5, big * Math.sqrt(darkest.value / Math.max(0.001, brightest.value)));
  const discY = 92;
  const caption = (x: number, date: string, value: number, delay: number) => {
    const day = svg('text', { x, y: discY + big + 26, class: 't-mono t-fg a-fade', 'text-anchor': 'middle', style: `--i:${delay}` });
    day.textContent = formatDateShort(date).toUpperCase();
    const amount = svg('text', { x, y: discY + big + 42, class: 't-mono t-muted a-fade', 'text-anchor': 'middle', style: `--i:${delay}` });
    amount.textContent = `${oneDecimal(value)} KWH/M²`;
    return [day, amount];
  };
  root.append(
    svg('circle', { cx: 122, cy: discY, r: big + 12, class: 'light__glow a-pop', style: '--i:0' }),
    svg('circle', { cx: 122, cy: discY, r: big, class: 'light__sun a-pop', style: '--i:0' }),
    svg('circle', { cx: 300, cy: discY + big - small, r: small, class: 'light__dim a-pop', style: '--i:6' }),
    // A baseline both discs sit on, so the small one is findable.
    svg('line', { x1: 30, x2: 370, y1: discY + big + 6, y2: discY + big + 6, class: 's-line' }),
    ...caption(122, brightest.date, brightest.value, 4),
    ...caption(300, darkest.date, darkest.value, 10),
  );

  // ---- The year of daily light along the bottom ----
  const left = 8;
  const right = 392;
  const base = 340;
  const tall = 74;
  const count = story.days.length;
  const step = (right - left) / count;
  const brightIndex = daysBetween(story.range.start, brightest.date);
  const darkIndex = daysBetween(story.range.start, darkest.date);
  const max = Math.max(0.1, brightest.value);

  story.days.forEach((day, index) => {
    if (!day.observed) return;
    const x = left + (index + 0.5) * step;
    const marked = index === brightIndex || index === darkIndex;
    root.append(
      svg('line', {
        x1: x,
        x2: x,
        y1: base,
        y2: base - Math.max(1, (day.light / max) * tall),
        class: `light__bar a-rise${marked ? ' light__bar--marked' : ''}`,
        'stroke-width': Math.max(0.6, step * 0.62),
        style: `--i:${index}`,
      }),
    );
  });

  // Small pointers above the two marked days.
  for (const [index, value] of [[brightIndex, brightest.value], [darkIndex, darkest.value]] as const) {
    const x = left + (index + 0.5) * step;
    const y = base - Math.max(1, (value / max) * tall) - 6;
    root.append(svg('path', { d: `M${x - 3.5} ${y - 6} L${x + 3.5} ${y - 6} L${x} ${y} Z`, class: 'light__pointer a-fade', style: '--i:110' }));
  }

  return staticVisual(root, label);
}
