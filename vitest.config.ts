import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
    // Many cases walk whole regions cell by cell; under the full suite's load several take
    // close to the 5 s default that they finish in well under alone.
    testTimeout: 15_000,
  },
});
