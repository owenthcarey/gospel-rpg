import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { importSave } from '../../src/persistence/schema';
import { dismiss, ready } from '../helpers/connection-browser';

test('right-clicking a satchel item offers Examine and Cancel and returns focus', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Right-click belongs to a mouse');
  const state = importSave(
    await readFile('tests/fixtures/saves/v3-carrying-bread.json', 'utf8'),
  ).state;
  await ready(page, state);
  await dismiss(page);
  await page.locator('.toolbar [data-action="inventory"]').click();
  const item = page.locator('.satchel-slot-button').first();
  await item.click({ button: 'right' });
  const menu = page.locator('.item-option-menu');
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('menuitem')).toHaveText(['Examine Barley loaves', 'Cancel']);
  await expect(menu.getByRole('menuitem', { name: 'Examine Barley loaves' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(menu.getByRole('menuitem', { name: 'Cancel' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(item).toBeFocused();
  // Escape closed only the menu; the satchel stays open.
  await expect(page.getByRole('dialog')).toBeVisible();
  await item.click({ button: 'right' });
  await menu.getByRole('menuitem', { name: 'Examine Barley loaves' }).click();
  await expect(menu).toHaveCount(0);
  await expect(page.locator('#satchel-inspection')).toContainText('Barley loaves');
  await expect(item).toHaveAttribute('aria-pressed', 'true');
  // The examined item shows pixel for pixel, as its slot does, and inside its frame.
  const art = await page.locator('.satchel-inspection-art').evaluate((frame) => {
    const box = frame.getBoundingClientRect(),
      sprite = frame.querySelector('img')!.getBoundingClientRect();
    return {
      width: sprite.width,
      inside: sprite.left >= box.left && sprite.right <= box.right && sprite.bottom <= box.bottom,
    };
  });
  expect(art).toEqual({ width: 64, inside: true });
});

/**
 * On the desktop frame the satchel opened as a window in the middle of a dimmed world, unlike
 * the Emotes and Music tabs beside it.
 */
test('the desktop satchel docks above the tabs like the other side panels', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'chromium', 'The desktop frame');
  const state = importSave(
    await readFile('tests/fixtures/saves/v3-carrying-bread.json', 'utf8'),
  ).state;
  await ready(page, state);
  await dismiss(page);
  await page.locator('.toolbar [data-action="inventory"]').click();
  const panel = page.getByRole('dialog');
  await expect(panel).toBeVisible();
  const dock = await panel.evaluate((box) => {
    const r = box.getBoundingClientRect();
    const tabs = document.querySelector('.toolbar')!.getBoundingClientRect();
    const backdrop = document.querySelector('#overlay > .panel-backdrop')!;
    return {
      right: innerWidth - r.right,
      gap: tabs.top - r.bottom,
      width: r.width,
      dim: getComputedStyle(backdrop).backgroundImage + getComputedStyle(backdrop).backgroundColor,
    };
  });
  expect(dock.right).toBeLessThanOrEqual(1);
  expect(Math.abs(dock.gap)).toBeLessThanOrEqual(4);
  expect(dock.width).toBeLessThanOrEqual(360);
  expect(dock.dim).toBe('nonergba(0, 0, 0, 0)');
  // Dressed as the side tabs beside it, without a window's footer.
  await expect(panel.locator('.panel-footer')).toBeHidden();
  const dress = (node: Element) => ({
    stone: getComputedStyle(node).backgroundColor,
    title: getComputedStyle(node.querySelector('h2')!).color,
  });
  const satchel = await panel.evaluate(dress);
  expect(satchel).toEqual(await page.locator('#emote-panel').evaluate(dress));
  // A side tab is no window: notices keep their place over the world, not inside its frame.
  await expect(panel.locator('#toast')).toHaveCount(0);
  // It appears at once, as the other tabs do: a window's zoom left it 1.5px from its edge.
  expect(await panel.evaluate((box) => box.getAnimations().length)).toBe(0);
  // The item is a sprite alone, named for screen readers and in its tooltip.
  await expect(page.locator('.satchel-slot h3')).toHaveCSS('width', '1px');
  await expect(page.locator('.satchel-slot-button')).toHaveAccessibleName(/Barley loaves/);
  // The errand's next stop fits whole in the tab's fixed frame, its button clear of the tabs.
  const fit = await panel.evaluate((box) => {
    const body = box.querySelector('.panel-body')!;
    const button = box.querySelector('.satchel-return button')!.getBoundingClientRect();
    return {
      overflow: body.scrollHeight - body.clientHeight,
      clearance: document.querySelector('.toolbar')!.getBoundingClientRect().top - button.bottom,
    };
  });
  expect(fit.overflow).toBeLessThanOrEqual(0);
  expect(fit.clearance).toBeGreaterThan(0);
});

/**
 * In a window on a phone or tablet the satchel's well was a blank dark box under "1 / 4 spaces
 * used", with nothing to say the rest of it was three more places.
 */
// With nothing packed and something in hand the well is a low strip, which was blank as well.
for (const [save, empty] of [
  ['v3-carrying-bread', 3],
  ['v8-supply-on-the-road', 4],
] as const)
  test(`${empty} empty satchel spaces keep a faint edge in a window and none on the desktop tab`, async ({
    page,
  }, info) => {
    const state = importSave(await readFile(`tests/fixtures/saves/${save}.json`, 'utf8')).state;
    await ready(page, state);
    await dismiss(page);
    await page.locator('.toolbar [data-action="inventory"]').click();
    await expect(page.getByRole('dialog')).toBeVisible();
    const marks = page.locator('.satchel-slot-empty .satchel-empty-mark');
    await expect(marks).toHaveCount(empty);
    const edges = await marks.evaluateAll((nodes) =>
      nodes.map((node) => ({
        edge: getComputedStyle(node).borderTopColor,
        wide: node.getBoundingClientRect().width > 40,
      })),
    );
    for (const mark of edges) {
      expect(mark.wide).toBe(true);
      // The desktop tab is the classic inventory, where an empty space is simply empty.
      if (info.project.name === 'chromium') expect(mark.edge).toBe('rgba(0, 0, 0, 0)');
      else expect(mark.edge).toMatch(/^rgba\(255, 255, 255, 0\.1\d*\)$/);
    }
  });

/**
 * An open window made the tabs inert under its backdrop, so a click on another tab did nothing
 * and a click on the world left the docked satchel open: each switch took Esc and a second
 * click, where the classic tabs change in one.
 */
test('a tab opens in one click while another window is open', async ({ page, isMobile }) => {
  const state = importSave(
    await readFile('tests/fixtures/saves/v3-carrying-bread.json', 'utf8'),
  ).state;
  await ready(page, state);
  await dismiss(page);
  const press = async (action: string) => {
    const box = (await page.locator(`.toolbar [data-action="${action}"]`).boundingBox())!;
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    if (isMobile) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
  };
  const title = page.locator('[role="dialog"] h2');
  await press('inventory');
  await expect(title).toHaveText('Your satchel');
  await press('journal');
  await expect(title).toHaveText('A traveler’s journal');
  await expect(page.locator('.toolbar [data-action="journal"]')).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  // A phone's journal fills the screen over the tabs.
  if (isMobile) return;
  await press('settings');
  await expect(title).toHaveText('A moment of rest');
  // The tab of the open window closes it.
  await press('settings');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // Emotes opens beside the world, in the satchel's place.
  await press('inventory');
  await expect(title).toHaveText('Your satchel');
  await press('emotes');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('#emote-panel')).toBeVisible();
  // And the satchel in Emotes' place again, until its own tab closes it.
  await press('inventory');
  await expect(title).toHaveText('Your satchel');
  await expect(page.locator('#emote-panel')).toBeHidden();
  await press('inventory');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

/**
 * The docked satchel looked like the side tabs beside it and was a window: the world stopped, the
 * walking keys did nothing and a click on the ground only closed it. The classic inventory is
 * the tab a player walks about with.
 */
test('the traveler walks about with the docked satchel open, and it says what is in hand', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'The desktop frame');
  test.setTimeout(90_000);
  const state = importSave(
    await readFile('tests/fixtures/saves/v5-carrying-water.json', 'utf8'),
  ).state;
  await page.setViewportSize({ width: 1280, height: 720 });
  await ready(page, state);
  await dismiss(page);
  const satchel = page.getByRole('dialog', { name: 'Your satchel' });
  const player = page.locator('#minimap-player');
  const canvas = page.locator('#game-canvas');
  const moves = async (act: () => Promise<void>, after?: () => Promise<void>) => {
    const from = await player.getAttribute('transform');
    await act();
    try {
      await expect(player).not.toHaveAttribute('transform', from!);
    } finally {
      await after?.();
    }
    await expect(satchel).toBeVisible();
  };
  // Opened by its key it leaves the keyboard with the world, arrows and all.
  await canvas.focus();
  await page.keyboard.press('i');
  await expect(satchel).toBeVisible();
  await expect(satchel).toHaveAttribute('aria-modal', 'false');
  await expect(canvas).toBeFocused();
  await moves(
    () => page.keyboard.down('ArrowDown'),
    () => page.keyboard.up('ArrowDown'),
  );
  // Tab goes to it, the letters still walk from there, and Shift+Tab comes out at its tab.
  await page.keyboard.press('Tab');
  const close = satchel.getByRole('button', { name: 'Close menu' });
  await expect(close).toBeFocused();
  await moves(
    () => page.keyboard.down('w'),
    () => page.keyboard.up('w'),
  );
  await page.keyboard.press('Shift+Tab');
  await expect(page.locator('.toolbar [data-action="inventory"]')).toBeFocused();
  // A click on the ground is a step, and Escape then leaves the keyboard there.
  await moves(() => page.mouse.click(480, 430));
  await expect(canvas).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(satchel).toBeHidden();
  await expect(canvas).toBeFocused();
  // What is done in the world is told in the open satchel.
  await page.locator('.quest-card').getByRole('button', { name: 'Follow the path' }).click();
  const table = page.getByRole('dialog', { name: 'Courtyard table' });
  await expect(table).toBeVisible({ timeout: 30_000 });
  await page.keyboard.press('Escape');
  await expect(table).toBeHidden();
  await page.keyboard.press('i');
  await expect(satchel).toContainText('Filled jug');
  await page
    .locator('#action-tray')
    .getByRole('button', { name: /Set the filled jug/ })
    .click();
  await expect(satchel).toBeVisible();
  await expect(satchel).not.toContainText('Filled jug');
  // Where the frame has no room for side tabs it is a window over the world, which stops.
  await page.setViewportSize({ width: 900, height: 720 });
  await expect(satchel).toHaveAttribute('aria-modal', 'true');
  const still = await player.getAttribute('transform');
  await page.keyboard.press('s', { delay: 400 });
  await expect(player).toHaveAttribute('transform', still!);
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(satchel).toHaveAttribute('aria-modal', 'false');
  await moves(
    () => page.keyboard.down('s'),
    () => page.keyboard.up('s'),
  );
});

/**
 * Emotes, Music and Rest stood 347, 236 and 139px tall at 236px wide, and the satchel at 340 by
 * 342, so the frame jumped with every tab; and below 1320px an open tab covered the nearby
 * action standing above the tabs.
 */
test('the side tabs share one frame over the tab bar', async ({ page }, info) => {
  test.skip(info.project.name !== 'chromium', 'The desktop frame');
  const state = importSave(
    await readFile('tests/fixtures/saves/v8-living-galilee-complete.json', 'utf8'),
  ).state;
  await page.setViewportSize({ width: 1280, height: 720 });
  await ready(page, state);
  await dismiss(page);
  const nearby = page.locator('#nearby-action');
  await expect(nearby).toBeVisible();
  const frames = [];
  for (const [tab, panel] of [
    ['emotes', '#emote-panel'],
    ['music', '#music-panel'],
    ['logout-panel', '#logout-panel'],
    ['inventory', '[role="dialog"]'],
  ] as const) {
    await page.locator(`.toolbar [data-action="${tab}"]`).click();
    await expect(page.locator(panel)).toBeVisible();
    frames.push(
      await page.locator(panel).evaluate((node) => {
        const r = node.getBoundingClientRect();
        const bar = document.querySelector('.toolbar')!.getBoundingClientRect();
        const button = document.querySelector('#nearby-action')!.getBoundingClientRect();
        const hit = document.elementFromPoint(
          button.left + button.width / 2,
          button.top + button.height / 2,
        );
        return {
          frame: [r.left, r.top, r.width, r.height].map(Math.round),
          bar: [Math.round(bar.left), Math.round(bar.width), Math.round(bar.top - r.bottom)],
          clear: button.bottom <= r.top && !!hit?.closest('#nearby-action'),
        };
      }),
    );
    await page.keyboard.press('Escape');
  }
  for (const seen of frames) {
    expect(seen.frame).toEqual(frames[0]!.frame);
    // As wide as the tab bar, standing on it.
    expect([seen.frame[0], seen.frame[2]]).toEqual([seen.bar[0], seen.bar[1]]);
    expect(Math.abs(seen.bar[2]!)).toBeLessThanOrEqual(2);
  }
  // The nearby action stays in sight, and in reach, above an open tab.
  expect(frames.map((seen) => seen.clear)).toEqual([true, true, true, true]);
});

/** A talk or a place took the open satchel away for good, and so did every doorway. */
test('an open satchel is there again after a talk, and on the far side of a doorway', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'The desktop frame');
  test.setTimeout(90_000);
  const state = importSave(
    await readFile('tests/fixtures/saves/v5-carrying-water.json', 'utf8'),
  ).state;
  await page.setViewportSize({ width: 1280, height: 720 });
  await ready(page, state);
  await dismiss(page);
  const satchel = page.getByRole('dialog', { name: 'Your satchel' });
  await page.locator('.toolbar [data-action="inventory"]').click();
  await expect(satchel).toBeVisible();
  await page.locator('.world-label[data-value="amos"]').click();
  const amos = page.getByRole('dialog', { name: 'Amos' });
  await expect(amos).toBeVisible({ timeout: 30_000 });
  await expect(satchel).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(amos).toBeHidden();
  await expect(satchel).toBeVisible();
  // It leads back to the jug's shelf, through the bakehouse door, and is open there too.
  await satchel.getByRole('button', { name: 'Find the return point' }).click();
  const shelf = page.getByRole('dialog', { name: 'The jug shelf' });
  await expect(shelf).toBeVisible({ timeout: 45_000 });
  await page.keyboard.press('Escape');
  await expect(shelf).toBeHidden();
  await expect(satchel).toBeVisible();
  // A window the player opens in its place takes it away, as another tab does.
  await page.locator('.toolbar [data-action="journal"]').click();
  await expect(page.getByRole('dialog', { name: 'A traveler’s journal' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

/** A talk put Emotes, Music and Rest away for good as well. */
test('the side tab open before a talk is open again after it', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The desktop frame');
  const state = importSave(
    await readFile('tests/fixtures/saves/v5-carrying-water.json', 'utf8'),
  ).state;
  await page.setViewportSize({ width: 1280, height: 720 });
  await ready(page, state);
  await dismiss(page);
  const music = page.locator('#music-panel');
  await page.locator('.toolbar [data-action="music"]').click();
  await expect(music).toBeVisible();
  await page.locator('.world-label[data-value="amos"]').click();
  const amos = page.getByRole('dialog', { name: 'Amos' });
  await expect(amos).toBeVisible({ timeout: 30_000 });
  await expect(music).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(amos).toBeHidden();
  await expect(music).toBeVisible();
  await expect(page.locator('.toolbar [data-action="music"]')).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  // Put away by the player, it stays away.
  await page.keyboard.press('Escape');
  await expect(music).toBeHidden();
  await page.locator('.world-label[data-value="amos"]').click();
  await expect(amos).toBeVisible({ timeout: 30_000 });
  await page.keyboard.press('Escape');
  await expect(amos).toBeHidden();
  await expect(music).toBeHidden();
});

/** The docked satchel has no footer, and its "More below" hung across the tabs under it. */
test('the docked satchel says there is more below without covering the tabs', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'The desktop frame');
  const state = importSave(
    await readFile('tests/fixtures/saves/v5-carrying-water.json', 'utf8'),
  ).state;
  // The lowest desktop frame: any taller, all of it is in view.
  await page.setViewportSize({ width: 1024, height: 560 });
  await ready(page, state);
  await dismiss(page);
  await page.locator('.toolbar [data-action="inventory"]').click();
  const cue = page.locator('#overlay .panel > .reading-more');
  await expect(cue).toBeVisible();
  const [plate, panel, tabs] = await cue.evaluate((node) =>
    [node, node.closest('.panel')!, document.querySelector('.toolbar')!].map((each) => {
      const { top, bottom } = each.getBoundingClientRect();
      return { top, bottom };
    }),
  );
  expect(plate!.bottom).toBeLessThanOrEqual(tabs!.top);
  expect(plate!.bottom).toBeLessThan(panel!.bottom);
  expect(plate!.bottom).toBeGreaterThan(panel!.bottom - 8);
});

/** Names kept out from under Emotes, Music and Rest ran on under the satchel, cut in half. */
// The tab gives up height to a list of what is within reach. As the boat left the landing and the
// tab grew back, "More below" stayed where its foot had been, across the words of a whole page.
test('the docked satchel says there is more below only while there is', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'the satchel docks on the desktop frame');
  await page.setViewportSize({ width: 1280, height: 600 });
  await ready(
    page,
    importSave(await readFile('tests/fixtures/saves/v9-afloat-with-supply.json', 'utf8')).state,
  );
  await dismiss(page);
  await expect(page.locator('#toast')).toBeHidden({ timeout: 15_000 });
  await page.locator('.toolbar [data-action="inventory"]').click();
  const body = page.locator('#overlay .panel-body'),
    more = page.locator('#overlay .reading-more');
  await expect(more).toBeVisible();
  // Rowed clear of the landing, with the satchel still open.
  await page.keyboard.down('w');
  await expect
    .poll(() => body.evaluate((node) => node.scrollHeight - node.clientHeight), { timeout: 30_000 })
    .toBeLessThanOrEqual(0);
  await page.keyboard.up('w');
  await expect(more).toBeHidden();
});

