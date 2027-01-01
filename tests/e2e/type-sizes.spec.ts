import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { parseSave } from '../../src/persistence/schema';
import { completedJourney } from '../helpers/connection';
import {
  dismiss,
  holdNotices,
  library,
  ready,
  settled,
  visit,
} from '../helpers/connection-browser';

/**
 * The journal set its cards in the 12px body face, but the overview's remembered-story notice,
 * the People, Places and map opening notes and each person's role and status read at 16 and
 * 18px, three sizes of body text on one page.
 */
const sizes = (page: Page, selector: string) =>
  page
    .locator(selector)
    .evaluateAll((nodes) => [...new Set(nodes.map((node) => getComputedStyle(node).fontSize))]);

test('the journal and map keep their body text at one size', async ({ page }) => {
  const save = readFileSync('tests/fixtures/saves/v8-living-galilee-complete.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await settled(page);
  await page.locator('.toolbar [data-action="journal"]').click();
  const body = await sizes(page, '.journey-overview .overview-intro p:not(.eyebrow)');
  expect(body).toHaveLength(1);
  await expect(page.locator('p.overview-notice')).toBeVisible();
  expect(await sizes(page, 'p.overview-notice')).toEqual(body);

  for (const category of ['people', 'places']) {
    await page.locator(`[data-action="journal-category"][data-value="${category}"]`).click();
    await expect(page.locator('.journal-directory')).toBeVisible();
    expect(
      await sizes(page, '.panel-body p.directory-lead, .directory-entry-copy > p'),
      category,
    ).toEqual(body);
  }
  await page.keyboard.press('Escape');
  await page.locator('.toolbar [data-action="map"]').click();
  await expect(page.locator('p.directory-lead')).toBeVisible();
  expect(await sizes(page, 'p.directory-lead')).toEqual(body);
  // The controls' opening guidance read at 18px over rows of 12px keys.
  await page.keyboard.press('Escape');
  await page.locator('.toolbar [data-action="settings"]').click();
  await page.locator('#overlay [data-action="help"]').click();
  await expect(page.locator('.controls-list')).toBeVisible();
  expect(await sizes(page, '.panel-body p.guide-lead')).toEqual(body);
});

/**
 * The soundtrack note in Settings set its title, description and note in rem (19.2, 14.72 and
 * 13.12px) and a narrow window's key hint read at 9.5px: the pixel face blurs between its
 * whole sizes.
 */
const fractional = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('#ui *')]
      .filter(
        (node) =>
          node.getClientRects().length &&
          getComputedStyle(node).visibility !== 'hidden' &&
          // An arriving place's title is set in the book face, which draws at any size.
          getComputedStyle(node).fontFamily.startsWith('"Way Pixel"') &&
          [...node.childNodes].some((child) => child.nodeType === 3 && child.textContent?.trim()),
      )
      .map((node) => [node, parseFloat(getComputedStyle(node).fontSize)] as const)
      .filter(([, size]) => Math.abs(size - Math.round(size)) > 0.01)
      .map(([node, size]) => `${node.tagName}.${node.className} ${size}px`),
  );

test('interface text sits at whole pixel sizes', async ({ page, isMobile }) => {
  const save = readFileSync('tests/fixtures/saves/v8-living-galilee-complete.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await settled(page);
  expect(await fractional(page)).toEqual([]);
  await page.locator('.toolbar [data-action="settings"]').click();
  await expect(page.locator('.soundtrack-note')).toBeVisible();
  expect(await fractional(page)).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(page.locator('.soundtrack-note')).toBeHidden();
  if (isMobile) return;
  // A narrow desktop window keeps the key hint a pointer can use.
  await page.setViewportSize({ width: 600, height: 800 });
  await expect(page.locator('#nearby-action kbd')).toBeVisible();
  expect(await fractional(page)).toEqual([]);
});

/**
 * Way Pixel draws crisply only at 12, 18, 24 and 36px, and on a desktop each CSS pixel is a
 * screen pixel. The tray's subtitle sat at 10px, a scene's description and save note at 16 and
 * 13, the journal's story filter and Elsewhere heading at 16 and a memory's source tag at 13.5.
 * Letters set a part of a pixel further apart stood unevenly, one gap of one pixel and the next
 * of two, in the story card's heading, every window's and a scene's buttons.
 */
const offGrid = (page: Page, phone = false) =>
  page.evaluate(
    (phone) =>
      [...document.querySelectorAll<HTMLElement>('#ui *')]
        .filter(
          (node) =>
            node.getClientRects().length &&
            !node.closest('.sr-only, svg') &&
            getComputedStyle(node).visibility !== 'hidden' &&
            getComputedStyle(node).fontFamily.startsWith('"Way Pixel"') &&
            [...node.childNodes].some((child) => child.nodeType === 3 && child.textContent?.trim()),
        )
        .map((node) => {
          const style = getComputedStyle(node);
          return [node, parseFloat(style.fontSize), parseFloat(style.letterSpacing) || 0] as const;
        })
        // A 0px label is text hidden behind an icon.
        .filter(
          ([, size, apart]) =>
            size > 0 &&
            (!Number.isInteger(apart) ||
              // A phone draws each CSS pixel as two or three of its own, so its sizes need only
              // be whole pixels of the face at one of those: a multiple of 6 or of 4.
              (phone ? size % 6 !== 0 && size % 4 !== 0 : ![12, 18, 24, 36].includes(size))),
        )
        .map(([node, size, apart]) => `${node.tagName}.${node.className} ${size}px +${apart}`),
    phone,
  );
const open = async (page: Page, fixture: string) => {
  const save = readFileSync(`tests/fixtures/saves/${fixture}.json`, 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await settled(page);
};

test('desktop pixel text keeps to the sizes its face draws', async ({ page }, info) => {
  test.skip(info.project.name !== 'chromium', 'Phones draw two or three screen pixels a point');
  await page.goto('/');
  await expect(page.locator('.welcome-card .primary-button')).toBeVisible();
  expect(await offGrid(page), 'title').toEqual([]);
  await open(page, 'v6-interrupted-repair');
  await expect(page.locator('.nearby-choices small').first()).toBeVisible();
  expect(await offGrid(page), 'tray').toEqual([]);
  // A piece of work's name was 30px at the large reading size: two and a half to a pixel.
  await open(page, 'v8-channel-prepared');
  await visit(page, 'spring-source');
  await page.evaluate(() => (document.documentElement.dataset.textSize = 'large'));
  expect(await offGrid(page), 'work in large text').toEqual([]);
  await open(page, 'v9-storm-waking');
  await page.locator('.scene-observation summary').click();
  await expect(page.locator('.scene-observation p').first()).toBeVisible();
  expect(await offGrid(page), 'scene').toEqual([]);
  await open(page, 'v8-living-galilee-complete');
  await page.locator('.toolbar [data-action="journal"]').click();
  await expect(page.locator('.elsewhere-stories summary')).toBeVisible();
  expect(await offGrid(page), 'overview').toEqual([]);
  await page.locator('[data-action="journal-category"][data-value="memories"]').click();
  await expect(page.locator('.reference-tag').first()).toBeVisible();
  expect(await offGrid(page), 'memories').toEqual([]);
  // The road's and the lake's clues, reviewed in the journal, read at the page's 16px.
  for (const [fixture, clues] of [
    ['v7-road-investigation', '.evidence-cards p'],
    ['v9-crossing-evidence', '.crossing-observations p'],
  ] as const) {
    await open(page, fixture);
    await page.getByRole('button', { name: 'Review the clues', exact: true }).click();
    await expect(page.locator(clues).first()).toBeVisible();
    expect(await offGrid(page), fixture).toEqual([]);
  }
});

/**
 * Way Pixel has a 12-pixel em, so on a 2× phone it draws crisply at multiples of 6px and on a
 * 3× phone at multiples of 4. The title's footnote, the story card's eyebrow and count and the
 * control hints sat at 10px, the objective and journal tabs at 14, window paragraphs at 15, and
 * a scene's pause and continue at 11 and 13: crisp at neither. They take 12, crisp at both, and
 * the objective 16, as it reads at no less than 14.
 */
test('phone pixel text keeps to sizes its face draws at two or three screen pixels a point', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'mobile-chromium', 'Phone sizes');
  await page.goto('/');
  await expect(page.locator('.welcome-note')).toBeVisible();
  expect(await offGrid(page, true), 'title').toEqual([]);
  // Held wide, the title tightens its copy, still at a size the face draws.
  await page.setViewportSize({ width: 844, height: 390 });
  await expect.poll(() => offGrid(page, true), { message: 'title held wide' }).toEqual([]);
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, 'v8-supply-on-the-road');
  expect(await offGrid(page, true), 'story card').toEqual([]);
  await page.locator('.toolbar [data-action="journal"]').click();
  await expect(page.locator('.journal-categories')).toBeVisible();
  expect(await offGrid(page, true), 'journal').toEqual([]);
  await dismiss(page);
  await page.locator('.toolbar [data-action="settings"]').click();
  await expect(page.locator('.soundtrack-note')).toBeVisible();
  expect(await offGrid(page, true), 'settings').toEqual([]);
  await page.locator('#overlay [data-action="help"]').click();
  await expect(page.locator('.controls-list')).toBeVisible();
  expect(await offGrid(page, true), 'controls').toEqual([]);
  await open(page, 'v5-interrupted-roof');
  await expect(page.locator('.scene-pause')).toBeVisible();
  expect(await offGrid(page, true), 'scene').toEqual([]);
  await open(page, 'v6-interrupted-repair');
  await expect(page.locator('.nearby-choices button').first()).toBeVisible();
  expect(await offGrid(page, true), 'tray').toEqual([]);
  await open(page, 'v2-complete-prelude');
  await page.locator('#nearby-action').click();
  await expect(page.locator('.dialogue-choices button').first()).toBeVisible();
  expect(await offGrid(page, true), 'story dialogue').toEqual([]);
});

