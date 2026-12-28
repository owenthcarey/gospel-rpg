import { Constants } from '@babylonjs/core/Engines/constants';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import type { Scene } from '@babylonjs/core/scene';
import type { Point } from '../../game/types';

/** Tongues of flame in one fire: three broad orange ones round two tall yellow ones. */
export const FLAMES = 5;
/** Meters the fire's light reaches along the ground. */
export const GLOW_REACH = 2.6;
const OUTER = '#f0801a';
const INNER = '#ffd45c';

export interface FlamePose {
  /** Offset from the middle of the fire. */
  dx: number;
  dz: number;
  /** Meters tall and across at the foot. */
  height: number;
  width: number;
  /** Which way it faces, and how far its tip leans that way, in radians. */
  turn: number;
  lean: number;
}

/**
 * Tongue `i` of a fire at `time`. Each licks up and sinks on two rhythms of its own and
 * sways a little, so the fire never repeats in step; `still` is the pose Reduce motion holds.
 * Pure, so every visit burns alike.
 */
export function flamePose(i: number, time: number, still = false): FlamePose {
  const inner = i >= 3;
  const a = i * 2.399963;
  const t = still ? 0 : time;
  const quick = Math.sin(t * (7.3 + i * 1.1) + a * 3);
  const slow = Math.sin(t * (2.1 + i * 0.37) + a);
  const lick = still ? 0.9 : 0.86 + 0.16 * quick + 0.12 * slow;
  const ring = inner ? 0.035 : 0.13;
  return {
    dx: Math.cos(a) * ring,
    dz: Math.sin(a) * ring,
    height: (inner ? 0.62 : 0.46) * lick,
    width: (inner ? 0.15 : 0.24) * (1.08 - 0.1 * quick),
    turn: a + (still ? 0 : 0.5 * Math.sin(t * 1.3 + i)),
    lean: still ? 0 : 0.16 * Math.sin(t * (3.1 + i * 0.6) + a * 2),
  };
}

/** How a fire differs from the driftwood fire on the shore, which is the default. */
export interface FireShape {
  /** How large it burns beside the shore fire, which is 1. */
  size?: number;
  /** Meters its light reaches along the ground. */
  reach?: number;
  /** Height of the surface its light falls on; the fire's own foot unless given. */
  floor?: number;
  /** The heading it faces, for a fire that has a front. */
  facing?: number;
  /** Meters its pool of light is thrown before it along `facing`, clear of what holds it. */
  thrown?: number;
  /**
   * For a fire seen through an oven's mouth: its tongues are drawn flat across the opening
   * it faces, as the classic games paint a fire onto a wall.
   */
  flat?: boolean;
}

/** Where tongue `i` stands across an oven's mouth: three orange behind, two yellow before. */
export function mouthOffset(i: number): { across: number; out: number } {
  return i >= 3
    ? { across: (i - 3.5) * 0.26, out: 0.003 * (i + 1) + 0.001 }
    : { across: (i - 1) * 0.3, out: 0.003 * (i + 1) };
}

interface Turned {
  x: number;
  z: number;
  rotation?: number;
}
/** The point `ahead` meters in front of a prop: every kit model fronts the same way. */
const before = (prop: Turned, ahead: number): Point => ({
  x: prop.x + Math.sin(prop.rotation ?? 0) * ahead,
  z: prop.z + Math.cos(prop.rotation ?? 0) * ahead,
});
/** Where an oven's mouth is: on the face of the clay, 0.815 m from its middle. */
export const ovenMouth = (oven: Turned): Point => before(oven, 0.815);
/** Where a lamp's wick is: at the end of its nozzle, 0.115 m from the middle of the stand. */
export const lampWick = (lamp: Turned): Point => before(lamp, 0.115);

/** How brightly the fire lights the ground at `time`, 0–1: it wavers but never goes dark. */
export function glowStrength(time: number, still = false): number {
  if (still) return 0.82;
  return (
    0.8 +
    0.1 * Math.sin(time * 6.1) +
    0.06 * Math.sin(time * 14.3 + 1) +
    0.04 * Math.sin(time * 2.3)
  );
}

/**
 * A burning fire over a ring of stones: opaque faceted flames, as the classic games draw
 * them, and a warm wavering light on the ground round it. One thin-instanced submission for
 * the flames and one for the light; unlit, so it burns through the evening. Cosmetic; Reduce
 * motion holds it.
 */
