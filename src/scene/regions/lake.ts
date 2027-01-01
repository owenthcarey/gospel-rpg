import { lakeCompositions, type LakeComposition } from '../../content/episode/composition';
import { turnToward, type ScreenRect } from '../../game/presence';
import { stroll, strollPace } from '../../game/rounds';
import { frameSubject } from '../presentation/framing';
import { boatSupport, ON_THWART, THWART } from '../actors/boat';
import { dryHold } from '../presentation/hold';
import type { LinesMesh } from '@babylonjs/core/Meshes/linesMesh';
import { handGrip, pullOar } from '../presentation/attachments';
import { bankReach, bankReeds } from '../../content/lake/coast';
import {
  backdropTerrain,
  scatterHeight,
  shoreGround,
  shorelineBank,
  wornPaths,
} from '../presentation/ground';
import { StageEnvironment } from '../environment/stage';
import { GroundCover } from '../environment/cover';
import { Wake } from '../environment/wake';
import { environmentFor } from '../../content/environment';
import { WaterPresentation } from '../presentation/water';
import { Scene } from '@babylonjs/core/scene';
import type { Engine } from '@babylonjs/core/Engines/engine';
import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { CreateLineSystem } from '@babylonjs/core/Meshes/Builders/linesBuilder';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { GameState, Point, Settings } from '../../game/types';
import { LAKE_ASSETS, type ActorAsset, type ActorClip, type AssetId } from '../../content/assets';
import { SAND_REACH } from '../../content/region';
import { pathDistance } from '../../content/terrain';
import { AssetLibrary, type Model } from '../assets';
import { Actor, ON_FOOT, ownMoment } from '../actors/actor';
import { SCENE_IDS, type SceneId } from '../../game/episode/types';
import { turnsBack } from '../presentation/shots';
import {
  keepsClear,
  lying,
  oarSwings,
  oarTrail,
  swingAt,
  voyage,
  type Berth,
  type Voyage,
} from './courses';
import type { RegionView } from './types';
import { PausedCadence } from '../presentation/cadence';

/** A boat with farther than this to go, in meters, is rowed there. */
const ROWED = 3;
/**
 * Seconds the boats take to reach a scene's places, at no more than this many meters a second, and
 * then a catch to be taken in; and at the close, for the four to walk ashore, having stood up in
 * the first share of it.
 */
const ENTRANCE = 4,
  ROWING = 2.9,
  TAKEN_IN = 2,
  ASHORE = 2.6,
  STANDS = 0.23;
/** Seconds each takes to stand, sit, turn or kneel in the boats, and to ship or take up the oars. */
const MOVES = 0.9,
  SHIPS = 1.5;
/** Seconds a rower takes to come to his full stroke, and to ease off it. */
const STROKE = 0.8;
/** Meters the partners row, Simon lying still, that take them round his boat rather than across. */
const AROUND = 8;
/** Longer than any scene takes to come to rest, for one found already there. */
const SETTLED = 60;
/** Seconds in which hands at the cords come to rest, once the net is out. */
const EASES_OFF = 3;
/** Seconds that anyone speaks with his hands before he stands, and that a teacher pauses for. */
const GESTURES = 8,
  PAUSES = 5;
/** How far into what they do there the people of a page turned to with the motion stopped are. */
const HOLDS = 1;
/**
 * Luke 5:11: brought to land, they leave everything. Each steps out of his own boat and stands
 * on the sand beside it, the teacher and Simon by the first and the partners by the second.
 */
const ASHORE_AT: Record<string, readonly [number, number]> = {
  jesus: [-12.4, 0.9],
  simon: [-13.3, -0.3],
  james: [-12.4, 5.9],
  john: [-13.3, 4.9],
};
/**
 * How high the laden net rides at the hull's side: drawn up to the surface and heaving there, too
 * heavy to lift aboard (Luke 5:6), its bulk under the water. It lies clear of Simon's hull, and of
 * the partners' when they come alongside.
 */
const FULL_NET = 0.3;
/** How far out from the middle of Simon's boat the laden net hangs. */
const FULL_OUT = 1.33;
/** Seconds the emptied net takes to come aboard. */
const STOWS = 1;
/** The lake's surface, and how far the cast net's headrope floats above it. */
const WATER_LEVEL = -0.16;
/** How low a hull rides with its catch aboard, a forearm of freeboard left. */
const LADEN = -0.58;
const CAST_NET = 0.045;
/** The radius of each net's headrope, as modeled. */
const HEADROPE = { cast: 1.05, full: 0.56 };
const NET_SCALE = 0.85;
/**
 * The net let down lies along the boat's side, its corks an oval clear of the planks. As a round
 * it reached in under the hull, and a cork came up through the floor as the boat rose and fell.
 */
const BESIDE = { near: 0.74, corks: 1.13, flat: 0.8 };
const castOut = (spread: number): number => BESIDE.near + BESIDE.corks * BESIDE.flat * spread;
/** A boat with no way on it. */
const STILL: Berth = { x: 0, z: 0, yaw: 0 };
/** Seconds the four take to walk aboard from the shore before Simon puts out from the land. */
const BOARD = 4.8;
/** The share of that in which a man at his nets gets up off his knees, before he sets off. */
const GETS_UP = 0.13;
/** The seconds in which each comes to his pace on the sand, and in which he slows again. */
const STEP_OFF = 0.3;
/** How quickly someone on the shore turns to a new way: most of it in a third of a second. */
const TURNS = 7;
/** Each boards in his turn, the teacher before Simon and James before John, so none crosses another. */
const BOARDING: Record<string, readonly [number, number]> = {
  jesus: [0, 0.55],
  james: [GETS_UP, 0.68],
  simon: [0.45, 1],
  john: [0.45, 1],
};
/**
 * Luke 5:2: out of the boats and washing their nets, on the wet sand between the two hulls, Simon
 * at his own and the brothers at one they share.
 */
const WASHING: Record<string, { x: number; z: number; net: Point }> = {
  simon: { x: -12, z: 2.8, net: { x: -11.52, z: 2.8 } },
  john: { x: -12, z: 4.05, net: { x: -11.52, z: 4.25 } },
  james: { x: -12, z: 4.95, net: { x: -11.52, z: 4.65 } },
};
/** Disposable presentation region. No spatial player input, physics or quest rewards. */
/** Where Jesus stands on the shore before he boards, and the crowd about him there. */
const SHORE_TEACHER = [-12.3, 0, -2.4] as const;
/**
 * Luke 5:1: "the multitude pressed on him and heard the word of God." They stand close about him
 * from the water's edge round to the net Simon is washing, and back up the sand. Every second
 * one is left out at low quality, so either half stands on all sides of him.
 */
