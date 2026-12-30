import { test, expect } from '@playwright/test';
import { act, dismiss, library, ready } from '../helpers/connection-browser';
import { completedJourney } from '../helpers/connection';
import { newGame } from '../../src/game/types';

for (const size of [
  { width: 1440, height: 900 },
  { width: 390, height: 548 },
  { width: 320, height: 568 },
  { width: 568, height: 320 },
]) {
  test(`arrival plaque preserves clear HUD space at ${size.width}×${size.height}`, async ({
    page,
  }, info) => {
    await page.setViewportSize(size);
    await page.addInitScript(() => {
      const samples: { visible: boolean; overlaps: string[]; contained: boolean; live: string }[] =
        [];
      (window as unknown as { arrivalSamples: typeof samples }).arrivalSamples = samples;
      new MutationObserver((records) => {
        for (const record of records)
          for (const node of record.addedNodes) {
            if (!(node instanceof HTMLElement) || !node.classList.contains('chapter-card'))
              continue;
            const sample = () => {
              if (!node.isConnected) return;
              const plaque = node.querySelector('.chapter-card-inner')!.getBoundingClientRect();
              const visible = getComputedStyle(node).visibility !== 'hidden';
              const overlaps = [
                ...document.querySelectorAll<HTMLElement>(
                  '.topbar,.quest-card,.minimap-wrap,.bottom-center,.traveler-card,#toast,#scene-controls',
                ),
              ].flatMap((control) => {
                const box = control.getBoundingClientRect();
                return visible &&
                  box.width &&
                  box.height &&
                  getComputedStyle(control).visibility !== 'hidden' &&
                  box.left < plaque.right &&
                  box.right > plaque.left &&
                  box.top < plaque.bottom &&
                  box.bottom > plaque.top
                  ? [control.id || control.className]
                  : [];
              });
              samples.push({
                visible,
                overlaps,
                contained:
                  plaque.left >= 12 &&
                  plaque.right <= innerWidth - 12 &&
                  plaque.top >= 12 &&
                  plaque.bottom <= innerHeight - 12,
                live: document.querySelector('.chapter-card-live')?.textContent ?? '',
              });
              requestAnimationFrame(sample);
            };
            requestAnimationFrame(sample);
          }
      }).observe(document, { childList: true, subtree: true });
    });
    // The plaque lasts 4.6 seconds. Observe it while the native journey input
    // settles: a slow software renderer can finish ready() after its fade-out.
    const arrival = (async () => {
      await Promise.all([
        expect(page.locator('.chapter-card-live')).toContainText('Capernaum'),
        expect(page.locator('.chapter-card')).toHaveCSS('opacity', '1'),
      ]);
      await expect(page.locator('.veil')).toHaveCount(0);
      await page.screenshot({ path: info.outputPath('arrival-plaque.png') });
    })();
    await Promise.all([ready(page), arrival]);
    await expect(page.locator('.chapter-card')).toHaveCount(0);
    const samples = await page.evaluate(
      () =>
        (
          window as unknown as {
            arrivalSamples: {
              visible: boolean;
              overlaps: string[];
              contained: boolean;
              live: string;
            }[];
          }
        ).arrivalSamples,
    );
    expect(samples.length).toBeGreaterThan(1);
    // This short landscape has no centered gap between its three HUD columns.
    // The live location announcement remains available when the plaque yields.
    expect(samples.some((sample) => sample.visible)).toBe(size.width !== 568);
    expect(
      samples.filter((sample) => sample.visible && (!sample.contained || sample.overlaps.length)),
    ).toEqual([]);
    expect(samples.every((sample) => sample.live.includes('Capernaum'))).toBe(true);
    await page.screenshot({ path: info.outputPath('clear-arrival-world.png') });
    await expect(page.locator('#game-canvas')).toBeFocused();
    await expect(page.locator('.objective-toggle')).toBeVisible();
  });
}

