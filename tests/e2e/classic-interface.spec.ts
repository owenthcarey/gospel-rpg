import { test, expect, type Page, type Locator } from '@playwright/test';
import { ready, settled, exported, dismiss, visit } from '../helpers/connection-browser';
import { readFile } from 'node:fs/promises';
import { importSave } from '../../src/persistence/schema';

/** Observe the actual rendered flash during the action; CPU WebGL can outlast its 400 ms lifetime. */
async function markerDuring(page: Page, action: () => Promise<unknown>, kind: 'ground' | 'object') {
  const flash = page.locator('.world-click-feedback');
  await flash.evaluate((element) => {
    const watched = element as HTMLElement & {
      markerEvents?: string[];
      markerObserver?: MutationObserver;
    };
    watched.markerEvents = [];
    watched.markerObserver = new MutationObserver(() => {
      if (
        !watched.hidden &&
        getComputedStyle(watched).display !== 'none' &&
        watched.getBoundingClientRect().width > 0
      )
        watched.markerEvents!.push(watched.dataset.kind!);
    });
    watched.markerObserver.observe(watched, {
      attributes: true,
      attributeFilter: ['hidden', 'data-kind'],
    });
  });
  try {
    await action();
    await expect
      .poll(() =>
        flash.evaluate(
          (element) => (element as HTMLElement & { markerEvents?: string[] }).markerEvents,
        ),
      )
      .toContain(kind);
  } finally {
    await flash.evaluate((element) => {
      const watched = element as HTMLElement & {
        markerEvents?: string[];
        markerObserver?: MutationObserver;
      };
      watched.markerObserver?.disconnect();
      delete watched.markerObserver;
      delete watched.markerEvents;
    });
  }
}

