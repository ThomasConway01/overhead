// Written by Thomas Conway
// The sunrise worth getting up for, painted from its own data: the sun on the horizon and
// three bands of cloud whose density is the real cover at each height that morning.

import { percent } from '../../lib/format';
import { formatTime } from '../../lib/time';
import type { Story } from '../../lib/types';
import { seeded, svg } from '../dom';
import { staticVisual, type Visual } from './visual';

/** A band of soft cloud strokes. The more cover, the more strokes. */
function cloudBand(cover: number, y: number, spread: number, className: string, seed: number): SVGGElement {
  const group = svg('g', { class: `sunrise__band ${className} a-fade`, style: `--i:${seed * 4}` });
  const strokes = Math.round(cover * 16);
  for (let i = 0; i < strokes; i++) {
    const length = 36 + seeded(seed * 31 + i) * 70;
    const x = 20 + seeded(seed * 17 + i * 3) * (300 - length);
    const offset = (seeded(seed * 7 + i * 5) - 0.5) * spread;
    group.append(svg('rect', { x, y: y + offset, width: length, height: 5, rx: 2.5 }));
  }
  return group;
}

export function sunriseVisual(story: Story, label: string): Visual {
  const sunrise = story.sunrise!;
  const horizon = 292;
  const root = svg('svg', { viewBox: '0 0 400 360', class: 'viz__svg sunrise', 'aria-hidden': 'true' });

  // ---- Sky gradient: night blue above, rose, then amber at the horizon ----
  root.append(
    svg(
      'defs',
      {},
      svg(
        'linearGradient',
        { id: 'sunrise-sky', x1: 0, y1: 0, x2: 0, y2: 1 },
        svg('stop', { offset: '0', 'stop-color': '#232a48' }),
        svg('stop', { offset: '0.45', 'stop-color': '#6a4c6c' }),
        svg('stop', { offset: '0.74', 'stop-color': '#d0765c' }),
        svg('stop', { offset: '1', 'stop-color': '#f4b961' }),
      ),
      svg(
        'radialGradient',
        { id: 'sunrise-glow' },
        svg('stop', { offset: '0', 'stop-color': '#ffe2a6', 'stop-opacity': '0.9' }),
        svg('stop', { offset: '1', 'stop-color': '#ffe2a6', 'stop-opacity': '0' }),
      ),
      svg('clipPath', { id: 'sunrise-clip' }, svg('rect', { x: 0, y: 0, width: 340, height: horizon, rx: 4 })),
    ),
  );

  // ---- The scene, clipped at the horizon ----
  const scene = svg('g', { 'clip-path': 'url(#sunrise-clip)' });
  scene.append(
    svg('rect', { x: 0, y: 0, width: 340, height: horizon, fill: 'url(#sunrise-sky)' }),
    svg('circle', { cx: 170, cy: horizon, r: 120, fill: 'url(#sunrise-glow)', class: 'a-fade', style: '--i:20' }),
    svg('circle', { cx: 170, cy: horizon, r: 34, class: 'sunrise__sun a-sunrise' }),
    cloudBand(sunrise.high, 70, 46, 'sunrise__band--high', 1),
    cloudBand(sunrise.mid, 158, 36, 'sunrise__band--mid', 2),
    cloudBand(sunrise.low, 244, 30, 'sunrise__band--low', 3),
  );
  root.append(scene);

  // ---- Ground line and the time ----
  root.append(svg('line', { x1: 0, x2: 340, y1: horizon, y2: horizon, class: 's-fg' }));
  const time = svg('text', { x: 170, y: horizon + 24, class: 't-mono t-fg', 'text-anchor': 'middle' });
  time.textContent = `SUNRISE ${formatTime(sunrise.ms, story.place.tz)}`;
  root.append(time);

  // ---- Cloud cover at each height, labelled down the right-hand side ----
  const layers: [string, number, number][] = [
    ['HIGH', sunrise.high, 70],
    ['MID', sunrise.mid, 158],
    ['LOW', sunrise.low, 244],
  ];
  for (const [name, cover, y] of layers) {
    const title = svg('text', { x: 352, y: y - 2, class: 't-mono t-muted' });
    title.textContent = name;
    const value = svg('text', { x: 352, y: y + 14, class: 't-mono t-fg' });
    value.textContent = percent(cover);
    root.append(svg('line', { x1: 340, x2: 348, y1: y + 2, y2: y + 2, class: 's-line' }), title, value);
  }

  return staticVisual(root, label);
}
