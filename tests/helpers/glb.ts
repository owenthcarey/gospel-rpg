import { readFileSync } from 'node:fs';

/** One vertex of a model as the game sees it: meters from its origin, and its baked colour. */
export interface ModelVertex {
  x: number;
  y: number;
  z: number;
  color: readonly [r: number, g: number, b: number];
}

interface Accessor {
  bufferView: number;
  byteOffset?: number;
  componentType: number;
  normalized?: boolean;
  count: number;
  type: 'SCALAR' | 'VEC2' | 'VEC3' | 'VEC4';
}
interface Gltf {
  accessors: Accessor[];
  bufferViews: { byteOffset?: number; byteStride?: number }[];
  meshes: { primitives: { attributes: { POSITION: number; COLOR_0?: number } }[] }[];
  nodes: { mesh?: number; translation?: number[]; rotation?: number[]; scale?: number[] }[];
}

const WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 } as const;
const FLOAT = 5126,
  SHORT = 5123,
  BYTE = 5121;

/**
 * Every vertex of a static prop's GLB, read from the file itself so a test measures the
 * model that ships and not a number copied from it. The recipes export with transforms
 * applied, so a node that still carries one is refused. The game loads a GLB into a
 * left-handed scene, which keeps glTF's +Z (a model's front) and turns its +X about: `x`
 * here is the game's, the negative of the file's.
 */
export function modelVertices(asset: string): ModelVertex[] {
  const file = readFileSync(`public/assets/models/${asset}.glb`);
  const length = file.readUInt32LE(12);
  const json = JSON.parse(file.subarray(20, 20 + length).toString('utf8')) as Gltf;
  const bin = file.subarray(20 + length + 8);
  const rows = (index: number): number[][] => {
    const accessor = json.accessors[index]!;
    const view = json.bufferViews[accessor.bufferView]!;
    const width = WIDTH[accessor.type];
    const size = accessor.componentType === FLOAT ? 4 : accessor.componentType === SHORT ? 2 : 1;
    const start = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
    const stride = view.byteStride ?? width * size;
    return Array.from({ length: accessor.count }, (_, row) =>
      Array.from({ length: width }, (_, k) => {
        const at = start + row * stride + k * size;
        if (accessor.componentType === FLOAT) return bin.readFloatLE(at);
        if (accessor.componentType === SHORT) return bin.readUInt16LE(at) / 65535;
        if (accessor.componentType === BYTE) return bin.readUInt8(at) / 255;
        throw new Error(`${asset}: component type ${accessor.componentType}`);
      }),
    );
  };
  const vertices: ModelVertex[] = [];
  for (const node of json.nodes) {
    if (node.mesh === undefined) continue;
    if (node.translation || node.rotation || node.scale)
      throw new Error(`${asset}: a node with a transform of its own`);
    for (const primitive of json.meshes[node.mesh]!.primitives) {
      const positions = rows(primitive.attributes.POSITION);
      const colors =
        primitive.attributes.COLOR_0 === undefined ? [] : rows(primitive.attributes.COLOR_0);
      for (const [i, [x, y, z]] of positions.entries()) {
        const [r = 1, g = 1, b = 1] = colors[i] ?? [];
        vertices.push({ x: -x! + 0, y: y!, z: z!, color: [r, g, b] });
      }
    }
  }
  return vertices;
}

/** Where a vertex of a placed model stands on the ground, turned and sized as it is placed. */
export function placedVertex(
  placed: { x: number; z: number; rotation?: number; scale?: number },
  vertex: Pick<ModelVertex, 'x' | 'z'>,
): { x: number; z: number } {
  const turn = placed.rotation ?? 0;
  const size = placed.scale ?? 1;
  const sin = Math.sin(turn),
    cos = Math.cos(turn);
  return {
    x: placed.x + (vertex.x * cos + vertex.z * sin) * size,
    z: placed.z + (vertex.z * cos - vertex.x * sin) * size,
  };
}
