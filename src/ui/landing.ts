// Written by Thomas Conway
// The landing screen: the pitch, the search box with live suggestions, and the demo link.
// It is deliberately light (no astronomy library, no story code) so it paints fast.

import { pickDefaultPlace, placeContext, searchPlaces } from '../lib/geo';
import type { Place } from '../lib/types';
import { el } from './dom';
import { explainError } from './errors';
import { NIGHT } from './palette';

export interface LandingHandlers {
  onPick(place: Place): void;
  onDemo(): void;
}

export interface LandingNotice {
  message: string;
  /** Offer to retry this place. */
  retry?: Place;
}

// ---- A decorative year-ring: the shape of a year of daylight at 52 degrees north ----

function drawBackdrop(canvas: HTMLCanvasElement): void {
  const size = canvas.clientWidth;
  if (size === 0) return;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = canvas.height = Math.round(size * ratio);
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, size, size);

  const centre = size / 2;
  const outer = size / 2 - 2;
  const inner = outer * 0.4;
  const latitude = (52 * Math.PI) / 180;
  const today = Math.floor((Date.now() - Date.UTC(new Date().getUTCFullYear(), 0, 1)) / 86_400_000);

  for (let day = 0; day < 365; day++) {
    // Textbook day length from the Sun's declination; plenty accurate for a backdrop.
    const declination = (-23.44 * Math.PI) / 180 * Math.cos((2 * Math.PI * (day + 10)) / 365);
    const hours = (24 / Math.PI) * Math.acos(Math.max(-1, Math.min(1, -Math.tan(latitude) * Math.tan(declination))));
    const angle = -Math.PI / 2 + ((day + 0.5) / 365) * Math.PI * 2;
    const length = (hours / 24) * (outer - inner);
    const isToday = day === today;
    ctx.strokeStyle = isToday ? NIGHT.accent : day < today ? 'rgba(239, 233, 220, 0.34)' : 'rgba(239, 233, 220, 0.13)';
    ctx.lineWidth = isToday ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(centre + Math.cos(angle) * inner, centre + Math.sin(angle) * inner);
    ctx.lineTo(centre + Math.cos(angle) * (inner + length), centre + Math.sin(angle) * (inner + length));
    ctx.stroke();
  }
}

// ---- The screen ----

