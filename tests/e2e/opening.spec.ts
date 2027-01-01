import { test, expect, type Page } from '@playwright/test';
import { ready, exported } from '../helpers/connection-browser';
import { worldPixels } from '../helpers/rendering';
import { writeFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { parseSave } from '../../src/persistence/schema';

// The cold open plays only on a first journey outside automation. These cases opt back in by
// hiding `navigator.webdriver`, the one condition the game uses to skip it for test runs.
async function asPlayer(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    // Title cards leave on a wall-clock timer, so record each one as it is inserted rather than
    // racing a slow software renderer to inspect it.
    const cards: { text: string; pointerEvents: string }[] = [];
    (window as unknown as { __cards: typeof cards }).__cards = cards;
    new MutationObserver((records) => {
      for (const record of records)
        for (const node of record.addedNodes)
          if (node instanceof HTMLElement && node.classList.contains('chapter-card'))
            cards.push({
              text: node.textContent ?? '',
              pointerEvents: getComputedStyle(node).pointerEvents,
            });
    }).observe(document, { childList: true, subtree: true });
  });
}
const shownCards = (page: Page) =>
  page.evaluate(
    () => (window as unknown as { __cards: { text: string; pointerEvents: string }[] }).__cards,
  );
const settled = (page: Page) =>
  expect(page.locator('#ui')).toHaveAttribute('data-action-pending', 'false');

/** Count frames that submit real indexed geometry through the public WebGL context. */
async function welcomeDrawing(page: Page) {
  return page.locator('#game-canvas').evaluate(async (node) => {
    const gl = (node as HTMLCanvasElement).getContext('webgl2')!;
    const draw = gl.drawElements;
    let submissions = 0;
    gl.drawElements = function (...args) {
      submissions++;
      draw.call(gl, ...args);
    };
    const started = performance.now();
    let frames = 0;
    let painted = 0;
    let previous = 0;
    try {
      await new Promise<void>((resolve) => {
        const sample = () => {
          frames++;
          if (submissions !== previous) painted++;
          previous = submissions;
          if (performance.now() - started >= 2000) resolve();
          else requestAnimationFrame(sample);
        };
        requestAnimationFrame(sample);
      });
      return { frames, painted, submissions, elapsedMs: performance.now() - started };
    } finally {
      gl.drawElements = draw;
    }
  });
}

