import { test, expect, type Locator } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { parseSave } from '../../src/persistence/schema';
import { dismiss, exported, ready, settled, visit } from '../helpers/connection-browser';

test('right-clicking the compass offers Look North, East, South and West', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'The compass menu belongs to the desktop pointer');
  await ready(page);
  await settled(page);
  const before = await exported(page);
  await page.getByRole('button', { name: 'Close menu', exact: true }).click();
  // The camera eases round, so the minimap bearing is polled until it settles.
  const wrap = page.locator('.minimap-wrap');
  const bearing = async () => {
    const value = await wrap.evaluate((node) =>
      parseFloat(getComputedStyle(node).getPropertyValue('--map-bearing')),
    );
    return Math.round(((value % 360) + 360) % 360);
  };
  const compass = page.locator('.minimap-compass');
  for (const [direction, expected] of [
    ['East', 270],
    ['South', 180],
    ['West', 90],
    ['North', 0],
  ] as const) {
    await compass.click({ button: 'right' });
    const menu = page.getByRole('menu', { name: 'Choose Option' });
    await expect(menu.getByRole('menuitem')).toHaveText([
      'Look North',
      'Look East',
      'Look South',
      'Look West',
      'Cancel',
    ]);
    await menu.getByRole('menuitem', { name: 'Look ' + direction }).click();
    await expect(menu).toHaveCount(0);
    await expect.poll(bearing, { timeout: 10_000 }).toBe(expected);
  }
  // The menu catches its own clicks: its title neither closes it nor walks the traveler.
  const player = page.locator('#minimap-player');
  const still = await player.getAttribute('transform');
  await compass.click({ button: 'right' });
  await page.locator('.item-option-menu .world-option-title').click();
  await expect(page.getByRole('menu', { name: 'Choose Option' })).toBeVisible();
  await page.waitForTimeout(500);
  await expect(player).toHaveAttribute('transform', still!);
  await page.keyboard.press('Escape');
  // The keyboard's menu key opens the same menu beside the compass, not in the corner.
  await compass.focus();
  await page.keyboard.press('Shift+F10');
  const keyed = page.getByRole('menu', { name: 'Choose Option' });
  await expect(keyed).toBeVisible();
  const at = (await compass.boundingBox())!;
  const box = (await keyed.boundingBox())!;
  expect(Math.abs(box.x - (at.x + at.width / 2))).toBeLessThan(at.width + box.width);
  expect(Math.abs(box.y - (at.y + at.height / 2))).toBeLessThan(at.height + box.height);
  await page.keyboard.press('Escape');
  // Escape closes the menu and returns focus to the compass.
  await compass.click({ button: 'right' });
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu', { name: 'Choose Option' })).toHaveCount(0);
  await expect(compass).toBeFocused();
  const after = await exported(page);
  expect({ ...after, position: before.position, playTime: before.playTime }).toEqual(before);
});

test('Home, End, Tab and the windows’ keys work in the compass menu as they do in the world’s', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'The compass menu belongs to the desktop pointer');
  await ready(page);
  await dismiss(page);
  await settled(page);
  const compass = page.locator('.minimap-compass');
  const menu = page.getByRole('menu', { name: 'Choose Option' });
  const entry = (name: string) => menu.getByRole('menuitem', { name, exact: true });
  await compass.focus();
  await page.keyboard.press('Shift+F10');
  await expect(entry('Look North')).toBeFocused();
  await page.keyboard.press('End');
  await expect(entry('Cancel')).toBeFocused();
  await page.keyboard.press('Home');
  await expect(entry('Look North')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(entry('Look South')).toBeFocused();
  await page.keyboard.press('Home');
  await expect(entry('Look North')).toBeFocused();
  // Tab puts the menu away and goes on from the compass, not round the frame under an open menu.
  const next = await compass.evaluate((node) => {
    const stops = [
      ...document.querySelectorAll<HTMLElement>('button, canvas[tabindex="0"]'),
    ].filter(
      (stop) =>
        stop.tabIndex >= 0 && stop.getClientRects().length > 0 && !stop.closest('[role="menu"]'),
    );
    const after = stops[stops.indexOf(node as HTMLElement) + 1];
    return after?.className ?? null;
  });
  await page.keyboard.press('Tab');
  await expect(menu).toHaveCount(0);
  await expect(compass).not.toBeFocused();
  expect(
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.className ?? null),
  ).toBe(next);
  // And back the other way: Shift+Tab closes it and steps back from the compass.
  await compass.focus();
  await page.keyboard.press('Shift+F10');
  await expect(menu).toBeVisible();
  await page.keyboard.press('Shift+Tab');
  await expect(menu).toHaveCount(0);
  await expect(compass).not.toBeFocused();
  await expect(page.locator('#game-canvas')).not.toBeFocused();
  // A window's key puts the menu away before the window opens, and closing the window gives
  // the keyboard back to the compass.
  await compass.focus();
  await page.keyboard.press('Shift+F10');
  await expect(menu).toBeVisible();
  await page.keyboard.press('j');
  await expect(page.getByRole('dialog', { name: 'A traveler’s journal' })).toBeVisible();
  await expect(menu).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(compass).toBeFocused();
});

