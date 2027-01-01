import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { parseSave } from '../../src/persistence/schema';
import { dismiss, importState, ready, settled } from '../helpers/connection-browser';
import { chosenShelter } from '../helpers/galilee';
import { roadStart } from '../helpers/road';

/**
 * On a 390px phone the stone tabs ran 10px past the top bar's padding to the screen's edge, with
 * the gear's tab narrower than the rest; on narrower phones they ran further.
 */
test('the phone tabs are even stone slots inside the top bar at every phone width', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'The touch layout');
  await ready(page);
  await settled(page);
  for (const width of [414, 390, 375, 360, 320]) {
    await page.setViewportSize({ width, height: 760 });
    await page.waitForTimeout(150);
    const fit = await page.evaluate(() => {
      const bar = document.querySelector('.toolbar')!.getBoundingClientRect();
      const tabs = [...document.querySelectorAll<HTMLElement>('.toolbar button')]
        .filter((b) => b.offsetParent)
        .map((b) => b.getBoundingClientRect());
      const mark = document.querySelector('.logo-hud .logo-mark')?.getBoundingClientRect();
      return {
        right: bar.right,
        widths: tabs.map((t) => Math.round(t.width)),
        overlap: !!mark && mark.right > bar.left,
      };
    });
    expect(fit.widths, `tabs at ${width}px`).toEqual([44, 44, 44, 44, 44]);
    expect(fit.right, `bar's edge at ${width}px`).toBeLessThanOrEqual(width - 8);
    expect(fit.overlap).toBe(false);
  }
});

/** At 360px a returning traveler's "Tap to walk" broke over two lines beside its hand glyph. */
test('the walk hint keeps one line wherever a phone shows it', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'The touch layout');
  await ready(page);
  await dismiss(page);
  await page.getByRole('button', { name: 'Settings and saves' }).click();
  const save = readFileSync('tests/fixtures/saves/v6-living-capernaum.json', 'utf8');
  await importState(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await settled(page);
  for (const width of [414, 390, 375, 360]) {
    await page.setViewportSize({ width, height: 760 });
    await page.waitForTimeout(150);
    const hint = await page.evaluate(() => {
      const span = document.querySelector<HTMLElement>('.control-hints > span')!;
      const style = getComputedStyle(span);
      return {
        text: span.textContent!.trim(),
        lines: span.getBoundingClientRect().height / parseFloat(style.lineHeight),
      };
    });
    expect(hint.text, `hint at ${width}px`).toBe('Tap to walk');
    expect(hint.lines, `hint lines at ${width}px`).toBeLessThan(1.5);
  }
});

/** A phone's window footer offered an Esc key to press, which a finger does not have. */
test('a window offers its Esc key only where there is a keyboard', async ({ page, isMobile }) => {
  await ready(page);
  await page.locator('.toolbar [data-action="settings"]').click();
  const esc = page.locator('.panel-footer kbd');
  await expect(page.locator('.panel-footer [data-action="close"]')).toBeVisible();
  if (isMobile) await expect(esc).toBeHidden();
  else await expect(esc).toBeVisible();
});

/** A phone's controls list taught W A S D, E, R, J / I / M, Shift+F10 and Escape. */
test('the controls list names only the controls the device has', async ({ page, isMobile }) => {
  await ready(page);
  await dismiss(page);
  await page.getByRole('button', { name: 'Show all controls' }).click();
  const rows = page.locator('.controls-list > div');
  const keys = page.locator('.controls-list > .desktop-only');
  await expect(keys.filter({ hasText: 'W A S D' })).toHaveCount(1);
  await expect(keys.filter({ hasText: 'Escape' })).not.toHaveCount(0);
  const ground = rows.filter({ hasText: 'the ground' });
  await expect(ground).toBeVisible();
  await expect(ground.locator(isMobile ? '.touch-key' : '.pointer-key')).toBeVisible();
  await expect(ground.locator(isMobile ? '.pointer-key' : '.touch-key')).toBeHidden();
  await expect(rows.filter({ hasText: 'Emotes tab' })).toBeVisible();
  // A held finger opens the compass's menu as a right-click does, and the list says so.
  const compass = rows.filter({ hasText: 'Look north, east, south or west' });
  await expect(compass.locator(isMobile ? '.touch-key' : '.pointer-key')).toHaveText(
    isMobile ? 'Hold the compass' : 'Right-click the compass',
  );
  await expect(compass.locator(isMobile ? '.touch-key' : '.pointer-key')).toBeVisible();
  if (isMobile) for (const key of await keys.all()) await expect(key).toBeHidden();
  else for (const key of await keys.all()) await expect(key).toBeVisible();
  await expect(page.locator('.controls-list')).not.toContainText('(desktop)');
  // The Music and Rest tabs stand only in the desktop frame; elsewhere Settings holds them.
  const frame = rows.filter({ hasText: 'Music tab' }),
    settings = rows.filter({ hasText: 'Music, sound, saved journeys and rest' });
  await expect(isMobile ? frame : settings).toBeHidden();
  await expect(isMobile ? settings : frame).toBeVisible();
});

