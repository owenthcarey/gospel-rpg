/**
 * Keeps the game itself on the device, so that it opens without a connection: the built site
 * carries a service worker (`sw.js`, written by `tools/site/offline.ts`) that hands back what
 * it has kept whenever the network cannot answer. Registering it keeps enough to open; `fill`
 * asks it to fetch the rest quietly, the places not yet visited.
 *
 * The dev server has no worker, and a browser without service workers simply goes without.
 */
export type Kept =
  /** Nothing is kept: no worker here, or it could not be registered. */
  | 'none'
  /** Enough to open, and whatever has been visited. */
  | 'opening'
  /** All of it. */
  | 'whole';

interface WorkerLike {
  postMessage(message: unknown): void;
}
export interface WorkersLike {
  register(url: string, options: { scope: string }): Promise<unknown>;
  readonly ready: Promise<{ active: WorkerLike | null }>;
  addEventListener(type: 'message', listener: (event: { data: unknown }) => void): void;
  removeEventListener(type: 'message', listener: (event: { data: unknown }) => void): void;
}

const present = (): WorkersLike | undefined =>
  'serviceWorker' in navigator ? navigator.serviceWorker : undefined;
/** Whether the reader has asked their browser to spare their data. */
const sparing = (): boolean =>
  (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;

export class KeptOffline {
  private state: Kept = 'none';
  private asked = false;
  /** A fill was asked for before the worker was ready to hear it. */
  private wanted = false;
  private readonly heard = (event: { data: unknown }) => {
    const data = event.data as { type?: string; whole?: boolean } | null;
    if (data?.type !== 'filled') return;
    if (data.whole) this.set('whole');
    // Part of it could not be fetched: the next visit asks again.
    else this.asked = false;
  };

  constructor(
    private readonly changed: (kept: Kept) => void = () => {},
    private readonly workers: WorkersLike | undefined = present(),
    private readonly spare: () => boolean = sparing,
  ) {}

  get kept(): Kept {
    return this.state;
  }
  private set(kept: Kept): void {
    if (this.state === kept) return;
    this.state = kept;
    this.changed(kept);
  }

  /** Registers the worker beside the page. Says whether the game is now kept. */
  async keep(): Promise<boolean> {
    const workers = this.workers;
    if (!workers) return false;
    try {
      await workers.register('./sw.js', { scope: './' });
      const registration = await workers.ready;
      if (!registration.active) return false;
      workers.addEventListener('message', this.heard);
      this.set('opening');
      // On a slow line the first install can outlast the wait before the rest is asked for.
      if (this.wanted) void this.fill();
      return true;
    } catch {
      // A private window, a refused script: the game plays on as it always has.
      return false;
    }
  }

  /**
   * Asks for the rest of the game to be fetched, once a visit; asked before the worker is
   * ready, it is sent when it is. A reader sparing their data is left with what they have
   * visited.
   */
  async fill(): Promise<void> {
    if (this.state === 'none') this.wanted = true;
    if (this.asked || this.state !== 'opening' || !this.workers || this.spare()) return;
    this.asked = true;
    try {
      (await this.workers.ready).active?.postMessage({ type: 'fill' });
    } catch {
      this.asked = false;
    }
  }

  dispose(): void {
    this.workers?.removeEventListener('message', this.heard);
  }
}
