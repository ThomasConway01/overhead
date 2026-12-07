// Written by Thomas Conway
// The solar eclipse as it looked from this place at its peak: the Sun's disc with the
// Moon covering exactly the share of it that the astronomy says.

import { compass, percent, whole } from '../../lib/format';
import type { SolarEclipse } from '../../lib/types';
import { svg } from '../dom';
import { staticVisual, type Visual } from './visual';

/**
 * Distance between the centres of two equal discs (radius 1) whose overlap
 * covers the given fraction of one of them. Solved by bisection.
 */
export function separationFor(obscuration: number): number {
  const overlap = (d: number) => (2 * Math.acos(d / 2) - d * Math.sqrt(1 - (d / 2) ** 2)) / Math.PI;
  let low = 0;
  let high = 2;
  for (let i = 0; i < 40; i++) {
    const middle = (low + high) / 2;
    if (overlap(middle) > obscuration) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

export function eclipseVisual(eclipse: SolarEclipse, label: string): Visual {
  const root = svg('svg', { viewBox: '0 0 400 340', class: 'viz__svg eclipse', 'aria-hidden': 'true' });
  const cx = 200;
  const cy = 142;
  const radius = 76;
  const central = eclipse.centralSeconds > 0;

  // ---- Where the Moon sits ----
  // Central eclipses put it dead centre (slightly bigger for total, smaller for annular);
  // partial ones offset it up and to the right by exactly the right amount.
  const moonRadius = central ? (eclipse.kind === 'annular' ? radius * 0.94 : radius * 1.035) : radius;
  const distance = central ? 0 : separationFor(Math.min(0.999, eclipse.obscuration)) * radius;
  const angle = (-38 * Math.PI) / 180;
  const dx = Math.cos(angle) * distance;
  const dy = Math.sin(angle) * distance;

  root.append(
    svg(
      'defs',
      {},
      svg(
        'radialGradient',
        { id: 'eclipse-corona' },
        svg('stop', { offset: '0.55', 'stop-color': '#fff1cf', 'stop-opacity': central ? '0.95' : '0.5' }),
        svg('stop', { offset: '1', 'stop-color': '#fff1cf', 'stop-opacity': '0' }),
      ),
    ),
    // Glow, Sun, then the Moon sliding into place from the upper right.
    svg('circle', { cx, cy, r: radius * 1.7, fill: 'url(#eclipse-corona)', class: 'a-fade', style: '--i:10' }),
    svg('circle', { cx, cy, r: radius, class: 'eclipse__sun' }),
    svg('circle', {
      cx: cx + dx,
      cy: cy + dy,
      r: moonRadius,
      class: 'eclipse__moon a-moon',
      style: `--from-x:${Math.cos(angle) * radius * 2.4 - dx}px; --from-y:${Math.sin(angle) * radius * 2.4 - dy}px`,
    }),
  );

  // ---- Horizon and the facts of the moment ----
  root.append(svg('line', { x1: 30, x2: 370, y1: 286, y2: 286, class: 's-line' }));
  const facts = [
    central ? `${eclipse.kind.toUpperCase()} · ${whole(eclipse.centralSeconds)} S` : `${percent(eclipse.obscuration)} COVERED`,
    `SUN ${whole(eclipse.sunAltitude)}° UP, ${compass(eclipse.sunAzimuth).toUpperCase()}`,
    eclipse.cloud === null ? 'STILL TO COME' : `CLOUD ${percent(eclipse.cloud)}`,
  ];
  facts.forEach((fact, index) => {
    const anchor = index === 0 ? 'start' : index === 1 ? 'middle' : 'end';
    const text = svg('text', { x: index === 0 ? 30 : index === 1 ? 200 : 370, y: 308, class: `t-mono ${index === 0 ? 't-accent' : 't-muted'}`, 'text-anchor': anchor });
    text.textContent = fact;
    root.append(text);
  });

  return staticVisual(root, label);
}
