import { test, expect, type Page } from '@playwright/test';
import { dismiss, ready, settled, visit } from '../helpers/connection-browser';

/** A press as another keyboard sends it: the letter printed on the key, and where it sits. */
const send = (page: Page, type: 'keydown' | 'keyup', key: string, code: string) =>
  page.evaluate(
    ([kind, letter, place]) => {
      (document.activeElement ?? document.body).dispatchEvent(
        new KeyboardEvent(kind!, { bubbles: true, cancelable: true, key: letter, code: place }),
      );
    },
    [type, key, code],
  );

/**
 * The walking keys answered to the letter printed on them, so on a French keyboard the four
 * keys under the left hand (Z Q S D) walked back and right only, with forward on the bottom
 * row; a Russian or Greek keyboard, which prints no W at all, could not walk by key, open
 * the journal with J, or answer by number on a French digit row. They answer now to where
 * the keys sit.
 */
test('the walking cluster walks from the same four keys on other keyboards', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'A hardware keyboard');
  await ready(page);
  await dismiss(page);
  await page.locator('#game-canvas').focus();
  const player = page.locator('#minimap-player');
  const stands = () => player.getAttribute('transform');

  // French: W is printed on the bottom row, and is no walking key there.
  let before = await stands();
  await send(page, 'keydown', 'w', 'KeyZ');
  await page.waitForTimeout(500);
  await send(page, 'keyup', 'w', 'KeyZ');
  expect(await stands()).toBe(before);
  // The key above S, printed Z, walks.
  await send(page, 'keydown', 'z', 'KeyW');
  await expect.poll(stands).not.toBe(before);
  await send(page, 'keyup', 'z', 'KeyW');
  // Letting go stops the traveler: the key that went down is the key that came up.
  await page.waitForTimeout(400);
  before = await stands();
  await page.waitForTimeout(400);
  expect(await stands()).toBe(before);

  // Russian: Ы sits where S does.
  await send(page, 'keydown', 'ы', 'KeyS');
  await expect.poll(stands).not.toBe(before);
  await send(page, 'keyup', 'ы', 'KeyS');

  // The lettered shortcuts follow the letter, or the place where no Latin letter is printed.
  await send(page, 'keydown', 'о', 'KeyJ');
  await expect(page.getByRole('dialog', { name: /journal/i })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // French M is beside L; the key where M sits elsewhere types a comma and opens nothing.
  await send(page, 'keydown', ',', 'KeyM');
  await page.waitForTimeout(300);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await send(page, 'keydown', 'm', 'Semicolon');
  await expect(page.locator('#overlay .map-destinations')).toBeVisible();
});

test('a French digit row answers a neighbor by number', async ({ page, isMobile }) => {
  test.skip(isMobile, 'A hardware keyboard');
  await ready(page);
  await visit(page, 'simon');
  await settled(page);
  const speech = page.getByRole('dialog');
  const said = await speech.innerText();
  // The first key of the digit row types & there, unshifted.
  await send(page, 'keydown', '&', 'Digit1');
  await expect
    .poll(
      async () =>
        (await page.getByRole('dialog').count()) === 0 || (await speech.innerText()) !== said,
    )
    .toBe(true);
});

test('the hints name the walking keys as a French keyboard prints them', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'A hardware keyboard');
  await page.addInitScript(() => {
    const french = new Map(
      Object.entries({
        KeyW: 'z',
        KeyA: 'q',
        KeyS: 's',
        KeyD: 'd',
        KeyQ: 'a',
        KeyE: 'e',
        KeyR: 'r',
      }),
    );
    Object.defineProperty(navigator, 'keyboard', {
      configurable: true,
      value: { getLayoutMap: () => Promise.resolve(french) },
    });
  });
  await ready(page);
  await dismiss(page);
  await expect(page.locator('.control-hints kbd')).toHaveText(['Z', 'Q', 'S', 'D']);
  await expect(page.locator('#game-canvas')).toHaveAttribute(
    'aria-label',
    /use Z, Q, S, D or arrow keys/,
  );
  // E sits where it does on an English keyboard, and the help names A where Q is.
  await page.keyboard.press('?');
  const help = page.getByRole('dialog');
  await expect(help).toContainText('Z Q S D / arrow keys');
  await expect(help).toContainText('A / rotate buttons');
});

test('an English keyboard, or a browser that does not say, keeps W A S D', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'A hardware keyboard');
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'keyboard', { configurable: true, value: undefined });
  });
  await ready(page);
  await dismiss(page);
  await expect(page.locator('.control-hints kbd')).toHaveText(['W', 'A', 'S', 'D']);
  await expect(page.locator('#game-canvas')).toHaveAttribute(
    'aria-label',
    /use W, A, S, D or arrow keys/,
  );
});
