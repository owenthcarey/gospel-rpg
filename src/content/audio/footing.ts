import type { Point } from '../../game/types';
import { campaignLayout } from '../campaign/layouts';
import { onDeck } from '../decks';
import { LAKE_BEACH, coastDistance } from '../lake/coast';
import { shoreline } from '../region';
import { pathDistance } from '../terrain';
import { regionWays, villageWays, type PathSegment } from '../ways';

/** What a step lands on, which is what it sounds like. */
export type Footing = 'grass' | 'earth' | 'sand' | 'stone' | 'wood';

/** Capernaum's beach: this far up from the water's edge before the grass begins. */
const BEACH = 3;

/** Each region's ways as they are worn into its ground, to where they run on; laid out once. */
const worn = new Map<string, readonly PathSegment[]>();
function onEarth(region: string, p: Point): boolean {
  let ways = worn.get(region);
  if (!ways) {
    ways = region === 'capernaum' ? villageWays() : regionWays(region);
    worn.set(region, ways);
  }
  return pathDistance(p, ways) < 0;
}

/**
 * The ground under a point in a region: the stone floors of a house, the planks of a jetty,
 * a beach, the worn earth of a path, or grass. Open water has none; the oars are heard there
 * instead.
 */
export function footingAt(region: string, p: Point): Footing {
  if (onDeck(region, p)) return 'wood';
  if (region === 'capernaum') {
    if (p.x > shoreline(p.z) - BEACH) return 'sand';
    return onEarth(region, p) ? 'earth' : 'grass';
  }
  const layout = campaignLayout(region);
  if (!layout) return 'grass';
  if (layout.inside) return 'stone';
  // The way down to a lake's jetty is worn through its beach.
  if (onEarth(region, p)) return 'earth';
  return (coastDistance(region, p) ?? -Infinity) > -LAKE_BEACH ? 'sand' : 'grass';
}