const SHORE_CROWD: readonly (readonly [number, number])[] = [
  [-13.7, -3.6],
  [-13.8, -2.4],
  [-13.7, -1.2],
  [-14.9, -3],
  [-15, -1.8],
  [-12.9, -3.9],
  [-12.9, -0.9],
  [-16, -2.6],
  [-14.6, -4.3],
  [-13.4, -4.9],
  [-16.1, -1.3],
  [-14.9, -0.6],
  [-15.8, -3.9],
  [-12.5, -5.1],
  [-17.2, -2],
  [-14.4, -5.6],
];
/** Where they have stood back up the shore, in twos and threes, as the four come to land. */
const SHORE_CLOSE: readonly (readonly [number, number])[] = [
  [-15.4, -3.1],
  [-16.3, -2.4],
  [-15.6, -1.9],
  [-15.7, 0.2],
  [-16.8, 0.6],
  [-16.1, 1.4],
  [-15.6, 3.1],
  [-16.6, 3.7],
  [-15.5, -5.2],
  [-16.5, -4.6],
  [-17.4, -1.5],
  [-15.7, 4.5],
  [-16.7, -6.1],
  [-15.6, -7.3],
  [-17.6, 2.5],
  [-17.5, -3.8],
];
/** The water's edge, straight along this reach of the shore. */
const SHORE = -12;
interface Standing {
  asset: AssetId;
  x: number;
  z: number;
  rotation?: number;
  scale?: number;
}
/** The village side of the beach: homes along the shore way, and its trees, jars and net rack. */
export const SHORE_VILLAGE: readonly Standing[] = [
  { asset: 'house', x: -20.4, z: -6.2, rotation: Math.PI },
  { asset: 'house_large', x: -25.5, z: 1.5, rotation: -Math.PI / 2 },
  { asset: 'house', x: -20.6, z: 11, rotation: -0.1 },
  { asset: 'house', x: -28, z: -10.5, rotation: Math.PI },
  { asset: 'house', x: -28.5, z: 13.5, rotation: 0.1 },
  { asset: 'olive', x: -20.6, z: 3.6, scale: 1.1 },
  { asset: 'olive', x: -23.5, z: 7, scale: 1.25 },
  { asset: 'olive', x: -19.8, z: -13, scale: 1.2 },
  { asset: 'olive', x: -30, z: 6.5, scale: 1.3 },
  { asset: 'cypress', x: -24.4, z: -5.2 },
  { asset: 'cypress', x: -24.8, z: 13.2, scale: 1.2 },
  { asset: 'palm', x: -14, z: 8.6 },
  { asset: 'palm', x: -14.6, z: -12, scale: 0.95 },
  { asset: 'nets', x: -14.8, z: -9, rotation: 0.5 },
  { asset: 'amphora', x: -18.3, z: -7.9 },
  { asset: 'amphora', x: -18.1, z: -7.2, scale: 0.8 },
  { asset: 'crate', x: -14.3, z: 1.7 },
  { asset: 'crate', x: -14.9, z: 1.2, scale: 0.8 },
];
/** The way along the shore, worn along the line where sand meets green, and those up between the homes. */
export const SHORE_WAYS: [Point, Point, number][] = [
  [{ x: -16, z: -40 }, { x: -16.2, z: -13 }, 2.2],
  [{ x: -16.2, z: -13 }, { x: -15.8, z: -1 }, 2.2],
  [{ x: -15.8, z: -1 }, { x: -16.3, z: 10 }, 2.2],
  [{ x: -16.3, z: 10 }, { x: -16, z: 40 }, 2.2],
  [{ x: -16, z: -1.6 }, { x: -22.4, z: 1.2 }, 1.6],
  [{ x: -16.1, z: -9.4 }, { x: -29, z: -7.4 }, 1.4],
  [{ x: -16.2, z: 7.6 }, { x: -29, z: 10 }, 1.4],
];
/** The fine ground of the shore: past it the land rises in the backdrop's broad hills. */
const SHORE_RESERVE = { minX: -42, maxX: 60, minZ: -42, maxZ: 42 };
/** A place and heading, in the lake's own frame or a boat's. */
interface Placing {
  position: Vector3;
  rotation: Vector3;
}
/** What someone or something is doing, and the way he or it came to be there. */
interface Move {
  doing: string;
  from?: Placing;
  since: number;
  now: Placing;
  /** How far round, and which way, he is turning from where he was. */
  turn?: { x: number; y: number; z: number };
}
export class LakeRegion implements RegionView {
  readonly scene: Scene;
  readonly camera: ArcRotateCamera;
  private library: AssetLibrary;
  private shadow: ShadowGenerator;
  private stage: StageEnvironment;
  private cover?: GroundCover;
  private coverQuality?: 'high' | 'low';
  private boats: Model[] = [];
  private wakes: Wake[] = [];
  private actors = new Map<string, Actor>();
  private extras: Actor[] = [];
  private oars: TransformNode[] = [];
  private nets = new Map<string, Model>();
  /** How far this scene's net has been let down or drawn up, and had been as the scene changed. */
  private settled = 1;
  private settledFrom = 1;
  /** The net let down is being drawn in, from where its ring of corks lay on the water. */
  private hauling = false;
  private corks = { out: castOut(1), spread: 1, flat: BESIDE.flat };
  /** Both boats filled, the last of the laden net is being drawn in to be stowed. */
  private stowing = false;
  private stowed = 0;
  private stowedFrom = 0;
  private heaps?: number[];
  /** The net is being let down, from as much of its folds as still lay aboard. */
  private paying = 0;
  /** How far each of the four oars trails, and its swings over the voyage to this scene. */
  private trails = [0, 0, 0, 0];
  private swings?: (readonly number[])[];
  /** The way each boat has on it, a second, and what it keeps of the last scene's. */
  private going: [Berth, Berth] = [STILL, STILL];
  private keeps: [Berth, Berth] = [STILL, STILL];
  private sailed = 1;
  /** How full each boat's stroke is, and was as the scene changed. */
  private beats: [number, number] = [0, 0];
  private beatsFrom: [number, number] = [0, 0];
  private rowedHere: [boolean, boolean] = [false, false];
  /** How far Simon's right hand has taken its own cord again, and had as the scene changed. */
  private cord = 1;
  private cordFrom = 1;
  /** The partners' lines were in their hands as the scene changed. */
  private lined = false;
  /** Whether this scene fills the boats with the catch, rather than finding them full. */
  private filling = false;
  private netCords?: LinesMesh;
  private cargo: Model[] = [];
  private water!: WaterPresentation;
  private paused = true;
  private reduced = false;
  private still = false;
  /** Whether what is said with the hands in this scene has run its course. */
  private rested = false;
  /** Seconds the net let down has lain spread. */
  private spread = 0;
  private current?: LakeComposition;
  private readingBounds?: ScreenRect;
  private checkpoint = '';
  private last = 0;
  private cadence = new PausedCadence();
  private time = 0;
  private shorePosition: Point;
  private disposed = false;
  private dirty = true;
  private entrance = 0;
  /** Seconds this scene's boats take to come to their places. */
  private crossing = ENTRANCE;
  private startingBoatHeights: number[] = [];
  /** The boats' way to this scene's places from the last one's, if they came from one. */
  private voyage?: Voyage;
  private rowed: [boolean, boolean] = [false, false];
  private rounds = new Map<Actor, number>();
  /** Seconds of the scenes before this one: swell, strokes and drift run on from one to the next. */
  private before = 0;
  private get tide(): number {
    return this.before + this.time;
  }
  /** Seconds this view has run, and how each of the four, and each oar, last changed its place. */
  private clock = 0;
  private moves = new Map<string, Move>();
  /** Where the four stood on the shore, when they walk from there aboard the beached boats. */
  private boardFrom?: Map<string, Vector3>;
  private startCamera?: {
    /** The middle of what it was framing. */
    subject: readonly [number, number, number];
    target: Vector3;
    radius: number;
    alpha: number;
    beta: number;
  };
  constructor(
    private engine: Engine,
    state: GameState,
    quality: Settings['quality'] = 'high',
  ) {
    this.shorePosition = { ...state.position };
    this.scene = new Scene(engine);
    this.scene.skipPointerMovePicking = true;
    this.camera = new ArcRotateCamera(
      'lake-camera',
      -1.1,
      0.85,
      20,
      new Vector3(-8, 0.5, 1),
      this.scene,
    );
    this.camera.fov = 0.65;
    this.camera.minZ = 0.1;
    this.camera.maxZ = 160;
    this.stage = new StageEnvironment(this.scene, this.camera, environmentFor('lake-gennesaret'), {
      quality,
      sky: 150,
      horizon: { center: { x: 8, z: 4 }, radius: 70, seed: 5 },
      ground: (x) => (x < -12 ? 0 : -0.16),
    });
    this.shadow = this.stage.shadow;
    this.library = new AssetLibrary(this.scene, this.shadow, this.stage.contact);
    this.environment();
  }
  private material(name: string, hex: string, alpha = 1): StandardMaterial {
    return this.stage.material(name, hex, alpha);
  }
  private environment(): void {
    this.water = new WaterPresentation(this.scene, {
      name: 'open-water',
      width: 160,
      depth: 160,
      x: 25,
      z: 5,
      y: WATER_LEVEL,
      // Its edge is where the bank goes under, a little way out from the shore.
      shore: SHORE + bankReach(WATER_LEVEL),
    });
    this.stage.attachWater(this.water);
    // Sand along the water and the village's green inland of it, as at Capernaum's landing.
    const reserve = SHORE_RESERVE;
    const shore = { edge: () => SHORE, beach: SAND_REACH };
    const land = shoreGround(this.scene, 'lake-shore', {
      reserve: { ...reserve, maxX: SHORE },
      style: 'village',
      shoreline: shore.edge,
      beach: shore.beach,
    });
    land.material = this.material('lake-shore-earth', '#ffffff');
    land.isPickable = false;
    shorelineBank(this.scene, 'lake-shore-bank', shore.edge, -110, 110);
    wornPaths(this.scene, 'lake-shore-ways', SHORE_WAYS);
    backdropTerrain(this.scene, { reserve, size: 220, style: 'village', shore });
  }
  async load(progress: (message: string) => void): Promise<void> {
    await this.library.load(LAKE_ASSETS, (loaded, total) =>
      progress('Opening a view of the lake · ' + loaded + ' of ' + total),
    );
    for (let i = 0; i < 2; i++) {
      const boat = this.library.instantiate('boat', 'lake-boat-' + i);
      boat.root.scaling.set(1.35, 1, 1.25);
      boatSupport(boat.root, 'lake-forward-seat-' + i, 1.15, 0.25, THWART, 1.05);
      boatSupport(boat.root, 'lake-rear-seat-' + i, 1.15, 0.25, THWART, -0.65);
      dryHold(boat.root, this.scene.getMeshByName('open-water')!);
      this.boats.push(boat);
      this.wakes.push(new Wake(this.scene, WATER_LEVEL + 0.03));
      for (const [side, x] of [
        ['left', -1],
        ['right', 1],
      ] as const) {
        const oar = this.library.instantiate('oar', 'boat-' + i + '-oar-' + side);
        oar.root.parent = boat.root;
        oar.root.position.set(x * 0.9, 0.65, 0);
        oar.root.rotation.y = (x * Math.PI) / 2;
        this.oars.push(oar.root);
      }
      for (let j = 0; j < 3; j++) {
        const cargo = this.library.instantiate('basket_fish', 'boat-' + i + '-catch-' + j);
        cargo.root.parent = boat.root;
        // Bow/stern wells and the spare side leave the actors' feet and knees clear.
        cargo.root.position.set(
          j === 1 ? (i ? -0.46 : -0.42) : 0,
          0.1,
          [-1.45, i ? 0.38 : 0.05, 1.72][j]!,
        );
        cargo.root.scaling.setAll(j === 2 ? 0.45 : 0.55);
        this.cargo.push(cargo);
      }
    }
    const person = (id: ActorAsset, boatIndex: number, z: number, yaw: number) => {
      const actor = new Actor(this.library.instantiate(id, 'lake-' + id), true);
      actor.transition = MOVES;
      actor.begins = ownMoment(this.actors.size);
      actor.root.parent = this.boats[boatIndex]!.root;
      actor.root.position.set(0, ON_THWART, z);
      // Compensate boat scaling to retain the same human proportions.
      actor.root.scaling.set(1 / 1.35, 1, 1 / 1.25);
      actor.root.rotation.y = yaw;
      this.actors.set(id, actor);
    };
    person('jesus', 0, 1.05, Math.PI);
    person('simon', 0, -0.65, 0);
    person('james', 1, 0.85, Math.PI);
    person('john', 1, -0.65, 0);
    for (const [id, asset] of [
      ['folded', 'net_folded'],
      ['cast', 'net_cast'],
      ['full', 'net_full'],
    ] as const) {
      const model = this.library.instantiate(asset, 'lake-net-' + id);
      model.root.parent = this.boats[0]!.root;
      model.root.position.set(
        id === 'folded' ? 0.25 : id === 'full' ? FULL_OUT : castOut(1),
        id === 'cast' ? 0.05 : id === 'full' ? FULL_NET : 0.55,
        0.25,
      );
      if (id === 'full') model.root.scaling.setAll(NET_SCALE);
      this.nets.set(id, model);
    }
    this.netCords = CreateLineSystem(
      'net-working-cords',
      {
        // Simon's two, and one for each of the partners.
        lines: [3, 3, 4, 4].map((points) => Array.from({ length: points }, () => new Vector3())),
        updatable: true,
      },
      this.scene,
    );
    this.netCords.color = Color3.FromHexString('#c4b280');
    this.netCords.isPickable = false;
    this.netCords.parent = this.boats[0]!.root;
    for (const [x, z] of [
      [-11.52, 2.8],
      [-11.52, 4.45],
    ]) {
      const net = this.library.instantiate('net_folded', 'shore-washing-net');
      net.root.position.set(x!, 0.03, z!);
      // Heaped up wet, to the hands of those washing it.
      net.root.scaling.y = 2;
    }
    for (const [i, [x, z]] of SHORE_CROWD.entries()) {
      const actor = new Actor(
        this.library.instantiate(i % 3 === 0 ? 'miriam' : 'villager', 'shore-listener-' + i),
      );
      actor.root.position.set(x, 0, z);
      actor.begins = ownMoment(i);
      this.extras.push(actor);
    }
    for (let i = 0; i < 8; i++) {
      const reeds = i % 3 === 0;
      const edge = this.library.instantiate(reeds ? 'reeds' : 'rock', 'lake-edge-' + i);
      const { out, root } = bankReeds(WATER_LEVEL);
      // One stands beyond the boats, off the sand where the nets are washed.
      edge.root.position.set(
        reeds ? SHORE + out : -11.7,
        reeds ? root : 0,
        i === 5 ? 14 : -10 + i * 3,
      );
      edge.root.scaling.setAll(0.55);
    }
    const village = new Map<AssetId, Model[]>();
    for (const p of SHORE_VILLAGE) {
      const model = this.library.instantiate(p.asset, 'shore-village:' + p.asset);
      model.root.position.set(p.x, 0, p.z);
      model.root.rotation.y = p.rotation ?? 0;
      model.root.scaling.setAll(p.scale ?? 1);
      village.set(p.asset, [...(village.get(p.asset) ?? []), model]);
    }
    for (const [asset, models] of village) this.library.batch(asset, models);
    this.cover = new GroundCover(this.library, {
      center: { x: -27, z: 2 },
      radius: 26,
      seed: 36,
      height: (p) => scatterHeight(p, { reserve: SHORE_RESERVE }),
      pathDistance: (p) => pathDistance(p, SHORE_WAYS),
      allowed: (p) =>
        p.x < SHORE - SAND_REACH - 0.3 &&
        !SHORE_VILLAGE.some(
          ({ asset, x, z }) => asset.startsWith('house') && Math.hypot(p.x - x, p.z - z) < 3.4,
        ),
    });
    await this.scene.whenReadyAsync();
  }
  update(state: GameState): void {
    this.shorePosition = { ...state.position };
    if (!state.episode.checkpoint || state.episode.checkpoint === this.checkpoint) return;
    const was = this.current && (this.checkpoint as SceneId);
    // Luke 5:3: from the shore he enters Simon's boat, and the fishermen take their places.
    this.boardFrom =
      this.checkpoint === 'gathering' && state.episode.checkpoint === 'teaching' && !this.reduced
        ? new Map([...this.actors].map(([id, actor]) => [id, actor.root.position.clone()]))
        : undefined;
    this.checkpoint = state.episode.checkpoint;
    this.dirty = true;
    const back = turnsBack(SCENE_IDS, was, state.episode.checkpoint);
    const net = lakeCompositions[state.episode.checkpoint].net;
    // Read on before a net is down, or up, or stowed, it goes on from where it was.
    const [folds, ring] = (['folded', 'cast'] as const).map((id) => this.nets.get(id)!.root);
    this.settledFrom = this.current?.net === net ? this.settled : 0;
    this.corks = {
      out: ring!.position.x,
      spread: ring!.scaling.z,
      flat: ring!.scaling.x / ring!.scaling.z,
    };
    this.hauling = !!this.current && net === 'full' && ring!.isEnabled();
    this.paying =
      this.current && !back && (net === 'cast' || net === 'full') && folds!.isEnabled()
        ? folds!.scaling.x
        : 0;
    this.stowedFrom = this.stowing ? this.stowed : 0;
    this.stowing = net === 'folded' && (this.stowing || this.current?.net === 'full');
    // How high each boat's catch is heaped as the scene changes, if it had begun to be.
    this.heaps =
      this.current?.cargo && !back ? this.cargo.map((cargo) => cargo.root.position.y) : undefined;
    this.beatsFrom = [...this.beats];
    // Only in taking up or letting go a cord beside the one he holds is there a change to see.
    this.cordFrom = this.current && this.current.net !== 'folded' ? this.cord : 1;
    this.lined = this.current?.partners === 'Haul' && !this.underWay(1);
    this.filling =
      !!this.current && !this.current.cargo && lakeCompositions[state.episode.checkpoint].cargo;
    const subject = (this.current ?? lakeCompositions[state.episode.checkpoint]).target;
    this.current = lakeCompositions[state.episode.checkpoint];
    this.entrance = this.reduced ? SETTLED : 0;
    this.startingBoatHeights = this.boats.map((boat) => boat.root.position.y);
    this.voyage = voyage(
      this.boats.map(({ root }) => [root.position.x, root.position.z] as const),
      [this.current.boat, this.current.partner],
      this.boats.map(({ root }) => root.rotation.y),
    );
    this.crossing = Math.max(ENTRANCE, ...(this.voyage?.lengths ?? []).map((l) => l / ROWING));
    const way = this.voyage;
    this.keeps = keepsClear(way, this.crossing, this.going);
    this.swings =
      way &&
      [0, 1, 2, 3].map((i) =>
        oarSwings(way, i < 2 ? 0 : 1, i % 2 ? 1 : -1, this.crossing, this.trails[i]!),
      );
    this.startCamera = {
      subject,
      target: this.camera.target.clone(),
      radius: this.camera.radius,
      alpha: this.camera.alpha,
      beta: this.camera.beta,
    };
    this.before += this.time;
    this.time = 0;
    this.rested = false;
    this.spread = 0;
    for (const [id, net] of this.nets) net.root.setEnabled(id === this.current.net);
    // Whole and in its place again, whether or not it had all been drawn in.
    const full = this.nets.get('full')!.root;
    full.position.x = FULL_OUT;
    full.scaling.setAll(NET_SCALE);
    this.nets.get('folded')!.root.scaling.setAll(1);
    for (const cargo of this.cargo) cargo.root.setEnabled(this.current.cargo);
    // Every restored checkpoint establishes a complete composition, never an in-between pose.
    const found = !this.last || this.reduced || this.still || back;
    if (found) {
      this.before = 0;
      this.boardFrom = undefined;
      this.entrance = SETTLED;
      this.voyage = undefined;
      this.swings = undefined;
      this.going = [STILL, STILL];
      this.paying = 0;
      this.lined = false;
      this.moves.clear();
    }
    for (const [id, actor] of this.actors) {
      // One who waits at his nets goes on washing them, rather than beginning over.
      if (this.boardFrom && BOARDING[id]![0] > 0) continue;
      actor.pose(this.clip(id));
      if (found) actor.settle();
    }
    this.rowed = [this.underWay(0), this.underWay(1)];
    this.rowedHere = [this.clip('simon') === 'Row', this.clip('john') === 'Row'];
    this.positionScene(0);
    if (this.still)
      for (const actor of [...this.actors.values(), ...this.extras])
        actor.tick(HOLDS, this.reduced);
  }
  /** Whether a boat has yet to come to this scene's place from somewhere well away from it. */
  private underWay(boat: 0 | 1): boolean {
    const lead = this.boardFrom ? BOARD : 0;
    return (
      !this.reduced &&
      !!this.voyage &&
      this.voyage.lengths[boat] > ROWED &&
      this.entrance - lead < this.crossing * 0.97
    );
  }
  /** What each of the four does here: his part in the scene, or at the oars on the way to it. */
  private clip(id: string): ActorClip {
    const clip = this.part(id);
    // What he says with his hands runs its course; then he stands.
    return this.rested && ['Gesture', 'Respond'].includes(clip) ? 'Idle' : clip;
  }
  private part(id: string): ActorClip {
    const c = this.current!;
    if (id === 'jesus') return c.jesus;
    // With the net over the side he stays at its cords.
    const netted = c.net === 'cast' || c.net === 'full';
    if (id === 'simon') return this.underWay(0) && !netted ? 'Row' : c.simon;
    return !this.underWay(1) ? c.partners : id === 'john' ? 'Row' : 'Sit';
  }
  private positionScene(dt: number): void {
    if (!this.current) return;
    this.clock += dt;
    const c = this.current;
    // Boarding from the shore comes first; the boats wait for it.
    const lead = this.boardFrom ? BOARD : 0;
    // A little past the last of it: stopped at the very end, what was left could come to a hair
    // under the whole, and the four walked on the spot at the landing for ever.
    this.entrance = Math.min(lead + this.crossing + ASHORE + 0.05, this.entrance + dt);
    const linear = this.reduced
      ? 1
      : Math.min(Math.max(this.entrance - lead, 0) / this.crossing, 1);
    const t = linear * linear * (3 - 2 * linear);
    this.sailed = linear;
    const destinations = [c.boat, c.partner];
    this.boats.forEach((model, i) => {
      // Luke 5:7: filled, "they began to sink." Each goes down as its own baskets fill.
      const height = c.cargo ? (this.checkpoint === 'return' ? -0.2 : LADEN) : WATER_LEVEL,
        from = this.startingBoatHeights[i] ?? height,
        settled = this.filling ? this.filled(i, linear, lead) : t;
      const lies = this.voyage
        ? lying(
            this.voyage,
            i as 0 | 1,
            linear,
            this.keeps[i as 0 | 1],
            this.reduced ? Infinity : this.entrance - lead,
          )
        : { x: destinations[i]![0], z: destinations[i]![1], yaw: 0 };
      const was = {
        x: model.root.position.x,
        z: model.root.position.z,
        yaw: model.root.rotation.y,
      };
      model.root.position.set(lies.x, from + (height - from) * settled, lies.z);
      model.root.rotation.y = lies.yaw;
      if (dt > 0) {
        const { x, z, yaw } = was;
        this.going[i as 0 | 1] = {
          x: (lies.x - x) / dt,
          z: (lies.z - z) / dt,
          yaw: (lies.yaw - yaw) / dt,
        };
      }
      // A hull run in to the land settles in the shallows and stops riding the swell.
      // A hull drawn up at the waterline lies still until it is put out.
      const swell =
        this.checkpoint === 'return'
          ? 1 - t
          : this.checkpoint === 'gathering'
            ? 0
            : this.checkpoint === 'teaching' && this.boardFrom
              ? t
              : 1;
      if (!this.reduced) {
        model.root.position.y += Math.sin(this.tide * 1.1 + i) * 0.022 * swell;
        model.root.rotation.z = Math.sin(this.tide * 0.65 + i) * 0.012 * swell;
      } else model.root.rotation.z = 0;
    });
    const canvas = this.engine.getRenderingCanvas()!;
    const framed = frameSubject(
      this.camera,
      canvas.clientWidth,
      canvas.clientHeight,
      Vector3.FromArray(c.target),
      c.extent,
      c.alpha,
      c.beta,
      this.readingBounds,
    );
    // Held compositions breathe very slightly, like the other Gospel accounts' shots. The breath
    // is part of what the view comes to, not added all at once when it arrives.
    const drift = this.reduced ? 0 : 0.012;
    const view = {
      radius: framed.radius * (1 + Math.sin(this.tide * 0.13) * drift * 0.6),
      alpha: c.alpha + Math.sin(this.tide * 0.21) * drift,
      beta: c.beta + Math.sin(this.tide * 0.17 + 1.3) * drift * 0.5,
    };
    const from = this.startCamera;
    if (from && t < 1) {
      // The partners' way round Simon's bow takes them wide of either picture: the view goes
      // out with them and draws back a little, and in again as they come alongside.
      const lengths = this.voyage?.lengths;
      const round = lengths && lengths[0] < ROWED && lengths[1] > AROUND;
      const wide = round ? Math.sin(Math.PI * linear) ** 2 : 0;
      Vector3.LerpToRef(from.target, framed.target, t, this.camera.target);
      // It aims to one side of its subject, by more from farther off, to keep it clear of the
      // words: so it is the subject that moves with them, and the aim with the subject.
      const back = 1 + 0.2 * wide;
      const [simon, partners] = this.boats.map((boat) => boat.root.position);
      for (const [axis, i] of [
        ['x', 0],
        ['y', 1],
        ['z', 2],
      ] as const) {
        const subject = from.subject[i] + (c.target[i] - from.subject[i]) * t;
        const middle = axis === 'y' ? subject : simon![axis] * 0.4 + partners![axis] * 0.6;
        const aside = this.camera.target[axis] - subject;
        this.camera.target[axis] = subject + (middle - subject) * wide * 0.8 + aside * back;
      }
      this.camera.radius = (from.radius + (view.radius - from.radius) * t) * back;
      this.camera.alpha = from.alpha + (view.alpha - from.alpha) * t;
      this.camera.beta = from.beta + (view.beta - from.beta) * t;
    } else {
      this.camera.target.copyFrom(framed.target);
      this.camera.radius = view.radius;
      this.camera.alpha = view.alpha;
      this.camera.beta = view.beta;
    }
    // At the oars until the boat has come to its place, and then to his part in the scene.
    ([0, 1] as const).forEach((boat) => {
      const rowed = this.underWay(boat);
      if (rowed === this.rowed[boat]) return;
      this.rowed[boat] = rowed;
      for (const [id, actor] of this.actors)
        if ((id === 'jesus' || id === 'simon' ? 0 : 1) === boat) actor.pose(this.clip(id));
    });
    // Luke 5:1: teaching the crowd on the shore, he pauses and goes on. Else a thing is said once.
    const into = this.checkpoint === 'gathering' ? this.time % (GESTURES + PAUSES) : this.time;
    const rested = !this.reduced && into >= GESTURES;
    if (rested !== this.rested) {
      this.rested = rested;
      for (const [id, actor] of this.actors)
        if (['Gesture', 'Respond'].includes(this.part(id))) actor.pose(this.clip(id));
    }
    this.stagePeople(
      this.reduced ? 1 : Math.min(Math.max(0, this.entrance - lead - this.crossing) / ASHORE, 1),
      lead ? Math.min(this.entrance / BOARD, 1) : 1,
      dt,
    );
    const net = this.nets.get(c.net);
    if (net && c.net !== 'folded') {
      // Luke 5:4–6: the net is let down from the side and spreads on the water; laden, it is
      // drawn up from under it. Both take the first 2.4 s rather than being there at once.
      const p = Math.min(linear / 0.6, 1),
        come = p * p * (3 - 2 * p);
      const settled = this.settledFrom + (1 - this.settledFrom) * come;
      this.settled = settled;
      if (this.paying) {
        // Paid out over the side from the folds it lay in.
        const left = this.nets.get('folded')!.root;
        left.setEnabled(come < 0.98);
        left.scaling.setAll(Math.max(this.paying * (1 - come), 0.02));
      }
      if (c.net === 'cast') {
        const spread = 0.12 + 0.88 * settled;
        this.floatCast(castOut(spread), spread, BESIDE.flat);
      } else {
        // At the lake's surface, however deep the hull beside it comes to ride.
        net.root.position.y =
          WATER_LEVEL - this.boats[0]!.root.position.y - 0.5 + (FULL_NET + 0.5) * settled;
        if (!this.reduced) net.root.position.y += Math.sin(this.tide * 1.2) * 0.08 * settled;
        // Until its headrope breaks the surface, the ring of corks is drawn in to where it will.
        const surfaced = (0.5 + CAST_NET) / (FULL_NET + 0.5);
        const drawn = this.hauling
          ? Math.min((settled - this.settledFrom) / Math.max(surfaced - this.settledFrom, 0.01), 1)
          : 1;
        this.nets.get('cast')!.root.setEnabled(drawn < 1);
        if (drawn < 1) {
          const small = (HEADROPE.full * NET_SCALE) / HEADROPE.cast;
          const { out, spread, flat } = this.corks;
          this.floatCast(
            out + (FULL_OUT - out) * drawn,
            spread + (small - spread) * drawn,
            flat + (1 - flat) * drawn,
          );
        }
      }
    }
    // Emptied into the boats, the net comes in to the gunwale and is stowed, not gone in a moment.
    const stowed =
      this.stowing && !this.reduced ? Math.min(this.stowedFrom + this.entrance / STOWS, 1) : 1;
    this.stowed = stowed;
    if (this.stowing) {
      const full = this.nets.get('full')!.root;
      const come = stowed * stowed * (3 - 2 * stowed);
      full.setEnabled(stowed < 1);
      this.nets.get('folded')!.root.setEnabled(stowed === 1);
      full.position.x = FULL_OUT + (0.95 - FULL_OUT) * come;
      full.scaling.setAll(NET_SCALE * (1 - 0.7 * come));
      if (stowed === 1) this.stowing = false;
    }
    // Luke 5:7: they came and filled both boats. The catch heaps up in Simon's boat from the
    // net alongside, and in the partners' once they have come up to it.
    this.cargo.forEach((cargo, k) => {
      const fill = this.filling ? this.filled(k < 3 ? 0 : 1, linear, lead) : 1;
      const heaped = 0.1 - 0.45 * (1 - fill);
      // Read on before they were full, they go on filling from where they were.
      const from = this.heaps?.[k] ?? heaped;
      const on = Math.min(this.entrance / TAKEN_IN, 1);
      cargo.root.position.y = this.reduced ? heaped : from + (heaped - from) * on;
    });
    this.stageNetCords();
    this.stageOars();
    this.water.tick(this.tide, this.reduced);
    this.wakes.forEach((wake, i) => {
      const { position, rotation } = this.boats[i]!.root;
      if (this.reduced) wake.clear(position);
      else wake.tick(position, rotation.y, dt);
    });
    // On the move they outrun their rings, and leave a wake instead.
    this.water.setRipples(
      this.boats.map((b, i) => ({
        x: b.root.position.x,
        z: b.root.position.z,
        radius: 1.9,
        strength: 0.4 * (1 - this.wakes[i]!.going),
      })),
    );
    this.scene.metadata = {
      ...this.scene.metadata,
      lake: { checkpoint: this.checkpoint, time: this.time, entrance: t, extent: c.extent },
    };
    canvas.dataset.lakeTime = this.checkpoint + ':' + this.time.toFixed(2);
  }
  /**
   * The net let down floats on the lake, not on the hull that carries it: following the hull's
   * rise and roll, its headrope went under and left the corks strung on nothing.
   */
  private floatCast(out: number, spread: number, flat: number): void {
    const { position, rotation, scaling } = this.boats[0]!.root;
    const net = this.nets.get('cast')!.root;
    const rise = WATER_LEVEL + CAST_NET + (this.reduced ? 0 : Math.sin(this.tide * 1.2) * 0.015);
    net.position.set(
      out,
      (rise - position.y - scaling.x * out * Math.sin(rotation.z)) / Math.cos(rotation.z),
      0.25,
    );
    // Level on the water, though the hull it is hung from is broader than it is modeled.
    net.rotation.z = -Math.atan(scaling.x * Math.tan(rotation.z));
    net.scaling.set(spread * flat, 1, spread);
  }
  /** How full a boat is: Simon's from the net alongside, the partners' once they have come up. */
  private filled(boat: number, linear: number, lead: number): number {
    const fill = boat
      ? Math.min(Math.max(this.entrance - lead - this.crossing, 0) / TAKEN_IN, 1)
      : Math.min(linear / 0.6, 1);
    return fill * fill * (3 - 2 * fill);
  }
  private stageNetCords(): void {
    if (!this.current || !this.netCords) return;
    const working = this.current.net === 'cast' || this.current.net === 'full' || this.stowing,
      // The cords are tied to the ring of corks until the laden net has come up in its place.
      shown = this.nets.get('cast')!.root.isEnabled() ? 'cast' : 'full',
      net = this.nets.get(shown);
    this.netCords.setEnabled(working);
    if (working && net) {
      const share = Math.min(this.entrance / MOVES, 1),
        own = this.current.simon === 'Signal' ? 0 : 1;
      this.cord = this.cordFrom + (own - this.cordFrom) * share * share * (3 - 2 * share);
      const left = handGrip(this.actors.get('simon')!, 'left', this.boats[0]!.root);
      // Each cord is tied to the headrope, a third of the way round it from the farthest point.
      const { x, y, z } = net.root.position;
      const simon = this.actors.get('simon')!;
      const reach = HEADROPE[shown] * net.root.scaling.x,
        along = HEADROPE[shown] * net.root.scaling.z;
      const third = Math.sin(Math.PI / 3);
      CreateLineSystem(
        'net-working-cords',
        {
          lines: [
            ...(['left', 'right'] as const).map((side, i) => [
              // Beckoning, he has both cords in the one hand.
              i ? Vector3.Lerp(left, handGrip(simon, side, this.boats[0]!.root), this.cord) : left,
              new Vector3(0.86, 0.66, i ? 0.65 : -0.25),
              new Vector3(
                x + reach / 2,
                y + reach * 0.5 * Math.sin(net.root.rotation.z) + 0.03,
                z + (i ? along : -along) * third,
              ),
            ]),
            ...(['john', 'james'] as const).map((id, i) =>
              this.partnerLine(
                id,
                new Vector3(x + reach * third, y + 0.03, z + (i ? along : -along) / 2),
              ),
            ),
          ],
          instance: this.netCords,
        },
        this.scene,
      );
    }
  }
  /**
   * Luke 5:7: the partners came to help them. Alongside, each hauls on a line of his own, through
   * both hands and over his gunwale to the near side of the net; until then it lies at the net.
   */
  private partnerLine(id: 'john' | 'james', tied: Vector3): Vector3[] {
    const actor = this.actors.get(id)!;
    const hauls = actor.playback.clip === 'Haul';
    // Taken up once they have come alongside, and let go again as the net is stowed.
    const came = this.voyage && this.voyage.lengths[1] > ROWED ? this.crossing * 0.97 : 0,
      moved = Math.min(Math.max(this.entrance - (hauls ? came : 0), 0) / MOVES, 1),
      share = hauls ? (this.lined ? 1 : moved) : this.lined ? 1 - moved : 0;
    if (!share || !actor.root.parent) return [tied, tied, tied, tied];
    const [own, space] = [this.boats[1]!.root, this.boats[0]!.root];
    const rail = Vector3.TransformCoordinates(
      new Vector3(-0.86, 0.66, actor.root.position.z),
      own.computeWorldMatrix(true),
    );
    return [
      handGrip(actor, 'left', space),
      handGrip(actor, 'right', space),
      Vector3.TransformCoordinates(rail, Matrix.Invert(space.computeWorldMatrix(true))),
      tied,
    ].map((point) => Vector3.Lerp(tied, point, share));
  }
  /**
   * Brings one of the four, or an oar, to its new place in a boat over a moment as what it is
   * doing changes, from wherever it last was: he stands, sits or kneels, rather than being found so.
   */
  private ease(
    id: string,
    node: TransformNode,
    doing: string,
    boat: TransformNode,
    takes = MOVES,
  ): void {
    const last = this.moves.get(id);
    if (last?.doing !== doing) {
      let from = last?.now;
      if (from && last!.doing === '') {
        // From the shore: his place there, as it lies in the hull he has come aboard.
        const into = Matrix.Invert(boat.computeWorldMatrix(true));
        from = {
          position: Vector3.TransformCoordinates(from.position, into),
          rotation: from.rotation.subtract(new Vector3(0, boat.rotation.y, 0)),
        };
      }
      this.moves.set(id, { doing, from, since: this.clock, now: this.placing(node) });
    }
    const move = this.moves.get(id)!;
    const passed = this.reduced ? 1 : Math.min((this.clock - move.since) / takes, 1);
    if (move.from && passed < 1) {
      const t = passed * passed * (3 - 2 * passed);
      Vector3.LerpToRef(move.from.position, node.position, t, node.position);
      const turn = { x: 0, y: 0, z: 0 };
      for (const axis of ['x', 'y', 'z'] as const) {
        const a = move.from.rotation[axis],
          b = node.rotation[axis],
          near = Math.atan2(Math.sin(b - a), Math.cos(b - a)),
          was = move.turn?.[axis] ?? near;
        // What he turns to may pass behind him meanwhile: he goes on round the way he began.
        turn[axis] = near + Math.round((was - near) / (2 * Math.PI)) * 2 * Math.PI;
        node.rotation[axis] = a + turn[axis] * t;
      }
      move.turn = turn;
    }
    move.now = this.placing(node);
  }
  private placing(node: TransformNode): Placing {
    return { position: node.position.clone(), rotation: node.rotation.clone() };
  }
  /**
   * Brings someone on the shore round to where he now faces, from the way he last did there or in
   * the hull he has stepped out of. Remembers him there, to come aboard from.
   */
  private turnAshore(id: string, actor: Actor, boat: 0 | 1, dt: number): void {
    const last = this.moves.get(id),
      node = actor.root;
    if (last && !this.reduced) {
      const was = last.now.rotation.y + (last.doing ? this.boats[boat]!.root.rotation.y : 0);
      const to = node.rotation.y;
      node.rotation.y = was;
      if (ON_FOOT.has(actor.playback.clip)) node.rotation.y = turnToward(was, to, dt, TURNS);
      else actor.comeRound(to, dt, TURNS);
    }
    this.moves.set(id, { doing: '', since: this.clock, now: this.placing(node) });
  }
  /** How full a boat's stroke is: built up as he begins to row, and eased as he comes in. */
  private beat(boat: 0 | 1): number {
    const c = this.current;
    if (this.reduced || !c) return 0;
    const from = this.beatsFrom[boat],
      since = Math.max(this.entrance - (this.boardFrom ? BOARD : 0), 0) / STROKE;
    if ((boat ? c.partners : c.simon) === 'Row') return Math.min(from + since, 1);
    const id = boat ? 'john' : 'simon';
    if (this.clip(id) !== 'Row') return Math.max(this.rowedHere[boat] ? 0 : from - since, 0);
    return Math.min(from + since, 1, (this.crossing * 0.97) / STROKE - since);
  }
  /** How far round their stroke a rower's arms are; he leaves off with the oars where they are. */
  private round(rower: Actor): number {
    if (rower.playback.clip === 'Row') this.rounds.set(rower, rower.round);
    return this.rounds.get(rower) ?? 0;
  }
  private stageOars(): void {
    this.oars.forEach((oar, i) => {
      const boat = this.boats[Math.floor(i / 2)]!.root,
        actor = this.actors.get(i < 2 ? 'simon' : 'john')!;
      const sign = i % 2 ? 1 : -1;
      const rowing = actor.playback.clip === 'Row',
        seated = actor.playback.clip === 'Sit';
      // Where the other hull lies close on this side, the oar trails aft alongside his own.
      const [own, other] = [boat, this.boats[i < 2 ? 1 : 0]!.root].map((hull) => ({
        x: hull.position.x,
        z: hull.position.z,
        yaw: hull.rotation.y,
      }));
      const swings = this.swings?.[i];
      const trail = swings ? swingAt(swings, this.sailed) : oarTrail(own!, other!, sign);
      this.trails[i] = trail;
      const beat = (this.beats[i < 2 ? 0 : 1] = this.beat(i < 2 ? 0 : 1));
      if (rowing || seated)
        // Facing the bow, and the teacher in it, he pushes at the oars.
        pullOar(oar, actor, boat, sign, this.round(actor), { faces: 1, goes: 1, beat, trail });
      else {
        oar.rotation.set(0, 0, 0);
        oar.position.set(sign * 0.48, 0.22, 0);
      }
      this.ease('oar-' + i, oar, rowing || seated ? 'held' : 'shipped', boat, SHIPS);
    });
  }
  /**
   * `ashore` runs from 0, as the boats come to land, to 1 once the four stand on the sand;
   * `aboard` from 0 on the shore to 1 once all four have taken their places in the boats.
   */
  private stagePeople(ashore: number, aboard: number, dt: number): void {
    const work = ['lowering', 'abundance', 'partners'].includes(this.checkpoint);
    for (const [id, actor] of this.actors) {
      const boatIndex = id === 'jesus' || id === 'simon' ? 0 : 1;
      const front = id === 'jesus' || id === 'james';
      const returning = this.checkpoint === 'return' && ashore > 0;
      const from = this.boardFrom?.get(id);
      if (from) {
        const [start, end] = BOARDING[id]!;
        const share = Math.min(Math.max((aboard - start) / (end - start), 0), 1);
        if (share < 1) {
          // Up the sand and over the gunwale to his place in the hull drawn up at the waterline.
          const seat = Vector3.TransformCoordinates(
            new Vector3(0, 0, front ? 1.05 : -0.65),
            this.boats[boatIndex]!.root.computeWorldMatrix(true),
          );
          const takes = (end - start) * BOARD,
            step = stroll(share, STEP_OFF / takes);
          actor.root.parent = null;
          actor.root.scaling.setAll(1);
          actor.root.position.set(
            from.x + (seat.x - from.x) * step,
            0,
            from.z + (seat.z - from.z) * step,
          );
          if (share > 0) {
            actor.face({ x: seat.x, z: seat.z });
            actor.pose(
              'Walk',
              (Math.hypot(seat.x - from.x, seat.z - from.z) / takes) *
                strollPace(share, STEP_OFF / takes),
            );
          } else {
            // Still at his nets until his turn, and then on his feet.
            const gathering = lakeCompositions.gathering;
            actor.pose(
              id === 'jesus'
                ? gathering.jesus
                : aboard > start - GETS_UP
                  ? 'Idle'
                  : id === 'simon'
                    ? gathering.simon
                    : gathering.partners,
            );
          }
          this.turnAshore(id, actor, boatIndex, dt);
          continue;
        }
        // Aboard, he takes the scene's own place and pose in the hull.
        actor.pose(this.clip(id));
      }
      if (this.checkpoint === 'gathering' && id === 'jesus') {
        // Luke 5:1: he stands by the lake while the crowd presses on him; he boards next.
        actor.root.parent = null;
        actor.root.scaling.setAll(1);
        actor.root.position.set(...SHORE_TEACHER);
        actor.face({ x: -14.2, z: -4.4 });
      } else if (this.checkpoint === 'gathering' && id !== 'jesus') {
        actor.root.parent = null;
        actor.root.scaling.setAll(1);
        actor.root.position.set(WASHING[id]!.x, 0, WASHING[id]!.z);
        actor.face(WASHING[id]!.net);
      } else if (returning) {
        // He steps out of his place in the hull, lying at the waterline, onto the sand beside
        // it, rather than standing there all at once while the boats are still afloat.
        const seat = Vector3.TransformCoordinates(
          new Vector3(0, 0, front ? 1.05 : -0.65),
          this.boats[boatIndex]!.root.computeWorldMatrix(true),
        );
        const [x, z] = ASHORE_AT[id]!;
        actor.root.parent = null;
        actor.root.scaling.setAll(1);
        const share = Math.max((ashore - STANDS) / (1 - STANDS), 0),
          takes = (1 - STANDS) * ASHORE,
          gone = stroll(share, STEP_OFF / takes);
        actor.root.position.set(seat.x + (x - seat.x) * gone, 0, seat.z + (z - seat.z) * gone);
        if (ashore < 1) {
          actor.face({ x, z });
          actor.pose(
            share > 0 ? 'Walk' : 'Idle',
            (Math.hypot(x - seat.x, z - seat.z) / takes) * strollPace(share, STEP_OFF / takes),
          );
        } else {
          actor.face({ x: -18, z: 3 });
          actor.pose('Listen');
        }
      } else {
        actor.root.parent = this.boats[boatIndex]!.root;
        actor.root.scaling.set(1 / 1.35, 1, 1 / 1.25);
        const seated = ['Sit', 'Row'].includes(actor.playback.clip);
        actor.root.position.set(
          id === 'simon' && work ? 0.12 : 0,
          seated ? ON_THWART : 0.1,
          seated ? (front ? 1.05 : -0.65) : front ? 1.3 : -0.1,
        );
        actor.root.rotation.y = front ? 0 : Math.PI;
        if (id === 'jesus' && ['gathering', 'teaching'].includes(this.checkpoint))
          actor.root.rotation.y = Math.PI / 2;
        if (id === 'simon' && work) {
          // Beside the net and clear of the teacher's knees on the thwart before him.
          actor.root.position.z = -0.05;
          actor.root.rotation.y = -Math.PI / 2;
        }
        // Standing, the partners keep to the floor between the thwarts, one a step behind the
        // other; and hauling, they turn to the gunwale the net lies under.
        if (boatIndex === 1 && !seated) {
          actor.root.position.x = front ? 0.14 : -0.06;
          actor.root.position.z = front ? 0.43 : -0.07;
          if (actor.playback.clip === 'Haul') actor.root.rotation.y = Math.PI / 2;
        }
        // Beckoned to, they look across to Simon; and to the teacher, amazed at the catch with him
        // (Luke 5:7, 9–10).
        if (boatIndex === 1 && ['abundance', 'astonishment', 'calling'].includes(this.checkpoint)) {
          const { x, z } = this.boats[1]!.root.position;
          const { x: overX, z: overZ } = this.boats[0]!.root.position;
          const seat = this.checkpoint === 'abundance' ? 0 : 1.05 * this.boats[0]!.root.scaling.z;
          // Measured in meters from his own place, whatever the hull's scale.
          const hull = this.boats[1]!.root.scaling;
          actor.face({
            x: actor.root.position.x + overX - x - actor.root.position.x * hull.x,
            z: actor.root.position.z + overZ + seat - z - actor.root.position.z * hull.z,
          });
        }
        // Answering, he stands a step to port and turned to the teacher, not squarely in
        // front of him from the shore's side.
        if (id === 'simon' && this.checkpoint === 'answer') {
          actor.root.position.x = -0.26;
          actor.face({ x: 0, z: 1.05 });
        }
        // Luke 5:8: he falls down at Jesus' knees, not a thwart short of them.
        if (id === 'simon' && this.current?.simon === 'Kneel') actor.root.position.z = 0.38;
        this.ease(
          id,
          actor.root,
          this.checkpoint + actor.playback.clip,
          this.boats[boatIndex]!.root,
        );
        continue;
      }
      this.turnAshore(id, actor, boatIndex, dt);
    }
    // While Simon kneels before the teacher, the folded net lies stowed behind him.
    const folded = this.nets.get('folded')!.root,
      knelt = this.current?.simon === 'Kneel';
    folded.position.z = knelt ? -0.2 : 0.25;
    this.ease('folded-net', folded, knelt ? 'behind' : 'before', this.boats[0]!.root);
    this.extras.forEach((actor, i) => {
      if (this.checkpoint === 'gathering') {
        // Gathered close about him on the land side, clear of the nets being washed.
        const [x, z] = SHORE_CROWD[i]!;
        actor.root.position.set(x, 0, z);
        actor.face({ x: SHORE_TEACHER[0], z: SHORE_TEACHER[2] });
        return;
      }
      // The crowd stays where it pressed about him, turned to the water he teaches from; at
      // the close it stands back up the shore, where the four leave it to follow him.
      const [x, z] = this.checkpoint === 'return' ? SHORE_CLOSE[i]! : SHORE_CROWD[i]!;
      actor.root.position.set(x, 0, z);
      // Luke 5:3: they listen to him teaching from the boat, and watch him to the end, rather
      // than standing with their backs to the water.
      const jesus = this.actors.get('jesus')!.root;
      (jesus.parent as TransformNode | null)?.computeWorldMatrix(true);
      jesus.computeWorldMatrix(true);
      const at = jesus.getAbsolutePosition();
      actor.face({ x: at.x, z: at.z });
    });
  }
  get atmosphere(): string {
    return this.stage.label;
  }
  setReadingBounds(rect?: ScreenRect): void {
    this.readingBounds = rect;
    this.dirty = true;
  }
  renderFrame(): void {
    if (this.disposed || document.hidden) return;
    const now = performance.now();
    if (this.paused && !this.dirty && !this.cadence.due(now)) return;
    const dt = this.last ? Math.min((now - this.last) / 1000, 0.1) : 0;
    this.last = now;
    this.cadence.rendered(now);
    if (!this.paused) {
      if (!this.reduced) this.time += dt;
      this.positionScene(dt);
      // Simon lets the cords out as the net spreads. Once it lies there his hands slow and hold.
      const casts =
        this.checkpoint === 'lowering' && this.actors.get('simon')!.playback.clip === 'Haul';
      if (casts && this.settled > 0.999) this.spread += dt;
      const pays = Math.max(1 - this.spread / EASES_OFF, 0);
      for (const [id, actor] of this.actors)
        actor.tick(id === 'simon' && casts ? dt * pays : dt, this.reduced);
      for (const actor of this.extras) actor.tick(dt, this.reduced);
    } else this.positionScene(0);
    // Haul advances after composition; ropes must meet the hands in the pose we draw.
    this.stageNetCords();
    this.stageOars();
    this.stage.setView(this.camera.target);
    this.stage.tick(dt, !this.paused);
    this.scene.render();
    this.dirty = false;
  }
  refreshFrame(resetClock = true): void {
    if (resetClock) this.last = 0;
    this.cadence.invalidate();
  }
  applySettings(settings: Settings): void {
    this.reduced = settings.reducedMotion;
    this.water.quality(settings.quality === 'low');
    this.stage.applySettings(settings);
    const quality = settings.quality === 'low' ? 'low' : 'high';
    if (this.cover && this.coverQuality !== quality) {
      this.coverQuality = quality;
      this.cover.build(quality);
    }
    this.extras.forEach((actor, i) =>
      actor.root.setEnabled(settings.quality === 'high' || i % 2 === 0),
    );
    if (this.reduced) {
      this.boardFrom = undefined;
      this.entrance = SETTLED;
      this.positionScene(0);
      for (const actor of this.actors.values()) actor.tick(0, true);
    }
  }
  setStill(still: boolean): void {
    this.still = still;
  }
  setPaused(paused: boolean): void {
    this.paused = paused;
    this.last = performance.now();
  }
  getPosition(): Point {
    return { ...this.shorePosition };
  }
  activate(): void {
    this.last = 0;
  }
  deactivate(): void {
    this.paused = true;
  }
  dispose(): void {
    this.disposed = true;
    this.deactivate();
    for (const actor of [...this.actors.values(), ...this.extras]) actor.dispose();
    this.water.dispose();
    this.cover?.dispose();
    this.library.dispose();
    this.stage.dispose();
    this.scene.dispose();
  }
}
