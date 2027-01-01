import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';
import { bakehouseLayout, LOW_SHELF_TOP, LOW_SHELVES } from '../../src/content/campaign/layouts';
import { lifePlaces } from '../../src/content/life/places';
import { explorationAssets } from '../../src/content/inventories';

const shelf = modelVertices('low_shelf');
const things = [
  { place: 'cloth-clue', model: 'mending_cloth', scale: 0.8, at: LOW_SHELVES[0] },
  { place: 'brace-shelf', model: 'wood_brace', scale: 1, at: LOW_SHELVES[1] },
] as const;

/**
 * Every account of the spare brace has it on a shelf ("The place on the shelf is empty"), and it
 * lay on the flagstones in the middle of the bakehouse floor, Ruth's mending near it. Hannah
 * keeps each on a low shelf against a wall.
 */
describe('Hannah keeps the spare brace and Ruth’s mending on shelves', () => {
  it('stands a low shelf where each is kept', () => {
    const placed = bakehouseLayout.decor.filter((d) => d.asset === 'low_shelf');
    expect(placed.map(({ x, z }) => ({ x, z }))).toEqual(LOW_SHELVES.map((s) => ({ ...s })));
    expect(explorationAssets('bakehouse')).toContain('low_shelf');
    for (const { place, at } of things) {
      const spot = lifePlaces.bakehouse.find((p) => p.id === place)!;
      // Within reach from the open floor beside it.
      expect(Math.hypot(spot.x - at.x, spot.z - at.z)).toBeLessThan(1.7);
    }
  });

  it('has its back to the wall and its boards inside the room', () => {
    const depth = Math.max(...shelf.map((v) => Math.abs(v.z)));
    for (const s of LOW_SHELVES) {
      // The walls' inner faces are at 5.85.
      expect(Math.abs(s.x) + depth).toBeLessThan(5.85);
      expect(Math.abs(s.x) + depth).toBeGreaterThan(5.6);
    }
  });

  it('keeps its top board clear, at the height things are laid on it', () => {
    expect(Math.max(...shelf.map((v) => v.y))).toBeCloseTo(LOW_SHELF_TOP, 2);
  });

  it('is long enough for what lies along it', () => {
    const half = Math.max(...shelf.map((v) => Math.abs(v.x)));
    for (const { model, scale } of things) {
      const long = Math.max(...modelVertices(model).map((v) => Math.abs(v.x))) * scale;
      expect(long).toBeLessThan(half);
    }
  });

  it('is built by the crops kit', () => {
    expect(readFileSync('public/assets/models/low_shelf.glb').length).toBeLessThan(14000);
    expect(readFileSync('tools/build_assets.py', 'utf8')).toMatch(/'--crops': \[[^\]]*'low_shelf'/);
    expect(readFileSync('tools/blender/crops.py', 'utf8')).toMatch(/^def low_shelf\(\):/m);
  });
});
