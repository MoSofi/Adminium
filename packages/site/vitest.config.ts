// SPDX-License-Identifier: MIT
/**
 * Coverage floors for `@adminium/site`, the convention the repo uses:
 * measured, rounded down, a ratchet that only moves up.
 */
import { coverage, workers } from '@adminium/config/vitest';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    ...workers(),
    include: ['test/**/*.test.ts', 'test/**/*.test.tsx'],
    coverage: coverage({ statements: 94, branches: 88, functions: 100 }),
  },
});