async function center(target: Locator) {
  const box = (await target.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Sample both visible landmarks in the same rendered layout; a hidden label is unavailable. */
async function landmarkSpan(page: Page, first: string, second: string) {
  return page.evaluate(
    (ids) => {
      const boxes = ids.map((id) => {
        const label = document.querySelector<HTMLElement>(`.world-label[data-value="${id}"]`);
        if (!label || label.hidden) return null;
        const box = label.getBoundingClientRect();
        return box.width > 0 && box.height > 0 ? box : null;
      });
      const [a, b] = boxes;
      return a && b
        ? Math.hypot(a.x + a.width / 2 - b.x - b.width / 2, a.y + a.height / 2 - b.y - b.height / 2)
        : 0;
    },
    [first, second],
  );
}

async function touchContact(page: Page) {
  const session = await page.context().newCDPSession(page);
  // Babylon caches touch capacity at engine creation; Chromium's default phone emulation has one.
  await session.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  return {
    send: (
      type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel',
      points: { id: number; x: number; y: number }[],
    ) => session.send('Input.dispatchTouchEvent', { type, touchPoints: points }),
    dispose: () => session.detach(),
  };
}

async function bareGround(page: Page, margin = 0) {
  const menu = page.getByRole('menu', { name: 'Choose Option' });
  const box = (await page.locator('#game-canvas').boundingBox())!;
  for (const [u, v] of [
    [0.35, 0.55],
    [0.5, 0.55],
    [0.65, 0.55],
    [0.5, 0.7],
    [0.35, 0.7],
  ]) {
    const point = { x: box.x + box.width * u!, y: box.y + box.height * v! };
    if (
      margin &&
      !(await page.evaluate(
        ({ point, margin }) =>
          Array.from({ length: Math.ceil((margin * 2) / 5) + 1 }, (_, i) => -margin + i * 5).every(
            (dx) =>
              document.elementFromPoint(point.x + dx, point.y) ===
              document.querySelector('#game-canvas'),
          ),
        { point, margin },
      ))
    )
      continue;
    await page.mouse.click(point.x, point.y, { button: 'right' });
    if (!(await menu.isVisible())) continue;
    const options = await menu.getByRole('menuitem').allTextContents();
    await menu.getByRole('menuitem', { name: 'Cancel' }).click();
    // Unpickable scenery in front may add Examine; a tap there still walks to the ground.
    const extra = options.slice(1, -1);
    if (
      options[0] === 'Walk here' &&
      options.at(-1) === 'Cancel' &&
      extra.length <= 1 &&
      extra.every((option) => option.startsWith('Examine '))
    )
      return point;
  }
  throw new Error('A visible bare-ground pick is required');
}

test('Examine names the thing a way or a door is, not the action its name says', async ({
  page,
}) => {
  const state = importSave(
    await readFile('tests/fixtures/saves/v8-living-galilee-complete.json', 'utf8'),
  ).state;
  await ready(page, state);
  await dismiss(page);
  const way = page.locator('.world-label[aria-label="Continue to the road"]');
  await way.focus();
  await way.press('Shift+F10');
  const menu = page.getByRole('menu', { name: 'Choose Option' });
  await expect(menu).toBeVisible();
  // The way's first option is its own action; Examine read "Examine Continue to the road".
  await expect(menu.getByRole('menuitem')).toHaveText([
    'Continue to the road',
    'Walk here',
    'Examine Way to the road',
    'Cancel',
  ]);
  await menu.getByRole('menuitem', { name: 'Examine Way to the road' }).click();
  await expect(menu).toBeHidden();
});

test('Choose Option approaches an existing person and cancels without changing the story', async ({
  page,
}) => {
  await ready(page);
  const simon = page.locator('.world-label[data-value="simon"]');
  await simon.click({ button: 'right' });
  const menu = page.getByRole('menu', { name: 'Choose Option' });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('menuitem', { name: 'Talk-to Simon' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(menu.getByRole('menuitem', { name: 'Walk here' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(simon).toBeFocused();
  await simon.press('Shift+F10');
  await expect(menu).toBeVisible();
  await page.keyboard.press('j');
  await expect(page.getByRole('dialog')).toContainText('A traveler’s journal');
  await page.keyboard.press('Escape');
  await expect(page.locator('#game-canvas')).toBeFocused();
  await simon.click({ button: 'right' });
  await menu.getByRole('menuitem', { name: 'Talk-to Simon' }).click();
  await expect(page.getByRole('dialog')).toContainText('Simon');
  await settled(page);
  await expect(menu).toBeHidden();
  await page.getByRole('button', { name: 'Leave conversation' }).click();
  const saved = await exported(page);
  expect(saved.quest).toBe('not-started');
  expect(saved.episode.stage).toBe('not-started');
});

test('right drags orbit without opening an option menu and menus fit short viewports', async ({
  page,
}, info) => {
  await ready(page);
  const menu = page.getByRole('menu', { name: 'Choose Option' });
  const point = await bareGround(page);
  const bearing = () =>
    page
      .locator('.minimap-wrap')
      .evaluate((el) => parseFloat((el as HTMLElement).style.getPropertyValue('--map-bearing')));
  for (const button of ['right', 'middle'] as const) {
    const before = await bearing();
    await page.mouse.move(point.x, point.y);
    await page.mouse.down({ button });
    await page.mouse.move(point.x + 72, point.y + 18, { steps: 8 });
    await page.mouse.up({ button });
    await expect.poll(async () => Math.abs((await bearing()) - before)).toBeGreaterThan(1);
    await expect(menu).toBeHidden();
  }
  await page.mouse.move(point.x, point.y);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(point.x + 30, point.y + 15, { steps: 5 });
  await page.mouse.move(point.x, point.y, { steps: 5 });
  await page.mouse.up({ button: 'right' });
  await expect(menu).toBeHidden();
  if (info.project.name === 'mobile-chromium')
    await page.setViewportSize({ width: 844, height: 390 });
  await page.locator('.world-label[data-value="simon"]').click({ button: 'right' });
  await expect(menu).toBeVisible();
  const box = await menu.boundingBox();
  const viewport = page.viewportSize()!;
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width);
  expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height);
  // Talk-to, Walk here, Examine and Cancel: the hover counts the two between.
  await expect(menu.getByRole('menuitem')).toHaveCount(4);
  await menu.getByRole('menuitem', { name: 'Cancel' }).click();
  await expect(menu).toBeHidden();
  // The hover phase needs a still camera after the independent native orbit checks.
  await page.getByRole('button', { name: 'Reset camera', exact: true }).click();
  await page.waitForTimeout(150);
  // The ground's Walk here gives way to the person's action rather than sharing the corner.
  if (info.project.name === 'chromium') {
    // A slow machine may draw the reset view only after the ground was found: find it again.
    await expect(async () => {
      const ground = await bareGround(page);
      await page.mouse.move(ground.x - 12, ground.y - 6);
      await page.mouse.move(ground.x, ground.y, { steps: 4 });
      await expect(page.locator('.world-walk-hint')).toBeVisible({ timeout: 5000 });
    }).toPass();
    await page.waitForTimeout(100);
  }
  await page.locator('.world-label[data-value="simon"]').hover();
  await expect(page.locator('.world-walk-hint')).toBeHidden();
  await expect(page.locator('.world-action-hint')).toContainText('Talk-to Simon');
  await expect(page.locator('.world-action-hint')).toHaveAttribute('data-more', '2');
  await expect(page.locator('.world-action-hint')).toBeVisible();
  await page.locator('#game-canvas').focus();
  // Orbit is sampled by the render loop; hold the key until the camera actually moves.
  await page.keyboard.down('q');
  await expect(page.locator('.world-action-hint')).toBeHidden();
  await page.keyboard.up('q');
});

/**
 * The corner goes quiet while the view turns or follows a walk. It used to stay blank after,
 * until the mouse stirred; the classic corner always names what is under the pointer.
 */
test('the corner speaks again once the view is still, though the mouse has not moved', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'chromium', 'A finger has no resting place to read');
  await ready(page);
  await dismiss(page);
  const corner = page.locator('.world-walk-hint:visible, .world-action-hint:visible');
  const ground = await bareGround(page);
  await page.mouse.move(ground.x - 12, ground.y - 6);
  await page.mouse.move(ground.x, ground.y, { steps: 4 });
  await expect(corner).toHaveCount(1);
  // The view is turned from the keyboard.
  await page.locator('#game-canvas').focus();
  await page.keyboard.down('q');
  await expect(corner).toHaveCount(0);
  await page.keyboard.up('q');
  await expect(corner).toHaveCount(1);
  // A window is opened over the world and closed.
  await page.keyboard.press('j');
  await expect(page.getByRole('dialog')).toContainText('A traveler’s journal');
  await expect(corner).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(corner).toHaveCount(1);
  // A conversation gives the view back, easing the last of the way by less than a pixel. The
  // words must not wait for the end of that, which took some seconds.
  await visit(page, 'simon');
  await page.getByRole('button', { name: 'Leave conversation' }).click();
  await expect(page.locator('#game-canvas')).not.toHaveAttribute('data-conversation', 'simon');
  await expect(corner).toHaveCount(1);
  // The traveler walks where the mouse was pressed, and arrives.
  await page.mouse.click(ground.x, ground.y);
  await settled(page);
  await expect(corner).toHaveCount(1);
});

test('wheel zoom takes over a returning camera and stays quiet behind the journal', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'chromium', 'Wheel handoff is shared by the camera input');
  await ready(page);
  const simon = page.locator('.world-label[data-value="simon"]');
  const span = () => landmarkSpan(page, 'simon', 'miriam');
  await visit(page, 'simon');
  await page.getByRole('button', { name: 'Leave conversation' }).click();
  await page.waitForTimeout(850);
  const originalSpan = await span();
  const position = await page.locator('#minimap-player').getAttribute('transform');
  await simon.click();
  await expect(page.locator('#game-canvas')).toHaveAttribute('data-conversation', 'simon');
  // Inject the real DOM wheel at the first close checkpoint, before any return frame.
  // Separate browser commands can outlast the entire 700 ms animation on software WebGL.
  await page.getByRole('button', { name: 'Leave conversation' }).evaluate(
    (button) =>
      new Promise<void>((resolve) => {
        const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas')!;
        const overlay = document.querySelector('#overlay')!;
        const observer = new MutationObserver(() => {
          if (overlay.childElementCount) return;
          observer.disconnect();
          canvas.dispatchEvent(
            new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: -240 }),
          );
          resolve();
        });
        observer.observe(overlay, { childList: true });
        (button as HTMLButtonElement).click();
      }),
  );
  await page.waitForTimeout(850);
  await expect.poll(async () => (await span()) / originalSpan).toBeGreaterThan(1.08);
  const zoomedSpan = await span();
  const point = await bareGround(page);
  await page.mouse.move(point.x, point.y);
  await page.mouse.wheel(0, 160);
  await expect.poll(async () => (await span()) / zoomedSpan).toBeLessThan(0.96);
  // Let the accepted wheel's inertia settle before checking a separate paused input.
  await page.waitForTimeout(650);
  const pausedSpan = await span();
  await page.keyboard.press('j');
  await expect(page.getByRole('dialog')).toContainText('A traveler’s journal');
  await page.locator('#game-canvas').evaluate((canvas) => {
    canvas.dispatchEvent(
      new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: -360 }),
    );
  });
  await dismiss(page);
  await page.waitForTimeout(850);
  expect((await span()) / pausedSpan).toBeCloseTo(1, 2);
  await expect(page.locator('#minimap-player')).toHaveAttribute('transform', position!);
  await expect(page.locator('.minimap-destination')).toBeHidden();
  const saved = await exported(page);
  expect(saved.quest).toBe('not-started');
  expect(saved.episode.stage).toBe('not-started');
});

