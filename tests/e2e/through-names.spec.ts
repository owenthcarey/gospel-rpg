import { test, expect, type Page } from '@playwright/test';
import { dismiss, ready, settled } from '../helpers/connection-browser';

/**
 * The names of people and places float over the world as buttons, and each took what was meant for
 * the camera: resting on a name, the wheel did not zoom and a drag of the middle button did not
 * turn, and on a phone two fingers did nothing if either had landed on a name.
 */
const middle = (page: Page, id: string) =>
  page.evaluate((value) => {
    const name = document.querySelector<HTMLElement>(`.world-label[data-value="${value}"]`)!;
    const box = name.getBoundingClientRect();
    const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    return { ...at, onName: name.contains(document.elementFromPoint(at.x, at.y)) };
  }, id);
/** How far apart two named people stand on the screen: it grows as the camera draws in. */
const span = async (page: Page) => {
  const [a, b] = [await middle(page, 'simon'), await middle(page, 'miriam')];
  return Math.hypot(a.x - b.x, a.y - b.y);
};
const bearing = (page: Page) =>
  page
    .locator('.minimap-wrap')
    .evaluate((map) => parseFloat((map as HTMLElement).style.getPropertyValue('--map-bearing')));

test('the wheel and a middle drag reach the camera through a name', async ({ page, isMobile }) => {
  test.skip(isMobile, 'a mouse');
  await ready(page);
  await dismiss(page);
  await settled(page);
  const name = await middle(page, 'simon');
  expect(name.onName).toBe(true);
  const wide = await span(page);
  await page.mouse.move(name.x, name.y);
  for (let i = 0; i < 3; i++) await page.mouse.wheel(0, -240);
  await expect.poll(async () => (await span(page)) / wide).toBeGreaterThan(1.1);

  await page.waitForTimeout(700);
  const held = await middle(page, 'simon');
  expect(held.onName).toBe(true);
  const before = await bearing(page);
  await page.mouse.move(held.x, held.y);
  await page.mouse.down({ button: 'middle' });
  await page.mouse.move(held.x + 150, held.y, { steps: 8 });
  await page.mouse.up({ button: 'middle' });
  await expect.poll(async () => Math.abs((await bearing(page)) - before)).toBeGreaterThan(5);
  // The name itself was not pressed: nobody is walked to or spoken with.
  await expect(page.locator('#overlay .panel')).toHaveCount(0);
});

/** The help teaches right-drag to look, and begun on a name it did nothing. */
test('a right drag turns the camera from a name, and a right-click opens its menu', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'a mouse');
  await ready(page);
  await dismiss(page);
  await settled(page);
  const menu = page.getByRole('menu', { name: 'Choose Option' });
  const name = await middle(page, 'simon');
  expect(name.onName).toBe(true);
  const before = await bearing(page);
  await page.mouse.move(name.x, name.y);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(name.x + 150, name.y, { steps: 8 });
  await page.mouse.up({ button: 'right' });
  await expect.poll(async () => Math.abs((await bearing(page)) - before)).toBeGreaterThan(5);
  await expect(menu).toBeHidden();

  await page.waitForTimeout(700);
  const still = await middle(page, 'simon');
  expect(still.onName).toBe(true);
  const turned = await bearing(page);
  await page.mouse.click(still.x, still.y, { button: 'right' });
  await expect(menu).toBeVisible();
  await expect(menu).toContainText('Simon');
  expect(await bearing(page)).toBeCloseTo(turned, 1);
});

test('two fingers move the camera with one of them on a name', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile-chromium', 'touches sent through Chromium');
  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await ready(page);
  await dismiss(page);
  await settled(page);
  for (const first of ['name', 'ground']) {
    const name = await middle(page, 'simon');
    expect(name.onName).toBe(true);
    const ground = { x: name.x - 60, y: name.y + 60 };
    const from = first === 'name' ? [name, ground] : [ground, name];
    const fingers = (out: number) =>
      from.map((point, id) => {
        const way = point === name ? 1 : -1;
        return { id, x: point.x + way * out, y: point.y - way * out };
      });
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: typeof from) =>
      session.send('Input.dispatchTouchEvent', { type, touchPoints });
    const wide = await span(page);
    await send('touchStart', fingers(0).slice(0, 1) as typeof from);
    await send('touchStart', fingers(0) as typeof from);
    // Drawn together, so that both names stay in sight as the camera draws back.
    for (const step of [-4, -8, -12, -16, -20])
      await send('touchMove', fingers(step) as typeof from);
    await send('touchEnd', []);
    await expect.poll(async () => (await span(page)) / wide, first).toBeLessThan(0.97);
    await expect(page.locator('#overlay .panel')).toHaveCount(0);
    await page.waitForTimeout(700);
  }
  await session.detach();
});
