import { describe, expect, it } from 'vitest';
import { roofBeats } from '../../src/content/campaign/scenes';
import { sceneBeats } from '../../src/content/episode/scenes';
import { stormBeats } from '../../src/content/lake/scenes';
import { nainBeats } from '../../src/content/road/scenes';
import { newGame } from '../../src/game/types';
import { roofTranscript } from '../../src/ui/views/campaign';
import { sceneControls, transcriptView } from '../../src/ui/views/episode';
import { stormTranscript } from '../../src/ui/views/lake';
import { nainTranscript } from '../../src/ui/views/road';

const count = (text: string, part: string) => text.split(part).length - 1;

/**
 * Whoever cannot see an account's pictures, or would rather read them, is told what each draws.
 * The first chapter offered only a thought about the passage.
 */
describe('Every scene of every account is described', () => {
  it.each([
    ['Into the deep', sceneBeats, () => transcriptView(newGame()), 10],
    ['Through the roof', roofBeats, roofTranscript, 8],
    ['At the gate', nainBeats, nainTranscript, 6],
    ['Peace, be still', stormBeats, stormTranscript, 7],
  ] as const)('%s', (_, beats, transcript, scenes) => {
    expect(beats).toHaveLength(scenes);
    const read = transcript();
    expect(count(read, '<summary>Describe this scene</summary>')).toBe(scenes);
    for (const { id, description, observation } of beats) {
      expect(description.length, id).toBeGreaterThan(80);
      expect(description, id).not.toBe(observation);
      expect(read, id).toContain(description);
    }
  });
  it('and the first chapter says so in the scene itself', () => {
    const s = newGame();
    s.region = 'lake-gennesaret';
    for (const { id, description } of sceneBeats) {
      s.episode.checkpoint = id;
      const page = sceneControls(s, false);
      expect(page, id).toContain('<summary>Describe this scene</summary><p>' + description);
    }
  });
});
