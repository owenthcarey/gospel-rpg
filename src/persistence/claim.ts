/**
 * A device keeps one autosave. With the game open in two tabs, the older tab went on saving
 * what it knew: closing it, or only switching away from it, wrote its stale journey over
 * whatever the newer tab had done since. The tab a journey was last begun or continued in
 * claims it, and every other tab that held it is told, once, that it has lost it and must
 * stop saving.
 */
export interface ClaimChannel {
  postMessage(message: unknown): void;
  onmessage: ((event: { data: unknown }) => void) | null;
  close(): void;
}

const CHANNEL = 'the-way:journey';

/** The browser's channel between this game's tabs, where it has one. */
export function tabChannel(): ClaimChannel | undefined {
  try {
    if (typeof BroadcastChannel === 'undefined') return undefined;
    const tabs = new BroadcastChannel(CHANNEL);
    const channel: ClaimChannel = {
      onmessage: null,
      postMessage: (message) => tabs.postMessage(message),
      close: () => tabs.close(),
    };
    tabs.onmessage = (event: MessageEvent<unknown>) => channel.onmessage?.({ data: event.data });
    return channel;
  } catch {
    return undefined;
  }
}

export class JourneyClaim {
  private readonly id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  private held = false;
  private taken = false;

  constructor(
    private readonly onLost: () => void,
    private readonly channel: ClaimChannel | undefined = tabChannel(),
  ) {
    if (channel)
      channel.onmessage = ({ data }) => {
        const other = (data as { claim?: unknown } | null)?.claim;
        // A tab still on its title screen holds nothing, and so loses nothing.
        if (typeof other !== 'string' || other === this.id || !this.held || this.taken) return;
        this.taken = true;
        this.onLost();
      };
  }

  /** The journey has been begun or continued elsewhere: nothing more is saved from here. */
  get lost(): boolean {
    return this.taken;
  }

  /** This tab now plays the journey. */
  claim(): void {
    if (this.taken) return;
    this.held = true;
    try {
      this.channel?.postMessage({ claim: this.id });
    } catch {
      // A closed channel only means no other tab can be told.
    }
  }

  dispose(): void {
    if (this.channel) this.channel.onmessage = null;
    this.channel?.close();
  }
}
