import { expect, test, type Locator, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { parseSave } from '../../src/persistence/schema';
import { dismiss, ready, settled } from '../helpers/connection-browser';

/** How far a label's first glyph sits from a whole pixel; the face is drawn crisply within 0.1. */
const offGrid = (label: Locator) =>
  label.evaluate((node) => {
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    let text: Node | null;
    while ((text = walker.nextNode()) && !text.textContent?.trim());
    const range = document.createRange();
    range.selectNodeContents(text!);
    const start = range.getBoundingClientRect().left;
    return Math.abs(start - Math.round(start));
  });

/**
 * At 1× the pixel face smeared wherever a centered label started half a pixel in: "Your satchel"
 * over the docked satchel, and "Cheer", "Agree", "Think" and "Shrug" under their emotes.
 */
test('the side tabs’ centered labels are drawn on whole pixels', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The desktop frame');
  await page.setViewportSize({ width: 1280, height: 800 });
  const state = parseSave(
    JSON.parse(await readFile('tests/fixtures/saves/v8-supply-on-the-road.json', 'utf8')),
  ).state;
  await ready(page, state);
  await dismiss(page);
  await page.locator('.toolbar [data-action="emotes"]').click();
  const labels = await page.locator('.emote-grid button > span').all();
  expect(labels.length).toBeGreaterThan(10);
  for (const label of labels) await expect.poll(() => offGrid(label)).toBeLessThan(0.1);
  await page.locator('.toolbar [data-action="inventory"]').click();
  const title = page.locator('#overlay .panel-header h2');
  await expect(title).toHaveText('Your satchel');
  await expect.poll(() => offGrid(title)).toBeLessThan(0.1);
});

/** The journal's tabs took their widths from their labels, so no label could be set alone. */
test('the journal’s tabs share their row evenly with their labels on whole pixels', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'The tabs share a row from 768px');
  await page.setViewportSize({ width: 1280, height: 800 });
  await ready(page);
  await dismiss(page);
  await page.locator('.toolbar [data-action="journal"]').click();
  const tabs = await page.locator('.journal-categories > button').all();
  expect(tabs).toHaveLength(5);
  const widths = await Promise.all(
    tabs.map((tab) => tab.evaluate((node) => node.getBoundingClientRect().width)),
  );
  expect(new Set(widths.map(Math.round)).size).toBe(1);
  for (const tab of tabs) await expect.poll(() => offGrid(tab)).toBeLessThan(0.1);
});

/**
 * Many cards are inset 1.1rem, 17.6px, so every line of their paragraphs began 0.4px off the
 * grid. A paragraph of the face inset by such a fraction in an open window is moved onto it.
 */
test('a paragraph inset by a fraction of a pixel is drawn on whole pixels', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'The desktop window');
  await page.setViewportSize({ width: 1280, height: 800 });
  await ready(page);
  await dismiss(page);
  await page.getByRole('button', { name: 'Settings and saves' }).click();
  await page.locator('#overlay .panel-body').evaluate((body) => {
    const note = document.createElement('p');
    note.className = 'inset-probe';
    note.style.cssText = `font: 12px/1.5 'Way Pixel'; width: 140px; padding-left: 10.4px; margin: 0`;
    note.textContent = 'Nine original compositions follow your journey.';
    body.prepend(note);
  });
  const lines = () =>
    page.locator('.inset-probe').evaluate((node) => {
      const range = document.createRange();
      range.selectNodeContents(node);
      const starts = new Map<number, number>();
      for (const rect of range.getClientRects()) {
        const top = Math.round(rect.top);
        if (rect.width > 0) starts.set(top, Math.min(starts.get(top) ?? Infinity, rect.left));
      }
      return [...starts.values()].map((start) => Math.abs(start - Math.round(start)));
    });
  await expect.poll(async () => (await lines()).length).toBeGreaterThan(1);
  await expect.poll(async () => Math.max(...(await lines()))).toBeLessThan(0.02);
});

