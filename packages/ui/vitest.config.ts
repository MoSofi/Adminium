// SPDX-License-Identifier: MIT
import react from '@vitejs/plugin-react';
import { coverage, workers } from '@adminium/config/vitest';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  test: {
    ...workers(),
        // The quality bar exempts this package from a line-coverage floor —
      // screenshots and axe are the signal. Collected and reported, asserts nothing.
  coverage: coverage(),
    environment: 'happy-dom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
