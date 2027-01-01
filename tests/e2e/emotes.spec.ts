import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { importSave } from '../../src/persistence/schema';
import { dismiss, exported, ready, settled } from '../helpers/connection-browser';

test('the Emotes tab plays a gesture without changing the journey and keeps keyboard movement', async ({
  page,
}) => {
  await ready(page);
  const before = await exported(page);
  await dismiss(page);
  await settled(page);
  const tab = page.locator('.toolbar [data-action="emotes"]');
  const panel = page.getByRole('region', { name: 'Emotes' });
  await expect(panel).toBeHidden();
  await tab.click();
  await expect(panel).toBeVisible();
  await expect(tab).toHaveAttribute('aria-expanded', 'true');
  await expect(panel.getByRole('button')).toHaveCount(14);
  for (const button of await panel.getByRole('button').all()) {
    const box = (await button.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
  }
  // Under a mouse the corner says what a click will do, as the classic tab does: Perform, and
  // the gesture's name in the items' orange.
  if (await page.evaluate(() => matchMedia('(hover: hover) and (pointer: fine)').matches)) {
    await panel.getByRole('button', { name: 'Wave' }).hover();
    const hint = page.locator('.interface-hint');
    await expect(hint).toHaveText('Perform Wave');
    await expect(hint.locator('.interface-hint-item')).toHaveText('Wave');
  }
  // The panel is nonmodal: a gesture plays while the world keeps running.
  await panel.getByRole('button', { name: 'Wave' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(panel).toBeVisible();
  const player = page.locator('#minimap-player');
  const still = await player.getAttribute('transform');
  // Letter keys still walk after choosing a gesture.
  await page.keyboard.down('w');
  await expect.poll(() => player.getAttribute('transform')).not.toBe(still);
  await page.keyboard.up('w');
  // Escape closes the panel and returns focus to its tab; a menu also closes it.
  await panel.getByRole('button', { name: 'Bow' }).focus();
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(tab).toBeFocused();
  await tab.click();
  await page.locator('.toolbar [data-action="journal"]').click();
  await expect(panel).toBeHidden();
  await dismiss(page);
  const after = await exported(page);
  expect({ ...after, position: before.position, playTime: before.playTime }).toEqual(before);
});

/**
 * On a phone the panel hung from the tabs over the right of the quest card: the card's title
 * and its button were cut mid-word, "Show steps" lay under the gestures and "Choose a story"
 * stayed in reach beside them. There the panel is a sheet of the card's own width.
 */
test('on a narrow screen the open Emotes panel covers the quest card whole', async ({ page }) => {
  await ready(page);
  await settled(page);
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 320, height: 568 },
    { width: 600, height: 960 },
  ]) {
    await page.setViewportSize(viewport);
    const panel = page.getByRole('region', { name: 'Emotes' });
    if (await panel.isHidden()) await page.locator('.toolbar [data-action="emotes"]').click();
    await expect(panel).toBeVisible();
    const place = await page.evaluate(() => {
      const card = document.querySelector('.quest-card')!.getBoundingClientRect();
      const sheet = document.querySelector('#emote-panel')!.getBoundingClientRect();
      const reach = [...document.querySelectorAll<HTMLElement>('.quest-card button')]
        .filter((button) => button.checkVisibility())
        .filter((button) => {
          // In reach: the card's own control is what a tap at its middle would land on.
          const box = button.getBoundingClientRect();
          const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
          return !!hit && button.contains(hit);
        })
        .map((button) => button.textContent!.trim());
      return {
        // The card is either covered from edge to edge or not touched at all.
        across: sheet.left <= card.left + 1 && sheet.right >= card.right - 1,
        reach,
        inside: sheet.right <= innerWidth && sheet.left >= 0 && sheet.bottom <= innerHeight,
      };
    });
    expect(place, `${viewport.width}×${viewport.height}`).toEqual({
      across: true,
      reach: [],
      inside: true,
    });
    // Every gesture is a full finger's target (measured in one pass: a slow runner pays for
    // each question asked of the page).
    const small = await panel.evaluate(
      (node) =>
        [...node.querySelectorAll('button')]
          .map((button) => button.getBoundingClientRect())
          .filter((box) => box.width < 44 || box.height < 44).length,
    );
    expect(small, `${viewport.width}×${viewport.height}`).toBe(0);
  }
  // Held wide, a phone's card is a narrow column the panel does not reach.
  await page.setViewportSize({ width: 667, height: 375 });
  const apart = await page.evaluate(() => {
    const card = document.querySelector('.quest-card')!.getBoundingClientRect();
    const sheet = document.querySelector('#emote-panel')!.getBoundingClientRect();
    return sheet.left >= card.right;
  });
  expect(apart).toBe(true);
});

