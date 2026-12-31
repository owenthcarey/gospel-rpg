import type { Point } from '../../game/types';
import { distance } from '../../game/pathfinding';
import { turnToward } from '../../game/presence';
import { onTheWay } from '../../game/rounds';
import { ON_BENCH } from '../bench-motion';
import type { Actor } from './actor';

/** A place on a bench, and the way out from it, as a root's own rotation. */
export interface Seat extends Point {
  rotation: number;
}
/** Seated, his feet are about this far out from the bench: where he stood to sit down. */
const FEET = 0.42;
/** Meters a second to it, seconds to come to that, and seconds in sitting down. */
const PACE = 1.35;
const EASES = 0.3;
const SITS = 0.7;

/**
 * Whoever has been walked somewhere goes to the bench there and sits. Finished in a talk, that
 * put him from his feet to the bench in one frame, before the traveler's eyes: he stands until
 * the talk is over, as the world does, and then he goes. Found there later, he is on it.
 */
export class TakesSeat {
  /** Where he set off from, and the way he goes from there. */
  private from?: Point & { heading: number };
  private since = 0;
  private sitting = 0;
  constructor(
    private actor: Actor,
    private seat: Seat,
    private ground: (at: Point) => number = () => 0,
  ) {}
  /** So far out from the bench, before the place he sits in. */
  private out(by: number): Point {
    const { x, z, rotation } = this.seat;
    return { x: x - Math.sin(rotation) * by, z: z - Math.cos(rotation) * by };
  }
  private stand(at: Point, up = 0): void {
    this.actor.root.position.set(at.x, this.ground(at) + up, at.z);
  }
  /** Already on the bench, with nothing of how he came to it. */
  settled(): void {
    this.from = undefined;
    this.stand(this.seat, ON_BENCH);
    this.actor.root.rotation.y = this.seat.rotation;
    this.actor.sample('BenchSit', 0, true);
  }
  /** Sets off for it from where he is. */
  goes(): void {
    const { x, z } = this.actor.root.position;
    const to = this.out(FEET);
    this.from = { x, z, heading: Math.PI + Math.atan2(to.x - x, to.z - z) };
    this.since = this.sitting = 0;
  }
  /** Comes round where he stands, and says whether he is there. */
  private faces(heading: number, dt: number, near: number): boolean {
    if (Math.cos(heading - this.actor.root.rotation.y) >= near) return true;
    this.actor.setStrideSpeed(0);
    this.actor.comeRound(heading, dt, 7);
    this.actor.sample('Idle', dt);
    return false;
  }
  tick(dt: number, still: boolean): void {
    if (still && this.from) this.settled();
    const { actor, from } = this,
      before = this.out(FEET);
    if (!from) {
      actor.sample('BenchSit', dt, still);
      return;
    }
    const far = distance(from, before);
    // Over a step or two he does not come to his whole pace.
    const way = onTheWay(this.since + dt, far, Math.min(PACE, far / EASES / 1.5), EASES);
    if (far > 0.1 && way.left > 0) {
      if (!this.since && !this.faces(from.heading, dt, 0.8)) return;
      this.since += dt;
      const share = way.covered / far;
      this.stand({
        x: from.x + (before.x - from.x) * share,
        z: from.z + (before.z - from.z) * share,
      });
      actor.root.rotation.y = turnToward(actor.root.rotation.y, from.heading, dt, 9);
      actor.setStrideSpeed(way.pace);
      actor.sample('Walk', dt);
      return;
    }
    if (!this.sitting) {
      this.stand(before);
      if (!this.faces(this.seat.rotation, dt, 0.9999)) return;
      actor.root.rotation.y = this.seat.rotation;
    }
    const steps = actor.transition;
    actor.transition = SITS;
    this.sitting += dt;
    const t = Math.min(this.sitting / SITS, 1),
      down = t * t * (3 - 2 * t);
    // His feet stay where they are, and he goes back and up onto the plank over them.
    this.stand(this.out(FEET * (1 - down)), ON_BENCH * down);
    actor.sample('BenchSit', dt);
    actor.transition = steps;
    if (t === 1) this.from = undefined;
  }
}
