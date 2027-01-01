/**
 * How often a paused scene redraws. A paused view still repaints for framing and resize, but
 * never continuously: between invalidations it waits at least 100 ms, or twice as long as
 * that render took to reach the screen, so a slow renderer keeps most of its time for the
 * interface. Render time is measured to the next frame callback, which includes GPU work.
 */
export class PausedCadence {
  private started = 0;
  private finished = 0;
  private awaitingFrame = false;
  private dirty = true;

  /** Repaint after a cleared canvas or suspended loop; idle time is not render cost. */
  invalidate(): void {
    this.awaitingFrame = false;
    this.dirty = true;
  }

  /** Call once per frame while paused; true when this frame should render. */
  due(now: number): boolean {
    if (this.dirty) return true;
    if (this.awaitingFrame) {
      this.awaitingFrame = false;
      this.finished = now;
    }
    const cost = Math.max(0, this.finished - this.started);
    return now - this.finished >= Math.max(100, cost * 2);
  }
  /** Call whenever the scene renders, paused or not. */
  rendered(now: number): void {
    this.dirty = false;
    this.started = now;
    this.awaitingFrame = true;
  }
}

/** How long the names and the radar may stand still beside a world that moves. */
const BEAT = 45;
/** Between updates the page keeps at least this many times what the last ones took. */
const SHARE = 10;

/**
 * How often the names over the world and the radar follow it. While the view moves they keep up
 * with every frame drawn, or they jump along behind the people they name; but an update that is
 * slow to make waits its turn, down to the steady beat that a still view keeps to.
 */
export class FollowCadence {
  private last = -Infinity;
  private cost = 0;
  private view: readonly number[] = [];

  /** True when the page should follow this frame, seen through the given view. */
  due(now: number, view: () => readonly number[]): boolean {
    const since = now - this.last;
    if (since > BEAT) return true;
    if (since < this.cost * SHARE) return false;
    return view().some((n, i) => Math.abs(n - (this.view[i] ?? Infinity)) > 0.0001);
  }
  /** Call after each update, with when it began and ended. */
  followed(began: number, ended: number, view: readonly number[]): void {
    this.last = began;
    // One slow update, as when a name first appears, should not hold back the next few.
    this.cost += (ended - began - this.cost) * 0.2;
    this.view = [...view];
  }
}
