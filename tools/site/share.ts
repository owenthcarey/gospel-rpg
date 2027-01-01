import type { HtmlTagDescriptor, Plugin } from 'vite';

/**
 * A link to the game posted in a chat or a feed showed its name and a line of text, and no
 * picture: the page named none. This adds the tags that name one (`public/share-card.jpg`,
 * taken by `capture-share-card.ts`).
 *
 * Whoever unfurls a link fetches the picture from outside the page, so its address has to be
 * whole, and the build is otherwise written to run from any folder. The address therefore comes
 * from where the game is published: `SITE_URL` at build time. Built without it, as on a
 * developer's machine, the page carries no picture rather than a wrong one.
 */
export const SHARE_CARD = {
  file: 'share-card.jpg',
  width: 1200,
  height: 630,
  alt: 'The village of Capernaum on the shore of the lake, seen from above, under the name of the game: The Way, a journey through Galilee.',
} as const;

/** The folder the game is published in, as a whole web address ending in a slash. */
export function siteAddress(raw: string | undefined): string | undefined {
  const text = raw?.trim();
  if (!text) return undefined;
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return undefined;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return undefined;
  if (url.username || url.password) return undefined;
  // A page's own name is not the folder: the game lives beside it.
  const folder = url.pathname.replace(/[^/]*\.html?$/i, '');
  return url.origin + folder + (folder.endsWith('/') ? '' : '/');
}

const meta = (key: 'property' | 'name', name: string, content: string): HtmlTagDescriptor => ({
  tag: 'meta',
  attrs: { [key]: name, content },
  injectTo: 'head',
});

export function shareTags(site: string): HtmlTagDescriptor[] {
  const picture = site + SHARE_CARD.file;
  return [
    { tag: 'link', attrs: { rel: 'canonical', href: site }, injectTo: 'head' },
    meta('property', 'og:url', site),
    meta('property', 'og:site_name', 'The Way'),
    meta('property', 'og:image', picture),
    meta('property', 'og:image:type', 'image/jpeg'),
    meta('property', 'og:image:width', String(SHARE_CARD.width)),
    meta('property', 'og:image:height', String(SHARE_CARD.height)),
    meta('property', 'og:image:alt', SHARE_CARD.alt),
    meta('name', 'twitter:card', 'summary_large_image'),
  ];
}

/** `raw` is where the game is published, as the build was told (`SITE_URL`), or nothing. */
export function sharePlugin(raw: string | undefined): Plugin {
  const site = siteAddress(raw);
  return {
    name: 'the-way:share',
    apply: 'build',
    configResolved(config) {
      if (raw?.trim() && !site)
        config.logger.warn(`SITE_URL is not a web address (${raw}); no share picture is named.`);
    },
    transformIndexHtml: () => (site ? shareTags(site) : []),
  };
}
