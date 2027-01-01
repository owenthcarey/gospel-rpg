import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { brotliDecompressSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';

/**
 * The frame is set in Way Pixel, drawn glyph by glyph in tools/fonts/build_pixel_font.py. A
 * character it has no drawing for is not an error anywhere: the browser quietly sets that one
 * character in another face, and the line looks wrong only to whoever reads it.
 */
const script = readFileSync('tools/fonts/build_pixel_font.py', 'utf8');
const drawn = new Set(
  [...script.matchAll(/^glyph\((['"])((?:\\.|(?!\1).)+)\1,/gmu)].map((declared) =>
    declared[2]!
      .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))
      .replace(/\\(.)/g, '$1'),
  ),
);

function filesUnder(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? filesUnder(join(folder, entry.name))
      : /\.(?:ts|html)$/.test(entry.name)
        ? [join(folder, entry.name)]
        : [],
  );
}

describe('the pixel face', () => {
  it('declares one character to a drawing', () => {
    expect(drawn.size).toBeGreaterThan(100);
    for (const character of drawn) expect([...character], character).toHaveLength(1);
  });
  it('draws every printing character of plain English', () => {
    const missing: string[] = [];
    for (let code = 0x21; code <= 0x7e; code++)
      if (!drawn.has(String.fromCharCode(code))) missing.push(String.fromCharCode(code));
    expect(missing).toEqual([]);
  });
  it('draws every other character the game writes', () => {
    const missing = new Map<string, string>();
    for (const file of [...filesUnder('src'), 'index.html', 'tools/site/lost-page.ts'])
      readFileSync(file, 'utf8')
        .split('\n')
        .forEach((line, index) => {
          for (const character of line)
            if (
              character.codePointAt(0)! > 0x7e &&
              !drawn.has(character) &&
              !missing.has(character)
            )
              missing.set(character, `${file}:${index + 1}`);
        });
    // Draw it in build_pixel_font.py and rebuild the face, or write the line without it.
    expect([...missing].map(([character, where]) => `${character} at ${where}`)).toEqual([]);
  });
});

/** The tables of a WOFF2 file as tools/fonts/woff2.mjs writes it: packed whole, in order. */
function tables(path: string): Map<string, Buffer> {
  const file = readFileSync(path);
  const known = new Map([
    [1, 'head'],
    [3, 'hmtx'],
    [10, 'glyf'],
    [11, 'loca'],
    [28, 'GSUB'],
    [47, 'fvar'],
  ]);
  let at = 48;
  const listed = Array.from({ length: file.readUInt16BE(12) }, () => {
    const flags = file[at++]! & 63;
    const tag =
      flags === 63 ? file.toString('latin1', at, (at += 4)) : (known.get(flags) ?? `${flags}`);
    let length = 0;
    let byte: number;
    do {
      byte = file[at++]!;
      length = length * 128 + (byte & 127);
    } while (byte & 128);
    return [tag, length] as const;
  });
  const plain = brotliDecompressSync(file.subarray(at, at + file.readUInt32BE(20)));
  let from = 0;
  return new Map(listed.map(([tag, length]) => [tag, plain.subarray(from, (from += length))]));
}

/**
 * At 18px, the size of every talk on a desktop, the twelve-pixel drawing is one and a half screen
 * pixels to its own: strokes came out blocky, and gaps of one pixel stood beside gaps of two.
 */
describe.each(['regular', 'bold'])('the %s face for a desktop', (weight) => {
  const face = tables(`src/ui/fonts/way-pixel-desktop-${weight}.woff2`);
  const em = face.get('head')!.readUInt16BE(18);
  const pixel = em / 18;
  // One substitution, from each letter to its larger drawing, follows the lookup's own header.
  const swaps = (() => {
    const gsub = face.get('GSUB')!;
    const lookup = gsub.readUInt16BE(8) + 4;
    const single = lookup + gsub.readUInt16BE(lookup + 6);
    return Array.from({ length: gsub.readUInt16BE(single + 4) }, (_, i) =>
      gsub.readUInt16BE(single + 6 + 2 * i),
    );
  })();

  it('has a second drawing of every character, and changes to it by its size', () => {
    expect(face.get('fvar')!.toString('latin1', 16, 20)).toBe('opsz');
    // The spaces, which have no drawing, change width with the rest.
    expect(new Set(swaps).size).toBe(drawn.size + 3);
  });
  it('draws and spaces each on whole pixels at 18px', () => {
    const [glyf, loca, hmtx] = ['glyf', 'loca', 'hmtx'].map((tag) => face.get(tag)!);
    const uneven = swaps.filter((glyph) => {
      const start = loca!.readUInt32BE(4 * glyph);
      const inked = loca!.readUInt32BE(4 * glyph + 4) > start;
      // Its four bounds; the outline between them is of rectangles on the same grid.
      const edges = inked ? [2, 4, 6, 8].map((side) => glyf!.readInt16BE(start + side)) : [];
      return [hmtx!.readUInt16BE(4 * glyph), ...edges].some((value) => value % pixel !== 0);
    });
    expect(uneven).toEqual([]);
  });
});

it('Firefox is asked in its own words to leave the pixel face unsmoothed', () => {
  for (const file of ['src/ui/styles.css', 'tools/site/lost-page.ts'])
    expect(readFileSync(file, 'utf8'), file).toMatch(
      /-webkit-font-smoothing: none;\s*-moz-osx-font-smoothing: grayscale;/,
    );
});
