import { describe, expect, it, vi } from 'vitest';
import { footingAt } from '../../src/content/audio/footing';
import { soundEffects } from '../../src/content/audio/effects';
import { GameAudio } from '../../src/scene/audio';
import { newGame } from '../../src/game/types';

describe('footsteps sound like what they land on', () => {
  it('knows stone floors, planks, sand, paths and grass', () => {
    for (const region of ['gathering-house', 'bakehouse'])
      expect(footingAt(region, { x: 0, z: 0 })).toBe('stone');
    // Capernaum: the jetty's planks, the beach above the water and its paths.
    expect(footingAt('capernaum', { x: 10, z: 2.8 })).toBe('wood');
    expect(footingAt('capernaum', { x: 10, z: 5 })).toBe('sand');
    expect(footingAt('capernaum', { x: -10, z: -1 })).toBe('earth');
    expect(footingAt('capernaum', { x: -10, z: 4 })).toBe('grass');
    // The road and the lanes: worn earth on the paths, grass off them.
    expect(footingAt('galilean-road', { x: 0, z: 5 })).toBe('earth');
    expect(footingAt('galilean-road', { x: 8, z: 8 })).toBe('grass');
    // A lake landing's jetty, over the end of the path up from it.
    expect(footingAt('reed-landing', { x: 0, z: -7 })).toBe('wood');
    expect(footingAt('reed-landing', { x: 0, z: -4 })).toBe('earth');
    expect(footingAt('reed-landing', { x: 8, z: 4 })).toBe('grass');
  });

  it('turns a jetty with its placement', () => {
    // On the open water a jetty at (-20.65, -13) is turned a quarter: long across x there.
    expect(footingAt('galilee-water', { x: -19.65, z: -13 })).toBe('wood');
    expect(footingAt('galilee-water', { x: -20.65, z: -12 })).not.toBe('wood');
  });

  it('are each a short, quiet sound, the stone crisp and the sand and grass soft', () => {
    const steps = ['step', 'step-grass', 'step-sand', 'step-stone', 'step-wood'] as const;
    const length = (notes: (typeof soundEffects)['step']) =>
      Math.max(...notes.map((n) => n.beat + n.duration));
    for (const step of steps) {
      expect(length(soundEffects[step]), step).toBeLessThan(0.15);
      for (const note of soundEffects[step]) expect(note.velocity, step).toBeLessThanOrEqual(0.25);
    }
    expect(length(soundEffects['step-stone'])).toBeLessThan(length(soundEffects.step));
    expect(length(soundEffects['step-sand'])).toBeGreaterThan(length(soundEffects.step));
    const loudest = (notes: (typeof soundEffects)['step']) =>
      Math.max(...notes.map((n) => n.velocity));
    expect(loudest(soundEffects['step-grass'])).toBeLessThan(loudest(soundEffects.step));
  });

  it('are chosen by the ground under each stride, keeping one cadence', () => {
    const audio = new GameAudio();
    const play = vi.spyOn(audio, 'play').mockImplementation(() => {});
    // Along Capernaum's cross path and out onto the beach above the water.
    audio.movement({ x: 0, z: -1 }, true);
    for (let i = 1; i <= 80; i++) audio.movement({ x: (9 * i) / 80, z: -1 }, true);
    const heard = play.mock.calls.map(([effect]) => effect);
    expect(heard).toHaveLength(6);
    expect(heard.slice(0, 4)).toEqual(Array(4).fill('step'));
    expect(heard.at(-1)).toBe('step-sand');
    // Indoors every stride is on stone.
    play.mockClear();
    audio.update({ ...newGame(), region: 'bakehouse' });
    audio.movement({ x: -2, z: 0 }, false);
    for (let i = 1; i <= 40; i++) audio.movement({ x: -2 + (4 * i) / 40, z: 0 }, true);
    expect(play.mock.calls.map(([effect]) => effect)).toEqual(Array(3).fill('step-stone'));
  });
});
