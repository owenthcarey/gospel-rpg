import { expect, type Locator, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { makeSave, parseSave } from '../../src/persistence/schema';
import type { GameState } from '../../src/game/types';
import { displayRegion } from '../../src/game/connection/accounts';
import { gatewayAsks } from '../../src/game/connection/routes';

export async function dismiss(page: Page) {
  const button = page.getByRole('button', { name: 'Close menu', exact: true });
  if (await button.isVisible()) await button.click();
}
/**
 * What Examine read. The classic desktop frame shows it in the chatbox alone, as the classic
 * game does; a phone, whose chat is folded away, shows it as a notice.
 */
export async function examined(page: Page, text: string) {
  const framed = await page.evaluate(
    () => matchMedia('(min-width: 1001px) and (min-height: 560px) and (pointer: fine)').matches,
  );
  if (!framed) return expect(page.locator('#toast')).toContainText(text);
  await expect(page.locator('.chat-log li').last()).toContainText(text);
  await expect(page.locator('#toast:not([hidden])').filter({ hasText: text })).toHaveCount(0);
  await expect(page.getByRole('status').filter({ hasText: text })).toHaveCount(1);
}
/**
 * A world label's box once the camera has stopped carrying it: after a passage the view can
 * still be easing toward the traveler, and a press aimed where the label was misses it.
 */
export async function restingBox(page: Page, label: Locator) {
  let box: Awaited<ReturnType<Locator['boundingBox']>> = null;
  await expect
    .poll(async () => {
      const first = await label.boundingBox();
      await page.waitForTimeout(150);
      box = await label.boundingBox();
      return !!first && !!box && Math.abs(first.x - box.x) < 0.5 && Math.abs(first.y - box.y) < 0.5;
    })
    .toBe(true);
  return box!;
}
export async function settled(page: Page) {
  await expect(page.locator('#ui')).toHaveAttribute('data-action-pending', 'false');
}
export async function ready(page: Page, state?: GameState) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Saves & settings' }).click();
  await page.locator('[data-setting="quality"]').selectOption('low');
  if (state) await importState(page, state);
  else {
    await dismiss(page);
    await page.getByRole('button', { name: 'Begin your journey', exact: true }).click();
    await settled(page);
  }
}
export async function importState(page: Page, state: GameState) {
  await page.locator('#import-save').setInputFiles({
    name: 'connected-journey.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(makeSave(state))),
  });
  await expect(page.locator('#game-canvas')).toHaveAttribute('data-region', displayRegion(state));
  await settled(page);
}
export async function visit(page: Page, id: string) {
  await dismiss(page);
  await page.locator('.toolbar [data-action="map"]').click();
  await page.locator(`.map-destinations [data-value="${id}"]`).click();
  await expect(page.getByRole('dialog')).toBeVisible({ timeout: 60_000 });
  await settled(page);
}
export async function act(page: Page, type: string, value?: string) {
  await page
    .locator(`#overlay [data-action="${type}"]${value ? `[data-value="${value}"]` : ''}`)
    .click();
  await settled(page);
}
/** Answers a conversation; an answer the traveler says aloud is carried on past its own page. */
export async function choice(page: Page, label: string) {
  await page.getByRole('button', { name: new RegExp(label) }).click();
  await settled(page);
  await answered(page);
}
/** Continues past the traveler's spoken answer, if one is showing. */
export async function answered(page: Page) {
  const spoken = page.locator('.dialogue-box.traveler-speaks');
  const shown = await spoken
    .waitFor({ state: 'visible', timeout: 600 })
    .then(() => true)
    .catch(() => false);
  if (shown) {
    await spoken.getByRole('button', { name: /here to continue/ }).click();
    await expect(spoken).toBeHidden();
    await settled(page);
  }
}
/**
 * Carry a route on past a gate. One that asks, such as a boat, is answered; an ordinary door or
 * road the route walks through by itself.
 */
export async function onward(page: Page, s: GameState, gate: string) {
  if (!gatewayAsks(s, gate)) return;
  const asks = page.locator(`#overlay [data-action="journey"][data-value="${gate}"]`);
  await expect(asks).toBeVisible({ timeout: 60_000 });
  await act(page, 'journey', gate);
}
/**
 * Pass a gate a route is already walking to: answer it if it asks, as a boat or a walk in
 * company does, or wait while an ordinary door or road is walked through.
 */
