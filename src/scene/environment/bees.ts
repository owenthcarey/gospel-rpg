import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import type { Scene } from '@babylonjs/core/scene';
import type { Point } from '../../game/types';

/** Bees about one stack of hives: enough to see it is lived in, few enough to count. */
export const BEES = 8;
/**
 * The doors of the `beehive` model, one in each lid: how far across the stack from its
 * middle and how high from the ground, in meters at the model's own size. They are set in
 * `beehive()` in tools/blender/crops.py; move one and move the other.
 */
export const HIVE_DOORS: readonly (readonly [across: number, height: number])[] = [
  [-0.38, 0.3],
  [0, 0.29],
  [0.38, 0.3],
  [-0.18, 0.61],
  [0.19, 0.61],
];
/** How far in front of the stack's middle the lids stand. */
export const HIVE_FRONT = 0.37;
/** The air the bees keep to: this far out from the lids, to either side, and this high. */
export const BEE_RANGE = { out: 1.25, across: 1.05, low: 0.2, high: 1.5 } as const;

const smooth = (t: number) => {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
};

export interface BeePose {
  /** Meters to the right of the stack's middle, as one stands facing its lids. */
  across: number;
  /** Meters out in front of the stack's middle. */
  out: number;
  /** Meters above the ground the stack stands on. */
  height: number;
  /** Which way it points, as a turn from straight out toward the right. */
  heading: number;
  /** 1 while it is on the lid at its door. */
  home: number;
}

/**
 * Where bee `i` is at `time`: it loops about in the air before the lids, and every so often
 * comes in to its own door, stays a moment and goes out again. Pure, so every visit plays
 * alike; `still` is the pose Reduce motion holds, each bee on a lid beside its door.
 */
export function beePose(i: number, time: number, still = false): BeePose {
  const a = i * 2.399963;
  const [doorAcross, doorHeight] = HIVE_DOORS[i % HIVE_DOORS.length]!;
  // Two bees share most doors; the second lands a little to one side of the first.
  const door = {
    across: doorAcross + (i >= HIVE_DOORS.length ? 0.07 : -0.02),
    out: HIVE_FRONT + 0.012,
    height: doorHeight + 0.05,
  };
  if (still) return { ...door, heading: Math.PI + (i % 2 ? 0.5 : -0.4), home: 1 };
  const cycle = 7 + ((i * 29) % 6);
  const turn = (time + i * 2.7) / cycle;
  const phase = turn - Math.floor(turn);
  // It is at its door for the last part of each cycle, easing in to it and out from it.
  const home = smooth((phase - 0.74) / 0.1) - smooth((phase - 0.92) / 0.08);
  // Its wandering stops while it is home, so it sets off again from where it broke off.
  const t = (Math.floor(turn) * 0.74 + Math.min(phase, 0.74)) * cycle;
  const fa = 0.62 * Math.sin(t * 1.9 + a) + 0.3 * Math.sin(t * 4.3 + 2 * a);
  // Never nearer than the lids themselves: a bee does not fly through its hive.
  const fo = 0.8 + 0.32 * Math.sin(t * 1.4 + 1.7 * a) + 0.1 * Math.sin(t * 3.7 + a);
  const fh =
    0.78 +
    0.34 * Math.sin(t * 1.1 + 3 * a) +
    0.12 * Math.sin(t * 5.1 + a) +
    0.03 * Math.sin(time * 31 + a);
  const va = 0.62 * 1.9 * Math.cos(t * 1.9 + a) + 0.3 * 4.3 * Math.cos(t * 4.3 + 2 * a);
  const vo = 0.32 * 1.4 * Math.cos(t * 1.4 + 1.7 * a) + 0.1 * 3.7 * Math.cos(t * 3.7 + a);
  const aloft = Math.atan2(va, vo);
  // Coming in, it turns to face its door; going out, it leaves the way it was heading.
  const heading = aloft + (Math.PI - aloft) * home;
  return {
    across: fa + (door.across - fa) * home,
    out: fo + (door.out - fo) * home,
    height: fh + (door.height - fh) * home,
    heading,
    home,
  };
}

