import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Matrix, Vector3 } from '@babylonjs/core';
import { modelVertices } from '../helpers/glb';
import { capernaumScenery, villageObstacles } from '../../src/content/harbor/scenery';
import { campaignLayout } from '../../src/content/campaign/layouts';

const planter = modelVertices('courtyard_planter');
const leaf = (v: (typeof planter)[number]) => v.color[1] > v.color[0] * 1.1;

/**
 * The planter was a box with ten stretched green gems on sticks in it, and one of the two in
 * the lanes stood inside the outside stair of the big house, where nobody could see it.
 */
describe('The planter is a stone trough of herbs, where it can be seen', () => {
  it('keeps the first trough’s size, with herbs standing up out of it', () => {
    const trough = planter.filter((v) => !leaf(v));
    for (const v of trough) {
      expect(Math.abs(v.x)).toBeLessThan(0.52);
      expect(Math.abs(v.z)).toBeLessThan(0.4);
      expect(v.y).toBeLessThan(0.37);
    }
    expect(Math.max(...planter.filter(leaf).map((v) => v.y))).toBeGreaterThan(0.6);
  });

  it('grows three herbs, each its own green', () => {
    const greens = new Set(
      planter.filter(leaf).map((v) => {
        const [r, g, b] = v.color;
        // Shading changes the brightness; the hue sets one herb apart from another.
        return `${(r! / g!).toFixed(1)},${(b! / g!).toFixed(1)}`;
      }),
    );
    expect(greens.size).toBeGreaterThanOrEqual(3);
  });

  it('stands clear of the outside stair, its footprint where it stands', () => {
    const lanes = capernaumScenery['capernaum-lanes']!.filter(
      (p) => p.asset === 'courtyard_planter',
    );
    const stair = campaignLayout('capernaum-lanes')!.decor.find(
      (d) => d.asset === 'exterior_steps',
    )!;
    const turn = Matrix.RotationY(stair.rotation ?? 0);
    const steps = modelVertices('exterior_steps').map((v) =>
      Vector3.TransformCoordinates(new Vector3(v.x, v.y, v.z), turn).add(
        new Vector3(stair.x, 0, stair.z),
      ),
    );
    for (const p of lanes) {
      const inside = steps.filter((v) => Math.abs(v.x - p.x) < 0.5 && Math.abs(v.z - p.z) < 0.4);
      expect(inside, `${p.x},${p.z}`).toEqual([]);
      expect(villageObstacles['capernaum-lanes']).toContainEqual({
        x: p.x,
        z: p.z,
        width: 1,
        depth: 0.8,
      });
    }
  });

  it('costs less than the first, and is built by the crops kit', () => {
    expect(readFileSync('public/assets/models/courtyard_planter.glb').length).toBeLessThan(34368);
    expect(readFileSync('tools/build_assets.py', 'utf8')).toMatch(
      /'--crops': \[[^\]]*'courtyard_planter'/,
    );
    expect(readFileSync('tools/blender/crops.py', 'utf8')).toMatch(/^def courtyard_planter\(\):/m);
  });
});
