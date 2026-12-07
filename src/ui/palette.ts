// Written by Thomas Conway
// The colour system, for canvas drawing. The same values are declared as CSS custom
// properties in styles/tokens.css; this file is their mirror for code that paints pixels.

export interface Palette {
  /** Page background. */
  bg: string;
  /** Main text and line colour. */
  fg: string;
  /** Secondary text. */
  muted: string;
  /** Hairlines and outlines. */
  line: string;
  /** The one accent: sunlight. */
  accent: string;
  /** A sunny day and a dull day, for data marks. */
  sunny: [number, number, number];
  dull: [number, number, number];
}

// ---- Night: ink background, bone type, amber accent ----
export const NIGHT: Palette = {
  bg: '#0b0e14',
  fg: '#efe9dc',
  muted: 'rgba(239, 233, 220, 0.62)',
  line: 'rgba(239, 233, 220, 0.18)',
  accent: '#e8a13a',
  sunny: [240, 176, 74],
  dull: [84, 94, 110],
};

// ---- Day: paper background, ink type, burnt-orange accent ----
export const DAY: Palette = {
  bg: '#f0ebe0',
  fg: '#10131a',
  muted: 'rgba(16, 19, 26, 0.64)',
  line: 'rgba(16, 19, 26, 0.18)',
  accent: '#b5531c',
  sunny: [226, 142, 32],
  dull: [158, 167, 178],
};

// ---- Dusk: warm umber background for the golden-hour and sunrise beats ----
export const DUSK: Palette = {
  bg: '#1d1512',
  fg: '#f3e9d8',
  muted: 'rgba(243, 233, 216, 0.64)',
  line: 'rgba(243, 233, 216, 0.18)',
  accent: '#f0b257',
  sunny: [240, 178, 87],
  dull: [98, 84, 78],
};

export type ThemeName = 'night' | 'day' | 'dusk';

export const PALETTES: Record<ThemeName, Palette> = { night: NIGHT, day: DAY, dusk: DUSK };

// ---- Typefaces, as used in canvas font strings ----
export const SERIF = '"Fraunces Variable", "Iowan Old Style", Georgia, serif';
export const MONO = '"DM Mono", ui-monospace, "SF Mono", Menlo, monospace';

/** Linear blend of two RGB triples as a CSS colour. */
export function blend(a: [number, number, number], b: [number, number, number], t: number, alpha = 1): string {
  const k = Math.min(1, Math.max(0, t));
  const channel = (i: number) => Math.round(a[i] + (b[i] - a[i]) * k);
  return alpha >= 1
    ? `rgb(${channel(0)}, ${channel(1)}, ${channel(2)})`
    : `rgba(${channel(0)}, ${channel(1)}, ${channel(2)}, ${alpha})`;
}
