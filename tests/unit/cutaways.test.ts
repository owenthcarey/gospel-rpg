import { afterEach, describe, expect, it } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { cutaway, standCutaway } from '../../src/scene/presentation/cutaways';
import { modelVertices } from '../helpers/glb';
import { campaignLayout } from '../../src/content/campaign/layouts';
import { neighborhoodPlaces } from '../../src/content/campaign/places';

const height = (asset: string, below = Infinity) =>
  Math.max(
    ...modelVertices(asset)
      .map((v) => v.y)
      .filter((y) => y < below),
  );

/**
 * A room's near wall is cut down to look in over it. Its doorway was squashed with it, lintel
 * and all, so the way out read as unbroken wall.
 */
describe('A room’s near wall, cut down', () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  afterEach(() => scene.meshes.slice().forEach((mesh) => mesh.dispose()));
  const part = (name: string, z: number) => {
    const node = new TransformNode(name, scene);
    node.position.z = z;
    const mesh = new Mesh(`${name}:${name}`, scene);
    mesh.parent = node;
    return node;
  };
  const doorway = () => {
    const node = part('doorway', -6);
    const head = new Mesh('doorway:doorway_head', scene);
    head.parent = node;
    return { cut: cutaway(node, 'wall'), head };
  };
  const toward = -Math.PI / 2,
    away = Math.PI / 2;

  it('opens its doorway, and builds it again when the camera turns', () => {
    const { cut, head } = doorway();
    standCutaway(cut, toward, 0.016, true);
    expect(head.isEnabled()).toBe(false);
    standCutaway(cut, away, 0.016, true);
    expect(cut.node.scaling.y).toBe(1);
    expect(head.isEnabled()).toBe(true);
  });

  it('puts the lintel away on the way down, not at the end', () => {
    const { cut, head } = doorway();
    let gone: number | undefined;
    for (let i = 0; i < 90; i++) {
      standCutaway(cut, toward, 1 / 60, false);
      if (gone === undefined && !head.isEnabled()) gone = cut.node.scaling.y;
    }
    expect(gone).toBeGreaterThan(0.6);
    expect(cut.node.scaling.y).toBeCloseTo(cut.low, 2);
  });

  it('leaves the jambs level with the walls beside them', () => {
    const { cut } = doorway();
    const wall = cutaway(part('room_wall', -6), 'wall');
    // The jambs are what of the model stands under the walling over the lintel.
    const jambs = height('doorway', 2.6);
    expect(jambs).toBeCloseTo(2.5, 2);
    expect(Math.abs(cut.low * jambs - wall.low * height('room_wall'))).toBeLessThan(0.02);
  });

  it('takes the roof’s broken edge with it, and brings it back once the wall stands', () => {
    const near = cutaway(part('roof_edge', -6), 'edge'),
      far = cutaway(part('roof_edge', 6), 'edge');
    for (const cut of [near, far]) standCutaway(cut, toward, 0.016, true);
    expect([near.node.isEnabled(), far.node.isEnabled()]).toEqual([false, true]);
    // Turning, it is not seen squashed part way up.
    for (let i = 0; i < 90; i++) {
      standCutaway(near, away, 1 / 60, false);
      if (near.node.isEnabled()) expect(near.node.scaling.y).toBeGreaterThan(0.97);
    }
    expect(near.node.isEnabled()).toBe(true);
  });

  /** "Roof beams cross overhead, laid with branches and packed earth", over a bare floor. */
  it('shows the ends of the beams the gathering house tells of, over where they are read', () => {
    const edge = modelVertices('roof_edge');
    expect(Math.min(...edge.map((v) => v.y))).toBeGreaterThan(2.8);
    for (const region of ['gathering-house', 'bakehouse']) {
      const edges = campaignLayout(region)!.decor.filter((d) => d.asset === 'roof_edge');
      // The length of both walls, each turned so its beams reach into the room.
      expect(edges.map((d) => d.x).sort((a, b) => a - b)).toEqual(
        [-4.5, -1.5, 1.5, 4.5].flatMap((x) => [x, x]),
      );
      for (const d of edges) {
        const inward = edge.map((v) => v.z * Math.cos(d.rotation ?? 0) * -Math.sign(d.z));
        expect(Math.max(...inward)).toBeGreaterThan(0.55);
        expect(Math.min(...inward)).toBeGreaterThan(-0.2);
      }
    }
    const named = campaignLayout('gathering-house')!.decor.find(
      (d) => d.interactionId === 'beam-note',
    )!;
    const place = neighborhoodPlaces['gathering-house'].find((p) => p.id === 'beam-note')!;
    expect(Math.hypot(named.x - place.x, named.z - place.z)).toBeLessThanOrEqual(2);
  });
});
