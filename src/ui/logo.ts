/**
 * The Way mark: a road rising to a dawn horizon over still water, on a gold medallion. It is a
 * bitmap of 32 cells a side, so it is shown at 32 or 64 pixels, or at 48 on a dense screen.
 * index.html draws the same paths before any script runs, which a test holds to these.
 * public/favicon.svg draws the same road, dawn and water in 16 cells.
 */
const MARK = [
  '............kkkkkkkk............',
  '.........kkkkGGGGGGkkkk.........',
  '........kkGGGGGGGGGGGGkk........',
  '......kkGGGGGkkkkkkGGGGGkk......',
  '.....kkGGGkkksssssskkkGggkk.....',
  '....kGGGGksssssssssssskggggk....',
  '...kkGGkkssssssrrsssssskkggkk...',
  '...kGGkksssssssrrssssssskkggk...',
  '..kGGGkssrssssssssssssrsskgggk..',
  '.kkGGkssssrssssssssssrsssskgbkk.',
  '.kGGksssssssssssssssssssssskbbk.',
  '.kGGksssssssssyyyyssssssssskbbk.',
  'kkGGksrrssssyYYYYyyyssssrrskbbkk',
  'kGGkssssrssyYYYYYyyyyssrsssskbbk',
  'kGGksssssssyYYYYYyyyyssssssskbbk',
  'kGGkssssssyYYYYYYyyyyysssssskbbk',
  'kGGkssssssyYYYYYYyyyyysssssskbbk',
  'kGGkGGGGGGGGGGGGGGGGGGGGGGGGkbbk',
  'kGGkwwwwwwwwwwwRdwwwwwwwwwwwkbbk',
  'kkGGkwllllwwwwwRRdwwwwllllwkbbkk',
  '.kGGkwwwwwwwwwwRRRdwwwwwwwwkbbk.',
  '.kGGkwwwlllwwwRRRRdwwllllwwkbbk.',
  '.kkGGkwwwwwwwRRRRdwwwwwwwwkbbkk.',
  '..kGggklllwwRRRRRdwwlllwwkbbbk..',
  '...kggkkwwwRRRRRRdwwwwwwkkbbk...',
  '...kkggkkwwRRRRRRRdwwllkkbbkk...',
  '....kggggkwRRRRRRRRdwwkbbbbk....',
  '.....kkgggkkkRRRRRRkkkbbbkk.....',
  '......kkgbbbbkkkkkkbbbbbkk......',
  '........kkbbbbbbbbbbbbkk........',
  '.........kkkkbbbbbbkkkk.........',
  '............kkkkkkkk............',
];
const MARK_COLORS: Record<string, string> = {
  k: '#120e09', // outline
  G: '#ffd45c', // lit gold
  g: '#d8a23c', // gold
  b: '#96641f', // shaded gold
  s: '#2b2318', // dark before dawn
  w: '#1f2f38', // still water
  Y: '#ffe98c', // the sun’s lit side
  y: '#ffc83c', // the sun
  r: '#f0a830', // its rays
  R: '#dcb878', // the road
  d: '#a98246', // the road’s edge
  l: '#5f8ea0', // light on the water
};

/** One path a color, each run of cells in a row a rectangle. */
const markPaths = (): string => {
  const runs = new Map<string, string>();
  MARK.forEach((row, y) => {
    for (const { 0: run, index: x } of row.matchAll(/([^.])\1*/g)) {
      const width = run.length;
      runs.set(run[0]!, `${runs.get(run[0]!) ?? ''}M${x} ${y}h${width}v1h-${width}z`);
    }
  });
  return [...runs].map(([cell, d]) => `<path fill="${MARK_COLORS[cell]}" d="${d}"/>`).join('');
};
export const MARK_PATHS = markPaths();

export function logoMark(className = 'logo-mark'): string {
  return `<svg class="${className}" viewBox="0 0 32 32" shape-rendering="crispEdges" aria-hidden="true" focusable="false">${MARK_PATHS}</svg>`;
}

/** Mark, wordmark and tagline. The wordmark is live text so it stays crisp and readable. */
export function logoLockup(variant: 'hud' | 'title' | 'loading' = 'hud'): string {
  return `<span class="logo logo-${variant}">${logoMark()}<span class="logo-text"><span class="logo-word">The Way</span><span class="logo-tag">A journey through Galilee</span></span></span>`;
}

/** A fine gold rule with a centered diamond, used between headings and reading text. */
export function ornamentRule(className = ''): string {
  return `<span class="ornament-rule${className ? ' ' + className : ''}" aria-hidden="true"><svg viewBox="0 0 120 12" preserveAspectRatio="xMidYMid meet" focusable="false"><path d="M2 6h46M72 6h46" stroke="currentColor" stroke-width=".9" stroke-linecap="round"/><path d="m60 1.4 4.6 4.6-4.6 4.6-4.6-4.6Z" fill="none" stroke="currentColor" stroke-width="1"/><path d="m60 4 2 2-2 2-2-2Z" fill="currentColor"/><circle cx="51.2" cy="6" r=".9" fill="currentColor"/><circle cx="68.8" cy="6" r=".9" fill="currentColor"/></svg></span>`;
}
