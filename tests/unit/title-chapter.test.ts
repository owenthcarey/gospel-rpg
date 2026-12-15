import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseSave } from '../../src/persistence/schema';
import { titleChapter } from '../../src/content/campaign/chapters';
import { recap } from '../../src/ui/views/connection';

const load = (name: string) =>
  parseSave(JSON.parse(readFileSync(`tests/fixtures/saves/${name}.json`, 'utf8'))).state;

describe('title chapter', () => {
  it('opens a new journey at Chapter I', () => {
    expect(titleChapter()).toBe('Chapter I');
  });

  it('names the Gospel chapter a saved journey has reached, whatever story it tracks', () => {
    expect(titleChapter(load('v1-arrival'))).toBe('Chapter I');
    expect(titleChapter(load('v5-interrupted-roof'))).toBe('Chapter II');
    expect(titleChapter(load('v6-living-capernaum'))).toBe(
      titleChapter(load('v5-interrupted-roof')),
    );
    expect(titleChapter(load('v7-nain-checkpoint'))).toBe('Chapter III');
    expect(titleChapter(load('v9-storm-waking'))).toBe('Chapter IV');
  });

  it('names the place a saved Gospel scene stands in, not the scene twice', () => {
    const html = recap(load('v7-nain-checkpoint'), true);
    expect(html).toContain(
      '<strong>The gate of Nain</strong> · <span class="story-name">At the gate</span>',
    );
  });
});
