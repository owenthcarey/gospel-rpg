import type { GameState, Point, Settings } from '../game/types';
import { DEFAULT_SETTINGS } from '../game/types';
import type { ActionMotion } from '../content/campaign/actions';
import { musicTracks, type TrackId } from '../content/audio/music';
import { isPresenting } from '../game/connection/accounts';
import { cueForState, regionAudio, type AudioCue } from '../content/audio/cues';
import { footingAt, type Footing } from '../content/audio/footing';
import { soundEffects } from '../content/audio/effects';
import { voiceNotes } from '../content/audio/voices';
import { birdsong, type HeardBird } from '../content/audio/birdsong';
import type { SoundEffect } from '../audio/types';
import { Synth, roomImpulse } from '../audio/synth';
import { MusicPlayer } from '../audio/music-player';
import { AmbiencePlayer } from '../audio/ambience';

/** The footstep heard on each kind of ground. */
const FOOTSTEPS: Record<Footing, SoundEffect> = {
  earth: 'step',
  grass: 'step-grass',
  sand: 'step-sand',
  stone: 'step-stone',
  wood: 'step-wood',
};
/** One context and independent buses for the entire journey, across disposable scenes. */
export class GameAudio {
  private context?: AudioContext;
  private master?: GainNode;
  private music?: GainNode;
  private ambience?: GainNode;
  private effects?: GainNode;
  private graph: AudioNode[] = [];
  private player?: MusicPlayer;
  private soundscape?: AmbiencePlayer;
  private synth?: Synth;
  private settings = { ...DEFAULT_SETTINGS };
  private cue: AudioCue = regionAudio.capernaum;
  /** A heard score chosen from the music list; area music resumes when cleared. */
  private manual?: TrackId;
  private presenting = false;
  private playing: TrackId = regionAudio.capernaum.track;
  private timer?: ReturnType<typeof setInterval>;
  private paused = false;
  private disposed = false;
  private reading = false;
  private lastEffect = new Map<SoundEffect, number>();
  private lastVoice = new Map<string, number>();
  private lastPosition?: Point;
  private walked = 0;
  private region = 'capernaum';
  /** Birds heard since arriving in this soundscape, when the next sings, and whose they are. */
  private birdsHeard = 0;
  private nextBird?: number;
  private birdSeed = 0;

