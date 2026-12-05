import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';

const css = (name: string) => readFileSync(`src/ui/${name}`, 'utf8');
/** Each rule's selectors with its body, comments removed. */
const rules = (text: string) =>
  [...text.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
    selectors: m[1]!
      .split(',')
      .map((s) => s.trim().replace(/\s+/g, ' '))
      .filter(Boolean),
    body: m[2]!,
  }));

/**
 * The lake's clue panel was a pale green card with rounded corners, and the story, road, recap
 * and replay cards kept a thick pale rim from before the classic theme, among stone panels.
 */
describe('Journal cards', () => {
  const theme = rules(css('theme.css'));
  const stone = theme.find((r) => r.selectors.includes(':root .episode-summary'))!;

  it('share the stone card wherever an older card style remains', () => {
    expect(stone.body).toContain('background: var(--stone-grain), #cbb78f');
    const restyled = new Set(theme.flatMap((r) => r.selectors));
    const legacy = readdirSync('src/ui')
      .filter((f) => f.endsWith('.css') && f !== 'theme.css')
      .flatMap((f) => rules(css(f)))
      .filter((r) => /box-shadow:\s*inset 0 0 0 3px rgba\(242, 232, 208/.test(r.body))
      .flatMap((r) => r.selectors);
    expect(legacy.length).toBeGreaterThan(5);
    for (const selector of legacy) expect(restyled).toContain(`:root ${selector}`);
    for (const card of [
      '.crossing-evidence',
      '.thread-evidence',
      '.road-evidence',
      '.campaign-stories article',
      '.channel-plan',
      '.rest-plan',
      '.transcript-beat',
      '.summary-account',
      '.home-summary',
    ])
      expect(stone.selectors).toContain(`:root ${card}`);
  });

  it('leave the dark work panel’s hints a plain disclosure, not a pale card', () => {
    // The stone card's pale fill under the panel's cream text made the channel's help unreadable.
    const plain = theme.find((r) => r.selectors.includes(':root .work-panel .work-hints'))!;
    expect(theme.indexOf(plain)).toBeGreaterThan(theme.indexOf(stone));
    expect(plain.body).toMatch(/background: transparent/);
    expect(plain.body).toMatch(/box-shadow: none/);
  });

  it('draw the landing plan on the channel plan’s stone, without its pastels', () => {
    const harbor = css('harbor.css');
    expect(harbor).toMatch(/\.harbor-plan svg \{[^}]*background: var\(--stone-grain\), #cbb78f/);
    expect(harbor).toMatch(/\.harbor-plan \.dry \{\s*fill: #ddd0a3;/);
    expect(harbor).not.toMatch(/#f2ecd4|#afc3bf|#b8d7a7|#d9cc9c/);
  });

  it('keep no colours or rounding of their own on the lake’s clues', () => {
    const lake = css('lake.css');
    expect(lake).not.toMatch(/border-radius/);
    expect(lake).not.toMatch(/#edf0dc|#fcf7e7|#dae4cf|#f7efd6/);
  });

  it('frame the road marker’s study square, around the drawing alone', () => {
    expect(readFileSync('src/ui/views/road.ts', 'utf8')).toContain(
      '<rect width="360" height="180" fill="#c2b58d"/>',
    );
    const study = rules(css('road.css')).find((r) => r.selectors.includes('.marker-study svg'))!;
    expect(study.body).toMatch(/border-radius: 1px/);
    expect(study.body).toMatch(/aspect-ratio: 2/);
  });

  it('draw every plan in the views with square tiles', () => {
    const views = readdirSync('src/ui/views').map((f) => readFileSync(`src/ui/views/${f}`, 'utf8'));
    const corners = views.flatMap((v) =>
      [...v.matchAll(/<rect[^>]*\brx="(\d+)"/g)].map((m) => +m[1]!),
    );
    expect(corners.length).toBeGreaterThan(2);
    for (const rx of corners) expect(rx).toBeLessThanOrEqual(1);
  });
});
