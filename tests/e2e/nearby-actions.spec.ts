import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { parseSave } from '../../src/persistence/schema';
import { chosenShelter } from '../helpers/galilee';
import {
  ready,
  visit,
  act,
  dismiss,
  exported,
  settled,
  readableContrast,
} from '../helpers/connection-browser';

test('nearby overflow keeps a fully placed resting place reachable from the quick tray', async ({
  page,
}, info) => {
  test.setTimeout(180_000);
  const phone = info.project.name === 'mobile-chromium';
  const site = phone ? 'breeze' : 'shade';
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await ready(page, chosenShelter(undefined, site));
  await page.getByRole('button', { name: 'Settings and saves' }).click();
  await page.locator('[data-setting="textSize"]').selectOption('large');
  await page.locator('[data-setting="reducedMotion"]').check();
  await dismiss(page);
  const quick = (id: string) =>
    page.locator(`#action-tray [data-action="quick-action"][data-value="galilee:${id}"]`);
  for (const supply of ['mat', 'water', 'screen']) {
    await visit(page, 'rest-supplies');
    await dismiss(page);
    await quick('shelter-take-' + supply).click();
    await settled(page);
    await expect(page.locator('#game-canvas')).toHaveAttribute('data-carrying', 'rest-' + supply);
    await visit(page, 'rest-' + site);
    await dismiss(page);
    await quick('shelter-place-' + site + '-' + supply).click();
    await settled(page);
    await expect(page.locator('#game-canvas')).toHaveAttribute('data-carrying', '');
  }
  await expect(page.locator('#action-tray [data-action="quick-action"]')).toHaveCount(3);
  await expect(quick('shelter-check-' + site)).toHaveCount(0);
  const more = page.locator(`#action-tray [data-action="navigate"][data-value="rest-${site}"]`);
  await expect(more).toHaveCount(1);
  await expect(more).toContainText('More actions at ');
  // The tray's More actions stands in for the nearby button.
  await expect(
    page.locator('#nearby-action:visible', { hasText: /Olive shade|Open resting place/ }),
  ).toHaveCount(0);
  await readableContrast(page, '.nearby-more-actions button');
  const sizes = phone
    ? [
        { width: 390, height: 844 },
        { width: 844, height: 390 },
      ]
    : [{ width: 1440, height: 900 }];
  for (const size of sizes) {
    await page.setViewportSize(size);
    await more.scrollIntoViewIfNeeded();
    await expect(more).toBeInViewport();
    if (phone) expect((await more.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      size.width,
    );
    await expect(page.locator('#toast')).toBeHidden();
    await page.screenshot({ path: info.outputPath('nearby-overflow-' + size.width + '.png') });
    if (phone) await more.click();
    else {
      await more.focus();
      await page.keyboard.press('Enter');
    }
    const work = page.locator('.work-panel');
    await expect(work).toBeVisible();
    await expect(work).toHaveAttribute('data-work-target', 'rest-' + site);
    await expect(work).toHaveAttribute('aria-modal', 'false');
    await expect(
      work.getByRole('button', { name: 'Check the resting place', exact: true }),
    ).toBeVisible();
    await dismiss(page);
  }
  await more.click();
  await expect(page.locator('.work-panel')).toBeVisible();
  for (const expected of ['2', '3']) await act(page, 'galilee-screen', expected);
  await act(page, 'galilee-action', 'shelter-check-' + site);
  await expect(page.locator('.work-result')).toContainText('approach is open');
  await dismiss(page);
  await expect(page.locator('.nearby-more-actions')).toHaveCount(0);
  await expect(page.locator('#action-tray [data-action="quick-action"]')).toHaveCount(3);
  const saved = await exported(page);
  expect(saved.galilee.shelter).toMatchObject({
    stage: 'ready',
    site,
    screen: 0,
    placed: ['mat', 'water', 'screen'],
  });
  expect(saved.campaign.carrying).toBeNull();
  expect(errors).toEqual([]);
});

test('on a sideways phone a long list of nearby actions stops under the traveler and scrolls', async ({
  page,
  isMobile,
}, info) => {
  test.skip(!isMobile, 'The short landscape layout is a phone layout');
  test.setTimeout(120_000);
  // Beside the working landing, where five things can be done from where the traveler stands.
  const save = parseSave(
    JSON.parse(await readFile('tests/fixtures/saves/v11-landing-observed.json', 'utf8')),
  ).state;
  await page.setViewportSize({ width: 844, height: 390 });
  await ready(page, save);
  await dismiss(page);
  await settled(page);
  const canvas = page.locator('#game-canvas');
  const box = async (selector: string) => (await page.locator(selector).boundingBox())!;
  const apart = (a: { x: number; width: number }, b: { x: number; width: number }) =>
    a.x + a.width <= b.x || b.x + b.width <= a.x;
  for (const size of [
    { width: 844, height: 390 },
    { width: 667, height: 375 },
    { width: 568, height: 320 },
    { width: 480, height: 320 },
  ]) {
    await page.setViewportSize(size);
    await expect(page.locator('#action-tray button')).toHaveCount(5);
    await expect(async () => {
      const [x, head, feet] = (await canvas.getAttribute('data-traveler'))!.split(' ').map(Number);
      const column = await box('.bottom-center');
      // The list stands in the traveler's own part of the screen, and wholly below their feet.
      expect(x).toBeGreaterThan(column.x);
      expect(x).toBeLessThan(column.x + column.width);
      expect(head).toBeGreaterThan(64);
      expect(column.y, JSON.stringify(size)).toBeGreaterThan(feet!);
    }).toPass({ timeout: 10_000 });
    // What does not fit is scrolled to, and says so.
    await expect(page.locator('.action-scroll-cue')).toHaveText('More below ↓');
    const actions = page.locator('#action-tray button');
    await expect(actions.first()).toBeInViewport({ ratio: 1 });
    expect((await actions.first().boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await actions.last().scrollIntoViewIfNeeded();
    await expect(actions.last()).toBeInViewport({ ratio: 1 });
    // Only the tray's own frame may still lie below the last action.
    await expect(page.locator('.action-scroll-cue')).toHaveText(/^More (above ↑|↑ ↓)$/);
    await page.locator('.hud-actions').evaluate((list) => list.scrollTo(0, 0));
    // The message and help stones stand in the top bar, clear of the title and the tabs.
    const stones = await box('.control-hints');
    const bar = await box('.topbar');
    expect(stones.y).toBeGreaterThanOrEqual(bar.y);
    expect(stones.y + stones.height).toBeLessThanOrEqual(bar.y + bar.height);
    expect(apart(stones, await box('.toolbar'))).toBe(true);
    expect(apart(stones, await box('.brand'))).toBe(true);
    // Only the narrowest screen gives up the wordmark for them, and keeps the mark.
    await expect(page.locator('.brand .logo-word')).toBeVisible({ visible: size.width >= 540 });
    await expect(page.locator('.brand .logo-mark')).toBeVisible();
    for (const stone of await page.locator('.control-hints button:visible').all())
      expect((await stone.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      size.width,
    );
    // The story card beside the list shows all of itself, its two links included.
    expect(
      await page.locator('.quest-card').evaluate((card) => card.scrollHeight - card.clientHeight),
      'story card overflow at ' + size.width,
    ).toBeLessThanOrEqual(0);
    await page.screenshot({ path: info.outputPath('sideways-actions-' + size.width + '.png') });
  }
  // The stones still do their work from up there.
  await page.locator('.control-hints [data-action="messages"]').click();
  await expect(page.getByRole('dialog', { name: 'Game messages' })).toBeVisible();
});
