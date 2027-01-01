import { expect, it } from 'vitest';
import { gained, held } from '../../src/game/gains';
import { transition } from '../../src/game/quest';
import { newGame, type GameState } from '../../src/game/types';

const carrying = (item: GameState['campaign']['carrying']): GameState => {
  const state = newGame();
  state.campaign.carrying = item;
  return state;
};
it('counts a jug once, empty or full, and nothing for what is set down', () => {
  const none = newGame();
  expect(gained(none, carrying('empty-jug'))).toEqual({ memories: 0, items: 1, emptied: false });
  expect(gained(carrying('empty-jug'), carrying('water-jug')).items).toBe(0);
  expect(gained(carrying('water-jug'), none)).toEqual({ memories: 0, items: 0, emptied: true });
  // One thing set down for another is a new thing in the hands.
  expect(gained(carrying('bread-basket'), carrying('cart-handle')).items).toBe(1);
});
it('counts what the first errand puts in the satchel, and its memories', () => {
  const state = transition(newGame(), { type: 'accept-quest' });
  const net = transition(state, { type: 'collect', item: 'net' });
  expect(held(net)).toEqual(['net']);
  expect(gained(state, net)).toEqual({ memories: 1, items: 1, emptied: false });
  const both = transition(net, { type: 'collect', item: 'bread' });
  expect(gained(net, both).items).toBe(1);
  const given = transition(both, { type: 'deliver' });
  expect(gained(both, given)).toMatchObject({ items: 0, emptied: true });
});
it('counts the basket carried on the shore', () => {
  const state = newGame();
  const basket = structuredClone(state);
  basket.episode.carrying = 'empty-basket';
  expect(gained(state, basket).items).toBe(1);
  expect(gained(basket, state)).toMatchObject({ items: 0, emptied: true });
});
