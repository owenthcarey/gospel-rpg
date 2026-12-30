import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import { CreateLines } from '@babylonjs/core/Meshes/Builders/linesBuilder';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateTube } from '@babylonjs/core/Meshes/Builders/tubeBuilder';
import type { LinesMesh } from '@babylonjs/core/Meshes/linesMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Color3, Vector3 } from '@babylonjs/core/Maths/math';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Scene } from '@babylonjs/core/scene';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { AssetId } from '../content/assets';
import { capernaumScenery, villagePatches } from '../content/harbor/scenery';
import { LANDING_STONES } from '../content/surfaces';
import {
  HARBOR_CELLS,
  harborPosition,
  cargoPosition,
  plankPosition,
  traceHarbor,
} from '../game/harbor/arrangement';
import type { HarborState } from '../game/harbor/types';
import type { AssetLibrary, Model } from './assets';
import { interiorTextiles } from './presentation/interiors';
import { wornAreas } from './presentation/ground';

function matte(scene: Scene, name: string, color: string): StandardMaterial {
  const m = new StandardMaterial(name, scene);
  m.diffuseColor = Color3.FromHexString(color);
  m.specularColor = Color3.Black();
  return m;
}
/** Return independently placed awnings so the world can clear only the blocking canopy. */
export function dressVillage(scene: Scene, library: AssetLibrary, region: string): TransformNode[] {
  if (region === 'gathering-house' || region === 'bakehouse') interiorTextiles(scene, region);
  const batches = new Map<AssetId, Model[]>();
  const awnings: TransformNode[] = [];
  for (const p of capernaumScenery[region] ?? []) {
    const model = library.instantiate(p.asset, 'village-detail:' + p.asset);
    model.root.position.set(p.x, p.y ?? 0, p.z);
    model.root.rotation.y = p.rotation ?? 0;
    model.root.scaling.setAll(p.scale ?? 1);
    if (p.asset === 'door_awning') {
      awnings.push(model.root);
      continue;
    }
    const group = batches.get(p.asset) ?? [];
    group.push(model);
    batches.set(p.asset, group);
  }
  for (const [id, models] of batches) library.batch(id, models);
  // Rooms are laid with flagstones, so worn earth belongs only outdoors.
  const inside = region === 'gathering-house' || region === 'bakehouse';
  if (!inside && villagePatches[region]?.length) wornAreas(scene, villagePatches[region]!, false);
  return awnings;
}

