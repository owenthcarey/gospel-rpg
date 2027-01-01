import { readFileSync, readdirSync } from 'node:fs';
import { expect, it, describe } from 'vitest';
import { assets, ANIMATION_CLIPS, CREATURE_ASSETS, CREATURE_CLIPS } from '../../src/content/assets';

interface Gltf {
  scene: number;
  scenes: { nodes: number[] }[];
  nodes: {
    name: string;
    children?: number[];
    mesh?: number;
    skin?: number;
    translation?: number[];
    scale?: number[];
  }[];
  meshes: {
    primitives: {
      indices: number;
      attributes: Record<string, number>;
      material?: number;
      mode?: number;
    }[];
  }[];
  materials: { doubleSided?: boolean; alphaMode?: string }[];
  textures?: unknown[];
  accessors: {
    count: number;
    min?: number[];
    max?: number[];
    bufferView?: number;
    byteOffset?: number;
    componentType: number;
    type: string;
  }[];
  bufferViews: { buffer: number; byteOffset?: number; byteLength: number; byteStride?: number }[];
  buffers: { uri?: string; byteLength: number }[];
  images?: { uri?: string; bufferView?: number }[];
  skins?: { joints: number[]; inverseBindMatrices: number }[];
  animations?: {
    name: string;
    channels: { sampler: number; target: { node: number; path: string } }[];
    samplers: { input: number; output: number }[];
  }[];
}
function model(id: string): { bytes: Buffer; gltf: Gltf; binaryOffset: number } {
  const bytes = readFileSync(new URL('../../public/assets/models/' + id + '.glb', import.meta.url));
  const jsonLength = bytes.readUInt32LE(12);
  return {
    bytes,
    gltf: JSON.parse(bytes.toString('utf8', 20, 20 + jsonLength)),
    binaryOffset: 28 + jsonLength,
  };
}

/** Static props with a part of their own: the doorway's lintel goes when a room's wall is cut. */
const PARTS: Partial<Record<string, readonly string[]>> = { doorway: ['doorway_head'] };