/**
 * Hung from the tabs of a small window or of a phone held wide, the panel lay over most of the
 * minimap and cut the camera's lower buttons through, and a 600px window's sheet left the foot
 * of the quest card showing under it. A phone held wide also kept its last gestures a scroll
 * away under the panel's foot.
 */
test('what an open Emotes panel lies over steps away whole, and a wide phone shows every gesture', async ({
  page,
}) => {
  await ready(page);
  await settled(page);
  const tab = page.locator('.toolbar [data-action="emotes"]');
  const panel = page.getByRole('region', { name: 'Emotes' });
  const under = () =>
    page.evaluate(() => {
      const sheet = document.querySelector('#emote-panel')!.getBoundingClientRect();
      return [...document.querySelectorAll<HTMLElement>('.quest-card, .minimap-wrap')].map(
        (node) => {
          const box = node.getBoundingClientRect();
          const touched =
            Math.min(sheet.right, box.right) - Math.max(sheet.left, box.left) > 1 &&
            Math.min(sheet.bottom, box.bottom) - Math.max(sheet.top, box.top) > 1;
          return {
            piece: node.classList[0],
            touched,
            shown: getComputedStyle(node).visibility !== 'hidden',
          };
        },
      );
    });
  for (const [width, height, hidden] of [
    [640, 480, ['minimap-wrap']],
    [600, 430, ['quest-card', 'minimap-wrap']],
    [844, 390, ['minimap-wrap']],
    [740, 360, ['minimap-wrap']],
    [667, 330, ['minimap-wrap']],
    [568, 320, ['quest-card', 'minimap-wrap']],
  ] as const) {
    await page.setViewportSize({ width, height });
    await tab.click();
    await expect(panel).toBeVisible();
    const pieces = await under();
    // Nothing is left half under the panel: what it touches is not drawn, the rest is.
    for (const piece of pieces) expect(piece.shown, `${width}×${height}`).toBe(!piece.touched);
    expect(
      pieces.filter((piece) => !piece.shown).map((piece) => piece.piece),
      `${width}×${height}`,
    ).toEqual(hidden);
    if (height <= 420) {
      // Every gesture is in sight without scrolling the panel.
      expect(
        await panel.evaluate((node) => node.scrollHeight - node.clientHeight),
        `${width}×${height}`,
      ).toBeLessThanOrEqual(1);
      const amiss = await panel.evaluate(
        (node, tall) =>
          [...node.querySelectorAll('button')]
            .map((button) => button.getBoundingClientRect())
            .filter((box) => box.width < 44 || box.bottom > tall).length,
        height,
      );
      expect(amiss, `${width}×${height}`).toBe(0);
    }
    await tab.click();
    await expect(panel).toBeHidden();
    // And everything returns when the panel closes.
    expect((await under()).every((piece) => piece.shown)).toBe(true);
  }
  // Turned upright with the panel still open, a phone gets its minimap back and gives up the
  // quest card the sheet now lies over.
  await page.setViewportSize({ width: 844, height: 390 });
  await tab.click();
  await expect(page.locator('.minimap-wrap')).toHaveCSS('visibility', 'hidden');
  await expect(page.locator('.quest-card')).toHaveCSS('visibility', 'visible');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('.minimap-wrap')).toHaveCSS('visibility', 'visible');
  await expect(page.locator('.quest-card')).toHaveCSS('visibility', 'hidden');
});

/**
 * On a phone held wide the panel reaches the middle of the screen, where the nearby action
 * stands: "Talk to Leah" showed its first few letters beside the panel's edge.
 */
