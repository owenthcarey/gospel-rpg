import { expect, it } from 'vitest';
import { GameAudio } from '../../src/scene/audio';
import { RUN_SPEED, WALK_ROUND, footfalls, strideRate } from '../../src/game/run';

/** How many of a walk's footfalls are heard, and how many there are, in so many seconds. */
function walked(speed: number, seconds: number, dt: number) {
  let now = 0,
    heard = 0,
    last = -1;
  const audio = Object.assign(new GameAudio() as never, {
    context: {
      state: 'running',
      get currentTime() {
        return now;
      },
    },
    settings: { sound: true, effectsVolume: 1 },
    paused: false,
    effects: {},
    synth: {
      note: () => {
        if (now !== last) heard++;
        last = now;
      },
    },
  }) as GameAudio;
  let stride = 0;
  for (; now < seconds; now += dt) {
    const before = footfalls(stride);
    stride += dt * strideRate(speed);
    if (footfalls(stride) > before) audio.step({ x: 0, z: -1 });
  }
  return { heard, landed: footfalls(stride) };
}

it.each([
  ['strolling beside a companion', 1.35],
  ['walking', 3.25],
  ['running', 3.25 * RUN_SPEED],
])('is heard at every footfall, %s, at any frame rate', (_, speed) => {
  for (const dt of [1 / 120, 1 / 60, 1 / 30]) {
    const { heard, landed } = walked(speed, 20, dt);
    expect(heard).toBe(landed);
    expect(landed).toBeCloseTo((40 / WALK_ROUND) * strideRate(speed), -0.5);
  }
});
