import { test, expect, type Page } from '@playwright/test';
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

/** It hung over the journal's own tabs when the journal was opened on the heels of a story. */
test('a window opened over the congratulations scroll puts it away', async ({ page }) => {
  const state = importSave(
    await readFile('tests/fixtures/saves/v3-complete-village.json', 'utf8'),
  ).state;
  state.villageStory = 'exploring';
  state.villageMemory = null;
  state.journal = state.journal.filter((id) => id !== 'ezra-memory');
  await ready(page, state);
  await visit(page, 'ezra');
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /The voices at the well/ }).click();
  await settled(page);
  await dialog.getByRole('button', { name: /Sit with Ezra a little longer/ }).click();
  await expect(dialog.getByRole('button', { name: /Remember this morning/ })).toBeVisible();
  await settled(page);
  // The scroll stays 6.4 s, which a slow machine could spend on the next two questions.
  const left = await page.evaluate(
    () =>
      new Promise<boolean>((done) => {
        const scroll = () => document.querySelector('.story-scroll');
        // The talk closes itself once the scroll is up. The journal is opened after it, pressed
        // for again while the game is still busy with the talk.
        const look = () => {
          if (document.querySelector('#overlay .journal-reading')) return done(!!scroll());
          if (scroll() && !document.querySelector('#overlay')!.firstElementChild)
            document.querySelector<HTMLElement>('.toolbar [data-action="journal"]')!.click();
          return requestAnimationFrame(look);
        };
        document
          .querySelector<HTMLElement>('.dialogue-choices button[data-action="choice"]')!
          .click();
        look();
      }),
  );
  await expect(page.locator('#overlay .journal-reading')).toBeVisible();
  expect(left).toBe(false);
});

/** Ezra's story, one answer from complete. */
async function lastQuestion(page: Page): Promise<void> {
  const state = importSave(
    await readFile('tests/fixtures/saves/v3-complete-village.json', 'utf8'),
  ).state;
  state.villageStory = 'exploring';
  state.villageMemory = null;
  state.journal = state.journal.filter((id) => id !== 'ezra-memory');
  await ready(page, state);
  await visit(page, 'ezra');
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /The voices at the well/ }).click();
  await settled(page);
  await dialog.getByRole('button', { name: /Sit with Ezra a little longer/ }).click();
  await expect(dialog.getByRole('button', { name: /Remember this morning/ })).toBeVisible();
  await settled(page);
}

/**
 * On a phone the scroll cut the story card's heading through and lay half across the notice of
 * the same news, so that one line of it stuck out from beneath the roll.
 */
