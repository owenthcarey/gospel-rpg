import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { parseSave } from '../../src/persistence/schema';
import { completedJourney } from '../helpers/connection';
import {
  dismiss,
  holdNotices,
  library,
  ready,
  settled,
  visit,
} from '../helpers/connection-browser';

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
  // Leah's welcome fits the desktop window; what Ruth asks, with the jug in hand, does not.
  const save = await readFile(
    `tests/fixtures/saves/${info.project.name === 'mobile-chromium' ? 'v8-living-galilee-complete' : 'v5-carrying-water'}.json`,
    'utf8',
  );
  await page.setViewportSize(sizes[0]!);
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await settled(page);
  if (info.project.name === 'mobile-chromium') await page.locator('#nearby-action').click();
  else await visit(page, 'ruth');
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

/**
 * Back at the landing, Miriam's welcome ran past its fold with a remembered choice in a light
 * box at the foot, and nothing said that more of it, and the way on, waited below.
 */
test('a conversation says when more of it waits below the fold', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile-chromium', 'A desktop window');
  const save = await readFile('tests/fixtures/saves/v10-way-home-complete.json', 'utf8');
  await page.setViewportSize({ width: 1280, height: 800 });
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await settled(page);
  await page.locator('#nearby-action').click();
  const speech = page.locator('.conversation-context > .panel-body');
  const cue = page.locator('.conversation-context > .panel-footer > .reading-more');
  await expect(speech).toBeVisible();
  await expect
    .poll(() => speech.evaluate((node) => node.scrollHeight > node.clientHeight + 1))
    .toBe(true);
  await expect(cue).toBeVisible();
  await expect(cue).toHaveText('More below ↓');
  // It keeps to the footer, clear of the speech and of the way back to the journey.
  const [cueBox, speechBox, back] = await Promise.all([
    cue.boundingBox(),
    speech.boundingBox(),
    page.locator('.conversation-context > .panel-footer > .text-button').boundingBox(),
  ]);
  expect(cueBox!.y).toBeGreaterThanOrEqual(speechBox!.y + speechBox!.height);
  expect(cueBox!.x + cueBox!.width).toBeLessThan(back!.x);
  // Read to the foot, there is nothing more below. On a slow machine the import notice can
  // still be going: when it goes the speech takes back its room and more waits below again,
  // so read to the foot until nothing moves. A scroll that changes nothing fires no event, so a
  // cue left stale still fails here.
  await expect
    .poll(async () => {
      await speech.evaluate((node) => node.scrollTo({ top: node.scrollHeight }));
      return cue.isHidden();
    })
    .toBe(true);
});

/** A remembered choice, a tinted card with an edge only at its left, showed 7px of nothing. */
test('a speech’s fold shows no empty head of a tinted card', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile-chromium', 'A desktop window');
  const save = await readFile('tests/fixtures/saves/v10-return-visits.json', 'utf8');
  await page.setViewportSize({ width: 1280, height: 720 });
  await ready(page, parseSave(JSON.parse(save)).state);
  await visit(page, 'home-farm');
  const card = page.locator('.home-encounter blockquote');
  await expect(card).toContainText('Your remembered choice');
  await expect(page.locator('#toast')).toBeHidden({ timeout: 15_000 });
  // Large words in a box this low: the fold falls inside the card's head.
  await page.evaluate(() => {
    document.documentElement.dataset.textSize = 'large';
    const talk = document.querySelector<HTMLElement>('.conversation-context')!;
    talk.style.setProperty('--speech-height', '291px');
  });
  await page.setViewportSize({ width: 1280, height: 560 });
  const headAcross = () =>
    card.evaluate((node) => {
      const fold = node.closest('.panel-body')!.getBoundingClientRect().bottom;
      const words = node.querySelector('strong')!.getBoundingClientRect();
      return node.getBoundingClientRect().top < fold - 1 && words.bottom > fold + 1;
    });
  await expect.poll(headAcross).toBe(false);
  // The card does wait below here: had it all been in sight there would be nothing to test.
  await expect(card.locator('strong')).not.toBeInViewport();
});

