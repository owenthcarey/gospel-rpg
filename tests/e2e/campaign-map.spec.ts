import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { parseSave } from '../../src/persistence/schema';
import { activeInteractables } from '../../src/content/region';
import { dismiss, exported, holdNotices, ready } from '../helpers/connection-browser';

const fixture = async (name: string) =>
  parseSave(JSON.parse(await readFile(`tests/fixtures/saves/${name}`, 'utf8'))).state;

test('opening a paused regional map retains its tracked passage on desktop and narrow phones', async ({
  page,
  isMobile,
}, info) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 568 });
  const state = await fixture('v7-road-investigation.json');
  state.tracking = 'nain';
  await ready(page, state);
  await dismiss(page);
  const radar = page.locator('.minimap [data-map-place="to-nain"]');
  await expect(radar).toHaveClass(/map-target/);
  const player = await page.locator('#minimap-player').getAttribute('transform');
  await page.getByRole('button', { name: 'Open local map', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('Local destinations');
  await expect(page.locator('#world-labels')).toHaveJSProperty('inert', true);
  const passage = page.locator('.large-map [data-map-place="to-nain"]');
  await expect(passage).toHaveClass(/map-target/);
  await expect(passage).toHaveAttribute('cx', '96');
  await expect(passage).toHaveAttribute('cy', '24');
  await expect(passage).toHaveCSS('stroke', 'rgb(255, 243, 168)');
  await expect(passage).toHaveCSS('stroke-width', '2px');
  await expect(page.locator('.large-map .map-target')).toHaveCount(1);
  expect(
    await page
      .locator('.map-destinations [data-action="travel"]')
      .evaluateAll((buttons) => buttons.map((button) => (button as HTMLElement).dataset.value)),
  ).toEqual(activeInteractables(state).map((place) => place.id));
  await passage.scrollIntoViewIfNeeded();
  await expect(passage).toBeInViewport();
  await page.screenshot({ path: info.outputPath('tracked-regional-passage.png'), scale: 'css' });
  // Open menus pause world input; the marker must already be right without a later HUD refresh.
  await page.keyboard.press('w');
  await page.waitForTimeout(350);
  await expect(page.locator('#minimap-player')).toHaveAttribute('transform', player!);
  await expect(passage).toHaveClass(/map-target/);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
});

test('a completed tracked chapter leaves regional destinations available without a next-stop ring', async ({
  page,
  isMobile,
}) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 568 });
  const state = await fixture('v7-road-complete.json');
  state.tracking = 'trail';
  await ready(page, state);
  await dismiss(page);
  await expect(page.locator('.minimap .map-target')).toHaveCount(0);
  await page.getByRole('button', { name: 'Open local map', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('Local destinations');
  await expect(page.locator('.large-map .map-target')).toHaveCount(0);
  await expect(page.locator('.large-map [data-map-place="nain-viewpoint"]')).toHaveCount(1);
  await expect(page.locator('.map-destinations [data-value="nain-viewpoint"]')).toBeEnabled();
  await expect(page.locator('.map-destinations [data-action="travel"]')).toHaveCount(
    activeInteractables(state).length,
  );
});

test('completed early stories keep an unfinished Capernaum gateway marked while reading the map', async ({
  page,
  isMobile,
}, info) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 568 });
  const state = await fixture('v4-complete-episode.json');
  await ready(page, state);
  const before = await exported(page);
  await dismiss(page);
  await expect(page.locator('.minimap [data-map-place="to-lanes"]')).toHaveClass(/map-target/);
  const player = await page.locator('#minimap-player').getAttribute('transform');
  await page.getByRole('button', { name: 'Open local map', exact: true }).click();
  await expect(page.locator('#world-labels')).toHaveJSProperty('inert', true);
  const passage = page.locator('.large-map [data-map-place="to-lanes"]');
  await expect(passage).toHaveClass(/map-target/);
  await expect(passage).toHaveAttribute('cx', '94');
  await expect(passage).toHaveAttribute('cy', '20');
  await expect(passage).toHaveAttribute('r', '2.6');
  await expect(passage).toHaveCSS('stroke', 'rgb(255, 243, 168)');
  await expect(passage).toHaveCSS('stroke-width', '2px');
  await expect(page.locator('.large-map .map-target')).toHaveCount(1);
  await expect(page.locator('.map-destinations [data-value="to-lanes"] small')).toHaveText(
    'Next stop',
  );
  // The next stop is the list's one highlighted row, scrolled into the list's view on opening.
  const nextStop = page.locator('.map-destinations .next-stop');
  await expect(nextStop).toHaveAttribute('data-value', 'to-lanes');
  expect(
    await nextStop.evaluate((row) => {
      const list = row.closest('.map-destinations')!.getBoundingClientRect(),
        box = row.getBoundingClientRect();
      return box.top >= list.top - 1 && box.bottom <= list.bottom + 1;
    }),
  ).toBe(true);
  expect(await halfRowsAtTop(page)).toBe(0);
  expect(
    await page
      .locator('.map-destinations [data-action="travel"]')
      .evaluateAll((buttons) => buttons.map((button) => (button as HTMLElement).dataset.value)),
  ).toEqual(activeInteractables(state).map((place) => place.id));
  await expect(page.locator('.large-map .map-remembered')).toHaveCount(3);
  await passage.scrollIntoViewIfNeeded();
  await expect(passage).toBeInViewport();
  await page.keyboard.press('w');
  await page.waitForTimeout(350);
  await expect(page.locator('#minimap-player')).toHaveAttribute('transform', player!);
  await page.screenshot({ path: info.outputPath('tracked-capernaum-gateway.png'), scale: 'css' });
  const after = await exported(page);
  expect({ ...after, playTime: before.playTime }).toEqual(before);
});

