import { Scene } from '@babylonjs/core/scene';
import type { Engine } from '@babylonjs/core/Engines/engine';
import type { Observer } from '@babylonjs/core/Misc/observable';
import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Settings } from '../../game/types';
import { environmentFor } from '../../content/environment';
import { isSoftwareRenderer, StageEnvironment } from '../environment/stage';
import { WaterPresentation } from '../presentation/water';
import { backdropTerrain, fbm } from '../presentation/ground';
import { PausedCadence } from '../presentation/cadence';

/** How far the view turns to either side as it drifts, in radians. */
const SWAY = 0.035;

/**
 * The welcome backdrop: dawn over the lake, built entirely from code. It requests no models,
 * saves nothing and is disposed when the first journey region opens.
 */
export class TitleView {
  readonly scene: Scene;
  private camera: ArcRotateCamera;
  private stage: StageEnvironment;
  private water: WaterPresentation;
  private boats: { root: TransformNode; homeX: number; homeZ: number; scale: number }[] = [];
  private boxAt?: { left: number; right: number };
  private boxRead = -Infinity;
  private time = 0;
  private last = 0;
  private reduced = false;
  private paused = false;
  private disposed = false;
  private cadence = new PausedCadence();
  constructor(
    private engine: Engine,
    quality: Settings['quality'] = 'high',
    /** Where the welcome box stands, as the parts of the view's width at its left and right. */
    private box?: () => { left: number; right: number } | undefined,
  ) {
    this.scene = new Scene(engine);
    this.scene.skipPointerMovePicking = true;
    // Looking east from the northern shore toward the sunrise over the water.
    this.camera = new ArcRotateCamera(
      'title-camera',
      Math.PI,
      1.4,
      34,
      new Vector3(30, 3.5, 7),
      this.scene,
    );
    this.camera.fov = 0.72;
    this.camera.minZ = 0.3;
    this.camera.maxZ = 400;
    this.stage = new StageEnvironment(this.scene, this.camera, environmentFor('title'), {
      quality: isSoftwareRenderer(this.scene) ? 'low' : quality,
      sky: 360,
      horizon: { center: { x: 30, z: 0 }, radius: 150, seed: 29, backfill: true },
      ground: () => 0,
      shadowCenter: new Vector3(0, 0, 0),
    });
    this.water = new WaterPresentation(this.scene, {
      name: 'title-lake',
      width: 380,
      depth: 380,
      x: 150,
      y: -0.12,
      land: [{ x: -500 + 2, z: 0, halfX: 500, halfZ: 1000 }],
      wobble: { amplitude: 2.4, frequency: 0.09 },
    });
    this.stage.attachWater(this.water);
    backdropTerrain(this.scene, {
      reserve: { minX: -8, maxX: 400, minZ: -400, maxZ: 400 },
      size: 300,
      style: 'shore',
      water: (p) => p.x > 2 + 2.4 * Math.sin(p.z * 0.09),
    });
    this.foreground();
    for (const [x, z, s] of [
      [48, -6, 1],
      [88, 26, 0.8],
    ] as const)
      this.boats.push({ root: this.sailBoat(x, z, s), homeX: x, homeZ: z, scale: s });
    this.stage.setView(new Vector3(40, 4, 0));
  }
  /** Low shore stones and reeds framing the lower left of the view. */
  private foreground(): void {
    const positions: number[] = [],
      indices: number[] = [],
      colors: number[] = [];
    const stone = Color3.FromHexString('#8a8573'),
      reed = Color3.FromHexString('#6f7a45'),
      head = Color3.FromHexString('#8c6a45');
    const push = (x: number, y: number, z: number, c: Color3) => {
      positions.push(x, y, z);
      colors.push(c.r, c.g, c.b, 1);
      return positions.length / 3 - 1;
    };
    for (let i = 0; i < 26; i++) {
      const x = -2 + fbm(i, 3) * 6,
        z = -18 + i * 1.6 + (fbm(i, 7) - 0.5) * 3;
      const r = 0.3 + fbm(i, 11) * 0.7;
      const base = push(x, 0.5 * r, z, stone.scale(0.9 + fbm(i, 13) * 0.2));
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        push(x + Math.cos(a) * r, -0.05, z + Math.sin(a) * r, stone.scale(0.8));
      }
      for (let k = 0; k < 6; k++) indices.push(base, base + 1 + ((k + 1) % 6), base + 1 + k);
    }
    for (let i = 0; i < 90; i++) {
      const x = -1 + fbm(i, 21) * 4.5,
        z = -20 + fbm(i, 23) * 44;
      const h = 0.8 + fbm(i, 29) * 1.2,
        lean = 0.15 + fbm(i, 31) * 0.3;
      const a = push(x - 0.03, 0, z, reed),
        b = push(x + 0.03, 0, z, reed),
        c = push(x + lean, h, z + 0.02, head);
      indices.push(a, c, b, a, b, c);
    }
    const mesh = new Mesh('title-foreground', this.scene);
    const data = new VertexData();
    data.positions = positions;
    data.indices = indices;
    data.colors = colors;
    const normals: number[] = [];
    VertexData.ComputeNormals(positions, indices, normals);
    data.normals = normals;
    data.applyToMesh(mesh);
    mesh.material = this.stage.material('title-foreground-matte', '#ffffff');
    mesh.material.backFaceCulling = false;
    mesh.isPickable = false;
  }
  /**
   * A small Galilean fishing boat under sail, built from code as a distant silhouette: a faceted
   * hull in two strakes with a pale gunwale, its prow and stern raised and its inside dark, and
   * a triangular sail with a little belly in it, hung from a yard slanting up from the bow.
   */
  private sailBoat(x: number, z: number, scale: number): TransformNode {
    const root = new TransformNode('title-boat', this.scene);
    const tones = {
      upper: Color3.FromHexString('#80603f'),
      lower: Color3.FromHexString('#5f4630'),
      gunwale: Color3.FromHexString('#b08d5f'),
      inside: Color3.FromHexString('#3f3023'),
      sail: Color3.FromHexString('#e9dcc0'),
      shade: Color3.FromHexString('#cdbd9b'),
      spar: Color3.FromHexString('#4f3b28'),
    };
    // The wooden boat and the linen sail are two meshes, so the sail can glow as thin cloth does
    // with the dawn behind it.
    const parts = {
      hull: { positions: [] as number[], indices: [] as number[], colors: [] as number[] },
      sail: { positions: [] as number[], indices: [] as number[], colors: [] as number[] },
    };
    let into = parts.hull;
    const quad = (corners: readonly (readonly number[])[], color: Color3) => {
      const base = into.positions.length / 3;
      for (const [cx, cy, cz] of corners) {
        into.positions.push(cx!, cy!, cz!);
        into.colors.push(color.r, color.g, color.b, 1);
      }
      into.indices.push(base, base + 1, base + 2);
      if (corners.length === 4) into.indices.push(base, base + 2, base + 3);
    };
    // Cross-sections from stern (-z) to prow (+z): gunwale, bilge and keel, each side.
    const half = 2.1;
    const sections = [-1, -0.7, -0.35, 0, 0.35, 0.7, 1].map((t) => {
      const width = 0.78 * Math.sqrt(Math.max(0, 1 - Math.abs(t) ** 2.4)) + 0.02;
      const sheer = 0.34 + 0.3 * t * t + (t > 0 ? 0.08 * t : 0);
      const bottom = -0.32 + 0.52 * Math.abs(t) ** 3;
      const bilge = bottom + (sheer - bottom) * 0.42;
      const zc = half * t;
      return [
        [-width, sheer, zc],
        [-width * 0.9, bilge, zc],
        [0, bottom, zc],
        [width * 0.9, bilge, zc],
        [width, sheer, zc],
      ];
    });
    for (let i = 0; i < sections.length - 1; i++) {
      const a = sections[i]!,
        b = sections[i + 1]!;
      for (let k = 0; k < 4; k++)
        quad([a[k]!, a[k + 1]!, b[k + 1]!, b[k]!], k === 0 || k === 3 ? tones.upper : tones.lower);
      // The dark inside under the gunwale, and the pale rail along each side.
      const deck = (p: readonly number[]) => [p[0]! * 0.92, p[1]! - 0.14, p[2]!];
      quad([deck(a[0]!), deck(a[4]!), deck(b[4]!), deck(b[0]!)], tones.inside);
      for (const k of [0, 4]) {
        const lift = (p: readonly number[]) => [p[0]!, p[1]! + 0.06, p[2]!];
        quad([a[k]!, lift(a[k]!), lift(b[k]!), b[k]!], tones.gunwale);
      }
    }
    // The mast, the yard slanting up from low at the bow to high astern, and the sail below it.
    // The mast is two thin faces crossed at its middle, so it reads as one spar from any side.
    const mastTop = 4.4;
    quad(
      [
        [-0.06, 0, 0],
        [0.06, 0, 0],
        [0.05, mastTop, 0],
        [-0.05, mastTop, 0],
      ],
      tones.spar,
    );
    quad(
      [
        [0, 0, -0.06],
        [0, 0, 0.06],
        [0, mastTop, 0.05],
        [0, mastTop, -0.05],
      ],
      tones.spar,
    );
    const bow = [0, 1.6, 2.2],
      peak = [0, mastTop + 0.5, -1.2],
      clew = [0, 0.75, -0.5],
      belly = [0.28, 2.1, 0.2];
    const yard = (p: number[], q: number[]) =>
      quad(
        [
          [p[0]! - 0.05, p[1]!, p[2]!],
          [q[0]! - 0.05, q[1]!, q[2]!],
          [q[0]! + 0.05, q[1]! + 0.08, q[2]!],
          [p[0]! + 0.05, p[1]! + 0.08, p[2]!],
        ],
        tones.spar,
      );
    yard(bow, peak);
    // The sail fills a little to leeward: three panels meeting at its belly.
    into = parts.sail;
    quad([bow, peak, belly], tones.sail);
    quad([peak, clew, belly], tones.shade);
    quad([clew, bow, belly], tones.sail);
    for (const [name, part] of Object.entries(parts)) {
      const mesh = new Mesh('title-' + name, this.scene);
      const data = new VertexData();
      data.positions = part.positions;
      data.indices = part.indices;
      data.colors = part.colors;
      const normals: number[] = [];
      VertexData.ComputeNormals(part.positions, part.indices, normals);
      data.normals = normals;
      data.applyToMesh(mesh);
      // Every face keeps its own normal, so the boat reads in facets as the boats ashore do.
      mesh.convertToFlatShadedMesh();
      const material = this.stage.material('title-' + name + '-matte', '#ffffff');
      material.backFaceCulling = false;
      material.twoSidedLighting = true;
      // Linen with the sun behind it: lit a little from within, so it stays pale.
      if (name === 'sail') material.emissiveColor = new Color3(0.32, 0.29, 0.24);
      mesh.material = material;
      mesh.isPickable = false;
      mesh.parent = root;
      this.stage.shadow.addShadowCaster(mesh);
    }
    root.position.set(x, 0, z);
    root.scaling.setAll(scale);
    root.rotation.y = 0.5;
    return root;
  }
  async load(): Promise<void> {
    if (this.disposed) throw new Error('Title loading was cancelled.');
    let observer: Observer<Scene> | null = null;
    const cancelled = new Promise<never>((_, reject) => {
      observer = this.scene.onDisposeObservable.add(() =>
        reject(new Error('Title loading was cancelled.')),
      );
    });
    try {
      await Promise.race([this.scene.whenReadyAsync(), cancelled]);
    } finally {
      this.scene.onDisposeObservable.remove(observer);
    }
  }
  applySettings(settings: Settings): void {
    this.reduced = settings.reducedMotion;
    // A decorative backdrop must never slow the first interaction: CPU renderers get Low.
    const low = settings.quality === 'low' || this.stage.software;
    this.water.quality(low);
    this.stage.applySettings({ ...settings, quality: low ? 'low' : 'high' });
  }
  setPaused(value: boolean): void {
    this.paused = value;
  }
  refreshFrame(resetClock = true): void {
    if (resetClock) this.last = 0;
    this.cadence.invalidate();
  }
  renderFrame(): void {
    if (document.hidden) {
      this.last = 0;
      return;
    }
    const now = performance.now();
    const dt = this.last ? Math.min((now - this.last) / 1000, 0.1) : 0;
    this.last = now;
    if ((this.paused || this.reduced) && !this.cadence.due(now)) return;
    this.cadence.rendered(now);
    const running = !this.paused && !this.reduced;
    if (running) this.time += dt;
    // A slow breathing drift keeps the view alive without drawing attention.
    this.camera.alpha = Math.PI + Math.sin(this.time * 0.05) * SWAY;
    this.camera.beta = 1.4 + Math.sin(this.time * 0.07) * 0.012;
    const drift = Math.sin(this.time * 0.08) * 1.5;
    // An upright tablet sees less to either side, and the near boat stood half out of its view. The
    // boats sail in to the open water beside the box; a phone has none, and keeps them where they were.
    const aspect = this.engine.getAspectRatio(this.camera);
    const reach = aspect < 0.6 ? Infinity : Math.tan(this.camera.fov / 2) * aspect * 0.76;
    const { target, radius } = this.camera;
    // The box is looked for twice a second, as it may grow or move. While a window stands in its
    // place the boats keep theirs.
    if (!this.boxAt || now - this.boxRead > 500) {
      this.boxRead = now;
      this.boxAt = this.box?.() ?? this.boxAt;
    }
    this.boats.forEach(({ root: boat, homeX, homeZ, scale }, i) => {
      // Keep the welcome composition intact even after a long idle session.
      boat.position.x = homeX + drift * (i ? -0.6 : 1);
      const side = (radius + homeX - target.x) * reach;
      boat.position.z = Math.min(Math.max(homeZ, target.z - side), target.z + side);
      if (this.boxAt && aspect >= 0.6) {
        // In a low window the box covers more of the lake and cut the near boat in half: each
        // stands off its own side of it, or off the other where that side has no open water.
        const span = (radius + boat.position.x - target.x) * Math.tan(this.camera.fov / 2) * aspect;
        // Half its length, some water, and how far the view's sway carries it at that distance.
        const clear = 3 * scale + (boat.position.x - target.x) * SWAY,
          right = (2 * this.boxAt.right - 1) * span + clear,
          left = (1 - 2 * this.boxAt.left) * span + clear;
        // Open water enough to sail in, and not a sliver at the window's edge.
        const room = 0.9 * span - 2.5 * scale;
        if (i && left <= room) boat.position.z = Math.max(boat.position.z, target.z + left);
        else if (right <= room) boat.position.z = Math.min(boat.position.z, target.z - right);
      }
      boat.position.y = Math.sin(this.time * 0.9 + i) * 0.06;
      boat.rotation.z = Math.sin(this.time * 0.7 + i) * 0.025;
    });
    this.water.tick(this.time, this.reduced);
    this.water.setRipples(
      this.boats.map(({ root }) => ({
        x: root.position.x,
        z: root.position.z,
        radius: 2.2,
        strength: 0.35,
      })),
    );
    this.stage.tick(dt, running);
    this.scene.render();
  }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.water.dispose();
    this.stage.dispose();
    this.scene.dispose();
    this.engine.getRenderingCanvas()?.removeAttribute('data-title');
  }
}
