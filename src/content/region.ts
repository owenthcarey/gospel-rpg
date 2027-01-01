import { villageObstacles } from './harbor/scenery';
import { harborPlaces, activeHarborPlaces } from './harbor/places';
import { HARBOR_FOOTPRINT } from '../game/harbor/arrangement';
import { localNeighborhoodPlaces, allNeighborhoodPlaces } from './campaign/places';
import type { Obstacle } from '../game/pathfinding';
import type { GameState, Point } from '../game/types';
import { hasReturned } from '../game/episode/progress';
import type { NoteId } from '../game/episode/types';
import { villagePresentation } from '../game/episode/presentation';
import { BENCH_FOOTPRINT } from './life/places';
import { crateFootprints } from './crate-footprints';
import { hullRide, VILLAGE_WATER } from './lake/hulls';

export interface Placement extends Point {
  asset: string;
  rotation?: number;
  scale?: number;
}
export interface Interactable extends Point {
  id: string;
  name: string;
  role: string;
  kind: 'person' | 'object' | 'place';
  asset?: string;
  /**
   * What is written over it, where the whole name would lie across its neighbors: the spring's
   * works stand two metres apart. Its menus and its button say the whole name.
   */
  label?: string;
  /** The classic first option, such as Look-at, where Visit says too little. */
  verb?: string;
}
/** A name that is already an action, such as Return to the lanes, takes no verb before it. */
export const namesAction = (name: string) => /^(Return|Continue|Enter|Board|Walk with) /.test(name);
/** A place's name inside a sentence, its leading article lowercased: "Continue to the roadside farm". */
export const inSentence = (name: string) =>
  name.replace(/^(The|A|An) /, (article) => article.toLowerCase());
/** The verb the menus and prompts share: Talk-to a person, Inspect an object, Visit a place. */
export const interactionVerb = (kind: Interactable['kind'], name = '', verb?: string) =>
  namesAction(name)
    ? ''
    : (verb ?? (kind === 'person' ? 'Talk-to' : kind === 'object' ? 'Inspect' : 'Visit'));
/**
 * Where the traveler is heading, for "Approaching …". A gateway named as its own action is
 * read as the place it leads: Continue to Nain is the way to Nain, and Enter Hannah's
 * bakehouse is the bakehouse.
 */
export const approachName = (name: string) => {
  const onward = /^(?:Return|Continue) to (.+)$/.exec(name);
  if (onward) return 'the way to ' + inSentence(onward[1]!);
  const into = /^(?:Enter|Board|Walk with) (.+)$/.exec(name);
  return inSentence(into ? into[1]! : name);
};
/**
 * The thing a gateway named as its own action is, for Examine: Continue to Nain is the way to
 * Nain, Enter Hannah's bakehouse is the bakehouse. "Examine Continue to the road" named an
 * action, where a classic menu names the thing looked at.
 */
export const thingName = (name: string) => {
  const onward = /^(?:Return|Continue) to (.+)$/.exec(name);
  if (onward) return 'Way to ' + inSentence(onward[1]!);
  const into = /^(?:Enter|Board|Walk with) (?:(?:the|an?) )?(.+)$/.exec(name);
  return into ? into[1]![0]!.toUpperCase() + into[1]!.slice(1) : name;
};
/** The classic menus name a thing bare, Water point rather than The water point. */
export const menuName = (name: string) =>
  name.replace(/^(?:The|An?) (\S)/, (_, first: string) => first.toUpperCase());
export const REGION_ID = 'capernaum';
export const shoreline = (z: number): number => 9.3 + Math.sin(z * 0.16) * 1.5;
/** Metres of sand inland of the shoreline: the beach's breadth. */
export const SAND_REACH = 3;
export const isLand = (p: Point): boolean =>
  p.x < shoreline(p.z) - 0.8 && p.z > -20 && p.z < 21 && p.x > -22;