/**
 * Fitting a speech to its fold frees its height to measure it, and the browser clamped the scroll
 * to the taller box. A reader who had come to the foot was left a few pixels above it after
 * every refit (a notice going, the window changing size), still told that more waited below. A
 * window made shorter had taken the foot from view before the refit even looked.
 */
test('a reader at the foot of a speech stays there as it is fitted again', async ({
  page,
}, info) => {
  test.skip(info.project.name === 'mobile-chromium', 'A desktop window');
  const save = await readFile('tests/fixtures/saves/v10-way-home-complete.json', 'utf8');
  await page.setViewportSize({ width: 1280, height: 800 });
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await settled(page);
  await page.locator('#nearby-action').click();
  const speech = page.locator('.conversation-context > .panel-body');
  const cue = page.locator('.conversation-context > .panel-footer > .reading-more');
  await expect(cue).toBeVisible();
  // The notice's leaving fits the speech again, and would mend what a resize had left wrong.
  await expect(page.locator('#toast')).toBeHidden({ timeout: 15_000 });
  // On a slow machine the focused answer is brought into view before the speech is fitted, and
  // the few pixels that moved were taken for the reader leaving the foot.
  const devtools = await page.context().newCDPSession(page);
  await devtools.send('Emulation.setCPUThrottlingRate', { rate: 8 });
  for (const height of [801, 806, 810, 777, 760]) {
    // The reader scrolls to the foot, and the window then changes, a frame or more later.
    await speech.evaluate(
      (node) =>
        new Promise((done) => {
          node.scrollTo({ top: node.scrollHeight });
          requestAnimationFrame(() => requestAnimationFrame(done));
        }),
    );
    await page.setViewportSize({ width: 1280, height });
    await expect
      .poll(
        () =>
          speech.evaluate((node) =>
            Math.round(node.scrollHeight - node.clientHeight - node.scrollTop),
          ),
        { timeout: 15_000 },
      )
      .toBe(0);
    await expect(cue).toBeHidden({ timeout: 15_000 });
  }
});

/** In a small window the journal stopped at a quest's buttons, with nothing to say it went on. */
test('the journal says when more of it waits below the fold', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile-chromium', 'A desktop window');
  const save = await readFile('tests/fixtures/saves/v10-way-home-complete.json', 'utf8');
  await page.setViewportSize({ width: 800, height: 600 });
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await page.keyboard.press('j');
  const reading = page.locator('#overlay > .panel > .panel-body');
  const cue = page.locator('#overlay > .panel > .panel-footer > .reading-more');
  await expect(cue).toBeVisible();
  await expect
    .poll(async () => {
      await reading.evaluate((node) => node.scrollTo({ top: node.scrollHeight }));
      return cue.isHidden();
    })
    .toBe(true);
});

/**
 * Opened on a next stop further down, the map's list began at a whole entry and was cut through
 * another: in large text, through the next stop itself.
 */
test('the map’s list opens on its next stop, whole, and stops on a whole entry', async ({
  page,
  isMobile,
}) => {
  const cut = () =>
    page.locator('.map-destinations').evaluate((list) => {
      const box = list.getBoundingClientRect();
      const fold = box.top + list.clientTop + list.clientHeight;
      const crossed = [...list.children].filter((row) => {
        const { top, bottom } = row.getBoundingClientRect();
        return (top < fold - 1 && bottom > fold + 1) || (top < box.top - 1 && bottom > box.top + 1);
      });
      const next = list.querySelector('.next-stop')!.getBoundingClientRect();
      const whole = next.top >= box.top - 1 && next.bottom <= fold + 1;
      return [...crossed.map((row) => row.textContent), ...(whole ? [] : ['next stop hidden'])];
    });
  const sizes = isMobile
    ? [
        [390, 844],
        [360, 640],
        [844, 390],
      ]
    : [
        [1280, 800],
        [1366, 641],
        [1440, 900],
        [800, 600],
      ];
  for (const fixture of ['v9-ready-to-cross', 'v11-landing-observed']) {
    const save = await readFile(`tests/fixtures/saves/${fixture}.json`, 'utf8');
    await page.setViewportSize({ width: sizes[0]![0]!, height: sizes[0]![1]! });
    await ready(page, parseSave(JSON.parse(save)).state);
    await dismiss(page);
    await page.evaluate(() => (document.documentElement.dataset.textSize = 'large'));
    await page.locator('[data-action="map"]:visible').first().click();
    await expect(page.locator('.map-destinations .next-stop')).toHaveCount(1);
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width: width!, height: height! });
      await expect.poll(cut, { message: `${fixture} ${width}×${height}` }).toEqual([]);
    }
  }
});