/** A person's long last note once wrapped back under their chathead, out of line with the rest. */
test('each line of a person’s journal entry keeps to the column beside the chathead', async ({
  page,
}) => {
  const save = readFileSync('tests/fixtures/saves/v8-living-galilee-complete.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await settled(page);
  await page.locator('.toolbar [data-action="journal"]').click();
  await page.locator('[data-action="journal-category"][data-value="people"]').click();
  await expect(page.locator('.directory-chathead').first()).toBeVisible();
  const entries = await page
    .locator('.directory-entry-copy:has(> .directory-chathead)')
    .evaluateAll((copies) =>
      copies.map((copy) => {
        const head = copy.querySelector('.directory-chathead')!.getBoundingClientRect();
        const lines = [...copy.querySelectorAll(':scope > h3, :scope > p')].map(
          (line) => line.getBoundingClientRect().left,
        );
        return { name: copy.querySelector('h3')!.textContent, head: head.right, lines };
      }),
    );
  expect(entries.length).toBeGreaterThan(3);
  expect(entries.some((entry) => entry.lines.length >= 4)).toBe(true);
  for (const entry of entries)
    for (const left of entry.lines) expect(left, entry.name!).toBeGreaterThanOrEqual(entry.head);
});

/**
 * The walk with Amos once ended a quest card line on “1” and began the next with “/ 5”, and then
 * began a line with the “·” that joins the count to its words.
 */
test('a quest card keeps its step count on one line', async ({ page }) => {
  const save = readFileSync('tests/fixtures/saves/v5-interrupted-walk.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  const card = page.locator('#quest-card');
  await expect(card).toContainText('1 / 5');
  const lines = await card.evaluate((node) => {
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    for (let text = walker.nextNode(); text; text = walker.nextNode()) {
      const at = /turn\s·\s1\s\/\s5/.exec(text.textContent ?? '');
      if (!at) continue;
      const range = document.createRange();
      range.setStart(text, at.index);
      range.setEnd(text, at.index + at[0].length);
      return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
    }
    return 0;
  });
  expect(lines).toBe(1);
});

/**
 * Way Pixel's bold face is drawn by inking each pixel's right neighbour, which closed the gaps
 * of its ellipsis: a neighbour's trailing "…" overhead read as an underscore.
 */
test('the bold ellipsis draws three dots, as three bold periods do', async ({ page }) => {
  await page.goto('/');
  const marks = await page.evaluate(async () => {
    await document.fonts.load('700 12px "Way Pixel"');
    const canvas = document.createElement('canvas');
    canvas.width = 40;
    canvas.height = 16;
    const context = canvas.getContext('2d', { willReadFrequently: true })!;
    const runs = (text: string) => {
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.font = '700 12px "Way Pixel"';
      context.fillStyle = '#000';
      context.fillText(text, 2, 12);
      const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
      const inked = (x: number) =>
        [...Array(canvas.height).keys()].some((y) => data[(y * canvas.width + x) * 4 + 3]! > 127);
      let count = 0;
      for (let x = 0; x < canvas.width; x++) if (inked(x) && !inked(x - 1)) count++;
      return { count, width: context.measureText(text).width };
    };
    return { ellipsis: runs('…'), periods: runs('...') };
  });
  expect(marks.ellipsis.count).toBe(3);
  // Hosted Linux measures text a hundred-thousandth of a pixel short.
  expect(marks.ellipsis.width).toBeCloseTo(marks.periods.width, 2);
});

/**
 * Large reading set a neighbour's words larger, but a Gospel scene's narration, Scripture and
 * description kept their standard 12, 18 and 12px: the scene's own sizes outranked the larger.
 */
test('large reading reaches a Gospel scene’s narration, Scripture and transcript', async ({
  page,
}) => {
  await open(page, 'v9-storm-waking');
  // Larger text resizes the scene's reading, whose fold is then fitted between two lines. The
  // fitting ran inside the size watcher and resized the reading it watched, which a browser
  // reports as an error on the page.
  await page.evaluate(() => {
    const errors: string[] = [];
    (window as unknown as { pageErrors: string[] }).pageErrors = errors;
    window.addEventListener('error', (event) => errors.push(event.message));
  });
  const read = () =>
    page.evaluate(() =>
      ['.scene-narration', '.scene-scripture', '.scene-observation p'].map((selector) =>
        parseFloat(getComputedStyle(document.querySelector(selector)!).fontSize),
      ),
    );
  await expect(page.locator('.scene-scripture').first()).toBeAttached();
  await page.locator('.scene-observation summary').click();
  expect(await read()).toEqual([12, 18, 12]);
  await page.locator('.toolbar [data-action="settings"]').click();
  await page.locator('[data-setting="textSize"]').selectOption('large');
  await page.keyboard.press('Escape');
  await expect(page.locator('html')).toHaveAttribute('data-text-size', 'large');
  expect(await read()).toEqual([18, 24, 18]);
  // The refitted fold falls between two lines, as the reading stands at its start, and nothing
  // was reported on the way.
  await expect
    .poll(() =>
      page.locator('.scene-reading').evaluate((reading) => {
        const fold = reading.getBoundingClientRect().top + reading.clientTop + reading.clientHeight;
        const walker = document.createTreeWalker(reading, NodeFilter.SHOW_TEXT);
        const range = document.createRange();
        let cut = 0;
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const parent = node.parentElement;
          if (
            !node.textContent?.trim() ||
            !parent ||
            parent.closest('.sr-only') ||
            parent.checkVisibility?.() === false
          )
            continue;
          range.selectNodeContents(node);
          for (const rect of range.getClientRects()) {
            const top = rect.top + reading.scrollTop,
              bottom = rect.bottom + reading.scrollTop;
            if (rect.width && rect.height && top < fold - 1 && bottom > fold + 1) cut += 1;
          }
        }
        return cut;
      }),
    )
    .toBe(0);
  expect(
    await page.evaluate(() => (window as unknown as { pageErrors: string[] }).pageErrors),
  ).toEqual([]);
  // So does its transcript, where the narration stayed at 18px and the Scripture grew 2px.
  await page.locator('#scene-controls [data-action="transcript"]').click();
  await expect(page.locator('.transcript-beat blockquote').first()).toBeVisible();
  expect(
    await page.evaluate(() =>
      ['.transcript-beat p:not(.caption-source)', '.transcript-beat blockquote'].map((selector) =>
        parseFloat(getComputedStyle(document.querySelector(selector)!).fontSize),
      ),
    ),
  ).toEqual([22, 22]);
});

/**
 * The journey recap read at 18px on a desktop and 12px on a phone whatever the reading size:
 * its own size, and a phone's for every window paragraph, outranked large reading.
 */
test('large reading reaches the journey recap', async ({ page, isMobile }) => {
  await open(page, 'v10-way-home-complete');
  const recap = async () => {
    await page.locator('.toolbar [data-action="journal"]').click();
    await page.locator('[data-action="recap"]').click();
    await expect(page.locator('.journey-recap p').first()).toBeVisible();
    const sizes = await page
      // "Last remembered" heads what follows, and keeps the headings' size.
      .locator('.journey-recap p:not(.recap-memory)')
      .evaluateAll((nodes) => [...new Set(nodes.map((n) => getComputedStyle(n).fontSize))]);
    await page.keyboard.press('Escape');
    return sizes;
  };
  expect(await recap()).toEqual([isMobile ? '12px' : '18px']);
  await page.locator('.toolbar [data-action="settings"]').click();
  await page.locator('[data-setting="textSize"]').selectOption('large');
  await page.keyboard.press('Escape');
  await expect(page.locator('html')).toHaveAttribute('data-text-size', 'large');
  expect(await recap()).toEqual([isMobile ? '18px' : '24px']);
});

/** The guide's opening lines grew with the setting and the controls beneath them stayed at 12px. */
test('large reading reaches the guide to the controls', async ({ page, isMobile }) => {
  await open(page, 'v10-way-home-complete');
  const rows = page.locator('.controls-list > div:visible');
  const guide = async () => {
    await page.locator('.toolbar [data-action="settings"]').click();
    await page.locator('#overlay [data-action="help"]').click();
    await expect(rows.first()).toBeVisible();
    const read = {
      rows: await rows.count(),
      sizes: await sizes(
        page,
        '.controls-list :is(dt, dd):visible, .controls-list ~ .content-note',
      ),
      // Whether a control stands over what it does or beside it.
      stacked: await rows.first().evaluate((row) => {
        const [control, does] = [...row.children].map((part) => part.getBoundingClientRect());
        return does!.top >= control!.bottom;
      }),
      spill: await page.locator('.panel-body').evaluate((n) => n.scrollWidth - n.clientWidth),
    };
    await page.keyboard.press('Escape');
    return read;
  };
  const standard = await guide();
  expect(standard).toMatchObject({ sizes: ['12px'], stacked: false, spill: 0 });
  await page.locator('.toolbar [data-action="settings"]').click();
  await page.locator('[data-setting="textSize"]').selectOption('large');
  await page.keyboard.press('Escape');
  await expect(page.locator('html')).toHaveAttribute('data-text-size', 'large');
  expect(await guide()).toEqual({
    rows: standard.rows,
    sizes: ['18px'],
    stacked: isMobile,
    spill: 0,
  });
});

/** The desktop's satchel tab and the journey map's closing note held their words at 12px. */
// Large text reached the windows but not the chatbox, where a notice that has gone is read again.
test('large reading reaches the chatbox and the line said there', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The chatbox belongs to the desktop frame');
  await page.setViewportSize({ width: 1280, height: 720 });
  await open(page, 'v2-complete-prelude');
  const box = () =>
    page.locator('.traveler-card').evaluate((card: HTMLElement) => ({
      card: card.offsetHeight,
      log: card.querySelector<HTMLElement>('.chat-log')!.offsetHeight,
    }));
  const before = await box();
  await page.getByRole('button', { name: 'Settings and saves' }).first().click();
  await page.locator('[data-setting="textSize"]').selectOption('large');
  await page.keyboard.press('Escape');
  await expect(page.locator('#overlay .panel')).toHaveCount(0);
  await page.locator('#game-canvas').focus();
  await page.keyboard.press('Enter');
  await page.keyboard.type('Peace be with you');
  await expect(page.locator('.chat-input')).toHaveValue('Peace be with you');
  expect(await sizes(page, '.chat-log li, .chat-say-name, .chat-input')).toEqual(['18px']);
  // The field is as tall as its letters: two pixels lower, it shaved the top of a "b".
  expect(
    await page.locator('.chat-input').evaluate((field: HTMLElement) => field.offsetHeight),
  ).toBeGreaterThanOrEqual(18);
  expect(await box()).toEqual(before);
});