test('the nearby action steps away from an Emotes panel that reaches it', async ({ page }) => {
  const state = importSave(
    await readFile('tests/fixtures/saves/v8-living-galilee-complete.json', 'utf8'),
  ).state;
  await page.setViewportSize({ width: 844, height: 390 });
  await ready(page, state);
  await dismiss(page);
  const nearby = page.locator('#nearby-action');
  const tab = page.locator('.toolbar [data-action="emotes"]');
  const panel = page.getByRole('region', { name: 'Emotes' });
  await expect(nearby).toBeVisible();
  for (const [width, height, away] of [
    [844, 390, true],
    [667, 330, true],
    [390, 844, false],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(nearby).toHaveCSS('visibility', 'visible');
    await tab.click();
    await expect(panel).toBeVisible();
    const touched = await page.evaluate(() => {
      const sheet = document.querySelector('#emote-panel')!.getBoundingClientRect();
      const box = document.querySelector('#nearby-action')!.getBoundingClientRect();
      return (
        Math.min(sheet.right, box.right) - Math.max(sheet.left, box.left) > 1 &&
        Math.min(sheet.bottom, box.bottom) - Math.max(sheet.top, box.top) > 1
      );
    });
    expect(touched, `${width}×${height}`).toBe(away);
    await expect(nearby).toHaveCSS('visibility', away ? 'hidden' : 'visible');
    await tab.click();
    await expect(panel).toBeHidden();
    await expect(nearby).toHaveCSS('visibility', 'visible');
  }
});

/**
 * A task's panel leaves the frame in use, so the side tabs still open their panels, and where
 * the panel hangs from the tabs it opened underneath the task's panel: the tab lit and nothing
 * came, or a strip of the panel showed past the task's edge.
 */
test('a task’s panel steps away from a side panel opened in its place, and Escape closes the side panel first', async ({
  page,
}) => {
  const state = importSave(
    await readFile('tests/fixtures/saves/v8-resting-place-unfinished.json', 'utf8'),
  ).state;
  await page.setViewportSize({ width: 844, height: 390 });
  await ready(page, state);
  await dismiss(page);
  await page.locator('#game-canvas').focus();
  await page.keyboard.press('e');
  const work = page.locator('.work-panel');
  const tab = page.locator('.toolbar [data-action="emotes"]');
  const panel = page.getByRole('region', { name: 'Emotes' });
  await expect(work).toBeVisible();
  for (const [width, height, away] of [
    [844, 390, true],
    [390, 844, false],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(work).toHaveCSS('visibility', 'visible');
    await tab.click();
    await expect(panel).toBeVisible();
    const touched = await page.evaluate(() => {
      const sheet = document.querySelector('#emote-panel')!.getBoundingClientRect();
      const box = document.querySelector('.work-panel')!.getBoundingClientRect();
      return (
        Math.min(sheet.right, box.right) - Math.max(sheet.left, box.left) > 1 &&
        Math.min(sheet.bottom, box.bottom) - Math.max(sheet.top, box.top) > 1
      );
    });
    expect(touched, `${width}×${height}`).toBe(away);
    await expect(work).toHaveCSS('visibility', away ? 'hidden' : 'visible');
    // The gesture is in reach: nothing of the task's panel lies over it.
    await panel.getByRole('button', { name: 'Wave', exact: true }).click();
    // Escape puts away the panel in front and leaves the task open behind it.
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await expect(work).toBeVisible();
    await expect(work).toHaveCSS('visibility', 'visible');
  }
  await page.keyboard.press('Escape');
  await expect(work).toHaveCount(0);
});

/**
 * A Gospel scene leaves the frame's tabs in use. Where the side panel hangs from the tabs it
 * opened underneath the scene's reading: the tab lit, and the door out of the game, the tunes
 * and the gestures were out of reach until the scene was over.
 */
test('a scene’s reading steps away from a side panel opened in its place, and Escape goes back to the reading', async ({
  page,
}) => {
  const state = importSave(
    await readFile('tests/fixtures/saves/v7-nain-checkpoint.json', 'utf8'),
  ).state;
  await page.setViewportSize({ width: 844, height: 390 });
  await ready(page, state);
  const reading = page.locator('#scene-controls');
  const tab = page.locator('.toolbar [data-action="emotes"]');
  const panel = page.getByRole('region', { name: 'Emotes' });
  await expect(reading).toBeVisible();
  const heading = reading.locator('.scene-heading').getByRole('heading');
  const title = await heading.textContent();

  await tab.click();
  await expect(panel).toBeVisible();
  await expect(reading).toHaveCSS('visibility', 'hidden');
  // The panel is in reach; a gesture during a scene is refused in words rather than in silence.
  await panel.getByRole('button', { name: 'Wave', exact: true }).click();
  await expect(page.locator('#toast')).toHaveText('You can’t do that right now.');
  await expect(panel).toBeVisible();

  // Escape puts the panel away, and the keyboard is back where Enter goes on with the scene.
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(reading).toHaveCSS('visibility', 'visible');
  await expect(reading.locator('.scene-continue')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(heading).not.toHaveText(title!);
  await expect(panel).toBeHidden();
});

/**
 * In the classic frame the satchel opens in the same corner, and there half of the scene's page
 * showed beside it, out of use.
 */
test('a scene’s reading steps away from the docked satchel too', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The satchel docks in the classic frame');
  const save = await readFile('tests/fixtures/saves/v7-nain-checkpoint.json', 'utf8');
  await page.setViewportSize({ width: 1440, height: 900 });
  await ready(page, importSave(save).state);
  const reading = page.locator('#scene-controls');
  await expect(reading).toBeVisible();
  for (const name of ['emotes', 'inventory']) {
    await page.locator(`.toolbar [data-action="${name}"]`).click();
    await expect(reading, name).toHaveCSS('visibility', 'hidden');
    await page.keyboard.press('Escape');
    await expect(reading, name).toHaveCSS('visibility', 'visible');
    await expect(reading.locator('.scene-continue'), name).toBeFocused();
  }
  // A window opened in the satchel's place has the page behind it, as it does from the scene.
  await page.locator('.toolbar [data-action="inventory"]').click();
  await expect(reading).toHaveCSS('visibility', 'hidden');
  await page.keyboard.press('j');
  await expect(page.locator('#overlay .journal-reading')).toBeVisible();
  await expect(reading).toHaveCSS('visibility', 'visible');
});

/**
 * A gesture refused with full hands answers in a notice. On a phone held wide the panel covers
 * the column notices stand in, so the answer came up underneath the gestures; under a phone's
 * sheet that reaches past the middle of the screen it was lifted onto the tabs instead.
 */
test('a notice the Emotes panel would cover stands at the panel’s foot, and keeps off the tabs', async ({
  page,
}) => {
  const state = importSave(
    await readFile('tests/fixtures/saves/v5-carrying-water.json', 'utf8'),
  ).state;
  await page.setViewportSize({ width: 667, height: 330 });
  await ready(page, state);
  await dismiss(page);
  const tab = page.locator('.toolbar [data-action="emotes"]');
  const panel = page.getByRole('region', { name: 'Emotes' });
  const wave = panel.getByRole('button', { name: 'Wave', exact: true });
  const notice = page.locator('#toast');
  /** Whether the notice is whole on screen with nothing over its middle, and what it touches. */
  const standing = () =>
    page.evaluate(() => {
      const toast = document.querySelector('#toast')!;
      const box = toast.getBoundingClientRect();
      const touches = (selector: string) => {
        const other = document.querySelector(selector)?.getBoundingClientRect();
        return (
          !!other &&
          Math.min(other.right, box.right) - Math.max(other.left, box.left) > 1 &&
          Math.min(other.bottom, box.bottom) - Math.max(other.top, box.top) > 1
        );
      };
      return {
        inFront: toast.contains(
          document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2),
        ),
        onScreen:
          box.left >= 0 && box.top >= 0 && box.right <= innerWidth && box.bottom <= innerHeight,
        inPanel: toast.parentElement?.id === 'emote-panel',
        overTabs: touches('.toolbar') || touches('.topbar'),
        overPanel: touches('#emote-panel'),
      };
    });

  await tab.click();
  await wave.click();
  await expect(notice).toHaveText('Your hands are full.');
  expect(await standing()).toEqual({
    inFront: true,
    onScreen: true,
    inPanel: true,
    overTabs: false,
    overPanel: true,
  });
  // It covers a row of gestures, so a tap puts it away.
  await notice.click();
  await expect(notice).toBeHidden();
  // Closing the panel sends a standing notice back to its own place, still in sight.
  await wave.click();
  await expect(notice).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(notice).toBeVisible();
  expect(await standing()).toMatchObject({ inFront: true, onScreen: true, inPanel: false });
  await expect(notice).toBeHidden({ timeout: 10_000 });

  // A phone held upright, short enough for the sheet to pass the middle of the screen.
  await page.setViewportSize({ width: 360, height: 640 });
  await tab.click();
  await wave.click();
  await expect(notice).toBeVisible();
  // Below the sheet it stands free, where a press passes through it to the world.
  expect(await standing()).toMatchObject({ onScreen: true, overTabs: false, overPanel: false });
});

test('in a scene, a gesture’s answer stands at the Emotes panel’s foot, clear of its heading', async ({
  page,
}) => {
  const state = importSave(
    await readFile('tests/fixtures/saves/v4-interrupted-lake.json', 'utf8'),
  ).state;
  await page.setViewportSize({ width: 390, height: 844 });
  await ready(page, state);
  await expect(page.locator('#ui')).toHaveClass(/scene-mode/);
  await dismiss(page);
  const panel = page.getByRole('region', { name: 'Emotes' });
  const notice = page.locator('#toast');
  await page.locator('.toolbar [data-action="emotes"]').click();
  await panel.getByRole('button', { name: 'Wave', exact: true }).click();
  await expect(notice).toHaveText('You can’t do that right now.');
  // A scene's notices stand under the top bar, where an upright phone hangs the panel: the
  // answer lay across the panel's heading and its first row of gestures.
  const place = await page.evaluate(() => {
    const toast = document.querySelector('#toast')!;
    const box = toast.getBoundingClientRect();
    const heading = document.querySelector('#emote-panel .emote-title')!;
    const title = heading.getBoundingClientRect();
    const first = document
      .querySelector('#emote-panel [data-action="emote"]')!
      .getBoundingClientRect();
    return {
      inPanel: toast.parentElement?.id === 'emote-panel',
      clearOfHeading: box.top >= title.bottom,
      clearOfFirstRow: box.top >= first.bottom,
      inFront: toast.contains(
        document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2),
      ),
    };
  });
  expect(place).toEqual({
    inPanel: true,
    clearOfHeading: true,
    clearOfFirstRow: true,
    inFront: true,
  });
});