test('welcome retains the focused control through orientation changes and preserves the saved journey', async ({
  page,
}, info) => {
  await page.goto('/');
  await expect(page.locator('.welcome-saves')).toHaveCSS('opacity', '1');
  const layouts = [
    { width: 390, height: 844 },
    { width: 568, height: 320 },
    { width: 844, height: 300 },
    { width: 607, height: 740 },
    { width: 320, height: 568 },
  ];
  const focusedVisible = () =>
    page.locator('.welcome-card').evaluate((card) => {
      const active = document.activeElement as HTMLElement;
      const bounds = card.getBoundingClientRect();
      const rect = active.getBoundingClientRect();
      const style = getComputedStyle(card);
      const border = parseFloat(style.borderTopWidth);
      return {
        action: active.dataset.action,
        control: { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right },
        card: { top: bounds.top, bottom: bounds.bottom, left: bounds.left, right: bounds.right },
        visible:
          card.contains(active) &&
          rect.height >= 44 &&
          rect.top >= bounds.top + border + 3 &&
          rect.bottom <= bounds.bottom - border - 3 &&
          rect.left >= bounds.left + border + 3 &&
          rect.right <= bounds.right - border - 3 &&
          rect.top >= 0 &&
          rect.bottom <= innerHeight,
      };
    });
  const checkLayouts = async (action: 'begin' | 'continue') => {
    const primary = page.locator(`.welcome-card [data-action="${action}"]`);
    await expect(primary).toBeFocused();
    for (const layout of layouts) {
      await page.setViewportSize(layout);
      await writeFile(
        info.outputPath(`welcome-${action}-${layout.width}x${layout.height}.json`),
        JSON.stringify(await focusedVisible(), null, 2),
      );
      await expect.poll(async () => (await focusedVisible()).visible).toBe(true);
      await expect(primary).toBeFocused();
      if (action === 'begin' && layout.width >= 480 && layout.height <= 420) {
        const menu = await page.locator('.welcome-card').evaluate((card) => {
          const bounds = card.getBoundingClientRect();
          const nodes = ['.welcome-brand', '.primary-button', '.welcome-saves'].map((selector) => {
            const node = card.querySelector<HTMLElement>(selector)!;
            const rect = node.getBoundingClientRect();
            return {
              selector,
              top: rect.top,
              bottom: rect.bottom,
              height: rect.height,
              visible: rect.top >= bounds.top + 8 && rect.bottom <= bounds.bottom - 8,
            };
          });
          return {
            nodes,
            textSize: parseFloat(getComputedStyle(card.querySelector('.welcome-copy')!).fontSize),
          };
        });
        await writeFile(
          info.outputPath(`welcome-menu-${layout.width}x${layout.height}.json`),
          JSON.stringify(menu, null, 2),
        );
        expect(menu.textSize).toBeGreaterThanOrEqual(13);
        for (const node of menu.nodes) {
          expect(node.visible, node.selector).toBe(true);
          if (node.selector !== '.welcome-brand') expect(node.height).toBeGreaterThanOrEqual(44);
        }
      }
      await page.screenshot({
        path: info.outputPath(`welcome-${action}-${layout.width}x${layout.height}.png`),
        scale: 'css',
      });
    }
  };
  await checkLayouts('begin');
  await page.getByRole('button', { name: 'Begin your journey', exact: true }).click();
  await expect(page.locator('#game-canvas')).toHaveAttribute('data-region', 'capernaum');
  await settled(page);
  const remembered = await exported(page);
  await page.locator('[data-setting="textSize"]').selectOption('large');
  await page.reload();
  await expect(page.locator('.welcome-saves')).toHaveCSS('opacity', '1');
  await checkLayouts('continue');
  const recap = page.locator('.welcome-recap summary');
  await page.keyboard.press('Shift+Tab');
  await expect(recap).toBeFocused();
  await page.setViewportSize({ width: 568, height: 320 });
  await expect.poll(async () => (await focusedVisible()).visible).toBe(true);
  await page.keyboard.press('Enter');
  await expect(page.locator('.welcome-recap details')).toHaveAttribute('open', '');
  await page.setViewportSize({ width: 844, height: 300 });
  await expect(recap).toBeFocused();
  await expect.poll(async () => (await focusedVisible()).visible).toBe(true);
  await page.keyboard.press('Shift+Tab');
  const saves = page.getByRole('button', { name: 'Saves & settings' });
  await expect(saves).toBeFocused();
  await page.setViewportSize({ width: 607, height: 740 });
  await expect.poll(async () => (await focusedVisible()).visible).toBe(true);
  await expect(saves).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(recap).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.locator('.welcome-card [data-action="continue"]')).toBeFocused();
  await page.setViewportSize({ width: 320, height: 568 });
  await expect.poll(async () => (await focusedVisible()).visible).toBe(true);
  await page.getByRole('button', { name: 'Continue your journey', exact: true }).click();
  await settled(page);
  const resumed = await exported(page);
  expect({ ...resumed, playTime: 0 }).toEqual({ ...remembered, playTime: 0 });
});

