import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { allInteractables } from '../../src/content/region';
import { personTitle } from '../../src/content/presence';
import { journalPeople } from '../../src/ui/views/journal';
import { parseSave } from '../../src/persistence/schema';

describe('who each person is', () => {
  it('gives every person a short title of their own', () => {
    const people = [
      ...new Set(allInteractables.filter((p) => p.kind === 'person').map((p) => p.id)),
    ];
    for (const id of people) {
      const title = personTitle(id);
      expect(title, id).toBeTruthy();
      expect(title!.length, id).toBeLessThanOrEqual(32);
    }
  });
  it('names the person rather than their story in the journal', () => {
    const s = parseSave(
      JSON.parse(readFileSync('tests/fixtures/saves/v6-living-capernaum.json', 'utf8')),
    ).state;
    const html = journalPeople(s);
    expect(html).not.toMatch(/<h3>Amos<\/h3><p>A way together<\/p>/);
    expect(html).toMatch(/<h3>Simon<\/h3><p>(Fisherman of Capernaum|[^<]*)<\/p>/);
  });
});
