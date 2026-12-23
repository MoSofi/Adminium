// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { processIo } from '../../src/cli/io.js';

describe('what a command runs', () => {
  it('reads an output larger than 1 MiB whole', () => {
    const size = 3 * 1024 * 1024;
    const printed = processIo().exec(process.execPath, ['-e', `process.stdout.write('x'.repeat(${size}))`], { cwd: process.cwd() });
    expect(printed.length).toBe(size);
  });
});
