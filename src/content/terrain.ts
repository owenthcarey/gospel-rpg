import type { Point } from '../game/types';

/** Capernaum's painted paths, shared by the scene, ground cover and local maps. */
export const VILLAGE_PATHS = [
  [{ x: -4, z: -26 }, { x: -3, z: 1 }, 2.6],
  [{ x: -3, z: 1 }, { x: 0, z: 22 }, 2.8],
  [{ x: -20, z: -1 }, { x: 8, z: -1 }, 2.5],
  [{ x: -3, z: 8 }, { x: -16, z: 8 }, 1.8],
  [{ x: 4, z: -10 }, { x: 6, z: 10 }, 1.5],
  // The shore path bends at its top round the palm and on to the door of the house beyond it.
  [{ x: 6, z: 10 }, { x: 4.4, z: 11.6 }, 1.3],
  [{ x: 4.4, z: 11.6 }, { x: 2.85, z: 14.3 }, 1.3],
  // A lane west off the shore road, past the awning door and the cypress, round to the door of
  // the corner house, which otherwise stood in the grass with no way to it.
  [{ x: -3.6, z: -8.3 }, { x: -13, z: -8.3 }, 1.3],
  [{ x: -13, z: -8.3 }, { x: -16, z: -10.4 }, 1.3],
  // From the big house's door, which faces the olive, out to the road.
  [{ x: -9.8, z: -5.1 }, { x: -8.9, z: -1.5 }, 1.3],
  // And from the north house's, beside the main road, down to the lane before it.
  [{ x: -6.1, z: 10.05 }, { x: -6, z: 8.2 }, 1.3],
] as const satisfies readonly (readonly [Point, Point, number])[];

/** Distance from a point to the nearest path edge (negative on the path). */
export function pathDistance(
  p: Point,
  segments: readonly (readonly [Point, Point, number])[],
): number {
  let best = Infinity;
  for (const [a, b, width] of segments) {
    const dx = b.x - a.x,
      dz = b.z - a.z;
    const t = Math.max(
      0,
      Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)),
    );
    best = Math.min(best, Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t) - width * 0.63);
  }
  return best;
}
