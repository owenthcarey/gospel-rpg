import { afterEach, describe, expect, it, vi } from 'vitest';
import { NETWORK_WAIT, offlineWorker } from '../../tools/site/offline';

const SCOPE = 'https://example.test/game/';
const at = (path: string) => new URL(path, SCOPE).href;
const PARTS = {
  immutable: ['assets/index-AbCd1234.js', 'assets/index-EfGh5678.css'],
  shell: ['manifest.webmanifest', 'favicon.svg'],
  rest: ['assets/models/boat.glb', 'assets/models/well.glb', 'assets/items/net.webp'],
};

type Answer = () => Promise<Response>;
interface Asked {
  url: string;
  method: string;
  mode?: string;
  headers: Headers;
}
const asking = (url: string, more: Partial<Asked> = {}): Asked => ({
  url,
  method: 'GET',
  headers: new Headers(),
  ...more,
});
const body = (text: string, status = 200, type = 'application/octet-stream') => {
  const response = new Response(text, { status, headers: { 'content-type': type } });
  // A same-origin answer, as a browser marks it.
  Object.defineProperty(response, 'type', { value: 'basic' });
  return response;
};

/** Runs the written worker in a stand-in for a service worker's scope. */
function worker(parts = PARTS) {
  const handlers = new Map<string, (event: never) => void>();
  const kept = new Map<string, Response>();
  const network = new Map<string, Answer>();
  const fetched: string[] = [];
  const url = (key: string | { url: string }) => (typeof key === 'string' ? key : key.url);
  const cache = {
    match: (key: string | { url: string }) => Promise.resolve(kept.get(url(key))?.clone()),
    put: (key: string | { url: string }, response: Response) => {
      kept.set(url(key), response);
      return Promise.resolve();
    },
    keys: () => Promise.resolve([...kept.keys()].map((address) => ({ url: address }))),
    delete: (key: string | { url: string }) => Promise.resolve(kept.delete(url(key))),
  };
  const fetch = (request: { url: string }) => {
    fetched.push(request.url);
    const answer = network.get(request.url);
    return answer ? answer() : Promise.reject(new TypeError('Failed to fetch'));
  };
  const self = {
    registration: { scope: SCOPE },
    location: { origin: new URL(SCOPE).origin },
    addEventListener: (type: string, handler: (event: never) => void) =>
      handlers.set(type, handler),
    skipWaiting: () => Promise.resolve(),
    clients: { claim: () => Promise.resolve() },
  };
  // The worker is written as text, so it is run as text.
  new Function('self', 'caches', 'fetch', 'setTimeout', offlineWorker(parts))(
    self,
    { open: () => Promise.resolve(cache) },
    fetch,
    (...args: Parameters<typeof setTimeout>) => setTimeout(...args),
  );
  /** Everything the network has, answering well. */
  const online = () => {
    for (const path of ['', ...parts.immutable, ...parts.shell, ...parts.rest])
      network.set(at(path), () => Promise.resolve(body(`fresh ${path}`)));
  };
  const lifecycle = async (type: 'install' | 'activate') => {
    let done: Promise<unknown> = Promise.resolve();
    handlers.get(type)!({ waitUntil: (work: Promise<unknown>) => (done = work) } as never);
    await done;
  };
  /** The worker's answer to a request, or undefined where it leaves the browser to it. */
  const ask = (request: Asked): Promise<Response> | undefined => {
    let answer: Promise<Response> | undefined;
    handlers.get('fetch')!({
      request,
      respondWith: (response: Promise<Response>) => (answer = response),
    } as never);
    return answer;
  };
  const fill = async () => {
    const said: unknown[] = [];
    let done: Promise<unknown> = Promise.resolve();
    handlers.get('message')!({
      data: { type: 'fill' },
      source: { postMessage: (message: unknown) => said.push(message) },
      waitUntil: (work: Promise<unknown>) => (done = work),
    } as never);
    await done;
    return said;
  };
  const text = async (answer: Promise<Response> | undefined) => (await answer)?.text();
  return { kept, network, fetched, online, lifecycle, ask, fill, text };
}

afterEach(() => vi.useRealTimers());

