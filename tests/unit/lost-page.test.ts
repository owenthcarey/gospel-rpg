import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { lostPage } from '../../tools/site/lost-page';

const page = lostPage({
  regular: readFileSync('src/ui/fonts/way-pixel-regular.woff2').toString('base64'),
  bold: readFileSync('src/ui/fonts/way-pixel-bold.woff2').toString('base64'),
  crest: readFileSync('public/favicon.svg', 'utf8').trim(),
});

it('the page for a missing address carries everything it draws', () => {
  // A host shows it for an address at any depth, where no relative file would be found.
  expect(page).not.toMatch(/<link\b|<img\b|<script[^>]+src=|@import/);
  expect(page.match(/\bsrc=/g)).toBeNull();
  const urls = [...page.matchAll(/url\(([^)]{0,12})/g)].map((match) => match[1]);
  expect(urls).toHaveLength(2);
  expect(urls.every((url) => url!.startsWith('data:font/'))).toBe(true);
  expect([...page.matchAll(/href="([^"]*)"/g)].map((match) => match[1])).toEqual(['./']);
  // Small enough to be no burden on the one request it gets.
  expect(page.length).toBeLessThan(20_000);
});

it('says what happened, in the game’s name, and stays out of search results', () => {
  expect(page).toContain('<html lang="en" translate="no">');
  expect(page).toContain('<title>Page not found · The Way</title>');
  expect(page).toContain('<meta name="robots" content="noindex" />');
  expect(page).toContain(
    '<meta name="viewport" content="width=device-width, initial-scale=1.0" />',
  );
  expect(page.match(/<h1>/g)).toHaveLength(1);
  expect(page).toContain('<svg aria-hidden="true" ');
  expect(page).toMatch(/<a id="home" href="\.\/">Return to the shore /);
});