// A notice is gone in seconds, and was the one thing said to the traveler that stayed small.
test('large reading reaches notices, the notes beside the saved journeys and the Rest tab', async ({
  page,
  isMobile,
}) => {
  await page.setViewportSize(isMobile ? { width: 390, height: 844 } : { width: 1280, height: 720 });
  await holdNotices(page);
  await open(page, 'v2-complete-prelude');
  const notice = page.locator('#toast');
  const letters = () =>
    notice.evaluate((node: HTMLElement) => {
      const { fontSize, lineHeight } = getComputedStyle(node.querySelector('.toast-text')!);
      return node.offsetHeight > 0 ? `${fontSize}/${lineHeight}` : 'unseen';
    });
  await page.getByRole('button', { name: 'Settings and saves' }).first().click();
  await page.locator('[data-setting="textSize"]').selectOption('large');
  await expect.poll(letters, 'in a window').toBe('18px/24px');
  expect(await sizes(page, '.settings-note, .setting-row > span, .setting-row small')).toEqual([
    '18px',
  ]);
  await page.keyboard.press('Escape');
  await expect(page.locator('#overlay .panel')).toHaveCount(0);
  await expect.poll(letters, 'over the world').toBe('18px/24px');
  if (!isMobile) {
    // So do the words of the Rest tab, which still has nothing to scroll.
    await page.locator('.toolbar [data-action="logout-panel"]').click();
    const rest = page.locator('.logout-panel');
    await expect(rest).toBeVisible();
    expect(await sizes(page, '.logout-panel :is(.logout-note, .logout-place)')).toEqual(['18px']);
    for (const height of [720, 600, 560]) {
      await page.setViewportSize({ width: 1280, height });
      await expect
        .poll(() => rest.evaluate((node) => node.scrollHeight - node.clientHeight), `${height}px`)
        .toBe(0);
    }
    return;
  }
  // On a phone held sideways three such lines would reach the menus.
  await page.setViewportSize({ width: 667, height: 375 });
  await expect.poll(() => notice.evaluate((node) => getComputedStyle(node).fontSize)).toBe('12px');
});

test('large reading reaches an empty satchel, both maps’ places and the journey map’s note', async ({
  page,
  isMobile,
}) => {
  await open(page, 'v10-way-home-complete');
  await page.locator('.toolbar [data-action="settings"]').click();
  await page.locator('[data-setting="textSize"]').selectOption('large');
  await page.keyboard.press('Escape');
  await expect(page.locator('html')).toHaveAttribute('data-text-size', 'large');
  await page.locator('.toolbar [data-action="map"]').click();
  // The list beside the local map alone stayed small under a line that had grown.
  await expect(page.locator('.map-destinations')).toBeVisible();
  expect.soft(await sizes(page, '.map-destinations button :is(span, small)')).toEqual(['18px']);
  // On a phone two columns of them ran one or two words to a line.
  if (isMobile)
    expect
      .soft(
        await page
          .locator('.map-destinations button')
          .evaluateAll((nodes) => new Set(nodes.map((n) => (n as HTMLElement).offsetLeft)).size),
      )
      .toBe(1);
  await page.locator('#overlay [data-action="journey-map"]').click();
  await expect(page.locator('.journey-atlas-surface > .content-note')).toBeVisible();
  expect.soft(await sizes(page, '.journey-destination h3')).toEqual(['18px']);
  expect.soft(await sizes(page, '.journey-atlas-surface > .content-note')).toEqual(['18px']);
  await page.keyboard.press('Escape');
  await page.locator('.toolbar [data-action="inventory"]').click();
  await expect(page.locator('.satchel-inspection-empty p')).toBeVisible();
  expect.soft(await sizes(page, '.satchel-inspection-empty :is(strong, p)')).toEqual(['18px']);
});

