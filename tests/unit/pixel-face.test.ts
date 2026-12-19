import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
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
