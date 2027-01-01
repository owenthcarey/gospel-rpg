import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Scene } from '@babylonjs/core/scene';
import type { Point } from '../../game/types';
import { noise } from '../../game/presence';
import { BANK_FALL, coastDistance, SHORE_SHELF } from '../../content/lake/coast';
import type { PathSegment } from '../../content/ways';

export interface GroundReserve {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** Height of a square ground grid at a local point, from its own vertices (nearest sample). */
export function floorHeight(mesh: Mesh, p: Point): number {
  const positions = mesh.getVerticesData(VertexBuffer.PositionKind)!;
  const count = Math.round(Math.sqrt(positions.length / 3));
  const size = mesh.getBoundingInfo().boundingBox.extendSize;
  const i = Math.round(((p.x + size.x) / (size.x * 2)) * (count - 1));
  // Babylon ground rows run from +Z to -Z, opposite to their increasing X columns.
  const j = Math.round(((size.z - p.z) / (size.z * 2)) * (count - 1));
  const k = (Math.max(0, Math.min(count - 1, j)) * count + Math.max(0, Math.min(count - 1, i))) * 3;
  return positions[k + 1] ?? 0;
}

/** Local wear blends into the same floor palette, instead of reading as a pool of light. */
export function wornAreas(
  scene: Scene,
  areas: readonly (readonly number[])[],
  inside: boolean,
): Mesh {
  const positions: number[] = [],
    indices: number[] = [],
    colors: number[] = [];
  const shades = (
    inside ? ['#baaa8d', '#b6a589', '#ae9e84'] : ['#baa376', '#b49d72', '#ae976b']
  ).map((hex) => Color3.FromHexString(hex));
  for (const [x, z, width, depth] of areas) {
    const base = positions.length / 3;
    for (let ring = 0; ring < 3; ring++) {
      for (let i = 0; i < 12; i++) {
        const angle = (i * Math.PI) / 6,
          radius = [0.08, 0.65, 1][ring]!;
        const r = radius * (0.94 + noise(i + x!, z!) * 0.12);
        positions.push(
          x! + ((Math.cos(angle) * width!) / 2) * r,
          0.006,
          z! + ((Math.sin(angle) * depth!) / 2) * r,
        );
        const c = shades[ring]!;
        colors.push(c.r, c.g, c.b, 1);
        const a = base + ring * 12 + i,
          b = base + ring * 12 + ((i + 1) % 12);
        if (ring < 2) indices.push(a, b, a + 12, b, b + 12, a + 12);
      }
    }
    for (let i = 1; i < 11; i++) indices.push(base, base + i, base + i + 1);
  }
  const mesh = new Mesh('village-worn-ground', scene),
    data = new VertexData();
  data.positions = positions;
  data.indices = indices;
  data.colors = colors;
  data.normals = positions.map((_, i) => (i % 3 === 1 ? 1 : 0));
  data.applyToMesh(mesh);
  const material = new StandardMaterial('village-worn-earth', scene);
  material.diffuseColor = Color3.White();
  material.specularColor = Color3.Black();
  material.backFaceCulling = false;
  mesh.material = material;
  mesh.receiveShadows = true;
  mesh.isPickable = false;
  return mesh;
}

/** A sloping visual water edge outside the walkable terrain; no new collision or pick plane. */
export function shorelineBank(
  scene: Scene,
  name: string,
  edge: (z: number) => number,
  from: number,
  to: number,
): Mesh {
  const positions: number[] = [],
    indices: number[] = [],
    colors: number[] = [],
    normals: number[] = [];
  const palette = ['#c4b17f', '#b9a77a', '#979675', '#6d8791'].map((c) => Color3.FromHexString(c));
  const count = Math.ceil((to - from) / 0.8);
  for (let i = 0; i <= count; i++) {
    const z = from + ((to - from) * i) / count;
    for (let j = 0; j < 4; j++) {
      const [offset, fall] = BANK_FALL[j]!;
      positions.push(edge(z) + offset + (j > 0 ? (noise(i, j) - 0.5) * 0.16 : 0), fall, z);
      const c = palette[j]!;
      colors.push(c.r, c.g, c.b, 1);
      if (i < count && j < 3) {
        const p = i * 4 + j;
        indices.push(p, p + 1, p + 4, p + 1, p + 5, p + 4);
      }
    }
  }
  const mesh = new Mesh(name, scene),
    data = new VertexData();
  data.positions = positions;
  data.indices = indices;
  data.colors = colors;
  VertexData.ComputeNormals(positions, indices, normals);
  data.normals = normals;
  data.applyToMesh(mesh);
  const material = new StandardMaterial(name + '-sand', scene);
  material.diffuseColor = Color3.White();
  material.specularColor = Color3.Black();
  mesh.material = material;
  mesh.receiveShadows = true;
  mesh.isPickable = false;
  return mesh;
}

/** Metres from one swell of a worn way's edge to the next. */
const EDGE_WAVE = 2.4;
/** A corner of a painted face. */
interface Corner {
  x: number;
  y: number;
  z: number;
}
/** Irregular paths use solid painted bands in one mesh, with their existing footprint and heights. */
export function wornPaths(
  scene: Scene,
  name: string,
  segments: readonly PathSegment[],
  height: (p: Point) => number = () => 0,
  colors = ['#bfa373', '#b89b6b', '#a78d62'],
  /** Round each end off, as feet wear a way where it stops or turns; a field's beds keep theirs square. */
  rounded = true,
): Mesh {
  const positions: number[] = [],
    palette: number[] = [];
  // Every edge band is drawn before any tread, and a little lower, so where two ways meet the
  // tread of each covers the other's edge and they join as one worn ground.
  const edges: number[] = [],
    treads: number[] = [];
  // An edge that runs on under another way's tread is left out: on a curving slope the other's
  // tread can dip under it and let it show through as a dark line across the way.
  let current = -1;
  const buried = (x: number, z: number) =>
    segments.some(([a, b, width], i) => {
      if (i === current) return false;
      const dx = b.x - a.x,
        dz = b.z - a.z;
      const t = Math.max(
        0,
        Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)),
      );
      return Math.hypot(x - a.x - dx * t, z - a.z - dz * t) < width * 0.38;
    });
  /** One flat-coloured face, its corners not shared, so no band blurs into the next. */
  const face = (corners: Corner[], color: Color3, tread: boolean) => {
    const indices = tread ? treads : edges;
    // Wound as the strips are, so every face's normal points up.
    const [p, q, r] = corners as [(typeof corners)[0], (typeof corners)[0], (typeof corners)[0]];
    if ((q.z - p.z) * (r.x - p.x) - (q.x - p.x) * (r.z - p.z) > 0)
      [corners[1], corners[2]] = [r, q];
    const base = positions.length / 3;
    for (const p of corners) {
      positions.push(p.x, p.y, p.z);
      palette.push(color.r, color.g, color.b, 1);
    }
    indices.push(base, base + 1, base + 2);
    if (corners.length === 4) indices.push(base + 2, base + 1, base + 3);
  };
  /**
   * A stretch of edge, in pieces where it runs under another way's tread, and only those pieces
   * left out that lie under it whole. Left out by its middle, it took its near corners with it,
   * and grass showed through the trodden ground where two ways met.
   */
  const edge = (corners: readonly [Corner, Corner, Corner, Corner], color: Color3) => {
    const under = corners.filter((p) => buried(p.x, p.z)).length;
    if (under === 4) return;
    if (!under) return face([...corners], color, false);
    const [p, q, r, s] = corners;
    const between = (from: Corner, to: Corner, t: number): Corner => ({
      x: from.x + (to.x - from.x) * t,
      y: from.y + (to.y - from.y) * t,
      z: from.z + (to.z - from.z) * t,
    });
    const pieces = 4;
    for (let n = 0; n < pieces; n++) {
      const [t, u] = [n / pieces, (n + 1) / pieces];
      const piece = [between(p, q, t), between(p, q, u), between(r, s, t), between(r, s, u)];
      if (!piece.every((c) => buried(c.x, c.z))) face(piece, color, false);
    }
  };
  const shades = colors.map((hex) => Color3.FromHexString(hex));
  const middle = Color3.Lerp(shades[0]!, shades[1]!, 0.35),
    edgeShade = Color3.Lerp(shades[1]!, shades[2]!, 0.7);
  for (const [a, b, width] of segments) {
    current++;
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    if (length < 0.001 || width <= 0) continue;
    const count = Math.max(2, Math.ceil(length / 0.7));
    const nx = -(b.z - a.z) / length,
      nz = (b.x - a.x) / length;
    const rows: { x: number; y: number; z: number }[][] = [];
    // Feet wear an edge in long easy waves. Drawn by chance at every row, and by the width, the
    // widest roads had edges like a saw's.
    const wander = (along: number, side: number) => {
      const k = along / EDGE_WAVE,
        f = k - Math.floor(k),
        at = (n: number) => noise(a.x + n * 1.7 + side * 3.1, a.z - n * 2.3);
      return at(Math.floor(k)) + (at(Math.floor(k) + 1) - at(Math.floor(k))) * f * f * (3 - 2 * f);
    };
    for (let i = 0; i <= count; i++) {
      const t = i / count,
        x = a.x + (b.x - a.x) * t,
        z = a.z + (b.z - a.z) * t;
      const bend = Math.sin(t * Math.PI) * Math.sin(t * 8 + a.x) * 0.16;
      const variation = 0.92 + wander(t * length, 0) * 0.2;
      const row: { x: number; y: number; z: number }[] = [];
      for (let strip = 0; strip < 5; strip++) {
        const edge = [-0.63, -0.44, 0, 0.44, 0.63][strip]!;
        const offset =
          width * edge * variation +
          bend +
          (strip === 0 || strip === 4 ? (wander(t * length, strip) - 0.5) * 0.28 : 0);
        const p = { x: x + nx * offset, z: z + nz * offset };
        row.push({ ...p, y: height(p) + [0.018, 0.022, 0.025, 0.022, 0.018][strip]! });
      }
      rows.push(row);
    }
    for (let i = 0; i < count; i++)
      for (let j = 0; j < 4; j++) {
        const quad: [Corner, Corner, Corner, Corner] = [
          rows[i]![j]!,
          rows[i + 1]![j]!,
          rows[i]![j + 1]!,
          rows[i + 1]![j + 1]!,
        ];
        const x = (quad[0]!.x + quad[3]!.x) / 2,
          z = (quad[0]!.z + quad[3]!.z) / 2;
        // Duplicate boundary vertices so color interpolation cannot blur one band into another.
        // Broad, quiet variation keeps the path readable without speckled decoration.
        const tread = j === 1 || j === 2;
        const color = (tread ? middle : edgeShade).scale(
          0.98 + noise(Math.floor(x / 3), Math.floor(z / 3)) * 0.04,
        );
        if (tread) face(quad, color, true);
        else edge(quad, color);
      }
    if (!rounded) continue;
    // Each end is swept round in a half circle from its last row's own edges, the bands keeping
    // their widths, so a way stops in a rounded tread and two that meet at a bend join smoothly.
    for (const [row, out] of [
      [rows[0]!, -1],
      [rows[count]!, 1],
    ] as const) {
      const centre = row[2]!,
        dx = ((b.x - a.x) / length) * out,
        dz = ((b.z - a.z) / length) * out;
      const reach = (p: { x: number; z: number }) => Math.hypot(p.x - centre.x, p.z - centre.z);
      const steps = 7;
      // From the +normal side (strips 3, 4) round through the way ahead to the other (1, 0).
      const rim = (k: number, band: number) => {
        if (k === 0) return row[band === 1 ? 3 : 4]!;
        if (k === steps) return row[band === 1 ? 1 : 0]!;
        const t = k / steps,
          angle = t * Math.PI;
        const ux = nx * Math.cos(angle) + dx * Math.sin(angle),
          uz = nz * Math.cos(angle) + dz * Math.sin(angle);
        let r =
          band === 1
            ? reach(row[3]!) * (1 - t) + reach(row[1]!) * t
            : reach(row[4]!) * (1 - t) + reach(row[0]!) * t;
        if (band === 2) r += (noise(centre.x + k * 1.3, centre.z - k) - 0.5) * 0.24;
        const p = { x: centre.x + ux * r, z: centre.z + uz * r };
        return { ...p, y: height(p) + (band === 1 ? 0.022 : 0.018) };
      };
      const shade = 0.98 + noise(Math.floor(centre.x / 3), Math.floor(centre.z / 3)) * 0.04;
      for (let k = 0; k < steps; k++) {
        face([centre, rim(k, 1), rim(k + 1, 1)], middle.scale(shade), true);
        edge([rim(k, 1), rim(k + 1, 1), rim(k, 2), rim(k + 1, 2)], edgeShade.scale(shade));
      }
    }
  }
  const mesh = new Mesh(name, scene),
    data = new VertexData(),
    normals: number[] = [],
    indices = [...edges, ...treads];
  data.positions = positions;
  data.indices = indices;
  data.colors = palette;
  VertexData.ComputeNormals(positions, indices, normals);
  data.normals = normals;
  data.applyToMesh(mesh);
  const material = new StandardMaterial(name + '-earth', scene);
  material.diffuseColor = Color3.White();
  material.specularColor = Color3.Black();
  material.backFaceCulling = false;
  mesh.material = material;
  mesh.receiveShadows = true;
  mesh.metadata = { ground: true };
  return mesh;
}

