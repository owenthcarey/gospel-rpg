import type { GameState } from '../../game/types';
import { gateways } from '../campaign/places';
import { activeInteractables } from '../region';
import { campaignLayout } from '../campaign/layouts';
import { LANDINGS } from '../../game/lake/navigation';
import type { Berth } from '../../game/lake/types';

/** Whether a passage is a door into or out of a room: its doorway is its own marker. */
const doorway = (g: (typeof gateways)[number]) =>
  !!(campaignLayout(g.from)?.inside || campaignLayout(g.to)?.inside);

/**
 * A small original wayfinding prop beside, never in the middle of, each land passage on the
 * road. A door has none: a signpost stood in the jamb indoors, and by the door outside.
 */
export function passageMarkers(s: GameState) {
  if (s.region === 'galilee-water') return [];
  const available = new Set(activeInteractables(s).map((p) => p.id));
  return gateways
    .filter((g) => g.from === s.region && !doorway(g))
    .map((g) => {
      // A boat's stands by the path to its jetty, where one steps ashore, not among the piles.
      const at = g.to === 'galilee-water' ? LANDINGS[g.from as Berth].land : g;
      return {
        id: g.id,
        x: at.x - 1.3,
        z: at.z,
        // The signpost's arm points from the middle of the place out through its passage.
        heading: Math.atan2(-g.z, g.x),
        available: available.has(g.id),
      };
    });
}
export function passageObstacles(s: GameState) {
  return passageMarkers(s)
    .filter((p) => p.available)
    .map((p) => ({ x: p.x, z: p.z, width: 0.6, depth: 0.56 }));
}
export const HOME_COMPANY = [
  { x: -7.4, z: -1.3, rotation: 1.1 },
  { x: -6.7, z: -2.5, rotation: 0.35 },
] as const;
