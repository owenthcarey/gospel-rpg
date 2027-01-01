import { test, expect, type Page } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { newGame } from '../../src/game/types';
import { makeSave, parseSave } from '../../src/persistence/schema';
import { SCENE_IDS } from '../../src/game/episode/types';
import { onLake } from '../helpers/journey';
import {
  ready,
  settled,
  visit,
  dismiss,
  exported,
  readableContrast,
} from '../helpers/connection-browser';
import { district, gateway } from '../helpers/campaign';

/** Paused worlds render at 10 Hz; allow composition and its occlusion pass to settle. */
async function capture(page: Page, path: string) {
  await page.waitForTimeout(250);
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
  });
  await page.screenshot({ path, scale: 'css', animations: 'disabled' });
}

test('named-person framing survives resize, a failed region load and a return visit without changing story state', async ({
  page,
}, info) => {
  test.setTimeout(180_000);
  const state = gateway(district(), 'to-bakehouse');
  await ready(page, state);
  await visit(page, 'hannah');
  const canvas = page.locator('#game-canvas');
  await expect(canvas).toHaveAttribute('data-conversation', 'hannah');
  await expect(page.locator('.speaker-portrait')).toHaveAttribute('src', /hannah.webp$/);
  await readableContrast(page, '.conversation-motion');
  await page.getByRole('button', { name: 'Pause motion', exact: true }).click();
  const frozen = await canvas.getAttribute('data-conversation-time');
  if (info.project.name === 'mobile-chromium')
    await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.getByRole('button', { name: 'Resume motion', exact: true })).toBeInViewport();
  await page.waitForTimeout(300);
  expect(await canvas.getAttribute('data-conversation-time')).toBe(frozen);
  await expect(page.locator('#toast')).toBeHidden();
  await capture(page, info.outputPath('conversation-hannah.png'));
  await dismiss(page);
  await expect(canvas).not.toHaveAttribute('data-conversation');
  await page.route('**/house.glb', (route) => route.abort());
  // The door is walked through on arrival; the lanes cannot load, so the traveler stays inside.
  await page.locator('.toolbar [data-action="map"]').click();
  await page.locator('.map-destinations [data-value="bakehouse-exit"]').click();
  await expect(page.locator('#toast')).toBeVisible({ timeout: 60_000 });
  await settled(page);
  await expect(canvas).toHaveAttribute('data-region', 'bakehouse');
  await expect(canvas).not.toHaveAttribute('data-conversation');
  await page.unroute('**/house.glb');
  await dismiss(page);
  await visit(page, 'hannah');
  await expect(canvas).toHaveAttribute('data-conversation', 'hannah');
  await expect(page.getByRole('button', { name: 'Pause motion', exact: true })).toBeVisible();
  const saved = await exported(page);
  expect(saved.campaign.table).toEqual(state.campaign.table);
  expect(saved.campaign.walk).toEqual(state.campaign.walk);
  expect(saved.episode).toEqual(state.episode);
  expect(saved.harbor).toEqual(state.harbor);
});

test('nearby conversations keep identities, motion pause and camera recovery through menus and reload', async ({
  page,
}, info) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await ready(page, newGame());
  await visit(page, 'simon');
  const canvas = page.locator('#game-canvas');
  await expect(canvas).toHaveAttribute('data-conversation', 'simon');
  const portrait = page.locator('.speaker-portrait');
  await expect(portrait).toBeVisible();
  await expect
    .poll(() =>
      portrait.evaluate((img) => ({
        loaded: (img as HTMLImageElement).complete,
        width: (img as HTMLImageElement).naturalWidth,
      })),
    )
    // Chatheads render at 96 px; desktop conversation shows them pixel for pixel.
    .toEqual({ loaded: true, width: 96 });
  const time = Number(await canvas.getAttribute('data-conversation-time'));
  await expect
    .poll(async () => Number(await canvas.getAttribute('data-conversation-time')))
    .toBeGreaterThan(time + 0.1);
  await page.getByRole('button', { name: 'Pause motion', exact: true }).click();
  const frozen = await canvas.getAttribute('data-conversation-time');
  await page.waitForTimeout(450);
  expect(await canvas.getAttribute('data-conversation-time')).toBe(frozen);
  await expect(page.locator('.dialogue-choices button').first()).toBeVisible();
  await expect(page.locator('#toast')).toBeHidden();
  await capture(page, info.outputPath('conversation-simon.png'));
  await page.getByRole('button', { name: 'Resume motion', exact: true }).click();
  await expect
    .poll(async () => Number(await canvas.getAttribute('data-conversation-time')))
    .toBeGreaterThan(Number(frozen));
  await page.getByRole('button', { name: 'Leave conversation', exact: true }).click();
  await expect(canvas).not.toHaveAttribute('data-conversation');
  await page.getByRole('button', { name: 'Settings and saves' }).click();
  await page.locator('[data-setting="reducedMotion"]').check();
  await page.locator('[data-setting="textSize"]').selectOption('large');
  await dismiss(page);
  await visit(page, 'simon');
  await expect(canvas).toHaveAttribute('data-conversation-time', '0.00');
  const panel = page.getByRole('dialog');
  const rect = await panel.boundingBox(),
    size = page.viewportSize()!;
  expect(rect!.x).toBeGreaterThanOrEqual(0);
  expect(rect!.x + rect!.width).toBeLessThanOrEqual(size.width + 1);
  expect(rect!.y + rect!.height).toBeLessThanOrEqual(size.height + 1);
  await capture(page, info.outputPath('conversation-large-still.png'));
  await page.reload();
  await page.getByRole('button', { name: 'Continue your journey' }).click();
  await settled(page);
  await expect(canvas).not.toHaveAttribute('data-conversation');
  await visit(page, 'miriam');
  await expect(canvas).toHaveAttribute('data-conversation', 'miriam');
  await expect(page.locator('.speaker-portrait')).toHaveAttribute('src', /miriam.webp$/);
  await capture(page, info.outputPath('conversation-miriam.png'));
  expect(errors).toEqual([]);
});

