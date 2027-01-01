import type { GameState } from '../../game/types';
import type { Interactable } from '../region';
import type { Gateway } from '../campaign/places';
import { LANDINGS } from '../../game/lake/navigation';
import { BERTHS, isLakeRegion, type LakeRegion } from '../../game/lake/types';

export const lakeGateways: readonly Gateway[] = BERTHS.flatMap((berth) => [
  {
    id: 'board-' + berth,
    name: 'Lake boat',
    role: 'Board · Steer or choose a map destination',
    verb: 'Board',
    kind: 'place' as const,
    ...LANDINGS[berth].board,
    from: berth,
    to: 'galilee-water' as const,
    arrival: LANDINGS[berth].water,
  },
  {
    id: 'dock-' + berth,
    name: LANDINGS[berth].title,
    role: 'Approach, then dock and step ashore',
    kind: 'place' as const,
    ...LANDINGS[berth].water,
    from: 'galilee-water' as const,
    to: berth,
    arrival: LANDINGS[berth].land,
  },
]);
export const boatkeeper: Interactable = {
  id: 'joel',
  name: 'Joel',
  role: 'Boatkeeper · A sheltered way',
  kind: 'person',
  asset: 'villager',
  x: 3,
  z: -4,
};
export const lakePlaces: Record<LakeRegion, readonly Interactable[]> = {
  'galilee-water': [
    {
      id: 'lake-reeds',
      name: 'The reed bank',
      role: 'Study the exposed shore',
      verb: 'Study',
      kind: 'place',
      x: 16,
      z: -5,
    },
    {
      id: 'lake-split-rock',
      name: 'The split rock',
      role: 'Study the turning landmark',
      verb: 'Study',
      kind: 'place',
      x: -5,
      z: -1,
    },
  ],
  'reed-landing': [
    {
      id: 'reed-shore',
      name: 'The open shore',
      role: 'Notice the reeds and open water',
      kind: 'place',
      x: 5,
      z: 1,
    },
  ],
  'sheltered-cove': [
    {
      id: 'cove-shore',
      name: 'The inward landing',
      role: 'Notice the inward landing',
      kind: 'place',
      // On the strip of beach beside the berth, where the headland and the way in are both seen.
      x: 5,
      z: -7,
    },
    {
      id: 'storm-viewpoint',
      name: 'A view over the lake',
      verb: 'Approach',
      role: 'Witness Mark 4:35–41',
      kind: 'place',
      x: -2,
      z: 0,
    },
    {
      id: 'cove-lookout',
      name: 'The quiet lookout',
      role: 'Pause above the water',
      kind: 'place',
      x: 7,
      z: 5,
    },
    {
      id: 'dalia',
      name: 'Dalia',
      role: 'A neighbor at the cove',
      kind: 'person',
      asset: 'miriam',
      x: -5,
      z: 4,
    },
  ],
};
export function localLakePlaces(s: GameState): Interactable[] {
  if (s.road.chapter.stage !== 'complete') return [];
  const t = s.lake.trail;
  return s.region === 'capernaum'
    ? [
        t.stage === 'complete'
          ? { ...boatkeeper, role: 'A sheltered way remembered · Boatkeeper' }
          : boatkeeper,
      ]
    : isLakeRegion(s.region)
      ? lakePlaces[s.region].map((p) => {
          // Once witnessed, the cove's view is a place to remember the account, not begin it.
          if (
            p.id === 'storm-viewpoint' &&
            ['aftermath', 'complete'].includes(s.lake.chapter.stage)
          )
            return { ...p, role: 'Mark 4:35–41 witnessed · A place to remember' };
          // A landmark you have studied no longer asks to be studied.
          if (p.id === 'lake-reeds' && t.evidence.includes('reeds'))
            return { ...p, role: 'Noted in your journal · The exposed shore' };
          if (p.id === 'lake-split-rock' && t.evidence.includes('split-rock'))
            return { ...p, role: 'Noted in your journal · The turning landmark' };
          // The landing asks to be confirmed only once Joel's landmarks point to it.
          if (p.id === 'cove-shore' && t.stage === 'interpreted')
            return { ...p, role: 'Confirm the shelter behind the headland' };
          // And the shelter, once reached, is the one Joel remembered.
          if (p.id === 'cove-shore' && t.stage === 'arrived')
            return { ...p, role: 'The shelter confirmed · Tell Joel' };
          if (p.id === 'cove-shore' && t.stage === 'complete')
            return { ...p, role: 'The shelter Joel remembered' };
          // A shore already remembered has been noticed, and does not ask to be again.
          if (p.id === 'reed-shore' && s.lake.notes.includes('reed-shore'))
            return { ...p, role: 'Noted in your journal · Reeds beside open water' };
          if (p.id === 'cove-shore' && s.lake.notes.includes('cove-shore'))
            return { ...p, role: 'Noted in your journal · A berth behind the stone' };
          return { ...p };
        })
      : [];
}
export function lakePlaceRegion(id: string): 'capernaum' | LakeRegion | undefined {
  if (id === 'joel') return 'capernaum';
  return Object.entries(lakePlaces).find(([, places]) => places.some((p) => p.id === id))?.[0] as
    LakeRegion | undefined;
}
