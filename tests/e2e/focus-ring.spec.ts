import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { parseSave } from '../../src/persistence/schema';
import { dismiss, ready } from '../helpers/connection-browser';

/**
 * In the desktop frame the stone tabs stand on the foot of the screen and the compass and
 * minimap at its head; a keyboard ring drawn outside them lost the edge that fell off screen.
 */
test('keyboard rings on the frame’s edge controls stay whole on screen', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'The desktop frame');
  await page.setViewportSize({ width: 1280, height: 800 });
  await ready(page);
  await dismiss(page);
  const controls = [
    ...(await page.locator('.toolbar button').all()),
    page.locator('.minimap-compass'),
    page.locator('button.minimap'),
  ];
  expect(controls.length).toBeGreaterThan(6);
  for (const control of controls) {
    // A key pressed first makes the next focus a keyboard one, which shows its ring.
    await page.keyboard.press('Shift');
    await control.focus();
    const ring = await control.evaluate((node) => {
      const style = getComputedStyle(node);
      const reach = parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth);
      const box = node.getBoundingClientRect();
      return {
        shown: style.outlineStyle !== 'none',
        top: box.top - reach,
        left: box.left - reach,
        right: box.right + reach,
        bottom: box.bottom + reach,
      };
    });
    const name = await control.evaluate(
      (node) => node.getAttribute('aria-label') ?? node.textContent,
    );
    expect(ring.shown, `${name} shows a ring`).toBe(true);
    expect(ring.top, `${name} top`).toBeGreaterThanOrEqual(0);
    expect(ring.left, `${name} left`).toBeGreaterThanOrEqual(0);
    expect(ring.right, `${name} right`).toBeLessThanOrEqual(1280);
    expect(ring.bottom, `${name} bottom`).toBeLessThanOrEqual(800);
  }
});

/** The map's destination list scrolls, and cut away all but the lower edge of a row's ring. */
test('a destination row’s keyboard ring stays whole within its scrolling list', async ({
  page,
}) => {
  await ready(page);
  await dismiss(page);
  await page.getByRole('button', { name: 'Open local map', exact: true }).click();
  const list = page.locator('.map-destinations');
  const rows = await list.locator('button').all();
  expect(rows.length).toBeGreaterThan(2);
  for (const row of rows.slice(0, 4)) {
    await page.keyboard.press('Shift');
    await row.focus();
    const ring = await row.evaluate((node) => {
      const style = getComputedStyle(node);
      const reach = parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth);
      const box = node.getBoundingClientRect();
      const edges = node.closest('.map-destinations')!.getBoundingClientRect();
      return {
        shown: node.matches(':focus-visible') && style.outlineStyle !== 'none',
        inside:
          box.left - reach >= edges.left - 0.5 &&
          box.right + reach <= edges.right + 0.5 &&
          box.top - reach >= edges.top - 0.5,
      };
    });
    expect(ring.shown).toBe(true);
    expect(ring.inside).toBe(true);
  }
});

/** The docked satchel's buttons stood at the edge of its scrolling body, which cut their ring. */
test('the docked satchel’s keyboard rings stay whole', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The desktop frame');
  await page.setViewportSize({ width: 1280, height: 800 });
  const state = parseSave(
    JSON.parse(await readFile('tests/fixtures/saves/v8-supply-on-the-road.json', 'utf8')),
  ).state;
  await ready(page, state);
  await dismiss(page);
  await page.locator('.toolbar [data-action="inventory"]').click();
  const buttons = await page.locator('.satchel-surface button').all();
  expect(buttons.length).toBeGreaterThan(1);
  for (const button of buttons) {
    await page.keyboard.press('Shift');
    await button.focus();
    const ring = await button.evaluate((node) => {
      const style = getComputedStyle(node);
      const reach = parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth);
      const box = node.getBoundingClientRect();
      const edges = node.closest('.panel-body')!.getBoundingClientRect();
      return {
        shown: node.matches(':focus-visible') && style.outlineStyle !== 'none',
        inside: box.left - reach >= edges.left - 0.5 && box.right + reach <= edges.right + 0.5,
      };
    });
    expect(ring.shown).toBe(true);
    expect(ring.inside).toBe(true);
  }
});

/** A name reached by the keyboard framed its marker in a smooth circle, unlike every tab. */
test('a name reached by the keyboard frames its marker square, as the tabs are', async ({
  page,
}) => {
  const state = parseSave(
    JSON.parse(await readFile('tests/fixtures/saves/v8-living-galilee-complete.json', 'utf8')),
  ).state;
  await ready(page, state);
  await dismiss(page);
  // A neighbour's name, standing over their head, rather than a story's marked target.
  const label = page.locator('.world-label.person[aria-label="Speak with Leah"]');
  await expect(label).toBeVisible();
  await page.keyboard.press('Shift');
  await label.focus();
  const ring = await label.locator('.label-symbol').evaluate((node) => {
    const style = getComputedStyle(node);
    return {
      shown:
        node.closest('.world-label')!.matches(':focus-visible') && style.outlineStyle !== 'none',
      radius: style.borderTopLeftRadius,
    };
  });
  expect(ring.shown).toBe(true);
  expect(ring.radius).toBe('0px');
});