// A replay's title plaque was placed while the scene's leaf was still rising into place: the
// leaf ends its entrance about 14px higher than it begins, so on a 1180×820 screen its corner
// settled 2px over the plaque's.
test('a replay’s title plaque stays clear of the scene’s leaf once it has risen', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1180, height: 820 });
  await ready(page, completedJourney());
  await dismiss(page);
  await library(page);
  await page.evaluate(() => {
    const worst = { overlap: -Infinity, seen: false };
    (window as unknown as { plaqueOverlap: typeof worst }).plaqueOverlap = worst;
    const tick = () => {
      const plaque = document.querySelector('.chapter-card.is-in .chapter-card-inner');
      const leaf = document.querySelector('#scene-controls:not([hidden])');
      if (plaque && leaf) {
        const a = plaque.getBoundingClientRect();
        const b = leaf.getBoundingClientRect();
        worst.seen = true;
        if (a.right > b.left && a.left < b.right)
          worst.overlap = Math.max(worst.overlap, a.bottom - b.top);
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await act(page, 'replay-open', 'lake:calling');
  await expect(page.locator('.chapter-card')).toHaveCount(0, { timeout: 15_000 });
  const { overlap, seen } = await page.evaluate(
    () =>
      (window as unknown as { plaqueOverlap: { overlap: number; seen: boolean } }).plaqueOverlap,
  );
  expect(seen).toBe(true);
  expect(overlap).toBeLessThanOrEqual(0);
});

// The longest title, "We never saw anything like this", is the last scene of the roof story.
for (const text of ['standard', 'large'] as const)
  test(`a short phone’s scene leaf holds its ways on and some reading at ${text} text`, async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto('/');
    await page.getByRole('button', { name: 'Saves & settings' }).click();
    await page.locator('[data-setting="textSize"]').selectOption(text);
    await ready(page, completedJourney());
    await expect(page.locator('html')).toHaveAttribute('data-text-size', text);
    await dismiss(page);
    await library(page);
    for (const scene of ['lake:teaching', 'roof:amazement']) {
      // The second is chosen from the first's own "Choose a scene".
      if (scene !== 'lake:teaching')
        await page.locator('#scene-controls [data-action="replay-library"]').click();
      await act(page, 'replay-open', scene);
      await expect(page.locator('.chapter-card')).toHaveCount(0, { timeout: 15_000 });
      const leaf = await page.evaluate(() => {
        const box = (s: string) => document.querySelector(s)!.getBoundingClientRect();
        const ways = [...document.querySelectorAll('#scene-controls .scene-footer button')].map(
          (b) => b.getBoundingClientRect().bottom,
        );
        const title = document.querySelector('#scene-title')!;
        return {
          leaf: box('#scene-controls'),
          reading: box('#scene-controls .scene-reading').height,
          ways: Math.max(...ways),
          page: document.documentElement.scrollHeight,
          titleLines: Math.round(
            title.getBoundingClientRect().height / parseFloat(getComputedStyle(title).lineHeight),
          ),
        };
      });
      // Every way on stands inside the leaf and the screen, and the page itself never grows.
      expect(leaf.ways, scene).toBeLessThanOrEqual(leaf.leaf.bottom);
      expect(leaf.leaf.bottom, scene).toBeLessThanOrEqual(568);
      expect(leaf.page, scene).toBeLessThanOrEqual(568);
      // The title has the leaf's width rather than a column beside "Pause motion", and some
      // lines of the reading show under it, not a sliver.
      expect(leaf.titleLines, scene).toBeLessThanOrEqual(2);
      expect(leaf.reading, scene).toBeGreaterThanOrEqual(44);
    }
  });

/**
 * The veil names the place it leads to, and the arrival's plaque names it again. The one lifted
 * while the other rose, so for half a second the same words stood twice over the world.
 */
test('the veil’s words are gone before the arrival’s plaque can be read', async ({ page }) => {
  await page.addInitScript(() => {
    const seen = { frames: 0, both: 0 };
    (window as unknown as { arrivalWords: typeof seen }).arrivalWords = seen;
    const opacity = (node: Element | null): number =>
      node ? Number(getComputedStyle(node).opacity) : 0;
    const look = (): void => {
      const veil = document.querySelector('.veil.is-revealing');
      const plaque = document.querySelector('.chapter-card');
      if (veil && plaque) {
        seen.frames++;
        const words = Math.max(
          opacity(veil.querySelector('.veil-composition')),
          opacity(veil.querySelector('.veil-loading')),
        );
        seen.both = Math.max(seen.both, Math.min(opacity(veil) * words, opacity(plaque)));
      }
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  await ready(page, completedJourney());
  await expect(page.locator('.veil')).toHaveCount(0);
  const seen = await page.evaluate(
    () => (window as unknown as { arrivalWords: { frames: number; both: number } }).arrivalWords,
  );
  expect(seen.frames).toBeGreaterThan(0);
  expect(seen.both).toBeLessThan(0.1);
});

/**
 * The plaque's time runs on behind a window. Closed in the last of that time, the window
 * uncovered it for a frame or two before it was taken away.
 */
test('a closing window brings the arrival plaque back only with time left to read it', async ({
  page,
}) => {
  await page.addInitScript(() => {
    new MutationObserver((records) => {
      for (const record of records)
        for (const node of record.addedNodes)
          if (node instanceof HTMLElement && node.matches('.chapter-card'))
            (window as unknown as { plaqueAt: number }).plaqueAt = performance.now();
    }).observe(document, { childList: true, subtree: true });
  });
  /** Opens the journal over the plaque and closes it when the plaque is so old. */
  const uncovered = async (age: number) => {
    await ready(page, newGame());
    await expect(page.locator('.chapter-card')).toHaveCount(1);
    return page.evaluate(async (age) => {
      const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
      const since = () => performance.now() - (window as unknown as { plaqueAt: number }).plaqueAt;
      const seen = () =>
        !!document
          .querySelector('.chapter-card')
          ?.checkVisibility({ opacityProperty: true, visibilityProperty: true });
      document.querySelector<HTMLElement>('.toolbar [data-action="journal"]')!.click();
      while (!document.querySelector('#overlay .panel')) await frame();
      const under = seen();
      while (since() < age) await frame();
      const at = since();
      document.querySelector<HTMLElement>('#overlay [data-action="close"]')!.click();
      while (document.querySelector('#overlay .panel')) await frame();
      const after = [];
      for (let k = 0; k < 8; k++) {
        after.push(seen());
        await frame();
      }
      return { under, at, after };
    }, age);
  };
  const late = await uncovered(3300);
  expect(late.under).toBe(false);
  expect(late.after).not.toContain(true);
  const early = await uncovered(800);
  expect(early.under).toBe(false);
  // A slow machine may take its whole time to open the journal and close it again.
  if (early.at < 2000) expect(early.after).toContain(true);
});