/**
 * A place's plaque stands for a few seconds after arriving, clear of the frame as it stood
 * when the plaque went up. A side panel opened in that time was not counted: on a phone the
 * plaque lay over the lower gestures until it faded.
 */
test('Tab goes from a side panel’s tab straight into the panel, and on to what follows the tab', async ({
  page,
}) => {
  await ready(page);
  await dismiss(page);
  await settled(page);
  const tab = page.locator('.toolbar [data-action="emotes"]');
  const panel = page.getByRole('region', { name: 'Emotes' });
  const gestures = panel.getByRole('button');
  // What follows the Emotes tab in the page: the next tab along, whichever this screen shows.
  const following = await tab.evaluate((node) => {
    const stops = [...document.querySelectorAll<HTMLElement>('.toolbar button')].filter(
      (stop) => stop.getClientRects().length > 0,
    );
    return stops[stops.indexOf(node as HTMLElement) + 1]?.dataset.action ?? null;
  });
  expect(following).not.toBeNull();
  const after = page.locator(`.toolbar [data-action="${following}"]`);

  await tab.focus();
  await page.keyboard.press('Enter');
  await expect(panel).toBeVisible();
  await expect(tab).toBeFocused();
  // One press reaches the panel that just opened, not the other tabs, the quest and every name
  // in the world before it.
  await page.keyboard.press('Tab');
  await expect(gestures.first()).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(tab).toBeFocused();

  // From the panel's last gesture Tab carries on along the tabs, and comes back the same way.
  await gestures.last().focus();
  await page.keyboard.press('Tab');
  await expect(after).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(gestures.last()).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(gestures.nth(12)).toBeFocused();

  // Going on from the tabs right round the page to the tab again, the panel is not walked a
  // second time where the page wrote it.
  await after.focus();
  let walkedAgain = false;
  let round = false;
  for (let press = 0; press < 80 && !round; press++) {
    await page.keyboard.press('Tab');
    const at = await page.evaluate(() => {
      const active = document.activeElement as HTMLElement | null;
      return { inPanel: !!active?.closest('#emote-panel'), action: active?.dataset.action };
    });
    round = at.action === 'emotes';
    walkedAgain ||= at.inPanel;
  }
  expect(round).toBe(true);
  expect(walkedAgain).toBe(false);

  // Closed, the page's own order stands: Tab from the tab goes to the tab after it.
  await tab.focus();
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(tab).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(after).toBeFocused();
});

