// Written by Thomas Conway
// The app shell. It owns the three screens (landing, loading, story), the URL, and the
// fetching. The URL is the only state that persists:
//   /                      the landing screen
//   /?p=om:2634032         a town, by its geocoder id
//   /?p=pc:YO211DH         a UK postcode
//   /?demo                 the saved demo town (no network needed)
//   ...&vs=om:2638419      plus a friend's town to compare against
//   ...#moons              the slide to open on

import { ApiError, fetchSkyData } from '../lib/api';
import { getPlaceById, placeContext } from '../lib/geo';
import type { Place, SkyData, Story } from '../lib/types';
import { explainError } from './errors';
import { createLanding, type LandingNotice } from './landing';
import { createLoading, type LoadingStep } from './loading';

type Bundle = typeof import('./story-bundle');

// ---- Lazy pieces: fetched once, when first needed (or when the browser is idle) ----

let bundlePromise: Promise<Bundle> | null = null;
const loadBundle = () => (bundlePromise ??= import('./story-bundle'));

let demoPromise: Promise<SkyData> | null = null;
const loadDemo = () => (demoPromise ??= import('../data/demo.json').then((module) => module.default as unknown as SkyData));

const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

// ---- URL helpers ----

/** Encodes a place id for a query string while keeping its colon readable. */
const encodeId = (id: string) => encodeURIComponent(id).replace(/%3A/gi, ':');

function storyUrl(placeId: string, rivalId?: string | null): string {
  const base = placeId === 'demo' ? '?demo' : `?p=${encodeId(placeId)}`;
  return `${location.pathname}${base}${rivalId ? `&vs=${encodeId(rivalId)}` : ''}`;
}

// ---- The app ----

