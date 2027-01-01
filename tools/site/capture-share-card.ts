/**
 * Takes the picture a link to the game shows when it is shared (`public/share-card.jpg`):
 * Capernaum from above, as a new journey opens on it, under the game's own crest.
 *
 * Run it against a running game when the village or the crest changes:
 *
 *   npm run dev
 *   node --experimental-strip-types tools/site/capture-share-card.ts http://127.0.0.1:5173/
 */
import { chromium } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { SHARE_CARD } from './share.ts';

const address = process.argv[2];
if (!address) throw new Error('Give the address of a running game.');
const browser = await chromium.launch({ channel: 'chromium' });
try {
  const page = await browser.newPage({
    viewport: { width: SHARE_CARD.width, height: SHARE_CARD.height },
    deviceScaleFactor: 1,
  });
  await page.goto(address);
  await page.getByRole('button', { name: 'Saves & settings' }).click();
  await page.locator('[data-setting="quality"]').selectOption('high');
  await page.getByRole('button', { name: 'Close menu', exact: true }).click();
  const begin = page.getByRole('button', { name: 'Begin your journey', exact: true });
  await begin.waitFor();
  const crest = await page.evaluate(() => document.querySelector('.welcome-crest')!.outerHTML);
  await begin.click();
  await page.waitForFunction(
    () => document.querySelector<HTMLElement>('#game-canvas')?.dataset.region === 'capernaum',
  );
  // The arrival settles, the smoke rises, the neighbours take their places.
  await page.waitForTimeout(12_000);
  await page.evaluate((html) => {
    const ui = document.querySelector('#ui')!;
    for (const child of ui.children) (child as HTMLElement).style.visibility = 'hidden';
    const holder = document.createElement('div');
    holder.className = 'welcome-overlay';
    holder.style.cssText =
      'position:fixed;inset:0;display:block;pointer-events:none;' +
      'background:linear-gradient(180deg,rgba(8,6,3,0) 40%,rgba(8,6,3,.84) 100%);';
    holder.innerHTML = html;
    ui.append(holder);
    holder.querySelector<HTMLElement>('.welcome-crest')!.style.cssText =
      'position:absolute;left:50%;bottom:64px;top:auto;margin:0;' +
      'transform:translateX(-50%) scale(2);transform-origin:50% 100%;';
  }, crest);
  await page.waitForTimeout(500);
  const path = fileURLToPath(new URL('../../public/' + SHARE_CARD.file, import.meta.url));
  await page.screenshot({ path, type: 'jpeg', quality: 84 });
  console.log('Wrote', path);
} finally {
  await browser.close();
}
