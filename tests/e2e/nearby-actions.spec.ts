import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { parseSave } from '../../src/persistence/schema';
import { chosenShelter } from '../helpers/galilee';
import { action, at, district } from '../helpers/campaign';
import {
  ready,
  visit,
  act,
  dismiss,
  exported,
  settled,
  readableContrast,
} from '../helpers/connection-browser';

test('nearby overflow keeps a fully placed resting place reachable from the quick tray', async ({
  page,
}, info) => {
  test.setTimeout(180_000);
  const phone = info.project.name === 'mobile-chromium';
  const site = phone ? 'breeze' : 'shade';
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await ready(page, chosenShelter(undefined, site));
  await page.getByRole('button', { name: 'Settings and saves' }).click();
  await page.locator('[data-setting="textSize"]').selectOption('large');
  await page.locator('[data-setting="reducedMotion"]').check();
  await dismiss(page);
  const quick = (id: string) =>
    page.locator(`#action-tray [data-action="quick-action"][data-value="galilee:${id}"]`);
  for (const supply of ['mat', 'water', 'screen']) {
    await visit(page, 'rest-supplies');
    await dismiss(page);
    await quick('shelter-take-' + supply).click();
    await settled(page);
    await expect(page.locator('#game-canvas')).toHaveAttribute('data-carrying', 'rest-' + supply);
    await visit(page, 'rest-' + site);
    await dismiss(page);
    await quick('shelter-place-' + site + '-' + supply).click();
    await settled(page);
    await expect(page.locator('#game-canvas')).toHaveAttribute('data-carrying', '');
  }
  await expect(page.locator('#action-tray [data-action="quick-action"]')).toHaveCount(3);
  await expect(quick('shelter-check-' + site)).toHaveCount(0);
  const more = page.locator(`#action-tray [data-action="navigate"][data-value="rest-${site}"]`);
  await expect(more).toHaveCount(1);
  await expect(more).toContainText('More actions at ');
  // The tray's More actions stands in for the nearby button.
  await expect(
    page.locator('#nearby-action:visible', { hasText: /Olive shade|Open resting place/ }),
  ).toHaveCount(0);
  await readableContrast(page, '.nearby-more-actions button');
  const sizes = phone
    ? [
        { width: 390, height: 844 },
        { width: 844, height: 390 },
      ]
    : [{ width: 1440, height: 900 }];
  for (const size of sizes) {
    await page.setViewportSize(size);
    await more.scrollIntoViewIfNeeded();
    await expect(more).toBeInViewport();
    if (phone) expect((await more.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      size.width,
    );
    await expect(page.locator('#toast')).toBeHidden();
    await page.screenshot({ path: info.outputPath('nearby-overflow-' + size.width + '.png') });
    if (phone) await more.click();
    else {
      await more.focus();
      await page.keyboard.press('Enter');
    }
    const work = page.locator('.work-panel');
    await expect(work).toBeVisible();
    await expect(work).toHaveAttribute('data-work-target', 'rest-' + site);
    await expect(work).toHaveAttribute('aria-modal', 'false');
    await expect(
      work.getByRole('button', { name: 'Check the resting place', exact: true }),
    ).toBeVisible();
    await dismiss(page);
  }
  await more.click();
  await expect(page.locator('.work-panel')).toBeVisible();
  for (const expected of ['2', '3']) await act(page, 'galilee-screen', expected);
  await act(page, 'galilee-action', 'shelter-check-' + site);
  await expect(page.locator('.work-result')).toContainText('approach is open');
  await dismiss(page);
  await expect(page.locator('.nearby-more-actions')).toHaveCount(0);
  await expect(page.locator('#action-tray [data-action="quick-action"]')).toHaveCount(3);
  const saved = await exported(page);
  expect(saved.galilee.shelter).toMatchObject({
    stage: 'ready',
    site,
    screen: 0,
    placed: ['mat', 'water', 'screen'],
  });
  expect(saved.campaign.carrying).toBeNull();
  expect(errors).toEqual([]);
});

test('on a sideways phone a long list of nearby actions stops under the traveler and scrolls', async ({
  page,
  isMobile,
}, info) => {
  test.skip(!isMobile, 'The short landscape layout is a phone layout');
  test.setTimeout(120_000);
  // Beside the working landing, where five things can be done from where the traveler stands.
  const save = parseSave(
    JSON.parse(await readFile('tests/fixtures/saves/v11-landing-observed.json', 'utf8')),
  ).state;
  await page.setViewportSize({ width: 844, height: 390 });
  await ready(page, save);
  await dismiss(page);
  await settled(page);
  const canvas = page.locator('#game-canvas');
  const box = async (selector: string) => (await page.locator(selector).boundingBox())!;
  const apart = (a: { x: number; width: number }, b: { x: number; width: number }) =>
    a.x + a.width <= b.x || b.x + b.width <= a.x;
  for (const size of [
    { width: 844, height: 390 },
    { width: 667, height: 375 },
    { width: 568, height: 320 },
    { width: 480, height: 320 },
  ]) {
    await page.setViewportSize(size);
    await expect(page.locator('#action-tray button')).toHaveCount(5);
    await expect(async () => {
      const [x, head, feet] = (await canvas.getAttribute('data-traveler'))!.split(' ').map(Number);
      const column = await box('.bottom-center');
      // The list stands in the traveler's own part of the screen, and wholly below their feet.
      expect(x).toBeGreaterThan(column.x);
      expect(x).toBeLessThan(column.x + column.width);
      expect(head).toBeGreaterThan(64);
      expect(column.y, JSON.stringify(size)).toBeGreaterThan(feet!);
    }).toPass({ timeout: 10_000 });
    // What does not fit is scrolled to, and says so.
    await expect(page.locator('.action-scroll-cue')).toHaveText('More below ↓');
    // It says so on the tag every other list wears, by its right corner, and the cut has an edge.
    const cut = () =>
      page.locator('.hud-actions').evaluate((list) => {
        const cue = document.querySelector('.action-scroll-cue')!;
        const tag = cue.getBoundingClientRect();
        const frame = list.getBoundingClientRect();
        return {
          color: getComputedStyle(cue).color,
          corner: Math.round(frame.right - tag.right),
          astride: tag.top < frame.bottom && tag.bottom > frame.bottom,
          edges: ['::before', '::after'].map((edge) => getComputedStyle(list, edge).content),
        };
      });
    expect(await cut()).toEqual({
      color: 'rgb(255, 255, 0)',
      corner: 8,
      astride: true,
      edges: ['none', '""'],
    });
    const actions = page.locator('#action-tray button');
    await expect(actions.first()).toBeInViewport({ ratio: 1 });
    expect((await actions.first().boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await actions.last().scrollIntoViewIfNeeded();
    await expect(actions.last()).toBeInViewport({ ratio: 1 });
    // Only the tray's own frame may still lie below the last action.
    await expect(page.locator('.action-scroll-cue')).toHaveText(/^More (above ↑|↑ ↓)$/);
    await page.locator('.hud-actions').evaluate((list) => list.scrollTo(0, 0));
    // The message and help stones stand in the top bar, clear of the title and the tabs.
    const stones = await box('.control-hints');
    const bar = await box('.topbar');
    expect(stones.y).toBeGreaterThanOrEqual(bar.y);
    expect(stones.y + stones.height).toBeLessThanOrEqual(bar.y + bar.height);
    expect(apart(stones, await box('.toolbar'))).toBe(true);
    expect(apart(stones, await box('.brand'))).toBe(true);
    // Only the narrowest screen gives up the wordmark for them, and keeps the mark.
    await expect(page.locator('.brand .logo-word')).toBeVisible({ visible: size.width >= 540 });
    await expect(page.locator('.brand .logo-mark')).toBeVisible();
    for (const stone of await page.locator('.control-hints button:visible').all())
      expect((await stone.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      size.width,
    );
    // The story card beside the list shows all of itself, its two links included.
    expect(
      await page.locator('.quest-card').evaluate((card) => card.scrollHeight - card.clientHeight),
      'story card overflow at ' + size.width,
    ).toBeLessThanOrEqual(0);
    await page.screenshot({ path: info.outputPath('sideways-actions-' + size.width + '.png') });
  }
  // The stones still do their work from up there.
  await page.locator('.control-hints [data-action="messages"]').click();
  await expect(page.getByRole('dialog', { name: 'Game messages' })).toBeVisible();
});

// In the desktop frame between 1001 and 1320px wide, what is within reach stands over the tabs
// at the world's right edge. Walking from Leah to the olive shade with the screen in hand, the
// list, Leah's nearby action and the walk's status rose 116px up across the camera's buttons.
test('a long list within reach stays under the camera buttons in a narrow desktop frame', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'the classic frame is desktop only');
  const saved = parseSave(
    JSON.parse(await readFile('tests/fixtures/saves/v8-supply-on-the-road.json', 'utf8')),
  );
  const state = { ...saved.state, region: 'roadside-farm' as const, position: { x: -4, z: -1 } };
  expect(state.campaign.carrying).toBe('rest-screen');
  await page.setViewportSize({ width: 1001, height: 560 });
  await ready(page, state);
  await expect(page.locator('#nearby-action')).toContainText('Leah');
  await dismiss(page);
  await page.locator('.toolbar [data-action="map"]').click();
  const watch = page.evaluate(
    () =>
      new Promise<{ worst: number; together: boolean }>((done) => {
        let worst = -Infinity;
        let together = false;
        const end = performance.now() + 30_000;
        const shown = (node: HTMLElement | null) => !!node && !node.hidden && node.offsetHeight > 0;
        const tick = () => {
          const q = (selector: string) => document.querySelector<HTMLElement>(selector);
          if (shown(q('#action-tray'))) {
            const camera = q('.camera-controls')!.getBoundingClientRect();
            const column = q('.bottom-center')!.getBoundingClientRect();
            worst = Math.max(worst, camera.bottom - column.top);
            together ||= shown(q('#nearby-action')) && shown(q('#travel-status'));
          }
          if (q('#overlay .work-panel, #overlay .panel:not(.wide)') || performance.now() > end)
            done({ worst, together });
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
  );
  await page.locator('.map-destinations [data-value="rest-shade"]').click();
  const { worst, together } = await watch;
  // All three stood at once on the way, as they did when they overran.
  expect(together).toBe(true);
  expect(worst).toBeLessThanOrEqual(0);
});

// On a phone, a story's opened steps fill the top half of the screen, and the column at its
// foot grows upward as more is within reach. With the bench's two actions and their reason,
// the viewpoint's nearby action and a walk's status, the column reached the card's corner.
test('a story’s opened steps give way to what is within reach on a phone', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'the phone layout stacks the story card above the foot column');
  let repair = district();
  for (const id of ['life-bench-inspect', 'life-method-brace', 'life-take-brace'])
    repair = action(repair, id);
  // Beside the landing bench, nearest the shoreline viewpoint, with the brace in hand.
  const state = {
    ...at(repair, 'landing-bench'),
    position: { x: 4, z: 6 },
    tracking: 'rest' as const,
  };
  await page.setViewportSize({ width: 390, height: 844 });
  await ready(page, state);
  await dismiss(page);
  await expect(page.locator('#action-tray')).toBeVisible();
  await expect(page.locator('#action-tray button')).toHaveCount(2);
  await expect(page.locator('#nearby-action')).toContainText('Shoreline viewpoint');
  // The import's notice is let go first: the card already gives way to a notice.
  await expect(page.locator('#toast')).toBeHidden({ timeout: 15_000 });
  const toggle = page.locator('.objective-toggle');
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  const watch = page.evaluate(
    () =>
      new Promise<number>((done) => {
        let worst = -Infinity;
        const end = performance.now() + 8_000;
        const tick = () => {
          const card = document.querySelector('.quest-card')!.getBoundingClientRect();
          const foot = document.querySelector('.bottom-center')!.getBoundingClientRect();
          if (card.height > 0 && foot.height > 0) worst = Math.max(worst, card.bottom - foot.top);
          if (performance.now() > end) done(worst);
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
  );
  await page.locator('.toolbar [data-action="map"]').click();
  await page.locator('.map-destinations [data-value="well"]').click();
  const worstSeen = await watch;
  // The card stops short of the column, its 12px margin kept, rather than under it.
  expect(worstSeen).toBeLessThanOrEqual(-12);
});

/**
 * A closed story card keeps its lines, and on a phone a long objective leaves it tall. A full
 * tray of what is within reach rose over its last row, "Choose a story" and "Show steps" under
 * it; the tray keeps below the card and scrolls.
 */
test('what is within reach keeps below a closed story card on a phone', async ({ page }) => {
  const saved = parseSave(
    JSON.parse(await readFile('tests/fixtures/saves/v8-supply-on-the-road.json', 'utf8')),
  );
  // One of Tamar's markers found leaves the card's objective three lines long, and a saved
  // route and Leah's nearby action stand under the tray.
  const state = {
    ...saved.state,
    region: 'roadside-farm' as const,
    position: { x: -4, z: -1 },
    tracking: 'trail' as const,
    road: {
      ...saved.state.road,
      trail: {
        ...saved.state.road.trail,
        stage: 'exploring' as const,
        evidence: ['spring' as const],
      },
    },
    journal: [...saved.state.journal, 'trail-invitation', 'trail-evidence-spring'],
    connection: { ...saved.state.connection, route: { target: 'rest-supplies' } },
  };
  await page.setViewportSize({ width: 414, height: 736 });
  await ready(page, state);
  await dismiss(page);
  await settled(page);
  await expect(page.locator('#toast')).toBeHidden({ timeout: 20_000 });
  await expect(page.locator('#action-tray')).toContainText('Carry the water');
  await expect(page.locator('#nearby-action')).toContainText('Leah');
  await expect(page.locator('#travel-status [data-action="route-resume"]')).toBeVisible();
  await expect(page.locator('.quest-card')).toContainText('One marker found');
  await expect(page.locator('.quest-card')).not.toHaveClass(/objective-expanded/);
  await expect
    .poll(() =>
      page.evaluate(() => {
        const card = document.querySelector('.quest-card')!.getBoundingClientRect();
        const tray = document.querySelector<HTMLElement>('#action-tray')!;
        const rect = tray.getBoundingClientRect();
        return {
          clear: rect.top >= card.bottom,
          // The list still offers each of its actions, by scrolling where it must.
          reaches: tray.scrollHeight > 0 && rect.height >= 64,
        };
      }),
    )
    .toEqual({ clear: true, reaches: true });
});

/**
 * A phone held sideways keeps the foot's column short, and with a route's box beneath it the list
 * of what is within reach grows up out of the column. Names were kept off the column alone.
 */
test('on a sideways phone names keep clear of the list above a saved route', async ({ page }) => {
  const saved = parseSave(
    JSON.parse(await readFile('tests/fixtures/saves/v10-way-home-complete.json', 'utf8')),
  ).state;
  // Beside Joel at the landing, with the way to the well saved.
  const state = {
    ...saved,
    position: { x: 3, z: -2.4 },
    connection: { ...saved.connection, route: { target: 'well' } },
  };
  await page.setViewportSize({ width: 740, height: 360 });
  await ready(page, state);
  await dismiss(page);
  await expect(page.locator('#action-tray')).toBeVisible();
  await expect(page.locator('#travel-status')).toBeVisible();
  await expect(page.locator('#toast')).toBeHidden({ timeout: 15_000 });
  await page.locator('#game-canvas').focus();
  const under = new Set<string>();
  // All the way round, so that names pass behind the list whichever way the view began.
  for (let turn = 0; turn < 28; turn++) {
    await page.keyboard.press('q', { delay: 90 });
    await page.waitForTimeout(150);
    const names = await page.evaluate(() => {
      const list = document.querySelector('.hud-actions')!.getBoundingClientRect();
      return [...document.querySelectorAll<HTMLElement>('.world-label')]
        .filter((name) => !name.hidden && name.checkVisibility())
        .filter((name) => {
          const box = name.getBoundingClientRect();
          return (
            box.left < list.right &&
            box.right > list.left &&
            box.top < list.bottom &&
            box.bottom > list.top
          );
        })
        .map((name) => name.textContent!.trim());
    });
    names.forEach((name) => under.add(name));
  }
  expect([...under]).toEqual([]);
  // The route set out on has one answer, which takes the whole of its row.
  await page.getByRole('button', { name: 'Resume route', exact: true }).click();
  const spare = await page.waitForFunction(() => {
    const box = document.querySelector<HTMLElement>('#travel-status')!;
    const answers = [...box.querySelectorAll<HTMLElement>('button')].filter(
      (button) => button.offsetHeight > 0,
    );
    return answers.length === 1 && answers[0]!.textContent === 'Cancel walk'
      ? { width: box.clientWidth - answers[0]!.offsetWidth }
      : null;
  });
  expect((await spare.jsonValue())!.width).toBeLessThanOrEqual(8);
});

/**
 * "More below" takes a few pixels of its own from the short list. Raised while a notice filled
 * it, it kept the one action beneath cut by those pixels, and so stayed up for good, with
 * nothing below it but the tray's edge.
 */
test('on a sideways phone "More below" goes when the notice that raised it does', async ({
  page,
}) => {
  const saved = parseSave(
    JSON.parse(await readFile('tests/fixtures/saves/v9-cove-berthed.json', 'utf8')),
  ).state;
  await page.setViewportSize({ width: 844, height: 390 });
  await ready(page, {
    ...saved,
    // Beside the boat, with a way inland saved.
    position: { x: 0, z: -6 },
    connection: { ...saved.connection, route: { target: 'miriam' } },
  });
  await dismiss(page);
  const tray = page.locator('#action-tray');
  const cue = page.locator('.action-scroll-cue');
  await expect(tray).toBeVisible();
  await expect(page.locator('#travel-status')).toBeVisible();
  // The notice of the opened save fills the list, and the cue rightly says so.
  await expect(cue).toBeVisible();
  await expect(page.locator('#toast')).toBeHidden({ timeout: 15_000 });
  await expect(cue).toBeHidden();
  const cut = await tray.evaluate((node) => {
    const list = node.closest('.hud-actions')!;
    return list.scrollHeight - list.clientHeight;
  });
  expect(cut).toBeLessThanOrEqual(1);
});

/**
 * Between a phone and the classic frame the list stood at its whole height over the story card's
 * "Show steps". Under a notice, which squeezes the card, it also grew into the room the card had
 * given up, and left the card a sliver.
 */
test('in a middling window what is within reach stays below the story card', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'chromium', 'Desktop window sizes');
  await page.setViewportSize({ width: 800, height: 600 });
  await ready(
    page,
    parseSave(JSON.parse(await readFile('tests/fixtures/saves/v11-landing-observed.json', 'utf8')))
      .state,
  );
  await dismiss(page);
  await settled(page);
  await page
    .locator('.world-label[data-value="harbor-entrance"]')
    .evaluate((label: HTMLElement) => label.click());
  await expect(page.locator('#overlay .work-panel')).toBeVisible();
  await page.keyboard.press('Escape');
  const tray = page.locator('#action-tray');
  const card = page.locator('.quest-card');
  await expect(tray).toBeVisible();
  const boxes = async () => ({
    tray: (await tray.boundingBox())!,
    card: (await card.boundingBox())!,
  });
  await expect(page.locator('#toast')).toBeHidden({ timeout: 20_000 });
  await expect
    .poll(async () => {
      const { tray, card } = await boxes();
      return Math.round(tray.y - (card.y + card.height));
    })
    .toBeGreaterThanOrEqual(4);
  const last = tray.locator('button').last();
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport({ ratio: 1 });
  await page.getByRole('button', { name: 'Settings and saves' }).click();
  await page.locator('[data-action="save-slot"]').first().click();
  await page.locator('#overlay [data-action="close"]').first().click();
  await expect(page.locator('#toast')).toBeVisible();
  await expect
    .poll(async () => (await boxes()).card.height, { message: 'the card under a notice' })
    .toBeGreaterThan(80);
  await expect(page.locator('#toast')).toBeVisible();
});

/** Upright, the list scrolls in its own frame: its last row was cut and nothing said it went on. */
test('on an upright phone a list longer than its frame says there is more', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'A phone’s list has no scrollbar in sight');
  const save = parseSave(
    JSON.parse(await readFile('tests/fixtures/saves/v11-landing-observed.json', 'utf8')),
  ).state;
  await page.setViewportSize({ width: 390, height: 844 });
  await ready(page, save);
  await dismiss(page);
  await settled(page);
  const tray = page.locator('#action-tray');
  const cue = page.locator('.bottom-center > .tray-more');
  await expect(tray.locator('button')).toHaveCount(5);
  await expect(cue).toBeVisible();
  await expect(cue).toHaveText('More below ↓');
  // It is worn on the frame's foot, clear of the button beneath.
  const frame = (await tray.boundingBox())!;
  const tag = (await cue.boundingBox())!;
  expect(tag.y).toBeLessThan(frame.y + frame.height);
  expect(tag.y + tag.height).toBeGreaterThan(frame.y + frame.height);
  expect(tag.x + tag.width).toBeLessThanOrEqual(frame.x + frame.width);
  const nearby = (await page.locator('#nearby-action').boundingBox())!;
  expect(tag.y + tag.height).toBeLessThanOrEqual(nearby.y);
  await tray.evaluate((list) => list.scrollTo(0, list.scrollHeight));
  await expect(cue).toHaveText('More above ↑');
  // Behind an open window it goes with the list.
  await page.locator('.toolbar [data-action="journal"]').click();
  await expect(cue).toBeHidden();
});

/**
 * On a phone what is within reach lay on a reading menu's parchment, a pale slab between the
 * story card, the nearby action and the hints, which are all dark stone. The classic frame's
 * list already matched them. None of its choices answered a press, as the action beneath does.
 */
test('what is within reach is the same dark stone as the action beside it', async ({
  page,
  isMobile,
}) => {
  const save = parseSave(
    JSON.parse(await readFile('tests/fixtures/saves/v11-landing-observed.json', 'utf8')),
  ).state;
  if (isMobile) await page.setViewportSize({ width: 390, height: 844 });
  await ready(page, save);
  await dismiss(page);
  await settled(page);
  const choice = '#action-tray .nearby-choices button';
  await expect(page.locator(choice).first()).toBeVisible();
  await expect(page.locator('#nearby-action')).toBeVisible();
  const lightness = (selector: string) =>
    page.locator(selector).evaluateAll((found) => {
      const [r, g, b] = getComputedStyle(found[0]!)
        .backgroundColor.match(/[\d.]+/g)!
        .map(Number);
      return (r! + g! + b!) / 3;
    });
  // Measured: the card is 44, the hints 40, the list 52; its parchment was 169.
  expect(await lightness('#action-tray')).toBeLessThan(80);
  expect(Math.abs((await lightness(choice)) - (await lightness('#nearby-action')))).toBeLessThan(
    12,
  );
  expect(await readableContrast(page, choice)).toBeGreaterThanOrEqual(4.5);
  expect(await readableContrast(page, `${choice} small`)).toBeGreaterThanOrEqual(4.5);
  // So is the bar it scrolls on in a middling window, with a finger or a mouse.
  await page.setViewportSize({ width: 820, height: 600 });
  await expect
    .poll(() =>
      page
        .locator('#action-tray')
        .evaluate((list) =>
          ['track', 'thumb'].map(
            (part) => getComputedStyle(list, `::-webkit-scrollbar-${part}`).backgroundColor,
          ),
        ),
    )
    .toEqual(['rgb(74, 63, 48)', 'rgb(107, 90, 66)']);
  const still = (await page.locator(choice).first().boundingBox())!;
  await page.mouse.move(still.x + still.width / 2, still.y + still.height / 2);
  await page.mouse.down();
  await expect
    .poll(() => page.locator(choice).evaluateAll((found) => getComputedStyle(found[0]!).transform))
    .toBe('matrix(1, 0, 0, 1, 0, 1)');
  // Letting go elsewhere chooses nothing.
  await page.mouse.move(2, 2);
  await page.mouse.up();
});

// Under a finger the story card, the work and the list held sideways scrolled on the parchment's
// tan bar. On dark stone the bar is stone, and on parchment it stays tan.
test('under a finger a dark surface scrolls on a stone bar', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'under a mouse every bar is stone');
  const save = parseSave(
    JSON.parse(await readFile('tests/fixtures/saves/v11-landing-observed.json', 'utf8')),
  ).state;
  await page.setViewportSize({ width: 844, height: 390 });
  await ready(page, save);
  await dismiss(page);
  await settled(page);
  const bar = (selector: string) =>
    page
      .locator(selector)
      .evaluate((node) =>
        ['track', 'thumb'].map(
          (part) => getComputedStyle(node, `::-webkit-scrollbar-${part}`).backgroundColor,
        ),
      );
  const stone = ['rgb(74, 63, 48)', 'rgb(107, 90, 66)'];
  expect(await bar('.hud-actions')).toEqual(stone);
  expect(await bar('.quest-card')).toEqual(stone);
  await visit(page, 'harbor-entrance');
  await expect(page.locator('.work-body')).toBeVisible();
  expect(await bar('.work-body')).toEqual(stone);
  await dismiss(page);
  await page.locator('.toolbar [data-action="journal"]').click();
  expect(await bar('#overlay .panel > .panel-body')).toEqual([
    'rgb(169, 144, 102)',
    'rgb(88, 64, 39)',
  ]);
});