export function startApp(root: HTMLElement): void {
  // Weather already fetched this visit, so going back and forth never refetches.
  const cache = new Map<string, SkyData>();
  // Whatever is on screen now, and how to take it down.
  let teardown: (() => void) | null = null;
  // Each navigation gets a token; a slow request from an abandoned one is ignored.
  let visit = 0;
  let request: AbortController | null = null;

  const mount = (element: HTMLElement, destroy?: () => void) => {
    teardown?.();
    root.replaceChildren(element);
    teardown = destroy ?? null;
    window.scrollTo(0, 0);
  };

  // ---- Landing ----
  const showLanding = (notice?: LandingNotice) => {
    visit++;
    request?.abort();
    document.title = 'Overhead: your year of sky, wrapped';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#0b0e14');
    const landing = createLanding(
      {
        onPick: (place) => {
          history.pushState(null, '', storyUrl(place.id));
          void openStory({ place });
        },
        onDemo: () => {
          history.pushState(null, '', storyUrl('demo'));
          void openStory({ demo: true });
        },
      },
      notice,
    );
    mount(landing.el, landing.destroy);
    landing.focus();
    // Warm up the heavy code and the demo data while the visitor is still typing,
    // so the story opens quickly and the demo works even if the network then drops.
    const idle = window.requestIdleCallback ?? ((callback: () => void) => window.setTimeout(callback, 600));
    idle(() => {
      void loadBundle().catch(() => undefined);
      void loadDemo().catch(() => undefined);
    });
  };

  const fail = (error: unknown, place?: Place) => {
    history.replaceState(null, '', location.pathname);
    showLanding({ message: explainError(error, place?.name), retry: place });
  };

  // ---- Fetching one place's weather, through the cache ----
  const getData = async (place: Place, signal: AbortSignal, skipBaseline: boolean, onStep?: (step: string) => void): Promise<SkyData> => {
    const cached = cache.get(place.id);
    // A cached copy without history is fine for a comparison town, but not for the main story.
    if (cached && (skipBaseline || cached.baseline)) return cached;
    const data = await fetchSkyData(place, { signal, skipBaseline, onStep });
    cache.set(place.id, data);
    return data;
  };

  // ---- Loading, then the story ----
  const openStory = async (target: { place?: Place; placeId?: string; demo?: boolean; rivalId?: string | null; startAt?: string | null }) => {
    const mine = ++visit;
    request?.abort();
    request = new AbortController();
    const { signal } = request;
    const current = () => mine === visit && !signal.aborted;

    // ---- The loading screen, with the steps this route will really take ----
    const steps: LoadingStep[] = target.demo
      ? [
          { id: 'open', label: 'Opening the saved copy' },
          { id: 'compute', label: 'Working out the Sun, Moon and stars' },
        ]
      : [
          { id: 'place', label: 'Finding it on the map' },
          { id: 'daily', label: 'Reading the year’s weather, day by day' },
          { id: 'hourly', label: 'Reading the cloud, hour by hour' },
          { id: 'baseline', label: 'Looking back five years, for comparison' },
          { id: 'compute', label: 'Working out the Sun, Moon and stars' },
        ];
    const loading = createLoading({
      name: target.demo ? 'Whitby' : (target.place?.name ?? 'your place'),
      context: target.demo ? 'North Yorkshire, United Kingdom' : target.place ? placeContext(target.place) : '',
      steps,
      onCancel: () => {
        history.replaceState(null, '', location.pathname);
        showLanding();
      },
    });
    mount(loading.el);
    loading.start(steps[0].id);
    const shownAt = performance.now();

    let place = target.place;
    try {
      // ---- Resolve the place (links only carry an id) and gather the weather ----
      let data: SkyData;
      if (target.demo) {
        data = await loadDemo();
        loading.done('open');
      } else {
        if (!place) {
          place = (await getPlaceById(target.placeId ?? '', signal)) ?? undefined;
          if (!current()) return;
          if (!place) {
            history.replaceState(null, '', location.pathname);
            showLanding({ message: 'That link points at a place we couldn’t find. Search for it by name instead.' });
            return;
          }
          loading.rename(place.name, placeContext(place));
        }
        loading.done('place');
        if (cache.get(place.id)?.baseline) ['daily', 'hourly', 'baseline'].forEach((id) => loading.done(id));
        else ['daily', 'hourly', 'baseline'].forEach((id) => loading.start(id));
        data = await getData(place, signal, false, (step) => loading.done(step));
        ['daily', 'hourly', 'baseline'].forEach((id) => loading.done(id));
      }
      if (!current()) return;

      // ---- The friend's town from a shared link; if it fails, the story still opens ----
      let rivalData: SkyData | null = null;
      if (target.rivalId) {
        try {
          const rivalPlace = target.rivalId === 'demo' ? null : await getPlaceById(target.rivalId, signal);
          rivalData = target.rivalId === 'demo' ? await loadDemo() : rivalPlace ? await getData(rivalPlace, signal, true) : null;
        } catch {
          rivalData = null;
        }
        if (!current()) return;
      }

      // ---- Build the story ----
      loading.start('compute');
      const bundle = await loadBundle();
      // Let the "working out" step paint before the maths briefly holds the main thread.
      await wait(30);
      const story: Story = bundle.makeStory(data);
      const rival = rivalData ? bundle.makeStory(rivalData) : null;
      loading.done('compute');

      // Keep the loading screen up long enough to be read rather than flashed.
      const minimum = target.demo ? 900 : 1300;
      await wait(Math.max(0, minimum - (performance.now() - shownAt)) + 250);
      if (!current()) return;

      // ---- Show it ----
      let rivalId = rival ? rival.place.id : null;
      const player = bundle.openPlayer({
        story,
        rival,
        startAt: target.startAt,
        shareUrl: () => `${location.origin}${storyUrl(story.place.id, rivalId)}`,
        onExit: () => {
          history.pushState(null, '', location.pathname);
          showLanding();
        },
        onSlide: (id) => history.replaceState(null, '', `${storyUrl(story.place.id, rivalId)}#${id}`),
        onRival: (rivalStory) => {
          rivalId = rivalStory.place.id;
        },
      });
      document.title = `The sky over ${story.place.name}, ${story.year} · Overhead`;
      mount(player.el, player.destroy);
      player.focus();
    } catch (error) {
      if (!current()) return;
      // Aborts are our own doing (cancel, or a newer navigation), not failures.
      if (error instanceof DOMException && error.name === 'AbortError') return;
      console.error(error);
      fail(error instanceof ApiError ? error : new Error('unexpected'), place);
    }
  };

  // ---- Routing: the URL decides what is on screen ----
  const route = () => {
    const params = new URLSearchParams(location.search);
    const startAt = location.hash ? location.hash.slice(1) : null;
    const rivalId = params.get('vs');
    if (params.has('demo')) void openStory({ demo: true, rivalId, startAt });
    else if (params.get('p')) void openStory({ placeId: params.get('p')!, rivalId, startAt });
    else showLanding();
  };

  window.addEventListener('popstate', route);
  route();
}
