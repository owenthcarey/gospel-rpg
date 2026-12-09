import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { localGalileePlaces } from '../../src/content/galilee/places';
import { parseSave } from '../../src/persistence/schema';

const fixture = (file: string) =>
  parseSave(JSON.parse(readFileSync(`tests/fixtures/saves/${file}`, 'utf8'))).state;
const roles = (s: ReturnType<typeof fixture>) =>
  Object.fromEntries(localGalileePlaces(s).map((p) => [p.id, p.role]));

describe('Finished work reads as done on the map and in the menus', () => {
  it('names the resting place travelers use, and the one left open', () => {
    const s = fixture('v8-living-galilee-complete.json');
    s.region = 'roadside-farm';
    const site = s.galilee.shelter.site!;
    const other = site === 'shade' ? 'breeze' : 'shade';
    const r = roles(s);
    expect(r['rest-' + site]).toBe('Travelers rest here now');
    expect(r['rest-' + other]).toBe('A place you considered');
    expect(r['rest-supplies']).toMatch(/^Set out in the /);
  });

  it('lets the spring’s channels say the water runs through them', () => {
    const s = fixture('v8-living-galilee-complete.json');
    s.region = 'galilean-road';
    expect(roles(s)['channel-entry']).toBe('The water runs through it now');
  });

  it('keeps asking for the work while it is still to do', () => {
    const s = fixture('v8-resting-place-unfinished.json');
    s.region = 'roadside-farm';
    expect(roles(s)['rest-shade']).toBe('Inspect · Arrange a place to rest');
  });
});