describe('the complete original asset manifest', () => {
  it('matches the shipped files and stays within the download budget', () => {
    const files = readdirSync(new URL('../../public/assets/models/', import.meta.url))
      .filter((name) => name.endsWith('.glb'))
      .map((name) => name.slice(0, -4));
    expect(files.sort()).toEqual(assets.map((asset) => asset.id).sort());
    expect(assets.reduce((total, asset) => total + model(asset.id).bytes.length, 0)).toBeLessThan(
      7.5 * 1024 * 1024,
    );
  });
  it.each(assets)('$id is self-contained, bounded and contains the required structure', (asset) => {
    const { bytes, gltf } = model(asset.id);
    expect(bytes.toString('ascii', 0, 4)).toBe('glTF');
    expect(bytes.readUInt32LE(4)).toBe(2);
    expect(bytes.readUInt32LE(8)).toBe(bytes.length);
    expect(gltf.scenes).toHaveLength(1);
    expect(gltf.scenes[gltf.scene]!.nodes).toHaveLength(1);
    for (const buffer of gltf.buffers) expect(buffer.uri).toBeUndefined();
    for (const image of gltf.images ?? []) expect(image.uri).toBeUndefined();
    const primitives = gltf.meshes.flatMap((mesh) => mesh.primitives);
    // The production importer supplies one opaque, double-sided vertex-color matte.
    // Keep that catalog convention explicit before skipping authored PBR materials.
    expect(gltf.materials).toHaveLength(1);
    expect(gltf.materials[0]!.doubleSided).toBe(true);
    expect(gltf.materials[0]!.alphaMode ?? 'OPAQUE').toBe('OPAQUE');
    expect(gltf.textures ?? []).toHaveLength(0);
    for (const primitive of primitives) {
      expect(primitive.material).toBe(0);
      expect(primitive.mode ?? 4).toBe(4);
      expect(primitive.attributes.COLOR_0).toBeDefined();
    }
    const triangles = primitives.reduce(
      (count, primitive) => count + gltf.accessors[primitive.indices]!.count / 3,
      0,
    );
    expect(triangles).toBeGreaterThan(0);
    expect(triangles).toBeLessThan(asset.maxTriangles);
    for (const primitive of primitives) {
      const position = gltf.accessors[primitive.attributes.POSITION!]!;
      expect(position.min).toHaveLength(3);
      expect(position.max).toHaveLength(3);
      for (const value of [...position.min!, ...position.max!]) {
        expect(Number.isFinite(value)).toBe(true);
        expect(Math.abs(value)).toBeLessThan(8);
      }
    }
    const names = gltf.nodes.map((node) => node.name.replace(/\.\d+$/, ''));
    for (const socket of asset.attachments) expect(names, asset.id).toContain(socket);
    if (asset.kind === 'actor') {
      expect(gltf.skins).toHaveLength(1);
      expect(gltf.skins![0]!.joints.length).toBeGreaterThanOrEqual(10);
      expect(gltf.animations!.map((clip) => clip.name).sort()).toEqual([...asset.clips].sort());
      // Found seated already, on a bench or in a boat.
      const seated = ['amos', 'jesus', 'simon', 'james', 'john'].includes(asset.id);
      const spared = seated ? ['SitDown'] : [];
      expect(ANIMATION_CLIPS.filter((clip) => !asset.clips.includes(clip))).toEqual(spared);
      expect(gltf.meshes).toHaveLength(1);
      expect(primitives).toHaveLength(1);
      expect(primitives[0]!.attributes.COLOR_0).toBeDefined();
      for (const primitive of primitives) {
        expect(primitive.attributes.JOINTS_0).toBeDefined();
        expect(primitive.attributes.WEIGHTS_0).toBeDefined();
      }
      for (const clip of gltf.animations!) {
        expect(clip.channels.length).toBeGreaterThan(8);
        for (const channel of clip.channels) {
          expect(channel.target.node).toBeLessThan(gltf.nodes.length);
          expect(gltf.accessors[clip.samplers[channel.sampler]!.input]!.count).toBeGreaterThan(1);
        }
      }
    } else if (asset.kind === 'creature') {
      // Animals are small skinned models with their own three clips and no sockets.
      expect(gltf.skins).toHaveLength(1);
      expect(gltf.skins![0]!.joints.length).toBeGreaterThanOrEqual(7);
      expect(gltf.animations!.map((clip) => clip.name).sort()).toEqual([...CREATURE_CLIPS].sort());
      expect(asset.clips).toEqual(CREATURE_CLIPS);
      expect(gltf.meshes).toHaveLength(1);
      expect(primitives).toHaveLength(1);
      expect(primitives[0]!.attributes.JOINTS_0).toBeDefined();
      expect(primitives[0]!.attributes.WEIGHTS_0).toBeDefined();
      expect(gltf.meshes.map((mesh) => (mesh as { name?: string }).name)).toEqual([
        asset.id + '_mesh',
      ]);
      for (const clip of gltf.animations!)
        for (const channel of clip.channels) {
          expect(channel.target.node).toBeLessThan(gltf.nodes.length);
          expect(gltf.accessors[clip.samplers[channel.sampler]!.input]!.count).toBeGreaterThan(1);
        }
    } else {
      expect(gltf.skins ?? []).toHaveLength(0);
      // One mesh, drawn at once, but for a part the game puts away on its own.
      expect(
        gltf.nodes.flatMap((node) => (node.mesh === undefined ? [] : [node.name])).sort(),
      ).toEqual(
        [...(PARTS[asset.id] ?? []), gltf.nodes[gltf.scenes[gltf.scene]!.nodes[0]!]!.name].sort(),
      );
      expect(primitives).toHaveLength(1 + (PARTS[asset.id]?.length ?? 0));
      const root = gltf.nodes[gltf.scenes[gltf.scene]!.nodes[0]!]!;
      expect(root.name.replace(/\.\d+$/, '')).toBe(asset.id);
    }
  });
  it('is counted truly where the project describes itself', () => {
    // These two lines went four models stale while the catalog grew.
    const kinds = (kind: string) => assets.filter((asset) => asset.kind === kind).length;
    expect(readFileSync('README.md', 'utf8')).toContain(
      `**${assets.length} original Blender assets**`,
    );
    expect(readFileSync('docs/ASSETS.md', 'utf8')).toContain(
      `The ${assets.length} checked-in GLBs,`,
    );
    expect([kinds('creature'), kinds('prop'), kinds('actor')]).toEqual([8, 101, 15]);
  });

  it('exports different motion in Walk and Carry rather than identical named clips', () => {
    const { bytes, gltf, binaryOffset } = model('traveler');
    const values = (name: string) => {
      const animation = gltf.animations!.find((clip) => clip.name === name)!;
      const channel = animation.channels.find(
        (channel) =>
          gltf.nodes[channel.target.node]!.name === 'arm_left' &&
          channel.target.path === 'rotation',
      )!;
      const accessor = gltf.accessors[animation.samplers[channel.sampler]!.output]!;
      const view = gltf.bufferViews[accessor.bufferView!]!;
      const offset = binaryOffset + (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
      return Array.from({ length: accessor.count * 4 }, (_, i) =>
        bytes.readFloatLE(offset + i * 4),
      );
    };
    expect(values('Carry')).not.toEqual(values('Walk'));
    const walk = values('Walk');
    expect(new Set(walk.map((value) => value.toFixed(3))).size).toBeGreaterThan(6);
  });
  it.each(CREATURE_ASSETS)('%s lowers its head to graze and moves to walk', (id) => {
    const { bytes, gltf, binaryOffset } = model(id);
    const spread = (clip: string, node: string) => {
      const animation = gltf.animations!.find((a) => a.name === clip)!;
      const channel = animation.channels.find(
        (c) => gltf.nodes[c.target.node]!.name === node && c.target.path === 'rotation',
      );
      if (!channel) return 0;
      const accessor = gltf.accessors[animation.samplers[channel.sampler]!.output]!;
      const view = gltf.bufferViews[accessor.bufferView!]!;
      const offset = binaryOffset + (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
      const values = Array.from({ length: accessor.count * 4 }, (_, i) =>
        bytes.readFloatLE(offset + i * 4),
      );
      // q and -q are the same turn: bring every key to the first key's side before comparing.
      for (let i = 4; i < values.length; i += 4) {
        const dot = [0, 1, 2, 3].reduce((sum, k) => sum + values[k]! * values[i + k]!, 0);
        if (dot < 0) for (let k = 0; k < 4; k++) values[i + k] = -values[i + k]!;
      }
      // The widest swing of any quaternion component across the clip.
      return Math.max(
        ...[0, 1, 2, 3].map((k) => {
          const part = values.filter((_, i) => i % 4 === k);
          return Math.max(...part) - Math.min(...part);
        }),
      );
    };
    const names = gltf.nodes.map((node) => node.name);
    // The duck has no legs to show: it wags over its unseen feet instead.
    const leg = names.find((name) => name.startsWith('leg_')) ?? 'body';
    expect(names).toContain(leg);
    expect(spread('Walk', leg)).toBeGreaterThan(leg === 'body' ? 0.04 : 0.15);
    expect(
      spread('Graze', 'neck') + spread('Graze', 'head') + spread('Graze', 'body'),
    ).toBeGreaterThan(0.3);
    expect(spread('Idle', leg)).toBeLessThan(0.05);
  });
});
