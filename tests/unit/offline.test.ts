import { describe, expect, it } from 'vitest';
import { KeptOffline, type Kept, type WorkersLike } from '../../src/persistence/offline';

/** A browser's service worker container, as far as the game speaks to it. */
function workers({ registers = true, active = true } = {}) {
  const sent: unknown[] = [];
  const listeners = new Set<(event: { data: unknown }) => void>();
  const registered: [string, { scope: string }][] = [];
  const container: WorkersLike = {
    register: (url, options) => {
      registered.push([url, options]);
      return registers ? Promise.resolve({}) : Promise.reject(new Error('refused'));
    },
    ready: Promise.resolve({
      active: active ? { postMessage: (message: unknown) => void sent.push(message) } : null,
    }),
    addEventListener: (_type, listener) => void listeners.add(listener),
    removeEventListener: (_type, listener) => void listeners.delete(listener),
  };
  const say = (data: unknown) => listeners.forEach((listener) => listener({ data }));
  return { container, sent, registered, listeners, say };
}

describe('the game kept on the device', () => {
  it('registers the worker beside the page and then keeps enough to open', async () => {
    const browser = workers();
    const seen: Kept[] = [];
    const offline = new KeptOffline(
      (kept) => seen.push(kept),
      browser.container,
      () => false,
    );
    expect(offline.kept).toBe('none');
    expect(await offline.keep()).toBe(true);
    expect(browser.registered).toEqual([['./sw.js', { scope: './' }]]);
    expect(offline.kept).toBe('opening');
    expect(seen).toEqual(['opening']);
  });
  it('asks once for the rest, and knows when all of it is kept', async () => {
    const browser = workers();
    const seen: Kept[] = [];
    const offline = new KeptOffline(
      (kept) => seen.push(kept),
      browser.container,
      () => false,
    );
    await offline.keep();
    await offline.fill();
    await offline.fill();
    expect(browser.sent).toEqual([{ type: 'fill' }]);
    browser.say({ type: 'something else' });
    expect(offline.kept).toBe('opening');
    browser.say({ type: 'filled', whole: true });
    expect(offline.kept).toBe('whole');
    expect(seen).toEqual(['opening', 'whole']);
    await offline.fill();
    expect(browser.sent).toHaveLength(1);
  });
  it('asks again after a fill that could not fetch everything', async () => {
    const browser = workers();
    const offline = new KeptOffline(
      () => {},
      browser.container,
      () => false,
    );
    await offline.keep();
    await offline.fill();
    browser.say({ type: 'filled', whole: false });
    expect(offline.kept).toBe('opening');
    await offline.fill();
    expect(browser.sent).toHaveLength(2);
  });
  it('fetches nothing unasked for a reader sparing their data', async () => {
    const browser = workers();
    const offline = new KeptOffline(
      () => {},
      browser.container,
      () => true,
    );
    await offline.keep();
    await offline.fill();
    expect(browser.sent).toEqual([]);
    expect(offline.kept).toBe('opening');
  });
  it('goes without where there is no worker, or it is refused', async () => {
    const none = new KeptOffline(
      () => {},
      undefined,
      () => false,
    );
    expect(await none.keep()).toBe(false);
    await none.fill();
    expect(none.kept).toBe('none');
    const refused = workers({ registers: false });
    const offline = new KeptOffline(
      () => {},
      refused.container,
      () => false,
    );
    expect(await offline.keep()).toBe(false);
    expect(offline.kept).toBe('none');
    const idle = workers({ active: false });
    expect(
      await new KeptOffline(
        () => {},
        idle.container,
        () => false,
      ).keep(),
    ).toBe(false);
  });
  it('remembers a fill asked for while the worker was still installing', async () => {
    // On a slow line the first install can outlast the wait before the rest is asked for.
    const browser = workers();
    const offline = new KeptOffline(
      () => {},
      browser.container,
      () => false,
    );
    await offline.fill();
    expect(browser.sent).toEqual([]);
    await offline.keep();
    await Promise.resolve();
    await Promise.resolve();
    expect(browser.sent).toEqual([{ type: 'fill' }]);
    // A worker that never came is asked nothing, however long ago the fill was wanted.
    const refused = workers({ registers: false });
    const without = new KeptOffline(
      () => {},
      refused.container,
      () => false,
    );
    await without.fill();
    await without.keep();
    await Promise.resolve();
    expect(refused.sent).toEqual([]);
  });
  it('stops listening when the game is put away', async () => {
    const browser = workers();
    const offline = new KeptOffline(
      () => {},
      browser.container,
      () => false,
    );
    await offline.keep();
    expect(browser.listeners.size).toBe(1);
    offline.dispose();
    expect(browser.listeners.size).toBe(0);
  });
});