test('the run orb and map orb answer a right-click with their own action', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Orb menus belong to the desktop pointer');
  await ready(page);
  await settled(page);
  await dismiss(page);
  const menu = page.getByRole('menu', { name: 'Choose Option' });
  const run = page.locator('.run-orb');
  const pressed = await run.getAttribute('aria-pressed');
  await run.click({ button: 'right' });
  await expect(menu.getByRole('menuitem')).toHaveText(['Toggle Run', 'Cancel']);
  await menu.getByRole('menuitem', { name: 'Toggle Run' }).click();
  await expect(run).not.toHaveAttribute('aria-pressed', pressed!);
  // The globe's click opens the map of this place, so that is what it is called; the map of
  // the whole journey, which it was named for and never opened, is its second option.
  const orb = page.locator('.minimap-open');
  await orb.hover();
  await expect(page.locator('.interface-hint')).toHaveText('Local Map');
  // The corner counts what else a right-click offers, as it does for things in the world.
  const counted = () =>
    page
      .locator('.interface-hint')
      .evaluate((node) => getComputedStyle(node, '::after').content.replace(/"/g, ''));
  expect(await counted()).toBe(' / 1 more options');
  await page.locator('.minimap-compass').hover();
  await expect(page.locator('.interface-hint')).toHaveText('Look North');
  expect(await counted()).toBe(' / 3 more options');
  await run.hover();
  await expect(page.locator('.interface-hint')).toHaveText('Toggle Run');
  expect(await counted()).toBe('none');
  await orb.click({ button: 'right' });
  await expect(menu.getByRole('menuitem')).toHaveText(['Local Map', 'World Map', 'Cancel']);
  await menu.getByRole('menuitem', { name: 'World Map' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('#panel-title')).toHaveText('Journey map');
  await expect(dialog.locator('[data-action="journey-map"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await orb.click({ button: 'right' });
  await menu.getByRole('menuitem', { name: 'Local Map' }).click();
  await expect(dialog.locator('[data-action="local-map"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(dialog.locator('.map-destinations')).toBeVisible();
});

/**
 * A phone has no right button, and a finger held on the compass or an orb opened nothing: there
 * was no way at all to Look South, East or West, or to the World Map from the globe.
 */
test('a finger held on the compass or an orb opens its menu', async ({
  page,
  isMobile,
  browserName,
}) => {
  test.skip(!isMobile || browserName !== 'chromium', 'A long press belongs to a touch screen');
  await ready(page);
  await settled(page);
  await dismiss(page);
  await expect(page.locator('#toast')).toBeHidden({ timeout: 15_000 });
  const session = await page.context().newCDPSession(page);
  const hold = async (selector: string) => {
    const box = (await page.locator(selector).boundingBox())!;
    const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] });
    await page.waitForTimeout(650);
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    return at;
  };
  const menu = page.getByRole('menu', { name: 'Choose Option' });
  const dialog = page.getByRole('dialog');
  const wrap = page.locator('.minimap-wrap');
  const bearing = async () => {
    const value = await wrap.evaluate((node) =>
      parseFloat(getComputedStyle(node).getPropertyValue('--map-bearing')),
    );
    return Math.round(((value % 360) + 360) % 360);
  };

  // Held, the compass offers every direction; lifting the finger chooses none of them.
  const faced = await bearing();
  expect(faced).not.toBe(180);
  await hold('.minimap-compass');
  await expect(menu.getByRole('menuitem')).toHaveText([
    'Look North',
    'Look East',
    'Look South',
    'Look West',
    'Cancel',
  ]);
  await page.waitForTimeout(400);
  await expect(menu).toBeVisible();
  expect(await bearing()).toBe(faced);
  // A touch on the world puts the menu away, and is not also a walk to where it fell.
  const player = page.locator('#minimap-player');
  const stood = await player.getAttribute('transform');
  const ground = await page.evaluate(() => {
    for (let y = 320; y < 620; y += 20)
      for (const x of [40, 80, 120])
        if (document.elementFromPoint(x, y)?.id === 'game-canvas') return { x, y };
    return null;
  });
  expect(ground).not.toBeNull();
  await page.touchscreen.tap(ground!.x, ground!.y);
  await expect(menu).toHaveCount(0);
  await page.waitForTimeout(900);
  await expect(player).toHaveAttribute('transform', stood!);
  await expect(page.locator('#travel-status')).not.toContainText('Walking');
  await hold('.minimap-compass');
  await expect(menu).toBeVisible();
  // The whole menu is on the screen, and each line is tall enough for a finger.
  const fit = await menu.evaluate((node) => {
    const box = node.getBoundingClientRect();
    return {
      inside: box.left >= 0 && box.top >= 0 && box.right <= innerWidth && box.bottom <= innerHeight,
      rows: [...node.querySelectorAll('[role="menuitem"]')].map(
        (row) => row.getBoundingClientRect().height,
      ),
    };
  });
  expect(fit.inside).toBe(true);
  for (const row of fit.rows) expect(row).toBeGreaterThanOrEqual(40);
  await menu.getByRole('menuitem', { name: 'Look South' }).tap();
  await expect(menu).toHaveCount(0);
  await expect.poll(bearing, { timeout: 10_000 }).toBe(180);

  // The globe's hold does not open the local map as a tap would: it offers both maps.
  await hold('.minimap-open');
  await expect(menu.getByRole('menuitem')).toHaveText(['Local Map', 'World Map', 'Cancel']);
  await page.waitForTimeout(400);
  await expect(dialog).toHaveCount(0);
  await menu.getByRole('menuitem', { name: 'World Map' }).tap();
  await expect(dialog.locator('#panel-title')).toHaveText('Journey map');
  await dismiss(page);

  // The run orb's hold does not turn it, and its one option does.
  const run = page.locator('.run-orb');
  const pressed = await run.getAttribute('aria-pressed');
  await hold('.run-orb');
  await expect(menu.getByRole('menuitem')).toHaveText(['Toggle Run', 'Cancel']);
  await page.waitForTimeout(400);
  await expect(run).toHaveAttribute('aria-pressed', pressed!);
  await menu.getByRole('menuitem', { name: 'Toggle Run' }).tap();
  await expect(run).not.toHaveAttribute('aria-pressed', pressed!);
  // A plain tap still does what it always did.
  await run.tap();
  await expect(run).toHaveAttribute('aria-pressed', pressed!);
  await session.detach();
});

/**
 * On the lake the boat keeps its rowing pace, so the run orb turned and nothing came of it,
 * and nothing said why. A press that changes nothing to be seen is answered in a line.
 */
test('the run orb says so when the boat keeps its own pace', async ({ page }) => {
  const save = parseSave(
    JSON.parse(await readFile('tests/fixtures/saves/v9-afloat.json', 'utf8')),
  ).state;
  await ready(page, save);
  await dismiss(page);
  await settled(page);
  await expect(page.locator('#toast')).toBeHidden({ timeout: 15_000 });
  const run = page.locator('.run-orb');
  await expect(run).toHaveAttribute('aria-pressed', 'false');
  await run.click();
  await expect(run).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#toast')).toContainText(
    'The boat keeps its own pace. You will run again ashore.',
  );
  // Turning it off again needs no telling: the line was said once.
  await run.click();
  await expect(run).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: 'Recent game messages', exact: true }).click();
  await expect(page.locator('.message-list').getByText('The boat keeps its own pace')).toHaveCount(
    1,
  );
});

