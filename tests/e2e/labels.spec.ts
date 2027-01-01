import { test, expect } from '@playwright/test';
import { newGame } from '../../src/game/types';
import { readFileSync } from 'node:fs';
import { parseSave } from '../../src/persistence/schema';
import { action, district } from '../helpers/campaign';
import { dismiss, importState, ready, settled, visit } from '../helpers/connection-browser';

interface NoticeFrame {
  noticeVisible: boolean;
  labelVisible: boolean;
  overlap: boolean;
}
type NoticeLabel = HTMLElement & {
  noticeFrames?: NoticeFrame[];
  noticeObserver?: MutationObserver;
};

test('expanded world labels remain steady beside reserved HUD edges', async ({ page }) => {
  await ready(page);
  await page.waitForTimeout(1500);
  const simon = page.locator('.world-label[data-value="simon"]');
  await expect(simon).toBeVisible();
  await expect(simon).toHaveClass(/expanded/);
  const size = await simon.evaluate((label) => {
    const node = label as HTMLElement & {
      visibilityFrames?: boolean[];
      visibilityObserver?: MutationObserver;
    };
    const height = node.getBoundingClientRect().height;
    const projected = node.style.transform.match(/translate\([^,]+,\s*([-\d.]+)px\)/);
    if (!projected) throw new Error('A projected world label is required');
    const y = Number(projected[1]);
    if (y < 40 || y > innerHeight - 40) throw new Error('The landmark must be inside the viewport');
    // Leave a gap smaller than the expanded label, with room for the old 26 px
    // fallback and the existing 5 px margins. Every other vertical offset is reserved.
    const allowance = (height - 11 - 26) / 2;
    const bands = [
      { selector: '.topbar', top: 0, height: y - 31 - allowance },
      { selector: '.quest-card', top: y + 5 + allowance, height: innerHeight - y - 5 - allowance },
    ];
    for (const { selector, top, height } of bands) {
      const band = document.querySelector<HTMLElement>(selector)!;
      for (const [key, value] of Object.entries({
        // The classic desktop frame renders no bar box of its own; give the band one.
        display: 'block',
        position: 'fixed',
        left: '0',
        top: `${top}px`,
        bottom: 'auto',
        width: '100vw',
        'max-width': 'none',
        'min-height': '0',
        height: `${height}px`,
        padding: '0',
        border: '0',
        'box-sizing': 'border-box',
        transform: 'none',
        overflow: 'hidden',
        // Synthetic bands take their place at once; HUD easing must not open a gap.
        transition: 'none',
      }))
        band.style.setProperty(key, value, 'important');
    }
    for (const control of document.querySelectorAll<HTMLElement>(
      '.minimap-wrap,.minimap-compass,.minimap-open,.bottom-center,.traveler-card',
    ))
      control.style.setProperty('display', 'none', 'important');
    node.visibilityFrames = [];
    node.visibilityObserver = new MutationObserver(() => {
      node.visibilityFrames!.push(Boolean(node.hidden));
    });
    node.visibilityObserver.observe(node, { attributes: true, attributeFilter: ['hidden'] });
    return height;
  });
  expect(size).toBeGreaterThan(40);
  try {
    await expect
      .poll(() =>
        simon.evaluate(
          (label) =>
            (label as HTMLElement & { visibilityFrames?: boolean[] }).visibilityFrames!.length,
        ),
      )
      .toBeGreaterThanOrEqual(10);
    const frames = await simon.evaluate(
      (label) => (label as HTMLElement & { visibilityFrames?: boolean[] }).visibilityFrames!,
    );
    expect(new Set(frames)).toEqual(new Set([true]));
    await expect(simon).toBeHidden();
    await expect(page.locator('#minimap-player')).toBeAttached();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  } finally {
    await simon.evaluate((label) => {
      const node = label as HTMLElement & {
        visibilityFrames?: boolean[];
        visibilityObserver?: MutationObserver;
      };
      node.visibilityObserver?.disconnect();
      delete node.visibilityObserver;
      delete node.visibilityFrames;
    });
  }
});

