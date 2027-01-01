import { describe, expect, it } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { ShotDirector } from '../../src/scene/presentation/shots';
import { ContactShadows } from '../../src/scene/environment/contact';
import { floorHeight } from '../../src/scene/presentation/ground';
import {
  blendProfiles,
  environmentProfiles,
  stormProfile,
  environmentFor,
} from '../../src/content/environment';
import {
  bankGrows,
  coverPlacements,
  regionScatter,
  villageScatter,
} from '../../src/scene/environment/cover';
import { regionWays, villageWays } from '../../src/content/ways';
import { pathDistance } from '../../src/content/terrain';
import { coastDistance } from '../../src/content/lake/coast';
import { explorationAssets } from '../../src/content/inventories';
import { GROUND_COVER } from '../../src/content/assets';
import { regions } from '../../src/content/regions';
import { campaignLayout } from '../../src/content/campaign/layouts';
import { placeLines, openingCards, accountCards } from '../../src/content/opening';

function studio() {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const camera = new ArcRotateCamera('shot-test', 0, 1, 10, Vector3.Zero(), scene);
  return { engine, scene, camera };
}
const pose = (alpha: number, radius: number, x = 0) => ({
  alpha,
  beta: 0.9,
  radius,
  target: new Vector3(x, 1, 0),
});

describe('RFC-011 shot director', () => {
  it('establishes the first and restored compositions immediately', () => {
    const { engine, camera } = studio();
    const shots = new ShotDirector(camera);
    shots.shot('approach', pose(-1, 20));
    expect(camera.alpha).toBe(-1);
    expect(camera.radius).toBe(20);
    expect(shots.moving).toBe(false);
    engine.dispose();
  });
  it('eases to a new checkpoint, and retargets from the current pose when Continue interrupts', () => {
    const { engine, camera } = studio();
    const shots = new ShotDirector(camera);
    shots.shot('a', pose(0, 20), { instant: true });
    shots.shot('b', pose(1, 10), { duration: 2 });
    expect(shots.moving).toBe(true);
    shots.tick(1, { running: true, reduced: false, drift: 0 });
    const mid = camera.alpha;
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
    // A third checkpoint starts from the camera's actual mid-move pose, not from 'a' or 'b'.
    shots.shot('c', pose(-0.5, 12), { duration: 2 });
    shots.tick(0, { running: true, reduced: false, drift: 0 });
    expect(camera.alpha).toBeCloseTo(mid, 5);
    shots.tick(5, { running: true, reduced: false, drift: 0 });
    expect(camera.alpha).toBeCloseTo(-0.5, 5);
    expect(camera.radius).toBeCloseTo(12, 5);
    engine.dispose();
  });
  it('holds while paused, is immediate under reduced motion and bounds every move', () => {
    const { engine, camera } = studio();
    const shots = new ShotDirector(camera);
    shots.shot('a', pose(0, 20), { instant: true });
    shots.shot('b', pose(1, 10), { duration: 60 });
    shots.tick(10, { running: false, reduced: false, drift: 0 });
    expect(camera.alpha).toBe(0);
    shots.tick(3.3, { running: true, reduced: false, drift: 0 });
    expect(camera.alpha).toBeCloseTo(1, 5);
    shots.shot('c', pose(2, 8));
    shots.tick(0, { running: true, reduced: true });
    expect(camera.alpha).toBe(2);
    expect(camera.radius).toBe(8);
    engine.dispose();
  });
  it('updates the same shot in place when the reading panel resizes', () => {
    const { engine, camera } = studio();
    const shots = new ShotDirector(camera);
    shots.shot('a', pose(0, 20), { instant: true });
    shots.shot('a', pose(0, 24, 2));
    expect(camera.radius).toBe(24);
    expect(camera.target.x).toBe(2);
    engine.dispose();
  });
});

