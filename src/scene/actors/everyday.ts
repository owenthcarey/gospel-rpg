import type { GameState, Point, Settings } from '../../game/types';
import {
  VILLAGE_STATIONS,
  stationActive,
  stationPose,
  type VillageStation,
} from '../../game/harbor/activity';
import { distance } from '../../game/pathfinding';
import { stopped, takesUp } from '../../game/rounds';
import type { AssetLibrary } from '../assets';
import { Actor, ON_FOOT } from './actor';
import { ON_BENCH } from '../bench-motion';
import { TakesPlace } from './takes-place';
import type { ActorGround } from './locomotion-clearance';

/** Owns only ambient actors. Named quest actors keep their positions and interaction targets. */
export class EverydayActivity {
  private stations: {
    definition: VillageStation;
    actor: Actor;
    owned: boolean;
    active: boolean;
    /** Set down facing their work: from then on they turn, and are never put. */
    placed: boolean;
    /** Seconds left of standing turned to the traveler who greeted them. */
    attending: number;
    /** Seconds spent so, which their round picks up from rather than skipping over. */
    waited: number;
    resumes: number;
    /** Their place on a bench, where they may be seen to come to it. */
    seat?: TakesPlace;
  }[] = [];
  private time = 0;
  private still = false;
  private low = false;
  private state: GameState;
  constructor(
    library: AssetLibrary,
    actors: Map<string, Actor>,
    state: GameState,
    ground?: ActorGround,
  ) {
    this.state = state;
    for (const definition of VILLAGE_STATIONS.filter((s) => s.region === state.region)) {
      const { origin, facing } = definition;
      const existing = definition.actorId ? actors.get(definition.actorId) : undefined;
      const actor =
        existing ??
        new Actor(
          library.instantiate('villager', 'everyday-' + definition.id),
          true,
          ground && definition.id === 'water-tender' ? { locomotionClearance: { ground } } : {},
        );
      this.stations.push({
        definition,
        actor,
        owned: !existing,
        active: false,
        placed: false,
        seat: definition.comes
          ? new TakesPlace(actor, {
              ...origin,
              rotation: Math.PI + Math.atan2(facing.x - origin.x, facing.z - origin.z),
            })
          : undefined,
        attending: 0,
        waited: 0,
        resumes: 0,
      });
    }
    this.update(state);
  }
  owns(id: string): boolean {
    return this.stations.some((s) => s.definition.actorId === id);
  }
  update(state: GameState): void {
    // Built for a place as it is, or told of what has come about since.
    const news = state !== this.state;
    this.state = state;
    for (const s of this.stations) {
      s.actor.clearLocomotionPresentation();
      const active = stationActive(s.definition, state);
      // Someone who was not there a moment ago arrives already at their work.
      if (s.owned && active && !s.active) s.placed = false;
      if (s.seat && news && active && !s.active && !this.still) s.seat.comes(s.definition.comes!);
      s.active = active;
      s.actor.root.setEnabled(!s.owned || (s.active && (!this.low || s.definition.low)));
    }
    this.tick(0, state.position);
  }
  /** Whoever goes by that name, if they are still on their way here. */
  coming(name: string | undefined): TakesPlace | undefined {
    return this.stations.find((s) => s.seat?.going && s.actor.root.name === name)?.seat;
  }
  settings(s: Settings): void {
    this.still = s.reducedMotion;
    this.low = s.quality === 'low';
    for (const station of this.stations) station.actor.setLocomotionReducedMotion(s.reducedMotion);
    this.update(this.state);
  }
  /**
   * A worker on their feet who has been greeted leaves off where they stand and turns to the
   * traveler for a few seconds, then goes on with their round from the same step. Company
   * sitting at a table or in the house answers from the bench.
   */
  attend(placement: string | undefined, seconds: number): boolean {
    const s = this.stations.find(
      (station) =>
        station.owned &&
        station.definition.clip !== 'BenchSit' &&
        station.actor.root.name === placement,
    );
    if (!s) return false;
    s.attending = seconds;
    return true;
  }
  tick(dt: number, player: Point): void {
    this.time += dt;
    for (const s of this.stations) {
      if (s.seat?.going) {
        s.seat.tick(dt, this.still);
        continue;
      }
      if (s.attending > 0) {
        s.attending -= dt;
        s.waited += dt;
        stopped(s);
        s.actor.turnTo(player, this.still ? 10 : dt, 7);
        s.actor.setStrideSpeed(0);
        s.actor.sample('Idle', dt, this.still);
        continue;
      }
      const before = { x: s.actor.root.position.x, z: s.actor.root.position.z };
      const now = () => stationPose(s.definition, this.time - s.waited, this.still);
      let pose = now();
      if (!this.still && takesUp(s, dt, !ON_FOOT.has(pose.clip) || s.actor.facing(pose.facing))) {
        s.actor.turnTo(pose.facing, dt, 7);
        s.actor.setStrideSpeed(0);
        s.actor.sample('Idle', dt);
        continue;
      }
      pose = now();
      if (s.owned)
        s.actor.root.position.set(
          pose.position.x,
          pose.clip === 'BenchSit' ? ON_BENCH : 0,
          pose.position.z,
        );
      const clip = s.active ? pose.clip : 'Idle';
      const acknowledge = clip === 'Idle' && distance(player, s.actor.root.position) < 3;
      // Acknowledge the traveler with an unhurried turn; reduced motion settles immediately.
      // A story's news comes with no time passed, and turns nobody: it once spun every worker
      // to the front in a single frame, whatever they were turned to.
      const over = this.still || !s.placed ? 10 : dt;
      if (ON_FOOT.has(clip)) s.actor.steer(pose.facing, over, 5);
      else s.actor.turnTo(acknowledge ? player : pose.facing, over, 5);
      s.placed = true;
      s.actor.setStrideSpeed(dt > 0 ? distance(before, s.actor.root.position) / dt : 0);
      s.actor.sample(clip, dt, this.still);
    }
  }
  dispose(): void {
    for (const s of this.stations) if (s.owned) s.actor.dispose();
    this.stations = [];
  }
}
