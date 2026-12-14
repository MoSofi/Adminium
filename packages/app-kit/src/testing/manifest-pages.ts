// SPDX-License-Identifier: MIT
/**
 * Every page the app declares can be built from the app's own tables.
 *
 * A page with no `bindings`, or bound to a table that cannot back its
 * template, is created empty at install: the install succeeds and the
 * operator meets a page that says it has no table. Right for a release
 * already out, wrong to publish on purpose. So this runs the product's own
 * check (`checkManifestPages`, the fit the Studio create screen uses).
 *
 * The check comes from the product's built engine, loaded by path from the
 * checkout the app names. The kit never imports the engine. A developer with
 * no checkout sees the block skipped and told why; CI sets
 * `ADMINIUM_REQUIRE_VALIDATOR`, which turns the skip into a failure.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { manifestOf } from './manifest.js';
import { SLOW_TEST_MS, type Vitest } from './vitest.js';

/** One finding of the engine's page check. */
export interface PageIssue {
  page: string;
  code: string;
  message: string;
}

/** The engine's page checks this test calls. */
export interface PageEngine {
  checkManifestPages(manifest: unknown): PageIssue[];
  pageSourceTable(page: { ref: string; template: string; bindings?: Record<string, string> }): string | null;
  isTableBoundTemplate(template: string): boolean;
}

export interface ManifestPagesTestsOptions {
  /** The app's `{ describe, it, expect }` from `vitest`. */
  vitest: Vitest;
  /**
   * The Adminium checkout, with `packages/engine` built. Pass
   * `process.env.ADMINIUM_REPO || <the sibling checkout>` from the app's own
   * test file: the app's CI decides whether to fetch the engine by finding
   * `ADMINIUM_REPO` in the app's `src`, so the name must stay in that file.
   */
  engineRoot: string;
  /** The manifest, when the app has it imported already; read from `root` otherwise. */
  manifest?: unknown;
  /** The app's folder, when `manifest` is not given. */
  root?: string;
  /** Fail when the engine is not built. Defaults to `ADMINIUM_REQUIRE_VALIDATOR=true`. */
  required?: boolean;
}

/** Where the built engine's entry is, below a checkout. */
export const engineEntry = (engineRoot: string): string =>
  join(engineRoot, 'packages', 'engine', 'dist', 'index.js');

/** The synced page tests, registered in the calling file. */
export function manifestPagesTests(options: ManifestPagesTestsOptions): void {
  const { describe, it, expect } = options.vitest;
  if (options.manifest === undefined && options.root === undefined) {
    throw new Error('manifestPagesTests needs the manifest or the folder it is in (root)');
  }
  const manifest = manifestOf(options.root ?? '', options.manifest) as {
    requiredSchema?: { tables?: { ref: string }[] };
    pages?: { ref: string; template: string; bindings?: Record<string, string> }[];
  };
  const entry = engineEntry(options.engineRoot);
  const available = existsSync(entry);
  const required = options.required ?? process.env['ADMINIUM_REQUIRE_VALIDATOR'] === 'true';

  if (!available) {
    console.info(
      `[manifest-pages] this app's pages were not checked against its tables: nothing at ` +
        `${entry}. Clone the Adminium product beside this repo (or point ADMINIUM_REPO ` +
        'at it) and build packages/engine.',
    );
  }

  const loadEngine = async (): Promise<PageEngine> =>
    (await import(/* @vite-ignore */ pathToFileURL(entry).href)) as PageEngine;

  it.skipIf(!required)('has the product engine that CI promised', () => {
    expect(
      available,
      `ADMINIUM_REQUIRE_VALIDATOR is set, so the product's engine must be built, and nothing ` +
        `is at ${entry}. The checkout or build step did not run.`,
    ).toBe(true);
  });

  describe.skipIf(!available)('every page this app declares can be built from its own tables', () => {
    it('has no unbound, unknown or unfit page', async () => {
      const { checkManifestPages } = await loadEngine();
      // Each line names the page and says what is wrong, in the product's words.
      expect(checkManifestPages(manifest).map((issue) => `${issue.page}: ${issue.message}`)).toEqual([]);
    }, SLOW_TEST_MS);

    it('binds every page it declares to a table it declares', async () => {
      // The control for the test above: a manifest whose pages were all dropped
      // would pass it vacuously. A dashboard or a builder reads no single
      // table; the product says which do.
      const { pageSourceTable, isTableBoundTemplate } = await loadEngine();
      const tables = new Set((manifest.requiredSchema?.tables ?? []).map((table) => table.ref));
      const bound = (manifest.pages ?? []).filter((page) => isTableBoundTemplate(page.template));
      expect(bound.length).toBeGreaterThan(0);
      for (const page of bound) {
        const table = pageSourceTable(page);
        expect(table, `${page.ref} names no table`).not.toBeNull();
        expect(tables.has(table ?? ''), `${page.ref} → ${String(table)}`).toBe(true);
      }
    }, SLOW_TEST_MS);
  });
}
