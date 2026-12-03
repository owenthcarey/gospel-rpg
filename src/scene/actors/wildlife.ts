import type { AnimationGroup } from '@babylonjs/core/Animations/animationGroup';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { CreatureAsset, CreatureClip } from '../../content/assets';
import {
  CREATURE_KINDS,
  regionWildlife,
  type CreaturePlacement,
  type Water,
} from '../../content/wildlife';
import type { ExplorationRegion } from '../../game/campaign/types';
import type { Point, Settings } from '../../game/types';
import {
  keepApart,
  newCompanion,
  newCreature,
  stepAside,
  stepCompanion,
  stepCreature,
  type Companion,
  type CreatureState,
  type CreatureTraits,
} from '../../game/wildlife';
import type { AssetLibrary, Model } from '../assets';

/** Seconds a pose takes to settle into the next clip. */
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
  /** Open ground for a walker, open water for a swimmer. */
  walkable: (p: Point) => boolean;
  ground: (x: number, z: number) => number;
  /** Seconds it will still stand quietly for the traveler's hand. */
  calm: number;
  /** A dog's interest in the traveler. */
  companion?: Companion;
}

/**
 * The region's animals. Cosmetic and unsaved: positions restart from their places on every
 * visit, Reduce motion holds them still, and nothing here blocks or grants anything.
 */
export class WildlifeActivity {
  private creatures: Creature[] = [];
  /** Each animal's meshes, so asking whose a mesh is costs one lookup. */
  private meshes = new Map<unknown, Creature>();
  private still = false;
  constructor(
    library: AssetLibrary,
    region: ExplorationRegion,
    walkable: (p: Point) => boolean,
    ground: (x: number, z: number) => number,
    shadow?: (root: TransformNode, radius: number, length: number) => void,
    water?: Water,
    /** A way round obstacles for an animal that follows; empty when there is none. */
    private route: (from: Point, to: Point) => Point[] = () => [],
  ) {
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
      };
      const model = library.instantiate(placement.asset, 'wildlife-' + placement.id);
      model.root.scaling.setAll(scale);
      const clips = new Map<CreatureClip, AnimationGroup>();
      for (const group of model.animations)
        clips.set(group.name.split(':').at(-1) as CreatureClip, group);
      const creature: Creature = {
        placement,
        traits,
        state: newCreature(placement.id, traits),
        model,
        clips,
        clip: 'Idle',
        elapsed: 0,
        previous: [],
        blend: BLEND,
        walkable,
        ground: kind.swims ? () => water!.level : ground,
        calm: 0,
        ...(kind.follows ? { companion: newCompanion() } : {}),
      };
      const room = kind.shadow[0] * scale * 1.3;
      creature.walkable = keepApart(
        kind.swims ? water!.open : walkable,
        () => creature.state,
        () =>
          this.creatures
            .filter((other) => other !== creature)
            .map((other) => ({
              x: other.state.x,
              z: other.state.z,
              gap:
                room +
                CREATURE_KINDS[other.placement.asset].shadow[0] *
                  (other.placement.scale ?? 1) *
                  1.3,
            })),
      );
      // Each animal starts somewhere different in its idle loop.
      creature.elapsed = (creature.state.seed % 320) / 100;
      this.creatures.push(creature);
      for (const mesh of model.root.getChildMeshes()) this.meshes.set(mesh, creature);
      if (!kind.swims) shadow?.(model.root, kind.shadow[0] * scale, kind.shadow[1]);
      this.pose(creature, 0);
    }
  }
  get count(): number {
    return this.creatures.length;
  }
  /** Where every animal stands now, for the minimap's yellow dots. */
  positions(): Point[] {
    return this.creatures.map((c) => ({ x: c.state.x, z: c.state.z }));
  }
  /** The animal standing nearest a point and the middle of its body, for checking Examine. */
  nearest(to: Point): { id: string; asset: CreatureAsset; middle: Vector3 } | undefined {
    let best: Creature | undefined;
    const far = (c: Creature) => Math.hypot(c.state.x - to.x, c.state.z - to.z);
    for (const c of this.creatures) if (!best || far(c) < far(best)) best = c;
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
      time: seconds,
      target: undefined,
      startled: false,
    };
  }
  /** Hurry away from a point at once; false if it has nowhere to go. */
  startle(id: string, from: Point): boolean {
    const c = this.creatures.find((creature) => creature.placement.id === id);
    if (!c || this.still) return false;
    c.calm = 0;
    const away = stepAside(c.state, c.traits, c.walkable, from);
    if (away) c.state = away;
    return !!away;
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
    if (this.still) for (const c of this.creatures) this.pose(c, 0);
  }
  tick(dt: number, traveler?: Point): void {
    if (this.still) return;
    for (const c of this.creatures) {
      const before = c.state;
      c.calm = Math.max(0, c.calm - dt);
      // A calmed animal lets the traveler come right up to it.
      const near = c.calm > 0 ? undefined : traveler;
      if (c.companion) {
        const next = stepCompanion(before, c.traits, c.companion, dt, c.walkable, this.route, near);
        c.state = next.state;
        c.companion = next.companion;
      } else c.state = stepCreature(before, c.traits, dt, c.walkable, near);
      const moved = Math.hypot(c.state.x - before.x, c.state.z - before.z);
      this.pose(c, dt, moved);
    }
  }
  private pose(c: Creature, dt: number, moved = 0): void {
    const { state, model } = c;
    model.root.position.set(state.x, c.ground(state.x, state.z), state.z);
    // As Actor.face: the imported models look toward -Z at rest.
    model.root.rotation.y = Math.PI + state.heading;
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
      // Legs keep time with the ground actually covered, so hooves do not skate.
      const stride = CREATURE_KINDS[c.placement.asset].stride * (c.placement.scale ?? 1);
      c.elapsed += (moved / stride) * length;
    } else c.elapsed += dt;
    for (const other of c.clips.values()) if (other !== group && other.isStarted) other.stop();
    if (!group.isStarted) group.start(true).pause();
    group.goToFrame(group.from + (((c.elapsed % length) + length) % length) * fps);
    if (c.blend < BLEND && !this.still) {
      c.blend = Math.min(BLEND, c.blend + dt);
      const weight = c.blend / BLEND;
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
    for (const c of this.creatures) {
      for (const group of c.clips.values()) group.stop();
      c.model.root.dispose();
    }
    this.creatures = [];
    this.meshes.clear();
  }
}
