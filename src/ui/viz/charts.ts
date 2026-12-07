// Written by Thomas Conway
// The three plain-HTML charts: the sunshine ladder against famous places, the
// "compared with usual" strip plots, and the personality dials. HTML rather than
// canvas so they stay crisp, reflow with the layout and read sensibly to assistive tech.

import { oneDecimal, whole } from '../../lib/format';
import type { BaselineMetric, Story } from '../../lib/types';
import { el } from '../dom';
import { staticVisual, type Visual } from './visual';

// ---- Sunshine ladder ----

export function ladderVisual(story: Story, label: string): Visual {
  const rows = story.ladder!.rows;
  const max = Math.max(...rows.map((row) => row.sunHours));
  const list = el('ol', { className: 'ladder' });
  rows.forEach((row, index) => {
    list.append(
      el(
        'li',
        {
          className: `ladder__row${row.you ? ' is-you' : ''}`,
          style: `--w:${((row.sunHours / max) * 100).toFixed(1)}%; --i:${index}`,
        },
        el('span', { className: 'ladder__name' }, row.name),
        el('span', { className: 'ladder__track' }, el('i', { className: 'ladder__bar' })),
        el('span', { className: 'ladder__value' }, whole(row.sunHours)),
      ),
    );
  });
  return staticVisual(list, label, 'viz--flow');
}

// ---- Compared with usual ----

/** One strip: the previous years as ticks, their mean as a dashed line, this year as the marker. */
function strip(title: string, metric: BaselineMetric, years: number[], thisYear: number, valueText: string, index: number): HTMLElement {
  const all = [...metric.values, metric.now];
  const low = Math.min(...all);
  const high = Math.max(...all);
  const span = high - low || 1;
  // Keep everything inside 8% to 92% of the track so labels have room at the ends.
  const position = (value: number) => `${(8 + ((value - low) / span) * 84).toFixed(2)}%`;

  const axis = el('div', { className: 'strip__axis' });
  const lowest = metric.values.indexOf(Math.min(...metric.values));
  const highest = metric.values.indexOf(Math.max(...metric.values));
  metric.values.forEach((value, i) => {
    const tick = el('i', { className: 'strip__tick', style: `left:${position(value)}` });
    // Only the extreme years are named, to keep the strip uncluttered.
    if (i === lowest || i === highest) tick.append(el('b', {}, `’${String(years[i]).slice(2)}`));
    axis.append(tick);
  });
  axis.append(
    el('i', { className: 'strip__mean', style: `left:${position(metric.mean)}` }, el('b', {}, 'avg')),
    el('i', { className: 'strip__now', style: `left:${position(metric.now)}; --from:${position(metric.mean)}` }, el('b', {}, String(thisYear))),
  );

  return el(
    'div',
    { className: 'strip a-fade', style: `--i:${index * 45}` },
    el('div', { className: 'strip__head' }, el('span', { className: 'strip__title' }, title), el('span', { className: 'strip__value' }, valueText)),
    axis,
  );
}

export function baselineVisual(story: Story, label: string): Visual {
  const b = story.baseline!;
  const signed = (value: number, text: string) => `${value >= 0 ? '+' : '−'}${text}`;
  const container = el(
    'div',
    { className: 'strips' },
    strip('Light', b.light, b.years, story.year, `${whole(b.light.now)} kWh/m² · ${signed(b.light.delta, `${whole(Math.abs(b.light.delta))}%`)}`, 0),
    strip('Rain', b.rain, b.years, story.year, `${whole(b.rain.now)} mm · ${signed(b.rain.delta, `${whole(Math.abs(b.rain.delta))}%`)}`, 1),
    strip('Warmth', b.temp, b.years, story.year, `${oneDecimal(b.temp.now)}°C · ${signed(b.temp.delta, `${oneDecimal(Math.abs(b.temp.delta))}°`)}`, 2),
  );
  return staticVisual(container, label, 'viz--flow');
}

// ---- Personality dials ----

export function traitsList(story: Story): HTMLElement {
  const list = el('ul', { className: 'traits' });
  story.personality.traits.forEach((trait, index) => {
    list.append(
      el(
        'li',
        { className: 'traits__row', style: `--w:${trait.value}%; --i:${index}` },
        el('span', { className: 'traits__label' }, trait.label),
        el('span', { className: 'traits__track' }, el('i', { className: 'traits__bar' })),
        el('span', { className: 'traits__value' }, String(trait.value)),
      ),
    );
  });
  return list;
}
