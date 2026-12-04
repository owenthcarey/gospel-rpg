import { describe, expect, it } from 'vitest';
import { animalVoices, voiceNotes, VOICE_PAN } from '../../src/content/audio/voices';
import { soundEffects } from '../../src/content/audio/effects';
import { CREATURE_CALLS } from '../../src/content/wildlife';
import { CALL, begunCalls, callLevel } from '../../src/game/wildlife';

const words = [
  ...new Set(
    Object.values(CREATURE_CALLS).flatMap((voice) => [
      ...voice.calls,
      ...(voice.alarm ? [voice.alarm] : []),
      ...(voice.answer ? [voice.answer] : []),
    ]),
  ),
];
const end = (notes: readonly { beat: number; duration: number }[]) =>
  Math.max(...notes.map((note) => note.beat + note.duration));
const top = (notes: readonly { pitch: number; glide?: number }[]) =>
  Math.max(...notes.map((note) => note.pitch + Math.max(0, note.glide ?? 0)));

describe('Every word over an animal has a voice', () => {
  it('gives each word any animal says a sound, and keeps none nobody says', () => {
    expect(words.length).toBeGreaterThanOrEqual(10);
    expect(Object.keys(animalVoices).sort()).toEqual([...words].sort());
    for (const word of words) expect(animalVoices[word]!.length, word).toBeGreaterThan(0);
  });

  it('begins at once and is over before its word comes down', () => {
    for (const [word, notes] of Object.entries(animalVoices)) {
      expect(Math.min(...notes.map((note) => note.beat)), word).toBe(0);
      expect(end(notes), word).toBeLessThan(CALL.lasts / 2);
      for (const note of notes) {
        expect(note.duration, word).toBeGreaterThan(0);
        expect(note.pitch, word).toBeGreaterThanOrEqual(36);
        expect(note.pitch + (note.glide ?? 0), word).toBeLessThanOrEqual(84);
      }
    }
  });

  it('is no louder than the footsteps and chimes it is heard among', () => {
    const loudest = Math.max(
      ...Object.values(soundEffects).flatMap((notes) => notes.map((note) => note.velocity)),
    );
    for (const [word, notes] of Object.entries(animalVoices))
      for (const note of notes) {
        expect(note.velocity, word).toBeGreaterThan(0);
        expect(note.velocity, word).toBeLessThanOrEqual(Math.min(0.5, loudest + 0.1));
      }
  });

  it('is a cry and not a tune: every pitched note slides or shakes', () => {
    for (const [word, notes] of Object.entries(animalVoices))
      for (const note of notes.filter((n) => n.instrument !== 'drum' && n.instrument !== 'shaker'))
        expect(Boolean(note.glide) || Boolean(note.shake), word).toBe(true);
  });

  it('tells the animals apart', () => {
    const shapes = Object.values(animalVoices).map((notes) => JSON.stringify(notes));
    expect(new Set(shapes).size).toBe(shapes.length);
    // A goat is higher and shorter than a sheep; both shake all the way through.
    expect(animalVoices['Maa!']![0]!.pitch).toBeGreaterThan(animalVoices['Baa!']![0]!.pitch);
    expect(end(animalVoices['Maa!']!)).toBeLessThan(end(animalVoices['Baa!']!));
    expect(animalVoices['Baa!']![0]!.shake![2]).toBeGreaterThan(0.5);
    // A donkey's "haw" is far below its "hee", and longer.
    const [hee, haw] = animalVoices['Hee-haw!']!;
    expect(hee!.pitch - haw!.pitch).toBeGreaterThan(12);
    expect(haw!.duration).toBeGreaterThan(hee!.duration);
    expect(haw!.beat).toBeGreaterThanOrEqual(hee!.beat + hee!.duration);
    // A hen in flight is higher and longer than a hen at ease, and two clucks are two.
    expect(top(animalVoices['Bwark!']!)).toBeGreaterThan(top(animalVoices['Cluck.']!));
    expect(end(animalVoices['Bwark!']!)).toBeGreaterThan(end(animalVoices['Cluck.']!));
    expect(animalVoices['Cluck cluck.']).toHaveLength(2);
    // A cat goes up and then down, and purrs lower than anything else speaks.
    const [me, ow] = animalVoices['Meow.']!;
    expect(me!.glide).toBeGreaterThan(0);
    expect(ow!.glide).toBeLessThan(0);
    const lowest = Math.min(
      ...Object.entries(animalVoices)
        .filter(([word]) => word !== 'Purr.')
        .flatMap(([, notes]) => notes.filter((n) => n.instrument !== 'drum').map((n) => n.pitch)),
    );
    expect(animalVoices['Purr.']![0]!.pitch).toBeLessThan(lowest);
  });
});

