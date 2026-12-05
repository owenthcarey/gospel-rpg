import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { APPROACH, PROPOSAL } from '../../src/scene/work';

const source = readFileSync('src/scene/actors/galilee.ts', 'utf8');
/** Warm earth and reed: red over green over blue, never the water's blue-green. */
const earthy = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return r! > g! && g! > b!;
};

/**
 * The chosen resting place under the olives was ringed, and its empty spots marked, in the
 * glowing cyan of the spring channel's water, and at work its approach was a glowing mint
 * strip and a proposed screen a cyan frame: bright web highlights on the grass.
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
    const swept = [...source.matchAll(/this\.earth\('galilee-swept-\w+', '(#[0-9a-f]{6})'\)/g)];
    expect(swept).toHaveLength(2);
    for (const [, hex] of swept) expect(earthy(hex!)).toBe(true);
  });

  it('show the work’s approach as trodden earth and a proposed screen as pale reed', () => {
    for (const hex of [...Object.values(APPROACH), ...Object.values(PROPOSAL)])
      expect(earthy(hex), hex).toBe(true);
    expect(readFileSync('src/scene/work.ts', 'utf8')).toMatch(
      /this\.approachMaterial\.emissiveColor = Color3\.Black\(\);/,
    );
  });
});
