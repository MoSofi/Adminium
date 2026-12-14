// SPDX-License-Identifier: MIT
/**
 * A recording stand-in for vitest's `describe` and `it`, so a test can run a
 * shared suite against a planted mistake and see which of its tests fail.
 * `expect` is vitest's own: it throws outside a test as inside one.
 */
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { expect } from 'vitest';

import type { SuiteBody, TestBody, Vitest } from '../../src/testing/vitest.js';

export interface Recorded {
  name: string;
  body: TestBody;
  skipped: boolean;
  /** The timeout the shared test asked vitest for, if any. */
  timeout?: number | undefined;
}

export interface Outcome {
  name: string;
  skipped: boolean;
  error: string | null;
}

export function recorder(): { vitest: Vitest; tests: Recorded[]; run(): Promise<Outcome[]>; failed(): Promise<string[]> } {
  const tests: Recorded[] = [];
  const path: string[] = [];
  let skipping = false;
  const suite = (name: string, body: SuiteBody, skip: boolean) => {
    const was = skipping;
    skipping = skipping || skip;
    path.push(name);
    body();
    path.pop();
    skipping = was;
  };
  const describe = Object.assign((name: string, body: SuiteBody) => suite(name, body, false), {
    skipIf: (condition: boolean) => (name: string, body: SuiteBody) => suite(name, body, condition),
  });
  const it = Object.assign(
    (name: string, body: TestBody, timeout?: number) => tests.push({ name: [...path, name].join(' > '), body, skipped: skipping, timeout }),
    {
      skipIf: (condition: boolean) => (name: string, body: TestBody, timeout?: number) =>
        tests.push({ name: [...path, name].join(' > '), body, skipped: skipping || condition, timeout }),
    },
  );
  const run = async (): Promise<Outcome[]> => {
    const out: Outcome[] = [];
    for (const test of tests) {
      if (test.skipped) {
        out.push({ name: test.name, skipped: true, error: null });
        continue;
      }
      try {
        await test.body();
        out.push({ name: test.name, skipped: false, error: null });
      } catch (error) {
        out.push({ name: test.name, skipped: false, error: error instanceof Error ? error.message : String(error) });
      }
    }
    return out;
  };
  return {
    vitest: { describe, it, expect },
    tests,
    run,
    failed: async () => (await run()).filter((o) => o.error !== null).map((o) => o.name),
  };
}

/** A folder of files, made fresh under the system's temporary folder. */
export function folder(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'app-kit-testing-'));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
}

/** The lane's root: the Adminium checkout this package sits in. */
export const CHECKOUT = fileURLToPath(new URL('../../../../', import.meta.url));

/** A manifest the real validator accepts and whose one page the real engine can build. */
export const MANIFEST = {
  kind: 'app',
  manifestVersion: 1,
  key: 'kit-fixture',
  name: 'Kit Fixture',
  version: '0.1.0',
  publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
  license: 'MIT',
  description: { key: 'mft.kit-fixture.desc', fallback: "A small app the kit's tests check." },
  categories: ['hospitality'],
  compatibility: { minAdminiumVersion: '0.3.99' },
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
  requiredSchema: {
    tables: [
      {
        ref: 'rooms',
        label: { 'en-US': 'Room' },
        labelPlural: { 'en-US': 'Rooms' },
        keyField: 'name',
        columns: [
          { ref: 'id', type: 'int', role: 'pk' },
          { ref: 'name', type: 'text', maxLength: 80, label: { 'en-US': 'Name' } },
        ],
      },
      {
        ref: 'stays',
        label: { 'en-US': 'Stay' },
        labelPlural: { 'en-US': 'Stays' },
        keyField: 'id',
        columns: [
          { ref: 'id', type: 'int', role: 'pk' },
          { ref: 'room', type: 'fk', references: 'rooms', label: { 'en-US': 'Room' } },
        ],
      },
    ],
  },
  pages: [
    {
      ref: 'rooms-list',
      template: 'page-crud',
      title: { key: 'mft.kit-fixture.rooms', fallback: 'Rooms' },
      nav: { group: 'records', icon: 'door-open', order: 1 },
      bindings: { rows: 'rooms' },
    },
  ],
};
