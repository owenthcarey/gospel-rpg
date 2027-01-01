import type { ScreenRect } from '../../game/presence';
import { frameSubject } from '../presentation/framing';
import { ShotDirector, turnsBack } from '../presentation/shots';
import {
  backdropTerrain,
  flagstoneFloor,
  paintGround,
  scatterHeight,
  wayHeight,
  wornPaths,
} from '../presentation/ground';
import { StageEnvironment } from '../environment/stage';
import { GroundCover } from '../environment/cover';
import { lampFire, type Fire } from '../environment/fire';
import { dressVillage } from '../harbor';
import { houseLayout, type Decor } from '../../content/campaign/layouts';
import { pathDistance } from '../../content/terrain';
import { environmentFor } from '../../content/environment';
import { Scene } from '@babylonjs/core/scene';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Engine } from '@babylonjs/core/Engines/engine';
import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { CreateTube } from '@babylonjs/core/Meshes/Builders/tubeBuilder';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { GameState, Point, Settings } from '../../game/types';
import { ROOF_ASSETS, type ActorAsset, type ActorClip } from '../../content/assets';
import { distance } from '../../game/pathfinding';
import { onTheWay, stroll, strollPace } from '../../game/rounds';
import { ROOF_SCENES, type RoofSceneId } from '../../game/campaign/types';
import { AssetLibrary, type Model } from '../assets';
import { Actor, ownMoment } from '../actors/actor';
import { ON_BENCH } from '../bench-motion';
import { handGrip } from '../presentation/attachments';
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
/**
 * Those down on the floor between the walls and the teacher. Four sit in the very middle, and
 * by the time the roof is open over them they have drawn back to the sides, to the second
 * place given, leaving the floor the mat comes down to.
 */
const FLOOR_CROWD: readonly {
  at: readonly [number, number];
  back?: readonly [number, number];
}[] = [
  { at: [-2.3, 1.7] },
  { at: [2.4, 1.6] },
  { at: [2.3, -0.3] },
  { at: [-2.2, -0.2] },
  { at: [-2.3, -2.7] },
  { at: [2.4, -2.3] },
  { at: [0.7, 0.2], back: [4.7, 0.6] },
  { at: [0.8, -1.7], back: [4.8, -1.4] },
  { at: [-0.7, -0.9], back: [-4.9, 0.4] },
  { at: [-0.4, -2.9], back: [-3.6, -3.4] },
  { at: [1.6, 4.4] },
  { at: [-1.7, 4.4] },
];
/**
 * How far one of them is let down into the floor. Sitting on the heels, the robe pools round the
 * knees and hides the legs, and the paving hides what is under it.
 */
const SEATED = 0.5;
/** Seconds the doorway crowd takes to step aside as the man rises. */
const PARTING = 1.5;
/**
 * Mark 2:3–4: four came carrying him, and could not come near for the crowd. They stand with
 * the mat in the lane before the door, clear of the house's front wall at z = -6, having come
 * up it over the first seconds of the scene.
 */
const OUTSIDE = { x: -2, z: -8.8 },
  APPROACH = 2.5,
  ARRIVE = 3.2;
/** The top of the roof the four stand on. */
const ROOF_TOP = 3.5;
/** The height the mat's own origin is carried at, its poles at the bearers' hands. */
const CARRIED = 0.86;
/** Where the mat rests on the floor: its poles' undersides are .017 above its own origin. */
const LAID = -0.015;
/**
 * Mark 2:4: they let down the mat. They are still letting it down, more and more gently, for as
 * long as the scene is read: any lower, and the roof they stand on would hide the man.
 */
const LET_DOWN = 2.35,
  LETTING = 7;
/** He is modeled from the feet up, so lying down he is set back to lie along the mat's middle. */
const LYING = { above: 0.07, along: -0.94 };
/**
 * Mark 2:12: he arose, and immediately took up the mat. Standing by 1.4 s, he stoops for it
 * over the 1.2 s pick-up, rolled up in his hands from its lowest point, and goes out after.
 * He turns about to the mat behind him as he stoops, and to the door again before he goes.
 */