test('phone two-finger gestures rotate and pinch while rejecting world actions', async ({
  page,
}, info) => {
  test.skip(
    info.project.name !== 'mobile-chromium',
    'Native camera gestures use the phone project',
  );
  const touch = await touchContact(page);
  await ready(page);
  await page.setViewportSize({ width: 844, height: 390 });
  const simon = page.locator('.world-label[data-value="simon"]');
  await simon.click({ trial: true });
  // The welcome notice sits over the probed ground until it goes; a busy machine keeps it up
  // longer than the probe would wait.
  await expect(page.locator('#toast')).toBeHidden({ timeout: 15_000 });
  const point = await bareGround(page, 95);
  const menu = page.getByRole('menu', { name: 'Choose Option' });
  const flash = page.locator('.world-click-feedback');
  const player = page.locator('#minimap-player');
  const position = await player.getAttribute('transform');
  const bearing = () =>
    page
      .locator('.minimap-wrap')
      .evaluate((el) => parseFloat((el as HTMLElement).style.getPropertyValue('--map-bearing')));
  const first = { id: 1, x: point.x - 25, y: point.y };
  const second = { id: 2, x: point.x + 25, y: point.y };
  const before = await bearing();
  await touch.send('touchStart', [first]);
  await touch.send('touchStart', [first, second]);
  for (const dx of [12, 24, 36, 48]) {
    await touch.send('touchMove', [
      { ...first, x: first.x + dx },
      { ...second, x: second.x + dx },
    ]);
  }
  await touch.send('touchEnd', []);
  await expect.poll(async () => Math.abs((await bearing()) - before)).toBeGreaterThan(1);
  await expect(menu).toBeHidden();
  await expect(flash).toBeHidden();
  await expect(player).toHaveAttribute('transform', position!);
  await page.getByRole('button', { name: 'Reset camera', exact: true }).click();
  await simon.click({ trial: true });
  // The separation of two projected landmarks increases when the camera zooms in.
  const span = () => landmarkSpan(page, 'simon', 'eliab');
  await expect
    .poll(span, { message: 'Both fixed pinch landmarks must be visible' })
    .toBeGreaterThan(0);
  const originalSpan = await span();
  await touch.send('touchStart', [first]);
  await touch.send('touchStart', [first, second]);
  for (const spread of [2, 4, 6, 8]) {
    await touch.send('touchMove', [
      { ...first, x: first.x - spread },
      { ...second, x: second.x + spread },
    ]);
  }
  await touch.send('touchEnd', []);
  await expect.poll(async () => (await span()) / originalSpan).toBeGreaterThan(1.025);
  await expect(menu).toBeHidden();
  await expect(flash).toBeHidden();
  await expect(player).toHaveAttribute('transform', position!);
  await touch.dispose();
});