/**
 * The compass drew its N in a 9px pixel face over the needle's red tip: turned with the camera,
 * the letter and the tip ran together into one pale mark.
 */
test('the compass sets its N clear of the needle', async ({ page }) => {
  await ready(page);
  await dismiss(page);
  const shapes = await page.locator('.minimap-compass svg').evaluate((svg) => {
    const box = (node: SVGGraphicsElement) => {
      const b = node.getBBox();
      return { top: b.y, bottom: b.y + b.height };
    };
    const letter = svg.querySelector<SVGTextElement>('.compass-north')!;
    return {
      text: letter.textContent,
      // N has no descender, so its baseline is the foot of the letter.
      baseline: letter.y.baseVal[0]!.value,
      needle: box(svg.querySelector<SVGPathElement>('path')!),
      face: getComputedStyle(letter).fontFamily,
    };
  });
  expect(shapes.text).toBe('N');
  expect(shapes.baseline).toBeLessThanOrEqual(shapes.needle.top);
  // A bitmap face turned through any angle blurs; the one turning letter is drawn as outlines.
  expect(shapes.face).not.toContain('Way Pixel');
});

/** Under a mouse a menu of short entries stood 170px wide, empty stone right of "Walk here". */
test('a menu is as wide as its widest line', async ({ page, isMobile }) => {
  test.skip(isMobile, 'A finger keeps the wider target');
  await ready(page);
  await settled(page);
  await dismiss(page);
  const menu = page.locator('.world-option-menu:not([hidden])');
  const spare = () =>
    menu.evaluate((node) => {
      const range = document.createRange();
      const widest = Math.max(
        ...[...node.children].map((line) => {
          range.selectNodeContents(line);
          return range.getBoundingClientRect().width;
        }),
      );
      return node.getBoundingClientRect().width - widest;
    });
  // Open ground offers only Walk here and Cancel under the title.
  await page.mouse.click(640, 520, { button: 'right' });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('menuitem')).toHaveText(['Walk here', 'Cancel']);
  expect(await spare()).toBeLessThanOrEqual(12);
  await page.keyboard.press('Escape');
  // The compass's four directions read the same way.
  await page.locator('.minimap-compass').click({ button: 'right' });
  await expect(menu).toBeVisible();
  expect(await spare()).toBeLessThanOrEqual(12);
});

