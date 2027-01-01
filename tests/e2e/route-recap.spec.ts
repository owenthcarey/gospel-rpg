import { expect, test, type Page } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { parseSave } from '../../src/persistence/schema';
import { completedJourney, homeAt } from '../helpers/connection';
import { ready, settled, exported, journal, act, dismiss } from '../helpers/connection-browser';

async function savedRouteRecap(page: Page) {
  const before = await exported(page);
  await journal(page);
  await act(page, 'recap');
  await expect(page.locator('.panel')).toHaveCSS('opacity', '1');
  return before;
}

test('an unavailable saved route stays explained and cancellable without offering a dead Resume action', async ({
  page,
  isMobile,
}, info) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 568 });
  const state = completedJourney();
  state.connection.route = { target: 'simon' };
  await ready(page, state);
  await page.reload();
  const welcome = page.locator('.welcome-recap');
  await welcome.locator('summary').click();
  await expect(welcome).toContainText(
    'Saved route: Simon. This destination is no longer available.',
  );
  await expect(welcome).not.toContainText('Resume it after continuing.');
  await expect(welcome.locator('[data-action]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Continue your journey', exact: true }).click();
  await settled(page);
  const before = await savedRouteRecap(page);
  const recap = page.locator('.journey-recap');
  const resume = recap.getByRole('button', { name: 'Resume route', exact: true });
  const cancel = recap.getByRole('button', { name: 'Cancel route', exact: true });
  await expect(recap).toContainText('Simon');
  await expect(recap).toContainText('This destination is no longer available.');
  await expect(resume).toBeDisabled();
  await expect(cancel).toBeEnabled();
  await expect(page.locator('#travel-status [data-action="route-resume"]')).toBeDisabled();
  const panel = (await page.locator('.panel').elementHandle())!;
  try {
    await resume.scrollIntoViewIfNeeded();
    const bounds = (await resume.boundingBox())!;
    const point = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
    // Use native pointer input: a disabled control must leave the reading menu intact.
    if (isMobile) await page.touchscreen.tap(point.x, point.y);
    else await page.mouse.click(point.x, point.y);
    await settled(page);
    expect(await panel.evaluate((element) => element.isConnected)).toBe(true);
    await expect(recap).toBeVisible();
    await expect(resume).toBeDisabled();
    // Keyboard navigation skips Resume and still reaches the explicit way out.
    await page.getByRole('button', { name: 'Close menu', exact: true }).focus();
    await page.keyboard.press('Tab');
    await expect(cancel).toBeFocused();
    await expect(cancel).toBeInViewport({ ratio: 1 });
    await page.screenshot({
      path: info.outputPath('unavailable-route-controls.png'),
      scale: 'css',
    });
    await cancel.press('Enter');
    await settled(page);
    await expect(recap).toBeVisible();
    await expect(recap).not.toContainText('Your saved route');
    const after = await exported(page);
    expect({ ...after, playTime: before.playTime }).toEqual({
      ...before,
      connection: { ...before.connection, route: null },
    });
    await writeFile(
      info.outputPath('unavailable-route-cancellation.json'),
      JSON.stringify({ before, after }, null, 2),
    );
  } finally {
    await panel.dispose();
  }
});

test('an available saved route still resumes to its encounter and preserves earned progress', async ({
  page,
}, info) => {
  const state = homeAt(completedJourney(), 'table');
  state.connection.route = { target: 'home-table' };
  await ready(page, state);
  const before = await savedRouteRecap(page);
  const resume = page.locator('.journey-recap [data-action="route-resume"]');
  await expect(resume).toBeEnabled();
  await resume.focus();
  await resume.press('Enter');
  await expect(page.getByRole('heading', { name: 'Hannah', exact: true })).toBeVisible();
  await expect(page.locator('.home-encounter')).toContainText('A shared table');
  await settled(page);
  await expect(page.locator('#game-canvas')).toHaveAttribute('data-region', 'bakehouse');
  const after = await exported(page);
  expect({ ...after, playTime: before.playTime }).toEqual({
    ...before,
    connection: { ...before.connection, route: null },
  });
  await writeFile(
    info.outputPath('available-route-resumed.json'),
    JSON.stringify({ before, after }, null, 2),
  );
});

