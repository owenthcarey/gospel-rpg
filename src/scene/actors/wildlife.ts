import type { AnimationGroup } from '@babylonjs/core/Animations/animationGroup';
import type { Observer } from '@babylonjs/core/Misc/observable';
import type { Scene } from '@babylonjs/core/scene';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { CreatureAsset, CreatureClip } from '../../content/assets';
import {
  CREATURE_CALLS,
  CREATURE_KINDS,
  regionWildlife,
  type CreaturePlacement,
  type Water,
} from '../../content/wildlife';
import type { ExplorationRegion } from '../../game/campaign/types';
import type { Obstacle } from '../../game/pathfinding';
import { angleDelta } from '../../game/presence';
import type { Point, Settings } from '../../game/types';
import {
  CALL,
  callAt,
  callLevel,
  clearWalk,
  givesWay,
  keepApart,
  roundAbout,
  standOff,
  newCompanion,
  newCreature,
  newFlight,
  stepAside,
  stepCompanion,
  stepCreature,
  stepFlight,
  strides,
  type Companion,
  type Flight,
  type CreatureState,
  type CreatureTraits,
} from '../../game/wildlife';
import type { AssetLibrary, Model } from '../assets';

/** Seconds a pose takes to settle into the next clip, unless its kind says otherwise. */
const BLEND = 0.22;
const CLIP_OF = { idle: 'Idle', graze: 'Graze', walk: 'Walk' } as const;

interface Creature {
  placement: CreaturePlacement;
  traits: CreatureTraits;
  state: CreatureState;
  model: Model;
  clips: Map<CreatureClip, AnimationGroup>;
  clip: CreatureClip;
  /** Seconds into the current clip. */
  elapsed: number;
  /** The pose the last clip left behind, fading out over BLEND seconds. */
  previous: { node: TransformNode; position: Vector3; rotation: Quaternion }[];
  blend: number;
  /** Seconds this animal takes over a change of clip. */
  settle: number;
  /** Open ground for a walker, open water for a swimmer, clear of its neighbours. */
  walkable: (p: Point) => boolean;
  /** The same ground or water with nobody on it. */
  open: (p: Point) => boolean;
  /** Every other animal on the ground: where it is now and how near it may be come. */
  neighbours: () => (Point & { gap: number })[];
  ground: (x: number, z: number) => number;
  /** How far it is drawn from its place, to keep its nose and tail out of the walls. */
  off: Point;
  /** Seconds it will still stand quietly for the traveler's hand. */
  calm: number;
  /** A dog's interest in the traveler. */
  companion?: Companion;
  /** A gull's height and lean. */
  flight?: Flight;
  /** Meters across at its own size, wings spread: what a near camera would blow up. */
  span: number;
  /** A word it was moved to say just now, and the clock time it stays up until. */
  said?: { text: string; until: number };
  /** How many times it has taken fright, which tells one alarm from the next. */
  frights: number;
}

/**
 * The region's animals. Cosmetic and unsaved: positions restart from their places on every
 * visit, Reduce motion holds them still, and nothing here blocks or grants anything.
 */
/** Meters within which another animal is taken to be standing in a planned way. */
const NEARBY = 3;
/** How many times a region's animals have been set out, so no two visits share a call. */
let visits = 0;
/** How much ground an animal's body takes up, as a radius. */
const room = (c: Pick<Creature, 'placement'>): number =>
  CREATURE_KINDS[c.placement.asset].shadow[0] * (c.placement.scale ?? 1) * 1.3;
/** Meters across a standing person, robe and all. */
const PERSON = 0.8;

/**
 * The most of the view's shorter side a bird in flight may span. A gull at the usual distance
 * spans about 4%, and keeps its size; a camera brought low over a landing would otherwise meet
 * one wing to wing, at nearly a third of the view.
 */
export const FLIGHT_SPAN = 0.06;
/**
 * How far to draw a bird in flight below its own size so it spans no more than FLIGHT_SPAN of
 * the view: 1 when it is already that small, less the nearer it passes. `focal` is the
 * camera's focal length in pixels.
 */
