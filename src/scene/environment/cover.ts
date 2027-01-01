import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import type { Point } from '../../game/types';
import { GROUND_COVER, type AssetId } from '../../content/assets';
import { LAKE_BEACH, coastDistance } from '../../content/lake/coast';
import { SAND_REACH, isLand, shoreline } from '../../content/region';
import { pathDistance } from '../../content/terrain';
import { villageWays } from '../../content/ways';
import type { AssetLibrary } from '../assets';
import { fbm } from '../presentation/ground';

export interface CoverOptions {
  /** Square half-size around `center` to scatter within. */
  radius: number;
  center?: Point;
  /** Where cover may grow at all (land, outside buildings and water). */
  allowed: (p: Point) => boolean;
  /** Distance to the nearest worn path; cover thins toward and stays off paths. */
  pathDistance?: (p: Point) => number;
  height: (p: Point) => number;
  seed?: number;
  /** Relative density; 1 is a lush field. */
  density?: number;
  /** What the plants stand on, where the ground itself moves. */
  parent?: TransformNode;
}
const WEIGHTS: Record<(typeof GROUND_COVER)[number], number> = {
  grass_tuft: 1,
  flowers: 0.12,
  shrub: 0.06,
  pebbles: 0.08,
};
/**
 * The throw of a region's scatter where the one its name gives would leave broad ground bare, as
 * it did a third of the lanes' grass; they are trodden, and a little sparser than open country.
 */
const THROWS: Record<string, { seed: number; density: number }> = {
  'capernaum-lanes': { seed: 7, density: 0.7 },
  'galilee-water': { seed: 35, density: 1 },
};
export const regionScatter = (region: string): { seed: number; density: number } =>
  THROWS[region] ?? { seed: region.length, density: 1 };
/** Capernaum's own scatter, up the hillside and along the shore, off its roads to where they end. */
export function villageScatter(
  height: (p: Point) => number,
  walkable: (p: Point) => boolean,
): CoverOptions {
  const ways = villageWays();
  return {
    center: { x: -14, z: 3 },
    radius: 30,
    seed: 3,
    height,
    pathDistance: (p) => pathDistance(p, ways),
    allowed: (p) =>
      p.x < shoreline(p.z) - SAND_REACH &&
      p.x > -44 &&
      p.z > -36 &&
      p.z < 42 &&
      (!isLand(p) || walkable(p)),
  };
}
/** How near a plant comes to what stands on the crossing's banks and its islets. */
const BANK_ROOM: Partial<Record<AssetId, number>> = {
  house: 3.4,
  farm_shelter: 2.6,
  cove_headland: 2.2,
  split_rock: 1,
  rock: 1,
};
/** Whether a plant has room on the land about the crossing: inland of the sand, clear of things. */
export const bankGrows = (
  p: Point,
  decor: readonly (Point & { asset: AssetId; scale?: number })[],
) =>
  coastDistance('galilee-water', p)! < -LAKE_BEACH - 0.2 &&
  !decor.some(
    ({ asset, x, z, scale = 1 }) =>
      Math.hypot(p.x - x, p.z - z) < (BANK_ROOM[asset] ?? 0.6) * scale,
  );
const CAPS = { high: 2600, low: 420 };
/** Plants big enough to point at answer Examine; tufts and pebbles are the ground itself. */
const EXAMINED: ReadonlySet<string> = new Set(['shrub', 'flowers']);

