import { test, expect, type Locator, type Page } from '@playwright/test';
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
import { STORY_TRACKS } from '../../src/game/campaign/types';
import { at } from '../helpers/campaign';
import { dismiss, ready, settled, visit } from '../helpers/connection-browser';
import { returnedShore } from '../helpers/journey';
import { completedRoof } from '../helpers/road';

type View = (id: string, state: GameState) => { title: string; body: string } | undefined;
/** The panels' own views, loaded as the build loads them: they name pictures by its base path. */
async function views(...names: string[]) {
  const vite = await createServer({
    configFile: false,
    appType: 'custom',
    logLevel: 'error',
    optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  });
  try {
    return await Promise.all(names.map((name) => vite.ssrLoadModule(`/src/ui/views/${name}.ts`)));
  } finally {
    await vite.close();
  }
}
async function placeViews(): Promise<View[]> {
  const [campaign, harbor, home] = await views('campaign', 'harbor', 'connection');
  return [campaign!.contextView, harbor!.harborContext, home!.homeContext] as View[];
}
function savedJourneys(): GameState[] {
  const folder = 'tests/fixtures/saves/';
  return readdirSync(folder)
    .filter((name) => name.endsWith('.json'))
    .flatMap((name) => {
      try {
        return [parseSave(JSON.parse(readFileSync(folder + name, 'utf8'))).state];
      } catch {
        // Some saved journeys are kept to show that a broken one is refused.
        return [];
      }
    });
}
/** Draws each body in the open panel, and names what is jammed, blurred, faint or out of line. */
function panelFaults(page: Page, bodies: Iterable<string>, within = '.panel-body') {
  return page.evaluate(
    ({ bodies, within }) => {
      const panel = document.querySelector(within)!;
      const framed = (node: Element) => {
        const style = getComputedStyle(node);
        return (
          (parseFloat(style.borderTopWidth) > 0 && parseFloat(style.borderBottomWidth) > 0) ||
          channels(style.backgroundColor).alpha > 0
        );
      };
      const channels = (color: string) => {
        const parts = color.match(/[\d.]+/g)!.map(Number);
        return { rgb: parts.slice(0, 3), alpha: parts[3] ?? 1 };
      };
      /** Whether a frame stands at a node's upper or lower edge: its own, or that of a part. */
      const edged = (node: Element, side: 'top' | 'bottom'): boolean => {
        if (framed(node)) return true;
        const part = side === 'top' ? node.firstElementChild : node.lastElementChild;
        if (!part || part.closest('svg') || part.matches('.sr-only')) return false;
        const inner = part.getBoundingClientRect();
        const outer = node.getBoundingClientRect();
        return inner.height > 0 && Math.abs(inner[side] - outer[side]) < 1 && edged(part, side);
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
        // Work comes with a frame of its own, whose head and foot rightly meet its body.
        const work = panel.querySelector('.work-body');
        if (work) panel.replaceChildren(...work.childNodes);
        panel.querySelectorAll('details').forEach((fold) => (fold.open = true));
        // Answers are pinned while a long speech scrolls beneath them; they are read at rest.
        for (const part of panel.querySelectorAll<HTMLElement>('*'))
          if (getComputedStyle(part).position === 'sticky') part.style.position = 'static';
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
          if (!above || node.closest('svg') || !(edged(node, 'top') || edged(above, 'bottom')))
            continue;
          const lower = node.getBoundingClientRect();
          const upper = above.getBoundingClientRect();
          // An unframed line's own padding is room as well.
          const room = framed(above) ? 0 : parseFloat(getComputedStyle(above).paddingBottom);
          const gap = lower.top - upper.bottom + room;
          const stacked = lower.left < upper.right && lower.right > upper.left && gap > -2;
          const name = `${node.tagName}.${node.className} under ${above.tagName}.${above.className}`;
          // A button that falls to a new row begins it where the first of them stands.
          if (stacked && gap >= 0 && node.matches('button') && above.matches('button')) {
            const first = node.parentElement!.querySelector(':scope > button')!;
            if (Math.abs(lower.left - first.getBoundingClientRect().left) > 1)
              found.add(`${name} out of line`);
          }
          if (lower.height && upper.height && stacked && gap < 4) found.add(name);
        }
      }
      return [...found];
    },
    { bodies: [...bodies], within },
  );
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
  const saves = savedJourneys();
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
  const drawings = await placeViews();
  const bodies = new Set<string>();
  for (const state of saves)
    for (const id of places)
      for (const view of drawings) {
        const body = view(id, state)?.body;
        if (body) bodies.add(body);
      }
  expect(bodies.size).toBeGreaterThan(100);

  const waiting = JSON.parse(
    readFileSync('tests/fixtures/saves/v7-companion-waiting.json', 'utf8'),
  );
  await ready(page, parseSave(waiting).state);
  await dismiss(page);
  await settled(page);
  await page.locator('#nearby-action').click();
  await expect(page.locator('.panel-body > .held-notice + .primary-button')).toBeVisible();

  expect(await panelFaults(page, bodies)).toEqual([]);
});

