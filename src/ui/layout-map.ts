/**
 * The local maps of the regions laid out from a campaign layout: the lake's water and its
 * sandy edge where a region has them, and trees and rocks drawn as themselves rather than
 * as the dark walled blocks that mark buildings and furniture.
 */
import { groundHeight, type Decor } from '../content/campaign/layouts';
import { ROAD_LAKE, coastDistance } from '../content/lake/coast';
import type { Obstacle } from '../game/pathfinding';
import type { Point } from '../game/types';
import { houseMark, treeMark } from './map-scenery';

export interface MapFrame {
  min: number;
  max: number;
  /** Map pixels to the metre. */
  scale: number;
}

/** Map colours, shared with Capernaum's map. */
export const MAP_WATER = '#4f7f9a';
export const MAP_SAND = '#d6c895';
/** Metres of sand drawn along the water's edge. */
export const SAND_WIDTH = 0.9;
/** Cells along each side of the map the coast is sampled in. */
const COAST_CELLS = 96;
/**
 * The radar centres on the traveler, who can stand at the layout's very edge, so it shows up
 * to half the layout again beyond each side. The ground and the lake are drawn that far, so
 * its rim never shows a square of map with bare backing round it.
 */
export const MAP_REACH = 0.5;
/** The ground's rectangle with the radar's reach beyond the layout, in map pixels. */
export const reachRect = (fill: string) =>
  `<rect x="${-192 * MAP_REACH}" y="${-192 * MAP_REACH}" width="${192 * (1 + 2 * MAP_REACH)}" height="${192 * (1 + 2 * MAP_REACH)}" fill="${fill}"/>`;

const TREES = new Set(['olive', 'split_olive', 'fig_tree', 'cypress', 'palm']);
/** Each rock's half size along x and z at scale 1, in metres. */
const ROCKS: Record<string, readonly [number, number]> = {
  rock: [0.8, 0.7],
  split_rock: [1.3, 1.1],
  cove_headland: [1.8, 3.4],
};
const HOUSES = new Set(['house', 'house_large']);
/** The kit's length of wall, in metres. */
const WALL = { length: 3, thick: 0.5 };
/** Natural scenery the map draws as itself. */
export function naturalScenery(asset: string): boolean {
  return TREES.has(asset) || asset in ROCKS;
}

/**
 * How far out into a lake a point lies, for the map: over nothing at the water's edge and under
 * it on land; undefined where there is no lake. Beside the Galilean road the water stands
 * wherever its ground has fallen under the lake's level.
 */
function offshore(region: string, p: Point): number | undefined {
  if (region === 'galilean-road') return ROAD_LAKE.level - groundHeight(region, p);
  return coastDistance(region, p);
}
/** The road's bank is grass to the water; the crossing's shores have sand along them. */
const sandAlong = (region: string) => (region === 'galilean-road' ? 0 : SAND_WIDTH);

/** What the map shows at a point of a lake region: water, its sandy edge, or neither. */
export function coastCell(region: string, p: Point): 'water' | 'sand' | undefined {
  const d = offshore(region, p);
  if (d === undefined) return undefined;
  return d > 0 ? 'water' : d > -sandAlong(region) ? 'sand' : undefined;
}

/**
 * The ground lying farther out than `edge`, as one path: whole cells in runs along each row, and
 * each cell the edge crosses cut along it. Filled cell by whole cell, a shore went in stairs.
 */
function beyondEdge(out: readonly number[][], edge: number, from: number, px: number): string {
  let path = '';
  const at = (v: number) => r((from + v) * px);
  for (let row = 0; row + 1 < out.length; row++) {
    const cells = out[row]!.length - 1;
    let start = -1;
    for (let col = 0; col <= cells; col++) {
      // The cell's corners in turn, each with how far past the edge it lies.
      const corners = [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ].map(([u, v]) => [col + u!, row + v!, (out[row + v!]![col + u!] ?? 0) - edge] as const);
      const whole = col < cells && corners.every(([, , d]) => d > 0);
      if (whole && start < 0) start = col;
      if (!whole && start >= 0) {
        path += `M${at(start)} ${at(row)}H${at(col)}V${at(row + 1)}H${at(start)}z`;
        start = -1;
      }
      if (whole || col === cells || corners.every(([, , d]) => d <= 0)) continue;
      const cut: string[] = [];
      corners.forEach(([x, y, d], k) => {
        if (d > 0) cut.push(`${at(x)} ${at(y)}`);
        const [nx, ny, nd] = corners[(k + 1) % 4]!;
        if (d > 0 === nd > 0) return;
        const t = d / (d - nd);
        cut.push(`${at(x + (nx - x) * t)} ${at(y + (ny - y) * t)}`);
      });
      path += `M${cut.join('L')}z`;
    }
  }
  return path;
}