/**
 * A round of trodden ground painted in rings, in one mesh that follows the ground beneath.
 * Each ring runs out to `to` of the radius and takes one of its colours face by face, so a
 * ring of several colours reads as something strewn there and not as a painted hoop.
 */
export function wornDisc(
  scene: Scene,
  name: string,
  centre: Point,
  radius: number,
  height: (p: Point) => number,
  rings: readonly { to: number; colors: readonly string[] }[],
  segments = 30,
): Mesh {
  const positions: number[] = [],
    indices: number[] = [],
    palette: number[] = [];
  // Every boundary wavers a little, the rim most, and the same way for both rings it parts.
  const reach = (ring: number, i: number) => {
    const to = ring < 0 ? 0 : rings[ring]!.to;
    const waver = ring === rings.length - 1 ? 0.07 : 0.05;
    return (
      radius * to * (1 + (noise(centre.x + (i % segments) * 1.7, centre.z + ring) - 0.5) * waver)
    );
  };
  const at = (ring: number, i: number) => {
    const angle = ((i % segments) / segments) * Math.PI * 2,
      r = reach(ring, i);
    const p = { x: centre.x + Math.cos(angle) * r, z: centre.z + Math.sin(angle) * r };
    // A little higher than a worn path, so a floor laid across one is not fought over.
    return { ...p, y: height(p) + 0.027 + (ring < rings.length - 1 ? 0.002 : 0) };
  };
  rings.forEach((ring, r) => {
    const shades = ring.colors.map((hex) => Color3.FromHexString(hex));
    for (let i = 0; i < segments; i++) {
      const pick = Math.floor(
        noise(centre.x + i * 3.3 + r * 7, centre.z - i * 1.9) * shades.length,
      );
      const color = shades[Math.min(shades.length - 1, pick)]!.scale(
        0.97 + noise(i + r * 11, centre.z) * 0.06,
      );
      const quad = [at(r - 1, i), at(r - 1, i + 1), at(r, i), at(r, i + 1)];
      const base = positions.length / 3;
      for (const p of quad) {
        positions.push(p.x, p.y, p.z);
        palette.push(color.r, color.g, color.b, 1);
      }
      // The innermost ring is a fan: its inner edge is the one middle point.
      if (r > 0) indices.push(base, base + 2, base + 1);
      indices.push(base + 1, base + 2, base + 3);
    }
  });
  const mesh = new Mesh(name, scene),
    data = new VertexData(),
    normals: number[] = [];
  data.positions = positions;
  data.indices = indices;
  data.colors = palette;
  VertexData.ComputeNormals(positions, indices, normals);
  data.normals = normals;
  data.applyToMesh(mesh);
  const material = new StandardMaterial(name + '-earth', scene);
  material.diffuseColor = Color3.White();
  material.specularColor = Color3.Black();
  material.backFaceCulling = false;
  mesh.material = material;
  mesh.receiveShadows = true;
  mesh.metadata = { ground: true };
  return mesh;
}

