import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * WCAG 2.1 contrast checks for both token sets (M16). Alpha colours are
 * composited over the theme background, as the app paints them.
 */
const css = readFileSync(fileURLToPath(new URL('./tokens.css', import.meta.url)), 'utf8');

type Rgb = readonly [number, number, number];

function block(selector: string): string {
  const start = css.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`No block ${selector}`);
  const open = css.indexOf('{', start);
  return css.slice(open + 1, css.indexOf('}', open));
}

function tokens(body: string): Map<string, string> {
  return new Map(
    [...body.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1] ?? '', (m[2] ?? '').trim()]),
  );
}

const DARK = tokens(block(':root'));
const LIGHT = new Map([...DARK, ...tokens(block(":root[data-theme='light']"))]);
const SYSTEM_BODY = block("  :root[data-theme='system']");

function parse(value: string, bg: Rgb): Rgb {
  const hex = /^#([0-9a-f]{6})$/i.exec(value);
  if (hex?.[1]) {
    const n = parseInt(hex[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const rgba = /^rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)$/.exec(value);
  if (rgba) {
    const [r, g, b, a] = rgba.slice(1).map(Number) as [number, number, number, number];
    return [r * a + bg[0] * (1 - a), g * a + bg[1] * (1 - a), b * a + bg[2] * (1 - a)];
  }
  throw new Error(`Unsupported colour ${value}`);
}

function luminance([r, g, b]: Rgb): number {
  const ch = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
}

export function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** Text tokens and the surfaces they sit on: AA body text, 4.5:1. */
const TEXT = ['text', 'text-muted', 'text-dim', 'link', 'gold-ink', 'coral-ink'];
const TEXT_SURFACES = ['bg', 'surface', 'gold-tint', 'coral-tint'];
/** Text on tinted option rows (CORRECT, YOURS). */
const TINT_TEXT: [string, string][] = [
  ['gold-text', 'gold-tint'],
  ['coral-text', 'coral-tint'],
  ['gold-text', 'bg'],
  ['coral-text', 'bg'],
];
/** Graphics and component edges that carry meaning: 3:1 against the page (WCAG 1.4.11). */
const GRAPHICS = ['gold', 'coral', 'text-dim'];

describe.each([
  ['dark', DARK],
  ['light', LIGHT],
])('%s theme contrast', (_name, set) => {
  const bg = parse(set.get('bg') ?? '', [0, 0, 0]);
  const colour = (name: string, over: Rgb = bg): Rgb => {
    const v = set.get(name);
    if (!v) throw new Error(`Missing --${name}`);
    return parse(v, over);
  };

  // Dim text marks options after answering, which sit on the plain surface, never on a tint.
  const pairs = TEXT.flatMap((t) =>
    TEXT_SURFACES.filter((s) => t !== 'text-dim' || !s.endsWith('-tint')).map(
      (s) => [t, s] as const,
    ),
  );
  it.each(pairs)('%s on %s is at least 4.5:1', (text, surface) => {
    expect(contrast(colour(text), colour(surface))).toBeGreaterThanOrEqual(4.5);
  });

  it.each(TINT_TEXT)('%s on %s is at least 4.5:1', (text, surface) => {
    expect(contrast(colour(text), colour(surface))).toBeGreaterThanOrEqual(4.5);
  });

  it('text on solid gold is at least 4.5:1', () => {
    expect(contrast(colour('on-gold'), colour('gold'))).toBeGreaterThanOrEqual(4.5);
  });

  it.each(GRAPHICS)('%s against the page is at least 3:1', (name) => {
    expect(contrast(colour(name), bg)).toBeGreaterThanOrEqual(3);
  });
});

describe('light theme blocks', () => {
  it('Match device uses exactly the light set', () => {
    const chosen = [...tokens(block(":root[data-theme='light']"))];
    expect([...tokens(SYSTEM_BODY)]).toEqual(chosen);
    expect(SYSTEM_BODY).toContain('color-scheme: light');
  });

  it('overrides every colour token of the dark set', () => {
    const light = tokens(block(":root[data-theme='light']"));
    const colours = [...DARK].filter(([, v]) => /^(#|rgba)/.test(v)).map(([k]) => k);
    expect(colours.filter((k) => !light.has(k))).toEqual([]);
  });
});
