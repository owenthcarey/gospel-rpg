import type { ScreenRect } from '../../game/presence';
import { frameSubject } from '../presentation/framing';
import { ShotDirector, turnsBack } from '../presentation/shots';
import {
  backdropTerrain,
  paintGround,
  scatterHeight,
  wayHeight,
  wornPaths,
} from '../presentation/ground';
import { StageEnvironment } from '../environment/stage';
import { GroundCover } from '../environment/cover';
import { ThreshingFloor } from '../environment/floor';
import type { Decor } from '../../content/campaign/layouts';
import { roadLayouts } from '../../content/road/layouts';
import { pathDistance } from '../../content/terrain';
import { environmentFor } from '../../content/environment';
import { Scene } from '@babylonjs/core/scene';
import type { Engine } from '@babylonjs/core/Engines/engine';
import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import type { GameState, Point, Settings } from '../../game/types';
import { NAIN_ASSETS, type ActorAsset, type ActorClip, type AssetId } from '../../content/assets';
import { onTheWay, settles } from '../../game/rounds';
import { WALK_ROUND, strideRate } from '../../game/run';
import { NAIN_SCENES, type NainSceneId } from '../../game/road/types';
import { AssetLibrary, type Model } from '../assets';
import { Actor, ownMoment } from '../actors/actor';
import type { RegionView } from './types';
import { PausedCadence } from '../presentation/cadence';
import { SAT_UP, drawnIn, risePhase } from '../presentation/getting-up';

interface Composition {
  alpha: number;
  beta: number;
  radius: number;
  target: [number, number, number];
}
const compositions: Record<NainSceneId, Composition> = {
  approach: { alpha: -1.05, beta: 0.83, radius: 23, target: [0, 1, 0] },
  procession: { alpha: -1.1, beta: 0.9, radius: 16, target: [0, 1, 1] },
  compassion: { alpha: -1.5, beta: 0.92, radius: 14, target: [-1, 1, 0] },
  command: { alpha: -1.15, beta: 0.95, radius: 14, target: [0, 1, 0] },
  restored: { alpha: -1.15, beta: 0.9, radius: 15, target: [-0.5, 1, 0] },
  wonder: { alpha: -1.1, beta: 0.82, radius: 20, target: [0, 1, 0] },
};
/**
 * This is the gate the traveler walks up to at Nain, so the town within its walls and the
 * threshing floor without are that place's own, moved to where the scene's gate stands and
 * laid on level ground.
 */
const TOWN = roadLayouts['nain-gate'];
const GATE = 6;
const NORTH = GATE - TOWN.decor.find((p) => p.asset === 'town_gate')!.z;
/** The fig outside the gate would stand between the shots and the widow. */
const TOWN_SCENERY: readonly Decor[] = TOWN.decor
  .filter((p) => p.asset !== 'fig_tree')
  .map((p) => ({ ...p, z: p.z + NORTH }));
/**
 * The fine ground about the gate: past it the land rises in the backdrop's broad hills, whose
 * corners lie three metres apart.
 */
const TOWN_RESERVE = { minX: -30, maxX: 30, minZ: -21, maxZ: 27 };
/** Whether a plant has room here: none grows in the town's walls, its gate or its houses. */
const clearOfTown = (p: Point): boolean =>
  !TOWN_SCENERY.some(({ asset, x, z, rotation }) => {
    const dx = Math.abs(p.x - x),
      dz = Math.abs(p.z - z);
    if (asset === 'town_gate') return dx < 5.5 && dz < 1.4;
    if (asset === 'low_wall') return rotation ? dx < 0.6 && dz < 1.8 : dx < 1.8 && dz < 0.6;
    return Math.hypot(dx, dz) < (asset.startsWith('house') ? 3.6 : 0.9);
  });