test('a still welcome view leaves rendering time for controls and resumes its live backdrop', async ({
  page,
}, info) => {
  const models: string[] = [];
  page.on('request', (request) => {
    if (request.url().endsWith('.glb')) models.push(request.url());
  });
  await page.goto('/');
  await expect(page.locator('#game-canvas')).toHaveAttribute('data-title', 'true');
  await page.getByRole('button', { name: 'Saves & settings' }).click();
  await page.locator('[data-setting="quality"]').selectOption('low');
  await page.getByRole('button', { name: 'Close menu', exact: true }).click();
  const animated = await welcomeDrawing(page);
  await page.getByRole('button', { name: 'Saves & settings' }).click();
  await page.locator('[data-setting="reducedMotion"]').check();
  await page.getByRole('button', { name: 'Close menu', exact: true }).click();
  const still = await welcomeDrawing(page);
  await writeFile(
    info.outputPath('welcome-drawing.json'),
    JSON.stringify({ animated, still }, null, 2),
  );
  expect(still.painted).toBeGreaterThanOrEqual(2);
  expect(still.painted).toBeLessThanOrEqual(Math.ceil(still.elapsedMs / 100) + 1);
  expect(animated.painted).toBeGreaterThan(still.painted * 2);
  // The still canvas continues repainting after orientation and panel-size changes.
  await page.setViewportSize({ width: 568, height: 320 });
  const resized = await welcomeDrawing(page);
  expect(resized.painted).toBeGreaterThanOrEqual(2);
  expect(resized.painted).toBeLessThanOrEqual(Math.ceil(resized.elapsedMs / 100) + 1);
  await page.screenshot({ path: info.outputPath('opening-still-landscape.png'), scale: 'css' });
  await page.getByRole('button', { name: 'Saves & settings' }).click();
  await page.locator('[data-setting="reducedMotion"]').uncheck();
  await page.getByRole('button', { name: 'Close menu', exact: true }).click();
  const resumed = await welcomeDrawing(page);
  expect(resumed.painted).toBeGreaterThan(resized.painted * 2);
  const pixels = await worldPixels(page);
  expect(pixels.lost).toBe(false);
  expect(pixels.error).toBe(0);
  expect(pixels.opaque).toBeGreaterThan(0.95);
  expect(pixels.colors).toBeGreaterThan(20);
  expect(pixels.colored).toBeGreaterThan(0.5);
  expect(models).toEqual([]);
  await expect(page.locator('#game-canvas')).not.toHaveAttribute('data-region', /.+/);
});

test('a first journey opens with a skippable cold open, then a veiled arrival and a title card', async ({
  page,
}, info) => {
  await asPlayer(page);
  const models: string[] = [];
  page.on('request', (r) => {
    if (r.url().endsWith('.glb')) models.push(r.url());
  });
  await page.goto('/');
  await expect(page.locator('#game-canvas')).toHaveAttribute('data-title', 'true');
  await expect(page.locator('.welcome-card')).toHaveCSS('opacity', '1');
  await expect(page.locator('.welcome-saves')).toHaveCSS('opacity', '1');
  const pixels = await worldPixels(page);
  expect(pixels.lost).toBe(false);
  expect(pixels.error).toBe(0);
  expect(pixels.opaque).toBeGreaterThan(0.95);
  expect(pixels.colors).toBeGreaterThan(20);
  expect(pixels.colored).toBeGreaterThan(0.5);
  await writeFile(info.outputPath('welcome-pixels.json'), JSON.stringify(pixels, null, 2));
  await page.screenshot({ path: info.outputPath('opening-welcome.png'), scale: 'css' });
  expect(models).toEqual([]);
  // Like the other journeys, this flow runs at Low so software-rendered CI can keep pace.
  await page.getByRole('button', { name: 'Saves & settings' }).click();
  await page.locator('[data-setting="quality"]').selectOption('low');
  await page.getByRole('button', { name: 'Close menu', exact: true }).click();
  await page.getByRole('button', { name: 'Begin your journey', exact: true }).click();
  const opening = page.getByRole('dialog', { name: 'Opening' });
  await expect(opening).toBeVisible();
  await expect(opening.locator('.cold-open-provenance')).toContainText('Original narration');
  // Focus used to start on Skip, so the key that continues a conversation ended the opening.
  await expect(page.locator('.cold-open-continue')).toBeFocused();
  const narration = opening.locator('.cold-open-text');
  const first = (await narration.textContent())!;
  expect(first.length).toBeGreaterThan(20);
  await page.keyboard.press('Space');
  await expect(narration).not.toHaveText(first);
  const second = (await narration.textContent())!;
  // A key held down is one press, not a run through every card.
  await page.keyboard.down('Enter');
  await expect(narration).not.toHaveText(second);
  const third = (await narration.textContent())!;
  for (let i = 0; i < 4; i++) await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  await expect(narration).toHaveText(third);
  await expect(opening).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.locator('.cold-open-skip')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(page.locator('.cold-open-continue')).toBeFocused();
  await page.locator('.cold-open-skip').click();
  await expect(opening).toHaveCount(0);
  await expect(page.locator('#game-canvas')).toHaveAttribute('data-region', 'capernaum');
  await settled(page);
  // The title card announces the place but never intercepts the world or HUD.
  await expect
    .poll(() => shownCards(page))
    .toContainEqual({ text: expect.stringContaining('Capernaum'), pointerEvents: 'none' });
  await expect(page.locator('.veil')).toHaveCount(0, { timeout: 10_000 });
  await expect(page.locator('#game-canvas')).not.toHaveAttribute('data-title');
  await page.locator('#game-canvas').press('F3');
  await expect(
    page.locator('.diagnostics-table tr').filter({ hasText: 'Scenes' }).locator('td'),
  ).toHaveText('1');
  await page.getByRole('button', { name: 'Close menu', exact: true }).click();
  // Returning players continue straight into their journey.
  await page.reload();
  await page.getByRole('button', { name: 'Continue your journey' }).click();
  await expect(page.locator('#game-canvas')).toHaveAttribute('data-region', 'capernaum');
  await expect(page.locator('.cold-open')).toHaveCount(0);
});