/**
 * The water and its sandy edge, along the coast the world's own water has; empty where the
 * region has no lake.
 */
const coasts = new Map<string, string>();
export function coastLayer(region: string, frame: MapFrame): string {
  if (offshore(region, { x: 0, z: 0 }) === undefined) return '';
  const key = `${region} ${frame.min} ${frame.max} ${frame.scale}`;
  const known = coasts.get(key);
  if (known !== undefined) return known;
  const cell = (frame.max - frame.min) / COAST_CELLS,
    // The cells beyond each side within the radar's reach.
    from = -COAST_CELLS * MAP_REACH,
    across = COAST_CELLS * (1 + 2 * MAP_REACH) + 1;
  const out = Array.from({ length: across }, (_, row) =>
    Array.from({ length: across }, (_, col) =>
      offshore(region, { x: frame.min + (from + col) * cell, z: frame.max - (from + row) * cell })!,
    ),
  );
  const px = cell * frame.scale,
    sand = sandAlong(region);
  // The sand runs on under the water, so no grass shows between them.
  const layer = `<g class="map-coast">${sand ? `<path class="map-sand" d="${beyondEdge(out, -sand, from, px)}" fill="${MAP_SAND}"/>` : ''}<path class="map-water" d="${beyondEdge(out, 0, from, px)}" fill="${MAP_WATER}"/></g>`;
  coasts.set(key, layer);
  return layer;
}

/** The boats' landing stage, about its middle, in metres (`landing_pier.glb`). */
const PIER = { width: 2.1, depth: 2.15 };

/** Landing stages, trees and rocks, in their places and to their sizes. */
export function sceneryLayer(all: readonly Decor[], frame: MapFrame): string {
  const x = (v: number) => r((v - frame.min) * frame.scale),
    y = (v: number) => r((frame.max - v) * frame.scale);
  // Everything the radar can reach from the edge of the walkable ground, as the roads are.
  const beyond = (frame.max - frame.min) * MAP_REACH;
  const near = (v: number) => v >= frame.min - beyond && v <= frame.max + beyond;
  const decor = all.filter((d) => near(d.x) && near(d.z));
  // Planks laid across the stage, as a pier's are on Capernaum's shore.
  const piers = decor
    .filter((d) => d.asset === 'landing_pier')
    .map((d) => {
      const w = PIER.width * frame.scale,
        h = PIER.depth * frame.scale,
        turn = r(((d.rotation ?? 0) * 180) / Math.PI);
      const seams = [1, 2, 3]
        .map((i) => `<path d="M${r(-w / 2)},${r(-h / 2 + (h * i) / 4)}h${r(w)}"/>`)
        .join('');
      return `<g class="map-pier" data-map-scenery="landing_pier" transform="translate(${x(d.x)},${y(d.z)}) rotate(${turn})"><rect x="${r(-w / 2)}" y="${r(-h / 2)}" width="${r(w)}" height="${r(h)}" fill="#8c6c45" stroke="#5a4229" stroke-width="0.8"/><g stroke="#6e5333" stroke-width="0.6">${seams}</g></g>`;
    });
  const rocks = decor
    .filter((d) => d.asset in ROCKS)
    .map((d) => {
      const [hx, hz] = ROCKS[d.asset]!,
        size = d.scale ?? 1;
      // An irregular boulder outline, stretched to the rock's own size and turned with it.
      const outline = [
        [-1, -0.35],
        [-0.65, -0.95],
        [0.1, -1],
        [0.8, -0.7],
        [1, 0.05],
        [0.7, 0.8],
        [-0.1, 1],
        [-0.8, 0.65],
      ]
        .map(([u, v]) => `${r(u! * hx * size * frame.scale)},${r(v! * hz * size * frame.scale)}`)
        .join(' ');
      // A turn about the vertical, as the world's own (see the houses on Capernaum's map).
      const turn = r(((d.rotation ?? 0) * 180) / Math.PI);
      return `<polygon class="map-rock" data-map-scenery="${d.asset}" transform="translate(${x(d.x)},${y(d.z)}) rotate(${turn})" points="${outline}" fill="#86817a" stroke="#58544d" stroke-width="0.8"/>`;
    });
  const trees = decor
    .filter((d) => TREES.has(d.asset))
    .map((d) => treeMark(d.asset, x(d.x), y(d.z), ((d.scale ?? 1) * frame.scale) / 4));
  const houses = decor
    .filter((d) => HOUSES.has(d.asset))
    .map((d) => houseMark(d.asset, x(d.x), y(d.z), d.rotation ?? 0, frame.scale));
  return piers.join('') + rocks.join('') + trees.join('') + houses.join('');
}

