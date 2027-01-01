import { expect, test, type Page } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { parseSave } from '../../src/persistence/schema';
import { dismiss, exported, ready, settled } from '../helpers/connection-browser';

/** The control that changes the story followed: a row among the steps, or a finished story's button. */
const shortcut = '.quest-card [data-action="track-story"]';

async function painted(page: Page) {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
}

async function questPosition(page: Page) {
  return page.locator('.quest-card').evaluate((card) => {
    const button = card.querySelector<HTMLElement>('[data-action="track-story"]')!;
    const control = button.getBoundingClientRect();
    const reading = card.getBoundingClientRect();
    const active = document.activeElement as HTMLElement | null;
    return {
      scrollTop: card.scrollTop,
      maxScroll: Math.max(0, card.scrollHeight - card.clientHeight),
      focusedAction: active?.dataset.action,
      focusedValue: active?.dataset.value,
      expanded: card.querySelector('.objective-toggle')?.getAttribute('aria-expanded'),
      visible:
        control.top >= reading.top &&
        control.bottom <= reading.bottom &&
        control.left >= reading.left &&
        control.right <= reading.right,
    };
  });
}

async function expandedQuest(page: Page, isMobile: boolean) {
  if (isMobile) await page.setViewportSize({ width: 320, height: 568 });
  const state = parseSave(
    JSON.parse(await readFile('tests/fixtures/saves/v3-complete-village.json', 'utf8')),
  ).state;
  await ready(page, state);
  const before = await exported(page);
  await dismiss(page);
  await expect(page.locator('.chapter-card')).toHaveCount(0);
  await page.locator('.objective-toggle').click();
  await expect(page.locator('.objective-toggle')).toHaveAttribute('aria-expanded', 'true');
  await page.locator(shortcut).focus();
  await expect(page.locator(shortcut)).toBeFocused();
  return before;
}

test('quest story shortcuts retain the inverse control through expanded tracking changes and completed memories', async ({
  page,
  isMobile,
}, info) => {
  // A slow device lets one notice leave before the next arrives. The card grew between them,
  // and the browser drew the reader's place up to the taller card's end and never back.
  if (isMobile) {
    test.slow();
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  }
  const journey = await expandedQuest(page, isMobile);
  const positions = [];
  for (const story of ['village', 'main', 'village']) {
    const selected = page.locator(shortcut);
    await expect(selected).toHaveAttribute('data-action', 'track-story');
    await expect(selected).toHaveAttribute('data-value', story);
    if (positions.at(-1)?.story === 'main') await selected.focus();
    await expect(selected).toBeFocused();
    const before = await questPosition(page);
    expect(before.visible).toBe(true);
    if (isMobile) expect(before.scrollTop).toBeGreaterThan(0);
    await selected.press('Enter');
    await settled(page);
    await painted(page);
    const inverse = story === 'village' ? 'main' : 'village';
    await expect(selected).toHaveAttribute('data-value', inverse);
    await expect(selected).toBeEnabled();
    // From a finished story's button the reader goes on to the chapter's own.
    const next = story === 'main' ? page.locator('.quest-card [data-action="navigate"]') : selected;
    await expect(next).toBeFocused();
    await expect(next).toBeInViewport({ ratio: 1 });
    const after = await questPosition(page);
    expect(after.expanded).toBe('true');
    if (story === 'village') expect(after.visible).toBe(true);
    // Shorter cards clamp the bookmark; longer cards may scroll enough to reveal the successor.
    expect(after.scrollTop).toBeGreaterThanOrEqual(Math.min(before.scrollTop, after.maxScroll) - 1);
    expect(after.scrollTop).toBeLessThanOrEqual(after.maxScroll);
    positions.push({ story, before, after });
  }
  await expect(page.locator('.quest-card .quest-count')).toHaveText('COMPLETE');
  await expect(page.locator('.quest-card h1')).toHaveText('An ordinary morning');
  await page.screenshot({ path: info.outputPath('quest-shortcut-retained.png'), scale: 'css' });
  await writeFile(info.outputPath('quest-shortcut-position.json'), JSON.stringify(positions));
  const memories = page.locator(
    '.quest-card [data-action="journal"][data-value="memories:village"]',
  );
  await memories.focus();
  await memories.press('Enter');
  await settled(page);
  await expect(
    page.locator('[data-action="journal-category"][data-value="memories"]'),
  ).toHaveAttribute('aria-pressed', 'true');
  // The finished story's own memories, not every story's together.
  await expect(page.locator('[data-journal-filter]')).toHaveValue('village');
  const saved = await exported(page);
  expect({ ...saved, tracking: journey.tracking, playTime: journey.playTime }).toEqual(journey);
  expect(saved.tracking).toBe('village');
});

