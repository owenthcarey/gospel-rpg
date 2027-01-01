import { crc32, deflateSync } from 'node:zlib';

/**
 * The icons a phone's launcher draws for the game once it is on a home screen. The manifest
 * offered Android only the 16-pixel drawing and Apple's 180-pixel square, so a launcher set
 * the crest small inside a white disc and a splash screen had nothing large to show.
 *
 * Each is the tab icon (`public/favicon.svg`, a 16-pixel grid) with every pixel a whole square,
 * written by `make-icons.ts`. The maskable one is for launchers that cut icons to their own
 * shape: the stone runs to every edge and the dawn sits inside the circle that is always kept.
 */
export const FRAME = '#120e09';
export const STONE = '#2b2318';

export interface IconSpec {
  file: string;
  size: number;
  /** The side of one of the crest's pixels. */
  cell: number;
  purpose: 'any' | 'maskable';
}

export const ICONS: readonly IconSpec[] = [
  { file: 'icon-192.png', size: 192, cell: 12, purpose: 'any' },
  { file: 'icon-512.png', size: 512, cell: 32, purpose: 'any' },
  // The 14 pixels inside the frame, 20 to a side: 280 across, within the kept circle's 290.
  { file: 'icon-maskable-512.png', size: 512, cell: 20, purpose: 'maskable' },
];

/** The crest as sixteen rows of sixteen colours; a clear corner is null. */
export function crestGrid(svg: string): (string | null)[][] {
  const grid = Array.from({ length: 16 }, () => Array<string | null>(16).fill(null));
  for (const rect of svg.matchAll(
    /<rect x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)" fill="(#[0-9a-f]{6})"\/>/g,
  ))
    for (let y = +rect[2]!; y < +rect[2]! + +rect[4]!; y++)
      for (let x = +rect[1]!; x < +rect[1]! + +rect[3]!; x++) grid[y]![x] = rect[5]!;
  return grid;
}

/** The colour of each pixel of an icon, row by row. */
export function iconColours(grid: (string | null)[][], spec: IconSpec): string[][] {
  const { size, cell, purpose } = spec;
  const offset = (size - 16 * cell) / 2;
  // A launcher's own shape replaces the frame, so the stone takes its place and the margin.
  const outside = purpose === 'maskable' ? STONE : FRAME;
  return Array.from({ length: size }, (_, y) =>
    Array.from({ length: size }, (_, x) => {
      const column = Math.floor((x - offset) / cell);
      const row = Math.floor((y - offset) / cell);
      const colour = grid[row]?.[column] ?? outside;
      return purpose === 'maskable' && colour === FRAME ? STONE : colour;
    }),
  );
}

const chunk = (type: string, data: Uint8Array): Buffer => {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
};

/** An opaque 8-bit truecolour PNG of the given rows of '#rrggbb'. */
export function png(rows: string[][]): Buffer {
  const height = rows.length;
  const width = rows[0]!.length;
  const raw = Buffer.alloc(height * (1 + width * 3));
  rows.forEach((row, y) => {
    const start = y * (1 + width * 3);
    row.forEach((colour, x) =>
      raw.writeUIntBE(parseInt(colour.slice(1), 16), start + 1 + x * 3, 3),
    );
  });
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', new Uint8Array()),
  ]);
}