/** In a 1024px desktop window the top notice ran over the time of day beside the minimap. */
test('a notice keeps clear of the time of day in the desktop frame', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The desktop frame');
  await page.setViewportSize({ width: 1024, height: 640 });
  await ready(page);
  await dismiss(page);
  await page.getByRole('button', { name: 'Settings and saves' }).click();
  const save = readFileSync('tests/fixtures/saves/v6-living-capernaum.json', 'utf8');
  await importState(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  const toast = page.locator('#toast');
  await expect(toast).toBeVisible();
  for (const width of [1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 720 });
    await page.waitForTimeout(100);
    const apart = await page.evaluate(() => {
      const [a, b, c] = ['#toast', '.time-of-day', '.quest-card'].map((s) =>
        document.querySelector(s)!.getBoundingClientRect(),
      );
      const clear = (x: DOMRect, y: DOMRect) =>
        x.right <= y.left || y.right <= x.left || x.bottom <= y.top || y.bottom <= x.top;
      return [clear(a!, b!), clear(a!, c!)];
    });
    expect(apart, `at ${width}px`).toEqual([true, true]);
  }
});

/**
 * In an 800 by 600 window the minimap's cluster reaches below the middle at the side, and a
 * notice centred well clear of it was lifted over the top bar and the game's subtitle.
 */
test('a notice in a small window stands over the walk bar, clear of the top bar', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'A small desktop window');
  await page.setViewportSize({ width: 800, height: 600 });
  await ready(page);
  await dismiss(page);
  // The notice is the subject here, not its timing: it stays a minute on a slow runner.
  await page.evaluate(() => {
    const later = window.setTimeout.bind(window);
    window.setTimeout = ((handler: TimerHandler, delay?: number, ...rest: unknown[]) =>
      later(handler, (delay ?? 0) >= 4800 ? 60_000 : delay, ...rest)) as typeof window.setTimeout;
  });
  await page.getByRole('button', { name: 'Settings and saves' }).click();
  const save = readFileSync('tests/fixtures/saves/v10-way-home-complete.json', 'utf8');
  await importState(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await expect(page.locator('#toast')).toBeVisible();
  for (const [width, height] of [
    [800, 600],
    [900, 640],
    [760, 560],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(150);
    const place = await page.evaluate(() => {
      const [toast, bar, walk] = ['#toast', '.topbar', '.bottom-center'].map((s) =>
        document.querySelector(s)!.getBoundingClientRect(),
      );
      return {
        belowBar: toast!.top >= bar!.bottom,
        overWalk: toast!.bottom <= walk!.top,
        low: toast!.top > innerHeight / 2,
      };
    });
    expect(place, `at ${width}×${height}`).toEqual({ belowBar: true, overWalk: true, low: true });
  }
});