/** A notice arriving where the menu opened was drawn over it, hiding all but Cancel. */
test('an open menu stands over a notice', async ({ page, isMobile }) => {
  const save = await readFile('tests/fixtures/saves/v5-carrying-water.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  const notice = page.locator('#toast:not([hidden])');
  await expect(notice).toBeHidden({ timeout: 10_000 });
  // A notice leaves after 4.8 s or more, and a slow runner can take longer than that to open the menu
  // across it; this test is about which stands on top, so the notice stays a minute here.
  await page.evaluate(() => {
    const later = window.setTimeout.bind(window);
    window.setTimeout = ((handler: TimerHandler, delay?: number, ...rest: unknown[]) =>
      later(handler, (delay ?? 0) >= 4800 ? 60_000 : delay, ...rest)) as typeof window.setTimeout;
  });
  // Hands full with the jug, a wave answers with a notice, fresh for the menu to open across.
  await page.locator('.toolbar [data-action="emotes"]').click();
  await page.locator('.emote-panel button', { hasText: 'Wave' }).click();
  await expect(notice).toHaveText(/Your hands are full/);
  const box = (await notice.boundingBox())!;
  const at = { x: box.x + box.width / 2, y: box.y - 8 };
  if (isMobile) {
    // A finger held on the world opens the menu.
    await page.locator('#game-canvas').evaluate((canvas, at) => {
      const init = { bubbles: true, clientX: at.x, clientY: at.y, pointerType: 'touch' };
      canvas.dispatchEvent(new PointerEvent('pointerdown', { ...init, pointerId: 1 }));
      return new Promise((done) =>
        setTimeout(() => {
          canvas.dispatchEvent(new PointerEvent('pointerup', { ...init, pointerId: 1 }));
          done(null);
        }, 900),
      );
    }, at);
  } else await page.mouse.click(at.x, at.y, { button: 'right' });
  const menu = page.locator('.world-option-menu:not([hidden])');
  await expect(menu).toBeVisible();
  await expect(notice).toBeVisible();
  const lines = await menu.evaluate((node, notice) => {
    // A notice lets the pointer through, so it is made to catch the point here, to find what
    // is drawn on top.
    document.querySelector<HTMLElement>('#toast')!.style.pointerEvents = 'auto';
    return [...node.children].map((line) => {
      const r = line.getBoundingClientRect();
      const x = r.left + r.width / 2,
        y = r.top + r.height / 2;
      return {
        over: y > notice.y && y < notice.y + notice.height,
        top: node.contains(document.elementFromPoint(x, y)),
      };
    });
  }, box);
  // The menu does lie across the notice, and every line of it is the one seen.
  expect(lines.some((line) => line.over)).toBe(true);
  expect(lines.every((line) => line.top)).toBe(true);
});

/** The arriving place's title was drawn over a menu opened beneath it, hiding its first lines. */
test('an open menu stands over a place’s arriving title', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The right button belongs to the desktop pointer');
  await ready(page);
  await settled(page);
  await dismiss(page);
  const menu = page.locator('.world-option-menu:not([hidden])');
  await page.mouse.click(640, 420, { button: 'right' });
  await expect(menu).toBeVisible();
  const covered = await menu.evaluate((node) => {
    // The title leaves after a few seconds, so one is laid here to be found under the menu.
    const title = document.createElement('div');
    title.className = 'chapter-card is-in';
    title.style.cssText = 'inset: 0; pointer-events: auto; animation: none';
    document.querySelector('#ui')!.append(title);
    const drawn = [...node.children].map((line) => {
      const r = line.getBoundingClientRect();
      return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    });
    // Beside the menu the title is what is found, so it does lie beneath.
    const beside = document.elementFromPoint(node.getBoundingClientRect().right + 20, 420);
    title.remove();
    return { over: beside === title, hidden: drawn.filter((top) => !node.contains(top)).length };
  });
  expect(covered).toEqual({ over: true, hidden: 0 });
});

