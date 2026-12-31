import type { Interactable } from '../region';
import type { GameState } from '../../game/types';
import { CHANNEL_IDS, REST_SITES } from '../../game/galilee/types';
import { channelName, channelPosition, sectionName, traceWater } from '../../game/galilee/channel';
import { REST_LAYOUTS, suppliesOnRack } from '../../game/galilee/arrangement';
import { listed, sentenceStart } from '../../game/sentence';

/** The rack's supplies as its label names them. */
const SUPPLY = { mat: 'a mat', water: 'water', screen: 'a folding screen' };
export const galileePlaces = {
  'galilean-road': [
    {
      id: 'spring-source',
      name: 'The spring channel',
      label: 'Spring',
      role: 'A spring for travelers · Inspect and test',
      kind: 'object',
      x: 2,
      z: -7,
    },
    {
      id: 'spring-basins',
      name: 'The receiving basins',
      label: 'Basins',
      role: 'Notice where the water can go',
      kind: 'object',
      x: 9,
      z: -7,
    },
    {
      id: 'spring-tools',
      name: 'The scoop rack',
      role: 'Borrow or return the wooden scoop',
      kind: 'object',
      x: 4,
      z: -11,
    },
    ...CHANNEL_IDS.map((id) => ({
      id: 'channel-' + id,
      name: channelName(id),
      label: sectionName(id),
      role: 'Turn a section · Follow its open ends',
      kind: 'object' as const,
      ...channelPosition(id),
    })),
  ],
  'roadside-farm': [
    {
      id: 'leah',
      name: 'Leah',
      role: 'Room under the olives · Keeper of the farm',
      kind: 'person',
      asset: 'leah',
      x: -5,
      z: -2,
    },
    {
      id: 'rest-supplies',
      name: 'The resting supplies',
      role: 'A mat, water and a folding screen',
      kind: 'object',
      x: -3,
      z: 0,
    },
    ...REST_SITES.map((site) => ({
      id: 'rest-' + site,
      name: REST_LAYOUTS[site].title,
      role: 'Inspect · Arrange a place to rest',
      kind: 'place' as const,
      verb: 'Inspect',
      x: REST_LAYOUTS[site].x,
      z: REST_LAYOUTS[site].z,
    })),
  ],
} satisfies Record<string, Interactable[]>;
export const allGalileePlaces: Interactable[] = Object.values(galileePlaces).flat();
export function galileePlaceRegion(id: string): 'galilean-road' | 'roadside-farm' | undefined {
  return (Object.keys(galileePlaces) as (keyof typeof galileePlaces)[]).find((region) =>
    galileePlaces[region].some((p) => p.id === id),
  );
}
export function localGalileePlaces(s: GameState): Interactable[] {
  return s.campaign.roof.stage === 'complete'
    ? (galileePlaces[s.region as keyof typeof galileePlaces] ?? []).map((p) => {
        const role = settledRole(p.id, s);
        // Once everything is carried out, the label no longer promises supplies on the rack.
        const emptied = p.id === 'rest-supplies' && !suppliesOnRack(s).length;
        return role ? { ...p, role, ...(emptied ? { name: 'The supply rack' } : {}) } : p;
      })
    : [];
}
/**
 * What a finished piece of work reads as on the map and in the menus: the place travelers now
 * rest, the channel the water runs through, rather than the work still asked of them.
 */
function settledRole(id: string, s: GameState): string | undefined {
  const { spring, shelter } = s.galilee;
  if (shelter.stage === 'complete' && shelter.site) {
    if (id === 'rest-' + shelter.site) return 'Travelers rest here now';
    if (id.startsWith('rest-') && id !== 'rest-supplies') return 'A place you considered';
    if (id === 'rest-supplies')
      return 'Set out in ' + REST_LAYOUTS[shelter.site].title.replace(/^The /, 'the ');
  }
  if (id === 'rest-supplies') {
    const waiting = listed(suppliesOnRack(s).map((supply) => SUPPLY[supply]));
    return waiting ? sentenceStart(waiting) : 'Empty · Its supplies are out';
  }
  if (spring.stage === 'complete') {
    // The water takes one way out and leaves the other branch dry, as its examine says.
    if (id.startsWith('channel-'))
      return traceWater(spring.turns).path.some((section) => id === 'channel-' + section)
        ? 'The water runs through it now'
        : 'Dry · The water runs the other way';
    if (id === 'spring-source') return 'A spring for travelers · Flowing';
    if (id === 'spring-basins') return 'Filled from the spring';
    if (id === 'spring-tools') return 'The wooden scoop, put back on its rack';
  }
  return undefined;
}
