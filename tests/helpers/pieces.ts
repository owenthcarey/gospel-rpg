import { modelTriangles, type ModelVertex } from './glb';

type Point = readonly [x: number, y: number, z: number];
type Triangle = readonly [Point, Point, Point];
export interface Piece {
  triangles: Triangle[];
  points: Point[];
  color: ModelVertex['color'];
}

const minus = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Point, b: Point): Point => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const along = (a: Point, d: Point, t: number): Point => [
  a[0] + d[0] * t,
  a[1] + d[1] * t,
  a[2] + d[2] * t,
];
const length = (a: Point) => Math.sqrt(dot(a, a));

/** The separate solids a model is put together from: triangles that share corners, together. */
export function modelPieces(asset: string): Piece[] {
  const triangles = modelTriangles(asset);
  const key = (v: ModelVertex) => [v.x, v.y, v.z].map((n) => Math.round(n * 1e4)).join();
  const parent = new Map<string, string>();
  const root = (k: string): string => {
    let at = k;
    while (parent.get(at) !== at) at = parent.get(at)!;
    parent.set(k, at);
    return at;
  };
  for (const corners of triangles) {
    const keys = corners.map(key);
    for (const k of keys) if (!parent.has(k)) parent.set(k, k);
    for (const k of keys) parent.set(root(k), root(keys[0]!));
  }
  const pieces = new Map<string, Piece>();
  for (const corners of triangles) {
    const id = root(key(corners[0]));
    const piece = pieces.get(id) ?? { triangles: [], points: [], color: corners[0].color };
    const points = corners.map((v): Point => [v.x, v.y, v.z]) as [Point, Point, Point];
    piece.triangles.push(points);
    piece.points.push(...points);
    pieces.set(id, piece);
  }
  return [...pieces.values()];
}

function toTriangle(p: Point, [a, b, c]: Triangle): number {
  const normal = cross(minus(b, a), minus(c, a));
  const size = length(normal);
  if (size > 1e-12) {
    const height = dot(minus(p, a), normal) / size;
    const foot = along(p, normal, -height / size);
    const within = [
      [a, b],
      [b, c],
      [c, a],
    ].every(([s, e]) => dot(cross(minus(e!, s!), minus(foot, s!)), normal) >= 0);
    if (within) return Math.abs(height);
  }
  return Math.min(
    ...[
      [a, b],
      [b, c],
      [c, a],
    ].map(([s, e]) => {
      const edge = minus(e!, s!);
      const t = Math.max(0, Math.min(1, dot(minus(p, s!), edge) / (dot(edge, edge) || 1)));
      return length(minus(p, along(s!, edge, t)));
    }),
  );
}

function crossings(p: Point, d: Point, piece: Piece): number {
  let count = 0;
  for (const [a, b, c] of piece.triangles) {
    const e1 = minus(b, a),
      e2 = minus(c, a),
      h = cross(d, e2),
      det = dot(e1, h);
    if (Math.abs(det) < 1e-14) continue;
    const s = minus(p, a),
      u = dot(s, h) / det,
      q = cross(s, e1),
      v = dot(d, q) / det;
    if (u >= 0 && v >= 0 && u + v <= 1 && dot(e2, q) / det > 0) count += 1;
  }
  return count;
}

/** How far `p` is outside a solid piece: 0 where it is inside. */
export function outside(p: Point, piece: Piece): number {
  if (crossings(p, [0.123, 0.881, 0.457], piece) % 2) return 0;
  return Math.min(...piece.triangles.map((t) => toTriangle(p, t)));
}

/** Whether an edge of one piece runs through a face of the other, as in a wall with no back. */
function runsThrough(piece: Piece, other: Piece): boolean {
  return piece.triangles.some((corners) =>
    corners.some((from, i) => {
      const edge = minus(corners[(i + 1) % 3]!, from);
      return other.triangles.some(([a, b, c]) => {
        const e1 = minus(b, a),
          e2 = minus(c, a),
          h = cross(edge, e2),
          det = dot(e1, h);
        if (Math.abs(det) < 1e-14) return false;
        const s = minus(from, a),
          u = dot(s, h) / det,
          q = cross(s, e1),
          v = dot(edge, q) / det,
          t = dot(e2, q) / det;
        return u >= 0 && v >= 0 && u + v <= 1 && t >= 0 && t <= 1;
      });
    }),
  );
}

/** The gap between a piece and the nearest of the others: 0 where they run into each other. */
export function gapAround(piece: Piece, pieces: readonly Piece[]): number {
  let gap = Infinity;
  for (const other of pieces) {
    if (other === piece) continue;
    for (const p of piece.points) gap = Math.min(gap, outside(p, other));
    for (const p of other.points) gap = Math.min(gap, outside(p, piece));
    if (gap && (runsThrough(piece, other) || runsThrough(other, piece))) gap = 0;
    if (gap === 0) break;
  }
  return gap;
}

const span = (piece: Piece, k: 0 | 1 | 2) => {
  const at = piece.points.map((p) => p[k]);
  return [Math.min(...at), Math.max(...at)] as const;
};

/**
 * The parts of a model that nothing holds up: pieces that touch one another, within `slack`
 * meters, are one part, and a part is held if it reaches the ground or is the largest there is.
 * A crank whose arm and grip meet is as loose as either would be alone.
 */
export function unheldParts(pieces: readonly Piece[], slack = 0.003, ground = 0.03): Piece[][] {
  const boxes = pieces.map((p) => ([0, 1, 2] as const).map((k) => span(p, k)));
  const part = pieces.map((_, i) => i);
  const root = (i: number): number => (part[i] === i ? i : (part[i] = root(part[i]!)));
  for (let i = 0; i < pieces.length; i++)
    for (let j = i + 1; j < pieces.length; j++) {
      if (root(i) === root(j)) continue;
      const apart = boxes[i]!.some(
        ([low, high], k) => low > boxes[j]![k]![1] + slack || high < boxes[j]![k]![0] - slack,
      );
      if (!apart && gapAround(pieces[i]!, [pieces[i]!, pieces[j]!]) <= slack)
        part[root(i)] = root(j);
    }
  const parts = new Map<number, Piece[]>();
  pieces.forEach((piece, i) => parts.set(root(i), [...(parts.get(root(i)) ?? []), piece]));
  const all = [...parts.values()].sort((a, b) => b.length - a.length);
  return all.slice(1).filter((p) => Math.min(...p.map((piece) => span(piece, 1)[0])) > ground);
}