/**
 * On a window between a phone and the classic frame, the opened story card gave way to a full
 * list within reach until "Show steps" left its title and nothing under it. The two share the
 * height, each scrolls, and each says so; so does the classic frame's list where it is capped.
 */
test('an opened story and a full list within reach share a middling window', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Windows wider than a phone');
  const save = parseSave(
    JSON.parse(await readFile('tests/fixtures/saves/v11-landing-observed.json', 'utf8')),
  ).state;
  await page.setViewportSize({ width: 820, height: 600 });
  await ready(page, save);
  await dismiss(page);
  await settled(page);
  await expect(page.locator('#toast')).toBeHidden({ timeout: 15_000 });
  await page.locator('.objective-toggle').click();
  const listCue = page.locator('.bottom-center > .tray-more');
  for (const size of [
    { width: 820, height: 600 },
    { width: 720, height: 560 },
  ]) {
    await page.setViewportSize(size);
    // The first step stands whole above the card's pinned links, and the list keeps below.
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const at = (selector: string) =>
              document.querySelector(selector)!.getBoundingClientRect();
            return {
              step: at('.quest-steps li').bottom <= at('.objective-toggle').top + 6,
              apart: at('#action-tray').top >= at('.quest-card').bottom,
              action: at('#action-tray button').bottom <= at('#action-tray').bottom,
            };
          }),
        { message: `${size.width}×${size.height}` },
      )
      .toEqual({ step: true, apart: true, action: true });
    await expect(page.locator('.quest-more')).toHaveText('More below ↓');
    await expect(page.locator('.quest-more')).toBeVisible();
    await expect(listCue).toHaveText('More below ↓');
    await expect(listCue).toBeVisible();
  }
  await page.setViewportSize({ width: 1001, height: 560 });
  await expect(page.locator('.quest-more')).toBeHidden();
  await expect(listCue).toHaveText('More below ↓');
  await expect(listCue).toBeVisible();
});