/**
 * The journal's own pages, held to the same: "Track this story" stood against a story's last step,
 * a saved route's button against its words, and on a phone a story's second button fell to a row of
 * its own a little to the right of the first.
 */
test('every page of the journal keeps room about its framed parts', async ({ page }) => {
  const [connection, exploration, episode, journal, ...stories] = await views(
    ...['connection', 'exploration', 'episode', 'journal'],
    ...['campaign', 'galilee', 'harbor', 'lake', 'road'],
  );
  const summaries = ['campaign', 'galilee', 'harbor', 'lake', 'road'].map(
    (name, at) => stories[at]![`${name}Summary`] as (s: GameState, story: string) => string,
  );
  const bodies = new Set<string>();
  for (const state of savedJourneys()) {
    bodies.add(exploration!.journeyOverview(state));
    bodies.add(journal!.journalPeople(state));
    bodies.add(journal!.journalPlaces(state));
    bodies.add(journal!.memoryEntries(state));
    bodies.add(connection!.statusStories(state, 'all', 'all'));
    bodies.add(connection!.homeSummary(state));
    bodies.add(connection!.recap(state));
    bodies.add(connection!.replayLibrary(state));
    bodies.add(episode!.episodeSummary(state));
    for (const story of STORY_TRACKS)
      for (const summary of summaries) bodies.add(summary(state, story));
  }
  expect(bodies.size).toBeGreaterThan(100);
  const waiting = JSON.parse(
    readFileSync('tests/fixtures/saves/v7-companion-waiting.json', 'utf8'),
  );
  await ready(page, parseSave(waiting).state);
  await dismiss(page);
  await settled(page);
  await page.locator('#hud [data-action="journal"]').first().click();
  await expect(page.locator('.panel-body .journey-tools')).toBeVisible();
  expect(await panelFaults(page, bodies)).toEqual([]);
  await page.evaluate(() => (document.documentElement.dataset.textSize = 'large'));
  expect(await panelFaults(page, bodies)).toEqual([]);
});

/**
 * In a conversation too: Eliab's hint still had its button standing against its words, Tamar's
 * evidence its heading and Joel's observations their introduction.
 */
test('every conversation keeps room about its framed parts', async ({ page }) => {
  const people = [
    episodePlaces,
    homePlaces,
    harborPlaces,
    allGalileePlaces,
    allNeighborhoodPlaces,
    ...[roadPlaces, lifePlaces, lakePlaces].flatMap((regions) => Object.values(regions)),
  ]
    .flat()
    .filter((place) => place.kind === 'person');
  const drawings = await placeViews();
  const bodies = new Set<string>();
  for (const state of savedJourneys())
    for (const { id } of people)
      for (const view of drawings) {
        const body = view(id, state)?.body;
        if (body) bodies.add(body);
      }
  expect(bodies.size).toBeGreaterThan(40);
  const save = JSON.parse(readFileSync('tests/fixtures/saves/v11-landing-observed.json', 'utf8'));
  await ready(page, parseSave(save).state);
  await dismiss(page);
  await settled(page);
  await page
    .locator('[data-action="navigate"][data-value="eliab"]')
    .first()
    .evaluate((button: HTMLElement) => button.click());
  const within = '.conversation-context .panel-body';
  await expect(page.locator(within)).toBeVisible();
  for (const size of ['standard', 'large']) {
    await page.evaluate((value) => (document.documentElement.dataset.textSize = value), size);
    expect(await panelFaults(page, bodies, within), `${size} text`).toEqual([]);
  }
});

/** A hint's own button stood against the hint in the panel of a work, though not at its place. */
test('every piece of work keeps room about its framed parts', async ({ page }) => {
  const [exploration] = await views('exploration');
  const bodies = new Set<string>();
  for (const state of savedJourneys())
    for (const { id } of [...allGalileePlaces, ...harborPlaces]) {
      const body = exploration!.workSurface(state, id, 'The section turned.');
      if (body) bodies.add(body);
    }
  expect(bodies.size).toBeGreaterThan(40);
  const save = JSON.parse(readFileSync('tests/fixtures/saves/v11-landing-observed.json', 'utf8'));
  await ready(page, parseSave(save).state);
  await dismiss(page);
  await settled(page);
  await page
    .locator('[data-action="navigate"][data-value="harbor-plank"]')
    .first()
    .evaluate((button: HTMLElement) => button.click());
  await expect(page.locator('.work-panel .work-body')).toBeVisible();
  for (const size of ['standard', 'large']) {
    await page.evaluate((value) => (document.documentElement.dataset.textSize = value), size);
    expect(await panelFaults(page, bodies, '.work-panel .work-body'), `${size} text`).toEqual([]);
  }
});

/**
 * At the larger reading size "Read the full inspection" ran to three lines at 320px, under a
 * title of two. Between them the work itself kept 84px.
 */