/** The snapshot's words read at a blurred 16px between 12px tables, its headings hard on them. */
test('the rendering snapshot is set at the face’s sizes, its headings clear of the tables', async ({
  page,
  isMobile,
}) => {
  await ready(page);
  await dismiss(page);
  await settled(page);
  await page.keyboard.press('F3');
  await page.locator('.asset-diagnostics + details summary').click();
  await expect(page.locator('.asset-diagnostics + details p')).toBeVisible();
  expect(await offGrid(page, isMobile)).toEqual([]);
  const gap = (table: string, next: string) =>
    page.evaluate(
      ([table, next]) =>
        document.querySelector(`${table} + ${next}`)!.getBoundingClientRect().top -
        document.querySelector(table!)!.getBoundingClientRect().bottom,
      [table, next],
    );
  expect(await gap('.diagnostics-table', 'h3')).toBeGreaterThanOrEqual(16);
  expect(await gap('.asset-diagnostics', 'details')).toBeGreaterThanOrEqual(12);
  // A long asset's name pushed the last count past the edge of a narrow phone.
  await page.setViewportSize({ width: 320, height: 568 });
  await expect
    .poll(() =>
      page.locator('#overlay .panel-body').evaluate((body) => body.scrollWidth - body.clientWidth),
    )
    .toBe(0);
});

/**
 * Under 700px a desktop window took a phone's 16 and 20px, whole at three screen pixels a point
 * and blurred at one. The clues' step and a marker study's words were 16 and 12.8px below the
 * classic frame.
 */
test('a narrow or low window draws the pixel face at its own sizes', async ({ page }, info) => {
  test.skip(info.project.name !== 'chromium', 'One screen pixel a point');
  await page.setViewportSize({ width: 600, height: 800 });
  await open(page, 'v7-road-investigation');
  expect(await offGrid(page), 'world').toEqual([]);
  for (const [tab, shown] of [
    ['journal', '.journey-overview'],
    ['map', '.map-destinations'],
  ] as const) {
    await page.locator(`.toolbar [data-action="${tab}"]`).click();
    await expect(page.locator(shown)).toBeVisible();
    expect(await offGrid(page), tab).toEqual([]);
    if (tab === 'journal') {
      await page.locator('.journal-categories [data-value="stories"]').click();
      await expect(page.locator('.story-register').first()).toBeVisible();
      expect(await offGrid(page), 'stories').toEqual([]);
      // A transcript's fold and its source link stood at 16px on every screen but the largest.
      await page.locator('[data-journal-filter]').selectOption('roof');
      await page.locator('#overlay [data-action="transcript"][data-value="roof"]').click();
      await expect(page.locator('.transcript-beat summary').first()).toBeVisible();
      expect(await offGrid(page), 'transcript').toEqual([]);
    } else {
      await page.locator('#overlay [data-action="journey-map"]').click();
      await expect(page.locator('.journey-destination h3').first()).toBeVisible();
      expect(await offGrid(page), 'journey map').toEqual([]);
    }
    await page.keyboard.press('Escape');
  }
  await page.setViewportSize({ width: 900, height: 560 });
  await page.getByRole('button', { name: 'Review the clues', exact: true }).click();
  await expect(page.locator('.road-evidence p').first()).toBeVisible();
  expect(await offGrid(page), 'clues').toEqual([]);
});

/** The way back to the main story stood at 13px, and a sideways phone's cue to scroll at 10. */
test('a phone’s small print keeps to sizes its face draws', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile-chromium', 'Phone sizes');
  await ready(page);
  await dismiss(page);
  await settled(page);
  await page.locator('.objective-toggle').click();
  await expect(page.locator('.village-shortcut')).toBeVisible();
  expect(await offGrid(page, true), 'story card').toEqual([]);
  await page.setViewportSize({ width: 844, height: 390 });
  await open(page, 'v10-saved-route');
  await expect(page.locator('.action-scroll-cue')).toBeVisible();
  expect(await offGrid(page, true), 'held wide').toEqual([]);
});

/**
 * A companion's road was set at 16 and 13.6px at every size, the village's small heading at 9 on a
 * phone, and the replays' note and an empty list of stories at 16. The numbers of the road and of
 * the replays stood part of a pixel off, which smeared their stops away.
 */
test('a story’s own page is set at the face’s sizes, its numbers on whole pixels', async ({
  page,
}, info) => {
  const phone = info.project.name === 'mobile-chromium';
  if (!phone) await page.setViewportSize({ width: 900, height: 560 });
  await open(page, 'v7-companion-waiting');
  await page.locator('.toolbar [data-action="journal"]').click();
  const stories = page.locator('.journal-categories [data-value="stories"]');
  const offPixel = (list: string) =>
    page.locator(`${list} li`).evaluateAll((items) =>
      Math.max(
        ...items.map((item) => {
          const { left } = item.getBoundingClientRect();
          return Math.abs(left - Math.round(left));
        }),
      ),
    );
  await stories.click();
  await page.locator('#overlay [data-action="open-story"][data-value="company"]').first().click();
  await expect(page.locator('.company-route li').first()).toBeVisible();
  expect(await offGrid(page, phone), 'company').toEqual([]);
  const gap = await page.locator('.company-overview').evaluate((overview) => {
    const [heading, words] = [...overview.children].map((child) => child.getBoundingClientRect());
    return words!.top - heading!.bottom;
  });
  expect(gap, 'room under the companion’s heading').toBeGreaterThanOrEqual(4);
  if (!phone)
    await expect
      .poll(() => offPixel('.company-route'), { message: 'road numbers', timeout: 3000 })
      .toBeLessThan(0.05);
  await page.locator('[data-journal-filter]').selectOption('village');
  await expect(page.locator('.village-summary-heading')).toBeVisible();
  expect(await offGrid(page, phone), 'village').toEqual([]);
  await page.locator('#overlay [data-action="replay-library"]').first().click();
  await expect(page.locator('.replay-library section').first()).toBeVisible();
  expect(await offGrid(page, phone), 'replays').toEqual([]);
  if (!phone && (await page.locator('.replay-library li').count()))
    await expect
      .poll(() => offPixel('.replay-library'), { message: 'replay numbers', timeout: 3000 })
      .toBeLessThan(0.05);
});

/**
 * A work's inspection was set at the face's sizes only in the classic frame, and fell to 16px in
 * a lower or narrower window. Why a piece of work must wait was 13.6px in all but an upright
 * phone's, against the button it speaks of, and a plan's sentence touched its heading and supplies.
 */
