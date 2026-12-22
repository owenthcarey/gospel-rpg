import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { parseSave } from '../../src/persistence/schema';
import { dismiss, exported, ready, settled } from '../helpers/connection-browser';

test('typing in the chatbox speaks overhead without moving or interacting', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'The chat line belongs to the desktop frame');
  await ready(page);
  await settled(page);
  const before = await exported(page);
  await page.getByRole('button', { name: 'Close menu', exact: true }).click();
  const player = page.locator('#minimap-player');
  const position = await player.getAttribute('transform');
  await page.locator('#game-canvas').focus();
  await page.keyboard.press('Enter');
  const chat = page.getByRole('textbox', { name: 'Say something aloud' });
  await expect(chat).toBeFocused();
  // A tablet's on-screen keyboard labels its Enter key for what it does here.
  await expect(chat).toHaveAttribute('enterkeyhint', 'send');
  // Letter keys type; they neither walk nor interact while the chat line has focus.
  await page.keyboard.type('wasd e Peace to you');
  await page.waitForTimeout(400);
  await expect(player).toHaveAttribute('transform', position!);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.keyboard.press('Enter');
  await expect(chat).toHaveValue('');
  await expect(page.locator('.traveler-speech')).toBeVisible();
  // As the classic chat did, the first letter of what is said is raised to a capital.
  await expect(page.locator('.traveler-speech')).toHaveText('Wasd e Peace to you');
  await expect(page.locator('.chat-log .chat-said').last()).toHaveText('Wasd e Peace to you');
  // Public shows only what was said aloud; Game shows only the game's own lines.
  const lines = page.getByRole('group', { name: 'Chat lines' });
  const log = page.locator('.chat-log');
  await lines.getByRole('button', { name: 'Public' }).click();
  await expect(lines.getByRole('button', { name: 'Public' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(log.locator('li')).toHaveCount(1);
  await lines.getByRole('button', { name: 'Game' }).click();
  await expect(log).toContainText('Welcome to The Way');
  await expect(log).not.toContainText('Peace to you');
  await lines.getByRole('button', { name: 'All' }).click();
  await expect(log).toContainText('Peace to you');
  await chat.focus();
  await page.keyboard.press('Escape');
  await expect(page.locator('#game-canvas')).toBeFocused();
  // Speech is only a moment: it fades on its own and never changes the journey.
  await expect(page.locator('.traveler-speech')).toBeHidden({ timeout: 10_000 });
  await page.getByRole('button', { name: 'Recent game messages', exact: true }).click();
  await expect(page.locator('.message-list')).not.toContainText('Peace to you');
  const after = await exported(page);
  expect({ ...after, playTime: before.playTime }).toEqual(before);
});

test('names nearby step clear of what the traveler says overhead', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The chat line belongs to the desktop frame');
  // Beside the courtyard table, whose name stood exactly where the traveler's words float at
  // this size of window.
  await page.setViewportSize({ width: 1280, height: 800 });
  const state = parseSave(
    JSON.parse(await readFile('tests/fixtures/saves/v6-living-capernaum.json', 'utf8')),
  ).state;
  await ready(page, state);
  await dismiss(page);
  await page.locator('#game-canvas').focus();
  await page.keyboard.press('Enter');
  await page.keyboard.type('Peace be with you');
  await page.keyboard.press('Enter');
  const speech = page.locator('.traveler-speech');
  await expect(speech).toBeVisible();
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const speech = document.querySelector<HTMLElement>('.traveler-speech')!;
          // A line that has already faded proves nothing.
          if (speech.hidden) return ['(faded)'];
          const said = speech.getBoundingClientRect();
          return [...document.querySelectorAll<HTMLElement>('.world-label:not([hidden])')]
            .filter((label) => {
              const r = label.getBoundingClientRect();
              return (
                r.width > 0 &&
                r.left < said.right &&
                r.right > said.left &&
                r.top < said.bottom &&
                r.bottom > said.top
              );
            })
            .map((label) => label.textContent?.trim());
        }),
      { timeout: 3_000 },
    )
    .toEqual([]);
});

/**
 * A long line said where the traveler stood beside the Familiar shore ran straight through that
 * place's name: the name gave up its clearance and both were written over each other.
 */
test('a name steps clear of a line said aloud rather than writing over it', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'The chat line belongs to the desktop frame');
  const save = await readFile('tests/fixtures/saves/v10-way-home-complete.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await settled(page);
  await page.keyboard.press('Enter');
  await page.keyboard.type(
    'Peace to this house and to all who live here, may the lamp burn long tonight ok',
  );
  await page.keyboard.press('Enter');
  const speech = page.locator('.traveler-speech');
  await expect(speech).toBeVisible();
  const crossing = () =>
    page.evaluate(() => {
      const line = document.querySelector('.traveler-speech')!.getBoundingClientRect();
      return [...document.querySelectorAll<HTMLElement>('.world-label')]
        .filter((label) => !label.hidden && label.checkVisibility())
        .filter((label) => {
          const box = label.getBoundingClientRect();
          return (
            box.left < line.right &&
            box.right > line.left &&
            box.top < line.bottom &&
            box.bottom > line.top
          );
        })
        .map((label) => label.textContent!.trim());
    });
  // Over the whole life of the line, as the labels settle frame by frame.
  for (let check = 0; check < 6; check++) {
    expect(await crossing()).toEqual([]);
    await page.waitForTimeout(250);
  }
  // Once the line fades, the name is where it stood.
  await expect(speech).toBeHidden({ timeout: 8000 });
  await expect(page.locator('.world-label', { hasText: 'Familiar shore' })).toBeVisible();
});

