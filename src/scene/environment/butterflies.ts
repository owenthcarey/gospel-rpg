import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import type { Scene } from '@babylonjs/core/scene';
import type { Point } from '../../game/types';

/** No meadow has more than this many; most views hold one or two. */
export const BUTTERFLIES = 6;
/** Meters between any two flowers that keep a butterfly. */
const SPREAD = 6;
/** Whites, clouded yellows and a blue, as on any Galilean hillside in spring. */
const WINGS = ['#f4f1e2', '#efcf55', '#f4f1e2', '#9db6e6', '#efcf55', '#f4f1e2'] as const;
/** Height of a flower head, where a butterfly sits. */
const PERCH = 0.2;

/**
 * Which flowers keep a butterfly: a few that are in the region proper and well apart,
 * taken in an order fixed by where each flower stands. The same flowers every visit.
 */
export function butterflyHomes(
  flowers: readonly Point[],
  near: (p: Point) => boolean,
  count = BUTTERFLIES,
): Point[] {
  const homes: Point[] = [];
  // The scatter runs in rows; shuffling by position spreads the choice across the meadow.
  const shuffled = flowers
    .filter(near)
    .map((flower) => {
      const n = Math.sin(flower.x * 127.1 + flower.z * 311.7) * 43758.5453;
      return { flower, key: n - Math.floor(n) };
    })
    .sort((a, b) => a.key - b.key || a.flower.x - b.flower.x || a.flower.z - b.flower.z);
  for (const { flower } of shuffled) {
    if (homes.length >= count) break;
    if (homes.some((home) => Math.hypot(home.x - flower.x, home.z - flower.z) < SPREAD)) continue;
    homes.push({ x: flower.x, z: flower.z });
  }
  return homes;
}

const smooth = (t: number) => {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
};

export interface ButterflyPose {
  /** Offset from its flower, and height above the ground there. */
  dx: number;
  dz: number;
  height: number;
  heading: number;
  /** How far the wings are raised: 0 lies flat, a quarter turn closes them overhead. */
  lift: number;
  /** 1 while it sits on the flower. */
  settled: number;
}

/**
 * Where butterfly `i` is at `time`: it wanders within a pace or two of its flower, comes
 * down to sit on it for a few seconds with its wings slowly opening and closing, and lifts
 * off again. Pure, so every visit plays alike; `still` is the seated pose Reduce motion holds.
 */
export function butterflyPose(i: number, time: number, still = false): ButterflyPose {
  const a = i * 2.399963;
  if (still) return { dx: 0, dz: 0, height: PERCH, heading: a, lift: 0.7, settled: 1 };
  const cycle = 13 + ((i * 37) % 7);
  const turn = (time + i * 4.1) / cycle;
  const phase = turn - Math.floor(turn);
  // It sits for the last part of each cycle, easing down onto the flower and up off it.
  const settled = smooth((phase - 0.7) / 0.06) - smooth((phase - 0.94) / 0.06);
  // The wandering stops while it sits, so it leaves the way it was heading.
  const t = (Math.floor(turn) * 0.7 + Math.min(phase, 0.7)) * cycle;
  const fx = 0.9 * Math.sin(t * 0.83 + a) + 0.45 * Math.sin(t * 2.1 + 2 * a);
  const fz = 0.9 * Math.cos(t * 0.71 + 1.7 * a) + 0.45 * Math.sin(t * 1.9 + a);
  const vx = 0.9 * 0.83 * Math.cos(t * 0.83 + a) + 0.45 * 2.1 * Math.cos(t * 2.1 + 2 * a);
  const vz = -0.9 * 0.71 * Math.sin(t * 0.71 + 1.7 * a) + 0.45 * 1.9 * Math.cos(t * 1.9 + a);
  const aloft = 0.6 + 0.22 * Math.sin(t * 1.3 + a) + 0.07 * Math.sin(time * 11 + a);
  const beat = 0.75 + 0.7 * Math.sin(time * 28 + i * 1.3);
  const bask = 0.85 + 0.5 * Math.sin(time * 2.2 + i);
  return {
    dx: fx * (1 - settled),
    dz: fz * (1 - settled),
    height: aloft + (PERCH - aloft) * settled,
    heading: Math.atan2(vx, vz),
    lift: beat + (bask - beat) * settled,
    settled,
  };
}