for (const [save, place, plan] of [
  ['v8-supply-on-the-road', 'rest-shade', '.rest-plan'],
  ['v8-channel-prepared', 'spring-source', '.channel-plan'],
] as const)
  test(`the inspection of ${place} is set at the face’s sizes with room about it`, async ({
    page,
  }, info) => {
    const phone = info.project.name === 'mobile-chromium';
    if (!phone) await page.setViewportSize({ width: 900, height: 560 });
    await open(page, save);
    await page
      .locator(`[data-action="navigate"][data-value="${place}"]`)
      .first()
      .evaluate((button: HTMLElement) => button.click());
    await page.locator('[data-action="work-inspect"]').first().click();
    await expect(page.locator(plan)).toBeVisible();
    await page
      .locator('.panel-body details')
      .evaluateAll((folds) => folds.forEach((fold) => ((fold as HTMLDetailsElement).open = true)));
    expect(await offGrid(page, phone), place).toEqual([]);
    if (place !== 'rest-shade') return;
    const room = await page.locator('.galilee-work').evaluate((work) => {
      const above = (selector: string) => {
        const node = work.querySelector(selector)!;
        const gap =
          node.getBoundingClientRect().top -
          node.previousElementSibling!.getBoundingClientRect().bottom;
        return Math.round(gap);
      };
      return {
        sentence: above('.rest-plan > h3 + p'),
        supplies: above('.rest-sockets'),
        waiting: above('.action-blocker'),
        inHand: above('.held-notice > p + button'),
      };
    });
    for (const [part, gap] of Object.entries(room))
      expect(gap, `room above ${part}`).toBeGreaterThanOrEqual(5);
  });

/** Centred on its step, the box of one that wraps fell between its lines. */
test('a step that wraps keeps its box beside its first line', async ({ page }, info) => {
  if (info.project.name === 'mobile-chromium')
    await page.setViewportSize({ width: 360, height: 640 });
  await open(page, 'v8-resting-place-unfinished');
  await page.getByRole('button', { name: 'Settings and saves' }).click();
  await page.locator('[data-setting="textSize"]').selectOption('large');
  await dismiss(page);
  await page.locator('.objective-toggle').click();
  await expect(page.locator('.quest-card .quest-steps li').first()).toBeVisible();
  const steps = await page.locator('.quest-card .quest-steps li').evaluateAll((items) =>
    items.map((item) => {
      const box = item.querySelector('.step-mark')!.getBoundingClientRect();
      const words = document.createRange();
      words.selectNodeContents(item);
      const lines = [...words.getClientRects()].filter(
        ({ left, height }) => left > box.right && height > 5,
      );
      const first = lines.reduce((a, b) => (b.top < a.top ? b : a));
      return {
        lines: new Set(lines.map(({ top }) => Math.round(top))).size,
        off: Math.abs(box.top + box.height / 2 - (first.top + first.height / 2)),
      };
    }),
  );
  expect(Math.max(...steps.map(({ lines }) => lines)), 'a step wraps').toBeGreaterThan(1);
  for (const { off } of steps) expect(off).toBeLessThan(3);
});

/** Visible text whose smoothing is not its face's own: none for the pixel face, some for a serif. */
const misdrawn = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('#ui *')].flatMap((node) => {
      if (
        !node.getClientRects().length ||
        node.closest('svg') ||
        ![...node.childNodes].some((child) => child instanceof Text && child.data.trim())
      )
        return [];
      const style = getComputedStyle(node);
      const pixel = /^"?Way Pixel/.test(style.fontFamily);
      const plain = style.getPropertyValue('-webkit-font-smoothing') === 'none';
      return pixel === plain ? [] : [`${node.tagName}.${node.className} ${style.fontFamily}`];
    }),
  );

/**
 * A centered line of an odd width starts on half a pixel. Smoothed, the pixel face was smeared
 * across two columns there, as were its letterspaced headings, on a 1x Mac screen.
 */
test('the pixel face is drawn without smoothing, and the serif faces with it', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.welcome-card')).toBeVisible();
  expect(await misdrawn(page), 'title').toEqual([]);
  await ready(page, completedJourney());
  await dismiss(page);
  expect(await misdrawn(page), 'world').toEqual([]);
  await library(page);
  expect(await misdrawn(page), 'replay library').toEqual([]);
  await page.locator('#overlay [data-action="replay-open"]').first().click();
  await expect(page.locator('.scene-scripture')).toBeVisible({ timeout: 20_000 });
  expect(await misdrawn(page), 'scene').toEqual([]);
  await page.locator('#scene-controls [data-action="transcript"]').click();
  await expect(page.locator('.transcript-beat').first()).toBeVisible();
  expect(await misdrawn(page), 'transcript').toEqual([]);
});

test('a centered paragraph is drawn in its own color on every line', async ({ page, isMobile }) => {
  // Other systems place the face, or smooth it, by their own rules.
  test.skip(isMobile || process.platform !== 'darwin', 'a 1x Mac screen');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page.locator('.welcome-saves')).toHaveCSS('opacity', '1');
  await page.evaluate(() => document.fonts.ready);
  const words = page.locator('.welcome-copy').first();
  const image = (await words.screenshot()).toString('base64');
  const lines = await words.evaluate(async (node, data) => {
    const picture = new Image();
    picture.src = `data:image/png;base64,${data}`;
    await picture.decode();
    const canvas = document.createElement('canvas');
    canvas.width = picture.width;
    canvas.height = picture.height;
    const context = canvas.getContext('2d')!;
    context.drawImage(picture, 0, 0);
    const height = parseFloat(getComputedStyle(node).lineHeight);
    return Array.from({ length: Math.round(picture.height / height) }, (_, line) => {
      const { data: pixels } = context.getImageData(
        0,
        Math.round(line * height),
        picture.width,
        Math.floor(height),
      );
      let white = 0;
      let gray = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i]! > 250) white++;
        else if (pixels[i]! > 60) gray++;
      }
      return { white, gray };
    });
  }, image);
  expect(lines.length).toBeGreaterThan(1);
  for (const { white, gray } of lines) {
    expect(white).toBeGreaterThan(100);
    expect(gray).toBeLessThan(white / 10);
  }
});

/**
 * "The way home" and Ruth's pouch set most of their words at no size of their own and took the
 * page's 16px in every window wider than an upright phone. The way home also ran its title, words
 * and button together, and gave no status, where every other story's card does.
 * On a phone Chapter I's steps and its chapter line were 15 and 10px beside everyone else's 12.
 */
for (const [save, story, page_] of [
  ['v10-return-visits', 'home', '.home-summary'],
  ['v11-lane-amphora-crossing-high', 'belonging', '.thread-evidence'],
  ['v10-return-visits', 'main', '.episode-summary'],
] as const)
  test(`the journal’s page for ${story} is set at the face’s sizes`, async ({ page }, info) => {
    const phone = info.project.name === 'mobile-chromium';
    await open(page, save);
    await page.locator('#hud [data-action="journal"]').first().click();
    await page.locator('[data-action="journal-category"][data-value="stories"]').first().click();
    await page.locator(`#overlay [data-action="open-story"][data-value="${story}"]`).click();
    const card = page.locator(page_);
    await expect(card).toBeVisible();
    expect(await offGrid(page, phone)).toEqual([]);
    if (!phone) {
      await page.setViewportSize({ width: 820, height: 600 });
      expect(await offGrid(page)).toEqual([]);
    }
    if (story !== 'home') return;
    await expect(card.locator('.status-pill')).toHaveText('in progress');
    const gaps = await card.evaluate((summary) => {
      const rows = [...summary.children].slice(0, 5).map((row) => row.getBoundingClientRect());
      return rows.slice(1).map((row, i) => row.top - rows[i]!.bottom);
    });
    expect(Math.min(...gaps), `room between the rows: ${gaps}`).toBeGreaterThanOrEqual(3);
  });

/**
 * Words of several lines were set 18.6 or 30.6px apart, so a screen drew one line 18 below the
 * last and the next one 19, and a story's own narration stood further apart than any speech.
 */
const unevenLines = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('#ui *')].flatMap((node) => {
      if (!node.getClientRects().length || getComputedStyle(node).display.startsWith('inline'))
        return [];
      const words = [...node.childNodes].filter((n) => n.nodeType === 3 && n.textContent?.trim());
      const tops = words.flatMap((text) => {
        const range = document.createRange();
        range.selectNodeContents(text);
        return [...range.getClientRects()].filter((box) => box.width > 1).map((box) => box.top);
      });
      const height = parseFloat(getComputedStyle(node).lineHeight);
      const lines = new Set(tops.map((top) => Math.round(top / height))).size;
      return lines > 1 && Math.abs(height - Math.round(height)) > 0.02
        ? [`${node.tagName}.${node.className} ${height}px`]
        : [];
    }),
  );