/** The town's own ways, but for the road up to the gate: here it is wide enough for two crowds. */
export const TOWN_WAYS: [Point, Point, number][] = [
  // The road they come by runs on out of sight over the land before the town.
  [{ x: 0, z: -50 }, { x: 0, z: GATE }, 4.2],
  ...TOWN.paths.map(([a, b, width]): [Point, Point, number] => [
    { x: a.x, z: Math.max(a.z + NORTH, GATE) },
    { x: b.x, z: b.z + NORTH },
    width,
  ]),
];
/**
 * Luke 7:12: "Many people of the city were with her." Beyond those about the bier, more follow
 * her out through the gate and stand on her side of the road.
 */
const MOURNERS: readonly (readonly [number, number])[] = [
  [-0.6, 5.9],
  [-4.1, 3.5],
  [0.6, 6.9],
  [-5.2, 2.7],
  [-0.5, 8.1],
  [-5.4, 4.2],
  [0.7, 9.2],
];
/**
 * Luke 7:11: "Many of his disciples, along with a great multitude, went with him." They come up
 * the road behind the rest, and gather at its west side once he has stopped at the bier. Their
 * places are dealt so that none walks through another on the way.
 */
const MULTITUDE: readonly {
  road: readonly [number, number];
  by: readonly [number, number];
}[] = [
  { road: [-0.6, -8.4], by: [-4.8, -2.3] },
  { road: [0.8, -8.7], by: [-6.1, -3] },
  { road: [-1.7, -9.4], by: [-6, -1.3] },
  { road: [1.9, -9.6], by: [-3.9, -5] },
  { road: [0.1, -10], by: [-7.2, -2] },
  { road: [-0.9, -11.1], by: [-5, -4] },
  { road: [1.1, -11.2], by: [-3.7, -3.3] },
];
/**
 * Seconds the cast takes to walk from one tableau's places to the next, and at the longest, for
 * those at the back of the crowd, who go at about so many meters a second.
 */
const WALK = 3,
  LONGEST = 6.6,
  PACE = 1.35;
/** Seconds after which a tableau has played out. */
const SETTLED = 8;
/** Seconds in which the last of the people has begun to raise his hands. */
const LAST_BEGINS = 1.8;
/** Then too, for a page turned to with the motion stopped, but with hands still raised. */
const HELD = 7;
/** Seconds over which someone turns to a new heading. */
const TURN = 0.4;
/** How far along his way, in meters, a walker looks as he turns a corner in it. */
const LOOKS_AHEAD = 0.6;
/** Seconds a hand takes to rise or fall between one thing and the next. */
const MOVES = 0.4;
/** How the four go with the bier: each step in and out of the walk, and the setting of it down. */
const STEP_OFF = 0.3,
  SET_DOWN = 0.8;
/**
 * Luke 7:15, in seconds: he sits up on the bier as it is held, the four set it down with him, he
 * stands up from it, and then he goes to his mother.
 */
const SITS = 2,
  LOWERS = 2.3,
  RISES = LOWERS + SET_DOWN,
  GIVEN = RISES + 1.3;
/** The bier's height at the hands of four who stand, how far walking hands lift it, and laid down. */
const BORNE = 0.84,
  LIFT = 0.07,
  LAID = 0.08;