test('large reading leaves a short phone room for the work itself', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'a phone held upright');
  await page.setViewportSize({ width: 320, height: 568 });
  const save = JSON.parse(readFileSync('tests/fixtures/saves/v11-landing-observed.json', 'utf8'));
  await ready(page, parseSave(save).state);
  await dismiss(page);
  await settled(page);
  await page.evaluate(() => (document.documentElement.dataset.textSize = 'large'));
  await page
    .locator('[data-action="navigate"][data-value="harbor-plank"]')
    .first()
    .evaluate((button: HTMLElement) => button.click());
  const work = page.locator('.work-panel .work-body');
  await expect(work).toBeVisible();
  await expect
    .poll(() => work.evaluate((node) => node.clientHeight), { timeout: 15_000 })
    .toBeGreaterThanOrEqual(150);
  // Without taking it from the two tools, which stay a finger tall at the size of the words.
  for (const tool of await page.locator('.work-footer button').all()) {
    expect((await tool.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(await tool.evaluate((node) => getComputedStyle(node).fontSize)).toBe('18px');
  }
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

/**
 * The head of a page that scrolls was painted over with plain paper, to hide the shade that marks
 * more above it: the paper's grain and the frame's own inner line stopped short beside it.
 */
test('the frame’s inner line runs unbroken past the head of a page', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'only on a phone does the page reach the frame');
  const save = JSON.parse(readFileSync('tests/fixtures/saves/v10-way-home-complete.json', 'utf8'));
  await ready(page, parseSave(save).state);
  await page.locator('.toolbar [data-action="journal"]').click();
  await settled(page);
  const body = page.locator('#overlay .panel > .panel-body');
  // The window opens a little small; measured as it grows, its edge is not where it will stand.
  await body.evaluate((node) =>
    Promise.all(
      node.parentElement!.getAnimations({ subtree: true }).map((motion) => motion.finished),
    ),
  );
  const edge = await body.evaluate((node) => {
    const box = node.getBoundingClientRect();
    return { x: box.right - 1, top: box.top };
  });
  const lineAt = async (from: number, height: number) => {
    const shot = await page.screenshot({
      clip: { x: Math.floor(edge.x), y: Math.ceil(edge.top) + from, width: 1, height },
      scale: 'css',
    });
    return page.evaluate(async (source) => {
      const image = new Image();
      image.src = 'data:image/png;base64,' + source;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const pen = canvas.getContext('2d')!;
      pen.drawImage(image, 0, 0);
      const { data } = pen.getImageData(0, 0, canvas.width, canvas.height);
      const rows = new Set<string>();
      for (let i = 0; i < data.length; i += 4) rows.add([...data.slice(i, i + 3)].join());
      return [...rows];
    }, shot.toString('base64'));
  };
  const line = await lineAt(60, 1);
  expect(await lineAt(1, 40)).toEqual(line);
  // Scrolled on, the head of the page is shaded; back at the top it is not.
  const shade = () => body.evaluate((node) => getComputedStyle(node).backgroundSize.split(',')[0]);
  expect(await shade()).toBe('100% 0px');
  await body.evaluate((node) => node.scrollTo(0, 200));
  await expect.poll(shade).toBe('100% 12px');
});

/** An opened story ran 15px to 33px past its room there, its button half behind the pinned links. */
test('an opened story is seen whole on a phone held wide', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'a phone held wide');
  await page.setViewportSize({ width: 844, height: 390 });
  for (const name of ['v10-way-home-complete', 'v7-road-investigation', 'v11-landing-observed']) {
    const save = JSON.parse(readFileSync(`tests/fixtures/saves/${name}.json`, 'utf8'));
    await ready(page, parseSave(save).state);
    const card = page.locator('.quest-card');
    await card.locator('.objective-toggle').click();
    await expect(card).toHaveClass(/objective-expanded/);
    const over = await card.evaluate((node) => node.scrollHeight - node.clientHeight);
    expect(over, name).toBeLessThanOrEqual(1);
    await expect(page.locator('.quest-more')).toBeHidden();
  }
});

/** The third of Simon's answers was out of sight there, with nothing to say that it waited. */
test('says that an answer waits below the fold of a low chatbox', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'a phone held wide');
  await page.setViewportSize({ width: 844, height: 390 });
  await ready(page);
  await visit(page, 'simon');
  const cue = page.locator('.answers-more');
  const last = page.locator('.dialogue-choices button').last();
  await expect(last).toContainText('return in a moment');
  await expect(cue).toHaveText('More below ↓');
  const box = page.locator('.dialogue-box');
  await box.evaluate((node) => node.scrollTo(0, node.scrollHeight));
  await expect(cue).toBeHidden();
  await expect(last).toBeInViewport({ ratio: 1 });
  // One answer fits, and what tells where the words come from is no answer.
  await page.locator('.dialogue-choices button').first().click();
  await expect(page.locator('.dialogue-choices button')).toHaveCount(1);
  await expect(cue).toHaveCount(0);
});

/** Centered by a transform, the box was read as standing half its width further right. */
test('a low window’s chatbox wears its cue on its own foot', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'a small tablet');
  await page.setViewportSize({ width: 720, height: 541 });
  await ready(page);
  await dismiss(page);
  // The larger type fills it past its foot.
  await page.locator('.toolbar [data-action="settings"]').click();
  await page.locator('[data-setting="textSize"]').selectOption('large');
  await dismiss(page);
  await visit(page, 'simon');
  await expect(page.locator('.answers-more')).toHaveText('More below ↓');
  const astray = () =>
    page.evaluate(() => {
      const box = document.querySelector('.dialogue-box')!.getBoundingClientRect();
      const cue = document.querySelector('.answers-more')!.getBoundingClientRect();
      const across = cue.left >= box.left && cue.right <= box.right;
      return across && cue.top < box.bottom && cue.bottom >= box.bottom ? 'none' : 'astray';
    });
  await expect.poll(astray).toBe('none');
});

