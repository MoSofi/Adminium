// SPDX-License-Identifier: MIT
/**
 * The kit's demo card contract is the apps' copy, byte for byte, less the
 * licence line this repo puts on every source.
 *
 * The website's image build hashes each pinned app's `src/demo-types.ts`
 * against its own copy, and eleven apps carry one file with one hash. The
 * fixture is that file as the apps carry it (a `.txt`, so no licence line is
 * forced onto it); the hash is the one the website pins.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

const APPS_HASH = '4e6cf72e1b1e8808c96af6834fe272cc57d67b49f3a1167b158cea3211c3211c';
const SPDX = '// SPDX-License-Identifier: MIT\n';

const source = readFileSync(new URL('../src/demo/demo-types.ts', import.meta.url), 'utf8');
const fixture = readFileSync(new URL('./fixtures/demo-types.app.txt', import.meta.url), 'utf8');

describe("the demo card contract is the apps' copy", () => {
  it('opens with its licence line, which the shipped copy drops', () => {
    expect(source.startsWith(SPDX)).toBe(true);
  });

  it("is the apps' copy byte for byte once that line is gone", () => {
    expect(source.slice(SPDX.length)).toBe(fixture);
  });

  it('hashes to what the website pins for every app', () => {
    expect(createHash('sha256').update(fixture).digest('hex')).toBe(APPS_HASH);
    expect(createHash('sha256').update(source.slice(SPDX.length)).digest('hex')).toBe(APPS_HASH);
  });
});
