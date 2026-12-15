import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { parseSave } from '../../src/persistence/schema';
import { dismiss, ready, settled } from '../helpers/connection-browser';

/** Visible lines of the reading that its fold cuts through, as the reading stands now. */
const cutLines = (page: Page) =>
  page.evaluate(() => {
    const reading = document.querySelector<HTMLElement>('#scene-controls .scene-reading')!;
    const fold = reading.getBoundingClientRect().top + reading.clientTop + reading.clientHeight;
    const walker = document.createTreeWalker(reading, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    const cut: string[] = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement!;
      if (!node.textContent!.trim() || parent.closest('.sr-only') || !parent.checkVisibility())
        continue;
      range.selectNodeContents(node);
      for (const rect of range.getClientRects())
        if (rect.width && rect.top < fold - 1 && rect.bottom > fold + 1)
          cut.push(node.textContent!.trim().slice(0, 40));
    }
    return cut;
  });

/**
 * On a phone a scene's reading ran out through the middle of the Scripture's first line, its
 * letters sliced above the cue that says the Scripture is below.
 */
test('a scene’s reading stops between two lines on a phone', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile-chromium', 'A phone’s short reading.');
  for (const fixture of ['v7-nain-checkpoint', 'v9-storm-waking']) {
    const save = await readFile(`tests/fixtures/saves/${fixture}.json`, 'utf8');
    await page.setViewportSize({ width: 390, height: 844 });
    await ready(page, parseSave(JSON.parse(save)).state);
    const reading = page.locator('#scene-controls .scene-reading');
    await expect(reading).toBeVisible();
    await expect(page.locator('#scene-controls .scene-more')).toBeVisible();
    await expect.poll(() => cutLines(page), { message: fixture }).toEqual([]);
    // Turned on its side and back, the reading still ends on a whole line.
    await page.setViewportSize({ width: 844, height: 390 });
    await expect.poll(() => cutLines(page), { message: `${fixture} held wide` }).toEqual([]);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect.poll(() => cutLines(page), { message: `${fixture} upright again` }).toEqual([]);
  }
});

/** Visible lines of a neighbour's speech that the answers pinned below it cut through. */
const cutSpeech = (page: Page) =>
  page.evaluate(() => {
    const speech = document.querySelector<HTMLElement>('.conversation-context > .panel-body')!;
    const answers = speech.querySelector(':scope > .context-actions')!;
    const fold = answers.getBoundingClientRect().top;
    const walker = document.createTreeWalker(speech, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    const cut: string[] = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement!;
      if (!node.textContent!.trim() || answers.contains(parent) || !parent.checkVisibility())
        continue;
      range.selectNodeContents(node);
      for (const rect of range.getClientRects())
        if (rect.width && rect.top < fold - 1 && rect.bottom > fold + 1)
          cut.push(node.textContent!.trim().slice(0, 40));
    }
    return cut;
  });

/**
 * In a short desktop window a neighbour's long speech ran under the answers pinned below it, the
 * last line sliced through its letters. A notice fading from the window gave the speech more
 * room without refitting it.
 */
test('a neighbour’s long speech stops between two lines above the answers', async ({
  page,
}, info) => {
  const sizes =
    info.project.name === 'mobile-chromium'
      ? [
          { width: 844, height: 390 },
          { width: 568, height: 320 },
        ]
      : [{ width: 1001, height: 560 }];
  const save = await readFile('tests/fixtures/saves/v8-living-galilee-complete.json', 'utf8');
  await page.setViewportSize(sizes[0]!);
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await settled(page);
  await page.locator('#nearby-action').click();
  const speech = page.locator('.conversation-context > .panel-body');
  await expect(speech).toBeVisible();
  for (const size of sizes) {
    await page.setViewportSize(size);
    // The speech runs below the answers here, so there is a fold to fall between lines.
    await expect
      .poll(() => speech.evaluate((node) => node.scrollHeight > node.clientHeight + 1))
      .toBe(true);
    await expect
      .poll(() => cutSpeech(page), { message: `${size.width}×${size.height}` })
      .toEqual([]);
  }
  // A notice shown in the window takes room from the speech; once it fades, the speech has
  // that room back and still stops between two lines.
  await expect(page.locator('#toast')).toBeHidden({ timeout: 10_000 });
  await expect.poll(() => cutSpeech(page), { message: 'notice gone' }).toEqual([]);
});
