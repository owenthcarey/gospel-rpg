import type { Point } from '../game/types';
import type { Floor } from './campaign/layouts';

/** Meters from one kerb stone to the next round the rim, and the gap left to walk in by. */
export const KERB_STEP = 0.52;
export const KERB_GAP = 1.7;
/**
 * The floor in rings, as fractions of its radius from the middle out: bare beaten earth
 * where the heap is forked aside, the crop spread to be trodden, and the swept edge.
 */
export const FLOOR_RINGS = [
  { to: 0.26, colors: ['#c4ab7c', '#bfa675'] },
  { to: 0.44, colors: ['#d6bd72', '#d1b769', '#c9b077'] },
  { to: 0.62, colors: ['#d9c074', '#d3b96a', '#dcc57c'] },
  { to: 0.8, colors: ['#d6bd72', '#d1b769', '#dbc47a', '#c6ae78'] },
  { to: 1, colors: ['#b59d70', '#ae9568'] },
] as const;

export interface KerbStone extends Point {
  /** Radians it is turned, and how big it is beside the kit's rock, which is 1. */
  turn: number;
  size: number;
}

function hash(x: number, z: number, seed: number): number {
  const n = Math.sin(x * 127.1 + z * 311.7 + seed * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

/** Whether `p` is on the floor, or within `margin` meters of its kerb. */
export const onFloor = (floor: Floor, p: Point, margin = 0): boolean =>
  Math.hypot(p.x - floor.x, p.z - floor.z) <= floor.radius + margin;

/**
 * The stones set round a floor's rim, none of them in the gap it is entered by. Pure and
 * seeded by the floor's own place, so the kerb is the same on every visit.
 */
export function kerbStones(floor: Floor): KerbStone[] {
  const seed = floor.x * 2.3 + floor.z * 1.1;
  const count = Math.max(6, Math.round((Math.PI * 2 * floor.radius) / KERB_STEP));
  const gap = KERB_GAP / 2 / floor.radius;
  const out: KerbStone[] = [];
  for (let i = 0; i < count; i++) {
    const angle = floor.open + Math.PI + ((i + 0.5) / count - 0.5) * Math.PI * 2;
    // How far round from the middle of the gap this stone would sit.
    const round = Math.abs(((i + 0.5) / count - 0.5) * Math.PI * 2);
    if (Math.PI - round < gap) continue;
    const reach = floor.radius + (hash(i, 1, seed) - 0.5) * 0.14;
    out.push({
      x: floor.x + Math.cos(angle) * reach,
      z: floor.z + Math.sin(angle) * reach,
      turn: hash(i, 2, seed) * Math.PI * 2,
      size: 0.24 + hash(i, 3, seed) * 0.12,
    });
  }
  return out;
}

/**
 * A spot on the spread crop a third of the way round from the gap, which a region's layout
 * keeps clear of furniture: where a browser check clicks to find the floor itself.
 */
export function floorMark(floor: Floor): Point {
  const angle = floor.open + (Math.PI * 2) / 3;
  return {
    x: floor.x + Math.cos(angle) * floor.radius * 0.62,
    z: floor.z + Math.sin(angle) * floor.radius * 0.62,
  };
}
