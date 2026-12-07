// Written by Thomas Conway
// The golden-hour calendar: a row per month, a dot per evening. Gold where the low sun
// got through, a dim gold where it was hazy, a faint mark where cloud called it off.

import { monthOf } from '../../lib/time';
import type { Story } from '../../lib/types';
import { svg } from '../dom';
import { staticVisual, type Visual } from './visual';

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

export function goldenVisual(story: Story, label: string): Visual {
  const root = svg('svg', { viewBox: '0 0 400 330', class: 'viz__svg golden', 'aria-hidden': 'true' });
  const left = 44;
  const columnGap = (392 - left) / 31;
  const rowGap = 26;
  const top = 22;

  // ---- Month labels down the side ----
  MONTHS.forEach((month, index) => {
    const text = svg('text', { x: 4, y: top + index * rowGap + 3.5, class: 't-mono t-muted' });
    text.textContent = month;
    root.append(text);
  });

  // ---- One dot per evening ----
  story.days.forEach((day, index) => {
    const row = monthOf(day.date) - 1;
    const column = Number(day.date.slice(8, 10)) - 1;
    const cx = left + (column + 0.5) * columnGap;
    const cy = top + row * rowGap;
    const kind = day.observed ? day.golden : 'future';
    // Golden evenings are drawn larger, so the eye finds the good runs.
    const r = kind === 'golden' ? 4.3 : kind === 'hazy' ? 3.4 : kind === 'clouded' ? 2.2 : 1.6;
    root.append(svg('circle', { cx, cy, r, class: `golden__dot golden__dot--${kind} a-fade`, style: `--i:${index}` }));
  });

  return staticVisual(root, label);
}