  /** Call synchronously from a trusted click/key event, before asynchronous game loading. */
  unlock(): void {
    if (this.disposed || this.paused || !this.settings.sound) return;
    try {
      if (!this.context) this.create();
      this.resume();
    } catch {
      // Optional audio failure must never prevent travel, saving, or reading.
      this.release();
    }
  }
  private create(): void {
    const context = new AudioContext({ latencyHint: 'interactive' });
    this.context = context;
    this.master = context.createGain();
    this.master.gain.value = 0;
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -10;
    limiter.knee.value = 8;
    limiter.ratio.value = 6;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.2;
    this.master.connect(limiter).connect(context.destination);
    this.music = context.createGain();
    this.ambience = context.createGain();
    this.effects = context.createGain();
    this.music.connect(this.master);
    this.ambience.connect(this.master);
    this.effects.connect(this.master);
    const musicInput = context.createGain();
    musicInput.connect(this.music);
    const reverb = context.createConvolver();
    reverb.buffer = roomImpulse(context);
    const wet = context.createGain();
    wet.gain.value = 0.16;
    musicInput.connect(reverb).connect(wet).connect(this.music);
    this.graph = [
      this.master,
      limiter,
      this.music,
      this.ambience,
      this.effects,
      musicInput,
      reverb,
      wet,
    ];
    this.player = new MusicPlayer(context, musicInput);
    this.soundscape = new AmbiencePlayer(context, this.ambience);
    this.synth = new Synth(context);
    this.playing = this.chosenTrack();
    this.player.select(musicTracks[this.playing]);
    this.soundscape.select(this.cue.ambience);
    this.mix();
  }
  set(settings: Settings): void {
    this.settings = { ...settings };
    this.mix();
    if (!settings.sound) this.suspend();
    else if (!this.paused && this.context) this.resume();
  }
  update(state: GameState): void {
    const next = cueForState(state);
    if (this.region !== state.region) {
      this.lastPosition = undefined;
      this.walked = 0;
    }
    this.region = state.region;
    this.presenting = isPresenting(state);
    // A Gospel scene times its sound to its picture; with reduced motion the picture is settled
    // at once, and so is the sound.
    const timing =
      this.presenting && !this.settings.reducedMotion ? next.ambienceTiming : undefined;
    if (this.cue.ambience !== next.ambience) {
      this.soundscape?.select(next.ambience, timing);
      // Arriving somewhere new, its birds begin again after a while, and are not the last
      // place's birds over again.
      this.birdsHeard = 0;
      this.nextBird = undefined;
      this.birdSeed++;
    }
    this.cue = next;
    // A Gospel scene's score changes with its picture, as its soundscape does.
    this.selectMusic(timing?.after ?? 0);
  }
  /** Gospel accounts keep their own scores; elsewhere a chosen score replaces area music. */
  private chosenTrack(): TrackId {
    return this.manual && !this.presenting ? this.manual : this.cue.track;
  }
  private selectMusic(after = 0): void {
    const track = this.chosenTrack();
    if (track === this.playing) return;
    this.playing = track;
    this.player?.select(musicTracks[track], after);
  }
  /** Play a heard score in place of area music, or return to area music with undefined. */
  setManualTrack(track?: TrackId): void {
    this.manual = track;
    this.selectMusic();
  }
  get manualTrack(): TrackId | undefined {
    return this.manual;
  }
  private jingleUntil = 0;
  /** Menus/dialogue gently lower the score, without restarting the composition. */
  duck(reading: boolean): void {
    if (reading === this.reading) return;
    this.reading = reading;
    this.mix();
  }
  private mix(): void {
    if (!this.context) return;
    const now = this.context.currentTime;
    const volume = (value: number) =>
      Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
    this.master?.gain.setTargetAtTime(
      this.settings.sound ? volume(this.settings.volume) : 0,
      now,
      0.06,
    );
    const music = volume(this.settings.musicVolume) * (this.reading ? 0.62 : 1);
    // A jingle sets the score almost aside while it plays, then lets it return.
    if (now < this.jingleUntil) {
      this.music?.gain.setTargetAtTime(music * 0.15, now, 0.08);
      this.music?.gain.setTargetAtTime(music, this.jingleUntil, 0.5);
    } else this.music?.gain.setTargetAtTime(music, now, 0.25);
    this.ambience?.gain.setTargetAtTime(volume(this.settings.ambienceVolume), now, 0.15);
    this.effects?.gain.setTargetAtTime(volume(this.settings.effectsVolume), now, 0.08);
  }
  play(effect: SoundEffect): void {
    const context = this.context;
    if (
      !context ||
      context.state !== 'running' ||
      !this.settings.sound ||
      this.paused ||
      this.disposed ||
      !this.settings.effectsVolume ||
      !this.effects
    )
      return;
    const now = context.currentTime;
    // Every kind of footstep keeps the one stride between them.
    const key: SoundEffect = effect.startsWith('step') ? 'step' : effect;
    const cooldown = key === 'step' ? 0.28 : effect === 'oar' ? 0.85 : 0.12;
    if (now - (this.lastEffect.get(key) ?? -Infinity) < cooldown) return;
    this.lastEffect.set(key, now);
    for (const note of soundEffects[effect])
      this.synth?.note(note, now + note.beat, 1, this.effects);
    if (effect === 'fanfare') {
      this.jingleUntil = now + 2.3;
      this.mix();
    }
  }
  /**
   * An animal's word, as loud as it is near (0 to 1) and to the side it stands on (0 at the
   * left of the view, 1 at the right). The same word is not begun again while it sounds.
   */
  voice(text: string, level = 1, across = 0.5): void {
    const context = this.context;
    if (
      !context ||
      context.state !== 'running' ||
      !this.settings.sound ||
      this.paused ||
      this.disposed ||
      !this.settings.effectsVolume ||
      !this.effects
    )
      return;
    const notes = voiceNotes(text, level, across);
    if (!notes.length) return;
    const now = context.currentTime;
    if (now - (this.lastVoice.get(text) ?? -Infinity) < 0.6) return;
    this.lastVoice.set(text, now);
    for (const note of notes) this.synth?.note(note, now + note.beat, 1, this.effects);
  }
  motion(motion?: ActionMotion): void {
    if (motion)
      this.play(
        (
          {
            PickUp: 'pickup',
            PutDown: 'place',
            Repair: 'repair',
            SitDown: 'place',
            Use: 'water',
          } as const
        )[motion],
      );
  }
  movement(position: Point, enabled: boolean): void {
    const previous = this.lastPosition;
    this.lastPosition = { ...position };
    if (!enabled || !previous) {
      this.walked = 0;
      return;
    }
    const distance = Math.hypot(position.x - previous.x, position.z - previous.z);
    if (distance > 2) {
      this.walked = 0;
      return;
    } // Teleports/load corrections are silent.
    this.walked += distance;
    const afloat = this.region === 'galilee-water';
    const stride = afloat ? 2.4 : 1.3;
    if (this.walked >= stride) {
      // Preserve the remainder so the same walk has the same cadence at every frame rate.
      this.walked %= stride;
      this.play(afloat ? 'oar' : FOOTSTEPS[footingAt(this.region, position)]);
    }
  }
  private suspend(): void {
    clearInterval(this.timer);
    this.timer = undefined;
    void this.context?.suspend().catch(() => {});
  }
  pause(): void {
    this.paused = true;
    this.suspend();
  }
  resume(): void {
    this.paused = false;
    const context = this.context;
    if (this.disposed || !context || !this.settings.sound) return;
    void context
      .resume()
      .then(() => {
        if (this.disposed || this.paused || !this.settings.sound || context !== this.context)
          return;
        this.mix();
        this.player?.tick();
        if (!this.timer)
          this.timer = setInterval(() => {
            if (context.state !== 'running') return;
            this.player?.tick();
            this.sing(this.birdsAt(context.currentTime));
          }, 50);
      })
      .catch(() => {});
  }
  /**
   * The bird to sing at `now` (the audio clock's seconds), if one is due. The first is
   * heard a while after arriving; none sing during a gospel account or with the ambience
   * turned down, and their count starts over when the soundscape changes.
   */
  birdsAt(now: number): HeardBird | undefined {
    if (this.presenting || !this.settings.ambienceVolume) {
      this.nextBird = undefined;
      return undefined;
    }
    const due = birdsong(this.cue.ambience, this.birdsHeard, this.birdSeed);
    if (!due) {
      this.nextBird = undefined;
      return undefined;
    }
    if (this.nextBird === undefined) {
      this.nextBird = now + due.wait;
      return undefined;
    }
    if (now < this.nextBird) return undefined;
    this.birdsHeard++;
    const next = birdsong(this.cue.ambience, this.birdsHeard, this.birdSeed);
    this.nextBird = next ? now + next.wait : undefined;
    return due;
  }
  private sing(bird?: HeardBird): void {
    const context = this.context;
    if (!bird || !context || !this.ambience || !this.synth) return;
    const now = context.currentTime;
    for (const note of bird.notes) this.synth.note(note, now + note.beat, 1, this.ambience);
  }
  diagnostics(): { state: string; track: string; players: number; voices: number } {
    const player = this.player?.diagnostics();
    return {
      state: this.context?.state ?? 'locked',
      track: this.playing,
      players: player?.players ?? 0,
      voices: (player?.voices ?? 0) + (this.synth?.voices.size ?? 0),
    };
  }
  private release(): void {
    clearInterval(this.timer);
    this.timer = undefined;
    this.player?.dispose();
    this.soundscape?.dispose();
    this.synth?.dispose();
    this.graph.forEach((node) => node.disconnect());
    this.graph = [];
    void this.context?.close().catch(() => {});
    this.context = undefined;
    this.player = undefined;
    this.soundscape = undefined;
    this.synth = undefined;
  }
  dispose(): void {
    this.disposed = true;
    this.release();
  }
}
