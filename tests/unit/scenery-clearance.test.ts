import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { campaignLayout, type Decor } from '../../src/content/campaign/layouts';
import { capernaumScenery } from '../../src/content/harbor/scenery';
import { modelVertices } from '../helpers/glb';
import { buildings, props, trees, type Placement } from '../../src/content/region';

type V = [number, number];
const BUILDINGS = new Set(['house', 'house_large', 'farm_shelter']);
const STANDING = new Set(['olive', 'cypress', 'palm', 'fig_tree', 'rock']);
const REGIONS = [
  'capernaum-lanes',
  'galilean-road',
  'roadside-farm',
  'nain-gate',
  'galilee-water',
  'reed-landing',
  'sheltered-cove',
];

/** A model's footprint on the ground, from its own bounds. */
const footprint = (asset: string) => {
  const b = readFileSync(`public/assets/models/${asset}.glb`);
  const json = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString());
  const min = [Infinity, Infinity],
    max = [-Infinity, -Infinity];
  for (const mesh of json.meshes)
    for (const primitive of mesh.primitives) {
      const a = json.accessors[primitive.attributes.POSITION];
      [min[0], min[1]] = [Math.min(min[0]!, a.min[0]), Math.min(min[1]!, a.min[2])];
      [max[0], max[1]] = [Math.max(max[0]!, a.max[0]), Math.max(max[1]!, a.max[2])];
    }
  return { min, max };
};
/** A placed model's footprint corners, turned and scaled as the world places it. */
const corners = (p: Placement & { scaleX?: number }): V[] => {
  const { min, max } = footprint(p.asset);
  const [sx, sz, r] = [p.scaleX ?? p.scale ?? 1, p.scale ?? 1, p.rotation ?? 0];
  return (
    [
      [min[0], min[1]],
      [max[0], min[1]],
      [max[0], max[1]],
      [min[0], max[1]],
    ] as V[]
  ).map(([x, z]) => [
    p.x + x * sx * Math.cos(r) + z * sz * Math.sin(r),
    p.z - x * sx * Math.sin(r) + z * sz * Math.cos(r),
  ]);
};
/** How far two footprints run into each other, by separating axes; 0 when apart. */
const overlap = (a: V[], b: V[]) => {
  let least = Infinity;
  for (const poly of [a, b])
    for (let i = 0; i < 4; i++) {
      const [x1, z1] = poly[i]!,
        [x2, z2] = poly[(i + 1) % 4]!;
      const length = Math.hypot(x2 - x1, z2 - z1);
      const n: V = [-(z2 - z1) / length, (x2 - x1) / length];
      const pa = a.map(([x, z]) => x * n[0] + z * n[1]);
      const pb = b.map(([x, z]) => x * n[0] + z * n[1]);
      const o =
        Math.min(Math.max(...pa), Math.max(...pb)) - Math.max(Math.min(...pa), Math.min(...pb));
      if (o <= 0) return 0;
      least = Math.min(least, o);
    }
  return least;
};
const places: [string, readonly Placement[]][] = [
  ['capernaum', [...buildings, ...trees, ...props]],
  ...REGIONS.map((r) => [r, campaignLayout(r)!.decor] as [string, readonly Placement[]]),
];

/**
 * On the lake's far shores an olive grew inside the house by Capernaum's landing and a rock
 * stood inside the cove's shelter, and two houses beyond the lanes' corner ran into each other.
 */
describe('Scenery', () => {
  it.each(places)('in %s keeps its buildings apart', (_, decor) => {
    const standing = decor.filter((d) => BUILDINGS.has(d.asset));
    for (const [i, a] of standing.entries())
      for (const b of standing.slice(i + 1))
        expect(overlap(corners(a), corners(b)), `${a.asset} ${a.x},${a.z} / ${b.x},${b.z}`).toBe(0);
  });

  it.each(places)('in %s grows no tree and sets no rock inside a building', (_, decor) => {
    const inside = decor
      .filter((d) => STANDING.has(d.asset))
      .flatMap((d) =>
        decor
          .filter((b) => BUILDINGS.has(b.asset))
          .filter((b) => {
            const at: V[] = [-0.15, 0.15].flatMap((dx) =>
              [-0.15, 0.15].map((dz) => [d.x + dx, d.z + dz] as V),
            );
            return overlap(corners(b), [at[0]!, at[1]!, at[3]!, at[2]!]) > 0;
          })
          .map((b) => `${d.asset} ${d.x},${d.z} in ${b.asset} ${b.x},${b.z}`),
      );
    expect(inside).toEqual([]);
  });
});

/** A jar at Nain was sunk a hand deep into the wall it stands by. */
describe('What stands beside a house stands clear of its wall', () => {
  const SMALL = ['amphora', 'crate', 'courtyard_planter', 'bench', 'basket_empty', 'flour_sack'];
  it.each(['capernaum', 'capernaum-lanes', 'nain-gate', 'roadside-farm', 'galilean-road'] as const)(
    'in %s',
    (region) => {
      const placed: readonly (Placement | Decor)[] = [
        ...(campaignLayout(region)?.decor ?? [...buildings, ...props]),
        ...(capernaumScenery[region] ?? []),
      ];
      const houses = placed.filter((p) => p.asset.startsWith('house'));
      for (const p of placed.filter((p) => SMALL.includes(p.asset))) {
        const size = p.scale ?? 1,
          [c, s] = [Math.cos(p.rotation ?? 0), Math.sin(p.rotation ?? 0)];
        for (const h of houses) {
          const scale = h.scale ?? 1,
            [hc, hs] = [Math.cos(h.rotation ?? 0), Math.sin(h.rotation ?? 0)],
            [half, deep] = h.asset === 'house_large' ? [2.35, 2] : [1.85, 1.6];
          const sunk = modelVertices(p.asset).filter((v) => {
            const x = p.x + size * (v.x * c + v.z * s) - h.x,
              z = p.z + size * (v.z * c - v.x * s) - h.z;
            return (
              Math.abs(x * hc - z * hs) < half * scale - 0.03 &&
              Math.abs(x * hs + z * hc) < deep * scale - 0.03
            );
          });
          expect(sunk, `${p.asset} ${p.x},${p.z} in ${h.asset} ${h.x},${h.z}`).toEqual([]);
        }
      }
    },
  );
});