/** Ground accents are broad color patches with chipped outlines, all in one submission. */
export function groundMosaic(
  scene: Scene,
  name: string,
  bounds: { min: number; max: number },
  land: (p: Point) => boolean,
  height: (p: Point) => number,
  inside = false,
  paletteHex?: readonly string[],
): Mesh {
  const positions: number[] = [],
    indices: number[] = [],
    colors: number[] = [];
  const palette = (
    paletteHex ??
    (inside
      ? ['#b9aa8d', '#b6a789', '#b3a486', '#bdad90']
      : ['#7b8d51', '#7f9054', '#85935a', '#738449', '#809054'])
  ).map((c) => Color3.FromHexString(c));
  const step = inside ? 1.6 : 2.1;
  for (let z = bounds.min; z < bounds.max; z += step)
    for (let x = bounds.min; x < bounds.max; x += step) {
      if (!land({ x, z }) || noise(x, z) < 1 - 0.58) continue;
      const cx = x + (noise(x + 1, z) - 0.5) * step,
        cz = z + (noise(x, z + 1) - 0.5) * step;
      let radius = step * (0.38 + noise(x + 2, z) * 0.45);
      const center = { x: cx, z: cz };
      if (!land(center)) continue;
      if (inside) {
        // Shrink whole patches at the room boundary: clipping a triangle fan can reverse faces.
        const margin = Math.min(cx - bounds.min, bounds.max - cx, cz - bounds.min, bounds.max - cz);
        radius = Math.min(radius, margin / 1.1);
        if (radius < 0.12) continue;
      }
      const color = palette[Math.floor(noise(x, z + 4) * palette.length)]!;
      const outline = Array.from({ length: 8 }, (_, i) => {
        const a = (i * Math.PI) / 4,
          r = radius * (0.7 + noise(x + i, z) * 0.4);
        return { x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r };
      });
      const base = positions.length / 3;
      positions.push(cx, height(center) + 0.004, cz);
      colors.push(color.r, color.g, color.b, 1);
      for (const [i, p] of outline.entries()) {
        positions.push(p.x, height(p) + 0.004, p.z);
        colors.push(color.r, color.g, color.b, 1);
        indices.push(base, base + 1 + i, base + 1 + ((i + 1) % 8));
      }
    }
  const mesh = new Mesh(name, scene),
    data = new VertexData(),
    normals: number[] = [];
  data.positions = positions;
  data.indices = indices;
  data.colors = colors;
  VertexData.ComputeNormals(positions, indices, normals);
  data.normals = normals;
  data.applyToMesh(mesh);
  const material = new StandardMaterial(name + '-palette', scene);
  material.diffuseColor = Color3.White();
  material.specularColor = Color3.Black();
  material.backFaceCulling = false;
  mesh.material = material;
  mesh.receiveShadows = true;
  mesh.isPickable = false;
  return mesh;
}

