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
  // The docked satchel closes on a click on the world, as its tab would close it.
  await press('inventory');
  await expect(title).toHaveText('Your satchel');
  const canvas = (await page.locator('canvas').first().boundingBox())!;
  await page.mouse.click(canvas.x + canvas.width * 0.4, canvas.y + canvas.height * 0.45);
  await expect(page.getByRole('dialog')).toHaveCount(0);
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
  // The nearby action stays in sight above an open tab (the docked satchel makes it inert).
  expect(frames.slice(0, 3).map((seen) => seen.clear)).toEqual([true, true, true]);
});
