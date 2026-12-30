// SPDX-License-Identifier: MIT
/**
 * The kinds of error a report may name are closed lists (`kinds.ts`), and the
 * list of our own is complete: every error class and error name in the
 * source is on it, so a new one is told apart from the day it exists.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { OUR_CODES, OUR_ERROR_NAMES, PLATFORM_ERROR_NAMES, isKnownKind, kindOf } from '../src/error-reports/kinds.js';

const REPO = resolve(import.meta.dirname, '../../..');

function* sources(dir: string): Generator<string> {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === 'coverage') continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* sources(path);
    else if (/\.tsx?$/.test(entry.name) && !/\.(?:test|stories|d)\.tsx?$/.test(entry.name)) yield path;
  }
}

const roots = [
  join(REPO, 'apps/server/src'),
  join(REPO, 'apps/dashboard/src'),
  ...readdirSync(join(REPO, 'packages')).map((name) => join(REPO, 'packages', name, 'src')),
].filter((dir) => {
  try {
    return readdirSync(dir).length > 0;
  } catch {
    return false;
  }
});
const code = roots.flatMap((root) => [...sources(root)].map((path) => readFileSync(path, 'utf8')));

describe('the kinds of error a report may name', () => {
  it('hold every error name our source gives', () => {
    const found = new Set<string>();
    for (const text of code) {
      for (const [, name] of text.matchAll(/\bclass (\w+) extends \w*Error\b/g)) found.add(name!);
      for (const [, name] of text.matchAll(/\bname(?:: string)? = '(\w*Error)'/g)) found.add(name!);
    }
    const listed = new Set<string>([...OUR_ERROR_NAMES, ...PLATFORM_ERROR_NAMES]);
    expect([...found].filter((name) => !listed.has(name)).sort(), 'add these to OUR_ERROR_NAMES in src/error-reports/kinds.ts').toEqual([]);
    expect(found.size).toBeGreaterThan(200);
  });

  it('hold every code our source gives a 500', () => {
    const codes = new Set(code.flatMap((text) => [...text.matchAll(/new AppError\(\s*500,\s*'([A-Z_]+)'/g)].map((one) => one[1]!)));
    expect([...codes].filter((one) => !(OUR_CODES as readonly string[]).includes(one))).toEqual([]);
  });

  it('name what is on a list and call the rest Error', () => {
    class HollisBakeryError extends Error {}
    expect(kindOf(new TypeError('x'))).toBe('TypeError');
    expect(kindOf(new HollisBakeryError('x'))).toBe('Error');
    expect(kindOf(Object.assign(new Error('x'), { name: 'Dana Price' }))).toBe('Error');
    expect(kindOf(Object.assign(new Error('x'), { code: 'DANA_PRICE' }))).toBe('Error');
    expect(kindOf(Object.assign(new Error('x'), { code: 'SMITH' }))).toBe('Error');
    expect(kindOf(new Error('x', { cause: Object.assign(new Error('y'), { code: '23505' }) }))).toBe('Error 23505');
    for (const thrown of ['dana@hollis.example', null, undefined, 7, { message: 'dana' }]) expect(kindOf(thrown)).toBe('Error');
    expect(kindOf(new Proxy({}, { get: () => { throw new Error('no'); } }))).toBe('Error');
    expect(isKnownKind('TypeError ECONNRESET')).toBe(true);
    expect(isKnownKind('TypeError DANA')).toBe(false);
  });
});
