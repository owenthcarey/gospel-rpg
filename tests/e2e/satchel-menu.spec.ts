import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { importSave } from '../../src/persistence/schema';
import { dismiss, ready } from '../helpers/connection-browser';

test('right-clicking a satchel item offers Examine and Cancel and returns focus', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Right-click belongs to a mouse');
  const state = importSave(
    await readFile('tests/fixtures/saves/v3-carrying-bread.json', 'utf8'),
  ).state;
  await ready(page, state);
  await dismiss(page);
  await page.locator('.toolbar [data-action="inventory"]').click();
  const item = page.locator('.satchel-slot-button').first();
  await item.click({ button: 'right' });
  const menu = page.locator('.item-option-menu');
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('menuitem')).toHaveText(['Examine Barley loaves', 'Cancel']);
  await expect(menu.getByRole('menuitem', { name: 'Examine Barley loaves' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(menu.getByRole('menuitem', { name: 'Cancel' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(item).toBeFocused();
  // Escape closed only the menu; the satchel stays open.
  await expect(page.getByRole('dialog')).toBeVisible();
  await item.click({ button: 'right' });
  await menu.getByRole('menuitem', { name: 'Examine Barley loaves' }).click();
  await expect(menu).toHaveCount(0);
  await expect(page.locator('#satchel-inspection')).toContainText('Barley loaves');
  await expect(item).toHaveAttribute('aria-pressed', 'true');
});

/**
 * On the desktop frame the satchel opened as a window in the middle of a dimmed world, unlike
 * the Emotes and Music tabs beside it.
 */
test('the desktop satchel docks above the tabs like the other side panels', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'chromium', 'The desktop frame');
  const state = importSave(
    await readFile('tests/fixtures/saves/v3-carrying-bread.json', 'utf8'),
  ).state;
  await ready(page, state);
  await dismiss(page);
  await page.locator('.toolbar [data-action="inventory"]').click();
  const panel = page.getByRole('dialog');
  await expect(panel).toBeVisible();
  const dock = await panel.evaluate((box) => {
    const r = box.getBoundingClientRect();
    const tabs = document.querySelector('.toolbar')!.getBoundingClientRect();
    const backdrop = document.querySelector('#overlay > .panel-backdrop')!;
    return {
      right: innerWidth - r.right,
      gap: tabs.top - r.bottom,
      width: r.width,
      dim: getComputedStyle(backdrop).backgroundImage + getComputedStyle(backdrop).backgroundColor,
    };
  });
  expect(dock.right).toBeLessThanOrEqual(1);
  expect(Math.abs(dock.gap)).toBeLessThanOrEqual(4);
  expect(dock.width).toBeLessThanOrEqual(360);
  expect(dock.dim).toBe('nonergba(0, 0, 0, 0)');
  // The item is a sprite alone, named for screen readers and in its tooltip.
  await expect(page.locator('.satchel-slot h3')).toHaveCSS('width', '1px');
  await expect(page.locator('.satchel-slot-button')).toHaveAccessibleName(/Barley loaves/);
});
