import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { importSave } from '../../src/persistence/schema';
import { dismiss, importState, settled } from '../helpers/connection-browser';

/** A new journey's loading screen read "The journey continues" before it had begun. */
test('the loading screen begins a new journey and continues a saved one', async ({ page }) => {
  test.skip(test.info().project.name !== 'chromium', 'One frame is enough for the wording');
  await page.goto('/');
  // Record each eyebrow the veil shows, however briefly it stands.
  await page.evaluate(() => {
    const seen: string[] = ((window as unknown as { eyebrows: string[] }).eyebrows = []);
    new MutationObserver(() => {
      const text = document.querySelector('.veil-eyebrow')?.textContent;
      if (text && seen.at(-1) !== text) seen.push(text);
    }).observe(document.body, { subtree: true, childList: true, characterData: true });
  });
  const eyebrows = () =>
    page.evaluate(() => (window as unknown as { eyebrows: string[] }).eyebrows);
  await page.getByRole('button', { name: 'Saves & settings' }).click();
  await page.locator('[data-setting="quality"]').selectOption('low');
  await dismiss(page);
  await page.getByRole('button', { name: 'Begin your journey', exact: true }).click();
  await settled(page);
  expect(await eyebrows()).toEqual(['The journey begins']);
  const saved = importSave(
    await readFile('tests/fixtures/saves/v5-carrying-water.json', 'utf8'),
  ).state;
  await page.locator('.toolbar [data-action="settings"]').click();
  await importState(page, saved);
  expect(await eyebrows()).toEqual(['The journey begins', 'The journey continues']);
});

/**
 * As the veil lifted, its place name faded over the world for half a second beneath the arrival
 * plaque that already named the place.
 */
test('the veil’s words leave before the veil itself as it lifts', async ({ page }) => {
  test.skip(test.info().project.name !== 'chromium', 'The timing is the same in every frame');
  await page.goto('/');
  // Hold the lift's transitions a quarter of a second in and sample how much of the veil and of
  // its words remain. Set on the transitions' own clock, the sample does not depend on how a
  // busy machine paces its frames.
  await page.evaluate(() => {
    const samples: { veil: number; words: number }[] = ((
      window as unknown as { lifts: typeof samples }
    ).lifts = []);
    new MutationObserver(() => {
      const veil = document.querySelector<HTMLElement>('.veil.is-revealing:not([data-sampled])');
      if (!veil) return;
      veil.dataset.sampled = '';
      const words = veil.querySelector<HTMLElement>('.veil-composition')!;
      const lifts = [veil, words].flatMap((node) => node.getAnimations());
      for (const lift of lifts) {
        lift.pause();
        lift.currentTime = 250;
      }
      samples.push({
        veil: Number(getComputedStyle(veil).opacity),
        words: Number(getComputedStyle(words).opacity),
      });
      for (const lift of lifts) lift.play();
    }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });
  });
  await page.getByRole('button', { name: 'Saves & settings' }).click();
  await page.locator('[data-setting="quality"]').selectOption('low');
  await dismiss(page);
  await page.getByRole('button', { name: 'Begin your journey', exact: true }).click();
  await settled(page);
  const lifted = () =>
    page.evaluate(() => (window as unknown as { lifts: { veil: number; words: number }[] }).lifts);
  await expect.poll(async () => (await lifted()).length).toBeGreaterThan(0);
  for (const lift of await lifted()) {
    expect(lift.veil).toBeGreaterThan(0.1);
    expect(lift.words).toBe(0);
  }
});
