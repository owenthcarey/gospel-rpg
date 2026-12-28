import { expect, it } from 'vitest';
import { leadsMenu } from '../../src/game/gestures';

const at = (clientX: number, clientY: number, movementX = 0, pointerType = 'mouse') => ({
  pointerType,
  clientX,
  clientY,
  movementX,
  movementY: 0,
});

/** Safari's engine can report every move as none, and a menu's light then stayed on the keys. */
it('tells a mouse that moved from one at rest by where it is, not by the browser’s word', () => {
  leadsMenu(at(40, 40));
  // A menu opened under a resting mouse sends a move that goes nowhere.
  expect(leadsMenu(at(40, 40))).toBe(false);
  const moved = at(48, 40);
  expect(leadsMenu(moved)).toBe(true);
  // Several listeners ask about the one event, and hear the same.
  expect(leadsMenu(moved)).toBe(true);
  expect(leadsMenu(at(48, 40))).toBe(false);
  // The browser's word is still taken where it gives one, and a finger never leads.
  expect(leadsMenu(at(48, 40, 3))).toBe(true);
  expect(leadsMenu(at(90, 90, 5, 'touch'))).toBe(false);
});
