// Written by Thomas Conway
// The cover visual: one stripe per day of the year. Blue for sunny, pale grey for dull,
// slate for rain. Days still to come are left as faint ticks.

import { dayColour, rgbCss } from '../../lib/sky';
import type { Story } from '../../lib/types';
import { MONO, type Palette } from '../palette';
import { canvasVisual, type Visual } from './visual';

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

export function stripesVisual(story: Story, palette: Palette, label: string): Visual {
  return canvasVisual({
    label,
    duration: 1600,
    className: 'viz--stripes',
    draw(ctx, width, height, progress) {
      const count = story.days.length;
      const labelBand = 22;
      const bandHeight = height - labelBand;
      const step = width / count;
      const shown = progress * count;

      // ---- Stripes ----
      for (let i = 0; i < count; i++) {
        const day = story.days[i];
        const x = i * step;
        if (day.observed) {
          if (i > shown) break;
          ctx.fillStyle = rgbCss(dayColour(day.sunFraction, day.precip));
          // Overlap by a hair so no seams show between stripes.
          ctx.fillRect(x, 0, step + 0.6, bandHeight);
        } else {
          ctx.fillStyle = palette.line;
          ctx.fillRect(x + step * 0.25, bandHeight * 0.42, Math.max(0.5, step * 0.4), bandHeight * 0.16);
        }
      }

      // ---- Month labels along the bottom ----
      ctx.fillStyle = palette.muted;
      ctx.font = `400 10px ${MONO}`;
      ctx.textBaseline = 'alphabetic';
      ctx.letterSpacing = '0.08em';
      let dayIndex = 0;
      // On narrow screens label every other month so they never collide.
      const every = width < 420 ? 2 : 1;
      for (let month = 0; month < 12; month++) {
        const x = dayIndex * step;
        ctx.fillRect(x, bandHeight + 4, 1, 4);
        if (month % every === 0) ctx.fillText(MONTHS[month], x + 3, height - 2);
        dayIndex += new Date(Date.UTC(story.year, month + 1, 0)).getUTCDate();
      }
      ctx.letterSpacing = '0px';
    },
  });
}