test('all ten Into the deep compositions remain complete and readable at desktop, portrait and short landscape sizes', async ({
  page,
}, info) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const s = onLake();
  await page.goto('/');
  await page.getByRole('button', { name: 'Saves & settings' }).click();
  await page.locator('[data-setting="quality"]').selectOption('low');
  await page.locator('[data-setting="reducedMotion"]').check();
  await page.locator('#import-save').setInputFiles({
    name: 'presence-scenes.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(makeSave(s))),
  });
  await settled(page);
  await expect(page.locator('#toast')).toBeHidden();
  const records = [];
  for (const id of SCENE_IDS) {
    await expect(page.locator('#game-canvas')).toHaveAttribute('data-checkpoint', id);
    await expect(page.locator('.scene-continue')).toBeVisible();
    await expect(page.locator('.quest-card')).toBeHidden();
    await expect(page.locator('#game-canvas')).toHaveAttribute('data-lake-time', id + ':0.00');
    const rect = await page.locator('#scene-controls').boundingBox(),
      size = page.viewportSize()!;
    expect(rect!.y + rect!.height).toBeLessThanOrEqual(size.height + 1);
    records.push({ id, width: size.width, height: size.height, panel: rect });
    await capture(page, info.outputPath('lake-' + id + '.png'));
    if (info.project.name === 'mobile-chromium') {
      await page.setViewportSize({ width: 844, height: 390 });
      await expect(page.locator('.scene-continue')).toBeVisible();
      await expect(page.locator('.quest-card')).toBeHidden();
      await capture(page, info.outputPath('landscape-' + id + '.png'));
      await page.setViewportSize({ width: 390, height: 844 });
    }
    await page.locator('.scene-continue').click();
    await settled(page);
  }
  await expect(page.locator('#game-canvas')).toHaveAttribute('data-region', 'capernaum');
  await writeFile(info.outputPath('reading-compositions.json'), JSON.stringify(records, null, 2));
  expect(errors).toEqual([]);
});

/**
 * Ruth, met again after her story, spoke from a dark-headed window on the right while the
 * story's own people spoke in the chat dialogue at the foot of the world.
 */