/** In a small window the map's list of destinations ran out through the middle of an entry. */
test('the map’s destinations stop between two entries', async ({ page }, info) => {
  const sizes =
    info.project.name === 'mobile-chromium'
      ? [
          { width: 390, height: 844 },
          { width: 844, height: 390 },
        ]
      : [
          { width: 800, height: 600 },
          { width: 1280, height: 800 },
        ];
  const save = await readFile('tests/fixtures/saves/v10-way-home-complete.json', 'utf8');
  await page.setViewportSize(sizes[0]!);
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await page.locator('[data-action="map"]:visible').first().click();
  const list = page.locator('.map-destinations');
  await expect(list).toBeVisible();
  for (const size of sizes) {
    await page.setViewportSize(size);
    await expect
      .poll(() => list.evaluate((node) => node.scrollHeight > node.clientHeight + 1))
      .toBe(true);
    await expect
      .poll(
        () =>
          list.evaluate((node) => {
            const box = node.getBoundingClientRect();
            const fold = box.top + node.clientTop + node.clientHeight;
            return [...node.children]
              .filter((row) => {
                const rect = row.getBoundingClientRect();
                return rect.top < fold - 1 && rect.bottom > fold + 1;
              })
              .map((row) => row.textContent!.trim().slice(0, 30));
          }),
        { message: `${size.width}×${size.height}` },
      )
      .toEqual([]);
  }
});

/**
 * Pausing a conversation moved it. On a tablet held wide the longer "Resume motion" fell to a row
 * of its own and pushed the speech down; and the speech, fitted around a notice in the window,
 * kept that shorter fold after the notice went, until the pause measured it again.
 */
test('pausing a conversation leaves its speech where it was', async ({ page }, info) => {
  const sizes =
    info.project.name === 'mobile-chromium'
      ? [
          { width: 844, height: 390 },
          { width: 1001, height: 560 },
        ]
      : [{ width: 1001, height: 560 }];
  const save = await readFile('tests/fixtures/saves/v8-living-galilee-complete.json', 'utf8');
  for (const size of sizes) {
    await page.setViewportSize(size);
    await ready(page, parseSave(JSON.parse(save)).state);
    await dismiss(page);
    await settled(page);
    await page.locator('#nearby-action').click();
    const speech = page.locator('.conversation-context > .panel-body');
    const motion = page.locator('.conversation-context .conversation-motion');
    await expect(speech).toBeVisible();
    await expect(page.locator('#toast')).toBeHidden({ timeout: 10_000 });
    const where = () =>
      page.evaluate(() =>
        ['.conversation-context > .panel-body', '.conversation-context .conversation-motion'].map(
          (selector) => {
            const box = document.querySelector(selector)!.getBoundingClientRect();
            return [box.top, box.height].map(Math.round);
          },
        ),
      );
    await page.waitForTimeout(300);
    const before = await where();
    await motion.click();
    await expect(motion).toHaveText('Resume motion');
    await page.waitForTimeout(300);
    expect(await where(), `${size.width}×${size.height}`).toEqual(before);
  }
});

/**
 * In a low window a neighbor's words overran their box by a few pixels of the box's own bottom
 * padding, every line and the answer in view, and the footer still said "More below".
 */