/** Rows the destination list cuts across its top edge. */
function halfRowsAtTop(page: Page): Promise<number> {
  return page.locator('.map-destinations').evaluate((list) => {
    const edge = list.getBoundingClientRect().top;
    return [...list.children].filter((row) => {
      const box = row.getBoundingClientRect();
      return box.top < edge - 0.5 && box.bottom > edge + 0.5;
    }).length;
  });
}

/** Brought down to the road's next stop, the list opened on half of its first row. */
test('the destination list opens on a whole row with the next stop in view', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'The desktop window holds a list that scrolls within it');
  await page.setViewportSize({ width: 1280, height: 800 });
  await ready(page, await fixture('v8-channel-prepared.json'));
  await dismiss(page);
  await page.getByRole('button', { name: 'Open local map', exact: true }).click();
  const list = page.locator('.map-destinations');
  expect(await list.evaluate((node) => node.scrollTop)).toBeGreaterThan(0);
  const nextStop = list.locator('.next-stop');
  await expect(nextStop).toBeVisible();
  expect(
    await nextStop.evaluate((row) => {
      const edges = row.closest('.map-destinations')!.getBoundingClientRect(),
        box = row.getBoundingClientRect();
      return box.top >= edges.top - 1 && box.bottom <= edges.bottom + 1;
    }),
  ).toBe(true);
  expect(await halfRowsAtTop(page)).toBe(0);
});

/**
 * The map listed "The quiet lookout" and "A view over the lake" while the world, its menus and
 * the corner name them bare, Quiet lookout and View over the lake, as the classic menus do. A
 * row now carries the very name the traveler looks for over the place.
 */
test('the destination list names each place as the world does', async ({ page }) => {
  await ready(page, await fixture('v9-cove-berthed.json'));
  await dismiss(page);
  const worldNames = await page
    .locator('.world-label')
    .evaluateAll((labels) =>
      Object.fromEntries(
        labels.map((l) => [
          (l as HTMLElement).dataset.value!,
          l.querySelector('.label-name')!.textContent!.trim(),
        ]),
      ),
    );
  await page.getByRole('button', { name: 'Open local map', exact: true }).click();
  const rows = await page
    .locator('.map-destinations [data-action="travel"]')
    .evaluateAll((buttons) =>
      buttons.map((b): [string, string] => [
        (b as HTMLElement).dataset.value!,
        b.querySelector('small')!.parentElement!.firstChild!.textContent!.trim(),
      ]),
    );
  expect(rows.map(([id]) => id)).toEqual(
    expect.arrayContaining(['cove-shore', 'storm-viewpoint', 'cove-lookout']),
  );
  for (const [id, name] of rows) expect(name, id).toBe(worldNames[id]);
  expect(Object.fromEntries(rows)).toMatchObject({
    'cove-shore': 'Inward landing',
    'cove-lookout': 'Quiet lookout',
  });
});

/**
 * The list stops on a whole entry, and where no scrollbar shows (a touch screen, or a Mac that
 * hides one until it is used) the cut read as the end: four of the cove's eighteen places showed.
 */
