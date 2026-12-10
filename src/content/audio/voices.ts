import type { ScoreNote } from '../../audio/types';

const cry = (
  instrument: ScoreNote['instrument'],
  pitch: number,
  beat: number,
  duration: number,
  velocity: number,
  glide = 0,
  shake?: ScoreNote['shake'],
): ScoreNote => ({ instrument, pitch, beat, duration, velocity, pan: 0, glide, shake });

/**
 * What each animal's word sounds like, by the word itself, so nothing can be shown over an
 * animal's head without a voice to go with it. Synthesized as the classic games' own animal
 * sounds were: a slide of pitch and a shake in the throat, no recordings. Offsets and
 * lengths are seconds.
 */
export const animalVoices: Readonly<Record<string, readonly ScoreNote[]>> = {
  // A sheep: low, long and shaking all the way through.
  'Baa!': [cry('reed', 62, 0, 0.62, 0.5, -1.5, [9, 35, 0.7])],
  // A goat: higher, shorter and quicker in the throat.
  'Maa!': [cry('reed', 67, 0, 0.42, 0.45, -1, [12, 45, 0.6])],
  // A donkey: a squeal drawn in, then the long bray let out.
  'Hee-haw!': [
    cry('rasp', 71, 0, 0.26, 0.36, 4),
    cry('rasp', 52, 0.3, 0.52, 0.5, -3, [18, 20, 0.35]),
  ],
  // A donkey content under a hand: one low breath out through the nose, with no voice in it.
  'Hrrmf.': [cry('rasp', 43, 0, 0.34, 0.32, -2, [20, 0, 0.5])],
  'Cluck.': [cry('reed', 69, 0, 0.05, 0.5, -7)],
  'Cluck cluck.': [cry('reed', 69, 0, 0.05, 0.5, -7), cry('reed', 70, 0.17, 0.05, 0.46, -7)],
  // A hen put to flight: up in a hurry, then a squawk that falls away.
  'Bwark!': [cry('rasp', 70, 0, 0.1, 0.4, 6), cry('rasp', 76, 0.1, 0.26, 0.45, -5, [22, 30, 0.4])],
  'Quack!': [cry('rasp', 64, 0, 0.14, 0.45, -4), cry('rasp', 63, 0.21, 0.16, 0.38, -4)],
  // A thump in the chest under a short bark.
  'Woof!': [cry('drum', 45, 0, 0.11, 0.2), cry('rasp', 50, 0, 0.13, 0.5, -7)],
  // Up on the "me", down and away on the "ow".
  'Meow.': [cry('reed', 72, 0, 0.16, 0.34, 5), cry('reed', 77, 0.15, 0.42, 0.38, -8)],
  // Too low and too even to be a note: a rumble that shakes from quiet to loud.
  'Purr.': [cry('rasp', 40, 0, 1.1, 0.4, 0, [24, 0, 0.9])],
};

/** How far to either side a voice may be set, of the whole way. */
export const VOICE_PAN = 0.6;

/**
 * The notes for one call as it is heard: quieter from further off, and set to the side the
 * animal is on. `level` is from 0 to 1; `across` is from 0 at the left edge of the view to 1
 * at the right. Nothing for a word no animal owns, or one too faint to hear.
 */
export function voiceNotes(text: string, level = 1, across = 0.5): ScoreNote[] {
  const loud = Number.isFinite(level) ? Math.max(0, Math.min(1, level)) : 0;
  if (loud === 0) return [];
  const side = Number.isFinite(across) ? Math.max(0, Math.min(1, across)) : 0.5;
  return (animalVoices[text] ?? []).map((note) => ({
    ...note,
    velocity: note.velocity * loud,
    pan: (side * 2 - 1) * VOICE_PAN,
  }));
}