/**
 * An interior floor of laid flagstones in running-bond rows: each stone a slightly
 * different warm grey, separated by dark grout, merged into one submission.
 */
export function flagstoneFloor(
  scene: Scene,
  name: string,
  bounds: { min: number; max: number },
  land: (p: Point) => boolean,
  height: (p: Point) => number,
): Mesh {
  const positions: number[] = [],
    indices: number[] = [],
    colors: number[] = [];
  const palette = ['#b3a68a', '#aa9d80', '#bcae90', '#a59779', '#b8ab8e', '#ae9f82'].map((c) =>
    Color3.FromHexString(c),
  );
  // Now and then a stone of another bed: a grey basalt slab or a warmer limestone.
  const odd = ['#8f8c80', '#bfa984'].map((c) => Color3.FromHexString(c));
  const grout = 0.03;
  const stone = (corners: [number, number][], color: Color3, lift: number) => {
    const base = positions.length / 3;
    for (const [x, z] of corners) {
      positions.push(x, height({ x, z }) + lift, z);
      colors.push(color.r, color.g, color.b, 1);
    }
    for (let k = 1; k < corners.length - 1; k++) indices.push(base, base + k, base + k + 1);
  };
  // A bed of packed earth and mortar under the stones shows in the joints between them.
  const { min, max } = bounds;
  const span = max - min;
  stone(
    [
      [min, min],
      [max, min],
      [max, max],
      [min, max],
    ],
    Color3.FromHexString('#7d725d'),
    0.003,
  );
  // The stones are laid in rows of their own depth, each stone its own length, and dressed
  // by hand: no two corners square, the joints between them wider here and narrower there.
  let row = 0;
  for (let z = min; z < max - 0.05; row++) {
    const depth = 0.48 + noise(row * 1.7, 3.3) * 0.3;
    const z1 = Math.min(max, z + depth);
    let x = min - noise(row * 2.3, 9.1) * 0.6;
    let k = 0;
    while (x < max - 0.05) {
      const width = 0.55 + noise(x * 3.1, z * 2.7) * 0.65;
      const x0 = Math.max(min, x),
        x1 = Math.min(max, x + width);
      const center = { x: (x0 + x1) / 2, z: (z + z1) / 2 };
      if (x1 - x0 > grout * 3 && land(center)) {
        const pick = noise(x0 * 5.3, z * 4.1);
        const rare = noise(x0 * 7.9 + 1, z * 6.3 + 2);
        const shade =
          rare > 0.93
            ? odd[Math.floor(rare * 100) % 2]!
            : palette[Math.floor(pick * palette.length)]!;
        // Stones sit a touch darker with wear across the room's busy middle.
        const worn = Math.abs(center.x) + Math.abs(center.z) < span * 0.22 ? 0.95 : 1;
        const j = (a: number, b: number) => (noise(a * 11.3 + k, b * 13.7 + row) - 0.5) * 0.05;
        const g = (a: number, b: number) => grout * (0.6 + noise(a * 17.1, b * 19.3) * 1.2);
        const inner = [
          [x0 + g(x0, z) + (x0 > min ? j(x0, z) : 0), z + g(z, x0) + (z > min ? j(z, x0) : 0)],
          [x1 - g(x1, z) + (x1 < max ? j(x1, z) : 0), z + g(z, x1) + (z > min ? j(z, x1) : 0)],
          [
            x1 - g(x1, z1) + (x1 < max ? j(x1, z1) : 0),
            z1 - g(z1, x1) + (z1 < max ? j(z1, x1) : 0),
          ],
          [
            x0 + g(x0, z1) + (x0 > min ? j(x0, z1) : 0),
            z1 - g(z1, x0) + (z1 < max ? j(z1, x0) : 0),
          ],
        ] as [number, number][];
        // Knock a corner off some of the larger stones, as a mason trims them to fit.
        if (x1 - x0 > 0.7 && noise(x0 * 3.7, z1 * 2.9) > 0.55) {
          const [a] = inner as [[number, number]];
          inner.splice(0, 1, [a[0] + 0.07, a[1]]);
          inner.push([a[0], a[1] + 0.07]);
        }
        // Each stone sits at its own height, a hair apart, so no two ever fight where they meet.
        stone(inner, shade.scale(worn), 0.006 + ((k + row) % 4) * 0.0006);
      }
      x += width;
      k++;
    }
    z = z1;
  }
  const mesh = new Mesh(name, scene),
    data = new VertexData(),
    normals: number[] = [];
  data.positions = positions;
  data.indices = indices;
  data.colors = colors;
  VertexData.ComputeNormals(positions, indices, normals);
  data.normals = normals;
  data.applyToMesh(mesh);
  const material = new StandardMaterial(name + '-palette', scene);
  material.diffuseColor = Color3.White();
  material.specularColor = Color3.Black();
  material.backFaceCulling = false;
  mesh.material = material;
  mesh.receiveShadows = true;
  mesh.isPickable = false;
  return mesh;
}

