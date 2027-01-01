import type { Point } from '../../game/types';
import { campaignLayout } from '../campaign/layouts';
import { onDeck } from '../decks';
import { shoreline } from '../region';
import { VILLAGE_PATHS, pathDistance } from '../terrain';

/** What a step lands on, which is what it sounds like. */
export type Footing = 'grass' | 'earth' | 'sand' | 'stone' | 'wood';

/** The beach: this far up from the water's edge before the grass begins. */
const BEACH = 3;

/**
 * The ground under a point in a region: the stone floors of a house, the planks of a jetty,
 * Capernaum's beach, the worn earth of a path, or grass. Open water has none; the oars are
 * heard there instead.
 */
export function footingAt(region: string, p: Point): Footing {
  if (onDeck(region, p)) return 'wood';
  if (region === 'capernaum') {
    if (p.x > shoreline(p.z) - BEACH) return 'sand';
    return pathDistance(p, VILLAGE_PATHS) < 0 ? 'earth' : 'grass';
  }
  const layout = campaignLayout(region);
  if (!layout) return 'grass';
  if (layout.inside) return 'stone';
  return pathDistance(p, layout.paths) < 0 ? 'earth' : 'grass';
}
