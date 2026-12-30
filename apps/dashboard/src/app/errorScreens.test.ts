// SPDX-License-Identifier: MIT
/**
 * The screens an error report may name are a closed list in the server
 * (`apps/server/src/error-reports/screens.ts`): what a browser says is only
 * ever compared with it. It must be this router's own patterns, all of them.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { createMemoryHistory } from '@tanstack/react-router';
import { describe, expect, it } from 'vitest';

import { createQueryClient } from './query.js';
import { createAppRouter } from './router.js';

const LIST = resolve(import.meta.dirname, '../../../server/src/error-reports/screens.ts');

function patterns(): string[] {
  const router = createAppRouter(createQueryClient(), { history: createMemoryHistory({ initialEntries: ['/login'] }) });
  const all = Object.values(router.routesById as Record<string, { fullPath: string }>).map((route) => route.fullPath);
  return [...new Set(all)].filter((path) => path !== '').sort();
}

describe('the screens an error report may name', () => {
  it('are the router’s own patterns, every one and no other', () => {
    const listed = [...readFileSync(LIST, 'utf8').matchAll(/^ {2}'([^']+)',$/gm)].map((found) => found[1]!);
    expect(listed).toEqual(patterns());
  });
});
