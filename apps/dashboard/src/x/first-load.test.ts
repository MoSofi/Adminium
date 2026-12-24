// SPDX-License-Identifier: MIT
/**
 * What every page under `/x/` loads before it knows what it is: the files its
 * entry reaches by a plain import. The form's own part (its questions, its
 * check, its files) is not among them: a form's page fetches it beside the
 * form, and a chat, a landing page, a site, a status page and a form that is
 * closed never do. The size itself is held by `scripts/check-x-build.mjs`.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const here = dirname(fileURLToPath(import.meta.url));

/** The page's own files that a file reaches at once: neither a type nor an `import()` loads anything. */
function reached(from: string, seen = new Set<string>()): Set<string> {
  if (seen.has(from)) return seen;
  seen.add(from);
  for (const found of readFileSync(from, 'utf8').matchAll(/^(?:import|export)\s+(?!type\b)(?:[^'";]*?\sfrom\s+)?'(\.[^']+)';/gm)) {
    const at = join(dirname(from), found[1]!).replace(/\.js$/, '');
    const file = [`${at}.tsx`, `${at}.ts`].find((one) => existsSync(one));
    if (file !== undefined) reached(file, seen);
  }
  return seen;
}
const names = (file: string): string[] => [...reached(join(here, file))].map((one) => relative(here, one)).sort();

describe('the first load of a page under /x/', () => {
  it('reaches the shell, and nothing of the form', () => {
    const first = names('main.tsx');
    expect(first).toContain('XApp.tsx');
    expect(first).toContain('parts.tsx');
    for (const form of ['FormBody.tsx', 'Questions.tsx', 'answers.ts', 'Files.tsx', 'refusals.ts']) expect(first).not.toContain(form);
  });

  it('is no larger for a page that draws no form of its own: neither the status page nor the connect page reaches it', () => {
    for (const page of ['status/StatusApp.tsx', 'connect/ConnectApp.tsx', 'chat/ChatApp.tsx']) expect(names(page), page).not.toContain('FormBody.tsx');
  });
});