test('what is within reach rises above an open side panel clear of the camera’s buttons', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'The classic desktop frame');
  const state = importSave(
    await readFile('tests/fixtures/saves/v9-cove-berthed.json', 'utf8'),
  ).state;
  await page.setViewportSize({ width: 1100, height: 680 });
  await ready(page, state);
  await dismiss(page);
  await settled(page);
  const tray = page.locator('#action-tray');
  await expect(tray).toBeVisible();
  const panel = page.getByRole('region', { name: 'Emotes' });
  /** How far the tray lies over each piece beside it, and how tall the open panel stands. */
  const standing = () =>
    page.evaluate(() => {
      const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
      const tray = box('#action-tray');
      const over = (selector: string) => {
        const other = box(selector);
        return (
          Math.min(tray.right, other.right) - Math.max(tray.left, other.left) > 1 &&
          Math.min(tray.bottom, other.bottom) - Math.max(tray.top, other.top) > 1
        );
      };
      const side = document.querySelector<HTMLElement>('.emote-panel:not([hidden])');
      return {
        overMinimap: over('.minimap-wrap'),
        overCamera: over('.camera-controls'),
        overPanel: side ? over('.emote-panel:not([hidden])') : false,
        shown: getComputedStyle(document.querySelector('#action-tray')!).visibility,
        panel: side ? Math.round(side.getBoundingClientRect().height) : 0,
        gap: Math.round(tray.top - box('.camera-controls').bottom),
      };
    });
  for (const name of ['emotes', 'music', 'logout-panel']) {
    const tab = page.locator(`.toolbar [data-action="${name}"]`);
    await tab.click();
    await expect(tab).toHaveAttribute('aria-expanded', 'true');
    // The list of what is within reach is taller than the one-line action the frame allows
    // for: the panel gives up the difference, and the list keeps under the camera's buttons.
    await expect
      .poll(standing, name)
      .toMatchObject({ overMinimap: false, overCamera: false, overPanel: false, shown: 'visible' });
    const open = await standing();
    expect(open.panel, name).toBeLessThan(346);
    expect(open.panel, name).toBeGreaterThanOrEqual(170);
    expect(open.gap, name).toBeGreaterThanOrEqual(8);
    await tab.click();
    await expect(tab).toHaveAttribute('aria-expanded', 'false');
  }
  // Every gesture can still be reached in the shorter panel.
  await page.locator('.toolbar [data-action="emotes"]').click();
  const last = panel.getByRole('button', { name: 'No', exact: true });
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport({ ratio: 1 });
  await page.locator('.toolbar [data-action="emotes"]').click();
  // On a taller window there is room already, and the panel keeps its whole height.
  await page.setViewportSize({ width: 1100, height: 900 });
  await page.locator('.toolbar [data-action="emotes"]').click();
  await expect
    .poll(standing)
    .toMatchObject({ overMinimap: false, overCamera: false, overPanel: false, panel: 346 });
});