test('quest shortcut replacement respects a later toolbar focus choice before its next paint', async ({
  page,
  isMobile,
}) => {
  const journey = await expandedQuest(page, isMobile);
  await page.evaluate(() => {
    const card = document.querySelector('.quest-card')!;
    const previous = card.firstElementChild;
    const observer = new MutationObserver(() => {
      if (card.firstElementChild === previous) return;
      observer.disconnect();
      document.querySelector<HTMLElement>('.toolbar [data-action="map"]')!.focus();
    });
    observer.observe(card, { childList: true });
  });
  await page.locator(shortcut).press('Enter');
  await settled(page);
  await painted(page);
  await expect(page.locator(shortcut)).toHaveAttribute('data-value', 'main');
  await expect(page.locator('.objective-toggle')).toHaveAttribute('aria-expanded', 'true');
  const choice = page.locator('.toolbar [data-action="map"]');
  await expect(choice).toBeFocused();
  await expect(choice).toBeInViewport({ ratio: 1 });
  const saved = await exported(page);
  expect({ ...saved, tracking: journey.tracking, playTime: journey.playTime }).toEqual(journey);
  expect(saved.tracking).toBe('village');
});

/**
 * On a phone held wide "Show steps" stood at the near side of a stretched button, 34px short of
 * the card's far edge, a notice's words touched its gold bar, and the first action in the list
 * kept the room of a heading the short window does not show.
 */
test('a phone held wide lines up the card’s links, the notice and the list', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'a phone’s layout');
  await page.setViewportSize({ width: 667, height: 375 });
  const save = await readFile('tests/fixtures/saves/v11-landing-observed.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await expect(page.locator('#toast .toast-text')).toBeVisible();
  const words = (selector: string) =>
    page.locator(selector).evaluate((node) => {
      const range = document.createRange();
      range.selectNodeContents(node);
      const ink = range.getBoundingClientRect();
      const box = node.getBoundingClientRect();
      const frame = node.parentElement!.getBoundingClientRect();
      return { right: box.right - ink.right, left: ink.left - frame.left };
    });
  // The fold's mark follows the words, 12px of it with its gap.
  expect((await words('.quest-card .objective-toggle')).right).toBeLessThanOrEqual(16);
  // The bar is 4px of it.
  expect((await words('#toast .toast-text')).left).toBeGreaterThanOrEqual(10);
  for (const [width, height] of [
    [667, 375],
    [844, 390],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(() =>
        page.locator('.action-tray').evaluate((tray) => {
          const first = tray.querySelector('button')!.getBoundingClientRect();
          return Math.round(first.top - tray.getBoundingClientRect().top);
        }),
      )
      .toBeLessThanOrEqual(12);
  }
});

/**
 * “Choose a story” and “Show steps” once sat ten pixels apart at the card's foot and read as one
 * phrase. The toggle keeps to the card's far edge, under the story count, open or closed, and a
 * phone's open card keeps the choice to the left of its foot, as the closed card does.
 */