test('a speech whose every line is in view says nothing waits below', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile-chromium', 'A desktop window');
  const save = await readFile('tests/fixtures/saves/v11-lane-amphora-crossing-high.json', 'utf8');
  await page.setViewportSize({ width: 1024, height: 640 });
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await settled(page);
  await visit(page, 'ruth');
  const speech = page.locator('.conversation-context > .panel-body');
  await expect(speech).toBeVisible();
  await expect(page.locator('#toast')).toBeHidden({ timeout: 10_000 });
  // The room a notice has left in the window, its words whole, outlasts a slightly lower page.
  await page.setViewportSize({ width: 1024, height: 594 });
  // The box scrolls, but only into its padding: nothing in it reaches below the fold.
  await expect
    .poll(() =>
      speech.evaluate((node) => {
        const fold = node.getBoundingClientRect().top + node.clientTop + node.clientHeight;
        const inView = [...node.children].every(
          (child) => child.getBoundingClientRect().bottom <= fold + 1,
        );
        return { overruns: node.scrollHeight > node.clientHeight + 1, inView };
      }),
    )
    .toEqual({ overruns: true, inView: true });
  await expect(page.locator('.conversation-context > .panel-footer > .reading-more')).toBeHidden();
  // Nor does a shade along its foot say otherwise.
  await expect
    .poll(() => speech.evaluate((node) => getComputedStyle(node).backgroundSize))
    .toBe('100% 0px, 100% 0px');
});

/**
 * A conversation on a phone shows no footer, and its "More below" went with it: at 320×568 and
 * large text Leah's words ran on under the pinned answer with nothing to say so. The cover under
 * the answers had also hidden their own foot border, leaving a dark corner pixel beneath them.
 */
test('a notice in a phone conversation leaves “More below” whole', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'a desktop conversation keeps the words in its footer');
  const save = await readFile('tests/fixtures/saves/v11-landing-interrupted.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await page
    .locator('[data-action="navigate"][data-value="eliab"]')
    .first()
    .evaluate((button: HTMLElement) => button.click());
  const cue = page.locator('.conversation-context > .reading-more');
  await expect(cue).toBeVisible({ timeout: 20_000 });
  // The welcome back is still up as the conversation opens; should it have gone, stand it in.
  await page.evaluate(() => {
    const toast = document.querySelector<HTMLElement>('.conversation-context > .toast')!;
    toast.hidden = false;
  });
  await expect
    .poll(() =>
      cue.evaluate((node) => {
        // Both let a press through; for this look they are solid, so the one in front is found.
        const toast = document.querySelector<HTMLElement>('.conversation-context > .toast')!;
        for (const part of [node, toast]) part.style.pointerEvents = 'auto';
        const box = node.getBoundingClientRect();
        const seen = [box.top + 3, box.bottom - 3].map((y) =>
          node.contains(document.elementFromPoint(box.left + box.width / 2, y)),
        );
        for (const part of [node, toast]) part.style.removeProperty('pointer-events');
        return seen;
      }),
    )
    .toEqual([true, true]);
});

/**
 * The cue lay across a notice's upper frame, against its first line, and moved as the notice left.
 * The notice itself, a third of the words at 320px, could be tapped away in any window but this.
 */
test('“More below” keeps clear of a phone conversation’s notice, which a tap puts away', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'a desktop conversation writes its news on the page');
  await page.setViewportSize({ width: 320, height: 568 });
  await holdNotices(page);
  const save = await readFile('tests/fixtures/saves/v10-return-visits.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await page.locator('#nearby-action').click();
  const cue = page.locator('.conversation-context > .reading-more');
  const notice = page.locator('.conversation-context > .toast');
  await expect(cue).toBeVisible();
  await expect(notice).toBeVisible();
  // Read once the window has opened and the notice has taken its row.
  await page.locator('.conversation-context').evaluate(async (panel) => {
    await Promise.all(panel.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => 0)));
    for (let frame = 0; frame < 20; frame++)
      await new Promise((next) => requestAnimationFrame(next));
  });
  const top = async () => (await cue.boundingBox())!.y;
  const box = (await notice.boundingBox())!;
  expect(await top()).toBeGreaterThanOrEqual(box.y + box.height);
  const before = await top();
  await notice.click();
  await expect(notice).toBeHidden();
  await expect(cue).toBeVisible();
  expect(Math.abs((await top()) - before)).toBeLessThanOrEqual(1);
});