/** The same coordinates power the solver, readable plan, geometry and storage bays. */
export class HarborPresentation {
  private plank: Model;
  private nets: Model;
  private jars: Model;
  private rope: Mesh;
  private route: LinesMesh;
  constructor(
    private scene: Scene,
    library: AssetLibrary,
  ) {
    const stones: Model[] = [];
    for (const cell of HARBOR_CELLS.filter((c) => c.x !== 1)) {
      const p = harborPosition(cell),
        m = library.instantiate('quay_stones', 'landing-stone');
      m.root.position.set(p.x, 0, p.z);
      // Each cell turned its own way, so the paving does not repeat like tiles.
      m.root.rotation.y = (((cell.x * 3 + cell.z * 5) % 4) * Math.PI) / 2;
      stones.push(m);
    }
    library.batch('quay_stones', stones);
    const wet = CreateGround('landing-wet-strip', { width: 1.15, height: 3.45 }, scene);
    const center = harborPosition({ x: 1, z: 1 });
    wet.position.set(center.x, 0.018, center.z);
    wet.material = matte(scene, 'landing-water-marks', '#678f91');
    wet.isPickable = false;
    // The quay's edges shade the water below them, so the strip reads as water standing in a
    // gap between the stones and not as paint laid on the ground.
    const bands = [-1, 1].map((side) => {
      const band = CreateGround('landing-wet-shade', { width: 0.12, height: 3.45 }, scene);
      band.position.set(center.x + side * 0.515, 0.02, center.z);
      return band;
    });
    const shade = Mesh.MergeMeshes(bands, true)!;
    shade.name = 'landing-wet-shade';
    shade.material = matte(scene, 'landing-water-shade', '#4c7276');
    shade.isPickable = false;
    this.plank = library.instantiate('crossing_plank', 'working-crossing-plank', 'harbor-plank');
    this.nets = library.instantiate('net_folded', 'working-net-cargo', 'harbor-nets');
    this.nets.root.scaling.setAll(0.75);
    this.jars = library.instantiate('amphora', 'working-jar-cargo', 'harbor-jars');
    this.jars.root.scaling.setAll(0.7);
    const entry = harborPosition({ x: 0, z: 1 });
    this.rope = CreateTube(
      'landing-loose-rope',
      {
        path: [
          new Vector3(entry.x - 0.48, 0.12, entry.z - 0.49),
          new Vector3(entry.x - 0.15, 0.08, entry.z),
          new Vector3(entry.x - 0.48, 0.12, entry.z + 0.49),
        ],
        radius: 0.032,
        tessellation: 6,
      },
      scene,
    );
    this.rope.material = matte(scene, 'landing-flax', '#ccb780');
    this.rope.isPickable = true;
    this.rope.metadata = { interactionId: 'harbor-entrance', examine: 'loose-rope' };
    // Each storage bay is marked by a reed mat laid on the ground for the cargo to stand on,
    // woven across and bound at its edge. A bare rope hoop read as a selection ring.
    const reed = matte(scene, 'landing-bay-reed', '#a99462'),
      weave = matte(scene, 'landing-bay-weave', '#8f7a48');
    for (const [id, c] of [
      ['nets', { x: 0, z: 3.1 }],
      ['jars', { x: 2, z: -1.1 }],
    ] as const) {
      const p = harborPosition(c);
      const parts = [
        { w: 0.92, d: 0.82, y: 0.007, h: 0.01, x: 0, z: 0, m: reed },
        ...[-0.29, -0.1, 0.1, 0.29].map((z) => ({
          w: 0.88,
          d: 0.035,
          y: 0.0135,
          h: 0.003,
          x: 0,
          z,
          m: weave,
        })),
        ...[-0.43, 0.43].map((x) => ({ w: 0.06, d: 0.84, y: 0.009, h: 0.014, x, z: 0, m: weave })),
      ].map((b, i) => {
        const box = CreateBox(
          'landing-storage-' + id + '-' + i,
          { width: b.w, depth: b.d, height: b.h },
          scene,
        );
        box.position.set(p.x + b.x, b.y, p.z + b.z);
        box.material = b.m;
        return box;
      });
      const bay = Mesh.MergeMeshes(parts, true, true, undefined, false, true)!;
      bay.name = 'landing-storage-' + id;
      bay.isPickable = false;
    }
    this.route = CreateLines(
      'landing-tested-route',
      { points: [Vector3.Zero(), new Vector3(0.01, 0, 0)], updatable: false },
      scene,
    );
    this.route.isPickable = false;
  }
  update(h: HarborState): void {
    const p = plankPosition(h),
      n = cargoPosition(h, 'nets'),
      j = cargoPosition(h, 'jars');
    this.plank.root.position.set(p.x, 0.08, p.z);
    this.plank.root.rotation.y = (h.turn * Math.PI) / 2;
    this.nets.root.position.set(n.x, h.cargo.nets ? 0.02 : LANDING_STONES, n.z);
    // Left on the stones it is heaped deep enough to read as a load in the way; stowed in
    // its bay it lies spread flat, low enough to step past.
    if (h.cargo.nets) this.nets.root.scaling.setAll(0.75);
    else this.nets.root.scaling.set(0.9, 2.6, 0.9);
    this.jars.root.position.set(j.x, h.cargo.jars ? 0 : LANDING_STONES, j.z);
    this.rope.setEnabled(!h.cleared);
    this.route.dispose();
    const trace = traceHarbor(h);
    const points = trace.path.map((cell) => {
      const p = harborPosition(cell);
      return new Vector3(p.x, 0.27, p.z);
    });
    this.route = CreateLines(
      'landing-tested-route',
      { points: points.length > 1 ? points : [Vector3.Zero(), new Vector3(0.01, 0, 0)] },
      this.scene,
    );
    this.route.color = Color3.FromHexString(trace.route ? '#fff0af' : '#e6ae70');
    this.route.isPickable = false;
    this.route.setEnabled(h.tested && points.length > 1);
  }
}