/** The first words seen on entering a place were centered half a pixel off beneath its name. */
test('the small print of an arrival’s plaque is drawn on whole pixels', async ({
  page,
  isMobile,
}) => {
  if (!isMobile) await page.setViewportSize({ width: 1280, height: 720 });
  for (const name of ['v10-return-visits', 'v7-road-complete', 'v11-landing-observed']) {
    const save = await readFile(`tests/fixtures/saves/${name}.json`, 'utf8');
    await ready(page, parseSave(JSON.parse(save)).state);
    await dismiss(page);
    const eyebrow = page.locator('.chapter-card-eyebrow');
    await expect(eyebrow).toBeVisible();
    await expect.soft
      .poll(() => offGrid(eyebrow), { message: name, timeout: 2500 })
      .toBeLessThan(0.1);
  }
});

/**
 * The lines of a centered paragraph start each at its own fraction, so a neighbor's words of
 * three lines began at 145.5, 156.75 and 216. A renderer that sets type between pixels smeared
 * two of them. They were seen to only once the speaker's head had stopped talking, too.
 */
test('a neighbor’s words of several lines are drawn on whole pixels at once', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'a phone sets its dialogue from the left');
  await page.setViewportSize({ width: 1280, height: 720 });
  // The head goes on talking for as long as the test does.
  await page.addInitScript(() =>
    addEventListener('animationstart', (event) => {
      if (event.animationName !== 'chathead-talk') return;
      for (const talk of (event.target as Element).getAnimations()) talk.playbackRate = 0.001;
    }),
  );
  for (const [name, large] of [
    ['v10-return-visits', false],
    ['v10-way-home-complete', false],
    ['v10-way-home-complete', true],
  ] as const) {
    const save = parseSave(
      JSON.parse(await readFile(`tests/fixtures/saves/${name}.json`, 'utf8')),
    ).state;
    await ready(page, save);
    if (large) await page.evaluate(() => (document.documentElement.dataset.textSize = 'large'));
    await dismiss(page);
    await settled(page);
    await page.locator('#nearby-action').click();
    const words = page.locator('.conversation-context .panel-lead').first();
    await expect(words).toBeVisible();
    // Where each line's own words begin, whatever stands around them.
    const starts = () =>
      words.evaluate((paragraph) => {
        const lines = new Map<number, number>();
        const walk = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT);
        for (let text = walk.nextNode(); text; text = walk.nextNode()) {
          const range = document.createRange();
          range.selectNodeContents(text);
          for (const { left, top, width } of range.getClientRects())
            if (width)
              lines.set(Math.round(top), Math.min(lines.get(Math.round(top)) ?? Infinity, left));
        }
        return [...lines.values()];
      });
    expect((await starts()).length, name).toBeGreaterThan(2);
    await expect
      .poll(
        async () => (await starts()).filter((left) => Math.abs(left - Math.round(left)) >= 0.1),
        { message: name },
      )
      .toEqual([]);
    // The hairs that bring them there are no part of what is said.
    expect(await words.evaluate((paragraph) => paragraph.textContent)).not.toMatch(/ {2}/);
  }
});

/**
 * An image drawn pixel for pixel at a fraction of its size loses whole rows and columns: the
 * journal's chatheads, at half size, kept every other pixel of their outline, and the world on
 * low quality alternated blocks one and two pixels wide.
 */
/** Images drawn pixel for pixel at other than a whole multiple of their size. */
const unevenPixelArt = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('img, canvas')].flatMap((node) => {
      if (getComputedStyle(node).imageRendering !== 'pixelated') return [];
      const rect = node.getBoundingClientRect();
      const [width, height] =
        node instanceof HTMLImageElement
          ? [node.naturalWidth, node.naturalHeight]
          : [(node as HTMLCanvasElement).width, (node as HTMLCanvasElement).height];
      if (!rect.width || !width || !height) return [];
      const whole = (k: number) => k >= 1 && Math.abs(k - Math.round(k)) < 0.01;
      // Measured in the screen's own pixels, which are what a block must fill evenly.
      const ratio = devicePixelRatio;
      return whole((rect.width * ratio) / width) && whole((rect.height * ratio) / height)
        ? []
        : [`${node.className} ${width}×${height} drawn ${rect.width}×${rect.height}`];
    }),
  );

/**
 * An image drawn pixel for pixel at a fraction of its size loses whole rows and columns: the
 * journal's chatheads, at half size, kept every other pixel of their outline, the world on low
 * quality alternated blocks one and two pixels wide, and on phones a satchel item's outline
 * thickened and thinned at 48 of its 64 pixels.
 */
