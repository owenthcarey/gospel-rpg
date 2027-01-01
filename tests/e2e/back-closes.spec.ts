import { test, expect, type Page } from '@playwright/test';
import { dismiss, ready, settled } from '../helpers/connection-browser';

/** The Back of the browser, the phone or the installed app. */
const back = (page: Page) =>
  page.evaluate(() => {
    history.back();
  });
const windowEntry = (page: Page) =>
  page.evaluate(() => (history.state as { open?: string } | null)?.open ?? null);

/**
 * Back left the game with whatever window was open: on a phone, and in the installed app,
 * the gesture that closes a window everywhere else closed the game instead.
 */
test('Back closes the open window, and leaves only when nothing is open', async ({ page }) => {
  await ready(page);
  await dismiss(page);
  await settled(page);
  const game = page.url();
  const journal = page.getByRole('dialog').filter({ hasText: 'A traveler’s journal' });

  await page.locator('.toolbar [data-action="journal"]').click();
  await expect(journal).toBeVisible();
  await expect.poll(() => windowEntry(page)).toBe('the-way:window');
  await back(page);
  await expect(journal).toHaveCount(0);
  expect(page.url()).toBe(game);
  await expect(page.locator('#hud')).not.toHaveAttribute('inert', '');

  // A window closed its own way takes its entry with it, however often.
  for (let i = 0; i < 3; i++) {
    await page.locator('.toolbar [data-action="journal"]').click();
    await expect(journal).toBeVisible();
    await expect.poll(() => windowEntry(page)).toBe('the-way:window');
    await page.keyboard.press('Escape');
    await expect(journal).toHaveCount(0);
    await expect.poll(() => windowEntry(page)).toBeNull();
  }

  // One window opened from another: Back closes what is open, then the world is left alone.
  await page.locator('.toolbar [data-action="journal"]').click();
  await expect(journal).toBeVisible();
  await journal.getByRole('button', { name: 'Journey recap' }).click();
  await expect(journal).toHaveCount(0);
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect.poll(() => windowEntry(page)).toBe('the-way:window');
  await back(page);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(page.url()).toBe(game);
  await expect.poll(() => windowEntry(page)).toBeNull();

  // The side panels are closed by Back as they are by Escape.
  const emotes = page.locator('.toolbar [data-action="emotes"]');
  await emotes.click();
  await expect(emotes).toHaveAttribute('aria-expanded', 'true');
  await expect.poll(() => windowEntry(page)).toBe('the-way:window');
  await back(page);
  await expect(emotes).toHaveAttribute('aria-expanded', 'false');
  expect(page.url()).toBe(game);
  // And a panel closed by its own tab takes its entry away.
  await emotes.click();
  await expect(emotes).toHaveAttribute('aria-expanded', 'true');
  await expect.poll(() => windowEntry(page)).toBe('the-way:window');
  await emotes.click();
  await expect(emotes).toHaveAttribute('aria-expanded', 'false');
  await expect.poll(() => windowEntry(page)).toBeNull();

  // With nothing open, Back is the browser's own and leaves the page.
  // Leaving takes the page's scripts with it, so the call itself may not come back.
  await back(page).catch(() => {});
  await expect.poll(() => page.url()).not.toBe(game);
});

test('Back from settings on the title screen returns to the title', async ({ page }) => {
  await page.goto('/');
  const game = page.url();
  const begin = page.getByRole('button', { name: 'Begin your journey', exact: true });
  await expect(begin).toBeVisible();
  // The title is where the game begins, not a window to step out of.
  expect(await windowEntry(page)).toBeNull();
  await page.getByRole('button', { name: 'Saves & settings' }).click();
  await expect(page.getByRole('dialog').filter({ hasText: 'saved journeys' })).toBeVisible();
  await expect.poll(() => windowEntry(page)).toBe('the-way:window');
  await back(page);
  await expect(begin).toBeVisible();
  expect(page.url()).toBe(game);
  await expect.poll(() => windowEntry(page)).toBeNull();
});
