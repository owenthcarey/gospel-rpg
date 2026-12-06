import { describe, expect, it } from 'vitest';
import { leftMenu, menuPosition } from '../../src/game/gestures';

describe('a menu opened by the mouse', () => {
  const box = { left: 100, right: 220, top: 50, bottom: 170 };
  it('opens centred under the pointer with its title where the pointer is', () => {
    expect(menuPosition(400, 300, 120, 90, 1280, 800)).toEqual({ x: 340, y: 300 });
  });
  it('still opens wholly on screen beside an edge', () => {
    expect(menuPosition(20, 790, 120, 90, 1280, 800)).toEqual({ x: 8, y: 702 });
    expect(menuPosition(1270, 4, 120, 90, 1280, 800)).toEqual({ x: 1152, y: 8 });
  });
  it('stays while the mouse is over it or just beside it', () => {
    expect(leftMenu(box, 150, 100)).toBe(false);
    expect(leftMenu(box, 90, 45)).toBe(false);
    expect(leftMenu(box, 232, 182)).toBe(false);
  });
  it('goes once the mouse wanders a short way off any side', () => {
    expect(leftMenu(box, 87, 100)).toBe(true);
    expect(leftMenu(box, 233, 100)).toBe(true);
    expect(leftMenu(box, 150, 37)).toBe(true);
    expect(leftMenu(box, 150, 183)).toBe(true);
  });
});