test('people met again speak in the same chat dialogue as the story', async ({ page }, info) => {
  const desktop = info.project.name === 'chromium';
  const save = await readFile('tests/fixtures/saves/v6-living-capernaum.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await visit(page, 'ruth');
  const canvas = page.locator('#game-canvas');
  await expect(canvas).toHaveAttribute('data-conversation', 'ruth');
  const panel = page.locator('.conversation-context');
  await expect(panel).toBeVisible();
  const layout = await panel.evaluate((box) => {
    const r = box.getBoundingClientRect();
    const name = box.querySelector('h2')!;
    const head = box.querySelector('.context-portrait')!.getBoundingClientRect();
    const eyebrowNode = box.querySelector('.panel-header .eyebrow')!;
    const eyebrow = eyebrowNode.getBoundingClientRect();
    return {
      bottom: innerHeight - r.bottom,
      left: r.left,
      tabsClear: r.right <= document.querySelector('.toolbar')!.getBoundingClientRect().left,
      colour: getComputedStyle(name).color,
      headLeft: head.right <= name.getBoundingClientRect().left,
      nameFirst: name.getBoundingClientRect().top < eyebrow.top,
      // Under her name, who she is, as the story's own dialogue introduces its speakers.
      title: getComputedStyle(eyebrowNode).display === 'none' ? '' : eyebrowNode.textContent,
      header: getComputedStyle(box.querySelector('.panel-header')!).backgroundImage,
    };
  });
  // Every screen shares the dialogue's parchment and maroon name; the desktop docks it in the
  // chatbox's place at the lower left, clear of the side tabs.
  expect(layout.header).toBe('none');
  expect(layout.colour).toBe('rgb(128, 0, 0)');
  expect(layout.title).toBe('Neighbor in the courtyard');
  expect(layout.nameFirst).toBe(true);
  if (!desktop) return;
  expect(Math.abs(layout.bottom)).toBeLessThanOrEqual(1);
  expect(Math.abs(layout.left)).toBeLessThanOrEqual(1);
  expect(layout.tabsClear).toBe(true);
  expect(layout.headLeft).toBe(true);
  // With nothing to answer, her words end on the dialogue's lone blue line that continues.
  const onward = panel.locator('.context-actions button');
  await expect(onward).toHaveCount(1);
  await expect(onward).toHaveText('Click here to continue');
  await capture(page, info.outputPath('conversation-ruth.png'));
  await page.keyboard.press('Space');
  await expect(panel).toBeHidden();
  // A neighbour's answer is the dialogue's plain blue line on its band, not a brown button.
  await visit(page, 'amos');
  await expect(canvas).toHaveAttribute('data-conversation', 'amos');
  await page.mouse.move(2, 2);
  const answer = await panel.locator('.context-actions').evaluate((list) => {
    const s = getComputedStyle(list.querySelector('button')!);
    return {
      band: getComputedStyle(list).backgroundColor,
      count: list.querySelectorAll('button').length,
      line: [s.backgroundColor, s.boxShadow, s.fontWeight, s.color].join('|'),
    };
  });
  expect(answer).toEqual({
    band: 'rgb(187, 165, 122)',
    count: 1,
    line: 'rgba(0, 0, 0, 0)|none|400|rgb(0, 0, 192)',
  });
  // Space and the number keys answer as in the story's dialogue, and the notice an answer
  // raises has its own row rather than squeezing the speech out of the chatbox.
  await page.keyboard.press('Space');
  await expect(panel.locator('.context-actions button')).toHaveCount(2);
  await expect(page.locator('#toast')).toBeVisible();
  const fit = await panel.evaluate((box) => {
    const lead = box.querySelector('.panel-lead')!.getBoundingClientRect();
    const body = box.querySelector('.panel-body')!.getBoundingClientRect();
    const toast = box.querySelector('#toast')!.getBoundingClientRect();
    const head = box.querySelector('.context-portrait')!.getBoundingClientRect();
    return {
      speechShown: lead.top >= body.top - 1 && lead.height > 20,
      besideHead: toast.left >= head.right,
      underAnswers: toast.top >= body.bottom - 1,
    };
  });
  expect(fit).toEqual({ speechShown: true, besideHead: true, underAnswers: true });
  await page.keyboard.press('2');
  await expect(panel.locator('.panel-lead')).toContainText('The outer lane is a little longer');
});

test('the story dialogue takes the chatbox place, clear of the side tabs', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'chromium', 'The chatbox and side tabs share the desktop frame.');
  await ready(page);
  await visit(page, 'simon');
  const box = page.locator('.dialogue-box');
  await expect(box).toBeVisible();
  const layout = await box.evaluate((node) => {
    const r = node.getBoundingClientRect();
    const tabs = document.querySelector('.toolbar')!.getBoundingClientRect();
    return { left: r.left, bottom: innerHeight - r.bottom, right: r.right, tabs: tabs.left };
  });
  expect(Math.abs(layout.left)).toBeLessThanOrEqual(1);
  expect(Math.abs(layout.bottom)).toBeLessThanOrEqual(1);
  expect(layout.right).toBeLessThanOrEqual(layout.tabs);
  await page.setViewportSize({ width: 1001, height: 600 });
  await expect
    .poll(() =>
      box.evaluate(
        (node) =>
          node.getBoundingClientRect().right <=
          document.querySelector('.toolbar')!.getBoundingClientRect().left,
      ),
    )
    .toBe(true);
});

test('a phone held wide gives the speech the dialogue’s full width', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile-chromium', 'A phone held wide is a touch layout.');
  await page.setViewportSize({ width: 844, height: 390 });
  await ready(page);
  await visit(page, 'simon');
  const box = page.locator('.dialogue-box');
  await expect(box).toBeVisible();
  const layout = await box.evaluate((node) => {
    const r = (selector: string) => node.querySelector(selector)!.getBoundingClientRect();
    const frame = node.getBoundingClientRect(),
      head = r('.dialogue-portrait'),
      text = r('.dialogue-text'),
      choices = r('.dialogue-choices');
    return {
      frame: frame.width,
      text: text.width,
      underHead: text.left < head.right && text.top >= head.bottom - 1,
      choicesShown: [...node.querySelectorAll('.dialogue-choices button')].filter(
        (button) => button.getBoundingClientRect().bottom <= frame.bottom,
      ).length,
      choicesLeft: choices.left < head.right,
    };
  });
  // The chathead once stood in a full-height column, leaving the words a 239px strip.
  expect(layout.underHead).toBe(true);
  expect(layout.choicesLeft).toBe(true);
  expect(layout.text).toBeGreaterThan(layout.frame * 0.85);
  expect(layout.choicesShown).toBeGreaterThanOrEqual(2);
});

/**
 * A touch screen keeps the last tap as a hover. Tapping through a conversation once left the
 * answer drawn next beneath the finger lit as though it were already chosen.
 */
test('a phone lights no answer under a finger that has not chosen it', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile-chromium', 'Only a touch screen keeps a stale hover.');
  await page.setViewportSize({ width: 844, height: 390 });
  await ready(page);
  expect(await page.evaluate(() => matchMedia('(hover: none)').matches)).toBe(true);
  await visit(page, 'simon');
  const answer = page.locator('#ui .dialogue-choices button').nth(1);
  await expect(answer).toBeVisible();
  await answer.hover();
  expect(await answer.evaluate((node) => node.matches(':hover'))).toBe(true);
  const look = await answer.evaluate((node) => ({
    background: getComputedStyle(node).backgroundColor,
    text: getComputedStyle(node).color,
    index: getComputedStyle(node.querySelector('.choice-index')!).color,
  }));
  expect(look).toEqual({
    background: 'rgba(0, 0, 0, 0)',
    text: 'rgb(0, 0, 0)',
    index: 'rgb(128, 0, 0)',
  });
  // A key still lights the answer it reaches.
  await page.keyboard.press('ArrowDown');
  await expect
    .poll(() =>
      page.evaluate(() =>
        [...document.querySelectorAll('#ui .dialogue-choices button')].some(
          (node) =>
            node.matches(':focus-visible') &&
            getComputedStyle(node).backgroundColor === 'rgb(134, 113, 76)',
        ),
      ),
    )
    .toBe(true);
});

