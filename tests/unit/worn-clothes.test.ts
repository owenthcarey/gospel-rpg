import { describe, expect, it } from 'vitest';
import { modelVertices, type ModelVertex } from '../helpers/glb';
import { gapAround, modelPieces } from '../helpers/pieces';

/** Olive wood: belts, straps, satchels and sandals, told by its hue whatever the shade on it. */
const wood = ({ color: [r, g, b] }: ModelVertex) =>
  r > 0.1 && g / r > 0.605 && g / r < 0.66 && b / r > 0.32 && b / r < 0.342;
const dark = ({ color: [r] }: ModelVertex) => r < 0.075;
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

/**
 * Eyes and brows were set square to the flat of the face but past its edge, where it slants
 * away, so in profile they stood out from it like pegs.
 */
describe('Eyes and brows lie on the face', () => {
  it.each(PEOPLE)('%s’s do not stand out beside it', (person) => {
    const marks = modelVertices(person).filter(
      // Darker than any skin, and in the two rows where eyes and brows are.
      (v) => v.y > 1.655 && v.y < 1.71 && v.z > 0.05 && Math.abs(v.x) < 0.115 && dark(v),
    );
    expect(marks.length).toBeGreaterThan(8);
    for (const { x, z } of marks) {
      // The face, eight-sided: flat to 6 cm either side, then slanting back to the temples.
      const flat = 0.146,
        across = Math.max(0, Math.abs(x) - 0.0605);
      expect(z, `at ${x.toFixed(3)}`).toBeLessThan(flat - across * 0.85 + 0.014);
    }
  });
});

/**
 * A short beard's moustache hung a centimeter in front of the face, and the top corner of the
 * mantle's hanging end came out through the fold on the shoulder as a fleck of another shade.
 */
describe('Everything a person wears is on them', () => {
  it.each(PEOPLE)('%s', (person) => {
    const pieces = modelPieces(person);
    const loose = pieces
      .map((piece) => ({ at: piece.points[0]!, gap: gapAround(piece, pieces) }))
      .filter(({ gap }) => gap > 0.003);
    expect(loose).toEqual([]);
    const ends = pieces
      .map(({ points }) => points.map((p) => p[1]))
      .map((heights) => ({ low: Math.min(...heights), high: Math.max(...heights) }))
      .filter(({ low, high }) => Math.abs(low - 0.872) < 0.004 && high > 1.2);
    expect(ends.length).toBeGreaterThan(1);
    for (const { high } of ends) expect(high).toBeLessThan(1.35);
  });
});
