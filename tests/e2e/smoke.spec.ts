// Written by Thomas Conway
// Browser smoke tests. Each one drives the real built app the way a visitor would,
// with the public APIs replaced by fixtures. Together they cover: search to share card,
// the honest partial-year wording, failures and the offline demo, keyboard and touch
// control, reduced motion, shared links, postcodes and the town comparison.

import { statSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { demoData, mockApis } from './mock';

const WHITBY = { id: 2634032, name: 'Whitby', admin1: 'England', country: 'United Kingdom' };
const SCARBOROUGH = { id: 2638419, name: 'Scarborough', admin1: 'England', country: 'United Kingdom', latitude: 54.28 };

// ---- Helpers ----

/** Types a place into the search box and submits it. */
async function search(page: Page, query: string): Promise<void> {
  await page.getByRole('combobox', { name: 'Town or postcode' }).fill(query);
  await page.getByRole('button', { name: 'Look up' }).click();
}

/** The id of the slide on screen ("cover", "moons", ...). */
const currentSlide = (page: Page) => page.locator('.player').getAttribute('data-slide');

/** Waits for the story to open on its cover. */
async function expectCover(page: Page, place: string): Promise<void> {
  await expect(page.locator('.slide--cover .slide__headline')).toHaveText(`The sky over ${place}, wrapped.`, { timeout: 20_000 });
}

// ---- The main journey ----

test('search for a town, tap through every slide, save the share card', async ({ page }) => {
  const log = await mockApis(page, demoData(), { results: [WHITBY] });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('What did your sky');

  // Typing shows suggestions from the geocoder.
  const input = page.getByRole('combobox', { name: 'Town or postcode' });
  await input.fill('Whitby');
  await expect(page.getByRole('option', { name: /Whitby/ })).toBeVisible();
  await page.getByRole('button', { name: 'Look up' }).click();

  // The loading screen names the place, then the story opens on its cover.
  await expect(page.locator('.loading__name')).toHaveText('Whitby');
  await expectCover(page, 'Whitby');
  await expect(page).toHaveURL(/\?p=om:2634032/);
  await expect(page).toHaveTitle(/The sky over Whitby/);

  // Exactly three weather requests, each to the keyless archive.
  expect(log.archive).toHaveLength(3);
  expect(log.archive.join(' ')).not.toMatch(/apikey|api_key|token/i);

  // Step through to the end, checking every slide as it passes.
  const seen: string[] = [];
  for (let step = 0; step < 20; step++) {
    const id = (await currentSlide(page))!;
    seen.push(id);

    const headline = await page.locator('.slide__headline').innerText();
    const body = await page.locator('.slide__body').innerText();
    expect(headline.length, `${id} has a headline`).toBeGreaterThan(10);
    expect(`${headline} ${body}`, `${id} copy is clean`).not.toMatch(/NaN|undefined|null|Infinity|\*/);

    // Every slide carries a visual with a text alternative, and it has real size.
    const visual = page.locator(".slide__viz > .viz");
    await expect(visual).toHaveAttribute('aria-label', /.{20,}/);
    const box = (await visual.boundingBox())!;
    expect(box.width, `${id} visual width`).toBeGreaterThan(200);
    expect(box.height, `${id} visual height`).toBeGreaterThan(120);

    if (id === 'share') break;
    await page.getByRole('button', { name: 'Next slide' }).click();
    await expect(page.locator('.player')).not.toHaveAttribute('data-slide', id);
  }
  expect(seen).toEqual(['cover', 'hours', 'daylight', 'ladder', 'light', 'rain', 'golden', 'sunrise', 'moons', 'night', 'eclipse', 'showers', 'baseline', 'personality', 'share']);

  // The card downloads as a real PNG named after the place.
  await expect(page.locator('.card__canvas')).toBeVisible();
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save the card' }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe('overhead-whitby-2026.png');
  expect(statSync(await download.path()).size).toBeGreaterThan(40_000);
  await expect(page.locator('.share__status')).toContainText('Saved');
});

test('says honestly that the year is not finished', async ({ page }) => {
  await mockApis(page);
  await page.goto('/?p=om:2634032');
  await expectCover(page, 'Whitby');
  await expect(page.locator('.slide__body')).toContainText('340 days of it so far');
  await expect(page.locator('.slide__body')).toContainText('1 January to 6 December');
  await expect(page.locator('.slide__body')).toContainText('25 days still to be written');
});

// ---- Failures ----

test('a failing weather API gives a clear message, a retry, and the demo town', async ({ page }) => {
  await mockApis(page, demoData(), { archiveStatus: 500 });
  await page.goto('/');
  await search(page, 'Whitby');

  const status = page.locator('.search__status');
  await expect(status).toContainText('The weather archive sent back something we couldn’t use for Whitby', { timeout: 20_000 });
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  await expect(page).toHaveURL(/\/$/);

  // The demo town needs no API at all.
  await page.getByRole('button', { name: 'Open the demo town' }).click();
  await expectCover(page, 'Whitby');
  await expect(page.locator('.slide__note')).toContainText('saved demo copy');
});

test('being rate limited is explained without blame', async ({ page }) => {
  await mockApis(page, demoData(), { archiveStatus: 429 });
  await page.goto('/?p=om:2634032');
  await expect(page.locator('.search__status')).toContainText('asked us to slow down', { timeout: 20_000 });
});

test('the demo town works with the network gone', async ({ page }) => {
  await mockApis(page, demoData(), { offline: true });
  await page.goto('/');
  await search(page, 'Whitby');
  await expect(page.locator('.search__status')).toContainText('Can’t reach the weather archive', { timeout: 20_000 });

  await page.getByTestId('demo').click();
  await expectCover(page, 'Whitby');
  await expect(page).toHaveURL(/\?demo/);
});

test('losing only the five-year history drops that one slide, not the story', async ({ page }) => {
  await mockApis(page, demoData(), { failBaseline: true });
  await page.goto('/?p=om:2634032#personality');
  await expect(page.locator('.slide--personality')).toBeVisible({ timeout: 20_000 });
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('.player')).toHaveAttribute('data-slide', 'showers');
});

