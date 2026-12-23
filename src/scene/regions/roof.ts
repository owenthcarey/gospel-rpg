import type { ScreenRect } from '../../game/presence';
import { frameSubject } from '../presentation/framing';
import { ShotDirector, turnsBack } from '../presentation/shots';
import { backdropTerrain, paintGround } from '../presentation/ground';
import { StageEnvironment } from '../environment/stage';
import { GroundCover } from '../environment/cover';
import { environmentFor } from '../../content/environment';
import { Scene } from '@babylonjs/core/scene';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Engine } from '@babylonjs/core/Engines/engine';
import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import { Vector3, Quaternion } from '@babylonjs/core/Maths/math.vector';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { GameState, Point, Settings } from '../../game/types';
import { ROOF_ASSETS, type ActorAsset, type ActorClip } from '../../content/assets';
import { ROOF_SCENES, type RoofSceneId } from '../../game/campaign/types';
import { AssetLibrary, type Model } from '../assets';
import { Actor } from '../actors/actor';
import type { RegionView } from './types';
import { PausedCadence } from '../presentation/cadence';

interface RoofComposition {
  alpha: number;
  beta: number;
  radius: number;
  target: [number, number, number];
  roof: boolean;
  patient: ActorClip;
}
/**
 * Mark's "no more room, not even around the door": listeners packed in the doorway and out
 * past it, where the four cannot get through. Once the man rises they part, two ways, to let
 * him carry his mat out in front of them all.
 */
const DOORWAY_CROWD: readonly (readonly [number, number])[] = [
  [0.5, -5],
  [-0.5, -4.4],
  [1.4, -4.4],
  [0.6, -7],
  [1.6, -6.9],
];
/** Seconds the doorway crowd takes to step aside as the man rises. */
const PARTING = 1.5;
/**
 * Mark 2:12: he arose, and immediately took up the mat. Standing by 1.4 s, he stoops for it
 * over the 1.2 s pick-up, rolled up in his hands from its lowest point, and goes out after.
 */
/**
 * Mark 2:3–4: four came carrying him, and could not come near for the crowd. They stand with
 * the mat in the lane before the door, clear of the house's front wall at z = -6, having come
 * up it over the first seconds of the scene.
 */
const OUTSIDE = { x: -2, z: -8.8 },
  APPROACH = 2.5,
  ARRIVE = 3.2;
const STOOP = 1.4,
  STOOPED = 1.2;
