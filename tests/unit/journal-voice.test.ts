import { expect, it } from 'vitest';
import { journalEntries } from '../../src/content/story';

it('gives a reference only to what has one, in every story alike', () => {
  const references = Object.values(journalEntries).flatMap((entry) => entry.reference ?? []);
  expect(references.length).toBeGreaterThan(20);
  // Each names a book and a verse. An original memory is marked as one by the page itself.
  for (const reference of references) expect(reference).toMatch(/(?:Mark|Luke) \d+:\d+/);
  expect(journalEntries['crossing-evidence-reeds']!.reference).toBeUndefined();
});
it('keeps a neighbor’s recollection in the neighbor’s own words, and never orders the traveler about', () => {
  for (const [id, name] of [
    ['trail-invitation', 'Tamar'],
    ['crossing-invitation', 'Joel'],
  ] as const)
    expect(journalEntries[id]!.text).toMatch(
      new RegExp(`^${name} shared (?:her|his) recollection: “.+” I can `),
    );
  for (const [id, { text }] of Object.entries(journalEntries))
    expect(text.replace(/“[^”]*”/g, ''), id).not.toMatch(
      /(?:^|[.!?] )(?:Go|Look|Pass|Dock|Find|Return|Bring|Turn|Follow|Visit|Speak) /,
    );
});
