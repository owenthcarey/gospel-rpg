import { expect, test } from '@playwright/test';
import { transition } from '../../src/game/quest';
import { completedJourney, homeAt } from '../helpers/connection';
import { act, dismiss, ready, settled, visit } from '../helpers/connection-browser';
import { coveStart, dock, lakeAction, lakeAt, lakeStart, sail } from '../helpers/lake';
import { roadAction, roadAt, roadStart } from '../helpers/road';

function askedByTamar() {
  let s = roadAction(roadStart(), 'trail-accept');
  for (const id of ['spring', 'terrace'] as const)
    s = transition(roadAt(s, 'road-' + id), { type: 'road-evidence', id });
  return roadAt(s, 'tamar');
}

/**
 * Answers keep to the foot of their window, and lay over the question they were answers to: what
 * the traveler remembers was told between Miriam's welcome and what she asks.
 */
for (const [id, question, start] of [
  ['tamar', 'Which way fits both markers?', askedByTamar],
  ['home-farm', 'accepting the company offered to you?', () => homeAt(completedJourney(), 'farm')],
  ['home-table', 'remember from this table?', () => homeAt(completedJourney(), 'table')],
  ['home-shore', 'carry from the shore?', () => homeAt(completedJourney(), 'shore')],
] as const)
  test(`a question stands in view above its answers: ${id}`, async ({ page }, info) => {
    const phone = info.project.name === 'mobile-chromium';
    await page.setViewportSize(phone ? { width: 390, height: 844 } : { width: 1024, height: 768 });
    await ready(page, start());
    await dismiss(page);
    await settled(page);
    await expect(page.locator('#toast')).toBeHidden({ timeout: 15_000 });
    await visit(page, id);
    const speech = page.locator('.conversation-context .panel-lead');
    await expect(speech).toContainText(question);
    const answers = page.locator('.conversation-context .context-actions:not(:empty)');
    const space = () =>
      speech.evaluate((said) => {
        const lists = document.querySelectorAll('.conversation-context .context-actions');
        const list = [...lists].find((node) => node.getBoundingClientRect().height > 0)!;
        return Math.round(list.getBoundingClientRect().top - said.getBoundingClientRect().bottom);
      });
    await expect.poll(space).toBeGreaterThanOrEqual(0);
    await expect(answers.first().locator('button').last()).toBeInViewport({ ratio: 1 });
    // Nor does the window's foot cut a button that waits below them.
    const cut = await page.locator('.conversation-context > .panel-body').evaluate((body) => {
      const foot = body.getBoundingClientRect().bottom;
      return [...body.querySelectorAll('button')]
        .map((button) => button.getBoundingClientRect())
        .filter((button) => button.top < foot - 1 && button.bottom > foot + 1).length;
    });
    expect(cut).toBe(0);
  });

test('Joel’s memory can be read above the answers it leads to', async ({ page }, info) => {
  let s = sail(lakeAction(lakeStart(), 'accept', 'joel'));
  for (const id of ['reeds', 'split-rock']) s = lakeAction(s, 'evidence-' + id, 'lake-' + id);
  await ready(page, lakeAt(dock(s, 'capernaum'), 'joel'));
  const sizes =
    info.project.name === 'mobile-chromium'
      ? ([
          [390, 844],
          [768, 1024],
        ] as const)
      : ([
          [1366, 768],
          [1024, 768],
        ] as const);
  await dismiss(page);
  await settled(page);
  await visit(page, 'joel');
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    // The answers were laid over the memory they are to be chosen by.
    await expect
      .poll(() =>
        page.locator('.conversation-context').evaluate((panel) => {
          const memory = [...panel.querySelectorAll('p')].find((p) =>
            p.textContent!.includes('a long headland shelters a landing'),
          )!;
          const words = memory.getBoundingClientRect();
          const answers = panel
            .querySelector('.context-actions:has([data-action="lake-interpret"])')!
            .getBoundingClientRect();
          return Math.round(answers.top - words.bottom) >= 0;
        }),
      )
      .toBe(true);
    await expect(page.locator('[data-action="lake-interpret"]').last()).toBeInViewport({
      ratio: 1,
    });
  }
  await act(page, 'lake-interpret', 'exposed');
  await expect(page.locator('.crossing-feedback')).toBeFocused();
  await expect(page.locator('.crossing-feedback')).toBeInViewport({ ratio: 1 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: info.outputPath('joel-reply.png'), scale: 'css' });
  await act(page, 'lake-interpret', 'sheltered');
  await expect(page.locator('#quest-card')).toContainText('sheltered cove');
});

