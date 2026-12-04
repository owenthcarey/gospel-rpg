import type { Obstacle } from '../game/pathfinding';
import type { Point } from '../game/types';
import type { Field } from './campaign/layouts';

/** How one crop is set out in its field. Lengths are meters; the kit's piece is 1 tall. */
export interface Sowing {
  /** From one row to the next, with bare earth or grass showing between them. */
  gap: number;
  /** What each piece takes along its row. */
  step: number;
  /** How tall the standing crop is, for the box a right-click finds. */
  height: number;
  /** The least and most a standing piece is stretched upward. */
  stand: readonly [number, number];
  /** How far along its first step a row may begin, so rows do not start on one ruled line. */
  stagger: number;
  /** How far a piece may be set off its place, and turned off its row, either way. */
  stray: number;
  turn: number;
  /** Whether a piece may be set either way round along its row. */
  flips: boolean;
  /** Meters of ground each row closes. People wade through a crop that has none. */
  blocks?: number;
  /** Meters of turned earth under each row; one band under the whole field without it. */
  bed?: number;
}
/** Meters of bare earth left round the crop at the edge of its field. */
export const HEADLAND = 0.35;
export const SOWING: Record<Field['crop'], Sowing> = {
  // The kit's piece is 0.9 m of row, so lengths overlap a little and the row is unbroken.
  wheat: { gap: 0.5, step: 0.8, height: 0.95, stand: [0.9, 1.14], stagger: 0.5, stray: 0.04, turn: 0.09, flips: false }, // prettier-ignore
  // One vine to a step, its arms meeting its neighbours'. Rows stand two strides apart, so
  // each closes one line of ground and leaves an alley to walk between.
  vine: { gap: 2, step: 1.2, height: 1.05, stand: [0.94, 1.1], stagger: 0.3, stray: 0.03, turn: 0.05, flips: true, blocks: 0.1, bed: 1.1 }, // prettier-ignore
};

export interface Stand extends Point {
  /** Which row it stands in, counted from the south. */
  row: number;
  /** Radians each piece is turned off its row, so the row is not ruled. */
  turn: number;
  /** How thick and how tall it stands beside the kit's piece, which is 1. */
  girth: number;
  height: number;
  /** Cut already: only the stubs are left. */
  stubble: boolean;
}

