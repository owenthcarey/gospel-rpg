import { test, expect } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';
import { createServer } from 'vite';
import type { GameState } from '../../src/game/types';
import { parseSave } from '../../src/persistence/schema';
import { episodePlaces } from '../../src/content/region';
import { homePlaces } from '../../src/content/connection/home';
import { harborPlaces } from '../../src/content/harbor/places';
import { roadPlaces } from '../../src/content/road/places';
import { lifePlaces } from '../../src/content/life/places';
import { allGalileePlaces } from '../../src/content/galilee/places';
import { lakePlaces } from '../../src/content/lake/places';
import { allNeighborhoodPlaces } from '../../src/content/campaign/places';
import { dismiss, ready, settled } from '../helpers/connection-browser';

type View = (id: string, state: GameState) => { title: string; body: string } | undefined;
/** The panels' own views, loaded as the build loads them: they name pictures by its base path. */
async function placeViews(): Promise<View[]> {
  const vite = await createServer({
    configFile: false,
    appType: 'custom',
    logLevel: 'error',
    optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  });
  try {
    const [campaign, harbor, home] = await Promise.all(
      ['campaign', 'harbor', 'connection'].map((name) =>
        vite.ssrLoadModule(`/src/ui/views/${name}.ts`),
      ),
    );
    return [campaign!.contextView, harbor!.harborContext, home!.homeContext] as View[];
  } finally {
    await vite.close();
  }
}

/**
 * Neri's note at a way out stood against the button beneath it, and so did seven other pairs: a
 * remembered place's button, a hint's, a landing's note, a resting place's result. Every place is
 * drawn as each saved journey finds it, so that a new panel cannot bring the fault back. A few
 * reasons and results were also set at a blurred 16px on a desktop, and a remembered line on a
 * leading of 25.2; and "Noted in your journal" was a green that stood out from its parchment by
 * only 3.6 to 1.
 */
