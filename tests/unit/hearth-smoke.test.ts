import { describe, expect, it } from 'vitest';
import { campaignLayout, districtLayout } from '../../src/content/campaign/layouts';
import { gateways } from '../../src/content/campaign/places';

describe("Smoke rises from the bakehouse roof in the lanes, where Hannah's oven is lit", () => {
  const door = gateways.find((g) => g.id === 'to-bakehouse')!;
  const house = districtLayout.decor.find(
    (d) => d.asset === 'house_large' && Math.abs(d.x - door.x) < 0.5 && d.z > door.z,
  )!;

  it('stands one column over the house the bakehouse door is in', () => {
    expect(house).toBeDefined();
    expect(districtLayout.smoke).toHaveLength(1);
    const smoke = districtLayout.smoke![0]!;
    // Inside the roof's edge: the large house is 4.96 m by 4.74 m.
    expect(Math.abs(smoke.x - house.x)).toBeLessThan(2.2);
    expect(Math.abs(smoke.z - house.z)).toBeLessThan(2);
    // From the roof itself, above the walls and below the top of the roof room.
    expect(smoke.y).toBeGreaterThan(3.1);
    expect(smoke.y).toBeLessThan(4.59);
    // Toward the back, away from the door and its awning.
    expect(smoke.z).toBeGreaterThan(house.z);
  });

  it('rises nowhere else, and only where an oven burns inside', () => {
    for (const region of [
      'gathering-house',
      'bakehouse',
      'galilean-road',
      'roadside-farm',
      'nain-gate',
      'sheltered-cove',
      'reed-landing',
    ])
      expect(campaignLayout(region)!.smoke ?? [], region).toEqual([]);
    expect(campaignLayout('bakehouse')!.decor.some((d) => d.asset === 'oven')).toBe(true);
  });
});