/** The frame about all of Tamar's clues showed its empty head at the foot of her words. */
test('a speech stops above a frame that none of its words fit in', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'a phone held wide');
  await page.setViewportSize({ width: 844, height: 390 });
  const save = JSON.parse(readFileSync('tests/fixtures/saves/v7-road-investigation.json', 'utf8'));
  await ready(page, parseSave(save).state);
  await visit(page, 'tamar');
  await expect(page.locator('#toast')).toBeHidden({ timeout: 15_000 });
  const shown = () =>
    page.locator('.road-evidence').evaluate((frame) => {
      const fold = frame.closest('.panel-body')!.getBoundingClientRect().bottom;
      const words = frame.querySelector('h3')!.getBoundingClientRect();
      return frame.getBoundingClientRect().top < fold - 1 && words.bottom > fold + 1;
    });
  await expect.poll(shown).toBe(false);
});

/** Behind a neighbour's pinned answers the dark line inside the frame's foot was painted out. */
test('a phone conversation’s page ends above the line inside its frame', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'a phone’s conversation has no footer');
  const save = JSON.parse(
    readFileSync('tests/fixtures/saves/v11-lane-amphora-crossing-high.json', 'utf8'),
  );
  await ready(page, parseSave(save).state);
  await dismiss(page);
  // A notice still up is moved to the foot of the page, and holds it off the frame.
  await expect(page.locator('#toast')).toBeHidden({ timeout: 15_000 });
  await visit(page, 'ruth');
  const panel = page.locator('.conversation-context');
  await expect(panel.locator('.context-actions button').first()).toBeVisible();
  const room = await panel.evaluate((frame) => {
    const page = frame.querySelector('.panel-body')!.getBoundingClientRect();
    const foot = frame.getBoundingClientRect().bottom;
    return foot - parseFloat(getComputedStyle(frame).borderBottomWidth) - page.bottom;
  });
  expect(room).toBeGreaterThanOrEqual(0.99);
});

/** At the larger reading size the last step in sight showed only the tops of its letters. */
test('an opened story’s pinned links never cut a step through its letters', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'a phone');
  test.setTimeout(90_000);
  const save = JSON.parse(readFileSync('tests/fixtures/saves/v11-landing-observed.json', 'utf8'));
  await ready(page, parseSave(save).state);
  await page.getByRole('button', { name: 'Settings and saves', exact: true }).click();
  await page.locator('[data-setting="textSize"]').selectOption('large');
  await dismiss(page);
  const card = page.locator('.quest-card');
  await card.locator('.objective-toggle').click();
  /** The lines of the steps that the stone behind the links lies across, and the steps hidden. */
  const cut = () =>
    card.evaluate((node) => {
      const fold = node.querySelector('.objective-toggle')!.getBoundingClientRect().top + 6;
      const passages = [
        ...node.querySelectorAll<HTMLElement>('.current-objective, .quest-steps li'),
      ];
      return passages.flatMap((step) => {
        const hidden = /inset\(0px 0px ([\d.]+)(px|%)/.exec(getComputedStyle(step).clipPath);
        const box = step.getBoundingClientRect();
        const rise = hidden ? (hidden[2] === '%' ? box.height : Number(hidden[1])) : 0;
        const words = document.createRange();
        words.selectNodeContents(step);
        return [...words.getClientRects()]
          .filter((line) => line.top < fold - 1 && line.bottom > fold + 1)
          .filter((line) => line.top < box.bottom - rise - 1)
          .map(() => step.textContent!.trim());
      });
    });
  for (const [width, height] of [
    [390, 844],
    [390, 664],
    [844, 390],
    [667, 375],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect.poll(cut, `${width}x${height}`).toEqual([]);
  }
  // Scrolled on, every step is whole again.
  await card.evaluate((node) => node.scrollTo(0, node.scrollHeight));
  await expect
    .poll(() =>
      card.evaluate(
        (node) =>
          [...node.querySelectorAll<HTMLElement>('li')].filter((li) => li.style.clipPath).length,
      ),
    )
    .toBe(0);
});

