import { defineConfig } from 'vitest/config';
import { WxtVitest } from 'wxt/testing/vitest-plugin';

// Separate config: the live benchmark hits the real Gemini API, so `npm test` never runs it.
export default defineConfig({
  plugins: [WxtVitest()],
  test: {
    environment: 'node',
    include: ['bench/latency.run.ts'],
    testTimeout: 60 * 60 * 1000,
  },
});
