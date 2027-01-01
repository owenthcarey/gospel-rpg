import { groundHeight } from '../../content/campaign/layouts';
import type { GameState, Point, Settings } from '../../game/types';
import type { AssetLibrary } from '../assets';
import { Actor } from './actor';
import { TakesPlace, coming } from './takes-place';

const BENCH = { x: -5, z: 7, rotation: Math.PI };
/** Down through the olives to the shelter, and in past the end of the bench. */
const TO_THE_SHELTER: readonly Point[] = [
  { x: 2.5, z: 21.5 },
  { x: 0.5, z: 14 },
  { x: -2.9, z: 10.6 },
  { x: -3.1, z: 8 },
];

/**
 * The traveler who rests on the bench by the cove's shelter, looking to the fire, once the cove
 * has been found again or the account told beside it.
 */
export class CoveCompany {
  readonly actor: Actor;
  private place: TakesPlace;
  private still = false;
  /** Whether he was there at the last look, if there has been one. */
  private was?: boolean;
  constructor(library: AssetLibrary) {
    this.actor = new Actor(library.instantiate('villager', 'cove-resting-company'), true);
    this.place = new TakesPlace(this.actor, BENCH, 'BenchSit', (at) =>
      groundHeight('sheltered-cove', at),
    );
    this.place.settled();
  }
  update({ lake }: GameState): void {
    const here = lake.trail.stage === 'complete' || lake.chapter.stage === 'complete';
    if (here && this.was === false && !this.still) this.place.comes(TO_THE_SHELTER);
    this.was = here;
    this.actor.root.setEnabled(here);
  }
  settings({ reducedMotion }: Settings): void {
    this.still = reducedMotion;
  }
  coming(name: string | undefined): TakesPlace | undefined {
    return coming([this.actor], [this.place], name);
  }
  tick(dt: number): void {
    this.place.tick(dt, this.still);
  }
  dispose(): void {
    this.actor.dispose();
  }
}
