import { expect, test } from '@playwright/test';

// On a finer screen a fraction of a pixel is a whole one.
test.use({ deviceScaleFactor: 1 });

/**
 * A line moved onto the grid by a translation was still drawn at its old fraction in Firefox, so
 * every volume's value and the small print beneath them were smeared across two pixels.
 */
test('lines moved onto the pixel grid are drawn there', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Saves & settings', exact: true }).click();
  const lines = page.locator('.audio-control output, .soundtrack-note > small');
  await expect(lines).toHaveCount(5);
  for (const line of await lines.all()) {
    await line.scrollIntoViewIfNeeded();
    /** How much of what the letters cover is drawn in their own color, not a mix with the page. */
    const solid = async () => {
      const png = (await line.screenshot()).toString('base64');
      return line.evaluate(async (node, data) => {
        const picture = new Image();
        picture.src = `data:image/png;base64,${data}`;
        await picture.decode();
        const canvas = document.createElement('canvas');
        canvas.width = picture.width;
        canvas.height = picture.height;
        const context = canvas.getContext('2d')!;
        context.drawImage(picture, 0, 0);
        const { data: drawn } = context.getImageData(0, 0, canvas.width, canvas.height);
        const ink = getComputedStyle(node).color.match(/\d+/g)!.map(Number);
        const paper = 190;
        let full = 0;
        let mixed = 0;
        for (let at = 0; at < drawn.length; at += 4) {
          const off = ink.reduce((sum, part, i) => sum + Math.abs(part - drawn[at + i]!), 0);
          if (off < 24) full++;
          else if (drawn[at]! < paper - 30) mixed++;
        }
        return full / Math.max(1, full + mixed);
      }, png);
    };
    await expect.poll(solid).toBeGreaterThan(0.9);
  }
});