// Each stands beside the roads it is reached by, clear of their worn earth.
export const buildings: Placement[] = [
  // Its door is on the lane to its north: the market stall stands against its back.
  { asset: 'house', x: -8, z: 5, rotation: Math.PI },
  { asset: 'house_large', x: -13, z: -5.05, rotation: -Math.PI / 2 },
  { asset: 'house', x: -7.3, z: -11, rotation: Math.PI },
  { asset: 'house_large', x: -5.9, z: 13, rotation: 0.08 },
  { asset: 'house', x: -15, z: 12, rotation: -0.15 },
  { asset: 'house', x: 3.2, z: 17, rotation: 0.1 },
  { asset: 'house', x: -16, z: -13, rotation: Math.PI },
];
export const trees: Placement[] = [
  { asset: 'olive', x: -7, z: -5, scale: 1.2 },
  { asset: 'olive', x: -13, z: 5, scale: 1.15 },
  { asset: 'olive', x: -17, z: 2, scale: 1.3 },
  { asset: 'olive', x: -19, z: 7 },
  { asset: 'olive', x: -19, z: 17, scale: 1.3 },
  { asset: 'olive', x: -10.9, z: 16.3, scale: 0.9 },
  // South-west of the working landing, its crown clear of the landing in the north-facing view.
  { asset: 'olive', x: -1.5, z: -17.5 },
  { asset: 'olive', x: -11, z: -17, scale: 1.1 },
  { asset: 'cypress', x: -11, z: 10 },
  { asset: 'cypress', x: -5, z: 17, scale: 1.25 },
  { asset: 'cypress', x: -11.5, z: -10.3 },
  { asset: 'palm', x: 6, z: 12 },
  { asset: 'palm', x: 7, z: -11, scale: 0.95 },
  // Beyond the north edge of the village, where the way up to the lanes leaves the shore, the
  // hillside is not left bare: olives and a cypress stand on ground no one needs to cross.
  { asset: 'olive', x: -10, z: 25, scale: 1.3 },
  { asset: 'olive', x: -16, z: 23.5, scale: 1.1 },
  { asset: 'cypress', x: 0.5, z: 24.5, scale: 1.15 },
  { asset: 'olive', x: 4, z: 28, scale: 1.2 },
  { asset: 'olive', x: -4, z: 29, scale: 1.4 },
  // And to the south, past the working landing, the shore runs on under a few more trees.
  { asset: 'olive', x: -7, z: -26, scale: 1.2 },
  { asset: 'olive', x: 4, z: -26, scale: 1.1 },
  { asset: 'cypress', x: -9.5, z: -23 },
  { asset: 'olive', x: -15, z: -26, scale: 1.3 },
];
export const interactables: Interactable[] = [
  { id: 'simon', name: 'Simon', role: 'Fisherman', kind: 'person', asset: 'simon', x: 5, z: 1 },
  {
    id: 'miriam',
    name: 'Miriam',
    role: 'Village baker',
    kind: 'person',
    asset: 'miriam',
    x: -6,
    z: 0,
  },
  // Jesus is never given invented speech: going to him finds a place among those listening.
  {
    id: 'jesus',
    name: 'Jesus',
    role: 'By the water',
    kind: 'person',
    verb: 'Listen-to',
    asset: 'jesus',
    x: 6,
    z: 7,
  },
  {
    id: 'ezra',
    name: 'Ezra',
    role: 'Village elder',
    kind: 'person',
    asset: 'villager',
    x: -11,
    z: 7,
  },
  {
    id: 'nets',
    name: 'Fishing net',
    role: 'Drying by the shore',
    kind: 'object',
    asset: 'nets',
    x: 4,
    z: -7,
  },
  {
    id: 'well',
    name: 'Village well',
    role: 'A place to gather',
    kind: 'place',
    verb: 'Pause-at',
    asset: 'well',
    x: -1,
    z: 5,
  },
  {
    id: 'shore',
    name: 'Sea of Galilee',
    role: 'Look out over the water',
    kind: 'place',
    verb: 'Look-at',
    x: 8,
    z: -3,
  },
  {
    id: 'olive',
    name: 'Olive grove',
    role: 'Rest in the shade',
    kind: 'place',
    verb: 'Rest-in',
    x: -17,
    z: 6,
  },
];
export const episodePlaces: Interactable[] = [
  {
    id: 'supply-basket',
    name: 'Empty basket',
    role: 'Carry to the landing',
    kind: 'object',
    x: -4.5,
    z: 0.5,
  },
  {
    id: 'landing',
    name: 'The landing',
    role: 'A place beside the boats',
    kind: 'object',
    x: 6,
    z: -1,
  },
  { id: 'mooring', name: 'Mooring rope', role: 'Make the path clear', kind: 'object', x: 7, z: 3 },
  {
    id: 'gathering',
    name: 'The gathering',
    verb: 'Join',
    role: 'Make room for a neighbor',
    kind: 'place',
    x: 3,
    z: 9,
  },
  {
    id: 'viewpoint',
    name: 'Shoreline viewpoint',
    role: 'Witness Luke 5:1–11',
    kind: 'place',
    x: 6,
    z: 5,
  },
  {
    id: 'boat-study',
    name: 'Beached boat',
    role: 'An observation along the way',
    kind: 'place',
    verb: 'Look-at',
    x: 6,
    z: -5,
  },
  {
    id: 'net-study',
    name: 'Net racks',
    role: 'Look closely at the nets',
    kind: 'place',
    verb: 'Look-at',
    x: 3,
    z: -9,
  },
  {
    id: 'james',
    name: 'James',
    role: 'One of Simon’s partners',
    kind: 'person',
    verb: 'Watch',
    asset: 'james',
    x: 5,
    z: 11,
  },
  {
    id: 'john',
    name: 'John',
    role: 'One of Simon’s partners',
    kind: 'person',
    verb: 'Watch',
    asset: 'john',
    x: 6,
    z: -9,
  },
];
/** The shore's observations, and the title each has in the journal once it is noted. */
const SHORE_NOTES: Record<string, readonly [NoteId, string]> = {
  landing: ['landing', 'Where land meets water'],
  'boat-study': ['boat', 'A boat at rest'],
  'net-study': ['net', 'Cord and patient hands'],
};
export const allInteractables = [
  ...interactables,
  ...episodePlaces,
  ...allNeighborhoodPlaces,
  ...harborPlaces,
];
export function activeInteractables(state: GameState): Interactable[] {
  if (state.region !== 'capernaum') return localNeighborhoodPlaces(state);
  const returned = hasReturned(state.episode);
  const base = [...interactables, ...activeHarborPlaces(state.harbor)]
    .filter((p) => !returned || !['simon', 'jesus'].includes(p.id))
    // Once the mended net is taken down, its place on the rack says where it has gone.
    .map((p) =>
      p.id === 'nets' && villagePresentation(state).tookNet
        ? {
            ...p,
            role: state.inventory.includes('net')
              ? 'Where the mended net hung · Now in your satchel'
              : 'Where the mended net hung · Simon has it now',
          }
        : p,
    );
  if (state.episode.stage === 'not-started') return base;
  return [
    ...base,
    ...localNeighborhoodPlaces(state),
    ...episodePlaces
      .filter((p) => {
        if (returned && ['supply-basket', 'mooring', 'gathering', 'james', 'john'].includes(p.id))
          return false;
        if (p.id === 'supply-basket' && state.episode.preparations.includes('basket')) return false;
        return true;
      })
      // Once witnessed, the shore's viewpoint keeps the traveler's reflection, not the account.
      .map((p) => {
        if (p.id === 'viewpoint' && returned)
          return { ...p, role: 'Luke 5:1–11 witnessed · A place to remember' };
        // What has been put in order on the shore stops asking for it.
        if (p.id === 'mooring' && state.episode.preparations.includes('mooring'))
          return { ...p, role: 'Coiled beside its post · The path is clear' };
        if (p.id === 'gathering' && state.episode.preparations.includes('gathering'))
          return { ...p, verb: 'Look-at', role: 'Room made · A place to listen' };
        // An observation already noted says so, as a marker on the road does.
        const note = SHORE_NOTES[p.id];
        if (note && state.episode.notes.includes(note[0]))
          return { ...p, role: `Noted in your journal · ${note[1]}` };
        return p;
      }),
  ];
}