/**
 * Neighbors' remarks were placed above their own names after every name had settled, so Miriam's
 * "Bread, warm from the oven!" ran through the Familiar shore's name beneath her stall. A phone's
 * names stay where they stand, and there "My pouch, safe and dry again." ran through the name of
 * the gathering house's door until the remark kept off names itself.
 */
test('no overhead remark is written across a name', async ({ page, isMobile }) => {
  const name = isMobile ? 'v6-living-capernaum' : 'v10-way-home-complete';
  const save = await readFile(`tests/fixtures/saves/${name}.json`, 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await settled(page);
  // A slow device, as the hosted runners are, holds each frame long enough to be sampled, so a
  // name left under a remark for a single frame shows here.
  const crossings = new Set<string>();
  let heard = 0;
  // Long enough for the neighbors here to take their turns.
  for (let sample = 0; sample < 50; sample++) {
    const found = await page.evaluate(() => {
      const lines = [...document.querySelectorAll<HTMLElement>('.overhead-line')].filter(
        (line) => !line.hidden && line.checkVisibility() && line.textContent!.trim(),
      );
      const names = [...document.querySelectorAll<HTMLElement>('.world-label')].filter(
        (name) => !name.hidden && name.checkVisibility(),
      );
      const crossing = lines.flatMap((line) => {
        const said = line.getBoundingClientRect();
        return names
          .filter((name) => {
            const box = name.getBoundingClientRect();
            return (
              box.left < said.right &&
              box.right > said.left &&
              box.top < said.bottom &&
              box.bottom > said.top
            );
          })
          .map((name) => `${line.textContent} × ${name.textContent!.trim()}`);
      });
      return { crossing, heard: lines.length };
    });
    found.crossing.forEach((crossing) => crossings.add(crossing));
    heard += found.heard;
    await page.waitForTimeout(300);
  }
  expect(heard).toBeGreaterThan(0);
  expect([...crossings]).toEqual([]);
});

/**
 * Two neighbors who speak at once wrote their remarks through each other, as Neri and Leah did at
 * the farm seen from the east. The later line now goes over the earlier, or beside it.
 */
test('two remarks at once are never written across each other', async ({ page, isMobile }) => {
  test.skip(isMobile, 'A turned and distant view, by mouse');
  await page.setViewportSize({ width: 1440, height: 900 });
  const save = await readFile('tests/fixtures/saves/v10-return-visits.json', 'utf8');
  await ready(page, { ...parseSave(JSON.parse(save)).state, position: { x: 0, z: 2 } });
  await dismiss(page);
  await settled(page);
  await page.mouse.move(700, 450);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(1300, 450, { steps: 30 });
  await page.mouse.up({ button: 'right' });
  for (let i = 0; i < 12; i++) await page.mouse.wheel(0, 300);
  const crossings = new Set<string>();
  let together = 0;
  for (let sample = 0; sample < 60; sample++) {
    const found = await page.evaluate(() => {
      const lines = [...document.querySelectorAll<HTMLElement>('.overhead-line')]
        .filter((line) => !line.hidden && line.checkVisibility() && line.textContent!.trim())
        .map((line) => ({ text: line.textContent!, box: line.getBoundingClientRect() }));
      const crossing = lines.flatMap((a, i) =>
        lines
          .slice(i + 1)
          .filter(
            (b) =>
              a.box.left < b.box.right &&
              a.box.right > b.box.left &&
              a.box.top < b.box.bottom &&
              a.box.bottom > b.box.top,
          )
          .map((b) => `${a.text} × ${b.text}`),
      );
      return { crossing, heard: lines.length };
    });
    found.crossing.forEach((crossing) => crossings.add(crossing));
    if (found.heard > 1) together++;
    await page.waitForTimeout(300);
  }
  expect(together).toBeGreaterThan(0);
  expect([...crossings]).toEqual([]);
});

/**
 * A phone held sideways shows Leah's name close under the top bar, and what she said above it was
 * written behind the bar. It stands beneath her name there, clear of every panel.
 */
test('on a phone held sideways no panel hides part of a remark', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'The view of a phone held sideways');
  await page.setViewportSize({ width: 667, height: 375 });
  const save = await readFile('tests/fixtures/saves/v8-living-galilee-complete.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await settled(page);
  const hidden = new Set<string>();
  let heard = 0;
  for (let sample = 0; sample < 50; sample++) {
    const found = await page.evaluate(() => {
      const shown = (node: HTMLElement) =>
        !node.hidden && node.offsetHeight > 0 && node.checkVisibility();
      const lines = [...document.querySelectorAll<HTMLElement>('.overhead-line')].filter(
        (line) => shown(line) && !line.classList.contains('animal-call'),
      );
      const panels = [
        ...document.querySelectorAll<HTMLElement>(
          '.topbar, .quest-card, .minimap-wrap, .hud-actions > *',
        ),
      ].filter(shown);
      const under = lines.flatMap((line) => {
        const said = line.getBoundingClientRect();
        return panels
          .filter((panel) => {
            const box = panel.getBoundingClientRect();
            return (
              box.left < said.right &&
              box.right > said.left &&
              box.top < said.bottom &&
              box.bottom > said.top
            );
          })
          .map((panel) => `${line.textContent} × ${panel.id || panel.className}`);
      });
      return { under, heard: lines.length };
    });
    found.under.forEach((line) => hidden.add(line));
    heard += found.heard;
    await page.waitForTimeout(300);
  }
  expect(heard).toBeGreaterThan(0);
  expect([...hidden]).toEqual([]);
});

