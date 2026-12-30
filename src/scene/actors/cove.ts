import { groundHeight } from '../../content/campaign/layouts';
import type { AssetLibrary } from '../assets';
import { ON_BENCH } from '../bench-motion';
import { Actor } from './actor';

const BENCH = { x: -5, z: 7 };

/** The traveler who rests on the bench by the cove's shelter, looking to the fire. */
export class CoveCompany {
  readonly actor: Actor;
  constructor(library: AssetLibrary) {
    this.actor = new Actor(library.instantiate('villager', 'cove-resting-company'), true);
    const { root } = this.actor;
    root.position.set(BENCH.x, groundHeight('sheltered-cove', BENCH) + ON_BENCH, BENCH.z);
    root.rotation.y = Math.PI;
    this.tick(0, true);
  }
  tick(dt: number, still: boolean): void {
    this.actor.sample('BenchSit', dt, still);
  }
}