describe('the worker that keeps the game for offline play', () => {
  it('installing keeps the page, what the build named by content, and the icons', async () => {
    const sw = worker();
    sw.online();
    await sw.lifecycle('install');
    expect([...sw.kept.keys()].sort()).toEqual(
      [SCOPE, ...PARTS.immutable.map(at), ...PARTS.shell.map(at)].sort(),
    );
  });
  it('does not install on a build it could not fetch whole', async () => {
    const sw = worker();
    sw.online();
    sw.network.set(at('assets/index-AbCd1234.js'), () => Promise.resolve(body('gone', 404)));
    await expect(sw.lifecycle('install')).rejects.toThrow(/answered 404/);
  });
  it('taking over drops what the last build kept and this one does not name', async () => {
    const sw = worker();
    sw.kept.set(at('assets/index-OLD00000.js'), body('old'));
    sw.kept.set(at('assets/models/boat.glb'), body('boat'));
    await sw.lifecycle('activate');
    expect([...sw.kept.keys()]).toEqual([at('assets/models/boat.glb')]);
  });
  it('leaves alone what is not the game’s to answer', () => {
    const sw = worker();
    expect(sw.ask(asking('https://elsewhere.test/game/'))).toBeUndefined();
    expect(sw.ask(asking(at('assets/unknown.glb')))).toBeUndefined();
    expect(sw.ask(asking(at('assets/index-AbCd1234.js.map')))).toBeUndefined();
    expect(sw.ask(asking(at('assets/models/boat.glb'), { method: 'POST' }))).toBeUndefined();
    expect(
      sw.ask(asking(at('assets/models/boat.glb'), { headers: new Headers({ range: 'bytes=0-' }) })),
    ).toBeUndefined();
    expect(sw.ask(asking(at('somewhere/else'), { mode: 'navigate' }))).toBeUndefined();
    expect(sw.ask(asking(at('404.html'), { mode: 'navigate' }))).toBeUndefined();
  });
  it('answers a file named by its content from the kept copy, without asking', async () => {
    const sw = worker();
    sw.online();
    sw.kept.set(at('assets/index-AbCd1234.js'), body('kept script'));
    expect(await sw.text(sw.ask(asking(at('assets/index-AbCd1234.js'))))).toBe('kept script');
    expect(sw.fetched).toEqual([]);
  });
  it('asks the network first for the page and for files whose names do not change', async () => {
    const sw = worker();
    sw.online();
    sw.kept.set(SCOPE, body('kept page'));
    sw.kept.set(at('assets/models/boat.glb'), body('kept boat'));
    expect(await sw.text(sw.ask(asking(SCOPE, { mode: 'navigate' })))).toBe('fresh ');
    expect(await sw.text(sw.ask(asking(at('assets/models/boat.glb'))))).toBe(
      'fresh assets/models/boat.glb',
    );
    // What it fetched of a file is what it now keeps.
    await Promise.resolve();
    expect(await sw.kept.get(at('assets/models/boat.glb'))!.clone().text()).toBe(
      'fresh assets/models/boat.glb',
    );
    // The kept page waits for the worker that installs with its scripts.
    expect(await sw.kept.get(SCOPE)!.clone().text()).toBe('kept page');
  });
  it('never keeps, or serves over a kept copy, a page handed back under a file’s name', async () => {
    const sw = worker();
    const portal = () =>
      Promise.resolve(body('<html>Sign in to this network</html>', 200, 'text/html'));
    sw.network.set(at('assets/models/boat.glb'), portal);
    sw.network.set(at('assets/models/well.glb'), portal);
    sw.kept.set(at('assets/models/boat.glb'), body('kept boat'));
    expect(await sw.text(sw.ask(asking(at('assets/models/boat.glb'))))).toBe('kept boat');
    await sw.ask(asking(at('assets/models/well.glb')));
    await Promise.resolve();
    expect(sw.kept.has(at('assets/models/well.glb'))).toBe(false);
    expect(await sw.fill()).toEqual([{ type: 'filled', whole: false }]);
    expect(sw.kept.has(at('assets/models/well.glb'))).toBe(false);
  });
  it('is a new worker when the page alone has changed', () => {
    expect(offlineWorker({ ...PARTS, page: 'aaa' })).not.toBe(
      offlineWorker({ ...PARTS, page: 'bbb' }),
    );
  });
  it('keeps the page under one name however it is asked for', async () => {
    const sw = worker();
    sw.kept.set(SCOPE, body('kept page'));
    for (const address of [SCOPE, `${SCOPE}index.html`, `${SCOPE}?source=homescreen`])
      expect(await sw.text(sw.ask(asking(address, { mode: 'navigate' })))).toBe('kept page');
  });
  it('answers from the kept copy when the network fails or answers badly', async () => {
    const sw = worker();
    sw.kept.set(at('assets/models/boat.glb'), body('kept boat'));
    sw.kept.set(at('assets/models/well.glb'), body('kept well'));
    sw.network.set(at('assets/models/well.glb'), () => Promise.resolve(body('oops', 503)));
    expect(await sw.text(sw.ask(asking(at('assets/models/boat.glb'))))).toBe('kept boat');
    expect(await sw.text(sw.ask(asking(at('assets/models/well.glb'))))).toBe('kept well');
    // A bad answer is not kept in place of a good one.
    expect(await sw.kept.get(at('assets/models/well.glb'))!.clone().text()).toBe('kept well');
  });
  it('answers from the kept copy when the network says nothing, and still keeps what comes', async () => {
    vi.useFakeTimers();
    const sw = worker();
    sw.kept.set(at('assets/models/boat.glb'), body('kept boat'));
    let arrive!: (response: Response) => void;
    sw.network.set(
      at('assets/models/boat.glb'),
      () => new Promise<Response>((resolve) => (arrive = resolve)),
    );
    const answer = sw.text(sw.ask(asking(at('assets/models/boat.glb'))));
    await vi.advanceTimersByTimeAsync(NETWORK_WAIT - 1);
    let settled = false;
    void answer.then(() => (settled = true));
    await vi.advanceTimersByTimeAsync(0);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await answer).toBe('kept boat');
    arrive(body('late boat'));
    await vi.advanceTimersByTimeAsync(0);
    expect(await sw.kept.get(at('assets/models/boat.glb'))!.clone().text()).toBe('late boat');
  });
  it('lets the browser follow a page that has moved, rather than showing the kept one', async () => {
    const sw = worker();
    sw.kept.set(SCOPE, body('kept page'));
    const moved = new Response(null, { status: 200 });
    Object.defineProperty(moved, 'type', { value: 'opaqueredirect' });
    Object.defineProperty(moved, 'ok', { value: false });
    sw.network.set(SCOPE, () => Promise.resolve(moved));
    expect(await sw.ask(asking(SCOPE, { mode: 'navigate' }))).toBe(moved);
  });
  it('with nothing kept, the network’s answer or failure stands', async () => {
    const sw = worker();
    await expect(sw.ask(asking(at('assets/models/boat.glb')))).rejects.toThrow('Failed to fetch');
    sw.network.set(at('assets/models/boat.glb'), () => Promise.resolve(body('missing', 404)));
    expect((await sw.ask(asking(at('assets/models/boat.glb'))))!.status).toBe(404);
    expect(sw.kept.size).toBe(0);
  });
  it('fills in what is not yet kept, and says whether all of it came', async () => {
    const sw = worker();
    sw.online();
    sw.kept.set(at('assets/models/boat.glb'), body('kept boat'));
    expect(await sw.fill()).toEqual([{ type: 'filled', whole: true }]);
    expect(sw.fetched.sort()).toEqual(
      [at('assets/items/net.webp'), at('assets/models/well.glb')].sort(),
    );
    expect(sw.kept.size).toBe(3);

    const partial = worker();
    partial.online();
    partial.network.delete(at('assets/models/well.glb'));
    expect(await partial.fill()).toEqual([{ type: 'filled', whole: false }]);
    expect(partial.kept.has(at('assets/models/boat.glb'))).toBe(true);
    expect(partial.kept.has(at('assets/models/well.glb'))).toBe(false);
  });
});