test('a phone conversation says when more of it waits below the fold', async ({ page }) => {
  const save = await readFile('tests/fixtures/saves/v8-living-galilee-complete.json', 'utf8');
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Saves & settings' }).click();
  await page.locator('[data-setting="textSize"]').selectOption('large');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await settled(page);
  await expect(page.locator('#toast')).toBeHidden({ timeout: 15_000 });
  await page.locator('#nearby-action').click();
  const speech = page.locator('.conversation-context > .panel-body');
  const answers = speech.locator('.context-actions').filter({ visible: true });
  const cue = page.locator('.conversation-context > .reading-more');
  await expect(page.locator('.conversation-context > .panel-footer')).toBeHidden();
  await expect(cue).toBeVisible();
  await expect(cue).toHaveText('More below ↓');
  const geometry = await page.evaluate(() => {
    const body = document.querySelector<HTMLElement>('.conversation-context > .panel-body')!;
    const answers = [...body.querySelectorAll<HTMLElement>('.context-actions')].find(
      (node) => node.offsetHeight > 0,
    )!;
    const cue = document
      .querySelector('.conversation-context > .reading-more')!
      .getBoundingClientRect();
    const frame = body.getBoundingClientRect();
    const covered = answers.getBoundingClientRect();
    // Every line in sight: the speech above the answers, and the answers' own words.
    const range = document.createRange();
    const crossed: string[] = [];
    const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.textContent!.trim()) continue;
      const own = answers.contains(node);
      range.selectNodeContents(node);
      for (const rect of range.getClientRects()) {
        const inSight =
          rect.width > 0 &&
          rect.top >= frame.top &&
          rect.bottom <= frame.bottom &&
          (own || rect.bottom <= covered.top + 1);
        if (
          inSight &&
          rect.left < cue.right &&
          rect.right > cue.left &&
          rect.top < cue.bottom &&
          rect.bottom > cue.top
        )
          crossed.push(node.textContent!.trim().slice(0, 30));
      }
    }
    const after = getComputedStyle(answers, '::after');
    return {
      crossed,
      inWindow: cue.top >= frame.top && cue.bottom <= innerHeight,
      coverTop: parseFloat(after.top),
      paddingBox:
        covered.height -
        parseFloat(getComputedStyle(answers).borderTopWidth) -
        parseFloat(getComputedStyle(answers).borderBottomWidth),
      borderBottom: parseFloat(getComputedStyle(answers).borderBottomWidth),
    };
  });
  // The cue crosses no line in sight, and stands on the screen.
  expect(geometry.crossed).toEqual([]);
  expect(geometry.inWindow).toBe(true);
  // The cover below the answers starts outside their border, not over it.
  expect(geometry.coverTop).toBeGreaterThanOrEqual(
    geometry.paddingBox + geometry.borderBottom - 0.01,
  );
  await expect(answers).toBeVisible();
  // Read to the foot, the cue goes.
  await expect
    .poll(async () => {
      await speech.evaluate((node) => node.scrollTo({ top: node.scrollHeight }));
      return cue.isHidden();
    })
    .toBe(true);
});

/**
 * A folded note at the foot of a scene's reading, or of a piece of work's, opened to show its
 * first line and left the rest below the fold.
 */
test('a folded note opens into view, with the line that was pressed still in sight', async ({
  page,
  isMobile,
}) => {
  const save = await readFile('tests/fixtures/saves/v8-channel-prepared.json', 'utf8');
  await page.setViewportSize(isMobile ? { width: 390, height: 844 } : { width: 1120, height: 630 });
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await settled(page);
  await page.locator('.toolbar [data-action="journal"]').click();
  await page.locator('.panel button', { hasText: 'Replay Gospel scenes' }).first().click();
  await page.locator('.replay-library button[data-value^="lake:astonish"]').first().click();
  const pressed = page.locator('.scene-reading summary', { hasText: 'Describe this scene' });
  await expect(pressed).toBeVisible({ timeout: 30_000 });
  const reading = page.locator('.scene-reading');
  await reading.evaluate((node) => (node.scrollTop = 0));
  await pressed.click();
  await expect
    .poll(() =>
      pressed.evaluate((summary) => {
        const note = summary.parentElement!.getBoundingClientRect();
        const page = summary.closest('.scene-reading')!.getBoundingClientRect();
        const head = summary.getBoundingClientRect();
        return {
          headed: head.top >= page.top && head.bottom <= page.bottom,
          // All of it, or where the page is shorter than the note, as much as there is room for.
          filled: note.bottom <= page.bottom || note.top - page.top <= 10,
        };
      }),
    )
    .toEqual({ headed: true, filled: true });
});

