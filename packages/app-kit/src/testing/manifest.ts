// SPDX-License-Identifier: MIT
/**
 * `manifest.json`, put through the validator of the app's floor, and the
 * mistakes a schema cannot see.
 *
 * The validator is `@adminiumjs/manifest`, pinned exactly to the app's floor
 * (`compatibility.minAdminiumVersion`): the validator of the oldest engine the
 * app installs on. The app passes it in. The kit never imports it, because an
 * install would then give the kit a validator of its own version, not the
 * floor's, and the floor test below would hold the wrong copy.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

import { lexSource } from './source.js';
import { SLOW_TEST_MS, type Vitest } from './vitest.js';

/** What the app's `import * as validator from "@adminiumjs/manifest"` gives. */
export interface ManifestValidator {
  validateManifest(manifest: unknown): { ok: boolean; issues?: unknown };
  readonly MANIFEST_VERSION: number;
  readonly RESERVED_KEYS: readonly string[];
  readonly MANIFEST_CATEGORIES: readonly string[];
  readonly MANIFEST_CAPABILITIES: readonly string[];
}

export interface ManifestTestsOptions {
  /** The app's `{ describe, it, expect }` from `vitest`. */
  vitest: Vitest;
  /** The app's validator, `import * as validator from "@adminiumjs/manifest"`. */
  validator: ManifestValidator;
  /** The app's folder: `manifest.json`, `package.json` and `src/` are read from it. */
  root: string;
  /** The manifest, when the app has it imported already; read from `root` otherwise. */
  manifest?: unknown;
}

interface Column {
  ref: string;
  type: string;
  references?: string;
}

interface ManifestShape {
  kind?: unknown;
  key?: unknown;
  manifestVersion?: unknown;
  publisher?: { id?: unknown };
  categories?: string[];
  capabilities?: string[];
  frontends?: { side: string; kind?: string; entry?: string }[];
  requiredSchema?: { tables?: { ref: string; columns?: Column[] }[] };
  pages?: { ref: string; template?: string; bindings?: Record<string, string> }[];
}

const readJson = (...parts: string[]): Record<string, unknown> =>
  JSON.parse(readFileSync(join(...parts), 'utf8')) as Record<string, unknown>;

/** The manifest the app passed, or the one in its folder. */
export function manifestOf(root: string, manifest?: unknown): Record<string, unknown> {
  return (manifest ?? readJson(root, 'manifest.json')) as Record<string, unknown>;
}

/** Every file under `dir`. */
export function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

/**
 * A shipped source's code with its comments gone, then whether it imports a
 * test-only module: the app's own `testing/` folder, `zod`, the validator, or
 * this kit's test helpers.
 */