test('a side panel opened under the arrival plaque moves the plaque clear', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // The plaque lasts 4.6 seconds; held longer here, a slow runner still finds it standing.
  await page.addInitScript(() => {
    const real = window.setTimeout;
    window.setTimeout = ((handler: TimerHandler, delay?: number, ...rest: unknown[]) =>
      real(
        handler,
        delay === 3700 || delay === 4600 ? delay * 6 : delay,
        ...rest,
      )) as typeof setTimeout;
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Begin your journey', exact: true }).click();
  const plaque = page.locator('.chapter-card');
  await expect(plaque).toHaveCSS('opacity', '1');
  const lies = () =>
    page.evaluate(() => {
      const card = document.querySelector('.chapter-card');
      const inner = card?.querySelector('.chapter-card-inner')?.getBoundingClientRect();
      const panel = document.querySelector('#emote-panel')!.getBoundingClientRect();
      if (!card || !inner) return 'gone';
      // With nowhere clear to stand, the plaque yields and is not drawn.
      if (getComputedStyle(card).visibility === 'hidden') return 'yielded';
      return panel.width > 0 &&
        inner.left < panel.right &&
        inner.right > panel.left &&
        inner.top < panel.bottom &&
        inner.bottom > panel.top
        ? 'over the panel'
        : 'clear';
    });
  expect(await lies()).toBe('clear');
  await page.locator('.toolbar [data-action="emotes"]').click();
  await expect(page.getByRole('region', { name: 'Emotes' })).toBeVisible();
  await expect.poll(lies).toMatch(/^(clear|yielded)$/);
  // And it is still the plaque that was moved, not one that had already gone.
  await expect(plaque).toHaveCount(1);
});

/**
 * Work leaves the world in reach, gestures and all. Its panel lifted the answer to a gesture
 * across the feet of the Emotes panel's last row, on a small phone.
 */
test('a gesture’s answer over a piece of work stands inside the Emotes panel', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'on a desktop the panel hangs elsewhere');
  await page.setViewportSize({ width: 360, height: 740 });
  const save = await readFile('tests/fixtures/saves/v8-supply-on-the-road.json', 'utf8');
  await ready(page, importSave(save).state);
  await dismiss(page);
  await settled(page);
  await expect(page.locator('#toast')).toBeHidden({ timeout: 20_000 });
  await page
    .locator('[data-action="navigate"][data-value="rest-shade"]')
    .first()
    .evaluate((button: HTMLElement) => button.click());
  await expect(page.locator('.work-panel')).toBeVisible({ timeout: 20_000 });
  await page.locator('.toolbar [data-action="emotes"]').click();
  const panel = page.locator('#emote-panel');
  await panel.locator('[data-value="beckon"]').click();
  await expect(page.locator('#toast')).toContainText('Your hands are full.');
  await expect(panel.locator('#toast')).toBeVisible();
  // It goes back to its own place with the panel closed, and a tap there is the world's.
  await page.locator('.toolbar [data-action="emotes"]').click();
  await expect(panel).toBeHidden();
  await expect(panel.locator('#toast')).toHaveCount(0);
});

/**
 * A notice stands clear of the foot, and rises as the foot grows. Once it stood below an open
 * Emotes panel, a route's guidance coming up under it lifted it across the panel's last row.
 */
