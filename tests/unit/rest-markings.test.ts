import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const source = readFileSync('src/scene/actors/galilee.ts', 'utf8');

/**
 * The chosen resting place under the olives was ringed, and its empty spots marked, in the
 * glowing cyan of the spring channel's water: bright web highlights on the grass.
 */
describe('The resting place’s markings', () => {
  it('are swept earth rather than the channel’s water', () => {
    expect(source).toMatch(/preview\.material = this\.sweptRing;/);
    expect(source).toMatch(/socket\.material = this\.sweptBed;/);
    expect(source).not.toMatch(/(preview|socket)\.material = this\.material;/);
  });

  it('take earth colours with no glow of their own', () => {
    const earth = /private earth\([^)]*\)[^{]*\{([\s\S]*?)\n {2}\}/.exec(source)![1]!;
    expect(earth).not.toMatch(/emissiveColor/);
    for (const [, hex] of source.matchAll(
      /this\.earth\('galilee-swept-\w+', '(#[0-9a-f]{6})'\)/g,
    )) {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex!.slice(i, i + 2), 16));
      // Warm earth: red over green over blue, never the water's blue-green.
      expect(r).toBeGreaterThan(g!);
      expect(g).toBeGreaterThan(b!);
    }
  });
});
