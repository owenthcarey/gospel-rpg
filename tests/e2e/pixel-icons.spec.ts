import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { parseSave } from '../../src/persistence/schema';
import { dismiss, ready } from '../helpers/connection-browser';

const saved = async (name: string) =>
  parseSave(JSON.parse(await readFile(`tests/fixtures/saves/${name}.json`, 'utf8'))).state;

/** Every icon shown whose cells do not each fill whole pixels, by its place and size. */
const unevenIcons = (page: Page) =>
  page.evaluate(() => {
    const shown = [...document.querySelectorAll('svg.icon')].filter(
      (icon) => icon.getClientRects().length,
    );
    const uneven = shown
      .filter(({ clientWidth, clientHeight }) => clientWidth % 16 || clientHeight !== clientWidth)
      .map(
        (icon) =>
          `${icon.parentElement!.className || icon.parentElement!.tagName} ${icon.clientWidth}x${icon.clientHeight}`,
      );
    return { count: shown.length > 0, uneven };
  });

/**
 * The icons are bitmaps of sixteen cells a side, as the lettering beside them is. They were thin
 * lines drawn at ten sizes between 10 and 44 pixels, soft at every one of them.
 */
test('every icon is drawn at a whole multiple of its sixteen cells', async ({ page }) => {
  await ready(page, await saved('v8-resting-place-unfinished'));
  await dismiss(page);
  const expectEven = () =>
    expect.poll(() => unevenIcons(page)).toEqual({ count: true, uneven: [] });
  await expectEven();
  await page.locator('.objective-toggle').click();
  await expect(page.locator('.step-mark .icon').first()).toBeVisible();
  await expectEven();
  await page.locator('.objective-toggle').click();
  for (const menu of ['journal', 'inventory', 'map', 'settings']) {
    await page.locator(`.toolbar [data-action="${menu}"]`).click();
    await expect(page.locator('#overlay .panel')).toBeVisible();
    await expectEven();
    await page.keyboard.press('Escape');
    await expect(page.locator('#overlay .panel')).toHaveCount(0);
  }
});

/** The well, the bakery and the fishing spot are bitmaps too, upright as the map turns. */
test('the maps’ symbols are drawn in whole cells', async ({ page }) => {
  await ready(page);
  await dismiss(page);
  const cells = (map: string) => page.locator(`${map} .map-icon-glyph rect`);
  await expect(page.locator('.minimap .map-icon')).toHaveCount(3);
  await expect(cells('.minimap').first()).toHaveCSS('shape-rendering', /^crispedges$/i);
  await page.locator('.toolbar [data-action="map"]').click();
  await expect(cells('.large-map').first()).toHaveCSS('shape-rendering', /^crispedges$/i);
});

/**
 * The journey map was a drawing shrunk or stretched to its chart: its 18px names came out at
 * anything from 7 to 31px, and its thin houses soft beside the icons.
 */
test('the journey map is drawn at one or two whole pixels a unit', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile-chromium', 'A phone’s dense screen may shrink it.');
  for (const save of ['v5-carrying-water', 'v10-way-home-complete']) {
    await page.setViewportSize({ width: 1440, height: 900 });
    await ready(page, await saved(save));
    await dismiss(page);
    await page.locator('.toolbar [data-action="map"]').click();
    await page.locator('#overlay [data-action="journey-map"]').click();
    for (const [width, height] of [
      [1440, 900],
      [1024, 768],
      [900, 560],
      [768, 1024],
    ]) {
      await page.setViewportSize({ width: width!, height: height! });
      await expect
        .poll(
          () =>
            page.locator('.journey-map').evaluate((map: SVGSVGElement) => {
              const { a, e } = map.getScreenCTM()!;
              const name = map.querySelector('.journey-map-label')!;
              return {
                whole: a === 1 || a === 2,
                left: Math.round((e % 1) * 100) / 100,
                letters: (parseFloat(getComputedStyle(name).fontSize) * a) % 6,
              };
            }),
          { message: `${save} at ${width}` },
        )
        .toEqual({ whole: true, left: 0, letters: 0 });
    }
    await expect(page.locator('.journey-map-glyph').first()).toHaveCSS(
      'shape-rendering',
      /^crispedges$/i,
    );
  }
});

