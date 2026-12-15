import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { importSave } from '../../src/persistence/schema';
import { pixelIcon } from '../../src/ui/pixel-icons';
import { exported, ready, settled, visit } from '../helpers/connection-browser';

test('completing a story unrolls the congratulations scroll once and adds a chat line', async ({
  page,
}) => {
  const state = importSave(
    await readFile('tests/fixtures/saves/v3-complete-village.json', 'utf8'),
  ).state;
  // Ezra's story with every memory found, one conversation from complete.
  state.villageStory = 'exploring';
  state.villageMemory = null;
  state.journal = state.journal.filter((id) => id !== 'ezra-memory');
  await ready(page, state);
  await visit(page, 'ezra');
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /The voices at the well/ }).click();
  await settled(page);
  for (let i = 0; i < 4; i++) {
    const remember = dialog.getByRole('button', { name: /Remember this morning/ });
    if (await remember.isVisible()) break;
    // A lone answer carries no key number, so take the first answer by its place.
    await dialog.locator('.dialogue-choices button').first().click();
    await settled(page);
  }
  // Drops leave within two seconds, so record each as it arrives rather than racing it.
  await page.evaluate(() => {
    const seen: string[] = [],
      icons: string[] = [];
    Object.assign(window, { gainDrops: seen, gainIcons: icons });
    new MutationObserver((records) => {
      for (const record of records)
        for (const node of record.addedNodes)
          if (node instanceof HTMLElement && node.classList.contains('gain-drop')) {
            seen.push(node.textContent ?? '');
            icons.push(node.querySelector('svg')?.outerHTML ?? '');
          }
    }).observe(document.querySelector('.gain-drops')!, { childList: true });
  });
  await dialog.getByRole('button', { name: /Remember this morning/ }).click();
  await settled(page);

  const scroll = page.locator('.story-scroll');
  await expect(scroll).toBeVisible();
  await expect(scroll).toContainText('Congratulations!');
  await expect(scroll).toContainText('An ordinary morning');
  // The reward is drawn as a pixel item, as the tab icons are, not as a line drawing.
  await expect(scroll.locator('.story-scroll-art .pixel-icon')).toHaveCount(1);
  await expect(scroll.locator('.story-scroll-art .icon')).toHaveCount(0);
  await expect(scroll).toHaveAttribute('aria-hidden', 'true');
  // Gains rise beside the orbs as classic drops, decorative and gone on their own.
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { gainDrops: string[] }).gainDrops))
    .toEqual(['+1 Memory', '+1 Story point']);
  // Each drop carries its own icon, as a classic drop shows its skill: the journal for a
  // memory, the scroll for a story point.
  const icons = await page.evaluate(
    (expected) => {
      const parse = (svg: string) => {
        const host = document.createElement('div');
        host.innerHTML = svg;
        return host.firstElementChild!.outerHTML;
      };
      return {
        seen: (window as unknown as { gainIcons: string[] }).gainIcons,
        expected: expected.map(parse),
      };
    },
    [pixelIcon('journal'), pixelIcon('scroll')],
  );
  expect(icons.seen).toEqual(icons.expected);
  await expect(page.locator('.gain-drop')).toHaveCount(0, { timeout: 5_000 });
  // A passing celebration: it never takes focus and leaves on its own.
  expect(await scroll.evaluate((node) => node.contains(document.activeElement))).toBe(false);
  await expect(scroll).toHaveCount(0, { timeout: 10_000 });

  // The chatbox keeps the line; the Messages history keeps only real feedback.
  await expect(
    page.locator('.chat-log [data-chat="celebration"]', { hasText: 'An ordinary morning' }),
  ).toContainText('Congratulations, you’ve completed a story');
  await page.getByRole('button', { name: 'Recent game messages', exact: true }).click();
  await expect(page.locator('.message-list')).not.toContainText('Congratulations');

  const after = await exported(page);
  expect(after.villageStory).toBe('complete');
});