export async function through(page: Page, id: string, region: string) {
  const asks = page.locator(`#overlay [data-action="journey"][data-value="${id}"]`);
  await expect(page.locator(`#game-canvas[data-region="${region}"]`).or(asks)).toBeVisible({
    timeout: 60_000,
  });
  if (await asks.isVisible()) await act(page, 'journey', id);
  await expect(page.locator('#game-canvas')).toHaveAttribute('data-region', region);
  await settled(page);
}
/** Travel to a door, road or boat from the map, and through it. */
export async function passage(page: Page, id: string, region: string) {
  await dismiss(page);
  await page.locator('.toolbar [data-action="map"]').click();
  await page.locator(`.map-destinations [data-value="${id}"]`).click();
  await through(page, id, region);
}
export async function exported(page: Page) {
  await dismiss(page);
  await page.getByRole('button', { name: 'Settings and saves' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  return parseSave(JSON.parse(await readFile((await (await download).path())!, 'utf8'))).state;
}
export async function journal(page: Page) {
  await dismiss(page);
  await page.locator('.toolbar [data-action="journal"]').click();
  await page.getByRole('button', { name: 'Stories', exact: true }).click();
}
export async function library(page: Page) {
  await journal(page);
  await act(page, 'replay-library');
}
export async function readAccount(page: Page, checkpoints: readonly string[]) {
  for (const id of checkpoints) {
    await expect(page.locator('#game-canvas')).toHaveAttribute('data-checkpoint', id);
    await page.locator('.scene-continue').click();
    await expect(page.locator('#game-canvas')).not.toHaveAttribute('data-checkpoint', id);
    await settled(page);
  }
}

/** Measure computed text against its composited CSS surface, including translucent buttons. */
export async function readableContrast(page: Page, selector: string): Promise<number> {
  let ratio = NaN;
  await expect
    .poll(
      async () => {
        // Query and read in one browser task so a tray refresh cannot detach a captured handle.
        ratio = await page.locator(selector).evaluateAll((elements) => {
          const element = elements[0];
          if (!element?.isConnected) return NaN;
          const rgba = (color: string): number[] | undefined => {
            const channels = color
              .match(/^rgba?\(([\d.\s,/]+)\)$/)?.[1]
              ?.match(/[\d.]+/g)
              ?.map(Number);
            return channels && [3, 4].includes(channels.length) && channels.every(Number.isFinite)
              ? channels
              : undefined;
          };
          const layers: number[][] = [];
          for (let node: Element | null = element; node; node = node.parentElement) {
            const color = rgba(getComputedStyle(node).backgroundColor);
            if (!color) return NaN;
            layers.push(color);
            if ((color[3] ?? 1) === 1) break;
          }
          let background = [255, 255, 255];
          for (const color of layers.reverse()) {
            const alpha = color[3] ?? 1;
            background = background.map((v, i) => color[i]! * alpha + v * (1 - alpha));
          }
          const foreground = rgba(getComputedStyle(element).color);
          if (!foreground || !element.isConnected) return NaN;
          const luminance = (color: number[]) =>
            color
              .slice(0, 3)
              .map((v) => v / 255)
              .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
              .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i]!, 0);
          const a = luminance(foreground);
          const b = luminance(background);
          return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        });
        return ratio;
      },
      { message: selector + ' text contrast' },
    )
    .toBeGreaterThanOrEqual(4.5);
  return ratio;
}

/**
 * A slot's Save or Load that would lose a journey asks first, in place: press it, let the
 * question stand a moment (two presses run together are taken for a slip), and press again.
 */
export async function pressTwice(button: Locator) {
  await button.click();
  await expect(button).toHaveClass(/is-armed/);
  await button.page().waitForTimeout(450);
  await button.click();
}

/**
 * A notice is up for five seconds or so, less than a slow machine takes to look at it twice. With
 * this said before the page is opened, each stays until something puts it away.
 */
export async function holdNotices(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const later = window.setTimeout.bind(window);
    window.setTimeout = ((run: TimerHandler, wait = 0, ...rest: unknown[]) =>
      later(run, wait >= 4800 && wait < 30_000 ? 300_000 : wait, ...rest)) as typeof setTimeout;
  });
}