test('accepted walks and object actions get distinct markers while drags and held presses stay quiet', async ({
  page,
}, info) => {
  await ready(page);
  const flash = page.locator('.world-click-feedback');
  const menu = page.getByRole('menu', { name: 'Choose Option' });
  const canvas = page.locator('#game-canvas');
  const box = (await canvas.boundingBox())!;
  let ground: { x: number; y: number } | undefined;
  // Find bare ground through the shipped picking/menu path, rather than reaching into the scene.
  for (const [u, v] of [
    [0.35, 0.55],
    [0.5, 0.55],
    [0.65, 0.55],
    [0.5, 0.7],
    [0.35, 0.7],
  ]) {
    const point = { x: box.x + box.width * u!, y: box.y + box.height * v! };
    await page.mouse.click(point.x, point.y, { button: 'right' });
    if (!(await menu.isVisible())) continue;
    const options = await menu.getByRole('menuitem').allTextContents();
    await menu.getByRole('menuitem', { name: 'Cancel' }).click();
    if (options.length === 2 && options[0] === 'Walk here') {
      ground = point;
      break;
    }
  }
  expect(ground, 'a visible bare-ground pick is required').toBeDefined();
  const point = ground!;
  await page.mouse.move(point.x, point.y);
  await page.mouse.down();
  await expect(flash).toBeHidden();
  await markerDuring(page, () => page.mouse.up(), 'ground');
  await page.keyboard.press('j');
  await page.keyboard.press('Escape');
  await settled(page);
  await expect(flash).toBeHidden();

  await page.mouse.move(point.x, point.y);
  await page.mouse.down();
  await page.mouse.move(point.x + 24, point.y + 10, { steps: 3 });
  await page.mouse.move(point.x, point.y, { steps: 3 });
  await page.mouse.up();
  await expect(flash).toBeHidden();

  const before = await page.locator('#minimap-player').getAttribute('transform');
  await page.mouse.down();
  await page.keyboard.press('j');
  await page.keyboard.press('Escape');
  await settled(page);
  await page.mouse.up();
  // Observe several rendered frames after the stale release, beyond the marker's lifetime.
  await page.waitForTimeout(600);
  await expect(flash).toBeHidden();
  await expect(page.locator('#minimap-player')).toHaveAttribute('transform', before!);

  if (info.project.name === 'mobile-chromium') {
    const nativeGround = await bareGround(page);
    await markerDuring(page, () => page.touchscreen.tap(nativeGround.x, nativeGround.y), 'ground');
    await page.keyboard.press('j');
    await page.keyboard.press('Escape');
    await settled(page);
  }
  // Accepted walks can move Simon outside a narrow phone view. Approach him through
  // the existing map before testing label releases, rather than assuming the first camera remains.
  await visit(page, 'simon');
  await page.getByRole('button', { name: 'Leave conversation' }).click();
  await page.waitForTimeout(850);
  const simon = page.locator('.world-label[data-value="simon"]');
  await expect(simon).toBeVisible();
  const beforeLabel = await page.locator('#minimap-player').getAttribute('transform');
  const labelBox = (await simon.boundingBox())!;
  const labelPoint = {
    x: labelBox.x + labelBox.width / 2,
    y: labelBox.y + labelBox.height / 2,
  };
  await page.mouse.move(labelPoint.x, labelPoint.y);
  await page.mouse.down();
  await page.keyboard.press('j');
  await page.keyboard.press('Escape');
  await settled(page);
  await page.mouse.up();
  await page.waitForTimeout(600);
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(flash).toBeHidden();
  await expect(page.locator('#minimap-player')).toHaveAttribute('transform', beforeLabel!);
  await simon.click({ button: 'right' });
  await menu.getByRole('menuitem', { name: 'Cancel' }).click();
  await expect(flash).toBeHidden();
  if (info.project.name === 'mobile-chromium') {
    const touchBox = (await simon.boundingBox())!;
    await markerDuring(
      page,
      () => page.touchscreen.tap(touchBox.x + touchBox.width / 2, touchBox.y + touchBox.height / 2),
      'object',
    );
  } else await markerDuring(page, () => simon.click(), 'object');
  await expect(page.getByRole('dialog')).toContainText('Simon');
  await settled(page);
});

test('phone holds open Choose Option without activating the release and keep intentional options usable', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'mobile-chromium', 'Native touch holds use the phone project');
  const touch = await touchContact(page);
  await ready(page);
  const menu = page.getByRole('menu', { name: 'Choose Option' });
  const flash = page.locator('.world-click-feedback');
  const player = page.locator('#minimap-player');
  const simon = page.locator('.world-label[data-value="simon"]');
  const before = await player.getAttribute('transform');
  const hold = { id: 1, ...(await center(simon)) };
  // Look for the menu in the page itself, a moment into the hold. A busy runner can take longer
  // than the hold itself to answer a check from the test, but a page timer due before the hold's
  // own still runs first.
  await page.evaluate(() => {
    const early = window as Window & { menuEarly?: boolean };
    document.addEventListener(
      'pointerdown',
      () =>
        setTimeout(() => {
          early.menuEarly = !document.querySelector<HTMLElement>('.world-option-menu')?.hidden;
        }, 100),
      { capture: true, once: true },
    );
  });
  await touch.send('touchStart', [hold]);
  await expect
    .poll(() => page.evaluate(() => (window as Window & { menuEarly?: boolean }).menuEarly))
    .toBe(false);
  await expect(menu).toBeVisible();
  await touch.send('touchEnd', []);
  // Watch rendered frames after Chrome's synthesized compatibility click and the flash lifetime.
  await page.waitForTimeout(600);
  await expect(menu).toBeVisible();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(flash).toBeHidden();
  await expect(player).toHaveAttribute('transform', before!);
  const item = menu.getByRole('menuitem', { name: 'Talk-to Simon' });
  expect((await item.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  const cancel = await center(menu.getByRole('menuitem', { name: 'Cancel' }));
  await page.touchscreen.tap(cancel.x, cancel.y);
  await expect(menu).toBeHidden();
  await expect(simon).toBeFocused();

  await page.setViewportSize({ width: 844, height: 390 });
  await page.getByRole('button', { name: 'Reset camera', exact: true }).click();
  await page.waitForTimeout(150);
  // Wait for the frame-positioned world label to settle after the camera aspect changes.
  await simon.click({ trial: true });
  await touch.send('touchStart', [{ id: 1, ...(await center(simon)) }]);
  await expect(menu).toBeVisible();
  await touch.send('touchEnd', []);
  const box = (await menu.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(8);
  expect(box.y).toBeGreaterThanOrEqual(8);
  expect(box.x + box.width).toBeLessThanOrEqual(836);
  expect(box.y + box.height).toBeLessThanOrEqual(382);
  const talk = await center(menu.getByRole('menuitem', { name: 'Talk-to Simon' }));
  await page.touchscreen.tap(talk.x, talk.y);
  await expect(menu).toBeHidden();
  await expect(page.getByRole('dialog')).toContainText('Simon');
  await settled(page);
  await touch.dispose();
});

test('phone ground holds wait for an explicit Walk here option', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile-chromium', 'Native touch holds use the phone project');
  const touch = await touchContact(page);
  await ready(page);
  const point = await bareGround(page);
  const menu = page.getByRole('menu', { name: 'Choose Option' });
  const flash = page.locator('.world-click-feedback');
  const before = await page.locator('#minimap-player').getAttribute('transform');
  await touch.send('touchStart', [{ id: 1, ...point }]);
  await expect(menu).toBeVisible();
  await touch.send('touchEnd', []);
  await page.waitForTimeout(600);
  await expect(menu).toBeVisible();
  await expect(flash).toBeHidden();
  await expect(page.locator('#minimap-player')).toHaveAttribute('transform', before!);
  await expect(menu.getByRole('menuitem')).toHaveCount(2);
  await expect(menu.getByRole('menuitem', { name: 'Walk here' })).toBeFocused();
  const walk = await center(menu.getByRole('menuitem', { name: 'Walk here' }));
  await markerDuring(page, () => page.touchscreen.tap(walk.x, walk.y), 'ground');
  await expect(menu).toBeHidden();
  await touch.dispose();
});

