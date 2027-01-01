import type { GameState, Settings } from '../../game/types';
import type { ExplorationRegion } from '../../game/campaign/types';
import { heldAssets, lifePresentation } from '../../content/life/presentation';
import type { AssetId } from '../../content/assets';
import type { HeldItem } from '../../game/campaign/types';
import { LOW_SHELF_TOP, LOW_SHELVES } from '../../content/campaign/layouts';
import type { AssetLibrary, Model } from '../assets';
import { Actor, ownMoment } from './actor';
import { TakesPlace, coming, type Place } from './takes-place';

/** To the mended landing bench, along the shore path and round the mat. */
const TO_THE_BENCH = [
  { x: -10, z: 10.4 },
  { x: 3, z: 10.4 },
  { x: 4.9, z: 9 },
  { x: 4.4, z: 7.9 },
];
/** In at Hannah's door, and round either end of the bench at her table. */
const TO_THE_TABLE = [-1, 1].map((side) => [
  { x: 0, z: side < 0 ? -4.6 : -5.8 },
  { x: side * 1.7, z: -1 },
  { x: side * 1.7, z: 1.05 },
]);

type Hold = { scale?: number; x?: number; y?: number; z?: number; tilt?: number };
const IN_BOTH_HANDS: Hold = { scale: 0.88, z: -0.05 };
/**
 * How each carried thing sits, from the point under both hands where a basket's foot goes. Flat
 * things are gripped at the height of the hands, not hung beneath them, and a scoop by its handle.
 */
const HOLDS: Partial<Record<HeldItem, Hold>> = {
  'sewing-pouch': { scale: 1, z: -0.07 },
  'empty-jug': IN_BOTH_HANDS,
  'water-jug': IN_BOTH_HANDS,
  'rest-water': IN_BOTH_HANDS,
  'rest-screen': { scale: 0.42, y: -0.25, z: -0.07 },
  'rest-mat': { scale: 0.42, y: 0.13 },
  'lashing-cord': { y: 0.1 },
  'wood-brace': { y: 0.08 },
  'cart-handle': { y: 0.14, z: 0.24 },
  'channel-scoop': { x: 0.25, y: 0.14, z: 0.33, tilt: -0.25 },
};