/** The filter had a line of its own above the buttons, and pushed them down on two of the tabs. */
test('the journal’s buttons keep one place from tab to tab, with the filter beside them', async ({
  page,
  isMobile,
}) => {
  await page.setViewportSize(isMobile ? { width: 844, height: 390 } : { width: 1280, height: 720 });
  const save = readFileSync('tests/fixtures/saves/v10-way-home-complete.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await page.locator('.toolbar [data-action="journal"]').click();
  const recap = page.locator('#overlay .journey-tools > [data-action="recap"]');
  const middle = async (part: Locator) => {
    const box = (await part.boundingBox())!;
    return box.y + box.height / 2;
  };
  const places = [];
  for (const tab of ['stories', 'people', 'places', 'memories']) {
    await page.locator(`.journal-categories [data-value="${tab}"]`).click();
    await expect(page.locator(`.journal-categories [data-value="${tab}"]`)).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    places.push(await middle(recap));
    const filter = page.locator('[data-journal-filter]');
    if (await filter.count())
      expect(Math.abs((await middle(filter)) - (await middle(recap)))).toBeLessThanOrEqual(1);
  }
  expect(Math.max(...places) - Math.min(...places)).toBeLessThanOrEqual(1);
  // A smaller phone held sideways has the width too, and had no memory in view under the filter.
  await page.setViewportSize({ width: 667, height: 375 });
  const filter = page.locator('[data-journal-filter]');
  await expect
    .poll(async () => Math.abs((await middle(filter)) - (await middle(recap))))
    .toBeLessThanOrEqual(1);
  await page.locator('.panel-body').evaluate((body) => (body.scrollTop = 0));
  await expect(page.locator('#overlay .journal-reading h3').first()).toBeInViewport({ ratio: 1 });
});

/** The way into the work touched the answers above it, and waited below the fold unsaid. */
test('the way into the work stands apart from the answers, and a low chatbox says it is there', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'a phone, upright and held wide');
  await page.setViewportSize({ width: 390, height: 844 });
  await ready(page, returnedShore());
  await visit(page, 'landing');
  const work = page.getByRole('button', { name: 'Work in the world', exact: true });
  await expect(work).toBeVisible();
  const gap = await page.evaluate(() => {
    const answers = document.querySelector('.dialogue-choices')!.getBoundingClientRect();
    const entry = document.querySelector('.dialogue-choices + [data-action="work-open"]')!;
    return entry.getBoundingClientRect().top - answers.bottom;
  });
  expect(gap).toBeGreaterThanOrEqual(8);
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.locator('.answers-more')).toHaveText('More below ↓');
  await work.scrollIntoViewIfNeeded();
  await expect(page.locator('.answers-more')).toBeHidden();
});

/** Between its picture and its close button, a title was set adrift in the middle of its bar. */
test('a window’s title keeps beside its picture', async ({ page }) => {
  await ready(page, at(completedRoof(), 'bread-shelf'));
  await visit(page, 'bread-shelf');
  const gap = await page.evaluate(() => {
    const art = document.querySelector('.panel-header .context-item-art')!;
    const title = art.nextElementSibling!;
    return title.getBoundingClientRect().left - art.getBoundingClientRect().right;
  });
  expect(gap).toBeGreaterThanOrEqual(8);
  expect(gap).toBeLessThanOrEqual(30);
});

/**
 * With nothing to do at a shelf an empty row of choices kept its room, a hole between what is in
 * hand and what is wanted first; and the jug's shelf showed a small bag for want of the jug.
 */
test('a shelf shows what it keeps and spaces its notes evenly', async ({ page }) => {
  const save = readFileSync('tests/fixtures/saves/v6-interrupted-repair.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await settled(page);
  for (const [shelf, art] of [
    ['jug-shelf', /jug\.webp$/],
    ['tool-shelf', /cart-handle\.webp$/],
    ['brace-shelf', /wood-brace\.webp$/],
  ] as const) {
    await visit(page, shelf);
    const panel = page.locator('#overlay > .panel');
    await expect(panel.locator('.context-item-art img')).toHaveAttribute('src', art);
    const gaps = await panel.evaluate((node) => {
      const parts = [
        ...node.querySelectorAll<HTMLElement>(
          '.held-notice, .context-actions, .content-note, .return-to-work',
        ),
      ]
        .filter((part) => part.offsetHeight > 0)
        .map((part) => ({ top: part.offsetTop, foot: part.offsetTop + part.offsetHeight }));
      return parts.slice(1).map((part, index) => part.top - parts[index]!.foot);
    });
    expect(gaps.length, shelf).toBeGreaterThan(0);
    for (const gap of gaps) {
      expect(gap, shelf).toBeGreaterThanOrEqual(12);
      expect(gap, shelf).toBeLessThanOrEqual(26);
    }
    await dismiss(page);
  }
});

/** At 320 by 320, a page at 400%, a window's title and foot took more of it than its page did. */
test('the smallest windows give most of a page to what is read', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 320 });
  await ready(page);
  await dismiss(page);
  await settled(page);
  for (const menu of ['journal', 'inventory', 'map', 'settings']) {
    await page.locator(`.toolbar [data-action="${menu}"]`).click();
    const window = page.locator('#overlay > .panel');
    await expect(window).toBeVisible();
    await expect
      .poll(
        () =>
          window.evaluate((panel) => {
            const tall = (part: string) =>
              panel.querySelector(`:scope > ${part}`)!.getBoundingClientRect().height;
            return tall('.panel-body') > 1.5 * (tall('.panel-header') + tall('.panel-footer'));
          }),
        menu,
      )
      .toBe(true);
    // The way out at the foot is still a finger's height.
    const out = window.locator('> .panel-footer .text-button').last();
    expect(await out.evaluate((button: HTMLElement) => button.offsetHeight)).toBeGreaterThanOrEqual(
      44,
    );
    await dismiss(page);
  }
});

