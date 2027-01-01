import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';
import { sceneryExaminations } from '../../src/content/scenery-examine';

const FIRST = [
  { id: 'worktable', width: 2, depth: 1.2, top: 0.91, planks: 4 },
  { id: 'bench', width: 2.4, depth: 0.55, top: 0.56, planks: 2 },
] as const;

describe('Tables and benches are planked on a frame, not slabs on posts', () => {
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

  /** Examine says "A three-legged stool. It never wobbles", and it stood on four. */
  it('stands the stool on the three legs its examine text gives it', () => {
    expect(sceneryExaminations.stool!.text).toContain('three-legged');
    const model = modelVertices('stool');
    expect(Math.max(...model.map((v) => v.y))).toBeCloseTo(0.56, 2);
    for (const v of model) expect(Math.hypot(v.x, v.z)).toBeLessThan(0.3);
    const feet = model.filter((v) => v.y < 0.02);
    const legs = new Set(
      feet.map((v) => Math.round((Math.atan2(v.z, v.x) / (Math.PI * 2) + 1.25) * 3) % 3),
    );
    expect(legs.size).toBe(3);
    // Each foot is a leg's own, close about one of three spots a third of a turn apart.
    for (const v of feet) {
      const turn = ((Math.atan2(v.z, v.x) / (Math.PI * 2) + 1.25) * 3) % 1;
      expect(Math.min(turn, 1 - turn)).toBeLessThan(0.12);
    }
  });

  it('is built by the crops kit, whose exports ship', () => {
    const build = readFileSync('tools/build_assets.py', 'utf8');
    for (const id of ['worktable', 'bench', 'stool'])
      expect(build).toMatch(new RegExp(`'--crops': \\[[^\\]]*'${id}'`));
  });
});

describe('The crate is slatted all round, not a box with boards on two sides', () => {
  const crate = modelVertices('crate');
  it('stays inside the footprint the walking grid gives it, and as high as the first', () => {
    for (const v of crate) {
      expect(Math.abs(v.x)).toBeLessThanOrEqual(0.41);
      expect(Math.abs(v.z)).toBeLessThanOrEqual(0.37);
      expect(v.y).toBeGreaterThanOrEqual(0);
    }
    expect(Math.max(...crate.map((v) => v.y))).toBeCloseTo(0.72, 3);
  });

  it('has slats on all four sides with the dark inside between them', () => {
    const slat = (v: (typeof crate)[number]) => v.color[0] > 0.3;
    for (const [axis, reach] of [
      ['x', 0.38],
      ['z', 0.34],
    ] as const)
      for (const sign of [-1, 1])
        expect(
          crate.some((v) => slat(v) && Math.abs(v[axis] - sign * reach) < 0.002 && v.y < 0.6),
        ).toBe(true);
    expect(crate.some((v) => Math.max(...v.color.slice(0, 3)) < 0.15)).toBe(true);
  });
});