test('every place’s panel keeps room about its framed parts, and its words crisp and clear', async ({
  page,
}) => {
  const folder = 'tests/fixtures/saves/';
  const saves = readdirSync(folder)
    .filter((name) => name.endsWith('.json'))
    .flatMap((name) => {
      try {
        return [parseSave(JSON.parse(readFileSync(folder + name, 'utf8'))).state];
      } catch {
        // Some saved journeys are kept to show that a broken one is refused.
        return [];
      }
    });
  const places = new Set(
    [
      episodePlaces,
      homePlaces,
      harborPlaces,
      allGalileePlaces,
      allNeighborhoodPlaces,
      ...[roadPlaces, lifePlaces, lakePlaces].flatMap((regions) => Object.values(regions)),
    ]
      .flat()
      .map((place) => place.id),
  );
  const views = await placeViews();
  const bodies = new Set<string>();
  for (const state of saves)
    for (const id of places)
      for (const view of views) {
        const body = view(id, state)?.body;
        if (body) bodies.add(body);
      }
  expect(bodies.size).toBeGreaterThan(100);

  const waiting = JSON.parse(readFileSync(folder + 'v7-companion-waiting.json', 'utf8'));
  await ready(page, parseSave(waiting).state);
  await dismiss(page);
  await settled(page);
  await page.locator('#nearby-action').click();
  await expect(page.locator('.panel-body > .held-notice + .primary-button')).toBeVisible();

  const faults = await page.evaluate(
    (bodies) => {
      const panel = document.querySelector('.panel-body')!;
      const framed = (node: Element) => {
        const style = getComputedStyle(node);
        return parseFloat(style.borderTopWidth) > 0 && parseFloat(style.borderBottomWidth) > 0;
      };
      const channels = (color: string) => {
        const parts = color.match(/[\d.]+/g)!.map(Number);
        return { rgb: parts.slice(0, 3), alpha: parts[3] ?? 1 };
      };
      const light = (rgb: number[]) => {
        const [r, g, b] = rgb.map((value) => {
          const part = value / 255;
          return part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
      };
      /** How far a node's words stand out from the plates they are drawn over. */
      const standsOut = (node: Element) => {
        const plates = [];
        for (let at: Element | null = node; at; at = at.parentElement) {
          const plate = channels(getComputedStyle(at).backgroundColor);
          plates.push(plate);
          if (plate.alpha >= 1) break;
        }
        const ground = plates
          .reverse()
          .reduce(
            (under, { rgb, alpha }) => under.map((v, i) => rgb[i]! * alpha + v * (1 - alpha)),
            [255, 255, 255],
          );
        const pair = [light(channels(getComputedStyle(node).color).rgb), light(ground)];
        return (Math.max(...pair) + 0.05) / (Math.min(...pair) + 0.05);
      };
      const found = new Set<string>();
      for (const body of bodies) {
        panel.innerHTML = body;
        panel.querySelectorAll('details').forEach((fold) => (fold.open = true));
        for (const node of panel.querySelectorAll<HTMLElement>('*')) {
          const style = getComputedStyle(node);
          const words = [...node.childNodes].some((c) => c.nodeType === 3 && c.textContent?.trim());
          if (words && node.offsetHeight && !node.closest('svg')) {
            const name = `${node.tagName}.${node.className} in ${node.parentElement!.className}`;
            const size = parseFloat(style.fontSize);
            const leading = parseFloat(style.lineHeight) || 0;
            const crisp = size % 6 === 0 || (devicePixelRatio > 1 && size % 4 === 0);
            if (style.fontFamily.startsWith('"Way Pixel"') && !crisp)
              found.add(`${name} ${size}px`);
            if (Math.abs(leading - Math.round(leading)) > 0.05)
              found.add(`${name} lines ${leading}px apart`);
            const contrast = Math.round(standsOut(node) * 100) / 100;
            if (contrast < 4.5 && !node.closest(':disabled')) found.add(`${name} ${contrast}:1`);
          }
          const above = node.previousElementSibling;
          if (!above || node.closest('svg') || !(framed(node) || framed(above))) continue;
          const lower = node.getBoundingClientRect();
          const upper = above.getBoundingClientRect();
          const gap = lower.top - upper.bottom;
          const stacked = lower.left < upper.right && lower.right > upper.left && gap > -2;
          if (lower.height && upper.height && stacked && gap < 4)
            found.add(
              `${node.tagName}.${node.className} under ${above.tagName}.${above.className}`,
            );
        }
      }
      return [...found];
    },
    [...bodies],
  );
  expect(faults).toEqual([]);
});

/** Joel's reason stood in a framed box among his plain answers, where others' were a quiet line. */
test('a reason an answer cannot be given is a plain line at the answer’s own edge', async ({
  page,
}) => {
  const read = (name: string) =>
    parseSave(JSON.parse(readFileSync(`tests/fixtures/saves/${name}.json`, 'utf8'))).state;
  const [contextView] = await placeViews();
  const joel = contextView!('joel', read('v10-way-home-complete'))!.body;
  expect(joel).toContain('class="held-notice"');
  await ready(page, read('v10-return-visits'));
  await dismiss(page);
  await settled(page);
  await page.locator('#nearby-action').click();
  await expect(page.locator('.conversation-context .panel-body')).toBeVisible();
  const reason = await page.evaluate((body) => {
    const panel = document.querySelector('.conversation-context .panel-body')!;
    panel.innerHTML = body;
    const words = (node: Element) => {
      const range = document.createRange();
      range.selectNodeContents(node);
      return range.getBoundingClientRect();
    };
    const line = panel.querySelector('.context-actions .held-notice')!;
    const answer = words(line.previousElementSibling!);
    const style = getComputedStyle(line);
    const own = words(line);
    return {
      framed: parseFloat(style.borderLeftWidth) + parseFloat(style.borderTopWidth) > 0,
      size: style.fontSize,
      aligned:
        Math.abs(own.left - answer.left) <= 2 ||
        Math.abs(own.left + own.right - answer.left - answer.right) <= 4,
    };
  }, joel);
  expect(reason).toEqual({ framed: false, size: '12px', aligned: true });
});