test('coarse-pointer world labels keep useful touch areas clear of menus and other labels', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'mobile-chromium', 'Measures physical touch targets.');
  await ready(page);
  await expect(page.locator('.chapter-card')).toHaveCount(0);
  await expect(page.locator('#toast')).toBeHidden();
  let measuredCollapsedLabel = false;
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 320, height: 568 },
    { width: 667, height: 375 },
    { width: 844, height: 390 },
  ]) {
    await page.setViewportSize(viewport);
    const measurement = () =>
      page.evaluate(() => {
        const labels = Array.from(
          document.querySelectorAll<HTMLElement>('.world-label:not([hidden])'),
        ).map((node) => ({ node, rect: node.getBoundingClientRect() }));
        const reserved = Array.from(
          document.querySelectorAll<HTMLElement>(
            '.topbar,.quest-card,.minimap-wrap,.minimap-compass,.bottom-center,.traveler-card,#toast:not([hidden])',
          ),
        )
          .filter((node) => node.offsetHeight > 0)
          .map((node) => ({ node, rect: node.getBoundingClientRect() }));
        const overlap = (a: DOMRect, b: DOMRect) =>
          a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
        const problems: string[] = [];
        for (const [index, { node, rect }] of labels.entries()) {
          const name = node.getAttribute('aria-label');
          const style = getComputedStyle(node);
          if (parseFloat(style.minWidth) < 44 || parseFloat(style.minHeight) < 44)
            problems.push(`${name}: small computed touch minimum`);
          // Projected translations can report a 44px box a few millionths below 44.
          if (rect.width < 43.99 || rect.height < 43.99) problems.push(`${name}: small touch area`);
          // The transparent part of a collapsed label must also receive the finger tap.
          for (const x of [rect.left + 3, rect.right - 3])
            for (const y of [rect.top + 3, rect.bottom - 3])
              if (document.elementFromPoint(x, y)?.closest('.world-label') !== node)
                problems.push(`${name}: touch area is covered`);
          for (const other of [...reserved, ...labels.slice(index + 1)])
            if (overlap(rect, other.rect)) problems.push(`${name}: overlaps another surface`);
        }
        return {
          count: labels.length,
          collapsed: labels.filter(({ node }) => !node.classList.contains('expanded')).length,
          problems,
        };
      });
    await expect
      .poll(async () => {
        const report = await measurement();
        return report.count > 0 ? report.problems : ['No visible world labels'];
      })
      .toEqual([]);
    measuredCollapsedLabel ||= (await measurement()).collapsed > 0;
    await page.screenshot({
      path: info.outputPath(`touch-labels-${viewport.width}x${viewport.height}.png`),
      scale: 'css',
    });
  }
  expect(measuredCollapsedLabel, 'compact landmark glyphs retain their enlarged touch areas').toBe(
    true,
  );
});