test('a town that does not exist gets a helpful nudge', async ({ page }) => {
  await mockApis(page);
  await page.goto('/');
  await search(page, 'Nowhereville');
  await expect(page.locator('.search__status')).toContainText('Couldn’t find “Nowhereville”');
});

// ---- Control ----

test('the whole story can be driven from the keyboard', async ({ page }) => {
  await mockApis(page);
  await page.goto('/?demo');
  await expectCover(page, 'Whitby');

  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.player')).toHaveAttribute('data-slide', 'hours');
  await page.keyboard.press('Space');
  await expect(page.locator('.player')).toHaveAttribute('data-slide', 'daylight');
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('.player')).toHaveAttribute('data-slide', 'hours');
  await page.keyboard.press('End');
  await expect(page.locator('.player')).toHaveAttribute('data-slide', 'share');
  await page.keyboard.press('Home');
  await expect(page.locator('.player')).toHaveAttribute('data-slide', 'cover');

  // Screen readers are told what each slide says.
  await expect(page.locator('.player [aria-live]')).toContainText('Slide 1 of 15. The sky over Whitby, wrapped.');

  // Escape closes the story and returns to the search.
  await page.keyboard.press('Escape');
  await expect(page.getByRole('combobox', { name: 'Town or postcode' })).toBeVisible();
});

test('tapping the right of the slide goes forward, the left goes back', async ({ page }) => {
  await mockApis(page);
  await page.goto('/?demo');
  await expectCover(page, 'Whitby');
  const box = (await page.locator('.player__stage').boundingBox())!;

  await page.mouse.click(box.x + box.width * 0.85, box.y + box.height * 0.5);
  await expect(page.locator('.player')).toHaveAttribute('data-slide', 'hours');
  await page.mouse.click(box.x + box.width * 0.1, box.y + box.height * 0.5);
  await expect(page.locator('.player')).toHaveAttribute('data-slide', 'cover');
});

test('with reduced motion the story never advances on its own', async ({ page }) => {
  await mockApis(page);
  await page.goto('/?demo');
  await expectCover(page, 'Whitby');
  // It starts paused, and offers to play.
  await expect(page.getByRole('button', { name: 'Play: advance automatically' })).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(page.locator('.progress__seg').first()).toHaveAttribute('style', /--p:\s*0\.0000/);
});

test('with motion allowed the story advances by itself and can be paused', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ reducedMotion: 'no-preference', baseURL });
  const page = await context.newPage();
  await mockApis(page);
  await page.goto('/?demo');
  await expectCover(page, 'Whitby');

  // Pausing holds the slide; playing lets it move on to the next one unaided.
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.waitForTimeout(800);
  await expect(page.locator('.player')).toHaveAttribute('data-slide', 'cover');
  await page.getByRole('button', { name: 'Play: advance automatically' }).click();
  await expect(page.locator('.player')).toHaveAttribute('data-slide', 'hours', { timeout: 20_000 });
  await context.close();
});

// ---- Links, postcodes and comparisons ----

test('a shared link opens the right place on the right slide', async ({ page }) => {
  await mockApis(page, demoData(), { results: [WHITBY] });
  await page.goto('/?p=om:2634032#moons');
  await expect(page.locator('.slide--moons .slide__headline')).toContainText('13 full moons', { timeout: 20_000 });
  // Thirteen moons are drawn, one of them still to come.
  await expect(page.locator('.moon')).toHaveCount(13);
  await expect(page.locator('.moon--upcoming')).toHaveCount(1);
});

test('a UK postcode is understood', async ({ page }) => {
  await mockApis(page);
  await page.goto('/');
  await search(page, 'YO21');
  await expectCover(page, 'YO21');
  await expect(page).toHaveURL(/\?p=pc:YO21/);
});

test('comparing with a friend’s town adds a head-to-head', async ({ page }) => {
  await mockApis(page, demoData(), { results: [WHITBY, SCARBOROUGH] });
  await page.goto('/?p=om:2634032#share');
  await expect(page.locator('.slide--share')).toBeVisible({ timeout: 20_000 });

  await page.getByLabel('Settle it: compare with a friend’s town').fill('Scarborough');
  await page.getByRole('button', { name: 'Compare' }).click();

  await expect(page.locator('.slide--versus .slide__headline')).toContainText('Whitby', { timeout: 20_000 });
  await expect(page.locator('.duel__place--away')).toHaveText('Scarborough');
  await expect(page.locator('.duel__row')).toHaveCount(6);
  // The link now carries both towns, so the comparison itself can be shared.
  await expect(page).toHaveURL(/\?p=om:2634032&vs=om:2638419#versus/);

  // And that link reopens the same head-to-head.
  await page.reload();
  await expect(page.locator('.slide--versus')).toBeVisible({ timeout: 20_000 });
});