export class Fire {
  readonly flames: Mesh;
  readonly glow: Mesh;
  /** Where each tongue stands this frame, sixteen numbers apiece. */
  readonly matrices = new Float32Array(FLAMES * 16);
  constructor(
    scene: Scene,
    readonly at: Point,
    private y: number,
    private shape: FireShape = {},
  ) {
    const reach = shape.reach ?? GLOW_REACH;
    // One tongue: a square foot drawn in to a point, a unit tall.
    this.flames = new Mesh('fire-flames', scene);
    const tongue = new VertexData();
    tongue.positions = [-0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 0, 0.5, -0.5, 0, 0.5, 0, 1, 0];
    tongue.indices = [0, 4, 1, 1, 4, 2, 2, 4, 3, 3, 4, 0];
    tongue.applyToMesh(this.flames);
    const flame = new StandardMaterial('fire-flame', scene);
    flame.disableLighting = true;
    flame.emissiveColor = Color3.White();
    flame.backFaceCulling = false;
    this.flames.material = flame;
    this.flames.isPickable = false;
    this.flames.alwaysSelectAsActiveMesh = true;
    const colors = new Float32Array(FLAMES * 4);
    for (let i = 0; i < FLAMES; i++) {
      const color = Color3.FromHexString(i >= 3 ? INNER : OUTER);
      colors.set([color.r, color.g, color.b, 1], i * 4);
    }
    this.flames.thinInstanceSetBuffer('matrix', this.matrices, 16, false);
    this.flames.thinInstanceSetBuffer('color', colors, 4, true);

    // The light on the ground: a fan that is warm in the middle and nothing at its rim.
    this.glow = new Mesh('fire-glow', scene);
    const rim = 14;
    const positions = [0, 0, 0];
    const tints = [1, 0.56, 0.2, 0.34];
    const indices: number[] = [];
    for (let i = 0; i < rim; i++) {
      const a = (i / rim) * Math.PI * 2;
      positions.push(Math.cos(a) * reach, 0, Math.sin(a) * reach);
      tints.push(1, 0.5, 0.16, 0);
      indices.push(0, 1 + ((i + 1) % rim), 1 + i);
    }
    const fan = new VertexData();
    fan.positions = positions;
    fan.colors = tints;
    fan.indices = indices;
    fan.applyToMesh(this.glow);
    const light = new StandardMaterial('fire-glow', scene);
    light.disableLighting = true;
    light.emissiveColor = Color3.White();
    light.backFaceCulling = false;
    light.alphaMode = Constants.ALPHA_ADD;
    light.disableDepthWrite = true;
    light.zOffset = -2;
    this.glow.material = light;
    this.glow.hasVertexAlpha = true;
    this.glow.isPickable = false;
    // An oven or a lamp in a corner throws its light before it, not under it or through a wall.
    const thrown = shape.thrown ?? 0;
    this.glow.position.set(
      at.x + Math.sin(shape.facing ?? 0) * thrown,
      (shape.floor ?? y) + 0.03,
      at.z + Math.cos(shape.facing ?? 0) * thrown,
    );
    this.tick(0, false);
  }
  // Reused every frame so the fire never adds garbage.
  private scale = new Vector3();
  private rotation = Quaternion.Identity();
  private position = new Vector3();
  private matrix = Matrix.Identity();
  tick(time: number, reduced: boolean): void {
    const { size = 1, facing = 0, flat } = this.shape;
    for (let i = 0; i < FLAMES; i++) {
      const pose = flamePose(i, time, reduced);
      if (!flat) {
        this.scale.set(pose.width * size, pose.height * size, pose.width * size);
        Quaternion.RotationYawPitchRollToRef(pose.turn, pose.lean, 0, this.rotation);
        this.position.set(
          this.at.x + pose.dx * size,
          this.y + 0.07 * size,
          this.at.z + pose.dz * size,
        );
      } else {
        // Flat against the opening: no depth to speak of, swaying only from side to side.
        const { across, out } = mouthOffset(i);
        this.scale.set(pose.width * size, pose.height * size, 0.004);
        Quaternion.RotationYawPitchRollToRef(facing, 0, pose.lean, this.rotation);
        this.position.set(
          this.at.x + Math.cos(facing) * across * size + Math.sin(facing) * out,
          this.y,
          this.at.z - Math.sin(facing) * across * size + Math.cos(facing) * out,
        );
      }
      Matrix.ComposeToRef(this.scale, this.rotation, this.position, this.matrix).copyToArray(
        this.matrices,
        i * 16,
      );
    }
    this.flames.thinInstanceBufferUpdated('matrix');
    this.glow.visibility = glowStrength(time, reduced);
  }
  dispose(): void {
    for (const mesh of [this.flames, this.glow]) {
      mesh.material?.dispose();
      mesh.dispose();
    }
  }
}

/** The flame on a clay lamp's stand, whose foot is at height `y`. */
export function lampFire(scene: Scene, lamp: Turned, y: number): Fire {
  return new Fire(scene, lampWick(lamp), y + 1.03, {
    size: 0.22,
    reach: 1.45,
    floor: y,
    facing: lamp.rotation ?? 0,
    thrown: 0.9,
  });
}
