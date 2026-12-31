import type { ExplorationRegion } from '../game/campaign/types';
import type { GameState } from '../game/types';
import { regions } from './regions';
/**
 * Where each place lies on the journey map, in the pixels it is drawn at (`journeyMap`), and a
 * line on what is there. What Tamar and Joel ask the traveler to find, a shelter by a split olive
 * and an inward landing, is not told: it is left to be found.
 */
export const journeyPlaces: Record<
  ExplorationRegion,
  { destination: string; description: string; x: number; y: number }
> = {
  'galilee-water': {
    destination: 'lake-split-rock',
    description: 'Steer an ordinary boat between three landings, reeds and a rocky headland.',
    x: 150,
    y: 304,
  },
  'reed-landing': {
    destination: 'reed-shore',
    description: 'An open shore with reeds and a quiet resting place.',
    x: 48,
    y: 304,
  },
  'sheltered-cove': {
    destination: 'storm-viewpoint',
    description: 'Dalia’s fire, a quiet lookout and Mark 4:35–41.',
    x: 300,
    y: 304,
  },
  capernaum: {
    destination: 'shore',
    // True from the first morning: nothing here that a later story has yet to leave behind.
    description: 'The village shore: the landing, the well and Miriam’s stall.',
    x: 48,
    y: 130,
  },
  'capernaum-lanes': {
    destination: 'water-point',
    description: 'The water point, courtyard and two ways to walk with Amos.',
    x: 137,
    y: 130,
  },
  'gathering-house': {
    destination: 'house-viewpoint',
    description: 'A place to witness and remember Mark 2:1–12.',
    x: 137,
    y: 40,
  },
  bakehouse: {
    destination: 'hannah',
    description: 'Hannah’s oven, mending cloth and a table for neighbors.',
    x: 137,
    y: 215,
  },
  'galilean-road': {
    destination: 'tamar',
    description: 'The spring, terraced paths and Tamar’s recollection.',
    x: 227,
    y: 130,
  },
  'roadside-farm': {
    destination: 'farm-landmark',
    description: 'Leah’s olives, her wheat and company for the road.',
    x: 227,
    y: 40,
  },
  'nain-gate': {
    destination: 'nain-viewpoint',
    description: 'A gate, a quiet courtyard and Luke 7:11–17.',
    x: 316,
    y: 130,
  },
};
export function knownRegions(s: GameState): ExplorationRegion[] {
  return [
    ...new Set([
      'capernaum' as const,
      ...(Object.keys(s.campaign.visited) as ExplorationRegion[]),
      ...(Object.keys(s.road.visited) as ExplorationRegion[]),
      ...(Object.keys(s.lake.visited) as ExplorationRegion[]),
    ]),
  ];
}
export function travelerRegion(s: GameState): ExplorationRegion {
  return (
    regions[s.region].returnRegion && regions[s.region].mode === 'presentation'
      ? regions[s.region].returnRegion
      : s.region
  ) as ExplorationRegion;
}
