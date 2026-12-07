// Written by Thomas Conway
// The sky chart for the best night: the real stars, constellation figures, planets and Moon
// above this exact place at the middle of that night, drawn as if lying on your back.
// North is up and east is to the left, as on any star chart you hold overhead.

import starData from '../../data/stars.json';
import { planetPositions, starAltAz, type AltAz, type Site } from '../../lib/astro';
import type { BestNight, Story } from '../../lib/types';
import { MONO, type Palette } from '../palette';
import { canvasVisual, type Visual } from './visual';

const STARS = starData.stars as number[];
const LINES = starData.lines as number[][];
const NAMED = starData.named as unknown as Record<string, [number, number]>;

/** Bright stars worth a label when they are well up. */
const LABELLED = ['Sirius', 'Arcturus', 'Vega', 'Capella', 'Rigel', 'Betelgeuse', 'Canopus', 'Altair', 'Aldebaran', 'Antares', 'Polaris', 'Deneb'];

// ---- Everything above the horizon, worked out once per story ----

interface Sky {
  /** [x, y, magnitude] in unit-disc coordinates, brightest first. */
  stars: [number, number, number][];
  /** Polylines in unit-disc coordinates. */
  lines: [number, number][][];
  labels: { name: string; x: number; y: number; planet: boolean }[];
  moon: { x: number; y: number; illum: number; waxing: boolean } | null;
}

/** Projects altitude and azimuth onto a unit disc: zenith at the centre, horizon on the rim. */
function project({ altitude, azimuth }: AltAz): [number, number] {
  const r = (90 - altitude) / 90;
  const a = (azimuth * Math.PI) / 180;
  return [-r * Math.sin(a), -r * Math.cos(a)];
}

const skyCache = new WeakMap<Story, Sky>();

function computeSky(story: Story, night: BestNight): Sky {
  const cached = skyCache.get(story);
  if (cached) return cached;
  const site: Site = { lat: story.place.lat, lon: story.place.lon, elevation: story.place.elevation };
  const ms = night.midMs;

  const stars: Sky['stars'] = [];
  for (let i = 0; i < STARS.length; i += 3) {
    const position = starAltAz(STARS[i], STARS[i + 1], ms, site);
    if (position.altitude <= 0) continue;
    const [x, y] = project(position);
    stars.push([x, y, STARS[i + 2]]);
  }

  // Constellation figures: keep each run of points that stays above the horizon.
  const lines: Sky['lines'] = [];
  for (const line of LINES) {
    let run: [number, number][] = [];
    for (let i = 0; i < line.length; i += 2) {
      const position = starAltAz(line[i], line[i + 1], ms, site);
      if (position.altitude > 0) {
        run.push(project(position));
      } else {
        if (run.length > 1) lines.push(run);
        run = [];
      }
    }
    if (run.length > 1) lines.push(run);
  }

  const labels: Sky['labels'] = [];
  for (const planet of planetPositions(ms, site)) {
    if (planet.altitude < 3) continue;
    const [x, y] = project(planet);
    labels.push({ name: planet.name, x, y, planet: true });
  }
  for (const name of LABELLED) {
    const position = starAltAz(NAMED[name][0], NAMED[name][1], ms, site);
    if (position.altitude < 12) continue;
    const [x, y] = project(position);
    labels.push({ name, x, y, planet: false });
  }

  const moon =
    night.moon.altitude > 0 ? { ...toPoint(project(night.moon)), illum: night.moon.illum, waxing: night.moon.waxing } : null;

  const sky = { stars, lines, labels, moon };
  skyCache.set(story, sky);
  return sky;
}

const toPoint = ([x, y]: [number, number]) => ({ x, y });

// ---- Drawing ----

