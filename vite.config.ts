import { defineConfig } from 'vite';
import { lostPagePlugin } from './tools/site/lost-page.ts';

export default defineConfig({
  base: './',
  plugins: [lostPagePlugin()],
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
