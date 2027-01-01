import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { CAPERNAUM_SMOKE, buildings } from '../../src/content/region';
import { newGame } from '../../src/game/types';
import { modelVertices } from '../helpers/glb';

/**
 * Capernaum's "courtyard ovens behind two homes" were two plumes of smoke starting a metre off
 * open grass, with no oven, courtyard or wall beneath them, so they hung as white smears by a
 * tree and a flock of sheep.
 */
describe('Capernaum’s morning smoke', () => {
  it('rises from the roofs of two homes', () => {
    expect(CAPERNAUM_SMOKE).toHaveLength(2);
    for (const smoke of CAPERNAUM_SMOKE) {
      // Over a house's footprint (3.9 by 3.5 m), from the height of its parapet.
      const home = buildings.find(
        (b) =>
          b.asset === 'house' && Math.abs(smoke.x - b.x) < 1.6 && Math.abs(smoke.z - b.z) < 1.4,
      );
      expect(home).toBeDefined();
      expect(smoke.y).toBeGreaterThanOrEqual(3.17);
    }
    const world = readFileSync('src/scene/world.ts', 'utf8');
    expect(world).toContain('for (const { x, z, y, scale } of CAPERNAUM_SMOKE)');
    expect(world).not.toMatch(/addSmoke\(new Vector3\(x!, 0\.9, z!\)/);
  });
  // The big house beyond it was moved, and stood behind the plume over Miriam's: pale puffs
  // before a pale wall, in the first view a new journey has of the village.
  it('is seen against the open ground, not another house, as a journey begins', () => {
    // The camera a journey opens on, as `world.ts` sets it.
    const world = readFileSync('src/scene/world.ts', 'utf8');
    expect(world).toMatch(/'journey-camera',\s*-Math\.PI \/ 2 - 0\.45,\s*0\.78,\s*33,/);
    const alpha = -Math.PI / 2 - 0.45,
      beta = 0.78,
      { position } = newGame();
    const eye = [
      position.x + 33 * Math.cos(alpha) * Math.sin(beta),
      33 * Math.cos(beta),
      position.z + 33 * Math.sin(alpha) * Math.sin(beta),
    ] as const;
    const size = Object.fromEntries(
      ['house', 'house_large'].map((asset) => {
        const points = modelVertices(asset);
        return [
          asset,
          (['x', 'y', 'z'] as const).map((i) => Math.max(...points.map((v) => Math.abs(v[i])))),
        ];
      }),
    );
    /** Whether a house stands behind a puff here, as the opening camera sees it. */
    const behind = (puff: readonly [number, number, number]) =>
      buildings
        .filter((b) => Math.hypot(puff[0] - b.x, puff[2] - b.z) > 2.5)
        .filter((b) => {
          const [wide, high, deep] = size[b.asset] as [number, number, number];
          for (let on = 1; on < 3; on += 0.002) {
            const [x, y, z] = [0, 1, 2].map((i) => eye[i]! + (puff[i]! - eye[i]!) * on);
            if (y! < 0) return false;
            const turn = b.rotation ?? 0,
              dx = x! - b.x,
              dz = z! - b.z;
            const along = dx * Math.cos(turn) - dz * Math.sin(turn),
              across = dx * Math.sin(turn) + dz * Math.cos(turn);
            if (Math.abs(along) < wide && Math.abs(across) < deep && y! < high) return true;
          }
          return false;
        });
    for (const { x, y, z } of CAPERNAUM_SMOKE)
      // The puffs hold their tone for some 1.8 seconds, drifting east as they rise.
      for (let t = 0; t <= 1.8; t += 0.3)
        expect(behind([x + 0.095 * t, y + 0.63 * t, z + 0.05 * t]), `${x} at ${t}s`).toEqual([]);
  });
});
