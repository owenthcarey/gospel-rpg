import { describe, expect, it } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { regionWays, villageWays, type PathSegment } from '../../src/content/ways';
import { wornPaths } from '../../src/scene/presentation/ground';
import { campaignLayout } from '../../src/content/campaign/layouts';
import { trees } from '../../src/content/region';
import { pathDistance } from '../../src/content/terrain';
import { COVE, WAYS } from '../../src/scene/regions/departure';
import { SHORE_VILLAGE, SHORE_WAYS } from '../../src/scene/regions/lake';
import { TOWN_WAYS } from '../../src/scene/regions/nain';
import { HOUSE_LANES, NEIGHBOR_HOMES } from '../../src/scene/regions/roof';

/** Looked at every 8 cm, over this far each way from the middle. */
const STEP = 0.08,
  REACH = 30,
  ACROSS = Math.round((2 * REACH) / STEP);

/** Patches of ground shut in on all sides by a drawn way, smaller than any real green. */
function gaps(mesh: Mesh): string[] {
  const at = mesh.getVerticesData('position')!,
    corners = mesh.getIndices()!,
    drawn = new Uint8Array(ACROSS * ACROSS);
  const cell = (v: number, round: (n: number) => number) =>
    Math.min(ACROSS - 1, Math.max(0, round((v + REACH) / STEP)));
  for (let t = 0; t < corners.length; t += 3) {
    const x = [0, 1, 2].map((k) => at[corners[t + k]! * 3]!),
      z = [0, 1, 2].map((k) => at[corners[t + k]! * 3 + 2]!);
    for (let i = cell(Math.min(...x), Math.floor); i <= cell(Math.max(...x), Math.ceil); i++)
      for (let j = cell(Math.min(...z), Math.floor); j <= cell(Math.max(...z), Math.ceil); j++) {
        const px = i * STEP - REACH,
          pz = j * STEP - REACH;
        const sides = [0, 1, 2].map((k) => {
          const n = (k + 1) % 3;
          return (x[n]! - x[k]!) * (pz - z[k]!) - (z[n]! - z[k]!) * (px - x[k]!);
        });
        if (sides.every((s) => s >= -1e-4) || sides.every((s) => s <= 1e-4))
          drawn[i * ACROSS + j] = 1;
      }
  }
  const found: string[] = [];
  for (let start = 0; start < drawn.length; start++) {
    if (drawn[start]) continue;
    const open = [start];
    drawn[start] = 1;
    let cells = 0;
    while (open.length) {
      const here = open.pop()!,
        i = Math.floor(here / ACROSS),
        j = here % ACROSS;
      cells++;
      for (const [a, b] of [
        [i + 1, j],
        [i - 1, j],
        [i, j + 1],
        [i, j - 1],
      ] as const) {
        if (a < 0 || b < 0 || a >= ACROSS || b >= ACROSS || drawn[a * ACROSS + b]) continue;
        drawn[a * ACROSS + b] = 1;
        open.push(a * ACROSS + b);
      }
    }
    if (cells * STEP * STEP < 0.5)
      found.push(
        `${(Math.floor(start / ACROSS) * STEP - REACH).toFixed(1)},${((start % ACROSS) * STEP - REACH).toFixed(1)}`,
      );
  }
  return found;
}

const REGIONS = [
  'capernaum-lanes',
  'galilean-road',
  'nain-gate',
  'roadside-farm',
  'reed-landing',
  'sheltered-cove',
];

describe('Worn ways', () => {
  /** A cypress stood in the lane behind the shore of “Into the deep”. */
  it('pass every tree by, in the places walked and in the accounts', () => {
    const places: [
      string,
      readonly { asset: string; x: number; z: number }[],
      readonly PathSegment[],
    ][] = [
      ['capernaum', trees, villageWays()],
      ['the departure shore', COVE, WAYS],
      ['Into the deep', SHORE_VILLAGE, SHORE_WAYS],
      ['Through the roof', NEIGHBOR_HOMES, HOUSE_LANES],
      ...REGIONS.map((id): (typeof places)[number] => [
        id,
        campaignLayout(id)!.decor,
        regionWays(id),
      ]),
    ];
    for (const [place, standing, ways] of places)
      for (const d of standing.filter((d) => /olive|cypress|palm|fig/.test(d.asset)))
        expect(pathDistance(d, ways), `${place}: ${d.asset} ${d.x},${d.z}`).toBeGreaterThan(0.1);
  });
  /**
   * An edge was left out by its middle where it ran under another way, and its corners went
   * with it: flecks of grass showed in the trodden ground of six crossings.
   */
  it('join at every crossing with no grass showing through', () => {
    const engine = new NullEngine(),
      scene = new Scene(engine);
    const places: Record<string, readonly PathSegment[]> = {
      capernaum: villageWays(),
      'the departure shore': WAYS,
      'Into the deep': SHORE_WAYS,
      'Through the roof': HOUSE_LANES,
      'At the gate': TOWN_WAYS,
    };
    for (const region of REGIONS) places[region] = regionWays(region);
    for (const [place, ways] of Object.entries(places)) {
      expect(ways.length, place).toBeGreaterThan(0);
      expect(gaps(wornPaths(scene, place, ways)), place).toEqual([]);
    }
    engine.dispose();
  }, 60_000);
});
