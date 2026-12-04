import type { ScoreNote, SoundEffect } from '../../audio/types';
const tone = (
  pitch: number,
  beat = 0,
  duration = 0.12,
  instrument: ScoreNote['instrument'] = 'lute',
  velocity = 0.4,
): ScoreNote => ({ pitch, beat, duration, instrument, velocity, pan: 0 });
/** Durations and offsets are seconds for effects (one beat per second). */
export const soundEffects: Record<SoundEffect, readonly ScoreNote[]> = {
  // Footsteps, by what they land on: the worn earth of a path (and anything not listed), a
  // soft brush through grass, a longer scrunch in sand, a crisp tap on a stone floor and a
  // hollow knock on a jetty's planks. The shaker is noise, so they differ in length and level.
  step: [tone(43, 0, 0.055, 'drum', 0.18), tone(63, 0.012, 0.045, 'shaker', 0.18)],
  'step-grass': [tone(40, 0, 0.045, 'drum', 0.1), tone(63, 0.008, 0.09, 'shaker', 0.13)],
  'step-sand': [tone(38, 0, 0.05, 'drum', 0.1), tone(63, 0.01, 0.13, 'shaker', 0.16)],
  'step-stone': [tone(55, 0, 0.032, 'drum', 0.15), tone(63, 0.004, 0.022, 'shaker', 0.07)],
  'step-wood': [tone(47, 0, 0.08, 'drum', 0.15), tone(52, 0.014, 0.05, 'drum', 0.07)],
  oar: [tone(48, 0, 0.13, 'drum', 0.12), tone(60, 0.06, 0.4, 'shaker', 0.32)],
  pickup: [tone(67, 0, 0.08), tone(74, 0.075, 0.14)],
  place: [tone(48, 0, 0.1, 'drum', 0.3), tone(55, 0.04, 0.08, 'lute', 0.22)],
  repair: [
    tone(59, 0, 0.07, 'drum', 0.28),
    tone(64, 0.14, 0.08, 'drum', 0.23),
    tone(71, 0.25, 0.1, 'lute', 0.24),
  ],
  water: [
    tone(72, 0, 0.12, 'harp', 0.24),
    tone(79, 0.12, 0.2, 'harp', 0.2),
    tone(74, 0.26, 0.22, 'harp', 0.22),
  ],
  page: [tone(70, 0, 0.075, 'shaker', 0.23)],
  discovery: [
    tone(74, 0, 0.25, 'dulcimer'),
    tone(81, 0.16, 0.3, 'dulcimer'),
    tone(83, 0.33, 0.5, 'harp'),
  ],
  complete: [
    tone(62, 0, 0.6, 'harp'),
    tone(69, 0.16, 0.5, 'harp'),
    tone(74, 0.32, 0.55, 'dulcimer'),
    tone(78, 0.49, 0.65, 'dulcimer'),
    tone(81, 0.7, 0.9, 'harp'),
  ],
  // A completed story: a short, bright call over a held chord, as classic quest jingles are.
  fanfare: [
    tone(38, 0, 0.4, 'bass', 0.32),
    tone(50, 0, 0.12, 'drum', 0.3),
    tone(62, 0, 0.12, 'reed', 0.34),
    tone(62, 0.15, 0.12, 'reed', 0.3),
    tone(62, 0.3, 0.12, 'reed', 0.32),
    tone(69, 0.45, 0.34, 'reed', 0.38),
    tone(50, 0.45, 0.1, 'drum', 0.24),
    tone(66, 0.85, 0.14, 'reed', 0.32),
    tone(69, 1, 0.14, 'reed', 0.34),
    tone(38, 1.2, 1.1, 'bass', 0.3),
    tone(50, 1.2, 1.1, 'strings', 0.22),
    tone(54, 1.2, 1.1, 'strings', 0.2),
    tone(57, 1.2, 1.1, 'strings', 0.2),
    tone(50, 1.2, 0.14, 'drum', 0.3),
    tone(74, 1.2, 0.95, 'reed', 0.4),
    tone(86, 1.25, 0.9, 'harp', 0.18),
  ],
  travel: [tone(62, 0, 0.22, 'lute', 0.22), tone(69, 0.13, 0.32, 'harp', 0.25)],
  // A wooden door on its pins: a short dry creak as it swings, rising and catching as it goes,
  // then the knock of the leaf against its frame.
  door: [
    { ...tone(50, 0, 0.3, 'rasp', 0.12), glide: 5, shake: [26, 45, 0.55] },
    tone(45, 0.33, 0.1, 'drum', 0.3),
    tone(52, 0.345, 0.06, 'drum', 0.12),
  ],
  // A short, soft wooden tick for interface tabs and menus.
  click: [tone(76, 0, 0.03, 'shaker', 0.12), tone(52, 0, 0.04, 'drum', 0.08)],
};
