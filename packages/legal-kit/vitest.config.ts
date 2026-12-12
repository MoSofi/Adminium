// SPDX-License-Identifier: MIT
/**
 * Coverage floors for `@adminium/legal-kit`, the convention the repo uses:
 * measured, rounded down, a ratchet that only moves up.
 */
import { coverage, workers } from '@adminium/config/vitest';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    ...workers(),
    include: ['test/**/*.test.ts'],
    coverage: coverage({ statements: 100, branches: 99, functions: 100 }),
  },
});
