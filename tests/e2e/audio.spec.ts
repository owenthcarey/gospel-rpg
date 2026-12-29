import { test, expect, type Page } from '@playwright/test';
import { makeSave, parseSave } from '../../src/persistence/schema';
import { stormStart } from '../helpers/lake';
import { transition } from '../../src/game/quest';
import { readableContrast, ready, dismiss, settled } from '../helpers/connection-browser';
import { readFile } from 'node:fs/promises';
import { CREATURE_CALLS } from '../../src/content/wildlife';

declare global {
  interface Window {
    __audioProbe: {
      contexts: AudioContext[];
      analyser?: AnalyserNode;
      activeSources: number;
      startedSources: number;
    };
  }
}
async function probe(page: Page): Promise<void> {
  await page.addInitScript(() => {
    window.__audioProbe = { contexts: [], activeSources: 0, startedSources: 0 };
    const Original = window.AudioContext;
    window.AudioContext = class extends Original {
      constructor(options?: AudioContextOptions) {
        super(options);
        window.__audioProbe.contexts.push(this);
      }
      createDynamicsCompressor(): DynamicsCompressorNode {
        const compressor = super.createDynamicsCompressor();
        const analyser = this.createAnalyser();
        analyser.fftSize = 2048;
        compressor.connect(analyser);
        window.__audioProbe.analyser = analyser;
        return compressor;
      }
      createOscillator(): OscillatorNode {
        const node = super.createOscillator();
        window.__audioProbe.activeSources++;
        window.__audioProbe.startedSources++;
        node.addEventListener('ended', () => window.__audioProbe.activeSources--, { once: true });
        return node;
      }
    };
  });
}
const level = (page: Page) =>
  page.evaluate(() => {
    const analyser = window.__audioProbe.analyser;
    if (!analyser) return 0;
    const samples = new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(samples);
    return Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length);
  });
const state = (page: Page) =>
  page.evaluate(() => window.__audioProbe.contexts[0]?.state ?? 'locked');

/** Retain short bursts on the audio thread, even while software WebGL blocks page.evaluate. */
async function capturePeak(page: Page) {
  const meter = await page.evaluateHandle(async () => {
    const analyser = window.__audioProbe.analyser!;
    const context = analyser.context as AudioContext;
    const module = URL.createObjectURL(
      new Blob(
        [
          `class PeakMeter extends AudioWorkletProcessor {
            constructor() {
              super();
              this.peak = 0;
              this.port.onmessage = () => this.port.postMessage(this.peak);
            }
            process(inputs) {
              let sum = 0, count = 0;
              for (const channel of inputs[0]) {
                for (const value of channel) sum += value * value;
                count += channel.length;
              }
              if (count) this.peak = Math.max(this.peak, Math.sqrt(sum / count));
              return true;
            }
          }
          registerProcessor('test-peak-meter', PeakMeter);`,
        ],
        { type: 'text/javascript' },
      ),
    );
    try {
      await context.audioWorklet.addModule(module);
    } finally {
      URL.revokeObjectURL(module);
    }
    const node = new AudioWorkletNode(context, 'test-peak-meter');
    // Its output remains silent: this branch measures the mix without doubling playback.
    analyser.connect(node).connect(context.destination);
    return node;
  });
  return {
    read: () =>
      meter.evaluate(
        (node) =>
          new Promise<number>((resolve) => {
            node.port.onmessage = ({ data }) => resolve(data);
            node.port.postMessage('read');
          }),
      ),
    dispose: async () => {
      await meter.evaluate((node) => {
        window.__audioProbe.analyser!.disconnect(node);
        node.disconnect();
        node.port.close();
      });
      await meter.dispose();
    },
  };
}

async function slider(page: Page, name: string, value: number): Promise<void> {
  const control = page.getByRole('slider', { name, exact: true });
  await control.fill(String(value));
  await expect(control).toHaveAttribute('aria-valuetext', Math.round(value * 100) + '%');
  await expect(page.locator(`output[for="${await control.getAttribute('id')}"]`)).toHaveText(
    Math.round(value * 100) + '%',
  );
  await expect(page.locator('#ui')).toHaveAttribute('data-action-pending', 'false');
}

