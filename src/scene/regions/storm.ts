import type { ScreenRect } from '../../game/presence';
import { STORM_TIMING } from '../../content/lake/storm-timing';
import { frameSubject } from '../presentation/framing';
import { ShotDirector, turnsBack } from '../presentation/shots';
import { STORM_SCENES, type StormScene } from '../../game/lake/types';
import { WaterPresentation } from '../presentation/water';
import { StageEnvironment } from '../environment/stage';
import { environmentFor, stormProfile } from '../../content/environment';
import { Scene } from '@babylonjs/core/scene';
import type { Engine } from '@babylonjs/core/Engines/engine';
import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Space } from '@babylonjs/core/Maths/math.axis';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { GameState, Point, Settings } from '../../game/types';
import type { ActorClip, AssetId } from '../../content/assets';
import { AssetLibrary, type Model } from '../assets';
import { Actor } from '../actors/actor';
import { boatSupport, ON_THWART, THWART } from '../actors/boat';
import { pullOar } from '../presentation/attachments';
import { bankReach } from '../../content/lake/coast';
import { DEPARTURE_ASSETS, DepartureShore, WATER_LEVEL, departureEdge } from './departure';
import { Wake } from '../environment/wake';
import type { RegionView } from './types';
import { PausedCadence } from '../presentation/cadence';
import { drawnIn } from '../presentation/getting-up';

export const STORM_ASSETS: readonly AssetId[] = [
  'boat',
  'oar',
  'boat_cushion',
  'jesus',
  'simon',
  'john',
  'james',
  'rock',
  'cove_headland',
  ...DEPARTURE_ASSETS,
];
/** Seconds Jesus takes to rise from the cushion as he speaks the command. */
const RISE = STORM_TIMING.rise;
/** Then the clip that stretches out his arm, which is out by its middle and held. */
const REBUKE = 2;
const LOWERS = 1.4;
/** Seconds after which every tableau has played out, between two flashes of the lightning. */
const HELD = 12;
/** How far through that clip his arm is out. */
const ARM_OUT = 0.6;
/** How far toward the stern the platform he sleeps on lies, clear of the thwart before it. */
const ABED = 0.14;
/** Seconds John takes to climb to his knees on the thwart to wake him, or to sit again. */
const KNEELS = 1.2;
/**
 * Where Simon, John and James look, in radians off the stern they sit facing: about them at the
 * other boats, out at the waves on either hand, to Jesus, and at the last to one another. Each
 * head takes `GLANCE` seconds to turn.
 */
const LOOKS: Record<StormScene, readonly [number, number, number]> = {
  evening: [-0.35, 0, 0.3],
  boats: [0.45, 0.6, -0.5],
  storm: [0.8, -0.7, -0.75],
  waking: [0, 0, 0],
  command: [0, 0, 0],
  calm: [0, 0, 0],
  question: [-1, 1.1, 1],
};
const GLANCE = 0.9;
/**
 * Mark 4:36: the shore they put out from. Its water's edge lies just behind the boats as evening
 * comes and well behind them once the others join; from the storm on it is a strip far off, past
 * the edge of the close views and seen again when the sea is calm.
 */
