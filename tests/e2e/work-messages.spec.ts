import { test, expect, type Locator, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { parseSave } from '../../src/persistence/schema';
import { transition } from '../../src/game/quest';
import { campaignLayout, layoutObstacles } from '../../src/content/campaign/layouts';
import { REST_LAYOUTS } from '../../src/game/galilee/arrangement';
import { WalkGrid } from '../../src/game/pathfinding';
import { rememberPosition } from '../../src/game/road/progress';
import { arrangedShelter, chosenShelter, preparedSpring } from '../helpers/galilee';
import { ready, visit, dismiss, settled, exported } from '../helpers/connection-browser';

async function activate(control: Locator, touch: boolean) {
  if (touch) await control.tap();
  else {
    await control.focus();
    await control.press('Enter');
  }
}

async function leaveWork(page: Page, touch: boolean) {
  if (touch) await page.getByRole('button', { name: 'Close menu', exact: true }).tap();
  else await page.keyboard.press('Escape');
  await settled(page);
  await expect(page.locator('.work-panel')).toHaveCount(0);
}

test('accepted channel turns stay readable in Messages after leaving compact work', async ({
  page,
  isMobile,
}, info) => {
  const id = isMobile ? 'north' : 'entry';
  const state = preparedSpring();
  const text = isMobile
    ? 'The north channel turned. Open ends: east / south.'
    : 'The entry channel turned. Open ends: east / west.';
  await ready(page, state);
  await visit(page, 'channel-' + id);
  const baseline = await exported(page);
  expect(baseline.galilee.spring.turns[id]).toBe(0);
  const expected = transition(baseline, {
    type: 'galilee-turn',
    id,
    expected: baseline.galilee.spring.turns[id],
  });
  expect(expected).not.toBe(baseline);
  // Revisit the same reached target through the native map path; no new approach is needed.
  await visit(page, 'channel-' + id);
  const turn = page.locator('.work-actions [data-action="galilee-turn"]');
  await turn.focus();
  await activate(turn, isMobile);
  await settled(page);
  await expect(turn).toHaveAttribute('data-value', id + ':1');
  await expect(turn).toBeFocused();
  await expect(page.locator('.work-result')).toHaveText(
    isMobile ? 'Open ends: east / south.' : 'Open ends: east / west.',
  );
  await expect(page.locator('#toast')).toHaveText(text);
  const player = page.locator('#minimap-player');
  const position = await player.getAttribute('transform');
  await leaveWork(page, isMobile);
  await activate(page.getByRole('button', { name: 'Recent game messages', exact: true }), isMobile);
  const outcome = page.locator('.message-list li').filter({ hasText: text });
  await expect(outcome).toHaveCount(1);
  await expect(outcome).toHaveText(text);
  await expect(outcome.locator('.message-repeat')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Close menu', exact: true })).toBeFocused();
  await expect(player).toHaveAttribute('transform', position!);
  await page.screenshot({ path: info.outputPath('channel-outcome-message.png') });
  const after = await exported(page);
  expect(after.galilee).toEqual(expected.galilee);
  expect(after.journal).toEqual(expected.journal);
  expect(after.campaign).toEqual(state.campaign);
  expect(after.episode).toEqual(state.episode);
  expect(after.inventory).toEqual(state.inventory);
  expect({ ...after, playTime: baseline.playTime }).toEqual(expected);
});

test('accepted screen outcomes retain their site while passive previews stay silent', async ({
  page,
  isMobile,
}, info) => {
  const site = isMobile ? 'breeze' : 'shade';
  const title = isMobile ? 'The open resting place' : 'The olive shade';
  const text = title + ' · Screen moved to the west side.';
  const state = arrangedShelter(chosenShelter(undefined, site), 2);
  if (isMobile) {
    // Stand east of the seat, clear of both real screen footprints. The usual
    // approach cell is covered when the south screen moves west.
    state.position = { x: REST_LAYOUTS[site].x + 2, z: REST_LAYOUTS[site].z };
    rememberPosition(state, 'roadside-farm');
    const turned = transition(state, { type: 'galilee-screen', expected: 2 });
    expect(turned).not.toBe(state);
    const layout = campaignLayout(state.region)!;
    for (const arrangement of [state, turned])
      expect(
        new WalkGrid(
          layoutObstacles(arrangement),
          layout.terrain,
          layout.bounds.min,
          layout.bounds.max,
        ).walkable(state.position),
      ).toBe(true);
  }
  await ready(page, state);
  await visit(page, 'rest-' + site);
  const baseline = await exported(page);
  if (isMobile) expect(baseline.position).toEqual(state.position);
  expect(baseline.galilee.shelter.screen).toBe(2);
  const expected = transition(baseline, {
    type: 'galilee-screen',
    expected: baseline.galilee.shelter.screen,
  });
  expect(expected).not.toBe(baseline);
  await visit(page, 'rest-' + site);
  const move = page.locator('.work-actions [data-action="galilee-screen"]');
  await move.focus();
  await activate(move, isMobile);
  await settled(page);
  await expect(move).toHaveAttribute('data-value', '3');
  await expect(move).toBeFocused();
  await expect(page.locator('.work-result')).toHaveText(
    'Screen moved. Check the approach when you are ready.',
  );
  await expect(page.locator('#toast')).toHaveText(text);
  const player = page.locator('#minimap-player');
  const position = await player.getAttribute('transform');
  const messages = page.getByRole('button', { name: 'Recent game messages', exact: true });
  await leaveWork(page, isMobile);
  await activate(messages, isMobile);
  await expect(page.locator('.message-list li').filter({ hasText: text })).toHaveText(text);
  await expect(page.getByRole('button', { name: 'Close menu', exact: true })).toBeFocused();
  await expect(player).toHaveAttribute('transform', position!);

  await dismiss(page);
  await visit(page, 'rest-' + site);
  await page.locator('.screen-preview-controls summary').click();
  const east = page.locator('[data-action="work-preview"][data-value="1"]');
  await east.focus();
  await activate(east, isMobile);
  await settled(page);
  await expect(east).toBeFocused();
  await expect(page.locator('#game-canvas')).toHaveAttribute('data-work-preview', '1');
  await expect(move).toHaveAttribute('data-value', '3');
  await activate(page.locator('[data-action="work-preview-cancel"]'), isMobile);
  await settled(page);
  await expect(page.locator('#game-canvas')).toHaveAttribute('data-work-preview', '');
  await expect(move).toHaveAttribute('data-value', '3');
  const beforeReading = await player.getAttribute('transform');
  await leaveWork(page, isMobile);
  await activate(messages, isMobile);
  const screenMessages = page
    .locator('.message-list li')
    .filter({ hasText: 'Screen moved to the' });
  await expect(screenMessages).toHaveCount(1);
  await expect(screenMessages).toHaveText(text);
  await expect(screenMessages.locator('.message-repeat')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Close menu', exact: true })).toBeFocused();
  await expect(player).toHaveAttribute('transform', beforeReading!);
  await page.screenshot({ path: info.outputPath('screen-outcome-message.png') });
  const after = await exported(page);
  expect(after.galilee).toEqual(expected.galilee);
  expect(after.journal).toEqual(expected.journal);
  expect(after.campaign).toEqual(state.campaign);
  expect(after.episode).toEqual(state.episode);
  expect(after.inventory).toEqual(state.inventory);
  expect({ ...after, playTime: baseline.playTime }).toEqual(expected);
});

// In the classic desktop frame a notice was centred on the window, and at 1001×560 it ran
// 96px across the work panel's title; the arrival card ran a few pixels under its edge.
test('a notice raised at work, and the arrival card, stand in the world beside the work panel', async ({
  page,
  isMobile,
}, info) => {
  test.skip(isMobile, 'the classic frame and its side-docked work panel are desktop only');
  await ready(page, preparedSpring());
  await page.setViewportSize({ width: 1001, height: 560 });
  await visit(page, 'channel-entry');
  // The road's arrival card, still up as the work opens, stands clear of the panel too. On a
  // slow machine it may have gone by then; one is then set up as the game sets it, and measured.
  const cardRight = await page.evaluate(() => {
    let inner = document.querySelector<HTMLElement>('.chapter-card .chapter-card-inner');
    let made: HTMLElement | undefined;
    if (!inner) {
      made = document.createElement('div');
      made.className = 'chapter-card is-in';
      made.innerHTML =
        '<div class="chapter-card-inner"><p class="chapter-card-eyebrow">Vines and terraces</p>' +
        '<h2 class="chapter-card-title">The Galilean road</h2></div>';
      document.querySelector('#ui')!.append(made);
      inner = made.querySelector<HTMLElement>('.chapter-card-inner')!;
    }
    const right = inner.getBoundingClientRect().right;
    made?.remove();
    return right;
  });
  const panel = await page.locator('.work-panel').boundingBox();
  expect(cardRight).toBeLessThanOrEqual(panel!.x);
  const turn = page.locator('.work-actions [data-action="galilee-turn"]');
  for (const [width, height] of [
    [1001, 560],
    [1280, 800],
    [1440, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    await turn.focus();
    await turn.press('Enter');
    await settled(page);
    const notice = page.locator('#toast');
    await expect(notice).toBeVisible();
    await expect(notice).toContainText('The entry channel turned.');
    const apart = async () => {
      const [a, b] = await Promise.all([
        notice.boundingBox(),
        page.locator('.work-panel').boundingBox(),
      ]);
      if (!a || !b) return `missing ${a ? 'work panel' : 'notice'}`;
      return a.x >= 0 && a.x + a.width <= b.x
        ? 'apart'
        : `notice ${Math.round(a.x)}–${Math.round(a.x + a.width)}, panel from ${Math.round(b.x)}`;
    };
    await expect.poll(apart, { message: `${width}×${height}` }).toBe('apart');
    await page.screenshot({ path: info.outputPath(`work-notice-${width}x${height}.png`) });
  }
});

/**
 * On a phone the landing's plan filled the work panel and what could be done with the plank lay
 * out of sight beneath it, with nothing to say so; and a closed fold had twice the room below its
 * name that it had above.
 */
test('a work panel shows its actions first and says what waits below', async ({ page }, info) => {
  const phone = info.project.name === 'mobile-chromium';
  const save = await readFile('tests/fixtures/saves/v11-landing-observed.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await page
    .locator('[data-action="navigate"][data-value="harbor-plank"]')
    .first()
    .evaluate((button: HTMLElement) => button.click());
  const panel = page.locator('.work-panel');
  const cue = panel.locator('.reading-more');
  await expect(panel.locator('.harbor-plan')).toBeVisible();
  const measure = () =>
    panel.evaluate((node) => {
      const box = (selector: string) => node.querySelector(selector)!.getBoundingClientRect();
      const words = (summary: Element) => {
        const range = document.createRange();
        range.selectNodeContents(summary);
        return range.getBoundingClientRect();
      };
      const [first, second] = [...node.querySelectorAll('details')];
      const name = words(first!.querySelector('summary')!);
      const [above, below] = [
        name.top - first!.getBoundingClientRect().top,
        second!.getBoundingClientRect().top - name.bottom,
      ];
      const [action, footer] = [box('.work-actions button'), box('.work-footer button')];
      return {
        actionsSeen: box('.work-actions').bottom <= box('.work-body').bottom,
        foldUneven: Math.abs(above - below) > 3,
        footerInset: Math.round(footer.left - action.left),
      };
    });
  await expect.poll(measure).toEqual({ actionsSeen: true, foldUneven: false, footerInset: 0 });
  if (!phone) return;
  await expect(cue).toHaveText('More below ↓');
  await expect(cue).toBeVisible();
  await panel.locator('.work-body').evaluate((body) => body.scrollTo(0, body.scrollHeight));
  await expect(cue).toBeHidden();
  // Held wide, a small phone showed its title and its two buttons with nothing between them.
  await panel.locator('.work-body').evaluate((body) => body.scrollTo(0, 0));
  for (const [width, height] of [
    [844, 390],
    [568, 320],
  ]) {
    await page.setViewportSize({ width: width!, height: height! });
    await expect
      .poll(
        () =>
          panel.evaluate((node) => {
            const body = node.querySelector('.work-body')!.getBoundingClientRect();
            const action = node.querySelector('.work-actions button')!.getBoundingClientRect();
            return action.top >= body.top && action.bottom <= body.bottom;
          }),
        { message: `the first action at ${width}×${height}` },
      )
      .toBe(true);
    await page.screenshot({ path: info.outputPath(`work-panel-${width}.png`), scale: 'css' });
  }
});

// In a short window the work panel reaches higher, and it rose over an arrival card still up.
test('an arrival card steps clear of the work panel in a short window', async ({ page }) => {
  // The card stays up for as long as this looks, however slow the machine.
  await page.addInitScript(() => {
    const later = window.setTimeout.bind(window);
    window.setTimeout = ((run: TimerHandler, wait = 0, ...rest: unknown[]) =>
      later(run, wait >= 3000 && wait < 30_000 ? 300_000 : wait, ...rest)) as typeof setTimeout;
  });
  await ready(page, preparedSpring());
  await dismiss(page);
  await expect(page.locator('.chapter-card')).toHaveCount(1);
  await visit(page, 'channel-entry');
  await expect(page.locator('.work-panel')).toBeVisible();
  for (const [width, height] of [
    [390, 440],
    [390, 500],
    [600, 460],
    [390, 844],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const card = document.querySelector('.chapter-card')!;
            const words = card.querySelector('.chapter-card-inner')!.getBoundingClientRect();
            const work = document.querySelector('.work-panel')!.getBoundingClientRect();
            const over =
              Math.min(words.right, work.right) - Math.max(words.left, work.left) > 1 &&
              Math.min(words.bottom, work.bottom) - Math.max(words.top, work.top) > 1;
            return over && getComputedStyle(card).visibility !== 'hidden';
          }),
        `${width}×${height}`,
      )
      .toBe(false);
  }
});

/** What a test saw after a click: how often the panel was gone, and the click marked. */
type Clicked = { panelGone: number; marked: number };
test('choosing the thing already being looked at keeps its panel open', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'The corner that names what is under the mouse belongs to a mouse.');
  test.setTimeout(120_000);
  const save = await readFile('tests/fixtures/saves/v10-return-visits.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await visit(page, 'rest-supplies');
  const panel = page.locator('.work-panel');
  await expect(panel.getByRole('heading', { name: 'The resting supplies' })).toBeVisible();
  // Move over the world until the corner names the supplies, as a player would.
  const hint = page.locator('.world-action-hint:not([hidden])');
  const canvas = (await page.locator('#game-canvas').boundingBox())!;
  let at: { x: number; y: number } | undefined;
  await expect(async () => {
    for (let down = 0.3; down < 0.75 && !at; down += 0.05)
      for (let across = 0.25; across < 0.65 && !at; across += 0.03) {
        const spot = { x: canvas.width * across, y: canvas.height * down };
        await page.mouse.move(spot.x, spot.y);
        await page.waitForTimeout(30);
        if (/Resting supplies/.test((await hint.allTextContents()).join())) at = spot;
      }
    expect(at).toBeDefined();
  }).toPass({ timeout: 60_000 });
  await page.evaluate(() => {
    const seen = window as unknown as Clicked;
    seen.panelGone = 0;
    seen.marked = 0;
    new MutationObserver(() => {
      if (!document.querySelector('.work-panel')) seen.panelGone++;
    }).observe(document.querySelector('#overlay')!, { childList: true, subtree: true });
    const mark = document.querySelector<HTMLElement>('.world-click-feedback')!;
    new MutationObserver(() => {
      if (!mark.hidden && mark.dataset.kind === 'object') seen.marked++;
    }).observe(mark, { attributes: true });
  });
  await page.mouse.click(at!.x, at!.y);
  // The click is heard, with the mark any other thing chosen in the world is given.
  await expect
    .poll(() => page.evaluate(() => (window as unknown as Clicked).marked))
    .toBeGreaterThan(0);
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => (window as unknown as Clicked).panelGone)).toBe(0);
  await expect(panel.getByRole('heading', { name: 'The resting supplies' })).toBeVisible();
  // It is left the usual way.
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
});
