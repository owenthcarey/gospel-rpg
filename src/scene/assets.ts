import type { Scene } from '@babylonjs/core/scene';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import type { AssetContainer } from '@babylonjs/core/assetContainer';
import type { AnimationGroup } from '@babylonjs/core/Animations/animationGroup';
import type { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import '@babylonjs/loaders/glTF/2.0/glTFLoader';
import '@babylonjs/loaders/glTF/glTFFileLoader';
import '@babylonjs/loaders/glTF/2.0/Extensions/KHR_mesh_quantization';
import { convertContainer } from './environment/matte';
import { isActorAsset, isCreatureAsset, type AssetId } from '../content/assets';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import type { Geometry } from '@babylonjs/core/Meshes/geometry';
import { WARDROBES, crowdDress, dressColors, ownDress } from '../content/crowd-dress';
import type { ContactShadows } from './environment/contact';

/** Things of open work whose gaps still answer for them, as a classic clickbox does. */
export const OPEN_WORK: ReadonlySet<AssetId> = new Set<AssetId>([
  'nets',
  'supply_rack',
  'fish_rack',
]);

export interface Model {
  root: TransformNode;
  animations: AnimationGroup[];
  socket: (name: string) => TransformNode;
}
/** One library belongs to one region scene. It never shares disposable Babylon objects. */
export class AssetLibrary {
  private containers = new Map<AssetId, AssetContainer>();
  private dresses = new Map<string, Geometry>();
  private disposed = false;
  constructor(
    readonly scene: Scene,
    private shadow?: ShadowGenerator,
    private contact?: ContactShadows,
  ) {}
  async load(
    names: readonly AssetId[],
    progress: (loaded: number, total: number) => void,
  ): Promise<void> {
    const queue = [...new Set(names)];
    const total = queue.length;
    let loaded = 0;
    let failure: unknown;
    const results = await Promise.allSettled(
      Array.from({ length: Math.min(4, total) }, async () => {
        while (queue.length && !failure && !this.disposed) {
          const id = queue.shift()!;
          try {
            const container = await LoadAssetContainerAsync(
              import.meta.env.BASE_URL + 'assets/models/' + id + '.glb',
              this.scene,
              { pluginOptions: { gltf: { skipMaterials: true } } },
            );
            if (this.disposed) container.dispose();
            else {
              convertContainer(container, this.scene, id);
              for (const mesh of container.meshes) {
                mesh.receiveShadows = true;
              }
              this.containers.set(id, container);
              progress(++loaded, total);
            }
          } catch (error) {
            failure = error;
            throw error;
          }
        }
      }),
    );
    const rejected = results.find((result) => result.status === 'rejected');
    if (rejected?.status === 'rejected') {
      throw new Error(
        'The region could not load its models. Check your connection, then try again.',
        { cause: rejected.reason },
      );
    }
    if (this.disposed) throw new Error('Region loading was cancelled.');
    this.scene.metadata = { ...this.scene.metadata, assetInventory: [...this.containers.keys()] };
  }
  instantiate(id: AssetId, name = id as string, interactionId?: string): Model {
    const container = this.containers.get(id);
    if (!container || this.disposed) throw new Error('Missing region asset: ' + id);
    const instance = container.instantiateModelsToScene((node) => name + ':' + node, false, {
      // Clones share geometry and materials, but own their render lifecycle.
      // Hardware instances of off-scene container sources can stop submitting
      // after a shadow pass. Every placed model must render without shadows.
      doNotInstantiate: true,
    });
    const root = new TransformNode(name, this.scene);
    const visual = new TransformNode(name + ':visual', this.scene);
    visual.parent = root;
    // Preserve the established authored presentation orientation. In the final imported
    // geometry the face points toward -Z; Actor.face owns that heading correction.
    if (isActorAsset(id) || isCreatureAsset(id)) visual.rotation.y = Math.PI;
    for (const node of instance.rootNodes) node.parent = visual;
    for (const group of instance.animationGroups) group.stop();
    // Someone in a crowd wears one of their model's dresses; a named person stays as drawn,
    // unless they are drawn on someone else's model and wear their own clothes.
    this.dress(id, root, interactionId ?? crowdDress(id, name));
    for (const mesh of root.getChildMeshes()) {
      mesh.isPickable = Boolean(interactionId);
      const metadata = { interactionId, assetId: id, placement: name, renderedFrame: -1 };
      mesh.metadata = metadata;
      if (mesh instanceof Mesh && mesh.getTotalVertices())
        mesh.onAfterRenderObservable.add(() => {
          metadata.renderedFrame = this.scene.getFrameId();
        });
      this.shadow?.addShadowCaster(mesh);
    }
    if (interactionId && OPEN_WORK.has(id))
      this.shell(root, name, { interactionId, placement: name, clickbox: true });
    if (isActorAsset(id) && this.contact) {
      // Exploration actors share one ground-contact batch, including scene-owned company.
      // Register the placement root once, so carried props and individual skin meshes never
      // create extra blobs. Its final parent, seat offset and visibility are read each frame.
      this.contact.add(root);
      root.onDisposeObservable.addOnce(() => this.contact?.remove(root));
    }
    return {
      root,
      animations: instance.animationGroups,
      socket: (socketName) => {
        const socket = root.getChildTransformNodes(false).find(
          (node) =>
            node.name
              .split(':')
              .at(-1)!
              .replace(/\.\d+$/, '') === socketName,
        );
        if (!socket) throw new Error(id + ' is missing attachment ' + socketName);
        return socket;
      },
    };
  }
  /**
   * A thing of open work, a net of cords or a rack of slats, is picked across its whole frame
   * as a classic clickbox is, not only where the pointer meets a cord or slat: an undrawn box
   * over each of its meshes answers for the gaps. Babylon picks it while it is visible, and
   * draws nothing at no visibility.
   */
  private shell(root: TransformNode, placement: string, metadata: Record<string, unknown>): void {
    for (const mesh of root.getChildMeshes()) {
      if (!mesh.getTotalVertices()) continue;
      const { minimum, maximum } = mesh.getBoundingInfo().boundingBox;
      const size = maximum.subtract(minimum);
      const box = CreateBox(
        placement + ':clickbox',
        { width: size.x, height: size.y, depth: size.z },
        this.scene,
      );
      box.parent = mesh;
      box.position.copyFrom(minimum.add(maximum).scale(0.5));
      box.visibility = 0;
      box.isPickable = Boolean(metadata.interactionId);
      box.metadata = metadata;
    }
  }
  /**
   * Open-work scenery set out on its own answers Examine across its frame in the same way. Its
   * box takes no ordinary click, so the ground under it is walked to as before; only the
   * right-click that looks for scenery finds it. A batched copy has no box: the batch would
   * draw it.
   */
  sceneryShell(root: TransformNode, examine: string): void {
    this.shell(root, root.name, { examine, placement: root.name, clickbox: true });
  }
  dispose(): void {
    this.disposed = true;
    for (const container of this.containers.values()) container.dispose();
    this.containers.clear();
    for (const geometry of this.dresses.values()) geometry.dispose();
    this.dresses.clear();
  }
  /**
   * Give a clone a recoloured copy of its geometry, one shared per dress: a crowd member's by
   * the dress's number, a named person's own clothes by their id.
   */
  private dress(id: AssetId, root: TransformNode, choice: number | string | undefined): void {
    const wardrobe = WARDROBES[id];
    const dress =
      typeof choice === 'string'
        ? ownDress(id, choice)
        : choice
          ? wardrobe?.dresses[choice]
          : undefined;
    if (!dress || !wardrobe) return;
    for (const [index, mesh] of root.getChildMeshes().entries()) {
      if (!(mesh instanceof Mesh) || !mesh.geometry) continue;
      const colors = mesh.geometry.getVerticesData(VertexBuffer.ColorKind);
      if (!colors) continue;
      const key = `${id}-dress-${choice}-${index}`;
      let geometry = this.dresses.get(key);
      // Babylon disposes a geometry with the last mesh that used it, so a dress whose wearers
      // have all gone is made again for the next.
      if (!geometry || geometry.isDisposed()) {
        geometry = mesh.geometry.copy(key);
        const stride = colors.length / mesh.geometry.getTotalVertices();
        geometry.setVerticesData(
          VertexBuffer.ColorKind,
          dressColors(Float32Array.from(colors), stride, wardrobe, dress),
          false,
          stride,
        );
        this.dresses.set(key, geometry);
      }
      geometry.applyToMesh(mesh);
    }
  }
  /** Merge only explicitly supplied static, unpickable placements with one shared material. */
  batch(id: AssetId, models: readonly Model[]): void {
    if (models.length < 2) return;
    const meshes = models
      .flatMap((m) => m.root.getChildMeshes())
      .filter((m): m is Mesh => m instanceof Mesh && m.getTotalVertices() > 0);
    if (meshes.some((m) => m.isPickable || m.skeleton) || models.some((m) => m.animations.length))
      throw new Error('Only static scenery may be batched.');
    for (const mesh of meshes) {
      mesh.computeWorldMatrix(true);
      this.shadow?.removeShadowCaster(mesh);
    }
    const merged = Mesh.MergeMeshes(meshes, true, true, undefined, false, false);
    if (!merged) throw new Error('Could not batch scenery: ' + id);
    merged.name = 'scenery-batch:' + id;
    merged.isPickable = false;
    merged.receiveShadows = true;
    const metadata = { assetId: id, placement: merged.name, renderedFrame: -1 };
    merged.metadata = metadata;
    merged.onAfterRenderObservable.add(() => {
      metadata.renderedFrame = this.scene.getFrameId();
    });
    this.shadow?.addShadowCaster(merged);
    models.forEach((m) => m.root.dispose());
  }
}

export interface AssetVisibility {
  placed: number;
  enabled: number;
  drawn: number;
}
/** Draw callbacks complement presence checks: an enabled source is not proof of pixels. */
export function sceneAssets(scene: Scene): Record<string, AssetVisibility> {
  const result: Record<string, AssetVisibility> = {};
  for (const mesh of scene.meshes) {
    const id = mesh.metadata?.assetId as string | undefined;
    if (!id || !mesh.getTotalVertices()) continue;
    const value = (result[id] ??= { placed: 0, enabled: 0, drawn: 0 });
    value.placed++;
    if (
      mesh.isEnabled() &&
      mesh.isVisible &&
      mesh.visibility > 0 &&
      mesh.scaling.lengthSquared() > 0
    )
      value.enabled++;
    if (mesh.metadata.renderedFrame >= scene.getFrameId() - 1) value.drawn++;
  }
  return result;
}