test('pixel art is drawn pixel for pixel only at whole multiples of its size', async ({ page }) => {
  await ready(page);
  await dismiss(page);
  await page.locator('.toolbar [data-action="journal"]').click();
  await page.locator('.journal-categories > button', { hasText: 'People' }).click();
  await expect(page.locator('.directory-chathead').first()).toBeVisible();
  await expect
    .poll(() =>
      page
        .locator('.directory-chathead')
        .evaluateAll((heads) => heads.every((head) => (head as HTMLImageElement).complete)),
    )
    .toBe(true);
  expect(await unevenPixelArt(page)).toEqual([]);
  const save = await readFile('tests/fixtures/saves/v3-carrying-bread.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await page.locator('.toolbar [data-action="inventory"]').click();
  const sprite = page.locator('.satchel-slot-button .satchel-sprite');
  await expect
    .poll(() => sprite.evaluate((image) => (image as HTMLImageElement).naturalWidth))
    .toBe(64);
  expect(await unevenPixelArt(page)).toEqual([]);
});

/** "Sea of" and "Galilee" were one centered block whose lines differed in parity. */
test('both lines of the map’s water name are drawn on whole pixels', async ({ page }) => {
  await ready(page);
  await dismiss(page);
  await page.locator('.toolbar [data-action="map"]').click();
  const lines = page.locator('.lake-label > span');
  await expect(lines).toHaveText(['Sea of', 'Galilee']);
  for (const line of await lines.all()) await expect.poll(() => offGrid(line)).toBeLessThan(0.1);
});

/**
 * With a next stop and three map icons, the legend squeezed "Story to begin" and "You are here"
 * onto two lines each, and the entries after the first landed on whatever fraction of a pixel the
 * labels before them left: an indent on one moved the rest, so none could be set.
 */
test('the map legend keeps each entry whole and on whole pixels', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The desktop window');
  await page.setViewportSize({ width: 1280, height: 800 });
  const save = await readFile('tests/fixtures/saves/v3-carrying-bread.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await page.locator('.toolbar [data-action="map"]').click();
  const entries = page.locator('.map-legend > span');
  await expect(entries.filter({ hasText: 'Story to begin' })).toBeVisible();
  const lines = await entries.evaluateAll((spans) =>
    spans.map((span) => {
      const tops = [...span.childNodes].flatMap((node) => {
        if (!(node instanceof Text) || !node.data.trim()) return [];
        const range = document.createRange();
        range.selectNodeContents(node);
        return [...range.getClientRects()].map((rect) => Math.round(rect.top));
      });
      return new Set(tops).size;
    }),
  );
  expect(lines.length).toBeGreaterThan(7);
  expect(lines.every((count) => count === 1)).toBe(true);
  for (const entry of await entries.all())
    await expect.poll(() => offGrid(entry)).toBeLessThan(0.1);
});

/**
 * In the large reading size the Stories window's buttons share columns sized to their widest
 * label, so an indent on one moved the others, and "Track this story" ended half a pixel off.
 */
test('the large reading size keeps the story buttons on whole pixels', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'The desktop window');
  await page.setViewportSize({ width: 1280, height: 800 });
  const save = await readFile('tests/fixtures/saves/v10-way-home-complete.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await page.getByRole('button', { name: 'Settings and saves' }).click();
  await page.locator('[data-setting="textSize"]').selectOption('large');
  await dismiss(page);
  await page.locator('.toolbar [data-action="journal"]').click();
  await page.locator('.journal-categories > button', { hasText: 'Stories' }).click();
  const buttons = page.locator('.story-actions > button');
  await expect(buttons.filter({ hasText: 'Track this story' }).first()).toBeVisible();
  for (const button of (await buttons.all()).slice(0, 8))
    await expect.poll(() => offGrid(button)).toBeLessThan(0.1);
});

/**
 * A hair set among a button's words made two boxes of them, and "Track this story" stood in two
 * columns with a gap between, in a row whose buttons changed size as it was drawn.
 */
