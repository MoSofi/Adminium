// SPDX-License-Identifier: MIT
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { describe, expect, it } from 'vitest';

import { demoTypesMatch, shippedDemoTypes } from '../../src/testing/index.js';
import { folder } from './runner.js';

/** An app's copy, exactly as the apps carry it. */
const APP_COPY = readFileSync(new URL('../fixtures/demo-types.app.txt', import.meta.url), 'utf8');

describe('demoTypesMatch', () => {
  it("ships the source less its licence line, which is the apps' copy", () => {
    const source = readFileSync(new URL('../../src/demo/demo-types.ts', import.meta.url), 'utf8');
    expect(shippedDemoTypes()).toBe(source.slice(source.indexOf('\n') + 1));
    expect(shippedDemoTypes()).toBe(APP_COPY);
  });

  it("holds an app's copy byte for byte, by path or by file URL", () => {
    const root = folder({ 'src/demo-types.ts': APP_COPY });
    const file = join(root, 'src', 'demo-types.ts');
    expect(demoTypesMatch(file)).toBe(true);
    expect(demoTypesMatch(pathToFileURL(file))).toBe(true);
  });

  it('refuses a copy that differs by one byte, carries a licence line, or is missing', () => {
    const root = folder({});
    const file = join(root, 'demo-types.ts');
    writeFileSync(file, `${APP_COPY}\n`);
    expect(demoTypesMatch(file)).toBe(false);
    writeFileSync(file, `// SPDX-License-Identifier: MIT\n${APP_COPY}`);
    expect(demoTypesMatch(file)).toBe(false);
    writeFileSync(file, APP_COPY.replace('adminium:demo:', 'adminium:demo2:'));
    expect(demoTypesMatch(file)).toBe(false);
    expect(demoTypesMatch(join(root, 'nowhere.ts'))).toBe(false);
  });
});
