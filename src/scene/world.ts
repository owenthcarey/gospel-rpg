import { ActionFeedback } from './presentation/action';
import { InteractionFeedback, examinable } from './interaction';
import { clearSight } from './sight';
import { examineText } from '../content/examine';
import { installClassicCameraInput } from './classic-camera-input';
import { harborPlaces } from '../content/harbor/places';
import { WaterPresentation } from './presentation/water';
import { regionWays, villageWays } from '../content/ways';
import { shoreDetails } from '../content/shore-details';
import {
  CROSSING_LAND,
  ROAD_LAKE,
  LAKE_BEACH,
  SHORE_BLEND,
  SHORE_LAND,
  SHORE_WATER,
  CROSSING_BANKS,
  FAR_SHORES,
  FLOOR_REACH,
  bankReach,
  coastDistance,
} from '../content/lake/coast';
import {
  BOB,
  hullRide,
  mooredHeight,
  OPEN_WATER,
  ROLL,
  VILLAGE_WATER,
} from '../content/lake/hulls';
import {
  wornPaths,
  flagstoneFloor,
  shorelineBank,
  shoreGround,
  layBeach,
  paintGround,
  backdropTerrain,
  crossingBankHeight,
  roadLakeRise,
  wayHeight,
  type GroundStyle,
} from './presentation/ground';
import { ConversationPresentation, conversationAnchor } from './presentation/conversation';
import { applyCameraPose, cameraPose, liftClear, type CameraPose } from './presentation/framing';
import { angleDelta, turnToward, type ScreenRect } from '../game/presence';
import { ROWS, comeAbout, headway, offTheShore, onCourse, underWay } from '../game/lake/steering';
import { HarborPresentation, dressVillage } from './harbor';
import { storedJarObstacles } from '../game/harbor/arrangement';
import { CoveCompany } from './actors/cove';
import { EverydayActivity } from './actors/everyday';
import { WorkPresentation, type WorkRect } from './work';
import type { WorkTarget, ScreenPreview } from '../content/exploration/work';
import { ConnectionActivity } from './actors/connection';
import { passageObstacles } from '../content/connection/presentation';
import { isLakeRegion } from '../game/lake/types';
import { normalizeHeading } from '../game/lake/navigation';
import { localLakePlaces, boatkeeper } from '../content/lake/places';
import { TravelerBoat } from './actors/boat';
import { Engine } from '@babylonjs/core/Engines/engine';
import { Scene } from '@babylonjs/core/scene';
import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import { Vector3, Matrix } from '@babylonjs/core/Maths/math.vector';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { StageEnvironment } from './environment/stage';
import { regionHorizon, regionRim } from './environment/horizon';
import { FADING_FOLIAGE, stylePlugin, WIND_SHAPES, type StylePlugin } from './environment/matte';
import { ScenerySightline, SEEN_WHOLE } from './environment/occlusion';
import {
  GroundCover,
  coverPlacements,
  bankGrows,
  regionScatter,
  type CoverOptions,
} from './environment/cover';
import { Butterflies, butterflyHomes } from './environment/butterflies';
import { CropField, inField } from './environment/field';
import { ThreshingFloor } from './environment/floor';
import { onFloor } from '../content/floors';
import { Bees } from './environment/bees';
import { Fire, lampFire, ovenMouth } from './environment/fire';
import { environmentFor } from '../content/environment';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { cutaway, standCutaway, type Cutaway } from './presentation/cutaways';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { GroundMesh } from '@babylonjs/core/Meshes/groundMesh';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { AssetLibrary, OPEN_WORK } from './assets';
import { Actor } from './actors/actor';
import {
  benchMotion,
  benchRoutePose,
  benchSeatAmount,
  BENCH_FRONT_CLEARANCE,
  BENCH_TURN_TIME,
  BENCH_WALK_SPEED,
  SEATED,
  type BenchMotion,
} from './bench-motion';
import { NeighborhoodActivity } from './actors/neighborhood';
import { GalileeActivity } from './actors/galilee';
import { localGalileePlaces } from '../content/galilee/places';
import { RoadActivity } from './actors/road';
import { isRoadRegion } from '../game/road/types';
import { CHANNEL_IDS } from '../game/galilee/types';
import { channelPosition } from '../game/galilee/channel';
import { roadPlaces } from '../content/road/places';
import { regions } from '../content/regions';
import {
  campaignLayout,
  cameraFollow,
  groundHeight,
  layoutObstacles,
  type ExplorationLayout,
} from '../content/campaign/layouts';
import { footHeight } from '../content/decks';
import { MOORED_Z } from '../content/lake/layouts';
import { neighborhoodPlaces } from '../content/campaign/places';
import { explorationAssets } from '../content/inventories';
import { LifeActivity } from './actors/life';
import type { ExplorationRegion } from '../game/campaign/types';
import type { ActionMotion } from '../content/campaign/actions';
import type { ActorClip } from '../content/assets';
import { VillageActivity } from './actors/village';
import { isActorAsset, type AssetId } from '../content/assets';
import { bindExplorationInput, type ExplorationInputBinding, type ScreenClick } from './input';
import {
  approachPath,
  stepOut,
  stepPath,
  clearLine,
  type NavigationStep,
  clearancePosition,
  smoothPath,
  slideStep,
  walkEnd,
  metOnTheWay,
} from '../game/navigation';
import '@babylonjs/core/Culling/ray';
import {
  buildings,
  FISHING_SPOT,
  interactables,
  episodePlaces,
  activeInteractables,
  isLand,
  JETTY,
  obstacles,
  props,
  SAND_REACH,
  CAPERNAUM_SMOKE,
  shoreline,
  trees,
  hullRest,
  underHull,
  type Interactable,
  type Placement,
} from '../content/region';
import { distance, findPath, WalkGrid, type Obstacle } from '../game/pathfinding';
import { newGame, type GameState, type Point, type Settings } from '../game/types';
import { FollowCadence, PausedCadence } from './presentation/cadence';
import { VILLAGE_PATHS, pathDistance } from '../content/terrain';
import {
  FRESH_RUN,
  RUN_SPEED,
  WALK_ROUND,
  footfalls,
  runNotice,
  strideRate,
  tickRun,
  toggleRun,
  type RunHeld,
  type RunState,
} from '../game/run';
import { FishingSpot } from './environment/fishing-spot';
import { Wake } from './environment/wake';
import { WildlifeActivity } from './actors/wildlife';
import { CREATURE_TOUCH, standingJars, waters } from '../content/wildlife';
import { stackCalls } from '../game/wildlife';
import { commonGreetings, greets, ownGreeting } from '../content/chatter';
import {
  TRAVELER_EXAMINE,
  isTravelerPlacement,
  sceneryExaminations,
} from '../content/scenery-examine';

export type CompassPoint = 'north' | 'east' | 'south' | 'west';
/** Camera orbit angles that look toward each compass point (north is +z, east is +x). */
export const COMPASS_ALPHA: Readonly<Record<CompassPoint, number>> = {
  north: -Math.PI / 2,
  east: Math.PI,
  south: Math.PI / 2,
  west: 0,
};

export interface WorldCallbacks {
  requestNavigate?: (id: string) => void;
  manualMove?: () => void;
  walkCheckpoint: () => void;
  roadCheckpoint: (step: number) => void;
  interact: (id: string) => void;
  notice: (message: string) => void;
  /** What Examine reads about a person, place or piece of scenery. */
  examined?: (message: string) => void;
  /** A foot of the traveler's lands here, or afloat the oars take the water. */
  stepped?: (at: Point) => void;
  /** The traveler, having walked round to a bench, comes down on it. */
  seated?: () => void;
  /** Running or its energy changed by a whole point. */
  run?: (state: RunState) => void;
  /** The session's running state, carried into each newly loaded region. */
  runState?: () => RunState;
  frame: (
    point: Point,
    labels: ScreenLabel[],
    heading: number,
    nearest: string | null,
    destination?: string,
    walkTarget?: Point,
    /**
     * The traveler's head on screen, for overhead speech, and how far down the page the feet
     * stand, so names can keep clear of the traveler.
     */
    head?: { x: number; y: number; feet?: number },
  ) => void;
  /** Where the region's animals stand, for the minimap's yellow dots. */
  creatures?: (points: Point[]) => void;
  /** Where the people with no place of their own on the map stand, for yellow dots of theirs. */
  people?: (points: Point[]) => void;
  /** What nearby animals are saying and where on the canvas, for yellow overhead text. */
  calls?: (
    lines: { id: string; text: string; key: string; x: number; y: number; level: number }[],
  ) => void;
}
/** The shared lifecycle of optional exploration controllers. Ticks keep their own inputs. */
interface WorldActivity {
  settings?(settings: Settings): void;
  update?(state: GameState): void;
  dispose?(): void;
}
export interface ScreenLabel {
  id: string;
  x: number;
  y: number;
  visible: boolean;
  /** A standing person's feet on the page, below `y`, their head-high point. */
  feet?: number;
  /** The foot on the page of a small thing lying low, which a name can stand under as well. */
  foot?: number;
  /** Placed under the feet, its name below and its arrow pointing up at them. */
  below?: boolean;
  /** How far aside the name stands from its thing, which its arrow stays over. */
  lean?: number;
}

function groundStyle(region: string): GroundStyle {
  if (['galilean-road', 'roadside-farm', 'nain-gate'].includes(region)) return 'dry';
  if (['reed-landing', 'sheltered-cove'].includes(region)) return 'shore';
  return 'village';
}

/**
 * Whether a point lies in the spring's channels or its two basins (placed in
 * `actors/galilee.ts`), whose beds are dressed stone. The channels' cells are walkable, so the
 * traveler can cross them, but nothing grows there and no one stands in them to work.
 */
function inStonework(region: string, p: Point): boolean {
  if (region !== 'galilean-road') return false;
  return [
    ...CHANNEL_IDS.map((id) => ({ ...channelPosition(id), half: 1.1 })),
    { x: 8, z: -5, half: 0.95 },
    { x: 8, z: -9, half: 0.95 },
  ].some((s) => Math.abs(p.x - s.x) < s.half && Math.abs(p.z - s.z) < s.half);
}

/** How far from the spot a place is reached from its own thing can stand, in meters. */
const LABEL_REACH = 2.3;
/** The longest side, in meters, of a thing a name set under it leaves in plain sight. */
const SMALL_THING = 1;
/** The middle of a named thing and the height of its top. */
interface LabelSpot {
  x: number;
  z: number;
  top: number;
  /** The height of its foot, for a thing small enough to have its name under it. */
  foot?: number;
}
/** How near a greeting is given, in meters, and how long its answer stays overhead. */
const GREETING = { reach: 1.7, lasts: 4000 } as const;
/** The square each outdoor region keeps as its own ground; the backdrop's hills rise beyond it. */
const REGION_RESERVE = { minX: -24, maxX: 24, minZ: -24, maxZ: 24 };
/** The village's own ground; the backdrop's hills rise beyond it. */
const VILLAGE_RESERVE = { minX: -42, maxX: 12, minZ: -36, maxZ: 42 };
/** On a shore the backdrop rises inland only, the lake side staying low. */
const lakeRise = (p: Point) => Math.min(1, Math.max(0, (p.z - 14) / 10));

/** Along Capernaum's shore the land past the village stays as level as its beach. */
const villageRise = (p: Point) =>
  Math.min(1, Math.max(0, (shoreline(p.z) - SAND_REACH - p.x) / 20));

/** What is built onto a house, and is cleared from the view along with it. */
const ON_A_HOUSE = ['door_awning', 'doorway', 'exterior_steps'];
/** From the middle of the largest house to the stair at its side, with a little to spare. */
const HOUSE_REACH = 5.6;

export class World {
  grid: WalkGrid;
  private layout?: ExplorationLayout;
  private workView?: WorkPresentation;
  private actionFeedback?: ActionFeedback;
  private conversationView?: ConversationPresentation;
  /** The window of a close look at a place, how far the view has risen for it, and if it still is. */
  private closeLook?: { id?: string; rect: ScreenRect };
  private lookLift = 0;
  private lookMoving = false;
  private active = false;
  private travelerBoat?: TravelerBoat;
  /** Someone spoken to, going back to how they stood: where to, and where they were last left. */
  private leaving?: { actor: Actor; to: number; at: number };
  /** The heading a standing traveler is turning round to, until they face it. */
  private turning?: number;
  /** Where the traveler's bow is coming round to, until it lies there. */
  private bow?: number;
  private mooredBoat?: TransformNode;
  private coveCompany?: CoveCompany;
  private neighborhood?: NeighborhoodActivity;
  private road?: RoadActivity;
  private life!: LifeActivity;
  private connection!: ConnectionActivity;
  private seatedAction?: BenchMotion;
  private cutaways: Cutaway[] = [];
  /** A layout's own model for a place, which can stand off where it is reached from. */
  private landmarks = new Map<string, TransformNode>();
  /** Open-work scenery given a box that answers Examine across its frame. */
  private openWork: { asset: string; node: TransformNode; corners?: Vector3[] }[] = [];
  private dormant: AbstractMesh[] = [];
  private landmarkTops = new Map<string, LabelSpot>();
  readonly engine: Engine;
  readonly scene: Scene;
  readonly camera: ArcRotateCamera;
  private shadow: ShadowGenerator;
  private stage: StageEnvironment;
  private cover?: GroundCover;
  private butterflies?: Butterflies;
  private fires?: Fire[];
  private bees?: Bees[];
  private floor?: GroundMesh;
  private actorGround = (x: number, z: number): number => this.renderedActorHeight(x, z);
  private renderedActorHeight(x: number, z: number): number {
    return this.floor?.getHeightAtCoordinates(x, z) ?? 0;
  }
  private coverQuality?: 'high' | 'low';
  private arrival?: {
    t: number;
    from: { alpha: number; beta: number; radius: number };
    to: { alpha: number; beta: number; radius: number };
    limits: [number | null, number | null];
  };
  private library: AssetLibrary;
  private actorPlayer!: Actor;
  private galilee?: GalileeActivity;
  private guidance: 'full' | 'explore' = 'full';
  private scenerySightline = new ScenerySightline();
  private occluders: {
    node: TransformNode;
    asset: string;
    kind: 'foliage' | 'solid';
    /** Stands over people, and gives way in a conversation though it hides only their legs. */
    towers: boolean;
    meshes: AbstractMesh[];
    fade: StylePlugin[];
    amount: number;
  }[] = [];
  /** The meshes of whatever is drawn thin just now, which a look or a greeting passes through. */
  private fadedMeshes = new Set<AbstractMesh>();
  private actors = new Map<string, Actor>();
  private activity!: VillageActivity;
  private harbor?: HarborPresentation;
  private everyday?: EverydayActivity;
  private state: GameState = newGame();
  private destinations: Interactable[] = activeInteractables(this.state);
  private player!: TransformNode;
  private playerModel!: TransformNode;
  private playerRing?: Mesh;
  private marker: Mesh;
  private interactionFeedback?: InteractionFeedback;
  private explorationInput?: ExplorationInputBinding;
  private routeDots: Mesh[] = [];
  private strideTime = 0;
  private walkRamp = 0;
  private run: RunState = FRESH_RUN;
  private fishingSpot?: FishingSpot;
  /** What the traveler's boat leaves on the water behind it. */
  private trail?: Wake;
  private fields: CropField[] = [];
  private floors: ThreshingFloor[] = [];
  private wildlife?: WildlifeActivity;
  /** What closes the ground here, as it stands now; the walk grid is made from it. */
  private solids: readonly Obstacle[] = [];
  /** Whether each calling animal was last found in view, and when that was looked at. */
  private callSight = new Map<string, { at: number; clear: boolean }>();
  /** The animal the traveler is walking over to pet. */
  private petting?: string;
  /** The unnamed neighbor the traveler is walking over to greet. */
  private greeting?: AbstractMesh;
  /** What one of them is saying back over their head, and until when. */
  private reply?: { mesh: AbstractMesh; text: string; key: string; until: number };
  private greetings = 0;
  /** Whoever has said their own word already this visit. */
  private greeted = new Set<string>();
  /** One mesh for each person in the scene other than the traveler, found once per scene. */
  private figures: AbstractMesh[] = [];
  private figureCount = -1;
  private pendingRotation = 0;
  /** What a zoom or reset button has still to give the camera, beside any turn. */
  private pendingTilt = 0;
  private pendingZoom = 0;
  /** The turn still to come belongs to a reset, which is always seen through. */
  private resetting = false;
  private dataCache = new Map<string, string>();
  /**
   * `limits` are the ordinary view's, held off while it comes back from nearer than they let it.
   * `at` is where the glide last put it: anything since is the player's own hand on the camera.
   */
  private cameraReturn?: {
    from: CameraPose;
    to: CameraPose;
    t: number;
    at?: { alpha: number; beta: number; radius: number };
    limits?: {
      min: number | null;
      max: number | null;
      betaMin: number | null;
      betaMax: number | null;
    };
  };
  private lastPace = 1;
  private path: Point[] = [];
  private destination?: string;
  /** Where the destination stood when the walk to it was planned. */
  private destinationAt?: Point;
  private keys = new Set<string>();
  private paused = true;
  private reducedMotion = false;
  private water?: WaterPresentation;
  private boats: TransformNode[] = [];
  private people = new Map<string, TransformNode>();
  private time = 0;
  private lastRender = 0;
  private cadence = new PausedCadence();
  private following = new FollowCadence();
  private cameraAspectScale = 1;
  /** A short, wide phone keeps its prompts and chat in the lower part of the screen. */
  private shortLandscape?: MediaQueryList;
  private position: Point = { x: -1, z: -3 };
  private cleanup: (() => void)[] = [];

