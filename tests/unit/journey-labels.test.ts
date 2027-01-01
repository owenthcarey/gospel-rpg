import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseSave } from '../../src/persistence/schema';
import { journeyMap } from '../../src/ui/views/journey';

const state = parseSave(
  JSON.parse(readFileSync('tests/fixtures/saves/v9-across-the-lake-complete.json', 'utf8')),
).state;
const css = readFileSync('src/ui/satchel-map.css', 'utf8');
const rule = (selector: string) =>
  new RegExp(`${selector.replace(/[.]/g, '\\.')} \\{([^}]*)\\}`).exec(css)?.[1] ?? '';

/**
 * Each name on the journey map carried its own parchment halo, so the second line of
 * "Capernaum lanes" painted its halo over the first line's "p", which read "Canernaum".
 */
describe('Journey map names', () => {
  it('draw every halo before the letters of the same name', () => {
    const names = [
      ...journeyMap(state).matchAll(
        /<text class="(journey-map-(?:halo|label))"[^>]*>(.*?)<\/text>/g,
      ),
    ];
    expect(names.length).toBeGreaterThan(12);
    expect(names.length % 2).toBe(0);
    for (let i = 0; i < names.length; i += 2) {
      expect(names[i]![1]).toBe('journey-map-halo');
      expect(names[i + 1]![1]).toBe('journey-map-label');
      expect(names[i]![2]).toBe(names[i + 1]![2]);
    }
  });

  it('keep the letters free of any stroke, which belongs to the halo alone', () => {
    expect(rule(':root .journey-map-label')).not.toMatch(/stroke/);
    expect(rule(':root .journey-map-place.afloat .journey-map-label')).not.toMatch(/stroke/);
    expect(rule(':root .journey-map-halo')).toMatch(/stroke-width: 12/);
  });
});
