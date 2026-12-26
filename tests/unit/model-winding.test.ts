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
