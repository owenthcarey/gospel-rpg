import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

type Point = [number, number, number];
type Gltf = {
  accessors: {
    bufferView: number;
    byteOffset?: number;
    componentType: number;
    count: number;
    normalized?: boolean;
  }[];
  bufferViews: { byteOffset?: number; byteStride?: number }[];
  meshes: { primitives: { attributes: { POSITION: number }; indices?: number }[] }[];
};
const MODELS = new URL('../../public/assets/models/', import.meta.url);
/** The hollow of a woven basket faces in, toward whoever looks down into it. */
const HOLLOW = new Set(['basket_empty', 'basket_fish', 'bread_basket']);

function triangles(name: string): Point[][][] {
  const bytes = readFileSync(new URL(name + '.glb', MODELS));
  const jsonLength = bytes.readUInt32LE(12);
  const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + jsonLength)) as Gltf;
  const binary = 28 + jsonLength;
  const read = (index: number, width: number): number[][] => {
    const accessor = gltf.accessors[index]!;
    const view = gltf.bufferViews[accessor.bufferView]!;
    const size = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }[accessor.componentType]!;
    const start = binary + (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
    const step = view.byteStride ?? size * width;
    const value = (at: number): number =>
      accessor.componentType === 5126
        ? bytes.readFloatLE(at)
        : accessor.componentType === 5120 || accessor.componentType === 5122
          ? bytes.readIntLE(at, size)
          : bytes.readUIntLE(at, size);
    return Array.from({ length: accessor.count }, (_, i) =>
      Array.from({ length: width }, (_, k) => value(start + i * step + k * size)),
    );
  };
  return gltf.meshes.map((mesh) =>
    mesh.primitives.flatMap((primitive) => {
      const points = read(primitive.attributes.POSITION, 3) as Point[];
      const order = primitive.indices
        ? read(primitive.indices, 1).map(([i]) => i!)
        : points.map((_, i) => i);
      return Array.from(
        { length: Math.floor(order.length / 3) },
        (_, t) => [0, 1, 2].map((k) => points[order[t * 3 + k]!]!) as Point[],
      );
    }),
  );
}

/** The pieces of a mesh whose faces look into them: closed solids, and tubes open at their ends. */
function insideOut(mesh: Point[][]): string[] {
  const key = (p: Point): string => p.map((n) => n.toFixed(4)).join();
  const parent = new Map<string, string>();
  const root = (at: string): string => {
    let node = at;
    while (parent.has(node) && parent.get(node) !== node) node = parent.get(node)!;
    return node;
  };
  for (const [a, b, c] of mesh)
    for (const other of [b!, c!]) parent.set(root(key(other)), root(key(a!)));
  const pieces = new Map<string, Point[][]>();
  for (const t of mesh) {
    const at = root(key(t[0]!));
    pieces.set(at, [...(pieces.get(at) ?? []), t]);
  }
  return [...pieces.values()].flatMap((piece) => {
    const points = piece.flat();
    const middle = [0, 1, 2].map((k) => points.reduce((sum, p) => sum + p[k]!, 0) / points.length);
    const edges = new Set<string>();
    let volume = 0;
    for (const t of piece) {
      const names = t.map(key);
      names.forEach((name, k) => edges.add(name + '>' + names[(k + 1) % 3]!));
      const [a, b, c] = t.map((p) => p.map((n, k) => n - middle[k]!) as Point) as Point[];
      volume +=
        a![0] * (b![1] * c![2] - b![2] * c![1]) -
        a![1] * (b![0] * c![2] - b![2] * c![0]) +
        a![2] * (b![0] * c![1] - b![1] * c![0]);
    }
    const open = [...edges].filter(
      (edge) => !edges.has(edge.split('>').reverse().join('>')),
    ).length;
    const solid = open === 0 || (open <= edges.size * 0.12 && piece.length > 8);
    if (!solid || volume > -6e-7) return [];
    const size = [0, 1, 2].map((k) => {
      const along = points.map((p) => p[k]!);
      return (Math.max(...along) - Math.min(...along)).toFixed(2);
    });
    return [`${piece.length} faces, ${size.join('×')}`];
  });
}

// A face that looks into its own piece is lit from the wrong side, and the kit's baked shade
// takes it for one buried in the wood: ropes, jug handles and a cart's wheels were drawn dark.
describe('model winding', () => {
  const names = readdirSync(MODELS)
    .filter((file) => file.endsWith('.glb'))
    .map((file) => file.slice(0, -4))
    .filter((name) => !HOLLOW.has(name));
  it('reads the whole kit', () => expect(names.length).toBeGreaterThan(60));
  it.each(names)('%s has no piece inside out', (name) => {
    expect(triangles(name).flatMap(insideOut)).toEqual([]);
  });
});