export function importsTestOnly(source: string): boolean {
  const code = lexSource(source);
  return /(?:\bfrom|\bimport\s*\(?)\s*['"](?:[^'"]*\/testing(?:\/[^'"]*)?|zod(?:\/[^'"]*)?|@adminiumjs\/manifest(?:\/[^'"]*)?|@adminiumjs\/app-kit\/testing)['"]/.test(
    code,
  );
}

/**
 * The synced manifest tests, registered in the calling file.
 *
 * Four groups: the validator of the floor accepts the manifest and refuses
 * planted mistakes; the sides it ships; the mistakes that are correctly shaped
 * and still wrong; and no shipped source reaching a test-only module.
 */
export function manifestTests(options: ManifestTestsOptions): void {
  const { describe, it, expect } = options.vitest;
  const { validator, root } = options;
  const manifest = manifestOf(root, options.manifest);
  const shape = manifest as ManifestShape;

  describe("manifest.json passes the validator of its floor, always", () => {
    const result = validator.validateManifest(manifest);

    it('validates against the frozen v1 schema with no issues at all', () => {
      // The issue list, not a bare boolean: `expected true, got false` costs a
      // debugging session that printing the issues does not.
      expect(result.ok ? [] : result.issues).toEqual([]);
      expect(result.ok).toBe(true);
    });

    it('is an app at the frozen spec version, keyed outside the reserved set', () => {
      expect(shape.kind).toBe('app');
      expect(shape.manifestVersion).toBe(validator.MANIFEST_VERSION);
      expect(validator.RESERVED_KEYS).not.toContain(shape.key);
    });

    it('is first-party, which is the only publisher v1 accepts', () => {
      expect(shape.publisher?.id).toBe('adminium');
    });

    it('takes its facets and capabilities from the closed vocabularies', () => {
      for (const facet of shape.categories ?? []) {
        expect(validator.MANIFEST_CATEGORIES).toContain(facet);
      }
      // `capabilities` is optional in the schema.
      for (const cap of shape.capabilities ?? []) {
        expect(validator.MANIFEST_CAPABILITIES).toContain(cap);
      }
    });

    it('refuses real mistakes, so it is wired up and not a stub', () => {
      // A validator nobody has watched refuse something might not be wired up:
      // `{ validateManifest: () => ({ ok: true }) }` would pass the case above.
      for (const patch of [
        { publisher: { ...shape.publisher, id: 'somebody-else' } },
        { addOn: { attaches: [], provides: [] } },
        { manifestVersion: 2 },
        { categories: ['not-a-facet'] },
        { capabilities: ['telepathy'] },
        { frontends: [] },
      ]) {
        expect(validator.validateManifest({ ...manifest, ...patch }).ok, JSON.stringify(patch)).toBe(false);
      }
    }, SLOW_TEST_MS);
  });

  /*
   * The dashboard is mandatory and comes from Adminium, so it is never declared.
   * What a manifest declares is the optional halves, and at least one must
   * exist: an app with neither is a schema, not an app.
   */
  describe('it declares which sides it ships', () => {
    const frontends = shape.frontends ?? [];

    it('ships at least one side, which is what makes it an app and not a schema', () => {
      expect(frontends.length).toBeGreaterThanOrEqual(1);
    });

    it('declares each side at most once', () => {
      const sides = frontends.map((f) => f.side);
      expect(sides.length, `repeated side: ${sides.join(', ')}`).toBe(new Set(sides).size);
    });

    it("names no dashboard side — that half is Adminium's and is never optional", () => {
      expect(frontends.map((f) => f.side)).not.toContain('dashboard');
    });

    it('gives every declared side something to load', () => {
      // `entry` is optional in the schema; a side with nothing to load is one
      // the installer cannot serve, so this is stricter than the spec.
      for (const frontend of frontends) {
        expect(typeof frontend.entry, `${frontend.side} has no entry`).toBe('string');
        expect((frontend.entry ?? '').length, `${frontend.side} entry is blank`).toBeGreaterThan(0);
      }
    });
  });

  /* Each document below is correctly shaped and still wrong, so the schema accepts it. */
  describe('mistakes the schema cannot see', () => {
    const tables = shape.requiredSchema?.tables ?? [];
    const byRef = new Map(tables.map((t) => [t.ref, t]));
    const pages = shape.pages ?? [];
    const categories = shape.categories ?? [];

    it('gives every table a distinct ref', () => {
      const refs = tables.map((t) => t.ref);
      expect(refs.length, `duplicate table refs: ${refs.join(', ')}`).toBe(new Set(refs).size);
    });

    it('gives every page a distinct ref', () => {
      // Two pages with one ref is an install that silently drops a screen.
      const refs = pages.map((p) => p.ref);
      expect(refs.length, `duplicate page refs: ${refs.join(', ')}`).toBe(new Set(refs).size);
    });

    it('names each facet once', () => {
      expect(categories.length).toBe(new Set(categories).size);
    });

    it('gives every table a distinct column ref', () => {
      for (const table of tables) {
        const refs = (table.columns ?? []).map((c) => c.ref);
        expect(refs.length, `${table.ref} repeats a column: ${refs.join(', ')}`).toBe(new Set(refs).size);
      }
    });

    it('points every foreign key at a table it also declares', () => {
      for (const table of tables) {
        for (const column of table.columns ?? []) {
          if (column.type !== 'fk') continue;
          expect(byRef.has(column.references ?? ''), `${table.ref}.${column.ref}`).toBe(true);
        }
      }
    });

    it('binds every page to a table it declares', () => {
      for (const page of pages) {
        for (const target of Object.values(page.bindings ?? {})) {
          expect(byRef.has(target), `${page.ref} → ${target}`).toBe(true);
        }
      }
    });
  });

  /*
   * The validator and `zod` are devDependencies, `src/testing/` holds test-only
   * helpers, and so does this kit's `./testing`. One import from a screen would
   * put them into a customer's browser. Asserted here because most apps have
   * no sources test of their own.
   */
  describe('nothing shipped can reach the test-only directory', () => {
    const src = join(root, 'src');
    const shipped = walk(src).filter(
      (f) => /\.(ts|tsx)$/.test(f) && !f.includes('.test.') && !f.includes(`${sep}testing${sep}`),
    );

    it('read something, so an empty result is never a pass', () => {
      expect(shipped.length).toBeGreaterThan(0);
    });

    it('imports neither testing/, zod nor the validator from any shipped source', () => {
      const offenders = shipped.filter((file) => importsTestOnly(readFileSync(file, 'utf8')));
      expect(offenders.map((f) => relative(src, f).split(sep).join('/'))).toEqual([]);
    });
  });
}

export interface ManifestFloorTestsOptions {
  /** The app's `{ describe, it, expect }` from `vitest`. */
  vitest: Vitest;
  /** The app's folder, holding `manifest.json`, `package.json` and `node_modules/`. */
  root: string;
}

/**
 * The validator's version is the app's floor.
 *
 * It and `compatibility.minAdminiumVersion` move together, in the commit that
 * raises the floor. The pin is exact: a range would let npm pick a newer
 * validator than the floor's. The installed copy is read from the app's own
 * `node_modules`, never resolved from this kit's folder.
 */
export function manifestFloorTests(options: ManifestFloorTestsOptions): void {
  const { describe, it, expect } = options.vitest;
  const { root } = options;

  describe("the manifest validator is the one of this app's floor", () => {
    const compatibility = readJson(root, 'manifest.json')['compatibility'] as
      | { minAdminiumVersion?: unknown }
      | undefined;
    const floor = compatibility?.minAdminiumVersion;
    const devDependencies = (readJson(root, 'package.json')['devDependencies'] ?? {}) as Record<string, string>;
    const pin = devDependencies['@adminiumjs/manifest'];

    it('names a floor', () => {
      expect(floor, 'manifest.json has no compatibility.minAdminiumVersion').toBeTypeOf('string');
    });

    it('pins @adminiumjs/manifest exactly, with no range', () => {
      expect(pin, 'package.json has no @adminiumjs/manifest devDependency').toBeTypeOf('string');
      expect(pin).toMatch(/^\d+\.\d+\.\d+(-[0-9A-Za-z.]+)?$/);
    });

    it("pins the floor's version", () => {
      expect(pin).toBe(floor);
    });

    it('has that version installed', () => {
      const installed = readJson(root, 'node_modules', '@adminiumjs', 'manifest', 'package.json')['version'];
      expect(installed, 'node_modules is stale: run npm install').toBe(floor);
    });
  });
}