function smoothNoise(x: number, z: number): number {
  const ix = Math.floor(x),
    iz = Math.floor(z);
  const fx = x - ix,
    fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx),
    uz = fz * fz * (3 - 2 * fz);
  const a = noise(ix, iz),
    b = noise(ix + 1, iz),
    c = noise(ix, iz + 1),
    d = noise(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}
/** Deterministic fractal noise in [0, 1] for painted ground and rolling backdrop hills. */
export function fbm(x: number, z: number, octaves = 4): number {
  let value = 0,
    amplitude = 0.5,
    total = 0;
  for (let i = 0; i < octaves; i++) {
    value += smoothNoise(x, z) * amplitude;
    total += amplitude;
    x = x * 2.03 + 17.1;
    z = z * 2.03 + 3.7;
    amplitude *= 0.5;
  }
  return value / total;
}

export { boxDistance, smoothUnion, coastMargin } from '../../content/lake/coast';

/**
 * Below the Galilean road the hills come down to the lake on every side of it, rather than
 * standing over it in cliffs: none on the lake itself, and none at full height within 28 m.
 */
export const roadLakeRise = (p: Point): number =>
  Math.min(1, Math.hypot(Math.max(0, 18 - p.x), Math.max(0, p.z - 1, -44 - p.z)) / 28);

/** The ground of the crossing's banks and islet, the land rolling up toward the hills behind. */
export function crossingBankHeight(p: Point): number {
  const inland = Math.max(0, Math.abs(p.x) - 26);
  // Height follows the distance to the coast, so the water line crosses each cell where the
  // shader's own coast is, inside its foam, rather than stepping along the grid. It keeps one
  // slope for more than a cell's diagonal either side, so no cell the waterline crosses holds
  // the turn to level ground or the drop into deep water.
  const c = coastDistance('galilee-water', p)!;
  const beach =
    -0.04 -
    (0.1 / 1.8) * Math.max(-1.8, Math.min(c, SHORE_SHELF)) -
    0.3 * Math.min(1, Math.max(0, c - SHORE_SHELF));
  // It comes down to the back of the beach at either end of a bank as well as along the crossing.
  const end = Math.min(1, Math.max(0, (-c - 1.8) / 4));
  // Past what stands on the banks.
  const back =
    Math.min(1, Math.max(0, (Math.abs(p.x) - 36) / 40)) * Math.min(1, Math.max(0, -c / 16));
  const roll = back * back * (3 - 2 * back) * (2 + fbm(p.x * 0.05, p.z * 0.05) * 5);
  return beach + Math.min(1.6, inland * 0.12) * end + roll;
}

export type GroundStyle = 'village' | 'dry' | 'shore' | 'lane';
const GROUND_PALETTES: Record<GroundStyle, readonly [string, string, string, string]> = {
  // lush, dry, earth, distant
  village: ['#678144', '#879452', '#947b52', '#6c8059'],
  dry: ['#788748', '#a99c63', '#987c51', '#8c946a'],
  shore: ['#738c48', '#939d58', '#9b855b', '#758960'],
  lane: ['#a08c68', '#b09a74', '#927957', '#9b8c70'],
};
/** Broad painted variation shared by the playable floor and the backdrop, so they meet seamlessly. */
export function groundColor(p: Point, style: GroundStyle, rise = 0): Color3 {
  const [lush, dry, earth, far] = GROUND_PALETTES[style].map((hex) => Color3.FromHexString(hex));
  // Paint broad, discrete earth tones rather than a continuous noisy color wash.
  const x = Math.floor(p.x / 2) * 2,
    z = Math.floor(p.z / 2) * 2;
  const broad = Math.floor(fbm(x * 0.045 + 3, z * 0.045 - 7) * 6) / 6;
  const fine = Math.floor(fbm(x * 0.21 - 11, z * 0.21 + 5, 3) * 5) / 5;
  let color = Color3.Lerp(lush!, dry!, Math.min(1, Math.max(0, (broad - 0.36) / 0.3)));
  color = Color3.Lerp(color, earth!, Math.max(0, (fine - 0.6) / 0.25) * 0.55);
  color = color.scale(0.95 + fine * 0.1);
  if (rise > 0) color = Color3.Lerp(color, far!, Math.min(0.7, rise * 0.12));
  // Display-space colors shared by the floor, paths, procedural props and imported geometry.
  return color;
}

/**
 * A tile corner's lightness offset, in [-0.11, 0.11]: two hashes averaged so neighbouring
 * corners rarely jump from one extreme to the other.
 */
export function tileShade(x: number, z: number): number {
  const ix = Math.round(x),
    iz = Math.round(z);
  return (
    ((noise(ix * 0.37 + 5.1, iz * 0.41 - 2.3) + noise(ix * 1.13 - 7.7, iz * 0.97 + 4.4)) / 2 -
      0.5) *
    0.22
  );
}

/** The beach's sand, on the village's ground and on the backdrop beyond it. */
const BACKDROP_SAND = Color3.FromHexString('#b8a882');
/** Metres over which a floor's fine shading fades out before its reserve's edge. */
const PAINT_FADE = 6;
/** The backdrop's grid, in metres. */
const BACKDROP_STEP = 3;
/**
 * How strongly a corner of the playable floor is shaded for itself, from 1 well inside the
 * reserve to 0 at its edge, where the floor meets the backdrop's plain paint.
 */
