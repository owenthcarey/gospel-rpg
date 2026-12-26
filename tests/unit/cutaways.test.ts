import { afterEach, describe, expect, it } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { cutaway, standCutaway } from '../../src/scene/presentation/cutaways';
import { modelVertices } from '../helpers/glb';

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
});