test('the steps toggle keeps to the quest card’s far edge, apart from the story choice', async ({
  page,
  isMobile,
}) => {
  const save = await readFile('tests/fixtures/saves/v8-supply-on-the-road.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await settled(page);
  const toggle = page.locator('.quest-card .objective-toggle');
  const place = () =>
    page.evaluate(() => {
      const box = (selector: string) =>
        document.querySelector(`.quest-card ${selector}`)!.getBoundingClientRect();
      const words = (selector: string) => {
        const range = document.createRange();
        range.selectNodeContents(document.querySelector(`.quest-card ${selector}`)!);
        return range.getClientRects()[0]!.top;
      };
      return {
        toggle: Math.round(box('.objective-toggle').right),
        count: Math.round(box('.quest-count').right),
        // The words, not the buttons: a touch toggle once stood taller than the choice beside it.
        top: Math.round(words('.objective-toggle') - words('.quest-story-selector')),
        inside: box('.objective-toggle').bottom <= box('').bottom,
        apart:
          box('.quest-story-selector').right <= box('.objective-toggle').left ||
          box('.quest-story-selector').bottom <= box('.objective-toggle').top,
        // Nothing else the card shows lies under the story choice.
        clear: [
          ...document.querySelectorAll(
            '.quest-card :is(.quest-steps li, .quest-reference, .current-objective, .secondary-button)',
          ),
        ]
          .filter((node) => node.checkVisibility())
          .every((node) => {
            const a = node.getBoundingClientRect();
            const b = box('.quest-story-selector');
            return a.bottom <= b.top || a.top >= b.bottom || a.right <= b.left || a.left >= b.right;
          }),
      };
    });
  await expect(toggle).toHaveText(/Show steps/);
  expect(await place()).toMatchObject({ top: 0, inside: true, apart: true });
  expect((await place()).toggle).toBe((await place()).count);
  await toggle.click();
  await expect(toggle).toHaveText(/Hide steps/);
  // A phone's open card once laid the story choice over the toggle at its foot; a desktop's
  // put the Scripture's reference between them, so they stood on separate lines.
  expect(await place()).toMatchObject({ top: 0, inside: true, apart: true, clear: true });
  expect((await place()).toggle).toBe((await place()).count);
  if (!isMobile) return;
  // A short phone held wide scrolls the open card, and its story choice once stayed pinned to
  // the card's edge with the steps showing through it. Its foot is pinned on the card's own
  // stone now: from a little below their top edge, across the whole row, nothing but the two links is there to see or press.
  await page.setViewportSize({ width: 568, height: 320 });
  for (const scroll of [0, 60, 10_000]) {
    await page.locator('.quest-card').evaluate((card, top) => (card.scrollTop = top), scroll);
    await expect
      .poll(
        () =>
          page.locator('.quest-card').evaluate((card) => {
            const row = card.querySelector('.objective-toggle')!.getBoundingClientRect();
            const frame = card.getBoundingClientRect();
            const strangers = new Set<string>();
            for (let x = frame.left + 6; x < frame.right - 6; x += 8)
              for (const y of [row.top + 8, row.top + row.height / 2, row.bottom - 2]) {
                const hit = document.elementFromPoint(x, y);
                if (!hit?.closest('.objective-toggle, .quest-story-selector'))
                  strangers.add(hit?.className || String(hit?.tagName));
              }
            return [...strangers];
          }),
        { message: `scrolled ${scroll}` },
      )
      .toEqual([]);
  }
  expect(await place()).toMatchObject({ top: 0, apart: true });
  await page.setViewportSize({ width: 390, height: 844 });
  // Held wide, a phone's card keeps a desktop's column with touch-sized controls.
  await toggle.click();
  await expect(toggle).toHaveText(/Show steps/);
  await page.setViewportSize({ width: 844, height: 390 });
  await expect.poll(async () => (await place()).top).toBe(0);
  expect(await place()).toMatchObject({ inside: true, apart: true });
});

/**
 * Held wide, a small phone's closed card gave each of its two links half the card. "Show steps"
 * stood on two lines in any window under 600px wide, and "Choose a story" beside it at 568px:
 * a foot three lines deep under a single-line heading. Each now takes the width of its words.
 */
for (const [name, save] of [
  ['a new journey', undefined],
  // Its longer button once took the choice's last 3px at 568px.
  ['a side story', 'v11-landing-observed'],
] as const)
  test(`a small phone held wide keeps each of the quest card’s links on one line in ${name}`, async ({
    page,
  }) => {
    if (save) {
      const file = await readFile(`tests/fixtures/saves/${save}.json`, 'utf8');
      await ready(page, parseSave(JSON.parse(file)).state);
      await dismiss(page);
    } else await ready(page);
    await settled(page);
    for (const viewport of [
      { width: 568, height: 320 },
      { width: 576, height: 360 },
      { width: 640, height: 360 },
    ]) {
      await page.setViewportSize(viewport);
      await expect
        .poll(
          () =>
            page.evaluate(() => {
              const card = document.querySelector('.quest-card')!;
              const lines = (selector: string) => {
                const range = document.createRange();
                range.selectNodeContents(card.querySelector(selector)!);
                const tops = [...range.getClientRects()]
                  .filter((rect) => rect.width > 2)
                  .map((rect) => Math.round(rect.top / 6));
                return new Set(tops).size;
              };
              const box = (selector: string) =>
                card.querySelector(selector)!.getBoundingClientRect();
              return {
                story: lines('.quest-story-selector'),
                steps: lines('.objective-toggle'),
                // Side by side, the toggle still at the far edge under the story count.
                apart: box('.quest-story-selector').right <= box('.objective-toggle').left,
                edge: Math.abs(box('.objective-toggle').right - box('.quest-count').right) <= 3,
              };
            }),
          { message: `${viewport.width}×${viewport.height}` },
        )
        .toEqual({ story: 1, steps: 1, apart: true, edge: true });
    }
  });

/** In the smallest desktop frame the open card ran behind the chatbox, its last line unseen. */
test('an open quest card stops above the chatbox in a short desktop frame', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'chromium', 'The desktop frame’s chatbox');
  await page.setViewportSize({ width: 1001, height: 560 });
  const save = await readFile('tests/fixtures/saves/v2-complete-prelude.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await settled(page);
  await page.locator('.quest-card .objective-toggle').click();
  await expect(page.locator('.quest-card .objective-toggle')).toHaveText(/Hide steps/);
  const card = await page.locator('.quest-card').boundingBox();
  const chat = await page.locator('.traveler-card').boundingBox();
  expect(card!.y + card!.height).toBeLessThanOrEqual(chat!.y);
  // Its foot is still within reach, by scrolling the card.
  await page.locator('.quest-card').evaluate((node) => (node.scrollTop = node.scrollHeight));
  await expect(page.locator('.quest-card .objective-toggle')).toBeInViewport({ ratio: 1 });
  const toggle = await page.locator('.quest-card .objective-toggle').boundingBox();
  expect(toggle!.y + toggle!.height).toBeLessThanOrEqual(chat!.y);
});