test('phone holds reject drags, mixed-surface pinches, cancellation and paused releases', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'mobile-chromium', 'Native touch holds use the phone project');
  const touch = await touchContact(page);
  await ready(page);
  const point = await bareGround(page);
  const simon = page.locator('.world-label[data-value="simon"]');
  const menu = page.getByRole('menu', { name: 'Choose Option' });
  const flash = page.locator('.world-click-feedback');
  const player = page.locator('#minimap-player');
  const before = await player.getAttribute('transform');
  const quiet = async () => {
    await page.waitForTimeout(650);
    await expect(menu).toBeHidden();
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(flash).toBeHidden();
    await expect(player).toHaveAttribute('transform', before!);
  };
  const first = { id: 1, ...point };
  await touch.send('touchStart', [first]);
  await touch.send('touchMove', [{ ...first, x: first.x + 26 }]);
  await touch.send('touchMove', [first]);
  await page.waitForTimeout(550);
  await touch.send('touchEnd', []);
  await quiet();

  for (const secondTarget of [simon, page.locator('.toolbar [data-action="journal"]')]) {
    const second = { id: 2, ...(await center(secondTarget)) };
    await touch.send('touchStart', [first]);
    await touch.send('touchStart', [first, second]);
    // Releasing the first contact must not let the second become a fresh tap or hold.
    await touch.send('touchEnd', [second]);
    await page.waitForTimeout(550);
    await touch.send('touchEnd', []);
    await quiet();
  }
  const label = { id: 1, ...(await center(simon)) };
  const second = { id: 2, ...point };
  await touch.send('touchStart', [label]);
  await touch.send('touchStart', [label, second]);
  await touch.send('touchEnd', [second]);
  await touch.send('touchEnd', []);
  await quiet();
  await touch.send('touchStart', [label]);
  await touch.send('touchCancel', []);
  await quiet();
  await touch.send('touchStart', [label]);
  await page.keyboard.press('j');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await settled(page);
  await touch.send('touchEnd', []);
  await quiet();
  // After the rejected sequence ends, an ordinary short touch still uses the default action.
  const tap = await center(simon);
  await page.touchscreen.tap(tap.x, tap.y);
  await expect(page.getByRole('dialog')).toContainText('Simon');
  await settled(page);
  await touch.dispose();
});

test('each stone tab keeps its name inside its own slot on a wide touch screen or a short window', async ({
  page,
}, info) => {
  // A tablet held wide, or a desktop window too short for the classic frame, lays the tabs in
  // 44px slots at the top; their names once spilled out over the next tab's icon.
  await page.setViewportSize(
    info.project.name === 'chromium' ? { width: 1100, height: 520 } : { width: 1024, height: 768 },
  );
  await ready(page);
  const tabs = await page.locator('.toolbar > button').evaluateAll((buttons) =>
    buttons
      .filter((button) => button.getBoundingClientRect().width > 0)
      .map((button) => {
        const slot = button.getBoundingClientRect();
        const spill = [...button.querySelectorAll(':scope > span, :scope > kbd')]
          .map((label) => label.getBoundingClientRect())
          .filter((r) => r.width > 1 && (r.left < slot.left - 1 || r.right > slot.right + 1));
        return {
          name: button.getAttribute('aria-label') ?? button.textContent,
          spill: spill.length,
        };
      }),
  );
  expect(tabs.length).toBeGreaterThanOrEqual(4);
  for (const tab of tabs) expect(tab.spill, tab.name!).toBe(0);
  await expect(page.getByRole('button', { name: /Journal/ }).first()).toBeVisible();
});

test('the bottom hints never cover the traveler card at tablet and desktop widths', async ({
  page,
}, info) => {
  // Just over 1000px wide, a touch screen centred its hints bar over the card's save line.
  const sizes =
    info.project.name === 'chromium'
      ? [
          { width: 1001, height: 600 },
          { width: 1050, height: 520 },
          { width: 1280, height: 720 },
        ]
      : [
          { width: 1001, height: 700 },
          { width: 1024, height: 768 },
          { width: 1050, height: 700 },
          { width: 1100, height: 800 },
          { width: 1366, height: 1024 },
        ];
  await page.setViewportSize(sizes[0]!);
  await ready(page);
  for (const size of sizes) {
    await page.setViewportSize(size);
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const card = document.querySelector('.traveler-card')!.getBoundingClientRect();
            const hints = document.querySelector('.bottom-center')!.getBoundingClientRect();
            if (card.width === 0 || hints.width === 0) return 0;
            const across = Math.min(card.right, hints.right) - Math.max(card.left, hints.left);
            const down = Math.min(card.bottom, hints.bottom) - Math.max(card.top, hints.top);
            return across > 0 && down > 0 ? Math.round(across) : 0;
          }),
        { message: `${size.width}×${size.height}` },
      )
      .toBe(0);
  }
});

