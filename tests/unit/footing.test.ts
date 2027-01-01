import { describe, expect, it, vi } from 'vitest';
import { campaignLayout } from '../../src/content/campaign/layouts';
import { LAKE_BEACH, coastDistance } from '../../src/content/lake/coast';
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
    expect(footingAt('reed-landing', { x: 0, z: -8 })).toBe('wood');
    expect(footingAt('reed-landing', { x: 0, z: -4 })).toBe('earth');
    expect(footingAt('reed-landing', { x: 8, z: 4 })).toBe('grass');
  });

  // The landing's and the cove's beaches sounded of grass, and so did the last of the lanes'
  // cross road, past where its corners stood before it was carried on out of sight.
  it('hears each lake shore’s sand, and a road for as far as it is drawn', () => {
    for (const region of ['reed-landing', 'sheltered-cove'])
      for (let x = -13.5; x <= 13.5; x += 0.5)
        for (let z = -13.5; z <= 13.5; z += 0.5) {
          const p = { x, z },
            heard = footingAt(region, p);
          if (!campaignLayout(region)!.terrain(p) || heard === 'wood' || heard === 'earth')
            continue;
          expect(heard, `${region} ${x},${z}`).toBe(
            coastDistance(region, p)! > -LAKE_BEACH ? 'sand' : 'grass',
          );
        }
    expect(footingAt('sheltered-cove', { x: -13.5, z: -7.5 })).toBe('sand');
    for (const x of [-14, -13, 13, 14])
      expect(footingAt('capernaum-lanes', { x, z: 5 }), `${x}`).toBe('earth');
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

  it('are chosen by the ground under each foot', () => {
    const audio = new GameAudio();
    const play = vi.spyOn(audio, 'play').mockImplementation(() => {});
    // Along Capernaum's cross path and out onto the beach above the water.
    for (const x of [1.3, 2.6, 3.9, 9]) audio.step({ x, z: -1 });
    // Indoors every foot falls on stone, and out on the lake the oars take the water.
    audio.update({ ...newGame(), region: 'bakehouse' });
    audio.step({ x: -1, z: 0 });
    audio.update({ ...newGame(), region: 'galilee-water' });
    audio.step({ x: 0, z: 0 });
    expect(play.mock.calls.map(([effect]) => effect)).toEqual([
      'step',
      'step',
      'step',
      'step-sand',
      'step-stone',
      'oar',
    ]);
  });
});