test('a destination list cut short says more waits below it', async ({ page, isMobile }) => {
  await page.setViewportSize(
    isMobile ? { width: 768, height: 1024 } : { width: 1024, height: 640 },
  );
  await ready(page, await fixture('v9-across-the-lake-complete.json'));
  await dismiss(page);
  await page.getByRole('button', { name: 'Open local map', exact: true }).click();
  const list = page.locator('.map-destinations');
  const cue = page.locator('.map-destination-column > .list-more');
  await expect(cue).toHaveText('More below ↓');
  await expect(cue).toBeVisible();
  // It hangs under the list's foot, clear of the map's key, and is no row of the list.
  const [cueBox, listBox, keyBox] = await Promise.all(
    [cue, list, page.locator('.map-legend')].map((n) => n.boundingBox()),
  );
  expect(cueBox!.y).toBeGreaterThanOrEqual(listBox!.y + listBox!.height);
  expect(cueBox!.y + cueBox!.height).toBeLessThanOrEqual(keyBox!.y);
  expect(cueBox!.x + cueBox!.width).toBeLessThanOrEqual(listBox!.x + listBox!.width + 0.5);
  await list.evaluate((l) => (l.scrollTop = 40));
  await expect(cue).toHaveText('More ↑ ↓');
  await list.evaluate((l) => (l.scrollTop = l.scrollHeight));
  await expect(cue).toHaveText('More above ↑');
  await list.evaluate((l) => (l.scrollTop = 0));
  await expect(cue).toHaveText('More below ↓');
});

/** On a tablet the terrace marker's two-line note ran into the entries above and below it. */
test('an entry whose note takes two lines has a row tall enough for it', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await ready(page, await fixture('v7-road-investigation.json'));
  await dismiss(page);
  await page.getByRole('button', { name: 'Open local map', exact: true }).click();
  const list = page.locator('.map-destinations');
  await expect(list).toBeVisible();
  for (const width of [660, 768, 1024]) {
    await page.setViewportSize({ width, height: 1024 });
    const rows = () =>
      list.evaluate((node) => {
        const all = [...node.children].map((row) => ({
          room: (row as HTMLElement).offsetHeight,
          words: (row.querySelector(':scope > span') as HTMLElement).offsetHeight,
        }));
        const least = Math.min(...all.map((row) => row.words));
        return {
          wrapped: all.some((row) => row.words > least),
          tight: all.filter((row) => row.room < row.words + 8).length,
        };
      });
    await expect.poll(rows, `${width}`).toMatchObject({ tight: 0 });
    // The narrowest list has such an entry whatever the traveler has noted.
    if (width === 660) expect((await rows()).wrapped).toBe(true);
  }
});

/**
 * The map and its list were sized by the whole screen, though the window is nine tenths of it:
 * on a laptop or a sideways tablet the key under them was cut along its foot.
 */
test('the local map, its list and its key fit a laptop’s or a tablet’s window', async ({
  page,
  isMobile,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await ready(page, await fixture('v10-way-home-complete.json'));
  await dismiss(page);
  await page.getByRole('button', { name: 'Open local map', exact: true }).click();
  await expect(page.locator('#toast')).toBeHidden({ timeout: 15_000 });
  const body = page.locator('#overlay .panel-body');
  for (const [width, height] of isMobile
    ? ([
        [1180, 820],
        [1024, 768],
      ] as const)
    : ([
        [1280, 720],
        [1366, 768],
        [1440, 900],
      ] as const)) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(() => body.evaluate((node) => node.scrollHeight - node.clientHeight), {
        message: `${width}×${height}`,
      })
      .toBe(0);
    await expect(page.locator('.map-legend')).toBeInViewport({ ratio: 1 });
    // The map keeps a readable size, and the list ends on a whole entry.
    expect((await page.locator('.large-map').boundingBox())!.width).toBeGreaterThan(280);
  }
});

// The shore's key runs to a second line once there is a next stop, and the foot of a laptop's
// window cut "1 / 3 places remembered" through.
test('the shore’s two-line key is read whole in a laptop’s window', async ({ page, isMobile }) => {
  test.skip(isMobile, 'a desktop window');
  await page.setViewportSize({ width: 1280, height: 631 });
  await ready(page, await fixture('v3-carrying-bread.json'));
  await dismiss(page);
  await expect(page.locator('#toast')).toBeHidden({ timeout: 15_000 });
  await page.locator('.toolbar [data-action="map"]').click();
  const body = page.locator('#overlay .panel-body');
  await expect(page.locator('.map-legend')).toContainText('places remembered');
  for (const [width, height] of [
    [1280, 631],
    [1366, 641],
    [1280, 680],
    [1280, 720],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(() => body.evaluate((node) => node.scrollHeight - node.clientHeight), {
        message: `${width}×${height}`,
      })
      .toBe(0);
    await expect(page.locator('.map-legend')).toBeInViewport({ ratio: 1 });
  }
});

// Narrower still, in half a screen, large text ran the key past the window's foot, which said
// nothing of it.
test('the shore’s key is read whole in half a screen’s window', async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 900 });
  await ready(page, await fixture('v9-ready-to-cross.json'));
  await dismiss(page);
  await expect(page.locator('#toast')).toBeHidden({ timeout: 15_000 });
  for (const size of ['standard', 'large']) {
    await page.evaluate((size) => (document.documentElement.dataset.textSize = size), size);
    for (const [width, height] of [
      [641, 900],
      [700, 900],
      [700, 1100],
      [767, 900],
    ] as const) {
      await page.setViewportSize({ width, height });
      await page.locator('.toolbar [data-action="map"]').click();
      await expect
        .poll(
          () =>
            page
              .locator('#overlay .panel-body')
              .evaluate((node) => node.scrollHeight - node.clientHeight),
          { message: `${size} ${width}×${height}` },
        )
        .toBe(0);
      await expect(page.locator('.map-legend')).toBeInViewport({ ratio: 1 });
      await page.keyboard.press('Escape');
      await expect(page.locator('#overlay .panel')).toBeHidden();
    }
  }
});