const STOOP = 1.4,
  STOOPED = 1.2,
  TURN = 0.4,
  GOING = 1.3,
  STEP_OFF = 0.3;
/** Out at the door, across the street and home down the lane the four came up. */
const WAY_HOME: readonly Point[] = [
  { x: 0, z: -7.5 },
  { x: 0, z: -8.9 },
  { x: -2, z: -9.4 },
  { x: -2, z: -20 },
];
/** When he sets out for the door, counted from when he began to rise, and when he comes to it. */
const SETS_OUT = STOOP + STOOPED + TURN,
  TO_DOOR = LYING.along - WAY_HOME[0]!.z,
  AT_DOOR = SETS_OUT + TO_DOOR / GOING + STEP_OFF;
/**
 * How many seconds on a page turned to with the motion stopped is shown: played out, but with the
 * man still in sight on his way out. Each is by then so far into what he is doing.
 */
const heldAt = (id: RoofSceneId) => (id === 'rise' ? SETS_OUT + 1 : id === 'amazement' ? 0 : 12),
  HOLDS = 1;
/** Seconds a gesture is repeated for, and within which the last of a crowd has begun his. */
const GESTURES = { last: 8, within: 1.8 };
/** How far along a way of straight stretches, and the point last headed for. */
function along(way: readonly Point[], covered: number): { at: Point; to: Point; done: boolean } {
  for (const [i, to] of way.slice(1).entries()) {
    const from = way[i]!,
      length = Math.hypot(to.x - from.x, to.z - from.z);
    if (covered < length) {
      const t = covered / length;
      const at = { x: from.x + (to.x - from.x) * t, z: from.z + (to.z - from.z) * t };
      return { at, to, done: false };
    }
    covered -= length;
  }
  return { at: way.at(-1)!, to: way.at(-1)!, done: true };
}
/** The whole of his way, from where he lay. */
const HOME = WAY_HOME.reduce(
  ({ far, from }, to) => ({ far: far + Math.hypot(to.x - from.x, to.z - from.z), from: to }),
  { far: 0, from: { x: 0, z: LYING.along } },
).far;
const DOORWAY_PARTED: readonly (readonly [number, number])[] = [
  [1.4, -5.2],
  [-1.4, -4.4],
  [2.2, -4.2],
  [1.4, -7.2],
  [2.3, -6.8],
];
/** What stands about the gathering house of its own, its walls, roof and seats aside. */
const HOUSE_STORES = houseLayout.decor.filter(
  (p) => p.asset === 'lampstand' || p.asset === 'amphora',
);
/** The fine ground about the house: past it the land rises in the backdrop's broad hills. */
const HOUSE_RESERVE = { minX: -18, maxX: 18, minZ: -18, maxZ: 18 };
/** The street before the door, the lane the four come up, and the ways round to the neighbors. */
export const HOUSE_LANES: [Point, Point, number][] = [
  [{ x: 0, z: -6.4 }, { x: 0, z: -8.8 }, 2.6],
  // The street and the lane that leaves it run on out of sight over the land about the house.
  [{ x: -46, z: -8.9 }, { x: 46, z: -8.9 }, 3.4],
  [{ x: -2, z: -8.9 }, { x: -2, z: -46 }, 2.6],
  [{ x: -9.2, z: -8.9 }, { x: -9.2, z: 10.2 }, 1.8],
  [{ x: 9.2, z: -8.9 }, { x: 9.2, z: 10.2 }, 1.8],
  [{ x: -17, z: 10.2 }, { x: 17, z: 10.2 }, 2],
];
/**
 * Capernaum stands close round the house, as it does round the one the traveler walks up to:
 * homes behind it and down either side, all north of the street, where no shot looks through one.
 */
