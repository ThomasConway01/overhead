// Written by Thomas Conway
// The loading screen. It names the place, shows the real steps as they finish
// (each tick corresponds to an actual request landing), and can be cancelled.

import { el } from './dom';

export interface LoadingStep {
  id: string;
  label: string;
}

export function createLoading(options: { name: string; context?: string; steps: LoadingStep[]; onCancel(): void }) {
  // ---- The checklist ----
  const items = new Map<string, HTMLElement>();
  const list = el('ol', { className: 'loading__steps' });
  for (const step of options.steps) {
    const item = el(
      'li',
      { className: 'loading__step', 'data-state': 'waiting' },
      el('span', { className: 'loading__mark', 'aria-hidden': 'true' }),
      el('span', {}, step.label),
    );
    items.set(step.id, item);
    list.append(item);
  }
  // Screen readers hear one summary line rather than every tick.
  const status = el('p', { className: 'sr-only', role: 'status' }, `Reading the sky over ${options.name}. This takes a few seconds.`);

  const cancel = el('button', { className: 'link loading__cancel', type: 'button' }, 'Cancel');
  cancel.addEventListener('click', () => options.onCancel());

  // ---- The orbit: a small Moon going round while we wait ----
  const orbit = el(
    'div',
    { className: 'orbit', 'aria-hidden': 'true' },
    el('span', { className: 'orbit__path' }),
    el('span', { className: 'orbit__arm' }, el('span', { className: 'orbit__moon' })),
    el('span', { className: 'orbit__sun' }),
  );

  const root = el(
    'div',
    { className: 'loading grain', 'data-theme': 'night' },
    el(
      'main',
      { className: 'loading__main' },
      orbit,
      el('p', { className: 'kicker' }, 'Reading the sky over'),
      el('h1', { className: 'loading__name' }, options.name),
      el('p', { className: 'label loading__context' }, options.context ?? ''),
      list,
      status,
      cancel,
    ),
  );

  return {
    el: root,
    /** Marks a step as finished. */
    done(id: string) {
      items.get(id)?.setAttribute('data-state', 'done');
    },
    /** Marks a step as the one in progress. */
    start(id: string) {
      const item = items.get(id);
      if (item && item.getAttribute('data-state') === 'waiting') item.setAttribute('data-state', 'active');
    },
    /** Updates the heading once a place id from a link has been resolved to a name. */
    rename(name: string, context?: string) {
      root.querySelector('.loading__name')!.textContent = name;
      root.querySelector('.loading__context')!.textContent = context ?? '';
    },
  };
}
