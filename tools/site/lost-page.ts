import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';

/**
 * The page a static host shows for an address that is not there (`404.html` on GitHub Pages).
 * Without it a mistyped or outdated link showed the host's own error page, with nothing of
 * the game and no way to it.
 *
 * The host serves this one file for a missing address at any depth, so it carries everything
 * it draws (the pixel face and the crest are written into it) and it finds the game's front
 * page by walking up from where it was shown until it meets the game's manifest.
 */
export interface LostPageParts {
  /** Way Pixel, regular and bold, as base64 WOFF2. */
  regular: string;
  bold: string;
  /** The crest: the favicon's SVG. */
  crest: string;
}

const face = (weight: number, data: string) =>
  `@font-face{font-family:'Way Pixel';font-style:normal;font-weight:${weight};font-display:block;` +
  `src:url(data:font/woff2;base64,${data}) format('woff2')}`;

export function lostPage({ regular, bold, crest }: LostPageParts): string {
  return `<!doctype html>
<html lang="en" translate="no">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="robots" content="noindex" />
    <meta name="google" content="notranslate" />
    <meta name="color-scheme" content="dark" />
    <meta name="theme-color" content="#211d17" />
    <title>Page not found · The Way</title>
    <style>
      ${face(400, regular)}
      ${face(700, bold)}
      html {
        height: 100%; background: #17140f;
        -webkit-text-size-adjust: 100%; text-size-adjust: 100%;
      }
      body {
        box-sizing: border-box; min-height: 100%; margin: 0; padding: 24px;
        display: grid; place-items: center;
        font: 12px/18px 'Way Pixel', 'Trebuchet MS', Tahoma, Arial, sans-serif;
        color: #fff; -webkit-font-smoothing: none; -moz-osx-font-smoothing: grayscale; text-align: center;
      }
      main { width: min(100%, 450px); }
      .brand { display: flex; align-items: center; justify-content: center; gap: 12px; margin: 0 0 18px; }
      .brand svg { flex: none; width: 48px; height: 48px; }
      .word { display: block; font: 600 36px/1 Georgia, 'Times New Roman', serif; color: #e6c574; text-shadow: 1px 2px 0 #17120b; }
      .tag { display: block; margin-top: 4px; letter-spacing: 0.12em; text-transform: uppercase; color: #ff981f; }
      .card {
        padding: 18px 24px 22px; background: #05080a; border: 2px solid #3d3326; border-radius: 2px;
        box-shadow: inset 0 0 0 1px #8c7448, 0 0 0 1px #000, 3px 4px 0 rgba(0, 0, 0, 0.47);
      }
      .eyebrow { margin: 0 0 10px; font-weight: 700; letter-spacing: 1px; text-transform: uppercase; color: #ff981f; }
      h1 { margin: 0 0 12px; font: 700 24px/32px 'Way Pixel', 'Trebuchet MS', Tahoma, Arial, sans-serif; color: #ff0; text-shadow: 2px 2px 0 #000; }
      .card p { margin: 0 0 18px; }
      a {
        display: flex; align-items: center; justify-content: center; gap: 20px; margin: 4px;
        padding: 11px 14px; font: 700 18px/24px 'Way Pixel', 'Trebuchet MS', Tahoma, Arial, sans-serif;
        color: #fff; text-decoration: none; text-shadow: 1.5px 1.5px 0 #000;
        background: #4f4130; border: 2px solid #120e09; border-radius: 1px;
        box-shadow: inset 1px 1px 0 #8c7652, inset -1px -1px 0 #241c12;
        outline: 2px solid #e4be55; outline-offset: 2px;
      }
      a:hover { background: #5f4f3a; }
      a:active { background: #43372a; }
      a:focus-visible { outline-color: #fff; }
    </style>
  </head>
  <body>
    <main>
      <p class="brand">
        ${crest.replace('<svg ', '<svg aria-hidden="true" ')}
        <span><span class="word">The Way</span><span class="tag">A journey through Galilee</span></span>
      </p>
      <div class="card">
        <p class="eyebrow">Page not found</p>
        <h1>This road goes no further.</h1>
        <p>No page lives at this address. The journey begins on the shore at Capernaum.</p>
        <a id="home" href="./">Return to the shore <span aria-hidden="true">→</span></a>
      </div>
    </main>
    <script>
      // This file is shown for a missing address at any depth: find the game above it.
      (async () => {
        const folders = location.pathname.split('/').slice(1, -1);
        for (let depth = folders.length; depth >= 0; depth--) {
          const home = '/' + folders.slice(0, depth).map((folder) => folder + '/').join('');
          try {
            const found = await fetch(home + 'manifest.webmanifest', { method: 'HEAD' });
            // A host that answers every address with a page of its own is not the manifest.
            if (found.ok && /json/.test(found.headers.get('content-type') || '')) {
              document.getElementById('home').href = home;
              return;
            }
          } catch {}
        }
      })();
    </script>
  </body>
</html>
`;
}

function parts(): LostPageParts {
  const font = (name: string) => readFileSync(`src/ui/fonts/${name}.woff2`).toString('base64');
  return {
    regular: font('way-pixel-regular'),
    bold: font('way-pixel-bold'),
    crest: readFileSync('public/favicon.svg', 'utf8').trim(),
  };
}

/** Writes `404.html` into the build, and serves it at that address while developing. */
export function lostPagePlugin(): Plugin {
  return {
    name: 'the-way:lost-page',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (request.url?.split('?')[0] !== '/404.html') return next();
        response.setHeader('Content-Type', 'text/html; charset=utf-8');
        response.end(lostPage(parts()));
      });
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: '404.html', source: lostPage(parts()) });
    },
  };
}