function cornerFade(p: Point, reserve?: GroundReserve): number {
  if (!reserve) return 1;
  const inside = Math.min(
    p.x - reserve.minX,
    reserve.maxX - p.x,
    p.z - reserve.minZ,
    reserve.maxZ - p.z,
  );
  return Math.max(0, Math.min(1, inside / PAINT_FADE));
}
/** The paint as the backdrop's coarser grid blends it, which a floor eases into at its edge. */
function broadColor(p: Point, style: GroundStyle): Color3 {
  const x = Math.floor(p.x / BACKDROP_STEP) * BACKDROP_STEP,
    z = Math.floor(p.z / BACKDROP_STEP) * BACKDROP_STEP;
  const at = (i: number, j: number) =>
    groundColor({ x: x + i * BACKDROP_STEP, z: z + j * BACKDROP_STEP }, style);
  const across = (p.x - x) / BACKDROP_STEP;
  return Color3.Lerp(
    Color3.Lerp(at(0, 0), at(1, 0), across),
    Color3.Lerp(at(0, 1), at(1, 1), across),
    (p.z - z) / BACKDROP_STEP,
  );
}
/**
 * The paint of one corner of the playable floor: the shared broad palette, with a small shade
 * of the corner's own that is blended across its tiles as the classic engines lit their ground.
 * Up close it is a soft mottle, and far off it settles to the broad paint.
 */
export function cornerColor(p: Point, style: GroundStyle, reserve?: GroundReserve): Color3 {
  const fade = cornerFade(p, reserve);
  const own = groundColor(p, style);
  return (fade < 1 ? Color3.Lerp(broadColor(p, style), own, fade) : own).scale(
    1 + tileShade(p.x, p.z) * fade,
  );
}

/** Repaint a playable floor with the shared ground palette; positions are unchanged. */
export function paintGround(
  mesh: Mesh,
  style: GroundStyle,
  options: { reserve?: GroundReserve } = {},
): void {
  const positions = mesh.getVerticesData('position')!;
  const world = mesh.computeWorldMatrix(true).asArray();
  const colors: number[] = [];
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i]! + world[12]!,
      z = positions[i + 2]! + world[14]!;
    const c = cornerColor({ x, z }, style, options.reserve);
    colors.push(c.r, c.g, c.b, 1);
  }
  mesh.setVerticesData('color', colors);
}

/**
 * Lay a strand of sand along a painted floor's water: every tile the sand's inland edge crosses
 * is cut along it, so the beach follows the coast in a clean band as Capernaum's does. `coast`
 * is the signed distance from the water's edge, negative on land; the sand reaches `beach`
 * metres inland of it, and darkens where the bank slopes under the water.
 */
export function layBeach(
  mesh: Mesh,
  coast: (p: Point) => number,
  beach: number,
  reserve?: GroundReserve,
): void {
  const positions = [...mesh.getVerticesData(VertexBuffer.PositionKind)!],
    normals = [...mesh.getVerticesData(VertexBuffer.NormalKind)!],
    colors = [...mesh.getVerticesData(VertexBuffer.ColorKind)!],
    source = mesh.getIndices()!;
  const world = mesh.computeWorldMatrix(true).asArray();
  const wet = Color3.FromHexString('#8a8768');
  const spot = (i: number) => ({
    x: positions[i * 3]! + world[12]!,
    z: positions[i * 3 + 2]! + world[14]!,
  });
  // Meters past the sand's inland edge, positive on the sand.
  const past = Array.from({ length: positions.length / 3 }, (_, i) => coast(spot(i)) + beach);
  const indices: number[] = [];
  const made = new Map<string, number>();
  /** A corner between `a` and `b`, or `a` itself, as the turf's or as the sand's. */
  const corner = (a: number, b: number, sandy: boolean): number => {
    if (a === b && !sandy) return a;
    const [i, j] = a < b ? [a, b] : [b, a];
    const key = `${i} ${j} ${sandy}`;
    let index = made.get(key);
    if (index !== undefined) return index;
    index = positions.length / 3;
    made.set(key, index);
    const t = i === j ? 0 : past[i]! / (past[i]! - past[j]!);
    const mix = (from: number[], size: number, k: number) =>
      from[i * size + k]! + (from[j * size + k]! - from[i * size + k]!) * t;
    positions.push(mix(positions, 3, 0), mix(positions, 3, 1), mix(positions, 3, 2));
    normals.push(mix(normals, 3, 0), mix(normals, 3, 1), mix(normals, 3, 2));
    if (sandy) {
      const p = spot(index),
        deep = Math.max(0, coast(p)) / 1.5;
      const c = Color3.Lerp(
        BACKDROP_SAND.scale(1 + tileShade(p.x, p.z) * 0.5 * cornerFade(p, reserve)),
        wet,
        Math.min(1, deep),
      );
      colors.push(c.r, c.g, c.b, 1);
    } else colors.push(mix(colors, 4, 0), mix(colors, 4, 1), mix(colors, 4, 2), 1);
    return index;
  };
  for (let t = 0; t < source.length; t += 3) {
    const tile = [source[t]!, source[t + 1]!, source[t + 2]!];
    for (const sandy of [false, true]) {
      const kept = (i: number) => past[i]! >= 0 === sandy;
      const piece: number[] = [];
      tile.forEach((a, k) => {
        const b = tile[(k + 1) % 3]!;
        if (kept(a)) piece.push(corner(a, a, sandy));
        if (kept(a) !== kept(b)) piece.push(corner(a, b, sandy));
      });
      for (let k = 1; k < piece.length - 1; k++) indices.push(piece[0]!, piece[k]!, piece[k + 1]!);
    }
  }
  const data = new VertexData();
  data.positions = positions;
  data.normals = normals;
  data.colors = colors;
  data.indices = indices;
  data.applyToMesh(mesh);
}

/**
 * The village's flat ground beside the lake: grass up to the beach, then a band of sand to the
 * water. Each metre is cut at the sand's inland edge as well as at the water's, so the beach
 * follows the shore in a smooth band rather than stepping tile by tile, and each corner carries
 * its own paint, blended across the tiles that share it.
 */