  constructor(
    private canvas: HTMLCanvasElement,
    private callbacks: WorldCallbacks,
    engine: Engine,
    initial: GameState = newGame(),
    quality: Settings['quality'] = 'high',
  ) {
    this.run = callbacks.runState?.() ?? FRESH_RUN;
    this.state = structuredClone(initial);
    this.layout = campaignLayout(initial.region);
    this.solids = this.layout
      ? layoutObstacles(initial)
      : [...obstacles, ...storedJarObstacles(initial)];
    this.grid = this.layout
      ? new WalkGrid(
          this.solids,
          this.layout.terrain,
          this.layout.bounds.min,
          this.layout.bounds.max,
        )
      : new WalkGrid(this.solids, isLand);
    this.engine = engine;
    this.scene = new Scene(this.engine);
    // Pointerdown still focuses the world; releasing into Choose Option keeps its menu focus.
    this.scene.preventDefaultOnPointerUp = false;
    this.scene.collisionsEnabled = false;
    this.scene.skipPointerMovePicking = true;
    this.camera = new ArcRotateCamera(
      'journey-camera',
      -Math.PI / 2 - 0.45,
      0.78,
      33,
      new Vector3(0, 0, 2),
      this.scene,
    );
    this.camera.lowerRadiusLimit = 16;
    this.camera.upperRadiusLimit = 46;
    this.camera.lowerBetaLimit = 0.42;
    this.camera.upperBetaLimit = 1.32;
    this.camera.panningSensibility = 0;
    this.camera.wheelDeltaPercentage = 0.015;
    this.camera.minZ = 0.2;
    // The boat's view draws back further than a walker's, and still ends in hills.
    this.camera.maxZ = initial.region === 'galilee-water' ? 270 : 220;
    this.camera.fov = 0.7;
    this.camera.inertia = 0.72;

    this.camera.inputs.removeByType('ArcRotateCameraKeyboardMoveInput');
    installClassicCameraInput(this.camera, {
      enabled: () => this.active && !this.paused,
      manual: () => {
        this.yieldCamera();
        // The hand has the camera now, wherever a button's glide had brought it.
        this.pendingRotation = this.pendingTilt = this.pendingZoom = 0;
        this.resetting = false;
      },
    });
    const region = initial.region;
    this.stage = new StageEnvironment(this.scene, this.camera, environmentFor(region), {
      quality,
      sky: 200,
      horizon: regionHorizon(region, this.layout?.inside),
      ground: (x, z) => (region === 'galilee-water' ? -0.05 : groundHeight(region, { x, z })),
    });
    this.shadow = this.stage.shadow;
    this.library = new AssetLibrary(
      this.scene,
      this.shadow,
      region === 'galilee-water' ? undefined : this.stage.contact,
    );
    if (this.layout) {
      const inside = this.layout.inside;
      const shore = isLakeRegion(initial.region) && initial.region !== 'galilee-water';
      const rise = shore ? lakeRise : initial.region === 'galilean-road' ? roadLakeRise : undefined;
      const floor = CreateGround(
        'walkable-terrain',
        {
          width: inside ? 12.6 : 2 * FLOOR_REACH,
          height: inside ? 12.6 : 2 * FLOOR_REACH,
          subdivisions: inside ? 1 : 2 * FLOOR_REACH,
        },
        this.scene,
      );
      floor.material = this.material('neighborhood-ground', '#ffffff');
      floor.receiveShadows = true;
      floor.metadata = { ground: true };
      this.floor = floor;
      if (this.layout.height) this.conformToGround(floor);
      if (inside) {
        // Use the same lighting path as the worn surfaces; a diffuse color is
        // clamped before vertex color in StandardMaterial and would make the base brighter.
        const earth = Color3.FromHexString('#b4a283');
        floor.setVerticesData(
          VertexBuffer.ColorKind,
          Array.from({ length: floor.getTotalVertices() }, () => [
            earth.r,
            earth.g,
            earth.b,
            1,
          ]).flat(),
        );
      } else paintGround(floor, groundStyle(initial.region), { reserve: REGION_RESERVE });
      const lakeside = shore || region === 'galilean-road';
      const beach = (mesh: Mesh) =>
        layBeach(mesh, (p) => coastDistance(region, p)!, LAKE_BEACH, REGION_RESERVE);
      if (lakeside) beach(floor);
      for (const { x, z, width, depth } of FAR_SHORES[region] ?? []) {
        const strip = CreateGround(
          'far-shore',
          { width, height: depth, subdivisionsX: width, subdivisionsY: depth },
          this.scene,
        );
        strip.position.set(x, 0, z);
        this.conformToGround(strip);
        paintGround(strip, groundStyle(region), { reserve: REGION_RESERVE });
        beach(strip);
        strip.material = floor.material;
        strip.isPickable = false;
      }
      if (this.layout.paths.length)
        wornPaths(this.scene, 'worn-regional-paths', regionWays(initial.region), (p) =>
          inside
            ? groundHeight(initial.region, p)
            : // Past the reserve a way leaving the region climbs the backdrop's hills with the land.
              wayHeight(p, {
                reserve: REGION_RESERVE,
                rim: regionRim(initial.region),
                base: (q) => groundHeight(initial.region, q),
                rise,
              }),
        );
      if (inside) {
        // A darker cutaway surround gives the room an edge; the pale doorstep keeps
        // the doorway connected to the village without an empty field of room color.
        const lane = CreateGround(
          'surrounding-lane',
          { width: 60, height: 60, subdivisions: 40 },
          this.scene,
        );
        lane.position.y = -0.03;
        // One flat dark with what lies past its edge, whatever the light: a shade apart, the
        // ground ended in a hard line across the view.
        const dark = this.material('surrounding-lane-stone', '#000000');
        dark.disableLighting = true;
        dark.emissiveColor = Color3.FromHexString(environmentFor(region).fog.color);
        lane.material = dark;
        lane.isPickable = false;
        // The doorstep is a short worn way out of the door, its far end rounded off as every
        // way outside is, and not a slab cut square into the dark.
        const doorstep = wornPaths(
          this.scene,
          'exterior-doorstep',
          [[{ x: 0, z: -7.4 }, { x: 0, z: -9.8 }, 2.2]],
          () => -0.035,
          ['#a8946b', '#a18f68', '#8f7e5a'],
        );
        doorstep.isPickable = false;
      }
      if (inside)
        flagstoneFloor(
          this.scene,
          'regional-earth',
          { min: -5.8, max: 5.8 },
          this.layout.terrain,
          (p) => groundHeight(initial.region, p),
        );
      if (initial.region === 'galilee-water') floor.setEnabled(false);
      else if (!inside)
        backdropTerrain(this.scene, {
          reserve: REGION_RESERVE,
          rim: regionRim(initial.region),
          size: 260,
          style: groundStyle(initial.region),
          base: (p) => groundHeight(initial.region, p),
          // The region's own floor, a metre to the cell, carries each beach out past the reserve.
          water: shore
            ? (p) => p.z < 13 && !(Math.abs(p.x) < 14 && p.z > -8)
            : lakeside
              ? (p) => coastDistance(region, p)! > -LAKE_BEACH
              : undefined,
          rise,
        });
      if (isLakeRegion(initial.region)) this.makeCrossingTerrain();
      if (initial.region === 'galilean-road') {
        // The lake below the road to the east, in the same painted water as on its shores.
        this.water = new WaterPresentation(this.scene, {
          name: 'distant-galilee',
          width: 84,
          // East and south as far as the far hills, and under them.
          depth: 104,
          x: 55,
          z: -44,
          y: ROAD_LAKE.level,
          land: ROAD_LAKE.land,
          coast: 1,
          blend: ROAD_LAKE.blend,
          bank: true,
        });
        this.stage.attachWater(this.water);
      }
      this.camera.lowerRadiusLimit = this.layout.camera.min;
      this.camera.upperRadiusLimit = this.layout.camera.max;
      this.resetCamera();
    } else {
      this.makeTerrain();
      backdropTerrain(this.scene, {
        reserve: VILLAGE_RESERVE,
        rim: regionRim(initial.region),
        size: 280,
        style: 'village',
        // The beach runs on past the village to the north and south.
        shore: { edge: shoreline, beach: SAND_REACH },
        rise: villageRise,
      });
      this.makeWater();
      this.makePaths();
      this.makeDocks();
    }
    this.marker = CreateTorus(
      'walk-destination',
      { diameter: 0.7, thickness: 0.035, tessellation: 32 },
      this.scene,
    );
    this.marker.material = this.material('destination-gold', '#efd38f', 0.8);
    this.marker.position.y = 0.045;
    this.marker.isPickable = false;
    this.marker.setEnabled(false);
    const routeMaterial = this.material('route-gold', '#e8d19a', 0.65);
    routeMaterial.emissiveColor = Color3.FromHexString('#8d7950');
    for (let i = 0; i < 32; i++) {
      const dot = CreateGround(`route-step-${i}`, { width: 0.11, height: 0.11 }, this.scene);
      dot.material = routeMaterial;
      dot.isPickable = false;
      dot.rotation.y = Math.PI / 4;
      dot.setEnabled(false);
      this.routeDots.push(dot);
    }
    this.bindInput();
  }

  async load(onProgress: (message: string) => void): Promise<void> {
    await this.library.load(
      explorationAssets(this.state.region as ExplorationRegion),
      (loaded, total) => {
        onProgress(
          'Preparing ' + regions[this.state.region].title + ' · ' + loaded + ' of ' + total,
        );
      },
    );
    if (this.layout) {
      for (const p of this.layout.decor) {
        const node = this.place(p, p.interactionId);
        node.position.y = groundHeight(this.state.region, p) + (p.y ?? 0);
        node.scaling.x *= p.scaleX ?? 1;
        if (p.examine)
          for (const mesh of node.getChildMeshes())
            if (mesh.metadata) mesh.metadata.examine = p.examine;
        if (!p.interactionId && OPEN_WORK.has(p.asset)) {
          this.library.sceneryShell(node, p.examine ?? p.asset);
          this.openWork.push({ asset: p.asset, node });
        }
        if (p.cutaway) this.cutaways.push(cutaway(node, p.cutaway));
        if (p.interactionId && !this.landmarks.has(p.interactionId))
          this.landmarks.set(p.interactionId, node);
        if (p.asset === 'oven') {
          this.stage.atmosphere.addSmoke(new Vector3(p.x, node.position.y + 1.25, p.z), 0.7);
          (this.fires ??= []).push(
            new Fire(this.scene, ovenMouth(p), node.position.y + 0.3, {
              size: 0.55,
              reach: 1,
              floor: node.position.y + 0.14,
              facing: p.rotation ?? 0,
              thrown: 0.45,
              flat: true,
            }),
          );
        }
        if (p.asset === 'lampstand')
          (this.fires ??= []).push(lampFire(this.scene, p, node.position.y));
        if (p.asset === 'beehive')
          (this.bees ??= []).push(new Bees(this.scene, p, node.position.y));
        if (p.asset === 'campfire') {
          (this.fires ??= []).push(new Fire(this.scene, p, node.position.y));
          this.stage.atmosphere.addSmoke(new Vector3(p.x, node.position.y + 0.75, p.z), 0.6);
        }
      }
      for (const smoke of this.layout.smoke ?? [])
        this.stage.atmosphere.addSmoke(
          new Vector3(smoke.x, groundHeight(this.state.region, smoke) + smoke.y, smoke.z),
          smoke.scale,
        );
      for (const field of this.layout.fields ?? []) {
        const sown = new CropField(this.library, field, (p) => groundHeight(this.state.region, p));
        this.fields.push(sown);
        this.cleanup.push(() => sown.dispose());
      }
      for (const floor of this.layout.floors ?? []) {
        const laid = new ThreshingFloor(this.library, floor, (p) =>
          groundHeight(this.state.region, p),
        );
        this.floors.push(laid);
        this.cleanup.push(() => laid.dispose());
      }
    } else {
      for (const p of [...buildings, ...trees, ...props]) this.place(p);
      for (const { x, z, y, scale } of CAPERNAUM_SMOKE)
        this.stage.atmosphere.addSmoke(new Vector3(x, y, z), scale);
    }
    for (const person of this.layout
      ? isLakeRegion(this.state.region)
        ? localLakePlaces(this.state)
        : isRoadRegion(this.state.region)
          ? [
              ...roadPlaces[this.state.region].filter((p) => p.id !== 'neri'),
              ...localGalileePlaces(this.state),
            ]
          : (neighborhoodPlaces[this.state.region as keyof typeof neighborhoodPlaces] ?? [])
      : [...interactables, ...episodePlaces, ...harborPlaces, boatkeeper].filter(
          (p) => !['james', 'john'].includes(p.id),
        )) {
      if (!person.asset) continue;
      const node = this.place({ ...person, asset: person.asset }, person.id);
      if (person.kind === 'person') {
        node.rotation.y = person.id === 'miriam' ? 2.8 : -0.8;
        this.people.set(person.id, node);
      }
    }
    // Hulls drawn up on the shore keep their outline: no reeds or rocks through a boat.
    const hulls = props.filter((p) => p.asset === 'boat');
    // Nor on the jetty's planks.
    const clear = (at: Point) =>
      !hulls.some((hull) => underHull(hull, at, 0.45)) &&
      !(
        at.x > JETTY.minX - 0.3 &&
        at.x < JETTY.maxX + 0.3 &&
        Math.abs(at.z - JETTY.z) < JETTY.depth / 2 + 0.3
      );
    const details = this.layout ? [] : shoreDetails().filter(clear);
    for (const asset of ['rock', 'reeds'] as const)
      this.library.batch(
        asset,
        details
          .filter((detail) => detail.asset === asset)
          .map(({ x, y, z, scale }, i) => {
            const model = this.library.instantiate(asset, `shore-${asset}-${i}`);
            model.root.position.set(x, y, z);
            model.root.scaling.setAll(scale);
            return model;
          }),
      );
    for (const awning of dressVillage(this.scene, this.library, this.state.region))
      this.registerOccluder('door_awning', awning);
    if (this.state.region === 'capernaum')
      this.harbor = new HarborPresentation(this.scene, this.library);
    this.everyday = new EverydayActivity(this.library, this.actors, this.state, this.actorGround);
    const jars = standingJars(this.layout?.decor ?? props);
    this.wildlife = new WildlifeActivity(
      this.library,
      this.state.region as ExplorationRegion,
      (p) => this.grid.walkable(p),
      this.actorGround,
      (root, radius, length) => this.stage.contact.add(root, radius, length),
      waters[this.state.region as ExplorationRegion],
      (from, to) => smoothPath(this.grid, from, findPath(this.grid, from, to)),
      () => [...this.solids, ...jars],
      () => this.figures.filter((mesh) => mesh.isEnabled()).map((mesh) => this.standing(mesh)),
    );
    this.workView = new WorkPresentation(this.scene, this.camera, this.canvas);
    this.player = new TransformNode('player', this.scene);
    const playerModel = this.library.instantiate('traveler', 'traveler');
    this.actorPlayer = new Actor(playerModel, true, { stationaryFeet: true });
    this.playerModel = playerModel.root;
    this.playerModel.parent = this.player;
    this.conversationView = new ConversationPresentation(this.camera, this.canvas);
    this.actionFeedback = new ActionFeedback(this.scene);
    const ring = CreateTorus(
      'player-ring',
      { diameter: 0.92, thickness: 0.025, tessellation: 40 },
      this.scene,
    );
    this.playerRing = ring;
    ring.material = this.material('player-ring-material', '#fff1c6', 0.65);
    ring.parent = this.player;
    ring.position.y = 0.045;
    ring.isPickable = false;
    if (isRoadRegion(this.state.region))
      this.road = new RoadActivity(
        this.library,
        this.state.region,
        () => this.grid,
        this.callbacks.roadCheckpoint,
        this.actorGround,
      );
    else if (this.layout && !isLakeRegion(this.state.region))
      this.neighborhood = new NeighborhoodActivity(
        this.library,
        this.actors,
        () => this.grid,
        this.callbacks.walkCheckpoint,
        this.state.region,
        this.actorGround,
      );
    else if (!this.layout)
      this.activity = new VillageActivity(
        this.library,
        this.scene,
        this.actorPlayer,
        this.people,
        this.boats,
      );
    this.connection = new ConnectionActivity(this.library, this.state);
    this.life = new LifeActivity(
      this.library,
      this.actorPlayer,
      this.state.region as ExplorationRegion,
    );
    this.galilee = new GalileeActivity(
      this.library,
      this.scene,
      this.state.region as ExplorationRegion,
    );
    if (this.state.region === 'galilee-water') {
      this.travelerBoat = new TravelerBoat(this.library, this.player, this.actorPlayer, ring);
      const trail = (this.trail = new Wake(this.scene, OPEN_WATER + 0.03));
      this.cleanup.push(() => trail.dispose());
      this.player.rotation.y = this.state.lake.boat.heading;
    } else if (isLakeRegion(this.state.region) || this.state.region === 'capernaum') {
      this.mooredBoat = this.library.instantiate(
        'boat',
        'ordinary-moored-boat',
        'board-' + this.state.region,
      ).root;
      this.mooredBoat.position.set(
        this.state.region === 'capernaum' ? 10 : 0,
        mooredHeight(this.state.region),
        this.state.region === 'capernaum' ? -4 : MOORED_Z,
      );
      if (this.state.region === 'sheltered-cove') {
        this.coveCompany = new CoveCompany(this.library);
      }
    }
    this.update(this.state);
    this.setPosition(this.position, true);
    const cover = this.coverOptions();
    if (cover) {
      this.cover = new GroundCover(this.library, cover);
      // Butterflies keep to the same flowers at either quality, so they are chosen from the
      // full scatter and only inside the ground the traveler can reach.
      const flowers = coverPlacements(cover, 'high').flowers.map((m) => {
        const at = m.getTranslation();
        return { x: at.x, z: at.z };
      });
      this.butterflies = new Butterflies(
        this.scene,
        butterflyHomes(flowers, (p) => this.grid.walkable(p)),
        (p) => groundHeight(this.state.region, p),
      );
    }
    await this.scene.whenReadyAsync();
  }
  /** Ground cover grows on open land only: never on paths, water, sand or blocked cells. */
  private coverOptions(): CoverOptions | undefined {
    const region = this.state.region;
    if (this.layout?.inside) return undefined;
    // The banks the boat passes are the land the traveler steps out on.
    if (region === 'galilee-water')
      return {
        radius: 44,
        ...regionScatter(region),
        height: crossingBankHeight,
        allowed: (p) => bankGrows(p, this.layout!.decor),
      };
    const height = (p: Point) => groundHeight(region, p);
    if (!this.layout)
      return {
        center: { x: -14, z: 3 },
        radius: 30,
        seed: 3,
        height,
        pathDistance: (p) => pathDistance(p, VILLAGE_PATHS),
        allowed: (p) =>
          p.x < shoreline(p.z) - SAND_REACH &&
          p.x > -44 &&
          p.z > -36 &&
          p.z < 42 &&
          (!isLand(p) || this.grid.walkable(p)),
      };
    const layout = this.layout;
    const bound = layout.bounds.max;
    const shore = isLakeRegion(region);
    const paths = regionWays(region);
    const hearths = layout.decor.filter((d) => d.asset === 'campfire');
    return {
      radius: 26,
      ...regionScatter(region),
      height,
      pathDistance: (p) => pathDistance(p, paths),
      allowed: (p) => {
        if ((coastDistance(region, p) ?? -Infinity) > -LAKE_BEACH) return false;
        if (shore && layout.terrain(p) && Math.abs(p.x) < 14 && p.z < -5) return false;
        // Nothing grows on the trodden, scorched ground round a fire.
        if (hearths.some((fire) => Math.hypot(p.x - fire.x, p.z - fire.z) < 1.8)) return false;
        // Nor in a sown field, where the weeds are pulled, nor on its ploughed edge.
        if (layout.fields?.some((field) => inField(field, p, 0.5))) return false;
        // Nor on a threshing floor, which is swept, nor against its kerb.
        if (layout.floors?.some((floor) => onFloor(floor, p, 0.45))) return false;
        // Nor in the spring's channels and basins.
        if (inStonework(region, p)) return false;
        return Math.abs(p.x) <= bound && Math.abs(p.z) <= bound ? this.grid.walkable(p) : true;
      },
    };
  }

