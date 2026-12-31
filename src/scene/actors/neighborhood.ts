import type { GameState, Point, Settings } from '../../game/types';
import { AMOS_SEAT, WALK_ROUTES } from '../../content/campaign/places';
import { SHELF_BOARDS, TABLE_TOP } from '../../content/surfaces';
import { distance, findPath, type WalkGrid } from '../../game/pathfinding';
import { stepPath } from '../../game/navigation';
import { stopped, takesUp, thereAndBack, TURNS_TO_GO } from '../../game/rounds';
import type { ActorClip } from '../../content/assets';
import type { AssetLibrary, Model } from '../assets';
import { Actor } from './actor';
import { TakesPlace } from './takes-place';
import type { ActorGround } from './locomotion-clearance';

/** The share of a street neighbor's round spent walking down the lane and back. */
const ERRAND = 0.6;

/** Narrative progress stays in the reducer; this class owns only visible movement. */
export class NeighborhoodActivity {
  private state!: GameState;
  private bread: Model;
  private jug: Model;
  private cart?: Model;
  private handle?: Model;
  private path: Point[] = [];
  private shelves = new Map<string, Model>();
  private crowd: {
    actor: Actor;
    a: Point;
    b: Point;
    period: number;
    /** Seconds left of standing turned to the traveler who greeted them. */
    attending: number;
    /** Seconds spent so, which their walk picks up from rather than skipping over. */
    waited: number;
    resumes: number;
  }[] = [];
  private time = 0;
  private still = false;
  private requested = false;
  private waitingForPlayer = false;
  /** Seconds Amos has yet to stand, turning to his way, before he takes it. */
  private setsOff = 0;
  private bench?: TakesPlace;
  constructor(
    library: AssetLibrary,
    private actors: Map<string, Actor>,
    private grid: () => WalkGrid,
    private checkpoint: () => void,
    region: string,
    ground?: ActorGround,
  ) {
    if (region === 'bakehouse') {
      for (const [id, asset, x, z, target] of [
        ['bread', 'bread_basket', -4.7, 0, 'bread-shelf'],
        ['jug', 'jug', 4.7, 1, 'jug-shelf'],
        ['handle', 'cart_handle', 4, -2, 'tool-shelf'],
      ] as const) {
        const model = library.instantiate(asset, 'shelf-' + id, target);
        model.root.position.set(x, SHELF_BOARDS[2], z);
        model.root.scaling.setAll(0.72);
        if (id === 'handle') {
          // Stood on end against the wall beside the shelf, as its examine text has it: laid flat
          // in the open floor the pale frame read as an outline drawn on the flagstones.
          model.root.position.set(5.57, 0.47, z);
          model.root.rotation.set(-1.2, Math.PI / 2, 0);
        }
        this.shelves.set(id, model);
      }
    }
    if (region === 'capernaum-lanes') {
      for (const [i, x, z] of [
        [0, -13, -8],
        [1, 12, 7],
        [2, 8, 7],
      ] as const) {
        const actor = new Actor(
          library.instantiate('villager', 'street-neighbor-' + i),
          true,
          ground ? { locomotionClearance: { ground } } : {},
        );
        actor.root.position.set(x, 0, z);
        this.crowd.push({
          actor,
          a: { x, z },
          b: { x, z: z + 2 },
          period: 12 + i * 4,
          attending: 0,
          waited: 0,
          resumes: 0,
        });
      }
    }
    const amos = actors.get('amos');
    if (amos) this.bench = new TakesPlace(amos, AMOS_SEAT);
    this.bread = library.instantiate('bread_basket', 'table-bread');
    this.jug = library.instantiate('jug', 'table-water');
    if (region === 'capernaum-lanes') {
      // The cart stands across the passage, wheels to either end; set aside, it lies along the wall.
      this.cart = library.instantiate('handcart', 'passage-cart', 'passage');
      this.cart.root.rotation.y = Math.PI / 2;
      // Once the cart is drawn aside its handle lies flat in the bed, the shafts along it, on the
      // planks at 0.64 m: within the cart's own footprint, so the way round it is unchanged.
      this.handle = library.instantiate('cart_handle', 'passage-cart-handle', 'passage');
      this.handle.root.parent = this.cart.root;
      this.handle.root.position.set(0, 0.685, 0);
    }
  }
  update(state: GameState): void {
    const old = this.state;
    this.state = structuredClone(state);
    this.shelves
      .get('bread')
      ?.root.setEnabled(
        state.campaign.carrying !== 'bread-basket' &&
          !state.campaign.table.delivered.includes('bread'),
      );
    this.shelves
      .get('jug')
      ?.root.setEnabled(
        !['empty-jug', 'water-jug'].includes(state.campaign.carrying ?? '') &&
          !state.campaign.table.delivered.includes('water'),
      );
    // Once fitted to the cart in the lanes, the handle stays there and its place by the wall stands bare.
    this.shelves
      .get('handle')
      ?.root.setEnabled(state.campaign.carrying !== 'cart-handle' && !state.campaign.walk.gateOpen);
    const table = state.campaign.table;
    const here =
      (table.location === 'courtyard' && state.region === 'capernaum-lanes') ||
      (table.location === 'bakehouse' && state.region === 'bakehouse');
    const x = table.location === 'courtyard' ? 6 : 0;
    this.bread.root.position.set(x - 0.45, TABLE_TOP, table.location === 'courtyard' ? 3 : 2);
    this.jug.root.position.set(x + 0.5, TABLE_TOP, table.location === 'courtyard' ? 3 : 2);
    this.bread.root.setEnabled(here && table.delivered.includes('bread'));
    this.jug.root.setEnabled(here && table.delivered.includes('water'));
    const walk = state.campaign.walk;
    this.cart?.root.position.set(walk.gateOpen ? 2.4 : 0, 0, walk.gateOpen ? -2 : 0);
    this.handle?.root.setEnabled(walk.gateOpen);
    const amos = this.actors.get('amos');
    if (amos && walk.stage === 'complete') {
      const was = old?.region === state.region ? old.campaign.walk.stage : undefined;
      if (was === 'arrived' && !this.still) this.bench!.goes();
      else if (was !== 'complete') this.bench!.settled();
    } else if (amos) {
      // Ordinary reducer snapshots already contain the current visible position.
      // A restored/relocated position starts a new physical escort interval.
      if (
        !old ||
        old.region !== state.region ||
        old.campaign.walk.step !== walk.step ||
        old.campaign.walk.stage !== walk.stage ||
        old.campaign.walk.route !== walk.route ||
        amos.root.position.x !== walk.position.x ||
        amos.root.position.z !== walk.position.z
      )
        this.waitingForPlayer = false;
      amos.clearLocomotionPresentation();
      amos.root.position.set(walk.position.x, 0, walk.position.z);
      if (!old || old.campaign.walk.step !== walk.step || old.campaign.walk.stage !== walk.stage) {
        this.path = [];
        this.requested = false;
      }
      amos.refreshLocomotionPresentation();
    }
  }
  settings(s: Settings): void {
    this.still = s.reducedMotion;
    this.actors.get('amos')?.setLocomotionReducedMotion(s.reducedMotion);
    this.crowd.forEach((c) => c.actor.setLocomotionReducedMotion(s.reducedMotion));
    this.crowd.forEach((c, i) => c.actor.root.setEnabled(i < (s.quality === 'low' ? 2 : 3)));
  }
  /** Where Amos is on his walk. On his bench at the end of it, he is still by the place he came to. */
  position(): Point | undefined {
    const walk = this.state?.campaign.walk;
    if (walk?.stage === 'complete' && this.actors.has('amos')) return { ...walk.position };
    const p = this.actors.get('amos')?.root.position;
    return p ? { x: p.x, z: p.z } : undefined;
  }
  playerClip(moving: boolean): ActorClip {
    return this.state.campaign.carrying ? 'Carry' : moving ? 'Walk' : 'Idle';
  }
  /**
   * A street neighbor who has been greeted stops where they are and turns to the traveler for
   * a few seconds, as a passer-by spoken to does, then walks on from the same step.
   */
  attend(placement: string | undefined, seconds: number): boolean {
    const c = this.crowd.find(({ actor }) => actor.root.name === placement);
    if (!c) return false;
    c.attending = seconds;
    return true;
  }
  tick(dt: number, player: Point): void {
    if (!this.still) this.time += dt;
    for (const c of this.crowd) {
      if (c.attending > 0) {
        c.attending -= dt;
        if (!this.still) c.waited += dt;
        stopped(c);
        c.actor.turnTo(player, this.still ? 10 : dt, 7);
        c.actor.setStrideSpeed(0);
        c.actor.sample('Idle', dt, this.still);
        continue;
      }
      const before = { x: c.actor.root.position.x, z: c.actor.root.position.z };
      const now = () => {
        const phase = ((this.time - c.waited) % c.period) / c.period;
        return !this.still && phase < ERRAND ? thereAndBack(phase / ERRAND) : undefined;
      };
      const errand = now();
      const moving = Boolean(errand?.walking);
      if (errand) {
        const { x, z } = c.actor.root.position;
        // Standing at the end he goes from, he looks past the one he goes to.
        const way = { x, z: z + Math.sign(c.b.z - c.a.z) * (errand.homeward ? -9 : 9) };
        if (takesUp(c, dt, !moving || c.actor.facing(way))) {
          c.actor.turnTo(way, dt, 7);
          c.actor.setStrideSpeed(0);
          c.actor.sample('Idle', dt);
          continue;
        }
        c.actor.root.position.z = c.a.z + (c.b.z - c.a.z) * (now() ?? errand).far;
        if (moving) c.actor.steer(way, dt, 7);
        else c.actor.turnTo(way, dt, 7);
      }
      c.actor.setStrideSpeed(dt > 0 ? distance(before, c.actor.root.position) / dt : 0);
      c.actor.sample(moving ? 'Walk' : 'Idle', dt, this.still);
    }
    const amos = this.actors.get('amos');
    const walk = this.state.campaign.walk;
    const position = this.position();
    if (!amos || !position) return;
    if (walk.stage === 'complete') {
      this.bench!.tick(dt, this.still);
      return;
    }
    if (walk.stage !== 'walking' || !walk.route) {
      if (dt > 0) this.setsOff = TURNS_TO_GO;
      amos.setStrideSpeed(0);
      amos.sample('Idle', dt, this.still);
      return;
    }
    const target = WALK_ROUTES[walk.route][walk.step];
    if (!target) return;
    // Physical escort movement is identical with reduced motion. Only clip sampling differs.
    const gap = distance(player, position);
    // Keep the existing outer stop limit. Wait for a little room before restarting
    // so the faster companion does not change clips at every threshold crossing.
    if (dt > 0) {
      if (gap >= 5) this.waitingForPlayer = true;
      else if (gap < 4.5) this.waitingForPlayer = false;
    }
    const together = !this.waitingForPlayer && gap < 5;
    if (together && distance(position, target) > 0.25) {
      if (!this.path.length) this.path = findPath(this.grid(), position, target);
      const step = stepPath(position, this.path, dt * 0.52);
      // Turned to the traveler while he stood, he turns back to the way before he takes it.
      if (this.setsOff > 0 && step.facing) {
        this.setsOff -= dt;
        if (!this.still) amos.turnTo(step.facing, dt, 9);
        amos.setStrideSpeed(0);
        amos.sample('Idle', dt, this.still);
        return;
      }
      this.path = step.path;
      amos.root.position.set(step.position.x, 0, step.position.z);
      if (step.facing) amos.steer(step.facing, this.still ? 10 : dt, 9);
      amos.setStrideSpeed(dt > 0 ? distance(position, step.position) / dt : 0);
      amos.sample(step.moving ? 'Walk' : 'Idle', dt, this.still);
    } else {
      // Waiting, he looks round for whoever he is walking with.
      if (dt > 0) this.setsOff = TURNS_TO_GO;
      if (!this.still) amos.turnTo(player, dt, 5);
      amos.setStrideSpeed(0);
      amos.sample('Idle', dt, this.still);
    }
    if (
      !this.requested &&
      distance(this.position()!, target) <= 1.2 &&
      distance(player, target) <= 2.6
    ) {
      this.requested = true;
      this.checkpoint();
    }
  }
  dispose(): void {
    /* Models belong to the region's scene. */
  }
}
