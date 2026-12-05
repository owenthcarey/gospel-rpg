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

  it('rises in no room, on no open road and at neither landing', () => {
    for (const region of [
      'gathering-house',
      'bakehouse',
      'galilean-road',
      'roadside-farm',
      'sheltered-cove',
      'reed-landing',
    ])
      expect(campaignLayout(region)!.smoke ?? [], region).toEqual([]);
    expect(campaignLayout('bakehouse')!.decor.some((d) => d.asset === 'oven')).toBe(true);
  });
});

describe('Smoke rises from a courtyard oven among the far houses of Nain', () => {
  const nain = campaignLayout('nain-gate')!;
  const far = nain.decor.filter((d) => d.asset.startsWith('house') && d.z > 12);

  it('stands one column in the gap between two of them, clear of both', () => {
    expect(nain.smoke).toHaveLength(1);
    const smoke = nain.smoke![0]!;
    const beside = far.filter((house) => Math.abs(house.x - smoke.x) < 5).map((house) => house.x);
    expect(beside.sort((a, b) => a - b)).toEqual([-13, -5]);
    // A house is 5 m wide, and smoke drifts: keep a meter and more from each wall.
    for (const x of beside) expect(Math.abs(smoke.x - x)).toBeGreaterThan(2.5 + 1);
    // Behind the line of their doors, so it rises from a yard and not from the lane.
    expect(smoke.z).toBeGreaterThan(Math.max(...far.map((house) => house.z)));
    // From an oven's height, not from the grass and not from a roof.
    expect(smoke.y).toBeGreaterThan(0.5);
    expect(smoke.y).toBeLessThan(1.5);
  });

  it('is beyond where the traveler can go, and off every worn way', () => {
    const smoke = nain.smoke![0]!;
    expect(nain.terrain(smoke)).toBe(false);
    for (const [from, to, width] of nain.paths ?? []) {
      const length = Math.hypot(to.x - from.x, to.z - from.z) || 1;
      const t = Math.max(
        0,
        Math.min(
          1,
          ((smoke.x - from.x) * (to.x - from.x) + (smoke.z - from.z) * (to.z - from.z)) /
            length ** 2,
        ),
      );
      const off = Math.hypot(
        smoke.x - (from.x + (to.x - from.x) * t),
        smoke.z - (from.z + (to.z - from.z) * t),
      );
      expect(off).toBeGreaterThan(width * 0.63 + 1);
    }
  });
});
