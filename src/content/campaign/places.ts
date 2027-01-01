import { homePlaces, homeAvailable } from '../connection/home';
import {
  lakeGateways,
  lakePlaces,
  boatkeeper,
  localLakePlaces,
  lakePlaceRegion,
} from '../lake/places';
import { isLakeRegion } from '../../game/lake/types';
import { allGalileePlaces, galileePlaceRegion, localGalileePlaces } from '../galilee/places';
import type { Interactable } from '../region';
import type { GameState, Point } from '../../game/types';
import type { ExplorationRegion, NeighborNote, RegionId } from '../../game/campaign/types';
import { lifePlaces } from '../life/places';
import {
  roadGateways,
  roadPlaces,
  roadDynamicPlaces,
  localRoadPlaces,
  roadPlaceRegion,
} from '../road/places';
import { isRoadRegion } from '../../game/road/types';

export interface Gateway extends Interactable {
  from: ExplorationRegion;
  to: ExplorationRegion;
  arrival: Point;
}
export const gateways: readonly Gateway[] = [
  ...roadGateways,
  ...lakeGateways,
  {
    id: 'to-lanes',
    name: 'Continue to the lanes',
    role: 'Chapter II · Through the roof',
    kind: 'place',
    // On the road up out of the village, not in the grass beside it.
    x: -0.5,
    z: 19,
    from: 'capernaum',
    to: 'capernaum-lanes',
    arrival: { x: 0, z: -12 },
  },
  {
    id: 'to-shore',
    name: 'Return to the shore',
    role: 'The landing, the boats and the well',
    kind: 'place',
    x: 0,
    z: -13,
    from: 'capernaum-lanes',
    to: 'capernaum',
    arrival: { x: -0.6, z: 18 },
  },
  {
    id: 'to-house',
    name: 'Enter the gathering house',
    role: 'Through the roof · A place to listen',
    kind: 'place',
    x: 5,
    z: 10,
    from: 'capernaum-lanes',
    to: 'gathering-house',
    arrival: { x: 0, z: -5 },
  },
  {
    id: 'house-exit',
    name: 'Return to the lanes',
    role: 'Leave the gathering house',
    kind: 'place',
    x: 0,
    z: -6,
    from: 'gathering-house',
    to: 'capernaum-lanes',
    arrival: { x: 5, z: 8 },
  },
  {
    id: 'to-bakehouse',
    name: 'Enter Hannah’s bakehouse',
    role: 'A table for neighbors',
    kind: 'place',
    x: -9,
    z: 6,
    from: 'capernaum-lanes',
    to: 'bakehouse',
    arrival: { x: 0, z: -5 },
  },
  {
    id: 'bakehouse-exit',
    name: 'Return to the lanes',
    role: 'Leave the bakehouse',
    kind: 'place',
    x: 0,
    z: -6,
    from: 'bakehouse',
    to: 'capernaum-lanes',
    arrival: { x: -9, z: 4 },
  },
];
export const neighborhoodPlaces: Record<
  'capernaum-lanes' | 'gathering-house' | 'bakehouse',
  readonly Interactable[]