test('chapter title announcements stay connected and polite without moving keyboard focus', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const arrivals: { text: string; connected: boolean; focused: string | undefined }[] = [];
    (window as unknown as { __announcedArrivals: typeof arrivals }).__announcedArrivals = arrivals;
    new MutationObserver((records) => {
      for (const record of records)
        for (const node of record.addedNodes) {
          if (!(node instanceof HTMLElement) || !node.classList.contains('chapter-card')) continue;
          const live = document.querySelector<HTMLElement>(
            '#ui > .chapter-card-live[role="status"][aria-live="polite"]',
          );
          arrivals.push({
            text: live?.textContent ?? '',
            connected: live?.isConnected ?? false,
            focused: (document.activeElement as HTMLElement | null)?.id,
          });
        }
    }).observe(document, { childList: true, subtree: true });
  });
  await ready(page);
  // Record entry rather than racing the title's wall-clock fade on slow software WebGL.
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (
            window as unknown as {
              __announcedArrivals: { text: string; connected: boolean; focused?: string }[];
            }
          ).__announcedArrivals,
      ),
    )
    .toContainEqual({
      text: expect.stringContaining('Capernaum'),
      connected: true,
      focused: 'game-canvas',
    });
  const live = page.locator('#ui > .chapter-card-live');
  await expect(live).toHaveCount(1);
  await expect(live).toHaveAttribute('role', 'status');
  await expect(live).toHaveAttribute('aria-live', 'polite');
  await expect(live).toContainText('Capernaum');
  const journal = page.locator('.toolbar [data-action="journal"]');
  await journal.focus();
  await expect(page.locator('.chapter-card')).toHaveCount(0);
  await expect(journal).toBeFocused();
  // Removing the noninteractive title leaves its live announcement connected to the UI.
  await expect(live).toContainText('Capernaum');
  await expect(live).toHaveCount(1);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('Settings replays the opening; Escape leaves it and reduced motion shows still cards', async ({
  page,
}) => {
  await asPlayer(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Saves & settings' }).click();
  await page.locator('[data-setting="reducedMotion"]').check();
  await page.locator('[data-action="replay-opening"]').click();
  const opening = page.getByRole('dialog', { name: 'Opening' });
  await expect(opening).toBeVisible();
  await expect(page.locator('.cold-open')).toHaveClass(/is-reduced/);
  await page.keyboard.press('Escape');
  await expect(opening).toHaveCount(0);
  // Watching the opening does not start or change a journey.
  await expect(page.getByRole('button', { name: 'Begin your journey', exact: true })).toBeVisible();
  await expect(page.locator('#game-canvas')).not.toHaveAttribute('data-region', /.+/);
});

test('the title is the same black login box, yellow headline and stone button at every size', async ({
  page,
}) => {
  // Phones and tablets once fell back to a plain brown card with cream text.
  await page.goto('/');
  await expect(page.locator('.welcome-saves')).toHaveCSS('opacity', '1');
  for (const layout of [
    { width: 1440, height: 900 },
    { width: 820, height: 1180 },
    { width: 390, height: 844 },
    { width: 844, height: 390 },
  ]) {
    await page.setViewportSize(layout);
    const card = page.locator('.welcome-card');
    // Solid: boats sailing behind a see-through card showed through its words as ghosts.
    await expect(card, JSON.stringify(layout)).toHaveCSS('background-color', 'rgb(5, 8, 10)');
    await expect(card.locator('h1')).toHaveCSS('color', 'rgb(255, 255, 0)');
    await expect(card.locator('> .eyebrow')).toHaveCSS('color', 'rgb(255, 152, 31)');
    await expect(card.locator('.primary-button')).toHaveCSS('color', 'rgb(255, 255, 255)');
  }
});

test('in an upright window the title box and its words stand in the middle', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto('/');
  await expect(page.locator('.welcome-saves')).toHaveCSS('opacity', '1');
  for (const [width, height] of [
    [820, 1180],
    [768, 1024],
    [600, 960],
    [480, 900],
    [390, 844],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(async () => {
      const found = await page.locator('.welcome-card').evaluate((card) => {
        const middle = (box: DOMRect) => (box.left + box.right) / 2;
        const words = document.createRange();
        return {
          box: middle(card.getBoundingClientRect()),
          transform: getComputedStyle(card).transform,
          words: [...card.querySelectorAll(':scope > :is(h1, .welcome-copy, .welcome-note)')].map(
            (part) => {
              words.selectNodeContents(part);
              return middle(words.getBoundingClientRect());
            },
          ),
        };
      });
      expect(Math.abs(found.box - width / 2)).toBeLessThanOrEqual(1);
      expect(found.transform, 'no half pixels').toBe('none');
      expect(found.words.length).toBeGreaterThanOrEqual(3);
      for (const words of found.words) expect(Math.abs(words - width / 2)).toBeLessThanOrEqual(6);
    }, `${width}×${height}`).toPass({ timeout: 10_000 });
  }
});

/** At 320 by 320, a page at 400%, the card opened at its first button, the game's name above it. */
test('the smallest window opens on the game’s name with both ways in', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 320 });
  await page.goto('/');
  await expect(page.locator('.welcome-card .primary-button')).toBeFocused();
  const seen = () =>
    page.evaluate(() => {
      const card = document.querySelector<HTMLElement>('.welcome-card')!.getBoundingClientRect();
      const parts = ['.logo-word', 'h1', '.welcome-copy', '.primary-button', '.welcome-saves'];
      return parts.filter((name) => {
        const box = document.querySelector(`.welcome-card ${name}`)!.getBoundingClientRect();
        return box.top < card.top || box.bottom > card.bottom;
      });
    });
  await expect.poll(seen, { message: 'parts out of sight' }).toEqual([]);
  await expect(page.locator('.welcome-more')).toHaveCount(0);
});