test('a button’s words of several lines stay together on whole pixels', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Saves & settings', exact: true }).click();
  await page.locator('[data-setting="textSize"]').selectOption('large');
  await page.locator('#import-save').setInputFiles('tests/fixtures/saves/v6-living-capernaum.json');
  await settled(page);
  await dismiss(page);
  await page.locator('.toolbar [data-action="journal"]').click();
  await page.locator('.journal-categories > button', { hasText: 'Stories' }).click();
  const button = page
    .locator('.story-register .story-actions > button', { hasText: 'Track this story' })
    .first();
  // Once the pass has been over the page, so that the words are read as they stand after it.
  await expect(
    page
      .locator('.story-register')
      .locator('[data-pixel-indent], [data-pixel-shift], [data-pixel-hair]')
      .first(),
  ).toBeAttached();
  const lines = await button.evaluate((node) => {
    const range = document.createRange();
    range.selectNodeContents(node);
    return [...range.getClientRects()].map(({ left, right, top }) => ({ left, right, top }));
  });
  const frame = await button.evaluate((node) => {
    const { left, right } = node.getBoundingClientRect();
    return (left + right) / 2;
  });
  expect(lines.length).toBeGreaterThan(1);
  for (const [index, { left, right, top }] of lines.entries()) {
    if (index) expect(top, 'each line is under the last').toBeGreaterThan(lines[index - 1]!.top);
    expect(Math.abs((left + right) / 2 - frame), 'centered').toBeLessThan(2);
  }
  // An indent meets the first line to the rest; with three lines, one may be left between.
  const whole = lines.filter(({ left }) => Math.abs(left - Math.round(left)) < 0.1);
  expect(whole.length).toBeGreaterThanOrEqual(lines.length - 1);
});

/**
 * The first notice of a journey, "Welcome to Capernaum…", was centered half a pixel off, and on a
 * phone it left "begin." alone on its second line.
 */
test('notices are drawn on whole pixels and wrap evenly', async ({ page, isMobile }) => {
  if (!isMobile) await page.setViewportSize({ width: 1280, height: 800 });
  await ready(page);
  const notice = page.locator('#toast .toast-text');
  await expect(notice).toContainText('Welcome to Capernaum');
  // The notice slides in, passing over the grid on its way; it is measured where it rests.
  await page
    .locator('#toast')
    .evaluate((toast) =>
      Promise.all(toast.getAnimations({ subtree: true }).map((animation) => animation.finished)),
    );
  if (isMobile) {
    const lines = await notice.evaluate((node) => {
      const range = document.createRange();
      range.selectNodeContents(node);
      return [...range.getClientRects()].filter((rect) => rect.width > 0).map((r) => r.width);
    });
    expect(lines).toHaveLength(2);
    expect(lines[1]!).toBeGreaterThan(lines[0]! / 2);
    return;
  }
  // A notice fades after a few seconds, and a hidden one sits at no place at all.
  await expect
    .poll(async () => ((await notice.isVisible()) ? offGrid(notice) : 1))
    .toBeLessThan(0.1);
});

/** On a phone half the stories' small lines left their last word alone: "FIND RUTH'S SEWING / POUCH". */
test('the small line over a story’s name breaks evenly', async ({ page }) => {
  const save = await readFile('tests/fixtures/saves/v10-way-home-complete.json', 'utf8');
  await page.setViewportSize({ width: 390, height: 844 });
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await page.locator('.toolbar [data-action="journal"]').first().click();
  await page.getByRole('button', { name: 'Stories', exact: true }).click();
  const small = page.locator('.story-register .eyebrow');
  await expect(small.first()).toBeVisible();
  const broken = await small.evaluateAll((nodes) =>
    nodes.flatMap((node) => {
      const range = document.createRange();
      range.selectNodeContents(node);
      const lines = new Map<number, number>();
      for (const { top, width } of range.getClientRects())
        lines.set(Math.round(top), (lines.get(Math.round(top)) ?? 0) + width);
      const [first, last] = [...lines.values()];
      return last === undefined ? [] : [{ text: node.textContent, share: last / first! }];
    }),
  );
  expect(broken.length).toBeGreaterThan(3);
  expect(broken.filter(({ share }) => share < 0.7)).toEqual([]);
});

/**
 * The world's prompt is told several times a second to stay hidden behind an open window. Each
 * telling was taken for a change, and every line in the window was measured and set again.
 */
