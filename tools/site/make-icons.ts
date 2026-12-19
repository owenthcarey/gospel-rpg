/**
 * Writes the launcher icons into `public/` from the tab icon. Run it when the crest changes:
 *
 *   node --experimental-strip-types tools/site/make-icons.ts
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { ICONS, crestGrid, iconColours, png } from './icons.ts';

const at = (name: string) => new URL('../../public/' + name, import.meta.url);
const grid = crestGrid(readFileSync(at('favicon.svg'), 'utf8'));
for (const spec of ICONS) {
  const bytes = png(iconColours(grid, spec));
  writeFileSync(at(spec.file), bytes);
  console.log(`Wrote public/${spec.file} (${bytes.length} bytes)`);
}