/**
 * The spring channel's and the landing's plans were stretched to their windows: their names came
 * out at 13 and 16px on a desktop, and at 7 to 9 on a phone.
 */
for (const [save, place, plan] of [
  ['v8-channel-prepared', 'spring-source', '.channel-plan svg'],
  ['v11-landing-observed', 'harbor-entrance', '.harbor-plan svg'],
] as const)
  test(`the plan of ${place} is drawn at sizes its letters have`, async ({ page }, info) => {
    const phone = info.project.name === 'mobile-chromium';
    await ready(page, await saved(save));
    await dismiss(page);
    await page
      .locator(`[data-action="navigate"][data-value="${place}"]`)
      .first()
      .evaluate((button: HTMLElement) => button.click());
    await page.locator('[data-action="work-inspect"]').first().click();
    for (const [width, height] of phone
      ? [
          [390, 844],
          [320, 568],
          [844, 390],
        ]
      : [
          [1440, 900],
          [900, 560],
          [768, 1024],
        ]) {
      await page.setViewportSize({ width: width!, height: height! });
      await expect
        .poll(
          () =>
            page
              .locator(`#overlay ${plan}`)
              .evaluate((svg: SVGSVGElement) => [1, 1.5, 2].includes(svg.getScreenCTM()!.a)),
          { message: `${place} at ${width}` },
        )
        .toBe(true);
    }
    await expect(page.locator(`#overlay ${plan} text`).first()).toHaveCSS('font-size', '12px');
  });

/** A button's one pixel of rounding became a soft curve of six out at its ring. */
test('the focus ring is square about a button and round about the map', async ({ page }) => {
  await page.goto('/');
  const begin = page.getByRole('button', { name: 'Begin your journey', exact: true });
  await begin.focus();
  await expect(begin).toHaveCSS('outline-style', 'solid');
  await expect(begin).toHaveCSS('border-radius', '0px');
  await ready(page);
  await dismiss(page);
  const ring = (selector: string) =>
    page.locator(selector).evaluate((node: HTMLElement) => {
      node.focus({ focusVisible: true } as FocusOptions);
      return [node.matches(':focus-visible'), getComputedStyle(node).borderTopLeftRadius];
    });
  expect(await ring('.toolbar [data-action="journal"]')).toEqual([true, '0px']);
  expect(await ring('.run-orb')).toEqual([true, '0px']);
  expect(await ring('button.minimap')).toEqual([true, '50%']);
});

/** Each mark was a turned corner of a box or the browser's own triangle, soft on a 1× screen. */
test('fold marks and the setting’s tick are marks of the pixel face', async ({ page }) => {
  await ready(page, await saved('v8-resting-place-unfinished'));
  await dismiss(page);
  const mark = (selector: string, part: string) =>
    page
      .locator(selector)
      .first()
      .evaluate((node, pseudo) => {
        const style = getComputedStyle(node, pseudo);
        const face = style.fontFamily.includes('Way Pixel');
        return `${style.content.replace(/["']/g, '').split(' ')[0]} ${face} ${style.transform}`;
      }, part);
  const toggle = '.quest-card .objective-toggle';
  expect(await mark(toggle, '::after')).toBe('▾ true none');
  await page.locator(toggle).click();
  await expect(page.locator(toggle)).toHaveAttribute('aria-expanded', 'true');
  expect(await mark(toggle, '::after')).toBe('▴ true none');
  await page.locator(toggle).click();

  await page.locator('.toolbar [data-action="settings"]').click();
  const audio = page.locator('.setting-row input[type="checkbox"]').first();
  await audio.setChecked(true);
  expect(await mark('.setting-row input[type="checkbox"]', '::before')).toBe('✓ true none');
  await page.keyboard.press('Escape');

  await page.locator('.toolbar [data-action="map"]').click();
  await page.locator('.map-destinations [data-value="rest-breeze"]').click();
  const targets = page.locator('.work-panel .work-targets > summary');
  await expect(targets).toBeVisible({ timeout: 30_000 });
  expect(await mark('.work-targets > summary', '::before')).toBe('▸ true none');
  await targets.click();
  await expect.poll(() => mark('.work-targets > summary', '::before')).toBe('▾ true none');
});