test('a laptop’s docked satchel shows both ways on with what is carried', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'the satchel docks on the desktop frame');
  await page.setViewportSize({ width: 1280, height: 631 });
  await ready(
    page,
    importSave(await readFile('tests/fixtures/saves/v6-carrying-pouch.json', 'utf8')).state,
  );
  await dismiss(page);
  await page.locator('.toolbar [data-action="inventory"]').click();
  const body = page.locator('#overlay .panel-body');
  // The list of what is within reach takes its height from the tab: 23px of it were out of sight.
  await expect(page.locator('.bottom-center')).toContainText('Set the pouch back');
  for (const [width, height] of [
    [1280, 631],
    [1280, 660],
    [1100, 670],
    [1100, 700],
    [1366, 641],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(() => body.evaluate((node) => node.scrollHeight - node.clientHeight), {
        message: `${width}×${height}`,
      })
      .toBeLessThanOrEqual(0);
    for (const way of ['Find the next stop', 'Find the return point'])
      await expect(body.getByRole('button', { name: way })).toBeInViewport({ ratio: 1 });
  }
});

test('the world’s names keep out from under the open satchel', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The desktop frame');
  const state = importSave(
    await readFile('tests/fixtures/saves/v3-carrying-bread.json', 'utf8'),
  ).state;
  // West of the lanes' crossing, the drying rack's name falls across the satchel's top corner.
  state.position = { x: -3, z: -3 };
  await page.setViewportSize({ width: 1280, height: 720 });
  await ready(page, state);
  await dismiss(page);
  await page.locator('.toolbar [data-action="inventory"]').click();
  await expect(page.getByRole('dialog', { name: 'Your satchel' })).toBeVisible();
  const names = () =>
    page.evaluate(() => {
      const panel = document.querySelector('#overlay .panel')!.getBoundingClientRect();
      const shown = [...document.querySelectorAll<HTMLElement>('.world-label')].filter((node) =>
        node.checkVisibility({ visibilityProperty: true }),
      );
      const under = shown.filter((node) => {
        const box = node.getBoundingClientRect();
        return (
          Math.min(box.right, panel.right) - Math.max(box.left, panel.left) > 1 &&
          Math.min(box.bottom, panel.bottom) - Math.max(box.top, panel.top) > 1
        );
      });
      return { some: shown.length > 3, under: under.map((node) => node.dataset.value) };
    });
  await expect.poll(names).toEqual({ some: true, under: [] });
});

