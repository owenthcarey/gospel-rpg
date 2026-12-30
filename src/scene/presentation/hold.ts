import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';

/** The boat model's gunwale, from the stern round by one side to the stem and back by the other. */
const GUNWALE: readonly (readonly [number, number])[] = [
  [0, 2],
  [0.64, 1.15],
  [0.73, -0.9],
  [0.4, -1.65],
  [0, -1.94],
  [-0.4, -1.65],
  [-0.73, -0.9],
  [-0.64, 1.15],
];
const RAIL = 0.66;

/** What is drawn after everything solid: the unseen lids of the hulls, then the lake, then the sky. */
export const DRAWN = { solid: 0, lid: 1, lake: 2, sky: 3 } as const;
const order = new WeakMap<AbstractMesh, number>();
export const drawnAt = (mesh: AbstractMesh): number => order.get(mesh) ?? DRAWN.solid;
export const drawAt = (mesh: AbstractMesh, when: number): void => {
  order.set(mesh, when);
};

/**
 * Keeps the lake out of a hull that rides deep enough for its floor to lie under the surface. The
 * lid closes the hull at its gunwale, unseen: what is aboard has been drawn before it, and the
 * water, drawn after it, is hidden wherever it lies behind it.
 */
export function dryHold(hull: TransformNode, water: AbstractMesh): Mesh {
  const lid = new Mesh(hull.name + '-hold', hull.getScene());
  const data = new VertexData();
  data.positions = GUNWALE.flatMap(([x, z]) => [x, RAIL, z]);
  data.indices = GUNWALE.slice(2).flatMap((_, i) => [0, i + 1, i + 2]);
  data.normals = GUNWALE.flatMap(() => [0, 1, 0]);
  data.applyToMesh(lid);
  const unseen = new StandardMaterial(lid.name, hull.getScene());
  unseen.disableColorWrite = true;
  unseen.disableLighting = true;
  unseen.backFaceCulling = false;
  lid.material = unseen;
  lid.parent = hull;
  lid.isPickable = false;
  drawAt(lid, DRAWN.lid);
  drawAt(water, DRAWN.lake);
  return lid;
}