for (const [width, height] of [
  [320, 568],
  [844, 390],
] as const)
  test(`the congratulations scroll cuts no words through at ${width} by ${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await lastQuestion(page);
    // Read in the page, frame by frame: the scroll and the notice both leave on their own.
    const seen = await page.evaluate(
      () =>
        new Promise<{ cardTop: number; top: number; overNotice: boolean; opacity: string }>(
          (done) => {
            const look = () => {
              const scroll = document.querySelector<HTMLElement>('.story-scroll');
              const notice = document.querySelector<HTMLElement>('#toast')!;
              const card = document.querySelector<HTMLElement>('.quest-card')!;
              const over =
                !!scroll &&
                !notice.hidden &&
                notice.getBoundingClientRect().top < scroll.offsetTop + scroll.offsetHeight;
              // The talk leaves first; then the card and the notice stand where they will.
              if (over && !document.querySelector('#overlay')!.firstElementChild && frames++ > 5)
                return done({
                  cardTop: Math.round(card.getBoundingClientRect().top),
                  top: scroll!.offsetTop,
                  overNotice: over,
                  opacity: getComputedStyle(notice).opacity,
                });
              return requestAnimationFrame(look);
            };
            let frames = 0;
            document
              .querySelector<HTMLElement>('.dialogue-choices button[data-action="choice"]')!
              .click();
            look();
          },
        ),
    );
    expect(seen.overNotice).toBe(true);
    expect(seen.opacity).toBe('0');
    if (width < 480) expect(seen.top).toBe(seen.cardTop);
    // The notice is not lost: its words are in Messages.
    await expect(page.locator('.story-scroll')).toHaveCount(0, { timeout: 10_000 });
    await expect(page.locator('#toast')).not.toHaveClass(/behind-scroll/);
    await page.getByRole('button', { name: 'Recent game messages', exact: true }).click();
    await expect(page.locator('.message-list')).toContainText('An ordinary morning complete');
  });

/** The scroll hides a notice of its own news, never a warning. */
test('the congratulations scroll gives way to a warning it would cover', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await lastQuestion(page);
  const seen = await page.evaluate(
    () =>
      new Promise<{ leftInItsOwnTime: boolean; opacity: string }>((done) => {
        const notice = document.querySelector<HTMLElement>('#toast')!;
        let warned = false,
          leaving = false;
        const look = () => {
          const scroll = document.querySelector<HTMLElement>('.story-scroll');
          // A scroll whose time is up fades first; one that gives way is gone at once.
          leaving ||= !!scroll?.classList.contains('leaving');
          if (!warned && notice.classList.contains('behind-scroll')) {
            notice.dataset.kind = 'warning';
            warned = true;
          } else if (warned && !scroll)
            return done({ leftInItsOwnTime: leaving, opacity: getComputedStyle(notice).opacity });
          return requestAnimationFrame(look);
        };
        document
          .querySelector<HTMLElement>('.dialogue-choices button[data-action="choice"]')!
          .click();
        look();
      }),
  );
  expect(seen.leftInItsOwnTime).toBe(false);
  expect(Number(seen.opacity)).toBeGreaterThan(0);
});

/** Over a piece of work the scroll lay across its words, and a place's plaque across the scroll. */
for (const [width, height] of [
  [1024, 640],
  [844, 390],
] as const)
  test(`the congratulations scroll hangs beside the work at ${width} by ${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    const state = importSave(
      await readFile('tests/fixtures/saves/v8-channel-prepared.json', 'utf8'),
    ).state;
    // The channel already carries water to the north basin; only the test and a memory are left.
    Object.assign(state.galilee.spring.turns, { entry: 1, turn: 3, north: 1 });
    await ready(page, state);
    await visit(page, 'spring-source');
    await page.locator('#overlay [data-value="spring-test"]').click();
    const finish = page.locator('#overlay [data-value="spring-finish-patience"]');
    await expect(finish).toBeVisible();
    await settled(page);
    const seen = await page.evaluate(
      () =>
        new Promise<{ scrollRight: number; workLeft: number; plaque: boolean }>((done) => {
          let frames = 0;
          const look = () => {
            const scroll = document.querySelector<HTMLElement>('.story-scroll');
            const work = document.querySelector('#overlay .work-panel');
            if (scroll && work && frames++ > 5)
              return done({
                scrollRight: scroll.getBoundingClientRect().right,
                workLeft: work.getBoundingClientRect().left,
                plaque: !!document.querySelector('.chapter-card'),
              });
            return requestAnimationFrame(look);
          };
          document
            .querySelector<HTMLElement>('#overlay [data-value="spring-finish-patience"]')!
            .click();
          look();
        }),
    );
    expect(seen.scrollRight).toBeLessThanOrEqual(seen.workLeft);
    expect(seen.plaque).toBe(false);
  });

/** What was gained at a piece of work rose behind the panel that covers the orbs, unseen. */
test('a gain made at a piece of work rises beside its panel', async ({ page }, info) => {
  test.skip(info.project.name !== 'chromium', 'Gains rise only in the classic frame.');
  await page.setViewportSize({ width: 1024, height: 640 });
  const state = importSave(
    await readFile('tests/fixtures/saves/v8-channel-prepared.json', 'utf8'),
  ).state;
  // The silt still lies in the channel, so the scoop is there to be borrowed.
  state.galilee.spring.cleared = [];
  state.journal = state.journal.filter((id) => !id.startsWith('galilee-spring-clear-'));
  await ready(page, state);
  await visit(page, 'spring-tools');
  await settled(page);
  const seen = await page.evaluate(
    () =>
      new Promise<{ text: string; right: number; workLeft: number }>((done) => {
        new MutationObserver((_records, observer) => {
          const drop = document.querySelector('.gain-drop');
          const work = document.querySelector('#overlay .work-panel');
          if (!drop || !work) return;
          observer.disconnect();
          done({
            text: drop.textContent!,
            right: drop.getBoundingClientRect().right,
            workLeft: work.getBoundingClientRect().left,
          });
        }).observe(document.querySelector('.gain-drops')!, { childList: true });
        document.querySelector<HTMLElement>('#overlay [data-value="spring-borrow"]')!.click();
      }),
  );
  expect(seen.text).toBe('+1 Item');
  expect(seen.right).toBeLessThanOrEqual(seen.workLeft);
});