/** A moon disc with the correct lit fraction. The lit side faces right when waxing. */
export function drawMoon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  illum: number,
  waxing: boolean,
  lit: string,
  dark: string,
): void {
  ctx.save();
  ctx.translate(x, y);
  if (!waxing) ctx.scale(-1, 1);
  // Dark disc, then the lit half, then an ellipse that either adds to or bites into it.
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = lit;
  ctx.beginPath();
  ctx.arc(0, 0, radius, -Math.PI / 2, Math.PI / 2);
  ctx.fill();
  const terminator = Math.abs(1 - 2 * illum) * radius;
  ctx.fillStyle = illum > 0.5 ? lit : dark;
  ctx.beginPath();
  ctx.ellipse(0, 0, terminator, radius, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function domeVisual(story: Story, night: BestNight, palette: Palette, label: string): Visual {
  return canvasVisual({
    label,
    duration: 2600,
    draw(ctx, width, height, progress) {
      const sky = computeSky(story, night);
      const radius = Math.min(width, height) / 2 - 16;
      const cx = width / 2;
      const cy = height / 2;
      const scale = radius / 170;

      // ---- Horizon and compass points ----
      ctx.strokeStyle = palette.line;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = palette.muted;
      ctx.font = `400 10px ${MONO}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('N', cx, cy - radius - 9);
      ctx.fillText('S', cx, cy + radius + 9);
      ctx.fillText('E', cx - radius - 9, cy);
      ctx.fillText('W', cx + radius + 9, cy);

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.clip();

      // ---- Constellation figures, once enough stars are out to hang them on ----
      const lineAlpha = Math.max(0, (progress - 0.45) / 0.55);
      if (lineAlpha > 0) {
        ctx.globalAlpha = lineAlpha * 0.26;
        ctx.strokeStyle = palette.fg;
        ctx.lineWidth = 0.8;
        for (const line of sky.lines) {
          ctx.beginPath();
          line.forEach(([x, y], index) => {
            if (index === 0) ctx.moveTo(cx + x * radius, cy + y * radius);
            else ctx.lineTo(cx + x * radius, cy + y * radius);
          });
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }

      // ---- Stars: the brightest appear first, like eyes adjusting to the dark ----
      const shown = Math.ceil(progress * sky.stars.length);
      ctx.fillStyle = palette.fg;
      for (let i = 0; i < shown; i++) {
        const [x, y, magnitude] = sky.stars[i];
        const size = Math.max(0.45, (2.5 - 0.42 * magnitude) * scale);
        ctx.globalAlpha = Math.min(1, Math.max(0.35, 1.1 - magnitude * 0.16));
        ctx.beginPath();
        ctx.arc(cx + x * radius, cy + y * radius, size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // ---- The Moon, at its true phase ----
      if (sky.moon) {
        drawMoon(ctx, cx + sky.moon.x * radius, cy + sky.moon.y * radius, 7 * scale + 2, sky.moon.illum, sky.moon.waxing, '#f3eedf', '#2a3040');
      }
      ctx.restore();

      // ---- Labels: planets in the accent colour, a few bright stars in grey ----
      const labelAlpha = Math.max(0, (progress - 0.6) / 0.4);
      if (labelAlpha > 0) {
        ctx.globalAlpha = labelAlpha;
        ctx.font = `400 ${width < 360 ? 8.5 : 9.5}px ${MONO}`;
        ctx.textBaseline = 'middle';
        ctx.letterSpacing = '0.06em';
        for (const item of sky.labels) {
          const x = cx + item.x * radius;
          const y = cy + item.y * radius;
          if (item.planet) {
            ctx.fillStyle = palette.accent;
            ctx.beginPath();
            ctx.arc(x, y, 3 * scale + 1, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = item.planet ? palette.accent : palette.muted;
          // Keep labels inside the chart: flip to the left of the dot near the right edge.
          const flip = item.x > 0.45;
          ctx.textAlign = flip ? 'right' : 'left';
          ctx.fillText(item.name.toUpperCase(), x + (flip ? -8 : 8), y);
        }
        ctx.letterSpacing = '0px';
        ctx.globalAlpha = 1;
      }
    },
  });
}
