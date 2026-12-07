// Written by Thomas Conway
// The closing slide: the share card, the buttons that save or share it, and the
// "compare with a friend's town" form.

import { fetchSkyData } from '../lib/api';
import { writeCopy } from '../lib/copy';
import { pickDefaultPlace, placeContext, searchPlaces } from '../lib/geo';
import { buildStory, type FamousData } from '../lib/story';
import type { Place, Story } from '../lib/types';
import { cardFile, cardFileName, renderCard } from './card';
import { el, plain } from './dom';
import { explainCompareError } from './errors';
import type { Slide } from './slides';
import type { Visual } from './viz/visual';

export interface ShareHooks {
  /** The link that reopens this story. */
  shareUrl(): string;
  /** Called with the friend's finished story, so the player can show the head-to-head. */
  onRival(rival: Story): void;
  famous?: FamousData;
}

// ---- The card preview ----

function cardVisual(story: Story, label: string): { visual: Visual; canvas: Promise<HTMLCanvasElement> } {
  const frame = el('div', { className: 'card a-card' });
  const wrapper = el('div', { className: 'viz viz--card', role: 'img', 'aria-label': label }, frame);
  const canvas = renderCard(story).then((card) => {
    card.className = 'card__canvas';
    card.setAttribute('aria-hidden', 'true');
    frame.append(card);
    return card;
  });
  return { visual: { el: wrapper, play() {}, destroy() {} }, canvas };
}

// ---- Saving and sharing ----

function download(file: File): void {
  const url = URL.createObjectURL(file);
  const link = el('a', { href: url, download: file.name });
  document.body.append(link);
  link.click();
  link.remove();
  // Give the browser a moment to start the download before releasing the blob.
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function shareText(story: Story): string {
  return `My ${story.year} sky over ${story.place.name}: ${story.personality.name}. What did yours get up to?`;
}

// ---- The slide ----

export function shareSlide(story: Story, hooks: ShareHooks): Slide {
  const copy = writeCopy(story).share!;
  const label = `A share card for ${story.place.name}: the year-ring, the sky's personality, ${story.personality.name}, and four numbers from the year.`;
  // The card is rendered once and reused if the visitor comes back to this slide.
  let card: ReturnType<typeof cardVisual> | null = null;

  return {
    id: 'share',
    title: 'Share',
    theme: 'night',
    layout: 'split',
    copy,
    visual() {
      card = cardVisual(story, label);
      return card.visual;
    },
    actions() {
      const status = el('p', { className: 'share__status note', role: 'status', 'aria-live': 'polite' });
      const say = (message: string) => status.replaceChildren(message);
      const canvas = () => (card ?? (card = cardVisual(story, label))).canvas;

      // ---- Save ----
      const save = el('button', { className: 'button', type: 'button', 'data-testid': 'save-card' }, 'Save the card');
      save.addEventListener('click', async () => {
        try {
          download(await cardFile(await canvas(), cardFileName(story)));
          say('Saved. It is a PNG, 1080 by 1350.');
        } catch {
          say('The card could not be saved in this browser. A screenshot will do the job.');
        }
      });

      // ---- Share (only where the device has a share sheet) ----
      const buttons = el('div', { className: 'share__buttons' }, save);
      if (typeof navigator.share === 'function') {
        const share = el('button', { className: 'button button--ghost', type: 'button' }, 'Share');
        share.addEventListener('click', async () => {
          const text = shareText(story);
          const url = hooks.shareUrl();
          try {
            const file = await cardFile(await canvas(), cardFileName(story));
            // Prefer sharing the picture itself; fall back to the link where files are not allowed.
            if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: 'Overhead', text, url });
            else await navigator.share({ title: 'Overhead', text, url });
          } catch (error) {
            // Closing the share sheet is not an error worth mentioning.
            if ((error as Error)?.name !== 'AbortError') say('Sharing did not work here. Save the card instead.');
          }
        });
        buttons.append(share);
      }

      // ---- Copy link ----
      const copyLink = el('button', { className: 'button button--ghost', type: 'button' }, 'Copy link');
      copyLink.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(hooks.shareUrl());
          say('Link copied.');
        } catch {
          say(hooks.shareUrl());
        }
      });
      buttons.append(copyLink);

      // ---- Compare with a friend's town ----
      const input = el('input', {
        id: 'rival',
        className: 'compare__input',
        type: 'text',
        name: 'rival',
        placeholder: 'A friend’s town or postcode',
        autocomplete: 'off',
        spellcheck: 'false',
        enterkeyhint: 'go',
      });
      const go = el('button', { className: 'button button--ghost compare__go', type: 'submit' }, 'Compare');
      const form = el(
        'form',
        { className: 'compare', novalidate: true },
        el('label', { className: 'label compare__label', for: 'rival' }, 'Settle it: compare with a friend’s town'),
        el('div', { className: 'compare__field' }, input, go),
      );
      let request: AbortController | null = null;
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        const query = input.value.trim();
        if (query.length < 2) {
          say('Type a town or postcode to compare with.');
          return;
        }
        request?.abort();
        request = new AbortController();
        const mine = request;
        go.disabled = true;
        try {
          say('Looking…');
          const found: Place[] = await searchPlaces(query, mine.signal);
          if (found.length === 0) {
            say(`Couldn’t find “${query}”. Try the nearest bigger town.`);
            return;
          }
          const rival = pickDefaultPlace(found, query) ?? found[0];
          if (rival.id === story.place.id || (Math.abs(rival.lat - story.place.lat) < 0.01 && Math.abs(rival.lon - story.place.lon) < 0.01)) {
            say('That is the same sky. It would be a draw.');
            return;
          }
          const context = placeContext(rival);
          say(`Reading a year of sky over ${rival.name}${context ? `, ${context}` : ''}…`);
          // The five-year history is not needed for a head-to-head, which keeps this request light.
          const data = await fetchSkyData(rival, { signal: mine.signal, skipBaseline: true });
          if (mine.signal.aborted) return;
          say('');
          hooks.onRival(buildStory(data, { famous: hooks.famous }));
        } catch (error) {
          if (!mine.signal.aborted) say(explainCompareError(error));
        } finally {
          if (request === mine) go.disabled = false;
        }
      });

      return el('div', { className: 'share', 'data-no-tap': true, 'aria-label': plain(copy.headline) }, buttons, form, status);
    },
  };
}
