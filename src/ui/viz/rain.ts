// Written by Thomas Conway
// The rain chart: one line per day hanging from a ceiling, longer for more rain, so the
// year reads like rain falling. The longest dry spell is bracketed above the line and the
// wettest day is called out.

import { oneDecimal } from '../../lib/format';
import { daysBetween, formatDateShort } from '../../lib/time';
import type { Story } from '../../lib/types';
import { svg } from '../dom';
import { staticVisual, type Visual } from './visual';

const MONTHS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

export function rainVisual(story: Story, label: string): Visual {
  const width = 400;
  const height = 340;
  const left = 8;
  const right = 392;
  const ceiling = 64;
  const floor = 300;
  const count = story.days.length;
  const step = (right - left) / count;
  const xOf = (dayIndex: number) => left + (dayIndex + 0.5) * step;
  const root = svg('svg', { viewBox: `0 0 ${width} ${height}`, class: 'viz__svg rain', 'aria-hidden': 'true' });

  // ---- Scale: square-root, so drizzle is still visible next to a downpour ----
  const max = Math.max(5, story.rain.wettest.value);
  const drop = (mm: number) => Math.sqrt(mm / max) * (floor - ceiling);

  // ---- Month initials and the ceiling line ----
  let dayIndex = 0;
  for (let month = 0; month < 12; month++) {
    const daysInMonth = new Date(Date.UTC(story.year, month + 1, 0)).getUTCDate();
    const text = svg('text', { x: xOf(dayIndex + daysInMonth / 2 - 0.5), y: ceiling - 34, class: 't-mono t-muted', 'text-anchor': 'middle' });
    text.textContent = MONTHS[month];
    root.append(text, svg('line', { x1: xOf(dayIndex) - step / 2, x2: xOf(dayIndex) - step / 2, y1: ceiling - 5, y2: ceiling, class: 's-line' }));
    dayIndex += daysInMonth;
  }
  root.append(svg('line', { x1: left, x2: right, y1: ceiling, y2: ceiling, class: 's-line' }));

  // ---- One falling line per observed day ----
  const wettestIndex = daysBetween(story.range.start, story.rain.wettest.date);
  story.days.forEach((day, index) => {
    if (!day.observed || day.precip < 0.1) return;
    root.append(
      svg('line', {
        x1: xOf(index),
        x2: xOf(index),
        y1: ceiling + 1,
        y2: ceiling + 1 + Math.max(1.5, drop(day.precip)),
        class: `rain__drop a-fall${index === wettestIndex ? ' rain__drop--max' : ''}`,
        'stroke-width': Math.max(0.6, step * 0.62),
        style: `--i:${index}`,
      }),
    );
  });

  // ---- Days still to come: a dotted continuation of the ceiling ----
  if (!story.range.complete) {
    root.append(svg('line', { x1: xOf(story.range.days), x2: right, y1: ceiling, y2: ceiling, class: 'rain__future' }));
  }

  // ---- The dry spell, bracketed above the ceiling ----
  const dry = story.rain.dryStreak;
  if (dry.days >= 2) {
    const from = xOf(daysBetween(story.range.start, dry.start)) - step / 2;
    const to = xOf(daysBetween(story.range.start, dry.end)) + step / 2;
    const middle = (from + to) / 2;
    const bracket = svg('path', { d: `M${from} ${ceiling - 7} V${ceiling - 13} H${to} V${ceiling - 7}`, class: 'rain__bracket a-fade', style: '--i:90' });
    const text = svg('text', {
      x: Math.min(right - 40, Math.max(left + 40, middle)),
      y: ceiling - 19,
      class: 't-mono t-accent a-fade',
      'text-anchor': 'middle',
      style: '--i:90',
    });
    text.textContent = `${dry.days} DRY DAYS`;
    root.append(bracket, text);
  }

  // ---- The wettest day, labelled at the foot of its line ----
  if (story.rain.wettest.value > 0) {
    const x = xOf(wettestIndex);
    const anchor = x > width * 0.7 ? 'end' : x < width * 0.3 ? 'start' : 'middle';
    const text = svg('text', { x, y: floor + 20, class: 't-mono t-fg a-fade', 'text-anchor': anchor, style: '--i:100' });
    text.textContent = `${oneDecimal(story.rain.wettest.value)} MM · ${formatDateShort(story.rain.wettest.date).toUpperCase()}`;
    root.append(text);
  }

  return staticVisual(root, label);
}
