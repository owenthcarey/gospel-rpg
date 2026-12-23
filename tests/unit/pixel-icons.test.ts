import { describe, expect, it } from 'vitest';
import { pixelGlyphRows, pixelIcon, pixelIconNames, pixelPalette } from '../../src/ui/pixel-icons';

describe('pixel tab icons', () => {
  it('draws every glyph on a 16-cell grid from the shared palette', () => {
    for (const name of pixelIconNames) {
      const rows = pixelGlyphRows(name);
      expect(rows, name).toHaveLength(16);
      for (const row of rows) {
        expect(row, name).toHaveLength(16);
        for (const cell of row)
          expect(cell === '.' || cell in pixelPalette, name + cell).toBe(true);
      }
    }
  });

  // The nod's two arrows stood one row apart, which their outlines filled: they read as a ring.
  it('keeps the nod’s arrows apart, one above the other, and the shake’s either side', () => {
    const marked = (lines: string[]) =>
      lines.flatMap((line, index) => (line.includes('y') ? [index] : []));
    const columns = (rows: readonly string[]) =>
      Array.from({ length: 16 }, (_, x) => rows.map((row) => row[x]).join(''));
    for (const lines of [[...pixelGlyphRows('yes')], columns(pixelGlyphRows('no'))]) {
      const at = marked(lines);
      const gaps = at.slice(1).map((line, index) => line - at[index]! - 1);
      expect(gaps.filter((gap) => gap > 0)).toHaveLength(1);
      expect(Math.max(...gaps)).toBeGreaterThanOrEqual(2);
    }
  });

  it('renders crisp decorative SVG with an outline', () => {
    const svg = pixelIcon('satchel');
    expect(svg).toContain('shape-rendering="crispEdges"');
    expect(svg).toContain('aria-hidden="true"');
    expect(svg).toContain('fill="#000"');
    expect(pixelIcon('satchel')).toBe(svg);
  });
});