/**
 * A chathead is drawn pixel for pixel only at its own size. A transparent border once took four
 * pixels from it in the desktop frame, and on phones nearest-neighbor scaling broke its one-pixel
 * outline into dots.
 */
test('chatheads are drawn at their own size in the desktop frame and smoothly elsewhere', async ({
  page,
  isMobile,
}) => {
  const drawn = async () => {
    const portrait = page.locator('.speaker-portrait');
    await expect
      .poll(() => portrait.evaluate((img) => (img as HTMLImageElement).naturalWidth))
      .toBe(96);
    return portrait.evaluate((img) => {
      const rect = img.getBoundingClientRect();
      return {
        width: rect.width,
        height: rect.height,
        rendering: getComputedStyle(img).imageRendering,
      };
    });
  };
  const check = async () => {
    const head = await drawn();
    if (isMobile) expect(head.rendering).not.toBe('pixelated');
    else expect(head).toEqual({ width: 96, height: 112, rendering: 'pixelated' });
  };
  await ready(page, newGame());
  await visit(page, 'simon');
  await check();
  // Someone met again speaks in the conversation window, whose head once had a border.
  const save = await readFile('tests/fixtures/saves/v6-living-capernaum.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await visit(page, 'ruth');
  await expect(page.locator('.conversation-context .speaker-portrait')).toBeVisible();
  await check();
});

/** A conversation's close button sat left of its Pause motion button, not in the window's corner. */
test('a conversation keeps its close button in the window’s top-right corner', async ({
  page,
  isMobile,
}) => {
  const save = await readFile('tests/fixtures/saves/v8-living-galilee-complete.json', 'utf8');
  if (isMobile) await page.setViewportSize({ width: 844, height: 390 });
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await settled(page);
  await page.locator('#nearby-action').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: 'Close menu', exact: true })).toBeVisible();
  const corner = await dialog.evaluate((panel) => {
    const right = (node: Element) => node.getBoundingClientRect().right;
    const header = [...panel.querySelectorAll('header button')];
    return {
      close: Math.round(right(panel.querySelector('[data-action="close"]')!)),
      rightmost: Math.round(Math.max(...header.map(right))),
      motion: Math.round(right(panel.querySelector('.conversation-motion')!)),
    };
  });
  expect(corner.close).toBe(corner.rightmost);
  expect(corner.motion).toBeLessThan(corner.close);
});