/** Where fish rise off the Capernaum landing; cosmetic, marked on the minimap. */
export const FISHING_SPOT: Point = { x: 16, z: -3 };

/**
 * Two homes' ovens are lit for an ordinary morning. Their smoke rises from the roofs, as over
 * Hannah's bakehouse in the lanes, where no oven stands in sight to burn on bare ground.
 */
export const CAPERNAUM_SMOKE = [
  { x: -9.45, z: 5.8, y: 3.3, scale: 0.9 },
  { x: -15.6, z: -12.6, y: 3.3, scale: 0.9 },
] as const;
/** The jetty's planks off the Capernaum landing, as the world lays them. */
export const JETTY = { minX: 7.53, maxX: 13.12, z: 2.8, depth: 1.75, top: 0.1 } as const;
/** A hull's half breadth and half length, from the boat model's bounds. */
export const HULL = { breadth: 0.78, length: 2.03 } as const;
/** Whether a point lies within a boat's outline, widened by a margin all round. */
export const underHull = (hull: Placement, p: Point, margin = 0): boolean => {
  const turn = hull.rotation ?? 0;
  const dx = p.x - hull.x,
    dz = p.z - hull.z;
  // Into the hull's own frame: its length runs along local z.
  const across = dx * Math.cos(turn) - dz * Math.sin(turn);
  const along = dx * Math.sin(turn) + dz * Math.cos(turn);
  return Math.abs(across) <= HULL.breadth + margin && Math.abs(along) <= HULL.length + margin;
};
/**
 * How a hull lies: riding on the swell off the shore, or drawn up and settled in the sand with a
 * little heel. The model's flat floor is 0.1 m over its base, so one set on the ground hung in air.
 * Its planks are 5 cm thick and the worn way that runs up to it lies 2.5 cm over the sand: heeled
 * any further, either the sand lay inside along its low side or its high side stood clear.
 */
