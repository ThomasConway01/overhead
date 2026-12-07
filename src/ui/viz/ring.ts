// Written by Thomas Conway
// The year-ring: 365 spokes around a circle, one per day, starting at the top on 1 January
// and running clockwise. Spoke length is the day's daylight; colour is how sunny it was.
// It is the story's emblem, so the same drawing code serves the daylight slide, the
// personality slide and the share card.

import { percent } from '../../lib/format';
import type { Story } from '../../lib/types';
import { MONO, SERIF, blend, type Palette } from '../palette';
import { canvasVisual, type Visual } from './visual';

const MONTH_INITIALS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

export interface RingOptions {
  /** Month letters around the outside. */
  labels?: boolean;
  /** The sunshine share written in the middle. */
  centre?: boolean;
}

/** Draws the ring centred on (cx, cy) with outer radius `radius`. Progress sweeps it in clockwise. */
export function drawRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  story: Story,
  progress: number,
  palette: Palette,
  options: RingOptions = {},
): void {
  const inner = radius * 0.4;
  const band = radius - inner;
  const count = story.days.length;
  const shown = Math.floor(progress * count);
  // Spokes are scaled to the year's longest day, so the ring always reaches its rim.
  const longest = Math.max(1, ...story.days.map((day) => day.dayLengthH));
  const spoke = Math.max(0.6, ((2 * Math.PI * (inner + band * 0.5)) / count) * 0.62);

  ctx.save();
  ctx.lineCap = 'butt';

  // ---- Scaffolding: the inner circle ----
  ctx.strokeStyle = palette.line;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, inner - 3, 0, Math.PI * 2);
  ctx.stroke();

  // ---- Spokes ----
  for (let i = 0; i < count; i++) {
    const day = story.days[i];
    const angle = -Math.PI / 2 + ((i + 0.5) / count) * Math.PI * 2;
    const length = Math.max(1.5, (day.dayLengthH / longest) * band);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);

    if (day.observed) {
      if (i >= shown) continue;
      ctx.strokeStyle = blend(palette.dull, palette.sunny, day.sunFraction);
      ctx.lineWidth = spoke;
    } else {
      // Days still to come: the daylight is known, the weather is not.
      ctx.strokeStyle = palette.line;
      ctx.lineWidth = Math.max(0.5, spoke * 0.5);
    }
    ctx.beginPath();
    ctx.moveTo(cx + cos * inner, cy + sin * inner);
    ctx.lineTo(cx + cos * (inner + length), cy + sin * (inner + length));
    ctx.stroke();
  }

  // ---- Month ticks and initials ----
  if (options.labels) {
    ctx.fillStyle = palette.muted;
    ctx.strokeStyle = palette.line;
    ctx.lineWidth = 1;
    ctx.font = `400 ${Math.max(9, radius * 0.052)}px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let dayIndex = 0;
    for (let month = 0; month < 12; month++) {
      const daysInMonth = new Date(Date.UTC(story.year, month + 1, 0)).getUTCDate();
      const tickAngle = -Math.PI / 2 + (dayIndex / count) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(tickAngle) * (radius + 4), cy + Math.sin(tickAngle) * (radius + 4));
      ctx.lineTo(cx + Math.cos(tickAngle) * (radius + 10), cy + Math.sin(tickAngle) * (radius + 10));
      ctx.stroke();
      const labelAngle = -Math.PI / 2 + ((dayIndex + daysInMonth / 2) / count) * Math.PI * 2;
      const labelRadius = radius + Math.max(14, radius * 0.085);
      ctx.fillText(MONTH_INITIALS[month], cx + Math.cos(labelAngle) * labelRadius, cy + Math.sin(labelAngle) * labelRadius);
      dayIndex += daysInMonth;
    }
  }

  // ---- Centre: the share of daylight that was sunshine ----
  if (options.centre) {
    ctx.globalAlpha = Math.min(1, progress * 1.5);
    ctx.fillStyle = palette.fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    // On a very small ring there is no room for the caption, so the figure stands alone.
    const roomForCaption = inner * 0.115 >= 7;
    ctx.font = `300 ${inner * 0.62}px ${SERIF}`;
    ctx.fillText(percent(story.daylight.sunShare), cx, cy + inner * (roomForCaption ? 0.12 : 0.22));
    if (roomForCaption) {
      ctx.fillStyle = palette.muted;
      ctx.font = `400 ${inner * 0.115}px ${MONO}`;
      ctx.letterSpacing = '0.08em';
      ctx.fillText('OF DAYLIGHT', cx, cy + inner * 0.36);
      ctx.fillText('WAS SUNSHINE', cx, cy + inner * 0.54);
    }
    ctx.letterSpacing = '0px';
  }
  ctx.restore();
}

/** The ring as a slide visual, sized to fit its container. */
export function ringVisual(story: Story, palette: Palette, options: RingOptions, label: string): Visual {
  return canvasVisual({
    label,
    duration: 1800,
    draw(ctx, width, height, progress) {
      // Leave room for the month letters when they are shown.
      const margin = options.labels ? 0.84 : 0.98;
      const radius = (Math.min(width, height) / 2) * margin;
      drawRing(ctx, width / 2, height / 2, radius, story, progress, palette, options);
    },
  });
}