export function createLanding(handlers: LandingHandlers, notice?: LandingNotice, initialQuery = '') {
  // ---- Elements ----
  const input = el('input', {
    id: 'place',
    className: 'search__input',
    type: 'text',
    name: 'place',
    placeholder: 'Town or postcode',
    autocomplete: 'off',
    autocapitalize: 'words',
    spellcheck: 'false',
    enterkeyhint: 'search',
    role: 'combobox',
    'aria-expanded': 'false',
    'aria-controls': 'suggestions',
    'aria-autocomplete': 'list',
    value: initialQuery,
  });
  const submit = el('button', { className: 'button search__submit', type: 'submit' }, 'Look up', el('span', { 'aria-hidden': 'true' }, '↑'));
  const suggestions = el('ul', { id: 'suggestions', className: 'search__suggestions', role: 'listbox', 'aria-label': 'Matching places', hidden: true });
  const status = el('p', { className: 'search__status', role: 'status', 'aria-live': 'polite' });
  const form = el(
    'form',
    { className: 'search', role: 'search', novalidate: true },
    el('label', { className: 'sr-only', for: 'place' }, 'Town or postcode'),
    el('div', { className: 'search__field' }, input, submit),
    suggestions,
    status,
  );
  const demoButton = el('button', { className: 'link', type: 'button', 'data-testid': 'demo' }, 'see Whitby, North Yorkshire');
  const backdrop = el('canvas', { className: 'landing__ring', 'aria-hidden': 'true' });

  const root = el(
    'div',
    { className: 'landing grain', 'data-theme': 'night' },
    backdrop,
    el(
      'header',
      { className: 'landing__top' },
      el('span', { className: 'wordmark' }, 'Overhead'),
      el('span', { className: 'label landing__tag' }, '2026, the year above you'),
    ),
    el(
      'main',
      { className: 'landing__main' },
      el('p', { className: 'kicker' }, 'A Wrapped for the sky over your home'),
      el('h1', { className: 'landing__title' }, 'What did your sky ', el('em', {}, 'get up to'), ' this year?'),
      el(
        'p',
        { className: 'landing__lede' },
        'Type a town or postcode. Overhead reads a year of real weather and astronomy for that exact spot and tells you the story: the daylight you got, the full moons you missed, the best night you slept straight through.',
      ),
      form,
      el('p', { className: 'landing__demo' }, 'No account, nothing stored. Or ', demoButton, ', a saved copy that works offline.'),
    ),
    el(
      'footer',
      { className: 'landing__foot note' },
      'Weather from the Open-Meteo archive. The Sun, Moon and stars are worked out in your browser. Built for Hackyard Yard #8.',
    ),
  );

  // ---- State ----
  let results: Place[] = [];
  let resultsFor = '';
  let active = -1;
  let debounce = 0;
  let request: AbortController | null = null;
  let retryPlace: Place | undefined = notice?.retry;

  const setStatus = (message: string, isError = false) => {
    status.replaceChildren(message);
    status.classList.toggle('is-error', isError);
    // Errors come with the two ways forward.
    if (isError) {
      const actions = el('span', { className: 'search__actions' });
      if (retryPlace) {
        const place = retryPlace;
        const retry = el('button', { className: 'link', type: 'button' }, 'Try again');
        retry.addEventListener('click', () => handlers.onPick(place));
        actions.append(retry);
      }
      const demo = el('button', { className: 'link', type: 'button' }, 'Open the demo town');
      demo.addEventListener('click', () => handlers.onDemo());
      actions.append(demo);
      status.append(actions);
    }
  };

  // ---- Suggestions list ----
  const renderSuggestions = () => {
    suggestions.replaceChildren();
    results.forEach((place, index) => {
      const option = el(
        'li',
        { id: `suggestion-${index}`, className: 'search__option', role: 'option', 'aria-selected': index === active ? 'true' : 'false' },
        el('span', { className: 'search__option-name' }, place.name),
        el('span', { className: 'search__option-context' }, placeContext(place)),
      );
      // Mouse down rather than click, so the choice lands before the input loses focus.
      option.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        handlers.onPick(place);
      });
      suggestions.append(option);
    });
    const open = results.length > 0;
    suggestions.hidden = !open;
    input.setAttribute('aria-expanded', String(open));
    if (active >= 0) input.setAttribute('aria-activedescendant', `suggestion-${active}`);
    else input.removeAttribute('aria-activedescendant');
  };

  /** Looks a query up. Returns the matches, or null if the lookup failed or was superseded. */
  const lookUp = async (query: string): Promise<Place[] | null> => {
    request?.abort();
    request = new AbortController();
    const mine = request;
    try {
      const found = await searchPlaces(query, mine.signal);
      if (mine.signal.aborted) return null;
      results = found;
      resultsFor = query;
      active = -1;
      renderSuggestions();
      return found;
    } catch (error) {
      if (mine.signal.aborted) return null;
      results = [];
      renderSuggestions();
      retryPlace = undefined;
      setStatus(explainError(error), true);
      return null;
    }
  };

  // ---- Events ----
  input.addEventListener('input', () => {
    window.clearTimeout(debounce);
    setStatus('');
    const query = input.value.trim();
    if (query.length < 2) {
      results = [];
      renderSuggestions();
      return;
    }
    debounce = window.setTimeout(() => void lookUp(query), 260);
  });

  input.addEventListener('keydown', (event) => {
    if (results.length === 0) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      active = (active + step + results.length + 1) % (results.length + 1);
      // The extra slot (one past the end) means "nothing highlighted".
      if (active === results.length) active = -1;
      renderSuggestions();
    } else if (event.key === 'Escape') {
      results = [];
      active = -1;
      renderSuggestions();
    }
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    window.clearTimeout(debounce);
    const query = input.value.trim();
    if (query.length < 2) {
      setStatus('Type a town or a postcode to begin.');
      input.focus();
      return;
    }
    // A highlighted suggestion wins; otherwise take the best match for what was typed.
    if (active >= 0 && results[active]) {
      handlers.onPick(results[active]);
      return;
    }
    submit.disabled = true;
    setStatus('Looking…');
    const found = resultsFor === query ? results : await lookUp(query);
    submit.disabled = false;
    if (found === null) return;
    if (found.length === 0) {
      setStatus(`Couldn’t find “${query}”. Try the nearest bigger town, or a full postcode.`);
      return;
    }
    handlers.onPick(pickDefaultPlace(found, query) ?? found[0]);
  });

  demoButton.addEventListener('click', () => handlers.onDemo());

  // ---- Backdrop sizing ----
  const observer = new ResizeObserver(() => drawBackdrop(backdrop));
  observer.observe(backdrop);

  if (notice) setStatus(notice.message, true);

  return {
    el: root,
    focus() {
      // Do not pop the keyboard up on phones; only focus where a keyboard is already to hand.
      if (window.matchMedia('(pointer: fine)').matches) input.focus();
    },
    destroy() {
      window.clearTimeout(debounce);
      request?.abort();
      observer.disconnect();
    },
  };
}