  private makeCrossingTerrain(): void {
    const afloat = this.state.region === 'galilee-water';
    this.water = new WaterPresentation(this.scene, {
      name: 'crossing-water',
      width: 160,
      depth: 160,
      z: afloat ? 0 : -60,
      y: afloat ? OPEN_WATER : SHORE_WATER,
      interactive: afloat,
      bank: !afloat,
      land: afloat ? CROSSING_LAND : SHORE_LAND,
      coast: 1,
      // The landing's land meets the far shore's in a bay; round it as the floor below is rounded.
      blend: afloat ? 0 : SHORE_BLEND,
    });
    this.stage.attachWater(this.water);
    if (afloat) {
      // The banks, the islet and the headland's strand share the water shader's irregular
      // coast, so foam meets real land.
      const coast = (p: Point) => coastDistance('galilee-water', p)!;
      for (const { x, z, width, depth, cells } of CROSSING_BANKS) {
        const bank = CreateGround(
          'crossing-bank',
          { width, height: depth, subdivisions: cells },
          this.scene,
        );
        bank.position.set(x, 0, z);
        const positions = bank.getVerticesData(VertexBuffer.PositionKind)!;
        for (let i = 0; i < positions.length; i += 3) {
          const p = { x: positions[i]! + x, z: positions[i + 2]! + z };
          positions[i + 1] = crossingBankHeight(p);
        }
        const normals: number[] = [];
        VertexData.ComputeNormals(positions, bank.getIndices()!, normals);
        bank.setVerticesData(VertexBuffer.PositionKind, positions);
        bank.setVerticesData(VertexBuffer.NormalKind, normals);
        bank.material = this.material('crossing-bank-earth', '#ffffff');
        paintGround(bank, 'shore');
        layBeach(bank, coast, LAKE_BEACH);
        bank.receiveShadows = true;
        bank.isPickable = false;
      }
    }
  }
  /** Cosmetic rings around floating hulls. A boat under way outruns its own and leaves a wake. */
  private hullRipples() {
    const hulls = [
      ...this.boats.map((node) => ({ node, strength: 0.35 })),
      ...(this.mooredBoat?.isEnabled() ? [{ node: this.mooredBoat, strength: 0.3 }] : []),
      ...(this.travelerBoat
        ? [{ node: this.player, strength: 0.4 * (1 - (this.trail?.going ?? 0)) }]
        : []),
    ];
    return hulls.map(({ node, strength }) => {
      const at = node.getAbsolutePosition();
      return { x: at.x, z: at.z, radius: 1.5, strength };
    });
  }
  /**
   * An establishing move for a first journey: from a wide view over the shore down to the
   * traveler. Cosmetic; any camera input or reduced motion ends it at the gameplay view.
   */
  playArrival(): void {
    if (this.reducedMotion) return;
    const to = { alpha: this.camera.alpha, beta: this.camera.beta, radius: this.camera.radius };
    this.arrival = {
      t: 0,
      from: {
        alpha: to.alpha - 0.85,
        beta: Math.min(1.34, to.beta + 0.5),
        radius: to.radius * 1.9,
      },
      to,
      limits: [this.camera.upperRadiusLimit, this.camera.upperBetaLimit],
    };
    this.camera.upperRadiusLimit = this.arrival.from.radius;
    this.camera.upperBetaLimit = 1.4;
    Object.assign(this.camera, this.arrival.from);
  }
  private tickArrival(dt: number): void {
    const a = this.arrival;
    if (!a) return;
    a.t += dt;
    const k = Math.min(1, a.t / 4.2);
    const e = k * k * (3 - 2 * k);
    const interrupted = this.keys.size > 0 || this.path.length > 0;
    this.camera.alpha = a.from.alpha + (a.to.alpha - a.from.alpha) * e;
    this.camera.beta = a.from.beta + (a.to.beta - a.from.beta) * e;
    this.camera.radius = a.from.radius + (a.to.radius - a.from.radius) * e;
    // Off already, before it was down: the view hurries home rather than being there at once.
    if (k < 1 && interrupted && !this.reducedMotion) this.leaveArrival();
    else if (k >= 1 || this.reducedMotion) {
      Object.assign(this.camera, a.to);
      [this.camera.upperRadiusLimit, this.camera.upperBetaLimit] = a.limits;
      this.arrival = undefined;
    }
  }
  /** Test-facing canvas attributes, written only when their value changes. */
  private setData(key: string, value: string): void {
    if (this.dataCache.get(key) === value) return;
    this.dataCache.set(key, value);
    this.canvas.dataset[key] = value;
  }
  /** Every optional scene controller, registered once for settings, state and disposal. */
  private activities(): WorldActivity[] {
    const harbor = this.harbor;
    const all: (WorldActivity | undefined)[] = [
      this.activity,
      this.neighborhood,
      this.road,
      this.life,
      this.connection,
      this.galilee,
      this.everyday,
      this.coveCompany,
      this.wildlife,
      harbor && { update: (state: GameState) => harbor.update(state.harbor) },
    ];
    return all.filter((a): a is WorldActivity => Boolean(a));
  }
  get atmosphere(): string {
    return this.stage.label;
  }
  getBoatHeading(): number | undefined {
    return this.travelerBoat ? normalizeHeading(this.player.rotation.y) : undefined;
  }

  private material(name: string, hex: string, alpha = 1): StandardMaterial {
    return this.stage.material(name, hex, alpha);
  }
  private place(p: Placement, interactionId?: string): TransformNode {
    const model = this.library.instantiate(
      p.asset as AssetId,
      interactionId ?? p.asset,
      interactionId,
    );
    const anchor = model.root;
    if (isActorAsset(p.asset)) {
      const laneAmos =
        this.state.region === 'capernaum-lanes' &&
        p.asset === 'amos' &&
        (interactionId ?? p.asset) === 'amos';
      this.actors.set(
        interactionId ?? p.asset,
        new Actor(
          model,
          true,
          laneAmos ? { locomotionClearance: { ground: this.actorGround } } : {},
        ),
      );
    }
    const ground = groundHeight(this.state.region, p),
      hull = p.asset === 'boat' ? hullRest(p, ground) : undefined;
    anchor.position.set(p.x, hull?.y ?? ground, p.z);
    anchor.rotation.z = hull?.heel ?? 0;
    anchor.rotation.y =
      (p.rotation ?? 0) + (!this.layout && p.asset.startsWith('house') ? Math.PI : 0);
    anchor.scaling.setAll(p.scale ?? 1);
    if (hull?.afloat) {
      this.boats.push(anchor);
      // One riding off the shore is not drawn up on the stones as its model's line says.
      for (const mesh of anchor.getChildMeshes())
        if (mesh.metadata) mesh.metadata.examine = 'boat-afloat';
    }
    this.registerOccluder(p.asset, anchor);
    return anchor;
  }
  private registerOccluder(asset: string, anchor: TransformNode): void {
    const foliage = (FADING_FOLIAGE as readonly string[]).includes(asset);
    if (
      foliage ||
      // Nain's gate towers stand as tall as a house, and the courtyard and well lie just
      // behind them from the usual view.
      ['house', 'house_large', 'market', 'farm_shelter', 'town_gate'].includes(asset) ||
      // A room's own doorway is part of its cutaway walls instead.
      (ON_A_HOUSE.includes(asset) && !this.layout?.inside)
    ) {
      // Each view-blocking placement owns a material so other scenery remains opaque.
      const meshes = anchor.getChildMeshes();
      const fade = meshes.flatMap((mesh) => {
        const source = mesh.material as StandardMaterial | null;
        if (!source) return [];
        const material = new StandardMaterial(
          source.name + ':fade:' + this.occluders.length,
          this.scene,
        );
        material.diffuseColor = source.diffuseColor.clone();
        material.specularColor = Color3.Black();
        material.backFaceCulling = source.backFaceCulling;
        const plugin = stylePlugin(material);
        plugin.configure(WIND_SHAPES[asset], true);
        mesh.material = material;
        return [plugin];
      });
      this.occluders.push({
        asset,
        kind: foliage ? 'foliage' : 'solid',
        // A neighbor stands at a stall or under a shelter, which stays though its counter
        // covers a shin.
        towers: foliage || !['market', 'farm_shelter', ...ON_A_HOUSE].includes(asset),
        node: anchor,
        meshes,
        fade,
        amount: 1,
      });
    }
  }

  /** Slope unwalkable floor down under the lake so the water meets a real bank. */
  private conformToGround(mesh: Mesh, offset = 0): void {
    const positions = mesh.getVerticesData(VertexBuffer.PositionKind)!;
    const world = mesh.computeWorldMatrix(true);
    for (let i = 0; i < positions.length; i += 3) {
      const p = Vector3.TransformCoordinates(
        new Vector3(positions[i]!, 0, positions[i + 2]!),
        world,
      );
      positions[i + 1] = groundHeight(this.state.region, p) + offset - mesh.position.y;
    }
    const normals: number[] = [];
    VertexData.ComputeNormals(positions, mesh.getIndices()!, normals);
    mesh.setVerticesData(VertexBuffer.PositionKind, positions);
    mesh.setVerticesData(VertexBuffer.NormalKind, normals);
    mesh.refreshBoundingInfo();
  }
  private makeTerrain(): void {
    const mesh = shoreGround(this.scene, 'walkable-terrain', {
      reserve: VILLAGE_RESERVE,
      style: 'village',
      shoreline,
      beach: SAND_REACH,
    });
    mesh.material = this.material('terrain', '#ffffff');
    mesh.metadata = { ground: true };
  }
  private random(seed: number): number {
    const n = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
    return n - Math.floor(n);
  }

  private makeWater(): void {
    // The bank runs on along the shore past the village, as far as its water does.
    shorelineBank(this.scene, 'capernaum-shore-bank', shoreline, -84, 90);
    // The lake starts just inside the shore rather than far under the village, where land
    // hides it but software renderers still shade it. Its grid keeps the same 180/64 m cells.
    const cell = 180 / 64,
      cells = 47,
      east = 135;
    this.water = new WaterPresentation(this.scene, {
      name: 'galilee',
      y: VILLAGE_WATER,
      width: cell * cells,
      depth: 180,
      x: east - (cell * cells) / 2,
      z: 5,
      cellsX: cells,
      // Its edge is where the bank goes under, a little way out from the shore.
      land: [{ x: 9.3 + bankReach(VILLAGE_WATER) - 500, z: 0, halfX: 500, halfZ: 1000 }],
      wobble: { amplitude: 1.5, frequency: 0.16 },
      bank: true,
    });
    this.stage.attachWater(this.water);
    // Offshore of the landing, clear of the moored boats.
    this.fishingSpot = new FishingSpot(this.scene, FISHING_SPOT, VILLAGE_WATER);
    this.cleanup.push(() => this.fishingSpot?.dispose());
  }

  private makePaths(): void {
    // The shore road leads out at both ends, north past the way up to the lanes and south; it
    // runs on over the land and up the backdrop's hills rather than stopping in the grass.
    wornPaths(this.scene, 'village-footpaths', villageWays(), (p) =>
      wayHeight(p, {
        reserve: VILLAGE_RESERVE,
        rim: regionRim('capernaum'),
        rise: villageRise,
      }),
    );
    // Pebbles worked up through the beaten earth: low faceted stones, partly sunk, in a few shades.
    const tones = ['#a39878', '#8f8a7a', '#b9ab83', '#9a9384'].map((hex) =>
      Color3.FromHexString(hex),
    );
    const positions: number[] = [],
      indices: number[] = [],
      colors: number[] = [];
    const facet = (
      a: number[],
      b: number[],
      c: number[],
      color: Color3,
      cx: number,
      cz: number,
    ) => {
      const u = [b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!],
        v = [c[0]! - a[0]!, c[1]! - a[1]!, c[2]! - a[2]!];
      const n = [
        u[1]! * v[2]! - u[2]! * v[1]!,
        u[2]! * v[0]! - u[0]! * v[2]!,
        u[0]! * v[1]! - u[1]! * v[0]!,
      ];
      const out = [(a[0]! + b[0]! + c[0]!) / 3 - cx, 0.4, (a[2]! + b[2]! + c[2]!) / 3 - cz];
      // Babylon's front faces wind so this cross product points into the stone.
      const flip = n[0]! * out[0]! + n[1]! * out[1]! + n[2]! * out[2]! > 0;
      const base = positions.length / 3;
      for (const corner of flip ? [a, c, b] : [a, b, c])
        positions.push(corner[0]!, corner[1]!, corner[2]!);
      indices.push(base, base + 1, base + 2);
      for (let k = 0; k < 3; k++) colors.push(color.r, color.g, color.b, 1);
    };
    for (let i = 0; i < 48; i++) {
      const cx = -4 + this.random(i + 33) * 2.5,
        cz = -22 + this.random(i + 61) * 43;
      const rx = 0.05 + this.random(i) * 0.06,
        rz = 0.04 + this.random(i + 6) * 0.05,
        height = 0.035 + this.random(i + 9) * 0.03,
        turn = i * 1.7,
        sides = 6 + (i % 2);
      const tone = tones[i % tones.length]!.scale(0.94 + this.random(i + 14) * 0.1);
      const ring = (radius: number, y: number, seed: number) =>
        Array.from({ length: sides }, (_, k) => {
          const angle = turn + (k / sides) * Math.PI * 2,
            wobble = radius * (0.85 + this.random(i * 13 + k + seed) * 0.3);
          return [cx + Math.cos(angle) * rx * wobble, y, cz + Math.sin(angle) * rz * wobble];
        });
      // Sunk a little below the ground, shouldered, with an off-centre crown.
      const foot = ring(1, -0.01, 0),
        shoulder = ring(0.8, height * 0.6, 40),
        crown = [cx + rx * 0.15, height, cz - rz * 0.1];
      for (let k = 0; k < sides; k++) {
        const next = (k + 1) % sides,
          side = tone.scale(0.82 + this.random(i * 7 + k) * 0.08);
        facet(foot[k]!, foot[next]!, shoulder[k]!, side, cx, cz);
        facet(foot[next]!, shoulder[next]!, shoulder[k]!, side, cx, cz);
        facet(
          shoulder[k]!,
          shoulder[next]!,
          crown,
          tone.scale(1.02 + this.random(i * 5 + k) * 0.06),
          cx,
          cz,
        );
      }
    }
    const pebbles = new Mesh('path-stones', this.scene),
      data = new VertexData();
    data.positions = positions;
    data.indices = indices;
    data.colors = colors;
    const normals: number[] = [];
    VertexData.ComputeNormals(positions, indices, normals);
    data.normals = normals;
    data.applyToMesh(pebbles);
    pebbles.material = this.material('path-pebbles', '#ffffff');
    pebbles.isPickable = false;
    pebbles.receiveShadows = true;
  }

