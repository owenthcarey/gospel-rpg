import type { Point } from '../game/types';
import { campaignLayout } from './campaign/layouts';
import { gateways } from './campaign/places';
import { VILLAGE_PATHS } from './terrain';

/** A worn way from one point to another, and its width in metres. */
export type PathSegment = readonly [Point, Point, number];

/**
 * How far out a road leaving a region runs, in metres: over the top of the hills round it and
 * down behind them. Any shorter, seen from low down, it stopped in the grass under their crest.
 */
export const ROAD_REACH = 72;

/**
 * Ways that leave a region run on out of sight instead of stopping in the grass: each end that
 * stands at an exit, toward the edge of the walkable ground, heading out across it, is carried
 * straight on until the hills beyond the playable floor have risen over it. Other ends keep
 * their place.
 */
export function runOutExits(
  segments: readonly PathSegment[],
  exits: readonly Point[],
  options: { edge?: number; reach?: number; within?: number } = {},
): PathSegment[] {
  const edge = options.edge ?? 11,
    reach = options.reach ?? ROAD_REACH,
    within = options.within ?? 4.5;
  return segments.map(([a, b, width]) => {
    const run = (end: Point, from: Point): Point => {
      if (Math.max(Math.abs(end.x), Math.abs(end.z)) < edge) return end;
      const dx = end.x - from.x,
        dz = end.z - from.z,
        length = Math.hypot(dx, dz);
      if (!length) return end;
      const ux = dx / length,
        uz = dz / length;
      // Only the way that leads out runs on: one heading mostly straight out across the edge it
      // stands by, in line with the exit there. A side way that meets it near the exit, or one
      // running alongside the edge, keeps its end rather than striking off across the hills.
      const across = Math.abs(end.x) >= Math.abs(end.z);
      const outward = across ? ux * Math.sign(end.x) : uz * Math.sign(end.z);
      if (outward < 0.75) return end;
      const exit = exits.find(
        (e) =>
          Math.hypot(e.x - end.x, e.z - end.z) <= within &&
          Math.abs(across ? e.z - end.z : e.x - end.x) <= 2.5,
      );
      if (!exit) return end;
      // A narrower way that ends on a wider one has joined it there; the wider one leads out.
      const joins = segments.some(([p, q, other]) => {
        if (other <= width) return false;
        const vx = q.x - p.x,
          vz = q.z - p.z,
          t = Math.max(
            0,
            Math.min(1, ((end.x - p.x) * vx + (end.z - p.z) * vz) / (vx * vx + vz * vz || 1)),
          );
        return Math.hypot(end.x - p.x - vx * t, end.z - p.z - vz * t) <= other / 2;
      });
      if (joins) return end;
      // How far along this heading the farther of |x| and |z| reaches the run-out distance.
      const steps = [
        ux ? (Math.sign(ux) * reach - end.x) / ux : Infinity,
        uz ? (Math.sign(uz) * reach - end.z) / uz : Infinity,
      ].filter((t) => t > 0);
      const t = Math.min(...steps);
      return Number.isFinite(t) ? { x: end.x + ux * t, z: end.z + uz * t } : end;
    };
    return [run(a, b), run(b, a), width];
  });
}

/** How far north and south the shore road runs, in metres. */
const SHORE_ROAD_REACH = 78;
/**
 * The shore road leads out of Capernaum at both ends, north past the way up to the lanes and
 * south; it runs on rather than stopping in the grass, on the ground and on the maps. The land
 * along the shore stays level past the village, so no hill hides the road's end: it runs farther
 * than other ways do, and bears a little inland to keep beside the beach, not slant across it.
 */
export function villageWays(): PathSegment[] {
  // Straight on for the first of it, and then bearing inland.
  const ways = runOutExits(VILLAGE_PATHS, [VILLAGE_PATHS[0][0], VILLAGE_PATHS[1][1]], {
    reach: 48,
  });
  const on = ([, , width]: PathSegment, end: Point): PathSegment => [
    end,
    { x: end.x - 2, z: Math.sign(end.z) * SHORE_ROAD_REACH },
    width,
  ];
  return [...ways, on(ways[0]!, ways[0]![0]), on(ways[1]!, ways[1]![1])];
}

/** The ways of a region laid out from a campaign layout, as they are worn into its ground. */
export function regionWays(region: string): PathSegment[] {
  const layout = campaignLayout(region);
  if (!layout) return [];
  if (layout.inside) return [...layout.paths];
  return runOutExits(
    layout.paths,
    gateways.filter((g) => g.from === region),
    { edge: layout.bounds.max - 5 },
  );
}