/**
 * A model seen from round about at the camera's height: the share of it that is seen from behind,
 * and the share where a second face lies within a millimeter under the first.
 */
function look(mesh: Point[][]): { behind: number; doubled: number } {
  const minus = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a: Point, b: Point): Point => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
  const dot = (a: Point, b: Point): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const unit = (a: Point): Point => {
    const length = Math.hypot(...a) || 1;
    return [a[0] / length, a[1] / length, a[2] / length];
  };
  const along = (k: number): number[] => mesh.flatMap((t) => t.map((p) => p[k]!));
  const low = [0, 1, 2].map((k) => Math.min(...along(k)));
  const high = [0, 1, 2].map((k) => Math.max(...along(k)));
  const middle = low.map((n, k) => (n + high[k]!) / 2) as Point;
  const reach = Math.hypot(...low.map((n, k) => high[k]! - n)) / 2;
  const tilt = (48 * Math.PI) / 180;
  const rays = 30;
  let seen = 0;
  let behind = 0;
  let doubled = 0;
  for (let turn = 0; turn < 8; turn++) {
    const a = (turn * Math.PI) / 4;
    const ray: Point = [
      -Math.cos(a) * Math.cos(tilt),
      -Math.sin(tilt),
      -Math.sin(a) * Math.cos(tilt),
    ];
    const side: Point = [-Math.sin(a), 0, Math.cos(a)];
    const up = cross(side, ray);
    const faces = mesh.map(([p, q, r]) => {
      const flat = (v: Point): [number, number, number] => {
        const from = minus(v, middle);
        return [dot(from, side), dot(from, up), dot(from, ray)];
      };
      return {
        at: [flat(p!), flat(q!), flat(r!)],
        facing: dot(unit(cross(minus(q!, p!), minus(r!, p!))), ray),
      };
    });
    for (let i = 0; i < rays * rays; i++) {
      const x = (((i % rays) + 0.5) / rays - 0.5) * 2 * reach;
      const y = ((Math.floor(i / rays) + 0.5) / rays - 0.5) * 2 * reach;
      let depth = Infinity;
      let facing = 0;
      const hits: { z: number; away: number }[] = [];
      for (const { at, facing: away } of faces) {
        const [p, q, r] = at as [Point, Point, Point];
        const area = (q[0] - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (q[1] - p[1]);
        if (Math.abs(area) < 1e-12) continue;
        const u = ((x - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (y - p[1])) / area;
        const v = ((q[0] - p[0]) * (y - p[1]) - (x - p[0]) * (q[1] - p[1])) / area;
        if (u < 0 || v < 0 || u + v > 1) continue;
        const z = p[2] + u * (q[2] - p[2]) + v * (r[2] - p[2]);
        hits.push({ z, away });
        if (z >= depth) continue;
        depth = z;
        facing = away;
      }
      if (depth === Infinity) continue;
      seen++;
      if (facing > 0) behind++;
      if (
        hits.some(
          ({ z, away }) =>
            z - depth > 1e-7 &&
            (z - depth) * Math.abs(facing) < 0.001 &&
            Math.abs(away - facing) < 0.005,
        )
      )
        doubled++;
    }
  }
  return { behind: behind / seen, doubled: doubled / seen };
}

// Open shapes have no inside to measure, so these are looked at. The linen round the bread was
// drawn from behind, as were the mat's far end and the hollows of the tray, the bowl and the
// baskets. The roofs' beams had no tops where they stand past the edge. A few leaves and slits
// remain in view.
it.each([
  ['bread_basket', 0.04],
  ['courtyard_planter', 0.06],
  ['mending_cloth', 0.01],
  ['mat_flat', 0.01],
  ['hand_mill', 0.015],
  ['olive_mill', 0.015],
  ['roof_opening', 0.001],
  ['roof_panel', 0.001],
] as const)('%s shows the camera the faces of its parts', (name, most) => {
  expect(look(triangles(name).flat()).behind).toBeLessThan(most);
});

// Two faces that all but touch trade places in the depth buffer as the camera moves, and shimmer.
it.each(['channel_straight', 'channel_bend', 'water_basin', 'wood_brace', 'mending_cloth'])(
  '%s has no two faces lying together',
  (name) => {
    expect(look(triangles(name).flat()).doubled).toBeLessThan(0.003);
  },
);