/** On a phone, a neighbour's lone “Tap here to continue” sat at the left of its band. */
test('a lone prompt to continue stands centred in its band', async ({ page }) => {
  const save = await readFile('tests/fixtures/saves/v8-living-galilee-complete.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await settled(page);
  await page.locator('#nearby-action').click();
  const prompt = page.getByRole('button', { name: /here to continue/ });
  await expect(prompt).toBeVisible();
  const sides = await prompt.evaluate((button) => {
    const words = document.createRange();
    words.selectNodeContents(button);
    const text = words.getBoundingClientRect(),
      box = button.getBoundingClientRect();
    return Math.abs(text.left - box.left - (box.right - text.right));
  });
  expect(sides).toBeLessThanOrEqual(2);
});

/**
 * The story's narration spoke from the left of the same box in which every person's words stand
 * centred, kept to 18px when large reading raised a person's to 24, and on a phone its answers
 * were smaller than a person's.
 */
test('a story’s narration reads as every line of the dialogue does', async ({ page }, info) => {
  const save = await readFile('tests/fixtures/saves/v4-complete-episode.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await settled(page);
  await page.locator('#nearby-action').click();
  const text = page.locator('.dialogue-overlay .dialogue-text');
  await expect(text).toBeVisible();
  await expect(page.locator('.dialogue-overlay')).not.toHaveClass(/conversation-overlay/);
  const read = () =>
    page.evaluate(() => {
      const box = document.querySelector('.dialogue-main')!.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(document.querySelector('#dialogue-speaker')!);
      const title = range.getBoundingClientRect();
      const style = (selector: string) => getComputedStyle(document.querySelector(selector)!);
      return {
        align: style('.dialogue-text').textAlign,
        // The title's middle against the speech's: off by no more than a pixel.
        off: Math.abs((title.left + title.right) / 2 - (box.left + box.right) / 2),
        speech: style('.dialogue-text').fontSize,
        answer: style('.dialogue-choices button').fontSize,
      };
    });
  if (info.project.name === 'mobile-chromium') {
    const phone = await read();
    expect(phone.answer).toBe(phone.speech);
    return;
  }
  expect(await read()).toMatchObject({ align: 'center', speech: '18px' });
  expect((await read()).off).toBeLessThanOrEqual(1);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Settings and saves' }).click();
  await page.locator('[data-setting="textSize"]').selectOption('large');
  await dismiss(page);
  await page.locator('#nearby-action').click();
  await expect(text).toBeVisible();
  expect(await read()).toMatchObject({ align: 'center', speech: '24px' });
});

/**
 * Away from the classic frame, a notice kept its place over the world while a story's dialogue
 * box rose beneath it: on a phone it covered the story's title, and on a tablet held upright its
 * words and answer. The hints' foot also showed beneath the box there.
 */
test('a notice stands above a story’s dialogue box, and the hints step away', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'The classic frame keeps its notices at the top of the world');
  const save = await readFile('tests/fixtures/saves/v2-complete-prelude.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await settled(page);
  await page.locator('#nearby-action').click();
  const box = page.locator('.dialogue-overlay .dialogue-box');
  await expect(box).toBeVisible();
  await expect(page.locator('.dialogue-overlay')).not.toHaveClass(/conversation-overlay/);
  // The notice is held up as it stands, rather than raced against its own few seconds.
  await page.evaluate(() => {
    const toast = document.querySelector<HTMLElement>('#toast')!;
    toast.querySelector('.toast-text')!.textContent =
      'Your imported journey is ready. Open Journey recap in the journal to see where you left off.';
    toast.hidden = false;
    new MutationObserver(() => {
      if (toast.hidden) toast.hidden = false;
    }).observe(toast, { attributes: true, attributeFilter: ['hidden'] });
  });
  const gap = () =>
    page.evaluate(() => {
      const notice = document.querySelector('#toast')!.getBoundingClientRect();
      const dialogue = document.querySelector('.dialogue-box')!.getBoundingClientRect();
      return notice.height > 0 ? dialogue.top - notice.bottom : -Infinity;
    });
  for (const size of [
    { width: 390, height: 844 },
    { width: 768, height: 1024 },
  ]) {
    await page.setViewportSize(size);
    await expect.poll(gap).toBeGreaterThanOrEqual(8);
    await expect(page.locator('.bottom-center')).toBeHidden();
  }
  // A longer line makes the box taller; the notice rises with it.
  await page.evaluate(() => {
    document.querySelector('.dialogue-text')!.textContent +=
      ' The boats rest on the sand while the nets dry, and the crowd presses closer to listen.';
  });
  await expect.poll(gap).toBeGreaterThanOrEqual(8);
  await page.keyboard.press('Escape');
  await expect(box).toBeHidden();
  await expect(page.locator('.bottom-center')).toBeVisible();
});

/**
 * A neighbor's window grows by a notice's row. When the notice left, the window shrank again, and
 * let the speech and the answers down by the row under the reader's eye and pointer, or on a tablet
 * held upright drew its own foot up.
 */
test('a notice leaving a neighbor’s dialogue leaves the words and answers where they stand', async ({
  page,
  isMobile,
}) => {
  // The import's own notice, with time enough to open the dialogue on a busy machine.
  await page.addInitScript(() => {
    const later = window.setTimeout.bind(window);
    window.setTimeout = ((run: () => void, ms = 0) =>
      later(run, ms > 5000 && ms < 6000 ? 9000 : ms)) as typeof window.setTimeout;
  });
  await page.setViewportSize(
    isMobile ? { width: 820, height: 1180 } : { width: 1280, height: 720 },
  );
  const save = await readFile('tests/fixtures/saves/v8-living-galilee-complete.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await page.locator('#nearby-action').click();
  const notice = page.locator('.conversation-context > #toast');
  await expect(notice).toBeVisible();
  await expect(notice).toContainText('Your imported journey is ready.');
  // Its row is added to the window, not taken from the speech.
  const cut = await page
    .locator('.conversation-context > .panel-body')
    .evaluate((body) => body.scrollHeight - body.clientHeight);
  expect(cut).toBe(0);
  await page.waitForTimeout(500);
  const places = () =>
    page.evaluate(() =>
      ['.conversation-context', '.panel-lead', '.panel-body button', '.panel-footer button'].map(
        (part) =>
          document
            .querySelector('.conversation-context')!
            .parentElement!.querySelector(part)
            ?.getBoundingClientRect().top,
      ),
    );
  const before = await places();
  await expect(notice).toBeHidden({ timeout: 15_000 });
  expect(await places()).toEqual(before);
  // Opened afresh, it is its own size again.
  await page.keyboard.press('Escape');
  await page.locator('#nearby-action').click();
  await expect(page.locator('.conversation-context')).toBeVisible();
  await expect(page.locator('.conversation-context')).not.toHaveClass(/notice-room/);
});

/**
 * The answers carry a strip of parchment beneath them, to cover the speech that scrolls behind
 * them while they are pinned. Unpinned, it covered the top half of whatever came next: what stands
 * after Miriam's shore talk, and the line under Joel's answer saying whose words these are.
 */
test('what follows a neighbor’s answers stands clear of them and over their cover', async ({
  page,
  isMobile,
}) => {
  if (!isMobile) await page.setViewportSize({ width: 1280, height: 720 });
  const next = () =>
    page.evaluate(() => {
      const answers = document.querySelector('.conversation-context .context-actions')!;
      const after = answers.nextElementSibling!;
      const layer = (node: Element) => Number(getComputedStyle(node).zIndex) || 0;
      return {
        text: after.textContent!.trim(),
        gap: after.getBoundingClientRect().top - answers.getBoundingClientRect().bottom,
        above: layer(after) - layer(answers),
      };
    });
  for (const [file, place, text, gap] of [
    ['v9-across-the-lake-complete', 'home-shore', /^You remember the partners/, 12],
    ['v10-way-home-complete', 'joel', /^Original dialogue · An imagined shore$/, 14],
  ] as const) {
    const save = await readFile(`tests/fixtures/saves/${file}.json`, 'utf8');
    await ready(page, parseSave(JSON.parse(save)).state);
    await visit(page, place);
    expect(await next()).toMatchObject({ text: expect.stringMatching(text), above: 1 });
    await page
      .locator('.conversation-context > .panel-body')
      .evaluate((body) => (body.scrollTop = body.scrollHeight));
    await expect.poll(async () => (await next()).gap).toBeGreaterThanOrEqual(gap - 0.5);
  }
  // Ruth's note about the account still to come does not touch the answer beneath it.
  const save = await readFile('tests/fixtures/saves/v11-lane-amphora-crossing-high.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await visit(page, 'ruth');
  const note = page.locator('.conversation-context .content-note');
  await expect(note).toContainText('Ruth will have more to say');
  // It comes before her answer, so it passes behind that cover rather than over it.
  await expect(note).toHaveCSS('z-index', 'auto');
  // Her answer is pinned over the speech until the page is read to its foot.
  const room = () =>
    note.evaluate((line) => {
      const body = line.closest('.panel-body')!;
      body.scrollTop = body.scrollHeight;
      return (
        line.nextElementSibling!.getBoundingClientRect().top - line.getBoundingClientRect().bottom
      );
    });
  await expect.poll(room).toBeGreaterThanOrEqual(9.5);
});

/**
 * The journey is saved between an answer and the reply. The answer's notice did not wait for it: it
 * stood under the words already answered and moved them, and the window then took two more heights.
 */
test('an answer’s notice arrives with the reply, in a window that changes once', async ({
  page,
  isMobile,
}) => {
  if (!isMobile) await page.setViewportSize({ width: 1280, height: 720 });
  const save = await readFile('tests/fixtures/saves/v10-way-home-complete.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await visit(page, 'joel');
  await expect(page.locator('#toast')).toBeHidden({ timeout: 15_000 });
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    // A slow device, whose saves take most of a second.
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
    const seen: string[] = [];
    Object.assign(window, { windowsSeen: seen });
    const look = () => {
      const panel = document.querySelector<HTMLElement>('.conversation-context');
      if (panel) {
        const words = panel.querySelector('.panel-lead')!.textContent!.trim().slice(0, 30);
        const notice = !!panel.querySelector('#toast:not([hidden])');
        const now = `${words} | ${panel.offsetTop}, ${panel.offsetHeight} | ${notice}`;
        if (seen.at(-1) !== now) seen.push(now);
      }
      requestAnimationFrame(look);
    };
    look();
  });
  const answer = page.getByRole('button', { name: 'Listen to Joel’s recollection' });
  await answer.click();
  await expect(answer).toHaveCount(0);
  await expect(page.locator('.conversation-context > #toast')).toBeVisible();
  await page.waitForTimeout(500);
  const seen = await page.evaluate(
    () => (window as unknown as { windowsSeen: string[] }).windowsSeen,
  );
  expect(seen).toHaveLength(2);
  expect(seen[0]).toMatch(/false$/);
  expect(seen[1]).toMatch(/true$/);
});

/**
 * On a tablet held wide, a neighbor's window set Pause motion beyond its close button, so the
 * close button stood second from the corner every other window keeps it in.
 */
test('a conversation’s close button keeps the window’s top-right corner', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'The touch layouts lay the conversation header out on one row');
  const save = await readFile('tests/fixtures/saves/v8-living-galilee-complete.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await settled(page);
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.locator('#nearby-action').click();
  const header = page.locator('.conversation-context > .panel-header');
  await expect(header).toBeVisible();
  const corner = () =>
    header.evaluate((node) => {
      const close = node.querySelector('.icon-button')!.getBoundingClientRect();
      const motion = node.querySelector('.conversation-motion')!.getBoundingClientRect();
      return {
        // The close button is the rightmost control, on the header's first row.
        closeLast: close.left >= motion.right,
        firstRow:
          close.top < node.querySelector('.context-portrait')!.getBoundingClientRect().bottom,
      };
    });
  await expect.poll(corner).toEqual({ closeLast: true, firstRow: true });
  // The wider Resume motion keeps the corner too.
  await header.locator('.conversation-motion').click();
  await expect(header.locator('.conversation-motion')).toHaveText('Resume motion');
  await expect.poll(corner).toEqual({ closeLast: true, firstRow: true });
  // Held upright, the motion button wraps beneath while the close button keeps the corner.
  await page.setViewportSize({ width: 768, height: 1024 });
  await expect
    .poll(() =>
      header.evaluate((node) => {
        const close = node.querySelector('.icon-button')!.getBoundingClientRect();
        const motion = node.querySelector('.conversation-motion')!.getBoundingClientRect();
        return motion.top > close.bottom - 4 && close.right > motion.right;
      }),
    )
    .toBe(true);
});

/**
 * A story's lone answer has no key number before it, but kept the number's empty column, so
 * its words stood indented past a blank square with nothing to line up with. They stand in the
 * middle now, and such a column would push them off it.
 */
test('a story’s lone answer keeps no blank number column', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const save = await readFile('tests/fixtures/saves/v10-way-home-complete.json', 'utf8');
  // Beside the fishing net at the landing, whose rack is looked at with one answer.
  await ready(page, { ...parseSave(JSON.parse(save)).state, position: { x: 4, z: -5.4 } });
  await dismiss(page);
  await settled(page);
  await expect(page.locator('#nearby-action')).toContainText('Fishing net');
  await page.locator('#nearby-action').click();
  const answer = page.locator('#overlay .dialogue-box .dialogue-choices button');
  await expect(answer).toHaveCount(1);
  await expect(answer).toBeVisible();
  const off = await answer.evaluate((button) => {
    // The answer's own words, past where the hidden number stood.
    const text = [...button.childNodes].find(
      (node) => node.nodeType === Node.TEXT_NODE && node.textContent!.trim(),
    )!;
    const words = document.createRange();
    words.selectNodeContents(text);
    const line = words.getBoundingClientRect(),
      box = button.getBoundingClientRect();
    return Math.abs(line.left + line.right - box.left - box.right) / 2;
  });
  expect(off).toBeLessThanOrEqual(2);
});

