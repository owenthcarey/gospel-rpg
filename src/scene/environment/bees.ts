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
 * middle, to the right as one stands facing the lids, and how high from the ground, in
 * meters at the model's own size. They are set in `beehive()` in tools/blender/crops.py;
 * move one and move the other.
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
/** The nearest a bee on the wing comes to the stack's middle: clear of the thatch's eaves. */
export const BEE_NEAR = 0.5;
/** How fast a bee comes about, in radians a second: quick, and never in a single frame. */
export const BEE_TURN = 10;

const smooth = (t: number) => {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
};
/** An angle as the turn nearest to none: within half a turn either way. */
const nearest = (angle: number) => angle - 2 * Math.PI * Math.round(angle / (2 * Math.PI));

/** `from` turned toward `to` the short way round, by no more than `most`. */
export function turnToward(from: number, to: number, most: number): number {
  const turn = nearest(to - from);
  return Math.abs(turn) <= most ? to : from + Math.sign(turn) * most;
}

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
  // Never nearer than the eaves of the thatch: a bee does not fly through its hive.
  const fo = BEE_NEAR + 0.34 + 0.26 * Math.sin(t * 1.4 + 1.7 * a) + 0.08 * Math.sin(t * 3.7 + a);
  const fh =
    0.78 +
    0.34 * Math.sin(t * 1.1 + 3 * a) +
    0.12 * Math.sin(t * 5.1 + a) +
    0.03 * Math.sin(time * 31 + a);
  const va = 0.62 * 1.9 * Math.cos(t * 1.9 + a) + 0.3 * 4.3 * Math.cos(t * 4.3 + 2 * a);
  const vo = 0.26 * 1.4 * Math.cos(t * 1.4 + 1.7 * a) + 0.08 * 3.7 * Math.cos(t * 3.7 + a);
  const aloft = Math.atan2(va, vo);
  // Coming in, it turns to face its door the short way round; going out, it leaves the
  // way it was heading.
  const heading = aloft + nearest(Math.PI - aloft) * home;
  // It comes down to the height of its door first and in under the eaves last, and leaves
  // the same way, so it never cuts through the thatch that overhangs the lids.
  const level = 1 - (1 - home) ** 3;
  const close = home ** 3;
  return {
    across: fa + (door.across - fa) * home,
    out: fo + (door.out - fo) * close,
    height: fh + (door.height - fh) * level,
    heading,
    home,
  };
}

/**
 * Where a pose is on the ground, for a stack at `hive`. Unturned, the model's lids face +Z
 * as a house's door does, so a stack is turned half round to face the south; and whoever
 * stands facing them has the game's -X on the right hand.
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
    x: hive.x + (fx * pose.out - fz * pose.across) * size,
    z: hive.z + (fz * pose.out + fx * pose.across) * size,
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
    this.headings = new Float32Array(count);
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
  /** Which way each bee points in the world, as it was last drawn. */
  private headings: Float32Array;
  private drawn?: number;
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
    // A bee's course reverses in an instant wherever its flight slows to nothing, so each
    // body comes about at a bee's pace instead; after a pause or a held frame it is put
    // straight where it belongs.
    const passed = this.drawn === undefined ? -1 : time - this.drawn;
    const most = reduced || passed < 0 || passed > 0.25 ? Infinity : BEE_TURN * passed;
    this.drawn = reduced ? undefined : time;
    for (let i = 0; i < this.count; i++) {
      const pose = beePose(i, time, reduced);
      const at = beePlace(hive, pose);
      position.set(at.x, this.floor + pose.height * size, at.z);
      scale.setAll(1.3);
      // A pose turns toward the right of whoever faces the lids, which is the game's -X.
      const heading = nearest(turnToward(this.headings[i]!, outward - pose.heading, most));
      this.headings[i] = heading;
      Quaternion.RotationYawPitchRollToRef(heading, 0, 0, rotation);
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