test('words of several lines are set a whole number of pixels apart', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const load = async (name: string) => {
    const save = readFileSync(`tests/fixtures/saves/${name}.json`, 'utf8');
    await ready(page, parseSave(JSON.parse(save)).state);
    await dismiss(page);
    await settled(page);
  };
  const even = async (where: string) => {
    for (const size of ['standard', 'large']) {
      await page.evaluate((value) => (document.documentElement.dataset.textSize = value), size);
      await page
        .locator('#overlay details')
        .evaluateAll((folds) =>
          folds.forEach((fold) => ((fold as HTMLDetailsElement).open = true)),
        );
      expect.soft(await unevenLines(page), `${where}, ${size} text`).toEqual([]);
    }
    await page.evaluate(() => (document.documentElement.dataset.textSize = 'standard'));
  };
  await load('v11-landing-observed');
  await even('the world');
  await page
    .locator('[data-action="navigate"][data-value="harbor-plank"]')
    .first()
    .evaluate((button: HTMLElement) => button.click());
  await expect(page.locator('.work-panel')).toBeVisible();
  await even('a piece of work');
  await page.locator('[data-action="work-inspect"]').first().click();
  await expect(page.locator('.harbor-inspection')).toBeVisible();
  await even('its inspection');

  await load('v8-living-galilee-complete');
  await page.locator('.toolbar [data-action="journal"]').click();
  await even('the journal');
  for (const category of ['stories', 'people', 'places', 'memories']) {
    await page
      .locator(`.journal-categories [data-action="journal-category"][data-value="${category}"]`)
      .click();
    await even(category);
  }
  await page.locator('#overlay [data-action="recap"]').click();
  await even('the recap');
  await page.keyboard.press('Escape');
  for (const place of ['inventory', 'map', 'settings']) {
    await page.locator(`.toolbar [data-action="${place}"]`).click();
    await expect(page.locator('#overlay > .panel')).toBeVisible();
    await even(place);
    if (place !== 'settings') await page.keyboard.press('Escape');
  }
  await page.locator('#overlay [data-action="help"]').click();
  await expect(page.locator('.controls-list')).toBeVisible();
  await even('the controls');
});

/**
 * Titles were the last words set a part of a pixel apart: the quest card's story name at 15.6px,
 * an account's title and Scripture in its transcript at 26.4px, a phone's window titles at 23.3px.
 * All that stands beneath such a line is moved by the same part of a pixel.
 */
test('titles and Scripture are set on whole pixels', async ({ page }) => {
  const load = async (name: string) => {
    const save = readFileSync(`tests/fixtures/saves/${name}.json`, 'utf8');
    await ready(page, parseSave(JSON.parse(save)).state);
    await dismiss(page);
    await settled(page);
  };
  const parts = async (selector: string) => {
    const lines = await page
      .locator(selector)
      .filter({ visible: true })
      .evaluateAll((nodes) => nodes.map((node) => parseFloat(getComputedStyle(node).lineHeight)));
    expect(lines.length, selector).toBeGreaterThan(0);
    return lines.map((line) => Math.round(Math.abs(line - Math.round(line)) * 100) / 100);
  };
  const whole = async (selector: string) =>
    expect.soft(new Set(await parts(selector)), selector).toEqual(new Set([0]));
  await load('v10-way-home-complete');
  await whole('.quest-eyebrow');
  await whole('.quest-card h1');
  await page.locator('.toolbar [data-action="settings"]').click();
  await whole('.panel-header h2');
  await load('v9-storm-waking');
  await whole('.scene-heading h1');
  await page.locator('[data-action="transcript"]').first().click();
  await whole('.panel-header h2');
  await whole('.transcript-beat h3');
  await whole('.transcript-beat blockquote');
  // On a phone the narration had been 12px, a size for small print in the pixel face, not this one.
  for (const [size, expected] of [
    ['standard', '18px'],
    ['large', '22px'],
  ]) {
    await page.evaluate((value) => (document.documentElement.dataset.textSize = value), size);
    const sizes = await page
      .locator('.transcript-beat :is(p:not(.caption-source), blockquote)')
      .evaluateAll((nodes) => nodes.map((node) => getComputedStyle(node).fontSize));
    expect.soft(new Set(sizes), `${size} text`).toEqual(new Set([expected]));
  }
});

/**
 * A drop-down cuts its choice at the edge of its padding. Between two pixels, that edge took the
 * first one of the first letter: "Low" had lost the upright of its L, and "Full" that of its F.
 */
test('a drop-down shows the whole of its first letter', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const save = readFileSync('tests/fixtures/saves/v10-way-home-complete.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await settled(page);
  await page.locator('.toolbar [data-action="settings"]').click();
  for (const choice of ['Low', 'Full guidance']) {
    const list = page
      .locator('#overlay select')
      .filter({ has: page.locator('option:checked', { hasText: new RegExp(`^${choice}$`) }) });
    await list.scrollIntoViewIfNeeded();
    // On a whole pixel, as a renderer that sets type between pixels would otherwise smear it.
    await expect
      .poll(() =>
        list.evaluate((select) => {
          const { left } = select.getBoundingClientRect();
          return Math.abs(left - Math.round(left)) < 0.1;
        }),
      )
      .toBe(true);
    const picture = (await list.screenshot()).toString('base64');
    const upright = await page.evaluate(async (picture) => {
      const image = new Image();
      image.src = `data:image/png;base64,${picture}`;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext('2d')!;
      context.drawImage(image, 0, 0);
      const { data } = context.getImageData(0, 0, image.width, image.height);
      // Past the sunken frame, the first column with ink is the letter's upright.
      for (let x = Math.round(8 * devicePixelRatio); x < image.width / 2; x++) {
        let ink = 0;
        for (let y = Math.round(8 * devicePixelRatio); y < image.height - 8 * devicePixelRatio; y++)
          if (data[(y * image.width + x) * 4]! < 90) ink++;
        if (ink) return ink / devicePixelRatio;
      }
      return 0;
    }, picture);
    expect.soft(upright, choice).toBeGreaterThanOrEqual(7);
  }
});

/**
 * A returning traveler's recap on the title card had been set right on a desktop only. A phone
 * drew it at 15.2px, larger and softer than the card's other copy, and pushed the card's last
 * lines out of its foot.
 */
test('the title card’s recap is set with the card’s other copy', async ({ page }) => {
  await page.goto('/');
  await ready(page, completedJourney());
  await dismiss(page);
  await page.reload();
  const recap = page.locator('.welcome-recap');
  await recap.locator('summary').click();
  const lines = '.welcome-recap :is(p, summary)';
  await expect(recap.locator('details p').first()).toBeVisible();
  expect(await sizes(page, lines)).toEqual(await sizes(page, '.welcome-copy:not(.secondary)'));
  expect(await fractional(page)).toEqual([]);
  await page.evaluate(() => (document.documentElement.dataset.textSize = 'large'));
  expect(await sizes(page, lines)).toEqual(['18px']);
});

/** At the larger reading size the speech grew to 24px under a name left at 18. */
test('a speaker’s name is never smaller than the speech', async ({ page, isMobile }) => {
  if (!isMobile) await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Saves & settings' }).click();
  await page.locator('[data-setting="textSize"]').selectOption('large');
  const save = readFileSync('tests/fixtures/saves/v11-landing-observed.json', 'utf8');
  for (const [person, speech] of [
    ['ezra', '.dialogue-text'],
    ['eliab', '.panel-lead'],
  ] as const) {
    await ready(page, parseSave(JSON.parse(save)).state);
    await dismiss(page);
    await visit(page, person);
    const [name] = await sizes(page, '#overlay h2');
    const [words] = await sizes(page, `#overlay ${speech}`);
    expect(parseFloat(name!), person).toBeGreaterThanOrEqual(parseFloat(words!));
  }
});

