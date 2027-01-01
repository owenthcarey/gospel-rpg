import { expect, it } from 'vitest';
import {
  AWAKE_FOR,
  StayAwake,
  type AwakeClock,
  type AwakeInput,
  type AwakePage,
  type WakeLocks,
  type WakeSentinel,
} from '../../src/ui/awake';

/** A phone: a screen lock to ask for, a page that can be hidden, touches, and a clock. */
function phone({ refuses = false } = {}) {
  let now = 0;
  let hidden = false;
  const timers: { at: number; run: () => void }[] = [];
  const touches = new Set<() => void>();
  const returns = new Set<() => void>();
  const held = new Set<WakeSentinel>();
  let asked = 0;
  const waiting: (() => void)[] = [];
  const locks: WakeLocks = {
    request: () => {
      asked++;
      return new Promise<WakeSentinel>((resolve, reject) => {
        waiting.push(() => {
          if (refuses || hidden) return reject(new Error('NotAllowedError'));
          const released = new Set<() => void>();
          const sentinel: WakeSentinel = {
            release: () => {
              if (held.delete(sentinel)) for (const tell of released) tell();
              return Promise.resolve();
            },
            addEventListener: (_type, listener) => void released.add(listener),
          };
          held.add(sentinel);
          resolve(sentinel);
        });
      });
    },
  };
  const page: AwakePage = {
    get hidden() {
      return hidden;
    },
    addEventListener: (_type, listener) => void returns.add(listener),
    removeEventListener: (_type, listener) => void returns.delete(listener),
  };
  const input: AwakeInput = {
    addEventListener: (type, listener) => {
      if (type === 'pointerdown') touches.add(listener);
    },
    removeEventListener: (_type, listener) => void touches.delete(listener),
  };
  const clock: AwakeClock = {
    now: () => now,
    later: (run, ms) => {
      const timer = { at: now + ms, run };
      timers.push(timer);
      return timer;
    },
    cancel: (timer) => void timers.splice(timers.indexOf(timer as (typeof timers)[number]), 1),
  };
  /** The browser answers what it was asked, and the answers are heard. */
  const answer = async () => {
    for (let i = 0; i < 4; i++) {
      for (const grant of waiting.splice(0)) grant();
      await Promise.resolve();
      await Promise.resolve();
    }
  };
  return {
    locks,
    page,
    input,
    clock,
    answer,
    async touch() {
      for (const listener of touches) listener();
      await answer();
    },
    async wait(ms: number) {
      const until = now + ms;
      for (;;) {
        const next = timers.filter((timer) => timer.at <= until).sort((a, b) => a.at - b.at)[0];
        if (!next) break;
        timers.splice(timers.indexOf(next), 1);
        now = next.at;
        next.run();
        await answer();
      }
      now = until;
    },
    /** The page is hidden, and the browser takes its lock back as it goes. */
    async hide(on: boolean) {
      hidden = on;
      if (on) for (const sentinel of [...held]) void sentinel.release();
      for (const listener of returns) listener();
      await answer();
    },
    get awake() {
      return held.size;
    },
    get asked() {
      return asked;
    },
    get listening() {
      return touches.size + returns.size;
    },
  };
}
const MINUTE = 60_000;

it('the screen sleeps as it always did until a journey is under way', async () => {
  const device = phone();
  const awake = new StayAwake(device.locks, device.page, device.input, device.clock);
  await device.touch();
  expect(device.asked).toBe(0);
  awake.play(true);
  await device.answer();
  expect(device.awake).toBe(1);
});

it('a reading is not dimmed: the screen stays awake five minutes past the last touch', async () => {
  const device = phone();
  const awake = new StayAwake(device.locks, device.page, device.input, device.clock);
  awake.play(true);
  await device.answer();
  await device.wait(4 * MINUTE);
  expect(device.awake).toBe(1);
  await device.touch();
  // Four minutes past that touch is eight past the start.
  await device.wait(4 * MINUTE);
  expect(device.awake).toBe(1);
  expect(device.asked).toBe(1);
  // A phone left on the table goes to sleep.
  await device.wait(MINUTE);
  expect(device.awake).toBe(0);
  await device.wait(30 * MINUTE);
  expect(device.asked).toBe(1);
  // And a touch wakes the game's hold on it again.
  await device.touch();
  expect(device.awake).toBe(1);
  expect(AWAKE_FOR).toBe(5 * MINUTE);
});

it('the lock the browser takes back as the page is hidden is asked for again on return', async () => {
  const device = phone();
  const awake = new StayAwake(device.locks, device.page, device.input, device.clock);
  awake.play(true);
  await device.answer();
  await device.hide(true);
  expect(device.awake).toBe(0);
  expect(device.asked).toBe(1);
  await device.hide(false);
  expect(device.awake).toBe(1);
  expect(device.asked).toBe(2);
  // A return long after the last touch is no reason to hold the screen.
  await device.hide(true);
  await device.wait(6 * MINUTE);
  await device.hide(false);
  expect(device.awake).toBe(0);
  expect(device.asked).toBe(2);
});

it('a lock that arrives after the page was hidden or the journey ended is given straight back', async () => {
  const device = phone();
  const awake = new StayAwake(device.locks, device.page, device.input, device.clock);
  awake.play(true);
  awake.play(false);
  await device.answer();
  expect(device.asked).toBe(1);
  expect(device.awake).toBe(0);
});

it('a refusal, as a battery saver gives, is not asked again at every touch', async () => {
  const device = phone({ refuses: true });
  const awake = new StayAwake(device.locks, device.page, device.input, device.clock);
  awake.play(true);
  await device.answer();
  for (let i = 0; i < 5; i++) await device.touch();
  expect(device.asked).toBe(1);
  expect(device.awake).toBe(0);
  // The page coming back is worth one more try.
  await device.hide(true);
  await device.hide(false);
  expect(device.asked).toBe(2);
});

it('a browser with no lock to give is left alone, and disposal lets go of everything', async () => {
  const none = phone();
  const without = new StayAwake(undefined, none.page, none.input, none.clock);
  without.play(true);
  expect(none.listening).toBe(0);
  without.dispose();

  const device = phone();
  const awake = new StayAwake(device.locks, device.page, device.input, device.clock);
  awake.play(true);
  await device.answer();
  expect(device.awake).toBe(1);
  awake.dispose();
  expect(device.awake).toBe(0);
  expect(device.listening).toBe(0);
  await device.wait(10 * MINUTE);
  expect(device.asked).toBe(1);
});
