import type { Point } from '../../game/types';
import { distance } from '../../game/pathfinding';
import { turnToward } from '../../game/presence';
import { onTheWay } from '../../game/rounds';
import { ON_BENCH } from '../bench-motion';
import type { Actor } from './actor';

/** Where someone comes to be, and the way he faces there, as a root's own rotation. */
export interface Place extends Point {
  rotation: number;
}
/** On a bench, his feet are about this far out from it: where he stood to sit down. */
const FEET = 0.42;
/** Meters a second to it, seconds to come to that, and seconds in sitting or kneeling down. */
const PACE = 1.35;
const EASES = 0.3;
const SETTLES = 0.7;

/** The one of a company by that name who is still on his way, if he is. */
export const coming = (
  company: readonly Actor[],
  places: readonly TakesPlace[],
  name: string | undefined,
): TakesPlace | undefined =>
  places.find((place, i) => place.going && company[i]?.root.name === name);

/**
 * Whoever a finished piece of work brings to a place, and whoever has been walked to one, goes to
 * it on his feet and sits, kneels or stands there. They were put there in one frame, beside the
 * traveler or in the middle of the talk that finished it. The world waits for a talk to close, and
 * so do they. Found there later, or with motion reduced, they are simply there.
 */
export class TakesPlace {
  /** The way there while he is on it, and its length to each point of it. */
  private way?: { points: Point[]; far: number[] };
  /** The leg of it he is on. */
  private leg = 0;
  private waits = 0;
  private since = 0;
  private settling = 0;
  /** Whom he has stopped on his way for, and the seconds left of it. */
  private answering?: { at: Point; left: number };
  constructor(
    private actor: Actor,
    private place: Place,
    private clip: 'BenchSit' | 'Kneel' | 'Idle' = 'BenchSit',
    private ground: (at: Point) => number = () => 0,
  ) {}
  /** Whether he is still on his way. */
  get going(): boolean {
    return !!this.way;
  }
  /** Greeted on his way, he stops and turns to the traveler, and then sets off again. */
  answers(at: Point, seconds: number): void {
    if (!this.way || this.settling) return;
    this.answering = { at: { ...at }, left: seconds };
    if (this.since) this.goes(this.way.points.slice(this.leg + 1, -1), this.waits);
  }
  /** So far out before the place he takes. */
  private out(by: number): Point {
    const { x, z, rotation } = this.place;
    return { x: x - Math.sin(rotation) * by, z: z - Math.cos(rotation) * by };
  }
  /** On a bench he is a step back from his feet, and lifted onto the plank. */
  private get feet(): number {
    return this.clip === 'BenchSit' ? FEET : 0;
  }
  private get lift(): number {
    return this.clip === 'BenchSit' ? ON_BENCH : 0;
  }
  private stand(at: Point, up = 0): void {
    this.actor.root.position.set(at.x, this.ground(at) + up, at.z);
  }
  /** Already there, with nothing of how he came; `place` where that has moved. */
  settled(place = this.place): void {
    this.place = place;
    this.way = this.answering = undefined;
    this.stand(place, this.lift);
    this.actor.root.rotation.y = place.rotation;
    this.actor.sample(this.clip, 0, true);
  }
  /** Sets off for it from where he is, by way of the points given. */
  goes(by: readonly Point[] = [], after = 0): void {
    const { x, z } = this.actor.root.position,
      points = [{ x, z }, ...by, this.out(this.feet)];
    const far = [0];
    for (let i = 1; i < points.length; i++)
      far.push(far[i - 1]! + distance(points[i - 1]!, points[i]!));
    this.way = { points, far };
    this.waits = after;
    this.since = this.settling = this.leg = 0;
  }
  /** Comes to it from the first of the points, along the rest. */
  comes([from, ...by]: readonly Point[], after = 0, place = this.place): void {
    this.place = place;
    this.stand(from!);
    this.goes(by, after);
    this.actor.root.rotation.y = this.heading(0);
    this.actor.sample('Idle', 0, true);
  }
  /** The way he faces going along one leg of it. */
  private heading(leg: number): number {
    const [a, b] = [this.way!.points[leg]!, this.way!.points[leg + 1]!];
    return Math.PI + Math.atan2(b.x - a.x, b.z - a.z);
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
    if (still && this.way) this.settled();
    const { actor, way } = this;
    if (!way) {
      actor.sample(this.clip, dt, still);
      return;
    }
    if (this.answering) {
      actor.turnTo(this.answering.at, dt, 7);
      actor.setStrideSpeed(0);
      actor.sample('Idle', dt);
      if ((this.answering.left -= dt) <= 0) this.answering = undefined;
      return;
    }
    if (this.waits > 0) {
      this.waits -= dt;
      actor.setStrideSpeed(0);
      actor.sample('Idle', dt);
      return;
    }
    const whole = way.far.at(-1)!;
    // Over a step or two he does not come to his whole pace.
    const now = onTheWay(this.since + dt, whole, Math.min(PACE, whole / EASES / 1.5), EASES);
    if (whole > 0.1 && now.left > 0) {
      if (!this.since && !this.faces(this.heading(0), dt, 0.8)) return;
      this.since += dt;
      const leg = (this.leg = Math.max(way.far.findIndex((far) => far > now.covered) - 1, 0)),
        [a, b] = [way.points[leg]!, way.points[leg + 1]!],
        share = (now.covered - way.far[leg]!) / (way.far[leg + 1]! - way.far[leg]!);
      this.stand({ x: a.x + (b.x - a.x) * share, z: a.z + (b.z - a.z) * share });
      actor.root.rotation.y = turnToward(actor.root.rotation.y, this.heading(leg), dt, 9);
      actor.setStrideSpeed(now.pace);
      actor.sample('Walk', dt);
      return;
    }
    if (!this.settling) {
      this.stand(this.out(this.feet));
      if (!this.faces(this.place.rotation, dt, 0.9999)) return;
      actor.root.rotation.y = this.place.rotation;
    }
    this.settling += dt;
    const t = Math.min(this.settling / SETTLES, 1),
      down = t * t * (3 - 2 * t),
      steps = actor.transition;
    // His feet stay where they are, and he goes back and up onto the plank over them.
    this.stand(this.out(this.feet * (1 - down)), this.lift * down);
    actor.transition = SETTLES;
    actor.sample(this.clip, dt);
    actor.transition = steps;
    if (t === 1) this.way = undefined;
  }
}
