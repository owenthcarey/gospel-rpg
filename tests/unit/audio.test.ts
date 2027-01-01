import { describe, expect, it } from 'vitest';
import { musicTracks } from '../../src/content/audio/music';
import { cueForState, regionAudio } from '../../src/content/audio/cues';
import { REGION_IDS } from '../../src/game/campaign/types';
import { newGame, DEFAULT_SETTINGS, type GameEvent } from '../../src/game/types';
import { parseSettings } from '../../src/persistence/schema';
import { arrange, midi, type Composition } from '../../src/content/audio/score';
import { feedbackForEvent, motionSound } from '../../src/content/audio/feedback';
import { soundEffects } from '../../src/content/audio/effects';
import { actionMotion, worldActions } from '../../src/content/campaign/actions';
import { galileeActions } from '../../src/content/galilee/actions';
import { AmbiencePlayer } from '../../src/audio/ambience';
import { STORM_TIMING } from '../../src/content/lake/storm-timing';

describe('original soundtrack', () => {
  it('ships complete, distinct, playable arrangements with no notes beyond the loop', () => {
    const tracks = Object.values(musicTracks);
    expect(tracks).toHaveLength(9);
    expect(new Set(tracks.map((track) => JSON.stringify(track.notes))).size).toBe(9);
    for (const track of tracks) {
      expect(track.bars).toBe(40);
      expect((track.bars * track.beatsPerBar * 60) / track.bpm).toBeGreaterThan(75);
      expect(new Set(track.notes.map((note) => note.instrument)).size).toBeGreaterThanOrEqual(4);
      for (const [index, note] of track.notes.entries()) {
        expect(note.beat).toBeGreaterThanOrEqual(index ? track.notes[index - 1]!.beat : 0);
        expect(note.beat).toBeLessThan(track.bars * track.beatsPerBar);
        expect(note.pitch).toBeGreaterThanOrEqual(24);
        expect(note.pitch).toBeLessThanOrEqual(96);
        expect(note.velocity).toBeGreaterThan(0);
        expect(note.velocity).toBeLessThanOrEqual(1);
        expect(note.duration).toBeGreaterThan(0);
      }
    }
  });
  it('rejects broken authoring instead of silently drifting out of meter', () => {
    expect(midi('C4')).toBe(60);
    expect(midi('Bb3')).toBe(58);
    expect(() => midi('H5')).toThrow('Invalid score pitch');
    const theme = { chords: Array(8).fill('C3 E3 G3 B3'), melody: Array(8).fill('C5/3') };
    expect(() =>
      arrange({
        id: 'bad',
        title: 'Bad',
        description: '',
        bpm: 80,
        meter: 4,
        lead: 'flute',
        pluck: 'harp',
        character: 'flowing',
        a: theme,
        b: theme,
      } as Composition),
    ).toThrow('expected 4 beats');
  });
});

