import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';
import { sceneryExamine } from '../../src/content/scenery-examine';

const shelf = modelVertices('shelf');
const boards = [0.4, 0.95, 1.5];
// Fired clay: redder than the boards and the posts it stands among.
const ware = (v: (typeof shelf)[number]) => v.color[0] > v.color[2] * 2.4 && v.color[0] > 0.3;
const above = (board: number) => (v: (typeof shelf)[number]) =>
  v.y > board + 0.01 && v.y < board + 0.45 && Math.abs(Math.abs(v.x) - 0.77) > 0.08;

/**
 * Examine calls them shelves for jars and bowls, but they were three bare boards on two posts.
 */
describe('The shelves hold the household’s jars and bowls', () => {
  it('stands where the first shelves stood, its boards at the heights the game sets things on', () => {
    for (const v of shelf) {
      expect(Math.abs(v.x)).toBeLessThan(0.9);
      expect(Math.abs(v.z)).toBeLessThan(0.3);
      expect(v.y).toBeLessThan(1.9);
    }
    for (const board of boards) {
      const top = shelf.filter((v) => Math.abs(v.y - board) < 0.002 && Math.abs(v.x) < 0.7);
      expect(top.length, `${board}`).toBeGreaterThan(0);
    }
  });

  it('keeps the middles clear for the bread, the jug and the rolled mat', () => {
    // The bakehouse sets its basket and jug, and the gathering house a jug and a mat, at the
    // middle of the upper two boards.
    for (const board of boards.slice(1))
      expect(shelf.filter((v) => above(board)(v) && Math.abs(v.x) < 0.35)).toEqual([]);
    // The gathering house keeps two jugs on the bottom board, half a metre either side.
    expect(
      shelf.filter((v) => above(boards[0]!)(v) && Math.abs(Math.abs(v.x) - 0.5) < 0.14),
    ).toEqual([]);
  });

  it('keeps jars and bowls on every board, as its Examine says', () => {
    expect(sceneryExamine('shelf')?.text).toMatch(/jars and bowls/);
    for (const board of boards)
      expect(shelf.filter((v) => above(board)(v) && ware(v)).length, `${board}`).toBeGreaterThan(0);
  });

  it('is built by the crops kit', () => {
    expect(readFileSync('tools/build_assets.py', 'utf8')).toMatch(/'--crops': \[[^\]]*'shelf'/);
    expect(readFileSync('tools/blender/crops.py', 'utf8')).toMatch(/^def shelf\(\):/m);
  });
});