// Out on the lake there is nobody to speak with and no story to begin, but the key told of both.
test('the local map’s key names only the marks on it', async ({ page }) => {
  for (const [save, key] of [
    ['v9-afloat.json', ['You are here', 'Places', 'Next stop']],
    ['v10-return-visits.json', ['You are here', 'Places', 'Story to begin', 'Next stop']],
    ['v11-lane-amphora-crossing-high.json', ['You are here', 'People', 'Places', 'Story to begin']],
  ] as const) {
    await ready(page, await fixture(save));
    await dismiss(page);
    await page.locator('.toolbar [data-action="map"], .topbar [data-action="map"]').first().click();
    const map = page.locator('#overlay .large-map');
    await expect(map).toBeVisible();
    // The key's own drawings aside, each entry answers to a mark on the map beside it.
    const drawn = await map.evaluate((node) => {
      const marks = [...node.querySelectorAll('[data-map-place]')];
      const plain = marks.filter((n) => !n.matches('.map-quest-start'));
      return [
        'You are here',
        ...(plain.some((n) => n.matches('[data-map-kind="person"]')) ? ['People'] : []),
        ...(plain.some((n) => !n.matches('[data-map-kind="person"]')) ? ['Places'] : []),
        ...(node.querySelector('.map-quest-start') ? ['Story to begin'] : []),
        ...(node.querySelector('.map-target') ? ['Next stop'] : []),
      ];
    });
    expect(drawn, save).toEqual(key);
    const entries = page.locator('.map-legend > span:has(i)');
    await expect(entries, save).toHaveText(key.map((entry) => new RegExp(entry)));
  }
});

// "Choose a person or place to approach it" stood over the lake's list and the reed landing's,
// which hold places alone.
test('a map speaks of people only where there are some', async ({ page }) => {
  for (const [save, title, lead] of [
    ['v9-afloat.json', 'LOCAL PLACES', 'Choose a place to approach it. Your boat'],
    ['v11-reed-rock-crossing-low.json', 'LOCAL PLACES', 'Choose a place to approach it. Your t'],
    // Both of the farm's people have a story to begin, and are people all the same.
    ['v10-return-visits.json', 'LOCAL PEOPLE AND PLACES', 'Choose a person or place to approach'],
  ] as const) {
    await ready(page, await fixture(save));
    await dismiss(page);
    await page.locator('.toolbar [data-action="map"], .topbar [data-action="map"]').first().click();
    await expect(page.locator('#overlay .panel-header .eyebrow'), save).toHaveText(title);
    await expect(page.locator('#overlay .directory-lead'), save).toContainText(lead);
  }
});

// On a tall screen the list stopped at the height a laptop leaves it, with half the road's places
// out of sight above empty parchment.
test('a tall screen’s map lists more places, with its key clear of a notice', async ({ page }) => {
  await holdNotices(page);
  await page.setViewportSize({ width: 820, height: 1180 });
  await ready(page, await fixture('v7-road-investigation.json'));
  await dismiss(page);
  await page.locator('.toolbar [data-action="map"]').click();
  await expect(page.locator('.map-destinations')).toBeVisible();
  for (const [width, height] of [
    [820, 1180],
    [744, 1133],
    [1024, 1366],
  ] as const) {
    await page.setViewportSize({ width, height });
    const size = `${width}×${height}`;
    await expect
      .poll(
        () => page.locator('.map-destinations').evaluate((list) => list.clientHeight),
        `list at ${size}`,
      )
      .toBeGreaterThan(540);
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const key = document.querySelector('.map-legend')!.getBoundingClientRect();
            const notice = document.querySelector('#toast')!.getBoundingClientRect();
            return notice.height > 0 && key.bottom <= notice.top;
          }),
        `key above the notice at ${size}`,
      )
      .toBe(true);
  }
});