/** At the larger reading size a phone's story card set its title at 16px over an 18px objective. */
test('a story card’s title is never smaller than its objective', async ({ page, isMobile }) => {
  if (!isMobile) await page.setViewportSize({ width: 1280, height: 720 });
  const save = readFileSync('tests/fixtures/saves/v11-landing-observed.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  for (const size of ['standard', 'large']) {
    await page.locator('.toolbar [data-action="settings"]').click();
    await page.locator('[data-setting="textSize"]').selectOption(size);
    await dismiss(page);
    const [title] = await sizes(page, '.quest-card h1');
    const [objective] = await sizes(page, '.quest-card .current-objective');
    expect(parseFloat(title!), size).toBeGreaterThanOrEqual(parseFloat(objective!));
  }
});

/** On a phone one of the recap's headings shrank with the prose; large, all of them stood under it. */
test('the recap’s headings share one size, never smaller than the words they head', async ({
  page,
  isMobile,
}) => {
  if (!isMobile) await page.setViewportSize({ width: 1280, height: 720 });
  const save = readFileSync('tests/fixtures/saves/v8-supply-on-the-road.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  for (const size of ['standard', 'large']) {
    await page.locator('.toolbar [data-action="settings"]').click();
    await page.locator('[data-setting="textSize"]').selectOption(size);
    await dismiss(page);
    await page.locator('.toolbar [data-action="journal"]').click();
    await page.locator('.journey-tools [data-action="recap"]').click();
    const sizes = await page.locator('.journey-recap').evaluate((recap) => {
      const px = (node: Element) => parseFloat(getComputedStyle(node).fontSize);
      return {
        headings: [...recap.querySelectorAll('.recap-memory, h4')].map(px),
        prose: px(recap.querySelector('.recap-memory + p')!),
      };
    });
    expect(sizes.headings.length).toBeGreaterThan(2);
    expect(new Set(sizes.headings).size, `${size}: ${sizes.headings}`).toBe(1);
    expect(sizes.headings[0], size).toBeGreaterThanOrEqual(sizes.prose);
    await dismiss(page);
    // So does the heading of the note at the journal's foot.
    await page.locator('.toolbar [data-action="journal"]').click();
    const note = await page.locator('.journal-reading > .content-note').evaluate((box) => {
      const px = (part: string) => parseFloat(getComputedStyle(box.querySelector(part)!).fontSize);
      return { heading: px('strong'), prose: px('p') };
    });
    expect(note.heading, size).toBeGreaterThanOrEqual(note.prose);
    await dismiss(page);
  }
});

/**
 * The finished morning's last line was set at 19px, between the pixel face's whole sizes, and
 * its three memories lay on pale mint plates from an older look of the journal.
 */