test('temporary import notices clear world names and release their space when they expire', async ({
  page,
}) => {
  await ready(page);
  const notice = page.locator('#toast');
  await expect(notice).toBeHidden();
  await expect(page.locator('.chapter-card')).toHaveCount(0);
  const canvas = page.locator('#game-canvas');
  await expect(canvas).toBeFocused();
  const simon = page.locator('.world-label[data-value="simon"]');
  await expect(simon).toBeVisible();
  await expect(simon).toHaveClass(/expanded/);
  const baseline = await simon.evaluate((label) => {
    const node = label as NoticeLabel;
    const toast = document.querySelector<HTMLElement>('#toast')!;
    const player = document.querySelector<SVGElement>('#minimap-player')!;
    const box = node.getBoundingClientRect();
    // Arm before importing: separate software-WebGL commands can outlast the 4.8-second notice.
    // Pin the next real notice over this name, making the collision independent of viewport.
    for (const [key, value] of Object.entries({
      position: 'fixed',
      left: `${Math.max(8, Math.min(innerWidth - 208, box.left + box.width / 3))}px`,
      right: '8px',
      width: 'auto',
      maxWidth: '420px',
      top: `${box.top + 5}px`,
      bottom: 'auto',
      transform: 'none',
      animation: 'none',
    }))
      toast.style.setProperty(key, value, 'important');
    node.noticeFrames = [];
    node.noticeObserver = new MutationObserver(() => {
      const labelBox = node.getBoundingClientRect();
      const noticeBox = toast.getBoundingClientRect();
      const noticeVisible = !toast.hidden && toast.offsetHeight > 0;
      if (!noticeVisible) return;
      const labelVisible = !node.hidden && node.offsetHeight > 0;
      node.noticeFrames!.push({
        noticeVisible,
        labelVisible,
        overlap:
          noticeVisible &&
          labelVisible &&
          labelBox.left < noticeBox.right + 5 &&
          labelBox.right > noticeBox.left - 5 &&
          labelBox.top < noticeBox.bottom + 5 &&
          labelBox.bottom > noticeBox.top - 5,
      });
    });
    // Observe the stable map surface: importing replaces its player marker.
    // Interface updates transform after arranging labels, even when a name stays visible.
    node.noticeObserver.observe(document.querySelector('.minimap')!, {
      attributes: true,
      subtree: true,
      attributeFilter: ['transform'],
    });
    return { bottom: box.bottom, player: player.getAttribute('transform') };
  });
  try {
    // Reimport the same untouched region to obtain a fresh real notice without another title card.
    await page.getByRole('button', { name: 'Settings and saves' }).click();
    await importState(page, newGame());
    await expect(notice).toContainText('Your imported journey is ready.');
    await expect(notice).toHaveAttribute('role', 'status');
    await expect(notice).toHaveAttribute('aria-live', 'polite');
    await expect
      .poll(() => simon.evaluate((label) => (label as NoticeLabel).noticeFrames!.length))
      .toBeGreaterThan(0);
    await expect(notice).toBeHidden();
    const frames = await simon.evaluate((label) => (label as NoticeLabel).noticeFrames!);
    expect(frames.every((frame) => frame.noticeVisible)).toBe(true);
    expect(frames.every((frame) => !frame.overlap)).toBe(true);
    await expect(canvas).toBeFocused();
    await expect(page.locator('#minimap-player')).toHaveAttribute('transform', baseline.player!);
    // Culling or moving a name never removes the same destination from its accessible map.
    await page.locator('.toolbar [data-action="map"]').click();
    await expect(page.locator('.map-destinations [data-value="simon"]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.toolbar [data-action="map"]')).toBeFocused();
    await expect(notice).toBeHidden();
    await expect(simon).toBeVisible();
    await expect
      .poll(() =>
        simon.evaluate(
          (label, bottom) => Math.abs(label.getBoundingClientRect().bottom - bottom),
          baseline.bottom,
        ),
      )
      .toBeLessThanOrEqual(1);
    await expect(page.locator('#minimap-player')).toHaveAttribute('transform', baseline.player!);
  } finally {
    await simon.evaluate((label) => {
      const node = label as NoticeLabel;
      node.noticeObserver?.disconnect();
      delete node.noticeObserver;
      delete node.noticeFrames;
    });
  }
});

/**
 * A landmark the boat stops beside, the reed bank, had its name over the water where the boat
 * stops, five metres short of the reeds. Its name now stands over the reeds: pointing just
 * under the name finds them, where it used to find open water to steer to.
 */
test('a landmark reached by boat carries its name over itself', async ({ page, isMobile }) => {
  test.skip(isMobile, 'A finger has no hover to read the corner from');
  const save = readFileSync('tests/fixtures/saves/v9-crossing-evidence.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await settled(page);
  const name = page.locator('.world-label', { hasText: /^Reed bank$/ });
  await expect(name).toBeVisible();
  const box = (await name.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height + 25);
  await expect(page.locator('.world-action-hint')).toBeVisible();
  await expect(page.locator('.world-action-hint')).toContainText('Study Reed bank');
});

test('a landing is named over its own pier, which answers for it from the boat', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'A finger has no hover to read the corner from');
  const save = readFileSync('tests/fixtures/saves/v9-crossing-evidence.json', 'utf8');
  const { state } = parseSave(JSON.parse(save));
  const position = { x: 14, z: -11 };
  state.lake.boat.position = { ...position };
  await ready(page, { ...state, position });
  await dismiss(page);
  await settled(page);
  const name = page.locator('.world-label', { hasText: /^Reed landing$/ });
  await expect(name).toBeVisible();
  // The view settles after the boat; the planks are met straight under the name.
  await expect(async () => {
    const box = (await name.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height + 22);
    await expect(page.locator('.world-action-hint')).toContainText('Reed landing', {
      timeout: 1500,
    });
  }).toPass({ timeout: 20_000 });
});

/**
 * What lies on a shelf is reached from a stride or two into the room, and its name hung over that
 * spot: "Ruth’s mending cloth" stood over the bread, and pointing under it found a bare flagstone.
 */
