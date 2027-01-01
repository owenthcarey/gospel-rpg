/** Scores use quarter-note beats and MIDI pitches (middle C = 60). */
export type Instrument =
  'flute' | 'reed' | 'rasp' | 'lute' | 'harp' | 'dulcimer' | 'strings' | 'bass' | 'drum' | 'shaker';
export interface ScoreNote {
  beat: number;
  duration: number;
  pitch: number;
  velocity: number;
  instrument: Instrument;
  pan: number;
  /** A voice, not a tune: semitones the pitch slides by the note's end. */
  glide?: number;
  /** A shake in the throat: times a second, cents of pitch either way, share of loudness. */
  shake?: readonly [rate: number, cents: number, depth: number];
}
export interface MusicTrack {
  id: string;
  title: string;
  description: string;
  bpm: number;
  beatsPerBar: number;
  bars: number;
  notes: readonly ScoreNote[];
}
export type SoundEffect =
  | 'step'
  | 'step-grass'
  | 'step-sand'
  | 'step-stone'
  | 'step-wood'
  | 'oar'
  | 'pickup'
  | 'place'
  | 'repair'
  | 'water'
  | 'page'
  | 'discovery'
  | 'complete'
  | 'fanfare'
  | 'travel'
  | 'door'
  | 'click';
export type Soundscape = 'shore' | 'village' | 'room' | 'hearth' | 'country' | 'lake' | 'storm';
/**
 * When a Gospel scene times its soundscape to its picture: seconds before the change begins, and
 * the seconds over which it settles.
 */
export interface AmbienceTiming {
  after: number;
  over: number;
}
