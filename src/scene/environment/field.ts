import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Field } from '../../content/campaign/layouts';
import type { Point } from '../../game/types';
import type { AssetLibrary } from '../assets';
import { wornPaths, type PathSegment } from '../presentation/ground';
import { scatter } from './cover';

/** Meters between one sown row and the next, with bare earth showing between them. */
export const ROW_GAP = 0.5;
/** Meters each length of row takes along its furrow: the kit's piece is 0.9 m long. */
export const ROW_STEP = 0.8;
/** Meters of bare earth left round the crop at the edge of its field. */
export const HEADLAND = 0.35;
/** How tall the standing crop is, for the box a right-click finds. */
export const CROP_HEIGHT = 0.95;
const SOIL = ['#94754f', '#896b48', '#725b3e'];

export interface Stand extends Point {
  /** Radians each length of row is turned off its furrow, so the row is not ruled. */
  turn: number;
  /** How thick and how tall it stands beside the kit's piece, which is 1. */
  girth: number;
  height: number;
  /** Cut already: only the stubs are left. */
  stubble: boolean;
}

function hash(x: number, z: number, seed: number): number {
  const n = Math.sin(x * 127.1 + z * 311.7 + seed * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

/** Whether `p` is on the field's earth, or within `margin` meters of it. */
export function inField(field: Field, p: Point, margin = 0): boolean {
  return (
    Math.abs(p.x - field.x) <= field.width / 2 + margin &&
    Math.abs(p.z - field.z) <= field.depth / 2 + margin
  );
}

/** Where the reaping has got to: west of this line the field is stubble. */
export const reapedTo = (field: Field): number =>
  field.x - field.width / 2 + Math.min(field.width, field.reaped ?? 0);

/**
 * Every length of row in a field, west to east along furrows that run across it. Each row
 * starts a little further along than the last, so the lengths never line up from furrow to
 * furrow, and a reaper has left gaps in the stubble. Pure and seeded by the field's own
 * place, so the field stands the same on every visit.
 */
export function fieldStands(field: Field): Stand[] {
  const out: Stand[] = [];
  const seed = field.x * 3.1 + field.z * 1.7;
  const west = field.x - field.width / 2 + HEADLAND;
  const east = field.x + field.width / 2 - HEADLAND;
  const rows = Math.max(1, Math.floor((field.depth - 2 * HEADLAND) / ROW_GAP) + 1);
  const first = field.z - ((rows - 1) * ROW_GAP) / 2;
  const cut = reapedTo(field);
  for (let row = 0; row < rows; row++) {
    const z = first + row * ROW_GAP;
    const start = west + ROW_STEP / 2 + hash(row, 0.5, seed) * ROW_STEP * 0.5;
    for (let x = start; x <= east - ROW_STEP / 2 + 0.001; x += ROW_STEP) {
      // A length stands only if all of it is on the uncut side.
      const stubble = x - ROW_STEP / 2 < cut;
      if (stubble && hash(x, z, seed + 5) < 0.22) continue;
      out.push({
        x: x + (hash(x, z, seed + 1) - 0.5) * 0.08,
        z: z + (hash(z, x, seed + 2) - 0.5) * 0.08,
        turn: (hash(x, z, seed + 3) - 0.5) * 0.18,
        girth: 0.94 + hash(x + 1, z, seed) * 0.16,
        height: stubble ? 0.22 + hash(x, z + 1, seed) * 0.08 : 0.9 + hash(x, z + 1, seed) * 0.24,
        stubble,
      });
    }
  }
  return out;
}

/** The band of turned earth under a field, as one worn-path segment along its rows. */
export function soilBand(field: Field): PathSegment {
  // A worn path is drawn 1.26 times as wide as it is asked to be.
  return [
    { x: field.x - field.width / 2, z: field.z },
    { x: field.x + field.width / 2, z: field.z },
    field.depth / 1.26,
  ];
}

/**
 * A sown field: turned earth, and the crop standing on it in rows as one thin-instanced
 * submission. Scenery only: it blocks nobody and never changes, so nothing here ticks.
 */
export class CropField {
  private meshes: Mesh[] = [];
  /** An undrawn box over the standing crop, so right-click Examine can find thin stalks. */
  readonly target?: Mesh;
  readonly stands: readonly Stand[];
  constructor(
    library: AssetLibrary,
    readonly field: Field,
    height: (p: Point) => number,
  ) {
    this.stands = fieldStands(field);
    this.meshes.push(wornPaths(library.scene, 'field-soil', [soilBand(field)], height, SOIL));
    const crop = scatter(
      library,
      field.crop,
      'field',
      this.stands.map((stand) =>
        Matrix.Compose(
          new Vector3(stand.girth, stand.height, stand.girth),
          Quaternion.RotationAxis(Vector3.Up(), stand.turn),
          new Vector3(stand.x, height(stand) + 0.02, stand.z),
        ),
      ),
    );
    if (crop) this.meshes.push(crop);
    const cut = reapedTo(field);
    const east = field.x + field.width / 2 - HEADLAND;
    if (east - cut > ROW_STEP) {
      const middle = { x: (cut + east) / 2, z: field.z };
      this.target = CreateBox(
        'field-target',
        { width: east - cut, height: CROP_HEIGHT, depth: field.depth - 2 * HEADLAND + 0.3 },
        library.scene,
      );
      this.target.position.set(middle.x, height(middle) + CROP_HEIGHT / 2, middle.z);
      this.target.isVisible = false;
      this.target.isPickable = false;
      this.target.metadata = { examine: field.crop };
    }
  }
  dispose(): void {
    this.target?.dispose();
    for (const mesh of this.meshes) {
      // The crop shares the kit's material; the earth owns its own.
      if (mesh.name === 'field-soil') mesh.material?.dispose();
      mesh.dispose(false, false);
    }
    this.meshes = [];
  }
}
