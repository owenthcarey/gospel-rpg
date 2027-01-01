import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import { compositionArea, type ReadingRect } from '../../game/presence';

export interface CameraPose {
  target: Vector3;
  alpha: number;
  beta: number;
  radius: number;
}
export function cameraPose(camera: ArcRotateCamera): CameraPose {
  return {
    target: camera.target.clone(),
    alpha: camera.alpha,
    beta: camera.beta,
    radius: camera.radius,
  };
}
/** Fit a subject sphere into the actual unoccluded part of a full-canvas camera. */
export function frameSubject(
  camera: ArcRotateCamera,
  width: number,
  height: number,
  center: Vector3,
  extent: number,
  alpha: number,
  beta: number,
  panel?: ReadingRect,
): CameraPose {
  const area = compositionArea(width, height, panel);
  const tangent = Math.tan(camera.fov / 2);
  const aspect = width / Math.max(1, height);
  const available = Math.min(
    ((area.right - area.left) / Math.max(1, width)) * aspect,
    (area.bottom - area.top) / Math.max(1, height),
  );
  const radius = Math.max(4, (extent * 1.18) / Math.max(0.05, tangent * available));
  const right = new Vector3(-Math.sin(alpha), 0, Math.cos(alpha));
  const up = new Vector3(
    -Math.cos(alpha) * Math.cos(beta),
    Math.sin(beta),
    -Math.sin(alpha) * Math.cos(beta),
  );
  const nx = (area.left + area.right) / width - 1;
  const ny = 1 - (area.top + area.bottom) / height;
  const target = center
    .subtract(right.scale(nx * radius * tangent * aspect))
    .subtract(up.scale(ny * radius * tangent));
  return { target, alpha, beta, radius };
}
/** Something a close look must leave in sight: its foot, and how tall it stands. */
export interface Seen {
  foot: Readonly<Vector3>;
  tall: number;
}
/**
 * How far up the screen, as a share of its height, a view must slide for a panel to leave the
 * traveler and what they look at in sight. The place is let go when the two do not fit
 * between the title bar and the panel; when even the traveler does not, the view stays put.
 */
export function liftClear(
  pose: CameraPose,
  fov: number,
  width: number,
  height: number,
  traveler: Seen,
  place: Seen | undefined,
  panel: ReadingRect,
): number {
  const { target, alpha, beta, radius } = pose;
  const out = new Vector3(
    Math.cos(alpha) * Math.sin(beta),
    Math.cos(beta),
    Math.sin(alpha) * Math.sin(beta),
  );
  const right = new Vector3(-Math.sin(alpha), 0, Math.cos(alpha));
  const up = new Vector3(
    -Math.cos(alpha) * Math.cos(beta),
    Math.sin(beta),
    -Math.sin(alpha) * Math.cos(beta),
  );
  const slope = Math.tan(fov / 2),
    // Enough for a name hung under what it names.
    margin = Math.min(36, width * 0.05),
    ceiling = Math.min(86, height * 0.13);
  // Down the screen and across it, as shares, and how much of a slide the point's distance leaves.
  const project = (point: Vector3) => {
    const from = point.subtract(target),
      depth = Math.max(0.1, radius - Vector3.Dot(from, out));
    return {
      x: 0.5 + (Vector3.Dot(from, right) * height) / (2 * depth * slope * width),
      y: 0.5 - Vector3.Dot(from, up) / (2 * depth * slope),
      gain: radius / depth,
    };
  };
  const need = ({ foot }: Seen) => {
    const at = project(foot as Vector3);
    if (at.x * width < panel.left - margin || at.x * width > panel.right + margin) return 0;
    return Math.max(0, (at.y - (panel.top - margin) / height) / at.gain);
  };
  const room = ({ foot, tall }: Seen) => {
    const at = project(foot.add(new Vector3(0, tall, 0)));
    return (at.y - ceiling / height) / at.gain;
  };
  const own = need(traveler);
  if (own > room(traveler)) return 0;
  const both = place ? Math.max(own, need(place)) : own;
  return both <= Math.min(room(traveler), place ? room(place) : Infinity) ? both : own;
}
export function applyCameraPose(camera: ArcRotateCamera, pose: CameraPose): void {
  camera.alpha = pose.alpha;
  camera.beta = pose.beta;
  camera.radius = pose.radius;
  camera.target.copyFrom(pose.target);
}