/**
 * At 400% zoom an account was set in half the window's width, a word to a line, with its Scripture
 * and its ways on past the foot, and work showed a title and two buttons with none of the work.
 */
test('the smallest windows leave room for an account’s words and for the work', async ({
  page,
}) => {
  const state = async (name: string) =>
    parseSave(JSON.parse(await readFile(`tests/fixtures/saves/${name}.json`, 'utf8'))).state;
  const leaf = page.locator('#scene-controls');
  for (const height of [320, 256]) {
    await page.setViewportSize({ width: 320, height });
    await ready(page, await state('v4-interrupted-lake'));
    await expect(leaf).toBeVisible();
    await expect(page.locator('#toast')).toBeHidden({ timeout: 15_000 });
    const inside = (target: string) =>
      leaf.evaluate((node, query) => {
        const around = node.getBoundingClientRect();
        const box = node.querySelector(query)!.getBoundingClientRect();
        return box.top >= around.top && box.bottom <= Math.min(around.bottom, innerHeight);
      }, target);
    // The scene opens at its first words, though the keyboard waits on the way on.
    await expect(leaf.locator('.scene-continue')).toBeFocused();
    expect(await inside('.scene-narration'), `${height}`).toBe(true);
    const title = await leaf.locator('h1').textContent();
    await page.keyboard.press('Enter');
    await expect(leaf.locator('h1')).not.toHaveText(title!);
    expect(await leaf.evaluate((node) => node.scrollTop)).toBe(0);
    const words = leaf.locator('.scene-scripture');
    expect((await words.boundingBox())!.width).toBeGreaterThan(220);
    // Reading on reaches all of the Scripture, then every way on.
    for (const target of ['.scene-scripture', '.scene-continue', '.scene-secondary']) {
      await leaf.locator(target).scrollIntoViewIfNeeded();
      await expect.poll(() => inside(target), { message: `${height} ${target}` }).toBe(true);
    }
  }
  // An older phone with its browser's bars showing had the same half of the width.
  await page.setViewportSize({ width: 320, height: 480 });
  expect((await leaf.boundingBox())!.width).toBe(300);
  await page.setViewportSize({ width: 320, height: 320 });
  await ready(page, await state('v11-landing-observed'));
  await dismiss(page);
  await settled(page);
  // What is within reach is given its column, and its first action is seen whole.
  const tray = (await page.locator('#action-tray').boundingBox())!;
  const first = (await page.locator('#action-tray button').first().boundingBox())!;
  expect(first.y + first.height).toBeLessThanOrEqual(tray.y + tray.height);
  await page
    .locator('[data-action="navigate"][data-value="harbor-plank"]')
    .first()
    .dispatchEvent('click');
  const work = page.locator('.work-panel > .work-body');
  await expect(work).toBeVisible({ timeout: 20_000 });
  // At least one whole button of the work, under what it is for.
  await expect.poll(async () => (await work.boundingBox())!.height).toBeGreaterThan(90);
});

/** Nain's last scene ran 5 pixels past its frame there, and 43 when it was read again. */
test('a small laptop reads the last scene at the gate whole', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The desktop frame');
  await page.setViewportSize({ width: 1280, height: 631 });
  for (const save of ['v7-nain-checkpoint', 'v10-interrupted-replay']) {
    await ready(
      page,
      parseSave(JSON.parse(await readFile(`tests/fixtures/saves/${save}.json`, 'utf8'))).state,
    );
    const reading = page.locator('#scene-controls .scene-reading');
    const title = page.locator('#scene-title');
    for (const scene of ['He gave him to his mother', 'God has visited his people']) {
      await page.locator('#scene-controls .scene-continue').click();
      await expect(title).toHaveText(scene);
    }
    await expect
      .poll(() => reading.evaluate((node) => node.scrollHeight - node.clientHeight), save)
      .toBeLessThanOrEqual(1);
    // The words keep their size: only the frame about them is closer.
    await expect(page.locator('#scene-controls .scene-continue')).toBeInViewport({ ratio: 1 });
  }
});

