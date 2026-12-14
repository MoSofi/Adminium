// SPDX-License-Identifier: MIT
/**
 * Coverage floors for `@adminium/app-kit`, the convention the repo uses:
 * measured, rounded down, a ratchet that only moves up.
 */
import { coverage, workers } from '@adminium/config/vitest';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    ...workers(),
    include: ['test/**/*.test.ts'],
    coverage: coverage({ statements: 90, branches: 80, functions: 90 }),
  },
});