test('opening the steps on a phone held wide keeps Hide steps in sight', async ({ page }) => {
  const save = await readFile('tests/fixtures/saves/v9-afloat.json', 'utf8');
  await page.setViewportSize({ width: 667, height: 330 });
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await settled(page);
  // A notice still showing takes room from the card, and gives it back when it goes.
  await expect(page.locator('#toast')).toBeHidden({ timeout: 15_000 });
  const card = page.locator('.quest-card');
  const toggle = card.locator('.objective-toggle');
  const sight = () =>
    card.evaluate((node) => {
      const frame = node.getBoundingClientRect();
      const top = frame.top + node.clientTop;
      const control = node.querySelector('.objective-toggle')!.getBoundingClientRect();
      return {
        inSight: control.top >= top - 0.5 && control.bottom <= top + node.clientHeight + 0.5,
        scrolls: node.scrollHeight > node.clientHeight,
        scrolled: node.scrollTop > 0,
        titled: node.querySelector('h1')!.getBoundingClientRect().top >= top,
        frame: [window.scrollX, window.scrollY],
      };
    });
  for (const size of [
    { width: 667, height: 330 },
    { width: 568, height: 320 },
    { width: 932, height: 430 },
  ]) {
    await page.setViewportSize(size);
    await expect(toggle).toHaveText(/Show steps/);
    expect(await sight()).toMatchObject({ inSight: true, scrolled: false });
    await toggle.click();
    await expect(toggle).toHaveText(/Hide steps/);
    // The steps open above the toggle and the card has to scroll. Its foot is pinned, so the
    // control just pressed stays in sight and the card still reads from its title, which it
    // used to scroll out of sight; its frame says there is more.
    expect(await sight(), `${size.width}×${size.height}`).toEqual({
      inSight: true,
      scrolls: true,
      scrolled: false,
      titled: true,
      frame: [0, 0],
    });
    await expect(page.locator('.quest-more')).toHaveText('More below ↓');
    await card.evaluate((node) => (node.scrollTop = node.scrollHeight));
    await expect(page.locator('.quest-more')).toHaveText('More above ↑');
    expect(await sight()).toMatchObject({ inSight: true, scrolled: true });
    await card.evaluate((node) => (node.scrollTop = 0));
    // A key brings the button beneath the foot clear of it, its ring included.
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Shift+Tab');
    await expect(card.locator('> .secondary-button')).toBeFocused();
    expect(
      await card.evaluate((node) => {
        const button = node.querySelector(':scope > .secondary-button')!;
        const foot = node.querySelector('.objective-toggle')!;
        const ring = getComputedStyle(button);
        return (
          foot.getBoundingClientRect().top +
          parseFloat(getComputedStyle(foot, '::before').top) -
          button.getBoundingClientRect().bottom -
          parseFloat(ring.outlineWidth) -
          parseFloat(ring.outlineOffset)
        );
      }),
      'room under the ring',
    ).toBeGreaterThanOrEqual(0);
    await toggle.focus();
    await card.evaluate((node) => (node.scrollTop = 0));
    await expect(toggle).toBeFocused();
    // It stays there while the journey goes on redrawing the card.
    await page.waitForTimeout(1500);
    expect(await sight()).toMatchObject({ inSight: true });
    await toggle.click();
    await expect(toggle).toHaveText(/Show steps/);
    await expect(page.locator('.quest-more')).toBeHidden();
  }
});