const SHORE_LIES: Partial<Record<StormScene, number>> = { evening: 13, boats: 24.5 };
const FAR_OFF = 36;
/** Seconds the shore takes to fall back between scenes, and meters it goes on receding in one. */
const FALLS_BACK = 4;
const RECEDES = 3;
/** How far each lasting change had gone, for the next tableau to go on from. */
interface Stance {
  /** How far John has climbed to his knees, and which way the three disciples look. */
  knelt: number;
  looks: number[];
  /** How far Jesus has risen, and his arm is stretched out. */
  risen: number;
  arm: number;
  /** How hard the wind blows. */
  rough: number;
}
/** Seven independently restorable, user-paced tableaux. No steering or progress callbacks. */
export class StormRegion implements RegionView {
  readonly scene: Scene;
  private camera: ArcRotateCamera;
  private library: AssetLibrary;
  private state: GameState;
  private boat!: Model;
  private others: Model[] = [];
  private actors: Actor[] = [];
  private oars: TransformNode[] = [];
  /** A rower in each of the other small boats, and the pair of oars he pulls. */
  private crews: { actor: Actor; boat: TransformNode; oars: TransformNode[] }[] = [];
  private water: WaterPresentation;
  /** Behind the teacher's boat and the others, and the tide they were last drawn at. */
  private wakes: Wake[] = [];
  private wakesAt = 0;
  private flood: Mesh;
  private shore: DepartureShore;
  /** Where the shore's edge lies, and where it lay as this scene began, moved on from another. */
  private shoreAt = FAR_OFF;
  private shoreFrom?: number;
  /** How far John has climbed to his knees, and where each disciple looks, now and as it began. */
  private stance: Stance = { knelt: 0, looks: [0, 0, 0], risen: 0, arm: 0, rough: 0 };
  private stood?: Stance;
  private sea: StandardMaterial;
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
  private composedAt = 0;
  /** Seconds of the scenes before this one: swell, strokes and drift run on from one to the next. */
  private before = 0;
  private get tide(): number {
    return this.before + this.time;
  }
  private rough = 0;
  constructor(
    private engine: Engine,
    state: GameState,
    quality: Settings['quality'] = 'high',
  ) {
    this.state = structuredClone(state);
    this.scene = new Scene(engine);
    this.scene.skipPointerMovePicking = true;
    this.camera = new ArcRotateCamera(
      'storm-camera',
      -1.05,
      0.9,
      16,
      new Vector3(0, 0.8, 0),
      this.scene,
    );
    this.camera.minZ = 0.1;
    this.shots = new ShotDirector(this.camera);
    this.camera.maxZ = 150;
    this.stage = new StageEnvironment(this.scene, this.camera, environmentFor('storm-account'), {
      quality,
      sky: 140,
      horizon: { center: { x: 0, z: 10 }, radius: 62, seed: 23 },
      ground: (x, z) => (z > this.shoreAt + departureEdge(x) ? 0 : -0.2),
      shadowCenter: new Vector3(0, 0, 0),
    });
    this.library = new AssetLibrary(this.scene, this.stage.shadow);
    this.sea = this.material('storm-sea', '#6098a5');
    this.water = new WaterPresentation(this.scene, {
      name: 'storm-water',
      width: 150,
      depth: 150,
      y: WATER_LEVEL,
      storm: true,
    });
    this.stage.attachWater(this.water);
    this.shore = new DepartureShore(this.scene, (name, hex) => this.material(name, hex));
    this.flood = CreateGround('water-inside-hull', { width: 0.85, height: 2.2 }, this.scene);
    this.flood.material = this.sea;
    this.flood.isPickable = false;
  }
  private material(name: string, hex: string): StandardMaterial {
    return this.stage.material(name, hex);
  }
  async load(progress: (message: string) => void): Promise<void> {
    await this.library.load(STORM_ASSETS, (n, total) =>
      progress(`Preparing Peace, be still · ${n} of ${total}`),
    );
    this.boat = this.library.instantiate('boat', 'gospel-storm-boat');
    this.boat.root.scaling.set(1.45, 1, 1.7);
    // It leaves a well before the middle thwart for the feet of whoever sits there facing it.
    boatSupport(this.boat.root, 'stern-platform', 0.65, 1.22, 0.53, 0.8);
    boatSupport(this.boat.root, 'storm-forward-seat', 1.15, 0.25, THWART, -1.05);
    boatSupport(this.boat.root, 'storm-middle-seat', 1.15, 0.25, THWART, -0.2);
    this.flood.parent = this.boat.root;
    this.flood.position.y = 0.39;
    const cushion = this.library.instantiate('boat_cushion', 'stern-cushion').root;
    cushion.parent = this.boat.root;
    cushion.position.set(0, 0.57, 1.05 + ABED);
    cushion.scaling.y = 0.4;
    for (const [i, asset] of (['jesus', 'simon', 'john', 'james'] as const).entries()) {
      const actor = new Actor(this.library.instantiate(asset, 'storm-' + asset));
      actor.root.parent = this.boat.root;
      actor.root.scaling.set(1 / 1.45, 1, 1 / 1.7);
      actor.root.position.set(0, ON_THWART, i === 0 ? 1.1 : i === 2 ? 0.25 : -0.8);
      this.actors.push(actor);
    }
    // No one rows while the teacher sleeps and the wind rises: the oars lie shipped along
    // the gunwales, clear of the seated disciples, instead of reaching across the hull.
    for (const side of [-1, 1]) {
      const oar = this.library.instantiate('oar', 'storm-oar-' + side).root;
      oar.parent = this.boat.root;
      oar.scaling.set(1 / 1.45, 1, 1 / 1.7);
      oar.position.set(side * 0.54, 0.62, -0.35);
      oar.rotation.set(0, side * 0.04, side * 0.12);
      this.oars.push(oar);
    }
    // Mark's other small boats go with him, each rowed by someone of the crowd left on shore,
    // not set adrift empty on the water.
    for (let i = 0; i < 2; i++) {
      const boat = this.library.instantiate('boat', 'other-small-boat-' + i);
      boat.root.position.set(i ? 7 : -8, -0.12, 8 + i * 2);
      boat.root.rotation.y = -0.2;
      boat.root.scaling.set(1.35, 1, 1.25);
      boatSupport(boat.root, 'other-boat-seat-' + i, 1.15, 0.25, THWART, -0.15);
      this.others.push(boat);
      const actor = new Actor(this.library.instantiate('villager', 'other-boat-rower-' + i), true);
      actor.transition = 0.4;
      actor.root.parent = boat.root;
      actor.root.scaling.set(1 / 1.35, 1, 1 / 1.25);
      actor.root.position.set(0, ON_THWART, -0.15);
      actor.root.rotation.y = Math.PI;
      const oars = (['left', 'right'] as const).map((side) => {
        const oar = this.library.instantiate('oar', `other-boat-${i}-oar-${side}`).root;
        oar.parent = boat.root;
        return oar;
      });
      this.crews.push({ actor, boat: boat.root, oars });
    }
    // His boat is the longest: the water closes farther behind it.
    for (const stern of [{ back: 2.6, out: 0.7 }, undefined, undefined])
      this.wakes.push(new Wake(this.scene, WATER_LEVEL + 0.03, stern));
    this.shore.build(this.library, this.stage.contact);
    this.compose();
    await this.scene.whenReadyAsync();
  }
  private compose(): void {
    if (!this.boat) return;
    const id = this.state.lake.chapter.checkpoint ?? 'evening';
    // Mark 4:37: a great windstorm arose. Moving on from the crossing, it builds over three
    // seconds. Mark 4:39: it ceases at his word, once he has risen and rebuked it, and lifts the
    // same way.
    // Read on before the wind is at its height, or down, it goes on from where it was.
    const ceasing = Math.min(Math.max((this.time - RISE) / STORM_TIMING.calm, 0), 1);
    const full = ['storm', 'waking'].includes(id) ? 1 : 0,
      blew = this.stood?.rough ?? (id === 'command' ? 1 : full),
      takes = Math.abs(full - blew) * (full ? STORM_TIMING.squall : STORM_TIMING.calm),
      changed = takes ? Math.min(this.time / takes, 1) : 1;
    // It is the whole storm he rebukes, at its height by the time he has risen.
    const mounted = Math.min(this.time / RISE, 1),
      height = blew + (1 - blew) * mounted * mounted * (3 - 2 * mounted);
    const rough = this.reduced
      ? full
      : id === 'command'
        ? height * (1 - ceasing * ceasing * (3 - 2 * ceasing))
        : blew + (full - blew) * changed * changed * (3 - 2 * changed);
    this.rough = rough;
    this.stage.blend(stormProfile, rough);
    // Distant lightning: a slow swell and fade every several seconds, only at full storm, and at
    // its own times rather than whenever a scene opens.
    const cycle = (this.tide + 4.75) % 9.5;
    const pulse = cycle < 0.6 ? Math.sin((cycle / 0.6) * Math.PI) : 0;
    this.stage.illuminate(this.reduced || rough < 0.8 ? 0 : pulse * (rough - 0.8) * 5);
    this.stage.atmosphere.setIntensity(rough);
    this.sea.diffuseColor = Color3.Lerp(
      Color3.FromHexString('#6098a5'),
      Color3.FromHexString('#3c586b'),
      rough,
    );
    this.boat.root.position.set(
      0,
      -0.12 + (this.reduced ? 0 : Math.sin(this.tide * 1.5) * 0.045 * rough),
      0,
    );
    this.boat.root.rotation.z = this.reduced ? 0 : Math.sin(this.tide * 1.5) * 0.045 * rough;
    // Mark 4:37: the waves beat into the boat, so that it was already filled. The water in
    // the hull rises with the squall from just over the floorboards, and drains with the calm.
    this.flood.setEnabled(rough > 0.01);
    this.flood.position.y = 0.12 + 0.27 * rough;
    const sleeping = ['evening', 'boats', 'storm', 'waking'].includes(id);
    // Mark 4:39: he awoke. He rises from the cushion as the command begins, rather than
    // standing at once where he lay, and finishes rising whatever has been read on to.
    const lay = this.stood?.risen ?? (id === 'command' ? 0 : 1);
    const rising = sleeping ? 0 : this.reduced ? 1 : Math.min(lay + this.time / RISE, 1);
    const up = rising * rising * (3 - 2 * rising);
    // Having sat up, he stands where he sat: his feet are drawn in under him, by the same curve
    // the clip brings his hips forward over them.
    const drawn = drawnIn(up);
    // His arm comes down as the calm begins, by the way it went out and from as far.
    const held = this.stood?.arm ?? (id === 'calm' ? 1 : 0);
    const rebuke = Math.min(Math.max((this.time - RISE) / REBUKE, 0), 1);
    const lowering =
      sleeping || id === 'command' || this.reduced ? 0 : Math.max(0, held - this.time / LOWERS);
    const smooth = (t: number) => t * t * (3 - 2 * t);
    const passed = (seconds: number) => (this.reduced ? 1 : Math.min(this.time / seconds, 1));
    const kneels = id === 'waking' ? 1 : 0;
    const knelt = this.stood?.knelt ?? kneels;
    this.stance = {
      knelt: knelt + (kneels - knelt) * passed(KNEELS),
      looks: LOOKS[id].map((look, n) => {
        const was = this.stood?.looks[n] ?? look;
        return was + (look - was) * smooth(passed(GLANCE));
      }),
      risen: rising,
      arm: id === 'command' ? Math.min(rebuke / ARM_OUT, 1) : lowering,
      rough,
    };
    this.actors.forEach((a, i) => {
      const climbing = i === 2 ? this.stance.knelt : 0;
      const clip: ActorClip =
        i === 0
          ? sleeping
            ? 'Recline'
            : rising < 1
              ? 'Rise'
              : id === 'command' || lowering > 0
                ? 'Command'
                : 'Idle'
          : climbing === 1
            ? 'Kneel'
            : climbing > 0
              ? 'KneelUp'
              : 'Sit';
      a.root.position.set(
        // Simon and James share the thwart in the bow.
        i === 1 ? 0.26 : i === 3 ? -0.26 : 0,
        i === 0
          ? sleeping
            ? 0.7
            : 0.7 - 0.13 * up
          : ON_THWART + (THWART - ON_THWART) * smooth(climbing),
        i === 0 ? ABED + (sleeping ? 0.05 : 0.05 + 0.6 * drawn) : i === 2 ? -0.2 : -1.05,
      );
      // As those who row do, the disciples sit facing the stern, where Jesus sleeps and, once
      // risen, faces them.
      a.root.rotation.y = i === 0 ? 0 : Math.PI;
      a.sampleAt(
        clip,
        // The clip stands him fully upright two-thirds of the way through.
        clip === 'Rise'
          ? up * 0.67
          : clip === 'Command'
            ? // Risen, his arm goes out over the water as he speaks, and stays out.
              this.reduced
              ? 1
              : lowering > 0
                ? lowering * ARM_OUT
                : rebuke
            : clip === 'KneelUp'
              ? climbing
              : this.reduced || sleeping || clip === 'Sit'
                ? 0
                : (this.tide / a.clipDuration(clip)) % 1,
      );
      // Asleep, he breathes as they do, and does not look about.
      if (!this.reduced && (i > 0 || sleeping)) a.breathe(this.tide + i * 0.8, i > 0);
      if (i > 0) {
        const look = this.stance.looks[i - 1]!;
        if (look) a.model.socket('head').rotate(Vector3.Up(), look, Space.WORLD);
      }
    });
    const lies = SHORE_LIES[id] ?? FAR_OFF;
    const gone = this.reduced ? 1 : Math.min(this.time / FALLS_BACK, 1);
    const fallen = gone * gone * (3 - 2 * gone);
    const from = this.shoreFrom ?? lies;
    this.shoreAt = from + (lies - from) * fallen;
    if (!this.reduced && lies < FAR_OFF) this.shoreAt += RECEDES * (1 - Math.exp(-this.time / 12));
    this.shore.place(this.shoreAt, this.tide, this.reduced, this.low);
    this.water.setBehind(this.shoreAt - bankReach(WATER_LEVEL));
    this.water.setStorm(rough);
    this.water.quality(this.low);
    this.water.tick(this.tide, this.reduced);
    this.others.forEach((b, i) => {
      // They ride the same swell, a beat apart from the teacher's boat and each other.
      const sway = this.reduced ? 0 : Math.sin(this.tide * 1.5 + 1.3 + i * 2.1) * 0.05 * rough;
      b.root.position.y = -0.12 + sway;
      b.root.rotation.z = sway;
    });
    // The boats keep their places in view while the shore falls back: it is the lake that slips
    // by, and what they leave on it goes with the shore. The storm leaves no water smooth.
    this.wakes.forEach((wake, i) => {
      const { position, rotation } = (i ? this.others[i - 1]! : this.boat).root;
      const lake = { x: position.x, z: position.z - this.shoreAt };
      wake.mesh.position.z = this.shoreAt;
      if (this.reduced || rough > 0.2) wake.clear(lake);
      else wake.tick(lake, rotation.y, Math.min(this.tide - this.wakesAt, 0.25));
    });
    this.wakesAt = this.tide;
    // Rings lie about a boat at rest on quiet water, and the wind breaks them up.
    this.water.setRipples(
      this.wakes.map(({ going }, i) => {
        const { x, z } = (i ? this.others[i - 1]! : this.boat).root.position;
        return { x, z, radius: i ? 1.9 : 2.2, strength: 0.4 * (1 - going) * (1 - rough) };
      }),
    );
    this.crews.forEach(({ actor, boat, oars }, i) => {
      // They pull for the far shore on calm water; in the storm they hold on, oars shipped.
      const rowing = rough < 0.5;
      // As the wind drops they take the oars up again, swinging them out over the gunwales
      // rather than having them appear in the rowlocks between one frame and the next.
      const out = Math.min(Math.max((0.5 - rough) / 0.5, 0), 1);
      const swing = out * out * (3 - 2 * out);
      const round = this.reduced || !rowing ? 0 : ((this.tide + i * 0.7) % 2) / 2;
      actor.sampleAt(
        rowing ? 'Row' : 'Sit',
        round,
        // His hands go to the oars and leave them; found so, they are there.
        this.composed && !this.reduced ? this.tide - this.composedAt : undefined,
      );
      oars.forEach((oar, side) => {
        const sign = side ? 1 : -1;
        oar.rotation.set(0, sign * 0.04, sign * 0.12);
        oar.position.set(sign * 0.36, 0.62, 0.3);
        if (!rowing) return;
        const shipped = { position: oar.position.clone(), rotation: oar.rotation.clone() };
        // Facing the stern, as rowers do, and into their stroke as the oars go out.
        pullOar(oar, actor, boat, sign, round, { faces: 1, goes: -1, beat: swing });
        if (swing < 1) {
          oar.position = Vector3.Lerp(shipped.position, oar.position, swing);
          oar.rotation = Vector3.Lerp(shipped.rotation, oar.rotation, swing);
        }
      });
    });
    const alpha = id === 'waking' ? -1.5 : -1.05,
      beta = 0.9;
    const canvas = this.engine.getRenderingCanvas()!;
    const extent =
      id === 'waking'
        ? 2.45
        : id === 'command'
          ? 3
          : id === 'question'
            ? 6
            : id === 'evening'
              ? 5.6
              : 4.2;
    // "Other small boats" draws back to take in the company that follows (Mark 4:36), and the
    // calm shows them again; elsewhere the shot keeps to the main boat. The first and last look
    // back a little toward the shore, its people as the boats leave and its edge at the close.
    const company = id === 'boats' || id === 'calm';
    const back = id === 'evening' ? 2.6 : id === 'question' ? 2.4 : 0;
    // Checkpoints ease between framed shots; a first or restored composition is immediate.
    this.shots.shot(
      id,
      frameSubject(
        this.camera,
        canvas.clientWidth,
        canvas.clientHeight,
        company ? new Vector3(-0.5, 0.7, 6) : new Vector3(0, 0.7, back),
        company ? 8 : extent,
        alpha,
        beta,
        this.readingBounds,
      ),
      {
        instant: !this.composed || this.reduced,
      },
    );
    this.composed = true;
    this.composedAt = this.tide;
    this.scene.metadata = {
      ...this.scene.metadata,
      storm: { checkpoint: id, rough, time: this.time },
    };
  }
  update(state: GameState): void {
    const from = this.state.lake.chapter.checkpoint,
      to = state.lake.chapter.checkpoint;
    if (from !== to) {
      this.before += this.time;
      this.time = this.still ? HELD : 0;
      const back = this.still || turnsBack(STORM_SCENES, from ?? undefined, to ?? 'evening');
      if (back) this.composed = false;
      if (!this.composed) this.before = 0;
      this.shoreFrom = back || !this.composed ? undefined : this.shoreAt;
      this.stood = back || !this.composed ? undefined : this.stance;
    }
    this.state = structuredClone(state);
    this.compose();
  }
  get atmosphere(): string {
    return this.stage.label;
  }
  setReadingBounds(rect?: ScreenRect): void {
    this.readingBounds = rect;
  }
  renderFrame(): void {
    const now = performance.now();
    if (document.hidden) {
      this.last = now;
      return;
    }
    if (this.paused && !this.cadence.due(now)) return;
    const dt = this.last ? Math.min((now - this.last) / 1000, 0.1) : 0;
    this.last = now;
    this.cadence.rendered(now);
    if (!this.paused && !this.reduced) this.time += dt;
    this.compose();
    this.engine.getRenderingCanvas()!.dataset.stormTime =
      this.state.lake.chapter.checkpoint + ':' + this.time.toFixed(2);
    this.shots.tick(dt, {
      running: !this.paused,
      reduced: this.reduced,
      shake: this.rough,
    });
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
    this.shore.grow(this.low ? 'low' : 'high');
    this.stage.applySettings(s);
    this.compose();
  }
  setStill(still: boolean): void {
    this.still = still;
  }
  setPaused(v: boolean): void {
    this.paused = v;
    this.last = performance.now();
  }
  activate(): void {
    this.last = performance.now();
  }
  deactivate(): void {
    this.paused = true;
  }
  dispose(): void {
    this.water.dispose();
    this.shore.dispose();
    this.library.dispose();
    this.stage.dispose();
    this.scene.dispose();
  }
}
