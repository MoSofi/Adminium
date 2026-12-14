// SPDX-License-Identifier: MIT
/**
 * The kit's browser modules stay browser modules.
 *
 * `./url`, `./embed` and `./demo` land in every app's bundle, including the
 * demo bundle, which must carry no staff transport. So they import only each
 * other: never `./staff` (the session transport), never `./vite` (Node), no
 * Node built-in and no package. And they read no `import.meta`: outside Vite
 * it throws, and the app passes its baked values in.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, normalize, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const SRC = fileURLToPath(new URL('../../src/', import.meta.url));

const BROWSER = ['url.ts', 'embed.ts', ...readdirSync(join(SRC, 'demo')).filter((f) => f.endsWith('.ts')).map((f) => `demo/${f}`)];

/** The code with its comments taken out, so a comment may still name what the code must not use. */
function code(file: string): string {
  return readFileSync(join(SRC, file), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter((line) => !line.trim().startsWith('//'))
    .join('\n');
}

function specifiers(source: string): string[] {
  const out: string[] = [];
  const patterns = [/\b(?:import|export)\b[^'";]*?\bfrom\s*['"]([^'"]+)['"]/g, /\bimport\s*\(\s*['"]([^'"]+)['"]/g, /^\s*import\s*['"]([^'"]+)['"]/gm];
  for (const pattern of patterns) for (const match of source.matchAll(pattern)) if (match[1] !== undefined) out.push(match[1]);
  return out;
}

describe('the browser modules', () => {
  it('are the ones this test means', () => {
    expect(BROWSER).toEqual(expect.arrayContaining(['url.ts', 'embed.ts', 'demo/index.ts', 'demo/demo-types.ts']));
  });

  it.each(BROWSER)('%s imports only the other browser modules', (file) => {
    for (const spec of specifiers(code(file))) {
      expect(spec.startsWith('./') || spec.startsWith('../'), `${file} imports "${spec}"`).toBe(true);
      const target = normalize(relative(SRC, join(dirname(join(SRC, file)), spec))).replace(/\.js$/, '.ts');
      expect(BROWSER, `${file} imports "${spec}"`).toContain(target);
    }
  });

  it.each(BROWSER)('%s reads no import.meta and no process', (file) => {
    const source = code(file);
    expect(source).not.toMatch(/import\.meta/);
    expect(source).not.toMatch(/\bprocess\./);
  });

  it('would catch a staff or vite import', () => {
    const bad = "import { x } from '../staff/index.js';\nexport { y } from './vite/index.js';\nconst z = await import('node:fs');";
    expect(specifiers(bad)).toEqual(['../staff/index.js', './vite/index.js', 'node:fs']);
  });
});