export function shoreGround(
  scene: Scene,
  name: string,
  options: {
    reserve: GroundReserve;
    style: GroundStyle;
    /** The water's edge, as x for each z. */
    shoreline: (z: number) => number;
    /** The width of the beach inland of it, in metres. */
    beach: number;
  },
): Mesh {
  const { reserve, style, shoreline, beach } = options;
  const positions: number[] = [],
    indices: number[] = [],
    colors: number[] = [];
  const corners = new Map<string, number>();
  const corner = (x: number, z: number, sandy: boolean): number => {
    const key = `${x} ${z} ${sandy}`;
    let index = corners.get(key);
    if (index === undefined) {
      index = positions.length / 3;
      corners.set(key, index);
      const p = { x, z };
      const c = sandy
        ? BACKDROP_SAND.scale(1 + tileShade(x, z) * 0.5 * cornerFade(p, reserve))
        : cornerColor(p, style, reserve);
      positions.push(x, 0, z);
      colors.push(c.r, c.g, c.b, 1);
    }
    return index;
  };
  const band = (
    x: number,
    z: number,
    from: readonly [number, number],
    to: readonly [number, number],
    sandy: boolean,
  ) => {
    const piece = cellBand(x, z, 1, from, to)?.map(([px, pz]) => corner(px, pz, sandy));
    // A fan over the convex piece, its corners in the cell's own order, which winds as
    // Babylon's left-handed front faces do when viewed from above.
    for (let k = 1; piece && k < piece.length - 1; k++)
      indices.push(piece[0]!, piece[k]!, piece[k + 1]!);
  };
  for (let z = reserve.minZ; z < reserve.maxZ; z++) {
    const water = [shoreline(z), shoreline(z + 1)] as const,
      sand = [water[0] - beach, water[1] - beach] as const;
    for (let x = reserve.minX; x < reserve.maxX; x++) {
      band(x, z, [-Infinity, -Infinity], sand, false);
      band(x, z, sand, water, true);
    }
  }
  const mesh = new Mesh(name, scene),
    data = new VertexData(),
    normals: number[] = [];
  data.positions = positions;
  data.indices = indices;
  data.colors = colors;
  VertexData.ComputeNormals(positions, indices, normals);
  data.normals = normals;
  data.applyToMesh(mesh);
  mesh.receiveShadows = true;
  return mesh;
}

/**
 * Rolling land beyond the playable square that meets the horizon rings. It lies under the floor
 * inside the reserve, sinks below any water, and is never pickable or walkable.
 */
/**
 * The part of a grid cell, `[x, x + size]` by `[z, z + size]`, that lies between two edges
 * running across it, each given by where it crosses the cell's near and far rows: a convex
 * polygon of `[x, z]` corners, or undefined when the band misses the cell. Cut this way a
 * band of colour follows a curved edge instead of stepping cell by cell, and no piece reaches
 * past its own cell to lie over a neighbour's.
 */
export function cellBand(
  x: number,
  z: number,
  size: number,
  from: readonly [number, number],
  to: readonly [number, number],
): [number, number][] | undefined {
  let polygon: [number, number][] = [
    [x, z],
    [x + size, z],
    [x + size, z + size],
    [x, z + size],
  ];
  // Keep the side of an edge where `sign * (px - edge(pz)) >= 0`.
  const clip = (edge: readonly [number, number], sign: 1 | -1) => {
    if (!Number.isFinite(edge[0]) || !Number.isFinite(edge[1])) return;
    const at = ([px, pz]: [number, number]) =>
      sign * (px - (edge[0] + ((edge[1] - edge[0]) * (pz - z)) / size));
    const out: [number, number][] = [];
    polygon.forEach((p, k) => {
      const q = polygon[(k + 1) % polygon.length]!,
        a = at(p),
        b = at(q);
      if (a >= 0) out.push(p);
      if (a >= 0 !== b >= 0) {
        const t = a / (a - b);
        out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
      }
    });
    polygon = out;
  };
  clip(from, 1);
  clip(to, -1);
  let area = 0;
  polygon.forEach((p, k) => {
    const q = polygon[(k + 1) % polygon.length]!;
    area += p[0] * q[1] - q[0] * p[1];
  });
  return polygon.length >= 3 && Math.abs(area) > 1e-6 ? polygon : undefined;
}

export interface BackdropShape {
  reserve: GroundReserve;
  /** How much of their height the hills have at a point, from 0 to 1. */
  rise?: (p: Point) => number;
  /**
   * Where the first of the far hills stands. This land comes down again before it: running on
   * behind at full height, its darker ridges stood up over the paler, hazier hills in front.
   */
  rim?: { x: number; z: number; radius: number };
}

/** How far past the reserve a point lies, and the hills rising there over the region's ground. */
function backdropRise(p: Point, options: BackdropShape): { outside: number; hills: number } {
  const { reserve } = options;
  const d = Math.max(
    reserve.minX - p.x,
    p.x - reserve.maxX,
    reserve.minZ - p.z,
    p.z - reserve.maxZ,
    0,
  );
  const { rim } = options;
  const near = rim ? rim.radius - Math.hypot(p.x - rim.x, p.z - rim.z) : Infinity;
  const lift = (options.rise?.(p) ?? 1) * Math.min(1, d / 26) * Math.min(1, Math.max(0, near / 26));
  return {
    outside: d,
    hills: lift * lift * (3 - 2 * lift) * (4.5 + fbm(p.x * 0.035, p.z * 0.035) * 9),
  };
}
/**
 * The backdrop's ground under a point: a way that runs on past the reserve climbs these hills
 * with the land, rather than sinking under them where they begin to rise.
 */
export function backdropHeight(
  p: Point,
  options: BackdropShape & { base?: (p: Point) => number },
): number {
  const { rim } = options;
  // Past the first of the far hills it drops from sight: a plain stood up over their saddles.
  if (rim && Math.hypot(p.x - rim.x, p.z - rim.z) > rim.radius * 1.04) return -1.5;
  const { outside, hills } = backdropRise(p, options);
  return (options.base?.(p) ?? 0) + hills - (outside > 0 ? 0.02 : 0.12);
}
/** The height a plant stands at: level in the reserve, and past it up the backdrop's hills. */
export const scatterHeight = (p: Point, options: BackdropShape): number =>
  Math.max(0, backdropHeight(p, options));
