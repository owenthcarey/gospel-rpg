import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { AssetLibrary, Model } from '../assets';
import type { Actor } from './actor';
import { pullOar } from '../presentation/attachments';
/**
 * Over a hull's base: the middle of a thwart for someone seated on it with their feet on the
 * boards, and the origin of whoever sits there.
 */
export const THWART = 0.61;
export const ON_THWART = 0.24;
/** A fitted seat/support in the ordinary or Gospel hull; earlier boats are unchanged. */
export function boatSupport(
  parent: TransformNode,
  name: string,
  width: number,
  depth: number,
  y: number,
  z: number,
): void {
  const seat = CreateBox(name, { width, depth, height: 0.08 }, parent.getScene());
  seat.parent = parent;
  seat.position.set(0, y, z);
  seat.isPickable = false;
  const material = new StandardMaterial(name + '-wood', parent.getScene());
  material.diffuseColor = Color3.FromHexString('#aa8e5e');
  material.specularColor = Color3.Black();
  seat.material = material;
}
/** Seconds in one stroke of the oars. */
const STROKE = 1.2;
/** The boat stopped, he brings the oars to rest by the shorter way, not from one frame to the next. */
const finish = (part: number, dt: number) =>
  part < STROKE / 2 ? Math.max(part - dt, 0) : part + dt < STROKE ? part + dt : 0;
/** How many times the blades have been taken forward and set in the water, this long into a row. */
const catches = (rowed: number) => Math.floor(rowed / STROKE + 0.25);

/** A hull, supported seated rower and two oars share one navigation transform. */
export class TravelerBoat {
  /** The hull's base under the rower's own origin. */
  static readonly BASE = -0.03;
  /** How much broader and longer it is than the model. */
  static readonly BEAM = 1.35;
  static readonly LENGTH = 1.25;
  readonly model: Model;
  private oars: TransformNode[] = [];
  private time = 0;
  private rowed = 0;
  private rested = 0;
  constructor(
    library: AssetLibrary,
    parent: TransformNode,
    private actor: Actor,
    /** The ring about the traveler's feet: under a hull it is only a stray arc past the planks. */
    ring?: TransformNode,
  ) {
    ring?.setEnabled(false);
    this.model = library.instantiate('boat', 'traveler-boat');
    this.model.root.parent = parent;
    this.model.root.scaling.set(TravelerBoat.BEAM, 1, TravelerBoat.LENGTH);
    this.model.root.position.y = TravelerBoat.BASE;
    boatSupport(parent, 'rower-seat', 1.45, 0.34, TravelerBoat.BASE + THWART, -0.45);
    actor.root.parent = parent;
    actor.root.position.set(0, TravelerBoat.BASE + ON_THWART, -0.45);
    for (const side of [-1, 1]) {
      const oar = library.instantiate('oar', 'traveler-oar-' + side).root;
      oar.parent = parent;
      this.oars.push(oar);
    }
  }
  /** Rows on, and says whether the oars have just taken the water. */
  pose(moving: boolean, dt: number, still: boolean): boolean {
    // A displayed rest pose is Row0. Start its next stroke from that same
    // authored pose, rather than returning to a hidden mid-stroke accumulator.
    if (still || (!moving && !dt)) this.time = 0;
    else this.time = moving ? this.time + dt : finish(this.time % STROKE, dt);
    const phase = (this.time % STROKE) / STROKE;
    // With motion held still the oars rest, but the boat goes on and is heard to be rowed.
    const before = this.rowed;
    this.rowed = still && moving ? before + dt : this.time;
    this.actor.root.position.set(0, TravelerBoat.BASE + ON_THWART, -0.45);
    this.actor.root.rotation.set(0, 0, 0);
    this.actor.sampleAt('Row', phase);
    // At his ease with the oars in his hands, he breathes and looks about him.
    this.rested = moving || still || this.time ? 0 : this.rested + dt;
    if (this.rested) this.actor.breathe(this.rested);
    const parent = this.model.root.parent as TransformNode;
    this.oars.forEach((oar, i) => {
      pullOar(oar, this.actor, parent, i ? 1 : -1, phase, { faces: -1, goes: 1 });
    });
    return moving && catches(this.rowed) > catches(before);
  }
}
