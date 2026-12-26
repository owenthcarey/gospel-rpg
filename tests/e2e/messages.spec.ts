import { test, expect } from '@playwright/test';
import { ready, settled, dismiss } from '../helpers/connection-browser';
import { openingGuidance } from '../../src/content/presence';
import { newGame } from '../../src/game/types';

test('game messages remain readable after toasts fade and leave the traveler unchanged', async ({
  page,
}) => {
  await ready(page);
  await page.getByRole('button', { name: 'Settings and saves', exact: true }).click();
  await page.locator('[data-setting="textSize"]').selectOption('large');
  await dismiss(page);
  const player = page.locator('#minimap-player');
  const position = await player.getAttribute('transform');
  await page.locator('#game-canvas').focus();
  await page.keyboard.press('e');
  await expect(page.locator('#toast')).toContainText('Move closer');
  await page.keyboard.press('e');
  await expect(page.locator('#toast')).toBeHidden({ timeout: 10_000 });
  const messages = page.getByRole('button', { name: 'Recent game messages', exact: true });
  await messages.click();
  await expect(page.getByRole('dialog')).toContainText('Game messages');
  await expect(page.locator('.message-list')).toContainText('Move closer');
  await expect(page.locator('.message-repeat')).toContainText('×2');
  expect(
    await page
      .locator('.message-list li')
      .first()
      .evaluate((row) => parseFloat(getComputedStyle(row).fontSize)),
  ).toBeGreaterThanOrEqual(16);
  await expect(messages).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('button', { name: 'Close menu', exact: true })).toBeFocused();
  await page.keyboard.press('Escape');
  await settled(page);
  await expect(messages).toHaveAttribute('aria-expanded', 'false');
  await expect(messages).toBeFocused();
  await expect(player).toHaveAttribute('transform', position!);
  await expect(page.locator('.message-count')).toBeHidden();
  await page.locator('#game-canvas').press('e');
  await expect(page.locator('#toast')).toBeVisible();
  await messages.click();
  await expect(page.locator('#toast')).toBeHidden();
  await expect(page.locator('.message-repeat')).toContainText('×3');
  await page.keyboard.press('Escape');
});

test('the chat tabs hold still as the unread count comes and goes', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The chat tabs belong to the desktop frame.');
  await ready(page);
  const tabs = page.locator('.control-hints > .chat-filters');
  await expect(tabs).toBeVisible();
  const left = () => tabs.evaluate((node) => node.getBoundingClientRect().left);
  const resting = await left();
  await page.locator('#game-canvas').focus();
  await page.keyboard.press('e');
  await expect(page.locator('.message-count')).toBeVisible();
  expect(await left()).toBe(resting);
  // The longest count the button shows fits the same width.
  await page.locator('.message-count').evaluate((count) => (count.textContent = '9+'));
  expect(await left()).toBe(resting);
  await page.getByRole('button', { name: 'Recent game messages', exact: true }).click();
  await page.keyboard.press('Escape');
  await settled(page);
  await expect(page.locator('.message-count')).toBeHidden();
  expect(await left()).toBe(resting);
});

/** The chat bar cut “…The map can guide you.” off at “guic”, with no ellipsis to show it. */
test('each opening guidance line fits whole in the chat bar', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The one-line chat bar belongs to the desktop frame.');
  const lines = new Set<string>();
  for (const quest of ['not-started', 'gathering', 'delivered'] as const)
    for (const inventory of [[], ['net'], ['net', 'bread']]) {
      const state = newGame();
      Object.assign(state, { quest, inventory });
      const line = openingGuidance(state);
      if (line) lines.add(line);
    }
  expect(lines.size).toBe(4);
  await ready(page);
  const hint = page.locator('.control-hints > span').first();
  await expect(hint).toBeVisible();
  for (const line of lines) {
    const fit = await hint.evaluate((node, text) => {
      node.textContent = text;
      return { needed: node.scrollWidth, room: node.clientWidth };
    }, line);
    expect(fit.needed, line).toBeLessThanOrEqual(fit.room);
  }
  // A line that could not fit would at least end in an ellipsis.
  expect(await hint.evaluate((node) => getComputedStyle(node).display)).toBe('block');
});

/**
 * The chatbox and Messages belong to the play session, and a journey begun or imported over
 * another kept the other's lines above its own: an imported journey on the road still read
 * "Welcome to Capernaum. Speak with Simon by the boats to begin.", and a second new journey
 * counted that welcome twice.
 */
test('a journey that replaces another starts its chat and Messages afresh', async ({
  page,
  isMobile,
}) => {
  await ready(page);
  await page.locator('#game-canvas').focus();
  await page.keyboard.press('e');
  await expect(page.locator('#toast')).toContainText('Move closer');
  const settings = page.getByRole('button', { name: 'Settings and saves', exact: true });
  const messages = page.getByRole('button', { name: 'Recent game messages', exact: true });
  const said = async () => {
    await messages.click();
    const lines = await page.locator('.message-list li').allTextContents();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    return lines.map((line) => line.trim());
  };
  expect((await said()).join(' ')).toContain('Move closer');
  // A new journey over this one: its welcome is said once, and nothing older is kept.
  await settings.click();
  await page.getByRole('button', { name: 'Start a new journey…' }).click();
  await page.getByRole('button', { name: 'Begin a new journey', exact: true }).click();
  await expect(page.locator('#toast')).toContainText('Welcome to Capernaum');
  expect(await said()).toEqual(['Welcome to Capernaum. Speak with Simon by the boats to begin.']);
  // An imported journey on the road is not welcomed to Capernaum by the one it replaced.
  await settings.click();
  await page
    .locator('#import-save')
    .setInputFiles('tests/fixtures/saves/v7-road-investigation.json');
  await expect(page.locator('#toast')).toContainText('Your imported journey is ready');
  expect(await said()).toEqual([
    'Your imported journey is ready. Open Journey recap in the journal to see where you left off.',
  ]);
  await expect(page.locator('.message-count')).toBeHidden();
  if (isMobile) return;
  // The desktop chatbox opens on the game's own greeting, then the journey's first line.
  await expect(page.locator('.chat-log li')).toHaveText([
    'Welcome to The Way.',
    'Your imported journey is ready. Open Journey recap in the journal to see where you left off.',
  ]);
});

test('a message window with nothing in it yet reads in whole pixels', async ({ page }) => {
  await ready(page);
  // A journey come back to starts its messages afresh.
  await page.reload();
  await page.getByRole('button', { name: 'Continue your journey', exact: true }).click();
  await settled(page);
  await page.getByRole('button', { name: 'Recent game messages', exact: true }).click();
  const empty = page.locator('.message-history-empty');
  await expect(empty).toBeVisible();
  // The size of the messages it stands in for; at 16px the face's drawing fell between pixels.
  await expect(empty).toHaveCSS('font-size', '12px');
});
