import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseSave } from '../../src/persistence/schema';
import { journeyOverview } from '../../src/ui/views/exploration';

const load = (file: string) =>
  parseSave(JSON.parse(readFileSync(`tests/fixtures/saves/${file}`, 'utf8'))).state;

describe('the journal’s overview of the journey now', () => {
  it('names a finished story rather than saying none is followed', () => {
    // The story card still shows the way home, complete; the journal said no story was followed.
    const html = journeyOverview(load('v10-way-home-complete.json'));
    expect(html).toContain('<strong>The way home</strong> is complete.');
    expect(html).not.toContain('not following a story');
  });
  it('shows the story being followed while one is unfinished', () => {
    const html = journeyOverview(load('v8-channel-prepared.json'));
    expect(html).toContain('YOUR SELECTED STORY');
    expect(html).not.toContain('is complete.');
  });
});
