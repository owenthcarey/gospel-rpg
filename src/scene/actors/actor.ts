import type { AnimationGroup } from '@babylonjs/core/Animations/animationGroup';
import { strideRate } from '../../game/run';

/** Radians the upper body leans forward at full running pace. */
const RUN_LEAN = 0.2;
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Space } from '@babylonjs/core/Maths/math.axis';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Scene } from '@babylonjs/core/scene';
import type { ActorClip } from '../../content/assets';
import type { Point } from '../../game/types';
import { distance } from '../../game/pathfinding';
import type { Model } from '../assets';
import { angleDelta, comeRound, turnToward } from '../../game/presence';
import {
  StationaryFeet,
  type FootSupportOptions,
  type FootSupportContinuation,
} from './stationary-feet';
import { LocomotionClearance, type ActorGround } from './locomotion-clearance';
import { requireSupportedFootPair, footSide } from './foot-geometry';

/** Seconds one clip gives way to another in ordinary movement. */
const BLEND = 0.16;
/** A single dialogue owns these samples; unrelated Actor samples revoke retained blends. */
export interface ConversationPoseScope {
  readonly active: boolean;
  sample(name: ActorClip, dt: number, still?: boolean): void;
  /** Undefined keeps the existing unsupported-pose fallback; false is an invalid/consumed scope. */
  restore(
    heading: number,
    locomotion?: ReturnType<LocomotionClearance['bookmark']>,
  ): boolean | undefined;
  release(): void;
}

/** What is stood, sat or worked at over and over, with no beginning to be seen. */
const GOES_ROUND = new Set<ActorClip>(['Idle', 'Listen', 'Sit', 'BenchSit', 'Wash', 'Haul']);
/**
 * Drawn as one held pose. Those who sat or knelt were as still as the bench, among people standing
 * who breathe and look about. Those who lie are left so unless
 * they are said to be alive: one of them lies on a bier.
 */
const HELD_POSES = new Set<ActorClip>(['Sit', 'BenchSit', 'Kneel']);
/** Seconds to a breath, and how far it moves the body and head, as in the standing pose. */
const BREATH = { seconds: 3, body: 0.014, head: 0.012, glance: 0.035 };
/** Coming round where he stands: radians per second at the most, and seconds to come to that. */
const TURNS = { pace: 6, gathers: 0.2 };
/**
 * The steps he does it in: radians to each, radians per second for a full one, seconds to come
 * to that and leave off, and how far the thigh and the shin bend.
 */
const STEPS = { each: 0.9, full: 2, settles: 0.15, thigh: 0.45, shin: 0.48 };
/** Meters a second at which those who walk a way of their own go. */
const STROLLS = 1.35;
/** Seconds in which someone comes to that, and in which he slows to a stand. */
const STEP_OFF = 0.3;
/** The walks with something in the hands, stood still in at their first frame. */
const LADEN: ReadonlySet<string> = new Set(['Carry', 'MatCarry']);
/** The clips in which someone goes from place to place. */
export const ON_FOOT: ReadonlySet<string> = new Set(['Walk', 'Carry', 'MatCarry']);
const SEATED: ReadonlySet<string> = new Set(['Sit', 'BenchSit', 'Row', 'Kneel', 'Recline']);
/** A share of a pose for the n-th of a company to begin it at, far from the few before him. */
export const ownMoment = (n: number): number => (n * 0.618034) % 1;

/** Every actor not yet disposed, so a shot can see who stands about. */
const LIVE = new Set<Actor>();

/** The actors standing in a scene now: shown, and not disposed. */
export function actorsIn(scene: Scene): Actor[] {
  return [...LIVE].filter(
    (actor) =>
      actor.root.getScene() === scene && !actor.root.isDisposed() && actor.root.isEnabled(),
  );
}

