import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const svg = readFileSync(new URL('../../public/favicon.svg', import.meta.url), 'utf8');

describe('the tab icon', () => {
  it('is drawn in whole pixels on a 16-pixel grid, so a tab shows it crisp', () => {
    expect(svg).toContain('viewBox="0 0 16 16"');
    expect(svg).toContain('shape-rendering="crispEdges"');
    const rects = [...svg.matchAll(/<rect ([^>]*)\/>/g)].map((m) => m[1]!);
    expect(rects.length).toBeGreaterThan(10);
    // Nothing but whole-pixel rectangles: a curve or a fraction would blur at 16 pixels.
    expect(svg.replace(/<rect [^>]*\/>/g, '')).toMatch(/^<svg [^>]*><\/svg>$/);
    for (const rect of rects)
      for (const name of ['x', 'y', 'width', 'height'])
        expect(rect).toMatch(new RegExp(`\\b${name}="\\d+"`));
  });

  it('sits on the dark stone of the game frame, with the dawn in its gold', () => {
    expect(svg).toContain('#2b2318');
    expect(svg).toContain('#ffd45c');
  });
});
