import { defineConfig } from 'vite';
import { lostPagePlugin } from './tools/site/lost-page.ts';
import { hoverWhereItCanHover } from './tools/site/hover-capable.ts';
import { offlinePlugin } from './tools/site/offline.ts';
import { sharePlugin } from './tools/site/share.ts';

export default defineConfig({
  base: './',
  plugins: [lostPagePlugin(), sharePlugin(process.env.SITE_URL), offlinePlugin()],
  css: {
    // A tap is not a hover: see tools/site/hover-capable.ts.
    postcss: { plugins: [hoverWhereItCanHover()] },
  },
  server: {
    watch: {
      // Browser evidence and the isolated compatibility build must not reset a live journey.
      ignored: [
        '**/test-results/**',
        '**/test-results-compat/**',
        '**/playwright-report/**',
        '**/.compat-dist/**',
      ],
    },
  },
  build: {
    target: 'es2022',
    sourcemap: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('@babylonjs')) return 'engine';
        },
      },
    },
  },
});
