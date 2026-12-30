import { test, expect, type Page } from '@playwright/test';
import { dismiss, ready, settled } from '../helpers/connection-browser';

const save = (page: Page, n: number) =>
  page.locator(`[data-action="save-slot"][data-value="slot-${n}"]`);
const load = (page: Page, n: number) =>
  page.locator(`[data-action="load-slot"][data-value="slot-${n}"]`);
const row = (page: Page, n: number) => page.locator('.save-slot').nth(n);
/** When Journey n was saved, as the browser's storage holds it. */
const savedAt = (page: Page, n: number) =>
  page.evaluate(
    (id) =>
      new Promise<string | null>((resolve, reject) => {
        const open = indexedDB.open('the-way-journeys');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const request = open.result.transaction('saves').objectStore('saves').get(id);
          request.onsuccess = () => {
            open.result.close();
            resolve((request.result as { savedAt?: string } | undefined)?.savedAt ?? null);
          };
          request.onerror = () => reject(request.error);
        };
      }),
    `slot-${n}`,
  );
/** A second press that is an answer comes after a moment, not on the heels of the first. */
const again = async (page: Page, button: ReturnType<typeof save>) => {
  await page.waitForTimeout(500);
  await button.click();
};

/**
 * Save and Load stand side by side, and each can lose a journey: Save wrote over whatever a
 * slot held, and Load dropped the journey under way (the autosave follows the loaded one),
 * both at one press. Starting again already asked first.
 */
test('saving over a kept journey and loading over the one under way ask first', async ({
  page,
}) => {
  await ready(page);
  await dismiss(page);
  await settled(page);
  await page.locator('.toolbar [data-action="settings"]').click();

  // Choosing a file is its own second step, so Import says beforehand what it will do.
  await expect(page.locator('#import-save')).toHaveAccessibleDescription(
    'An imported journey replaces the one you are on. Save it to a slot first to keep it.',
  );
  await expect(page.locator('.import-note')).toBeVisible();

  // An empty slot has nothing to lose: one press saves.
  await save(page, 1).click();
  await expect(load(page, 1)).toBeEnabled();
  const kept = await savedAt(page, 1);
  expect(kept).toBeTruthy();

  // The slot now holds a journey. The first press asks, in place, and saves nothing.
  await save(page, 1).click();
  await expect(save(page, 1)).toHaveText('Replace?');
  await expect(save(page, 1)).toBeFocused();
  await expect(row(page, 1).locator('.slot-confirm')).toHaveText(
    'Saving here replaces this journey. Press again to replace it.',
  );
  expect(await savedAt(page, 1)).toBe(kept);
  // Two presses run together are a slip, not an answer.
  await save(page, 1).dblclick();
  expect(await savedAt(page, 1)).toBe(kept);
  await expect(save(page, 1)).toHaveText('Replace?');
  // Looking away takes the question back.
  await load(page, 1).focus();
  await expect(save(page, 1)).toHaveText('Save');
  await expect(row(page, 1).locator('.slot-confirm')).toBeHidden();
  // A key held down is one press.
  await save(page, 1).focus();
  await page.keyboard.down('Enter');
  for (let i = 0; i < 30; i++) await page.keyboard.down('Enter');
  await page.waitForTimeout(500);
  for (let i = 0; i < 5; i++) await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  await expect(save(page, 1)).toHaveText('Replace?');
  expect(await savedAt(page, 1)).toBe(kept);
  // Pressed again, it saves, and the button is itself once more.
  await again(page, save(page, 1));
  await expect.poll(() => savedAt(page, 1)).not.toBe(kept);
  await expect(save(page, 1)).toHaveText('Save');
  await expect(save(page, 1)).toBeFocused();

  // Loading a slot leaves the journey under way, so it asks too.
  await load(page, 1).click();
  await expect(load(page, 1)).toHaveText('Load?');
  await expect(row(page, 1).locator('.slot-confirm')).toContainText(
    'Loading leaves the journey you are on',
  );
  await expect(page.getByRole('dialog')).toBeVisible();
  await again(page, load(page, 1));
  await expect(page.locator('#toast')).toContainText('Journey 1 has been restored.');
  // The autosave is the journey under way, a moment old: loading it loses nothing.
  await page.locator('.toolbar [data-action="settings"]').click();
  await expect(page.locator('[data-action="load-slot"][data-value="auto"]')).not.toHaveAttribute(
    'data-confirm',
  );
});

test('from the title screen, a slot that would replace the autosave asks first', async ({
  page,
}) => {
  await ready(page);
  await dismiss(page);
  await settled(page);
  await page.locator('.toolbar [data-action="settings"]').click();
  await save(page, 2).click();
  await expect(load(page, 2)).toBeEnabled();
  await page.reload();
  await page.getByRole('button', { name: 'Saves & settings' }).click();
  await expect(page.locator('.import-note')).toHaveText(
    'An imported journey becomes your autosave.',
  );
  // Nothing is under way to save from here.
  await expect(save(page, 2)).toBeDisabled();
  await load(page, 2).click();
  await expect(load(page, 2)).toHaveText('Load?');
  await expect(row(page, 2).locator('.slot-confirm')).toHaveText(
    'Loading replaces your autosave with this journey. Press again to load it.',
  );
  await expect(page.locator('#game-canvas')).not.toHaveAttribute('data-region', /./);
  await again(page, load(page, 2));
  await expect(page.locator('#toast')).toContainText('Journey 2 has been restored.');
});

/**
 * The buttons stood centered beside a slot's words, so the warning a first press brought up pushed
 * them down, by 37 pixels on a phone for "Replace?" and 55 for "Load?": a second press where the
 * first had been fell on nothing. On the narrowest phones "Replace?" lay over the slot's date too.
 */
test('a slot’s buttons stay under the finger as they ask, on narrow screens too', async ({
  page,
}) => {
  await ready(page);
  await dismiss(page);
  await settled(page);
  await page.locator('.toolbar [data-action="settings"]').click();
  await save(page, 1).click();
  await expect(load(page, 1)).toBeEnabled();
  const when = row(page, 1).locator('.slot-time');
  for (const [width, height] of [
    [390, 844],
    [320, 568],
    [1280, 720],
  ] as const) {
    await page.setViewportSize({ width, height });
    for (const [button, question] of [
      [save(page, 1), 'Replace?'],
      [load(page, 1), 'Load?'],
    ] as const) {
      const place = `${question} at ${width}`;
      await button.evaluate((node) => node.scrollIntoView({ block: 'center' }));
      const top = () => button.evaluate((node: HTMLElement) => node.offsetTop);
      const before = await top();
      await button.click();
      await expect(button).toHaveText(question);
      await expect(row(page, 1).locator('.slot-confirm')).toBeVisible();
      expect(await top(), place).toBe(before);
      // The slot's words are clear of the button that asks.
      const [time, asks] = await Promise.all([when.boundingBox(), button.boundingBox()]);
      const apart =
        time!.y >= asks!.y + asks!.height - 1 ||
        time!.y + time!.height <= asks!.y + 1 ||
        time!.x + time!.width <= asks!.x + 1;
      expect(apart, `the date beside ${place}`).toBe(true);
      // Turning to another control withdraws the question.
      await page.locator('#overlay [data-action="export"]').focus();
      await expect(button).not.toHaveText(question);
    }
  }
});