/** The tab scrolled for its last button's margin at 1440 × 789, and cut the button in two at
    1280 × 631. */
test('the docked satchel shows what to do next with what is carried', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'a phone opens a window for its satchel');
  for (const save of ['v3-carrying-bread', 'v5-carrying-water', 'v8-supply-on-the-road']) {
    const state = importSave(await readFile(`tests/fixtures/saves/${save}.json`, 'utf8')).state;
    await ready(page, state);
    await dismiss(page);
    await page.locator('.toolbar [data-action="inventory"]').click();
    const item = page.locator('.satchel-slot-button');
    if (await item.count()) await item.first().click();
    const body = page.locator('#overlay .panel-body');
    for (const [width, height] of [
      [1440, 789],
      [1280, 631],
    ] as const) {
      await page.setViewportSize({ width, height });
      await expect
        .poll(
          () => body.evaluate((node) => node.scrollHeight - node.clientHeight),
          `${save} at ${width} × ${height}`,
        )
        .toBeLessThanOrEqual(1);
    }
    // Larger words have a taller frame, wherever the window has the room.
    await page.setViewportSize({ width: 1440, height: 789 });
    await page.evaluate(() => (document.documentElement.dataset.textSize = 'large'));
    await expect
      .poll(
        () => body.evaluate((node) => node.scrollHeight - node.clientHeight),
        `${save} in large text`,
      )
      .toBeLessThanOrEqual(1);
  }
});