/**
 * In the room a browser leaves on common screens, a page scrolled for less than a line of it: the
 * journal's first for 22 pixels on a full HD monitor, its places for 12 and the map for 6 on
 * laptops, each under "More below".
 */
test('the journal and the map are read whole on common screens', async ({ page, isMobile }) => {
  test.skip(isMobile, 'a phone reads them on its own fold');
  await page.setViewportSize({ width: 1920, height: 945 });
  await ready(
    page,
    parseSave(JSON.parse(readFileSync('tests/fixtures/saves/v6-living-capernaum.json', 'utf8')))
      .state,
  );
  await dismiss(page);
  await settled(page);
  // A notice in the window takes a row of its page.
  await expect(page.locator('#toast')).toBeHidden({ timeout: 15_000 });
  const left = () =>
    page
      .locator('#overlay .panel-body')
      .evaluate((node) => Math.max(0, node.scrollHeight - node.clientHeight - 1));
  await page.locator('.toolbar [data-action="journal"]').click();
  await expect.poll(left, 'the journal at 1920 × 945').toBe(0);
  // The window still stands clear of the menu row under it.
  const [frame, menus] = await Promise.all([
    page.locator('#overlay .panel').evaluate((node: HTMLElement) => {
      const { top } = node.getBoundingClientRect();
      return { top, bottom: top + node.offsetHeight };
    }),
    page.locator('.toolbar').boundingBox(),
  ]);
  expect(frame.top).toBeGreaterThan(8);
  expect(frame.bottom).toBeLessThanOrEqual(menus!.y);
  await page.setViewportSize({ width: 1440, height: 789 });
  await page.locator('#overlay .journal-categories [data-value="places"]').click();
  await expect.poll(left, 'its places at 1440 × 789').toBe(0);
  await dismiss(page);
  await page.setViewportSize({ width: 1280, height: 631 });
  await page.locator('.toolbar [data-action="map"]').click();
  await expect(page.locator('#overlay .map-legend')).toBeVisible();
  await expect.poll(left, 'the map at 1280 × 631').toBe(0);
});

// Under a laptop browser's bars the line that says where Ruth's words come from lay 28px below the
// fold, and with the jug in hand a boxed note pushed it 56px down.
for (const [save, words] of [
  ['v11-lane-amphora-crossing-high', 'You noticed the small things'],
  ['v5-carrying-water', 'In your hands: Filled jug'],
] as const)
  test(`Ruth’s words are read whole on a small laptop (${save})`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'The classic desktop frame');
    await page.setViewportSize({ width: 1280, height: 631 });
    await ready(
      page,
      parseSave(JSON.parse(readFileSync(`tests/fixtures/saves/${save}.json`, 'utf8'))).state,
    );
    await dismiss(page);
    await expect(page.locator('#toast')).toBeHidden({ timeout: 15_000 });
    await visit(page, 'ruth');
    const talk = page.locator('#overlay > .conversation-context');
    await expect(talk).toContainText(words);
    for (const [width, height] of [
      [1280, 631],
      [1366, 641],
      [1280, 720],
    ] as const) {
      await page.setViewportSize({ width, height });
      await expect
        .poll(
          () =>
            talk.locator('.panel-body').evaluate((node) => node.scrollHeight - node.clientHeight),
          { message: `${width}×${height}` },
        )
        .toBe(0);
      await expect(talk.locator('.conversation-source')).toBeInViewport({ ratio: 1 });
    }
  });

// Large words were held to the height small ones are, so the window's foot cut the last answer's
// box on a screen of any height.
test('a story’s talk in large text is seen whole', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the classic frame');
  const save = parseSave(
    JSON.parse(readFileSync('tests/fixtures/saves/v2-complete-prelude.json', 'utf8')),
  ).state;
  await page.setViewportSize({ width: 1440, height: 900 });
  await ready(page, save);
  await page.getByRole('button', { name: 'Settings and saves' }).first().click();
  await page.locator('[data-setting="textSize"]').selectOption('large');
  await dismiss(page);
  await visit(page, 'simon');
  await expect(page.locator('.dialogue-choices > button')).toHaveCount(3);
  for (const [width, height] of [
    [1440, 900],
    [1280, 720],
    [1920, 1080],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(
        () =>
          page
            .locator('#overlay .dialogue-box')
            .evaluate((box) => Math.max(0, box.scrollHeight - box.clientHeight - 1)),
        `${width}×${height}`,
      )
      .toBe(0);
  }
  // On a small laptop where the words come from may scroll, but no answer is cut.
  await page.setViewportSize({ width: 1366, height: 641 });
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          innerHeight - document.querySelector('.dialogue-choices')!.getBoundingClientRect().bottom,
      ),
    )
    .toBeGreaterThanOrEqual(4);
});

