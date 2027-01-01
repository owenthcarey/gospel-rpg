import { describe, expect, it } from 'vitest';
import { SUN_RIM, SUN_RIM_PER_DISC, sunCover } from '../../src/scene/environment/sky';

const degrees = (cosine: number) => (Math.acos(cosine) * 180) / Math.PI;
/** The angle from the sun's centre at which it is the given share sun, by bisection. */
function angleAt(share: number, disc: number): number {
  let near = 0.999,
    far = 1;
  for (let step = 0; step < 60; step++) {
    const middle = (near + far) / 2;
    if (sunCover(middle, disc) < share) near = middle;
    else far = middle;
  }
  return degrees((near + far) / 2);
}

describe('the sun in the sky', () => {
  it('keeps the size its soft glow had', () => {
    for (const disc of [1, 1.1, 1.6]) {
      // The old disc shaded from sky to sun between these cosines; its middle is the new rim.
      const middle = (0.99955 - disc * 0.00025 + 0.99985) / 2;
      expect(SUN_RIM - disc * SUN_RIM_PER_DISC).toBeCloseTo(middle, 9);
      expect(angleAt(0.5, disc)).toBeCloseTo(degrees(middle), 3);
    }
  });
  it('has a crisp rim, about a pixel wide, rather than a glow over half its radius', () => {
    for (const disc of [1, 1.6]) {
      const rim = angleAt(0.05, disc) - angleAt(0.95, disc);
      expect(rim).toBeLessThan(0.1);
      // The old glow ran more than a degree from sky to sun.
      expect(rim).toBeGreaterThan(0);
    }
  });
  it('is not drawn in a sky that has none', () => {
    expect(sunCover(1, 0)).toBe(0);
    expect(sunCover(1, 1)).toBe(1);
    expect(sunCover(0.99, 1)).toBe(0);
  });
});
