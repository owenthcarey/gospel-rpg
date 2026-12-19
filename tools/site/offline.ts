import { createHash } from 'node:crypto';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin, ResolvedConfig } from 'vite';
import { SHARE_CARD } from './share.ts';

/**
 * The game added to a home screen opens in its own window, and with no connection that window
 * showed the browser's own "no internet" page: nothing of the game was kept on the device.
 * This writes `sw.js`, a service worker that keeps what the game is made of and hands it back
 * when the network cannot.
 *
 * It is written so that it can never show an older game than the network would:
 *
 * - The page, and every file whose name does not change when its content does (the models,
 *   pictures, icons and manifest from `public/`), are asked of the network first. The kept copy
 *   answers only when the network fails, answers badly, or has said nothing for a few seconds.
 *   The kept page is replaced only when a new worker installs, with the scripts it names, and
 *   nothing that is not the game's own (a sign-in page under a model's name) is ever kept.
 * - Files the build names by their content (the scripts, the stylesheet, the fonts) never
 *   change under one name, so the kept copy answers at once.
 *
 * Installing keeps the shell: the page, its scripts and styles, the fonts, icons and manifest,
 * enough to open. The rest (the models and pictures) is kept as the game asks for each, and
 * the page may ask for all of it to be fetched quietly (`fill`), so that a journey begun with
 * a connection can go on without one.
 */
export interface OfflineParts {
  /** A stamp of the page itself, so that a change to it alone still makes a new worker. */
  page?: string;
  /** Files named by content, relative to the page: kept copy first. */
  immutable: readonly string[];
  /** Files from `public/` needed to open the game at all. */
  shell: readonly string[];
  /** Every other file from `public/`: kept as used, and by `fill`. */
  rest: readonly string[];
}

/** How long the network may stay silent before a kept copy answers instead. */
export const NETWORK_WAIT = 4000;

export function offlineWorker({ page = '', immutable, shell, rest }: OfflineParts): string {
  const list = (paths: readonly string[]) => JSON.stringify([...paths].sort());
  return `// Written by tools/site/offline.ts. Do not edit.
const CACHE = 'the-way-offline-v1';
const PAGE = ${JSON.stringify(page)};
const IMMUTABLE = ${list(immutable)};
const SHELL = ${list(shell)};
const REST = ${list(rest)};
const WAIT = ${NETWORK_WAIT};
const scope = self.registration.scope;
const at = (path) => new URL(path, scope).href;
const immutable = new Set(IMMUTABLE.map(at));
const known = new Set([scope, ...IMMUTABLE.map(at), ...SHELL.map(at), ...REST.map(at)]);

/** A good answer of the game's own: not a sign-in page handed back under a model's name. */
const sound = (response, address) =>
  response.ok &&
  response.type === 'basic' &&
  !response.redirected &&
  (address === scope || !(response.headers.get('content-type') || '').includes('text/html'));

const keep = async (cache, address) => {
  const response = await fetch(new Request(address, { cache: 'no-cache' }));
  if (!sound(response, address)) throw new Error(address + ' answered ' + response.status);
  await cache.put(address, response);
};

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await Promise.all([scope, ...IMMUTABLE.map(at), ...SHELL.map(at)].map((address) => keep(cache, address)));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      for (const request of await cache.keys()) if (!known.has(request.url)) await cache.delete(request);
      await self.clients.claim();
    })(),
  );
});

/** What a request is kept under: the page for a visit to the game, else its plain address. */
const keyOf = (request) => {
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return null;
  const plain = url.origin + url.pathname;
  if (request.mode === 'navigate') return plain === scope || plain === scope + 'index.html' ? scope : null;
  return known.has(plain) && plain !== scope ? plain : null;
};

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || request.headers.has('range')) return;
  const key = keyOf(request);
  if (!key) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const kept = await cache.match(key);
      if (kept && immutable.has(key)) return kept;
      const fresh = fetch(request).then((response) => {
        // The kept page changes only when a worker installs, together with the scripts it
        // names: kept here, a newer page could be left naming scripts that are not kept.
        if (key !== scope && sound(response, key)) cache.put(key, response.clone()).catch(() => {});
        return response;
      });
      if (!kept) return fresh;
      const silent = new Promise((resolve) => setTimeout(resolve, WAIT, null));
      const answer = await Promise.race([fresh.catch(() => null), silent]);
      // A page that has moved is the browser's to follow, not ours to paper over.
      if (answer && answer.type === 'opaqueredirect') return answer;
      return answer && sound(answer, key) ? answer : kept;
    })(),
  );
});

let filling = null;
/** Fetches whatever of the game is not yet kept, two files at a time, and says how it went. */
const fill = async () => {
  const cache = await caches.open(CACHE);
  const have = new Set((await cache.keys()).map((request) => request.url));
  const wanted = REST.map(at).filter((address) => !have.has(address));
  let missed = 0;
  const next = async () => {
    for (let address = wanted.pop(); address; address = wanted.pop())
      await keep(cache, address).catch(() => missed++);
  };
  await Promise.all([next(), next()]);
  return missed === 0;
};

self.addEventListener('message', (event) => {
  if (event.data?.type !== 'fill') return;
  filling ??= fill().finally(() => (filling = null));
  event.waitUntil(
    filling.then((whole) => event.source?.postMessage({ type: 'filled', whole })).catch(() => {}),
  );
});
`;
}

/** Every file under a folder, as paths relative to it with forward slashes. */
function filesUnder(folder: string, prefix = ''): string[] {
  let entries;
  try {
    entries = readdirSync(folder, { withFileTypes: true });
  } catch {
    return [];
  }
  return entries.flatMap((entry) =>
    entry.isDirectory()
      ? filesUnder(join(folder, entry.name), `${prefix}${entry.name}/`)
      : [`${prefix}${entry.name}`],
  );
}

/** A file from `public/` the game needs before it can open: its icons and manifest. */
const opens = (path: string) => !path.includes('/');
/** A file from `public/` the game itself never asks for: the picture a shared link shows. */
const elsewhere = (path: string) => path === SHARE_CARD.file;

/** Sorts what the build wrote and what `public/` holds into what the worker keeps, and how. */
export function offlineParts(
  built: readonly string[],
  publicFiles: readonly string[],
): Required<Pick<OfflineParts, 'immutable' | 'shell' | 'rest'>> {
  const kept = publicFiles.filter((path) => !elsewhere(path));
  return {
    immutable: built.filter((name) => !name.endsWith('.map') && !name.endsWith('.html')),
    shell: kept.filter(opens),
    rest: kept.filter((path) => !opens(path)),
  };
}

/** Emits `sw.js` beside the page in a production build. The dev server has no worker. */
export function offlinePlugin(): Plugin {
  let config: ResolvedConfig;
  return {
    name: 'the-way:offline',
    apply: 'build',
    enforce: 'post',
    configResolved(resolved) {
      config = resolved;
    },
    generateBundle: {
      // After the build has named its stylesheet and fonts.
      order: 'post',
      handler(_options, bundle) {
        const parts = offlineParts(
          Object.keys(bundle),
          config.publicDir ? filesUnder(config.publicDir) : [],
        );
        const index = bundle['index.html'];
        const html = index?.type === 'asset' ? index.source : '';
        this.emitFile({
          type: 'asset',
          fileName: 'sw.js',
          source: offlineWorker({
            page: createHash('sha256').update(html).digest('hex').slice(0, 12),
            ...parts,
          }),
        });
      },
    },
  };
}
