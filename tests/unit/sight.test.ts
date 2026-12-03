import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { Scene } from '@babylonjs/core/scene';
import { clearSight } from '../../src/scene/sight';

describe('a clear line of sight', () => {
  let engine: NullEngine;
  let scene: Scene;
  beforeEach(() => {
    engine = new NullEngine();
    scene = new Scene(engine);
  });
  afterEach(() => engine.dispose());

  it('is broken only by something that blocks, standing between the eye and the point', () => {
    const eye = new Vector3(0, 6, -8);
    const point = new Vector3(0, 0.8, 4);
    const wall = CreateBox('wall', { width: 4, height: 5, depth: 0.5 }, scene);
    // As all scenery has: without a material a pick falls back to the bounding box alone.
    wall.material = new StandardMaterial('wall', scene);
    wall.position.set(0, 2.5, 0);
    wall.computeWorldMatrix(true);
    const all = () => true;
    expect(clearSight(scene, eye, point, all)).toBe(false);
    // What does not count as blocking hides nothing.
    expect(clearSight(scene, eye, point, (mesh) => mesh !== wall)).toBe(true);
    // Beside the wall, and in front of it, the view is open.
    expect(clearSight(scene, eye, new Vector3(6, 0.8, 4), all)).toBe(true);
    expect(clearSight(scene, eye, new Vector3(0, 0.8, -3), all)).toBe(true);
    // Something beyond the point is behind it, not in the way.
    wall.position.set(0, 2.5, 9);
    wall.computeWorldMatrix(true);
    expect(clearSight(scene, eye, point, all)).toBe(true);
  });

  it('never lets what stands at the point hide itself', () => {
    const eye = new Vector3(0, 6, -8);
    const point = new Vector3(0, 0.5, 4);
    const body = CreateBox('body', { size: 0.5 }, scene);
    body.material = new StandardMaterial('body', scene);
    body.position.copyFrom(point);
    body.computeWorldMatrix(true);
    expect(clearSight(scene, eye, point, () => true)).toBe(true);
    expect(clearSight(scene, point, point, () => true)).toBe(true);
    // Something larger standing there does hide what is behind its near face.
    body.scaling.setAll(6);
    body.computeWorldMatrix(true);
    expect(clearSight(scene, eye, point, () => true)).toBe(false);
  });
});
