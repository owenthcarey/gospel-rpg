import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { parseSave } from '../../src/persistence/schema';
import { dismiss, ready, settled } from '../helpers/connection-browser';

/**
 * The story card's button stood directly against the line above it, where the card's other lines
 * keep a space. The room it takes never costs a short phone the card's foot.
 */
test('the story card’s button keeps a space from the line above it', async ({ page, isMobile }) => {
  const state = parseSave(
    JSON.parse(await readFile('tests/fixtures/saves/v7-companion-waiting.json', 'utf8')),
  ).state;
  const sizes = isMobile
    ? [
        { width: 390, height: 844 },
        { width: 844, height: 390 },
        { width: 568, height: 320 },
        { width: 480, height: 320 },
      ]
    : [
        { width: 1440, height: 900 },
        { width: 1024, height: 640 },
      ];
  await page.setViewportSize(sizes[0]!);
  await ready(page, state);
  for (const size of sizes) {
    await page.setViewportSize(size);
    const at = `${size.width} × ${size.height}`;
    const measure = () =>
      page.locator('.quest-card').evaluate((card) => {
        const line = card.querySelector('.current-objective')!.getBoundingClientRect();
        const button = card.querySelector(':scope > .secondary-button')!.getBoundingClientRect();
        return {
          gap: Math.round(button.top - line.bottom),
          hidden: card.scrollHeight - card.clientHeight,
        };
      });
    await expect.poll(async () => (await measure()).gap, { message: at }).toBeGreaterThanOrEqual(6);
    expect((await measure()).hidden, at).toBeLessThanOrEqual(1);
  }
});

/** On the narrowest card "Choose a story" folds, and its two lines floated in mid-column. */
test('a folded “Choose a story” starts at the card’s left edge', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Only a phone’s card is narrow enough to fold it');
  // At 568px, where it once folded too, both links now fit on their line.
  await page.setViewportSize({ width: 520, height: 320 });
  const save = await readFile('tests/fixtures/saves/v11-landing-observed.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  const lefts = await page.locator('.quest-card').evaluate((card) => {
    const lines = (node: Element) => {
      const range = document.createRange();
      range.selectNodeContents(node);
      return [...range.getClientRects()].filter((r) => r.width > 0).map((r) => r.left);
    };
    return {
      title: Math.min(...lines(card.querySelector('h1')!)),
      choice: lines(card.querySelector('.quest-story-selector')!),
    };
  });
  expect(lefts.choice.length).toBeGreaterThan(1);
  for (const left of lefts.choice) expect(Math.abs(left - lefts.title)).toBeLessThanOrEqual(2);
});

/** A memory's number hung 5px below the line it stands beside, on a line meant for larger type. */
test('a memory’s number stands level with the line beside it', async ({ page }) => {
  const state = parseSave(
    JSON.parse(await readFile('tests/fixtures/saves/v11-lane-amphora-crossing-high.json', 'utf8')),
  ).state;
  await ready(page, state);
  await page.locator('.toolbar [data-action="journal"]').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Memories', exact: true }).click();
  const entry = page.locator('.journal-entry').first();
  await expect(entry).toBeVisible();
  const drop = await entry.evaluate((node) => {
    const top = (selector: string) => {
      const range = document.createRange();
      range.selectNodeContents(node.querySelector(selector)!);
      return range.getBoundingClientRect().top;
    };
    return top('.entry-number') - top('.eyebrow');
  });
  expect(Math.abs(drop)).toBeLessThanOrEqual(1);
  // The note beneath names the four stories in its sentence, each picked out from the words.
  const note = page.locator('.content-note', { hasText: 'About these stories' });
  await expect(note.locator('cite')).toHaveText([
    'Into the deep',
    'Through the roof',
    'At the gate',
    'Peace, be still',
  ]);
  const color = (selector: string) =>
    note
      .locator(selector)
      .first()
      .evaluate((node) => getComputedStyle(node).color);
  expect(await color('cite')).not.toBe(await color('p'));
});

/**
 * A closed card gives way to a notice, or to a story's own dialogue box, and was cut wherever
 * that fell: through the letters of its objective, or leaving a strip of its button.
 */
