// Written by Thomas Conway
// Tiny DOM helpers, so the UI can be built without a framework and without innerHTML.

type Attrs = Record<string, string | number | boolean | null | undefined>;
type Child = Node | string | null | undefined | false;

function applyAttrs(element: Element, attrs: Attrs): void {
  for (const [key, value] of Object.entries(attrs)) {
    if (value === null || value === undefined || value === false) continue;
    element.setAttribute(key === 'className' ? 'class' : key, value === true ? '' : String(value));
  }
}

function appendChildren(element: Element, children: Child[]): void {
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    element.append(child);
  }
}

// ---- Element builders ----

/** Creates an HTML element with attributes and children. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  applyAttrs(element, attrs);
  appendChildren(element, children);
  return element;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Creates an SVG element with attributes and children. */
export function svg<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  ...children: Child[]
): SVGElementTagNameMap[K] {
  const element = document.createElementNS(SVG_NS, tag);
  applyAttrs(element, attrs);
  appendChildren(element, children);
  return element;
}

// ---- Copy markup ----

/**
 * Turns the copy's light markup into DOM: *text* becomes <em>, **text** becomes
 * <strong class="fig">. Everything else is inserted as plain text, so place names
 * can never inject markup.
 */
export function rich(text: string): DocumentFragment {
  const fragment = document.createDocumentFragment();
  const pattern = /\*\*(.+?)\*\*|\*(.+?)\*/g;
  let cursor = 0;
  for (const match of text.matchAll(pattern)) {
    if (match.index > cursor) fragment.append(text.slice(cursor, match.index));
    fragment.append(match[1] !== undefined ? el('strong', { className: 'fig' }, match[1]) : el('em', {}, match[2]));
    cursor = match.index + match[0].length;
  }
  if (cursor < text.length) fragment.append(text.slice(cursor));
  return fragment;
}

/** The copy with its markup stripped, for aria labels and share text. */
export function plain(text: string): string {
  return text.replace(/\*\*(.+?)\*\*|\*(.+?)\*/g, (_, strong, em) => strong ?? em);
}

// ---- Motion preference ----

/** True when the visitor has asked their system for less motion. */
export function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// ---- Deterministic scatter ----

/** A repeatable pseudo-random number in [0, 1) for a seed, so drawings never shimmer between renders. */
export function seeded(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}
