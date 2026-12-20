import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { parseSave } from '../../src/persistence/schema';
import { dismiss, ready, settled } from '../helpers/connection-browser';
import {
  graphicsQuestNotice,
  keyboardQuestNotice,
  pointerQuestNotice,
} from '../helpers/quest-notice-browser';

test('floating feedback leaves the selected expanded quest shortcut visible through resizing and expiry', async ({
  page,
}, info) => {
  await keyboardQuestNotice(page, info);
});

test('native pointer tracking keeps large-text quest controls clear of floating feedback on a short phone', async ({
  page,
  isMobile,
  browserName,
}, info) => {
  await pointerQuestNotice(page, isMobile, browserName, info);
});

test('graphics interruption keeps a focused expanded quest clear of held feedback through portrait resizing', async ({
  page,
  isMobile,
  browserName,
}, info) => {
  await graphicsQuestNotice(page, info, isMobile, browserName);
});

/**
 * A story's own dialogue box leaves the card in sight above it, with a notice standing between
 * them. The card gave way to a notice only with no window open, so on a phone with large text
 * the notice lay over the opened card's foot, "Choose a story" and "Show steps" under it.
 */
test('an opened story card gives way to a notice above a story’s dialogue on a phone', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 760 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Saves & settings' }).click();
  await page.locator('[data-setting="textSize"]').selectOption('large');
  const save = JSON.parse(readFileSync('tests/fixtures/saves/v10-way-home-complete.json', 'utf8'));
  // Beside the fishing net at the landing, whose rack opens a story dialogue.
  await ready(page, { ...parseSave(save).state, position: { x: 4, z: -5.4 } });
  await dismiss(page);
  await settled(page);
  await expect(page.locator('#toast')).toBeHidden({ timeout: 20_000 });
  await expect(page.locator('#nearby-action')).toContainText('Fishing net');
  const toggle = page.locator('.objective-toggle');
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  // Tracking the main story raises a notice; the net's dialogue opens while it stands.
  await page.locator('.quest-card').getByText('Choose a story').click();
  await page.locator('#overlay [data-action="track-story"][data-value="main"]').click();
  await expect(page.locator('#toast')).toContainText('Main story tracked');
  await page.keyboard.press('Escape');
  await page.locator('#nearby-action').click();
  await expect(page.locator('#overlay.dialogue-overlay .dialogue-box')).toBeVisible();
  await expect(page.locator('#toast')).toBeVisible();
  // The card stops 12px short of the notice, as it does with no window open.
  await expect
    .poll(() =>
      page.evaluate(() =>
        Math.round(
          document.querySelector('.quest-card')!.getBoundingClientRect().bottom -
            document.querySelector('#toast')!.getBoundingClientRect().top,
        ),
      ),
    )
    .toBeLessThanOrEqual(-12);
  const dialogueOverlap = await page.evaluate(
    () =>
      document.querySelector('.quest-card')!.getBoundingClientRect().bottom -
      document.querySelector('.dialogue-box')!.getBoundingClientRect().top,
  );
  expect(dialogueOverlap).toBeLessThanOrEqual(0);
});
