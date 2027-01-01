import { expect, test, type Page } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { parseSave } from '../../src/persistence/schema';
import { dismiss, exported, ready, settled } from '../helpers/connection-browser';
import {
  painted,
  readingPosition,
  storyRegister,
  track,
  trackingAtReadingBoundary,
} from '../helpers/journal-browser';

async function focusedReplacementFilter(page: Page) {
  await page.evaluate(() => {
    const overlay = document.querySelector('#overlay')!;
    const previous = overlay.querySelector('.panel');
    const observer = new MutationObserver(() => {
      if (overlay.querySelector('.panel') === previous) return;
      const filter = overlay.querySelector<HTMLSelectElement>('[data-journal-filter]');
      if (!filter) return;
      filter.focus();
      observer.disconnect();
    });
    observer.observe(overlay, { childList: true });
  });
}

/** Where the open story begins below the top of the journal's page, and how tall that page is. */
const storyHead = (page: Page) =>
  page.locator('.panel-body').evaluate((body) => ({
    head:
      body.querySelector('.story-status-tabs')!.nextElementSibling!.getBoundingClientRect().top -
      body.getBoundingClientRect().top,
    room: body.clientHeight,
    scrolled: body.scrollTop > 0,
  }));

/** Hold one native save completion while the existing Journal remains available to the reader. */
async function heldSave(page: Page) {
  return page.evaluateHandle(() => {
    const put = IDBObjectStore.prototype.put;
    let armed = true;
    let holding = false;
    let release: (() => void) | undefined;
    IDBObjectStore.prototype.put = function (...args) {
      const request = put.apply(this, args);
      if (this.name !== 'saves' || args[1] !== 'auto' || !armed) return request;
      armed = false;
      let released = false;
      request.addEventListener('success', (event) => {
        if (released) return;
        event.stopImmediatePropagation();
        holding = true;
        release = () => {
          released = true;
          holding = false;
          request.dispatchEvent(new Event('success'));
        };
      });
      return request;
    };
    return {
      holding: () => holding,
      release: () => release?.(),
      dispose() {
        IDBObjectStore.prototype.put = put;
        release?.();
      },
    };
  });
}

test('keyboard story tracking retains its selected row while opening a story starts its reading view', async ({
  page,
  isMobile,
}, info) => {
  const journey = await storyRegister(page, isMobile);
  await page.locator(track).scrollIntoViewIfNeeded();
  await page.locator(track).focus();
  const before = await readingPosition(page);
  expect(before.visible).toBe(true);
  expect(before.scrollTop).toBeGreaterThan(0);
  await page.locator(track).press('Enter');
  await settled(page);
  await expect(page.locator(track)).toHaveText('Tracked');
  await painted(page);
  await expect(page.locator(track)).toBeFocused();
  const after = await readingPosition(page);
  expect(after.visible).toBe(true);
  expect(Math.abs(after.scrollTop - before.scrollTop)).toBeLessThanOrEqual(1);
  await expect(page.locator('.panel')).toHaveCSS('opacity', '1');
  await page.screenshot({ path: info.outputPath('tracked-story-retained.png'), scale: 'css' });
  await writeFile(
    info.outputPath('tracked-story-position.json'),
    JSON.stringify({ before, after }),
  );

  await page.locator('.story-register [data-action="open-story"][data-value="neighbors"]').click();
  await settled(page);
  await expect(page.locator('[data-journal-filter]')).toHaveValue('neighbors');
  await expect(page.getByRole('button', { name: 'Close menu', exact: true })).toBeFocused();
  // The story is read from its head, in the upper half of the page.
  const { head, room } = await storyHead(page);
  expect(head).toBeGreaterThanOrEqual(0);
  expect(head).toBeLessThanOrEqual(room / 2);
  const saved = await exported(page);
  expect({ ...saved, tracking: journey.tracking, playTime: journey.playTime }).toEqual(journey);
  expect(saved.tracking).toBe('neighbors');
});

