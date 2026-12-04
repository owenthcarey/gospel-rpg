import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Field } from '../../content/campaign/layouts';
import {
  HEADLAND,
  SOWING,
  fieldRows,
  fieldStands,
  reapedTo,
  type Stand,
} from '../../content/fields';
import type { Point } from '../../game/types';
import type { AssetLibrary } from '../assets';
import { wornPaths, type PathSegment } from '../presentation/ground';
import { scatter } from './cover';

export { HEADLAND, fieldStands, inField, reapedTo, type Stand } from '../../content/fields';
/** Wheat's own measures, by their older names. */
export const ROW_GAP = SOWING.wheat.gap;
export const ROW_STEP = SOWING.wheat.step;
export const CROP_HEIGHT = SOWING.wheat.height;
const SOIL = ['#94754f', '#896b48', '#725b3e'];

/** The band of turned earth under a field, as one worn-path segment along its rows. */
export function soilBand(field: Field): PathSegment {
  // A worn path is drawn 1.26 times as wide as it is asked to be.
  return [
    { x: field.x - field.width / 2, z: field.z },
    { x: field.x + field.width / 2, z: field.z },
    field.depth / 1.26,
  ];
}

/** The earth to paint under a field: one band, or a hoed bed under each row of vines. */
export function soilBeds(field: Field): PathSegment[] {
  const bed = SOWING[field.crop].bed;
  if (bed === undefined) return [soilBand(field)];
  return fieldRows(field).map((row) => [
    { x: row.from - 0.15, z: row.z },
    { x: row.to + 0.15, z: row.z },
    bed / 1.26,
  ]);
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
    this.meshes.push(wornPaths(library.scene, 'field-soil', soilBeds(field), height, SOIL));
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
    const sow = SOWING[field.crop];
    const cut = reapedTo(field);
    const east = field.x + field.width / 2 - HEADLAND;
    if (east - cut > sow.step) {
      const middle = { x: (cut + east) / 2, z: field.z };
      this.target = CreateBox(
        'field-target',
        { width: east - cut, height: sow.height, depth: field.depth - 2 * HEADLAND + 0.3 },
        library.scene,
      );
      this.target.position.set(middle.x, height(middle) + sow.height / 2, middle.z);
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