/** It was half as big again as every button round it, and broke onto two lines at any width. */
test('the way to the next passage is one line, in the size of the buttons beside it', async ({
  page,
}) => {
  await ready(page, await fixture('v9-afloat.json'));
  await dismiss(page);
  await page.locator('.toolbar [data-action="map"]').click();
  await page.getByRole('button', { name: 'Journey map', exact: true }).click();
  const passage = page.getByRole('button', { name: 'Approach the next passage' });
  const beside = page.locator('.journey-destination button').first();
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [844, 390],
    [1280, 800],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(passage).toBeVisible();
    const size = await beside.evaluate((node) => getComputedStyle(node).fontSize);
    await expect.soft(passage).toHaveCSS('font-size', size);
    // Compared in lines: a wrapped label is drawn at two heights.
    const lines = await passage.evaluate((node) => {
      const range = document.createRange();
      range.selectNodeContents([...node.childNodes].find((n) => n.nodeType === 3) ?? node);
      return new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size;
    });
    expect.soft(lines, `${width}×${height}`).toBe(1);
  }
});

// On a phone's or a laptop's map the lake's name began on the beach, and ran out over the water.
test('the lake’s name is written in the water, clear of the map’s marks', async ({
  page,
  isMobile,
}) => {
  await ready(page);
  await dismiss(page);
  await page.locator('[data-action="map"]:visible').first().click();
  await expect(page.locator('.lake-label')).toBeVisible();
  const faults = () =>
    page.evaluate(() => {
      const map = document.querySelector('.large-map')!;
      const [land, shore] = [...map.querySelectorAll<SVGPathElement>('.map-svg > path')];
      const inverse = shore!.getScreenCTM()!.inverse();
      const marks = [...map.querySelectorAll('[data-map-place], .map-icon')].map((mark) =>
        mark.getBoundingClientRect(),
      );
      return [...map.querySelectorAll('.lake-label > span')].flatMap((line) => {
        const range = document.createRange();
        range.selectNodeContents(line);
        const box = range.getBoundingClientRect();
        const found: string[] = [];
        for (let y = box.top; y <= box.bottom; y += 2) {
          const point = new DOMPoint(box.left, y).matrixTransform(inverse);
          if (land!.isPointInFill(point) || shore!.isPointInStroke(point)) found.push('on land');
        }
        if (box.right > map.getBoundingClientRect().right) found.push('past the edge');
        for (const mark of marks)
          if (
            mark.left < box.right &&
            mark.right > box.left &&
            mark.top < box.bottom &&
            mark.bottom > box.top
          )
            found.push('under a mark');
        return [...new Set(found)].map((fault) => `${line.textContent} ${fault}`);
      });
    });
  for (const [width, height] of isMobile
    ? [
        [390, 844],
        [320, 568],
        [844, 390],
      ]
    : [
        [1440, 900],
        [1366, 641],
        [700, 900],
      ]) {
    await page.setViewportSize({ width: width!, height: height! });
    await expect.poll(faults, { message: `${width}×${height}` }).toEqual([]);
  }
});

// The next stop kept the colour of a place, a tan dot in a pale ring, and lay on a tan road.
test('the next stop stands out from the road, the same on both maps, the list and the key', async ({
  page,
}) => {
  await ready(page, await fixture('v7-road-complete.json'));
  await dismiss(page);
  await page.locator('[data-action="map"]:visible').first().click();
  await expect(page.locator('.large-map .map-target')).toHaveCount(1);
  const colors = await page.evaluate(() => {
    const look = (selector: string) => getComputedStyle(document.querySelector(selector)!);
    return [
      look('.large-map .map-target').fill,
      look('.minimap .map-target').fill,
      look('.map-destinations .destination-marker.target').backgroundColor,
      look('.map-legend .legend-target').backgroundColor,
    ];
  });
  expect(new Set(colors).size).toBe(1);
  const luminance = (rgb: number[]) =>
    rgb
      .map((value) => value / 255)
      .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4))
      .reduce((sum, value, i) => sum + value * [0.2126, 0.7152, 0.0722][i]!, 0);
  const mark = luminance(colors[0]!.match(/\d+/g)!.slice(0, 3).map(Number));
  // The roads' own tan.
  const road = luminance([0xdd, 0xd0, 0xa0]);
  expect((Math.max(mark, road) + 0.05) / (Math.min(mark, road) + 0.05)).toBeGreaterThan(3);
});