test('a closed card that gives way shows no line or button in part', async ({ page }) => {
  await page.setViewportSize({ width: 720, height: 450 });
  const save = await readFile('tests/fixtures/saves/v3-carrying-bread.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await settled(page);
  await page.locator('.quest-card .secondary-button').click();
  await expect(page.getByRole('button', { name: 'Take the mended net' })).toBeVisible();
  for (const [width, height] of [
    [720, 450],
    [853, 480],
    [960, 540],
    [412, 760],
  ] as const) {
    await page.setViewportSize({ width, height });
    // The box and the card settle over a few frames, a whole card passing the check before then.
    await page.waitForTimeout(500);
    const cut = await page.evaluate(() => {
      const card = document.querySelector<HTMLElement>('.quest-card')!;
      const fold = card.getBoundingClientRect().top + card.clientTop + card.clientHeight;
      const range = document.createRange();
      const cut: string[] = [];
      const crosses = (top: number, bottom: number) => top < fold - 1 && bottom > fold + 1;
      for (const line of card.querySelectorAll<HTMLElement>(
        'h1, .current-objective, .text-button',
      )) {
        const hidden = /^inset\(0px 0px ([\d.]+)(px|%)/.exec(getComputedStyle(line).clipPath);
        const box = line.getBoundingClientRect();
        const foot = !hidden
          ? box.bottom
          : hidden[2] === '%'
            ? box.top
            : box.bottom - Number(hidden[1]);
        range.selectNodeContents(line);
        for (const rect of range.getClientRects())
          if (rect.top < foot - 1 && crosses(rect.top, rect.bottom))
            cut.push(line.className || line.tagName);
      }
      for (const button of card.querySelectorAll<HTMLElement>('.secondary-button')) {
        const box = button.getBoundingClientRect();
        if (getComputedStyle(button).clipPath === 'none' && crosses(box.top, box.bottom))
          cut.push(button.textContent!.trim());
      }
      return cut;
    });
    expect(cut, `${width}×${height}`).toEqual([]);
  }
});

/** On the largest phones the card stopped short of the right, under a notice that did not. */
test('a phone’s story card keeps the same room on both sides, open or shut', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const save = await readFile('tests/fixtures/saves/v8-supply-on-the-road.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await settled(page);
  const card = page.locator('.quest-card');
  for (const steps of ['shut', 'open']) {
    for (const width of [360, 390, 430, 440]) {
      await page.setViewportSize({ width, height: 844 });
      await expect
        .poll(
          () =>
            card.evaluate((node) => {
              const sides = node.getBoundingClientRect();
              return [sides.left, innerWidth - sides.right].map(Math.round);
            }),
          `${width}, ${steps}`,
        )
        .toEqual([12, 12]);
    }
    await page.locator('.objective-toggle').click();
  }
});

/**
 * Between the smallest windows and a phone's height the card ran across the map, which covered
 * "Show steps" and often the button beside it. Opened, it had to end above the map, and hid what
 * to do next.
 */
test('in a short window the story card stands clear of the map and opens to its steps', async ({
  page,
}) => {
  const save = await readFile('tests/fixtures/saves/v7-road-investigation.json', 'utf8');
  await page.setViewportSize({ width: 390, height: 844 });
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await settled(page);
  await expect(page.locator('#toast')).toBeHidden({ timeout: 15_000 });
  const covered = () =>
    page.evaluate(() => {
      const over = [
        ...document.querySelectorAll(
          '.minimap-wrap button, .bottom-center button, .camera-controls button',
        ),
      ].map((node) => node.getBoundingClientRect());
      return [...document.querySelectorAll<HTMLElement>('.quest-card button')]
        .filter((button) => {
          const box = button.getBoundingClientRect();
          return over.some(
            (other) =>
              Math.min(box.right, other.right) - Math.max(box.left, other.left) > 1 &&
              Math.min(box.bottom, other.bottom) - Math.max(box.top, other.top) > 1,
          );
        })
        .map((button) => button.textContent!.trim());
    });
  const toggle = page.locator('.objective-toggle');
  for (const text of ['normal', 'large']) {
    await page.evaluate((size) => (document.documentElement.dataset.textSize = size), text);
    for (const [width, height] of [
      [320, 460],
      [390, 400],
      [430, 440],
      [480, 430],
      [600, 460],
    ] as const) {
      await page.setViewportSize({ width, height });
      const at = `${text} text at ${width}×${height}`;
      await expect.poll(covered, at).toEqual([]);
      await toggle.click();
      await expect(toggle).toHaveText(/Hide steps/);
      await expect
        .poll(
          () =>
            page.locator('.quest-card').evaluate((card) => {
              const top = card.getBoundingClientRect().top;
              const foot = card.querySelector('.objective-toggle')!.getBoundingClientRect().top;
              return [...card.querySelectorAll('.current-objective, .quest-steps li')].some(
                (line) => {
                  const box = line.getBoundingClientRect();
                  return box.top >= top && box.bottom <= foot + 6;
                },
              );
            }),
          `opened, ${at}`,
        )
        .toBe(true);
      await toggle.click();
      await expect(toggle).toHaveText(/Show steps/);
    }
  }
});

// A walk's line is taller than what is within reach, and lay over the foot of a full card.
test('in a short window a walk’s line stands clear of the story card', async ({ page }) => {
  const save = await readFile('tests/fixtures/saves/v7-road-investigation.json', 'utf8');
  await page.setViewportSize({ width: 390, height: 844 });
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await settled(page);
  await expect(page.locator('#toast')).toBeHidden({ timeout: 15_000 });
  for (const [width, height] of [
    [320, 450],
    [480, 430],
    [600, 421],
  ] as const) {
    await page.setViewportSize({ width, height });
    let walks = 0;
    await expect
      .poll(
        async () => {
          if (await page.locator('#overlay .panel').count()) await page.keyboard.press('Escape');
          await expect(page.locator('#overlay .panel')).toHaveCount(0);
          await page.locator('.toolbar [data-action="map"]').click();
          // The walk is short: the page itself looks at the first sight of its line, then ends it.
          return page.evaluate(
            async (row) => {
              const part = (name: string) => document.querySelector<HTMLElement>(name)!;
              document.querySelectorAll<HTMLElement>('.map-destinations button')[row]!.click();
              const walk = part('#travel-status');
              const frame = () => new Promise((next) => requestAnimationFrame(next));
              for (let tries = 0; walk.hidden && tries < 600; tries++) await frame();
              await frame();
              if (walk.hidden) return 'no walk seen';
              const card = part('.quest-card').getBoundingClientRect();
              const clear = card.bottom <= walk.getBoundingClientRect().top + 1;
              part('#travel-status [data-action="cancel-navigation"]').click();
              return clear;
            },
            (walks++ % 2) * 2,
          );
        },
        { message: `${width}×${height}`, timeout: 40_000 },
      )
      .toBe(true);
    await expect(page.locator('#travel-status')).toBeHidden();
  }
});

/**
 * The opened card was held to half the screen, and on most phones the first story of all said
 * "More below" for four to sixty pixels, with the ground clear beneath it down to the map.
 */
test('an upright phone shows the first story’s steps whole, clear of the map', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await ready(page);
  await dismiss(page);
  await settled(page);
  // A card gives way to a notice standing under it.
  await expect(page.locator('#toast')).toBeHidden({ timeout: 15_000 });
  await page.locator('.quest-card .objective-toggle').click();
  await expect(page.locator('.quest-card .quest-steps')).toBeVisible();
  const measured = () =>
    page.evaluate(() => {
      const card = document.querySelector<HTMLElement>('.quest-card')!;
      const cue = document.querySelector<HTMLElement>('.tray-more');
      const foot = Math.max(
        card.getBoundingClientRect().bottom,
        cue?.checkVisibility() ? cue.getBoundingClientRect().bottom : 0,
      );
      const map = document.querySelector('.minimap-wrap')!.getBoundingClientRect().top;
      return { hidden: card.scrollHeight - card.clientHeight, clear: map - foot };
    });
  for (const [width, height, whole] of [
    [390, 844, true],
    [393, 852, true],
    [375, 812, true],
    [360, 740, true],
    // Too short for all of it: the card scrolls, and its cue keeps off the map's rim.
    [375, 667, false],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(async () => {
      const { hidden, clear } = await measured();
      if (whole) expect(hidden).toBeLessThanOrEqual(1);
      else expect(hidden).toBeGreaterThan(24);
      expect(clear).toBeGreaterThanOrEqual(0);
    }, `${width} × ${height}`).toPass();
  }
});

/** In large text the same few pixels were left on a small laptop, and on a phone of 412 × 785. */
test('large text shows the first story’s steps whole too', async ({ page, isMobile }) => {
  await page.setViewportSize(isMobile ? { width: 412, height: 785 } : { width: 1280, height: 631 });
  await ready(page);
  await page.evaluate(() => (document.documentElement.dataset.textSize = 'large'));
  await dismiss(page);
  await settled(page);
  // A card gives way to a notice standing under it.
  await expect(page.locator('#toast')).toBeHidden({ timeout: 15_000 });
  await page.locator('.quest-card .objective-toggle').click();
  await expect(page.locator('.quest-card .quest-steps')).toBeVisible();
  const hidden = () =>
    page.locator('.quest-card').evaluate((card) => card.scrollHeight - card.clientHeight);
  await expect.poll(hidden).toBeLessThanOrEqual(1);
});
