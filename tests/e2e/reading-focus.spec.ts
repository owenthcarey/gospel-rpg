import { expect, test, type Page } from '@playwright/test';
import { writeFile, readFile } from 'node:fs/promises';
import { ready, exported, settled, dismiss } from '../helpers/connection-browser';
import { action, at, completedEpisode } from '../helpers/campaign';
import { harborAction, preparedHarbor } from '../helpers/harbor';
import { lakeAt, stormAftermath } from '../helpers/lake';
import { completedRoof } from '../helpers/road';
import { preparedSpring } from '../helpers/galilee';
import { parseSave } from '../../src/persistence/schema';

async function selectedBounds(page: Page) {
  return page.locator('.panel').evaluate((panel) => {
    const active = document.activeElement as HTMLElement;
    const control = active.closest<HTMLElement>('.audio-control,.import-button') ?? active;
    const body = panel.querySelector<HTMLElement>('.panel-body')!;
    const surface = body.contains(active) ? body : panel;
    const rect = control.getBoundingClientRect();
    const bounds = surface.getBoundingClientRect();
    const clipping =
      surface === body
        ? {
            top: bounds.top + body.clientTop,
            bottom: bounds.top + body.clientTop + body.clientHeight,
            left: bounds.left + body.clientLeft,
            right: bounds.left + body.clientLeft + body.clientWidth,
          }
        : { top: bounds.top, bottom: bounds.bottom, left: bounds.left, right: bounds.right };
    const visible =
      panel.contains(active) &&
      rect.height > 0 &&
      rect.width > 0 &&
      rect.top >= clipping.top + 5 &&
      rect.bottom <= clipping.bottom - 5 &&
      rect.left >= clipping.left + 5 &&
      rect.right <= clipping.right - 5 &&
      rect.top >= 0 &&
      rect.bottom <= innerHeight &&
      rect.left >= 0 &&
      rect.right <= innerWidth;
    const notice = document.querySelector<HTMLElement>('#toast')!;
    return {
      visible,
      control: active.id || active.dataset.action || active.dataset.setting,
      bounds: { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right },
      clipping,
      scrollTop: body.scrollTop,
      noticeVisible: !notice.hidden && notice.offsetHeight > 0,
    };
  });
}

