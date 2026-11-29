// SPDX-License-Identifier: MIT
/**
 * Coverage floors for `@adminium/skin-kit`, the convention the repo uses:
 * measured, rounded down, a ratchet that only moves up. The browser parts
 * (`css.ts`, `loader.ts`) are proved in real browsers by `test/browser/`,
 * which vitest does not count.
 */
import { coverage, workers } from '@adminium/config/vitest';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    ...workers(),
    include: ['test/**/*.test.ts', 'test/**/*.test.tsx'],
    exclude: ['test/browser/**'],
    coverage: coverage({ statements: 80, branches: 70, functions: 80, exclude: ['src/css.ts', 'src/loader.ts'] }),
  },
});