/**
 * On a 360px phone the pinned links cut "Follow the path" through its letters. At 320px a thread
 * of whatever passed behind them showed along the card's foot, on the frame itself.
 */
test('a button past an opened story’s fold waits whole until the card is scrolled', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'a phone held upright');
  const save = JSON.parse(
    await readFile('tests/fixtures/saves/v8-resting-place-unfinished.json', 'utf8'),
  );
  await page.setViewportSize({ width: 360, height: 640 });
  await ready(page, parseSave(save).state);
  await dismiss(page);
  await expect(page.locator('#toast')).toBeHidden({ timeout: 15_000 });
  const card = page.locator('.quest-card');
  await card.locator('.objective-toggle').click();
  await expect(page.locator('.quest-more')).toHaveText('More below ↓');
  const path = card.getByRole('button', { name: 'Follow the path' });
  /** Whether the stone behind the links lies across the button, and whether it is put away. */
  const past = () =>
    path.evaluate((button) => {
      const links = button.closest('.quest-card')!.querySelector('.objective-toggle')!;
      return {
        past: button.getBoundingClientRect().bottom > links.getBoundingClientRect().top + 7,
        hidden: getComputedStyle(button).clipPath !== 'none',
      };
    });
  await expect.poll(past).toEqual({ past: true, hidden: true });
  await card.evaluate((node) => node.scrollTo(0, node.scrollHeight));
  await expect.poll(past).toEqual({ past: false, hidden: false });
  await path.click();
  await expect(card.locator('.objective-toggle')).toBeVisible();
});

/**
 * Under a notice on a small phone the opened card had room for its title and objective alone:
 * Show steps showed no step, or an empty space with a rule above it.
 */