/**
 * After an arrow key a menu lit both the entry the keyboard held and the one a resting mouse was
 * over, and a conversation's answers did the same after Tab. Under a forced palette, which
 * repaints every fill, neither the menu nor the answers showed which was lit at all.
 */
for (const palette of ['none', 'active'] as const)
  test(`one entry and one answer are lit at a time${palette === 'active' ? ', in a forced palette too' : ''}`, async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'A finger lights nothing');
    await page.emulateMedia({ forcedColors: palette });
    const save = await readFile('tests/fixtures/saves/v3-carrying-bread.json', 'utf8');
    await ready(page, parseSave(JSON.parse(save)).state);
    await settled(page);
    await dismiss(page);
    /** Which lines wear the lit color, or in a forced palette the system's selection colors. */
    const lit = (lines: Locator, color: string) =>
      lines.evaluateAll(
        (nodes, color) =>
          nodes.flatMap((node, i) => {
            const style = getComputedStyle(node);
            return style.forcedColorAdjust === 'none' || style.color === color ? [i] : [];
          }),
        color,
      );
    const yellow = 'rgb(255, 255, 0)';
    const over = async (line: Locator) => {
      const box = (await line.boundingBox())!;
      await page.mouse.move(box.x + 12, box.y + box.height / 2);
      await page.mouse.move(box.x + 20, box.y + box.height / 2, { steps: 2 });
    };

    // The compass's four directions and Cancel; then the world's own Walk here and Cancel.
    // An arrow goes on from the entry the mouse is over.
    const entries = page.locator('.world-option-menu:not([hidden])').getByRole('menuitem');
    for (const [raise, count, from, next] of [
      [() => page.locator('.minimap-compass').click({ button: 'right' }), 5, 3, 4],
      [() => page.mouse.click(640, 520, { button: 'right' }), 2, 0, 1],
    ] as const) {
      await raise();
      await expect(entries).toHaveCount(count);
      await over(entries.nth(from));
      await expect.poll(() => lit(entries, yellow)).toEqual([from]);
      await page.keyboard.press('ArrowDown');
      await expect.poll(() => lit(entries, yellow)).toEqual([next]);
      await over(entries.nth(from));
      await expect.poll(() => lit(entries, yellow)).toEqual([from]);
      await page.keyboard.press('Escape');
      await expect(entries).toHaveCount(0);
    }

    // Miriam's two answers.
    await visit(page, 'miriam');
    const answers = page.locator('.dialogue-choices button');
    const white = 'rgb(255, 255, 255)';
    await expect(answers).toHaveCount(2);
    await over(answers.nth(0));
    await expect.poll(() => lit(answers, white)).toEqual([0]);
    await answers.nth(0).focus();
    await page.keyboard.press('Tab');
    await expect(answers.nth(1)).toBeFocused();
    await expect.poll(() => lit(answers, white)).toEqual([1]);
    await over(answers.nth(0));
    await expect.poll(() => lit(answers, white)).toEqual([0]);
  });