describe('A voice is heard from where its animal is', () => {
  it('is quieter from further off and silent at the edge of earshot', () => {
    expect(callLevel(0)).toBe(1);
    expect(callLevel(CALL.range)).toBe(0);
    expect(callLevel(CALL.range + 5)).toBe(0);
    let last = 1;
    for (let far = 0.5; far < CALL.range; far += 0.5) {
      expect(callLevel(far)).toBeLessThan(last);
      // Still plainly heard just inside the range: the word is on screen.
      expect(callLevel(far)).toBeGreaterThan(0.3);
      last = callLevel(far);
    }
  });

  it('scales every note by nearness and sets it to the side the animal is on', () => {
    const near = voiceNotes('Hee-haw!', 1, 0.5);
    expect(near).toEqual(animalVoices['Hee-haw!']!.map((note) => ({ ...note, pan: 0 })));
    const far = voiceNotes('Hee-haw!', 0.5, 0);
    far.forEach((note, i) => {
      expect(note.velocity).toBeCloseTo(near[i]!.velocity / 2);
      expect(note.pan).toBe(-VOICE_PAN);
    });
    expect(voiceNotes('Baa!', 1, 1)[0]!.pan).toBe(VOICE_PAN);
    expect(voiceNotes('Baa!', 1, 0.75)[0]!.pan).toBeCloseTo(VOICE_PAN / 2);
    // The table itself is never changed.
    expect(animalVoices['Baa!']![0]!.pan).toBe(0);
  });

  it('keeps within its bounds whatever it is handed', () => {
    expect(voiceNotes('Baa!', 7, 3)[0]).toMatchObject({
      velocity: animalVoices['Baa!']![0]!.velocity,
      pan: VOICE_PAN,
    });
    expect(voiceNotes('Baa!', 1, -2)[0]!.pan).toBe(-VOICE_PAN);
    expect(voiceNotes('Baa!', 1, Number.NaN)[0]!.pan).toBe(0);
    expect(voiceNotes('Baa!', 0)).toEqual([]);
    expect(voiceNotes('Baa!', -1)).toEqual([]);
    expect(voiceNotes('Baa!', Number.NaN)).toEqual([]);
    expect(voiceNotes('Moo!')).toEqual([]);
  });
});

describe('A word is given voice once, as it goes up', () => {
  it('sounds a word when it appears and not again while it stays', () => {
    const before = new Map<string, string>();
    const baa = { id: 'ewe', text: 'Baa!' };
    expect(begunCalls(before, [baa])).toEqual([baa]);
    for (let frame = 0; frame < 120; frame++) expect(begunCalls(before, [baa])).toEqual([]);
    expect([...before]).toEqual([['ewe', 'Baa!']]);
  });

  it('sounds it again once it has come down and gone up anew', () => {
    const before = new Map<string, string>();
    const baa = { id: 'ewe', text: 'Baa!' };
    begunCalls(before, [baa]);
    expect(begunCalls(before, [])).toEqual([]);
    expect(before.size).toBe(0);
    expect(begunCalls(before, [baa])).toEqual([baa]);
  });

  it('sounds a second animal joining in, and a changed word, without repeating the first', () => {
    const before = new Map<string, string>();
    const hen = { id: 'hen', text: 'Cluck.' };
    const cat = { id: 'cat', text: 'Meow.' };
    expect(begunCalls(before, [hen])).toEqual([hen]);
    expect(begunCalls(before, [hen, cat])).toEqual([cat]);
    // The hen takes fright while its cluck is still up; the petted cat answers.
    const fright = { id: 'hen', text: 'Bwark!' };
    const purr = { id: 'cat', text: 'Purr.' };
    expect(begunCalls(before, [fright, cat])).toEqual([fright]);
    expect(begunCalls(before, [fright, purr])).toEqual([purr]);
    expect(begunCalls(before, [fright, purr])).toEqual([]);
  });
});