/**
 * In a window up to 540px tall the title was drawn at 21px, between two sizes the pixel face has, so
 * its strokes came out uneven, and the card ran on to the window's foot with nothing in it.
 */
test('a short window’s title card keeps the pixel sizes and ends under its words', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.locator('.welcome-card .primary-button')).toBeFocused();
  for (const [width, height] of [
    [390, 540],
    [600, 480],
    [960, 540],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(
        () =>
          page.locator('.welcome-card').evaluate((card) => {
            const box = card.getBoundingClientRect();
            const last = card.querySelector('.welcome-saves')!.getBoundingClientRect();
            const size = parseFloat(getComputedStyle(card.querySelector('h1')!).fontSize);
            return {
              offGrid: size % 6,
              empty: box.bottom - last.bottom > 48,
              middle: Math.abs(box.top - (innerHeight - box.bottom)) <= 1,
            };
          }),
        `${width}×${height}`,
      )
      .toEqual({ offGrid: 0, empty: false, middle: true });
  }
});

/**
 * At 1280×720 a returning traveler found "Saves & settings" hard on the card's foot. Lower down it
 * was out of sight, and opening "Where you left off" put "Continue your journey" there as well.
 */
test('a returning traveler’s card shows its buttons, or says that more waits below', async ({
  page,
  isMobile,
}) => {
  const save = readFileSync('tests/fixtures/saves/v8-supply-on-the-road.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await page.reload();
  const card = page.locator('.welcome-card');
  const more = page.locator('.welcome-more');
  await expect(card.locator('.welcome-recap')).toBeVisible({ timeout: 60_000 });
  await page.setViewportSize(isMobile ? { width: 390, height: 844 } : { width: 1280, height: 720 });
  await expect
    .poll(() =>
      card.evaluate((node) => {
        const saves = node.querySelector('.welcome-saves')!;
        return node.getBoundingClientRect().bottom - saves.getBoundingClientRect().bottom;
      }),
    )
    .toBeGreaterThanOrEqual(12);
  await expect(more).toBeHidden();
  await card.getByText('Where you left off').click();
  await expect(more).toHaveText('More below ↓');
  await card.evaluate((node) => (node.scrollTop = node.scrollHeight));
  await expect(more).toHaveText('More above ↑');
  await expect(card.locator('.welcome-saves')).toBeInViewport({ ratio: 1 });
  await card.evaluate((node) => (node.scrollTop = 0));
  await card.getByText('Where you left off').click();
  await expect(more).toBeHidden();
});

// The plaque naming the place lay across the lower corner of the box in an upright window.
test('the title’s place name stands clear of a returning traveler’s box', async ({ page }) => {
  const save = readFileSync('tests/fixtures/saves/v9-ready-to-cross.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await page.reload();
  const card = page.locator('.welcome-card'),
    place = page.locator('.welcome-location');
  await expect(card.locator('.welcome-recap')).toBeVisible({ timeout: 60_000 });
  for (const opened of [false, true]) {
    if (opened) await card.getByText('Where you left off').click();
    for (const [width, height] of [
      [700, 760],
      [700, 900],
      [740, 1000],
      [768, 1024],
      [820, 1180],
    ] as const) {
      await page.setViewportSize({ width, height });
      await expect(async () => {
        const boxes = await page.evaluate(() =>
          ['.welcome-card', '.welcome-location'].map((part) => {
            const { left, right, top, bottom } = document
              .querySelector(part)!
              .getBoundingClientRect();
            return { left, right, top, bottom };
          }),
        );
        const [box, name] = boxes as [(typeof boxes)[0], (typeof boxes)[0]];
        const across = Math.min(box.right, name.right) - Math.max(box.left, name.left),
          down = Math.min(box.bottom, name.bottom) - Math.max(box.top, name.top);
        expect(across > 0 && down > 0, `${width}×${height} ${opened}`).toBe(false);
      }).toPass({ timeout: 10_000 });
      // A tablet has the room, and keeps the name.
      if (height >= 1024) await expect(place).toBeVisible();
    }
  }
});

// In the window a laptop's browser leaves, the card was 11 to 32px too tall, and grew a scroll bar
// and "More below" for the sake of them.
test('a returning traveler’s card stands whole in a laptop’s window', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'a desktop window');
  const save = readFileSync('tests/fixtures/saves/v8-supply-on-the-road.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await page.reload();
  const card = page.locator('.welcome-card');
  await expect(card.locator('.welcome-recap')).toBeVisible({ timeout: 60_000 });
  for (const height of [560, 600, 624, 631, 641, 653, 690, 700, 719, 720, 768]) {
    await page.setViewportSize({ width: 1280, height });
    await expect
      .poll(() => card.evaluate((node) => node.scrollHeight - node.clientHeight), `${height}px`)
      .toBeLessThanOrEqual(0);
    await expect(page.locator('.welcome-more')).toBeHidden();
    await expect(card.locator('.welcome-saves')).toBeInViewport({ ratio: 1 });
  }
});

// Between a small phone's own bars the browser leaves some 550px, and "Saves & settings", the way
// to a kept journey, waited below the card's fold.
test('a small phone’s title card shows every way in, for a new or a returning traveler', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 553 });
  await page.goto('/');
  const shown = async (who: string) => {
    for (const [width, height] of [
      [375, 553],
      [320, 568],
      [390, 664],
    ] as const) {
      await page.setViewportSize({ width, height });
      await expect
        .poll(
          () =>
            page.locator('.welcome-card').evaluate((card) => {
              const box = card.getBoundingClientRect();
              return [...card.querySelectorAll(':scope > button')]
                .filter((button) => {
                  const line = button.getBoundingClientRect();
                  return line.top < box.top || line.bottom > box.bottom + 1;
                })
                .map((button) => button.textContent!.trim());
            }),
          `${who} at ${width}×${height}`,
        )
        .toEqual([]);
    }
  };
  await expect(page.locator('.welcome-card .primary-button')).toBeFocused();
  await shown('new');
  // This journey's last memory takes two lines.
  const save = readFileSync('tests/fixtures/saves/v6-interrupted-repair.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await page.reload();
  await expect(page.locator('.welcome-recap')).toBeVisible({ timeout: 60_000 });
  await shown('returning');
});