/**
 * The logo's mark was a thin line drawing shown at seven sizes from 28 to 76 pixels. On a phone
 * held sideways the title set the game's name in the pixel face rather than the logo's own.
 */
test('the logo’s mark is drawn at a whole multiple of its cells beside its serif name', async ({
  page,
  isMobile,
}) => {
  const windows = isMobile
    ? [
        [390, 844],
        [320, 568],
        [844, 390],
        [820, 1180],
      ]
    : [
        [1440, 900],
        [900, 700],
      ];
  const logos = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('.logo')]
        .filter((logo) => logo.getClientRects().length)
        .map((logo) => {
          const mark = logo.querySelector('.logo-mark')!.getBoundingClientRect();
          const face = getComputedStyle(logo.querySelector('.logo-word')!).fontFamily;
          return `${mark.width % 32} ${mark.height === mark.width} ${face.includes('Way Pixel')}`;
        }),
    );
  await page.setViewportSize({ width: windows[0]![0]!, height: windows[0]![1]! });
  await page.goto('/');
  await expect(page.locator('.welcome-card')).toBeVisible({ timeout: 60_000 });
  for (const [width, height] of windows) {
    await page.setViewportSize({ width: width!, height: height! });
    await expect.poll(logos, `the title at ${width}x${height}`).toEqual(['0 true false']);
  }
  await ready(page);
  await dismiss(page);
  if (!isMobile) return;
  for (const [width, height] of windows) {
    await page.setViewportSize({ width: width!, height: height! });
    await expect.poll(logos, `the top bar at ${width}x${height}`).toEqual(['0 true false']);
  }
});

/** A turning arc stood in for the classic notice in every window but the desktop frame. */
test('travel shows the loading notice in the corner of every window', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    const shown: string[] = ((window as unknown as { shown: string[] }).shown = []);
    new MutationObserver(() => {
      const notice = document.querySelector('.veil.is-covered .veil-loading');
      const box = notice?.getBoundingClientRect();
      if (box?.width && !shown.length) shown.push(notice!.textContent!, `${box.x},${box.y}`);
    }).observe(document.body, { subtree: true, childList: true, attributes: true });
  });
  await page.getByRole('button', { name: 'Begin your journey', exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { shown: string[] }).shown))
    .toEqual(['Loading - please wait.', '6,6']);
});

/** The opening's words, which a returning traveler has read, pushed the box past its frame. */
test('a returning traveler’s title fits a phone held sideways', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'The touch layout');
  await page.setViewportSize({ width: 844, height: 390 });
  await ready(page, await saved('v10-way-home-complete'));
  await page.reload();
  const card = page.locator('.welcome-card');
  await expect(card.locator('.welcome-recap')).toBeVisible({ timeout: 60_000 });
  for (const [width, height] of [
    [844, 390],
    [667, 375],
  ]) {
    await page.setViewportSize({ width: width!, height: height! });
    await expect
      .poll(() => card.evaluate((node) => node.scrollHeight - node.clientHeight))
      .toBeLessThanOrEqual(0);
    await expect(card.getByRole('button', { name: 'Start a new journey' })).toBeInViewport({
      ratio: 1,
    });
  }
});

