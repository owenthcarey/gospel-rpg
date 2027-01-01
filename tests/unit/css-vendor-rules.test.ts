import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';

/** Top-level selector list items, ignoring commas inside :is() and other parentheses. */
function listItems(selector: string): string[] {
  const items: string[] = [];
  let depth = 0,
    start = 0;
  for (let i = 0; i < selector.length; i++) {
    const c = selector[i];
    if (c === '(') depth++;
    else if (c === ')') depth--;
    else if (c === ',' && depth === 0) {
      items.push(selector.slice(start, i).trim());
      start = i + 1;
    }
  }
  items.push(selector.slice(start).trim());
  return items;
}

/**
 * The settings' square slider knob was one rule naming Chrome's and Firefox's thumbs together.
 * A browser drops a whole rule whose list holds a pseudo-element it does not know, so neither
 * applied it and the knobs stayed round gold beads.
 */
describe('Stylesheets', () => {
  it('never list two engines’ pseudo-elements in one rule', () => {
    const mixed: string[] = [];
    for (const file of readdirSync('src/ui').filter((f) => f.endsWith('.css'))) {
      const text = readFileSync(`src/ui/${file}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
      for (const [, selector] of text.matchAll(/([^{}]+)\{/g)) {
        const engines = new Set(
          listItems(selector!).map((item) => /::?-(webkit|moz|ms)-/.exec(item)?.[1] ?? 'none'),
        );
        if (engines.size > 1 && [...engines].some((e) => e !== 'none'))
          mixed.push(`${file}: ${selector!.trim().replace(/\s+/g, ' ')}`);
      }
    }
    expect(mixed).toEqual([]);
  });

  it('give the volume sliders a groove and a stone knob in each engine', () => {
    const theme = readFileSync('src/ui/theme.css', 'utf8');
    for (const part of ['-webkit-slider-thumb', '-moz-range-thumb'])
      expect(theme).toMatch(
        new RegExp(
          `:root \\.setting-row input\\[type='range'\\]::${part} \\{[^}]*border-radius: 0;[^}]*var\\(--bevel-raised\\)`,
        ),
      );
    // The groove is dark, and bronze as far as the knob.
    expect(theme).toMatch(
      /::-webkit-slider-runnable-track \{[^}]*background: linear-gradient\(#7d6438[^;]*#2b2216;/,
    );
    expect(theme).toMatch(/::-moz-range-track \{[^}]*background: #2b2216/);
    expect(theme).toMatch(/::-moz-range-progress \{[^}]*background: #7d6438/);
  });
});
