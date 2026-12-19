import { existsSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

interface Manifest {
  name: string;
  short_name: string;
  description: string;
  start_url: string;
  scope: string;
  display: string;
  theme_color: string;
  background_color: string;
  icons: { src: string; type: string; sizes: string }[];
}
const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8')) as Manifest;
const page = readFileSync('index.html', 'utf8');
const meta = (name: string) =>
  new RegExp(`<meta\\s+(?:name|property)="${name}"\\s+content="([^"]*)"`).exec(page)?.[1];

it('the page offers itself to a home screen under the names it shows', () => {
  expect(page).toContain('<link rel="manifest" href="/manifest.webmanifest" />');
  expect(manifest.name).toBe(/<title>([^<]*)<\/title>/.exec(page)?.[1]);
  // A home screen has room for about a dozen letters under an icon.
  expect(manifest.short_name).toBe('The Way');
  expect(manifest.short_name).toBe(meta('apple-mobile-web-app-title'));
  expect(manifest.description).toBe(meta('description'));
  expect(meta('og:title')).toBe(manifest.name);
  expect(meta('og:description')).toBe(manifest.description);
  expect(manifest.theme_color).toBe(meta('theme-color'));
  // It opens as its own window, on the black of the loading screen.
  expect(manifest.display).toBe('standalone');
  expect(manifest.background_color).toBe('#000000');
});

it('the home-screen entry works wherever the game is served from', () => {
  // The build is served from a domain root or a project folder alike, so nothing in the
  // manifest may start from the root of the site.
  for (const path of [manifest.start_url, manifest.scope, ...manifest.icons.map((i) => i.src)])
    expect(path, path).not.toMatch(/^(?:\/|[a-z]+:)/);
  expect(manifest.icons.length).toBeGreaterThan(0);
  for (const icon of manifest.icons) expect(existsSync(`public/${icon.src}`), icon.src).toBe(true);
  // One icon that scales to any size, so a large splash is never a blown-up small picture.
  expect(manifest.icons.some((icon) => icon.sizes === 'any')).toBe(true);
});