/** Saved story state determines every prop; ambient company never replaces Amos. */
export class LifeActivity {
  private held = new Map<string, Model>();
  private props = new Map<string, Model>();
  private company: Actor[] = [];
  private places: TakesPlace[] = [];
  private resting?: { actor: Actor; place: TakesPlace };
  /** Who was on the bench and at the table when last looked at, once that has been. */
  private were?: { bench: boolean; table: boolean };
  private still = false;
  constructor(
    library: AssetLibrary,
    player: Actor,
    private region: ExplorationRegion,
  ) {
    for (const [id, asset] of Object.entries(heldAssets)) {
      const model = library.instantiate(asset, 'held-' + id);
      player.attach(model);
      const { scale = 0.8, x = 0, y = 0, z = 0, tilt = 0 } = HOLDS[id as HeldItem] ?? {};
      model.root.scaling.setAll(scale);
      model.root.position.set(x, y, z);
      model.root.rotation.x = tilt;
      if (region === 'galilee-water') {
        // Ownership remains in the same one-item slot; rowing hands stay free.
        model.root.parent = player.root.parent;
        model.root.position.set(0.35, 0.07, 1);
        model.root.rotation.set(0, Math.PI / 2, 0);
      }
      model.root.setEnabled(false);
      this.held.set(id, model);
    }
    const prop = (id: string, asset: AssetId, x: number, y: number, z: number, target?: string) => {
      const model = library.instantiate(asset, 'life-' + id, target);
      model.root.position.set(x, y, z);
      this.props.set(id, model);
      return model;
    };
    if (region === 'capernaum') {
      prop('pouch', 'sewing_pouch', 4, 0, -10, 'sewing-rest');
      for (const asset of ['bench_loose', 'bench_lashed', 'bench_braced'] as const)
        prop(asset, asset, 3, 0, 7, 'landing-bench');
      prop('pieces', 'bench_pieces', 3, 0.02, 7);
      const basket = prop('cord-basket', 'basket_empty', 1, 0, 3, 'cord-basket').root;
      basket.scaling.setAll(0.7);
      for (const mesh of basket.getChildMeshes())
        mesh.metadata = { ...mesh.metadata, examine: 'cord-basket' };
      prop('cord', 'lashing_cord', 1, 0.32, 3, 'cord-basket');
      this.resting = this.seated(library, 'life-resting-neighbor', {
        x: 3.45,
        z: 7,
        rotation: Math.PI,
      });
    }
    if (region === 'capernaum-lanes') {
      prop('pouch', 'sewing_pouch', 6.75, 0, 5.3);
      prop('thread', 'thread_clue', -9, 0.03, -2, 'thread-clue');
    }
    if (region === 'bakehouse') {
      // Each lies along its own low shelf, where every account of them says it is kept.
      const [west, east] = LOW_SHELVES;
      const cloth = prop('cloth', 'mending_cloth', west.x, LOW_SHELF_TOP, west.z, 'cloth-clue');
      cloth.root.scaling.setAll(0.8);
      cloth.root.rotation.y = -Math.PI / 2;
      const brace = prop('brace', 'wood_brace', east.x, LOW_SHELF_TOP, east.z, 'brace-shelf');
      brace.root.rotation.y = Math.PI / 2 + 0.08;
    }
    if (region === 'capernaum-lanes' || region === 'bakehouse') {
      for (let i = 0; i < 2; i++) {
        const outdoor = region === 'capernaum-lanes';
        const guest = this.seated(library, 'life-table-neighbor-' + i, {
          x: (outdoor ? 6 : 0) + (i ? 0.5 : -0.5),
          z: outdoor ? 1.7 : 0.6,
          rotation: Math.PI,
        });
        guest.actor.begins = ownMoment(i);
        this.company.push(guest.actor);
        this.places.push(guest.place);
      }
    }
  }
  private seated(library: AssetLibrary, name: string, at: Place) {
    const actor = new Actor(library.instantiate('villager', name), true),
      place = new TakesPlace(actor, at);
    place.settled();
    return { actor, place };
  }
  update(s: GameState): void {
    const p = lifePresentation(s);
    for (const [id, model] of this.held) model.root.setEnabled(s.campaign.carrying === id);
    // The shore's own lie there from the first day. They came all at once as the first chapter
    // was completed, a few steps from whoever had completed it.
    const lying = p.active || this.region === 'capernaum';
    for (const model of this.props.values()) model.root.setEnabled(lying);
    if (this.region === 'capernaum') {
      this.props.get('pouch')!.root.setEnabled(p.pouchAtShore);
      for (const id of ['bench_loose', 'bench_lashed', 'bench_braced'])
        this.props.get(id)!.root.setEnabled(p.benchAsset === id);
      this.props.get('pieces')!.root.setEnabled(true);
      this.props
        .get('pieces')!
        .root.position.set(p.piecesCleared ? 4.45 : 3, 0.02, p.piecesCleared ? 7.45 : 7);
      this.props
        .get('cord')!
        .root.setEnabled(
          s.campaign.carrying !== 'lashing-cord' &&
            !(
              s.life.bench.method === 'lashing' &&
              ['fitted', 'complete'].includes(s.life.bench.stage)
            ),
        );
    }
    if (this.region === 'capernaum-lanes')
      this.props.get('pouch')!.root.setEnabled(p.pouchWithRuth);
    if (this.region === 'bakehouse')
      this.props
        .get('brace')!
        .root.setEnabled(
          p.active &&
            s.campaign.carrying !== 'wood-brace' &&
            !(
              s.life.bench.method === 'brace' && ['fitted', 'complete'].includes(s.life.bench.stage)
            ),
        );
    const are = {
      bench: p.active && p.benchOccupied,
      table: p.tableCompany === (this.region === 'capernaum-lanes' ? 'courtyard' : 'bakehouse'),
    };
    // Made ready while the traveler is by, a place is come to; Hannah hears of hers indoors.
    if (are.bench && this.were?.bench === false && !this.still)
      this.resting?.place.comes(TO_THE_BENCH);
    if (are.table && this.were?.table === false && !this.still && this.region === 'bakehouse')
      this.places.forEach((place, i) => place.comes(TO_THE_TABLE[i]!));
    this.were = are;
    this.resting?.actor.root.setEnabled(are.bench);
    for (const actor of this.company) actor.root.setEnabled(are.table);
  }
  /** Whoever goes by that name, if they are still on their way here. */
  coming(name: string | undefined): TakesPlace | undefined {
    return this.resting
      ? coming([this.resting.actor], [this.resting.place], name)
      : coming(this.company, this.places, name);
  }
  settings(s: Settings): void {
    this.still = s.reducedMotion;
  }
  tick(dt: number): void {
    this.resting?.place.tick(dt, this.still);
    for (const place of this.places) place.tick(dt, this.still);
  }
}