describe('music direction', () => {
  it('explicitly covers every region', () => {
    expect(Object.keys(regionAudio).sort()).toEqual([...REGION_IDS].sort());
    for (const region of REGION_IDS) {
      const cue = cueForState({ ...newGame(), region });
      expect(musicTracks[cue.track]).toBeDefined();
    }
  });
  it('resolves tension at the command, and replay follows its own checkpoint', () => {
    const state = newGame();
    state.region = 'storm-account';
    state.lake.chapter.checkpoint = 'storm';
    expect(cueForState(state)).toMatchObject({ track: 'gathering-wind', ambience: 'storm' });
    state.lake.chapter.checkpoint = 'command';
    expect(cueForState(state)).toMatchObject({ track: 'a-great-calm', ambience: 'lake' });
    state.region = 'capernaum';
    state.connection.replay = { account: 'storm', checkpoint: 'waking' };
    const before = structuredClone(state);
    expect(cueForState(state).track).toBe('gathering-wind');
    expect(state).toEqual(before);
    state.connection.replay = null;
    expect(cueForState(state).track).toBe('first-light');
  });
  /** Mark 4:37–39: the wind is heard to rise with the squall and to cease at his word, not before. */
  it('times the storm account’s wind to its picture', () => {
    const state = newGame();
    state.region = 'storm-account';
    state.lake.chapter.checkpoint = 'storm';
    expect(cueForState(state).ambienceTiming).toEqual({ after: 0, over: STORM_TIMING.squall });
    state.lake.chapter.checkpoint = 'command';
    expect(cueForState(state).ambienceTiming).toEqual({
      after: STORM_TIMING.rise,
      over: STORM_TIMING.calm,
    });
    // The soundscape holds until then, and has all but settled when the picture has.
    const calls: { value: number; start: number; constant: number }[] = [];
    const cancelled: number[] = [];
    const param = () => ({
      value: 0,
      setTargetAtTime: (value: number, start: number, constant: number) =>
        calls.push({ value, start, constant }),
      cancelScheduledValues: (time: number) => cancelled.push(time),
    });
    const node = () => ({
      frequency: param(),
      gain: param(),
      connect: (next: unknown) => next,
      start: () => undefined,
    });
    const context = {
      currentTime: 10,
      sampleRate: 8000,
      createBuffer: (_: number, length: number) => ({
        getChannelData: () => new Float32Array(length),
      }),
      createBufferSource: () => ({ ...node(), loop: false, buffer: null }),
      createBiquadFilter: () => ({ ...node(), type: '' }),
      createGain: node,
      createOscillator: node,
    } as unknown as AudioContext;
    const player = new AmbiencePlayer(context, node() as unknown as AudioNode);
    player.select('lake', cueForState(state).ambienceTiming);
    expect(calls).toHaveLength(5);
    for (const call of calls) {
      expect(call.start).toBeCloseTo(10 + STORM_TIMING.rise);
      expect(Math.exp(-STORM_TIMING.calm / call.constant)).toBeLessThan(0.06);
    }
    expect(cancelled.every((time) => time === 10)).toBe(true);
    // Elsewhere a soundscape changes at once, over about two seconds.
    calls.length = 0;
    player.select('village');
    for (const call of calls) {
      expect(call.start).toBe(10);
      expect(call.constant).toBeCloseTo(0.65);
    }
  });
  it('keeps restored Nain hopeful through its final scene', () => {
    const state = newGame();
    state.region = 'nain-account';
    state.road.chapter.checkpoint = 'procession';
    expect(cueForState(state).track).toBe('at-the-gate');
    for (const checkpoint of ['restored', 'wonder'] as const) {
      state.road.chapter.checkpoint = checkpoint;
      expect(cueForState(state).track).toBe('a-great-calm');
    }
  });
  it('uses distinct feedback for objects, memories, and scene controls', () => {
    expect(feedbackForEvent({ type: 'collect', item: 'bread' })).toBe('pickup');
    // A house's door creaks and knocks shut, both ways; the road and the lake keep the chime.
    for (const gateway of ['to-house', 'house-exit', 'to-bakehouse', 'bakehouse-exit'])
      expect(feedbackForEvent({ type: 'journey', gateway }), gateway).toBe('door');
    for (const gateway of ['to-lanes', 'to-shore'])
      expect(feedbackForEvent({ type: 'journey', gateway }), gateway).toBe('travel');
    expect(feedbackForEvent({ type: 'discover', id: 'shore' })).toBe('discovery');
    expect(feedbackForEvent({ type: 'storm-next', checkpoint: 'calm' })).toBe('page');
    expect(feedbackForEvent({ type: 'reflect', id: 'trust' })).toBe('complete');
    expect(feedbackForEvent({ type: 'track-story', story: 'main' })).toBeUndefined();
  });

  it('splashes only where there is water, and knocks where a dry thing is moved or tried', () => {
    expect(motionSound('Use', { type: 'campaign-action', id: 'fill-jug' })).toBe('water');
    expect(motionSound('Use', { type: 'galilee-action', id: 'spring-test' })).toBe('water');
    for (const event of [
      { type: 'galilee-action', id: 'shelter-check-shade' },
      { type: 'galilee-action', id: 'shelter-check-breeze' },
      { type: 'harbor-action', id: 'cargo-nets' },
      { type: 'harbor-action', id: 'cargo-jars' },
      { type: 'harbor-action', id: 'test' },
      { type: 'episode-action', id: 'join-gathering' },
    ] as GameEvent[])
      expect(motionSound('Use', event), JSON.stringify(event)).toBe('place');
    expect(motionSound('PickUp')).toBe('pickup');
    expect(motionSound('SitDown')).toBe('place');
    expect(motionSound('Repair')).toBe('repair');
    // Every authored reach of the hand is one of these: a new one should choose its own sound.
    const reaches = [
      ...worldActions.filter((action) => actionMotion(action) === 'Use'),
      ...galileeActions.filter((action) => action.motion === 'Use'),
    ].map((action) => action.id);
    expect(reaches.sort()).toEqual([
      'fill-jug',
      'shelter-check-breeze',
      'shelter-check-shade',
      'spring-test',
    ]);
  });
  it('chimes for whatever is noted, in every story alike', () => {
    const noted = [
      ...['life-clue-water', 'life-clue-cloth', 'life-identify'],
      ...['after-ruth', 'after-hannah', 'after-house'],
    ].map((id) => ({ type: 'campaign-action', id }));
    for (const event of [
      ...noted,
      { type: 'episode-action', id: 'talk-miriam' },
      { type: 'episode-action', id: 'talk-ezra' },
      { type: 'galilee-action', id: 'spring-note-source' },
      { type: 'galilee-action', id: 'spring-note-basins' },
      { type: 'harbor-action', id: 'observe-water' },
      { type: 'road-evidence', id: 'spring' },
      { type: 'road-action', id: 'trail-accept' },
      { type: 'road-action', id: 'trail-arrive' },
      { type: 'road-action', id: 'nain-after-gate' },
      { type: 'road-action', id: 'nain-after-courtyard' },
      { type: 'road-action', id: 'nain-after-neighbor' },
      { type: 'lake-action', id: 'accept' },
      { type: 'lake-action', id: 'after-landing' },
    ] as GameEvent[])
      expect(feedbackForEvent(event), JSON.stringify(event)).toBe('discovery');
  });
  it('opens each Gospel account as a page is turned', () => {
    for (const event of [
      { type: 'enter-scene' },
      { type: 'campaign-action', id: 'roof-enter' },
      { type: 'road-action', id: 'nain-enter' },
      { type: 'lake-action', id: 'enter' },
    ] as GameEvent[])
      expect(feedbackForEvent(event), JSON.stringify(event)).toBe('page');
  });

  it('keeps the story fanfare a short jingle, longer and brighter than a memory chime', () => {
    const end = (notes: readonly { beat: number; duration: number }[]) =>
      Math.max(...notes.map((note) => note.beat + note.duration));
    const fanfare = soundEffects.fanfare;
    expect(end(fanfare)).toBeGreaterThan(end(soundEffects.complete));
    // Short enough that the score returns quickly once the scroll unrolls.
    expect(end(fanfare)).toBeLessThanOrEqual(2.3);
    expect(fanfare[0]!.beat).toBe(0);
    for (const note of fanfare) {
      expect(note.velocity).toBeLessThanOrEqual(0.4);
      expect(note.pitch).toBeGreaterThanOrEqual(36);
    }
  });
});

describe('audio preferences', () => {
  it('upgrades older settings while preserving a deliberate mute and master volume', () => {
    expect(parseSettings({ sound: false, volume: 0.2 })).toEqual({
      ...DEFAULT_SETTINGS,
      sound: false,
      volume: 0.2,
    });
    expect(parseSettings(null).sound).toBe(true);
  });
  it('clamps channels independently and rejects non-finite or nonnumeric values', () => {
    expect(parseSettings({ musicVolume: -2, ambienceVolume: 8, effectsVolume: NaN })).toMatchObject(
      { musicVolume: 0, ambienceVolume: 1, effectsVolume: DEFAULT_SETTINGS.effectsVolume },
    );
    expect(parseSettings({ musicVolume: '0.5', ambienceVolume: Infinity })).toMatchObject({
      musicVolume: DEFAULT_SETTINGS.musicVolume,
      ambienceVolume: DEFAULT_SETTINGS.ambienceVolume,
    });
  });
});
