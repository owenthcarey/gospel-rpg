import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { parseSave } from '../../src/persistence/schema';
import { dismiss, exported, ready, settled } from '../helpers/connection-browser';

test('typing in the chatbox speaks overhead without moving or interacting', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'The chat line belongs to the desktop frame');
  await ready(page);
  await settled(page);
  const before = await exported(page);
  await page.getByRole('button', { name: 'Close menu', exact: true }).click();
  const player = page.locator('#minimap-player');
  const position = await player.getAttribute('transform');
  await page.locator('#game-canvas').focus();
  await page.keyboard.press('Enter');
  const chat = page.getByRole('textbox', { name: 'Say something aloud' });
  await expect(chat).toBeFocused();
  // Letter keys type; they neither walk nor interact while the chat line has focus.
  await page.keyboard.type('wasd e Peace to you');
  await page.waitForTimeout(400);
  await expect(player).toHaveAttribute('transform', position!);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.keyboard.press('Enter');
  await expect(chat).toHaveValue('');
  await expect(page.locator('.traveler-speech')).toBeVisible();
  // As the classic chat did, the first letter of what is said is raised to a capital.
  await expect(page.locator('.traveler-speech')).toHaveText('Wasd e Peace to you');
  await expect(page.locator('.chat-log .chat-said').last()).toHaveText('Wasd e Peace to you');
  // Public shows only what was said aloud; Game shows only the game's own lines.
  const lines = page.getByRole('group', { name: 'Chat lines' });
  const log = page.locator('.chat-log');
  await lines.getByRole('button', { name: 'Public' }).click();
  await expect(lines.getByRole('button', { name: 'Public' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(log.locator('li')).toHaveCount(1);
  await lines.getByRole('button', { name: 'Game' }).click();
  await expect(log).toContainText('Welcome to The Way');
  await expect(log).not.toContainText('Peace to you');
  await lines.getByRole('button', { name: 'All' }).click();
  await expect(log).toContainText('Peace to you');
  await chat.focus();
  await page.keyboard.press('Escape');
  await expect(page.locator('#game-canvas')).toBeFocused();
  // Speech is only a moment: it fades on its own and never changes the journey.
  await expect(page.locator('.traveler-speech')).toBeHidden({ timeout: 10_000 });
  await page.getByRole('button', { name: 'Recent game messages', exact: true }).click();
  await expect(page.locator('.message-list')).not.toContainText('Peace to you');
  const after = await exported(page);
  expect({ ...after, playTime: before.playTime }).toEqual(before);
});

test('names nearby step clear of what the traveler says overhead', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The chat line belongs to the desktop frame');
  // Beside the courtyard table, whose name stood exactly where the traveler's words float at
  // this size of window.
  await page.setViewportSize({ width: 1280, height: 800 });
  const state = parseSave(
    JSON.parse(await readFile('tests/fixtures/saves/v6-living-capernaum.json', 'utf8')),
  ).state;
  await ready(page, state);
  await dismiss(page);
  await page.locator('#game-canvas').focus();
  await page.keyboard.press('Enter');
  await page.keyboard.type('Peace be with you');
  await page.keyboard.press('Enter');
  const speech = page.locator('.traveler-speech');
  await expect(speech).toBeVisible();
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const speech = document.querySelector<HTMLElement>('.traveler-speech')!;
          // A line that has already faded proves nothing.
          if (speech.hidden) return ['(faded)'];
          const said = speech.getBoundingClientRect();
          return [...document.querySelectorAll<HTMLElement>('.world-label:not([hidden])')]
            .filter((label) => {
              const r = label.getBoundingClientRect();
              return (
                r.width > 0 &&
                r.left < said.right &&
                r.right > said.left &&
                r.top < said.bottom &&
                r.bottom > said.top
              );
            })
            .map((label) => label.textContent?.trim());
        }),
      { timeout: 3_000 },
    )
    .toEqual([]);
});
