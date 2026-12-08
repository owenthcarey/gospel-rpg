import { describe, expect, it } from 'vitest';
import { environmentFor } from '../../src/content/environment';
import { waterLight } from '../../src/scene/presentation/water';

describe('the water’s light', () => {
  it('keeps the morning lake in the colours it was painted with', () => {
    const light = waterLight(environmentFor('capernaum'));
    for (const channel of [light.r, light.g, light.b]) expect(channel).toBeCloseTo(1, 5);
    // The open water's morning is only a touch warmer, never dimmed.
    const open = waterLight(environmentFor('galilee-water'));
    expect(open.r).toBeCloseTo(1, 5);
    expect(open.b).toBeGreaterThan(0.9);
  });
  it.each(['sheltered-cove', 'storm-account'] as const)(
    'warms and dims the water in the evening light of %s',
    (region) => {
      const light = waterLight(environmentFor(region));
      expect(light.r).toBeLessThan(1);
      expect(light.b).toBeLessThan(light.g);
      expect(light.g).toBeLessThan(light.r);
      expect(light.b).toBeGreaterThan(0.6);
    },
  );
});