/** In large text a phone's satchel scrolled for 47 pixels, under an empty strip 60 tall. */
test('a phone shows what is in hand whole in large text', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'The desktop tab has its own test');
  const state = importSave(
    await readFile('tests/fixtures/saves/v5-carrying-water.json', 'utf8'),
  ).state;
  await page.setViewportSize({ width: 390, height: 664 });
  await ready(page, state);
  await dismiss(page);
  await page.evaluate(() => (document.documentElement.dataset.textSize = 'large'));
  await page.locator('#hud [data-action="inventory"]:visible').click();
  await expect(page.locator('.satchel-carried')).toBeVisible();
  // A notice in the window takes a row of its page.
  await expect(page.locator('#toast')).toBeHidden({ timeout: 15_000 });
  await expect
    .poll(() =>
      page
        .locator('#overlay .panel-body')
        .evaluate((node) => node.scrollHeight - node.clientHeight),
    )
    .toBeLessThanOrEqual(1);
});

/** Between 560 and 599 pixels tall a wide window's side tab stood 13 pixels over the camera's
    buttons, and the minimap's whole cluster stepped away from it. */
test('a side tab leaves the minimap and its buttons standing in a wide, low window', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'The desktop frame');
  await page.setViewportSize({ width: 1366, height: 580 });
  await ready(page);
  await dismiss(page);
  await page.locator('.toolbar [data-action="emotes"]').click();
  await expect(page.locator('#emote-panel')).toBeVisible();
  for (const size of ['normal', 'large']) {
    await page.evaluate((text) => (document.documentElement.dataset.textSize = text), size);
    await expect
      .poll(() =>
        page.evaluate(() => {
          const panel = document.querySelector('#emote-panel')!.getBoundingClientRect();
          const camera = document.querySelector<HTMLElement>('.camera-controls')!;
          return {
            shown: getComputedStyle(camera).visibility,
            clear: panel.top >= camera.getBoundingClientRect().bottom,
          };
        }),
      )
      .toEqual({ shown: 'visible', clear: true });
  }
});