/**
 * In the villagers' own dialogue the close button stood second from the corner, and each press of
 * Pause motion slid it aside, its other answer being longer.
 */
test('a villager’s dialogue keeps its close button in the corner through Pause motion', async ({
  page,
}) => {
  await ready(page, newGame());
  await visit(page, 'simon');
  const header = page.locator('.dialogue-main header');
  const motion = header.locator('.conversation-motion');
  const close = header.locator('.icon-button');
  await expect(motion).toHaveText('Pause motion');
  const places = async () => {
    const [head, button, corner] = await Promise.all(
      [header, motion, close].map(async (node) => (await node.boundingBox())!),
    );
    return { head: head!, button: button!, corner: corner! };
  };
  const before = await places();
  expect(before.corner.x + before.corner.width).toBeCloseTo(before.head.x + before.head.width, 0);
  expect(before.button.x + before.button.width).toBeLessThanOrEqual(before.corner.x);
  // The label stands in the middle of its button, not at the top of the room kept for it.
  const label = await motion.evaluate((node) => {
    const text = document.createRange();
    text.selectNodeContents(node);
    const [a, b] = [text.getBoundingClientRect(), node.getBoundingClientRect()];
    return Math.abs((a.top + a.bottom) / 2 - (b.top + b.bottom) / 2);
  });
  expect(label).toBeLessThan(2);
  await motion.click();
  await expect(motion).toHaveText('Resume motion');
  const after = await places();
  expect(after.corner.x).toBeCloseTo(before.corner.x, 1);
  expect(after.button.width).toBeCloseTo(before.button.width, 0);
});

