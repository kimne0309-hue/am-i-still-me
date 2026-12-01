import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/core/**/*.test.ts', 'tests/motion/**/*.test.ts'],
    environment: 'node',
    testTimeout: 30000,
  },
});
