// Written by Thomas Conway
// The story player: shows one slide at a time, with a progress bar, auto-advance that can
// be paused, tap zones, hold-to-pause, and full keyboard control. With reduced motion
// turned on it never advances on its own.

import type { FamousData } from '../lib/story';
import type { Story } from '../lib/types';
import { el, plain, prefersReducedMotion, rich, svg } from './dom';
import { shareSlide } from './share';
import { announce, buildSlides, type Slide } from './slides';
import { versusSlide } from './versus';
import type { Visual } from './viz/visual';

export interface PlayerOptions {
  story: Story;
  rival?: Story | null;
  famous?: FamousData;
  /** Slide id to open on (from the URL), if it exists in this story. */
  startAt?: string | null;
  onExit(): void;
  /** Called whenever the visible slide changes, so the URL can follow. */
  onSlide?(id: string): void;
  /** Called when a comparison town is added, so the URL can include it. */
  onRival?(rival: Story): void;
  /** The link that reopens this story. */
  shareUrl(): string;
}

// ---- Icons: drawn here so there is no icon font or image to load ----

function icon(paths: string[]): SVGSVGElement {
  const element = svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false' });
  for (const d of paths) element.append(svg('path', { d }));
  return element;
}
const ICONS = {
  pause: ['M9 6v12', 'M15 6v12'],
  play: ['M8 5.5v13l10-6.5z'],
  close: ['M6 6l12 12', 'M18 6L6 18'],
  prev: ['M14.5 5.5L8 12l6.5 6.5'],
  next: ['M9.5 5.5L16 12l-6.5 6.5'],
};

// ---- How long a slide stays up: long enough to read it without hurrying ----

export function slideDuration(slide: Slide): number {
  const words = plain(`${slide.copy.headline} ${slide.copy.body}`).split(/\s+/).length;
  return Math.min(17_000, Math.max(9_000, 5_500 + words * 240));
}

// ---- The player ----

