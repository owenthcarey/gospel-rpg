import type { Point } from '../../game/types';
import { campaignLayout } from '../campaign/layouts';
import { shoreline } from '../region';
import { VILLAGE_PATHS, pathDistance } from '../terrain';

/** What a step lands on, which is what it sounds like. */
export type Footing = 'grass' | 'earth' | 'sand' | 'stone' | 'wood';

/** Capernaum's jetty planks (the scene's `makeDocks`). */
const VILLAGE_JETTY = { minX: 7.7, maxX: 13.1, z: 2.8, halfDepth: 0.9 };
/** The beach: this far up from the water's edge before the grass begins. */
const BEACH = 3;
/** A lake landing's jetty deck, about its own middle before it is turned. */
const PIER = { halfWidth: 0.95, halfDepth: 1.05 };

/**
 * The ground under a point in a region: the stone floors of a house, the planks of a jetty,
 * Capernaum's beach, the worn earth of a path, or grass. Open water has none; the oars are
 * heard there instead.
 */
export function footingAt(region: string, p: Point): Footing {
  if (region === 'capernaum') {
    if (p.x > VILLAGE_JETTY.minX && p.x < VILLAGE_JETTY.maxX)
      if (Math.abs(p.z - VILLAGE_JETTY.z) < VILLAGE_JETTY.halfDepth) return 'wood';
    if (p.x > shoreline(p.z) - BEACH) return 'sand';
    return pathDistance(p, VILLAGE_PATHS) < 0 ? 'earth' : 'grass';
  }
  const layout = campaignLayout(region);
  if (!layout) return 'grass';
  if (layout.inside) return 'stone';
  for (const d of layout.decor) {
    if (d.asset !== 'landing_pier') continue;
    // Back into the jetty's own frame, as it was modelled before it was turned.
    const a = -(d.rotation ?? 0);
    const dx = p.x - d.x,
      dz = p.z - d.z;
    const x = dx * Math.cos(a) + dz * Math.sin(a);
    const z = -dx * Math.sin(a) + dz * Math.cos(a);
    const scale = d.scale ?? 1;
    if (Math.abs(x) < PIER.halfWidth * scale && Math.abs(z) < PIER.halfDepth * scale) return 'wood';
  }
  return pathDistance(p, layout.paths) < 0 ? 'earth' : 'grass';
}
