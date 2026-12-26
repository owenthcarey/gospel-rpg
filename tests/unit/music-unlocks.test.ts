import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { MUSIC_UNLOCK_KEY, MusicUnlocks } from '../../src/audio/unlocks';
import { journeyTracks } from '../../src/content/audio/cues';
import { musicTracks } from '../../src/content/audio/music';
import { parseSave } from '../../src/persistence/schema';
import { audioSettings, musicPanel } from '../../src/ui/views/audio';
import { DEFAULT_SETTINGS } from '../../src/game/types';

function memory(initial?: string) {
  const values = new Map<string, string>(initial ? [[MUSIC_UNLOCK_KEY, initial]] : []);
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
  };
}

describe('music track unlocks', () => {
  it('announces a track once and remembers it across sessions', () => {
    const storage = memory();
    const first = new MusicUnlocks(storage);
    expect(first.unlock('village')).toBe(true);
    expect(first.unlock('village')).toBe(false);
    expect(new MusicUnlocks(storage).unlock('village')).toBe(false);
    expect(new MusicUnlocks(storage).unlock('road')).toBe(true);
  });

  it('ignores corrupt storage and survives blocked writes', () => {
    expect(new MusicUnlocks(memory('{not json')).unlock('lake')).toBe(true);
    expect(new MusicUnlocks(memory('[1, "lake"]')).unlock('lake')).toBe(false);
    const blocked = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    const unlocks = new MusicUnlocks(blocked);
    expect(unlocks.unlock('lake')).toBe(true);
    expect(unlocks.unlock('lake')).toBe(false);
    expect(new MusicUnlocks(undefined).unlock('lake')).toBe(true);
  });
});

/**
 * The list kept its green names in the browser alone, so a chapter IV journey imported into
 * another browser showed every score it had walked through as still ahead, in red.
 */
describe('a journey’s own music', () => {
  const fixture = (name: string) =>
    parseSave(JSON.parse(readFileSync(`tests/fixtures/saves/${name}.json`, 'utf8'))).state;

  it('unlocks the music of every place visited and every account finished', () => {
    expect([...journeyTracks(fixture('v1-arrival'))]).toEqual(['first-light']);
    const lake = journeyTracks(fixture('v9-across-the-lake-complete'));
    for (const track of [
      'first-light',
      'lantern-lanes',
      'open-door',
      'olive-path',
      'at-the-gate',
      'small-sails',
      'gathering-wind',
      'a-great-calm',
    ] as const)
      expect(lake.has(track), track).toBe(true);
    for (const track of lake) expect(track in musicTracks).toBe(true);
  });

  it('shows them green and playable in a browser that never heard them', () => {
    const state = fixture('v9-across-the-lake-complete');
    const html = musicPanel(state, new Set());
    expect(html.match(/<li class="heard/g)!.length).toBe(journeyTracks(state).size);
    expect(html).toContain('data-action="music-play" data-value="gathering-wind"');
    // A fresh journey on a fresh device has only its first score.
    expect(musicPanel(fixture('v1-arrival'), new Set()).match(/<li class="heard/g)).toHaveLength(1);
    // Beneath the list, the tally of scores found.
    const total = Object.keys(musicTracks).length;
    expect(musicPanel(fixture('v1-arrival'), new Set())).toContain(`Unlocked: <b>1 / ${total}</b>`);
    expect(musicPanel(fixture('v1-arrival'), new Set(['small-sails']))).toContain(
      `Unlocked: <b>2 / ${total}</b>`,
    );
    // Phones keep the list in Settings, with the same tally.
    expect(audioSettings(DEFAULT_SETTINGS, fixture('v1-arrival'))).toContain(
      `Unlocked: <b>1 / ${total}</b>`,
    );
    // What this browser heard in other journeys stays green too.
    expect(musicPanel(fixture('v1-arrival'), new Set(['small-sails']))).toContain(
      'data-value="small-sails"',
    );
  });
});

/** Imported into a new browser, a finished journey announced its old music as newly unlocked. */
describe('a resumed journey’s music', () => {
  const fixture = (name: string) =>
    parseSave(JSON.parse(readFileSync(`tests/fixtures/saves/${name}.json`, 'utf8'))).state;

  it('is kept quietly, so only music the journey never played is announced', () => {
    const storage = memory();
    const unlocks = new MusicUnlocks(storage);
    const state = fixture('v9-across-the-lake-complete');
    unlocks.know(journeyTracks(state));
    for (const track of journeyTracks(state)) expect(unlocks.unlock(track), track).toBe(false);
    expect(new MusicUnlocks(storage).list().sort()).toEqual([...journeyTracks(state)].sort());
    expect(unlocks.unlock('bread-and-embers')).toBe(!journeyTracks(state).has('bread-and-embers'));
  });

  it('writes nothing when it adds nothing, and survives blocked storage', () => {
    let writes = 0;
    const storage = { ...memory('["first-light"]'), setItem: () => void writes++ };
    new MusicUnlocks(storage).know(['first-light']);
    expect(writes).toBe(0);
    const blocked = {
      getItem: () => null,
      setItem: () => {
        throw new Error('blocked');
      },
    };
    const unlocks = new MusicUnlocks(blocked);
    unlocks.know(['small-sails']);
    expect(unlocks.unlock('small-sails')).toBe(false);
  });
});
