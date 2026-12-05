import type { ScoreNote, Soundscape } from '../../audio/types';

const call = (pitch: number, beat: number, duration: number, velocity: number, glide = 0) =>
  ({ instrument: 'flute', pitch, beat, duration, velocity, pan: 0, glide }) as const;

/**
 * Birds heard now and then over the wind, as the classic games' countryside has them: a few
 * notes from somewhere off to one side, then quiet for a while. Synthesized like the
 * animals' voices, as whistles that slide in pitch, with no recordings. Offsets and lengths
 * are seconds. These are birds of Galilee's fields and gardens.
 */
export const BIRD_SONGS: Readonly<Record<string, readonly ScoreNote[]>> = {
  // A bulbul: a quick bubbling phrase, up and down and up again.
  bulbul: [call(84, 0, 0.08, 0.32, 2), call(88, 0.1, 0.07, 0.3, -1), call(86, 0.19, 0.12, 0.34, 3)],
  // A crested lark: a clear whistle that falls away at its end.
  lark: [call(91, 0, 0.12, 0.26, -2), call(93, 0.15, 0.08, 0.24), call(89, 0.26, 0.22, 0.26, -3)],
  // A sparrow: three short cheeps.
  sparrow: [call(93, 0, 0.05, 0.2, 3), call(94, 0.13, 0.05, 0.2, 3), call(93, 0.27, 0.05, 0.18, 3)],
  // A turtle dove, low and soft: coo, coo-oo, each sliding down.
  dove: [call(64, 0, 0.26, 0.3, -1), call(65, 0.42, 0.18, 0.28, -1), call(64, 0.62, 0.34, 0.3, -2)],
};
export type BirdSong = keyof typeof BIRD_SONGS;
const SONGS = Object.keys(BIRD_SONGS);

/**
 * How often birds are heard in each soundscape, as songs a minute on average. Open country
 * has the most and the lanes a few; none sing indoors, at the oven, out on the water or in
 * the storm, and the shores have the gulls.
 */
export const BIRDS_A_MINUTE: Readonly<Partial<Record<Soundscape, number>>> = {
  country: 5,
  village: 2.5,
};
/** How far to either side a bird may be heard, of the whole way. */
export const BIRD_PAN = 0.75;

/** A small seeded hash: the same journey hears the same birds at the same moments. */
function unit(seed: number, n: number, k: number): number {
  let h =
    Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(n + 1, 0xc2b2ae35) ^ (k * 0x27d4eb2f);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

export interface HeardBird {
  /** Seconds after the last song (or after arriving, for the first) that this one begins. */
  wait: number;
  song: BirdSong;
  notes: ScoreNote[];
}

/**
 * The `n`th bird heard in a soundscape, counted from 0 on arriving there, or nothing where no
 * birds sing. The waits are spread from half to one and a half times the average, so songs
 * neither tick like a clock nor bunch together; the doves keep to the country.
 */
export function birdsong(soundscape: Soundscape, n: number, seed = 0): HeardBird | undefined {
  const rate = BIRDS_A_MINUTE[soundscape];
  if (!rate || !Number.isFinite(n) || n < 0) return undefined;
  const wait = (60 / rate) * (0.5 + unit(seed, n, 1));
  const choices = soundscape === 'country' ? SONGS : SONGS.filter((s) => s !== 'dove');
  const song = choices[Math.floor(unit(seed, n, 2) * choices.length)] as BirdSong;
  const pan = (unit(seed, n, 3) * 2 - 1) * BIRD_PAN;
  // Some are near and some further off.
  const level = 0.55 + unit(seed, n, 4) * 0.45;
  return {
    wait,
    song,
    notes: BIRD_SONGS[song]!.map((note) => ({ ...note, pan, velocity: note.velocity * level })),
  };
}