test('a notice that the growing foot lifts into the Emotes panel stands at its foot', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 620 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Saves & settings' }).click();
  await page.locator('[data-setting="textSize"]').selectOption('large');
  const save = await readFile('tests/fixtures/saves/v9-afloat-with-supply.json', 'utf8');
  await ready(page, importSave(save).state);
  await dismiss(page);
  await settled(page);
  await expect(page.locator('#toast')).toBeHidden({ timeout: 20_000 });
  await page.locator('.toolbar [data-action="emotes"]').click();
  const panel = page.locator('#emote-panel');
  // Holding the net and the bread, the traveler's hands are full for a clap.
  await panel.locator('[data-value="clap"]').click();
  await expect(page.locator('#toast')).toContainText('Your hands are full.');
  // A press on the map sets a route, and its guidance comes up at the foot.
  await page.locator('.minimap').click({ position: { x: 60, y: 60 } });
  await expect(page.locator('#travel-status')).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() => {
        const toast = document.querySelector<HTMLElement>('#toast')!;
        const side = document.querySelector('#emote-panel')!.getBoundingClientRect();
        const notice = toast.getBoundingClientRect();
        return {
          shown: !toast.hidden,
          taken: toast.parentElement?.id === 'emote-panel',
          // Lying across the panel's edge from outside it.
          across: toast.parentElement?.id !== 'emote-panel' && notice.top < side.bottom,
        };
      }),
    )
    .toEqual({ shown: true, taken: true, across: false });
});

/**
 * A laptop's window at twice its size is wide enough for the desktop's foot column and low enough
 * for the panel to reach it: the panel lay over the hints' help button, and what is within reach
 * stood over the quest card's last row in large text.
 */
test('in a low window the foot column stands clear beside the Emotes panel', async ({ page }) => {
  await page.setViewportSize({ width: 720, height: 450 });
  const save = await readFile('tests/fixtures/saves/v9-afloat-with-supply.json', 'utf8');
  await ready(page, importSave(save).state);
  await dismiss(page);
  await settled(page);
  const panel = page.locator('#emote-panel');
  for (const textSize of ['standard', 'large'])
    for (const [width, height] of [
      [700, 421],
      [720, 450],
      [853, 480],
    ] as const) {
      await page.setViewportSize({ width, height });
      await page.evaluate((size) => (document.documentElement.dataset.textSize = size), textSize);
      if (!(await panel.isVisible())) await page.locator('.toolbar [data-action="emotes"]').click();
      await expect(panel).toBeVisible();
      await expect(page.locator('#action-tray')).toBeVisible();
      await expect
        .poll(
          () =>
            page.evaluate(() => {
              const box = (name: string) => document.querySelector(name)!.getBoundingClientRect();
              const side = box('#emote-panel');
              const card = box('.quest-card');
              const tray = box('#action-tray');
              return {
                beside: tray.left >= 0 && box('.bottom-center').right <= side.left,
                underCard: tray.top >= card.bottom,
              };
            }),
          { message: `${width}×${height} ${textSize}` },
        )
        .toEqual({ beside: true, underCard: true });
    }
  // With the panel put away the hints and their help button are back.
  await page.locator('.toolbar [data-action="emotes"]').click();
  await expect(page.locator('.control-hints')).toBeVisible();
});

/**
 * So low a window counted the panel as part of the page's foot, and a notice wide enough to meet
 * it was lifted above it, across the menus.
 */
test('in a low window a notice keeps off the menus beside the Emotes panel', async ({ page }) => {
  await page.setViewportSize({ width: 720, height: 450 });
  const save = await readFile('tests/fixtures/saves/v6-living-capernaum.json', 'utf8');
  await ready(page, importSave(save).state);
  await dismiss(page);
  await settled(page);
  await expect(page.locator('#toast')).toBeHidden({ timeout: 20_000 });
  await page.locator('.toolbar [data-action="emotes"]').click();
  await expect(page.locator('#emote-panel')).toBeVisible();
  // Examining a neighbor is answered in a sentence or two.
  await page.locator('.world-label.person:visible').first().click({ button: 'right' });
  await page.getByRole('menuitem', { name: /^Examine/ }).click();
  const notice = page.locator('#toast');
  await expect(notice).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() => {
        const toast = document.querySelector<HTMLElement>('#toast')!;
        const rect = toast.getBoundingClientRect();
        const side = document.querySelector('#emote-panel')!.getBoundingClientRect();
        const bar = document.querySelector('.topbar')!.getBoundingClientRect();
        return {
          shown: !toast.hidden,
          underTheMenus: rect.top >= bar.bottom,
          besideOrWithin: toast.parentElement?.id === 'emote-panel' || rect.right <= side.left,
        };
      }),
    )
    .toEqual({ shown: true, underTheMenus: true, besideOrWithin: true });
});

