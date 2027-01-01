import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { lostPage } from '../../tools/site/lost-page';

const page = readFileSync('index.html', 'utf8');

/**
 * A browser set to another language offers to translate an English page in place. Here that
 * would reword quoted Scripture under a caption naming the World English Bible, and set
 * accented letters, which the pixel face lacks, in a second face beside it.
 */
it('the game says what language it is in, and asks not to be reworded', () => {
  expect(page).toMatch(/<html lang="en" translate="no">/);
  expect(page).toContain('<meta name="google" content="notranslate" />');
});
it('the page for a wrong address does the same', () => {
  const lost = lostPage({ regular: '', bold: '', crest: '' });
  expect(lost).toMatch(/<html lang="en" translate="no">/);
  expect(lost).toContain('<meta name="google" content="notranslate" />');
});
