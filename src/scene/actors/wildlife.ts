import type { AnimationGroup } from '@babylonjs/core/Animations/animationGroup';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { CreatureAsset, CreatureClip } from '../../content/assets';
import { CREATURE_KINDS, regionWildlife, type CreaturePlacement } from '../../content/wildlife';
import type { ExplorationRegion } from '../../game/campaign/types';
import type { Point, Settings } from '../../game/types';
import {
  newCreature,
  stepCreature,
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
}

/**
 * The region's animals. Cosmetic and unsaved: positions restart from their places on every
 * visit, Reduce motion holds them still, and nothing here blocks or grants anything.
 */
export class WildlifeActivity {
  private creatures: Creature[] = [];
  private still = false;
  constructor(
    library: AssetLibrary,
    region: ExplorationRegion,
    private walkable: (p: Point) => boolean,
    private ground: (x: number, z: number) => number,
    shadow?: (root: TransformNode, radius: number, length: number) => void,
  ) {
    for (const placement of regionWildlife(region)) {
      const kind = CREATURE_KINDS[placement.asset];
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
      };
      // Each animal starts somewhere different in its idle loop.
      creature.elapsed = (creature.state.seed % 320) / 100;
      this.creatures.push(creature);
      shadow?.(model.root, kind.shadow[0] * scale, kind.shadow[1]);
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
  settings(s: Settings): void {
    this.still = s.reducedMotion;
    if (this.still) for (const c of this.creatures) this.pose(c, 0);
  }
  tick(dt: number, traveler?: Point): void {
    if (this.still) return;
    for (const c of this.creatures) {
      const before = c.state;
      c.state = stepCreature(before, c.traits, dt, this.walkable, traveler);
      const moved = Math.hypot(c.state.x - before.x, c.state.z - before.z);
      this.pose(c, dt, moved);
    }
  }
  private pose(c: Creature, dt: number, moved = 0): void {
    const { state, model } = c;
    model.root.position.set(state.x, this.ground(state.x, state.z), state.z);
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
  }
}