const DOORWAY_PARTED: readonly (readonly [number, number])[] = [
  [1.4, -5.2],
  [-1.4, -4.4],
  [2.2, -4.2],
  [1.4, -7.2],
  [2.3, -6.8],
];
const compositions: Record<RoofSceneId, RoofComposition> = {
  house: {
    alpha: -1.1,
    beta: 0.85,
    radius: 19,
    target: [0, 1, 0],
    roof: false,
    patient: 'Recline',
  },
  bearers: {
    alpha: -0.85,
    beta: 0.95,
    radius: 16,
    // Between the four with the mat in the lane and the crowded door they cannot pass.
    target: [-2, 1, -6.3],
    roof: false,
    patient: 'Recline',
  },
  roof: { alpha: -0.9, beta: 0.6, radius: 15, target: [0, 2, 0], roof: true, patient: 'Recline' },
  forgiven: {
    alpha: -1.25,
    beta: 0.95,
    radius: 12,
    target: [0, 0.8, 1],
    roof: false,
    patient: 'Recline',
  },
  question: {
    alpha: -2.3,
    beta: 0.9,
    radius: 14,
    target: [1, 0.8, 1],
    roof: false,
    patient: 'Recline',
  },
  authority: {
    alpha: -1,
    beta: 0.92,
    radius: 12,
    target: [0, 1, 1],
    roof: false,
    patient: 'Recline',
  },
  rise: { alpha: -1.3, beta: 0.9, radius: 14, target: [0, 1, 0], roof: false, patient: 'Rise' },
  amazement: {
    alpha: -1.1,
    beta: 0.82,
    radius: 18,
    target: [0, 0.8, -1],
    roof: false,
    patient: 'MatCarry',
  },
};
/** A disposable staging of the written account; the traveler is never a miracle actor. */
export class RoofRegion implements RegionView {
  readonly scene: Scene;
  private camera: ArcRotateCamera;
  private library: AssetLibrary;
  private actors = new Map<string, Actor>();
  private mat!: Model;
  private rolled!: Model;
  /** Set by a change of place, for the next composition's shot only. */
  private cut = false;
  /** Whether the four are coming up the lane, moved on from the house rather than restored. */
  private arriving = false;
  private roof!: Model;
  private ropes: Mesh[] = [];
  private state: GameState;
  private time = 0;
  private readingBounds?: ScreenRect;
  private last = 0;
  private cadence = new PausedCadence();
  private paused = true;
  private reduced = false;
  private low = false;
  private stage: StageEnvironment;
  private shots!: ShotDirector;
  private composed = false;
  private cover?: GroundCover;
  private coverQuality?: 'high' | 'low';
  constructor(
    private engine: Engine,
    state: GameState,
    quality: Settings['quality'] = 'high',
  ) {
    this.state = structuredClone(state);
    this.scene = new Scene(engine);
    this.scene.skipPointerMovePicking = true;
    this.camera = new ArcRotateCamera(
      'roof-camera',
      -1.1,
      0.85,
      19,
      new Vector3(0, 1, 0),
      this.scene,
    );
    this.camera.minZ = 0.1;
    this.shots = new ShotDirector(this.camera);
    this.camera.maxZ = 80;
    this.stage = new StageEnvironment(this.scene, this.camera, environmentFor('roof-account'), {
      quality,
      sky: 75,
      horizon: { center: { x: 0, z: 0 }, radius: 48, seed: 17 },
      shadowCenter: new Vector3(0, 0, 0),
    });
    this.library = new AssetLibrary(this.scene, this.stage.shadow);
    const lane = CreateGround(
      'house-surroundings',
      { width: 60, height: 60, subdivisions: 60 },
      this.scene,
    );
    lane.material = this.stage.material('surrounding-earth', '#ffffff');
    lane.position.y = -0.02;
    paintGround(lane, 'village');
    lane.receiveShadows = true;
    lane.isPickable = false;
    backdropTerrain(this.scene, {
      reserve: { minX: -18, maxX: 18, minZ: -18, maxZ: 18 },
      size: 150,
      style: 'village',
    });
    const floor = CreateGround(
      'house-floor',
      { width: 16, height: 20, subdivisions: 8 },
      this.scene,
    );
    const material = new StandardMaterial('earthen-floor', this.scene);
    material.diffuseColor = Color3.White();
    material.specularColor = Color3.Black();
    floor.material = material;
    // Quiet earth variation on this one flat floor, without an added paint mesh.
    paintGround(floor, 'lane');
    floor.receiveShadows = true;
    floor.isPickable = false;
    const ropeMaterial = new StandardMaterial('lowering-cords', this.scene);
    ropeMaterial.diffuseColor = Color3.FromHexString('#927c4f');
    for (const x of [-0.5, 0.5])
      for (const z of [-1, 1]) {
        const rope = CreateCylinder(
          'lowering-rope',
          { diameter: 0.035, height: 1, tessellation: 6 },
          this.scene,
        );
        rope.material = ropeMaterial;
        rope.position.set(x, 2, z);
        rope.isPickable = false;
        this.ropes.push(rope);
      }
  }
  async load(progress: (message: string) => void): Promise<void> {
    await this.library.load(ROOF_ASSETS, (n, total) =>
      progress(`Preparing Through the roof · ${n} of ${total}`),
    );
    for (const x of [-4.5, -1.5, 1.5, 4.5]) {
      const wall = this.library.instantiate('room_wall', 'house-back');
      wall.root.position.set(x, 0, 6);
      if (Math.abs(x) > 3) {
        const front = this.library.instantiate('low_wall', 'house-front');
        front.root.position.set(x, 0, -6);
      }
    }
    for (const x of [-6, 6])
      for (const z of [-4.5, -1.5, 1.5, 4.5]) {
        const wall = this.library.instantiate('low_wall', 'house-side');
        wall.root.position.set(x, 0, z);
        wall.root.rotation.y = Math.PI / 2;
      }
    const door = this.library.instantiate('doorway', 'open-doorway');
    door.root.position.set(0, 0, -6);
    for (const x of [-2.25, 2.25]) {
      const wall = this.library.instantiate('low_wall', 'door-side');
      wall.root.position.set(x, 0, -6);
      wall.root.scaling.x = 0.5;
    }
    this.roof = this.library.instantiate('roof_opening', 'opened-roof');
    this.roof.root.position.y = 3.4;
    this.mat = this.library.instantiate('mat_flat', 'lowered-mat');
    this.rolled = this.library.instantiate('mat_rolled', 'carried-mat');
    const make = (id: string, asset: ActorAsset, x: number, z: number) => {
      const actor = new Actor(this.library.instantiate(asset, id));
      actor.root.position.set(x, 0, z);
      actor.face({ x: 0, z: 0 });
      this.actors.set(id, actor);
      return actor;
    };
    make('jesus', 'jesus', 0, 3);
    make('patient', 'healed_man', 0, 0);
    for (let i = 0; i < 4; i++)
      make('bearer-' + i, 'bearer', i % 2 ? 1.25 : -1.25, i < 2 ? -1.2 : 1.2);
    for (let i = 0; i < 8; i++)
      make('neighbor-' + i, 'villager', i < 4 ? -3.5 : 3.5, -2 + (i % 4) * 1.5);
    // The two who sit through the account share a bench along the wall and look into the room,
    // seated as every neighbor on a bench is: skirt over the lap, hem hanging from the knees.
    const bench = this.library.instantiate('bench', 'house-bench');
    bench.root.position.set(-3.5, 0, -1.25);
    bench.root.rotation.y = Math.PI / 2;
    for (const i of [0, 1]) {
      const sitter = this.actors.get('neighbor-' + i)!;
      sitter.root.position.y = 0.14;
      sitter.face({ x: 0, z: sitter.root.position.z });
    }
    for (let i = 0; i < DOORWAY_CROWD.length; i++)
      make('doorway-listener-' + i, 'villager', ...DOORWAY_CROWD[i]!);
    this.cover = new GroundCover(this.library, {
      radius: 17,
      seed: 17,
      height: () => 0,
      density: 0.7,
      allowed: (p) => Math.abs(p.x) > 6.8 || Math.abs(p.z) > 6.8,
    });
    this.actors.get('patient')!.attach(this.rolled);
    this.update(this.state);
    await this.scene.whenReadyAsync();
  }
  update(state: GameState): void {
    const from = this.state.campaign.roof.checkpoint ?? 'house',
      to = state.campaign.roof.checkpoint ?? 'house';
    const changed = from !== to;
    // Up onto the roof and back down are changes of place, not of view: the shot cuts, rather
    // than easing across while the opened roof and the bearers on it appear or vanish.
    this.cut =
      changed &&
      (compositions[from].roof !== compositions[to].roof || turnsBack(ROOF_SCENES, from, to));
    if (changed) this.arriving = from === 'house' && to === 'bearers';
    this.state = structuredClone(state);
    if (changed) this.time = 0;
    this.compose(0);
  }
  private compose(dt: number): void {
    const id = this.state.campaign.roof.checkpoint ?? 'house';
    const c = compositions[id];
    const canvas = this.engine.getRenderingCanvas()!;
    // Checkpoints ease between framed shots; a first or restored composition is immediate.
    this.shots.shot(
      id,
      frameSubject(
        this.camera,
        canvas.clientWidth,
        canvas.clientHeight,
        Vector3.FromArray(c.target),
        c.radius * Math.tan(this.camera.fov / 2) * 0.58,
        c.alpha,
        c.beta,
        this.readingBounds,
      ),
      {
        instant: !this.composed || this.reduced || this.cut,
      },
    );
    this.composed = true;
    this.cut = false;
    this.roof?.root.setEnabled(c.roof);
    const lowering = id === 'roof';
    const before = id === 'house' || id === 'bearers';
    const rising = id === 'rise';
    const stoop = rising && !this.reduced ? (this.time - STOOP) / STOOPED : 1;
    const gathered = id === 'amazement' || (rising && stoop >= 0.5);
    const leaving = id === 'amazement' || (rising && stoop >= 1);
    const coming =
      id === 'bearers' && this.arriving && !this.reduced ? Math.min(this.time / ARRIVE, 1) : 1;
    // Still coming up the lane, at no more than a walk with their load.
    const behind = APPROACH * (1 - coming * coming * (3 - 2 * coming));
    const walking = coming < 1;
    const height = lowering
      ? this.reduced
        ? 0.16
        : 3.45 - Math.min(this.time / 5, 1) * 3.29
      : before
        ? 0.83
        : 0.16;
    this.mat?.root.position.set(before ? OUTSIDE.x : 0, height, before ? OUTSIDE.z - behind : 0);
    this.mat?.root.setEnabled(id !== 'house' && !gathered);
    this.rolled?.root.setEnabled(gathered);
    for (const rope of this.ropes) {
      rope.setEnabled(lowering);
      const x = rope.position.x < 0 ? -0.5 : 0.5,
        z = rope.position.z < 0 ? -1 : 1;
      const bottom = new Vector3(x, height, z),
        top = new Vector3(x * 2.2, 4.3, z * 1.3);
      const delta = top.subtract(bottom);
      const direction = delta.normalizeToNew();
      rope.scaling.y = delta.length();
      rope.position.copyFrom(top.add(bottom).scale(0.5));
      rope.rotationQuaternion = Quaternion.RotationAxis(
        Vector3.Cross(Vector3.Up(), direction).normalize(),
        Math.acos(Vector3.Dot(Vector3.Up(), direction)),
      );
    }
    for (const [name, actor] of this.actors) {
      let clip: ActorClip = 'Idle';
      if (name === 'jesus')
        clip = ['forgiven', 'authority', 'rise'].includes(id) ? 'Gesture' : 'Idle';
      if (name === 'patient') {
        actor.root.setEnabled(id !== 'house');
        const out =
          id === 'amazement' ? 7.5 : Math.min(Math.max(this.time - STOOP - STOOPED, 0) * 0.9, 7.5);
        actor.root.position.set(
          before ? OUTSIDE.x : 0,
          rising || id === 'amazement' ? 0 : height,
          before ? OUTSIDE.z - behind : leaving ? -out : 0,
        );
        actor.root.rotation.y = leaving ? Math.PI : 0;
        clip = leaving ? 'MatCarry' : rising && stoop >= 0 ? 'PickUp' : c.patient;
        // From the lowest point of his stoop the rolled mat rises in his hands, rather than
        // waiting at chest height while he reaches for the floor.
        const reach = clip === 'PickUp' ? Math.sin(Math.PI * stoop) ** 2 : 0;
        this.rolled.root.position.set(0, 0, 0);
        if (reach > 0) {
          const socket = this.rolled.root.parent as TransformNode;
          socket.computeWorldMatrix(true);
          const held = socket.getAbsolutePosition().subtract(new Vector3(0, 0.5 * reach, 0));
          this.rolled.root.setAbsolutePosition(held);
        }
      }
      if (name.startsWith('bearer-')) {
        actor.root.setEnabled(id !== 'house');
        const i = Number(name.at(-1));
        actor.root.position.set(
          (i % 2 ? 1.25 : -1.25) + (before ? OUTSIDE.x : 0),
          lowering ? 3.5 : 0,
          (i < 2 ? -1.3 : 1.3) + (before ? OUTSIDE.z - behind : 0),
        );
        // Up the lane they face the way they go.
        if (walking) {
          actor.face({ x: actor.root.position.x, z: actor.root.position.z + 1 });
          // The stride keeps pace with the eased approach, from a standstill to a standstill.
          actor.setStrideSpeed(((APPROACH * 6) / ARRIVE) * coming * (1 - coming));
        } else {
          // Each holds a corner, turned in to the mat between them.
          actor.face(before ? { x: OUTSIDE.x, z: OUTSIDE.z } : { x: 0, z: 0 });
          // Come to a stop, they stand under the mat rather than treading in place.
          actor.setStrideSpeed(before ? 0 : 3.25);
          if (before) actor.resetStoppedCarryPhase('Carry');
        }
        clip = lowering ? 'Haul' : before ? 'Carry' : 'Idle';
      }
      if (name.startsWith('doorway-listener-')) {
        const i = Number(name.at(-1));
        actor.root.setEnabled(!this.low || i % 2 === 0);
        const parted = rising || id === 'amazement';
        const [x0, z0] = DOORWAY_CROWD[i]!,
          [x1, z1] = DOORWAY_PARTED[i]!;
        // They step aside for him as he rises, before he reaches the door, rather than all
        // standing elsewhere at once as the shot changes.
        const step = !parted ? 0 : rising && !this.reduced ? Math.min(this.time / PARTING, 1) : 1;
        actor.root.position.set(x0 + (x1 - x0) * step, 0, z0 + (z1 - z0) * step);
        // Those outside look in toward the teacher; once parted, all watch the man go out.
        actor.face(parted ? { x: 0, z: -6 } : { x: 0, z: 3 });
        clip = id === 'amazement' ? 'Gesture' : 'Idle';
        if (step > 0 && step < 1) {
          actor.face({ x: x1, z: z1 });
          actor.setStrideSpeed(Math.hypot(x1 - x0, z1 - z0) / PARTING);
          clip = 'Walk';
        }
      }
      if (name.startsWith('neighbor-')) {
        actor.root.setEnabled(!this.low || Number(name.at(-1)) % 4 < 2);
        clip = Number(name.at(-1)) < 2 ? 'BenchSit' : id === 'amazement' ? 'Gesture' : 'Idle';
      }
      if (!this.paused || (dt === 0 && this.time === 0) || this.reduced)
        actor.sample(clip, dt, this.reduced);
    }
  }
  get atmosphere(): string {
    return this.stage.label;
  }
  setReadingBounds(rect?: ScreenRect): void {
    this.readingBounds = rect;
  }
  renderFrame(): void {
    if (document.hidden) {
      this.last = performance.now();
      return;
    }
    const now = performance.now();
    if (this.paused && !this.cadence.due(now)) return;
    const dt = this.last ? Math.min((now - this.last) / 1000, 0.1) : 0;
    this.last = now;
    this.cadence.rendered(now);
    if (!this.paused && !this.reduced) this.time += dt;
    this.compose(this.paused ? 0 : dt);
    this.shots.tick(dt, { running: !this.paused, reduced: this.reduced });
    this.stage.setView(this.camera.target);
    this.stage.tick(dt, !this.paused);
    this.scene.render();
  }
  getPosition(): Point {
    return { ...this.state.position };
  }
  refreshFrame(resetClock = true): void {
    if (resetClock) this.last = 0;
    this.cadence.invalidate();
  }
  applySettings(s: Settings): void {
    this.reduced = s.reducedMotion;
    this.low = s.quality === 'low';
    this.stage.applySettings(s);
    const quality = s.quality === 'low' ? 'low' : 'high';
    if (this.cover && this.coverQuality !== quality) {
      this.coverQuality = quality;
      this.cover.build(quality);
    }
    this.compose(0);
  }
  setPaused(value: boolean): void {
    this.paused = value;
    this.last = performance.now();
  }
  activate(): void {
    this.last = performance.now();
  }
  deactivate(): void {
    this.paused = true;
  }
  dispose(): void {
    this.cover?.dispose();
    this.library.dispose();
    this.stage.dispose();
    this.scene.dispose();
  }
}