/**
 * Butterflies over the flowers: two thin-instanced wings each, one draw for the whole
 * meadow, lit like everything else. Cosmetic and unsaved; Reduce motion sits them on their
 * flowers.
 */
export class Butterflies {
  readonly mesh: Mesh;
  /** Undrawn spheres that follow each one, so a right-click can find something so small. */
  readonly targets: Mesh[] = [];
  private matrices: Float32Array;
  constructor(
    scene: Scene,
    readonly homes: readonly Point[],
    private ground: (p: Point) => number,
  ) {
    // One right wing in the ground plane, root along the body; the left is its mirror.
    this.mesh = new Mesh('butterflies', scene);
    const data = new VertexData();
    data.positions = [0, 0, 0.04, 0.09, 0, 0.065, 0.1, 0, 0.015, 0.06, 0, -0.05, 0, 0, -0.032];
    data.indices = [0, 1, 2, 0, 2, 3, 0, 3, 4];
    data.normals = [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0];
    data.applyToMesh(this.mesh);
    const material = new StandardMaterial('butterfly-wing', scene);
    // Lit from either side, so they dim with the evening instead of glowing through it.
    material.diffuseColor = Color3.White();
    material.emissiveColor = new Color3(0.2, 0.2, 0.2);
    material.specularColor = Color3.Black();
    material.twoSidedLighting = true;
    material.backFaceCulling = false;
    this.mesh.material = material;
    this.mesh.isPickable = false;
    this.mesh.alwaysSelectAsActiveMesh = true;
    this.matrices = new Float32Array(homes.length * 2 * 16);
    const colors = new Float32Array(homes.length * 2 * 4);
    homes.forEach((_, i) => {
      const color = Color3.FromHexString(WINGS[i % WINGS.length]!);
      for (const wing of [0, 1]) colors.set([color.r, color.g, color.b, 1], (i * 2 + wing) * 4);
      const target = CreateSphere('butterfly-target-' + i, { segments: 2, diameter: 0.6 }, scene);
      target.isVisible = false;
      target.isPickable = false;
      target.metadata = { examine: 'butterfly' };
      this.targets.push(target);
    });
    this.mesh.thinInstanceSetBuffer('matrix', this.matrices, 16, false);
    this.mesh.thinInstanceSetBuffer('color', colors, 4, true);
    this.mesh.setEnabled(homes.length > 0);
    this.tick(0, false);
  }
  get count(): number {
    return this.homes.length;
  }
  // Reused every frame so the butterflies never add garbage.
  private scale = new Vector3();
  private rotation = Quaternion.Identity();
  private position = new Vector3();
  private matrix = Matrix.Identity();
  tick(time: number, reduced: boolean): void {
    const { scale, rotation, position } = this;
    this.homes.forEach((home, i) => {
      const pose = butterflyPose(i, time, reduced);
      const at = { x: home.x + pose.dx, z: home.z + pose.dz };
      position.set(at.x, this.ground(at) + pose.height, at.z);
      this.targets[i]!.position.copyFrom(position);
      for (const side of [1, -1]) {
        scale.set(side * 1.25, 1.25, 1.25);
        // Roll lifts the wing about the body; the mirrored wing lifts the other way.
        Quaternion.RotationYawPitchRollToRef(pose.heading, -0.25, side * pose.lift, rotation);
        Matrix.ComposeToRef(scale, rotation, position, this.matrix).copyToArray(
          this.matrices,
          (i * 2 + (side > 0 ? 0 : 1)) * 16,
        );
      }
    });
    if (this.homes.length) this.mesh.thinInstanceBufferUpdated('matrix');
  }
  dispose(): void {
    for (const target of this.targets) target.dispose();
    this.mesh.material?.dispose();
    this.mesh.dispose();
  }
}