/**
 * On a phone held sideways the farm's names stand close together, and what Neri and Leah said was
 * written through them when no clear place was left. A remark waits for one instead.
 */
test('at the farm on a sideways phone no remark is written across a name', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'The view of a phone held sideways');
  await page.setViewportSize({ width: 844, height: 390 });
  const save = await readFile('tests/fixtures/saves/v7-companion-waiting.json', 'utf8');
  const crossings = new Set<string>();
  let heard = 0;
  for (const position of [
    { x: 0, z: 0 },
    { x: -3, z: 3 },
  ]) {
    await ready(page, { ...parseSave(JSON.parse(save)).state, region: 'roadside-farm', position });
    await dismiss(page);
    await settled(page);
    for (let sample = 0; sample < 50; sample++) {
      const found = await page.evaluate(() => {
        const shown = (selector: string) =>
          [...document.querySelectorAll<HTMLElement>(selector)]
            .filter((node) => !node.hidden && node.checkVisibility() && node.textContent!.trim())
            .map((node) => ({ text: node.textContent!.trim(), box: node.getBoundingClientRect() }));
        const lines = shown('.overhead-line');
        const names = shown('.world-label');
        return {
          heard: lines.length,
          crossing: lines.flatMap(({ text, box }) =>
            names
              .filter(
                (name) =>
                  name.box.left < box.right &&
                  name.box.right > box.left &&
                  name.box.top < box.bottom &&
                  name.box.bottom > box.top,
              )
              .map((name) => `${text} × ${name.text}`),
          ),
        };
      });
      found.crossing.forEach((crossing) => crossings.add(crossing));
      heard += found.heard;
      await page.waitForTimeout(300);
    }
  }
  expect(heard).toBeGreaterThan(0);
  expect([...crossings]).toEqual([]);
});

/**
 * As in the classic chat, a colour and a motion may lead what is said (`red:wave:`). They change
 * only the line overhead: the chatbox keeps the words alone, and without motion the line holds
 * still in a single colour.
 */
test('a colour and a motion may lead a line said aloud', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The chat line belongs to the desktop frame');
  await ready(page);
  await settled(page);
  await page.locator('#game-canvas').focus();
  const say = async (text: string) => {
    await page.keyboard.press('Enter');
    await page.keyboard.type(text);
    await page.keyboard.press('Enter');
  };
  const speech = page.locator('.traveler-speech');
  const look = () =>
    page.evaluate(() => {
      const speech = document.querySelector<HTMLElement>('.traveler-speech')!;
      const first = speech.firstElementChild!;
      return {
        colour: getComputedStyle(speech).color,
        letters: speech.querySelectorAll('.speech-letter').length,
        moving: getComputedStyle(first).animationName,
      };
    });
  await say('red:wave:peace be with you');
  await expect(speech).toBeVisible();
  await expect(speech).toHaveText('Peace be with you');
  await expect(page.locator('.chat-log .chat-said').last()).toHaveText('Peace be with you');
  expect(await look()).toEqual({
    colour: 'rgb(255, 0, 0)',
    letters: 'Peace be with you'.length,
    moving: 'speech-wave',
  });
  // A word that is no colour is said as typed, in the chat's own yellow and standing still.
  await say('note: bread at noon');
  await expect(speech).toHaveText('Note: bread at noon');
  expect(await look()).toEqual({ colour: 'rgb(255, 255, 0)', letters: 0, moving: 'none' });
  await page.evaluate(() => document.documentElement.classList.add('reduce-motion'));
  await say('flash1:shake:hold still');
  await expect(speech).toHaveText('Hold still');
  expect(await look()).toEqual({
    colour: 'rgb(255, 0, 0)',
    letters: 'Hold still'.length,
    moving: 'none',
  });
});