/**
 * The links to more actions wore a dark line beneath them: the shadow of an underline that is
 * transparent until it is pointed at. They also began three pixels in from the list's edge.
 */
test('links to more actions carry no line until pointed at, and keep the list’s edge', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'a finger does not point');
  await page.setViewportSize({ width: 1280, height: 720 });
  const save = await readFile('tests/fixtures/saves/v11-landing-observed.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  const link = page.locator('.nearby-more-actions .text-button').first();
  await expect(link).toBeVisible();
  await expect(link).toHaveCSS('text-decoration-line', 'none');
  const edges = await page.evaluate(() => {
    const words = document.createRange();
    words.selectNodeContents(document.querySelector('.nearby-more-actions .text-button')!);
    const heading = document.createRange();
    heading.selectNodeContents(document.querySelector('.action-tray > .eyebrow')!);
    return [words, heading].map((range) => range.getBoundingClientRect().left);
  });
  expect(Math.abs(edges[0]! - edges[1]!)).toBeLessThanOrEqual(1);
  await link.hover();
  await expect(link).toHaveCSS('text-decoration-line', 'underline');
});

// The prompt for whoever a walk leads to came up as the traveler reached them, a fifth of a second
// before their own window opened, and lifted everything at the foot of the page for it. The walk
// began with "Resume route" in the same way.
test('a walk ends in what it leads to without its prompt flashing up first', async ({ page }) => {
  // The journey is saved before the window opens, which on a slow device is not soon.
  await page.addInitScript(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      const request = put.apply(this, args);
      const end = performance.now() + 700;
      const hold = () => {
        if (performance.now() < end) this.count().onsuccess = hold;
      };
      hold();
      return request;
    };
  });
  await ready(page);
  await dismiss(page);
  const offered = page.evaluate(
    () =>
      new Promise<string[]>((done) => {
        const seen = new Set<string>();
        const tick = () => {
          const prompt = document.querySelector<HTMLElement>('#nearby-action')!;
          if (prompt.offsetHeight) seen.add(prompt.querySelector('.nearby-name')!.textContent!);
          const resume = document.querySelector<HTMLElement>('[data-action="route-resume"]')!;
          if (resume.offsetHeight) seen.add(resume.textContent!);
          if (document.querySelector('.dialogue-main .conversation-motion')) done([...seen]);
          else requestAnimationFrame(tick);
        };
        tick();
      }),
  );
  await page.locator('.toolbar [data-action="map"]').click();
  await page.locator('.map-destinations [data-value="miriam"]').click();
  const names = await offered;
  expect(names).not.toContain('Miriam');
  expect(names).not.toContain('Resume route');
  // Beside her afterward, she can be spoken to again from the prompt.
  await page.keyboard.press('Escape');
  await expect(page.locator('#nearby-action')).toContainText('Miriam');
});