test('reading menus retain selected controls, complete volume values and focus rings through rotation', async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await ready(page);
  await expect(page.locator('.chapter-card')).toHaveCount(0);
  const before = await exported(page);
  await expect(page.locator('#toast')).toBeHidden({ timeout: 10_000 });
  await page.locator('[data-setting="textSize"]').selectOption('large');
  const layouts = [
    { width: 568, height: 320 },
    { width: 844, height: 300 },
    { width: 607, height: 740 },
    { width: 320, height: 568 },
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
  ];
  const volumes = [
    { selector: '#audio-volume', value: '0.35', percentage: '35%' },
    { selector: '#audio-musicVolume', value: '0.7', percentage: '70%' },
    { selector: '#audio-ambienceVolume', value: '0.5', percentage: '50%' },
    { selector: '#audio-effectsVolume', value: '0.65', percentage: '65%' },
  ];
  const controls = [
    ...volumes.map(({ selector }) => selector),
    '[data-setting="quality"]',
    '#import-save',
    '[data-action="export"]',
    '.panel-header [data-action="close"]',
    '.panel-footer [data-action="close"]',
  ];
  const report = [];
  for (const selector of controls) {
    await page.setViewportSize({ width: 390, height: 844 });
    const control = page.locator('#overlay').locator(selector);
    await control.focus();
    await expect(control).toBeFocused();
    for (const layout of layouts) {
      await page.setViewportSize(layout);
      const first = await selectedBounds(page);
      await writeFile(
        info.outputPath('latest-rotation.json'),
        JSON.stringify({ selector, layout, ...first }, null, 2),
      );
      await expect.poll(async () => (await selectedBounds(page)).visible).toBe(true);
      await expect(control).toBeFocused();
      report.push({ selector, layout, ...(await selectedBounds(page)) });
      if (selector === '#audio-volume' && layout.height <= 320)
        await page.screenshot({
          path: info.outputPath(`selected-volume-${layout.width}x${layout.height}.png`),
          scale: 'css',
        });
    }
  }

  // A temporary notice must also leave each selected slider, its value and ring visible.
  const exportButton = page.getByRole('button', { name: 'Export', exact: true });
  for (const { selector, value, percentage } of volumes) {
    const volume = page.locator(selector);
    for (const layout of layouts.filter((value) => value.height <= 320)) {
      await page.setViewportSize({ width: 390, height: 844 });
      const download = page.waitForEvent('download');
      await exportButton.focus();
      await exportButton.press('Enter');
      await settled(page);
      const state = parseSave(
        JSON.parse(await readFile((await (await download).path())!, 'utf8')),
      ).state;
      expect({ ...state, playTime: before.playTime }).toEqual(before);
      await volume.focus();
      await page.setViewportSize(layout);
      await writeFile(
        info.outputPath('latest-notice-rotation.json'),
        JSON.stringify({ selector, layout, ...(await selectedBounds(page)) }, null, 2),
      );
      await expect
        .poll(async () => {
          const current = await selectedBounds(page);
          return current.visible && current.noticeVisible;
        })
        .toBe(true);
      await expect(volume).toBeFocused();
      await expect(volume).toHaveValue(value);
      await expect(volume).toHaveAttribute('aria-valuetext', percentage);
      report.push({
        selector,
        layout,
        withNotice: true,
        ...(await selectedBounds(page)),
      });
      // Native Tab must reveal the whole value/control after the rotation has already settled.
      await page.locator('.panel-header [data-action="close"]').focus();
      await page.keyboard.press('Tab');
      for (let index = 0; index <= volumes.findIndex((item) => item.selector === selector); index++)
        await page.keyboard.press('Tab');
      await expect(volume).toBeFocused();
      await writeFile(
        info.outputPath('latest-keyboard-selection.json'),
        JSON.stringify({ selector, layout, ...(await selectedBounds(page)) }, null, 2),
      );
      await expect
        .poll(async () => {
          const current = await selectedBounds(page);
          return current.visible && current.noticeVisible;
        })
        .toBe(true);
      await page.keyboard.press('Tab');
      await page.keyboard.press('Shift+Tab');
      await expect(volume).toBeFocused();
      await expect
        .poll(async () => {
          const current = await selectedBounds(page);
          return current.visible && current.noticeVisible;
        })
        .toBe(true);
      report.push({
        selector,
        layout,
        withNotice: true,
        keyboardSelection: true,
        ...(await selectedBounds(page)),
      });
      await page.screenshot({
        path: info.outputPath(
          `selected-${selector.slice(1)}-notice-${layout.width}x${layout.height}.png`,
        ),
        scale: 'css',
      });
    }
  }
  await expect(page.locator('[data-setting="quality"]')).toHaveValue('low');
  await expect(page.locator('[data-setting="textSize"]')).toHaveValue('large');
  const after = await exported(page);
  expect({ ...after, playTime: before.playTime }).toEqual(before);
  await dismiss(page);
  const opener = page.getByRole('button', { name: 'Settings and saves', exact: true });
  await expect(opener).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Close menu', exact: true })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(opener).toBeFocused();
  expect(errors).toEqual([]);
  await writeFile(info.outputPath('reading-rotation.json'), JSON.stringify(report, null, 2));
});

test('a place opens on its first answer, and on Close where the answer is out of view', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1366, height: 768 });
  await ready(page, lakeAt(stormAftermath(), 'cove-shore'));
  await dismiss(page);
  await settled(page);
  await page.locator('#game-canvas').focus();
  await page.keyboard.press('e');
  const answer = page.getByRole('button', { name: 'Remember the landing', exact: true });
  const close = page.getByRole('button', { name: 'Close menu', exact: true });
  await expect(answer).toBeFocused();
  // What a finished answer gives way to waits to be chosen: a held or second Enter takes nothing.
  await page.keyboard.press('Enter');
  await expect(answer).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Notice the inward landing' })).toBeVisible();
  await expect(close).toBeFocused();
  await page.keyboard.press('Escape');

  await page.setViewportSize({ width: 844, height: 390 });
  await ready(page, lakeAt(stormAftermath(), 'cove-shore'));
  await dismiss(page);
  await settled(page);
  await page.locator('#game-canvas').focus();
  await page.keyboard.press('e');
  await expect(answer).toBeAttached();
  await expect(close).toBeFocused();
});

