import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Actor } from '../actors/actor';

/** Position at the exported forearm tip, including the currently sampled rig pose. */
export function handGrip(actor: Actor, side: 'left' | 'right', space: TransformNode): Vector3 {
  const hand = actor.model.socket('forearm_' + side);
  const world = Vector3.TransformCoordinates(new Vector3(0, 0.2, 0), hand.computeWorldMatrix(true));
  return Vector3.TransformCoordinates(world, Matrix.Invert(space.computeWorldMatrix(true)));
}
/** Keep the imported oar's handle at the hand while rotating its blade. */
export function fitOar(oar: TransformNode, grip: Vector3, yaw: number, pitch: number): void {
  oar.rotation.set(pitch, yaw, 0);
  const handle = Vector3.TransformCoordinates(
    new Vector3(0, 0, -1.05),
    Matrix.RotationYawPitchRoll(yaw, pitch, 0),
  );
  oar.position.copyFrom(grip.subtract(handle));
}
/**
 * An oar on one side of a hull (-1 or 1 along its x), part way through its round, 0 to 1, in time
 * with the `Row` clip's hands. The hand on that side holds it, and the blade answers it as a lever
 * does, aft as he draws the grip forward; it goes round, astern through the water and ahead again
 * through the air. `faces` is the way the rower looks along the hull's z and `goes` the way the
 * hull travels, `beat` how full the stroke is, and `trail` how far toward -z the oar is held.
 */
export function pullOar(
  oar: TransformNode,
  rower: Actor,
  hull: TransformNode,
  side: number,
  round: number,
  { faces, goes, beat = 1, trail = 0 }: Pull,
): void {
  const turn = round * Math.PI * 2;
  // The hands rise and fall as they go round, by themselves tipping the blade along one line.
  const dip = Math.cos(turn) * 0.045 * -faces * goes - Math.sin(turn) * 0.035;
  fitOar(
    oar,
    handGrip(rower, side * -faces > 0 ? 'right' : 'left', hull),
    side * (Math.PI / 2 + trail + Math.sin(turn) * 0.16 * -faces * beat),
    0.3 + dip * beat,
  );
}
interface Pull {
  faces: 1 | -1;
  goes: 1 | -1;
  beat?: number;
  trail?: number;
}
