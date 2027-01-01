import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

/** Every source file's words, which is where the game's buttons and places get their names. */
function words(dir: string): string {
  return readdirSync(dir, { withFileTypes: true })
    .map((entry) => {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) return words(path);
      return entry.name.endsWith('.ts') ? readFileSync(path, 'utf8') : '';
    })
    .join('\n');
}
const plain = (text: string) => text.replaceAll('&amp;', '&').replaceAll('’', "'").toLowerCase();
/** What a passage puts in bold, each step of “Map → Journey map” on its own. */
const bold = (text: string) =>
  [...text.matchAll(/\*\*([^*]+)\*\*/g)].flatMap(([, name]) =>
    name!.split(' → ').map((step) => step.replace(/[.:]$/, '')),
  );

// The README sent players to “Board for the lake” long after the boat was called the Lake boat.
it('the README and the playtest guide name only what the game shows', () => {
  const game = plain(words('src'));
  const readme = readFileSync('README.md', 'utf8');
  const walkthrough = readme.slice(
    readme.indexOf('After completing Into the Deep'),
    readme.indexOf('## Music and sound'),
  );
  expect(bold(walkthrough).length).toBeGreaterThan(20);
  const guide = readFileSync('docs/PLAYTEST.md', 'utf8');
  for (const [file, text] of [
    ['README.md', walkthrough],
    ['docs/PLAYTEST.md', guide],
  ] as const)
    expect(
      bold(text).filter((name) => !game.includes(plain(name))),
      file,
    ).toEqual([]);
});
