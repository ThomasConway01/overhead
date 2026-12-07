// Written by Thomas Conway
// The share card: a 1080 x 1350 portrait (4:5, the shape social feeds like best) painted
// on a canvas so it can be saved as a PNG. Everything on it comes from the Story.

import { whole } from '../lib/format';
import { placeContext } from '../lib/geo';
import { formatRange } from '../lib/time';
import type { Story } from '../lib/types';
import { MONO, NIGHT, SERIF } from './palette';
import { drawRing } from './viz/ring';

export const CARD_WIDTH = 1080;
export const CARD_HEIGHT = 1350;

// ---- The four numbers along the bottom of the card ----

export function cardStats(story: Story): { value: string; label: string }[] {
  const happened = story.moons.list.length - story.moons.upcoming;
  return [
    { value: whole(story.daylight.sunH), label: 'HOURS OF SUN' },
    { value: whole(story.nights.clearCount), label: 'CLEAR NIGHTS' },
    { value: `${story.moons.seen}/${happened}`, label: 'FULL MOONS SEEN' },
    { value: whole(story.rain.dryStreak.days), label: 'DAYS, LONGEST DRY SPELL' },
  ];
}

// ---- Fonts must be ready before the canvas asks for them, or it falls back silently ----

async function fontsReady(): Promise<void> {
  if (!document.fonts) return;
  await Promise.all([
    document.fonts.load(`300 100px ${SERIF}`),
    document.fonts.load(`italic 400 100px ${SERIF}`),
    document.fonts.load(`400 20px ${MONO}`),
  ]).catch(() => undefined);
}

/** Shrinks the font until the text fits the width, then draws it. */
function fitText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth: number, size: number, font: (size: number) => string): void {
  let current = size;
  ctx.font = font(current);
  while (ctx.measureText(text).width > maxWidth && current > 24) {
    current -= 2;
    ctx.font = font(current);
  }
  ctx.fillText(text, x, y);
}

// ---- Painting ----

export function paintCard(ctx: CanvasRenderingContext2D, story: Story): void {
  const W = CARD_WIDTH;
  const H = CARD_HEIGHT;
  const margin = 84;
  const p = NIGHT;

  // ---- Ground and frame ----
  ctx.fillStyle = p.bg;
  ctx.fillRect(0, 0, W, H);
  // A soft lift of light behind the ring, like sky glow above a horizon.
  const glow = ctx.createRadialGradient(W / 2, 470, 60, W / 2, 470, 620);
  glow.addColorStop(0, 'rgba(232, 161, 58, 0.10)');
  glow.addColorStop(1, 'rgba(232, 161, 58, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = p.line;
  ctx.lineWidth = 2;
  ctx.strokeRect(40, 40, W - 80, H - 80);

  // ---- Masthead ----
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = p.fg;
  ctx.textAlign = 'left';
  ctx.font = `italic 400 46px ${SERIF}`;
  ctx.fillText('Overhead', margin, 128);
  ctx.textAlign = 'right';
  ctx.fillStyle = p.muted;
  ctx.font = `400 22px ${MONO}`;
  ctx.letterSpacing = '3px';
  ctx.fillText(`MY SKY, ${story.year}`, W - margin, 124);
  ctx.letterSpacing = '0px';

  // ---- The year-ring ----
  drawRing(ctx, W / 2, 478, 292, story, 1, p, { centre: true });

  // ---- Place and personality ----
  ctx.textAlign = 'left';
  ctx.fillStyle = p.accent;
  ctx.font = `400 22px ${MONO}`;
  ctx.letterSpacing = '3px';
  const context = placeContext(story.place);
  ctx.fillText(context ? context.toUpperCase() : 'THE SKY OVER', margin, 880);
  ctx.letterSpacing = '0px';

  ctx.fillStyle = p.fg;
  fitText(ctx, story.place.name, margin - 4, 990, W - margin * 2, 124, (size) => `300 ${size}px ${SERIF}`);

  ctx.fillStyle = p.accent;
  fitText(ctx, story.personality.name, margin, 1062, W - margin * 2, 54, (size) => `italic 400 ${size}px ${SERIF}`);

  // ---- Four numbers ----
  ctx.strokeStyle = p.line;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(margin, 1108);
  ctx.lineTo(W - margin, 1108);
  ctx.stroke();

  const stats = cardStats(story);
  const column = (W - margin * 2) / stats.length;
  stats.forEach((stat, index) => {
    const x = margin + column * index;
    ctx.fillStyle = p.fg;
    ctx.font = `300 66px ${SERIF}`;
    ctx.fillText(stat.value, x - 2, 1192);
    // Labels wrap onto two short lines so four columns fit comfortably.
    ctx.fillStyle = p.muted;
    ctx.font = `400 17px ${MONO}`;
    ctx.letterSpacing = '2px';
    const words = stat.label.split(' ');
    const lines: string[] = [];
    let line = '';
    for (const word of words) {
      const attempt = line ? `${line} ${word}` : word;
      if (ctx.measureText(attempt).width > column - 24 && line) {
        lines.push(line);
        line = word;
      } else {
        line = attempt;
      }
    }
    lines.push(line);
    lines.forEach((text, row) => ctx.fillText(text, x, 1228 + row * 24));
    ctx.letterSpacing = '0px';
  });

  // ---- Footer: the honest date range ----
  ctx.fillStyle = p.muted;
  ctx.font = `400 17px ${MONO}`;
  ctx.letterSpacing = '2px';
  ctx.textAlign = 'right';
  const range = story.range.complete
    ? `ALL OF ${story.year}`
    : `${formatRange(story.range.start, story.range.end).toUpperCase()} ${story.year}`;
  ctx.fillText(range, W - margin, 124 + 30);
  ctx.letterSpacing = '0px';
  ctx.textAlign = 'left';
}

/** Renders the finished card to a new canvas. */
export async function renderCard(story: Story): Promise<HTMLCanvasElement> {
  await fontsReady();
  const canvas = document.createElement('canvas');
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  paintCard(canvas.getContext('2d')!, story);
  return canvas;
}

/** The card as a PNG file, ready to download or hand to the share sheet. */
export function cardFile(canvas: HTMLCanvasElement, name: string): Promise<File> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(new File([blob], name, { type: 'image/png' }));
      else reject(new Error('The card could not be turned into an image.'));
    }, 'image/png');
  });
}

/** Letters that Unicode does not split into a base letter plus an accent. */
const PLAIN_LETTERS: Record<string, string> = { ø: 'o', æ: 'ae', œ: 'oe', ß: 'ss', đ: 'd', ð: 'd', þ: 'th', ł: 'l', ı: 'i' };

/** "overhead-whitby-2026.png" */
export function cardFileName(story: Story): string {
  const slug = story.place.name
    .toLowerCase()
    .replace(/[øæœßđðþłı]/g, (letter) => PLAIN_LETTERS[letter])
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `overhead-${slug || 'sky'}-${story.year}.png`;
}
