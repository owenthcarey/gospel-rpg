import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TRAIL_EVIDENCE } from '../../src/game/road/types';
import { markerStudy } from '../../src/ui/views/road';

const folder = new URL('../../public/assets/studies/', import.meta.url);

/** Each marker's close inspection was a flat drawing of another shape than the stone outside. */
describe('road marker studies', () => {
  it('show a picture of each marker, and ship no other', () => {
    const shown = TRAIL_EVIDENCE.map(
      (id) => markerStudy(id).match(/<img src="[^"]*assets\/studies\/([a-z-]+\.webp)"/)?.[1],
    );
    expect([...shown].sort()).toEqual(readdirSync(folder).sort());
  });

  it('are lossless, transparent and drawn at the size they are shown', () => {
    for (const id of TRAIL_EVIDENCE) {
      const bytes = readFileSync(new URL(`${id}-marker.webp`, folder));
      expect(bytes.toString('ascii', 8, 16), id).toBe('WEBPVP8L');
      const header = bytes.readUInt32LE(21);
      const width = (header & 0x3fff) + 1,
        height = ((header >>> 14) & 0x3fff) + 1;
      expect((header >>> 28) & 1, id).toBe(1);
      expect(markerStudy(id)).toContain(`width="${width}" height="${height}"`);
      expect(bytes.length, id).toBeLessThan(24 * 1024);
    }
  });
});
