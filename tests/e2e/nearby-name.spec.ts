import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { parseSave } from '../../src/persistence/schema';
import { dismiss, ready, settled } from '../helpers/connection-browser';

/**
 * The nearby button read "Explore The terrace marker" in one gold, the place's name and its
 * capital article lost in the sentence; the classic menus mark a name by its colour instead.
 */
test('the nearby button names a place in the menus’ cyan', async ({ page }) => {
  const save = readFileSync('tests/fixtures/saves/v7-road-investigation.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await settled(page);
  const button = page.locator('#nearby-action');
  await expect(button).toBeVisible();
  await expect(button).toHaveAccessibleName(/^(E )?Explore The terrace marker$/);
  const name = button.locator('.nearby-name');
  await expect(name).toHaveText('The terrace marker');
  await expect(name).toHaveClass(/is-object/);
  await expect(name).toHaveCSS('color', 'rgb(0, 255, 255)');
});