// A phone and a tablet held them to that height too, with a third of the screen open above.
test('a story’s talk in large text has the room a phone or a tablet can give', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'a phone or a tablet');
  const save = readFileSync('tests/fixtures/saves/v2-complete-prelude.json', 'utf8');
  await page.setViewportSize({ width: 430, height: 932 });
  await ready(page, parseSave(JSON.parse(save)).state);
  await page.getByRole('button', { name: 'Settings and saves' }).first().click();
  await page.locator('[data-setting="textSize"]').selectOption('large');
  await dismiss(page);
  await visit(page, 'simon');
  await expect(page.locator('.dialogue-choices > button')).toHaveCount(3);
  const cut = (below: string) =>
    page.evaluate((last) => {
      const box = document.querySelector('#overlay .dialogue-box')!;
      box.scrollTop = 0;
      const end = box.getBoundingClientRect().top + box.clientTop + box.clientHeight;
      return Math.max(0, Math.round(box.querySelector(last)!.getBoundingClientRect().bottom - end));
    }, below);
  for (const [width, height] of [
    [430, 932],
    [768, 1024],
    [1024, 768],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect.poll(() => cut('.dialogue-main'), `${width}×${height}`).toBe(0);
  }
  // On a narrower phone where the words come from may scroll, but no answer is cut.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => cut('.dialogue-choices')).toBe(0);
});

// "Select an Option" stood over an empty box for a third of a second while the story's answers
// faded in. A neighbor's came at once.
test('a story’s answers stand under their heading from the first', async ({ page }) => {
  const save = parseSave(
    JSON.parse(readFileSync('tests/fixtures/saves/v9-across-the-lake-complete.json', 'utf8')),
  ).state;
  await ready(page, save);
  await dismiss(page);
  await visit(page, 'boat-study');
  const answers = page.locator('#overlay .dialogue-choices > button');
  await expect(answers).toHaveCount(2);
  expect(
    await answers.evaluateAll((found) => found.map((node) => getComputedStyle(node).animationName)),
  ).toEqual(['none', 'none']);
});

// On a phone what is in the traveler's hands stood in a box that ran under the answer's frame, and
// on a large one it was that box alone that made Ruth's talk scroll.
test('what is carried is a plain line clear of the answers on a phone', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'the classic frame has its own test');
  const save = parseSave(
    JSON.parse(readFileSync('tests/fixtures/saves/v5-carrying-water.json', 'utf8')),
  ).state;
  await page.setViewportSize({ width: 390, height: 844 });
  await ready(page, save);
  await dismiss(page);
  await expect(page.locator('#toast')).toBeHidden({ timeout: 15_000 });
  await visit(page, 'ruth');
  const read = () =>
    page.locator('#overlay .conversation-context .panel-body').evaluate((body) => {
      const note = body.querySelector(':scope > p.held-notice')!;
      const answers = note.nextElementSibling!;
      return {
        text: note.textContent!.trim(),
        gap: Math.round(answers.getBoundingClientRect().top - note.getBoundingClientRect().bottom),
        over: body.scrollHeight - body.clientHeight,
      };
    });
  await expect.poll(async () => (await read()).gap).toBeGreaterThanOrEqual(8);
  expect((await read()).text).toBe('In your hands: Filled jug');
  await page.setViewportSize({ width: 430, height: 932 });
  await expect.poll(async () => (await read()).over).toBeLessThanOrEqual(1);
});

// With the jug in hand the courtyard table's page ran 22px on, and its last button was cut in two;
// on a phone in its browser it ran 2px on.
test('the courtyard table is read whole on a small laptop, and on a phone', async ({
  page,
  isMobile,
}) => {
  await page.setViewportSize(isMobile ? { width: 393, height: 660 } : { width: 1280, height: 631 });
  await ready(
    page,
    parseSave(JSON.parse(readFileSync('tests/fixtures/saves/v5-carrying-water.json', 'utf8')))
      .state,
  );
  await dismiss(page);
  await expect(page.locator('#toast')).toBeHidden({ timeout: 15_000 });
  await visit(page, 'courtyard-table');
  const panel = page.locator('#overlay > .panel');
  await expect(panel).toContainText('In your hands: Filled jug');
  for (const [width, height] of isMobile
    ? ([
        [393, 660],
        [360, 660],
      ] as const)
    : ([
        [1280, 631],
        [1366, 641],
        [1280, 720],
      ] as const)) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(
        () =>
          panel.locator('.panel-body').evaluate((node) => node.scrollHeight - node.clientHeight),
        { message: `${width}×${height}` },
      )
      .toBe(0);
    await expect(panel.locator('.return-to-work')).toBeInViewport({ ratio: 1 });
  }
});