/** Samples Blender clips using simulation time; no Babylon auto-animation clock. */
export class Actor {
  readonly root: TransformNode;
  private clips = new Map<ActorClip, AnimationGroup>();
  private current?: AnimationGroup;
  private currentName?: ActorClip;
  private elapsed = 0;
  private ordinarySample = false;
  private conversationPose?: { group?: AnimationGroup; release: () => void };
  private route: Point[] = [];
  /** Whom he has come to hear, if anyone, and how fast he is going on his way there. */
  private hears?: Point;
  private going = 0;
  private waits = 0;
  private idle: ActorClip = 'Idle';
  private moving = false;
  private oneShot?: { name: ActorClip; time: number };
  private sampledFrame = 0;
  private blendTime = 0;
  /** Seconds a change of clip takes, for one opted in to blending: a step, or a whole movement. */
  transition = BLEND;
  /** How far through a pose or a task that goes round he begins it, so that no two keep step. */
  begins = 0;
  /** Whether he is seen to breathe as he lies. */
  breathesLying = false;
  /** The clip before this one had him lying down, or getting up from it. */
  private fromLying = false;
  private strideRate = 1;
  private idlePace = STROLLS;
  /** Radians per second he is coming round at, and radians he has since he was last drawn. */
  private spin = 0;
  private cameRound = 0;
  /** Steps he has taken in coming round, and how lively they are, 0 to 1. */
  private steps = 0;
  private stepping = 0;
  /** Seconds he has stood with something in his hands. */
  private stood = 0;
  private lean = 0;
  private lookTarget: Vector3 | null = null;
  private lookYaw = 0;
  private head?: TransformNode | null;
  private body?: TransformNode | null;
  private feet?: {
    mesh: AbstractMesh;
    points: { x: number; y: number; z: number; joint: number; side: 'left' | 'right' }[];
  }[];
  private previousPose: {
    target: TransformNode;
    position: Vector3;
    scaling: Vector3;
    rotation: Quaternion | null;
  }[] = [];
  private stationaryFeet?: StationaryFeet;
  private locomotionClearance?: LocomotionClearance;
  constructor(
    readonly model: Model,
    private blendTransitions = false,
    options: { stationaryFeet?: boolean; locomotionClearance?: { ground: ActorGround } } = {},
  ) {
    this.root = model.root;
    requireSupportedFootPair(model);
    LIVE.add(this);
    this.root.onDisposeObservable.addOnce(() => LIVE.delete(this));
    if (options.stationaryFeet)
      this.stationaryFeet = new StationaryFeet(model, (ground) => this.footClearance(ground));
    if (options.locomotionClearance)
      this.locomotionClearance = new LocomotionClearance(
        model,
        options.locomotionClearance.ground,
        () => {
          this.feet = undefined;
          this.locomotionClearance = undefined;
        },
      );
    for (const group of model.animations) {
      const name = group.name.split(':').at(-1) as ActorClip;
      this.clips.set(name, group);
    }
    this.setClip('Idle');
  }
  /** Unsupported sources keep their existing clear/held continuation fallback. */
  private releaseRetainedConversationPose(): void {
    if (this.conversationPose?.group) this.conversationPose.release();
  }
  setClip(name: ActorClip): void {
    this.releaseRetainedConversationPose();
    this.ordinarySample = false;
    this.selectClip(name);
  }
  private selectClip(name: ActorClip): void {
    this.locomotionClearance?.resetSample();
    this.stationaryFeet?.restoreSampledPose();
    if (!['Idle', 'Walk', 'Carry', 'MatCarry'].includes(name)) this.stationaryFeet?.reset();
    if (this.currentName === name) return;
    this.captureTransitionPose();
    // A genuine unfinished source blend remains paused, with its real runtime frame.
    if (this.current !== this.conversationPose?.group) this.current?.stop();
    this.current = this.clips.get(name);
    if (!this.current) throw new Error('Character is missing animation ' + name);
    this.fromLying = this.currentName === 'Rise' || this.currentName === 'Recline';
    this.currentName = name;
    this.elapsed = GOES_ROUND.has(name) ? this.begins * this.clipDuration(name) : 0;
    this.current.start(true).pause();
    this.sampledFrame = this.current.from;
    this.current.goToFrame(this.sampledFrame);
  }
  private captureTransitionPose(): void {
    if (!this.blendTransitions || !this.current) return;
    const nodes = new Set(
      this.current.targetedAnimations
        .map((a) => a.target)
        .filter((node): node is TransformNode => node instanceof TransformNode),
    );
    this.previousPose = [...nodes].map((target) => ({
      target,
      position: target.position.clone(),
      scaling: target.scaling.clone(),
      rotation: target.rotationQuaternion?.clone() ?? null,
    }));
    this.blendTime = 0;
  }
  sample(name: ActorClip, dt: number, still = false): void {
    this.releaseRetainedConversationPose();
    this.samplePose(name, dt, still);
  }
  private samplePose(name: ActorClip, dt: number, still: boolean): void {
    this.ordinarySample = false;
    this.locomotionClearance?.clear();
    this.stationaryFeet?.restoreSampledPose();
    if (this.oneShot && !still) {
      this.selectClip(this.oneShot.name);
      this.oneShot.time += dt;
      const fps = this.current!.targetedAnimations[0]?.animation.framePerSecond ?? 60;
      const frame = this.current!.from + this.oneShot.time * fps;
      this.sampledFrame = Math.min(frame, this.current!.to);
      this.current!.goToFrame(this.sampledFrame);
      if (frame < this.current!.to) {
        this.blendPose(dt, still);
        this.applyLook(dt, still);
        return;
      }
    }
    this.oneShot = undefined;
    this.selectClip(name);
    if (!this.current) return;
    if (!LADEN.has(name) || still || this.strideRate) this.stood = 0;
    if (!still)
      this.elapsed += dt * (['Walk', 'Carry', 'MatCarry'].includes(name) ? this.strideRate : 1);
    const fps = this.current.targetedAnimations[0]?.animation.framePerSecond ?? 60;
    const length = this.current.to - this.current.from;
    this.sampledFrame =
      this.current.from + (still ? 0 : (this.elapsed * fps) % Math.max(length, 1));
    this.current.goToFrame(this.sampledFrame);
    if (!still && (HELD_POSES.has(name) || (name === 'Recline' && this.breathesLying)))
      this.breathe(this.elapsed);
    if (this.stood) this.breathe(this.stood + this.begins * BREATH.seconds);
    this.blendPose(dt, still);
    this.stepRound(name, dt, still);
    this.applyLook(dt, still);
    this.applyRunLean(name, dt, still);
    this.locomotionClearance?.apply(this.currentName ?? 'Idle', still, this.performing);
    this.ordinarySample = !still && !this.conversationPose && ['Idle', 'Walk'].includes(name);
  }
  /**
   * Glance toward a world point, or back to the clip's own heading with `null`. Cosmetic:
   * only the head turns, bounded, and only while an exploration actor is sampled.
   */
  lookAt(point: Vector3 | null): void {
    this.lookTarget = point;
  }
  private applyLook(dt: number, still: boolean): void {
    if (!this.lookTarget && Math.abs(this.lookYaw) < 0.001) return;
    const head = this.findHead();
    if (!head) return;
    let desired = 0;
    if (this.lookTarget && !still) {
      const at = this.root.getAbsolutePosition();
      const toward = Math.atan2(this.lookTarget.x - at.x, this.lookTarget.z - at.z);
      let delta = toward - (this.root.rotation.y - Math.PI);
      delta = Math.atan2(Math.sin(delta), Math.cos(delta));
      // Beyond a comfortable glance the body would turn instead; stay forward.
      desired = Math.abs(delta) < 1.6 ? Math.max(-0.7, Math.min(0.7, delta)) : 0;
    }
    this.lookYaw = still ? 0 : this.lookYaw + (desired - this.lookYaw) * (1 - Math.exp(-dt * 5));
    if (Math.abs(this.lookYaw) >= 0.001) head.rotate(Vector3.Up(), this.lookYaw, Space.WORLD);
  }
  /**
   * Running leans the upper body into the stride. Walking pace and slower never lean; the
   * clip rewrites the body each sample, so the lean never accumulates.
   */
  private applyRunLean(name: ActorClip, dt: number, still: boolean): void {
    if (still || (name !== 'Walk' && name !== 'Carry')) {
      // Coming to rest from a run, the blend of the whole pose brings the body upright.
      this.lean = 0;
      return;
    }
    const full = Math.max(0, Math.min(1, (this.strideRate - 1.15) / 0.45)) * RUN_LEAN;
    // Leaning in and easing up over the time a clip takes to change, not all in one frame.
    const most = (RUN_LEAN * dt) / BLEND;
    this.lean += Math.max(-most, Math.min(most, full - this.lean));
    if (this.lean < 0.001) return;
    this.findBody()?.rotate(Vector3.Right(), this.lean, Space.LOCAL);
  }
  /** Breathing and a slow glance for a pose drawn without them, begun from the pose itself. */
  breathe(seconds: number, awake = true): void {
    const phase = (seconds / BREATH.seconds) * Math.PI * 2;
    const breath = Math.sin(phase);
    this.findBody()?.rotate(Vector3.Right(), breath * BREATH.body, Space.LOCAL);
    const head = this.findHead();
    head?.rotate(Vector3.Right(), -breath * BREATH.head, Space.LOCAL);
    if (awake) head?.rotate(Vector3.Up(), Math.sin(phase * 2) * BREATH.glance, Space.LOCAL);
  }
  private findHead(): TransformNode | null {
    if (this.head === undefined) this.head = this.joint('head');
    return this.head;
  }
  private findBody(): TransformNode | null {
    if (this.body === undefined) this.body = this.joint('body');
    return this.body;
  }
  private joint(name: string): TransformNode | null {
    try {
      return this.model.socket(name);
    } catch {
      return null;
    }
  }
  /** Simulation-time transition; exact presentation poses bypass this opt-in exploration blend. */
  private blendPose(dt: number, still: boolean): void {
    if (!this.previousPose.length) return;
    if (still) {
      this.previousPose = [];
      return;
    }
    this.blendTime += dt;
    // Setting off on foot is always brisk, but for one still getting up from where he lay;
    // sitting, standing and kneeling take their own time.
    const over = this.currentName === 'Walk' && !this.fromLying ? BLEND : this.transition;
    const passed = Math.min(1, this.blendTime / over);
    const t = over === BLEND ? passed : passed * passed * (3 - 2 * passed);
    for (const p of this.previousPose) {
      Vector3.LerpToRef(p.position, p.target.position, t, p.target.position);
      Vector3.LerpToRef(p.scaling, p.target.scaling, t, p.target.scaling);
      if (p.rotation && p.target.rotationQuaternion)
        Quaternion.SlerpToRef(
          p.rotation,
          p.target.rotationQuaternion,
          t,
          p.target.rotationQuaternion,
        );
    }
    if (passed === 1) this.previousPose = [];
  }
  /** Takes up the present clip whole, with nothing left of the one before it. */
  settle(): void {
    this.previousPose = [];
  }
  playOnce(name: ActorClip): void {
    this.releaseRetainedConversationPose();
    this.ordinarySample = false;
    this.locomotionClearance?.reset();
    this.stationaryFeet?.reset();
    // A new accepted gesture may restart the clip currently on screen. Blend
    // from that displayed pose just as we do when changing to another clip.
    if (this.oneShot?.name === name && this.currentName === name) this.captureTransitionPose();
    this.oneShot = { name, time: 0 };
    this.setClip(name);
  }
  /** Resume the requested base pose on the next sample, retaining its normal blend. */
  cancelAction(): void {
    this.releaseRetainedConversationPose();
    this.ordinarySample = false;
    this.locomotionClearance?.reset();
    this.oneShot = undefined;
  }
  /** A bounded presentation pose, reconstructed directly from its local scene clock. */
  sampleAt(name: ActorClip, progress: number, dt?: number): void {
    this.releaseRetainedConversationPose();
    this.ordinarySample = false;
    this.locomotionClearance?.reset();
    this.stationaryFeet?.reset();
    this.oneShot = undefined;
    this.setClip(name);
    this.sampledFrame =
      this.current!.from +
      Math.max(0, Math.min(1, progress)) * (this.current!.to - this.current!.from);
    this.current!.goToFrame(this.sampledFrame);
    // Given the time that has passed, it is come to from the clip before; otherwise it is exact.
    if (dt === undefined) this.previousPose = [];
    else this.blendPose(dt, false);
  }
  /** An exact finite pose driven by the cosmetic bench clock, without a second animation clock. */
  sampleActionAt(name: ActorClip, progress: number): void {
    this.sampleAt(name, progress);
    if (progress < 1) this.oneShot = { name, time: progress * this.clipDuration(name) };
  }
  clipDuration(name: ActorClip): number {
    const clip = this.clips.get(name);
    if (!clip) throw new Error('Character is missing animation ' + name);
    const fps = clip.targetedAnimations[0]?.animation.framePerSecond ?? 60;
    return (clip.to - clip.from) / fps;
  }
  /** A composed traveler presentation currently exists; exact poses and ordinary NPCs opt out. */
  get hasFootSupport(): boolean {
    return Boolean(this.stationaryFeet?.hasPresentation);
  }
  /** Advance only an existing held lower-body composition; playback and navigation stay fixed. */
  footSupportContinuation(): FootSupportContinuation | undefined {
    const clip = this.playback.clip;
    if (!['Carry', 'MatCarry'].includes(clip) || this.performing) return;
    // The mutable owner is deliberately cleared when this scope is released.
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    let owner: Actor | undefined = this;
    const scope = this.stationaryFeet?.continuation(() => {
      owner = undefined;
    });
    if (!scope) return;
    return {
      step(dt, immediate) {
        if (!owner || !owner.hasFootSupport || owner.playback.clip !== clip || owner.performing) {
          owner = undefined;
          scope.release();
          return false;
        }
        if (scope.step(dt, immediate)) return true;
        owner = undefined;
        scope.release();
        return false;
      },
      release() {
        owner = undefined;
        scope.release();
      },
    };
  }
  /** Compose after terrain lift and roll; exact finite poses and ordinary NPCs stay authored. */
  supportFeet(options: FootSupportOptions): void {
    if (!['Idle', 'Walk', 'Carry', 'MatCarry'].includes(this.playback.clip)) {
      this.stationaryFeet?.reset();
      return;
    }
    this.stationaryFeet?.apply(options);
  }
  /** Lowest actual sandal vertex; cached rigid vertices avoid deforming the whole skin each tick. */
  soleHeight(): number {
    const feet = this.footClearance();
    return Math.min(feet.left, feet.right);
  }
  /** Each posed foot's lowest clearance above terrain at its own world coordinates. */
  footClearance(ground: (x: number, z: number) => number = FLAT_GROUND): {
    left: number;
    right: number;
  } {
    this.feet ??= this.root.getChildMeshes().flatMap((mesh) => {
      const positions = mesh.getVerticesData('position');
      const joints = mesh.getVerticesData('matricesIndices');
      if (!positions || !joints || !mesh.skeleton) return [];
      const points = [];
      for (let i = 0; i < positions.length / 3; i++) {
        const joint = joints[i * 4]!;
        const name = mesh.skeleton.bones[joint]?.name.split(':').at(-1);
        const side = footSide(name);
        if (side)
          points.push({
            x: positions[i * 3]!,
            y: positions[i * 3 + 1]!,
            z: positions[i * 3 + 2]!,
            joint,
            side,
          });
      }
      return [{ mesh, points }];
    });
    this.root.computeWorldMatrix(true);
    for (const node of this.root.getChildTransformNodes()) node.computeWorldMatrix(true);
    const clearance = { left: Infinity, right: Infinity };
    for (const { mesh, points } of this.feet) {
      mesh.skeleton!.prepare(true);
      const bones = mesh.skeleton!.getTransformMatrices(mesh);
      const world = mesh.computeWorldMatrix(true).m;
      for (const p of points) {
        const at = p.joint * 16;
        const x = p.x * bones[at]! + p.y * bones[at + 4]! + p.z * bones[at + 8]! + bones[at + 12]!;
        const y =
          p.x * bones[at + 1]! + p.y * bones[at + 5]! + p.z * bones[at + 9]! + bones[at + 13]!;
        const z =
          p.x * bones[at + 2]! + p.y * bones[at + 6]! + p.z * bones[at + 10]! + bones[at + 14]!;
        const worldX = x * world[0]! + y * world[4]! + z * world[8]! + world[12]!;
        const worldY = x * world[1]! + y * world[5]! + z * world[9]! + world[13]!;
        const worldZ = x * world[2]! + y * world[6]! + z * world[10]! + world[14]!;
        clearance[p.side] = Math.min(clearance[p.side], worldY - ground(worldX, worldZ));
      }
    }
    return clearance;
  }
  get performing(): boolean {
    return Boolean(this.oneShot);
  }
  /** How far through the clip now shown he is, 0 to 1. */
  get round(): number {
    const clip = this.current;
    return clip ? (this.sampledFrame - clip.from) / Math.max(clip.to - clip.from, 1) : 0;
  }
  get playback() {
    return {
      clip: this.currentName ?? 'Idle',
      frame: this.sampledFrame,
      action: this.oneShot?.name ?? '',
    };
  }
  snapshotPose() {
    return {
      clip: this.currentName ?? 'Idle',
      frame: this.sampledFrame,
      elapsed: this.elapsed,
      oneShot: this.oneShot ? { ...this.oneShot } : undefined,
    };
  }
  restorePose(
    pose: ReturnType<Actor['snapshotPose']>,
    locomotion?: ReturnType<LocomotionClearance['bookmark']>,
  ): void {
    this.releaseRetainedConversationPose();
    this.ordinarySample = false;
    this.locomotionClearance?.reset(!locomotion);
    this.stationaryFeet?.reset();
    this.setClip(pose.clip);
    this.elapsed = pose.elapsed;
    this.oneShot = pose.oneShot;
    this.spin = this.cameRound = this.steps = this.stepping = 0;
    this.sampledFrame = pose.frame;
    this.current?.goToFrame(pose.frame);
    this.previousPose = [];
    locomotion?.restore();
  }
  /** Preserve only an actual unfinished ordinary blend; exact/held/finite sources keep their fallback. */
  conversationPoseScope(): ConversationPoseScope {
    this.conversationPose?.release();
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    let owner: Actor | undefined = this;
    let root: TransformNode | undefined = this.root;
    let scene: ReturnType<TransformNode['getScene']> | undefined = root.getScene();
    let parent = root.parent;
    const targets = new Set(
      this.model.animations
        .flatMap((group) => group.targetedAnimations.map((animation) => animation.target))
        .filter((node): node is TransformNode => node instanceof TransformNode),
    );
    if (this.head) targets.add(this.head);
    const eligible =
      this.blendTransitions &&
      this.ordinarySample &&
      !this.performing &&
      !this.hasFootSupport &&
      this.previousPose.length > 0 &&
      this.blendTime < BLEND &&
      this.current?.isStarted &&
      !this.current.isPlaying &&
      !root.isDisposed() &&
      root.isEnabled() &&
      [...targets].every(
        (target) => !target.isDisposed() && target.isEnabled() && target.isDescendantOf(root!),
      );
    let saved = eligible
      ? {
          group: this.current!,
          pose: this.snapshotPose(),
          blendTime: this.blendTime,
          strideRate: this.strideRate,
          spin: this.spin,
          steps: this.steps,
          stepping: this.stepping,
          lean: this.lean,
          lookTarget: this.lookTarget?.clone() ?? null,
          lookYaw: this.lookYaw,
          locals: [...targets].map((target) => ({
            target,
            parent: target.parent,
            position: target.position.clone(),
            scaling: target.scaling.clone(),
            euler: target.rotation.clone(),
            rotation: target.rotationQuaternion?.clone() ?? null,
          })),
          previous: this.previousPose.map((value) => ({
            ...value,
            position: value.position.clone(),
            scaling: value.scaling.clone(),
            rotation: value.rotation?.clone() ?? null,
          })),
        }
      : undefined;
    // No disposable model, skeleton or animation group is cloned.
    let unsubscribe: (() => void)[] = [];
    const state = { group: saved?.group, release: () => release() };
    const valid = () =>
      Boolean(
        owner &&
        root &&
        scene &&
        !scene.isDisposed &&
        !root.isDisposed() &&
        root.isEnabled() &&
        root.parent === parent &&
        owner.conversationPose === state &&
        (!saved ||
          (owner.clips.get(saved.pose.clip) === saved.group &&
            scene.animationGroups.includes(saved.group) &&
            saved.group.isStarted &&
            !saved.group.isPlaying &&
            saved.locals.every(
              (value) =>
                !value.target.isDisposed() &&
                value.target.isEnabled() &&
                value.target.parent === value.parent &&
                value.target.isDescendantOf(root!),
            ))),
      );
    function release(keepSource = false) {
      if (!owner) return;
      if (!keepSource && saved && owner.current !== saved.group) saved.group.stop(true);
      if (owner.conversationPose === state) owner.conversationPose = undefined;
      for (const remove of unsubscribe) remove();
      unsubscribe = [];
      saved = undefined;
      state.group = undefined;
      owner = undefined;
      root = undefined;
      // The scope retains no scene or parent after it has been consumed.
      scene = undefined;
      parent = null;
      targets.clear();
    }
    this.conversationPose = state;
    const disposed = root.onDisposeObservable.add(() => release());
    unsubscribe.push(() => root?.onDisposeObservable.remove(disposed));
    const disabled = root.onEffectiveEnabledStateChangedObservable.add((enabled) => {
      if (!enabled) release();
    });
    unsubscribe.push(() => root?.onEffectiveEnabledStateChangedObservable.remove(disabled));
    const sceneDisposed = scene.onDisposeObservable.add(() => release());
    unsubscribe.push(() => scene?.onDisposeObservable.remove(sceneDisposed));
    return {
      get active() {
        if (valid()) return true;
        release();
        return false;
      },
      sample(name, dt, still = false) {
        if (!valid()) {
          release();
          return;
        }
        owner!.samplePose(name, dt, still);
      },
      restore(heading, locomotion) {
        if (!valid()) {
          release();
          return false;
        }
        const actor = owner!,
          source = saved;
        if (!source) {
          release();
          return undefined;
        }
        // Consume before writing; retain the actual paused source without start/seek/sample.
        release(true);
        actor.locomotionClearance?.reset(!locomotion);
        actor.stationaryFeet?.reset();
        if (actor.current !== source.group) actor.current?.stop();
        actor.current = source.group;
        actor.currentName = source.pose.clip;
        actor.elapsed = source.pose.elapsed;
        actor.oneShot = undefined;
        actor.sampledFrame = source.pose.frame;
        actor.blendTime = source.blendTime;
        actor.strideRate = source.strideRate;
        actor.spin = source.spin;
        actor.cameRound = 0;
        actor.steps = source.steps;
        actor.stepping = source.stepping;
        actor.lean = source.lean;
        actor.lookTarget = source.lookTarget;
        actor.lookYaw = source.lookYaw;
        actor.previousPose = source.previous;
        for (const value of source.locals) {
          value.target.position.copyFrom(value.position);
          value.target.scaling.copyFrom(value.scaling);
          value.target.rotation.copyFrom(value.euler);
          if (value.rotation) {
            if (value.target.rotationQuaternion)
              value.target.rotationQuaternion.copyFrom(value.rotation);
            else value.target.rotationQuaternion = value.rotation;
          } else value.target.rotationQuaternion = null;
        }
        actor.root.rotation.y = heading;
        actor.ordinarySample = true;
        locomotion?.restore();
        return true;
      },
      release() {
        release();
      },
    };
  }
  setStrideSpeed(speed: number): void {
    this.releaseRetainedConversationPose();
    this.ordinarySample = false;
    this.strideRate = strideRate(speed);
  }
  /**
   * Standing with something in his hands: the carrying walk's own first frame, come to from mid-stride as any
   * stop is, and breathing, or with the world paused in mid-breath. A talk begun as he stops keeps
   * his arms as they are at that moment, so told to stop in no time he is there at once.
   */
  standCarrying(dt: number, paused: boolean, clip: 'Carry' | 'MatCarry' = 'Carry'): void {
    this.releaseRetainedConversationPose();
    this.strideRate = 0;
    // Paused in mid-stride he stands too, and goes on afterwards from where he was in it.
    const striding = paused && this.elapsed > 0;
    if (!paused) {
      if (dt && this.elapsed && this.currentName === clip && !this.oneShot) {
        this.stationaryFeet?.restoreSampledPose();
        this.captureTransitionPose();
      }
      this.resetStoppedCarryPhase(clip);
      this.stood += dt;
    }
    this.samplePose(clip, paused ? 0 : dt, paused ? striding : !dt);
  }
  /** A normal stopped Carry displays frame zero; its next step starts there too. */
  resetStoppedCarryPhase(requested: ActorClip): void {
    if (!LADEN.has(requested) || this.currentName !== requested || this.oneShot) return;
    this.elapsed = 0;
  }
  /** No-op for unopted actors; navigation controllers clear before relocating a sampled pose. */
  clearLocomotionPresentation(): void {
    this.locomotionClearance?.clear();
  }
  refreshLocomotionPresentation(): void {
    this.locomotionClearance?.refresh();
  }
  setLocomotionReducedMotion(value: boolean): void {
    this.locomotionClearance?.setReducedMotion(value);
  }
  suppressLocomotionPresentation(value: boolean): void {
    if (!value) this.releaseRetainedConversationPose();
    this.locomotionClearance?.suppress(value);
  }
  bookmarkLocomotionPresentation() {
    return this.locomotionClearance?.bookmark();
  }
  /** Turns to the way he is walking, as he goes. */
  steer(point: Point, dt: number, rate = 12): void {
    this.root.rotation.y = turnToward(this.root.rotation.y, this.headingTo(point), dt, rate);
    this.spin = 0;
  }
  private headingTo(point: Point): number {
    const at = this.root.getAbsolutePosition();
    return Math.PI + Math.atan2(point.x - at.x, point.z - at.z);
  }
  /** Whether he is turned near enough to a point to walk to it. */
  facing(point: Point): boolean {
    return Math.cos(this.headingTo(point) - this.root.rotation.y) > 0.8;
  }
  /** Comes round to face a point from where he stands. */
  turnTo(point: Point, dt: number, rate = 12): void {
    this.comeRound(this.headingTo(point), dt, rate);
  }
  /** Comes round to a way to face, from where he stands. */
  comeRound(heading: number, dt: number, rate = 12): void {
    const from = this.root.rotation.y;
    // Told to be there, rather than given a moment to come round in.
    const round =
      dt >= 1
        ? { heading: from + angleDelta(from, heading), spin: 0 }
        : comeRound(from, this.spin, heading, dt, { ...TURNS, slows: rate });
    this.root.rotation.y = round.heading;
    this.spin = round.spin;
    if (dt < 1) this.cameRound += Math.abs(round.heading - from);
  }
  /**
   * Coming round where he stands, he steps: one foot and then the other off the ground, rather
   * than both turning under him like a figure on a stand.
   */
  private stepRound(name: ActorClip, dt: number, still: boolean): void {
    const by = this.cameRound;
    this.cameRound = 0;
    const stands = !SEATED.has(name) && (!ON_FOOT.has(name) || !this.strideRate);
    if (still || !stands) this.stepping = 0;
    else if (dt > 0) {
      const lively = Math.min(by / dt / STEPS.full, 1),
        most = dt / STEPS.settles;
      this.stepping += Math.max(-most, Math.min(most, lively - this.stepping));
      this.steps += by / STEPS.each;
    }
    if (this.stepping < 0.001) {
      this.stepping = this.steps = 0;
      return;
    }
    const lift = Math.sin(this.steps * Math.PI) * this.stepping;
    const side = lift > 0 ? 'left' : 'right';
    this.joint(`thigh_${side}`)?.rotate(
      Vector3.Right(),
      -STEPS.thigh * Math.abs(lift),
      Space.LOCAL,
    );
    this.joint(`leg_${side}`)?.rotate(Vector3.Right(), STEPS.shin * Math.abs(lift), Space.LOCAL);
  }
  /** `pace` is how fast he is being taken over the ground, for a walk whose way is set elsewhere. */
  pose(name: ActorClip, pace = STROLLS): void {
    this.idle = name;
    this.idlePace = pace;
    this.setClip(name);
  }
  /**
   * Come to hear someone, he sets off `after` so many seconds, and gently, and stops so, and
   * turns to him at the end of the way.
   */
  walk(path: readonly Point[], hears?: Point, after = 0): void {
    this.releaseRetainedConversationPose();
    this.ordinarySample = false;
    this.route = path.map((point) => ({ ...point }));
    this.hears = hears;
    this.waits = after;
    this.going = 0;
  }
  tick(dt: number, still: boolean): void {
    this.moving = false;
    if (still && this.route.length) {
      const end = this.route.at(-1)!;
      this.root.position.x = end.x;
      this.root.position.z = end.z;
      this.route = [];
    }
    if (this.hears) {
      let from: Point = this.root.position,
        left = 0;
      for (const point of this.route) {
        left += distance(from, point);
        from = point;
      }
      const gains = STROLLS / STEP_OFF;
      const on = Math.max(dt - this.waits, 0);
      this.waits = Math.max(this.waits - dt, 0);
      this.going = Math.min(STROLLS, this.going + gains * on, Math.sqrt(2 * gains * left));
    } else this.going = STROLLS;
    let remaining = dt * this.going,
      traveled = 0;
    while (this.route.length && remaining > 0) {
      const point = this.route[0]!;
      const current = { x: this.root.position.x, z: this.root.position.z };
      const d = distance(current, point);
      if (d === 0) {
        this.route.shift();
        continue;
      }
      this.root.rotation.y = turnToward(
        this.root.rotation.y,
        Math.PI + Math.atan2(point.x - current.x, point.z - current.z),
        dt,
      );
      this.moving = true;
      if (d <= remaining) {
        traveled += d;
        this.root.position.x = point.x;
        this.root.position.z = point.z;
        this.route.shift();
        remaining -= d;
      } else {
        traveled += remaining;
        this.root.position.x += ((point.x - current.x) / d) * remaining;
        this.root.position.z += ((point.z - current.z) / d) * remaining;
        remaining = 0;
      }
    }
    this.setStrideSpeed(
      !this.moving ? this.idlePace : dt > 0 && remaining > 0 ? traveled / dt : this.going,
    );
    if (this.hears && !this.route.length && !this.moving)
      if (still) this.face(this.hears);
      else this.turnTo(this.hears, dt);
    this.sample(this.moving ? 'Walk' : this.idle, dt, still);
  }
  face(point: Point): void {
    this.root.rotation.y =
      Math.PI + Math.atan2(point.x - this.root.position.x, point.z - this.root.position.z);
  }
  attach(model: Model, socket = 'carry_socket'): void {
    this.releaseRetainedConversationPose();
    this.ordinarySample = false;
    model.root.parent = this.model.socket(socket);
    model.root.position.copyFrom(Vector3.Zero());
    model.root.rotation.setAll(0);
    // The GLB's coordinate conversion is already inherited from the socket.
    model.root.scaling.setAll(1);
  }
  dispose(): void {
    this.conversationPose?.release();
    this.ordinarySample = false;
    this.stationaryFeet?.dispose();
    this.locomotionClearance?.dispose();
    for (const animation of this.clips.values()) animation.dispose();
    this.root.dispose();
  }
}
const FLAT_GROUND = () => 0;
