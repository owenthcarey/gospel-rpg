import type { ScreenRect } from '../../game/presence';
import { frameSubject } from '../presentation/framing';
import { ShotDirector, turnsBack } from '../presentation/shots';
import { backdropTerrain, paintGround, wornPaths } from '../presentation/ground';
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
import { NAIN_SCENES, type NainSceneId } from '../../game/road/types';
import { AssetLibrary, type Model } from '../assets';
import { Actor } from '../actors/actor';
import type { RegionView } from './types';
import { PausedCadence } from '../presentation/cadence';
import { BENCH_WALK_SPEED } from '../bench-motion';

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
/** The town's own ways, but for the road up to the gate: here it is wide enough for two crowds. */
const TOWN_WAYS: [Point, Point, number][] = [
  [{ x: 0, z: -20 }, { x: 0, z: GATE }, 4.2],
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
 * the road behind the rest, and gather at its west side once he has stopped at the bier.
 */
const MULTITUDE: readonly {
  road: readonly [number, number];
  by: readonly [number, number];
}[] = [
  { road: [-0.6, -8.4], by: [-3.7, -3.3] },
  { road: [0.8, -8.7], by: [-4.8, -2.3] },
  { road: [-1.7, -9.4], by: [-5, -4] },
  { road: [1.9, -9.6], by: [-6.1, -3] },
  { road: [0.1, -10], by: [-6, -1.3] },
  { road: [-0.9, -11.1], by: [-7.2, -2] },
  { road: [1.1, -11.2], by: [-3.9, -5] },
];
/** Seconds the cast takes to walk from one tableau's places to the next. */
const WALK = 3;
/** Seconds after which a tableau has played out. */
const SETTLED = 6;
/** How the four go with the bier: each step in and out of the walk, and the setting of it down. */
const STEP_OFF = 0.3,
  CARRY_ASIDE = 2.4,
  SET_DOWN = 0.5;
/** The bier's height at the hands of four who stand, how far walking hands lift it, and laid down. */
const BORNE = 0.84,
  LIFT = 0.07,
  LAID = 0.08;
/** Metres one walk cycle covers, as the traveler's own stride does. */
const STRIDE = BENCH_WALK_SPEED * (24 / 30);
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
  private phase?: string;
  private phaseStart = 0;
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
    paintGround(floor, 'dry');
    floor.receiveShadows = true;
    floor.isPickable = false;
    wornPaths(this.scene, 'gate-road', TOWN_WAYS);
    backdropTerrain(this.scene, {
      reserve: { minX: -30, maxX: 30, minZ: -20, maxZ: 28 },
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
      const actor = new Actor(this.library.instantiate(asset, id));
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
      radius: 20,
      seed: 13,
      height: () => 0,
      pathDistance: (p) => pathDistance(p, TOWN_WAYS),
      allowed: (p) =>
        p.z < 4.8 &&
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
    if (from !== to) this.time = 0;
    if (turnsBack(NAIN_SCENES, from, to)) {
      this.phase = undefined;
      this.composed = false;
    }
    this.state = structuredClone(state);
    this.compose();
  }
  /**
   * Eases a figure on from where it stood toward its place in this tableau, by way of a point
   * clear of the others if given; while it walks, returns the point it is heading for.
   */
  private walk(name: string, place: Vector3, walked: number, via?: Point): Point | undefined {
    const from = this.departures.get(name);
    if (!from || walked >= 1 || Math.hypot(place.x - from.x, place.z - from.z) < 0.3) return;
    const to = place.clone();
    if (!via) {
      Vector3.LerpToRef(from, to, walked, place);
      return to;
    }
    const turn = new Vector3(via.x, (from.y + to.y) / 2, via.z);
    const first = Vector3.Distance(from, turn),
      along = walked * (first + Vector3.Distance(turn, to));
    if (along < first) {
      Vector3.LerpToRef(from, turn, along / first, place);
      return turn;
    }
    Vector3.LerpToRef(turn, to, (along - first) / Vector3.Distance(turn, to), place);
    return to;
  }
  /**
   * Places the bier: out from the gate along the road, still while Jesus meets the widow, then
   * empty to the roadside and down. Says how the four go with it, how near a full walk, how far
   * they have come, and how far through stooping to set it down.
   */
  private carry(id: NainSceneId, approaching: boolean, restored: boolean) {
    const at = this.frame.root.position,
      from = this.departures.get('frame'),
      since = this.time - this.phaseStart;
    const start = from ?? new Vector3(0, BORNE, id === 'procession' && !this.reduced ? 1.5 : 0);
    const to = restored ? { x: 3.4, z: 2 } : { x: 0, z: approaching ? 3 : 0 };
    const moves = !this.reduced && Math.hypot(to.x - start.x, to.z - start.z) >= 0.3;
    const walks = moves && !(restored && !from) && !approaching;
    const span = !walks ? 0 : restored ? CARRY_ASIDE : WALK;
    const share = span ? Math.min(since / span, 1) : 1;
    at.x = walks ? start.x + (to.x - start.x) * share : to.x;
    at.z = walks ? start.z + (to.z - start.z) * share : to.z;
    const pace = walks ? Math.max(Math.min(since / STEP_OFF, (span - since) / STEP_OFF, 1), 0) : 0;
    // Already lying by the road, it stays there.
    const borne = !restored || (from !== undefined && from.y > LAID + 0.01);
    const lowered = !restored ? 0 : borne ? Math.max(since - span, 0) / SET_DOWN : 2;
    const down = Math.min(lowered, 1);
    at.y = (restored && from ? Math.min(from.y, BORNE) : BORNE) + LIFT * pace;
    if (restored) at.y += (LAID - at.y) * down * down * (3 - 2 * down);
    return {
      going: restored ? ('aside' as const) : ('ahead' as const),
      pace,
      covered: Math.hypot(at.x - start.x, at.z - start.z),
      stoop: lowered / 2,
    };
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
    this.composed = true;
    const approaching = id === 'approach',
      restored = id === 'wonder' || (id === 'restored' && (this.reduced || this.time >= 2.5));
    // A tableau changes at each checkpoint, and again as the son is given to his mother.
    const phase = id + (restored ? ':restored' : '');
    if (phase !== this.phase) {
      this.departures.clear();
      // A first or reduced-motion composition is immediate.
      if (this.phase !== undefined && !this.reduced) {
        this.departures.set('frame', this.frame.root.position.clone());
        for (const [name, actor] of this.actors)
          this.departures.set(name, actor.root.position.clone());
      }
      this.phase = phase;
      this.phaseStart = this.time;
    }
    // Motion reduced mid-walk sets everyone in place at once.
    if (this.reduced) this.departures.clear();
    const walked = Math.min((this.time - this.phaseStart) / WALK, 1);
    const bier = this.carry(id, approaching, restored);
    const z = this.frame.root.position.z;
    let breath = 0;
    for (const [name, actor] of this.actors) {
      let clip: ActorClip = 'Idle';
      actor.root.setEnabled(true);
      if (name === 'jesus') {
        // At the command he touches the bier's near corner, before the front bearer rather than
        // between the two on that side, where the nearer stood across him.
        // Before the command he stands out toward the widow, clear of the bearers' line.
        const meeting = id === 'procession' || id === 'compassion';
        // He stays at the corner he touched while the young man sits up.
        const touching = id === 'command' || (id === 'restored' && !restored);
        actor.root.position.set(
          approaching ? -1.3 : touching ? -0.98 : meeting ? -1.9 : -1.35,
          0,
          // Having raised him, he stands a step south of the way the son walks to his mother.
          approaching ? -5 : touching ? -1.45 : meeting ? -0.45 : -1,
        );
        this.face(
          actor,
          id === 'compassion'
            ? { x: -2.9, z: 1 }
            : // Having given him back, he looks to the son and his mother, not the empty bier.
              restored
              ? { x: -2.85, z: -0.2 }
              : { x: 0, z: id === 'command' ? actor.root.position.z : z },
        );
        clip = id === 'command' ? 'TouchFrame' : id === 'compassion' ? 'Gesture' : 'Idle';
      } else if (name === 'mother') {
        // Given back her son, she stands across the view from Jesus with him between them, so
        // the three do not stand one behind another.
        if (restored) actor.root.position.set(-3.4, 0, -0.1);
        else actor.root.position.set(-2.9, 0, approaching ? 2 : 1);
        this.face(actor, { x: restored ? -2.3 : -1.35, z: restored ? -0.35 : -0.25 });
      } else if (name === 'son') {
        actor.root.rotation.y = 0;
        this.stage.contact.upright(actor.root, restored);
        if (restored) {
          actor.root.position.set(-2.3, 0, -0.35);
          this.face(actor, { x: -3.4, z: -0.1 });
        } else if (id === 'restored') {
          const progress = Math.min(this.time / 2, 1);
          const eased = progress * progress * (3 - 2 * progress);
          actor.root.position.set(
            0,
            BORNE + 0.12 * eased - 0.85 * Math.sin((Math.PI / 2) * eased),
            -0.8 + 0.85 * (1 - Math.cos((Math.PI / 2) * eased)),
          );
          actor.sampleAt('SitUp', progress);
          continue;
        } else {
          actor.root.position.set(0, this.frame.root.position.y, z - 0.8);
          clip = 'Recline';
        }
      } else if (name.startsWith('bearer-')) {
        const i = Number(name.split('-')[1]),
          side = i % 2 ? 1 : -1,
          { x: middle, z: along } = this.frame.root.position,
          ahead = bier.going === 'ahead' ? bier.pace : 0;
        actor.root.position.set(
          middle + side * (0.93 - 0.06 * ahead),
          0,
          along + (i < 2 ? -0.8 : 0.8),
        );
        // Turned in to the pole; going ahead with it, to the road before them.
        actor.root.rotation.y = side * (Math.PI / 2) * (1 - ahead);
        if (bier.pace > 0) {
          // Borne aside, two go forward with it and two give back before them.
          const cycle = (bier.covered / STRIDE) % 1;
          actor.sampleAt('Carry', bier.going === 'aside' && side > 0 ? (1 - cycle) % 1 : cycle);
          continue;
        }
        if (bier.stoop > 0 && bier.stoop < 1) {
          actor.sampleAt('PickUp', bier.stoop);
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
      // Lying on the bier, the son goes where it goes.
      const heading =
        clip === 'Recline' ? undefined : this.walk(name, actor.root.position, walked, via);
      if (heading) {
        // Facing the way they go, legs keeping pace with the ground they cover.
        this.face(actor, heading);
        const from = this.departures.get(name)!;
        const covered = Math.hypot(actor.root.position.x - from.x, actor.root.position.z - from.z);
        actor.sampleAt('Walk', (covered / STRIDE) % 1);
        continue;
      }
      // A gesture runs its course within the tableau; those standing go on breathing after it
      // for as long as it is read, each at a moment of their own.
      if (clip === 'Gesture' && this.time >= SETTLED) clip = 'Idle';
      const held = ['FrameCarry', 'TouchFrame', 'Recline'].includes(clip);
      const phase = clip === 'Idle' ? breath++ * 0.7 : 0;
      const clock = clip === 'Idle' ? this.breathing + phase : this.time;
      const length = clip === 'Idle' ? actor.clipDuration('Idle') : 2;
      actor.sampleAt(clip, this.reduced || held ? 0 : (clock % length) / length);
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