// At the landing's cargo and its wet stone the plan was in view, and the page ran 26 to 52px on for
// two folded headings. At the plank, with three things to do, it ran 24 to 75px on in the windows
// a little taller, where the rows had not been drawn closer.
test('work at the landing is seen whole on a small laptop', async ({ page, isMobile }) => {
  test.skip(isMobile, 'a phone reads it on its own fold');
  await page.setViewportSize({ width: 1280, height: 631 });
  await ready(
    page,
    parseSave(JSON.parse(readFileSync('tests/fixtures/saves/v11-landing-observed.json', 'utf8')))
      .state,
  );
  await dismiss(page);
  const low = [
      [1280, 631],
      [1366, 641],
      [1280, 701],
    ] as const,
    taller = [
      [1100, 700],
      [1280, 720],
      [1024, 768],
      [900, 700],
    ] as const;
  for (const [place, sizes] of [
    ['harbor-entrance', low],
    ['harbor-water', low],
    ['harbor-nets', [...low, [900, 700]]],
    ['harbor-plank', taller],
  ] as const) {
    await visit(page, place);
    const work = page.locator('#overlay .work-panel');
    await expect(work.locator('.harbor-plan')).toBeVisible();
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      await expect
        .poll(
          () =>
            work.locator('.work-body').evaluate((node) => node.scrollHeight - node.clientHeight),
          { message: `${place} ${width}×${height}` },
        )
        .toBe(0);
      await expect(work.locator('.work-targets')).toBeInViewport({ ratio: 1 });
    }
    await page.setViewportSize({ width: 1280, height: 631 });
  }
  // Its places unfolded, the last one stands clear of the panel's foot.
  await page.locator('#overlay .work-targets > summary').click();
  await expect
    .poll(() =>
      page.locator('#overlay .work-body').evaluate((body) => {
        body.scrollTop = body.scrollHeight;
        const last = body.querySelector('.work-target-list > :last-child')!;
        return Math.round(
          body.getBoundingClientRect().bottom - last.getBoundingClientRect().bottom,
        );
      }),
    )
    .toBeGreaterThanOrEqual(8);
});

/** Tamar's account scrolled for 9 pixels there, and the markers on her road for 6 and 34. */
test('a talk and a marker on the road are read whole on a small laptop', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'a phone reads them on its own fold');
  await page.setViewportSize({ width: 1280, height: 631 });
  await ready(
    page,
    parseSave(JSON.parse(readFileSync('tests/fixtures/saves/v7-companion-waiting.json', 'utf8')))
      .state,
  );
  await dismiss(page);
  await settled(page);
  // A notice in the window takes a row of its page.
  await expect(page.locator('#toast')).toBeHidden({ timeout: 15_000 });
  for (const place of ['tamar', 'road-spring', 'road-terrace']) {
    await visit(page, place);
    const body = page.locator('#overlay .panel-body');
    await expect
      .poll(() => body.evaluate((node) => node.scrollHeight - node.clientHeight), place)
      .toBeLessThanOrEqual(1);
    if (place === 'tamar') continue;
    // The picture keeps its shape as it gives way.
    const shape = await body
      .locator('.marker-picture img')
      .evaluate((node: HTMLImageElement) => node.width / node.height);
    expect(shape, place).toBeCloseTo(440 / 208, 1);
  }
});

/** A phone held wide gave a window's title and foot 123 of its 306 pixels, and a laptop's page at
    half as large again 143 of 379. */
test('in a low window the small line stands after the title, and the page has the room', async ({
  page,
}) => {
  await page.setViewportSize({ width: 844, height: 340 });
  await ready(page);
  await dismiss(page);
  for (const tab of ['journal', 'map', 'settings']) {
    await page.locator(`#hud [data-action="${tab}"]:visible`).first().click();
    for (const [width, height] of [
      [844, 340],
      [853, 421],
      [1024, 505],
      [667, 331],
    ] as const) {
      await page.setViewportSize({ width, height });
      const seen = await page.locator('#overlay > .panel').evaluate((panel) => {
        const box = (part: string) => panel.querySelector(part)!.getBoundingClientRect();
        const title = box('.panel-header h2'),
          small = box('.panel-header .eyebrow'),
          close = box('.panel-header .icon-button');
        return {
          after: small.left > title.right && small.top > title.top && small.bottom <= title.bottom,
          clear: small.right < close.left,
          reach: Math.min(close.width, close.height),
          bars: box('.panel-header').height + box('.panel-footer').height,
        };
      });
      const where = `${tab} at ${width} × ${height}`;
      expect(seen, where).toMatchObject({ after: true, clear: true });
      expect(seen.reach, where).toBeGreaterThanOrEqual(34);
      expect(seen.bars, where).toBeLessThanOrEqual(112);
    }
    await dismiss(page);
  }
});

/** An empty satchel scrolled for 39 pixels there, and Emotes for 5 at 853 × 421. */
test('a low window shows an empty satchel and every emote whole', async ({ page }) => {
  await page.setViewportSize({ width: 915, height: 412 });
  await ready(page);
  await dismiss(page);
  // A notice in the window takes a row of its page.
  await expect(page.locator('#toast')).toBeHidden({ timeout: 15_000 });
  const hidden = (part: string) =>
    page.locator(part).evaluate((node) => node.scrollHeight - node.clientHeight);
  await page.locator('#hud [data-action="inventory"]:visible').click();
  const words = page.locator('.satchel-inspection-empty');
  await expect(words).toBeVisible();
  await expect.poll(() => hidden('#overlay .panel-body')).toBeLessThanOrEqual(1);
  // Its two lines run the width of their leaf.
  expect(await words.evaluate((node: HTMLElement) => node.offsetHeight)).toBeLessThan(80);
  await dismiss(page);
  await page.setViewportSize({ width: 853, height: 421 });
  await page.locator('#hud [data-action="emotes"]:visible').click();
  await expect(page.locator('#emote-panel')).toBeVisible();
  await expect.poll(() => hidden('#emote-panel')).toBeLessThanOrEqual(1);
});