/** Drawn at one and a half in Eliab's low speech window, the plan always lost its last row. */
test('Eliab’s plan of the landing is seen whole beneath his words', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile-chromium', 'A phone gives his words the whole page');
  await page.setViewportSize({ width: 1280, height: 720 });
  await ready(page, await saved('v11-landing-observed'));
  await dismiss(page);
  await page.locator('#nearby-action').click();
  const plan = page.locator('.conversation-context .harbor-plan');
  await expect(plan).toBeVisible();
  for (const [width, height] of [
    [1280, 720],
    [1100, 800],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width: width!, height: height! });
    await expect
      .poll(
        () =>
          plan.evaluate((figure) => {
            const body = figure.closest('.panel-body')!.getBoundingClientRect();
            const ground = figure.querySelector('.plan-ground')!.getBoundingClientRect();
            const drawn = figure.querySelector('svg')!.getScreenCTM()!.a;
            return { drawn, cut: Math.max(0, Math.round(ground.bottom - body.bottom)) };
          }),
        { message: `at ${width}×${height}` },
      )
      .toEqual({ drawn: 1, cut: 0 });
  }
});

/**
 * Portraits and item icons are drawn small, inside a black outline. Their edge pixels were
 * brightened as the outline was put on, so a rim of light specks ran round every one, and an
 * older outline behind the icons came through a jug's side as black patches.
 */
test('portraits and item icons are clean up to their outline', async ({ page }, info) => {
  test.skip(info.project.name !== 'chromium', 'the pictures are the same files everywhere');
  await page.goto('/');
  const found = await page.evaluate(
    async (files) => {
      const report: { file: string; specks: number; edge: number; patches: number }[] = [];
      for (const file of files) {
        const image = new Image();
        image.src = 'assets/' + file + '.webp';
        await image.decode();
        const { naturalWidth: w, naturalHeight: h } = image;
        const canvas = document.createElement('canvas');
        [canvas.width, canvas.height] = [w, h];
        const context = canvas.getContext('2d')!;
        context.drawImage(image, 0, 0);
        const { data } = context.getImageData(0, 0, w, h);
        const at = (x: number, y: number) => {
          const i = (y * w + x) * 4;
          return { light: data[i]! + data[i + 1]! + data[i + 2]!, solid: data[i + 3]! > 0 };
        };
        let specks = 0,
          edge = 0,
          patches = 0;
        for (let y = 3; y < h - 3; y++)
          for (let x = 3; x < w - 3; x++) {
            const here = at(x, y);
            if (!here.solid) continue;
            // An outline one pixel wide has no black block three pixels across.
            const block = [-1, 0, 1].every((i) =>
              [-1, 0, 1].every((j) => at(x + i, y + j).solid && at(x + i, y + j).light < 150),
            );
            if (block) patches++;
            // From the outline inward along the row: the first pixel against the two after it.
            for (const d of [-1, 1]) {
              if (at(x - d, y).light || here.light < 24) continue;
              const next = (at(x + d, y).light + at(x + 2 * d, y).light) / 2;
              // Past the shadow, or a part too thin to have an inside.
              if (at(x + d, y).light < 110 || at(x + 2 * d, y).light < 110) continue;
              edge++;
              if (here.light > next * 1.2 + 30) specks++;
            }
          }
        report.push({ file, specks, edge, patches });
      }
      return report;
    },
    [
      ...['traveler', 'miriam', 'villager', 'leah', 'joel'].map((n) => 'portraits/' + n),
      ...['jug', 'water-jug', 'sewing-pouch', 'empty-basket', 'wood-brace'].map(
        (n) => 'items/' + n,
      ),
    ],
  );
  for (const { file, specks, edge, patches } of found) {
    expect(edge, file).toBeGreaterThan(40);
    expect(specks / edge, file + ' has a rim of light specks').toBeLessThan(0.09);
    expect(patches, file + ' has black patches').toBeLessThan(2);
  }
});
