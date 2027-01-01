import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { ICONS, STONE, crestGrid, iconColours, png as writePng } from '../../tools/site/icons';

const svg = readFileSync(new URL('../../public/favicon.svg', import.meta.url), 'utf8');

describe('the tab icon', () => {
  it('is drawn in whole pixels on a 16-pixel grid, so a tab shows it crisp', () => {
    expect(svg).toContain('viewBox="0 0 16 16"');
    expect(svg).toContain('shape-rendering="crispEdges"');
    const rects = [...svg.matchAll(/<rect ([^>]*)\/>/g)].map((m) => m[1]!);
    expect(rects.length).toBeGreaterThan(10);
    // Nothing but whole-pixel rectangles: a curve or a fraction would blur at 16 pixels.
    expect(svg.replace(/<rect [^>]*\/>/g, '')).toMatch(/^<svg [^>]*><\/svg>$/);
    for (const rect of rects)
      for (const name of ['x', 'y', 'width', 'height'])
        expect(rect).toMatch(new RegExp(`\\b${name}="\\d+"`));
  });

  it('sits on the dark stone of the game frame, with the dawn in its gold', () => {
    expect(svg).toContain('#2b2318');
    expect(svg).toContain('#ffd45c');
  });
});

/** An 8-bit truecolour PNG's pixels, as '#rrggbb' rows. */
function pixels(png: Buffer): {
  width: number;
  height: number;
  at: (x: number, y: number) => string;
} {
  const width = png.readUInt32BE(16),
    height = png.readUInt32BE(20);
  expect([png[24], png[25], png[28]]).toEqual([8, 2, 0]);
  const chunks: Buffer[] = [];
  for (let at = 8; at < png.length;) {
    const length = png.readUInt32BE(at);
    if (png.toString('latin1', at + 4, at + 8) === 'IDAT')
      chunks.push(png.subarray(at + 8, at + 8 + length));
    at += length + 12;
  }
  const raw = inflateSync(Buffer.concat(chunks)),
    stride = width * 3,
    rows: Buffer[] = [];
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]!,
      row = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1))),
      above = rows[y - 1] ?? Buffer.alloc(stride);
    for (let i = 0; i < stride; i++) {
      const left = i >= 3 ? row[i - 3]! : 0,
        up = above[i]!,
        corner = i >= 3 ? above[i - 3]! : 0;
      const p = left + up - corner,
        paeth =
          Math.abs(p - left) <= Math.abs(p - up) && Math.abs(p - left) <= Math.abs(p - corner)
            ? left
            : Math.abs(p - up) <= Math.abs(p - corner)
              ? up
              : corner;
      const add = [0, left, up, (left + up) >> 1, paeth][filter]!;
      row[i] = (row[i]! + add) & 255;
    }
    rows.push(row);
  }
  const hex = (n: number) => n.toString(16).padStart(2, '0');
  return {
    width,
    height,
    at: (x, y) => '#' + [0, 1, 2].map((c) => hex(rows[y]![x * 3 + c]!)).join(''),
  };
}

describe('the home-screen icon', () => {
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  const png = readFileSync(new URL('../../public/apple-touch-icon.png', import.meta.url));
  it('is offered to phones, which take no drawing for a home-screen icon', () => {
    expect(html).toContain('<link rel="apple-touch-icon" href="/apple-touch-icon.png" />');
  });
  it('is the tab icon, each of its pixels an even 11-pixel square, on its own dark frame', () => {
    const image = pixels(png);
    expect([image.width, image.height]).toEqual([180, 180]);
    // The tab icon's corners are clear; a home-screen icon is opaque, so they take the frame.
    const grid = Array.from({ length: 16 }, () => Array<string>(16).fill('#120e09'));
    for (const m of svg.matchAll(
      /<rect x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)" fill="(#[0-9a-f]+)"\/>/g,
    ))
      for (let y = +m[2]!; y < +m[2]! + +m[4]!; y++)
        for (let x = +m[1]!; x < +m[1]! + +m[3]!; x++) grid[y]![x] = m[5]!;
    const cell = (n: number) => Math.floor((n - 2) / 11);
    const wrong: string[] = [];
    for (let y = 0; y < 180; y++)
      for (let x = 0; x < 180; x++) {
        const inside = x >= 2 && x < 178 && y >= 2 && y < 178;
        const want = inside ? grid[cell(y)]![cell(x)] : '#120e09';
        if (image.at(x, y) !== want) wrong.push(`${x},${y} ${image.at(x, y)} for ${want}`);
      }
    expect(wrong.slice(0, 5)).toEqual([]);
  });
});

