import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';

/**
 * A part of a room that gives way so the camera can look in: a wall it stands behind, or the
 * broken edge of the roof bedded in that wall's top.
 */
export interface Cutaway {
  node: TransformNode;
  kind: 'wall' | 'edge';
  /** A doorway's lintel and the walling over it. */
  head?: AbstractMesh;
  /** The share of its height it keeps when it is cut down. */
  low: number;
}

/** How much of a wall is left standing, to look in over. */
const CUT = 0.22;

export function cutaway(node: TransformNode, kind: Cutaway['kind']): Cutaway {
  const head = node.getChildMeshes().find((mesh) => mesh.name.endsWith(':doorway_head'));
  // A doorway's jambs stop under its lintel, 2.5 m up between walls of 3 m: cut down, they
  // keep a larger share, and stand level with the walls beside them.
  return { node, kind, head, low: head ? (CUT * 3) / 2.5 : CUT };
}

/** Cuts down the walls toward the camera, retaining a readable outline. */
export function standCutaway(
  { node, kind, head, low }: Cutaway,
  alpha: number,
  elapsed: number,
  reducedMotion: boolean,
): void {
  const towardCamera = node.position.x * Math.cos(alpha) + node.position.z * Math.sin(alpha) > 1;
  const target = towardCamera ? low : 1;
  node.scaling.y = reducedMotion
    ? target
    : node.scaling.y + (target - node.scaling.y) * (1 - Math.exp(-Math.min(elapsed, 0.1) * 9));
  // The lintel goes as its wall comes down: at knee height it lay across the way out, which
  // read as unbroken wall.
  head?.setEnabled(node.scaling.y > 0.75);
  // Beam ends squashed to knee height would lie across the cut wall: they go with the first of it.
  if (kind === 'edge') node.setEnabled(node.scaling.y > 0.97);
}
