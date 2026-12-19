import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { GameAudio } from '../../src/scene/audio';
import { DEFAULT_SETTINGS, newGame } from '../../src/game/types';
import { importSave } from '../../src/persistence/schema';
import { cueForState } from '../../src/content/audio/cues';
import { STORM_TIMING } from '../../src/content/lake/storm-timing';

describe('chosen music', () => {
  it('replaces area music while exploring and returns to it when cleared', () => {
    const audio = new GameAudio();
    const state = newGame();
    audio.update(state);
    expect(audio.diagnostics().track).toBe(cueForState(state).track);
    audio.setManualTrack('open-door');
    expect(audio.diagnostics().track).toBe('open-door');
    audio.update(state);
    expect(audio.diagnostics().track).toBe('open-door');
    audio.setManualTrack(undefined);
    expect(audio.diagnostics().track).toBe(cueForState(state).track);
  });

  it('lets a Gospel account keep its own score, then resumes the choice', () => {
    const audio = new GameAudio();
    const storm = importSave(
      readFileSync('tests/fixtures/saves/v9-storm-waking.json', 'utf8'),
    ).state;
    audio.setManualTrack('first-light');
    audio.update(storm);
    expect(audio.diagnostics().track).toBe(cueForState(storm).track);
    expect(audio.manualTrack).toBe('first-light');
    audio.update(newGame());
    expect(audio.diagnostics().track).toBe('first-light');
  });

  /** Mark 4:39: the wind and the score change at his word, or at once when motion is reduced. */
  it.each([false, true])(
    'times the storm account’s calm to its picture, reduced motion %s',
    (reducedMotion) => {
      const audio = new GameAudio();
      audio.set({ ...DEFAULT_SETTINGS, sound: false, reducedMotion });
      const player = { select: vi.fn() },
        soundscape = { select: vi.fn() };
      Object.assign(audio as unknown as object, { player, soundscape });
      const storm = importSave(
        readFileSync('tests/fixtures/saves/v9-storm-waking.json', 'utf8'),
      ).state;
      audio.update(storm);
      soundscape.select.mockClear();
      player.select.mockClear();
      const command = structuredClone(storm);
      command.lake.chapter.checkpoint = 'command';
      expect(cueForState(command).ambience).toBe('lake');
      audio.update(command);
      const timing = reducedMotion
        ? undefined
        : { after: STORM_TIMING.rise, over: STORM_TIMING.calm };
      expect(soundscape.select).toHaveBeenCalledWith('lake', timing);
      expect(player.select).toHaveBeenCalledWith(
        expect.objectContaining({ id: cueForState(command).track }),
        reducedMotion ? 0 : STORM_TIMING.rise,
      );
    },
  );
});