// On a walk that goes on through a door, the way back out was offered for most of a second just
// inside it: the room was drawn a moment before the walk was taken up again. While it loaded, the
// route's line said "Cross when you are ready." and offered to resume a walk that was going on.
test('a walk through a doorway goes on without a prompt or a route left waiting', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await ready(
    page,
    parseSave(JSON.parse(await readFile('tests/fixtures/saves/v5-carrying-water.json', 'utf8')))
      .state,
  );
  await dismiss(page);
  const offered = page.evaluate(
    () =>
      new Promise<string[]>((done) => {
        const seen = new Set<string>();
        const tick = () => {
          const room = document.querySelector('#game-canvas')!.getAttribute('data-region');
          const prompt = document.querySelector<HTMLElement>('#nearby-action')!;
          if (room === 'bakehouse' && prompt.offsetHeight)
            seen.add(prompt.querySelector('.nearby-name')!.textContent!);
          const resume = document.querySelector<HTMLElement>('[data-action="route-resume"]')!;
          if (resume.offsetHeight) seen.add(resume.textContent!);
          // The satchel is open beside the world all the while; the walk ends in the shelf's own window.
          if (
            document.querySelector('#panel-title, .dialogue-box h2')?.textContent ===
            'The jug shelf'
          )
            done([...seen]);
          else requestAnimationFrame(tick);
        };
        tick();
      }),
  );
  await page.locator('.toolbar [data-action="inventory"]').click();
  await page.getByRole('button', { name: 'Find the return point' }).click();
  const shelf = page.getByRole('dialog', { name: 'The jug shelf' });
  await expect(shelf).toBeVisible({ timeout: 60_000 });
  expect(await offered).toEqual([]);
});

