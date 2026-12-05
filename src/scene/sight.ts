import { Ray } from '@babylonjs/core/Culling/ray';
import type { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Scene } from '@babylonjs/core/scene';

/** Meters short of the point the look stops, so what stands at the point never hides itself. */
const SHORT = 0.4;

/** Whether nothing that `blocks` stands between an eye and a point in the scene. */
export function clearSight(
  scene: Scene,
  eye: Vector3,
  point: Vector3,
  blocks: (mesh: AbstractMesh) => boolean,
): boolean {
  const along = point.subtract(eye);
  const length = along.length();
  if (length <= SHORT) return true;
  const hit = scene.pickWithRay(new Ray(eye, along.scale(1 / length), length - SHORT), blocks);
  return !hit?.hit;
}
