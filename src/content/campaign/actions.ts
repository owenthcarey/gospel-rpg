import type { GameState } from '../../game/types';
import type { NeighborNote } from '../../game/campaign/types';
import { distance } from '../../game/pathfinding';
import { localNeighborhoodPlaces } from './places';
import { lifeActions } from '../life/actions';
import { heldReturn } from '../../game/life/objectives';
export type ActionMotion = 'PickUp' | 'PutDown' | 'Repair' | 'SitDown' | 'Use';
export interface WorldAction {
  id: string;
  target: string;
  verb: 'Carry' | 'Place' | 'Use' | 'Open' | 'Accompany' | 'Listen' | 'Choose' | 'Inspect';
  label: string;
  notice: string;
  available: (s: GameState) => boolean;
  requirement: string;
  visible?: (s: GameState) => boolean;
  /**
   * Already behind the traveler: its requirement no longer says what to do next. Setting a thing
   * back asks nothing of hands that do not hold it, so it is always so.
   */
  done?: (s: GameState) => boolean;
  motion?: ActionMotion;
}
const freeHands = (s: GameState) => s.campaign.carrying === null;
const preparingTable = (s: GameState) =>
  s.campaign.table.stage === 'preparing' && s.campaign.table.location !== null;
const tableAt = (s: GameState, location: string) =>
  preparingTable(s) && s.campaign.table.location === location;
