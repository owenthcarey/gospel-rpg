import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { importSave } from '../../src/persistence/schema';
import { dismiss, ready, settled, visit } from '../helpers/connection-browser';
import { transition } from '../../src/game/quest';

/** Controls in the open window, or the frame when none is open, that a finger would find too
 *  small: shown, enabled, on screen, and under 44px either way. */
const tooSmall = (page: Page) =>
  page.evaluate(() => {
    const small: string[] = [];
    for (const control of document.querySelectorAll<HTMLElement>(
      '#ui button, #ui a[href], #ui select, #ui summary',
    )) {
      if (
        !control.checkVisibility({ visibilityProperty: true, opacityProperty: true }) ||
        control.closest('[inert]') ||
        (control as HTMLButtonElement).disabled
      )
        continue;
      const box = control.getBoundingClientRect();
      if (box.width === 0 || box.bottom <= 0 || box.top >= innerHeight) continue;
      if (box.width < 43.5 || box.height < 43.5)
        small.push(
          `${(control.getAttribute('aria-label') ?? control.textContent ?? '').trim().slice(0, 30)} ${Math.round(box.width)}x${Math.round(box.height)}`,
        );
    }
    return small;
  });

test('what a finger presses is 44px on a phone, upright and held wide, and on a tablet', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'Touch screens');
  test.slow();
  const state = importSave(
    await readFile('tests/fixtures/saves/v8-living-galilee-complete.json', 'utf8'),
  ).state;
  await ready(page, state);
  await dismiss(page);
  await settled(page);
  for (const [width, height] of [
    [390, 844],
    [844, 390],
    // A tablet: wider than the narrow layout, and still worked by a finger.
    [768, 1024],
  ] as const) {
    const at = `${width}x${height}`;
    await page.setViewportSize({ width, height });
    await settled(page);
    // The frame, with someone within reach: the nearby action stood at 42px.
    const nearby = page.locator('#nearby-action');
    await expect(nearby, at).toBeVisible();
    expect(await tooSmall(page), `${at} frame`).toEqual([]);

    // The journal's tabs and the story filters stood at 40px on a phone held wide, and a
    // story's own buttons at 42px on a tablet.
    await page.locator('.toolbar [data-action="journal"]').click();
    const stories = page.locator(
      '#overlay .journal-categories > [data-action="journal-category"][data-value="stories"]',
    );
    await stories.click();
    await expect(stories).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#overlay [data-action="journal-status"]').first()).toBeVisible();
    expect(await tooSmall(page), `${at} journal`).toEqual([]);
    await dismiss(page);

    // The map's tabs likewise, and the way to a place on the journey map stood at 40px.
    await page.locator('.toolbar [data-action="map"]').click();
    await expect(page.locator('#overlay [data-action="local-map"]')).toBeVisible();
    expect(await tooSmall(page), `${at} map`).toEqual([]);
    await page.locator('#overlay [data-action="journey-map"]').click();
    await expect(page.locator('#overlay .journey-destination > button').first()).toBeVisible();
    expect(await tooSmall(page), `${at} journey map`).toEqual([]);
    await dismiss(page);

    // A neighbour's greeting ends in one answer, the prompt that continues: it stood at 42px.
    await nearby.click();
    const answer = page.locator('#overlay .context-actions button').first();
    await expect(answer, at).toBeVisible();
    expect(await tooSmall(page), `${at} conversation`).toEqual([]);
    await dismiss(page);
    await expect(page.locator('#overlay > *')).toHaveCount(0);
  }
});

test('the quest card’s way back to another story is 44px on a tablet', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'Touch screens');
  const state = importSave(
    await readFile('tests/fixtures/saves/v3-complete-village.json', 'utf8'),
  ).state;
  await ready(page, state);
  await dismiss(page);
  await settled(page);
  for (const [width, height] of [
    [768, 1024],
    [390, 844],
  ] as const) {
    await page.setViewportSize({ width, height });
    await settled(page);
    const shortcut = page.locator('.quest-card .village-shortcut');
    const toggle = page.locator('.objective-toggle');
    if (!(await shortcut.isVisible())) await toggle.click();
    await expect(shortcut).toBeVisible();
    // One line of text and its rule stood 42px tall, wider than the phone's own layout.
    expect(await tooSmall(page), `${width}x${height}`).toEqual([]);
    if ((await toggle.getAttribute('aria-expanded')) === 'true') await toggle.click();
  }
});

test('a place’s narration has a 44px cross, as a neighbour’s talk has', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'Touch screens');
  const state = importSave(await readFile('tests/fixtures/saves/v1-arrival.json', 'utf8')).state;
  await ready(page, state);
  await dismiss(page);
  await page.locator('.toolbar [data-action="map"]').tap();
  await page.locator('.map-destinations [data-value="well"]').tap();
  const cross = page.getByRole('button', { name: 'Leave conversation' });
  await expect(cross).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('#dialogue-speaker')).toHaveText('At the village well');
  for (const [width, height] of [
    [390, 844],
    [844, 390],
    [768, 1024],
  ] as const) {
    await page.setViewportSize({ width, height });
    await settled(page);
    await expect(cross).toBeVisible();
    // Only a neighbour's talk had been given the larger cross; a place's stood at 34px.
    expect(await tooSmall(page), `${width}x${height}`).toEqual([]);
  }
});

test('a dialogue’s way into its work is 44px', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Touch screens');
  const { completedPrelude } = await import('../helpers/journey');
  await ready(page, transition(completedPrelude(), { type: 'start-episode' }));
  await visit(page, 'supply-basket');
  const work = page.getByRole('button', { name: 'Work in the world' });
  for (const [width, height] of [
    [390, 844],
    [740, 360],
    [768, 1024],
  ] as const) {
    await page.setViewportSize({ width, height });
    await settled(page);
    await work.scrollIntoViewIfNeeded();
    await expect(work).toBeInViewport();
    // It is drawn after the answers, in the dialogue rather than a window, and kept the
    // desktop's 35px.
    const box = (await work.boundingBox())!;
    expect(box.height, `${width}x${height}`).toBeGreaterThanOrEqual(44);
  }
});

test('the journal’s own buttons share one height with a mouse, and are 44px for a finger', async ({
  page,
  isMobile,
}) => {
  const state = importSave(
    await readFile('tests/fixtures/saves/v8-living-galilee-complete.json', 'utf8'),
  ).state;
  await ready(page, state);
  await dismiss(page);
  await page.locator('.toolbar [data-action="journal"]').click();
  const recap = page.locator('#overlay .journey-tools > button').first();
  const browse = page.getByRole('button', { name: 'Browse all stories' });
  await browse.scrollIntoViewIfNeeded();
  const [above, below] = [(await recap.boundingBox())!, (await browse.boundingBox())!];
  if (isMobile) {
    expect(above.height).toBeGreaterThanOrEqual(44);
    expect(below.height).toBeGreaterThanOrEqual(44);
  } else {
    // "Browse all stories" kept a finger's 44px with a mouse, taller than Journey recap.
    expect(Math.abs(below.height - above.height)).toBeLessThanOrEqual(1);
  }
});