/**
 * The chatbox, the stone between the tabs and the camera's frame let the pointer through: the
 * wheel over the chat zoomed the camera instead of scrolling its lines, and a click between two
 * tabs, or a tap on a phone's top bar or hints card, walked the traveler to the ground behind.
 */
test('the interface’s stone and parchment keep the pointer from the world', async ({
  page,
  isMobile,
}) => {
  await ready(page);
  await dismiss(page);
  await settled(page);
  // Nothing in the interface's own bars and panels, seams between the tabs included, reaches
  // the ground.
  const reached = await page.evaluate(() =>
    ['.topbar', '.toolbar', '.traveler-card', '.camera-controls', '.control-hints'].flatMap(
      (selector) => {
        const node = document.querySelector(selector)!;
        if (!node.checkVisibility()) return [];
        const box = node.getBoundingClientRect();
        const through: string[] = [];
        for (let x = box.left + 1; x < box.right - 1; x += 2)
          for (let y = box.top + 1; y < box.bottom - 1; y += 4)
            if (document.elementFromPoint(x, y)?.id === 'game-canvas')
              through.push(`${selector} ${Math.round(x)},${Math.round(y)}`);
        return through.slice(0, 3);
      },
    ),
  );
  expect(reached).toEqual([]);
  // The side panels are the same stone, title, words and the seams between gestures alike:
  // nothing of an open one reaches the ground or anything else that lies under it.
  for (const [action, panel] of [
    ['emotes', '#emote-panel'],
    ['music', '#music-panel'],
    ['logout-panel', '#logout-panel'],
  ] as const) {
    const tab = page.locator(`.toolbar [data-action="${action}"]`);
    // A phone keeps its music and its rest in Settings; only the tabs it shows are opened.
    if (!(await tab.isVisible())) continue;
    await tab.click();
    await expect(page.locator(panel)).toBeVisible();
    const through = await page.locator(panel).evaluate((node) => {
      const box = node.getBoundingClientRect();
      const found = new Set<string>();
      for (let x = box.left + 1; x < box.right - 1; x += 2)
        for (let y = box.top + 1; y < box.bottom - 1; y += 3) {
          const hit = document.elementFromPoint(x, y);
          if (hit && !node.contains(hit))
            found.add(hit.id || hit.className.toString() || hit.tagName);
        }
      return [...found];
    });
    expect(through, action).toEqual([]);
    await tab.click();
    await expect(page.locator(panel)).toBeHidden();
  }
  if (isMobile) return;
  // A click on a side panel's name leaves the traveler where they stand.
  const canvas = page.locator('#game-canvas');
  await page.locator('.toolbar [data-action="emotes"]').click();
  const stood = await canvas.getAttribute('data-traveler');
  const name = (await page.locator('#emote-panel .emote-title').boundingBox())!;
  await page.mouse.click(name.x + 6, name.y + name.height / 2);
  await page.mouse.click(name.x + name.width - 6, name.y + name.height / 2, { button: 'right' });
  await expect(page.getByRole('menu', { name: 'Choose Option' })).toBeHidden();
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  await page.waitForTimeout(600);
  expect(await canvas.getAttribute('data-traveler')).toBe(stood);
  await page.locator('.toolbar [data-action="emotes"]').click();
  // Enter opens the chat from the world, not from a tab that would answer it itself.
  await canvas.focus();
  // Enough said aloud that the chat's lines run past its box.
  for (let line = 1; line <= 10; line++) {
    await page.keyboard.press('Enter');
    await page.keyboard.type(`Line ${line}`);
    await page.keyboard.press('Enter');
  }
  const log = page.locator('.chat-log');
  await expect.poll(() => log.evaluate((node) => node.scrollHeight > node.clientHeight)).toBe(true);
  await page.evaluate(() => {
    const canvas = document.querySelector<HTMLElement>('#game-canvas')!;
    canvas.dataset.wheels = '0';
    canvas.addEventListener('wheel', () => {
      canvas.dataset.wheels = String(Number(canvas.dataset.wheels) + 1);
    });
  });
  const before = await log.evaluate((node) => node.scrollTop);
  const chat = (await log.boundingBox())!;
  await page.mouse.move(chat.x + chat.width / 2, chat.y + chat.height / 2);
  await page.mouse.wheel(0, -300);
  await expect.poll(() => log.evaluate((node) => node.scrollTop)).toBeLessThan(before);
  await expect(page.locator('#game-canvas')).toHaveAttribute('data-wheels', '0');
  // A right-click there opens no browser menu over the game.
  const browserMenu = await page.locator('.traveler-card').evaluate((card) => {
    const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    return card.dispatchEvent(event);
  });
  expect(browserMenu).toBe(false);
});

/**
 * A double-click on the quest card or the chat painted the browser's blue selection over the
 * game's own face. Reading windows keep theirs, so Scripture can still be copied.
 */