/**
 * On a tablet the saved route's box had room for its words and one answer: Resume route stood at
 * their side and Cancel route dropped to a row of its own beneath, in the middle of the box.
 */
test('a saved route’s two answers stand together in its box', async ({ page }) => {
  const state = parseSave(
    JSON.parse(await readFile('tests/fixtures/saves/v10-saved-route.json', 'utf8')),
  ).state;
  await ready(page, state);
  await dismiss(page);
  await settled(page);
  const box = page.locator('#travel-status');
  for (const size of [
    { width: 390, height: 844 },
    { width: 768, height: 1024 },
    { width: 820, height: 1180 },
    { width: 1100, height: 500 },
    { width: 1280, height: 720 },
  ]) {
    await page.setViewportSize(size);
    await expect(box.getByRole('button')).toHaveText(['Resume route', 'Cancel route']);
    await expect
      .poll(
        () =>
          box.evaluate((node) => {
            const [resume, cancel] = [
              ...node.querySelectorAll<HTMLElement>('button:not([hidden])'),
            ].map((button) => button.getBoundingClientRect());
            const words = node.querySelector<HTMLElement>('.travel-guidance')!;
            return {
              level: Math.abs(resume!.top - cancel!.top) < 1,
              apart: cancel!.left - resume!.right > 0,
              read: words.scrollWidth <= words.clientWidth + 1,
            };
          }),
        { message: `${size.width}×${size.height}` },
      )
      .toEqual({ level: true, apart: true, read: true });
  }
});

/** Broken over two lines, "The scoop rack" had "· It is close by." under it. */
test('no line of a saved route begins with the dot between its parts', async ({
  page,
  isMobile,
}) => {
  const state = parseSave(
    JSON.parse(await readFile('tests/fixtures/saves/v8-channel-prepared.json', 'utf8')),
  ).state;
  await ready(page, {
    ...state,
    connection: { ...state.connection, route: { target: 'spring-tools' } },
  });
  await dismiss(page);
  await settled(page);
  const words = page.locator('#travel-status .travel-guidance');
  await expect(words).toHaveText('The scoop rack · It is close by.');
  const broken = [];
  for (const width of [1366, 1100, 1024, 820, 768, 480, 390, 360]) {
    await page.setViewportSize({ width, height: 800 });
    const line = await words.evaluate((node) => {
      const text = node.firstChild as Text;
      const at = text.data.indexOf('·');
      const top = (from: number) => {
        const range = document.createRange();
        range.setStart(text, from);
        range.setEnd(text, from + 1);
        return Math.round(range.getBoundingClientRect().top);
      };
      return {
        starts: top(at) > top(at - 2) + 4,
        wraps: top(text.length - 1) > top(0) + 4,
      };
    });
    expect(line.starts, `${width}px wide`).toBe(false);
    if (line.wraps) broken.push(width);
  }
  // By touch it does wrap at some of them, so the dot has been tried.
  if (isMobile) expect(broken.length).toBeGreaterThan(0);
});

/** On the lake the box offered "Resume route" and, beside it, "Cancel course". */
test('afloat a saved route’s two answers both speak of a course', async ({ page }) => {
  const state = parseSave(
    JSON.parse(await readFile('tests/fixtures/saves/v9-afloat.json', 'utf8')),
  ).state;
  await ready(page, {
    ...state,
    connection: { ...state.connection, route: { target: 'olive' } },
  });
  await dismiss(page);
  await settled(page);
  await expect(page.locator('#travel-status').getByRole('button')).toHaveText([
    'Resume course',
    'Cancel course',
  ]);
});