  /** Preserve static same-material geometry in one submission. No actor or GLB source is instanced. */
  private mergeStatic(meshes: Mesh[], name: string, shadow = false): Mesh {
    const { receiveShadows, isPickable } = meshes[0]!;
    const merged = Mesh.MergeMeshes(meshes, true, true)!;
    merged.name = name;
    merged.isPickable = isPickable;
    merged.receiveShadows = receiveShadows;
    if (shadow) this.shadow.addShadowCaster(merged);
    return merged;
  }

  private makeDocks(): void {
    const wood = this.material('dock-wood', '#83694a'),
      dark = this.material('dock-posts', '#65553c');
    const planks: Mesh[] = [],
      posts: Mesh[] = [];
    for (let i = 0; i < 16; i++) {
      const plank = CreateBox(
        `jetty-plank-${i}`,
        { width: 0.34, height: 0.12, depth: 1.75 },
        this.scene,
      );
      plank.position.set(7.7 + i * 0.35, JETTY.top - 0.06, JETTY.z);
      plank.material = wood;
      plank.isPickable = false;
      plank.receiveShadows = true;
      planks.push(plank);
    }
    for (const x of [8.2, 10.3, 12.7])
      for (const z of [2, 3.6]) {
        const post = CreateCylinder(
          'jetty-post',
          { diameter: 0.16, height: 1.1, tessellation: 6 },
          this.scene,
        );
        post.position.set(x, 0.15, z);
        post.material = dark;
        post.isPickable = false;
        posts.push(post);
      }
    // Built here rather than loaded, the jetty answers Examine as the cove's modelled one does.
    for (const part of [
      this.mergeStatic(planks, 'jetty-planks'),
      this.mergeStatic(posts, 'jetty-posts', true),
    ])
      part.metadata = { examine: 'landing_pier' };
  }

  private bindInput(): void {
    const navigate = (id: string, click?: ScreenClick) => {
      this.interactionFeedback?.prepareNavigate(id, click);
      if (this.callbacks.requestNavigate) this.callbacks.requestNavigate(id);
      else this.navigate(id);
    };
    const walk = (point: Point, click?: ScreenClick, shore = false) => {
      this.callbacks.manualMove?.();
      // As in the classic client, a click on the water still crosses where it landed.
      if ((this.walkTo(point, shore) || (shore && !this.paused)) && click)
        this.interactionFeedback?.accepted('ground', click);
    };
    this.interactionFeedback = new InteractionFeedback({
      scene: this.scene,
      canvas: this.canvas,
      paused: () => this.paused,
      place: (id) => this.destinations.find((p) => p.id === id),
      navigate,
      walk,
      movementLabel: this.state.region === 'galilee-water' ? 'Steer here' : 'Walk here',
      examine: (place) => examineText(place, this.state),
      touch: (mesh) => {
        if (this.bystander(mesh))
          return {
            verb: 'Talk-to',
            act: (click) => {
              this.callbacks.manualMove?.();
              if (this.talkTo(mesh) && click) this.interactionFeedback?.accepted('object', click);
            },
          };
        const animal = this.wildlife?.owner(mesh);
        const touch = animal && CREATURE_TOUCH[animal.asset];
        if (!animal || !touch || this.travelerBoat) return undefined;
        return {
          verb: touch.verb,
          act: (click) => {
            this.callbacks.manualMove?.();
            if (this.pet(animal.id) && click) this.interactionFeedback?.accepted('object', click);
          },
        };
      },
      touchable: (mesh) => {
        if (this.bystander(mesh)) return true;
        const animal = this.travelerBoat ? undefined : this.wildlife?.owner(mesh);
        return !!animal && !!CREATURE_TOUCH[animal.asset];
      },
      faded: () => this.fadedMeshes,
      notice: this.callbacks.notice,
      examined: this.callbacks.examined,
      cancelTap: () => this.explorationInput?.cancelTap(),
    });
    this.explorationInput = bindExplorationInput({
      scene: this.scene,
      canvas: this.canvas,
      keys: this.keys,
      paused: () => this.paused,
      navigate,
      manualMove: this.callbacks.manualMove,
      walk,
      touch: (click, within) => {
        const living = this.interactionFeedback?.touchAt(click.x, click.y, within);
        living?.act(click);
        return !!living;
      },
      nearest: () => this.nearest()?.id,
      resetCamera: () => this.resetCamera(true),
      notice: this.callbacks.notice,
    });
    this.cleanup.push(() => this.explorationInput?.dispose());
  }

  /**
   * Walk over to an animal and reach out to it. Cosmetic: the animal waits while the
   * traveler comes, and nothing about it is saved.
   */
  pet(id: string): boolean {
    const at = this.wildlife?.at(id);
    if (this.paused || this.travelerBoat || !at) return false;
    this.clearSeatedAction();
    const reach = this.wildlife!.reach(id);
    const out = stepOut(this.grid, this.position, at);
    if (distance(this.position, at) < reach && !out.length) {
      this.stop();
      this.finishPet(id);
      return true;
    }
    const path = smoothPath(
      this.grid,
      this.position,
      out.length ? out : approachPath(this.grid, this.position, at, reach),
    );
    if (!path.length) {
      this.callbacks.notice('There is no clear path to it.');
      return false;
    }
    // Only now is another animal the traveler was on the way to let go: one that cannot
    // be reached does not cost the walk to the first.
    this.dropPet();
    this.path = path;
    this.destination = undefined;
    this.petting = id;
    this.wildlife?.hold(id, 40);
    const end = path.at(-1)!;
    this.marker.position.set(end.x, footHeight(this.state.region, end) + 0.045, end.z);
    this.marker.setEnabled(true);
    this.showRoute();
    return true;
  }
  /** Going somewhere else instead: the animal is free to wander again, the neighbor ungreeted. */
  private dropPet(): void {
    if (this.petting) this.wildlife?.hold(this.petting, 1);
    this.petting = undefined;
    this.greeting = undefined;
  }
  /** One of the unnamed people of the village or the road, who answers a greeting. */
  private bystander(mesh: AbstractMesh): boolean {
    const metadata = mesh.metadata as { assetId?: string; placement?: string } | null;
    return (
      !this.travelerBoat &&
      metadata?.assetId === 'villager' &&
      greets(metadata.placement) &&
      mesh.isEnabled()
    );
  }
  /** Where such a person stands now, and how high their head is. */
  private standing(mesh: AbstractMesh): Point & { top: number } {
    const box = mesh.getBoundingInfo().boundingBox;
    return { x: box.centerWorld.x, z: box.centerWorld.z, top: box.maximumWorld.y };
  }
  /**
   * Walk over to an unnamed neighbor and greet them, as the classic games' Talk-to does with a
   * passer-by. Cosmetic: they say a word back over their head, and nothing is saved.
   */
  talkTo(mesh: AbstractMesh): boolean {
    if (this.paused || !this.bystander(mesh)) return false;
    this.clearSeatedAction();
    const at = this.standing(mesh);
    const out = stepOut(this.grid, this.position, at);
    if (distance(this.position, at) < GREETING.reach && !out.length) {
      this.stop();
      this.finishGreeting(mesh);
      return true;
    }
    const path = smoothPath(
      this.grid,
      this.position,
      out.length ? out : approachPath(this.grid, this.position, at, GREETING.reach),
    );
    if (!path.length) {
      this.callbacks.notice('There is no clear path to them.');
      return false;
    }
    this.dropPet();
    this.path = path;
    this.destination = undefined;
    this.greeting = mesh;
    this.destinationAt = { x: at.x, z: at.z };
    const end = path.at(-1)!;
    this.marker.position.set(end.x, footHeight(this.state.region, end) + 0.045, end.z);
    this.marker.setEnabled(true);
    this.showRoute();
    return true;
  }
  private finishGreeting(mesh: AbstractMesh): void {
    if (!this.bystander(mesh)) return;
    const at = this.standing(mesh);
    // One who paced on while the traveler came is followed to where they stand now, as anyone
    // with a name is.
    const near = GREETING.reach + 1.4;
    if (walkEnd(this.position, { ...at, kind: 'person' }, this.destinationAt, near) === 'follow') {
      this.talkTo(mesh);
      return;
    }
    this.face(at);
    this.emote('Greet');
    // Whoever can turn to the traveler does, and a neighbor out walking stops to answer.
    const placement = (mesh.metadata as { placement?: string }).placement;
    const seconds = GREETING.lasts / 1000;
    const coming =
      this.life?.coming(placement) ??
      this.galilee?.coming(placement) ??
      this.connection?.coming(placement) ??
      this.everyday?.coming(placement) ??
      this.coveCompany?.coming(placement);
    if (coming) coming.answers(this.position, seconds);
    else {
      this.neighborhood?.attend(placement, seconds);
      this.everyday?.attend(placement, seconds);
      this.connection?.attend(placement, this.position, seconds);
    }
    const wayfarer = isTravelerPlacement(placement);
    const lines = commonGreetings(wayfarer ? 'traveler' : 'villager', this.state.region);
    // Their own word first, once; then the common greetings, taken in turn among them all. It is
    // of the place they have come to, so it waits until they are there.
    const own =
      placement && !coming && !this.greeted.has(placement) ? ownGreeting(placement) : undefined;
    if (placement && !coming) this.greeted.add(placement);
    const text = own ?? lines[this.greetings++ % lines.length]!;
    this.reply = {
      mesh,
      text,
      key: `greeting ${this.greeted.size} ${this.greetings}`,
      until: performance.now() + GREETING.lasts,
    };
    // Their words are read in the chatbox as speech, under the name Examine gives them.
    const speaker = (wayfarer ? TRAVELER_EXAMINE : sceneryExaminations.villager!).name;
    (this.callbacks.examined ?? this.callbacks.notice)(`${speaker}: ${text}`);
  }
  private finishPet(id: string): void {
    const at = this.wildlife?.at(id);
    const animal = this.wildlife?.kind(id);
    const touch = animal && CREATURE_TOUCH[animal];
    if (!at || !touch) return;
    if (distance(this.position, at) > 2.6) {
      (this.callbacks.examined ?? this.callbacks.notice)('It has wandered off.');
      return;
    }
    this.face(at);
    if (touch.flees) this.wildlife?.startle(id, this.position);
    else {
      this.wildlife?.hold(id, 5);
      this.wildlife?.speak(id);
      // Stoop for the small ones; a donkey's nose is at hand height.
      this.emote(animal === 'donkey' ? 'Use' : 'PickUp');
    }
    // A pat is a game message, read in the chatbox as an examine is, not a notice.
    (this.callbacks.examined ?? this.callbacks.notice)(touch.text);
  }
  /** `quiet` leaves an unreachable click on open water unanswered, as the classic client does. */
  walkTo(target: Point, quiet = false): boolean {
    if (this.paused) return false;
    const path = smoothPath(this.grid, this.position, findPath(this.grid, this.position, target));
    if (!path.length) {
      if (quiet) return false;
      this.callbacks.notice(
        this.travelerBoat
          ? 'That route is out of reach. Try the open water or choose a landing on the map.'
          : 'That path is out of reach. Try the village paths.',
      );
      return false;
    }
    this.clearSeatedAction();
    this.path = path;
    this.destination = undefined;
    this.dropPet();
    const end = path.at(-1)!;
    this.marker.position.set(end.x, footHeight(this.state.region, end) + 0.045, end.z);
    this.marker.setEnabled(true);
    this.showRoute();
    return true;
  }
  /** A click on what the traveler is already busy with is heard, though it leads nowhere new. */
  attend(id: string): void {
    this.interactionFeedback?.completeNavigate(id, true);
  }
  navigate(id: string): void {
    if (this.paused) {
      this.interactionFeedback?.completeNavigate(id, false);
      return;
    }
    const target = this.destinations.find((p) => p.id === id);
    if (!target) {
      this.interactionFeedback?.completeNavigate(id, false);
      return;
    }
    this.clearSeatedAction();
    this.dropPet();
    const out = target.kind === 'person' ? stepOut(this.grid, this.position, target) : [];
    if (distance(this.position, target) < 2.35 && !out.length) {
      this.stop();
      this.face(target);
      this.interactionFeedback?.completeNavigate(id, true);
      this.callbacks.interact(id);
      return;
    }
    const path = smoothPath(
      this.grid,
      this.position,
      // Work on the spring is done from beside its stonework, not standing in a channel.
      out.length
        ? out
        : approachPath(this.grid, this.position, target, undefined, (p) =>
            inStonework(this.state.region, p),
          ),
    );
    if (!path.length) {
      this.interactionFeedback?.completeNavigate(id, false);
      this.callbacks.notice('There is no clear path to that place.');
      return;
    }
    this.path = path;
    this.destination = id;
    this.destinationAt = { x: target.x, z: target.z };
    const end = path.at(-1)!;
    this.marker.position.set(end.x, footHeight(this.state.region, end) + 0.045, end.z);
    this.marker.setEnabled(true);
    this.showRoute();
    this.interactionFeedback?.completeNavigate(id, true);
  }