// The page's tabs and filters filled a phone held sideways, and the story asked for lay unseen.
test('a story opened by name is in view, with the filters above it where there is room', async ({
  page,
  isMobile,
}) => {
  await storyRegister(page, isMobile);
  const open = page.locator('.story-register [data-action="open-story"][data-value="neighbors"]');
  const stories = page.locator('[data-action="journal-category"][data-value="stories"]');
  for (const [width, height, scrolled] of [
    [844, 390, true],
    [390, 844, true],
    [768, 1024, false],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.locator('[data-journal-filter]').selectOption('all');
    await open.click();
    await expect(page.locator('[data-journal-filter]')).toHaveValue('neighbors');
    const place = await storyHead(page);
    expect(place.head, `${width}×${height}`).toBeGreaterThanOrEqual(0);
    expect(place.head, `${width}×${height}`).toBeLessThanOrEqual(place.room / 2);
    expect(place.scrolled, `${width}×${height}`).toBe(scrolled);
    await expect(stories).toHaveAttribute('aria-pressed', 'true');
  }
});

test('native pointer story tracking keeps the scrolled row after leaving a preference control', async ({
  page,
  isMobile,
}, info) => {
  const journey = await storyRegister(page, isMobile);
  await page.locator('[data-journal-filter]').focus();
  await page.locator(track).scrollIntoViewIfNeeded();
  const before = await readingPosition(page);
  expect(before.visible).toBe(true);
  expect(before.scrollTop).toBeGreaterThan(0);
  if (isMobile) await page.locator(track).tap();
  else await page.locator(track).click();
  await settled(page);
  await expect(page.locator(track)).toHaveText('Tracked');
  await painted(page);
  const after = await readingPosition(page);
  expect(after.visible).toBe(true);
  expect(Math.abs(after.scrollTop - before.scrollTop)).toBeLessThanOrEqual(1);
  await expect(page.locator('.panel')).toHaveCSS('opacity', '1');
  await page.screenshot({
    path: info.outputPath('pointer-tracked-story-retained.png'),
    scale: 'css',
  });
  await writeFile(
    info.outputPath('pointer-story-position.json'),
    JSON.stringify({ before, after }),
  );
  const saved = await exported(page);
  expect({ ...saved, tracking: journey.tracking, playTime: journey.playTime }).toEqual(journey);
  expect(saved.tracking).toBe('neighbors');
});

test('native pointer tracking reveals a row at the reading boundary after a save notice', async ({
  page,
  isMobile,
}, info) => {
  await trackingAtReadingBoundary(page, isMobile, info);
});

test('tracking and story status refreshes respect a later filter choice before the next paint', async ({
  page,
  isMobile,
}) => {
  const journey = await storyRegister(page, isMobile);
  const filter = page.locator('[data-journal-filter]');
  await page.locator(track).scrollIntoViewIfNeeded();
  await page.locator(track).focus();
  await focusedReplacementFilter(page);
  await page.locator(track).press('Enter');
  await settled(page);
  await painted(page);
  await expect(filter).toBeFocused();
  await expect(filter).toBeInViewport({ ratio: 1 });

  const available = page.locator('[data-action="journal-status"][data-value="available"]');
  await available.focus();
  await available.press('Enter');
  await settled(page);
  await painted(page);
  await expect(available).toHaveAttribute('aria-pressed', 'true');
  await expect(available).toBeFocused();
  const completed = page.locator('[data-action="journal-status"][data-value="completed"]');
  await completed.focus();
  await focusedReplacementFilter(page);
  await completed.press('Enter');
  await settled(page);
  await painted(page);
  await expect(completed).toHaveAttribute('aria-pressed', 'true');
  await expect(filter).toBeFocused();
  await expect(filter).toBeInViewport({ ratio: 1 });
  const saved = await exported(page);
  expect({ ...saved, tracking: journey.tracking, playTime: journey.playTime }).toEqual(journey);
  expect(saved.tracking).toBe('neighbors');
});

test('a delayed tracking save preserves the reader’s newer old-surface control and footer Close', async ({
  page,
  isMobile,
}, info) => {
  const journey = await storyRegister(page, isMobile);
  const positions = [];
  for (const [story, selector] of [
    ['neighbors', '.journey-tools [data-action="recap"]'],
    ['village', '.panel-footer [data-action="close"]'],
  ]) {
    const target = page.locator(
      `.story-register [data-action="track-story"][data-value="${story}"]`,
    );
    await target.scrollIntoViewIfNeeded();
    await target.focus();
    const panel = await page.locator('.panel').elementHandle();
    const probe = await heldSave(page);
    try {
      await target.press('Enter');
      await expect.poll(() => probe.evaluate((probe) => probe.holding())).toBe(true);
      await expect(page.locator('#ui')).toHaveAttribute('data-action-pending', 'true');
      expect(await panel!.evaluate((element) => element.isConnected)).toBe(true);
      const choice = page.locator(selector!);
      await choice.focus();
      await expect(choice).toBeFocused();
      const scroll = await page.locator('.panel-body').evaluate((body) => body.scrollTop);
      await probe.evaluate((probe) => probe.release());
      await settled(page);
      await painted(page);
      expect(await panel!.evaluate((element) => element.isConnected)).toBe(false);
      await expect(choice).toBeFocused();
      const retained = await page.locator('.panel-body').evaluate((body) => body.scrollTop);
      expect(Math.abs(retained - scroll)).toBeLessThanOrEqual(1);
      positions.push({ story, selector, scroll, retained });
    } finally {
      await probe.evaluate((probe) => probe.dispose());
      await probe.dispose();
      await panel?.dispose();
    }
  }
  await expect(page.getByRole('button', { name: 'Close menu', exact: true })).not.toBeFocused();
  await page.screenshot({ path: info.outputPath('delayed-save-footer-focus.png'), scale: 'css' });
  await writeFile(info.outputPath('delayed-save-position.json'), JSON.stringify(positions));
  const saved = await exported(page);
  expect({ ...saved, tracking: journey.tracking, playTime: journey.playTime }).toEqual(journey);
  expect(saved.tracking).toBe('village');
});

test('a story filter pressed part-way down the journal stays under the pointer', async ({
  page,
}) => {
  const save = await readFile('tests/fixtures/saves/v7-road-investigation.json', 'utf8');
  // A phone held wide, where the page once went back to its top and left the pressed filter
  // mostly under the window's foot.
  await page.setViewportSize({ width: 667, height: 330 });
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await page.locator('.toolbar [data-action="journal"]').click();
  const journal = page.getByRole('dialog', { name: 'A traveler’s journal' });
  await journal.locator('[data-action="journal-category"][data-value="stories"]').first().click();
  const body = journal.locator('.panel-body');
  const filter = (value: string) =>
    journal.locator(`[data-action="journal-status"][data-value="${value}"]`);
  await expect(filter('available')).toBeVisible();
  /** Where a filter stands in the journal's page, and how far the page has scrolled. */
  const place = (value: string) =>
    body.evaluate((node, value) => {
      const button = node.querySelector(`[data-action="journal-status"][data-value="${value}"]`)!;
      const top = node.getBoundingClientRect().top + node.clientTop;
      const box = button.getBoundingClientRect();
      return {
        top: Math.round(box.top - top),
        whole: box.top >= top - 0.5 && box.bottom <= top + node.clientHeight + 0.5,
        scrolled: Math.round(node.scrollTop),
      };
    }, value);
  // The reader scrolls the filters up to the head of the page, then presses each in turn.
  await body.evaluate((node) => {
    const button = node.querySelector('[data-action="journal-status"]')!;
    node.scrollTop += button.getBoundingClientRect().top - node.getBoundingClientRect().top - 20;
  });
  const before = await place('available');
  expect(before.scrolled).toBeGreaterThan(100);
  for (const value of ['available', 'completed', 'all', 'all']) {
    await filter(value).click();
    await expect(filter(value)).toHaveAttribute('aria-pressed', 'true');
    await expect(filter(value)).toBeFocused();
    expect(await place(value), value).toMatchObject({ whole: true, scrolled: before.scrolled });
    expect((await place('available')).top, value).toBe(before.top);
  }
  // A finger's tap in Safari leaves the button unfocused; the page keeps its place all the same.
  await filter('available').evaluate((button) => {
    (document.activeElement as HTMLElement | null)?.blur();
    (button as HTMLElement).click();
  });
  await expect(filter('available')).toHaveAttribute('aria-pressed', 'true');
  expect(await place('available')).toMatchObject({ whole: true, scrolled: before.scrolled });
  // The story drop-down beside them is a filter of the same page, and holds it the same way.
  await journal.locator('[data-journal-filter]').selectOption({ index: 1 });
  await expect(journal.locator('[data-journal-filter]')).not.toHaveValue('all');
  const room = await body.evaluate((node) => node.scrollHeight - node.clientHeight);
  expect(await body.evaluate((node) => Math.round(node.scrollTop))).toBe(
    Math.min(before.scrolled, room),
  );
  // Another part of the journal is another page, and begins at its head.
  await journal.locator('[data-action="journal-category"][data-value="people"]').first().click();
  await expect.poll(() => body.evaluate((node) => node.scrollTop)).toBe(0);
});

/**
 * The road's and Galilee's story sections were drawn for every story the journal was filtered
 * to, empty for any other, and their margins stood as a blank band before Recent memories.
 */
test('a journal filtered to one story leaves out the sections of others', async ({ page }) => {
  await page.setViewportSize({ width: 414, height: 736 });
  const save = JSON.parse(
    await readFile('tests/fixtures/saves/v8-supply-on-the-road.json', 'utf8'),
  );
  await ready(page, parseSave(save).state);
  await dismiss(page);
  await settled(page);
  await page.locator('.toolbar [data-action="journal"]').click();
  await page
    .locator('#overlay .journal-categories [data-action="journal-category"][data-value="stories"]')
    .click();
  const filter = page.locator('[data-journal-filter]');
  await expect(filter).toBeVisible();
  const values = await filter
    .locator('option')
    .evaluateAll((options) => options.map((option) => (option as HTMLOptionElement).value));
  expect(values).toContain('home');
  for (const value of values) {
    await filter.selectOption(value);
    await expect(filter).toHaveValue(value);
    // No named section stands empty, and none leaves its margins as a gap.
    expect(
      await page.evaluate(() =>
        [...document.querySelectorAll('#overlay .panel-body section')]
          .filter((section) => !section.children.length)
          .map((section) => section.getAttribute('aria-label') ?? section.className),
      ),
      value,
    ).toEqual([]);
  }
});

/**
 * The parts of a story's own page: Ruth's evidence touched the note above it, the stop to walk to
 * next was the faintest of Neri's route and stood out of line, a chapter's transcript was one bar
 * across the page, and the button under the memories touched the last one's rule.
 */
test('a story’s page keeps its parts apart and in line', async ({ page }) => {
  const read = async (file: string, story: string) => {
    const save = await readFile(`tests/fixtures/saves/${file}.json`, 'utf8');
    await ready(page, parseSave(JSON.parse(save)).state);
    await dismiss(page);
    await page.locator('#hud [data-action="journal"]').first().click();
    await page.locator('[data-action="journal-category"][data-value="stories"]').first().click();
    await page.locator('[data-journal-filter]').selectOption(story);
  };
  await read('v11-lane-amphora-crossing-high', 'belonging');
  const evidence = page.locator('.thread-evidence');
  await expect(evidence).toBeVisible();
  expect(
    await evidence.evaluate(
      (card) =>
        card.getBoundingClientRect().top -
        card.previousElementSibling!.getBoundingClientRect().bottom,
    ),
  ).toBeGreaterThanOrEqual(12);
  const memories = page.locator('.panel-body [data-value="memories"]').last();
  expect(
    await memories.evaluate((button) => {
      const entries = document.querySelectorAll('.panel-body .journal-entry');
      return (
        button.getBoundingClientRect().top -
        entries[entries.length - 1]!.getBoundingClientRect().bottom
      );
    }),
  ).toBeGreaterThanOrEqual(8);

  await read('v7-companion-waiting', 'company');
  const route = await page.locator('.company-route li').evaluateAll((stops) =>
    stops.map((stop) => ({
      left: Math.round(stop.querySelector('strong')!.getBoundingClientRect().left),
      ink: getComputedStyle(stop.querySelector('strong')!).color,
      now: stop.getAttribute('aria-current') === 'step',
    })),
  );
  expect(new Set(route.map((stop) => stop.left)).size).toBe(1);
  expect(route.filter((stop) => stop.now).map((stop) => stop.ink)).toEqual(['rgb(0, 0, 128)']);

  await read('v10-way-home-complete', 'roof');
  const transcript = page.locator('.panel-body [data-action="transcript"]');
  await expect(transcript).toHaveText('Read Through the roof transcript');
  const { width, across } = await transcript.evaluate((button) => ({
    width: button.getBoundingClientRect().width,
    across: button.closest('.panel-body')!.clientWidth,
  }));
  expect(width).toBeLessThan(across * 0.8);
});

test('a story opened before its time says which it is and what it waits for', async ({ page }) => {
  const save = await readFile('tests/fixtures/saves/v2-complete-prelude.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await page.locator('.toolbar [data-action="journal"]').click();
  await page
    .locator('#overlay [data-action="journal-category"][data-value="stories"]')
    .first()
    .click();
  const stories = page.locator('#overlay [data-journal-filter]');
  for (const [id, title] of [
    ['table', 'A table for neighbors'],
    ['crossing', 'A sheltered way'],
    ['home', 'The way home'],
    ['storm', 'Peace, be still'],
  ] as const) {
    await stories.selectOption(id);
    const card = page.locator('#overlay .campaign-stories article');
    await expect(card.getByRole('heading', { name: title })).toBeVisible();
    await expect(card.locator('.status-pill')).toHaveText('unavailable');
    await expect(card).toContainText('Available after your reflection in');
  }
  // An account's words wait for nothing, as the page's own note says.
  await page.locator('#overlay [data-action="transcript"][data-value="storm"]').click();
  await expect(page.locator('#overlay .transcript-beat').first()).toBeVisible();
});