describe('RFC-011 environment profiles', () => {
  it('defines a complete look for every region and the title', () => {
    for (const id of [...Object.keys(regions), 'title'] as const) {
      const p = environmentFor(id as keyof typeof environmentProfiles);
      expect(p, id).toBeDefined();
      expect(p.label.length, id).toBeGreaterThan(3);
      expect(p.fog.density).toBeGreaterThanOrEqual(0);
      expect(p.shadow.darkness).toBeGreaterThan(0);
      expect(p.shadow.darkness).toBeLessThanOrEqual(1);
      expect(p.interior || p.horizon !== null, id).toBe(true);
    }
  });
  it('blends continuously toward the storm and returns exact endpoints', () => {
    const calm = environmentProfiles['storm-account'];
    expect(blendProfiles(calm, stormProfile, 0)).toBe(calm);
    expect(blendProfiles(calm, stormProfile, 1)).toBe(stormProfile);
    expect(blendProfiles(calm, stormProfile, Number.NaN)).toBe(calm);
    const mid = blendProfiles(calm, stormProfile, 0.5);
    expect(mid.wind).toBeCloseTo((calm.wind + stormProfile.wind) / 2);
    expect(mid.fog.color).toMatch(/^#[0-9a-f]{6}$/);
    expect(mid.particles).toEqual(stormProfile.particles);
    expect(blendProfiles(calm, stormProfile, 0.4).particles).toEqual(calm.particles);
  });
});

describe('contact shadow visibility', () => {
  it('never draws the source disc when all casters are absent, disabled or disposed', () => {
    const { engine, scene } = studio();
    const shadows = new ContactShadows(scene, () => 0);
    shadows.setStrength(0.55);
    shadows.update();
    expect(shadows.mesh.isVisible).toBe(false);
    const caster = new TransformNode('caster', scene);
    caster.position.set(4, 0, 6);
    caster.computeWorldMatrix(true);
    shadows.add(caster);
    shadows.update();
    expect(shadows.mesh.isVisible).toBe(true);
    expect(shadows.mesh.thinInstanceCount).toBe(1);
    caster.setEnabled(false);
    shadows.update();
    expect(shadows.mesh.isVisible).toBe(false);
    caster.setEnabled(true);
    shadows.update();
    expect(shadows.mesh.isVisible).toBe(true);
    shadows.setStrength(0);
    expect(shadows.mesh.isEnabled()).toBe(false);
    shadows.setStrength(1);
    shadows.update();
    expect(shadows.mesh.isEnabled()).toBe(true);
    expect(shadows.mesh.isVisible).toBe(true);
    shadows.remove(caster);
    shadows.update();
    expect(shadows.mesh.isVisible).toBe(false);
    shadows.add(caster);
    caster.dispose();
    shadows.update();
    expect(shadows.mesh.isVisible).toBe(false);
    shadows.dispose();
    engine.dispose();
  });
});

describe('ground height sampling', () => {
  function shoreFloor(scene: Scene) {
    const floor = MeshBuilder.CreateGround(
      'asymmetric-shore',
      { width: 26, height: 26, subdivisions: 26 },
      scene,
    );
    const positions = floor.getVerticesData(VertexBuffer.PositionKind)!;
    for (let i = 0; i < positions.length; i += 3)
      positions[i + 1] = positions[i + 2]! > 0 ? 0.1 : -0.55;
    floor.setVerticesData(VertexBuffer.PositionKind, positions);
    floor.refreshBoundingInfo();
    return floor;
  }
  it('samples the real north and south rows of a Babylon ground mesh', () => {
    const { engine, scene } = studio();
    const floor = shoreFloor(scene);
    expect(floorHeight(floor, { x: 0, z: 4 })).toBeCloseTo(0.1);
    expect(floorHeight(floor, { x: 0, z: -4 })).toBeCloseTo(-0.55);
    expect(floorHeight(floor, { x: 100, z: 100 })).toBeCloseTo(0.1);
    expect(floorHeight(floor, { x: -100, z: -100 })).toBeCloseTo(-0.55);
    engine.dispose();
  });
  it('keeps actual cover placements off the submerged southern shore at both qualities', () => {
    const { engine, scene } = studio();
    const floor = shoreFloor(scene);
    for (const quality of ['high', 'low'] as const) {
      const placements = coverPlacements(
        {
          radius: 12,
          height: () => 0,
          allowed: (p) => floorHeight(floor, p) > -0.01,
        },
        quality,
      );
      let total = 0;
      for (const id of GROUND_COVER)
        for (const matrix of placements[id]) {
          expect(matrix.getTranslation().z).toBeGreaterThanOrEqual(0.5);
          total++;
        }
      expect(total).toBeGreaterThan(0);
    }
    engine.dispose();
  });
});

describe('RFC-011 ground cover', () => {
  const options = {
    radius: 12,
    height: () => 0,
    allowed: (p: { x: number; z: number }) => p.x > -8,
    pathDistance: (p: { x: number; z: number }) => Math.abs(p.z) - 1.5,
  };
  it('is deterministic, stays off paths and blocked ground, and respects quality caps', () => {
    const high = coverPlacements(options, 'high');
    const arrays = (placements: typeof high) =>
      GROUND_COVER.map((id) => placements[id].map((m) => Array.from(m.asArray())));
    expect(arrays(coverPlacements(options, 'high'))).toEqual(arrays(high));
    let total = 0;
    for (const id of GROUND_COVER)
      for (const m of high[id]) {
        const at = m.getTranslation();
        expect(at.x).toBeGreaterThan(-8);
        // Never on the path; at least 0.9 m past its edge.
        expect(Math.abs(at.z) - 1.5).toBeGreaterThanOrEqual(0.9);
        total++;
      }
    expect(total).toBeGreaterThan(20);
    const low = coverPlacements(options, 'low');
    const lowTotal = GROUND_COVER.reduce((n, id) => n + low[id].length, 0);
    expect(lowTotal).toBeLessThan(total);
    expect(lowTotal).toBeLessThanOrEqual(800);
  });

  /** A third of the lanes' open blocks had not a tuft on them, the whole south-west among them. */
  it('leaves no region with more than a block or two of bare grass', () => {
    for (const region of [
      'capernaum-lanes',
      'galilean-road',
      'nain-gate',
      'roadside-farm',
      'reed-landing',
      'sheltered-cove',
    ]) {
      const ways = regionWays(region),
        homes = campaignLayout(region)!.decor.filter((d) => d.asset.startsWith('house'));
      const open = (p: { x: number; z: number }) =>
        pathDistance(p, ways) >= 0.9 && !homes.some((h) => Math.hypot(h.x - p.x, h.z - p.z) < 3.2);
      const placed = coverPlacements(
        {
          radius: 26,
          ...regionScatter(region),
          height: () => 0,
          pathDistance: (p) => pathDistance(p, ways),
          allowed: open,
        },
        'high',
      );
      const plants = GROUND_COVER.flatMap((id) => placed[id].map((m) => m.getTranslation()));
      let blocks = 0,
        bare = 0;
      for (let x = -24; x < 24; x += 8)
        for (let z = -24; z < 24; z += 8) {
          let ground = 0;
          for (let i = 0.5; i < 8; i++)
            for (let j = 0.5; j < 8; j++) if (open({ x: x + i, z: z + j })) ground++;
          if (ground < 20) continue;
          blocks++;
          const grown = plants.filter((p) => p.x >= x && p.x < x + 8 && p.z >= z && p.z < z + 8);
          if (grown.length < ground * 0.04) bare++;
        }
      expect(blocks, region).toBeGreaterThan(20);
      expect(bare, region).toBeLessThanOrEqual(2);
    }
  });
  /** Tufts grew in the shore road where it runs on past the village's last corners. */
  it('keeps off Capernaum’s roads as far as they are drawn', () => {
    const placed = coverPlacements(
      villageScatter(
        () => 0,
        () => true,
      ),
      'high',
    );
    const plants = GROUND_COVER.flatMap((id) => placed[id].map((m) => m.getTranslation()));
    expect(plants.filter((p) => p.z > 24).length).toBeGreaterThan(20);
    for (const p of plants) expect(pathDistance(p, villageWays())).toBeGreaterThanOrEqual(0.9);
  });
  /** The banks the boat passes were bare, though the landings on them stand in grass. */
  it('covers both banks of the crossing, and neither the sand nor what stands there', () => {
    const { decor } = campaignLayout('galilee-water')!;
    for (const id of GROUND_COVER) expect(explorationAssets('galilee-water')).toContain(id);
    const placed = coverPlacements(
      {
        radius: 44,
        ...regionScatter('galilee-water'),
        height: () => 0,
        allowed: (p) => bankGrows(p, decor),
      },
      'high',
    );
    const plants = GROUND_COVER.flatMap((id) => placed[id].map((m) => m.getTranslation()));
    for (const p of plants) {
      expect(coastDistance('galilee-water', p)).toBeLessThan(-1);
      for (const d of decor.filter((d) => d.asset !== 'reed_bank'))
        expect(Math.hypot(p.x - d.x, p.z - d.z), d.asset).toBeGreaterThan(0.8);
    }
    for (const side of [-1, 1])
      for (let z = -40; z < 40; z += 8) {
        const here = plants.filter((p) => p.x * side > 26 && p.z >= z && p.z < z + 8);
        expect(here.length, `${side},${z}`).toBeGreaterThan(8);
      }
  });
});

describe('RFC-011 opening content', () => {
  it('describes every place and keeps the cold open as original narration', () => {
    for (const id of Object.keys(regions))
      expect(placeLines[id as keyof typeof placeLines]).toBeTruthy();
    expect(openingCards.length).toBeGreaterThanOrEqual(3);
    for (const card of openingCards) expect(card.text).not.toMatch(/[“"]/);
    for (const card of Object.values(accountCards)) expect(card!.reference).toMatch(/\d+:\d+–\d+/);
  });
});

it('promises on arrival only what a place has', () => {
  const has = (region: string, asset: string) =>
    campaignLayout(region)!.decor!.some((piece) => piece.asset === asset);
  // The spring is choked until it is cleared, and the split rock is out in the lake.
  expect(placeLines['galilean-road']).not.toMatch(/working/);
  expect(placeLines['sheltered-cove']).not.toMatch(/split rock/);
  expect(has('sheltered-cove', 'campfire')).toBe(true);
  // The one oven is in the bakehouse; the lanes have only the smell of it.
  expect(has('capernaum-lanes', 'oven')).toBe(false);
  expect(placeLines['capernaum-lanes']).not.toMatch(/oven/);
  // Its table stands “under the open sky”.
  expect(placeLines['capernaum-lanes']).not.toMatch(/shade/);
  // Where to rest at the farm is what its stories look for.
  expect(placeLines['roadside-farm']).not.toMatch(/rest|shelter/);
  expect(has('roadside-farm', 'beehive')).toBe(true);
});