test('audio waits for a gesture, mixes independent channels, suspends in background, and preserves mute', async ({
  page,
}, info) => {
  // The CI trace reached the final unmute at 178 seconds; retain the full audio probe.
  if (process.env.CI) test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await probe(page);
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Begin your journey' })).toBeVisible();
  expect(await state(page)).toBe('locked');
  await page.getByRole('button', { name: 'Begin your journey' }).click();
  await expect(page.locator('#game-canvas')).toHaveAttribute('data-region', 'capernaum');
  await expect.poll(() => state(page)).toBe('running');
  await expect.poll(() => level(page)).toBeGreaterThan(0.0002);
  await page.getByRole('button', { name: 'Settings and saves' }).click();
  await expect(page.locator('.soundtrack-note')).toContainText('First Light on the Water');
  await slider(page, 'Music volume', 0);
  await slider(page, 'Ambience volume', 0);
  await slider(page, 'Effects volume', 0);
  await expect.poll(() => level(page)).toBeLessThan(0.0001);
  await slider(page, 'Music volume', 0.65);
  await expect.poll(() => level(page)).toBeGreaterThan(0.0003);
  await slider(page, 'Music volume', 0);
  await slider(page, 'Ambience volume', 0.8);
  await expect.poll(() => level(page)).toBeGreaterThan(0.0002);
  // The mix must follow a native drag before release, so the traveler can hear each level.
  const master = page.getByRole('slider', { name: 'Master volume', exact: true });
  await master.press('ArrowRight');
  await expect(master).toHaveValue('0.4');
  await expect(master).toHaveAttribute('aria-valuetext', '40%');
  await expect(page.locator('output[for="audio-volume"]')).toHaveText('40%');
  const box = (await master.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  try {
    await page.mouse.move(box.x + 4, box.y + box.height / 2, { steps: 6 });
    await expect(master).toHaveValue('0');
    await expect(master).toHaveAttribute('aria-valuetext', '0%');
    await expect(page.locator('output[for="audio-volume"]')).toHaveText('0%');
    await expect.poll(() => level(page)).toBeLessThan(0.0001);
  } finally {
    await page.mouse.up();
  }
  await expect(page.locator('#ui')).toHaveAttribute('data-action-pending', 'false');
  await page.mouse.move(box.x + 4, box.y + box.height / 2);
  await page.mouse.down();
  try {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 6 });
    await expect(master).toHaveValue('0.5');
    await expect(master).toHaveAttribute('aria-valuetext', '50%');
    await expect(page.locator('output[for="audio-volume"]')).toHaveText('50%');
  } finally {
    await page.mouse.up();
  }
  await expect(page.locator('#ui')).toHaveAttribute('data-action-pending', 'false');
  await slider(page, 'Music volume', 0.65);
  await expect(page.locator('.chapter-card')).toHaveCount(0);
  await expect(page.locator('#toast')).toBeHidden({ timeout: 10_000 });
  await page.screenshot({ path: info.outputPath('audio-settings.png'), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const viewport = page.viewportSize()!;
  for (const size of [
    { width: 320, height: 568 },
    { width: 568, height: 320 },
  ]) {
    await page.setViewportSize(size);
    for (const control of await page.getByRole('slider').all()) {
      await control.scrollIntoViewIfNeeded();
      await expect(control).toBeInViewport({ ratio: 1 });
      await expect(
        page.locator(`output[for="${await control.getAttribute('id')}"]`),
      ).toBeInViewport({ ratio: 1 });
      const box = (await control.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
    const guidance = page.locator('[data-setting="guidance"]');
    await guidance.scrollIntoViewIfNeeded();
    await expect(guidance).toBeInViewport({ ratio: 1 });
    expect(
      await page
        .locator('.panel-body')
        .evaluate((element) => element.scrollWidth <= element.clientWidth),
    ).toBe(true);
    await readableContrast(page, '.audio-control output');
    await page.getByRole('slider').first().scrollIntoViewIfNeeded();
    await page.screenshot({
      path: info.outputPath(`audio-percentages-${size.width}.png`),
      scale: 'css',
    });
  }
  await page.setViewportSize(viewport);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect.poll(() => state(page)).toBe('suspended');
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect.poll(() => state(page)).toBe('running');
  expect(await page.evaluate(() => window.__audioProbe.contexts.length)).toBe(1);
  await page.locator('[data-setting="sound"]').uncheck();
  await expect.poll(() => state(page)).toBe('suspended');
  await page.reload();
  await page.getByRole('button', { name: 'Continue your journey' }).click();
  await expect(page.locator('#game-canvas')).toHaveAttribute('data-region', 'capernaum');
  expect(await state(page)).toBe('locked');
  await page.getByRole('button', { name: 'Settings and saves' }).click();
  await expect(page.locator('[data-setting="sound"]')).not.toBeChecked();
  await expect(page.getByRole('slider', { name: 'Master volume', exact: true })).toHaveValue('0.5');
  await expect(page.getByRole('slider', { name: 'Music volume', exact: true })).toHaveValue('0.65');
  await expect(page.getByRole('slider', { name: 'Master volume', exact: true })).toHaveAttribute(
    'aria-valuetext',
    '50%',
  );
  await expect(page.locator('output[for="audio-musicVolume"]')).toHaveText('65%');
  await page.locator('[data-setting="sound"]').check();
  await expect.poll(() => state(page)).toBe('running');
  await expect.poll(() => level(page)).toBeGreaterThan(0.0002);
  expect(errors).toEqual([]);
});

test('storm-to-calm transitions retain one context and retire old voices', async ({ page }) => {
  await probe(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Saves & settings' }).click();
  let storm = stormStart();
  storm = transition(storm, { type: 'storm-next', checkpoint: 'evening' });
  storm = transition(storm, { type: 'storm-next', checkpoint: 'boats' });
  expect(storm.lake.chapter.checkpoint).toBe('storm');
  await page.locator('#import-save').setInputFiles({
    name: 'storm.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(makeSave(storm))),
  });
  await expect(page.locator('#game-canvas')).toHaveAttribute('data-region', 'storm-account');
  // The file chooser is browser-controlled; a subsequent trusted click also retries audio unlock.
  await page.keyboard.press('Escape');
  await expect(page.locator('.soundtrack-note')).toContainText('When the Wind Gathers');
  await expect.poll(() => state(page)).toBe('running');
  await expect.poll(() => level(page)).toBeGreaterThan(0.0002);
  await page.getByRole('button', { name: 'Close menu', exact: true }).click();
  await page.locator('[data-action="storm-next"]').click();
  await page.locator('[data-action="storm-next"]').click();
  await expect(page.locator('#game-canvas')).toHaveAttribute('data-checkpoint', 'command');
  await page.keyboard.press('Escape');
  await expect(page.locator('.soundtrack-note')).toContainText('And All Were Amazed');
  await expect.poll(() => page.evaluate(() => window.__audioProbe.activeSources)).toBeLessThan(50);
  expect(await page.evaluate(() => window.__audioProbe.contexts.length)).toBe(1);
  await expect.poll(() => level(page)).toBeGreaterThan(0.0002);
});

test('walking produces effects with music and ambience silenced', async ({ page }) => {
  await probe(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Begin your journey' }).click();
  await expect(page.locator('#game-canvas')).toHaveAttribute('data-region', 'capernaum');
  await page.getByRole('button', { name: 'Settings and saves' }).click();
  await slider(page, 'Music volume', 0);
  await slider(page, 'Ambience volume', 0);
  await slider(page, 'Effects volume', 1);
  await slider(page, 'Master volume', 1);
  await page.getByRole('button', { name: 'Close menu', exact: true }).click();
  await page.locator('#game-canvas').focus();
  await expect(page.locator('#game-canvas')).toBeFocused();
  // Well under what the peak below may be, which is of a shorter moment of the last fade.
  await expect.poll(() => level(page)).toBeLessThan(0.00003);
  const peak = await capturePeak(page);
  try {
    expect(await peak.read()).toBeLessThan(0.0001);
    const position = await page.locator('#minimap-player').getAttribute('transform');
    await page.keyboard.down('s');
    await expect(page.locator('#minimap-player')).not.toHaveAttribute('transform', position!);
    await expect.poll(() => peak.read()).toBeGreaterThan(0.0003);
  } finally {
    await page.keyboard.up('s');
    await peak.dispose();
  }
  await expect.poll(() => level(page)).toBeLessThan(0.0001);
});

test("an animal's word is heard as well as seen, with music and ambience silenced", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await probe(page);
  const { state: saved } = parseSave(
    JSON.parse(await readFile('tests/fixtures/saves/v6-interrupted-repair.json', 'utf8')),
  );
  // Across the bakehouse floor from the cat by the oven, standing still.
  await ready(page, { ...saved, position: { x: 1.5, z: 4.4 } });
  await dismiss(page);
  await expect.poll(() => state(page)).toBe('running');
  await page.getByRole('button', { name: 'Settings and saves' }).click();
  await slider(page, 'Music volume', 0);
  await slider(page, 'Ambience volume', 0);
  await slider(page, 'Effects volume', 1);
  await slider(page, 'Master volume', 1);
  await page.getByRole('button', { name: 'Close menu', exact: true }).click();
  const call = page.locator('.overhead-chat .animal-call');
  // Begin listening between two of its calls, so the whole of one is caught.
  await expect(call).toHaveCount(0, { timeout: 10_000 });
  // Well under what the peak below may be, which is of a shorter moment of the last fade.
  await expect.poll(() => level(page)).toBeLessThan(0.00003);
  const peak = await capturePeak(page);
  try {
    expect(await peak.read()).toBeLessThan(0.0001);
    await expect(call).toHaveText(CREATURE_CALLS.cat!.calls[0]!, { timeout: 60_000 });
    await expect.poll(() => peak.read()).toBeGreaterThan(0.0003);
  } finally {
    await peak.dispose();
  }
  // One cry, not a drone: it is over while the word is still coming down.
  await expect(call).toHaveCount(0, { timeout: 10_000 });
  await expect.poll(() => level(page)).toBeLessThan(0.0001);
  expect(errors).toEqual([]);
});

test('unavailable Web Audio never blocks beginning or settings', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    window.AudioContext = class {
      constructor() {
        throw new Error('Audio unavailable');
      }
    } as unknown as typeof AudioContext;
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Begin your journey' }).click();
  await expect(page.locator('#game-canvas')).toHaveAttribute('data-region', 'capernaum');
  await page.getByRole('button', { name: 'Settings and saves' }).click();
  await page.locator('[data-setting="sound"]').uncheck();
  await page.locator('[data-setting="sound"]').check();
  await page.getByRole('button', { name: 'Close menu', exact: true }).click();
  await expect(page.locator('#quest-card')).toBeVisible();
  expect(errors).toEqual([]);
});

/**
 * The 44px a finger needs about a volume's groove was set as room, so on a phone the value stood
 * 31px over its groove and each row had twice the space beneath its words that it had above.
 */
test('the playing track is marked without moving its name out of line', async ({ page }) => {
  const save = await readFile('tests/fixtures/saves/v10-return-visits.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await settled(page);
  const music = page.locator('.toolbar [data-action="music"]');
  await (
    (await music.isVisible()) ? music : page.locator('.toolbar [data-action="settings"]')
  ).click();
  const names = page.locator('.music-list button').filter({ visible: true });
  await expect(names.first()).toBeVisible();
  const read = () =>
    names.evaluateAll((buttons) =>
      buttons.map((button) => {
        const name = document.createRange();
        name.selectNodeContents(button.firstChild!);
        return {
          left: Math.round(name.getBoundingClientRect().left),
          note: getComputedStyle(button, '::after').content.includes('♪'),
        };
      }),
    );
  const before = await read();
  expect(new Set(before.map((track) => track.left)).size).toBe(1);
  expect(before.filter((track) => track.note)).toHaveLength(1);
  await names.first().click();
  await expect.poll(async () => (await read())[0]!.note).toBe(true);
  expect(new Set((await read()).map((track) => track.left)).size).toBe(1);
});

test('a volume’s value stands by its groove, in a row as even on a phone', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Saves & settings', exact: true }).click();
  const rows = page.locator('.setting-row:has(.audio-control)');
  await expect(rows).toHaveCount(4);
  const measured = await rows.evaluateAll((nodes) =>
    nodes.map((row) => {
      const middle = (box: DOMRect) => (box.top + box.bottom) / 2;
      const groove = row.querySelector('input')!.getBoundingClientRect();
      const value = row.querySelector('output')!.getBoundingClientRect();
      const words = row.querySelector(':scope > span')!.getBoundingClientRect();
      const box = row.getBoundingClientRect();
      return {
        near: middle(groove) - middle(value) <= 24,
        even: Math.abs(words.top - box.top - (box.bottom - words.bottom)) <= 2,
        reach: Math.round(groove.height),
      };
    }),
  );
  const coarse = await page.evaluate(() => matchMedia('(pointer: coarse)').matches);
  for (const row of measured) {
    expect(row).toMatchObject({ near: true, even: true });
    if (coarse) expect(row.reach).toBeGreaterThanOrEqual(44);
  }
});

test('a volume’s groove is filled as far as its knob, and follows it', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Saves & settings', exact: true }).click();
  const control = page.getByRole('slider', { name: 'Music volume', exact: true });
  /** How bright the groove is at each tenth of its length, the knob's own tenths included. */
  const groove = async () => {
    const png = (await control.screenshot()).toString('base64');
    return page.evaluate(async (data) => {
      const picture = new Image();
      picture.src = `data:image/png;base64,${data}`;
      await picture.decode();
      const canvas = document.createElement('canvas');
      canvas.width = picture.width;
      canvas.height = picture.height;
      const context = canvas.getContext('2d')!;
      context.drawImage(picture, 0, 0);
      return Array.from({ length: 10 }, (_, tenth) => {
        const at = Math.round(((tenth + 0.5) / 10) * picture.width);
        const [red, green, blue] = context.getImageData(at, picture.height / 2, 1, 1).data;
        return red! + green! + blue!;
      });
    }, png);
  };
  for (const level of [0.5, 0.8, 0.2, 0]) {
    await slider(page, 'Music volume', level);
    const seen = await groove();
    // The tenths on either side of the knob are left out: its own stone may cover them.
    const played = seen.filter((_, tenth) => tenth + 1 < level * 10 - 0.5);
    const rest = seen.filter((_, tenth) => tenth > level * 10 + 0.5);
    for (const bright of played) expect(bright).toBeGreaterThan(200);
    for (const bright of rest) expect(bright).toBeLessThan(150);
  }
});
