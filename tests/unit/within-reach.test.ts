import { expect, it } from 'vitest';
import { World } from '../../src/scene/world';

it('keeps what is within reach for one more small step, and offers nothing sooner', () => {
  const world = Object.assign(Object.create(World.prototype), {
    destinations: [
      { id: 'well', x: 0, z: 0 },
      { id: 'miriam', x: 4, z: 0 },
    ],
    position: { x: 0, z: 0 },
  }) as World;
  const at = (z: number, x = 0) => {
    Object.assign(world, { position: { x, z } });
    return world.nearest()?.id;
  };
  expect(at(2.7)).toBeUndefined();
  expect(at(2.5)).toBe('well');
  // A path along the edge of its reach strays out and in again.
  expect(at(2.7)).toBe('well');
  expect(at(2.5)).toBe('well');
  expect(at(3)).toBeUndefined();
  expect(at(2.7)).toBeUndefined();
  // Someone nearer still takes over at once.
  expect(at(0, 1.9)).toBe('well');
  expect(at(0, 2.1)).toBe('miriam');
});