/**
 * At 320×568 Simon's chatbox opened scrolled to its first answer, his name out of sight and the
 * way out cut in half. At 360px his role had a line to each word.
 */
test('a short phone’s chatbox opens on the speaker’s name, with an answer in reach', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'a phone held upright');
  const save = JSON.parse(await readFile('tests/fixtures/saves/v1-arrival.json', 'utf8'));
  await page.setViewportSize({ width: 320, height: 568 });
  await ready(page, parseSave(save).state);
  await dismiss(page);
  await expect(page.locator('#toast')).toBeHidden({ timeout: 15_000 });
  await visit(page, 'simon');
  const box = page.locator('.dialogue-box');
  await expect(box.locator('.dialogue-choices button').first()).toBeVisible();
  const seen = await box.evaluate((node) => {
    const frame = node.getBoundingClientRect();
    const whole = (part: string) => {
      const rect = node.querySelector(part)!.getBoundingClientRect();
      return rect.top >= frame.top && rect.bottom <= frame.bottom;
    };
    return {
      scrolled: node.scrollTop,
      name: whole('h2'),
      close: whole('[data-action="close"]'),
      answer: whole('.dialogue-choices button'),
    };
  });
  expect(seen).toEqual({ scrolled: 0, name: true, close: true, answer: true });
  await page.setViewportSize({ width: 360, height: 640 });
  const role = box.locator('header p').first();
  await expect
    .poll(() =>
      role.evaluate((node) =>
        Math.round(
          node.getBoundingClientRect().height / parseFloat(getComputedStyle(node).lineHeight),
        ),
      ),
    )
    .toBeLessThanOrEqual(2);
});

/**
 * Between the phone's header and the one that fits on a single row, "Pause motion" had a row to
 * itself under the portrait: on the widest phones and on a tablet held upright.
 */
test('a neighbor’s Pause motion stands beside the portrait, and a wide phone holds the speech', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'Phones and tablets');
  await page.setViewportSize({ width: 412, height: 915 });
  const save = await readFile('tests/fixtures/saves/v11-lane-amphora-crossing-high.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await page.locator('.toolbar [data-action="map"]').click();
  await page.locator('.map-destinations [data-value="ruth"]').first().click();
  const panel = page.locator('.conversation-context');
  await expect(panel).toBeVisible({ timeout: 40_000 });
  await expect(page.locator('#toast')).toBeHidden({ timeout: 15_000 });
  const reading = panel.locator('.panel-body');
  await expect.poll(() => reading.evaluate((n) => n.scrollHeight - n.clientHeight)).toBe(0);
  for (const [width, height] of [
    [412, 915],
    [430, 932],
    [820, 1180],
    [960, 800],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(
        () =>
          panel.evaluate((node) => {
            const box = (query: string) => node.querySelector(query)!.getBoundingClientRect();
            const portrait = box('.context-portrait');
            const motion = box('.conversation-motion');
            return motion.left >= portrait.right && motion.top < portrait.bottom;
          }),
        { message: `${width}×${height}` },
      )
      .toBe(true);
  }
});

