import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseSave } from '../../src/persistence/schema';
import { journalPlaces } from '../../src/ui/views/journal';
import { journeyMap } from '../../src/ui/views/journey';
import { regions } from '../../src/content/regions';

const load = (name: string) =>
  parseSave(JSON.parse(readFileSync(`tests/fixtures/saves/${name}.json`, 'utf8'))).state;

describe('journal places', () => {
  it('marks only the place underfoot and walks to its landmark', () => {
    const s = load('v8-living-galilee-complete');
    const html = journalPlaces(s);
    expect(s.region).toBe('roadside-farm');
    expect(html.match(/aria-current="location"/g)).toHaveLength(1);
    expect(html).toMatch(/The roadside farm <span class="here-mark">You are here<\/span>/);
    expect(html).toContain('>Walk to the resting shelter</button>');
    expect(html).toContain('>Travel to Capernaum lanes</button>');
    expect(html).toContain('>Travel to the gathering house</button>');
  });

  it('rows to its landmark on the lake, on the map as in the journal', () => {
    const s = load('v9-afloat-with-supply');
    expect(s.region).toBe('galilee-water');
    for (const html of [journalPlaces(s), journeyMap(s)]) {
      expect(html).toContain('Row to the split rock');
      expect(html).not.toContain('Walk to');
    }
  });

  it('counts a Gospel scene as the place it was entered from', () => {
    const s = load('v7-nain-checkpoint');
    expect(s.region).not.toBe('nain-gate');
    expect(journalPlaces(s)).toContain(`${regions['nain-gate'].title} <span class="here-mark">`);
    expect(journalPlaces(s).match(/here-mark/g)).toHaveLength(1);
  });
});