test('opening a story under a notice on a small phone shows the step to do', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'The phone’s story card');
  await page.setViewportSize({ width: 320, height: 568 });
  for (const name of ['v11-landing-observed', 'v6-interrupted-repair']) {
    const save = await readFile(`tests/fixtures/saves/${name}.json`, 'utf8');
    await ready(page, parseSave(JSON.parse(save)).state);
    await dismiss(page);
    const card = page.locator('.quest-card');
    await expect(page.locator('#toast')).toBeVisible();
    await card.locator('.objective-toggle').click();
    const sight = () =>
      card.evaluate((node) => {
        const step = node.querySelector('.quest-steps .current')!.getBoundingClientRect();
        const fold = node.querySelector('.objective-toggle')!.getBoundingClientRect().top + 6;
        const button = node.querySelector<HTMLElement>(':scope > .secondary-button')!;
        const box = button.getBoundingClientRect();
        return {
          step: step.top >= node.getBoundingClientRect().top && step.bottom <= fold + 1,
          // A clipped button waits out of sight until the card is scrolled.
          cutButton: box.top < fold && box.bottom > fold + 1 && !button.style.clipPath,
        };
      });
    await expect.poll(sight, name).toEqual({ step: true, cutButton: false });
    await expect(page.locator('#toast')).toBeVisible();
    // A reader who scrolls back to the title keeps their place.
    await card.evaluate((node) => (node.scrollTop = 0));
    await page.waitForTimeout(300);
    expect(await card.evaluate((node) => node.scrollTop)).toBe(0);
  }
});

/**
 * What crowds the card is worked out every 45 milliseconds or so. The card looked for it in the
 * next three frames, and a screen of 120 or more a second had shown them before it came: the
 * story opened on its title and the step to do lay out of sight. Firefox did so at 60.
 */
test('a story opened on a quick screen shows the step to do', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'The phone’s story card');
  const save = await readFile('tests/fixtures/saves/v7-road-investigation.json', 'utf8');
  await page.setViewportSize({ width: 390, height: 844 });
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await settled(page);
  await expect(page.locator('#toast')).toBeHidden({ timeout: 15_000 });
  await page.setViewportSize({ width: 390, height: 400 });
  // The interface's own frames come as fast as the page can give them; the world keeps its pace.
  await page.evaluate(() => {
    const paced = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (then) =>
      /leadWithSteps/.test(then.toString())
        ? window.setTimeout(() => then(performance.now()), 1)
        : paced(then);
  });
  const toggle = page.locator('.objective-toggle');
  for (let turn = 0; turn < 3; turn++) {
    await toggle.click();
    await expect(toggle).toHaveText(/Hide steps/);
    await expect
      .poll(() =>
        page.locator('.quest-card').evaluate((card) => {
          const step = card.querySelector('.quest-steps .current')!.getBoundingClientRect();
          const foot = card.querySelector('.objective-toggle')!.getBoundingClientRect().top;
          return step.top >= card.getBoundingClientRect().top && step.top < foot;
        }),
      )
      .toBe(true);
    await toggle.click();
    await expect(toggle).toHaveText(/Show steps/);
  }
});

/**
 * A page at four times its size leaves about 320 by 320. The minimap stood over the foot of the
 * quest card there, with "Show steps" under it, and three of the gestures lay off the left edge.
 */
