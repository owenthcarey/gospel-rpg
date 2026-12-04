/**
 * The local maps of the regions laid out from a campaign layout: the lake's water and its
 * sandy edge where a region has them, and trees and rocks drawn as themselves rather than
 * as the dark walled blocks that mark buildings and furniture.
 */
import type { Decor } from '../content/campaign/layouts';
import { coastDistance } from '../content/lake/coast';
import type { Obstacle } from '../game/pathfinding';
import type { Point } from '../game/types';
import { treeMark } from './map-scenery';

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

const TREES = new Set(['olive', 'split_olive', 'fig_tree', 'cypress', 'palm']);
/** Each rock's half size along x and z at scale 1, in metres. */
const ROCKS: Record<string, readonly [number, number]> = {
  rock: [0.8, 0.7],
  split_rock: [1.3, 1.1],
  cove_headland: [1.8, 3.4],
};
/** Natural scenery the map draws as itself. */
export function naturalScenery(asset: string): boolean {
  return TREES.has(asset) || asset in ROCKS;
}

/** What the map shows at a point of a lake region: water, its sandy edge, or neither. */
export function coastCell(region: string, p: Point): 'water' | 'sand' | undefined {
  const d = coastDistance(region, p);
  if (d === undefined) return undefined;
  return d > 0 ? 'water' : d > -SAND_WIDTH ? 'sand' : undefined;
}

/**
 * The water and its sandy edge, from the coast the water shader draws; empty where the
 * region has no lake. Each row of cells is drawn as runs, one path for each.
 */
export function coastLayer(region: string, frame: MapFrame): string {
  if (coastDistance(region, { x: 0, z: 0 }) === undefined) return '';
  const cell = (frame.max - frame.min) / COAST_CELLS,
    px = cell * frame.scale;
  const runs = { water: '', sand: '' };
  for (let row = 0; row < COAST_CELLS; row++) {
    const z = frame.max - (row + 0.5) * cell;
    let kind: keyof typeof runs | undefined,
      start = 0;
    for (let col = 0; col <= COAST_CELLS; col++) {
      let next: keyof typeof runs | undefined;
      if (col < COAST_CELLS) {
        next = coastCell(region, { x: frame.min + (col + 0.5) * cell, z });
      }
      if (next === kind) continue;
      // Each run reaches a hair past its end, so neighbouring runs leave no seam.
      if (kind)
        runs[kind] +=
          `M${r(start * px)} ${r(row * px)}h${r((col - start) * px + 0.2)}v${r(px + 0.2)}h${r(-((col - start) * px + 0.2))}z`;
      kind = next;
      start = col;
    }
  }
  return `<g class="map-coast"><path class="map-water" d="${runs.water}" fill="${MAP_WATER}"/><path class="map-sand" d="${runs.sand}" fill="${MAP_SAND}"/></g>`;
}

/** The boats' landing stage, about its middle, in metres (`landing_pier.glb`). */
const PIER = { width: 2.1, depth: 2.15 };

/** Landing stages, trees and rocks, in their places and to their sizes. */
export function sceneryLayer(decor: readonly Decor[], frame: MapFrame): string {
  const x = (v: number) => r((v - frame.min) * frame.scale),
    y = (v: number) => r((frame.max - v) * frame.scale);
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
  return piers.join('') + rocks.join('') + trees.join('');
}

/**
 * Blocked ground the map draws as walls and furniture: everything but a tree's or a rock's
 * own footprint, which its glyph shows instead.
 */
export function builtObstacles(
  obstacles: readonly Obstacle[],
  decor: readonly Decor[],
): Obstacle[] {
  return obstacles.filter((o) => {
    const within = decor.filter(
      (d) => Math.abs(d.x - o.x) <= o.width / 2 && Math.abs(d.z - o.z) <= o.depth / 2,
    );
    return !within.length || !within.every((d) => naturalScenery(d.asset));
  });
}

const r = (v: number) => Math.round(v * 100) / 100;
