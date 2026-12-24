import { test, expect, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { parseSave } from '../../src/persistence/schema';
import { dismiss, ready, settled } from '../helpers/connection-browser';

// Windows High Contrast and its like: the system repaints every fill and letter in its own
// few colours and drops every shadow.
test.beforeEach(({ page }) => page.emulateMedia({ forcedColors: 'active' }));

/** What a reader can see of a control's state: its fill, ink, edge and ring. */
const look = (control: Locator) =>
  control.evaluate((node) => {
    const style = getComputedStyle(node);
    return [
      style.backgroundColor,
      style.color,
      style.borderTopColor,
      `${style.outlineStyle} ${style.outlineWidth}`,
    ].join(' / ');
  });

test('a forced palette still shows the title plainly', async ({ page }) => {
  await page.goto('/');
  const begin = page.getByRole('button', { name: /Begin your journey/ });
  await expect(begin).toBeVisible();
  // Its dark grain is a picture, which the palette would keep under a plate behind the words.
  await expect(begin).toHaveCSS('background-image', 'none');
});

test('a forced palette still shows what is chosen, open, locked and set', async ({
  page,
  isMobile,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      'the-way:music-unlocked',
      JSON.stringify(['first-light', 'lantern-lanes']),
    ),
  );
  await ready(page);
  await settled(page);
  await dismiss(page);

  // The story card's soft scrolling shades are pictures too: smudges on a plain canvas.
  await expect(page.locator('#quest-card')).toHaveCSS('background-image', 'none');

  // The chosen heading of the journal is told from its fellows, and can be read.
  await page.locator('.toolbar [data-action="journal"]').click();
  const headings = page.locator('.panel .secondary-button[aria-pressed]');
  await expect(headings.first()).toBeVisible();
  const chosen = page.locator('.panel .secondary-button[aria-pressed="true"]').first();
  const other = page.locator('.panel .secondary-button[aria-pressed="false"]').first();
  expect(await look(chosen)).not.toBe(await look(other));
  const [fill, ink] = await chosen.evaluate((node) => {
    const style = getComputedStyle(node);
    return [style.backgroundColor, style.color];
  });
  expect(fill).not.toBe(ink);
  // The palette lays a plain plate behind every word it colours; the chosen one is exempt,
  // or its light letters would stand on that light plate.
  await expect(chosen).toHaveCSS('forced-color-adjust', 'none');
  await expect(chosen).toHaveCSS('background-image', 'none');
  // Nor is the stone's grain left speckled behind any page's words.
  const grained = await page
    .locator('.panel, .panel *')
    .evaluateAll((nodes) =>
      nodes
        .filter((node) => getComputedStyle(node).backgroundImage.includes("width='6' height='6'"))
        .map((node) => node.className),
    );
  expect(grained).toEqual([]);

  // The side tab whose window is open is ringed.
  const tab = page.locator('.toolbar [data-action="journal"]');
  await expect(tab).toHaveAttribute('aria-expanded', 'true');
  expect(await look(tab)).not.toBe(await look(page.locator('.toolbar [data-action="map"]')));
  await dismiss(page);

  if (isMobile) return;
  // The chat's chosen filter, and a tune not yet heard beside those that are.
  const filter = page.locator('.chat-filter[aria-pressed="true"]');
  await expect(filter).toBeVisible();
  expect(await look(filter)).not.toBe(
    await look(page.locator('.chat-filter[aria-pressed="false"]').first()),
  );
  await page.locator('.toolbar [data-action="music"]').click();
  const music = page.getByRole('region', { name: 'Music' });
  await expect(music).toBeVisible();
  const heard = await music
    .locator('.music-track')
    .first()
    .evaluate((n) => getComputedStyle(n).color);
  const unheard = await music
    .locator('.music-locked')
    .first()
    .evaluate((n) => getComputedStyle(n).color);
  expect(unheard).not.toBe(heard);
});

/**
 * What a forced palette took from the maps and the frame: a key whose "You are here" and
 * "Visited" were the same empty box, gold icons on a white canvas, and small frames whose upper
 * and lower edges were painted over by the plate behind their words.
 */
test('a forced palette keeps the maps’ keys, inks the icons and leaves small frames whole', async ({
  page,
}) => {
  const save = readFileSync('tests/fixtures/saves/v9-cove-berthed.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await settled(page);
  await dismiss(page);
  const fills = (selector: string) =>
    page
      .locator(selector)
      .evaluateAll((nodes) => nodes.map((node) => getComputedStyle(node).backgroundColor));

  // Every icon in sight is inked as the words it stands with.
  const strays = await page.locator('#ui svg.icon').evaluateAll((nodes) =>
    nodes
      .filter((node) => node.checkVisibility())
      .filter(
        (node) => getComputedStyle(node).color !== getComputedStyle(node.parentElement!).color,
      )
      .map((node) => node.parentElement!.textContent!.trim()),
  );
  expect(strays).toEqual([]);
  await expect(page.locator('.world-label .label-name').first()).toHaveCSS(
    'forced-color-adjust',
    'none',
  );

  await page.locator('.toolbar [data-action="map"]').click();
  // Dalia, a neighbor, is told from the places; so are the key's people.
  const [person, place] = await Promise.all([
    fills('.map-destinations .destination-marker.person'),
    fills('.map-destinations .destination-marker.place:not(.target)'),
  ]);
  expect(person.length).toBeGreaterThan(0);
  expect(place.length).toBeGreaterThan(0);
  expect(person).not.toContain(place[0]);
  expect(await fills('.map-legend .legend-person')).toEqual([person[0]]);

  await page.locator('[data-action="journey-map"]').first().click();
  const key = await fills('.journey-map-legend i');
  expect(key.length).toBeGreaterThan(2);
  expect(new Set(key).size).toBe(key.length);
  await dismiss(page);

  await page.locator('.toolbar [data-action="settings"]').click();
  await expect(page.locator('.setting-row input[type="checkbox"]').first()).toHaveCSS(
    'forced-color-adjust',
    'none',
  );
});