test('the smallest windows keep the story card and every gesture in reach', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 320 });
  await ready(page);
  await dismiss(page);
  await settled(page);
  await expect(page.locator('#toast')).toBeHidden({ timeout: 15_000 });
  const covered = (scope: string) =>
    page.locator(scope).evaluateAll((buttons) =>
      buttons
        .filter((node) => (node as HTMLElement).offsetHeight > 0)
        .filter((node) => {
          const box = node.getBoundingClientRect();
          const front = document.elementFromPoint(
            (box.left + box.right) / 2,
            (box.top + box.bottom) / 2,
          );
          return box.left < 0 || box.right > innerWidth || !front || !node.contains(front);
        })
        .map((node) => node.textContent!.trim()),
    );
  for (const [width, height] of [
    [320, 320],
    [360, 360],
    [400, 330],
  ] as const) {
    await page.setViewportSize({ width, height });
    await settled(page);
    await expect.poll(() => covered('.quest-card button'), `${width}`).toEqual([]);
    await page.locator('.objective-toggle').click();
    await expect(page.locator('.quest-story-selector')).toBeVisible();
    const pair = await page.evaluate(() =>
      ['.quest-story-selector', '.objective-toggle'].map((name) => {
        const range = document.createRange();
        range.selectNodeContents(document.querySelector(name)!);
        return range.getBoundingClientRect();
      }),
    );
    expect(pair[0]!.right, 'the two links stand apart').toBeLessThanOrEqual(pair[1]!.left);
    await page.locator('.objective-toggle').click();
    await page.locator('.toolbar [data-action="emotes"]').click();
    await expect(page.locator('#emote-panel button').first()).toBeVisible();
    expect(await covered('#emote-panel button'), `${width}`).toEqual([]);
    await page.locator('.toolbar [data-action="emotes"]').click();
    // A walk's own line stood over the card's buttons, and over what the walk was for.
    // The walk is short, so the page itself looks at its first sight of the line, then ends it.
    const under = await page.evaluate(async () => {
      const part = (name: string) => document.querySelector<HTMLElement>(name)!;
      part('.quest-card [data-action="navigate"]').click();
      part('#game-canvas').focus();
      const walk = part('#travel-status');
      while (walk.hidden) await new Promise((next) => requestAnimationFrame(next));
      const depth =
        part('.quest-card').getBoundingClientRect().bottom - walk.getBoundingClientRect().top;
      part('#travel-status [data-action="cancel-navigation"]').click();
      return depth;
    });
    // No more of the card than its frame at the foot, which is 5px deep.
    expect(under, `${width}`).toBeLessThan(5);
    await expect(page.locator('#travel-status')).toBeHidden();
    await expect(page.locator('.objective-toggle')).toBeVisible();
  }
  // Where someone or somewhere is near, the button for it lay over the card's own.
  const save = await readFile('tests/fixtures/saves/v8-supply-on-the-road.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await settled(page);
  await expect(page.locator('#toast')).toBeHidden({ timeout: 15_000 });
  await expect(page.locator('#nearby-action')).toBeVisible();
  for (const [width, height] of [
    [320, 320],
    [360, 360],
    [400, 330],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const foot = (name: string) =>
              document.querySelector(`.quest-card > ${name}`)!.getBoundingClientRect().bottom;
            const near = document.querySelector('#nearby-action')!.getBoundingClientRect().top;
            return Math.round(
              Math.max(foot('.secondary-button'), foot('.objective-toggle')) - near,
            );
          }),
        `${width}`,
      )
      .toBeLessThanOrEqual(0);
  }
});

