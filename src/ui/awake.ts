/**
 * A phone dims and then locks its screen after half a minute without a touch, which is about
 * how long a passage takes to read. While a journey is under way the screen is kept awake
 * for five minutes after the last touch or key: long enough to read anything in the game to
 * its end, and short enough that a phone left on a table still goes to sleep.
 *
 * The browser takes the lock back whenever the page is hidden, so it is asked for again when
 * the page returns. A browser that has no lock to give, or refuses one, is left alone.
 */
export interface WakeSentinel {
  release(): Promise<void>;
  addEventListener(type: 'release', listener: () => void): void;
}
export interface WakeLocks {
  request(type: 'screen'): Promise<WakeSentinel>;
}
export interface AwakePage {
  readonly hidden: boolean;
  addEventListener(type: 'visibilitychange', listener: () => void): void;
  removeEventListener(type: 'visibilitychange', listener: () => void): void;
}
export interface AwakeInput {
  addEventListener(type: string, listener: () => void, options: AddEventListenerOptions): void;
  removeEventListener(type: string, listener: () => void, options: EventListenerOptions): void;
}
export interface AwakeClock {
  now(): number;
  later(run: () => void, ms: number): unknown;
  cancel(timer: unknown): void;
}

/** How long after the last touch or key the screen is kept awake. */
export const AWAKE_FOR = 5 * 60_000;
const TOUCHES = ['pointerdown', 'keydown', 'wheel'];
const LISTEN = { capture: true, passive: true };

const wallClock: AwakeClock = {
  now: () => performance.now(),
  later: (run, ms) => setTimeout(run, ms),
  cancel: (timer) => clearTimeout(timer as ReturnType<typeof setTimeout>),
};

export class StayAwake {
  private held?: WakeSentinel;
  private asking = false;
  private refused = false;
  private playing = false;
  private last = -Infinity;
  private timer?: unknown;
  private disposed = false;

  constructor(
    private readonly locks: WakeLocks | undefined = (
      navigator as Navigator & { wakeLock?: WakeLocks }
    ).wakeLock,
    private readonly page: AwakePage = document,
    private readonly input: AwakeInput = window,
    private readonly clock: AwakeClock = wallClock,
  ) {
    if (!locks) return;
    for (const type of TOUCHES) input.addEventListener(type, this.touched, LISTEN);
    page.addEventListener('visibilitychange', this.returned);
  }

  /** A journey is under way, or no longer is. Beginning one counts as a touch. */
  play(on: boolean): void {
    this.playing = on;
    this.refused = false;
    if (on) this.last = this.clock.now();
    this.settle();
  }

  private readonly touched = () => {
    this.last = this.clock.now();
    if (!this.held || this.timer === undefined) this.settle();
  };

  private readonly returned = () => {
    this.refused = false;
    this.settle();
  };

  private settle(): void {
    if (!this.locks || this.disposed) return;
    const left = this.last + AWAKE_FOR - this.clock.now();
    if (this.playing && !this.page.hidden && left > 0) {
      if (this.timer === undefined)
        this.timer = this.clock.later(() => {
          this.timer = undefined;
          this.settle();
        }, left);
      if (this.held || this.asking || this.refused) return;
      this.asking = true;
      this.locks.request('screen').then(
        (sentinel) => {
          this.asking = false;
          this.held = sentinel;
          // The browser's own release, as the page is hidden.
          sentinel.addEventListener('release', () => {
            if (this.held === sentinel) this.held = undefined;
          });
          // The page may have been hidden, or the journey ended, while the lock was on its way.
          this.settle();
        },
        () => {
          // Refused, as a battery saver does: not asked again until the page next returns.
          this.asking = false;
          this.refused = true;
        },
      );
      return;
    }
    this.drop();
  }

  private drop(): void {
    const sentinel = this.held;
    this.held = undefined;
    if (sentinel) void sentinel.release().catch(() => {});
  }

  dispose(): void {
    if (!this.locks) return;
    this.disposed = true;
    if (this.timer !== undefined) this.clock.cancel(this.timer);
    this.timer = undefined;
    for (const type of TOUCHES) this.input.removeEventListener(type, this.touched, LISTEN);
    this.page.removeEventListener('visibilitychange', this.returned);
    this.drop();
  }
}