/**
 * Blocked ground the map draws as walls and furniture: everything but the footprint of a
 * tree, a rock or a house, which its glyph shows instead. A dry-stone wall is drawn from its
 * own lengths rather than from the ground it closes, which stops short of its corners in places
 * and closes nothing past the walkable ground.
 */
export function builtObstacles(
  obstacles: readonly Obstacle[],
  decor: readonly Decor[],
): Obstacle[] {
  const on = (d: Decor, o: Obstacle) =>
    Math.abs(d.x - o.x) <= o.width / 2 && Math.abs(d.z - o.z) <= o.depth / 2;
  const built = obstacles.filter((o) => {
    const within = decor.filter((d) => on(d, o));
    if (within.some((d) => HOUSES.has(d.asset))) return false;
    if (within.some((d) => d.asset === 'low_wall') && Math.min(o.width, o.depth) < 1) return false;
    return !within.length || !within.every((d) => naturalScenery(d.asset));
  });
  const walls = decor
    .filter((d) => d.asset === 'low_wall')
    .map((d) => {
      const length = WALL.length * (d.scaleX ?? 1);
      const north = Math.abs(Math.sin(d.rotation ?? 0)) > 0.5;
      return {
        x: d.x,
        z: d.z,
        width: north ? WALL.thick : length,
        depth: north ? length : WALL.thick,
      };
    });
  return [...built, ...walls].reduce<Obstacle[]>(joinLengths, []);
}

/** Lengths of wall set end to end are one wall on the map, with no seam where they meet. */
function joinLengths(drawn: Obstacle[], next: Obstacle): Obstacle[] {
  const touch = (a: number, along: number, b: number, other: number) =>
    Math.abs(a - b) <= (along + other) / 2 + 0.1;
  // Sums of halves drift from the figures they were written as, so nothing is compared exactly.
  const same = (...of: number[]) => of.every((v) => Math.abs(v - of[0]!) < 0.001);
  const at = drawn.findIndex(
    (o) =>
      (same(WALL.thick, o.depth, next.depth) &&
        same(o.z, next.z) &&
        touch(o.x, o.width, next.x, next.width)) ||
      (same(WALL.thick, o.width, next.width) &&
        same(o.x, next.x) &&
        touch(o.z, o.depth, next.z, next.depth)),
  );
  if (at < 0) return [...drawn, next];
  const o = drawn[at]!;
  const west = Math.min(o.x - o.width / 2, next.x - next.width / 2),
    east = Math.max(o.x + o.width / 2, next.x + next.width / 2),
    south = Math.min(o.z - o.depth / 2, next.z - next.depth / 2),
    north = Math.max(o.z + o.depth / 2, next.z + next.depth / 2);
  const joined = {
    x: (west + east) / 2,
    z: (south + north) / 2,
    width: east - west,
    depth: north - south,
  };
  // The longer wall may now reach one drawn before it.
  return joinLengths(
    drawn.filter((_, i) => i !== at),
    joined,
  );
}

/**
 * The built blocks, each outlined, and then each filled, so that walls which meet at a corner
 * share one outline instead of each drawing its own across the other.
 */
export function builtLayer(blocks: readonly Obstacle[], frame: MapFrame): string {
  const rect = (o: Obstacle) =>
    `x="${r((o.x - o.width / 2 - frame.min) * frame.scale)}" y="${r((frame.max - o.z - o.depth / 2) * frame.scale)}" width="${r(o.width * frame.scale)}" height="${r(o.depth * frame.scale)}"`;
  return `<g class="map-built-edge" stroke="#f5f2ea" stroke-width="1.6">${blocks.map((o) => `<rect ${rect(o)}/>`).join('')}</g><g class="map-built" fill="#5e5244">${blocks.map((o) => `<rect ${rect(o)}/>`).join('')}</g>`;
}

const r = (v: number) => Math.round(v * 100) / 100;