// A walk's line made a third row at the foot of a low window, and lifted what is within reach over
// the corner of the quest card.
test('in a low window a walk leaves what is within reach clear of the quest card', async ({
  page,
}) => {
  const save = await readFile('tests/fixtures/saves/v6-living-capernaum.json', 'utf8');
  for (const [width, height, textSize] of [
    [720, 450, 'standard'],
    [720, 421, 'large'],
    [800, 500, 'large'],
  ] as const) {
    await page.setViewportSize({ width, height });
    await ready(page, parseSave(JSON.parse(save)).state);
    await dismiss(page);
    await settled(page);
    await page.evaluate((size) => (document.documentElement.dataset.textSize = size), textSize);
    // A notice shortens the card while it stands.
    await expect(page.locator('#toast')).toBeHidden({ timeout: 20_000 });
    await expect(page.locator('#nearby-action')).toBeVisible();
    // Offered before the walk began, the prompt stays beside its line. Both are measured on the
    // frame the line comes up, as so short a walk can be over by the next look at the page.
    const measured = page.evaluate(
      () =>
        new Promise<{ name: string; shown: boolean; clear: boolean }[]>((done) => {
          const look = () => {
            if (!document.querySelector<HTMLElement>('#travel-status')!.offsetHeight)
              return requestAnimationFrame(look);
            const card = document.querySelector('.quest-card')!.getBoundingClientRect();
            return done(
              ['#nearby-action', '#travel-status'].map((name) => {
                const rect = document.querySelector(name)!.getBoundingClientRect();
                return {
                  name,
                  shown: rect.height > 0,
                  clear: rect.left >= card.right || rect.top >= card.bottom,
                };
              }),
            );
          };
          look();
        }),
    );
    await page.mouse.click(width * 0.66, height * 0.6);
    const rows = await measured;
    expect(rows, `${width}×${height} ${textSize}`).toEqual([
      { name: '#nearby-action', shown: true, clear: true },
      { name: '#travel-status', shown: true, clear: true },
    ]);
    await expect(page.locator('#travel-status')).toBeHidden({ timeout: 30_000 });
    // Once the walk is over the hints and their help button are back.
    await expect(page.locator('.control-hints')).toBeVisible();
  }
});
