import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import type { Point } from '../../game/types';

/** Meters rowed between one pair of strokes and the next. */
const APART = 0.42;
/** Seconds a stroke lies on the water. */
const LASTS = 2.1;
/** As many as a boat at full pace has lying behind it at once. */
const PAIRS = 20;
/** How fast the two sides part, in meters per second, and how far they are turned from the way. */
const PARTS = 0.26,
  TURNED = 0.3;
/** A boat going slower than this, in meters per second, leaves the water whole. */
const STIRS = 0.5;
/** A longer step than any boat rows in a frame: it was set down here. */
const SET_DOWN = 1;

interface Stroke {
  x: number;
  z: number;
  /** The way of the boat that left it. */
  heading: number;
  /** How strongly it was going, from nothing to its full pace. */
  strength: number;
  age: number;
}

/** A stroke so long after the boat has passed: it slips aside, and thins away to nothing. */
export function strokeAt(age: number): { aside: number; width: number; length: number } {
  const left = Math.max(0, 1 - age / LASTS),
    // It opens over a moment, rather than being there all at once behind the stern.
    opens = Math.min(1, age / 0.25);
  return { aside: PARTS * age, width: 0.14 * left * opens, length: 0.62 * (0.5 + 0.5 * opens) };
}

/**
 * The wake of a boat under way: short painted strokes parting from either side of its stern, that
 * lie where it passed, bend as it came round, and fade. Cosmetic; one draw for the whole of it.
 */
export class Wake {
  readonly mesh: Mesh;
  /** How strongly the boat goes, from 0 lying still to 1 at its full pace. */
  going = 0;
  private strokes: Stroke[] = [];
  private last?: Point;
  private since = 0;
  private matrices = new Float32Array(PAIRS * 2 * 16);
  constructor(
    scene: Scene,
    private y: number,
    /** Behind the hull's middle, and out from its keel, where the water parts. */
    private stern = { back: 1.7, out: 0.62 },
  ) {
    this.mesh = new Mesh('boat-wake', scene);
    // A flat stroke a meter by a meter, drawn to its size: blunt ahead and drawn out behind.
    const data = new VertexData();
    data.positions = [
      0, 0, 0.5, 0.5, 0, 0.2, 0.3, 0, -0.2, 0, 0, -0.5, -0.3, 0, -0.2, -0.5, 0, 0.2,
    ];
    data.indices = [0, 1, 5, 1, 2, 5, 2, 4, 5, 2, 3, 4];
    data.normals = [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0];
    data.applyToMesh(this.mesh);
    const material = new StandardMaterial('boat-wake', scene);
    material.diffuseColor = Color3.FromHexString('#5e8a96');
    material.emissiveColor = Color3.FromHexString('#1d333c');
    material.specularColor = Color3.Black();
    material.backFaceCulling = false;
    this.mesh.material = material;
    this.mesh.isPickable = false;
    this.mesh.alwaysSelectAsActiveMesh = true;
    this.mesh.thinInstanceSetBuffer('matrix', this.matrices, 16, false);
    this.draw();
  }
  /** Follow the boat to where it now lies. */
  tick(at: Point, heading: number, dt: number): void {
    if (!(dt > 0)) {
      this.last ??= { x: at.x, z: at.z };
      return;
    }
    const from = this.last ?? at,
      went = Math.hypot(at.x - from.x, at.z - from.z);
    this.last = { x: at.x, z: at.z };
    if (went > SET_DOWN) return this.clear(at);
    for (const stroke of this.strokes) stroke.age += dt;
    this.strokes = this.strokes.filter(({ age }) => age < LASTS);
    this.since += went;
    const pace = went / dt;
    this.going = Math.min(1, pace / 3);
    // Going astern, it is the bow that leaves the strokes.
    const ahead = (at.x - from.x) * Math.sin(heading) + (at.z - from.z) * Math.cos(heading) >= 0;
    if (pace > STIRS && this.since >= APART) {
      this.since = 0;
      this.strokes.push({
        ...this.last,
        heading: ahead ? heading : heading + Math.PI,
        strength: this.going,
        age: 0,
      });
      if (this.strokes.length > PAIRS) this.strokes.shift();
    }
    this.draw();
  }
  /** The water lies whole again, about a boat that is here now. */
  clear(at: Point): void {
    this.last = { x: at.x, z: at.z };
    this.strokes = [];
    this.since = this.going = 0;
    this.draw();
  }
  // Reused every frame so the wake never adds garbage.
  private scale = new Vector3();
  private rotation = Quaternion.Identity();
  private position = new Vector3();
  private matrix = Matrix.Identity();
  private draw(): void {
    this.mesh.setEnabled(this.strokes.length > 0);
    this.strokes.forEach((stroke, i) => {
      const { aside, width, length } = strokeAt(stroke.age),
        sin = Math.sin(stroke.heading),
        cos = Math.cos(stroke.heading);
      for (const [k, side] of [-1, 1].entries()) {
        const out = side * (this.stern.out + aside);
        this.position.set(
          stroke.x - sin * this.stern.back + cos * out,
          this.y,
          stroke.z - cos * this.stern.back - sin * out,
        );
        Quaternion.RotationYawPitchRollToRef(stroke.heading - side * TURNED, 0, 0, this.rotation);
        this.scale.set(Math.max(1e-4, width * stroke.strength), 1, length);
        Matrix.ComposeToRef(this.scale, this.rotation, this.position, this.matrix).copyToArray(
          this.matrices,
          (i * 2 + k) * 16,
        );
      }
    });
    this.mesh.thinInstanceCount = this.strokes.length * 2;
    this.mesh.thinInstanceBufferUpdated('matrix');
  }
  dispose(): void {
    this.mesh.material?.dispose();
    this.mesh.dispose();
  }
}