export function createPlayer(options: PlayerOptions) {
  const { story } = options;
  const reduced = prefersReducedMotion();

  // ---- The running order: the story, an optional head-to-head, then the share card ----
  const closing = shareSlide(story, {
    shareUrl: options.shareUrl,
    famous: options.famous,
    onRival: (rival) => {
      // Tell the app first, so the URL it writes for the new slide already names the rival.
      options.onRival?.(rival);
      setRival(rival);
    },
  });
  const storySlides = buildSlides(story);
  let slides: Slide[] = [...storySlides, ...(options.rival ? [versusSlide(story, options.rival)] : []), closing];

  // ---- Chrome ----
  const progress = el('ol', { className: 'progress', 'aria-hidden': 'true' });
  const home = el('button', { className: 'wordmark player__home', type: 'button', 'aria-label': 'Overhead: choose another place' }, 'Overhead');
  const placeLabel = el('span', { className: 'label player__place' }, `${story.place.name} · ${story.year}`);
  const pauseButton = el('button', { className: 'icon-button', type: 'button' });
  const closeButton = el('button', { className: 'icon-button', type: 'button', 'aria-label': 'Close the story' }, icon(ICONS.close));
  const prevButton = el('button', { className: 'icon-button player__prev', type: 'button', 'aria-label': 'Previous slide' }, icon(ICONS.prev));
  const nextButton = el('button', { className: 'icon-button player__next', type: 'button', 'aria-label': 'Next slide' }, icon(ICONS.next));
  const counter = el('span', { className: 'label player__count' });
  const stage = el('main', { className: 'player__stage', tabindex: -1 });
  const live = el('p', { className: 'sr-only', 'aria-live': 'polite', 'aria-atomic': 'true' });

  const root = el(
    'div',
    { className: 'player grain', 'data-theme': 'night' },
    el(
      'header',
      { className: 'player__top' },
      progress,
      el('div', { className: 'player__bar' }, home, placeLabel, el('div', { className: 'player__controls' }, pauseButton, closeButton)),
    ),
    stage,
    el('nav', { className: 'player__nav', 'aria-label': 'Story controls' }, prevButton, counter, nextButton),
    live,
  );

  // ---- State ----
  let index = -1;
  let visual: Visual | null = null;
  let elapsed = 0;
  let duration = Infinity;
  let userPaused = reduced;
  let held = false;
  let frame = 0;
  let lastTick = 0;
  let destroyed = false;
  let segments: HTMLElement[] = [];

  // ---- Progress bar ----
  const buildProgress = () => {
    progress.replaceChildren();
    segments = slides.map(() => {
      const segment = el('li', { className: 'progress__seg' }, el('i', {}));
      progress.append(segment);
      return segment;
    });
  };

  const paintProgress = () => {
    segments.forEach((segment, i) => {
      const fill = i < index ? 1 : i > index ? 0 : Number.isFinite(duration) ? Math.min(1, elapsed / duration) : 1;
      segment.style.setProperty('--p', fill.toFixed(4));
    });
  };

  const paintPause = () => {
    // The last slide has nowhere to advance to, so the control is hidden there.
    const canAdvance = Number.isFinite(duration);
    pauseButton.hidden = !canAdvance;
    pauseButton.replaceChildren(icon(userPaused ? ICONS.play : ICONS.pause));
    pauseButton.setAttribute('aria-label', userPaused ? 'Play: advance automatically' : 'Pause');
    root.classList.toggle('is-paused', userPaused);
  };

  // ---- Showing a slide ----
  const show = (target: number, moved: boolean) => {
    const next = Math.max(0, Math.min(slides.length - 1, target));
    if (next === index) return;
    const direction = next > index ? 'forward' : 'back';
    index = next;
    const slide = slides[index];

    visual?.destroy();
    visual = slide.visual();

    // Each block of text gets a stagger index, so the slide assembles itself in reading order.
    const head = el(
      'div',
      { className: 'slide__head' },
      el('p', { className: 'kicker a-up', style: '--i:0' }, slide.copy.kicker),
      el('h1', { className: 'slide__headline a-up', style: '--i:1' }, rich(slide.copy.headline)),
    );
    const foot = el(
      'div',
      { className: 'slide__foot' },
      el('p', { className: 'slide__body a-up', style: '--i:3' }, rich(slide.copy.body)),
      slide.actions ? el('div', { className: 'slide__actions a-up', style: '--i:4' }, slide.actions()) : null,
      el('p', { className: 'note slide__note a-up', style: '--i:5' }, slide.copy.note),
    );
    const article = el(
      'article',
      {
        className: `slide slide--${slide.layout} slide--${slide.id} slide--${direction}`,
        'aria-roledescription': 'slide',
        'aria-label': `${index + 1} of ${slides.length}: ${slide.title}`,
      },
      head,
      el('div', { className: 'slide__viz' }, visual.el),
      foot,
    );
    stage.replaceChildren(article);

    root.dataset.theme = slide.theme;
    root.dataset.slide = slide.id;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(root).getPropertyValue('--bg').trim());

    // The closing slides wait for the visitor; everything else moves on by itself.
    elapsed = 0;
    duration = index === slides.length - 1 || slide.id === 'versus' ? Infinity : slideDuration(slide);

    counter.textContent = `${String(index + 1).padStart(2, '0')} / ${String(slides.length).padStart(2, '0')}`;
    prevButton.disabled = index === 0;
    nextButton.disabled = index === slides.length - 1;
    paintPause();
    paintProgress();
    visual.play(reduced);
    live.textContent = announce(slide, index, slides.length);
    if (moved) options.onSlide?.(slide.id);
  };

  const go = (step: number) => show(index + step, true);

  // ---- Adding the head-to-head once a friend's town has loaded ----
  function setRival(rival: Story): void {
    slides = [...storySlides, versusSlide(story, rival), closing];
    buildProgress();
    index = -1;
    show(slides.length - 2, true);
  }

  // ---- The clock ----
  const tick = (now: number) => {
    if (destroyed) return;
    const delta = Math.min(100, now - lastTick);
    lastTick = now;
    if (!userPaused && !held && !document.hidden && Number.isFinite(duration)) {
      elapsed += delta;
      if (elapsed >= duration) go(1);
      else paintProgress();
    }
    frame = requestAnimationFrame(tick);
  };

  // ---- Controls ----
  pauseButton.addEventListener('click', () => {
    userPaused = !userPaused;
    paintPause();
  });
  closeButton.addEventListener('click', () => options.onExit());
  home.addEventListener('click', () => options.onExit());
  prevButton.addEventListener('click', () => go(-1));
  nextButton.addEventListener('click', () => go(1));

  // ---- Tap zones and hold-to-pause on the slide itself ----
  const isControl = (target: EventTarget | null) =>
    target instanceof Element && target.closest('button, a, input, label, form, [data-no-tap]') !== null;
  let pressedAt = 0;
  let longPress = false;

  stage.addEventListener('pointerdown', (event) => {
    if (isControl(event.target)) return;
    held = true;
    pressedAt = performance.now();
    root.classList.add('is-held');
  });
  const release = () => {
    if (!held) return;
    held = false;
    longPress = performance.now() - pressedAt > 320;
    root.classList.remove('is-held');
  };
  stage.addEventListener('pointerup', release);
  stage.addEventListener('pointercancel', release);
  stage.addEventListener('pointerleave', release);

  stage.addEventListener('click', (event) => {
    if (isControl(event.target)) return;
    // A long press was a pause, not a tap; and selecting text should not turn the page.
    if (longPress || window.getSelection()?.toString()) {
      longPress = false;
      return;
    }
    const bounds = stage.getBoundingClientRect();
    go(event.clientX - bounds.left < bounds.width * 0.3 ? -1 : 1);
  });

  // ---- Keyboard ----
  const onKey = (event: KeyboardEvent) => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
    const target = event.target as HTMLElement | null;
    const typing = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;
    if (typing) {
      if (event.key === 'Escape') target.blur();
      return;
    }
    switch (event.key) {
      case 'ArrowRight':
      case 'PageDown':
        go(1);
        break;
      case 'ArrowLeft':
      case 'PageUp':
        go(-1);
        break;
      case ' ':
        // Space on a focused button should press that button, not turn the page.
        if (target instanceof HTMLButtonElement) return;
        go(1);
        break;
      case 'Home':
        show(0, true);
        break;
      case 'End':
        show(slides.length - 1, true);
        break;
      case 'p':
      case 'P':
        pauseButton.click();
        break;
      case 'Escape':
        options.onExit();
        break;
      default:
        return;
    }
    event.preventDefault();
  };
  document.addEventListener('keydown', onKey);

  // ---- Start ----
  buildProgress();
  const startIndex = options.startAt ? slides.findIndex((slide) => slide.id === options.startAt) : -1;
  show(Math.max(0, startIndex), false);
  lastTick = performance.now();
  frame = requestAnimationFrame(tick);

  return {
    el: root,
    /** Moves keyboard focus into the player so arrow keys and Tab start from the right place. */
    focus() {
      stage.focus({ preventScroll: true });
    },
    destroy() {
      destroyed = true;
      cancelAnimationFrame(frame);
      document.removeEventListener('keydown', onKey);
      visual?.destroy();
    },
  };
}