const tableDone = (s: GameState) => s.campaign.table.stage === 'complete';
const after = (s: GameState) => s.campaign.roof.stage === 'aftermath';
export const worldActions: readonly WorldAction[] = [
  ...lifeActions,
  {
    id: 'roof-enter',
    target: 'house-viewpoint',
    verb: 'Listen',
    // Named for where it is witnessed, as the lake's is, rather than by its chapter's title
    // set capitalised in the middle of the line.
    label: 'Witness the account in the house',
    notice: 'Through the roof · Mark 2:1–12',
    available: (s) => ['exploring', 'witnessing'].includes(s.campaign.roof.stage),
    requirement: 'Available during Chapter II. Neighborhood help is optional.',
    done: (s) => ['aftermath', 'complete'].includes(s.campaign.roof.stage),
  },
  {
    id: 'after-ruth',
    target: 'ruth',
    verb: 'Listen',
    label: 'Sit a moment with Ruth',
    notice: 'Ruth’s company remembered.',
    available: (s) => after(s) && !s.campaign.roof.aftermath.includes('ruth'),
    requirement:
      'Ruth will have more to say once you have witnessed the account in the gathering house.',
    done: (s) => s.campaign.roof.stage === 'complete' || s.campaign.roof.aftermath.includes('ruth'),
  },
  {
    id: 'after-hannah',
    target: 'hannah',
    verb: 'Listen',
    label: 'Share the afternoon with Hannah',
    notice: 'Hannah’s words remembered.',
    available: (s) => after(s) && !s.campaign.roof.aftermath.includes('hannah'),
    requirement:
      'Hannah will have more to say once you have witnessed the account in the gathering house.',
    done: (s) =>
      s.campaign.roof.stage === 'complete' || s.campaign.roof.aftermath.includes('hannah'),
  },
  {
    id: 'after-house',
    target: 'house-viewpoint',
    verb: 'Inspect',
    label: 'Remember the open room',
    notice: 'You stand a while in the open room. Your journal has been updated.',
    available: (s) => after(s) && !s.campaign.roof.aftermath.includes('house'),
    requirement: 'Return to this room once you have witnessed the account.',
    done: (s) =>
      s.campaign.roof.stage === 'complete' || s.campaign.roof.aftermath.includes('house'),
  },
  {
    id: 'walk-accept',
    target: 'amos',
    verb: 'Listen',
    label: 'Offer Amos your company',
    notice: 'A way together · Choose the passage or outer lane.',
    available: (s) => s.campaign.walk.stage === 'not-started',
    requirement: 'Amos is waiting by the water point.',
    done: (s) => s.campaign.walk.stage !== 'not-started',
  },
  {
    id: 'walk-passage',
    target: 'amos',
    verb: 'Choose',
    label: 'Take the narrow passage',
    notice: 'Borrow the handcart handle from the bakehouse to open the passage.',
    available: (s) => s.campaign.walk.stage === 'invited' && !s.campaign.walk.route,
    requirement: 'First offer Amos your company.',
    done: (s) =>
      !!s.campaign.walk.route || !['not-started', 'invited'].includes(s.campaign.walk.stage),
  },
  {
    id: 'walk-outer',
    target: 'amos',
    verb: 'Choose',
    label: 'Take the longer outer lane',
    notice: 'The outer lane · Return to Amos when you are ready to walk.',
    available: (s) => s.campaign.walk.stage === 'invited' && !s.campaign.walk.route,
    requirement: 'First offer Amos your company.',
    done: (s) =>
      !!s.campaign.walk.route || !['not-started', 'invited'].includes(s.campaign.walk.stage),
  },
  {
    id: 'borrow-handle',
    target: 'tool-shelf',
    verb: 'Carry',
    label: 'Borrow the handcart handle',
    notice: 'Handle in hand · Use it on the cart in the passage.',
    available: (s) =>
      s.campaign.walk.route === 'passage' && !s.campaign.walk.gateOpen && freeHands(s),
    requirement: 'Choose the passage with Amos first.',
    // Moved aside, or the walk takes the outer lane instead: the handle is not wanted.
    done: (s) => s.campaign.walk.gateOpen || s.campaign.walk.route === 'outer',
  },
  {
    id: 'open-passage',
    target: 'passage',
    verb: 'Open',
    label: 'Move the cart and open the passage',
    notice: 'Passage open · You draw the cart aside and lay its handle in the bed.',
    available: (s) => s.campaign.carrying === 'cart-handle' && !s.campaign.walk.gateOpen,
    requirement: 'Bring the handcart handle from Hannah’s bakehouse.',
    // Moved aside, or the walk takes the outer lane instead: the handle is not wanted.
    done: (s) => s.campaign.walk.gateOpen || s.campaign.walk.route === 'outer',
  },
  {
    id: 'walk-start',
    target: 'amos',
    verb: 'Accompany',
    label: 'Begin the walk together',
    notice: 'Walk with Amos · Follow the next meeting point. He waits when you stop.',
    available: (s) =>
      s.campaign.walk.stage === 'invited' &&
      (s.campaign.walk.route === 'outer' || s.campaign.walk.gateOpen),
    requirement: 'Move the handcart out of the passage first.',
    done: (s) => ['walking', 'arrived', 'complete'].includes(s.campaign.walk.stage),
  },
  {
    id: 'walk-finish',
    target: 'amos',
    verb: 'Listen',
    label: 'Remember your walk with Amos',
    notice: 'A way together complete · Amos is at home in the courtyard.',
    available: (s) => s.campaign.walk.stage === 'arrived',
    requirement: 'Reach the courtyard together.',
    done: (s) => s.campaign.walk.stage === 'complete',
  },
  {
    id: 'table-accept',
    target: 'hannah',
    verb: 'Listen',
    label: 'Prepare a table for neighbors',
    notice: 'Choose the courtyard or the bakehouse table.',
    available: (s) => s.campaign.table.stage === 'not-started',
    requirement: 'Hannah has bread to share.',
    done: (s) => s.campaign.table.stage !== 'not-started',
  },
  {
    id: 'table-courtyard',
    target: 'hannah',
    verb: 'Choose',
    label: 'Prepare the courtyard table',
    notice: 'A table in the courtyard · Bring bread and water in either order.',
    available: (s) => s.campaign.table.stage === 'preparing' && !s.campaign.table.location,
    requirement: 'Accept Hannah’s invitation first.',
    done: (s) => !!s.campaign.table.location || tableDone(s),
  },
  {
    id: 'table-bakehouse',
    target: 'hannah',
    verb: 'Choose',
    label: 'Prepare the bakehouse table',
    notice: 'A table in the bakehouse · Bring bread and water in either order.',
    available: (s) => s.campaign.table.stage === 'preparing' && !s.campaign.table.location,
    requirement: 'Accept Hannah’s invitation first.',
    done: (s) => !!s.campaign.table.location || tableDone(s),
  },
  {
    id: 'take-bread',
    target: 'bread-shelf',
    verb: 'Carry',
    label: 'Carry the bread basket',
    notice: 'Bread in hand · Take it to your chosen table.',
    available: (s) =>
      preparingTable(s) && !s.campaign.table.delivered.includes('bread') && freeHands(s),
    requirement: 'Choose a table with Hannah first.',
    done: tableDone,
  },
  {
    id: 'take-jug',
    target: 'jug-shelf',
    verb: 'Carry',
    label: 'Carry the empty jug',
    notice: 'Jug in hand · Fill it at the water point in the lanes.',
    available: (s) =>
      preparingTable(s) && !s.campaign.table.delivered.includes('water') && freeHands(s),
    requirement: 'Choose a table with Hannah first.',
    done: tableDone,
  },
  {
    id: 'fill-jug',
    target: 'water-point',
    verb: 'Use',
    label: 'Fill the jug with water',
    notice: 'Jug filled · Take it to your chosen table.',
    available: (s) => s.campaign.carrying === 'empty-jug',
    requirement: 'Bring the empty jug from the bakehouse shelf.',
    done: tableDone,
  },
  ...(['courtyard', 'bakehouse'] as const).flatMap((location) =>
    (['bread', 'water'] as const).map((item) => ({
      id: 'place-' + item + '-' + location,
      target: location + '-table',
      verb: 'Place' as const,
      label:
        item === 'bread' ? 'Set the bread basket on the table' : 'Set the filled jug on the table',
      notice:
        item === 'bread'
          ? 'Bread placed · A place to share.'
          : 'Water placed · A welcome within reach.',
      available: (s: GameState) =>
        tableAt(s, location) &&
        s.campaign.carrying === (item === 'bread' ? 'bread-basket' : 'water-jug') &&
        !s.campaign.table.delivered.includes(item),
      requirement:
        item === 'bread'
          ? 'Bring the bread from its shelf in the bakehouse.'
          : 'Fill the jug at the water point and bring it here.',
      done: (s: GameState) => tableDone(s) || s.campaign.table.delivered.includes(item),
    })),
  ),
  {
    id: 'table-finish',
    target: 'hannah',
    verb: 'Listen',
    label: 'Tell Hannah the table is ready',
    notice: 'A table for neighbors complete · Bread and water wait for whoever comes by.',
    available: (s) =>
      s.campaign.table.stage === 'preparing' && s.campaign.table.delivered.length === 2,
    requirement: 'Place bread and water on your chosen table.',
    done: tableDone,
  },
  {
    id: 'return-bread',
    target: 'bread-shelf',
    verb: 'Place',
    label: 'Return the basket to its shelf',
    notice: 'You set the basket of bread back on its shelf.',
    available: (s) => s.campaign.carrying === 'bread-basket',
    requirement: 'While carrying the bread basket.',
    done: () => true,
  },
  {
    id: 'return-jug',
    target: 'jug-shelf',
    verb: 'Place',
    label: 'Return the jug to its shelf',
    notice: 'The jug is back on its shelf, ready to be filled.',
    available: (s) => ['empty-jug', 'water-jug'].includes(s.campaign.carrying ?? ''),
    requirement: 'While carrying a jug.',
    done: () => true,
  },
  {
    id: 'return-handle',
    target: 'tool-shelf',
    verb: 'Place',
    label: 'Return the borrowed handle',
    notice: 'You lean the handle back against the wall.',
    available: (s) => s.campaign.carrying === 'cart-handle',
    requirement: 'While carrying the handcart handle.',
    done: () => true,
  },
];
export const noteTargets: Record<string, NeighborNote> = {
  'house-note': 'threshold',
  'beam-note': 'roof-beams',
  'oven-note': 'oven',
  'water-point': 'water',
  'lane-note': 'lane',
  'courtyard-table': 'table',
  'bakehouse-table': 'table',
};
export function worldAction(id: string): WorldAction | undefined {
  return worldActions.find((a) => a.id === id);
}
/**
 * Whether doing this leaves the conversation open afterwards: something handed to a person
 * who has more to say, as a dialogue goes on after an item changes hands.
 */
