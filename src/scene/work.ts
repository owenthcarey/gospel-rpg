import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import type { WorkTarget, ScreenPreview } from '../content/exploration/work';
import { REST_LAYOUTS, supplyPosition } from '../game/galilee/arrangement';
import type { GameState } from '../game/types';
import { checkArrangement } from '../game/galilee/arrangement';
import { groundHeight } from '../content/campaign/layouts';
import { cameraPose, type CameraPose } from './presentation/framing';

export interface WorkRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}
interface CameraBookmark {
  alpha: number;
  beta: number;
  radius: number;
  target: Vector3;
  min: number | null;
  max: number | null;
}

/**
 * The approach to a resting place is a trodden strip of earth, clay-red where the screen
 * blocks it; a proposed screen is a ghost of pale reed, clay where it would not stand.
 */
export const APPROACH = { open: '#a58c60', blocked: '#8a4f33' } as const;
export const PROPOSAL = { supported: '#eadfbd', unsupported: '#c0703f' } as const;

/** Presentation owns temporary camera/preview geometry; it never writes GameState. */
export class WorkPresentation {
  private bookmark?: CameraBookmark;
  private target?: WorkTarget;
  private bounds?: WorkRect;
  private cameraGoal?: Vector3;
  private ring: Mesh;
  private approach: Mesh;
  private preview: Mesh[] = [];
  private gold: StandardMaterial;
  private proposal: StandardMaterial;
  private approachMaterial: StandardMaterial;
  private openKey = '';
  private needsFrame = false;
  /** Opened, and not yet drawn: the first look is a cut, as at a talk, aim and all. */
  private opening = false;
  constructor(
    private scene: Scene,
    private camera: ArcRotateCamera,
    private canvas: HTMLCanvasElement,
  ) {
    this.gold = this.material('work-selection-gold', '#e9c36a');
    this.proposal = this.material('work-proposal', PROPOSAL.supported);
    this.approachMaterial = this.material('work-approach', APPROACH.open);
    // Earth takes the light as the path does, without the selection's glow.
    this.approachMaterial.emissiveColor = Color3.Black();
    this.ring = CreateTorus(
      'selected-work-target',
      { diameter: 1.3, thickness: 0.035, tessellation: 32 },
      scene,
    );
    this.ring.material = this.gold;
    this.approach = CreateGround('work-southern-approach', { width: 1, height: 1.6 }, scene);
    this.approach.material = this.approachMaterial;
    // A broken outline distinguishes proposed placement from solid, placed furniture.
    for (let i = 0; i < 18; i++) {
      const part = CreateBox(
        'work-screen-preview-' + i,
        { width: i < 12 ? 0.24 : 0.045, height: i < 12 ? 0.045 : 0.38, depth: 0.045 },
        scene,
      );
      part.material = this.proposal;
      this.preview.push(part);
    }
    for (const mesh of [this.ring, this.approach, ...this.preview]) {
      mesh.isPickable = false;
      mesh.setEnabled(false);
    }
  }
  private material(name: string, hex: string): StandardMaterial {
    const material = new StandardMaterial(name, this.scene);
    material.diffuseColor = Color3.FromHexString(hex);
    material.emissiveColor = material.diffuseColor.scale(0.25);
    material.specularColor = Color3.Black();
    return material;
  }
  get active(): boolean {
    return !!this.target;
  }
  get focusPoint(): Vector3 | undefined {
    return this.cameraGoal;
  }
  get id(): string | undefined {
    return this.target?.id;
  }
  select(target: WorkTarget | undefined, state: GameState, preview?: ScreenPreview): void {
    if (!target) {
      this.clear();
      return;
    }
    if (!this.bookmark) {
      this.opening = true;
      this.bookmark = {
        alpha: this.camera.alpha,
        beta: this.camera.beta,
        radius: this.camera.radius,
        target: this.camera.target.clone(),
        min: this.camera.lowerRadiusLimit,
        max: this.camera.upperRadiusLimit,
      };
    }
    const changed = this.target?.id !== target.id;
    this.target = target;
    if (changed) {
      this.needsFrame = true;
      this.openKey = '';
    }
    const height = groundHeight(state.region, target.point);
    this.ring.position.set(target.point.x, height + 0.055, target.point.z);
    this.ring.setEnabled(true);
    this.cameraGoal = new Vector3(
      target.focus.center.x,
      groundHeight(state.region, target.focus.center),
      target.focus.center.z,
    );
    this.preview.forEach((mesh) => mesh.setEnabled(false));
    this.approach.setEnabled(!!target.site);
    if (target.site) {
      const site = REST_LAYOUTS[target.site];
      const p = { x: site.x, z: site.z - 2.35 };
      this.approach.position.set(p.x, groundHeight(state.region, p) + 0.045, p.z);
      const direction = preview?.direction ?? state.galilee.shelter.screen;
      const blocked =
        state.galilee.shelter.site === target.site &&
        state.galilee.shelter.placed.includes('screen') &&
        direction === 2;
      this.approachMaterial.diffuseColor = Color3.FromHexString(
        blocked ? APPROACH.blocked : APPROACH.open,
      );
      // A diagonal marking is visible when the proposed or committed approach is blocked.
      this.approach.rotation.y = blocked ? Math.PI / 4 : 0;
      this.approach.scaling.x = blocked ? 0.4 : 1;
    }
    if (preview) this.showPreview(state, preview);
    this.scene.metadata = {
      ...this.scene.metadata,
      work: { target: target.id, preview: preview ?? null },
    };
  }
  private showPreview(s: GameState, preview: ScreenPreview): void {
    const p = supplyPosition(preview.site, 'screen', preview.direction),
      y = groundHeight(s.region, p) + 0.06;
    const angle = (preview.direction * Math.PI) / 2;
    const supported = checkArrangement({ ...s.galilee.shelter, screen: preview.direction }).ready;
    this.proposal.diffuseColor = Color3.FromHexString(
      supported ? PROPOSAL.supported : PROPOSAL.unsupported,
    );
    this.preview.forEach((mesh, i) => {
      const top = i >= 6,
        n = i % 6;
      const x = i < 12 ? (n - 2.5) * 0.28 : i < 15 ? -0.82 : 0.82;
      mesh.position.set(
        p.x + Math.cos(angle) * x,
        y + (i < 12 ? (top ? 1.65 : 0.05) : 0.35 + ((i - 12) % 3) * 0.51),
        p.z - Math.sin(angle) * x,
      );
      mesh.rotation.y = angle;
      mesh.setEnabled(true);
    });
  }
  setBounds(rect?: WorkRect): void {
    // The panel goes a frame before the work does: nothing is framed afresh for that one.
    if (rect || !this.target) this.bounds = rect;
  }
  frame(): void {
    this.needsFrame = true;
  }
  tick(reduced: boolean, dt: number): void {
    if (!this.target || !this.cameraGoal) return;
    const w = Math.max(1, this.canvas.clientWidth),
      h = Math.max(1, this.canvas.clientHeight);
    const rect = this.bounds;
    // The share of the canvas the actual panel leaves open, with large text and landscape
    // reflow: what stands to the left of a side panel, or above one along the foot.
    const side = rect ? rect.left > w * 0.2 : w >= 700;
    const open = side
      ? { width: Math.max(0.2, (rect?.left ?? w - 360) / w), height: 1 }
      : { width: 1, height: Math.max(0.35, (rect?.top ?? h * 0.56) / h) };
    const key = [w, h, open.width, open.height].join(':');
    if (key !== this.openKey) {
      this.openKey = key;
      this.needsFrame = true;
    }
    const slope = Math.tan(this.camera.fov / 2);
    if (this.needsFrame) {
      // The field of view spans the whole canvas; the work must fit the open share of it.
      const fit = Math.min(open.height, (w * open.width) / h);
      const radius = (this.target.focus.radius / slope / fit) * 1.25;
      this.camera.lowerRadiusLimit = 6;
      this.camera.upperRadiusLimit = Math.max(45, radius * 1.5);
      this.camera.radius = radius;
      this.camera.alpha = -Math.PI / 2 - 0.2;
      this.camera.beta = 0.68;
      this.needsFrame = false;
    }
    // The world runs on under the panel and out to the window's edges, as it does under the
    // rest of the interface; the camera is moved aside so the work stands in the open share.
    this.camera.targetScreenOffset.set(
      (open.width - 1) * this.camera.radius * slope * (w / h),
      (1 - open.height) * this.camera.radius * slope,
    );
    if (reduced || this.opening) this.camera.target.copyFrom(this.cameraGoal);
    else
      Vector3.LerpToRef(
        this.camera.target,
        this.cameraGoal,
        1 - Math.exp(-dt * 8),
        this.camera.target,
      );
    this.opening = false;
  }
  /** The view as it is drawn, with its aim moved over rather than the picture moved aside. */
  get view(): CameraPose {
    const pose = cameraPose(this.camera),
      { alpha, beta } = pose,
      aside = this.camera.targetScreenOffset;
    const right = new Vector3(-Math.sin(alpha), 0, Math.cos(alpha)),
      up = new Vector3(
        -Math.cos(alpha) * Math.cos(beta),
        Math.sin(beta),
        -Math.sin(alpha) * Math.cos(beta),
      );
    pose.target.subtractInPlace(right.scale(aside.x)).subtractInPlace(up.scale(aside.y));
    return pose;
  }
  clear(): void {
    if (this.bookmark) {
      const b = this.bookmark;
      this.camera.alpha = b.alpha;
      this.camera.beta = b.beta;
      this.camera.radius = b.radius;
      this.camera.target.copyFrom(b.target);
      this.camera.lowerRadiusLimit = b.min;
      this.camera.upperRadiusLimit = b.max;
      this.camera.inertialAlphaOffset =
        this.camera.inertialBetaOffset =
        this.camera.inertialRadiusOffset =
          0;
    }
    this.camera.targetScreenOffset.set(0, 0);
    this.bookmark = undefined;
    this.target = undefined;
    this.cameraGoal = undefined;
    this.bounds = undefined;
    this.ring.setEnabled(false);
    this.approach.setEnabled(false);
    this.preview.forEach((m) => m.setEnabled(false));
    this.scene.metadata = { ...this.scene.metadata, work: null };
  }
  dispose(): void {
    this.clear();
    [this.ring, this.approach, ...this.preview].forEach((m) => m.dispose());
    [this.gold, this.proposal, this.approachMaterial].forEach((m) => m.dispose());
  }
}