test('the finished village story is set and painted as the journal is', async ({ page }) => {
  const save = readFileSync('tests/fixtures/saves/v4-interrupted-lake.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await settled(page);
  await page.locator('.toolbar [data-action="journal"]').click();
  await page.locator('.journal-categories [data-value="stories"]').click();
  await page.locator('[data-action="journal-status"][data-value="completed"]').click();
  await page.locator('[data-action="open-story"][data-value="village"]').click();
  const summary = page.locator('.village-summary');
  await expect(summary.locator('.discovery-card.remembered')).toHaveCount(3);
  for (const [width, height] of [
    [390, 844],
    [1024, 768],
    [1280, 800],
  ] as const) {
    await page.setViewportSize({ width, height });
    const said = await sizes(page, '.village-summary > p:not(.village-complete)');
    expect(await sizes(page, '.village-complete'), `${width}×${height}`).toEqual(said);
  }
  // No plate is brighter than the page it lies on.
  const light = (selector: string) =>
    page
      .locator(selector)
      .first()
      .evaluate((node) => {
        const [r, g, b] = getComputedStyle(node).backgroundColor.match(/\d+/g)!.map(Number);
        return r! * 0.3 + g! * 0.59 + b! * 0.11;
      });
  expect(await light('.discovery-card.remembered')).toBeLessThan(await light('.village-summary'));
});

/** "Board the boat" stood half as big again as "See connected places" in the same row. */
test('a landing’s buttons are lettered alike', async ({ page }) => {
  const save = readFileSync('tests/fixtures/saves/v9-cove-berthed.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await settled(page);
  await visit(page, 'board-sheltered-cove');
  await expect(page.locator('.gate-actions button')).toHaveCount(3);
  expect(await sizes(page, '.gate-actions button')).toHaveLength(1);
});

// From the boat "See the landing" stood on a row of its own under the other two, with room beside
// them; on a sideways phone the window's fold cut it in two, and upright it stood further off.
test('a landing seen from the boat keeps its three choices in one row', async ({
  page,
  isMobile,
}) => {
  const save = readFileSync('tests/fixtures/saves/v9-crossing-evidence.json', 'utf8');
  await page.setViewportSize(isMobile ? { width: 844, height: 390 } : { width: 1280, height: 720 });
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await expect(page.locator('#toast')).toBeHidden({ timeout: 15_000 });
  await visit(page, 'dock-capernaum');
  const read = () =>
    page.locator('#overlay .panel-body').evaluate((body) => ({
      over: Math.max(0, body.scrollHeight - body.clientHeight - 1),
      tops: [...body.querySelectorAll('button')].map((button) =>
        Math.round(button.getBoundingClientRect().top),
      ),
    }));
  await expect
    .poll(async () => {
      const { over, tops } = await read();
      return { over, choices: tops.length, rows: new Set(tops).size };
    })
    .toEqual({ over: 0, choices: 3, rows: 1 });
  expect(await sizes(page, '.gate-actions button')).toHaveLength(1);
  if (!isMobile) return;
  await page.setViewportSize({ width: 390, height: 844 });
  await expect
    .poll(async () => {
      const { tops } = await read();
      return tops.slice(1).map((top, i) => top - tops[i]!);
    })
    .toEqual([54, 54]);
});

/**
 * On a phone or a tablet the ordinary speech was as large as the large one: a reader who chose
 * Large was given not a word of a talk any larger. A neighbor's answers then stood larger than
 * what they answered.
 */
test('the large reading size reaches a talk on every screen, words and answers alike', async ({
  page,
  isMobile,
}) => {
  await page.setViewportSize(isMobile ? { width: 390, height: 844 } : { width: 960, height: 600 });
  const choose = async (size: string) => {
    await page.locator('.toolbar [data-action="settings"]').click();
    await page.locator('[data-setting="textSize"]').selectOption(size);
    await dismiss(page);
  };
  const talk = async (within: string, words: string, answers: string) => {
    const box = page.locator(within);
    await expect(box).toBeVisible();
    return [
      ...(await sizes(page, `${within} h2`)),
      ...(await sizes(page, `${within} ${words}`)),
      ...(await sizes(page, `${within} ${answers}`)),
    ];
  };
  await ready(page);
  await dismiss(page);
  for (const [size, expected] of [
    ['standard', '18px'],
    ['large', '24px'],
  ] as const) {
    await choose(size);
    await visit(page, 'simon');
    expect(await talk('.dialogue-box', '.dialogue-text', '.dialogue-choices button')).toEqual([
      expected,
      expected,
      expected,
    ]);
    await page.keyboard.press('Escape');
    await expect(page.locator('.dialogue-box')).toHaveCount(0);
  }
  const met = readFileSync('tests/fixtures/saves/v7-road-investigation.json', 'utf8');
  await ready(page, parseSave(JSON.parse(met)).state);
  await dismiss(page);
  await choose('large');
  await visit(page, 'tamar');
  const neighbor = await talk('.conversation-context', '.panel-lead', '.context-actions button');
  expect(new Set(neighbor)).toEqual(new Set(['24px']));
  // The shortest window keeps the talk's name, words and an answer together at 18px.
  await page.setViewportSize({ width: 844, height: 390 });
  const short = await talk('.conversation-context', '.panel-lead', '.context-actions button');
  expect(new Set(short)).toEqual(new Set(['18px']));
});

// The rule had named talks with people alone, and a word about the well kept an 18px answer.
test('the large reading size reaches a word about a thing, and its answer', async ({ page }) => {
  await open(page, 'v1-arrival');
  await page.locator('.toolbar [data-action="settings"]').first().click();
  await page.locator('[data-setting="textSize"]').selectOption('large');
  await dismiss(page);
  await page
    .locator('.world-label[data-value="well"]')
    .first()
    .evaluate((label) => (label as HTMLElement).click());
  const box = page.locator('#overlay .dialogue-box');
  await expect(box).toBeVisible({ timeout: 40_000 });
  const words = '.dialogue-box :is(h2, .dialogue-text, .dialogue-choices button)';
  expect(await sizes(page, words)).toEqual(['24px']);
  // A phone held sideways has no height for it.
  await page.setViewportSize({ width: 844, height: 390 });
  await expect.poll(() => sizes(page, words)).toEqual(['18px']);
});

/** Beside its wide menu, in half a page, the words about guidance ran down a strip. */
test('the words about guidance have the width of their column', async ({ page, isMobile }) => {
  await open(page, 'v1-arrival');
  for (const [width, height] of isMobile
    ? [
        [768, 1024],
        [844, 390],
      ]
    : [
        [700, 900],
        [1024, 768],
      ]) {
    await page.setViewportSize({ width: width!, height: height! });
    for (const size of ['standard', 'large']) {
      await page.locator('.toolbar [data-action="settings"]').first().click();
      await page.locator('[data-setting="textSize"]').selectOption(size);
      const share = await page
        .locator('.setting-row', { has: page.locator('[data-setting="guidance"]') })
        .evaluate(
          (row: HTMLElement) =>
            (row.firstElementChild as HTMLElement).offsetWidth / row.offsetWidth,
        );
      expect(share, `${width}px wide, ${size}`).toBeGreaterThan(0.95);
      // The songs grow with the page they are on.
      expect(await sizes(page, '#overlay .music-list li > button')).toEqual([
        size === 'large' ? '18px' : '12px',
      ]);
      await dismiss(page);
    }
  }
});

/** Scenes to replay, and the places a talk lists, kept a button's 12px beside words of 18px. */
test('the large reading size reaches the scenes and places there are to choose', async ({
  page,
  isMobile,
}) => {
  if (isMobile) await page.setViewportSize({ width: 390, height: 844 });
  await open(page, 'v10-way-home-complete');
  await page.locator('.toolbar [data-action="settings"]').first().click();
  await page.locator('[data-setting="textSize"]').selectOption('large');
  await dismiss(page);
  await page.locator('.toolbar [data-action="journal"]').first().click();
  await page
    .locator('.journey-tools')
    .getByRole('button', { name: 'Replay Gospel scenes' })
    .click();
  const scenes = page.locator('.replay-library li > button');
  await expect(scenes.first()).toBeVisible();
  expect(await sizes(page, '.replay-library li > button')).toEqual(['18px']);
  const numbers = await page
    .locator('.replay-library li')
    .evaluateAll((rows) => [
      ...new Set(rows.map((row) => getComputedStyle(row, '::marker').fontSize)),
    ]);
  expect(numbers).toEqual(['18px']);
  // A name that takes two lines stands in the middle of its button, as the short ones do.
  expect(
    await scenes.evaluateAll((rows) => [
      ...new Set(rows.map((row) => getComputedStyle(row).textAlign)),
    ]),
  ).toEqual(['center']);
  await open(page, 'v11-landing-observed');
  await page
    .locator('.world-label[data-value="eliab"]')
    .first()
    .evaluate((label) => (label as HTMLElement).click());
  const places = '.conversation-context .work-target-list > button';
  await expect(page.locator(places).first()).toBeAttached({ timeout: 40_000 });
  expect(await sizes(page, places)).toEqual(['18px']);
  expect(await sizes(page, '.conversation-context .work-hints > button')).toEqual(['18px']);
});

/** On a phone, what was told around a neighbor's words stayed at 12px beside a speech twice it. */
test('what is told around a neighbor’s words grows with them', async ({ page, isMobile }) => {
  if (isMobile) await page.setViewportSize({ width: 390, height: 844 });
  const save = readFileSync('tests/fixtures/saves/v10-return-visits.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  for (const [size, expected] of [
    ['standard', '12px'],
    ['large', '18px'],
  ] as const) {
    await page.locator('.toolbar [data-action="settings"]').click();
    await page.locator('[data-setting="textSize"]').selectOption(size);
    await dismiss(page);
    await page.locator('#nearby-action').click();
    await expect(page.locator('.conversation-context .home-around p').first()).toBeAttached();
    expect(await sizes(page, '.conversation-context .home-around p')).toEqual([expected]);
    await dismiss(page);
    // A note at the foot of a page is read as the page is.
    await page.locator('.toolbar [data-action="journal"]').click();
    await page.locator('.journal-categories > button', { hasText: 'Stories' }).click();
    await page.locator('[data-journal-filter]').selectOption('roof');
    await expect(page.locator('.panel-body p.content-note').first()).toBeAttached();
    expect(await sizes(page, '.panel-body p.content-note')).toEqual([expected]);
    await dismiss(page);
  }
});

/** Under a heading at 18px, the words the traveler had chosen to say stood in 12px serif. */
test('what the traveler said is read at one size with its heading', async ({ page, isMobile }) => {
  if (isMobile) await page.setViewportSize({ width: 390, height: 844 });
  const save = readFileSync('tests/fixtures/saves/v10-way-home-complete.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await page.locator('#nearby-action').click();
  const told = page.locator('.home-encounter');
  await expect(told.locator('.closing-memory')).toBeAttached();
  for (const words of ['blockquote > strong', 'blockquote > p', '.closing-memory'])
    expect(await sizes(page, `.home-encounter ${words}`), words).toEqual(['18px']);
  await dismiss(page);
  await page.locator('.toolbar [data-action="journal"]').click();
  await page.locator('.journal-categories > button', { hasText: 'Stories' }).click();
  await page.locator('[data-journal-filter]').selectOption('main');
  await expect(page.locator('.saved-reflection p')).toBeAttached();
  expect(await sizes(page, '.saved-reflection > *')).toEqual(['18px']);
});

/** A phone draws the face whole at 18px as it is; a desktop has a drawing made for that size. */
test('a desktop spaces 18px letters evenly, and a phone is sent nothing for it', async ({
  page,
  isMobile,
}) => {
  const asked: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('way-pixel-desktop')) asked.push(request.url());
  });
  await page.goto('/');
  await expect(page.locator('.welcome-card .primary-button')).toBeVisible();
  const widths = await page.evaluate(async () => {
    await document.fonts.load('400 18px "Way Pixel"');
    await document.fonts.load('700 18px "Way Pixel"');
    const line = document.createElement('p');
    line.style.cssText = 'position: absolute; font: 18px/24px "Way Pixel"; letter-spacing: 0';
    document.body.append(line);
    const letters = [...'Bring the clay jug back: is it full?'].filter((letter) => letter !== ' ');
    const measured = [400, 700].map((weight) => {
      line.style.fontWeight = `${weight}`;
      return letters.map((letter) => {
        // Ten of each, so that a part of a pixel is not lost in the rounding of one.
        line.textContent = letter.repeat(10);
        return line.getBoundingClientRect().width / 10;
      });
    });
    line.remove();
    return measured;
  });
  const whole = widths.map((weight) => weight.every((width) => Math.abs(width % 1) < 0.01));
  expect(whole).toEqual(isMobile ? [false, false] : [true, true]);
  // Asked for once each, with the page and not again by the styles.
  expect(asked).toHaveLength(isMobile ? 0 : 2);
});
