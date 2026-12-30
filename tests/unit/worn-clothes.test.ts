import { describe, expect, it } from 'vitest';
import { modelVertices, type ModelVertex } from '../helpers/glb';

/** Olive wood: belts, straps, satchels and sandals, told by its hue whatever the shade on it. */
const wood = ({ color: [r, g, b] }: ModelVertex) =>
  r > 0.1 && g / r > 0.605 && g / r < 0.66 && b / r > 0.32 && b / r < 0.342;
const PEOPLE = [
  ...['traveler', 'simon', 'miriam', 'jesus', 'villager', 'james', 'john', 'hannah'],
  ...['amos', 'ruth', 'bearer', 'healed_man', 'widow', 'young_man', 'leah'],
];

/**
 * What people wear lies on their robes. It was laid out for a flatter body and ran inside: a
 * belt showed as two stubs, and a strap went in at the chest and came out as a blade.
 */
describe('What people wear lies on their clothes', () => {
  it.each(PEOPLE)('%s’s belt goes all the way round', (person) => {
    const belt = modelVertices(person).filter((v) => wood(v) && v.y > 0.86 && v.y < 0.96);
    // Seen from any of eight sides, and at least as far out as the narrowest robe there.
    for (let side = 0; side < 8; side++) {
      const angle = (side * Math.PI) / 4;
      const out = belt.map((v) => v.x * Math.cos(angle) + v.z * Math.sin(angle));
      expect(Math.max(...out), `side ${side}`).toBeGreaterThan(0.24);
      const near = belt.filter(
        (v) => Math.cos(Math.atan2(v.z, v.x) - angle) > Math.cos(Math.PI / 7),
      );
      expect(near.length, `side ${side}`).toBeGreaterThan(0);
    }
  });

  it('the traveler’s strap crosses the chest on the robe, not through it', () => {
    const strap = modelVertices('traveler').filter(
      (v) => wood(v) && v.y > 0.97 && v.y < 1.18 && v.z > 0 && Math.abs(v.x) < 0.2,
    );
    expect(strap.length).toBeGreaterThan(6);
    for (const v of strap) expect(Math.hypot(v.x, v.z)).toBeGreaterThan(0.215);
  });
});
