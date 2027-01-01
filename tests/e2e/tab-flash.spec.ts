import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { act, dismiss, ready, visit } from '../helpers/connection-browser';
import { parseSave } from '../../src/persistence/schema';

test('a newly carried item flashes the Satchel tab until it is opened', async ({ page }) => {
  await ready(page);
  const travel = async (id: string) => {
    await page.locator('.toolbar [data-action="map"]').click();
    await page.locator(`[data-action="travel"][data-value="${id}"]`).click();
    await expect(page.locator('.dialogue-box')).toBeVisible();
  };
  const satchel = page.locator('.toolbar [data-action="inventory"]');
  await travel('simon');
  await page.getByRole('button', { name: /Of course/ }).click();
  await page.getByRole('button', { name: /here to continue/ }).click();
  await page.getByRole('button', { name: /I’ll bring the net/ }).click();
  await expect(satchel).not.toHaveClass(/tab-flash/);
  // Drops count what the journey actually gained: nothing for agreeing to help, then the
  // net itself and the journal memory that records it.
  await page.evaluate(() => {
    const seen: string[] = [];
    (window as unknown as { gainDrops: string[] }).gainDrops = seen;
    new MutationObserver((records) => {
      for (const record of records)
        for (const node of record.addedNodes)
          if (node instanceof HTMLElement && node.classList.contains('gain-drop'))
            seen.push(node.textContent ?? '');
    }).observe(document.querySelector('.gain-drops')!, { childList: true });
  });
  await travel('nets');
  await page.getByRole('button', { name: /Take the mended net/ }).click();
  await expect(satchel).toHaveClass(/tab-flash/);
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { gainDrops: string[] }).gainDrops))
    .toEqual(['+1 Memory', '+1 Item']);
  await satchel.click();
  await expect(page.getByRole('heading', { name: 'Mended fishing net' })).toBeVisible();
  await expect(satchel).not.toHaveClass(/tab-flash/);
});

test('a thing set down never lights the Satchel tab', async ({ page }) => {
  const save = await readFile('tests/fixtures/saves/v5-carrying-water.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  const satchel = page.locator('.toolbar [data-action="inventory"]');
  await expect(satchel).not.toHaveClass(/tab-flash/);
  await visit(page, 'courtyard-table');
  await act(page, 'campaign-action', 'place-water-courtyard');
  await expect(page.locator('#toast')).toContainText('Water placed');
  // The hands are empty now, and the tab said something new waited in the satchel.
  await dismiss(page);
  await expect(satchel).not.toHaveClass(/tab-flash/);
});
