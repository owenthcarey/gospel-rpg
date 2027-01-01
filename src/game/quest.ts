import { transitionHarbor } from './harbor/progress';
import { transitionConnection } from './connection/progress';
import type { ConnectionEvent } from './connection/types';
import { transitionLake, transitionBoat } from './lake/progress';
import { lakeGateways } from '../content/lake/places';
import { transitionGalilee } from './galilee/progress';
import { campaignGoal, localTarget } from './campaign/objectives';
import { transitionCampaign } from './campaign/progress';
import { transitionEpisode } from './episode/progress';
import { mainObjective, mainTarget } from './episode/objectives';
import type { DiscoveryId, GameEvent, GameState } from './types';
import { transitionRoad } from './road/progress';
import { trailSought } from './road/objectives';
import { listed } from './sentence';

export const discoveryOrder: readonly DiscoveryId[] = ['well', 'olive', 'shore'];
const VILLAGE_MEMORIES: Record<DiscoveryId, string> = {
  well: 'the well',
  olive: 'the grove',
  shore: 'the shore',
};

/** The sole authority for story progression. Invalid/repeated actions are harmless. */
export function transition(state: GameState, event: GameEvent): GameState {
  if (['route-', 'replay-', 'home-'].some((prefix) => event.type.startsWith(prefix)))
    return transitionConnection(state, event as ConnectionEvent);
  if (state.connection.replay) return state;
  if (event.type === 'harbor-action') return transitionHarbor(state, event);
  if (event.type.startsWith('lake-') || event.type.startsWith('storm-'))
    return transitionLake(state, event as import('./lake/types').LakeEvent);
  if (event.type === 'journey' && lakeGateways.some((g) => g.id === event.gateway))
    return transitionBoat(state, event.gateway);
  if (event.type.startsWith('galilee-'))
    return transitionGalilee(state, event as import('./galilee/types').GalileeEvent);
  if (event.type.startsWith('road-') || event.type.startsWith('nain-'))
    return transitionRoad(state, event as import('./road/types').RoadEvent);
  if (
    [
      'journey',
      'campaign-action',
      'roof-next',
      'roof-summary',
      'roof-leave',
      'roof-reflect',
      'neighbor-note',
      'walk-step',
    ].includes(event.type)
  )
    return transitionCampaign(state, event as import('./campaign/types').CampaignEvent);
  const next = structuredClone(state);
  switch (event.type) {
    case 'remember-village':
      if (state.villageStory !== 'exploring' && state.villageStory !== 'complete') return state;
      if (!hasMemories(state) || state.villageMemory === event.id) return state;
      next.villageMemory = event.id;
      break;
    case 'accept-quest':
      if (state.quest !== 'not-started') return state;
      next.quest = 'gathering';
      next.journal.push('simon');
      break;
    case 'collect':
      if (state.quest !== 'gathering' || state.inventory.includes(event.item)) return state;
      next.inventory.push(event.item);
      next.journal.push(event.item);
      break;
    case 'deliver':
      if (state.quest !== 'gathering' || !hasSupplies(state)) return state;
      next.quest = 'delivered';
      next.inventory = [];
      next.journal.push('delivered');
      break;
    case 'listen':
      if (state.quest !== 'delivered') return state;
      next.quest = 'complete';
      next.journal.push('complete');
      break;
    case 'discover':
      if (state.discoveries.includes(event.id)) return state;
      next.discoveries.push(event.id);
      next.journal.push(event.id);
      break;
    case 'accept-village-story':
      if (state.villageStory !== 'not-started') return state;
      next.villageStory = 'exploring';
      next.journal.push('ezra-invitation');
      break;
    case 'finish-village-story':
      if (state.villageStory !== 'exploring' || !hasMemories(state)) return state;
      next.villageStory = 'complete';
      next.journal.push('ezra-memory');
      break;
    default:
      return transitionEpisode(state, event as import('./episode/types').EpisodeEvent);
  }
  return next;
}

export function hasSupplies(state: GameState): boolean {
  return state.inventory.includes('net') && state.inventory.includes('bread');
}

export function objective(state: GameState): string {
  return (
    campaignGoal(state)?.text ??
    (state.tracking === 'village' ? villageObjective(state) : mainObjective(state))
  );
}
export function objectiveTarget(state: GameState): string {
  return (
    campaignGoal(state)?.target ??
    localTarget(state, state.tracking === 'village' ? villageTarget(state) : mainTarget(state))
  );
}

/**
 * The place the frame and the maps mark as the story's next stop. A place looked for by its clues
 * is not marked where it is looked for; from farther off, the way back to that road still is.
 */
export function markedTarget(state: GameState): string | undefined {
  const near =
    state.region === 'galilean-road' ||
    (state.road.trail.stage === 'interpreted' && state.region === 'roadside-farm');
  return state.tracking === 'trail' && near && trailSought(state)
    ? undefined
    : objectiveTarget(state);
}

export function hasMemories(state: GameState): boolean {
  return discoveryOrder.every((id) => state.discoveries.includes(id));
}

export function villageObjective(state: GameState): string {
  if (state.villageStory === 'complete')
    return 'A morning remembered. Ezra keeps a seat for you in the olive shade.';
  if (state.villageStory === 'not-started') return 'Speak with Ezra near the olive trees.';
  if (hasMemories(state)) return 'Share your morning with Ezra.';
  const left = discoveryOrder.filter((id) => !state.discoveries.includes(id));
  return `Remember ${listed(left.map((id) => VILLAGE_MEMORIES[id]))}\u00a0·\u00a0${state.discoveries.length}\u00a0/\u00a03`;
}

export function villageTarget(state: GameState): string {
  if (state.villageStory !== 'exploring' || hasMemories(state)) return 'ezra';
  return discoveryOrder.find((id) => !state.discoveries.includes(id))!;
}