/**
 * The height a way is drawn at: the region's own ground inside the reserve, and past it the
 * backdrop's hills it climbs, lifted a little clear of their coarse facets as it goes, from
 * nothing at the reserve's edge so the way stays one unbroken surface there.
 */
export function wayHeight(
  p: Point,
  options: BackdropShape & { base?: (p: Point) => number },
): number {
  const base = options.base?.(p) ?? 0;
  const { outside, hills } = backdropRise(p, options);
  if (!outside) return base;
  return Math.max(base, base + hills - 0.02 + 0.18 * Math.min(1, outside / 3));
}
export function backdropTerrain(
  scene: Scene,
  options: {
    reserve: GroundReserve;
    size: number;
    style: GroundStyle;
    base?: (p: Point) => number;
    water?: (p: Point) => boolean;
    /** A lake to the east, and the breadth of sand along it, as the region's own ground has them. */
    shore?: { edge: (z: number) => number; beach: number };
    rise?: BackdropShape['rise'];
    rim?: BackdropShape['rim'];
  },
): Mesh {
  const { reserve, size } = options;
  const step = BACKDROP_STEP;
  // An even count puts a line of corners on each edge of the reserve, all of them whole steps
  // from the middle, so the hills meet the region's own ground there in height, light and paint.
  const n = 2 * Math.ceil(size / step / 2);
  const positions: number[] = [],
    indices: number[] = [],
    colors: number[] = [];
  const half = (n * step) / 2;
  const level: number[] = [];
  // One line of corners follows the water's edge and the one inland of it the beach's: left on
  // the grid, the land stopped short of the shore, and past the village the lake bit a wedge
  // out of the beach.
  const { shore } = options;
  const last = shore ? Math.round((shore.edge(0) + half) / step) : Infinity,
    sand = last - 1;
  // The turf's own corners along the sand, so that the two meet in a line as they do inside.
  const turf: number[] = [];
  for (let j = 0; j <= n; j++) {
    const z = -half + j * step;
    const edge = shore?.edge(z) ?? 0;
    for (let i = 0; i <= n; i++) {
      const x = i === last ? edge : i === sand ? edge - shore!.beach : -half + i * step;
      const p = { x, z };
      const { hills, outside } = backdropRise(p, options);
      let y = backdropHeight(p, options);
      if (i > last) y = -1.5;
      else if (options.water?.(p)) y = Math.min(y, -0.9);
      else if (!outside) level.push(positions.length / 3);
      positions.push(x, y, z);
      const c = i >= sand ? BACKDROP_SAND : groundColor(p, options.style, hills);
      colors.push(c.r, c.g, c.b, 1);
    }
  }
  if (shore)
    for (let j = 0; j <= n; j++) {
      const k = (j * (n + 1) + sand) * 3;
      const p = { x: positions[k]!, z: positions[k + 2]! };
      const c = groundColor(p, options.style, backdropRise(p, options).hills);
      turf.push(positions.length / 3);
      positions.push(p.x, positions[k + 1]!, p.z);
      colors.push(c.r, c.g, c.b, 1);
    }
  // Quads well inside the reserve lie under the region's own ground: skip them so they cost
  // neither vertices nor overdrawn fragments (opaque meshes draw in material order, not depth).
  const hidden = (x: number, z: number) =>
    Math.min(x - reserve.minX, reserve.maxX - x, z - reserve.minZ, reserve.maxZ - z) >= step;
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = -half + i * step,
        z = -half + j * step;
      if (hidden(x, z) && hidden(x + step, z + step)) continue;
      const a = j * (n + 1) + i,
        b = a + n + 1;
      const [near, far] = i + 1 === sand ? [turf[j]!, turf[j + 1]!] : [a + 1, b + 1];
      // Babylon's left-handed front faces wind clockwise when viewed from above.
      indices.push(a, near, b, near, far, b);
    }
  const mesh = new Mesh('backdrop-terrain', scene),
    data = new VertexData(),
    normals: number[] = [];
  data.positions = positions;
  data.indices = indices;
  data.colors = colors;
  // Lit at its corners and blended between them, as the region's own ground is: with a tone to
  // each facet the hills began in hard dark bands across the grass, inside Nain's own wall.
  VertexData.ComputeNormals(positions, indices, normals);
  // Turf and sand are lit as one ground along the line where they meet.
  turf.forEach((g, j) => {
    const k = j * (n + 1) + sand;
    const sum = [0, 1, 2].map((axis) => normals[g * 3 + axis]! + normals[k * 3 + axis]!);
    const length = Math.hypot(...sum) || 1;
    sum.forEach((v, axis) => (normals[g * 3 + axis] = normals[k * 3 + axis] = v / length));
  });
  // Where the hills begin they are lit as the ground they meet, not as the slope they become.
  const base = (x: number, z: number) => options.base?.({ x, z }) ?? 0;
  for (const i of level) {
    const x = positions[i * 3]!,
      z = positions[i * 3 + 2]!;
    const along = (base(x - 1, z) - base(x + 1, z)) / 2,
      across = (base(x, z - 1) - base(x, z + 1)) / 2;
    const length = Math.hypot(along, 1, across);
    normals[i * 3] = along / length;
    normals[i * 3 + 1] = 1 / length;
    normals[i * 3 + 2] = across / length;
  }
  data.normals = normals;
  data.applyToMesh(mesh);
  const material = new StandardMaterial('backdrop-earth', scene);
  material.diffuseColor = Color3.White();
  material.specularColor = Color3.Black();
  mesh.material = material;
  mesh.receiveShadows = true;
  mesh.isPickable = false;
  mesh.metadata = { backdrop: true };
  mesh.freezeWorldMatrix();
  return mesh;
}