test('a thing on a shelf by the wall carries its name over itself', async ({ page, isMobile }) => {
  test.skip(isMobile, 'A finger has no hover to read the corner from');
  const saved = JSON.parse(readFileSync('tests/fixtures/saves/v10-way-home-complete.json', 'utf8'));
  await page.setViewportSize({ width: 1440, height: 900 });
  await ready(page, {
    ...parseSave(saved).state,
    region: 'bakehouse',
    position: { x: 0, z: -2 },
  });
  await dismiss(page);
  await settled(page);
  const hint = page.locator('.world-action-hint:not([hidden])');
  for (const name of ['Ruth’s mending cloth', 'Spare wooden brace', 'Bread basket']) {
    const label = page.locator('.world-label', { hasText: name });
    await expect(label).toBeVisible();
    // Straight down from the middle of the name, the thing is met within its own height.
    await expect(async () => {
      const box = (await label.boundingBox())!;
      for (const under of [10, 18, 26, 34, 42]) {
        await page.mouse.move(box.x + box.width / 2, box.y + box.height + under);
        await page.waitForTimeout(150);
        if ((await hint.count()) && (await hint.innerText()).includes(name)) return;
      }
      throw new Error(`Nothing named ${name} under its name`);
    }).toPass({ timeout: 20000 });
  }
});

test('the story’s arrow stands over its own thing, whatever is beside it', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'A finger has no hover to read the corner from');
  let s = action(district(), 'life-thread-accept');
  for (const id of ['life-clue-water', 'life-clue-cloth', 'life-identify']) s = action(s, id);
  s = { ...s, region: 'capernaum', position: { x: 2, z: -5 } };
  await page.setViewportSize({ width: 1280, height: 720 });
  await ready(page, s);
  await dismiss(page);
  await settled(page);
  // Come to beside it, the net racks' name is the nearer, and the traveler stands close by.
  await visit(page, 'sewing-rest');
  await dismiss(page);
  await expect(page.locator('#toast')).toBeHidden({ timeout: 15_000 });
  await expect(page.locator('.world-label.quest-target')).toContainText('Ruth’s sewing pouch');
  await settled(page);
  const box = (await page.locator('.world-label.quest-target .label-symbol').boundingBox())!;
  const hint = page.locator('.world-action-hint:not([hidden])');
  // Straight on from the arrow's point, the thing itself is the next that is met.
  const met: string[] = [];
  for (const under of [8, 14, 20, 26]) {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height + under);
    await page.waitForTimeout(400);
    if (await hint.count()) met.push(await hint.innerText());
  }
  expect(met.join('\n')).toContain('Ruth’s sewing pouch');
});

/**
 * The spring's works stand two metres apart, and their whole names pushed one another about:
 * "Bending channel" lay on the south section and "South channel" on the bending one.
 */
test('each section of the spring’s channel is named over itself', async ({ page, isMobile }) => {
  test.skip(isMobile, 'A finger has no hover to read the corner from');
  const saved = JSON.parse(readFileSync('tests/fixtures/saves/v8-channel-prepared.json', 'utf8'));
  const state = parseSave(saved).state;
  const position = { x: 2, z: -9.5 };
  await page.setViewportSize({ width: 1440, height: 900 });
  await ready(page, {
    ...state,
    position,
    road: { ...state.road, visited: { ...state.road.visited, 'galilean-road': position } },
  });
  await dismiss(page);
  await settled(page);
  const hint = page.locator('.world-action-hint:not([hidden])');
  for (const [id, short, whole] of [
    ['channel-entry', 'Entry', 'Entry channel'],
    ['channel-turn', 'Bending', 'Bending channel'],
    ['channel-north', 'North', 'North channel'],
    ['channel-south', 'South', 'South channel'],
  ] as const) {
    const label = page.locator(`.world-label[data-value="${id}"]`);
    await expect(label.locator('.label-name')).toHaveText(short);
    // Its button still says the whole of it.
    await expect(label).toHaveAttribute('aria-label', new RegExp(`${whole}$`));
    await expect(label).toBeVisible();
    await expect(async () => {
      const box = (await label.boundingBox())!;
      for (const under of [6, 12, 18, 24]) {
        await page.mouse.move(box.x + box.width / 2, box.y + box.height + under);
        await page.waitForTimeout(150);
        if ((await hint.count()) && (await hint.innerText()).includes(whole)) return;
      }
      throw new Error(`${whole} is not under its name`);
    }).toPass({ timeout: 20000 });
  }
});