/** Five rows were 33 pixels taller than the frame at 1280 × 631, and "Yes" and "No" lay below it. */
test('a small laptop’s Emotes panel shows every gesture', async ({ page, isMobile }) => {
  test.skip(isMobile, 'a phone has rows of its own');
  await page.setViewportSize({ width: 1280, height: 631 });
  await ready(page);
  await page.locator('.toolbar [data-action="emotes"]').click();
  const panel = page.locator('#emote-panel');
  for (const [width, height, columns] of [
    [1280, 560, 5],
    [1280, 628, 5],
    [1280, 629, 4],
    [1280, 631, 4],
    [1280, 687, 4],
    [1280, 688, 3],
    [1366, 599, 4],
    [1366, 600, 3],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(
        () =>
          panel.evaluate((node) => {
            const buttons = [...node.querySelectorAll<HTMLElement>('.emote-grid button')];
            return {
              hidden: Math.max(0, node.scrollHeight - node.clientHeight),
              columns: buttons.filter((button) => button.offsetTop === buttons[0]!.offsetTop)
                .length,
              least: Math.min(...buttons.map((button) => button.offsetHeight)) >= 44,
            };
          }),
        `${width} × ${height}`,
      )
      .toEqual({ hidden: 0, columns, least: true });
  }
});

// The list of what is within reach takes its height from the frame, and "Yes" and "No" ran 13px
// out of sight again at 1280×631.
test('a small laptop’s Emotes panel shows every gesture under a list of what is within reach', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'a desktop window');
  await page.setViewportSize({ width: 1280, height: 631 });
  await ready(
    page,
    importSave(await readFile('tests/fixtures/saves/v6-carrying-pouch.json', 'utf8')).state,
  );
  await dismiss(page);
  await page
    .locator('.toolbar')
    .getByRole('button', { name: /^Emotes/ })
    .click();
  const panel = page.locator('#emote-panel');
  await expect(page.locator('.bottom-center')).toContainText('Set the pouch back');
  for (const [width, height] of [
    [1280, 580],
    [1280, 620],
    [1280, 631],
    [1280, 660],
    [1100, 670],
    [1100, 700],
    [1280, 719],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(() => panel.evaluate((node) => node.scrollHeight - node.clientHeight), {
        message: `${width}×${height}`,
      })
      .toBeLessThanOrEqual(0);
  }
});

// Four things within reach beside the working landing: a list too tall to stand even over the
// smallest panel steps away, and the panel had shrunk to its least for a list out of sight.
test('a side panel keeps its height when the list above it is too tall to stand', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'The classic desktop frame');
  await page.setViewportSize({ width: 1280, height: 631 });
  await ready(
    page,
    importSave(await readFile('tests/fixtures/saves/v11-landing-observed.json', 'utf8')).state,
  );
  await dismiss(page);
  await expect(page.locator('#action-tray')).toBeVisible();
  const standing = (selector: string) =>
    page.evaluate((from) => {
      const camera = document.querySelector('.camera-controls')!.getBoundingClientRect(),
        nearby = document.querySelector('.nearby-action')!.getBoundingClientRect(),
        panel = document.querySelector<HTMLElement>(from)!;
      return {
        list: getComputedStyle(document.querySelector('#action-tray')!).visibility,
        height: panel.offsetHeight,
        clear:
          nearby.top - camera.bottom >= 8 && panel.getBoundingClientRect().top >= nearby.bottom,
      };
    }, selector);
  for (const [tab, panel] of [
    ['logout-panel', '.logout-panel'],
    ['emotes', '#emote-panel'],
    ['inventory', '#overlay > .panel'],
  ] as const) {
    await page.locator(`.toolbar [data-action="${tab}"]`).click();
    await expect
      .poll(() => standing(panel), tab)
      .toEqual({ list: 'hidden', height: 311, clear: true });
  }
});

// With a nearby action under the list as well there is height for three rows, whatever the window.
test('the gestures stand five to a row under a list and a nearby action', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'The classic desktop frame');
  await page.setViewportSize({ width: 1280, height: 631 });
  await ready(
    page,
    importSave(await readFile('tests/fixtures/saves/v6-interrupted-repair.json', 'utf8')).state,
  );
  await dismiss(page);
  await expect(page.locator('#action-tray')).toBeVisible();
  await expect(page.locator('.nearby-action')).toBeVisible();
  await page.locator('.toolbar [data-action="emotes"]').click();
  await expect
    .poll(() =>
      page.locator('#emote-panel').evaluate((node: HTMLElement) => ({
        hidden: Math.max(0, node.scrollHeight - node.clientHeight),
        squeezed: node.offsetHeight < 260,
      })),
    )
    .toEqual({ hidden: 0, squeezed: true });
});