describe('the launcher icons', () => {
  const grid = crestGrid(svg);
  const manifest = JSON.parse(
    readFileSync(new URL('../../public/manifest.webmanifest', import.meta.url), 'utf8'),
  ) as { icons: { src: string; type: string; sizes: string; purpose: string }[] };

  it('reads the tab icon whole: sixteen rows of sixteen, clear only at the corners', () => {
    expect(grid).toHaveLength(16);
    const clear = grid.flatMap((row, y) => row.flatMap((c, x) => (c ? [] : [`${x},${y}`])));
    expect(clear).toEqual(['0,0', '15,0', '0,15', '15,15']);
  });
  it.each(ICONS)('$file is the tab icon in whole squares, as the manifest says', (spec) => {
    const image = pixels(readFileSync(new URL('../../public/' + spec.file, import.meta.url)));
    expect([image.width, image.height]).toEqual([spec.size, spec.size]);
    const want = iconColours(grid, spec);
    const wrong: string[] = [];
    for (let y = 0; y < spec.size; y++)
      for (let x = 0; x < spec.size; x++)
        if (image.at(x, y) !== want[y]![x]) wrong.push(`${x},${y} ${image.at(x, y)}`);
    expect(wrong.slice(0, 5)).toEqual([]);
    expect(manifest.icons).toContainEqual({
      src: spec.file,
      type: 'image/png',
      sizes: `${spec.size}x${spec.size}`,
      purpose: spec.purpose,
    });
  });
  it('offers a launcher both sizes it asks for, and one it may cut to its own shape', () => {
    const sizes = (purpose: string) =>
      manifest.icons.filter((icon) => icon.purpose === purpose).map((icon) => icon.sizes);
    expect(sizes('any')).toEqual(expect.arrayContaining(['192x192', '512x512']));
    expect(sizes('maskable')).toEqual(['512x512']);
  });
  it('loses nothing of the dawn when a launcher cuts the maskable icon to a circle', () => {
    const spec = ICONS.find((icon) => icon.purpose === 'maskable')!;
    const rows = iconColours(grid, spec);
    // Whatever shape is cut, the circle four-fifths of the icon across is kept.
    const centre = spec.size / 2;
    const kept = spec.size * 0.4;
    const lost: string[] = [];
    rows.forEach((row, y) =>
      row.forEach((colour, x) => {
        const far = Math.max(
          ...[x, x + 1].flatMap((px) =>
            [y, y + 1].map((py) => Math.hypot(px - centre, py - centre)),
          ),
        );
        if (far > kept && colour !== STONE) lost.push(`${x},${y} ${colour}`);
      }),
    );
    expect(lost.slice(0, 5)).toEqual([]);
    // The stone runs to every edge, with no frame for the cut to slice through.
    expect(new Set([rows[0]![0], rows[0]![spec.size - 1], rows[spec.size - 1]![0]])).toEqual(
      new Set([STONE]),
    );
  });
  it('writes a picture that reads back as it was drawn', () => {
    const rows = [
      ['#000000', '#ffffff', '#ffd45c'],
      ['#2b2318', '#120e09', '#f0a830'],
    ];
    const image = pixels(writePng(rows));
    expect([image.width, image.height]).toEqual([3, 2]);
    expect(rows.map((row, y) => row.map((_, x) => image.at(x, y)))).toEqual(rows);
  });
});