/** "Room on the road" is where Leah stands, and its name was written across her. */
test('a place is named beside the neighbor who stands there', async ({ page, isMobile }) => {
  test.skip(isMobile, 'A phone keeps its names where they stand');
  const saved = JSON.parse(readFileSync('tests/fixtures/saves/v10-return-visits.json', 'utf8'));
  await page.setViewportSize({ width: 1440, height: 900 });
  await ready(page, parseSave(saved).state);
  await dismiss(page);
  await settled(page);
  const place = page.locator('.world-label', { hasText: 'Room on the road' });
  const leah = page.locator('.world-label', { hasText: 'Leah' });
  await expect(place).toBeVisible();
  await expect(leah).toBeVisible();
  await expect
    .poll(async () => {
      const [name, over] = [(await place.boundingBox())!, (await leah.boundingBox())!];
      // Her name stands over her head, and her figure in the 60px beneath it.
      const middle = over.x + over.width / 2;
      const top = over.y + over.height + 6;
      return (
        name.x < middle && name.x + name.width > middle && name.y < top + 54 && name.y > top - 16
      );
    })
    .toBe(false);
});

/** Stepping up off the traveler, "Tamar" came to rest over the traveler's head, as if theirs. */
test('a name is set at its own person’s feet, not over the traveler behind them', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'A phone keeps its names where they stand');
  const saved = JSON.parse(readFileSync('tests/fixtures/saves/v8-supply-on-the-road.json', 'utf8'));
  const state = parseSave(saved).state;
  await page.setViewportSize({ width: 1024, height: 600 });
  await ready(page, { ...state, position: { ...state.position, x: -2.2, z: -5.8 } });
  await dismiss(page);
  await settled(page);
  const tamar = page.locator('.world-label', { hasText: 'Tamar' });
  await expect(tamar).toBeVisible();
  await expect
    .poll(async () => {
      const [x, , feet] = (
        await page.evaluate(
          () => document.querySelector<HTMLElement>('[data-traveler]')!.dataset.traveler!,
        )
      )
        .split(' ')
        .map(Number);
      const name = (await tamar.boundingBox())!;
      return {
        overlapping: name.x < x! && name.x + name.width > x!,
        beneath: name.y > feet!,
      };
    })
    .toEqual({ overlapping: true, beneath: true });
});

/**
 * A pointer left where it chose a walk had names pass beneath it, each counted as pointed at,
 * and so placed first and out from under it. It then lost its place and stepped back, and so on:
 * the names about it changed places every other frame for a second at a time.
 */
test('names passing under a resting pointer do not leap to and fro', async ({ page }) => {
  const saved = 'tests/fixtures/saves/v11-lane-amphora-crossing-high.json';
  await ready(page, parseSave(JSON.parse(readFileSync(saved, 'utf8'))).state);
  await dismiss(page);
  await settled(page);
  await page.evaluate(() => {
    const names = new Map<
      Element,
      { x: number; y: number; way: number; at: number; run: number }
    >();
    const watch = (at: number) => {
      for (const name of document.querySelectorAll<HTMLElement>('.world-label')) {
        const { left, y, width } = name.getBoundingClientRect();
        const x = left + width / 2;
        const last = names.get(name);
        if (!width) {
          names.delete(name);
          continue;
        }
        // Up or down where it stands: a name the camera sweeps across the page goes sideways too.
        const hop = last && Math.abs(y - last.y) > 12 && Math.abs(x - last.x) < 6;
        const way = hop ? Math.sign(y - last.y) : 0;
        if (!way) names.set(name, { ...(last ?? { way: 0, at: 0, run: 0 }), x, y });
        else {
          // How many times running it has turned back, within a quarter second each.
          const turned = way === -last!.way ? 1 : 0;
          const run = at - last!.at < 250 ? last!.run + turned : 0;
          names.set(name, { x, y, way, at, run });
          const most = Number(document.body.dataset.leaps ?? 0);
          if (run > most) document.body.dataset.leaps = String(run);
        }
      }
      requestAnimationFrame(watch);
    };
    requestAnimationFrame(watch);
  });
  for (const id of ['ruth', 'amos']) {
    await page.locator('.toolbar [data-action="map"]').click();
    await page.locator(`.map-destinations [data-value="${id}"]`).click();
    await expect(page.locator('.conversation-context')).toBeVisible({ timeout: 40_000 });
    // Closed by key, so the pointer still rests where it chose the walk.
    await page.keyboard.press('Escape');
    await expect(page.locator('.conversation-context')).toHaveCount(0);
  }
  expect(Number(await page.evaluate(() => document.body.dataset.leaps ?? 0))).toBeLessThan(4);
});