export const NEIGHBOR_HOMES: readonly Decor[] = [
  { asset: 'house', x: -8, z: 14, rotation: Math.PI },
  { asset: 'house_large', x: 0.5, z: 14.6, rotation: Math.PI },
  { asset: 'house', x: 9, z: 14, rotation: Math.PI },
  { asset: 'house', x: -13.6, z: 3.6, rotation: Math.PI / 2 },
  { asset: 'house_large', x: 14, z: 2.6, rotation: -Math.PI / 2 },
  { asset: 'olive', x: -14, z: 13.6, scale: 1.3 },
  { asset: 'olive', x: 14.6, z: 7.9, scale: 1.3 },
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
  roof: {
    alpha: -0.9,
    beta: 0.46,
    radius: 15,
    target: [0, 2.2, 0],
    roof: true,
    patient: 'Recline',
  },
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
  /** How long the man had been rising and going as the scene of their amazement opened. */
  private since = AT_DOOR;
  private roof!: Model;
  private ropes: Mesh[] = [];
  /** Where nothing is moved or turned: hands are measured in the room's own meters. */
  private space: TransformNode;
  private state: GameState;
  private time = 0;
  private readingBounds?: ScreenRect;
  private last = 0;
  private cadence = new PausedCadence();
  private paused = true;
  private reduced = false;
  private still = false;
  private low = false;
  private stage: StageEnvironment;
  private shots!: ShotDirector;
  private composed = false;
  private cover?: GroundCover;
  private lamps: Fire[] = [];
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
    this.library = new AssetLibrary(this.scene, this.stage.shadow, this.stage.contact);
    const lane = CreateGround(
      'house-surroundings',
      { width: 60, height: 60, subdivisions: 60 },
      this.scene,
    );
    lane.material = this.stage.material('surrounding-earth', '#ffffff');
    lane.position.y = -0.02;
    paintGround(lane, 'village', { reserve: HOUSE_RESERVE });
    lane.receiveShadows = true;
    lane.isPickable = false;
    backdropTerrain(this.scene, {
      reserve: HOUSE_RESERVE,
      size: 150,
      style: 'village',
    });
    wornPaths(this.scene, 'lanes-by-the-house', HOUSE_LANES, (p) =>
      wayHeight(p, { reserve: HOUSE_RESERVE }),
    );
    // Packed earth under the whole house, so no grass shows between its paving and its walls.
    const bed = CreateGround('house-bed', { width: 12.2, height: 12.2 }, this.scene);
    bed.material = this.stage.material('house-bed-earth', '#7d725d');
    bed.receiveShadows = true;
    bed.isPickable = false;
    // The room the traveler came in by, and goes back to, has this floor of laid stones.
    flagstoneFloor(
      this.scene,
      'house-floor',
      { min: -5.8, max: 5.8 },
      () => true,
      () => 0,
    );
    this.space = new TransformNode('roof-space', this.scene);
    const ropeMaterial = new StandardMaterial('lowering-cords', this.scene);
    ropeMaterial.diffuseColor = Color3.FromHexString('#927c4f');
    for (let i = 0; i < 4; i++) {
      const rope = CreateTube(
        'lowering-rope',
        {
          path: Array.from({ length: 5 }, (_, n) => new Vector3(0, n, 0)),
          radius: 0.0175,
          tessellation: 6,
          updatable: true,
        },
        this.scene,
      );
      rope.material = ropeMaterial;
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
    this.stage.contact.add(this.mat.root, 0.6, 2);
    this.rolled = this.library.instantiate('mat_rolled', 'carried-mat');
    const make = (id: string, asset: ActorAsset, x: number, z: number) => {
      const actor = new Actor(this.library.instantiate(asset, id), true);
      // Seconds a hand takes to rise or fall between one thing and the next.
      actor.transition = 0.4;
      actor.begins = ownMoment(this.actors.size);
      actor.root.position.set(x, 0, z);
      actor.face({ x: 0, z: 0 });
      this.actors.set(id, actor);
      return actor;
    };
    make('jesus', 'jesus', 0, 3);
    make('patient', 'healed_man', 0, 0).breathesLying = true;
    for (let i = 0; i < 4; i++)
      make('bearer-' + i, 'bearer', i % 2 ? 1.25 : -1.25, i < 2 ? -1.2 : 1.2).begins = i / 4;
    for (let i = 0; i < 8; i++)
      make('neighbor-' + i, 'villager', i < 4 ? -3.5 : 3.5, -2 + (i % 4) * 1.5);
    // The two who sit through the account share a bench along the wall and look into the room,
    // seated as every neighbor on a bench is: skirt over the lap, hem hanging from the knees.
    const bench = this.library.instantiate('bench', 'house-bench');
    bench.root.position.set(-3.5, 0, -1.25);
    bench.root.rotation.y = Math.PI / 2;
    for (const i of [0, 1]) {
      const sitter = this.actors.get('neighbor-' + i)!;
      sitter.root.position.y = ON_BENCH;
      sitter.face({ x: 0, z: sitter.root.position.z });
    }
    for (let i = 0; i < DOORWAY_CROWD.length; i++)
      make('doorway-listener-' + i, 'villager', ...DOORWAY_CROWD[i]!);
    // The room is furnished as it is when the traveler stands in it.
    dressVillage(this.scene, this.library, 'gathering-house');
    for (const p of [...HOUSE_STORES, ...NEIGHBOR_HOMES]) {
      const model = this.library.instantiate(p.asset, 'house-scenery:' + p.asset);
      model.root.position.set(p.x, 0, p.z);
      model.root.rotation.y = p.rotation ?? 0;
      model.root.scaling.setAll(p.scale ?? 1);
      if (p.asset === 'lampstand') this.lamps.push(lampFire(this.scene, p, 0));
    }
    for (const [i, { at }] of FLOOR_CROWD.entries()) make('floor-listener-' + i, 'villager', ...at);
    this.cover = new GroundCover(this.library, {
      radius: 26,
      seed: 7,
      height: (p) => scatterHeight(p, { reserve: HOUSE_RESERVE }),
      density: 0.7,
      pathDistance: (p) => pathDistance(p, HOUSE_LANES),
      allowed: (p) =>
        (Math.abs(p.x) > 6.8 || Math.abs(p.z) > 6.8) &&
        !NEIGHBOR_HOMES.some((home) => Math.hypot(p.x - home.x, p.z - home.z) < 3.2),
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
      (this.still ||
        compositions[from].roof !== compositions[to].roof ||
        turnsBack(ROOF_SCENES, from, to));
    if (changed) {
      this.arriving = from === 'house' && to === 'bearers' && !this.still;
      // Read on before he is at the door, he goes on rising, takes up the mat and follows.
      this.since =
        from === 'rise' && this.composed && !this.still ? Math.min(this.time, AT_DOOR) : AT_DOOR;
    }
    this.state = structuredClone(state);
    if (changed) this.time = this.still ? heldAt(to) : 0;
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
    // Found so, or the shot having cut, everyone is whole in what he does there.
    const found = !this.composed || this.cut;
    this.composed = true;
    this.cut = false;
    this.roof?.root.setEnabled(c.roof);
    const lowering = id === 'roof';
    const before = id === 'house' || id === 'bearers';
    const rising = id === 'rise',
      raised = rising || id === 'amazement';
    const since = this.reduced ? AT_DOOR : this.since;
    const clock = rising ? this.time : since + this.time;
    const stoop = raised && !this.reduced ? (clock - STOOP) / STOOPED : 1;
    const gathered = raised && stoop >= 0.5;
    const leaving = raised && stoop >= 1;
    const coming =
      id === 'bearers' && this.arriving && !this.reduced ? Math.min(this.time / ARRIVE, 1) : 1;
    // Still coming up the lane, at no more than a walk with their load.
    const behind = APPROACH * (1 - coming * coming * (3 - 2 * coming));
    const walking = coming < 1;
    const height = lowering
      ? this.reduced
        ? LET_DOWN
        : LET_DOWN + (3.45 - LET_DOWN) * (1 - Math.min(this.time / LETTING, 1)) ** 2
      : before
        ? CARRIED
        : LAID;
    this.mat?.root.position.set(before ? OUTSIDE.x : 0, height, before ? OUTSIDE.z - behind : 0);
    this.mat?.root.setEnabled(id !== 'house' && !gathered);
    this.rolled?.root.setEnabled(gathered);
    for (const [name, actor] of this.actors) {
      let clip: ActorClip = 'Idle',
        halted = false;
      if (name === 'jesus')
        clip = ['forgiven', 'authority', 'rise'].includes(id) ? 'Gesture' : 'Idle';
      if (name === 'patient') {
        actor.root.setEnabled(id !== 'house');
        const upright = raised && !this.reduced ? Math.min(clock / STOOP, 1) : 1;
        // From where he lay to the door as he rises, and home from it as they are amazed.
        // Read on at the door he sets off afresh, and before it he goes on as he was going.
        const toDoor = onTheWay((rising ? clock : since) - SETS_OUT, TO_DOOR, GOING, STEP_OFF);
        const onward = onTheWay(
          rising ? 0 : clock - Math.max(since, SETS_OUT),
          HOME - toDoor.covered,
          GOING,
          STEP_OFF,
          toDoor.pace,
        );
        const gone = toDoor.covered + onward.covered;
        const way = along(
          [{ x: 0, z: LYING.along }, ...(rising ? WAY_HOME.slice(0, 1) : WAY_HOME)],
          leaving ? gone : 0,
        );
        if (raised)
          actor.root.position.set(way.at.x, (LAID + LYING.above) * (1 - upright), way.at.z);
        else
          actor.root.position.set(
            before ? OUTSIDE.x : 0,
            height + LYING.above,
            (before ? OUTSIDE.z - behind : 0) + LYING.along,
          );
        // Lying, his feet are to the door, and so is his face as he stands.
        if (!leaving || rising) actor.root.rotation.y = 0;
        if (raised && !this.reduced && (rising || clock < SETS_OUT)) {
          const about = (from: number) => Math.min(Math.max((clock - from) / TURN, 0), 1);
          actor.root.rotation.y = Math.PI * (about(STOOP) + about(STOOP + STOOPED));
        } else if (leaving && !way.done && distance(way.at, way.to) > 0.05)
          // Rounding a corner of the street over a moment, as he walks. Over the last of the
          // way he keeps his heading: on the mark itself he turned right about.
          if (dt > 0 && gone > 0 && !this.reduced) actor.steer(way.to, dt, 6);
          else actor.face(gone > 0 ? way.to : { x: way.at.x, z: way.at.z - 1 });
        this.stage.contact.upright(actor.root, raised);
        // Stopped at the door, or gone home, he stands rather than treading in place.
        halted = leaving && way.done;
        // He steps round toward the door before he goes, rather than turning like a post.
        const about = clock < SETS_OUT + STEP_OFF ? GOING : 0;
        actor.setStrideSpeed(way.done ? 0 : Math.max(about, rising ? toDoor.pace : onward.pace));
        clip = leaving ? 'MatCarry' : raised ? (stoop >= 0 ? 'PickUp' : 'Rise') : c.patient;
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
        const side = i % 2 ? 1 : -1,
          end = i < 2 ? -1 : 1;
        if (before)
          // Beside the poles, two before and two behind, the near hand on the pole's knotted end.
          actor.root.position.set(
            OUTSIDE.x + side * 0.79,
            0,
            OUTSIDE.z - behind + (end < 0 ? -1.4 : 0.6),
          );
        else if (lowering) actor.root.position.set(side * 1.32, ROOF_TOP, end * 1.4);
        else actor.root.position.set(side * 1.25, 0, end * 1.3);
        // They face the way they go, and stand so before the crowd at the door.
        if (before) actor.face({ x: actor.root.position.x, z: actor.root.position.z + 1 });
        if (walking) {
          // The stride keeps pace with the eased approach, from a standstill to a standstill.
          actor.setStrideSpeed(((APPROACH * 6) / ARRIVE) * coming * (1 - coming));
        } else {
          if (!before) actor.face({ x: 0, z: 0 });
          // Come to a stop, they stand under the mat rather than treading in place.
          halted = before;
          if (!before) actor.setStrideSpeed(3.25);
        }
        clip = lowering ? 'Haul' : before ? 'Carry' : 'Idle';
      }
      if (name.startsWith('doorway-listener-')) {
        const i = Number(name.at(-1));
        actor.root.setEnabled(!this.low || i % 2 === 0);
        const [x0, z0] = DOORWAY_CROWD[i]!,
          [x1, z1] = DOORWAY_PARTED[i]!;
        // They step aside for him as he rises, before he reaches the door, rather than all
        // standing elsewhere at once as the shot changes.
        const aways = !raised ? 0 : this.reduced ? 1 : Math.min(clock / PARTING, 1),
          step = stroll(aways);
        actor.root.position.set(x0 + (x1 - x0) * step, 0, z0 + (z1 - z0) * step);
        // Those outside look in toward the teacher; once parted, all watch the man go out.
        const aside = step > 0 && step < 1;
        const toward = aside ? { x: x1, z: z1 } : { x: 0, z: raised ? -6 : 3 };
        if (found || this.reduced) actor.face(toward);
        else if (aside) actor.steer(toward, dt, 8);
        else actor.turnTo(toward, dt, 8);
        clip = id === 'amazement' ? 'Gesture' : 'Idle';
        if (aside) {
          actor.setStrideSpeed((Math.hypot(x1 - x0, z1 - z0) / PARTING) * strollPace(aways));
          clip = 'Walk';
        }
      }
      if (name.startsWith('floor-listener-')) {
        const i = Number(name.split('-').at(-1));
        const { at, back = at } = FLOOR_CROWD[i]!;
        const [x, z] = before ? at : back;
        actor.root.setEnabled(!this.low || i % 2 === 0);
        actor.root.position.set(x, -SEATED, z);
        actor.face({ x: 0, z: 3 });
        clip = id === 'amazement' && i % 3 === 0 ? 'Gesture' : 'Listen';
      }
      if (name.startsWith('neighbor-')) {
        actor.root.setEnabled(!this.low || Number(name.at(-1)) % 4 < 2);
        clip = Number(name.at(-1)) < 2 ? 'BenchSit' : id === 'amazement' ? 'Gesture' : 'Idle';
      }
      // A gesture runs its course, each beginning it when it comes to him, and then he stands.
      if (clip === 'Gesture' && !this.reduced && !this.still) {
        const since = this.time - (name === 'jesus' ? 0 : actor.begins * GESTURES.within);
        if (since < 0 || since >= GESTURES.last)
          clip = name.startsWith('floor-') ? 'Listen' : 'Idle';
      }
      if (found) {
        actor.setClip(clip);
        actor.settle();
      }
      // Each of the four lets the cord through his hands in his own time, as fast as it goes
      // down, and holds it once the mat hangs where it will.
      const hauls = clip === 'Haul';
      const slows = hauls ? Math.max(1 - this.time / LETTING, 0) : 1;
      if (found && this.still) actor.sample(clip, HOLDS, this.reduced);
      else if (halted && !this.reduced)
        actor.standCarrying(dt, this.paused || !dt, clip === 'MatCarry' ? clip : 'Carry');
      else if (!this.paused || (dt === 0 && this.time === 0) || this.reduced)
        actor.sample(clip, dt * slows, this.reduced);
    }
    this.ropes.forEach((rope, i) => {
      rope.setEnabled(lowering);
      if (lowering) this.payOut(rope, i, height);
    });
  }
  /** From the knot on the mat up through both of a bearer's hands, its slack beside him. */
  private payOut(rope: Mesh, i: number, height: number): void {
    const bearer = this.actors.get('bearer-' + i)!,
      [left, right] = (['left', 'right'] as const).map((side) =>
        handGrip(bearer, side, this.space),
      ) as [Vector3, Vector3];
    const aside = right.subtract(left);
    aside.y = 0;
    aside.normalize();
    const back = bearer.root.position.subtract(left.add(right).scale(0.5));
    back.y = 0;
    back.normalize();
    const slack = bearer.root.position.add(aside.scale(0.52));
    slack.y = ROOF_TOP + 0.02;
    CreateTube(
      'lowering-rope',
      {
        path: [
          new Vector3(i % 2 ? 0.5 : -0.5, height + 0.06, i < 2 ? -1 : 1),
          left,
          right,
          slack,
          slack.add(back.scale(0.6)),
        ],
        radius: 0.0175,
        instance: rope,
      },
      this.scene,
    );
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
    for (const lamp of this.lamps) lamp.tick(this.time, this.reduced);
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
  setStill(still: boolean): void {
    this.still = still;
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
    for (const lamp of this.lamps) lamp.dispose();
    this.library.dispose();
    this.stage.dispose();
    this.scene.dispose();
  }
}
