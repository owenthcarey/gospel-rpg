import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';

const FIRST = [
  { id: 'worktable', width: 2, depth: 1.2, top: 0.91, planks: 4 },
  { id: 'bench', width: 2.4, depth: 0.55, top: 0.56, planks: 2 },
  { id: 'stool', width: 0.55, depth: 0.55, top: 0.56, planks: 2 },
] as const;

describe('Tables, benches and stools are planked on a frame, not slabs on posts', () => {
  it.each(FIRST)('keeps the first $id’s top, size and height', ({ id, width, depth, top }) => {
    const model = modelVertices(id);
    expect(Math.max(...model.map((v) => v.y))).toBeCloseTo(top, 3);
    for (const v of model) {
      expect(Math.abs(v.x)).toBeLessThan(width / 2 + 0.04);
      expect(Math.abs(v.z)).toBeLessThanOrEqual(depth / 2 + 0.001);
    }
  });

  it.each(FIRST)(
    'lays the $id’s top in $planks planks with a line between',
    ({ id, top, planks }) => {
      const surface = modelVertices(id).filter((v) => Math.abs(v.y - top) < 0.001);
      // Each plank's top has its own two long edges across the depth.
      expect(new Set(surface.map((v) => v.z.toFixed(3))).size).toBe(planks * 2);
    },
  );

  it('frames the table and the bench with rails under the top and stretchers low down', () => {
    for (const id of ['worktable', 'bench'] as const) {
      const model = modelVertices(id);
      const { top } = FIRST.find((f) => f.id === id)!;
      // Legs have corners only at the floor and under the planks; a rail's underside lies .16
      // below the top, and a stretcher sits .13 to .19 off the floor.
      expect(model.some((v) => Math.abs(v.y - (top - 0.16)) < 0.005)).toBe(true);
      expect(model.some((v) => v.y > 0.12 && v.y < 0.2)).toBe(true);
    }
  });

  it('is built by the crops kit, whose exports ship', () => {
    const build = readFileSync('tools/build_assets.py', 'utf8');
    for (const id of ['worktable', 'bench', 'stool'])
      expect(build).toMatch(new RegExp(`'--crops': \\[[^\\]]*'${id}'`));
  });
});