test('the heads-up frame selects no words, while a window’s text still can', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'A double-click is a desktop gesture');
  await ready(page);
  await dismiss(page);
  await settled(page);
  const selected = () =>
    page.evaluate(() => {
      const text = String(getSelection()).trim();
      getSelection()?.removeAllRanges();
      return text;
    });
  for (const selector of ['.quest-card h1', '.quest-card p', '.chat-log li', '.control-hints']) {
    const target = page.locator(selector).first();
    await expect(target).toBeVisible();
    const box = (await target.boundingBox())!;
    await page.mouse.dblclick(box.x + Math.min(30, box.width / 2), box.y + box.height / 2);
    expect(await selected(), selector).toBe('');
  }
  // Nor does the satchel that stands beside the world as a part of it.
  await page.locator('.toolbar [data-action="inventory"]').click();
  for (const selector of ['#panel-title', '.satchel-inspection p']) {
    const box = (await page.locator(`#overlay ${selector}`).boundingBox())!;
    await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2);
    expect(await selected(), selector).toBe('');
  }
  await page.locator('.toolbar [data-action="inventory"]').click();
  await expect(page.locator('#overlay .panel')).toHaveCount(0);
  await page.locator('#game-canvas').focus();
  // The chat's typed line is still the reader's to select.
  await page.keyboard.press('Enter');
  await page.keyboard.type('Peace be with you');
  await page.locator('.chat-input').dblclick();
  expect(await selected()).not.toBe('');
  await page.keyboard.press('Escape');
  await page.locator('.toolbar [data-action="journal"]').click();
  const reading = page.locator('#overlay .panel-body p').first();
  await expect(reading).toBeVisible();
  const box = (await reading.boundingBox())!;
  await page.mouse.dblclick(box.x + Math.min(30, box.width / 2), box.y + 8);
  expect(await selected()).not.toBe('');
  // A drag across the whole reading takes its words and leaves the controls among them out:
  // the headings' buttons above it, and the story cards' own.
  const body = (await page.locator('#overlay .panel-body').boundingBox())!;
  await page.mouse.move(body.x + 4, body.y + 4);
  await page.mouse.down();
  await page.mouse.move(body.x + body.width - 24, body.y + body.height - 4, { steps: 6 });
  await page.mouse.up();
  const taken = await selected();
  expect(taken).toContain('Your journey now');
  const lines = taken.split('\n').map((line) => line.trim());
  for (const label of await page.locator('#overlay .panel-body button').allInnerTexts())
    if (label.trim()) expect(lines, label).not.toContain(label.trim());
  // What is chosen is marked in the frame's own ink, not browser blue.
  expect(
    await reading.evaluate((node) => {
      const style = getComputedStyle(node, '::selection');
      return [style.backgroundColor, style.color];
    }),
  ).toEqual(['rgb(47, 36, 19)', 'rgb(255, 233, 176)']);
  // On the dark title bar the mark is gold, so it shows against the bar.
  expect(
    await page
      .locator('#panel-title')
      .evaluate((node) => getComputedStyle(node, '::selection').backgroundColor),
  ).toBe('rgb(242, 200, 75)');
});

/**
 * A right-click on the story card, on one of its buttons or in an open window opened the
 * browser's own menu (Back, Reload, Save as) over the game. The whole face is the game's now;
 * a typed line and chosen words keep the browser's, so a line can be pasted and Scripture copied.
 */
test('a right-click on the game’s own face opens no browser menu', async ({ page, isMobile }) => {
  test.skip(isMobile, 'A right-click is a desktop gesture');
  await ready(page);
  await dismiss(page);
  await settled(page);
  // True where the browser's menu would open.
  const browserMenu = (selector: string) =>
    page
      .locator(selector)
      .first()
      .evaluate((node) => {
        const box = node.getBoundingClientRect();
        return node.dispatchEvent(
          new MouseEvent('contextmenu', {
            bubbles: true,
            cancelable: true,
            button: 2,
            clientX: box.left + box.width / 2,
            clientY: box.top + box.height / 2,
          }),
        );
      });
  for (const selector of [
    '.quest-card',
    '.quest-card h1',
    '.quest-card .current-objective',
    '.quest-card button',
    '.chat-log',
    '.chat-filter',
    '.minimap',
  ]) {
    await expect(page.locator(selector).first()).toBeVisible();
    expect(await browserMenu(selector), selector).toBe(false);
  }
  // A line being typed is the reader's own text.
  expect(await browserMenu('.chat-input')).toBe(true);
  await page.locator('.toolbar [data-action="journal"]').click();
  const reading = page.locator('#overlay .panel-body p').first();
  await expect(reading).toBeVisible();
  for (const selector of ['#overlay .panel-header', '#overlay .panel-body p', '#overlay button'])
    expect(await browserMenu(selector), selector).toBe(false);
  // Chosen words keep the browser's menu, for Copy.
  const box = (await reading.boundingBox())!;
  await page.mouse.dblclick(box.x + Math.min(30, box.width / 2), box.y + 8);
  expect(await page.evaluate(() => String(getSelection()).trim())).not.toBe('');
  expect(await browserMenu('#overlay .panel-body p')).toBe(true);
});

/**
 * Picks under a moving mouse are spaced 80 ms apart, and one that fell due after the mouse
 * stopped was dropped: a mouse that came to rest on Simon straight from open ground still read
 * Walk here until it moved again.
 */
test('the corner names what a mouse comes to rest on', async ({ page, isMobile }) => {
  test.skip(isMobile, 'A finger has no hover to read the corner from');
  await ready(page);
  const ground = await bareGround(page);
  const simon = (await page.locator('.world-label[data-value="simon"]').boundingBox())!;
  await page.mouse.move(ground.x, ground.y + 4);
  await page.mouse.move(simon.x + simon.width / 2, simon.y + simon.height / 2);
  await expect(page.locator('.world-action-hint')).toContainText('Talk-to Simon');
  await expect(page.locator('.world-action-hint')).toBeVisible();
  await expect(page.locator('.world-walk-hint')).toBeHidden();
});