test('a place with nothing more to say or offer gives the world back after its answer', async ({
  page,
}) => {
  test.setTimeout(90_000);
  const open = async (state: Parameters<typeof ready>[1]) => {
    await ready(page, state);
    await dismiss(page);
    await settled(page);
    await page.locator('#game-canvas').focus();
    await page.keyboard.press('e');
  };
  await open(lakeAt(stormAftermath(), 'cove-lookout'));
  await page.getByRole('button', { name: 'Spend a quiet moment here', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('#game-canvas')).toBeFocused();
  await expect(page.locator('.chat-log li').last()).toContainText('Your lake memory');

  // A clue says something new once it is remembered, and stays to be read.
  await open(at(action(completedRoof(), 'life-thread-accept'), 'thread-clue'));
  await page.getByRole('button', { name: 'Remember the blue thread', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('You have remembered its color.');
});

test('work beside the road opens on its first answer, and turns a section by Enter alone', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1366, height: 768 });
  await ready(page, at(preparedSpring(), 'channel-entry'));
  await dismiss(page);
  await settled(page);
  await page.locator('#game-canvas').focus();
  await page.keyboard.press('e');
  const turn = page.getByRole('button', { name: 'Turn this section clockwise', exact: true });
  await expect(turn).toBeFocused();
  // The same section can be turned again and again without reaching for it.
  await page.keyboard.press('Enter');
  await expect(page.locator('.work-panel')).toBeVisible();
  await expect(turn).toBeFocused();
  // With hands full the answer cannot be given, and the keyboard keeps to Close.
  const holding = at(preparedSpring(), 'channel-entry');
  holding.campaign.carrying = 'channel-scoop';
  await page.keyboard.press('Escape');
  await ready(page, holding);
  await dismiss(page);
  await settled(page);
  await page.locator('#game-canvas').focus();
  await page.keyboard.press('e');
  await expect(turn).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Close menu', exact: true })).toBeFocused();
});

test('work that moves its own object out of reach hands the keyboard back to the world', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1366, height: 768 });
  await ready(page, harborAction(preparedHarbor(completedEpisode()), 'clear'));
  await dismiss(page);
  await settled(page);
  // The button that opens the window leaves the tray once the plank is laid.
  await page.getByRole('button', { name: 'More actions at the crossing plank' }).focus();
  await page.keyboard.press('Enter');
  const place = page
    .locator('.work-panel')
    .getByRole('button', { name: 'Place the plank at the north crossing', exact: true });
  await expect(place).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.work-panel')).toHaveCount(0);
  await expect(page.locator('#game-canvas')).toBeFocused();
});

test('an Enter still held from opening a window does not go on to answer in it', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1366, height: 768 });
  const held = async () => {
    await page.keyboard.down('Enter');
    // A second key-down with no key-up between is what a held key sends.
    for (let i = 0; i < 12; i++) {
      await page.waitForTimeout(80);
      await page.keyboard.down('Enter');
    }
    await page.keyboard.up('Enter');
  };
  await ready(page, harborAction(preparedHarbor(completedEpisode()), 'clear'));
  await dismiss(page);
  await settled(page);
  await page.getByRole('button', { name: 'More actions at the crossing plank' }).focus();
  // On a slow machine the key repeats before the window is up: it pressed the button in the tray
  // eight times over, and the window opened with the keyboard on nothing.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  await held();
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const place = page
    .locator('.work-panel')
    .getByRole('button', { name: 'Place the plank at the north crossing', exact: true });
  await expect(place).toBeFocused();
  expect((await exported(page)).harbor.plank).toBe('rack');
});
