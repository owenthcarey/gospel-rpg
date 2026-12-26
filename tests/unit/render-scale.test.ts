import { describe, expect, it } from 'vitest';
import { renderScale } from '../../src/scene/render-scale';

const base = { quality: 'low' as const, width: 1440, coarse: false, software: false };
/** Screen pixels each rendered block covers. */
const block = (devicePixelRatio: number, options: Partial<typeof base> = {}) =>
  renderScale({ ...base, ...options, devicePixelRatio }) * devicePixelRatio;

describe('renderScale', () => {
  it('draws low quality in blocks of whole screen pixels at every pixel ratio', () => {
    for (const ratio of [1, 1.25, 1.5, 1.75, 2, 2.625, 3])
      for (const options of [{}, { coarse: true }, { width: 390 }]) {
        const size = block(ratio, options);
        expect(size).toBeCloseTo(Math.round(size), 10);
        expect(size).toBeGreaterThanOrEqual(1);
      }
  });

  it('keeps near the budget of one and a half CSS pixels, or one on phones', () => {
    expect(block(1)).toBe(2);
    expect(block(2)).toBe(3);
    expect(block(1, { coarse: true })).toBe(1);
    expect(block(2, { width: 390 })).toBe(2);
    expect(renderScale({ ...base, devicePixelRatio: 2 })).toBe(1.5);
  });

  it('renders high quality at up to one and a half pixels per CSS pixel', () => {
    const high = { ...base, quality: 'high' as const };
    expect(renderScale({ ...high, devicePixelRatio: 1 })).toBe(1);
    expect(renderScale({ ...high, devicePixelRatio: 3 })).toBeCloseTo(1 / 1.5);
    expect(renderScale({ ...high, devicePixelRatio: 3, software: true })).toBe(1);
  });
});
