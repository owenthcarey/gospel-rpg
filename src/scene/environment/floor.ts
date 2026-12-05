import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Floor } from '../../content/campaign/layouts';
import { FLOOR_RINGS, floorMark, kerbStones, type KerbStone } from '../../content/floors';
import type { Point } from '../../game/types';
import type { AssetLibrary } from '../assets';
import { wornDisc } from '../presentation/ground';
import { scatter } from './cover';

/** What a threshing floor's kerb is built of: the kit's lake-worn rock, much smaller. */
export const KERB_ASSET = 'rock';

/**
 * A threshing floor: beaten earth painted on the ground with the crop spread over it, and
 * a kerb of stones as one thin-instanced submission. Scenery only: it is open ground, is
 * walked on like a path and never changes, so nothing here ticks.
 */
export class ThreshingFloor {
  private meshes: Mesh[] = [];
  /** The painted round itself, which answers both a walk and a right-click Examine. */
  readonly ground: Mesh;
  readonly kerb: readonly KerbStone[];
  /** A clear spot on the floor, in the world: see `floorMark`. */
  readonly mark: Vector3;
  constructor(
    library: AssetLibrary,
    readonly floor: Floor,
    height: (p: Point) => number,
  ) {
    this.ground = wornDisc(
      library.scene,
      'threshing-floor',
      floor,
      floor.radius,
      height,
      FLOOR_RINGS,
    );
    this.ground.metadata = { ground: true, examine: 'threshing-floor' };
    this.meshes.push(this.ground);
    const mark = floorMark(floor);
    this.mark = new Vector3(mark.x, height(mark), mark.z);
    this.kerb = kerbStones(floor);
    const stones = scatter(
      library,
      KERB_ASSET,
      'kerb',
      this.kerb.map((stone) =>
        Matrix.Compose(
          new Vector3(stone.size, stone.size * 0.8, stone.size),
          Quaternion.RotationAxis(Vector3.Up(), stone.turn),
          new Vector3(stone.x, height(stone) + 0.02, stone.z),
        ),
      ),
    );
    if (stones) this.meshes.push(stones);
  }
  dispose(): void {
    for (const mesh of this.meshes) {
      // The kerb shares the kit's material; the painted round owns its own.
      if (mesh === this.ground) mesh.material?.dispose();
      mesh.dispose(false, false);
    }
    this.meshes = [];
  }
}
