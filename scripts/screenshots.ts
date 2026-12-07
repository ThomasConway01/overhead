// Written by Thomas Conway
// Takes the screenshots used in the README. It opens the built site (npm run preview)
// with the saved demo town, so no network is needed and the pictures are repeatable.
//
//   npm run build && npm run preview &      (serves http://localhost:4173)
//   npm run screenshots                     (writes docs/*.png)
//
// Options: --out <dir>   where to write (default docs)
//          --all         every slide at both sizes, for visual checking
//          --base <url>  the site to photograph (default http://localhost:4173)
//          --query <q>   the page query (default ?demo)

import { mkdir } from 'node:fs/promises';
import { chromium, type Browser } from '@playwright/test';

// ---- Options ----
const args = process.argv.slice(2);
const option = (name: string, fallback: string) => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
};
const OUT = option('out', 'docs');
const BASE = option('base', 'http://localhost:4173');
const QUERY = option('query', '?demo');
const ALL = args.includes('--all');

const MOBILE = { width: 390, height: 844 };
const DESKTOP = { width: 1440, height: 900 };

// ---- Which slides to photograph at which size ----
const EVERY = ['cover', 'hours', 'daylight', 'ladder', 'light', 'rain', 'golden', 'sunrise', 'moons', 'night', 'eclipse', 'showers', 'baseline', 'personality', 'share'];
const README_MOBILE = ['cover', 'daylight', 'moons', 'night', 'rain', 'personality', 'share'];
const README_DESKTOP = ['cover', 'hours', 'moons', 'night', 'eclipse', 'share'];

async function shoot(browser: Browser, viewport: { width: number; height: number }, prefix: string, slides: string[]): Promise<void> {
  // Reduced motion gives the finished state of every animation and stops auto-advance,
  // so each picture is of the complete slide.
  const context = await browser.newContext({ viewport, deviceScaleFactor: 2, reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.on('pageerror', (error) => console.error(`  page error: ${error.message}`));

  // The landing screen.
  await page.goto(BASE);
  await page.waitForSelector('.landing__title');
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/${prefix}-landing.png` });
  console.log(`  ${prefix}-landing.png`);

  // Each slide, opened directly by its link.
  for (const slide of slides) {
    await page.goto(`${BASE}/${QUERY}#${slide}`);
    await page.reload();
    await page.waitForSelector(`.slide--${slide}`, { timeout: 30_000 });
    await page.evaluate(() => document.fonts.ready);
    // The share card is painted asynchronously once its fonts are in.
    if (slide === 'share') await page.waitForSelector('.card__canvas');
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${OUT}/${prefix}-${slide}.png` });
    console.log(`  ${prefix}-${slide}.png`);
  }
  await context.close();
}

async function main(): Promise<void> {
  await mkdir(OUT, { recursive: true });
  const browser = await chromium.launch();
  try {
    console.log(`Photographing ${BASE}/${QUERY} into ${OUT}/`);
    await shoot(browser, MOBILE, 'mobile', ALL ? EVERY : README_MOBILE);
    await shoot(browser, DESKTOP, 'desktop', ALL ? EVERY : README_DESKTOP);
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
