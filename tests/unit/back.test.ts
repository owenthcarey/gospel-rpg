import { expect, it, vi } from 'vitest';
import { BackCloses, type BackEvents, type BackHistory } from '../../src/ui/back';

/** A browser's history for one page: entries, a place among them, and Back arriving later. */
function browser(initial: unknown = null) {
  const entries: unknown[] = ['before the game', initial];
  let at = 1;
  const listeners = new Set<() => void>();
  const arriving: (() => void)[] = [];
  const turns: (() => void)[] = [];
  const history: BackHistory = {
    get state() {
      return entries[at];
    },
    pushState: (data) => {
      entries.splice(at + 1, entries.length, data);
      at++;
    },
    replaceState: (data) => {
      entries[at] = data;
    },
    // A step back lands after the page's turn, as a browser's does.
    back: () =>
      arriving.push(() => {
        at--;
        for (const listener of listeners) listener();
      }),
  };
  const events: BackEvents = {
    addEventListener: (_type, listener) => listeners.add(listener),
    removeEventListener: (_type, listener) => listeners.delete(listener),
  };
  return {
    history,
    events,
    defer: (turn: () => void) => void turns.push(turn),
    /** The page's turn ends, and any step back on its way arrives. */
    settle() {
      while (turns.length || arriving.length) (turns.shift() ?? arriving.shift())!();
    },
    /** The player's own Back. */
    back() {
      history.back();
      this.settle();
    },
    get depth() {
      return at;
    },
    get left() {
      return at === 0;
    },
  };
}

it('Back with a window open closes the window and stays in the game', () => {
  const page = browser();
  const close = vi.fn();
  const back = new BackCloses(close, page.history, page.events, page.defer);
  back.set(true);
  page.settle();
  expect(page.depth).toBe(2);
  page.back();
  expect(close).toHaveBeenCalledTimes(1);
  expect(page.left).toBe(false);
  // The window is closed now; the next Back leaves.
  back.set(false);
  page.settle();
  page.back();
  expect(close).toHaveBeenCalledTimes(1);
  expect(page.left).toBe(true);
});

it('a window closed any other way takes its entry with it', () => {
  const page = browser();
  const close = vi.fn();
  const back = new BackCloses(close, page.history, page.events, page.defer);
  back.set(true);
  page.settle();
  back.set(false);
  page.settle();
  expect(page.depth).toBe(1);
  expect(close).not.toHaveBeenCalled();
  page.back();
  expect(page.left).toBe(true);
  expect(close).not.toHaveBeenCalled();
});

it('a window swapped for another in one turn is still one entry', () => {
  const page = browser();
  const close = vi.fn();
  const back = new BackCloses(close, page.history, page.events, page.defer);
  back.set(true);
  page.settle();
  // The journal gives way to a story's transcript.
  back.set(false);
  back.set(true);
  page.settle();
  expect(page.depth).toBe(2);
  page.back();
  expect(close).toHaveBeenCalledTimes(1);
  expect(page.left).toBe(false);
});

it('a window opened while the last one’s entry is still leaving gets its own once it has gone', () => {
  const page = browser();
  const close = vi.fn();
  const back = new BackCloses(close, page.history, page.events, page.defer);
  back.set(true);
  page.settle();
  back.set(false);
  // One turn ends with the step back on its way; the next opens a window before it lands.
  page.defer(() => back.set(true));
  page.settle();
  expect(page.depth).toBe(2);
  expect(close).not.toHaveBeenCalled();
  page.back();
  expect(close).toHaveBeenCalledTimes(1);
  expect(page.left).toBe(false);
});

it('Back that leads to another window can close that one too', () => {
  const page = browser();
  const back: { current?: BackCloses } = {};
  let windows = ['settings', 'title'];
  // Closing settings on the title screen shows the title, which is no window to step out of;
  // closing a reading returns to the window it was opened from, which is.
  const close = vi.fn(() => {
    windows = windows.slice(1);
    back.current!.set(windows[0] === 'journal');
  });
  back.current = new BackCloses(close, page.history, page.events, page.defer);
  windows = ['transcript', 'journal', 'world'];
  back.current.set(true);
  page.settle();
  page.back();
  expect(windows[0]).toBe('journal');
  expect(page.depth).toBe(2);
  page.back();
  expect(windows[0]).toBe('world');
  expect(close).toHaveBeenCalledTimes(2);
  page.settle();
  page.back();
  expect(page.left).toBe(true);
});

it('a page loaded again with a window’s entry on top starts clean', () => {
  const page = browser({ open: 'the-way:window' });
  const close = vi.fn();
  const back = new BackCloses(close, page.history, page.events, page.defer);
  expect(page.history.state).toBeNull();
  page.back();
  expect(close).not.toHaveBeenCalled();
  expect(page.left).toBe(true);
  back.dispose();
});