/** In a short desktop window a notice covered the title of the scene's reading panel. */
test('a notice in a scene keeps clear of its reading panel', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The desktop frame');
  await page.setViewportSize({ width: 1024, height: 640 });
  await ready(page);
  await dismiss(page);
  await page.getByRole('button', { name: 'Settings and saves' }).click();
  const save = readFileSync('tests/fixtures/saves/v9-storm-waking.json', 'utf8');
  await importState(page, parseSave(JSON.parse(save)).state);
  await expect(page.locator('#scene-controls')).toBeVisible();
  await expect(page.locator('#toast')).toBeVisible();
  for (const [width, height] of [
    [1024, 640],
    [1600, 640],
    [1440, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(100);
    const clear = await page.evaluate(() => {
      const [a, b] = ['#toast', '#scene-controls'].map((s) =>
        document.querySelector(s)!.getBoundingClientRect(),
      );
      return a!.right <= b!.left || a!.bottom <= b!.top;
    });
    expect(clear, `at ${width}×${height}`).toBe(true);
  }
});

/**
 * In an 800 by 600 window the reading panel lay along the foot: one line of the narration
 * showed, the Scripture waited below the fold and the boat was a speck in the strip above.
 */
test('a small window held wide keeps the reading panel at the side, its Scripture in view', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'A small desktop window');
  await page.setViewportSize({ width: 800, height: 600 });
  await ready(page);
  await dismiss(page);
  await page.evaluate(() => {
    const later = window.setTimeout.bind(window);
    window.setTimeout = ((handler: TimerHandler, delay?: number, ...rest: unknown[]) =>
      later(handler, (delay ?? 0) >= 4800 ? 60_000 : delay, ...rest)) as typeof window.setTimeout;
  });
  await page.getByRole('button', { name: 'Settings and saves' }).click();
  const save = readFileSync('tests/fixtures/saves/v9-storm-waking.json', 'utf8');
  await importState(page, parseSave(JSON.parse(save)).state);
  await expect(page.locator('#scene-controls')).toBeVisible();
  await expect(page.locator('#toast')).toBeVisible();
  for (const [width, height] of [
    [800, 600],
    [900, 640],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(150);
    const layout = await page.evaluate(() => {
      const box = (s: string) => document.querySelector(s)!.getBoundingClientRect();
      const [panel, reading, scripture, toast, bar] = [
        '#scene-controls',
        '.scene-reading',
        '.scene-scripture',
        '#toast',
        '.topbar',
      ].map(box);
      return {
        // Most of the height under the bar: along the foot it had a little over half of it.
        atTheSide:
          panel!.left > innerWidth * 0.35 && panel!.height > (innerHeight - bar!.bottom) * 0.75,
        scriptureInView: scripture!.top + 24 < reading!.bottom,
        noticeBeside: toast!.right <= panel!.left,
      };
    });
    expect(layout, `at ${width}×${height}`).toEqual({
      atTheSide: true,
      scriptureInView: true,
      noticeBeside: true,
    });
  }
});

/** Inside the gathering house, the place line above the minimap sat on the compass's rim. */
test('a long place line keeps clear of the compass below it', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Small desktop windows');
  await page.setViewportSize({ width: 800, height: 600 });
  await ready(page);
  await dismiss(page);
  await page.getByRole('button', { name: 'Settings and saves' }).click();
  const save = readFileSync('tests/fixtures/saves/v7-beyond-capernaum.json', 'utf8');
  await importState(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await expect(page.locator('.time-of-day')).toHaveText(/Inside the gathering house/);
  for (const [width, height] of [
    [800, 600],
    [760, 560],
    [1000, 700],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(100);
    const gaps = await page.evaluate(() => {
      const [line, compass, bar] = ['.time-of-day', '.minimap-compass', '.topbar'].map((s) =>
        document.querySelector(s)!.getBoundingClientRect(),
      );
      return { above: compass!.top - line!.bottom, below: line!.top - bar!.bottom };
    });
    expect(gaps.above, `at ${width}×${height}`).toBeGreaterThanOrEqual(1);
    expect(gaps.below, `at ${width}×${height}`).toBeGreaterThanOrEqual(6);
  }
});

/** A tablet's hints beside the chat taught W A S D to a screen with no keys. */
test('the hints beside the chat name keys only where there are keys', async ({
  page,
  isMobile,
}) => {
  await page.setViewportSize(isMobile ? { width: 1024, height: 768 } : { width: 960, height: 700 });
  await ready(page);
  await dismiss(page);
  const keys = page.locator('.control-hints > span:nth-child(2)');
  await expect(page.locator('.control-hints > span').first()).toBeVisible();
  if (isMobile) await expect(keys).toBeHidden();
  else await expect(keys).toBeVisible();
});

test('a working window speaks of Escape only where there is a key to press', async ({
  page,
  isMobile,
}) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await ready(page, chosenShelter(roadStart(), 'breeze'));
  await dismiss(page);
  await settled(page);
  await page.locator('#game-canvas').focus();
  await page.keyboard.press('e');
  const line = page.locator('.work-footer > span');
  await expect(line).toBeVisible();
  const words = await line.evaluate((node) => (node as HTMLElement).innerText);
  expect(words).toBe(isMobile ? 'Walk away to leave.' : 'Walk away or press Escape to leave.');
});