/**
 * The arrow keys go down a menu's entries, but in a conversation they did nothing: a player had
 * to know the numbers or reach for Tab.
 */
test('the arrow keys step through a conversation’s answers', async ({ page, isMobile }) => {
  test.skip(isMobile, 'A phone has no arrow keys');
  const save = await readFile('tests/fixtures/saves/v6-living-capernaum.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await settled(page);
  // A neighbor's answers, and the story's own.
  await visit(page, 'amos');
  await page.keyboard.press('Space');
  const answers = page.locator('.conversation-context .context-actions button');
  await expect(answers).toHaveCount(2);
  await expect(answers.nth(0)).toBeFocused();
  for (const [key, at] of [
    ['ArrowDown', 1],
    ['ArrowDown', 0],
    ['ArrowUp', 1],
    ['Home', 0],
    ['End', 1],
  ] as const) {
    await page.keyboard.press(key);
    await expect(answers.nth(at), key).toBeFocused();
    await expect(answers.nth(at), key).toHaveCSS('color', 'rgb(255, 255, 255)');
  }
  // From the answer a mouse is over, not from the one that quietly holds the keyboard.
  const box = (await answers.nth(0).boundingBox())!;
  await page.mouse.move(box.x + 20, box.y + box.height / 2);
  await page.mouse.move(box.x + 30, box.y + box.height / 2, { steps: 2 });
  await expect(answers.nth(1)).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(answers.nth(1)).toBeFocused();
  await expect(answers.nth(1)).toHaveCSS('color', 'rgb(255, 255, 255)');
  await expect(answers.nth(0)).toHaveCSS('color', 'rgb(0, 0, 0)');

  // In a window too short for the speech the arrows still scroll it.
  await page.setViewportSize({ width: 844, height: 390 });
  await page.mouse.move(2, 2);
  const body = page.locator('.conversation-context .panel-body');
  await expect
    .poll(() => body.evaluate((node) => node.scrollHeight - node.clientHeight))
    .toBeGreaterThan(4);
  await answers.nth(0).focus();
  await body.evaluate((node) => (node.scrollTop = 0));
  await page.keyboard.press('ArrowDown');
  await expect.poll(() => body.evaluate((node) => node.scrollTop)).toBeGreaterThan(0);
  await expect(answers.nth(0)).toBeFocused();
});

/**
 * A laptop's window at twice its size is about 450px tall. The speaker's heading took two rows
 * of it, and of a three-line speech the first line alone showed above the answers.
 */
test('a low, wide window shows the whole speech above its answers', async ({ page }) => {
  const save = await readFile('tests/fixtures/saves/v6-living-capernaum.json', 'utf8');
  await page.setViewportSize({ width: 720, height: 450 });
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await settled(page);
  await visit(page, 'amos');
  await page.keyboard.press('Space');
  const panel = page.locator('.conversation-context');
  await expect(panel.locator('.context-actions button')).toHaveCount(2);
  // The answer's notice takes its own row at first, then gives it back.
  for (const notice of [true, false]) {
    if (!notice) await expect(page.locator('#toast')).toBeHidden({ timeout: 15_000 });
    for (const [width, height] of [
      [720, 450],
      [853, 480],
      [911, 430],
    ] as const) {
      await page.setViewportSize({ width, height });
      await expect
        .poll(
          () =>
            panel.evaluate((box) => {
              const at = (selector: string) => box.querySelector(selector)!.getBoundingClientRect();
              const speech = at('.panel-lead');
              return {
                top: speech.top >= at('.panel-body').top - 1,
                foot: speech.bottom <= at('.context-actions').top + 1,
                inside: box.getBoundingClientRect().bottom <= innerHeight,
              };
            }),
          { message: `${width}×${height}${notice ? ' under a notice' : ''}` },
        )
        .toEqual({ top: true, foot: true, inside: true });
    }
  }
});

/** The village's talk box stood 28px nearer the left on a small tablet, and 4px on a phone. */
test('a talk box keeps the same room on both sides in narrow windows', async ({ page }) => {
  const save = await readFile('tests/fixtures/saves/v10-way-home-complete.json', 'utf8');
  await page.setViewportSize({ width: 694, height: 1024 });
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await page.locator('.toolbar [data-action="map"]').click();
  await page.locator('.map-destinations [data-value="miriam"]').click();
  const box = page.locator('.conversation-overlay .dialogue-box');
  await expect(box).toBeVisible({ timeout: 40_000 });
  for (const width of [694, 641, 640, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await expect
      .poll(
        () =>
          box.evaluate((node) => {
            const sides = node.getBoundingClientRect();
            return [sides.left, innerWidth - sides.right].map(Math.round);
          }),
        `${width}`,
      )
      .toEqual([10, 10]);
  }
});
