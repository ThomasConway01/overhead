// Written by Thomas Conway
// The contract every slide visual follows, plus the shared canvas wrapper that handles
// sizing, device pixel ratio, font loading and the draw-in animation.

import { el } from '../dom';

// ---- What a slide needs from its visual ----

export interface Visual {
  el: HTMLElement;
  /** Starts the draw-in. With reduced motion the finished picture appears at once. */
  play(reducedMotion: boolean): void;
  /** Stops timers and observers when the slide leaves. */
  destroy(): void;
}

/** Wraps a static element (SVG or HTML whose animation is pure CSS) as a Visual. */
export function staticVisual(content: Element, label: string, className = ''): Visual {
  const wrapper = el('div', { className: `viz ${className}`.trim(), role: 'img', 'aria-label': label }, content);
  return { el: wrapper, play() {}, destroy() {} };
}

// ---- Canvas visuals ----

export type DrawFn = (ctx: CanvasRenderingContext2D, width: number, height: number, progress: number) => void;

const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

/**
 * A canvas that fills its container and redraws on resize. `draw` receives CSS-pixel
 * dimensions and a progress value from 0 (nothing yet) to 1 (finished).
 */
export function canvasVisual(options: { label: string; duration: number; draw: DrawFn; className?: string }): Visual {
  const canvas = el('canvas', { 'aria-hidden': 'true' });
  const wrapper = el(
    'div',
    { className: `viz viz--canvas ${options.className ?? ''}`.trim(), role: 'img', 'aria-label': options.label },
    canvas,
  );
  const context = canvas.getContext('2d')!;

  let progress = 0;
  let frame = 0;
  let destroyed = false;

  // ---- Draw at the current size and progress ----
  const render = () => {
    const width = wrapper.clientWidth;
    const height = wrapper.clientHeight;
    if (width === 0 || height === 0) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 3);
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);
    options.draw(context, width, height, progress);
  };

  // ---- Keep it sharp: redraw on resize and once the web fonts arrive ----
  const observer = new ResizeObserver(render);
  observer.observe(wrapper);
  document.fonts?.ready.then(() => {
    if (!destroyed) render();
  });

  return {
    el: wrapper,
    play(reducedMotion) {
      cancelAnimationFrame(frame);
      if (reducedMotion || options.duration <= 0) {
        progress = 1;
        render();
        return;
      }
      const start = performance.now();
      const tick = (now: number) => {
        if (destroyed) return;
        const elapsed = Math.min(1, (now - start) / options.duration);
        progress = easeOutCubic(elapsed);
        render();
        if (elapsed < 1) frame = requestAnimationFrame(tick);
      };
      progress = 0;
      frame = requestAnimationFrame(tick);
    },
    destroy() {
      destroyed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
    },
  };
}