export function flightScale(span: number, depth: number, focal: number, shorter: number): number {
  if (!(span > 0) || !(focal > 0)) return 1;
  return Math.min(1, (FLIGHT_SPAN * shorter * Math.max(0, depth)) / (focal * span));
}

export class WildlifeActivity {
  private creatures: Creature[] = [];
  /** Each animal's meshes, so asking whose a mesh is costs one lookup. */
  private meshes = new Map<unknown, Creature>();
  private still = false;
  private framing?: { scene: Scene; observer: Observer<Scene> };
  /** Seconds the animals have been about, which times their calls. */
  private clock = 0;
  /** Where people are standing as this step is taken. */
  private people: readonly Point[] = [];
  /** Everything an animal must not have its head in, people included, as this step is taken. */
  private things: readonly Obstacle[] = [];
  private readonly visit = ++visits;
  constructor(
    library: AssetLibrary,
    region: ExplorationRegion,
    walkable: (p: Point) => boolean,
    ground: (x: number, z: number) => number,
    shadow?: (root: TransformNode, radius: number, length: number) => void,
    water?: Water,
    /** A way round obstacles for an animal that follows; empty when there is none. */
    private route: (from: Point, to: Point) => Point[] = () => [],
    /** The solid things about the region, as they stand now. */
    private solids: () => readonly Obstacle[] = () => [],
    /** Everyone about but the traveler, wherever they are now. */
    private folk: () => readonly Point[] = () => [],
  ) {
    this.lookRound();
    for (const placement of regionWildlife(region)) {
      const kind = CREATURE_KINDS[placement.asset];
      if (kind.swims && !water) continue;
      const scale = placement.scale ?? 1;
      const traits: CreatureTraits = {
        home: { x: placement.x, z: placement.z },
        roam: placement.roam,
        // Young animals take shorter steps at the same unhurried rhythm.
        speed: kind.speed * (0.55 + 0.45 * scale),
        shy: kind.shy,
        appetite: kind.appetite,
        grazeTime: 4,
        ...(kind.patience ? { patience: kind.patience } : {}),
        ...(kind.turn ? { turn: kind.turn } : {}),
      };
      const state = newCreature(placement.id, traits);
      if (placement.heading !== undefined) state.heading = placement.heading;
      const model = library.instantiate(placement.asset, 'wildlife-' + placement.id);
      let span = 0;
      if (kind.flies) {
        const { min, max } = model.root.getHierarchyBoundingVectors(true);
        span = Math.max(max.x - min.x, max.y - min.y, max.z - min.z);
      }
      model.root.scaling.setAll(scale);
      const clips = new Map<CreatureClip, AnimationGroup>();
      for (const group of model.animations)
        clips.set(group.name.split(':').at(-1) as CreatureClip, group);
      const creature: Creature = {
        placement,
        traits,
        state,
        model,
        clips,
        clip: 'Idle',
        elapsed: 0,
        previous: [],
        blend: kind.settle ?? BLEND,
        settle: kind.settle ?? BLEND,
        walkable,
        open: walkable,
        neighbours: () => [],
        ground: kind.swims ? () => water!.level : ground,
        off: { x: 0, z: 0 },
        calm: 0,
        frights: 0,
        span: span * scale,
        ...(kind.follows ? { companion: newCompanion() } : {}),
        ...(kind.flies ? { flight: newFlight(state) } : {}),
      };
      if (creature.flight) creature.ground = () => creature.flight!.height;
      // Asked many times a frame, so the list is made once and reads where each one is now.
      let neighbours: (Point & { gap: number })[] | undefined;
      const animals = () =>
        (neighbours ??= this.creatures
          // A bird overhead is in nobody's way.
          .filter((other) => other !== creature && !other.flight)
          .map((other) => ({
            get x() {
              return other.state.x;
            },
            get z() {
              return other.state.z;
            },
            gap: room(creature) + room(other),
          })));
      creature.neighbours = () => [...animals(), ...this.peopleRound(creature)];
      creature.open = kind.swims ? water!.open : walkable;
      creature.walkable = keepApart(creature.open, () => creature.state, creature.neighbours);
      // Each animal starts somewhere different in its idle loop.
      creature.elapsed = (creature.state.seed % 320) / 100;
      // A bird looks down for exactly one turn of its own, shorter clip.
      const scan = clips.get('Graze');
      if (kind.flies && scan)
        traits.grazeTime =
          (scan.to - scan.from) / (scan.targetedAnimations[0]?.animation.framePerSecond ?? 30);
      this.creatures.push(creature);
      for (const mesh of model.root.getChildMeshes()) this.meshes.set(mesh, creature);
      if (!kind.swims && !kind.flies) shadow?.(model.root, kind.shadow[0] * scale, kind.shadow[1]);
      this.pose(creature, 0);
    }
    const flier = this.creatures.find((c) => c.flight);
    if (flier) {
      const scene = flier.model.root.getScene();
      // Posed for the view each frame draws, as the flock is, so it holds while the world waits.
      this.framing = {
        scene,
        observer: scene.onBeforeRenderObservable.add(() => this.keepFlightSmall(scene)),
      };
    }
  }
  private keepFlightSmall(scene: Scene): void {
    const camera = scene.activeCamera;
    if (!camera) return;
    const view = camera.getViewMatrix().m;
    const projection = camera.getProjectionMatrix().m;
    const engine = scene.getEngine();
    const width = engine.getRenderWidth(true),
      height = engine.getRenderHeight(true);
    const focal = (height * Math.abs(projection[5]!)) / 2;
    const sign = scene.useRightHandedSystem ? -1 : 1;
    for (const c of this.creatures) {
      if (!c.flight) continue;
      const { x, y, z } = c.model.root.position;
      const depth = (x * view[2]! + y * view[6]! + z * view[10]! + view[14]!) * sign;
      c.model.root.scaling.setAll(
        (c.placement.scale ?? 1) * flightScale(c.span, depth, focal, Math.min(width, height)),
      );
    }
  }
  private lookRound(): void {
    this.people = this.folk();
    this.things = [
      ...this.solids(),
      ...this.people.map(({ x, z }) => ({ x, z, width: PERSON, depth: PERSON })),
    ];
  }
  /** Everyone standing about, and how near this animal's middle may come to them. */
  private peopleRound(c: Creature): (Point & { gap: number })[] {
    return this.people.map(({ x, z }) => ({ x, z, gap: room(c) + PERSON / 2 }));
  }
  get count(): number {
    return this.creatures.length;
  }
  /**
   * A found way, bent round the animals standing on it: any that never leaves its place,
   * and whoever else is close by as the way is planned. Without the second, a dog and a
   * sheep that meet nose to nose, each in the other's way home, would stand there for good.
   */
  private wayRound(c: Creature, from: Point, path: Point[]): Point[] {
    if (!path.length) return path;
    const standing = this.creatures
      .filter(
        (other) =>
          other !== c &&
          !other.flight &&
          (other.placement.roam === 0 ||
            Math.hypot(other.state.x - from.x, other.state.z - from.z) < NEARBY),
      )
      .map((other) => ({ x: other.state.x, z: other.state.z, gap: room(c) + room(other) }))
      .concat(this.peopleRound(c));
    // Checked along the line alone, and as finely as a step is taken: the way past a
    // tethered animal may be no wider than a dog, and a coarser look would miss a wall's corner.
    return standing.length
      ? roundAbout(from, path, standing, (a, b) => clearWalk(a, b, c.open, 0.03))
      : path;
  }
  /**
   * Reduce motion holds every animal where it is, and a bird held still in mid-air looks
   * broken, so one on the wing is not there at all: undrawn, off the minimap, unanswering.
   */
  private gone(c: Creature): boolean {
    return this.still && !!c.flight;
  }
  /** Where every animal stands now, for the minimap's yellow dots. */
  positions(): Point[] {
    return this.creatures.filter((c) => !this.gone(c)).map((c) => ({ x: c.state.x, z: c.state.z }));
  }
  /** The animal standing nearest a point and the middle of its body, for checking Examine. */
  nearest(to: Point): { id: string; asset: CreatureAsset; middle: Vector3 } | undefined {
    let best: Creature | undefined;
    const far = (c: Creature) => Math.hypot(c.state.x - to.x, c.state.z - to.z);
    for (const c of this.creatures) if (!this.gone(c) && (!best || far(c) < far(best))) best = c;
    if (!best) return undefined;
    const { asset, id, scale = 1 } = best.placement;
    const middle = best.model.root.position.clone();
    middle.y += CREATURE_KINDS[asset].middle * scale;
    return { id, asset, middle };
  }
  /** Which animal a picked mesh belongs to, if any. */
  owner(mesh: unknown): { id: string; asset: CreatureAsset } | undefined {
    const found = this.meshes.get(mesh);
    return found && { id: found.placement.id, asset: found.placement.asset };
  }
  kind(id: string): CreatureAsset | undefined {
    return this.creatures.find((creature) => creature.placement.id === id)?.placement.asset;
  }
  /** How near the traveler should stand to reach it: its body's half-width and an arm. */
  reach(id: string): number {
    const c = this.creatures.find((creature) => creature.placement.id === id);
    return c ? 1.3 + CREATURE_KINDS[c.placement.asset].shadow[0] * (c.placement.scale ?? 1) : 1.6;
  }
  /** Where one animal stands now. */
  at(id: string): Point | undefined {
    const c = this.creatures.find((creature) => creature.placement.id === id);
    return c && { x: c.state.x, z: c.state.z };
  }
  /** Stand quietly where it is for a while, whoever comes near. */
  hold(id: string, seconds: number): void {
    const c = this.creatures.find((creature) => creature.placement.id === id);
    if (!c || this.still) return;
    c.calm = seconds;
    c.state = {
      ...c.state,
      mood: 'idle',
      // One that follows is not stepped while it is held, so its own rest would only begin
      // when it was let go: it is given none, and moves on as soon as the hold is over.
      time: c.companion ? 0 : seconds,
      target: undefined,
      spin: 0,
      pace: 0,
      startled: false,
    };
  }
  /** Hurry away from a point at once; false if it has nowhere to go. */
  startle(id: string, from: Point): boolean {
    const c = this.creatures.find((creature) => creature.placement.id === id);
    if (!c || this.still) return false;
    c.calm = 0;
    const away = stepAside(c.state, c.traits, c.walkable, from);
    if (away) {
      c.state = away;
      // A fright given here is not one the next step sees begin, so it is counted now: a
      // hen petted twice, or petted while it runs from the traveler, cries out each time.
      c.frights++;
    }
    return !!away;
  }
  /**
   * A conversation holds the world still, and a bird held still between the camera and a
   * speaker would hide a face: any that hangs within a wingspan of a line of sight is put
   * out of view until the lines are clear again.
   */
  clearSight(eye: Readonly<Vector3>, faces?: readonly Readonly<Vector3>[]): void {
    for (const c of this.creatures) {
      if (!c.flight) continue;
      const at = c.model.root.position;
      const hidden =
        this.still ||
        (!!faces &&
          faces.some((face) => {
            const along = face.subtract(eye);
            const t = Math.max(
              0,
              Math.min(1, Vector3.Dot(at.subtract(eye), along) / along.lengthSquared()),
            );
            return Vector3.Distance(at, eye.add(along.scale(t))) < 1.3;
          }));
      if (c.model.root.isEnabled() === hidden) c.model.root.setEnabled(!hidden);
    }
  }
  /**
   * The animals within earshot of a point that are giving voice now, nearest first, and
   * where above each the word belongs. One that is hurrying out of the way gives its alarm.
   */
  calls(near: Point): { id: string; text: string; key: string; at: Vector3; level: number }[] {
    const heard: { id: string; text: string; key: string; at: Vector3; far: number }[] = [];
    for (const c of this.creatures) {
      const { id, asset, scale = 1 } = c.placement;
      const voice = CREATURE_CALLS[asset];
      if (!voice) continue;
      const far = Math.hypot(c.state.x - near.x, c.state.z - near.z);
      if (far > CALL.range) continue;
      const turn = callAt(id, this.clock);
      // The word, and which saying of it this is: the key outlasts a pause or a wall in the
      // way, and is the same again when a fright that broke into a call is over, so whoever
      // keeps the keys it has heard never takes one call for two.
      const [text, saying] =
        c.state.startled && voice.alarm
          ? [voice.alarm, `fright ${c.frights}`]
          : c.said && c.said.until > this.clock
            ? [c.said.text, `said ${c.said.until}`]
            : turn === undefined
              ? []
              : [voice.calls[turn % voice.calls.length], `turn ${turn}`];
      if (!text) continue;
      const key = `${this.visit} ${saying}`;
      const at = c.model.root.position.clone();
      at.y += CREATURE_KINDS[asset].middle * 2 * scale + 0.3;
      heard.push({ id, text, key, at, far });
    }
    return heard
      .sort((a, b) => a.far - b.far)
      .slice(0, CALL.most)
      .map(({ id, text, key, at, far }) => ({ id, text, key, at, level: callLevel(far) }));
  }
  /** Have one animal speak now: its answer to a friendly hand, or else its usual word. */
  speak(id: string): void {
    const c = this.creatures.find((creature) => creature.placement.id === id);
    const voice = c && CREATURE_CALLS[c.placement.asset];
    if (!c || !voice) return;
    c.said = { text: voice.answer ?? voice.calls[0]!, until: this.clock + CALL.lasts };
  }
  /** A soft ring on the water round each swimmer, wider while it paddles. */
  ripples(): { x: number; z: number; radius: number; strength: number }[] {
    return this.creatures
      .filter((c) => CREATURE_KINDS[c.placement.asset].swims)
      .map((c) => ({
        x: c.state.x,
        z: c.state.z,
        radius: 0.26,
        strength: this.still ? 0 : c.state.mood === 'idle' ? 0.16 : 0.3,
      }));
  }
  settings(s: Settings): void {
    this.still = s.reducedMotion;
    for (const c of this.creatures) {
      if (this.still) {
        // Held mid-scurry it would cry its alarm for as long as the setting stayed on.
        if (c.state.startled) c.state = { ...c.state, startled: false };
        this.pose(c, 0);
      }
      if (c.flight) c.model.root.setEnabled(!this.still);
    }
  }
  tick(dt: number, traveler?: Point): void {
    // A held animal still gives voice: a word over its head is not motion.
    if (dt > 0) this.clock += dt;
    if (this.still) return;
    this.lookRound();
    for (const c of this.creatures) {
      const before = c.state;
      c.calm = Math.max(0, c.calm - dt);
      // A calmed animal lets the traveler come right up to it.
      const near = c.calm > 0 ? undefined : traveler;
      if (c.flight) {
        const next = stepFlight(before, c.traits, c.flight, dt);
        c.state = next.state;
        c.flight = next.flight;
      } else if (c.companion && c.calm > 0) {
        // Held: it stands where it is and takes up afterward whatever it was about.
      } else if (c.companion) {
        const next = stepCompanion(
          before,
          c.traits,
          c.companion,
          dt,
          c.walkable,
          (from, to) => this.wayRound(c, from, this.route(from, to)),
          near,
        );
        // The moment it takes to the traveler, it says so.
        if (c.companion.interest <= 0 && next.companion.interest > 0) this.speak(c.placement.id);
        c.state = next.state;
        c.companion = next.companion;
      } else c.state = stepCreature(before, c.traits, dt, c.walkable, near);
      if (c.state.startled && !before.startled) c.frights++;
      // Turning where it stands, it steps round: its feet cover the ground under half its length.
      const round = c.flight ? 0 : Math.abs(angleDelta(before.heading, c.state.heading));
      const reach = (CREATURE_KINDS[c.placement.asset].body?.front ?? 0) / 2;
      const moved =
        Math.hypot(c.state.x - before.x, c.state.z - before.z) +
        round * reach * (c.placement.scale ?? 1);
      this.pose(c, dt, moved);
    }
  }
  /**
   * Ease an animal off whatever it would otherwise have its head or tail in. One that never
   * leaves its place was put there with care, its nose over a trough or its back to an oven.
   */
  private giveRoom(c: Creature, dt: number): void {
    const { body } = CREATURE_KINDS[c.placement.asset];
    if (!body || c.placement.roam === 0) return;
    const scale = c.placement.scale ?? 1;
    const wanted = standOff(
      c.state,
      c.state.heading,
      { front: body.front * scale, back: body.back * scale, side: body.side * scale },
      this.things,
      c.off,
    );
    const dx = wanted.x - c.off.x,
      dz = wanted.z - c.off.z;
    const far = Math.hypot(dx, dz);
    // Set out, or held still, it stands clear at once.
    const most = givesWay(c.state, body.front * scale) * dt;
    const share = dt > 0 && far > most ? most / far : 1;
    c.off = { x: c.off.x + dx * share, z: c.off.z + dz * share };
  }
  private pose(c: Creature, dt: number, moved = 0): void {
    const { state, model, off } = c;
    this.giveRoom(c, dt);
    // Edging off something, it steps.
    moved += Math.hypot(c.off.x - off.x, c.off.z - off.z);
    const x = state.x + c.off.x,
      z = state.z + c.off.z;
    model.root.position.set(x, c.ground(x, z), z);
    // As Actor.face: the imported models look toward -Z at rest.
    model.root.rotation.y = Math.PI + state.heading;
    if (c.flight) model.root.rotation.z = c.flight.bank;
    const clip = this.still ? 'Idle' : CLIP_OF[state.mood];
    if (clip !== c.clip) {
      this.capture(c);
      c.clip = clip;
      c.elapsed = 0;
    }
    const group = c.clips.get(c.clip);
    if (!group) return;
    const fps = group.targetedAnimations[0]?.animation.framePerSecond ?? 30;
    const length = (group.to - group.from) / fps;
    if (this.still) c.elapsed = 0;
    else if (c.clip === 'Walk') {
      // Legs keep time with the ground actually covered, so hooves do not skate at a walk.
      const stride = CREATURE_KINDS[c.placement.asset].stride * (c.placement.scale ?? 1);
      if (dt > 0) c.elapsed += strides(moved / dt, stride) * dt * length;
    } else c.elapsed += dt;
    for (const other of c.clips.values()) if (other !== group && other.isStarted) other.stop();
    if (!group.isStarted) group.start(true).pause();
    group.goToFrame(group.from + (((c.elapsed % length) + length) % length) * fps);
    if (c.blend < c.settle && !this.still) {
      c.blend = Math.min(c.settle, c.blend + dt);
      const weight = c.blend / c.settle;
      const eased = weight * weight * (3 - 2 * weight);
      for (const p of c.previous) {
        Vector3.LerpToRef(p.position, p.node.position, eased, p.node.position);
        if (p.node.rotationQuaternion)
          Quaternion.SlerpToRef(
            p.rotation,
            p.node.rotationQuaternion,
            eased,
            p.node.rotationQuaternion,
          );
      }
    }
  }
  /** Remember the pose on screen so the next clip can ease out of it. */
  private capture(c: Creature): void {
    const group = c.clips.get(c.clip);
    if (!group) return;
    const nodes = new Set(
      group.targetedAnimations
        .map((a) => a.target)
        .filter((node): node is TransformNode => node instanceof TransformNode),
    );
    c.previous = [...nodes].map((node) => ({
      node,
      position: node.position.clone(),
      rotation: node.rotationQuaternion?.clone() ?? Quaternion.Identity(),
    }));
    c.blend = 0;
  }
  dispose(): void {
    if (this.framing) this.framing.scene.onBeforeRenderObservable.remove(this.framing.observer);
    this.framing = undefined;
    for (const c of this.creatures) {
      for (const group of c.clips.values()) group.stop();
      c.model.root.dispose();
    }
    this.creatures = [];
    this.meshes.clear();
  }
}