// In large text only a sliver of "Describe this scene" stood over the way on, and nothing said so.
test('a scene in large text shows its description’s heading, or says that more waits below', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'a desktop window');
  await page.setViewportSize({ width: 1024, height: 768 });
  await ready(page, completedJourney());
  await dismiss(page);
  await library(page);
  await page
    .locator('#overlay [data-action="replay-open"]')
    .filter({ hasText: 'Asleep on the cushion' })
    .click();
  await settled(page);
  await page.evaluate(() => (document.documentElement.dataset.textSize = 'large'));
  const below = () =>
    page.evaluate(() => {
      const reading = document.querySelector<HTMLElement>('#scene-controls .scene-reading')!,
        note = reading.querySelector('.scene-observation')!;
      const fold = reading.getBoundingClientRect().top + reading.clientTop + reading.clientHeight;
      return note.getBoundingClientRect().bottom > fold + 1;
    });
  const more = page.locator('#scene-controls .scene-more');
  for (const [width, height, whole] of [
    [1024, 768, true],
    [1100, 700, true],
    [1280, 600, false],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect.poll(below, { message: `${width}×${height}` }).toBe(!whole);
    await expect(more)[whole ? 'toBeHidden' : 'toBeVisible']();
  }
});

// In the narrowest panel beside a scene, an empty strip of the description's frame stood over
// "More below", and the third of the quiet links fell under the first, the second at the far side.
test('a narrow scene’s fold shows no empty frame, and its links stand in columns', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'a desktop window');
  await page.setViewportSize({ width: 920, height: 700 });
  const save = await readFile('tests/fixtures/saves/v7-nain-checkpoint.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await expect(page.locator('#scene-controls .scene-more')).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() => {
        const reading = document.querySelector<HTMLElement>('#scene-controls .scene-reading')!,
          note = reading.querySelector('.scene-observation')!,
          fold = reading.getBoundingClientRect().top + reading.clientTop + reading.clientHeight;
        return Math.round(fold - note.getBoundingClientRect().top);
      }),
    )
    .toBeLessThanOrEqual(0);
  const lefts = await page
    .locator('#scene-controls .scene-secondary button')
    .evaluateAll((links) => links.map((link) => Math.round(link.getBoundingClientRect().left)));
  expect(lefts).toHaveLength(3);
  expect(lefts[2]).toBe(lefts[0]);
  const box = (await page.locator('#scene-controls .scene-secondary').boundingBox())!;
  expect(Math.abs(lefts[1]! - (box.x + box.width / 2))).toBeLessThan(12);
});

// At half of an upright window the description's frame lost its foot to the way on. Where the way
// on took two lines, they were centred, and every other scene's begin at the left.
test('an upright window shows a scene whole, and its way on begins at the left', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'a desktop window or a tablet');
  const replay = async (title: string) => {
    await library(page);
    await page
      .locator('#overlay [data-action="replay-open"]')
      .filter({ hasText: title })
      .first()
      .click();
    await settled(page);
  };
  await page.setViewportSize({ width: 720, height: 900 });
  await ready(page, completedJourney());
  await dismiss(page);
  await replay('When the Lord saw her');
  for (const [width, height] of [
    [720, 900],
    [768, 1024],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(
        () =>
          page
            .locator('#scene-controls .scene-reading')
            .evaluate((reading) => reading.scrollHeight - reading.clientHeight),
        { message: `${width}×${height}` },
      )
      .toBe(0);
  }
  await page.setViewportSize({ width: 960, height: 1000 });
  await replay('He arose');
  const starts = await page.locator('#scene-controls .scene-continue').evaluate((button) => {
    const range = document.createRange();
    range.selectNodeContents(button);
    return [...range.getClientRects()].filter((line) => line.width > 20).map((line) => line.left);
  });
  expect(starts.length).toBeGreaterThan(1);
  expect(Math.max(...starts) - Math.min(...starts)).toBeLessThan(2);
});