test('a window at rest has its lines set once and then left alone', async ({ page }) => {
  await ready(page);
  await dismiss(page);
  await page.locator('.toolbar [data-action="journal"]').click();
  await expect(page.locator('#overlay .panel')).toBeVisible();
  await settled(page);
  await expect(page.locator('#toast')).toBeHidden({ timeout: 15_000 });
  const reset = () =>
    page.evaluate(async () => {
      let count = 0;
      const watch = new MutationObserver((records) => (count += records.length));
      watch.observe(document.querySelector('#overlay')!, {
        subtree: true,
        attributes: true,
        attributeFilter: ['data-pixel-indent', 'data-pixel-shift'],
      });
      await new Promise((resolve) => setTimeout(resolve, 1000));
      watch.disconnect();
      return count;
    });
  // Lines there are to set: without any, nothing would be seen to be set again.
  await expect(
    page.locator('#overlay :is([data-pixel-indent],[data-pixel-shift])').first(),
  ).toBeAttached();
  await expect.poll(reset, { timeout: 15_000 }).toBe(0);
});

/** Names stood at whatever fraction the world gave them, each smeared by a different amount. */
test('names in the world are drawn on whole pixels', async ({ page }) => {
  const save = await readFile('tests/fixtures/saves/v8-living-galilee-complete.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await settled(page);
  const pixels = await page.evaluate(() => devicePixelRatio);
  // The words of every name that is open, read together.
  const starts = () =>
    page.locator('#world-labels .world-label:visible').evaluateAll((names) =>
      names.flatMap((name) => {
        const range = document.createRange();
        range.selectNodeContents(name);
        const box = name.getBoundingClientRect();
        return range.getBoundingClientRect().width ? [box.left, box.top] : [];
      }),
    );
  await expect.poll(async () => (await starts()).length).toBeGreaterThan(3);
  for (const start of await starts())
    expect(Math.abs(start * pixels - Math.round(start * pixels))).toBeLessThan(0.05);
});

/** Words set loose under a heading, or before a key, had no box of their own to be moved by. */
test('a place’s status and the way back are drawn on whole pixels', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Phones set these at whole pixels already');
  await page.setViewportSize({ width: 1111, height: 700 });
  const save = await readFile('tests/fixtures/saves/v8-living-galilee-complete.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await page.locator('.toolbar [data-action="map"]').click();
  await page.getByRole('button', { name: 'Journey map' }).click();
  const places = page.locator('.journey-destination header > div');
  await expect(places.first()).toBeVisible();
  for (const place of await places.all()) {
    await expect.poll(() => offGrid(place.locator('h3'))).toBeLessThan(0.1);
    await expect
      .poll(() => offGrid(place.locator('.journey-destination-status')))
      .toBeLessThan(0.1);
  }
  await dismiss(page);
  await page.locator('#hud [data-action="help"]').first().click();
  const back = page.locator('.panel-footer .text-button');
  await expect(back).toBeVisible();
  await expect.poll(() => offGrid(back)).toBeLessThan(0.1);
  await expect.poll(() => offGrid(back.locator('kbd'))).toBeLessThan(0.1);
});

/** Half an odd width set the second column half a pixel in, and no one move suited its lines. */
test('places in two columns on a narrow phone are drawn on whole pixels', async ({ page }) => {
  await page.setViewportSize({ width: 391, height: 845 });
  const save = await readFile('tests/fixtures/saves/v8-living-galilee-complete.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await page.locator('.toolbar [data-action="map"]').click();
  const places = page.locator('.map-destinations button');
  await expect(places.filter({ hasText: 'Resting shelter' })).toBeVisible();
  // Every line of every place, by what its first words are.
  const off = () =>
    places.evaluateAll((buttons) =>
      buttons.flatMap((button) => {
        const walker = document.createTreeWalker(button, NodeFilter.SHOW_TEXT);
        const found: string[] = [];
        for (let text = walker.nextNode(); text; text = walker.nextNode()) {
          const range = document.createRange();
          range.selectNodeContents(text);
          for (const { left, width } of range.getClientRects())
            if (width > 0 && Math.abs(left - Math.round(left)) >= 0.1)
              found.push(`${text.textContent!.trim()} at ${left}`);
        }
        return found;
      }),
    );
  await expect.poll(off).toEqual([]);
});
