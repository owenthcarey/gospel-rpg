import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Scene } from '@babylonjs/core/scene';
import { CREATURE_KINDS, regionWildlife, waters } from '../../src/content/wildlife';
import type { Settings } from '../../src/game/types';
import { FLIGHT } from '../../src/game/wildlife';
import { WildlifeActivity } from '../../src/scene/actors/wildlife';
import type { AssetLibrary } from '../../src/scene/assets';

describe('animals in the scene', () => {
  let engine: NullEngine;
  let scene: Scene;
  let roots: Map<string, TransformNode>;
  let library: AssetLibrary;
  beforeEach(() => {
    engine = new NullEngine();
    scene = new Scene(engine);
    roots = new Map();
    library = {
      instantiate: (_asset: string, name: string) => {
        const root = new TransformNode(name, scene);
        new Mesh(name + ':body', scene).parent = root;
        roots.set(name.replace('wildlife-', ''), root);
        return { root, animations: [], socket: () => root };
      },
    } as unknown as AssetLibrary;
  });
  afterEach(() => engine.dispose());
  const everywhere = () => true;
  const flat = () => 0;

  it('flies the gulls of the open lake at their height, leaning, and knows whose mesh is whose', () => {
    const shadows: TransformNode[] = [];
    const lake = new WildlifeActivity(library, 'galilee-water', everywhere, flat, (root) =>
      shadows.push(root),
    );
    expect(lake.count).toBe(regionWildlife('galilee-water').length);
    // Nothing on the wing asks for a blob shadow on the ground.
    expect(shadows).toEqual([]);
    const before = lake.positions();
    let leaned = 0;
    for (let i = 0; i < 20 * 30; i++) {
      lake.tick(1 / 30);
      for (const root of roots.values()) {
        expect(root.position.y).toBeGreaterThanOrEqual(FLIGHT.low);
        expect(root.position.y).toBeLessThanOrEqual(FLIGHT.high);
        expect(Math.abs(root.rotation.z)).toBeLessThanOrEqual(FLIGHT.bank);
        if (Math.abs(root.rotation.z) > 0.2) leaned++;
      }
    }
    expect(leaned).toBeGreaterThan(30);
    lake.positions().forEach((p, i) => {
      expect(Math.hypot(p.x - before[i]!.x, p.z - before[i]!.z)).toBeGreaterThan(0.5);
    });
    const first = roots.get('lake-gull-1')!;
    expect(lake.owner(first.getChildMeshes()[0])).toEqual({ id: 'lake-gull-1', asset: 'gull' });
    expect(lake.owner(new Mesh('stray', scene))).toBeUndefined();
    // Reduce motion holds them where they hang.
    lake.settings({ reducedMotion: true } as Settings);
    const held = lake.positions();
    lake.tick(1);
    expect(lake.positions()).toEqual(held);
    lake.dispose();
    expect(lake.count).toBe(0);
    expect(lake.owner(first.getChildMeshes()[0])).toBeUndefined();
  });

  it('seats the bakehouse cat facing the room and keeps it there', () => {
    const shadows: TransformNode[] = [];
    const bakehouse = new WildlifeActivity(library, 'bakehouse', everywhere, flat, (root) =>
      shadows.push(root),
    );
    const [placement] = regionWildlife('bakehouse');
    const cat = roots.get(placement!.id)!;
    expect(bakehouse.count).toBe(1);
    expect(shadows).toEqual([cat]);
    expect(cat.rotation.y).toBeCloseTo(Math.PI + placement!.heading!, 9);
    for (let i = 0; i < 60 * 30; i++)
      bakehouse.tick(1 / 30, { x: placement!.x + 0.3, z: placement!.z });
    expect(cat.position.x).toBe(placement!.x);
    expect(cat.position.z).toBe(placement!.z);
    expect(cat.rotation.y).toBeCloseTo(Math.PI + placement!.heading!, 9);
    expect(bakehouse.owner(cat.getChildMeshes()[0])).toEqual({ id: placement!.id, asset: 'cat' });
  });

  it('puts a held gull out of view only while it hangs across a line of sight', () => {
    const lake = new WildlifeActivity(library, 'galilee-water', everywhere, flat);
    const gull = roots.get('lake-gull-2')!;
    const other = roots.get('lake-gull-1')!;
    const above = gull.position.add(new Vector3(0, 12, 0));
    const below = gull.position.add(new Vector3(0.4, -5, 0));
    const aside = gull.position.add(new Vector3(9, -5, 0));
    lake.clearSight(above, [aside, below]);
    expect(gull.isEnabled()).toBe(false);
    expect(other.isEnabled()).toBe(true);
    // The camera moves on to a line it does not cross.
    lake.clearSight(above, [aside, aside]);
    expect(gull.isEnabled()).toBe(true);
    // Short of the bird, or past it, the line is clear too.
    lake.clearSight(above, [gull.position.add(new Vector3(0, 6, 0))]);
    expect(gull.isEnabled()).toBe(true);
    lake.clearSight(above, [below]);
    expect(gull.isEnabled()).toBe(false);
    // No conversation, no lines: everything shows.
    lake.clearSight(above);
    expect(gull.isEnabled()).toBe(true);
  });

  it('leaves the ground under a gull free for the animals that walk there', () => {
    const shadows: TransformNode[] = [];
    const shore = new WildlifeActivity(
      library,
      'capernaum',
      everywhere,
      flat,
      (root) => shadows.push(root),
      waters.capernaum,
    );
    const placed = regionWildlife('capernaum');
    expect(shore.count).toBe(placed.length);
    const grounded = placed.filter(
      (c) => !CREATURE_KINDS[c.asset].swims && !CREATURE_KINDS[c.asset].flies,
    );
    expect(shadows).toHaveLength(grounded.length);
    // Ducks ride the water's surface and gulls their own height; the rest stand on the ground.
    for (const c of placed) {
      const y = roots.get(c.id)!.position.y;
      if (CREATURE_KINDS[c.asset].flies) expect(y).toBeGreaterThanOrEqual(FLIGHT.low);
      else expect(y).toBe(CREATURE_KINDS[c.asset].swims ? waters.capernaum!.level : 0);
    }
    // Ten seconds with a gull's home right over the hens: none of them is pushed about by it.
    for (let i = 0; i < 300; i++) shore.tick(1 / 30);
    for (const c of grounded) {
      const at = shore.at(c.id)!;
      expect(Math.hypot(at.x - c.x, at.z - c.z), c.id).toBeLessThanOrEqual(c.roam + 1e-6);
    }
    // Without water the swimmers stay away rather than walking the lake bed.
    const dry = new WildlifeActivity(library, 'capernaum', everywhere, flat);
    expect(dry.count).toBe(placed.filter((c) => !CREATURE_KINDS[c.asset].swims).length);
  });
});
