import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { parseSave } from '../../src/persistence/schema';
import { dismiss, ready, settled } from '../helpers/connection-browser';

/**
 * The journal set its cards in the 12px body face, but the overview's remembered-story notice,
 * the People, Places and map opening notes and each person's role and status read at 16 and
 * 18px, three sizes of body text on one page.
 */
const sizes = (page: Page, selector: string) =>
  page
    .locator(selector)
    .evaluateAll((nodes) => [...new Set(nodes.map((node) => getComputedStyle(node).fontSize))]);

test('the journal and map keep their body text at one size', async ({ page }) => {
  const save = readFileSync('tests/fixtures/saves/v8-living-galilee-complete.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await settled(page);
  await page.locator('.toolbar [data-action="journal"]').click();
  const body = await sizes(page, '.journey-overview .overview-intro p:not(.eyebrow)');
  expect(body).toHaveLength(1);
  await expect(page.locator('p.overview-notice')).toBeVisible();
  expect(await sizes(page, 'p.overview-notice')).toEqual(body);

  for (const category of ['people', 'places']) {
    await page.locator(`[data-action="journal-category"][data-value="${category}"]`).click();
    await expect(page.locator('.journal-directory')).toBeVisible();
    expect(
      await sizes(page, '.panel-body p.directory-lead, .directory-entry-copy > p'),
      category,
    ).toEqual(body);
  }
  await page.keyboard.press('Escape');
  await page.locator('.toolbar [data-action="map"]').click();
  await expect(page.locator('p.directory-lead')).toBeVisible();
  expect(await sizes(page, 'p.directory-lead')).toEqual(body);
});

/**
 * The soundtrack note in Settings set its title, description and note in rem (19.2, 14.72 and
 * 13.12px) and a narrow window's key hint read at 9.5px: the pixel face blurs between its
 * whole sizes.
 */
const fractional = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('#ui *')]
      .filter(
        (node) =>
          node.getClientRects().length &&
          getComputedStyle(node).visibility !== 'hidden' &&
          [...node.childNodes].some((child) => child.nodeType === 3 && child.textContent?.trim()),
      )
      .map((node) => [node, parseFloat(getComputedStyle(node).fontSize)] as const)
      .filter(([, size]) => Math.abs(size - Math.round(size)) > 0.01)
      .map(([node, size]) => `${node.tagName}.${node.className} ${size}px`),
  );

test('interface text sits at whole pixel sizes', async ({ page, isMobile }) => {
  const save = readFileSync('tests/fixtures/saves/v8-living-galilee-complete.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await settled(page);
  expect(await fractional(page)).toEqual([]);
  await page.locator('.toolbar [data-action="settings"]').click();
  await expect(page.locator('.soundtrack-note')).toBeVisible();
  expect(await fractional(page)).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(page.locator('.soundtrack-note')).toBeHidden();
  if (isMobile) return;
  // A narrow desktop window keeps the key hint a pointer can use.
  await page.setViewportSize({ width: 600, height: 800 });
  await expect(page.locator('#nearby-action kbd')).toBeVisible();
  expect(await fractional(page)).toEqual([]);
});
