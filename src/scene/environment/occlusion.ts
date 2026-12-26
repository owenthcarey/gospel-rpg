import { Ray } from '@babylonjs/core/Culling/ray';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';

/** The heights on a person, in meters, that scenery must leave clear: waist and face. */
const SEEN = [0.9, 1.6] as const;
/** The same down to the shins, for someone who should be seen whole. */
export const SEEN_WHOLE = [0.3, ...SEEN] as const;

/** Reusable geometry probe; dithered scenery retains its real collision and pick geometry. */
export class ScenerySightline {
  private ray = new Ray(Vector3.Zero(), Vector3.Zero());

  blocks(
    meshes: readonly AbstractMesh[],
    camera: Readonly<Vector3>,
    focus: Readonly<Vector3>,
    heights: readonly number[] = SEEN,
  ): boolean {
    if (
      !Number.isFinite(camera.x) ||
      !Number.isFinite(camera.y) ||
      !Number.isFinite(camera.z) ||
      !Number.isFinite(focus.x) ||
      !Number.isFinite(focus.y) ||
      !Number.isFinite(focus.z)
    )
      return false;
    this.ray.origin.copyFrom(camera);
    for (const height of heights) {
      this.ray.direction.copyFrom(focus);
      this.ray.direction.y += height;
      this.ray.direction.subtractInPlace(camera);
      this.ray.length = this.ray.direction.length();
      if (!Number.isFinite(this.ray.length) || this.ray.length < 0.001) continue;
      this.ray.direction.scaleInPlace(1 / this.ray.length);
      for (const mesh of meshes) {
        if (mesh.isDisposed() || !mesh.isEnabled() || !mesh.isVisible) continue;
        mesh.computeWorldMatrix(true);
        const box = mesh.getBoundingInfo().boundingBox;
        if (!this.ray.intersectsBoxMinMax(box.minimumWorld, box.maximumWorld)) continue;
        // Bounds reject distant scenery cheaply. The final mesh test avoids
        // dissolving rotated scenery whose empty bounding-box corner crosses the view.
        const hit = this.ray.intersectsMesh(mesh, true);
        if (hit.hit && hit.distance < this.ray.length - 0.05) return true;
      }
    }
    return false;
  }

  /**
   * Whether scenery stands in the near part of the shot, well in front of everyone framed:
   * a crown low across the corner of a close conversation shot hides no one, but walls off
   * the view. `inView` says whether a mesh is in the camera's frustum.
   */
  foreground(
    meshes: readonly AbstractMesh[],
    camera: Readonly<Vector3>,
    subjects: readonly Readonly<Vector3>[],
    inView: (mesh: AbstractMesh) => boolean,
  ): boolean {
    const nearest = Math.min(...subjects.map((s) => Vector3.Distance(camera, s)));
    if (!Number.isFinite(nearest)) return false;
    return meshes.some((mesh) => {
      if (mesh.isDisposed() || !mesh.isEnabled() || !mesh.isVisible) return false;
      mesh.computeWorldMatrix(true);
      const sphere = mesh.getBoundingInfo().boundingSphere;
      return (
        Vector3.Distance(camera, sphere.centerWorld) < nearest * FOREGROUND_SHARE && inView(mesh)
      );
    });
  }
}

/** How near the camera, as a share of the way to the nearer person, scenery is foreground. */
export const FOREGROUND_SHARE = 0.6;