/** Once a window's "More below" was made and then hidden, the lone way back left the right. */
test('the way back keeps to the footer’s right at the end of a long reading', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'A phone holds the way back at the right with its own rule');
  await page.setViewportSize({ width: 1024, height: 640 });
  const state = importSave(
    await readFile('tests/fixtures/saves/v9-across-the-lake-complete.json', 'utf8'),
  ).state;
  await ready(page, state);
  await dismiss(page);
  await page.locator('.toolbar [data-action="journal"]').click();
  const footer = page.locator('#overlay .panel > .panel-footer');
  const back = footer.locator(':scope > .text-button');
  const cue = footer.locator(':scope > .reading-more');
  const gap = async () => {
    const [f, b] = await Promise.all([footer.boundingBox(), back.boundingBox()]);
    return Math.round(f!.x + f!.width - (b!.x + b!.width));
  };
  await expect(cue).toBeVisible();
  const right = await gap();
  expect(right).toBeLessThan(40);
  await page
    .locator('#overlay .panel > .panel-body')
    .evaluate((b) => (b.scrollTop = b.scrollHeight));
  await expect(cue).toBeHidden();
  expect(await gap()).toBe(right);
});

/**
 * The chat log mirrors the messages, which Messages keeps readable and announced, so it is hidden
 * from assistive technology. Once it overflowed, the browser made it a keyboard stop of its own,
 * and Tab, or a press on it, left the keys in a box a screen reader is told is not there.
 */
test('a full chat log is no keyboard stop', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile-chromium', 'The chatbox stands in the desktop frame');
  await page.setViewportSize({ width: 1440, height: 900 });
  await ready(page);
  const input = page.locator('.chat-input');
  for (let line = 1; line <= 12; line++) {
    await input.focus();
    await input.fill(`Line ${line}`);
    await input.press('Enter');
  }
  const log = page.locator('.chat-log');
  await expect(log).toHaveAttribute('aria-hidden', 'true');
  await expect
    .poll(() => log.evaluate((node) => node.scrollHeight > node.clientHeight + 1))
    .toBe(true);
  // Back from the chat's own line, and on again, the keyboard never rests in the log.
  await input.focus();
  for (const key of ['Shift+Tab', 'Tab', 'Shift+Tab', 'Shift+Tab']) {
    await page.keyboard.press(key);
    expect(await log.evaluate((node) => node.contains(document.activeElement))).toBe(false);
  }
  // A press on the log hands the keys back to the world, as a press on the world does.
  const box = (await log.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.locator('#game-canvas')).toBeFocused();
});

/**
 * A work panel puts away the walking prompts at the window's foot. The chat box's own bottom row
 * stands in the same column and went with them, which left the box floating above the edge.
 */
test('the chat box keeps its foot while a work panel is open', async ({ page }, info) => {
  test.skip(info.project.name !== 'chromium', 'The chat box belongs to the classic frame.');
  await page.setViewportSize({ width: 1366, height: 768 });
  const save = await readFile('tests/fixtures/saves/v11-landing-interrupted.json', 'utf8');
  await ready(page, (await importSave(save)).state);
  await dismiss(page);
  await settled(page);
  const foot = page.locator('.control-hints');
  const before = await foot.boundingBox();
  await page.keyboard.press('e');
  await expect(page.locator('#overlay .work-panel')).toBeVisible();
  await expect(foot).toBeVisible();
  expect(await foot.boundingBox()).toEqual(before);
  // What is within reach and the walk's line stay away while the work has the floor.
  await expect(page.locator('#nearby-action')).toBeHidden();
  const lines = page.locator('[data-chat-filter="public"]');
  await lines.click();
  await expect(lines).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#overlay .work-panel')).toBeVisible();
});

/**
 * The 3D engine gave the world's canvas a tab index of 1 at every move of the pointer, which
 * ranks a keyboard stop ahead of the whole page's own order.
 */
test('the world keeps its place in the order of keyboard stops', async ({ page }) => {
  await ready(page);
  await dismiss(page);
  await settled(page);
  const canvas = page.locator('#game-canvas');
  const box = (await canvas.boundingBox())!;
  for (const [x, y] of [
    [0.5, 0.5],
    [0.4, 0.6],
    [0.6, 0.4],
  ] as const)
    await page.mouse.move(box.x + box.width * x, box.y + box.height * y);
  await expect(canvas).toHaveAttribute('tabindex', '0');
  expect(
    await page.evaluate(
      () =>
        [...document.querySelectorAll<HTMLElement>('[tabindex]')].filter((n) => n.tabIndex > 0)
          .length,
    ),
  ).toBe(0);
});

/**
 * The classic frame draws its tabs in the corner below the world, from a bar that has no box of
 * its own, and the names in the world were not kept clear of them: a story's target near the
 * corner stood under the stones.
 */
test('a name in the world keeps clear of the classic tabs', async ({ page }, info) => {
  test.skip(info.project.name !== 'chromium', 'The classic frame needs a fine pointer');
  const state = importSave(
    await readFile('tests/fixtures/saves/v11-landing-observed.json', 'utf8'),
  ).state;
  await page.setViewportSize({ width: 1440, height: 900 });
  await ready(page, { ...state, position: { x: -1, z: 0 } });
  await dismiss(page);
  await settled(page);
  const target = page.locator('#world-labels .world-label.quest-target');
  await expect(target).toContainText('Working landing');
  await expect
    .poll(() =>
      target.evaluate((label) => {
        const r = label.getBoundingClientRect();
        const crossed = [...document.querySelectorAll('.toolbar button')].some((tab) => {
          const t = tab.getBoundingClientRect();
          return r.left < t.right && r.right > t.left && r.top < t.bottom && r.bottom > t.top;
        });
        // In sight in the corner, above the stones rather than under them.
        return { shown: r.width > 0 && r.right > 1000 && r.bottom > 700, crossed };
      }),
    )
    .toEqual({ shown: true, crossed: false });
});
