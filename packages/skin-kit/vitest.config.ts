// SPDX-License-Identifier: MIT
/**
 * Coverage floors for `@adminium/skin-kit`, the convention the repo uses:
 * measured, rounded down, a ratchet that only moves up. The browser parts
 * (`css.ts`, `loader.ts`, `browser-filter.ts`, `rendered.ts`,
 * `review-rendered.ts`, `read-built-in.ts`) are proved in real browsers by `test/browser/`,
 * which vitest does not count.
 */
import { coverage, workers } from '@adminium/config/vitest';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    ...workers(),
    include: ['test/**/*.test.ts', 'test/**/*.test.tsx'],
    exclude: ['test/browser/**'],
    coverage: coverage({ statements: 90, branches: 80, functions: 95, exclude: ['src/css.ts', 'src/loader.ts', 'src/browser-filter.ts', 'src/rendered.ts', 'src/review-rendered.ts', 'src/read-built-in.ts'] }),
  },
});