export const hullRest = (p: Point, ground: number): { afloat: boolean; y: number; heel: number } =>
  p.x > shoreline(p.z)
    ? { afloat: true, y: hullRide(VILLAGE_WATER), heel: 0 }
    : { afloat: false, y: ground - 0.102, heel: 0.035 };
export const props: Placement[] = [
  { asset: 'market', x: -7, z: 2 },
  // Moored along the jetty's south side, bow to the open water, not across its planks.
  { asset: 'boat', x: 11.9, z: 0.95, rotation: Math.PI / 2 + 0.05 },
  { asset: 'boat', x: 11.7, z: 6, rotation: -0.35 },
  { asset: 'boat', x: 6.8, z: -5, rotation: -1.2 },
  { asset: 'amphora', x: -5.6, z: 2.5 },
  { asset: 'amphora', x: -10.2, z: 2.9, scale: 0.8 },
  { asset: 'amphora', x: -10.4, z: 3.7 },
  { asset: 'crate', x: 6.5, z: 0.2 },
  { asset: 'crate', x: 7.2, z: 0.5, scale: 0.8 },
  { asset: 'crate', x: -8.9, z: 1 },
  { asset: 'nets', x: 5.8, z: -8.7, rotation: 0.5 },
];

/**
 * The two cells amidships under the boat drawn up on the beach, which lies bow to the
 * village across the sand. Its place to study is on one of them and is reached from beside.
 */
export const BEACHED_BOAT: Obstacle = { x: 6.5, z: -5, width: 1.3, depth: 0.1 };
/**
 * The second drying rack, which stands aslant: the cell under its landward post and the two
 * under its net. John works at it from where he stands.
 */
export const NET_RACK: Obstacle[] = [
  { x: 5, z: -8, width: 0.1, depth: 0.1 },
  { x: 6.4, z: -9, width: 1, depth: 0.1 },
];
export const obstacles: Obstacle[] = [
  HARBOR_FOOTPRINT,
  ...villageObstacles.capernaum!,
  BENCH_FOOTPRINT,
  ...buildings.map((p) => ({
    x: p.x,
    z: p.z,
    width: p.asset === 'house_large' ? 4.9 : 3.9,
    depth: p.asset === 'house_large' ? 4.9 : 3.5,
  })),
  ...trees.map((p) => ({ x: p.x, z: p.z, width: 0.9, depth: 0.9 })),
  { x: -7, z: 2, width: 3.5, depth: 2.4 },
  { x: -1, z: 5, width: 1.9, depth: 1.9 },
  { x: 4, z: -7, width: 2.5, depth: 0.7 },
  // The boat drawn up on the beach: its hull is walked round, not through.
  BEACHED_BOAT,
  ...NET_RACK,
  ...crateFootprints(props),
];
