import { Curve3 } from '@babylonjs/core/Maths/math.path';
import type { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Material } from '@babylonjs/core/Materials/material';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { CreateTube } from '@babylonjs/core/Meshes/Builders/tubeBuilder';
import type { Scene } from '@babylonjs/core/scene';

/** The line rope takes through each of the points it is let fall over. */
export const fallen = (through: Vector3[]): Vector3[] =>
  Curve3.CreateCatmullRomSpline(through, 5, false).getPoints();

/**
 * A length of rope let fall, in the loops a rope falls in: through each of the points, with no
 * corner at any of them. Drawn straight from one to the next it was a bent wire.
 */
export function looseRope(
  name: string,
  through: Vector3[],
  material: Material,
  scene: Scene,
): Mesh {
  const rope = CreateTube(
    name,
    { path: fallen(through), radius: 0.045, tessellation: 5, cap: 3 },
    scene,
  );
  rope.material = material;
  return rope;
}