test('a neighbor is answered as the story is, on every screen', async ({ page, isMobile }) => {
  test.setTimeout(180_000);
  await page.setViewportSize(isMobile ? { width: 390, height: 844 } : { width: 900, height: 700 });
  const look = (list: string) =>
    page
      .locator(list)
      .first()
      .evaluate((answers) => {
        const buttons = [...answers.querySelectorAll('button')];
        const face = (node: Element, part?: string) => getComputedStyle(node, part);
        const last = buttons.at(-1)!;
        const index = last.querySelector('.choice-index');
        // The words themselves, without the number or the arrow.
        const words = document.createRange();
        const line = [...last.childNodes].find(
          (node) => node.nodeType === Node.TEXT_NODE && node.textContent!.trim(),
        )!;
        words.selectNode(line);
        const text = words.getBoundingClientRect(),
          box = last.getBoundingClientRect();
        return {
          several: buttons.length > 1,
          color: face(last).color,
          size: face(last).fontSize,
          band: face(answers).backgroundColor,
          centred: Math.abs(text.left + text.right - box.left - box.right) / 2 <= 2,
          arrow: [...last.querySelectorAll(':scope > .icon')].some((mark) =>
            mark.checkVisibility(),
          ),
          numbered: index
            ? face(index).display !== 'none'
            : !['none', 'normal'].includes(face(last, '::before').content) &&
              face(last, '::before').display !== 'none',
        };
      });
  const story = '.dialogue-choices',
    neighbor = '.conversation-context .context-actions:has(button)';
  const plain = { size: '18px', band: 'rgb(187, 165, 122)', centred: true, arrow: false };
  // Several answers are black, and numbered where there are keys; one alone is blue.
  const several = { ...plain, several: true, color: 'rgb(0, 0, 0)', numbered: !isMobile };
  const lone = { ...plain, several: false, color: 'rgb(0, 0, 192)', numbered: false };
  for (const [state, id, list, wanted] of [
    [undefined, 'simon', story, several],
    [undefined, 'nets', story, lone],
    [homeAt(completedJourney(), 'farm'), 'home-farm', neighbor, several],
    [lakeAt(coveStart(), 'dalia'), 'dalia', neighbor, lone],
  ] as const) {
    if (id === 'nets') await page.getByRole('button', { name: 'Leave conversation' }).click();
    else await ready(page, state);
    await visit(page, id);
    await expect(page.locator(list).first()).toBeVisible();
    expect(await look(list), id).toEqual(wanted);
  }
});

/** Held to 48% of a short window, Simon's box ran the line saying whose words these are under its foot. */
test('a short window shows Simon’s words, his answers and their source', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'A phone’s box has its own height');
  await ready(page);
  await visit(page, 'simon');
  for (const [width, height] of [
    [900, 700],
    [800, 600],
    [720, 560],
    [1024, 560],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(
        () =>
          page
            .locator('.dialogue-box')
            .evaluate((box) => Math.max(0, box.scrollHeight - box.clientHeight)),
        { message: `${width}×${height}` },
      )
      .toBe(0);
    await expect(page.locator('.dialogue-source')).toBeInViewport({ ratio: 1 });
  }
});