> = {
  'capernaum-lanes': [
    {
      id: 'ruth',
      name: 'Ruth',
      role: 'A neighbor in the courtyard',
      kind: 'person',
      asset: 'ruth',
      x: 6,
      z: 5,
    },
    {
      id: 'amos',
      name: 'Amos',
      role: 'A way together',
      kind: 'person',
      asset: 'amos',
      x: -9,
      z: -5,
    },
    {
      id: 'passage',
      name: 'The narrow passage',
      role: 'Blocked · A handcart stands across it',
      kind: 'object',
      x: 0,
      z: 0,
    },
    {
      id: 'water-point',
      name: 'The water point',
      role: 'Fill a jug · Notice the meeting place',
      kind: 'object',
      x: -11,
      z: -3,
    },
    {
      id: 'courtyard-table',
      name: 'Courtyard table',
      role: 'A place for neighbors',
      kind: 'object',
      x: 6,
      z: 3,
    },
    {
      id: 'lane-note',
      name: 'The outer lane',
      role: 'A slower way around',
      kind: 'place',
      x: 11,
      z: -7,
    },
    {
      id: 'amos-waypoint',
      name: 'Meeting place',
      verb: 'Walk-to',
      role: 'He will wait when you stop',
      kind: 'place',
      x: 4,
      z: 5,
    },
  ],
  'gathering-house': [
    {
      id: 'house-viewpoint',
      name: 'A place in the house',
      role: 'Witness Mark 2:1–12',
      kind: 'place',
      x: 0,
      z: 1,
    },
    {
      id: 'house-note',
      name: 'The threshold',
      verb: 'Pause-at',
      role: 'Notice the house',
      kind: 'place',
      x: -1.5,
      z: -5,
    },
    {
      id: 'beam-note',
      name: 'The roof beams',
      role: 'Look up · Branches and packed earth',
      kind: 'place',
      verb: 'Look-at',
      // Under the ends of them, bedded in the far wall's top.
      x: -1.5,
      z: 4,
    },
  ],
  bakehouse: [
    {
      id: 'hannah',
      name: 'Hannah',
      role: 'A table for neighbors',
      kind: 'person',
      asset: 'hannah',
      x: -3,
      z: 2,
    },
    {
      id: 'bread-shelf',
      name: 'Bread basket',
      role: 'Carry · A basket to share',
      kind: 'object',
      x: -4,
      z: 0,
    },
    {
      id: 'jug-shelf',
      name: 'An empty jug',
      role: 'Carry · Fill at the water point',
      kind: 'object',
      x: 4,
      z: 1,
    },
    {
      id: 'tool-shelf',
      name: 'The handcart handle',
      role: 'Borrow · Clear the passage',
      kind: 'object',
      x: 4,
      z: -2,
    },
    {
      id: 'bakehouse-table',
      name: 'Bakehouse table',
      role: 'A place indoors',
      kind: 'object',
      x: 0,
      z: 2,
    },
    {
      id: 'oven-note',
      name: 'The warm oven',
      role: 'Inspect · Daily work',
      kind: 'place',
      verb: 'Inspect',
      x: -3,
      z: 4,
    },
  ],
};
export const WALK_ROUTES: Record<'passage' | 'outer', readonly Point[]> = {
  passage: [
    { x: -5, z: -4 },
    { x: 0, z: -2 },
    { x: 0, z: 2 },
    { x: 4, z: 5 },
  ],
  outer: [
    { x: -5, z: -8 },
    { x: 8, z: -8 },
    { x: 11, z: 1 },
    { x: 10, z: 5 },
    { x: 4, z: 5 },
  ],
};
/** On the courtyard table's near bench, looking out to the lane, once Amos has been walked there. */
export const AMOS_SEAT = { x: 5.28, z: 4.3, rotation: Math.PI } as const;
export const allNeighborhoodPlaces: readonly Interactable[] = [
  ...homePlaces,
  ...gateways,
  ...Object.values(neighborhoodPlaces).flat(),
  ...Object.values(lifePlaces).flat(),
  ...Object.values(roadPlaces).flat(),
  ...roadDynamicPlaces,
  ...allGalileePlaces,
  boatkeeper,
  ...Object.values(lakePlaces).flat(),
];
/**
 * The neighbors' small errands leave their places changed: a pouch gone home, a clue that has
 * done its work, cord or a brace now holding the bench. Once an errand has moved on, its places
 * stop asking to be compared or borrowed from, and the destination list says what each is now.
 */