  private face(target: Point, dt?: number): void {
    if (this.travelerBoat) {
      // Lying on the very spot, there is no bearing to it: the hull keeps the one it has.
      if (distance(target, this.position) < 0.01) return;
      this.bow = normalizeHeading(
        Math.atan2(target.x - this.position.x, target.z - this.position.z),
      );
      if (this.reducedMotion) this.comeAbout(0);
      return;
    }
    if (this.playerModel) {
      const heading = Math.PI + Math.atan2(target.x - this.position.x, target.z - this.position.z);
      // Turned to someone from a standstill, they come round over the next few frames.
      this.turning = dt || this.reducedMotion ? undefined : heading;
      if (this.reducedMotion) this.playerModel.rotation.y = heading;
      else if (dt)
        this.playerModel.rotation.y = turnToward(this.playerModel.rotation.y, heading, dt);
    }
  }
  /** Bring a traveler on the spot round to whoever or whatever they have turned to. */
  private turnRound(dt: number): void {
    if (this.turning === undefined || !this.playerModel) return;
    const from = this.playerModel.rotation.y;
    const there =
      this.reducedMotion || Math.abs(angleDelta(from, this.turning)) < 0.005 || !!this.seatedAction;
    if (!this.seatedAction)
      this.playerModel.rotation.y = there ? this.turning : turnToward(from, this.turning, dt);
    if (there) this.turning = undefined;
  }
  /** Someone spoken to turns back to how they stood, unless something else turns them first. */
  private turnAway(dt: number): void {
    const { actor, to, at } = this.leaving ?? {};
    if (!actor || to === undefined) return;
    const root = actor.root;
    if (root.isDisposed() || root.rotation.y !== at) {
      this.leaving = undefined;
      return;
    }
    const there = this.reducedMotion || Math.abs(angleDelta(at, to)) < 0.005;
    if (there) root.rotation.y = to;
    else actor.comeRound(to, dt, 5);
    this.leaving = there ? undefined : { actor, to, at: root.rotation.y };
  }
  /** Bring the hull round to its bearing as a boat turns, not all at once like a compass needle. */
  private comeAbout(dt: number): void {
    if (this.bow === undefined) return;
    this.player.rotation.y = this.reducedMotion
      ? this.bow
      : comeAbout(this.player.rotation.y, this.bow, dt);
    if (this.player.rotation.y === this.bow) this.bow = undefined;
  }
  /** The way on the traveler's hull, in meters per second along the lake. */
  private way?: Point;
  /** A hull on the water gathers way and runs on. With motion held still it only goes and stops. */
  private get hasWay(): boolean {
    return !!this.travelerBoat && !this.reducedMotion;
  }
  /** Carry the hull on, its way coming to what a step to `next` asks: the oars at rest, to nothing. */
  private runOn(next: Point, dt: number): void {
    if (!(dt > 0)) return;
    const from = this.position,
      asked = { x: (next.x - from.x) / dt, z: (next.z - from.z) / dt };
    const way = offTheShore(underWay(this.way ?? { x: 0, z: 0 }, asked, dt), (by) =>
      clearLine(this.grid, from, { x: from.x + by.x, z: from.z + by.z }),
    );
    this.position = slideStep(this.grid, from, { x: way.x * dt, z: way.z * dt });
    // What the shore has stopped is gone.
    this.way = { x: (this.position.x - from.x) / dt, z: (this.position.z - from.z) / dt };
  }
  /** A step along the course set, carried wide of a corner where there is water to be. */
  private keepCourse(dt: number): NavigationStep {
    const [mark] = this.path as [Point, ...Point[]];
    const from = this.position,
      toward = { x: mark.x - from.x, z: mark.z - from.z };
    let left = 0,
      at = from;
    for (const next of this.path) {
      left += distance(at, next);
      at = next;
    }
    const { pace, aside } = onCourse(
      this.way ?? { x: 0, z: 0 },
      toward,
      ROWS * this.headway,
      left,
      dt,
    );
    const wide = { x: from.x + aside.x * dt, z: from.z + aside.z * dt };
    const clear = clearLine(this.grid, from, wide) && clearLine(this.grid, wide, mark);
    const step = stepPath(clear ? wide : from, this.path, dt, pace);
    const far = Math.max(Math.hypot(toward.x, toward.z), 1e-9);
    this.way = step.arrived
      ? undefined
      : {
          x: (toward.x / far) * pace + (clear ? aside.x : 0),
          z: (toward.z / far) * pace + (clear ? aside.z : 0),
        };
    return step;
  }
  private withinReach?: string;
  private get headway(): number {
    if (this.bow === undefined || this.reducedMotion) return 1;
    return headway(this.player.rotation.y, this.bow);
  }
  nearest(): Interactable | undefined {
    // What is within reach stays so for one more small step: a path along the edge of its reach
    // would have its prompt drop out and come straight back.
    const reach = (p: Interactable) => (p.id === this.withinReach ? 2.9 : 2.6);
    const near = [...this.destinations]
      .filter((p) => distance(p, this.position) < reach(p))
      .sort((a, b) => distance(a, this.position) - distance(b, this.position))[0];
    this.withinReach = near?.id;
    return near;
  }
  private clearSeatedAction(): void {
    if (!this.seatedAction) return;
    const heading = this.seatedAction.heading;
    this.seatedAction = undefined;
    this.actorPlayer.cancelAction();
    this.actorPlayer.sampleAt('Idle', 0);
    this.playerModel.position.set(0, 0, 0);
    this.playerModel.rotation.set(0, heading, 0);
    this.playerRing?.position.set(0, 0.045, 0);
  }
  /** Follow the displayed land actor without moving its navigation or camera anchor. */
  private syncPlayerRing(): void {
    if (!this.playerRing || this.travelerBoat) return;
    this.playerModel.computeWorldMatrix(true);
    const displayed = this.playerModel.getAbsolutePosition();
    this.floor?.computeWorldMatrix(true);
    const height = this.floor
      ? this.floor.getHeightAtCoordinates(displayed.x, displayed.z)
      : groundHeight(this.state.region, { x: displayed.x, z: displayed.z });
    this.playerRing.position.set(
      this.playerModel.position.x,
      footHeight(this.state.region, displayed, height) -
        this.player.getAbsolutePosition().y +
        0.045,
      this.playerModel.position.z,
    );
  }
  stop(cancelSeat = true): void {
    if (cancelSeat) this.clearSeatedAction();
    // An animal waiting to be reached is waiting for a walk that has just ended.
    this.dropPet();
    this.walkRamp = 0;
    // A course given up leaves the hull lying as it is; one that has ended brings it round.
    if (this.path.length || this.keys.size) this.bow = undefined;
    this.path = [];
    this.destination = undefined;
    this.marker.setEnabled(false);
    this.routeDots.forEach((dot) => dot.setEnabled(false));
    this.poseTraveler(false, 0);
    this.keys.clear();
  }
  /** Each place's own pickable meshes, found once and looked for again a second later. */
  private labelMeshes = new Map<string, { meshes: AbstractMesh[]; at: number; spot?: LabelSpot }>();
  /**
   * Where the thing a place's name stands for is, and how high it reaches. What lies on a shelf
   * against a wall is reached from a stride or two into the room, and its name hangs over the
   * thing itself, not over the floor where the visitor stands.
   */
  private labelSpot(p: Point & { id: string }): LabelSpot | undefined {
    const now = performance.now();
    let found = this.labelMeshes.get(p.id);
    if (
      !found ||
      found.meshes.some((m) => m.isDisposed()) ||
      (!found.meshes.length && now - found.at > 1000)
    ) {
      found = {
        meshes: this.scene.meshes.filter((m) => m.metadata?.interactionId === p.id),
        at: now,
      };
      this.labelMeshes.set(p.id, found);
    }
    const spot = (meshes: AbstractMesh[]): LabelSpot | undefined => {
      let low: Vector3 | undefined, high: Vector3 | undefined;
      for (const mesh of meshes) {
        const box = mesh.getBoundingInfo().boundingBox;
        // Only the thing at its own place: not a carried or stowed one gone elsewhere.
        if (Math.hypot(box.centerWorld.x - p.x, box.centerWorld.z - p.z) > LABEL_REACH) continue;
        low = low ? Vector3.Minimize(low, box.minimumWorld) : box.minimumWorld.clone();
        high = high ? Vector3.Maximize(high, box.maximumWorld) : box.maximumWorld.clone();
      }
      if (!low || !high) return undefined;
      const small = Math.max(high.x - low.x, high.y - low.y, high.z - low.z) < SMALL_THING;
      return {
        x: (low.x + high.x) / 2,
        z: (low.z + high.z) / 2,
        top: high.y,
        ...(small ? { foot: low.y } : {}),
      };
    };
    const shown = spot(found.meshes.filter((m) => m.isEnabled() && m.isVisible));
    // Once a thing is taken up, its shelf keeps the name where the thing lay.
    if (shown) found.spot = shown;
    return found.spot;
  }
  /** Where a place's own layout model stands and how high it reaches; it never moves. */
  private landmarkTop(id: string): LabelSpot | undefined {
    const known = this.landmarkTops.get(id);
    if (known) return known;
    const node = this.landmarks.get(id);
    if (!node || node.isDisposed()) return undefined;
    const { min, max } = node.getHierarchyBoundingVectors(true);
    const found = { x: (min.x + max.x) / 2, z: (min.z + max.z) / 2, top: max.y };
    this.landmarkTops.set(id, found);
    return found;
  }
  /** The region's worn ways, those leaving it carried on out of sight under the hills. */
  /** Route dots every 1.6 m along the remaining straight legs. */
  private showRoute(): void {
    const points: Point[] = [];
    let at = this.position;
    let carry = 1.6;
    for (const next of this.path) {
      const d = distance(at, next);
      while (carry <= d && points.length < this.routeDots.length) {
        const t = carry / d;
        points.push({ x: at.x + (next.x - at.x) * t, z: at.z + (next.z - at.z) * t });
        carry += 1.6;
      }
      carry -= d;
      at = next;
    }
    this.routeDots.forEach((dot, i) => {
      const point = points[i];
      dot.setEnabled(Boolean(point) && this.guidance === 'full');
      if (point) dot.position.set(point.x, footHeight(this.state.region, point) + 0.04, point.z);
    });
  }
  /** Ease into a walk and settle on arrival; never changes the route or its destination. */
  private pace(dt: number): number {
    this.walkRamp = Math.min(1, this.walkRamp + dt * 5);
    let remaining = 0,
      at = this.position;
    for (const next of this.path) {
      remaining += distance(at, next);
      at = next;
      if (remaining > 1.5) break;
    }
    this.lastPace = this.walkRamp * Math.min(1, 0.4 + remaining / 1.4);
    return this.lastPace;
  }
  private poseTraveler(moving: boolean, dt: number, speed = 0): void {
    if (!this.playerModel) return;
    if (this.travelerBoat) {
      if (this.travelerBoat.pose(moving, dt, this.reducedMotion || this.paused))
        this.callbacks.stepped?.(this.position);
      return;
    }
    if (this.seatedAction && this.reducedMotion) this.clearSeatedAction();
    if (this.paused && (this.seatedAction || this.actorPlayer.performing) && !this.reducedMotion)
      return;
    if (this.seatedAction) {
      const seat = this.seatedAction;
      const before = seat.time;
      seat.time += dt;
      const approachTime = seat.length / BENCH_WALK_SPEED;
      const sittingStart = approachTime + BENCH_TURN_TIME;
      const sittingEnd = sittingStart + this.actorPlayer.clipDuration('SitDown');
      const retreating = seat.time >= sittingEnd;
      this.playerModel.rotation.z = 0;
      if (seat.time < approachTime || retreating) {
        const traveled = Math.min(
          seat.length,
          (retreating ? seat.time - sittingEnd : seat.time) * BENCH_WALK_SPEED,
        );
        const pose = benchRoutePose(seat, traveled, retreating);
        this.playerModel.position.set(pose.x, 0, pose.z);
        this.playerModel.rotation.y = pose.heading;
        const phase = (traveled / (BENCH_WALK_SPEED * this.actorPlayer.clipDuration('Walk'))) % 1;
        this.actorPlayer.sampleAt('Walk', phase);
        const set = retreating ? sittingEnd : 0;
        if (footfalls(seat.time - set) > footfalls(Math.max(before - set, 0)))
          this.callbacks.stepped?.({ x: this.position.x + pose.x, z: this.position.z + pose.z });
        // This check is cosmetic: ground the sandals without changing authored navigation.
        const ground = groundHeight(this.state.region, {
          x: this.position.x + pose.x,
          z: this.position.z + pose.z,
        });
        this.playerModel.position.y = Math.max(0, ground - this.actorPlayer.soleHeight());
      } else if (seat.time < sittingStart) {
        const front = seat.route.at(-1)!;
        const initial = benchRoutePose(seat, seat.length).heading;
        const turn = Math.atan2(Math.sin(Math.PI - initial), Math.cos(Math.PI - initial));
        this.playerModel.position.set(front.x, 0, front.z);
        this.playerModel.rotation.y =
          initial + turn * ((seat.time - approachTime) / BENCH_TURN_TIME);
        this.actorPlayer.sampleAt('Idle', 0);
        this.playerModel.position.y = Math.max(
          0,
          groundHeight(this.state.region, this.position) - this.actorPlayer.soleHeight(),
        );
      } else {
        const down = this.actorPlayer.clipDuration('SitDown');
        const phase = (seat.time - sittingStart) / down;
        if (phase >= SEATED && (before - sittingStart) / down < SEATED) this.callbacks.seated?.();
        this.playerModel.position.set(
          seat.bench.x - 0.45,
          0,
          seat.bench.z + BENCH_FRONT_CLEARANCE * (1 - benchSeatAmount(phase)),
        );
        this.playerModel.rotation.y = Math.PI;
        this.actorPlayer.sampleActionAt('SitDown', phase);
      }
      this.syncPlayerRing();
      if (seat.time < sittingEnd + approachTime) return;
      this.clearSeatedAction();
    }
    if (moving) {
      const before = footfalls(this.strideTime);
      // Match the clip and ground accents to actual travel, including easing, wall sliding
      // and companion pace. A slow walk must not keep a full-speed bounce or dust rhythm.
      this.strideTime += dt * strideRate(speed);
      if (footfalls(this.strideTime) !== before) {
        this.stage.atmosphere.footstep(this.player.position.add(new Vector3(0, 0.05, 0)));
        this.callbacks.stepped?.(this.position);
      }
    } else this.strideTime = 0;
    const clip = this.state.campaign.carrying
      ? 'Carry'
      : (this.neighborhood?.playerClip(moving) ??
        this.activity?.playerClip(moving, Boolean(this.state.episode.carrying)) ??
        (moving ? 'Walk' : 'Idle'));
    this.actorPlayer.setStrideSpeed(speed);
    if (clip === 'Carry' && !moving && !this.actorPlayer.performing && !this.reducedMotion)
      this.actorPlayer.standCarrying(dt, this.paused);
    else this.actorPlayer.sample(clip, dt, this.reducedMotion || this.paused);
    // The displayed pose can still be a finite action while its requested base is Carry.
    // Measure after sampling/blending and roll, without moving the navigation transform.
    const grounded = ['Idle', 'Walk', 'Carry', 'MatCarry'].includes(this.actorPlayer.playback.clip);
    this.playerModel.position.y =
      grounded || this.reducedMotion
        ? 0
        : moving
          ? Math.abs(Math.sin((this.strideTime * Math.PI * 2) / WALK_ROUND)) * 0.035
          : Math.sin(this.time * 1.8) * 0.004;
    this.playerModel.rotation.z =
      moving && !this.reducedMotion
        ? Math.sin((this.strideTime * Math.PI * 2) / WALK_ROUND) * 0.016
        : 0;
    if (grounded) {
      this.floor?.computeWorldMatrix(true);
      const ground = this.floor;
      const height = ground
        ? (x: number, z: number) => ground.getHeightAtCoordinates(x, z)
        : () => 0;
      const feet = this.actorPlayer.footClearance(height);
      this.playerModel.position.y = Math.max(0, -Math.min(feet.left, feet.right));
      this.actorPlayer.supportFeet({
        stationary: !moving || this.reducedMotion,
        dt,
        ground: height,
        immediate: this.reducedMotion || dt === 0,
        // Settings may deliberately resolve a static pose while the world remains paused.
        frozen: this.paused && !this.reducedMotion,
      });
    }
  }
  /**
   * Toggle running; an empty store keeps the traveler walking until it refills. The notice is
   * for a press that changes nothing to be seen: too tired, afloat, or walking in company.
   */
  toggleRun(): { run: RunState; notice?: string } {
    const before = this.run ?? FRESH_RUN;
    this.setRun(toggleRun(before));
    const notice = runNotice(before, this.run, this.runHeld);
    return { run: this.run, ...(notice ? { notice } : {}) };
  }
  /** Companion walks keep their shared pace and the lake keeps its rowing pace. */
  private get runHeld(): RunHeld | undefined {
    if (this.state.region === 'galilee-water') return 'boat';
    return this.destination === 'amos-waypoint' || this.destination === 'neri-meeting'
      ? 'company'
      : undefined;
  }
  private setRun(next: RunState): void {
    // Test doubles may build a world without its constructor; treat that as a fresh store.
    const previous = this.run ?? FRESH_RUN;
    this.run = next;
    if (next.on !== previous.on || Math.floor(next.energy) !== Math.floor(previous.energy))
      this.callbacks?.run?.(next);
  }
  private get runPace(): number {
    return this.run?.on && !this.runHeld ? RUN_SPEED : 1;
  }
  setPaused(value: boolean): void {
    // Behind a window the world is drawn only now and then. The time since it last was is not
    // time spent walking: counted, the traveler and the view skipped ahead as it closed.
    if (this.paused && !value) this.lastRender = performance.now();
    this.paused = value;
    this.interactionFeedback?.setPaused(value);
    if (value) {
      this.explorationInput?.clear();
      this.stop(false);
      this.way = undefined;
      this.stopCameraMotion();
    }
  }
  /** On the ground, or on the lake at the height the traveler's hull rides in the water. */
  private travelerHeight(): number {
    return this.travelerBoat
      ? hullRide(OPEN_WATER) - TravelerBoat.BASE
      : footHeight(this.state.region, this.position);
  }
  setPosition(p: Point, snap = false): void {
    if (this.travelerBoat && snap) {
      this.player.rotation.y = this.state.lake.boat.heading;
      this.bow = undefined;
    }
    this.way = undefined;
    this.position = this.grid.walkable(p) ? { ...p } : (this.grid.nearest(p) ?? { x: -1, z: -3 });
    if (this.player)
      this.player.position.set(this.position.x, this.travelerHeight(), this.position.z);
    if (snap) this.camera.target.copyFrom(this.cameraTarget());
    this.stop();
  }
  getPosition(): Point {
    return { ...this.position };
  }
  private fitCamera(): void {
    if (!this.layout || this.workView?.active || this.conversationView?.active || document.hidden)
      return;
    const width = this.canvas.clientWidth,
      height = this.canvas.clientHeight;
    // Keep the last valid fit until the canvas has a displayed extent.
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return;
    const scale = Math.max(1, 0.9 / (width / height));
    if (Math.abs(scale - this.cameraAspectScale) < 0.001) return;
    const ratio = scale / this.cameraAspectScale;
    this.camera.radius *= ratio;
    this.pendingZoom *= ratio;
    // Resize the same return path, without restarting its visible duration.
    if (this.cameraReturn) {
      this.cameraReturn.from.radius *= ratio;
      this.cameraReturn.to.radius *= ratio;
      if (this.cameraReturn.at) this.cameraReturn.at.radius *= ratio;
    }
    const min = this.layout.camera.min * scale,
      max = this.layout.camera.max * scale;
    if (this.cameraReturn?.limits) {
      Object.assign(this.cameraReturn.limits, { min, max });
      this.reachBack();
    } else {
      this.camera.lowerRadiusLimit = min;
      this.camera.upperRadiusLimit = max;
    }
    this.cameraAspectScale = scale;
  }
  private cameraTarget(): Vector3 {
    if (this.workView?.focusPoint) return this.workView.focusPoint;
    if (this.layout?.inside) return new Vector3(0, 0, 0);
    if (this.layout) {
      // A camera still being built frames the region at its usual height.
      const built = this.camera as ArcRotateCamera | undefined;
      const aim = built
        ? cameraFollow(
            this.state.region,
            this.layout,
            this.position,
            built.radius,
            this.cameraAspectScale,
          )
        : cameraFollow(this.state.region, this.layout, this.position, this.layout.camera.radius, 1);
      return new Vector3(
        aim.x,
        this.state.region === 'galilee-water' ? 0 : groundHeight(this.state.region, this.position),
        aim.z,
      );
    }
    return new Vector3(this.position.x, 0, this.position.z + 2);
  }
  /**
   * On a short, wide phone the nearby-action prompt stands just under the middle of the screen,
   * and a traveler set down beside a gate at a region's edge, where the camera stops following,
   * stood half behind it. There the view is framed a little higher, as the classic fixed
   * screen centres its traveler above the chatbox. Work and conversation views frame their own,
   * and work holds this same offset for as long as it is open.
   */
  private frameAboveHud(dt: number): void {
    const offset = this.camera.targetScreenOffset;
    if (!offset) return;
    if (this.workView?.active) {
      this.lookLift = 0;
      return;
    }
    this.shortLandscape ??= globalThis.matchMedia?.('(min-width: 480px) and (max-height: 420px)');
    const lift =
      this.shortLandscape?.matches &&
      this.layout &&
      !this.layout.inside &&
      !this.conversationView?.active
        ? // Neither a talk nor work is raised so: it comes back as the view does, not all at once.
          0.09 * this.returned
        : 0;
    const raise = this.lookRaise(lift);
    this.lookLift =
      this.reducedMotion || Math.abs(raise - this.lookLift) < 0.0005
        ? raise
        : this.lookLift + (raise - this.lookLift) * (1 - Math.exp(-dt * 7));
    this.lookMoving = this.lookLift !== raise;
    offset.y = (lift + this.lookLift) * 2 * this.camera.radius * Math.tan(this.camera.fov / 2);
  }
  /** How much more the view rises so that a close look's own window leaves its subject in sight. */
  private lookRaise(lift: number): number {
    const look = this.closeLook;
    if (!look || this.conversationView?.active || this.travelerBoat) return 0;
    // On an upright phone the story's card fills the gap above, and would hide them as well.
    if (this.canvas.clientWidth < 700) return 0;
    const place = this.destinations.find((p) => p.id === look.id);
    const spot = place && (this.labelSpot(place) ?? this.landmarkTop(place.id) ?? place);
    const near = spot && distance(this.position, spot) < 5 ? spot : undefined;
    const stands = (at: Point): Vector3 =>
      new Vector3(at.x, groundHeight(this.state.region, at), at.z);
    const needed = liftClear(
      this.camera,
      this.camera.fov,
      Math.max(1, this.canvas.clientWidth),
      Math.max(1, this.canvas.clientHeight),
      { foot: stands(this.position), tall: 1.75 },
      near && { foot: stands(near), tall: 0.6 },
      look.rect,
    );
    return Math.max(0, needed - lift);
  }
  /** Back to the place's own view: at once, or gliding there as the other camera buttons do. */
  resetCamera(glide = false): void {
    if (this.workView?.active) {
      this.frameWork();
      return;
    }
    const gliding = glide && !this.reducedMotion;
    if (gliding) this.yieldCamera();
    else this.finishCameraTransition();
    this.stopCameraMotion();
    const alpha = -Math.PI / 2 - 0.45;
    const beta = this.layout?.camera.beta ?? 0.78;
    const radius = (this.layout?.camera.radius ?? 33) * this.cameraAspectScale;
    if (gliding) {
      const home = this.cameraHome();
      const turn = alpha - home.alpha;
      this.pendingRotation = Math.atan2(Math.sin(turn), Math.cos(turn));
      this.pendingTilt = beta - home.beta;
      this.pendingZoom = radius - home.radius;
      this.resetting = true;
      return;
    }
    this.camera.alpha = alpha;
    this.camera.beta = beta;
    this.camera.radius = radius;
  }
  /** So many meters farther off, and as many at both ends of any way the view is on. */
  private drawBack(meters: number): void {
    this.takeHand();
    this.camera.radius += meters;
    if (!this.cameraReturn?.at) return;
    for (const place of [this.cameraReturn.from, this.cameraReturn.to, this.cameraReturn.at])
      place.radius += meters;
  }
  /** Give the camera at once what a zoom or a reset had still to give it. */
  private finishCameraGlide(): void {
    if (this.resetting) {
      this.camera.alpha += this.pendingRotation;
      this.pendingRotation = 0;
      this.resetting = false;
    }
    this.camera.beta += this.pendingTilt;
    this.drawBack(this.pendingZoom);
    this.pendingTilt = this.pendingZoom = 0;
  }
  private stopCameraMotion(): void {
    this.finishCameraGlide();
    this.camera.inertialAlphaOffset = 0;
    this.camera.inertialBetaOffset = 0;
    this.camera.inertialRadiusOffset = 0;
    this.pendingRotation = 0;
  }
  faceNorth(): void {
    this.look('north');
  }
  /** Turn the camera to look toward a compass point, as the classic compass menu does. */
  look(direction: CompassPoint): void {
    if (this.workView?.active) return;
    this.yieldCamera();
    this.resetting = false;
    this.camera.inertialAlphaOffset = 0;
    const alpha = COMPASS_ALPHA[direction];
    const from = this.cameraHome().alpha;
    const turn = Math.atan2(Math.sin(alpha - from), Math.cos(alpha - from));
    if (this.reducedMotion) {
      this.pendingRotation = 0;
      this.camera.alpha += turn;
    } else this.pendingRotation = turn;
  }
  private finishCameraTransition(): void {
    if (this.arrival) {
      Object.assign(this.camera, this.arrival.to);
      [this.camera.upperRadiusLimit, this.camera.upperBetaLimit] = this.arrival.limits;
      this.arrival = undefined;
    }
    this.finishCameraReturn();
  }
  /**
   * The player's hand on the camera while it is still on its way somewhere: it goes on, and the
   * hand turns or draws the whole of its way. Ended there and then, it would leap.
   */
  private yieldCamera(): void {
    if (this.reducedMotion) this.finishCameraTransition();
    else if (this.arrival) this.leaveArrival();
    this.takeHand();
  }
  /** The opening view, broken off on its way down. */
  private leaveArrival(): void {
    const from = cameraPose(this.camera);
    const { to, limits } = this.arrival!;
    this.arrival = undefined;
    Object.assign(this.camera, to);
    [this.camera.upperRadiusLimit, this.camera.upperBetaLimit] = limits;
    this.glideHome(from);
  }
  /** Where the camera is, or is on its way to. */
  private cameraHome(): { alpha: number; beta: number; radius: number } {
    this.takeHand();
    return this.cameraReturn?.to ?? this.camera;
  }
  /** What the hand has done since the glide last moved the view becomes part of the glide. */
  private takeHand(): void {
    const { cameraReturn: way, camera } = this;
    if (!way?.at) return;
    const { from, to, at, limits } = way,
      e = this.returned;
    const least = { alpha: -Infinity, beta: limits?.betaMin ?? 0, radius: limits?.min ?? 0 },
      most = {
        alpha: Infinity,
        beta: limits?.betaMax ?? Math.PI,
        radius: limits?.max ?? Infinity,
      };
    for (const key of ['alpha', 'beta', 'radius'] as const) {
      const now = camera[key];
      if (now === at[key]) continue;
      // A wheel or a pinch draws the view by a share of its distance, not by so many meters:
      // from close to a face it would count for next to nothing back in the open.
      const given = key === 'radius' ? (to[key] * now) / at[key] : to[key] + now - at[key];
      to[key] = Math.min(Math.max(given, least[key]), most[key]);
      // From wherever it must have come to be here now, so that nothing moves at this moment.
      if (e < 1) from[key] = (now - to[key] * e) / (1 - e);
      at[key] = now;
    }
  }
  /** How far home the view is, 0 to 1: all the way, unless it is on its way back there. */
  private get returned(): number {
    const t = this.cameraReturn?.t ?? 1;
    return t * t * (3 - 2 * t);
  }
  /** From a close look, already let go, back to the ordinary view that was kept meanwhile. */
  private glideHome(from: CameraPose): void {
    // Reading owns its viewport fit; restore the ordinary layout at its current size.
    this.fitCamera();
    const { camera } = this;
    const limits = {
      min: camera.lowerRadiusLimit,
      max: camera.upperRadiusLimit,
      betaMin: camera.lowerBetaLimit,
      betaMax: camera.upperBetaLimit,
    };
    const { alpha, beta, radius } = from;
    this.cameraReturn = {
      from,
      to: cameraPose(camera),
      t: 0,
      at: { alpha, beta, radius },
      limits,
    };
    this.reachBack();
    applyCameraPose(camera, from);
  }
  /**
   * A talk is seen from nearer than the ordinary view may come. Held to that at once, the view
   * leapt back ten meters as the talk closed, and hung there before it set off.
   */
  private reachBack(): void {
    if (!this.cameraReturn?.limits) return;
    const { from, limits } = this.cameraReturn;
    // With room besides for a hand that draws it nearer or farther on the way. Where the way ends
    // is always within the ordinary limits.
    this.camera.lowerRadiusLimit = Math.min(limits.min ?? 0, from.radius) / 2;
    this.camera.upperRadiusLimit = Math.max(limits.max ?? Infinity, from.radius) * 1.5;
    this.camera.lowerBetaLimit = Math.min(limits.betaMin ?? 0, from.beta) * 0.7;
    this.camera.upperBetaLimit = Math.min(
      Math.max(limits.betaMax ?? Math.PI, from.beta) + 0.15,
      Math.max(from.beta, 1.5),
    );
  }
  /** Where the view was going back to after a talk, and within its ordinary limits again. */
  private finishCameraReturn(): void {
    if (!this.cameraReturn) return;
    this.takeHand();
    const { to, limits } = this.cameraReturn;
    this.cameraReturn = undefined;
    if (limits) {
      this.camera.lowerRadiusLimit = limits.min;
      this.camera.upperRadiusLimit = limits.max;
      this.camera.lowerBetaLimit = limits.betaMin;
      this.camera.upperBetaLimit = limits.betaMax;
    }
    applyCameraPose(this.camera, to);
  }
  /** Rotation buttons ease through a quarter of a turn step instead of jumping. */
  rotate(direction: number): void {
    this.yieldCamera();
    if (this.reducedMotion) this.camera.alpha += direction * 0.3;
    else this.pendingRotation += direction * 0.3;
  }
  /** Nearer or farther: at once under fingers that pinch, or gliding there for a button. */
  zoom(direction: number, glide = false): void {
    if (glide) this.yieldCamera();
    else this.finishCameraTransition();
    const home = this.cameraHome().radius;
    const limits = this.cameraReturn?.limits;
    const radius = Math.max(
      (limits ? limits.min : this.camera.lowerRadiusLimit) ?? 16,
      Math.min(
        (limits ? limits.max : this.camera.upperRadiusLimit) ?? 46,
        home + this.pendingZoom + direction * 3,
      ),
    );
    if (glide && !this.reducedMotion) this.pendingZoom = radius - home;
    else {
      this.pendingZoom = 0;
      this.camera.radius = radius;
    }
  }
  applySettings(settings: Settings): void {
    this.guidance = settings.guidance ?? 'full';
    this.showRoute();
    this.reducedMotion = settings.reducedMotion;
    if (this.reducedMotion) this.way = undefined;
    for (const activity of this.activities()) activity.settings?.(settings);
    if (this.reducedMotion) {
      this.poseTraveler(false, 0);
      this.ride(true);
      this.people.forEach((person) => {
        person.position.y = groundHeight(this.state.region, {
          x: person.position.x,
          z: person.position.z,
        });
      });
    }
    this.water?.quality(settings.quality === 'low');
    this.water?.tick(this.time, this.reducedMotion);
    this.stage.applySettings(settings);
    if (this.cover && this.coverQuality !== settings.quality) {
      this.coverQuality = settings.quality;
      this.cover.build(settings.quality);
    }
  }
  /** Every hull afloat rides the swell, each in its own time; `still`, they lie level on it. */
  private ride(still = false): void {
    const on = (hull: TransformNode, y: number, i: number, roll = ROLL) => {
      hull.position.y = y + (still ? 0 : Math.sin(this.time * 1.1 + i) * BOB);
      hull.rotation.z = still ? 0 : Math.sin(this.time * 0.7 + i) * roll;
    };
    this.boats.forEach((boat, i) => on(boat, hullRide(VILLAGE_WATER), i));
    if (this.mooredBoat) on(this.mooredBoat, mooredHeight(this.state.region), 3.3);
    // The broader hull rolls less, or the water would show over its boards.
    if (this.travelerBoat) on(this.player, this.travelerHeight(), 4.7, ROLL / TravelerBoat.BEAM);
  }
  private simulate(dt: number): void {
    // The bow swings on to its landing behind the landing's own page, which holds the world.
    if (!document.hidden) {
      this.comeAbout(dt);
      this.turnRound(dt);
    }
    if (!this.paused && !document.hidden) {
      this.time += dt;
      this.turnAway(dt);
      this.activity?.tick(dt, false);
      this.neighborhood?.tick(dt, this.position);
      this.road?.tick(dt, this.position, this.destination === 'neri');
      this.life?.tick(dt);
      this.connection?.tick(dt);
      this.galilee?.tick(dt);
      this.coveCompany?.tick(dt);
      // Nearby people glance at the traveler; conversations direct their own gaze.
      const head = new Vector3(this.position.x, this.player.position.y + 1.6, this.position.z);
      if (!this.conversationView?.active)
        for (const actor of [
          ...this.actors.values(),
          this.road?.conversationActor,
          this.coveCompany?.actor,
        ])
          actor?.lookAt(distance(this.position, actor.root.position) < 4.5 ? head : null);
      for (const [id, actor] of this.actors)
        if ((id !== 'amos' || !this.neighborhood) && !this.everyday?.owns(id))
          actor.tick(dt, this.reducedMotion);
      this.everyday?.tick(dt, this.position);
      this.wildlife?.tick(dt, this.travelerBoat ? undefined : this.position);
      const dx =
        Number(this.keys.has('d') || this.keys.has('arrowright')) -
        Number(this.keys.has('a') || this.keys.has('arrowleft'));
      const dz =
        Number(this.keys.has('w') || this.keys.has('arrowup')) -
        Number(this.keys.has('s') || this.keys.has('arrowdown'));
      const beforeMove = this.position;
      const runPace = this.runPace;
      let moving = false;
      let reached: string | undefined;
      let met: AbstractMesh | undefined;
      if ((dx || dz) && !this.seatedAction) {
        if (this.path.length) this.routeDots.forEach((dot) => dot.setEnabled(false));
        this.path = [];
        this.destination = undefined;
        this.dropPet();
        this.marker.setEnabled(false);
        const forward = new Vector3(-Math.cos(this.camera.alpha), 0, -Math.sin(this.camera.alpha));
        const right = new Vector3(forward.z, 0, -forward.x);
        const movement = forward
          .scale(dz)
          .add(right.scale(dx))
          .normalize()
          .scale(dt * ROWS * runPace * this.headway);
        const next = slideStep(this.grid, this.position, { x: movement.x, z: movement.z });
        if (distance(this.position, next) > 0.00001) {
          this.face(next, dt);
          if (this.hasWay) this.runOn(next, dt);
          else this.position = next;
          moving = true;
        } else if (this.hasWay) this.runOn(this.position, dt);
      } else if (this.path.length && !this.seatedAction) {
        let step = this.hasWay
          ? this.keepCourse(dt)
          : stepPath(
              this.position,
              this.path,
              dt *
                this.pace(dt) *
                runPace *
                this.headway *
                (this.destination === 'amos-waypoint' || this.destination === 'neri-meeting'
                  ? 0.44
                  : 1),
            );
        const who = this.greeting
          ? this.standing(this.greeting)
          : this.destinations.find((p) => p.id === this.destination && p.kind === 'person');
        if (who && metOnTheWay(this.grid, step.position, who, this.destinationAt))
          step = { ...step, path: [], arrived: true };
        if (step.facing) this.face(step.facing, dt);
        this.position = step.position;
        this.path = step.path;
        moving = step.moving;
        this.showRoute();
        if (step.arrived) {
          this.marker.setEnabled(false);
          const id = this.destination;
          this.destination = undefined;
          const target = this.destinations.find((p) => p.id === id);
          const end = target && walkEnd(this.position, target, this.destinationAt);
          if (target && end === 'met') {
            this.face(target);
            this.callbacks.interact(target.id);
          } else if (target && end === 'follow')
            // Someone who walked on while the traveler came is followed to where they stand
            // now, as a moving neighbour is in the classic game, rather than left behind.
            this.navigate(target.id);
          reached = this.petting;
          this.petting = undefined;
          met = this.greeting;
          this.greeting = undefined;
        }
      } else if (this.hasWay) this.runOn(this.position, dt);
      if (this.keys.has('q')) this.camera.alpha += dt * 0.8;
      this.player.position.set(this.position.x, this.travelerHeight(), this.position.z);
      const travelSpeed = dt > 0 ? distance(beforeMove, this.position) / dt : 0;
      this.setRun(
        tickRun(
          this.run ?? FRESH_RUN,
          dt,
          runPace > 1 && moving ? distance(beforeMove, this.position) : 0,
        ),
      );
      // Accepted work is cosmetic: once the traveler actually leaves, resume their
      // walk instead of carrying a stationary work pose along the route.
      if (travelSpeed > 0 && !this.seatedAction && this.actorPlayer.performing)
        this.actorPlayer.cancelAction();
      this.poseTraveler(moving && !this.paused, dt, travelSpeed);
      // Only now, with the walk over: started any sooner, the stoop would be cancelled above
      // as work the traveler was walking away from.
      if (reached) this.finishPet(reached);
      if (met) this.finishGreeting(met);
      const target = this.cameraTarget();
      // On its way home the view keeps to its path, and it is home that follows the traveler.
      const following = this.cameraReturn?.to.target ?? this.camera.target;
      if (this.reducedMotion) this.camera.target.copyFrom(target);
      else Vector3.LerpToRef(following, target, 1 - Math.exp(-dt * 3), following);
    }
  }
  private updateOcclusion(elapsed: number): void {
    // Dialogue frames both people; a crown can hide the speaker without hiding the traveler.
    const cameraPoint = this.camera.position,
      focus = this.player.position,
      participants =
        !this.travelerBoat && !this.workView?.active
          ? this.conversationView?.occlusionAnchors
          : undefined;
    this.wildlife?.clearSight(cameraPoint, participants);
    const targets = this.occluders.map((o) => {
      // Leaves low across the near corners of a dialogue shot fade as well, and so does a crown
      // or a house that hides the two only from the waist down.
      const blocks = participants
        ? participants.some((point) =>
            this.scenerySightline.blocks(
              o.meshes,
              cameraPoint,
              point,
              o.towers ? SEEN_WHOLE : undefined,
            ),
          ) ||
          (o.kind === 'foliage' &&
            this.scenerySightline.foreground(o.meshes, cameraPoint, participants, (mesh) =>
              this.camera.isInFrustum(mesh),
            ))
        : this.scenerySightline.blocks(o.meshes, cameraPoint, focus);
      // Live dialogue clears whatever stands in the shot altogether, a wall as well as leaves:
      // a sparse screen of dots over the speakers' faces reads as grime on the lens. Out of a
      // conversation architecture keeps its faint trace, so the traveler can tell it stands
      // there. Geometry, shadows and collision remain in place throughout the transition.
      return !blocks
        ? 1
        : participants
          ? 0
          : (o.kind === 'solid' ? 0.18 : 0.3) *
            this.scenerySightline.trace(o.meshes, cameraPoint, o.kind);
    });
    this.occluders.forEach((o, i) => {
      // What is built onto a house goes with it: left behind, an awning hung over the lane by
      // itself, and a door frame and an outside stair stood in the grass like a ruin.
      const house = ON_A_HOUSE.includes(o.asset) ? this.houseBehind(o.node) : -1;
      const target = Math.min(targets[i]!, targets[house] ?? 1);
      o.amount = this.reducedMotion
        ? target
        : o.amount + (target - o.amount) * (1 - Math.exp(-Math.min(elapsed, 0.1) * 8));
      for (const plugin of o.fade) plugin.fade = o.amount;
      // More gone than there: a wall settles at 0.18 and leaves at 0.3.
      const thin = o.amount < 0.6;
      if (thin !== this.fadedMeshes.has(o.meshes[0]!))
        for (const mesh of o.meshes)
          if (thin) this.fadedMeshes.add(mesh);
          else this.fadedMeshes.delete(mesh);
    });
  }
  /** Which of the occluders is the house a door frame, an awning or a stair is built onto. */
  private houseBehind(piece: TransformNode): number {
    let nearest = -1,
      reach = HOUSE_REACH;
    this.occluders.forEach(({ asset, node }, i) => {
      const away = Math.hypot(
        node.position.x - piece.position.x,
        node.position.z - piece.position.z,
      );
      if (!asset.startsWith('house') || away >= reach) return;
      nearest = i;
      reach = away;
    });
    return nearest;
  }
  private render(): void {
    const now = performance.now();
    // Menus and the welcome screen do not need a full-rate 3D render loop.
    if (
      document.hidden ||
      (this.paused &&
        (!this.conversationView?.animated || this.reducedMotion) &&
        // A turn not yet finished, a hull's or the traveler's, would go on in jerks.
        this.bow === undefined &&
        this.turning === undefined &&
        !this.cameraReturn &&
        !this.lookMoving &&
        !this.cadence.due(now))
    )
      return;
    this.fitCamera();
    const elapsed = this.lastRender ? (now - this.lastRender) / 1000 : 0;
    this.lastRender = now;
    this.cadence.rendered(now);
    this.workView?.tick(this.reducedMotion, Math.min(elapsed, 0.1));
    if (this.active && !this.paused && elapsed > 0 && this.keys.has('q')) {
      this.yieldCamera();
      this.pendingRotation = 0;
      this.resetting = false;
    }
    if (!this.paused) this.tickArrival(Math.min(elapsed, 0.1));
    // Camera commands keep their visible duration on slow frames. Foreground refreshes
    // already discard suspension time; collision-safe simulation retains its own cap below.
    if (this.cameraReturn) {
      this.takeHand();
      const r = this.cameraReturn;
      r.t = Math.min(1, r.t + elapsed / 0.7);
      const e = this.returned;
      this.camera.alpha = r.from.alpha + (r.to.alpha - r.from.alpha) * e;
      this.camera.beta = r.from.beta + (r.to.beta - r.from.beta) * e;
      this.camera.radius = r.from.radius + (r.to.radius - r.from.radius) * e;
      Vector3.LerpToRef(r.from.target, r.to.target, e, this.camera.target);
      const { alpha, beta, radius } = this.camera;
      r.at = { alpha, beta, radius };
      if (r.t >= 1) this.finishCameraReturn();
    }
    if (Math.abs(this.pendingRotation) > 0.0005) {
      const step = this.pendingRotation * (1 - Math.exp(-elapsed * 10));
      this.camera.alpha += step;
      this.pendingRotation -= step;
    } else if (this.resetting) {
      this.camera.alpha += this.pendingRotation;
      this.pendingRotation = 0;
      this.resetting = false;
    }
    if (this.pendingTilt || this.pendingZoom) {
      // The last hair's breadth is given whole, so a glide ends exactly where a jump would.
      const share =
        Math.abs(this.pendingTilt) < 0.0005 && Math.abs(this.pendingZoom) < 0.005
          ? 1
          : 1 - Math.exp(-elapsed * 10);
      const tilt = this.pendingTilt * share;
      const zoom = this.pendingZoom * share;
      this.camera.beta += tilt;
      this.drawBack(zoom);
      this.pendingTilt = share === 1 ? 0 : this.pendingTilt - tilt;
      this.pendingZoom = share === 1 ? 0 : this.pendingZoom - zoom;
    }
    if (this.active) this.conversationView?.tick(Math.min(elapsed, 0.1), this.reducedMotion);
    // Consume slow frames in collision-safe steps; discard only long suspension gaps.
    let remaining = Math.min(elapsed, 0.25);
    while (remaining > 0.00001) {
      const step = Math.min(remaining, 0.05);
      this.simulate(step);
      remaining -= step;
    }
    this.frameAboveHud(Math.min(elapsed, 0.1));
    if (!this.reducedMotion && !document.hidden) this.ride();
    if (this.reducedMotion) this.trail?.clear(this.position);
    else if (!this.paused)
      this.trail?.tick(this.position, this.player.rotation.y, Math.min(elapsed, 0.25));
    this.water?.tick(this.time, this.reducedMotion);
    this.fishingSpot?.tick(this.time, this.reducedMotion);
    this.butterflies?.tick(this.time, this.reducedMotion);
    for (const fire of this.fires ?? []) fire.tick(this.time, this.reducedMotion);
    for (const bees of this.bees ?? []) bees.tick(this.time, this.reducedMotion);
    this.water?.setRipples([
      ...this.hullRipples(),
      ...(this.fishingSpot ? [this.fishingSpot.ripple()] : []),
      // Ducks take whatever ripple slots the hulls leave.
      ...(this.wildlife?.ripples() ?? []),
    ]);
    this.actionFeedback?.tick(
      Math.min(elapsed, 0.1),
      this.active && !this.paused,
      this.reducedMotion,
    );
    for (const cut of this.cutaways)
      standCutaway(cut, this.camera.alpha, elapsed, this.reducedMotion);
    // Orbit, camera returns and following may have changed the camera this frame.
    // Resolve its position before probing, including instant reduced-motion turns.
    this.camera.getViewMatrix();
    this.updateOcclusion(elapsed);
    const companion = this.neighborhood?.position();
    if (companion)
      this.destinations = this.destinations.map((p) =>
        p.id === 'amos' ? { ...p, ...companion } : p,
      );
    if (this.activity)
      this.destinations = this.destinations.map((p) => {
        const at = this.activity.position(p.id);
        return at ? { ...p, ...at } : p;
      });
    const neri = this.road?.position();
    this.setData(
      'roadCompanion',
      neri
        ? JSON.stringify({
            ...neri,
            region: this.state.region,
            step: this.state.road.company.step,
            stage: this.state.road.company.stage,
          })
        : '',
    );
    if (neri)
      this.destinations = this.destinations.map((p) => (p.id === 'neri' ? { ...p, ...neri } : p));
    this.stage.setView(this.camera.target);
    this.stage.tick(Math.min(elapsed, 0.1), this.active && !this.paused);
    this.scene.render();
    const playback = this.actorPlayer.playback;
    this.setData('boatHeading', String(this.getBoatHeading() ?? ''));
    this.setData('actorPose', playback.clip);
    this.setData('actorFrame', playback.frame.toFixed(2));
    this.setData('actorHeading', String(this.playerModel?.rotation.y ?? Number.NaN));
    this.setData('actionMotion', this.seatedAction ? 'SitDown' : playback.action);
    if (this.following.due(performance.now(), () => this.eye())) this.publishFrame();
  }
  /** Publish the HUD now, so a pause shows the minimap where the traveler actually stopped. */
  flushFrame(): void {
    if (this.active && this.player) this.publishFrame();
  }
  /**
   * A word over an animal behind a house would hang on the roof, so one is shown only while
   * no scenery stands between the camera and the animal. Looked at a few times a second.
   */
  private callInSight(id: string, at: Vector3): boolean {
    const now = performance.now();
    let sight = this.callSight.get(id);
    if (!sight || now - sight.at > 300) {
      sight = {
        at: now,
        clear: clearSight(
          this.scene,
          this.camera.globalPosition,
          at,
          // Drawn scenery only: the undrawn targets of small effects hide nothing.
          // An open-work piece's undrawn box hides nothing behind its gaps.
          (mesh) =>
            mesh.isVisible &&
            !mesh.metadata?.clickbox &&
            !mesh.hasThinInstances &&
            Boolean(examinable(mesh)) &&
            !this.wildlife?.owner(mesh),
        ),
      };
      this.callSight.set(id, sight);
    }
    return sight.clear;
  }
  /** The box a set of world corners covers on the page, as "left top right bottom". */
  private pageBox(
    corners: readonly Vector3[],
    width: number,
    height: number,
    rect: DOMRect,
  ): string {
    const page = corners.map((corner) => {
      const at = Vector3.Project(
        corner,
        Matrix.Identity(),
        this.scene.getTransformMatrix(),
        this.camera.viewport.toGlobal(width, height),
      );
      return [rect.left + (at.x / width) * rect.width, rect.top + (at.y / height) * rect.height];
    });
    const xs = page.map(([x]) => x!),
      ys = page.map(([, y]) => y!);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
      .map((v) => v.toFixed(1))
      .join(' ');
  }
  /** Where the camera stands, what it looks at and how the page frames it. */
  private eye(): number[] {
    const { globalPosition: at, target, targetScreenOffset: offset } = this.camera;
    return [at.x, at.y, at.z, target.x, target.y, target.z, offset.x, offset.y];
  }
  /** Hand the HUD this frame's position, labels and heading, as often as `following` says. */
  private publishFrame(): void {
    const began = performance.now();
    const width = this.engine.getRenderWidth(),
      height = this.engine.getRenderHeight();
    const rect = this.canvas.getBoundingClientRect();
    // Amos waiting on the meeting place is the meeting place: its name would only cover him,
    // and coming to him there is the same arrival.
    const amos = this.neighborhood?.position();
    const labels = this.destinations.map((p) => {
      const hull =
        p.id === 'board-' + this.state.region && this.mooredBoat?.isEnabled()
          ? this.mooredBoat.getAbsolutePosition()
          : undefined;
      // Keep the standing name clearance above the seated head of whoever was walked to a bench.
      const sitter =
        p.id === 'neri' && this.state.road.company.stage === 'complete'
          ? this.road?.conversationActor
          : p.id === 'amos' && this.state.campaign.walk.stage === 'complete'
            ? this.actors.get('amos')
            : undefined;
      const seatedHead = sitter?.root.isEnabled()
        ? sitter.model.socket('head').getAbsolutePosition()
        : undefined;
      // A thing has its name over itself, not over the spot it is reached from: a basket on its
      // shelf, or a reed bank the boat stops short of.
      const landmark =
        !seatedHead && !hull && p.kind !== 'person'
          ? (this.labelSpot(p) ?? this.landmarkTop(p.id))
          : undefined;
      const anchor = seatedHead ?? hull;
      const ground = groundHeight(this.state.region, landmark ?? p);
      // A thing lying low, a cloth or a brace on the floor, carries its name just over itself.
      const low = landmark?.top;
      const project = (y: number) =>
        Vector3.Project(
          new Vector3(anchor?.x ?? landmark?.x ?? p.x, y, anchor?.z ?? landmark?.z ?? p.z),
          Matrix.Identity(),
          this.scene.getTransformMatrix(),
          this.camera.viewport.toGlobal(width, height),
        );
      // A person standing on the ground: where the feet are, for a name with no room above.
      const feet = p.kind === 'person' && !anchor ? project(ground) : undefined;
      const foot = landmark?.foot === undefined ? undefined : project(landmark.foot);
      const v = project(
        low !== undefined
          ? Math.min(ground + 1.9, low + 0.3)
          : (anchor?.y ?? ground) + (seatedHead ? 0.78 : p.kind === 'person' ? 2.18 : 1.9),
      );
      return {
        id: p.id,
        x: this.layout
          ? Math.max(95, Math.min(rect.width - 95, (v.x / width) * rect.width))
          : (v.x / width) * rect.width,
        y: (v.y / height) * rect.height,
        ...(feet && feet.z > 0 && feet.z < 1 ? { feet: (feet.y / height) * rect.height } : {}),
        ...(foot && foot.z > 0 && foot.z < 1 ? { foot: (foot.y / height) * rect.height } : {}),
        visible:
          v.z > 0 &&
          v.z < 1 &&
          v.x > 0 &&
          v.x < width &&
          v.y > 0 &&
          v.y < height &&
          (this.guidance === 'full' ||
            distance(p, this.position) < 5 ||
            p.id === this.destination) &&
          !(p.id === 'amos-waypoint' && amos && distance(amos, p) <= 0.3),
      };
    });
    const head = Vector3.Project(
      new Vector3(this.player.position.x, this.player.position.y + 2.18, this.player.position.z),
      Matrix.Identity(),
      this.scene.getTransformMatrix(),
      this.camera.viewport.toGlobal(width, height),
    );
    const feet = Vector3.Project(
      this.player.position,
      Matrix.Identity(),
      this.scene.getTransformMatrix(),
      this.camera.viewport.toGlobal(width, height),
    );
    this.callbacks.creatures?.(this.wildlife?.positions() ?? []);
    if (this.reply && (this.reply.until < performance.now() || !this.reply.mesh.isEnabled()))
      this.reply = undefined;
    const answer = this.reply && this.standing(this.reply.mesh);
    this.callbacks.calls?.(
      stackCalls(
        [
          // A greeted neighbor's answer stands over their head as an animal's word does.
          ...(this.reply && answer
            ? [
                {
                  id: 'greeting',
                  text: this.reply.text,
                  key: this.reply.key,
                  at: new Vector3(answer.x, answer.top + 0.3, answer.z),
                  level: 0,
                  near: true,
                },
              ]
            : []),
          ...(this.wildlife?.calls(this.position) ?? []).map((call) => ({ ...call, near: false })),
        ].flatMap(({ id, text, key, at, level, near }) => {
          const v = Vector3.Project(
            at,
            Matrix.Identity(),
            this.scene.getTransformMatrix(),
            this.camera.viewport.toGlobal(width, height),
          );
          const onScreen = v.z > 0 && v.z < 1 && v.x > 0 && v.x < width && v.y > 0 && v.y < height;
          return onScreen && (near || this.callInSight(id, at))
            ? [
                {
                  id,
                  text,
                  key,
                  level,
                  x: (v.x / width) * rect.width,
                  y: (v.y / height) * rect.height,
                },
              ]
            : [];
        }),
      ),
    );
    const animal = this.wildlife?.nearest(this.position);
    if (animal) {
      const at = Vector3.Project(
        animal.middle,
        Matrix.Identity(),
        this.scene.getTransformMatrix(),
        this.camera.viewport.toGlobal(width, height),
      );
      // Where the nearest animal is on the page, so a browser check can point at it.
      this.setData(
        'nearestAnimal',
        `${animal.asset} ${(rect.left + (at.x / width) * rect.width).toFixed(1)} ${(rect.top + (at.y / height) * rect.height).toFixed(1)}`,
      );
    } else this.setData('nearestAnimal', '');
    const butterfly = this.butterflies?.targets.reduce<Vector3 | undefined>(
      (best, target) =>
        !best ||
        Vector3.DistanceSquared(target.position, this.player.position) <
          Vector3.DistanceSquared(best, this.player.position)
          ? target.position
          : best,
      undefined,
    );
    if (butterfly) {
      const at = Vector3.Project(
        butterfly,
        Matrix.Identity(),
        this.scene.getTransformMatrix(),
        this.camera.viewport.toGlobal(width, height),
      );
      // How many butterflies the region has, and where the nearest is on the page.
      this.setData(
        'butterflies',
        `${this.butterflies!.count} ${(rect.left + (at.x / width) * rect.width).toFixed(1)} ${(rect.top + (at.y / height) * rect.height).toFixed(1)}`,
      );
    } else this.setData('butterflies', '0');
    // Where the nearest shrub and flowers are on the page, of those no butterfly flies over.
    this.setData(
      'plants',
      (['shrub', 'flowers'] as const)
        .flatMap((id) => {
          const middle = this.cover?.nearest(id, this.position, this.butterflies?.homes);
          if (!middle) return [];
          const at = Vector3.Project(
            middle,
            Matrix.Identity(),
            this.scene.getTransformMatrix(),
            this.camera.viewport.toGlobal(width, height),
          );
          return `${id} ${(rect.left + (at.x / width) * rect.width).toFixed(1)} ${(rect.top + (at.y / height) * rect.height).toFixed(1)}`;
        })
        .join(' '),
    );
    // What birds are on the wing, and where the one nearest the middle of the view is on the page.
    let bird = '';
    let off = Infinity;
    for (const target of this.stage.atmosphere.birdTargets) {
      const at = Vector3.Project(
        target.position,
        Matrix.Identity(),
        this.scene.getTransformMatrix(),
        this.camera.viewport.toGlobal(width, height),
      );
      const from = Math.hypot(at.x - width / 2, at.y - height / 2);
      if (at.z < 0 || at.z > 1 || from >= off) continue;
      off = from;
      bird = `${target.metadata.examine} ${(rect.left + (at.x / width) * rect.width).toFixed(1)} ${(rect.top + (at.y / height) * rect.height).toFixed(1)}`;
    }
    this.setData('bird', bird);
    // How many bees the region has, and where the first of them is in the world just now.
    const swarm = this.bees?.[0];
    this.setData(
      'bees',
      swarm
        ? `${this.bees!.reduce((n, b) => n + b.count, 0)} ${swarm.matrices[12]!.toFixed(2)} ${swarm.matrices[13]!.toFixed(2)} ${swarm.matrices[14]!.toFixed(2)}`
        : '0',
    );
    const sown = this.fields.find((field) => field.target);
    if (sown) {
      const at = Vector3.Project(
        sown.target!.position,
        Matrix.Identity(),
        this.scene.getTransformMatrix(),
        this.camera.viewport.toGlobal(width, height),
      );
      // What stands in the region's field, and where the middle of it is on the page.
      this.setData(
        'field',
        `${sown.field.crop} ${(rect.left + (at.x / width) * rect.width).toFixed(1)} ${(rect.top + (at.y / height) * rect.height).toFixed(1)}`,
      );
    } else this.setData('field', '');
    const frame = this.openWork[0];
    if (frame) {
      // It stands still, so its frame is measured once.
      if (!frame.corners) {
        const { min, max } = frame.node.getHierarchyBoundingVectors(true);
        frame.corners = [0, 1, 2, 3, 4, 5, 6, 7].map(
          (i) => new Vector3(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z),
        );
      }
      // The first open-work piece of scenery, and the box its frame covers on the page.
      this.setData(
        'openWork',
        `${frame.asset} ${this.pageBox(frame.corners, width, height, rect)}`,
      );
    } else this.setData('openWork', '');
    // The resting story prop nearest the traveler, and the box it covers on the page.
    let resting: AbstractMesh | undefined;
    let least = Infinity;
    for (const mesh of this.dormant) {
      if (!mesh.isEnabled()) continue;
      const { x, z } = mesh.getBoundingInfo().boundingBox.centerWorld;
      const d = Math.hypot(x - this.position.x, z - this.position.z);
      if (d < least) [resting, least] = [mesh, d];
    }
    this.setData(
      'dormant',
      resting
        ? `${resting.metadata.interactionId} ${this.pageBox(resting.getBoundingInfo().boundingBox.vectorsWorld, width, height, rect)}`
        : '',
    );
    const laid = this.floors[0];
    if (laid) {
      const at = Vector3.Project(
        laid.mark,
        Matrix.Identity(),
        this.scene.getTransformMatrix(),
        this.camera.viewport.toGlobal(width, height),
      );
      // The region's threshing floor, and where a clear spot on it is on the page.
      this.setData(
        'floor',
        `${laid.floor.kind} ${(rect.left + (at.x / width) * rect.width).toFixed(1)} ${(rect.top + (at.y / height) * rect.height).toFixed(1)}`,
      );
    } else this.setData('floor', '');
    if (this.figureCount !== this.scene.meshes.length) {
      this.figureCount = this.scene.meshes.length;
      const seen = new Set<string>();
      this.figures = this.scene.meshes.filter((mesh) => {
        const { assetId, placement } = (mesh.metadata ?? {}) as Record<string, unknown>;
        if (!isActorAsset(String(assetId)) || typeof placement !== 'string') return false;
        if (placement === 'traveler' || seen.has(placement) || !mesh.getTotalVertices())
          return false;
        seen.add(placement);
        return true;
      });
    }
    // In the classic radar every person is a yellow dot. Those with business for the traveler
    // have a marker of their own; everyone else in sight of the village gets the dot.
    this.callbacks.people?.(
      this.figures
        .filter(
          (mesh) =>
            mesh.isEnabled() && (!mesh.metadata.interactionId || mesh.metadata.dormant === true),
        )
        .map((mesh) => {
          const { x, z } = this.standing(mesh);
          return { x, z };
        }),
    );
    // The nearest unnamed neighbor who would answer a greeting, and the middle of them on the page.
    const neighbor = this.figures
      .filter((mesh) => this.bystander(mesh))
      .map((mesh) => ({ mesh, at: this.standing(mesh) }))
      .sort((a, b) => distance(a.at, this.position) - distance(b.at, this.position))[0];
    if (neighbor) {
      const middle = Vector3.Project(
        neighbor.mesh.getBoundingInfo().boundingBox.centerWorld,
        Matrix.Identity(),
        this.scene.getTransformMatrix(),
        this.camera.viewport.toGlobal(width, height),
      );
      this.setData(
        'bystander',
        `${(neighbor.mesh.metadata as { placement: string }).placement} ${(rect.left + (middle.x / width) * rect.width).toFixed(1)} ${(rect.top + (middle.y / height) * rect.height).toFixed(1)}`,
      );
    } else this.setData('bystander', '');
    // Where the traveler stands on the page, head and feet, for a layout that must not cover them.
    this.setData(
      'traveler',
      head.z > 0 && head.z < 1 && feet.z > 0 && feet.z < 1
        ? `${(rect.left + (feet.x / width) * rect.width).toFixed(1)} ${(rect.top + (head.y / height) * rect.height).toFixed(1)} ${(rect.top + (feet.y / height) * rect.height).toFixed(1)}`
        : '',
    );
    this.callbacks.frame(
      this.position,
      labels,
      this.camera.alpha,
      this.nearest()?.id ?? null,
      this.destination,
      this.path.at(-1),
      head.z > 0 && head.z < 1
        ? {
            x: (head.x / width) * rect.width,
            y: (head.y / height) * rect.height,
            feet: feet.z > 0 && feet.z < 1 ? (feet.y / height) * rect.height : undefined,
          }
        : undefined,
    );
    this.following.followed(began, performance.now(), this.eye());
  }
  activate(): void {
    this.active = true;
    this.camera.attachControl(this.canvas, true);
    this.lastRender = performance.now();
  }
  deactivate(): void {
    this.active = false;
    this.setPaused(true);
    this.camera.detachControl();
  }
  renderFrame(): void {
    this.render();
  }
  /**
   * A story's prop that stands in the world before or after its story is scenery for the time
   * being. It took every click meant for it and did nothing with one: no walk, no hover and
   * no Choose Option. Unpickable, the ground under it is walked to like any other, and it
   * answers Examine as the thing it is.
   */
  private restDormant(): void {
    const live = new Set(this.destinations.map((p) => p.id));
    this.dormant = [];
    for (const mesh of this.scene.meshes) {
      const metadata = mesh.metadata as { interactionId?: unknown; dormant?: boolean } | null;
      if (typeof metadata?.interactionId !== 'string') continue;
      const dormant = !live.has(metadata.interactionId);
      // Those that are drawn, for a browser check to point at.
      if (dormant && mesh.getTotalVertices() && mesh.visibility > 0) this.dormant.push(mesh);
      if (dormant === !!metadata.dormant) continue;
      metadata.dormant = dormant;
      mesh.isPickable = !dormant;
    }
  }
  refreshFrame(resetClock = true): void {
    if (resetClock) this.lastRender = 0;
    this.cadence.invalidate();
  }
  update(state: GameState): void {
    this.state = structuredClone(state);
    this.destinations = activeInteractables(state);
    this.activity?.update(state);
    this.restDormant();
    this.solids = [
      ...(this.layout ? layoutObstacles(state) : [...obstacles, ...storedJarObstacles(state)]),
      ...passageObstacles(state),
    ];
    if (this.layout)
      this.grid = new WalkGrid(
        this.solids,
        this.layout.terrain,
        this.layout.bounds.min,
        this.layout.bounds.max,
      );
    if (!this.layout) this.grid = new WalkGrid(this.solids, isLand);
    for (const activity of this.activities())
      if (activity !== this.activity) activity.update?.(state);
    this.people.get('joel')?.setEnabled(state.road.chapter.stage === 'complete');
    this.mooredBoat?.setEnabled(
      state.road.chapter.stage === 'complete' && state.lake.boat.berth === state.region,
    );
    // Newly placed furniture may cover an old standing point; keep an escape route.
    if (this.player && !this.grid.walkable(this.position)) {
      const site = this.destinations.find((p) => p.id === 'rest-' + state.galilee.shelter.site);
      this.setPosition(clearancePosition(this.grid, this.position, site), true);
    }
    // Cancel approaches when an actor departs or a carried object disappears.
    if (this.destination && !this.destinations.some((p) => p.id === this.destination)) this.stop();
  }
  setWorkFocus(target?: WorkTarget, preview?: ScreenPreview): void {
    if (target) this.conversationView?.clear();
    // Work owns the next frame; retain the ordinary destination for its bookmark.
    if (target) this.finishCameraReturn();
    // A new Work frame replaces old camera motion; live same-target updates retain input.
    if (target && target.id !== this.workView?.id) this.stopCameraMotion();
    // Work close restores its bookmark; a step started inside Work ends at that handoff.
    if (!target && this.workView?.active) this.stopCameraMotion();
    if (target) this.stop();
    const leaving =
      !target && this.workView?.active && !this.reducedMotion ? this.workView.view : undefined;
    this.workView?.select(target, this.state, preview);
    if (leaving) this.glideHome(leaving);
    this.canvas.dataset.workTarget = target?.id ?? '';
    this.canvas.dataset.workPreview = preview ? String(preview.direction) : '';
  }
  setWorkBounds(rect?: WorkRect): void {
    this.workView?.setBounds(rect);
  }
  /** A close look at a place opened, laid itself out again, or closed. */
  setCloseLook(id?: string, rect?: ScreenRect): void {
    this.closeLook = rect && { id, rect };
    this.lookMoving = true;
  }
  setConversation(id?: string, rect?: ScreenRect, paused = false): void {
    if (!id || this.travelerBoat) {
      if (this.conversationView?.active && !this.reducedMotion) {
        // Restore the exact bookmark, then glide there from the conversation framing.
        const from = cameraPose(this.camera);
        const actor = this.conversationView.partner;
        const turned = actor?.root.rotation.y;
        this.conversationView.clear();
        // Put back exactly as they stood, they would spin round in a single frame.
        if (actor && turned !== undefined && !actor.root.isDisposed()) {
          this.leaving = { actor, to: actor.root.rotation.y, at: turned };
          actor.root.rotation.y = turned;
        }
        this.glideHome(from);
      } else {
        this.conversationView?.clear();
        this.fitCamera();
      }
      return;
    }
    // Someone else spoken to on the way back: the view still goes home afterwards to where it was
    // before the first, not to wherever along the way it was then.
    this.finishCameraReturn();
    this.finishCameraGlide();
    const actor =
      id === 'neri'
        ? this.road?.conversationActor
        : (this.actors.get(id) ?? this.activity?.conversationActor(id));
    const anchor = actor ? conversationAnchor(actor) : undefined;
    if (!actor || !anchor || distance(this.position, anchor) > 4.5) {
      this.conversationView?.clear();
      return;
    }
    // The conversation turns both people itself, and leaves the traveler facing who they spoke to.
    const facing = this.turning;
    this.turning = undefined;
    // With their arms full they are not turned there, so they are round before it opens.
    if (facing !== undefined && ['Carry', 'MatCarry'].includes(this.actorPlayer.playback.clip))
      this.playerModel.rotation.y = facing;
    // Spoken to again before they are back as they stood, that is still where they go back to.
    const stood = this.leaving?.actor === actor ? this.leaving.to : undefined;
    if (stood !== undefined) this.leaving = undefined;
    else this.turnAway(Infinity);
    this.conversationView?.select(id, actor, this.actorPlayer, rect, { facing, stood });
    this.conversationView?.setPaused(paused);
  }
  frameWork(): void {
    if (this.workView?.active) this.stopCameraMotion();
    this.workView?.frame();
  }
  getCompanionPosition(): Point | undefined {
    return this.neighborhood?.position();
  }
  getRoadCompanionPosition(): Point | undefined {
    return this.road?.position();
  }
  /** A burst of sparks over the traveler when a story completes. */
  fireworks(): void {
    this.stage.atmosphere.fireworks(this.player.position.add(new Vector3(0, 1.9, 0)));
  }
  /** A cosmetic emote: the traveler stops, then plays the gesture once. */
  emote(clip: ActorClip): boolean {
    if (this.paused || this.seatedAction || this.travelerBoat) return false;
    this.stop();
    this.conversationView?.clear();
    this.actorPlayer.playOnce(clip);
    if (this.reducedMotion) this.poseTraveler(false, 0);
    return true;
  }
  /** Whether the traveler has first to walk to it, to be told of as `seated`. */
  performInteraction(motion?: ActionMotion, target?: string): boolean {
    if (motion !== 'SitDown') this.clearSeatedAction();
    this.conversationView?.clear();
    if (!motion) this.activity?.perform();
    else {
      const place = this.destinations.find((p) => p.id === target);
      if (motion === 'SitDown' && place && !this.reducedMotion) {
        this.stop();
        this.actorPlayer.cancelAction();
        this.seatedAction = benchMotion(this.position, place, this.playerModel.rotation.y);
        return true;
      }
      if (place) {
        this.actionFeedback?.play(
          motion,
          place,
          groundHeight(this.state.region, place),
          this.reducedMotion,
        );
        this.face(place);
        this.actors.get(place.id)?.face(this.position);
      }
      this.actorPlayer.playOnce(motion);
      if (this.reducedMotion) this.poseTraveler(false, 0);
    }
    return false;
  }
  dispose(): void {
    this.interactionFeedback?.dispose();
    this.actionFeedback?.dispose();
    this.water?.dispose();
    this.conversationView?.dispose();
    this.workView?.dispose();
    this.deactivate();
    this.cleanup.forEach((fn) => fn());
    for (const activity of this.activities()) activity.dispose?.();
    this.cover?.dispose();
    this.butterflies?.dispose();
    for (const fire of this.fires ?? []) fire.dispose();
    this.fires = undefined;
    for (const bees of this.bees ?? []) bees.dispose();
    this.bees = undefined;
    this.library.dispose();
    this.stage.dispose();
    this.scene.dispose();
  }
}