export function conversationContinues(id: string, s: GameState): boolean {
  const action = worldAction(id);
  const person = localNeighborhoodPlaces(s).find((p) => p.id === action?.target);
  return (
    person?.kind === 'person' &&
    worldActions.some((a) => a.target === person.id && a.id !== id && a.available(s))
  );
}
export function actionAllowed(s: GameState, id: string): boolean {
  const action = worldAction(id);
  const place = action && localNeighborhoodPlaces(s).find((p) => p.id === action.target);
  return Boolean(
    s.episode.stage === 'complete' &&
    action &&
    place &&
    distance(s.position, place) < 2.8 &&
    action.available(s),
  );
}

export function actionMotion(action: WorldAction): ActionMotion | undefined {
  return (
    action.motion ??
    ({ Carry: 'PickUp', Place: 'PutDown', Use: 'Use', Open: 'Repair' } as const)[
      action.verb as 'Carry' | 'Place' | 'Use' | 'Open'
    ]
  );
}
/** What an action still needs, said for where the walk with Amos stands. */
/** What an action waits for. Full hands are named only when they alone stand in its way. */
export function actionRequirement(action: WorldAction, s: GameState): string {
  const held = heldReturn(s);
  if (held && action.available({ ...s, campaign: { ...s.campaign, carrying: null } }))
    return held.text;
  // The handle is no use until the passage is the way chosen with Amos.
  if (action.id === 'open-passage' && s.campaign.walk.route !== 'passage')
    return 'Choose this way with Amos first, then bring the handcart handle from Hannah’s bakehouse.';
  // Nor is a table one “you chose” until it has been chosen with Hannah.
  const placing = /^place-(bread|water)-/.exec(action.id);
  if (placing && !s.campaign.table.location)
    return `Choose a table with Hannah in her bakehouse first, then bring ${placing[1]} to it.`;
  if (placing && !s.campaign.table.delivered.length)
    return 'Bring bread and water here, in either order.';
  // With the loose pieces stacked, only the material is still to come.
  if (/^life-fit-/.test(action.id) && s.life.bench.stage === 'working' && s.life.bench.cleared)
    return s.life.bench.method === 'lashing'
      ? 'Bring the spare cord from its basket beside the landing.'
      : 'Bring Hannah’s spare wooden brace from the bakehouse.';
  const taking = { 'take-bread': 'bread', 'take-jug': 'water' }[action.id];
  if (taking && s.campaign.table.delivered.some((item) => item === taking))
    return `The ${taking} is already on the table you chose.`;
  if (action.id === 'fill-jug') {
    if (s.campaign.table.delivered.includes('water'))
      return 'The water is already on the table you chose.';
    if (s.campaign.carrying === 'water-jug')
      return 'Your jug is full. Take it to your chosen table.';
    if (!s.campaign.table.location)
      return 'Choose a table with Hannah first, then bring the empty jug from her bakehouse.';
  }
  // The pouch's clues belong to a search that begins with Ruth.
  if (action.id === 'life-identify' && s.life.thread.stage === 'not-started')
    return 'First speak with Ruth about her missing sewing pouch.';
  // Only the clue still to be found is asked for.
  if (action.id === 'life-identify' && s.life.thread.clues.length === 1)
    return s.life.thread.clues.includes('water')
      ? 'Remember the stitching on the bakehouse cloth first.'
      : 'Remember the thread at the water point first.';
  // Nor is the pouch known to lie on the shore while its clues are still to be found.
  if (action.id === 'life-return-pouch' && s.life.thread.stage === 'searching')
    return 'Look by the water point and in Hannah’s bakehouse, in either order.';
  return action.requirement;
}
export function actionBlocker(action: WorldAction, s: GameState): string | undefined {
  return action.available(s) ? undefined : actionRequirement(action, s);
}