/** Seconds in one round of the walk, played as it was drawn. */
const STRIDE = WALK_ROUND;
/** Each checkpoint owns a complete tableau. Motion illustrates text and never awards progress. */
export class NainRegion implements RegionView {
  readonly scene: Scene;
  private camera: ArcRotateCamera;
  private library: AssetLibrary;
  private actors = new Map<string, Actor>();
  private frame!: Model;
  private state: GameState;
  private time = 0;
  /** Seconds the cast has stood here, unlike `time` never held still at the tableau's end. */
  /** The scene's clock and the breathing one when it was last composed. */
  private composedAt: [number, number] = [0, 0];
  private breathing = 0;
  private readingBounds?: ScreenRect;
  private last = 0;
  private cadence = new PausedCadence();
  private paused = true;
  private reduced = false;
  private low = false;
  private stage: StageEnvironment;
  private shots!: ShotDirector;
  private composed = false;
  /**
   * Where each figure, and the bier, stood when the tableau last changed. The camera eases
   * between shots, and the cast walks to their new places with it rather than jumping there.
   */
  private departures = new Map<string, Vector3>();
  /** Which way each figure faced then, to turn from rather than snap round. */
  private headings = new Map<string, number>();
  /** How far each walker is through a stride, the bier's four as one, and was as the tableau changed. */
  private strides = new Map<string, number>();
  private stridesFrom = new Map<string, number>();
  /** How fast each walker goes, in meters a second, and went as the tableau changed. */
  private paces = new Map<string, number>();
  private pacesFrom = new Map<string, number>();
  /** How near a full walk the bier's four go, and went as the tableau changed. */
  private pace = 0;
  private paceFrom = 0;
  private phase?: string;
  private phaseStart = 0;
  private still = false;
  private cover?: GroundCover;
  private floors: ThreshingFloor[] = [];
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
      'nain-camera',
      -1.1,
      0.85,
      22,
      new Vector3(0, 1, 0),
      this.scene,
    );
    this.camera.minZ = 0.1;
    this.shots = new ShotDirector(this.camera);
    this.camera.maxZ = 100;
    this.stage = new StageEnvironment(this.scene, this.camera, environmentFor('nain-account'), {
      quality,
      sky: 120,
      horizon: { center: { x: 0, z: 6 }, radius: 60, seed: 31 },
      shadowCenter: new Vector3(0, 0, 2),
    });
    this.library = new AssetLibrary(this.scene, this.stage.shadow, this.stage.contact);
    const floor = CreateGround(
      'nain-earth',
      { width: 70, height: 70, subdivisions: 70 },
      this.scene,
    );
    floor.material = this.stage.material('nain-earth-matte', '#ffffff');
    paintGround(floor, 'dry', { reserve: TOWN_RESERVE });
    floor.receiveShadows = true;
    floor.isPickable = false;
    wornPaths(this.scene, 'gate-road', TOWN_WAYS, (p) => wayHeight(p, { reserve: TOWN_RESERVE }));
    backdropTerrain(this.scene, {
      reserve: TOWN_RESERVE,
      size: 200,
      style: 'dry',
    });
  }
  async load(progress: (message: string) => void): Promise<void> {
    await this.library.load(NAIN_ASSETS, (n, total) =>
      progress(`Preparing At the gate · ${n} of ${total}`),
    );
    const town = new Map<AssetId, Model[]>();
    for (const p of TOWN_SCENERY) {
      const model = this.library.instantiate(p.asset, 'nain-town:' + p.asset);
      model.root.position.set(p.x, 0, p.z);
      model.root.rotation.y = p.rotation ?? 0;
      model.root.scaling.setAll(p.scale ?? 1);
      model.root.scaling.x *= p.scaleX ?? 1;
      town.set(p.asset, [...(town.get(p.asset) ?? []), model]);
    }
    for (const [asset, models] of town) this.library.batch(asset, models);
    for (const floor of TOWN.floors ?? [])
      this.floors.push(new ThreshingFloor(this.library, { ...floor, z: floor.z + NORTH }, () => 0));
    for (const smoke of TOWN.smoke ?? [])
      this.stage.atmosphere.addSmoke(new Vector3(smoke.x, smoke.y, smoke.z + NORTH), smoke.scale);
    this.frame = this.library.instantiate('procession_frame', 'procession-frame');
    this.stage.contact.add(this.frame.root, 0.75, 1.8);
    const make = (id: string, asset: ActorAsset) => {
      const actor = new Actor(this.library.instantiate(asset, id), true);
      actor.transition = MOVES;
      actor.begins = ownMoment(this.actors.size);
      this.actors.set(id, actor);
    };
    make('jesus', 'jesus');
    make('mother', 'widow');
    make('son', 'young_man');
    for (let i = 0; i < 4; i++) make('bearer-' + i, 'bearer');
    for (let i = 0; i < 10; i++) make('neighbor-' + i, i % 3 ? 'villager' : 'hannah');
    for (const i of MOURNERS.keys())
      make('city-neighbor-' + i, i % 3 === 1 ? 'hannah' : 'villager');
    for (const i of MULTITUDE.keys())
      make('road-neighbor-' + i, i % 3 === 1 ? 'hannah' : 'villager');
    this.cover = new GroundCover(this.library, {
      center: { x: 0, z: 3 },
      radius: 26,
      seed: 7,
      height: (p) => scatterHeight(p, { reserve: TOWN_RESERVE }),
      pathDistance: (p) => pathDistance(p, TOWN_WAYS),
      allowed: (p) =>
        clearOfTown(p) &&
        !this.floors.some(
          ({ floor }) => Math.hypot(p.x - floor.x, p.z - floor.z) < floor.radius + 0.6,
        ),
    });
    this.compose();
    await this.scene.whenReadyAsync();
  }
  update(state: GameState): void {
    const from = this.state.road.chapter.checkpoint ?? 'approach',
      to = state.road.chapter.checkpoint ?? 'approach';
    const still = this.still && from !== to;
    if (from !== to) this.time = still ? HELD : 0;
    if (still || turnsBack(NAIN_SCENES, from, to)) {
      this.phase = undefined;
      this.composed = false;
    }
    this.state = structuredClone(state);
    this.compose();
  }
  /**
   * Eases a figure on from where it stood toward its place in this tableau, by way of a point
   * clear of the others if given; while it walks, returns the point it is heading for, and the
   * seconds until it is there.
   */
  private walk(
    name: string,
    place: Vector3,
    via?: Point,
  ): { heading: Point; left: number } | undefined {
    const from = this.departures.get(name);
    if (!from) return;
    const to = place.clone(),
      since = this.time - this.phaseStart;
    const near = Math.hypot(place.x - from.x, place.z - from.z);
    if (near < 0.3) {
      // Less than a step away, he shifts there where he stands, or in one last step.
      const already = ((this.pacesFrom.get(name) ?? 0) * TURN) / Math.max(near, 0.001);
      Vector3.LerpToRef(from, to, settles(since / TURN, already), place);
      return;
    }
    const turn = via && new Vector3(via.x, (from.y + to.y) / 2, via.z),
      first = turn ? Vector3.Distance(from, turn) : 0;
    const far = first + Vector3.Distance(turn ?? from, to),
      { covered: along, left } = this.goes(name, far, since);
    if (!left) return;
    if (!turn) {
      Vector3.LerpToRef(from, to, along / far, place);
      return { heading: to, left };
    }
    const at = (distance: number, point: Vector3) =>
      distance < first
        ? Vector3.LerpToRef(from, turn, distance / first, point)
        : Vector3.LerpToRef(
            turn,
            to,
            Math.min((distance - first) / Vector3.Distance(turn, to), 1),
            point,
          );
    at(along, place);
    // He looks half a step ahead, and so goes round the corner rather than turning on it.
    return { heading: at(along + LOOKS_AHEAD, new Vector3()), left };
  }
  /**
   * How a walker gets along a way of `far` meters. Each takes the time his own way asks, rather
   * than the hindmost running to keep up; and read on in the middle of a walk, he goes on at the
   * pace he had rather than stopping dead to set off again.
   */
  private goes(name: string, far: number, since: number) {
    const takes = Math.min(Math.max(far / PACE, WALK), LONGEST),
      already = this.pacesFrom.get(name) ?? 0;
    const way = onTheWay(
      since,
      far,
      Math.max(far / (takes - STEP_OFF), already),
      STEP_OFF,
      already,
    );
    this.paces.set(name, way.pace);
    return way;
  }
  /** How far through a stride a walker is, `covered` meters on, from where the last one left him. */
  private stride(name: string, covered: number): number {
    const since = Math.max(this.time - this.phaseStart, 0.001);
    const strides = (since * strideRate(covered / since)) / STRIDE;
    const at = ((this.stridesFrom.get(name) ?? 0) + strides) % 1;
    this.strides.set(name, at);
    return at;
  }
  /**
   * Places the bier: out from the gate along the road, still while Jesus meets the widow, then
   * down once her son has sat up on it. Says how near a full walk the four with it go, how far
   * they have come, and how far through stooping to set it down.
   */
  private carry(id: NainSceneId, approaching: boolean) {
    const at = this.frame.root.position,
      from = this.departures.get('frame'),
      since = this.time - this.phaseStart;
    const start = from ?? new Vector3(0, BORNE, id === 'procession' && !this.reduced ? 1.5 : 0);
    const to = { x: 0, z: approaching ? 3 : 0 };
    const walks =
      !this.reduced && !approaching && Math.hypot(to.x - start.x, to.z - start.z) >= 0.3;
    // The last of a step is taken as they come to a stand.
    const far = Math.hypot(to.x - start.x, to.z - start.z),
      way = walks ? this.goes('frame', far, since) : undefined;
    const already = ((this.pacesFrom.get('frame') ?? 0) * TURN) / Math.max(far, 0.001),
      share = way ? way.covered / far : from ? settles(since / TURN, already) : 1;
    at.x = start.x + (to.x - start.x) * share;
    at.z = start.z + (to.z - start.z) * share;
    // Read on in the middle of their walk, they go on walking, or come to a stand.
    const pace = this.reduced
      ? 0
      : way
        ? Math.max(Math.min(this.paceFrom + since / STEP_OFF, way.left / STEP_OFF, 1), 0)
        : Math.max(this.paceFrom - since / STEP_OFF, 0);
    this.pace = pace;
    // Hurried on to the people's response, they finish setting it down; already down, it stays.
    const held = id === 'wonder' && from !== undefined && from.y > LAID + 0.01;
    const lowered =
      id === 'restored' && !this.reduced
        ? Math.max(this.time - LOWERS, 0) / SET_DOWN
        : held
          ? since / SET_DOWN
          : id === 'restored' || id === 'wonder'
            ? 2
            : 0;
    const down = Math.min(lowered, 1);
    at.y = (held ? Math.min(from.y, BORNE) : BORNE) + LIFT * pace;
    at.y += (LAID - at.y) * down * down * (3 - 2 * down);
    return {
      pace,
      stride: pace ? this.stride('frame', Math.hypot(at.x - start.x, at.z - start.z)) : 0,
      stoop: lowered / 2,
    };
  }
  /**
   * Turns a figure from the way it faced when the tableau changed to the way it faces now, and
   * by `last` of the way on from there to its facing on arrival.
   */
  private turn(name: string, actor: Actor, arrived = 0, last = 0): void {
    const from = this.headings.get(name);
    if (from === undefined) return;
    const toward = (a: number, b: number, share: number) =>
      a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * Math.min(Math.max(share, 0), 1);
    const facing = toward(from, actor.root.rotation.y, (this.time - this.phaseStart) / TURN);
    actor.root.rotation.y = toward(facing, arrived, last);
  }
  private face(actor: Actor, target: Point): void {
    actor.face(target);
  }
  private compose(): void {
    if (!this.frame) return;
    const id = this.state.road.chapter.checkpoint ?? 'approach',
      c = compositions[id];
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
        instant: !this.composed || this.reduced,
      },
    );
    const found = !this.composed;
    this.composed = true;
    const approaching = id === 'approach',
      restored = id === 'wonder' || (id === 'restored' && (this.reduced || this.time >= GIVEN));
    // A tableau changes at each checkpoint, and again as the son is given to his mother.
    const phase = id + (restored ? ':restored' : '');
    if (phase !== this.phase) {
      this.departures.clear();
      this.headings.clear();
      this.stridesFrom = this.strides;
      this.strides = new Map();
      this.pacesFrom = this.paces;
      this.paces = new Map();
      this.paceFrom = this.phase === undefined ? 0 : this.pace;
      // A first or reduced-motion composition is immediate.
      if (this.phase !== undefined && !this.reduced) {
        this.departures.set('frame', this.frame.root.position.clone());
        for (const [name, actor] of this.actors) {
          this.departures.set(name, actor.root.position.clone());
          this.headings.set(name, actor.root.rotation.y);
        }
      }
      // Found so, it has been so since the scene began.
      this.phaseStart = this.phase === undefined ? 0 : this.time;
      this.phase = phase;
    }
    // Motion reduced mid-walk sets everyone in place at once.
    if (this.reduced) {
      this.departures.clear();
      this.headings.clear();
    }
    const bier = this.carry(id, approaching);
    const z = this.frame.root.position.z;
    // Between one thing done and the next, hands move; found so, or in reduced motion, they are there.
    const dt =
      found || this.reduced
        ? undefined
        : Math.max(this.time - this.composedAt[0], this.breathing - this.composedAt[1], 0);
    this.composedAt = [this.time, this.breathing];
    let breath = 0;
    for (const [name, actor] of this.actors) {
      let clip: ActorClip = 'Idle';
      breath += 0.7;
      actor.root.setEnabled(true);
      if (name === 'jesus') {
        // He stands out toward the widow, clear of the bearers' line, and at the command touches
        // the bier's near corner, before the front bearer rather than between the two on that
        // side, where the nearer stood across him.
        // He stays at the corner he touched as the young man sits up and goes to his mother, and
        // so stands across from the two of them and hides neither.
        const touching = ['command', 'restored', 'wonder'].includes(id);
        actor.root.position.set(
          approaching ? -1.3 : touching ? -0.98 : -1.9,
          0,
          approaching ? -5 : touching ? -1.45 : -0.45,
        );
        this.face(
          actor,
          id === 'compassion'
            ? { x: -2.9, z: 1 }
            : // Having given him back, he looks to the son and his mother, not the empty bier.
              restored
              ? { x: -3.2, z: -0.2 }
              : { x: 0, z: id === 'command' ? actor.root.position.z : z },
        );
        // He opens his hand to her as he speaks, and again as he gives her son back to her.
        const gives = id === 'restored' && restored && this.time < GIVEN + 2;
        clip = id === 'command' ? 'TouchFrame' : id === 'compassion' || gives ? 'Gesture' : 'Idle';
      } else if (name === 'mother') {
        // Given back her son, she stands across the view from him, so that neither hides
        // the other.
        if (restored) actor.root.position.set(-3.65, 0, -0.45);
        else actor.root.position.set(-2.9, 0, approaching ? 2 : 1);
        this.face(actor, restored ? { x: -2.75, z: 0.05 } : { x: -1.35, z: -0.25 });
      } else if (name === 'son') {
        actor.root.rotation.y = 0;
        this.stage.contact.upright(
          actor.root,
          restored || (id === 'restored' && this.time >= RISES),
        );
        if (restored) {
          actor.root.position.set(-2.75, 0, 0.05);
          this.face(actor, { x: -3.65, z: -0.45 });
        } else if (id === 'restored') {
          const share =
            SAT_UP * Math.min(this.time / SITS, 1) +
            (1 - SAT_UP) * Math.min(Math.max((this.time - RISES) / (GIVEN - RISES), 0), 1);
          // He stands up where he sat, at the bier's middle, clear of the two before him.
          actor.root.position.set(0, this.frame.root.position.y, z - 0.8 + 0.75 * drawnIn(share));
          actor.sampleAt('Rise', risePhase(share));
          continue;
        } else {
          actor.root.position.set(0, this.frame.root.position.y, z - 0.8);
          clip = 'Recline';
        }
      } else if (name.startsWith('bearer-')) {
        const i = Number(name.split('-')[1]),
          side = i % 2 ? 1 : -1,
          { x: middle, z: along } = this.frame.root.position,
          ahead = bier.pace;
        actor.root.position.set(
          middle + side * (0.93 - 0.06 * ahead),
          0,
          along + (i < 2 ? -0.8 : 0.8),
        );
        // Turned in to the pole; going ahead with it, to the road before them.
        actor.root.rotation.y = side * (Math.PI / 2) * (1 - ahead);
        if (bier.pace > 0) {
          actor.sampleAt('Carry', bier.stride, dt);
          continue;
        }
        if (bier.stoop > 0 && bier.stoop < 1) {
          actor.sampleAt('PickUp', bier.stoop, dt);
          continue;
        }
        clip = bier.stoop >= 1 ? 'Idle' : 'FrameCarry';
      } else if (name.startsWith('city-neighbor-') || name.startsWith('road-neighbor-')) {
        const i = Number(name.split('-').at(-1));
        const [x, z] = name.startsWith('city-neighbor-')
          ? MOURNERS[i]!
          : MULTITUDE[i]![approaching ? 'road' : 'by'];
        actor.root.setEnabled(!this.low || i % 2 === 0);
        actor.root.position.set(x, 0, z);
        this.face(actor, approaching && z < 0 ? { x: 0, z: 0 } : { x: -0.8, z: 0 });
        clip = id === 'wonder' && i % 2 === 0 ? 'Gesture' : 'Idle';
      } else {
        const i = Number(name.split('-')[1]),
          town = i < 5;
        actor.root.setEnabled(!this.low || i % 2 === 0);
        // Those with Jesus follow him in: behind him on the road as he comes, then close behind
        // once he is at the bier, rather than standing cut off at the foot of a nearer shot.
        actor.root.position.set(
          ((i % 5) - 2) * 1.2,
          0,
          town ? 4 + (i % 2) * 0.8 : (approaching ? -6.3 : -3.4) - (i % 2) * 0.8,
        );
        this.face(actor, { x: -1, z: 0 });
        clip = id === 'wonder' ? 'Gesture' : 'Idle';
      }
      // To the bier's near corner he comes round by the south, clear of the front bearer.
      const via = name === 'jesus' && id === 'command' ? { x: -1.75, z: -1.4 } : undefined;
      // Lying on the bier, the son goes where it goes, and so do the four at its poles.
      const going =
        clip === 'Recline' || name.startsWith('bearer-')
          ? undefined
          : this.walk(name, actor.root.position, via);
      if (going) {
        // Facing the way they go, legs keeping pace with the ground they cover, and turning at
        // the last to whomever they have come to.
        const arrived = actor.root.rotation.y;
        this.face(actor, going.heading);
        this.turn(name, actor, arrived, 1 - going.left / TURN);
        const from = this.departures.get(name)!;
        const covered = Math.hypot(actor.root.position.x - from.x, actor.root.position.z - from.z);
        actor.sampleAt('Walk', this.stride(name, covered), dt);
        continue;
      }
      if (clip !== 'Recline') this.turn(name, actor);
      // A gesture runs its course within the tableau; those standing go on breathing after it
      // for as long as it is read, each at a moment of their own.
      // The people begin when it comes to each, rather than every hand going up together.
      const late =
        clip === 'Gesture' && name !== 'jesus' && !this.still && !this.reduced
          ? actor.begins * LAST_BEGINS
          : 0;
      if (clip === 'Gesture' && (this.time < late || this.time >= SETTLED - LAST_BEGINS + late))
        if (!this.still) clip = 'Idle';
      const held = ['FrameCarry', 'TouchFrame', 'Recline'].includes(clip);
      const clock = clip === 'Idle' ? this.breathing + breath : this.time - this.phaseStart - late;
      const length = clip === 'Idle' ? actor.clipDuration('Idle') : 2;
      actor.sampleAt(clip, this.reduced || held ? 0 : (clock % length) / length, dt);
    }
    this.scene.metadata = {
      ...this.scene.metadata,
      nain: { checkpoint: id, restored, time: this.time },
    };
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
    if (!this.paused && !this.reduced) {
      this.time = Math.min(SETTLED, this.time + dt);
      this.breathing += dt;
    }
    this.compose();
    this.engine.getRenderingCanvas()!.dataset.nainTime =
      this.state.road.chapter.checkpoint + ':' + this.time.toFixed(2);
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
    this.compose();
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
    for (const floor of this.floors) floor.dispose();
    this.library.dispose();
    this.stage.dispose();
    this.scene.dispose();
  }
}