/**
 * Where a pose is on the ground, for a stack at `hive`. Unturned, the model's lids face +Z
 * as a house's door does, so a stack is turned half round to face the south.
 */
export function beePlace(
  hive: Point & { rotation?: number; scale?: number },
  pose: Pick<BeePose, 'across' | 'out'>,
): Point {
  const turn = hive.rotation ?? 0;
  const size = hive.scale ?? 1;
  const fx = Math.sin(turn),
    fz = Math.cos(turn);
  return {
    x: hive.x + (fx * pose.out + fz * pose.across) * size,
    z: hive.z + (fz * pose.out - fx * pose.across) * size,
  };
}

/**
 * Bees at a stack of hives: one small dark body each, drawn as thin instances in one draw
 * for the whole stack. Cosmetic and unsaved; Reduce motion sits them on the lids.
 */
export class Bees {
  readonly mesh: Mesh;
  /** One matrix for each bee, as it was last drawn. */
  readonly matrices: Float32Array;
  constructor(
    scene: Scene,
    readonly hive: Point & { rotation?: number; scale?: number },
    private floor: number,
    readonly count = BEES,
  ) {
    // A body the length of a thumb joint, as two crossed slivers so it shows from any side.
    this.mesh = new Mesh('bees', scene);
    const data = new VertexData();
    const l = 0.045,
      w = 0.028;
    data.positions = [0, 0, l, w, 0, 0, 0, 0, -l, -w, 0, 0, 0, w, 0, 0, -w, 0];
    data.indices = [0, 1, 2, 0, 2, 3, 0, 4, 2, 0, 2, 5];
    data.normals = [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0];
    data.applyToMesh(this.mesh);
    const material = new StandardMaterial('bee-body', scene);
    material.diffuseColor = Color3.White();
    material.emissiveColor = new Color3(0.08, 0.06, 0.02);
    material.specularColor = Color3.Black();
    material.twoSidedLighting = true;
    material.backFaceCulling = false;
    this.mesh.material = material;
    this.mesh.isPickable = false;
    this.mesh.alwaysSelectAsActiveMesh = true;
    this.matrices = new Float32Array(count * 16);
    const colors = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      // Dark, with one in three showing its amber bands.
      const color = Color3.FromHexString(i % 3 ? '#2b1d0b' : '#a8741a');
      colors.set([color.r, color.g, color.b, 1], i * 4);
    }
    this.mesh.thinInstanceSetBuffer('matrix', this.matrices, 16, false);
    this.mesh.thinInstanceSetBuffer('color', colors, 4, true);
    this.tick(0, false);
  }
  // Reused every frame so the bees never add garbage.
  private scale = new Vector3();
  private rotation = Quaternion.Identity();
  private position = new Vector3();
  private matrix = Matrix.Identity();
  tick(time: number, reduced: boolean): void {
    const { scale, rotation, position, hive } = this;
    const size = hive.scale ?? 1;
    // Straight out from the lids, as a heading in the world.
    const outward = hive.rotation ?? 0;
    for (let i = 0; i < this.count; i++) {
      const pose = beePose(i, time, reduced);
      const at = beePlace(hive, pose);
      position.set(at.x, this.floor + pose.height * size, at.z);
      scale.setAll(1.3);
      Quaternion.RotationYawPitchRollToRef(outward + pose.heading, 0, 0, rotation);
      Matrix.ComposeToRef(scale, rotation, position, this.matrix).copyToArray(
        this.matrices,
        i * 16,
      );
    }
    this.mesh.thinInstanceBufferUpdated('matrix');
  }
  dispose(): void {
    this.mesh.material?.dispose();
    this.mesh.dispose();
  }
}