function hash(x: number, z: number, seed: number): number {
  const n = Math.sin(x * 127.1 + z * 311.7 + seed * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

/** Deterministic placements for one scatter; exported for tests. */
export function coverPlacements(
  options: CoverOptions,
  quality: 'high' | 'low',
): Record<(typeof GROUND_COVER)[number], Matrix[]> {
  const out = Object.fromEntries(GROUND_COVER.map((id) => [id, [] as Matrix[]])) as Record<
    (typeof GROUND_COVER)[number],
    Matrix[]
  >;
  const seed = options.seed ?? 1;
  const density = (options.density ?? 1) * 0.72 * (quality === 'low' ? 0.3 : 1);
  const step = 1.15;
  const center = options.center ?? { x: 0, z: 0 };
  const cap = CAPS[quality];
  let count = 0;
  for (let gz = -options.radius; gz <= options.radius && count < cap; gz += step)
    for (let gx = -options.radius; gx <= options.radius && count < cap; gx += step) {
      const p = {
        x: center.x + gx + (hash(gx, gz, seed) - 0.5) * step,
        z: center.z + gz + (hash(gz, gx, seed + 3) - 0.5) * step,
      };
      if (!options.allowed(p)) continue;
      // Meadows cluster in broad patches instead of an even carpet.
      const meadow = fbm(p.x * 0.09 + seed, p.z * 0.09 - seed);
      const nearPath = options.pathDistance?.(p) ?? 99;
      if (nearPath < 0.9) continue;
      const edge = nearPath < 2.4 ? 1.6 : 1;
      if (hash(p.x, p.z, seed + 7) > (meadow - 0.25) * 1.6 * density * edge) continue;
      const roll = hash(p.z, p.x, seed + 11);
      let id: (typeof GROUND_COVER)[number] = 'grass_tuft';
      let acc = 0;
      const total = Object.values(WEIGHTS).reduce((a, b) => a + b, 0);
      for (const key of GROUND_COVER) {
        acc += WEIGHTS[key] / total;
        if (roll <= acc) {
          id = key;
          break;
        }
      }
      if (id === 'pebbles' && nearPath > 3.5) id = 'grass_tuft';
      const scale = (id === 'grass_tuft' ? 0.88 : 0.78) + hash(p.x + 1, p.z, seed) * 0.42;
      out[id].push(
        Matrix.Compose(
          new Vector3(scale, scale * (0.85 + hash(p.x, p.z + 2, seed) * 0.3), scale),
          Quaternion.RotationAxis(Vector3.Up(), hash(p.x + 5, p.z, seed) * Math.PI * 2),
          new Vector3(p.x, options.height(p) - 0.01, p.z),
        ),
      );
      count++;
    }
  return out;
}

/**
 * One kit model drawn many times in a single submission, wherever `matrices` put it.
 * Unpickable and never a navigation obstacle; `placement` names what it is for the asset
 * checks. Undefined when the model has nothing to draw.
 */
export function scatter(
  library: AssetLibrary,
  id: AssetId,
  placement: string,
  matrices: readonly Matrix[],
): Mesh | undefined {
  const model = library.instantiate(id, placement + ':' + id);
  const source = model.root
    .getChildMeshes()
    .find((m): m is Mesh => m instanceof Mesh && m.getTotalVertices() > 0);
  if (!source) {
    model.root.dispose();
    return undefined;
  }
  // Bake the glTF handedness conversion so instance matrices are plain world placements.
  source.computeWorldMatrix(true);
  const flat = new Mesh(placement + '-' + id, library.scene);
  source.geometry!.applyToMesh(flat);
  flat.makeGeometryUnique();
  flat.bakeTransformIntoVertices(source.getWorldMatrix());
  flat.material = source.material;
  model.root.dispose();
  flat.isPickable = false;
  flat.receiveShadows = true;
  flat.alwaysSelectAsActiveMesh = true;
  const buffer = new Float32Array(matrices.length * 16);
  matrices.forEach((m, i) => m.copyToArray(buffer, i * 16));
  flat.thinInstanceSetBuffer('matrix', buffer, 16, true);
  const metadata = { assetId: id, placement, renderedFrame: -1 };
  flat.metadata = metadata;
  flat.onAfterRenderObservable.add(() => {
    metadata.renderedFrame = library.scene.getFrameId();
  });
  return flat;
}

/**
 * An undrawn box around every copy of a scattered plant. A shrub is a spray of leaves and a
 * clump of flowers is stalks, so a right-click on the plant itself passed between them; the
 * box answers Examine for the whole plant. It takes no ordinary click and is never drawn, and
 * it is tested copy by copy on a right-click alone.
 */
function clickboxes(
  plant: Mesh,
  id: AssetId,
  matrices: readonly Matrix[],
): { box: Mesh; middles: Vector3[] } {
  // One plant's own extent: the mesh's bounds have grown to hold every copy.
  const positions = plant.getVerticesData(VertexBuffer.PositionKind)!;
  const minimum = new Vector3(Infinity, Infinity, Infinity),
    maximum = new Vector3(-Infinity, -Infinity, -Infinity);
  for (let i = 0; i < positions.length; i += 3) {
    const vertex = Vector3.FromArray(positions, i);
    minimum.minimizeInPlace(vertex);
    maximum.maximizeInPlace(vertex);
  }
  const size = maximum.subtract(minimum);
  const box = CreateBox(
    plant.name + '-clickbox',
    { width: size.x, height: size.y, depth: size.z },
    plant.getScene(),
  );
  const middle = minimum.add(maximum).scale(0.5);
  box.bakeTransformIntoVertices(Matrix.Translation(middle.x, middle.y, middle.z));
  const buffer = new Float32Array(matrices.length * 16);
  matrices.forEach((m, i) => m.copyToArray(buffer, i * 16));
  box.thinInstanceSetBuffer('matrix', buffer, 16, true);
  box.thinInstanceEnablePicking = true;
  box.thinInstanceRefreshBoundingInfo(false);
  box.visibility = 0;
  box.isPickable = false;
  box.metadata = { examine: id, placement: plant.metadata?.placement, clickbox: true };
  return { box, middles: matrices.map((m) => Vector3.TransformCoordinates(middle, m)) };
}

/**
 * Ground cover drawn with one thin-instanced mesh per kind. Unpickable, never a navigation
 * obstacle, and rebuilt when quality changes. Its shrubs and flowers answer Examine.
 */
export class GroundCover {
  private meshes: Mesh[] = [];
  private boxes: Mesh[] = [];
  private plants = new Map<string, Vector3[]>();
  constructor(
    private library: AssetLibrary,
    private options: CoverOptions,
  ) {}
  build(quality: 'high' | 'low'): void {
    this.dispose();
    const placements = coverPlacements(this.options, quality);
    for (const id of GROUND_COVER) {
      const matrices = placements[id];
      if (!matrices.length) continue;
      const mesh = scatter(this.library, id, 'ground-cover', matrices);
      if (!mesh) continue;
      this.meshes.push(mesh);
      if (this.options.parent) mesh.parent = this.options.parent;
      if (!EXAMINED.has(id)) continue;
      const { box, middles } = clickboxes(mesh, id, matrices);
      this.boxes.push(box);
      if (this.options.parent) box.parent = this.options.parent;
      this.plants.set(id, middles);
    }
  }
  /**
   * The middle of the shrub or flower clump nearest a point, passing over any a butterfly
   * from one of the `clear` flowers might wander in front of.
   */
  nearest(id: 'shrub' | 'flowers', to: Point, clear: readonly Point[] = []): Vector3 | undefined {
    let best: Vector3 | undefined;
    let least = Infinity;
    for (const at of this.plants.get(id) ?? []) {
      const d = Math.hypot(at.x - to.x, at.z - to.z);
      if (d >= least || clear.some((p) => Math.hypot(at.x - p.x, at.z - p.z) < 2.5)) continue;
      least = d;
      best = at;
    }
    return best;
  }
  get instances(): number {
    return this.meshes.reduce((n, m) => n + m.thinInstanceCount, 0);
  }
  dispose(): void {
    for (const mesh of this.meshes) mesh.dispose(false, false);
    for (const box of this.boxes) box.dispose();
    this.meshes = [];
    this.boxes = [];
    this.plants.clear();
  }
}
