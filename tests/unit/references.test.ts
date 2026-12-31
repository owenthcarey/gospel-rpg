import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { keepReferences, keepWhole } from '../../src/ui/references';
import { gospelControls } from '../../src/ui/views/gospel';

/** The title's chapter list broke "Mark 4:35–41" after its dash, leaving "41." on a new line. */
describe('Scripture references in running text', () => {
  it('end a line with the dot between two phrases, never begin one with it', () => {
    expect(
      keepWhole('A table for neighbors complete · Bread and water wait for whoever comes by.'),
    ).toBe('A table for neighbors complete&nbsp;· Bread and water wait for whoever comes by.');
    expect(keepWhole('Through the roof · Mark 2:1–12')).toBe(
      'Through the roof&nbsp;· <span class="scripture-ref">Mark 2:1–12</span>',
    );
  });
  it('stay whole on one line, leaving the words around them as they were', () => {
    expect(keepReferences('Luke 7:11–17 and Mark 4:35–41.')).toBe(
      '<span class="scripture-ref">Luke 7:11–17</span> and <span class="scripture-ref">Mark 4:35–41</span>.',
    );
    expect(keepReferences('Witness Mark 4:35-41 and 1 John 4:7')).toBe(
      'Witness <span class="scripture-ref">Mark 4:35-41</span> and <span class="scripture-ref">1 John 4:7</span>',
    );
    expect(keepReferences('No reference at 4:35 here.')).toBe('No reference at 4:35 here.');
  });

  // On a phone a scene's source ended its line on "Luke", with "5:1–2" alone beneath.
  it('are kept whole over the Scripture a Gospel scene quotes', () => {
    const label = 'The Gospel according to Luke · Scripture · WEB · Luke 5:1–2';
    const html = gospelControls(
      {
        id: 'gathering',
        chapter: 'Into the deep',
        title: 'A shore full of expectation',
        index: 0,
        total: 10,
        captions: [{ label, text: 'Now while the multitude', scripture: true }],
        description: 'A boat.',
        observation: 'Two boats stand by the lake.',
        continueLabel: 'Look toward Simon’s boat',
        nextAction: 'scene-next',
        returnLabel: 'Return to the shore',
      },
      false,
    );
    expect(html).toContain(`<span>${keepWhole(label)}</span>`);
    expect(html).toContain('<span class="scripture-ref">Luke 5:1–2</span>');
  });

  it('are kept whole on the title and in the quest tracker’s objective', () => {
    expect(readFileSync('src/ui/styles.css', 'utf8')).toMatch(
      /\.scripture-ref \{\s*white-space: nowrap;/,
    );
    expect(readFileSync('src/ui/interface.ts', 'utf8')).toContain(
      '<p class="welcome-note">${keepReferences(\'Four Gospel chapters',
    );
    for (const view of ['campaign', 'episode'])
      expect(readFileSync(`src/ui/views/${view}.ts`, 'utf8')).toMatch(
        /current-objective[^\n]*keepWhole\(esc\(/,
      );
  });
});

/** On a phone the title's line "Find your place along the way." ended on "way." alone. */
describe('Running text', () => {
  it('never ends a paragraph on one word alone, and the title’s lines break evenly', () => {
    const styles = readFileSync('src/ui/styles.css', 'utf8');
    expect(styles).toMatch(/#ui p,\s*#ui li,\s*#ui dd,\s*#ui blockquote \{\s*text-wrap: pretty;/);
    // The balance rule must outrank the prose rule to take effect on the title's paragraphs.
    expect(styles).toMatch(/#ui \.welcome-copy,[^{]*\{\s*text-wrap: balance;/);
  });
});