function hash(x: number, z: number, seed: number): number {
  const n = Math.sin(x * 127.1 + z * 311.7 + seed * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

/** Whether `p` is on the field's earth, or within `margin` meters of it. */
export function inField(field: Field, p: Point, margin = 0): boolean {
  return (
    Math.abs(p.x - field.x) <= field.width / 2 + margin &&
    Math.abs(p.z - field.z) <= field.depth / 2 + margin
  );
}

/** Where the reaping has got to: west of this line the field is stubble. */
export const reapedTo = (field: Field): number =>
  field.x - field.width / 2 + Math.min(field.width, field.reaped ?? 0);

/** Where each row of a field runs, south to north: rows lie west to east across it. */
export function rowLines(field: Field): number[] {
  const { gap } = SOWING[field.crop];
  const rows = Math.max(1, Math.floor((field.depth - 2 * HEADLAND) / gap) + 1);
  const first = field.z - ((rows - 1) * gap) / 2;
  return Array.from({ length: rows }, (_, row) => first + row * gap);
}

/**
 * Every piece of crop in a field, west to east along rows that run across it. Each row
 * starts a little further along than the last, so the pieces never line up from row to
 * row, and a reaper has left gaps in the stubble. Pure and seeded by the field's own
 * place, so the field stands the same on every visit.
 */
export function fieldStands(field: Field): Stand[] {
  const out: Stand[] = [];
  const sow = SOWING[field.crop];
  const seed = field.x * 3.1 + field.z * 1.7;
  const west = field.x - field.width / 2 + HEADLAND;
  const east = field.x + field.width / 2 - HEADLAND;
  const cut = reapedTo(field);
  rowLines(field).forEach((z, row) => {
    const start = west + sow.step / 2 + hash(row, 0.5, seed) * sow.step * sow.stagger;
    for (let x = start; x <= east - sow.step / 2 + 0.001; x += sow.step) {
      // A piece stands only if all of it is on the uncut side.
      const stubble = x - sow.step / 2 < cut;
      if (stubble && hash(x, z, seed + 5) < 0.22) continue;
      const tall = sow.stand[0] + hash(x, z + 1, seed) * (sow.stand[1] - sow.stand[0]);
      out.push({
        row,
        x: x + (hash(x, z, seed + 1) - 0.5) * 2 * sow.stray,
        z: z + (hash(z, x, seed + 2) - 0.5) * 2 * sow.stray,
        turn:
          (hash(x, z, seed + 3) - 0.5) * 2 * sow.turn +
          (sow.flips && hash(z, x, seed + 4) < 0.5 ? Math.PI : 0),
        girth: 0.94 + hash(x + 1, z, seed) * 0.16,
        height: stubble ? 0.22 + hash(x, z + 1, seed) * 0.08 : tall,
        stubble,
      });
    }
  });
  return out;
}

/** Each row of a field from the west end of its first piece to the east end of its last. */
export function fieldRows(field: Field): { z: number; from: number; to: number }[] {
  const { step } = SOWING[field.crop];
  const lines = rowLines(field);
  const stands = fieldStands(field);
  return lines.flatMap((z, row) => {
    const xs = stands.filter((stand) => stand.row === row).map((stand) => stand.x);
    return xs.length
      ? [{ z, from: Math.min(...xs) - step / 2, to: Math.max(...xs) + step / 2 }]
      : [];
  });
}

/**
 * The ground a region's fields close: one thin line under each row of a crop that cannot
 * be waded through. Read by the running game's grid only, never by the layouts that judge
 * a save, so a journey saved where a row now stands still loads. A row may be drawn
 * anywhere, but the grid is whole meters and a thin wall midway between two lines of cells
 * would reach neither, so each wall is laid on the line of cells nearest its row.
 */
export function fieldFootprints(fields: readonly Field[] = []): Obstacle[] {
  return fields.flatMap((field) => {
    const depth = SOWING[field.crop].blocks;
    return depth === undefined
      ? []
      : fieldRows(field).map((row) => ({
          x: (row.from + row.to) / 2,
          // Adding nothing turns a rounded -0 into 0.
          z: Math.round(row.z) + 0,
          width: row.to - row.from,
          depth,
        }));
  });
}
/** A box in the world: its middle, and how far it reaches each way. */
export interface Box {
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  depth: number;
}
/**
 * The box a right-click finds over a field's standing crop, or nothing when it is all
 * reaped. It reaches from the lowest ground under the crop to the top of the tallest piece
 * on the highest, so a field on a slope is found at both ends.
 */
export function fieldTarget(field: Field, height: (p: Point) => number): Box | undefined {
  const sow = SOWING[field.crop];
  const west = reapedTo(field);
  const east = field.x + field.width / 2 - HEADLAND;
  if (east - west <= sow.step) return undefined;
  const depth = field.depth - 2 * HEADLAND + 0.3;
  let low = Infinity;
  let high = -Infinity;
  const across = Math.max(1, Math.ceil((east - west) / 0.5));
  const deep = Math.max(1, Math.ceil(depth / 0.5));
  for (let i = 0; i <= across; i++)
    for (let j = 0; j <= deep; j++) {
      const ground = height({
        x: west + ((east - west) * i) / across,
        z: field.z - depth / 2 + (depth * j) / deep,
      });
      low = Math.min(low, ground);
      high = Math.max(high, ground);
    }
  const top = high + sow.height * sow.stand[1];
  return {
    x: (west + east) / 2,
    y: (low + top) / 2,
    z: field.z,
    width: east - west,
    height: top - low,
    depth,
  };
}
