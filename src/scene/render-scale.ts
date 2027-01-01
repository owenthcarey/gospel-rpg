/**
 * How many CSS pixels each rendered pixel covers: Babylon's hardware scaling level.
 *
 * High quality renders up to one and a half pixels per CSS pixel and is drawn smoothly. Low
 * quality renders fewer pixels and draws them as square blocks, so each must cover a whole
 * number of the screen's own pixels: at one and a half, alternate blocks on a 1× screen were one
 * and two pixels wide and shimmered as the camera moved. The block is the whole number of screen
 * pixels nearest the budget, a CSS pixel on phones and one and a half elsewhere.
 */
export function renderScale(options: {
  quality: 'low' | 'high';
  /** The page's width in CSS pixels. */
  width: number;
  coarse: boolean;
  devicePixelRatio: number;
  software: boolean;
}): number {
  const ratio = options.devicePixelRatio > 0 ? options.devicePixelRatio : 1;
  if (options.quality === 'low') {
    const budget = options.width < 700 || options.coarse ? 1 : 1.5;
    return Math.max(1, Math.round(budget * ratio)) / ratio;
  }
  return options.software ? 1 : 1 / Math.max(1, Math.min(ratio, 1.5));
}
