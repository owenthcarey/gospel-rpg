import { describe, expect, it } from 'vitest';
import { blendProfiles, environmentFor, stormProfile } from '../../src/content/environment';
import { waterGlow, waterLight } from '../../src/scene/presentation/water';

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
  it('lets an evening lake’s ripple strokes catch the low sun, and a day lake’s none', () => {
    for (const region of ['capernaum', 'galilee-water'] as const)
      expect(waterGlow(environmentFor(region)).amount).toBe(0);
    for (const region of ['sheltered-cove', 'storm-account'] as const) {
      const glow = waterGlow(environmentFor(region));
      expect(glow.amount).toBeGreaterThan(0.4);
      // A warm glow, red above blue.
      expect(glow.color.r).toBeGreaterThan(glow.color.b + 0.2);
    }
    // The squall's overcast puts the sheen out as it builds.
    const evening = environmentFor('storm-account');
    expect(waterGlow(blendProfiles(evening, stormProfile, 0.5)).amount).toBeLessThan(
      waterGlow(evening).amount,
    );
    expect(waterGlow(blendProfiles(evening, stormProfile, 1)).amount).toBe(0);
  });
});
