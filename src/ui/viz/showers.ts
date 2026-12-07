// Written by Thomas Conway
// Meteor showers: a burst of streaks for the featured shower, one streak for every five
// meteors an hour it was worth, above a compact table of how each of the year's showers fared.

import { roundToFive } from '../../lib/format';
import { formatDateShort } from '../../lib/time';
import type { ShowerResult, Story } from '../../lib/types';
import { el, seeded, svg } from '../dom';
import { staticVisual, type Visual } from './visual';

const VERDICT_WORD: Record<ShowerResult['verdict'], string> = {
  clear: 'clear',
  moonlit: 'moonlit',
  clouded: 'cloud',
  unseen: 'too low',
  upcoming: 'to come',
};

/** The shower the slide leads with: the best one seen, or failing that the next one due. */
export function featuredShower(story: Story): ShowerResult | null {
  const { best, next } = story.showers;
  if (best && best.rate >= 10) return best;
  return next ?? best;
}

export function showersVisual(story: Story, label: string): Visual {
  const featured = featuredShower(story);

  // ---- The burst: streaks radiating from the radiant ----
  const burst = svg('svg', { viewBox: '0 0 400 190', class: 'viz__svg showers__burst', 'aria-hidden': 'true' });
  const streaks = featured ? Math.min(60, Math.max(4, Math.round(featured.rate / 1.5))) : 0;
  const cx = 200;
  const cy = 86;
  for (let i = 0; i < streaks; i++) {
    const angle = seeded(i * 3 + 1) * Math.PI * 2;
    const start = 16 + seeded(i * 3 + 2) * 62;
    const length = 16 + seeded(i * 3 + 3) * 50;
    // Squash vertically so the burst fits a wide, short frame.
    const point = (r: number) => `${cx + Math.cos(angle) * r * 1.9} ${cy + Math.sin(angle) * r * 0.55}`;
    burst.append(
      svg('path', {
        d: `M${point(start)} L${point(start + length)}`,
        pathLength: 1,
        class: `showers__streak a-streak${featured?.verdict === 'upcoming' ? ' showers__streak--future' : ''}`,
        style: `--i:${Math.round(seeded(i * 7 + 5) * 60)}`,
      }),
    );
  }
  burst.append(svg('circle', { cx, cy, r: 2.2, class: 'showers__radiant' }));
  if (featured) {
    const caption = svg('text', { x: cx, y: 184, class: 't-mono t-muted', 'text-anchor': 'middle' });
    const rate = featured.verdict === 'upcoming' ? `UP TO ${roundToFive(featured.rate)}/H` : `ABOUT ${roundToFive(featured.rate)}/H`;
    caption.textContent = `${featured.name.toUpperCase()} · ${formatDateShort(featured.date).toUpperCase()} · ${rate}`;
    burst.append(caption);
  }

  // ---- The table: every shower and what became of it ----
  const list = el('ul', { className: 'showers__list' });
  story.showers.list.forEach((shower, index) => {
    list.append(
      el(
        'li',
        { className: `showers__item showers__item--${shower.verdict} a-fade`, style: `--i:${index * 14 + 80}` },
        el('span', { className: 'showers__name' }, shower.name),
        el('span', { className: 'showers__meta' }, `${formatDateShort(shower.date)} · ${VERDICT_WORD[shower.verdict]}`),
      ),
    );
  });

  return staticVisual(el('div', { className: 'showers' }, burst, list), label);
}