function lifeRole(p: Interactable, state: GameState): Interactable {
  const found = ['returned', 'complete'].includes(state.life.thread.stage);
  const bench = state.life.bench;
  const mended = ['fitted', 'complete'].includes(bench.stage);
  // The label over the shore stops promising a pouch once it has been taken up.
  const rest = 'The pouch’s resting place';
  if (p.id === 'sewing-rest') {
    if (state.campaign.carrying === 'sewing-pouch')
      return { ...p, name: rest, role: 'Where it rested · Set it back to free your hands' };
    if (found) return { ...p, name: rest, role: 'Where it rested · Back with Ruth' };
    // Once both clues match, it is known for hers and waits only to be carried home.
    if (state.life.thread.stage === 'identified')
      return { ...p, name: 'Ruth’s sewing pouch', role: 'Carry · Bring it back to Ruth' };
  }
  // Before Ruth has asked for help, neither the thread nor the pouch gives her story away.
  const unasked = state.life.thread.stage === 'not-started';
  if (unasked && p.id === 'thread-clue') return { ...p, role: 'Inspect · Caught on a low stone' };
  if (unasked && p.id === 'sewing-rest') return { ...p, role: 'Inspect · Left near the water' };
  if (found && p.id === 'thread-clue')
    return { ...p, role: 'A clue followed · Ruth’s pouch is found' };
  if (found && p.id === 'cloth-clue') return { ...p, role: 'Ruth’s stitch · Her pouch is found' };
  // A clue you have remembered no longer asks to be inspected, as a landmark on the road does not.
  const { clues } = state.life.thread;
  if (p.id === 'thread-clue' && clues.includes('water'))
    return { ...p, role: 'Noted in your journal · A deep blue thread' };
  if (p.id === 'cloth-clue' && clues.includes('cloth'))
    return { ...p, role: 'Noted in your journal · Two stitches together' };
  // It is a place to rest once it stands steady; until then the map says what is the matter.
  if (p.id === 'landing-bench' && bench.stage !== 'complete')
    return {
      ...p,
      role: mended ? 'Its support is mended · Sit and check it' : 'Inspect · One support is loose',
    };
  if (p.id === 'cord-basket' || p.id === 'brace-shelf') {
    // Once its material is in hand or fitted, the place is named for what holds it, as its
    // examine says: the basket or the shelf is empty.
    const cord = p.id === 'cord-basket';
    const used = mended && bench.method === (cord ? 'lashing' : 'brace');
    const taken = state.campaign.carrying === (cord ? 'lashing-cord' : 'wood-brace');
    const name = used || taken ? (cord ? 'The cord basket' : 'The brace shelf') : p.name;
    if (used)
      return {
        ...p,
        name,
        role: cord ? 'Its cord holds the landing bench' : 'Its brace supports the landing bench',
      };
    if (taken) return { ...p, name, role: 'Return what you borrowed here' };
    if (mended) return { ...p, role: 'Left unused · The bench is mended' };
  }
  return p;
}
/** Places there only to be looked at, and the title each has in the journal once it is noted. */
const LANE_NOTES: Record<string, readonly [NeighborNote, string]> = {
  'house-note': ['threshold', 'Across a threshold'],
  'beam-note': ['roof-beams', 'Above the room'],
  'oven-note': ['oven', 'The work before the bread'],
  'lane-note': ['lane', 'The longer way'],
};
export function localNeighborhoodPlaces(state: GameState): Interactable[] {
  if (state.episode.stage !== 'complete') return [];
  const home = homeAvailable(state) ? homePlaces.filter((p) => p.region === state.region) : [];
  const exits = [
    ...home,
    ...gateways
      .filter(
        (g) =>
          g.from === state.region &&
          (!roadGateways.includes(g) || state.campaign.roof.stage === 'complete') &&
          (!lakeGateways.includes(g) || state.road.chapter.stage === 'complete'),
      )
      // Once Through the roof is witnessed, the way up is simply the way to the lanes.
      .map((g) => {
        if (g.id === 'to-lanes' && state.campaign.roof.stage === 'complete')
          return { ...g, role: 'The lanes, house and bakehouse' };
        if (g.id === 'to-bakehouse' && state.campaign.table.stage === 'complete')
          return { ...g, role: 'A warm oven and a shared table' };
        if (g.id === 'to-house' && ['aftermath', 'complete'].includes(state.campaign.roof.stage))
          return { ...g, role: 'Through the roof · A place to remember' };
        // Once Luke 7:11–17 is witnessed, the road out is the way back to the places along it.
        if (g.id === 'to-road' && state.road.chapter.stage === 'complete')
          return { ...g, role: 'The road, the farm and Nain' };
        if (g.id === 'to-farm') {
          // Where Tamar rested is hers to ask and the traveler's to work out: the map had it
          // written beside the farm before anyone had looked.
          const found = !['not-started', 'exploring'].includes(state.road.trail.stage);
          // With the walk with Neri done, the farm is simply the farm.
          if (state.road.company.stage === 'complete')
            return {
              ...g,
              role: found ? 'The olives and the resting shelter' : 'The olives and Leah’s house',
            };
          if (found) return { ...g, role: 'Tamar’s resting place · Company for the road' };
        }
        return g;
      }),
  ];
  if (isRoadRegion(state.region))
    return [...exits, ...localRoadPlaces(state), ...localGalileePlaces(state)];
  if (isLakeRegion(state.region)) return [...exits, ...localLakePlaces(state)];
  if (state.region === 'capernaum')
    return [
      ...exits,
      ...lifePlaces.capernaum.map((p) => lifeRole(p, state)),
      ...localLakePlaces(state),
    ];
  if (!(state.region in neighborhoodPlaces)) return [];
  const walk = state.campaign.walk;
  return [
    ...neighborhoodPlaces[state.region as keyof typeof neighborhoodPlaces]
      .filter((p) => p.id !== 'amos-waypoint' || walk.stage === 'walking')
      .map((p) => {
        if (p.id === 'amos')
          return {
            ...p,
            ...walk.position,
            // As Neri's does, his says how the walk ended.
            ...(walk.stage === 'complete'
              ? { role: 'Walked the lanes with you · Resting in the courtyard' }
              : {}),
          };
        if (p.id === 'amos-waypoint') return { ...p, ...WALK_ROUTES[walk.route!][walk.step]! };
        if (p.id === 'passage' && walk.gateOpen) return { ...p, role: 'The passage is open' };
        const note = LANE_NOTES[p.id];
        if (note && state.campaign.notes.includes(note[0]))
          return { ...p, role: `Noted in your journal · ${note[1]}` };
        // Once witnessed, the room is a place to remember the account rather than to begin it.
        if (
          p.id === 'house-viewpoint' &&
          ['aftermath', 'complete'].includes(state.campaign.roof.stage)
        )
          return { ...p, role: 'Mark 2:1–12 witnessed · A place to remember' };
        // With the jug filled and the walk done, the water point is simply a place to draw water.
        if (p.id === 'water-point' && state.campaign.table.stage === 'complete')
          return {
            ...p,
            role:
              'A place to draw water' +
              (walk.stage === 'complete' ? '' : ' · Notice the meeting place'),
          };
        // The table you chose keeps what you set on it.
        const table = state.campaign.table;
        // Hannah's shelves say where their bread, jug and handle have gone.
        const carrying = state.campaign.carrying;
        if (p.id === 'bread-shelf' && table.delivered.includes('bread'))
          return { ...p, name: 'The bread shelf', role: 'Its bread is on your chosen table' };
        if (p.id === 'bread-shelf' && carrying === 'bread-basket')
          return { ...p, name: 'The bread shelf', role: 'Its basket is in your hands' };
        if (p.id === 'jug-shelf' && table.delivered.includes('water'))
          return { ...p, name: 'The jug shelf', role: 'Its jug is on your chosen table' };
        if (p.id === 'jug-shelf' && (carrying === 'empty-jug' || carrying === 'water-jug'))
          return {
            ...p,
            name: 'The jug shelf',
            role:
              carrying === 'water-jug'
                ? 'Its jug is in your hands, filled'
                : 'Its jug is in your hands · Fill at the water point',
          };
        if (p.id === 'tool-shelf' && carrying === 'cart-handle')
          return { ...p, name: 'The handle’s place', role: 'Its handle is in your hands' };
        if (p.id === 'tool-shelf' && walk.gateOpen)
          return { ...p, name: 'The handle’s place', role: 'Its handle is with the handcart now' };
        if (
          p.id === 'tool-shelf' &&
          (walk.route === 'outer' || ['arrived', 'complete'].includes(walk.stage))
        )
          return { ...p, role: 'Leaning against the wall' };
        if (p.id === 'hannah' && table.stage === 'complete')
          return { ...p, role: 'Bread and water shared · Keeper of the bakehouse' };
        if (table.stage === 'complete' && p.id === table.location + '-table')
          return { ...p, role: 'Bread and water set out for neighbors' };
        return { ...p };
      }),
    ...exits,
    ...(lifePlaces[state.region as ExplorationRegion] ?? []).map((p) => lifeRole(p, state)),
  ];
}
export function placeRegion(id: string, state?: GameState): RegionId | undefined {
  const home = homePlaces.find((p) => p.id === id);
  if (home) return home.region;
  const lake = lakePlaceRegion(id);
  if (lake) return lake;
  const galilee = galileePlaceRegion(id);
  if (galilee) return galilee;
  const road = roadPlaceRegion(id, state);
  if (road) return road;
  for (const [region, places] of Object.entries(lifePlaces))
    if (places.some((p) => p.id === id)) return region as RegionId;
  const gateway = gateways.find((g) => g.id === id);
  if (gateway) return gateway.from;
  for (const [region, places] of Object.entries(neighborhoodPlaces))
    if (places.some((p) => p.id === id)) return region as RegionId;
  return undefined;
}
/** Route guidance across the small authored region graph; no teleporting to objectives. */
export function nextGateway(from: RegionId, to: RegionId): string | undefined {
  if (from === to) return undefined;
  const queue: { region: RegionId; first?: string }[] = [{ region: from }];
  const visited = new Set<RegionId>();
  while (queue.length) {
    const current = queue.shift()!;
    if (visited.has(current.region)) continue;
    visited.add(current.region);
    for (const gate of gateways.filter((g) => g.from === current.region)) {
      const first = current.first ?? gate.id;
      if (gate.to === to) return first;
      queue.push({ region: gate.to, first });
    }
  }
  return undefined;
}