/** Steps left open lay under the walk's own line, the step being followed among them. */
test('in the smallest windows a walk leaves the opened steps in sight above its line', async ({
  page,
}) => {
  const save = await readFile('tests/fixtures/saves/v7-road-investigation.json', 'utf8');
  await page.setViewportSize({ width: 320, height: 320 });
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await settled(page);
  await expect(page.locator('#toast')).toBeHidden({ timeout: 15_000 });
  await page.locator('.objective-toggle').click();
  await expect(page.locator('.objective-toggle')).toHaveText(/Hide steps/);
  let walks = 0;
  let least = Infinity;
  /** Whether a walk shows the step, looked at by the page itself for as long as it lasts. */
  const walked = async () => {
    // A walk that arrived has opened the place it came to.
    if (await page.locator('#overlay .panel').count()) await page.keyboard.press('Escape');
    await expect(page.locator('#overlay .panel')).toHaveCount(0);
    await page.locator('.toolbar [data-action="map"]').click();
    const seen = await page.evaluate(
      async (row) => {
        const part = (name: string) => document.querySelector<HTMLElement>(name)!;
        document.querySelectorAll<HTMLElement>('.map-destinations button')[row]!.click();
        const walk = part('#travel-status');
        const frame = () => new Promise((next) => requestAnimationFrame(next));
        while (walk.hidden) await frame();
        let least = Infinity;
        let shown = false;
        while (!shown) {
          await frame();
          if (walk.hidden) break;
          const card = part('.quest-card').getBoundingClientRect();
          const words = part('.quest-steps .current').getBoundingClientRect();
          least = Math.min(least, card.height);
          shown =
            card.bottom <= walk.getBoundingClientRect().top &&
            words.top >= card.top &&
            words.top + 16 <= card.bottom;
        }
        if (!walk.hidden) part('#travel-status [data-action="cancel-navigation"]').click();
        return { shown, least };
      },
      (walks++ % 2) * 2,
    );
    await expect(page.locator('#travel-status')).toBeHidden();
    least = Math.min(least, seen.least);
    return seen.shown;
  };
  for (const height of [320, 390]) {
    await page.setViewportSize({ width: 320, height });
    await settled(page);
    // A walk is over in a few seconds, which a slow machine may draw in as many frames.
    await expect.poll(walked, { message: `${height}`, timeout: 60_000 }).toBe(true);
    await expect(page.locator('.objective-toggle')).toBeVisible();
  }
  // As a walk began the card shrank to a sliver, 22px tall, and grew back half a second later.
  expect(least).toBeGreaterThan(55);
});

/**
 * Opened in a taller window the card reads from its title, and once the window was made small a
 * walk's line cut it off above the step being followed. A place the reader chose is left alone.
 */
test('a walk brings the step into a card opened in a taller window, unless it was scrolled', async ({
  page,
}) => {
  const save = await readFile('tests/fixtures/saves/v7-road-investigation.json', 'utf8');
  await page.setViewportSize({ width: 320, height: 568 });
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await settled(page);
  await expect(page.locator('#toast')).toBeHidden({ timeout: 15_000 });
  const card = page.locator('.quest-card');
  await page.locator('.objective-toggle').click();
  await expect(page.locator('.objective-toggle')).toHaveText(/Hide steps/);
  await page.setViewportSize({ width: 320, height: 390 });
  await settled(page);
  let walks = 0;
  /** The card's place, and whether the step shows, at the first sight of a walk's line. */
  const walked = async (from: number) => {
    if (await page.locator('#overlay .panel').count()) await page.keyboard.press('Escape');
    await expect(page.locator('#overlay .panel')).toHaveCount(0);
    await card.evaluate((node, top) => (node.scrollTop = top), from);
    await page.locator('.toolbar [data-action="map"]').click();
    const seen = await page.evaluate(
      async (row) => {
        const part = (name: string) => document.querySelector<HTMLElement>(name)!;
        document.querySelectorAll<HTMLElement>('.map-destinations button')[row]!.click();
        const walk = part('#travel-status');
        const frame = () => new Promise((next) => requestAnimationFrame(next));
        while (walk.hidden) await frame();
        let place = -1;
        let step = false;
        let clear = false;
        while (!clear) {
          await frame();
          if (walk.hidden) break;
          const box = part('.quest-card').getBoundingClientRect();
          const words = part('.quest-steps .current').getBoundingClientRect();
          clear = box.bottom <= walk.getBoundingClientRect().top;
          place = part('.quest-card').scrollTop;
          step = words.top >= box.top && words.bottom <= box.bottom;
        }
        if (!walk.hidden) part('#travel-status [data-action="cancel-navigation"]').click();
        return clear ? { step, moved: place > 0 } : 'the walk was over first';
      },
      (walks++ % 2) * 2,
    );
    await expect(page.locator('#travel-status')).toBeHidden();
    return seen;
  };
  await expect.poll(() => walked(0), { timeout: 60_000 }).toEqual({ step: true, moved: true });
  await expect.poll(() => card.evaluate((node) => node.scrollTop), 'back to its place').toBe(0);
  await card.dispatchEvent('wheel', { deltaY: 0 });
  await expect.poll(() => walked(0), { timeout: 60_000 }).toEqual({ step: false, moved: false });
});
