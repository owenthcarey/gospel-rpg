/**
 * The Back of a phone, a browser or the installed app. With a window open it used to leave
 * the game, window and all; it now closes the window, as Escape does, and only a Back with
 * nothing open leaves.
 *
 * An open window is one entry on the browser's history. A window swapped for another within
 * one turn of the page is still that one entry, and a window closed any other way takes its
 * entry away again, so Back never has a stale window to step through.
 */
export interface BackHistory {
  readonly state: unknown;
  pushState(data: unknown, unused: string): void;
  replaceState(data: unknown, unused: string): void;
  back(): void;
}
export interface BackEvents {
  addEventListener(type: 'popstate', listener: () => void): void;
  removeEventListener(type: 'popstate', listener: () => void): void;
}

const MARK = 'the-way:window';
const marked = (state: unknown) => (state as { open?: unknown } | null)?.open === MARK;

export class BackCloses {
  /** Our entry is on top of the history. */
  private armed = false;
  /** Our own steps back whose arrival is still to come. */
  private retiring = 0;
  private open = false;
  private scheduled = false;

  constructor(
    private readonly close: () => void,
    private readonly history: BackHistory = window.history,
    private readonly events: BackEvents = window,
    private readonly defer: (settle: () => void) => void = (settle) => queueMicrotask(settle),
  ) {
    // A page loaded again with a window's entry on top starts with no window open.
    if (marked(history.state)) history.replaceState(null, '');
    events.addEventListener('popstate', this.pop);
  }

  /** Says whether a window is open. Settles once the page's turn is over. */
  set(open: boolean): void {
    this.open = open;
    if (this.scheduled) return;
    this.scheduled = true;
    this.defer(() => {
      this.scheduled = false;
      this.settle();
    });
  }

  private settle(): void {
    // A step back of our own is still on its way: wait for it before adding an entry.
    if (this.retiring) return;
    if (this.open && !this.armed) {
      this.history.pushState({ open: MARK }, '');
      this.armed = true;
    } else if (!this.open && this.armed) {
      this.armed = false;
      this.retiring++;
      this.history.back();
    }
  }

  private readonly pop = () => {
    if (this.retiring) {
      this.retiring--;
      this.settle();
      return;
    }
    if (!this.armed) return;
    this.armed = false;
    this.close();
  };

  dispose(): void {
    this.events.removeEventListener('popstate', this.pop);
  }
}
