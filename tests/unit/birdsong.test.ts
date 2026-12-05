import { describe, expect, it } from 'vitest';
import { BIRDS_A_MINUTE, BIRD_PAN, BIRD_SONGS, birdsong } from '../../src/content/audio/birdsong';
import { animalVoices } from '../../src/content/audio/voices';
import { regionAudio } from '../../src/content/audio/cues';
import { GameAudio } from '../../src/scene/audio';
import { newGame, DEFAULT_SETTINGS } from '../../src/game/types';
import type { Soundscape } from '../../src/audio/types';

const SOUNDSCAPES: Soundscape[] = [
  'shore',
  'village',
  'room',
  'hearth',
  'country',
  'lake',
  'storm',
];

describe('birds over the wind', () => {
  it('are short, high, quiet whistles, softer than any animal close by', () => {
    const loudest = Math.max(
      ...Object.values(animalVoices).flatMap((notes) => notes.map((n) => n.velocity)),
    );
    for (const [song, notes] of Object.entries(BIRD_SONGS)) {
      expect(notes.length, song).toBeGreaterThanOrEqual(3);
      const end = Math.max(...notes.map((n) => n.beat + n.duration));
      expect(end, song).toBeLessThan(1.2);
      for (const note of notes) {
        expect(note.instrument).toBe('flute');
        expect(note.velocity).toBeLessThan(loudest);
        // A dove coos low; every other bird sings above the top of the scores' range.
        expect(note.pitch).toBeGreaterThanOrEqual(song === 'dove' ? 60 : 84);
      }
    }
  });

  it('sing in the country and the lanes and nowhere else', () => {
    const singing = SOUNDSCAPES.filter((s) => birdsong(s, 0) !== undefined);
    expect(singing.sort()).toEqual(['country', 'village']);
    expect(BIRDS_A_MINUTE.country!).toBeGreaterThan(BIRDS_A_MINUTE.village!);
    // Which places those are: the road, the farm and Nain, and Capernaum's lanes.
    const places = Object.entries(regionAudio)
      .filter(([, cue]) => cue.ambience === 'country' || cue.ambience === 'village')
      .map(([region]) => region);
    expect(places).toEqual(
      expect.arrayContaining(['galilean-road', 'roadside-farm', 'nain-gate', 'capernaum-lanes']),
    );
    for (const quiet of ['bakehouse', 'gathering-house', 'galilee-water', 'sheltered-cove'])
      expect(places).not.toContain(quiet);
  });

  it('come at uneven waits around their rate, from either side, of every kind', () => {
    for (const soundscape of ['country', 'village'] as const) {
      const birds = Array.from({ length: 400 }, (_, n) => birdsong(soundscape, n, 7)!);
      const average = birds.reduce((sum, b) => sum + b.wait, 0) / birds.length;
      expect(average).toBeCloseTo(60 / BIRDS_A_MINUTE[soundscape]!, -0.5);
      const waits = birds.map((b) => b.wait);
      expect(Math.min(...waits)).toBeGreaterThanOrEqual((60 / BIRDS_A_MINUTE[soundscape]!) * 0.5);
      expect(Math.max(...waits)).toBeLessThanOrEqual((60 / BIRDS_A_MINUTE[soundscape]!) * 1.5);
      expect(new Set(waits.map((w) => w.toFixed(2))).size).toBeGreaterThan(300);
      const pans = birds.map((b) => b.notes[0]!.pan);
      expect(Math.min(...pans)).toBeLessThan(-BIRD_PAN / 2);
      expect(Math.max(...pans)).toBeGreaterThan(BIRD_PAN / 2);
      for (const b of birds)
        for (const note of b.notes) expect(Math.abs(note.pan)).toBeLessThanOrEqual(BIRD_PAN);
      // Every kind is heard, and the doves only in open country.
      const kinds = new Set(birds.map((b) => b.song));
      expect(kinds.has('dove')).toBe(soundscape === 'country');
      expect(kinds.size).toBe(soundscape === 'country' ? 4 : 3);
    }
    // The same journey hears the same birds; another hears others.
    expect(birdsong('country', 3, 7)).toEqual(birdsong('country', 3, 7));
    expect(birdsong('country', 3, 8)).not.toEqual(birdsong('country', 3, 7));
    expect(birdsong('country', -1)).toBeUndefined();
    expect(birdsong('country', Number.NaN)).toBeUndefined();
  });

  it('are scheduled by the game a while after arriving, then one at a time at their waits', () => {
    const audio = new GameAudio();
    audio.set({ ...DEFAULT_SETTINGS });
    audio.update({ ...newGame(), region: 'galilean-road' });
    // The first call only sets when the first bird will sing.
    expect(audio.birdsAt(100)).toBeUndefined();
    const heard: number[] = [];
    for (let t = 100; t < 100 + 600; t += 0.05) if (audio.birdsAt(t)) heard.push(t);
    // About five a minute for ten minutes.
    expect(heard.length).toBeGreaterThan(35);
    expect(heard.length).toBeLessThan(65);
    expect(heard[0]! - 100).toBeGreaterThanOrEqual(6 - 0.05);
    for (let i = 1; i < heard.length; i++)
      expect(heard[i]! - heard[i - 1]!).toBeGreaterThanOrEqual(6 - 0.06);
  });

  it('fall silent indoors, with the ambience turned off, and start over in a new place', () => {
    const audio = new GameAudio();
    audio.set({ ...DEFAULT_SETTINGS });
    audio.update({ ...newGame(), region: 'bakehouse' });
    for (let t = 0; t < 120; t += 0.05) expect(audio.birdsAt(t)).toBeUndefined();
    audio.update({ ...newGame(), region: 'roadside-farm' });
    let first: number | undefined;
    for (let t = 120; t < 200 && first === undefined; t += 0.05) if (audio.birdsAt(t)) first = t;
    expect(first).toBeDefined();
    audio.set({ ...DEFAULT_SETTINGS, ambienceVolume: 0 });
    for (let t = 200; t < 400; t += 0.05) expect(audio.birdsAt(t)).toBeUndefined();
  });
});
