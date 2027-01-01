import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SHARE_CARD, shareTags, sharePlugin, siteAddress } from '../../tools/site/share';
import { offlineParts } from '../../tools/site/offline';

/** The width and height a JPEG states for itself, from its frame header. */
function jpegSize(bytes: Uint8Array): { width: number; height: number } | undefined {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return undefined;
  for (let at = 2; at + 9 < bytes.length;) {
    if (bytes[at] !== 0xff) return undefined;
    const marker = bytes[at + 1]!;
    const length = (bytes[at + 2]! << 8) | bytes[at + 3]!;
    // A start-of-frame segment: baseline, extended or progressive.
    if (marker >= 0xc0 && marker <= 0xc2)
      return {
        height: (bytes[at + 5]! << 8) | bytes[at + 6]!,
        width: (bytes[at + 7]! << 8) | bytes[at + 8]!,
      };
    at += 2 + length;
  }
  return undefined;
}

const attrs = (tags: ReturnType<typeof shareTags>): Record<string, string>[] =>
  tags.map((tag) => ({ tag: tag.tag, ...(tag.attrs as Record<string, string>) }));

describe('the picture a shared link shows', () => {
  it('is the size its tags say, and light enough to fetch for a preview', () => {
    const bytes = readFileSync(new URL('../../public/' + SHARE_CARD.file, import.meta.url));
    expect(jpegSize(bytes)).toEqual({ width: SHARE_CARD.width, height: SHARE_CARD.height });
    expect(bytes.length).toBeLessThan(300 * 1024);
  });
  it('is named by a whole address, with what a preview needs to draw it', () => {
    const tags = attrs(shareTags('https://example.test/the-way/'));
    expect(tags).toContainEqual({
      tag: 'meta',
      property: 'og:image',
      content: 'https://example.test/the-way/share-card.jpg',
    });
    expect(tags).toContainEqual({ tag: 'meta', property: 'og:image:width', content: '1200' });
    expect(tags).toContainEqual({ tag: 'meta', property: 'og:image:height', content: '630' });
    expect(tags).toContainEqual({
      tag: 'meta',
      property: 'og:url',
      content: 'https://example.test/the-way/',
    });
    expect(tags).toContainEqual({
      tag: 'link',
      rel: 'canonical',
      href: 'https://example.test/the-way/',
    });
    expect(tags).toContainEqual({
      tag: 'meta',
      name: 'twitter:card',
      content: 'summary_large_image',
    });
    expect(tags.find((tag) => tag.property === 'og:image:alt')?.content).toMatch(/Capernaum/);
  });
  it('reads where the game is published as a folder’s address', () => {
    expect(siteAddress('https://example.test/the-way')).toBe('https://example.test/the-way/');
    expect(siteAddress(' https://example.test/the-way/ ')).toBe('https://example.test/the-way/');
    expect(siteAddress('https://example.test')).toBe('https://example.test/');
    expect(siteAddress('https://example.test/the-way/index.html?x=1#top')).toBe(
      'https://example.test/the-way/',
    );
  });
  it('names no picture rather than a wrong one', () => {
    for (const raw of [undefined, '', '  ', 'the-way', '/the-way/', 'javascript:alert(1)'])
      expect(siteAddress(raw), String(raw)).toBeUndefined();
    expect(siteAddress('https://someone:secret@example.test/')).toBeUndefined();
    const transform = (plugin: ReturnType<typeof sharePlugin>) =>
      (plugin.transformIndexHtml as () => unknown)();
    expect(transform(sharePlugin(undefined))).toEqual([]);
    expect(transform(sharePlugin('not an address'))).toEqual([]);
    expect(transform(sharePlugin('https://example.test/the-way'))).toHaveLength(9);
  });
  it('is not kept for offline play: only other sites ask for it', () => {
    const parts = offlineParts(
      ['index.html', 'assets/index-AbCd.js', 'assets/index-AbCd.js.map', 'assets/index-EfGh.css'],
      ['favicon.svg', 'manifest.webmanifest', SHARE_CARD.file, 'assets/models/boat.glb'],
    );
    expect(parts).toEqual({
      immutable: ['assets/index-AbCd.js', 'assets/index-EfGh.css'],
      shell: ['favicon.svg', 'manifest.webmanifest'],
      rest: ['assets/models/boat.glb'],
    });
  });
});
