// Written by Thomas Conway
// The tapestry: every hour of the year as one cell. Days run along one axis, the 24 hours
// of the local clock along the other, and each cell is painted the colour the sky was:
// night, twilight, blue, or grey with cloud. On a tall screen the days run downwards
// like a scarf; on a wide one they run left to right.

import { skyColour } from '../../lib/sky';
import { HOUR_MS } from '../../lib/time';
import type { Story } from '../../lib/types';
import { MONO, type Palette } from '../palette';
import { canvasVisual, type Visual } from './visual';

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

// ---- The picture itself, built once per story ----

const imageCache = new WeakMap<Story, HTMLCanvasElement>();

/** Rows per hour. The Sun's height is interpolated between hours so dawn and dusk draw as smooth curves. */
const STEPS = 4;
const ROWS = 24 * STEPS;

/** Linear blend that tolerates a missing value on either side. */
function lerp(a: number, b: number, t: number): number {
  if (Number.isNaN(a)) return b;
  if (Number.isNaN(b)) return a;
  return a + (b - a) * t;
}

/** A 365 x 96 pixel image: x is the day of the year, y is the local time in quarter hours. */
function hourImage(story: Story): HTMLCanvasElement {
  const cached = imageCache.get(story);
  if (cached) return cached;

  const days = story.days.length;
  const canvas = document.createElement('canvas');
  canvas.width = days;
  canvas.height = ROWS;
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(days, ROWS);
  const { hours } = story;
  const last = hours.sunAlt.length - 1;

  for (let d = 0; d < days; d++) {
    const day = story.days[d];
    for (let row = 0; row < ROWS; row++) {
      // The middle of this quarter hour.
      const ms = day.startMs + ((row + 0.5) / STEPS) * HOUR_MS;
      let colour: [number, number, number];
      let alpha = 255;
      if (day.observed) {
        const position = (ms - hours.startMs) / HOUR_MS;
        const index = Math.floor(position);
        if (index >= 0 && index < last) {
          const t = position - index;
          colour = skyColour(
            lerp(hours.sunAlt[index], hours.sunAlt[index + 1], t),
            lerp(hours.opacity[index], hours.opacity[index + 1], t),
          );
        } else {
          colour = skyColour(-30, 0.5);
        }
      } else {
        // Days still to come: only the shape of the daylight is known, so sketch it faintly.
        const up = day.sunrise !== null && day.sunset !== null ? ms >= day.sunrise && ms <= day.sunset : day.dayLengthH > 12;
        colour = [239, 233, 220];
        alpha = up ? 34 : 8;
      }
      const offset = (row * days + d) * 4;
      image.data[offset] = colour[0];
      image.data[offset + 1] = colour[1];
      image.data[offset + 2] = colour[2];
      image.data[offset + 3] = alpha;
    }
  }
  ctx.putImageData(image, 0, 0);
  imageCache.set(story, canvas);
  return canvas;
}

// ---- The slide visual ----

export function tapestryVisual(story: Story, palette: Palette, label: string): Visual {
  return canvasVisual({
    label,
    duration: 2200,
    draw(ctx, width, height, progress) {
      const image = hourImage(story);
      const days = story.days.length;
      const portrait = height > width * 1.05;
      // Margins hold the axis labels.
      const left = portrait ? 34 : 30;
      const top = portrait ? 16 : 4;
      const bottom = portrait ? 4 : 18;
      const plotWidth = width - left;
      const plotHeight = height - top - bottom;

      ctx.imageSmoothingEnabled = false;
      ctx.font = `400 9.5px ${MONO}`;
      ctx.fillStyle = palette.muted;
      ctx.letterSpacing = '0.06em';

      if (portrait) {
        // ---- Days run downwards, hours left to right ----
        ctx.save();
        ctx.beginPath();
        ctx.rect(left, top, plotWidth, plotHeight * progress);
        ctx.clip();
        // Rotate the day-by-hour image a quarter turn so days become rows.
        ctx.translate(left, top);
        ctx.transform(0, plotHeight / days, plotWidth / ROWS, 0, 0, 0);
        ctx.drawImage(image, 0, 0);
        ctx.restore();

        // Hour labels across the top, month labels down the side.
        ctx.textBaseline = 'alphabetic';
        ctx.textAlign = 'center';
        for (const hour of [0, 6, 12, 18, 24]) {
          const x = left + (hour / 24) * plotWidth;
          ctx.textAlign = hour === 0 ? 'left' : hour === 24 ? 'right' : 'center';
          ctx.fillText(String(hour).padStart(2, '0'), x, top - 5);
        }
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        let dayIndex = 0;
        for (let month = 0; month < 12; month++) {
          const y = top + (dayIndex / days) * plotHeight;
          ctx.fillRect(left - 6, y, 4, 1);
          ctx.fillText(MONTHS[month], 0, y + 3);
          dayIndex += new Date(Date.UTC(story.year, month + 1, 0)).getUTCDate();
        }
      } else {
        // ---- Days run left to right, hours downwards ----
        ctx.save();
        ctx.beginPath();
        ctx.rect(left, top, plotWidth * progress, plotHeight);
        ctx.clip();
        ctx.drawImage(image, left, top, plotWidth, plotHeight);
        ctx.restore();

        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        for (const hour of [0, 6, 12, 18, 24]) {
          const y = top + (hour / 24) * plotHeight;
          ctx.textBaseline = hour === 0 ? 'top' : hour === 24 ? 'bottom' : 'middle';
          ctx.fillText(String(hour).padStart(2, '0'), left - 8, y);
        }
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        let dayIndex = 0;
        for (let month = 0; month < 12; month++) {
          const x = left + (dayIndex / days) * plotWidth;
          ctx.fillRect(x, top + plotHeight + 4, 1, 4);
          ctx.fillText(MONTHS[month], x + 3, height - 1);
          dayIndex += new Date(Date.UTC(story.year, month + 1, 0)).getUTCDate();
        }
      }
      ctx.letterSpacing = '0px';
    },
  });
}
