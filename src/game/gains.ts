import type { GameState } from './types';

/**
 * Everything in the traveler's satchel and hands, each thing under one name. The jug is the same
 * jug once it is full.
 */
export function held(state: GameState): string[] {
  const { carrying } = state.campaign;
  return [
    ...state.inventory,
    ...(carrying ? [carrying === 'water-jug' ? 'empty-jug' : carrying] : []),
    ...(state.episode.carrying ? ['episode-basket'] : []),
  ];
}
/** What an accepted event has brought the traveler: new memories, and things newly held. */
export function gained(
  previous: GameState,
  state: GameState,
): { memories: number; items: number; emptied: boolean } {
  const before = held(previous);
  const now = held(state);
  return {
    memories: state.journal.filter((id) => !previous.journal.includes(id)).length,
    items: now.filter((id) => !before.includes(id)).length,
    emptied: !now.length,
  };
}
